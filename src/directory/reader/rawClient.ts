/**
 * /raw transport client — the reader's verification backbone. Every
 * byte the reader trusts comes through here: Range GETs that assert 206
 * + exact delivery, placement resolved from response HEADERS (never
 * /tx/<id>/offset, which 400s forever for bundle data items), multipart
 * envelope sniffing with reroute, and the 30-minute post-publish rule
 * (arweave.net untouched; fresh reads ride the turbo gateway with
 * cache-busting — its CDN caches range responses for 90 days and held a
 * truncated object during the first live publish).
 *
 * Live-pinned 2026-11-22 against the lab's Turbo uploads:
 *   /raw/<id> + Range → 206 + content-range + data-offset/data-length;
 *   data-offset + 1 = the item's first weave byte.
 */

import localForage from 'localforage';
import { isMultipartEnvelope } from '../../gateway.js';

export const RANGE_DEADLINE_MS = 60_000;
/** The escalation tier's cap — a read can still end in a loud, honest
 *  failure, just later: worst case is this long past the pinned pair's
 *  full deadline budgets. */
const WAYFINDER_DEADLINE_MS = 30_000;
/** Small reads (≤1 MB) fail over after this long — a throttled gateway
 *  drips them for tens of seconds, and the other gateway is usually
 *  healthy. Big streamed ranges keep the full deadline. */
export const SMALL_READ_DEADLINE_MS = 10_000;
const SMALL_READ_BYTES = 1024 * 1024;
/** Session-wide gateway health memory: after a fallback to the other
 *  gateway SUCCEEDS, the session rides it for this long before re-trying
 *  the original. A throttled gateway stops taxing every read. */
const GATEWAY_COOLDOWN_MS = 5 * 60 * 1000;
let gatewayPreference: { base: string; until: number } | null = null;
function preferGateway(base: string): void {
    gatewayPreference = { base, until: Date.now() + GATEWAY_COOLDOWN_MS };
}
/** The placement probe's stall deadline — 64 bytes should land in a
 *  couple of seconds; against a throttled gateway this fails over fast
 *  instead of holding every cold start hostage for a full minute. */
export const PROBE_DEADLINE_MS = 8_000;
export const FRESH_WINDOW_MS = 30 * 60 * 1000;

export interface RawClientOptions {
    txId: string;
    /** Indexed gateway, e.g. 'https://arweave.net' (trailing slash ok). */
    gatewayBase: string;
    /** Fresh-upload gateway, e.g. 'https://turbo-gateway.com'. */
    freshGatewayBase: string;
    /** When the tx landed (ms epoch) — drives the 30-min rule. */
    publishedAt?: number;
    /** Pin every read to one gateway — disables both the 30-minute rule
     *  and cross-gateway fallback. For the demo's control surface. */
    gatewayOverride?: 'arweave' | 'turbo';
    /** Skip the per-tx placement cache (localForage) and probe live even
     *  when this tx's placement is already known. */
    noPlacementCache?: boolean;
    /** Sparse download store (browse-is-download): fully-held ranges are
     *  served from local blocks (zero network) and fetched ranges land as
     *  grid blocks. Trust is unchanged — assembled sections still verify
     *  against the chunk-0 attestation upstream. */
    sparseCache?: SparseCacheHooks;
    /** Deterministic escalation lanes, tried in order AFTER both pinned
     *  gateways failed their deadline budgets — ardrive.net is the
     *  natural third. Never contacted on the happy path. */
    fallbackGateways?: string[];
    /** The last-resort AR.IO network tier: after every deterministic lane
     *  failed, the Wayfinder client (lazy-imported on first escalation —
     *  the happy path never downloads it) resolves a working gateway.
     *  Default ON; bytes still verify against the chunk-0 attestation no
     *  matter which server served them. */
    wayfinderFallback?: boolean;
    fetchImpl?: typeof fetch;
    now?: () => number;
}

export interface SparseCacheHooks {
    /** The whole range served from held blocks, or null. */
    readRange(start: number, endInclusive: number): Promise<Uint8Array | null>;
    /** Fetched bytes land in the store (complete grid blocks kept). `size`
     *  is the served file size, known here (post-placement). Returns the
     *  store's generation after the attempt. */
    writeRange(start: number, bytes: Uint8Array, size: number): Promise<string | null>;
    /** The published size when this tx has ANY held blocks, else 0 — the
     *  offline fallback for placement (a held store opens without the
     *  gateway; section attestations still catch corruption). */
    storedSize?(): Promise<number>;
}

export interface Placement {
    /** Item's first weave byte (data-offset + 1); NaN when unresolvable. */
    txStart: number;
    /** Total item size from content-range. */
    size: number;
}

export class RawRangeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RawRangeError';
    }
}

// ---- Activity feed ---------------------------------------------------------

/** One completed raw read (or a failed one — kind 'stall'), for UIs that
 *  want to show live "what's happening" text (the audio player's loading
 *  row, for the extract). */
export interface RawActivityEvent {
    gateway: string;
    kind: 'placement' | 'range' | 'stall';
    start: number;
    end: number;
    bytes: number;
    ms: number;
}

type ActivityListener = (event: RawActivityEvent) => void;
const activityListeners = new Set<ActivityListener>();

export function subscribeRawActivity(fn: ActivityListener): () => void {
    activityListeners.add(fn);
    return () => activityListeners.delete(fn);
}

function emitActivity(event: RawActivityEvent): void {
    for (const fn of activityListeners) {
        try { fn(event); } catch { /* a broken subscriber never blocks reads */ }
    }
}

export function createRawClient(options: RawClientOptions) {
    const fetchImpl = options.fetchImpl ?? fetch;
    const now = options.now ?? Date.now;
    let placementResolved = false;
    let placement: Placement | null = null;
    /** Served file size, known from placement on — handed to the sparse
     *  store so its final-tail block arithmetic is exact. */
    let servedSize = 0;
    /** The reader's format-sentinel audit. Null before the open sets it;
     *  every NETWORK range read awaits it, held-block reads never do. */
    let auditGate: Promise<void> | null = null;
    function setAuditGate(p: Promise<void> | null): void {
        auditGate = p;
    }

    /** The escalation tier's gateway host, resolved through the AR.IO
     *  Wayfinder network — undefined = not yet tried, null = unavailable
     *  (SDK missing or resolution failed), string = cached for the life
     *  of this client. The SDK lazy-imports on FIRST escalation: the
     *  happy path never downloads it. */
    let wayfinderBase: string | null | undefined;
    async function wayfinderBaseFor(): Promise<string | null> {
        if (wayfinderBase !== undefined) return wayfinderBase;
        try {
            const wf = await import('@ar.io/wayfinder-core');
            const client = (wf as { createWayfinderClient: (opts: Record<string, unknown>) => { resolveUrl: (opts: { originalUrl: string }) => Promise<{ hostname: string; protocol: string }> } })
                .createWayfinderClient({ routingStrategy: 'composite-ping-random' });
            const resolved = await client.resolveUrl({ originalUrl: `https://arweave.net/${options.txId}` });
            wayfinderBase = resolved.hostname ? `${resolved.protocol}//${resolved.hostname}` : null;
        } catch {
            wayfinderBase = null;
        }
        if (wayfinderBase) console.warn(`[raw] wayfinder escalation lane ready — ${wayfinderBase.replace(/^https?:\/\//, '')}`);
        return wayfinderBase;
    }

    /** Inside the post-publish window arweave.net stays untouched. */
    function freshWindow(): boolean {
        return options.publishedAt !== undefined && now() - options.publishedAt < FRESH_WINDOW_MS;
    }

    function baseFor(): string {
        if (options.gatewayOverride === 'arweave') return options.gatewayBase.replace(/\/+$/, '');
        if (options.gatewayOverride === 'turbo') return options.freshGatewayBase.replace(/\/+$/, '');
        // Session health memory: while a fallback preference is fresh, ride
        // the gateway that last proved fast (a throttled arweave.net stops
        // taxing every read until the cooldown expires).
        if (gatewayPreference && now() < gatewayPreference.until) return gatewayPreference.base;
        return (freshWindow() ? options.freshGatewayBase : options.gatewayBase).replace(/\/+$/, '');
    }

    function bust(): string {
        // Turbo's CDN caches /raw ranges ~90 days — bust whenever serving
        // from turbo, not just inside the fresh window.
        if (baseFor().includes('turbo')) return `?cb=${(now() * 1000) % 1e9}`;
        return '';
    }

    /**
     * Placement from /raw response headers. Works for bundle items where
     * /tx/offset 400s, immediately after publish on the fresh gateway,
     * and any time later on arweave.net. data-offset may be absent on
     * some fresh-gateway responses — size still validates, txStart
     * resolves from the indexed gateway later. Stall-deadlined like the
     * range reads, with the same cross-gateway fallback outside the
     * fresh window (a pre-index placement 404 on arweave.net retries on
     * turbo, which serves the moment a publish lands).
     */
    async function resolvePlacement(): Promise<Placement> {
        if (placementResolved && placement) return placement;
        // Placement (txStart/size) is an immutable property of a
        // content-addressed tx — cached forever per tx id. The sentinel
        // read stays live: that one is the gateway-trust check.
        if (!options.noPlacementCache) {
            try {
                const cached = await localForage.getItem<{ txStart: number; size: number }>(`pd_dir_placement_${options.txId}`);
                if (cached && Number.isSafeInteger(cached.size) && cached.size > 0 && Number.isSafeInteger(cached.txStart)) {
                    placement = { txStart: cached.txStart, size: cached.size };
                    placementResolved = true;
                    servedSize = cached.size;
                    console.info(`[raw] placement cached (${cached.size} B) — probe skipped`);
                    return placement;
                }
            } catch { /* cache miss — probe */ }
        }
        const attempt = async (base: string): Promise<Placement> => {
            const t0 = now();
            const controller = new AbortController();
            // Progress watchdog — the placement probe is the request most
            // exposed to a stalling gateway (64 bytes should land
            // instantly), so its deadline is far shorter than a data
            // range's: fail over instead of holding the cold start.
            let timedOut = false;
            const watchdog = setTimeout(() => {
                timedOut = true;
                controller.abort();
            }, PROBE_DEADLINE_MS);
            try {
                const res = await fetchImpl(`${base}/raw/${options.txId}${bust()}`, {
                    headers: { Range: 'bytes=0-63' },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                if (res.status !== 206) throw new RawRangeError(`/raw placement probe → HTTP ${res.status}`);
                const contentRange = res.headers.get('content-range') ?? '';
                const total = Number(contentRange.split('/')[1] ?? NaN);
                if (!Number.isSafeInteger(total) || total <= 0) {
                    throw new RawRangeError(`/raw served no usable content-range (${contentRange})`);
                }
                const dataOffset = Number(res.headers.get('data-offset') ?? NaN);
                const next: Placement = {
                    txStart: Number.isSafeInteger(dataOffset) && dataOffset > 0 ? dataOffset + 1 : NaN,
                    size: total,
                };
                await res.body?.cancel();
                emitActivity({ gateway: base.replace(/^https?:\/\//, ''), kind: 'placement', start: 0, end: 63, bytes: 64, ms: Math.round(now() - t0) });
                return next;
            } catch (err) {
                if (timedOut) throw new RawRangeError('gateway progress timeout');
                console.warn(`[raw] placement probe failed on ${base.replace(/^https?:\/\//, '')}: ${err instanceof Error ? err.message : err}`);
                throw err;
            } finally {
                clearTimeout(watchdog);
            }
        };
        try {
            const t0 = now();
            const next = await attempt(baseFor());
            console.info(`[raw] ${baseFor().replace(/^https?:\/\//, '')} placement (64B) in ${Math.round(now() - t0)}ms`);
            if (Number.isSafeInteger(next.txStart)) {
                placement = next;
                placementResolved = true;
                void localForage.setItem(`pd_dir_placement_${options.txId}`, { txStart: next.txStart, size: next.size }).catch(() => { /* best-effort */ });
            }
            if (Number.isSafeInteger(next.size)) servedSize = next.size;
            return next;
        } catch (err) {
            if (freshWindow() || isAbort(err) || options.gatewayOverride) throw err;
            // The other gateway can answer placement when this one hasn't
            // indexed the tx yet (and its data-offset header when this one
            // withholds it). Pinned gateways don't fall back — that's the
            // point of pinning.
            const other = baseFor() === options.gatewayBase.replace(/\/+$/, '')
                ? options.freshGatewayBase.replace(/\/+$/, '')
                : options.gatewayBase.replace(/\/+$/, '');
            console.warn(`[raw] placement falling back to ${other.replace(/^https?:\/\//, '')} (${err instanceof Error ? err.message : err})`);
            try {
                const next = await attempt(other);
                if (Number.isSafeInteger(next.txStart)) {
                    placement = next;
                    placementResolved = true;
                }
                if (Number.isSafeInteger(next.size)) servedSize = next.size;
                preferGateway(other);
                return next;
            } catch (err2) {
                // The escalation lanes before the offline floor:
                // deterministic extras, then the AR.IO network — reached
                // only after both pinned gateways failed. Held bytes stay
                // LAST (they need no network at all).
                const otherPinned = baseFor() === options.gatewayBase.replace(/\/+$/, '')
                    ? options.freshGatewayBase.replace(/\/+$/, '')
                    : options.gatewayBase.replace(/\/+$/, '');
                const lanes = [
                    ...(options.fallbackGateways ?? []),
                    ...(options.wayfinderFallback === false ? [] : ['wayfinder'] as const),
                ];
                let lastErr: unknown = err2;
                for (const lane of lanes) {
                    const laneBase = lane === 'wayfinder' ? await wayfinderBaseFor() : lane.replace(/\/+$/, '');
                    if (!laneBase || laneBase === baseFor() || laneBase === otherPinned) continue;
                    console.warn(`[raw] placement escalating to ${laneBase.replace(/^https?:\/\//, '')}`);
                    try {
                        const next = await attempt(laneBase);
                        if (Number.isSafeInteger(next.txStart)) {
                            placement = next;
                            placementResolved = true;
                        }
                        if (Number.isSafeInteger(next.size)) servedSize = next.size;
                        preferGateway(laneBase);
                        return next;
                    } catch (laneErr) {
                        lastErr = laneErr;
                    }
                }
                // Both gateways unreachable — a held download store keeps
                // the reader usable OFFLINE: size from the store (block 0
                // held means the head can serve), txStart unknown (/chunk
                // paths degrade; the raw-path queries keep working and the
                // section attestations still catch corruption).
                const stored = options.sparseCache?.storedSize ? await options.sparseCache.storedSize().catch(() => 0) : 0;
                if (stored > 0) {
                    const next: Placement = { txStart: NaN, size: stored };
                    servedSize = stored;
                    placementResolved = false;
                    return next;
                }
                throw lastErr;
            }
        }
    }

    /** Abort-shaped failure. Cancellation ONLY when our own stall
     *  deadline did not fire — the caller classifies with deadlineFired. */
    function isAbort(err: unknown): boolean {
        return err instanceof Error && err.name === 'AbortError';
    }

    /**
     * Byte-range fetch: 206 asserted, exact delivery asserted, stall
     * deadline, external AbortSignal honored, onProgress streamed. The
     * first bytes sniff for an AO multipart envelope — a wrapped response
     * reroutes to /raw (which serves the bare item) before returning.
     * Sparse-cache first: a range fully covered by held download blocks
     * never touches the network; fetched ranges land in the store.
     */
    async function rangeGet(
        start: number,
        endInclusive: number,
        opts?: {
            signal?: AbortSignal;
            onProgress?: (received: number, total: number) => void;
            /** When provided, chunks stream to the consumer and rangeGet
             *  runs in CONSUME-ONLY mode: no whole-range assembly (the
             *  caller owns persistence), the return value is a zero-length
             *  marker. Awaiting each call bounds buffering to one chunk. */
            onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void;
            /** Retry once on the other gateway after a mid-window failure. */
            allowGatewayFallback?: boolean;
            /** Bypass the format-sentinel audit gate — for the sentinel's
             *  own read (awaiting the gate it constitutes deadlocks it). */
            skipAudit?: boolean;
        },
    ): Promise<Uint8Array> {
        const want = endInclusive - start + 1;
        if (want <= 0) throw new RawRangeError(`invalid range ${start}-${endInclusive}`);
        if (opts?.signal?.aborted) throw new RawRangeError('range read aborted');
        if (options.sparseCache) {
            const cached = await options.sparseCache.readRange(start, endInclusive).catch(() => null);
            if (cached && cached.byteLength === want) {
                opts?.onProgress?.(want, want);
                await opts?.onChunk?.(cached, want);
                return cached;
            }
        }
        // Held bytes served above; every NETWORK read waits out the
        // format-sentinel audit (set by the reader post-open) unless the
        // read IS the audit. A failed audit rejects reads loudly —
        // corruption is never served soft. Long gate waits are logged:
        // they name the audit as what a stalled page is waiting on.
        if (auditGate && !opts?.skipAudit) {
            const gateT0 = now();
            try {
                await auditGate;
            } catch (err) {
                console.warn(`[raw] audit gate rejected after ${Math.round(now() - gateT0)}ms — read refused`);
                throw err;
            }
            const waited = now() - gateT0;
            if (waited > 1000) console.warn(`[raw] audit gate held this read for ${Math.round(waited)}ms`);
        }
        /** True once THIS attempt's stall timer fired — the discriminator
         *  between "gateway too slow" (a failure, may fail over) and a
         *  caller's cancellation (never retried). Reset per attempt. */
        let deadlineFired = false;
        /** The window actually armed (re-arm switches small reads to 60s). */
        let armedDeadlineMs = 0;
        let t0 = 0;
        const attempt = async (base: string, bustQ: string, deadlineMs?: number): Promise<Uint8Array> => {
            // One controller drives everything: the stall deadline AND the
            // external signal bridge — protection stays armed even when a
            // caller passes its own signal. A throttled gateway that is
            // merely SLOW serves to completion on big reads (60s deadline,
            // re-armed on progress); small reads get a SHORT deadline — a
            // 64-byte probe taking 7s means the gateway is drips-feeding
            // us, and failing over beats crawling. Escalation lanes pass
            // their own cap.
            const controller = new AbortController();
            const onAbort = () => controller.abort();
            opts?.signal?.addEventListener('abort', onAbort, { once: true });
            const deadline = deadlineMs ?? (want <= SMALL_READ_BYTES ? SMALL_READ_DEADLINE_MS : RANGE_DEADLINE_MS);
            deadlineFired = false;
            armedDeadlineMs = deadline;
            let stalled: ReturnType<typeof setTimeout> | null = setTimeout(() => {
                deadlineFired = true;
                controller.abort();
            }, deadline);
            t0 = now();
            const host = base.replace(/^https?:\/\//, '');
            const finishLog = (bytes: number): void => {
                console.info(`[raw] ${host} ${start}-${endInclusive} (${(bytes / 1048576).toFixed(2)} MB) in ${Math.round(now() - t0)}ms`);
                emitActivity({ gateway: host, kind: 'range', start, end: endInclusive, bytes, ms: Math.round(now() - t0) });
            };
            try {
                const res = await fetchImpl(`${base}/raw/${options.txId}${bustQ}`, {
                    headers: { Range: `bytes=${start}-${endInclusive}` },
                    signal: controller.signal,
                    cache: 'no-store',
                });
                if (res.status !== 206) {
                    throw new RawRangeError(`expected 206 for bytes=${start}-${endInclusive}, got ${res.status}`);
                }
                // Streaming path; some runtimes (and older browsers) expose
                // no body stream — fall back to whole-buffer reads there.
                if (!res.body) {
                    const buf = new Uint8Array(await res.arrayBuffer());
                    if (buf.byteLength !== want) {
                        throw new RawRangeError(`range bytes=${start}-${endInclusive} delivered ${buf.byteLength}B of ${want}B`);
                    }
                    if (isMultipartEnvelope(buf.subarray(0, Math.min(256, buf.byteLength)))) {
                        throw new RawRangeError('/raw served a multipart envelope — gateway serving is broken');
                    }
                    finishLog(buf.byteLength);
                    opts?.onProgress?.(buf.byteLength, want);
                    if (opts?.onChunk) {
                        // Consume-only: the caller persists, not the store.
                        await opts.onChunk(buf, buf.byteLength);
                        return new Uint8Array(0);
                    }
                    await options.sparseCache?.writeRange(start, buf, servedSize).catch(() => {});
                    return buf;
                }
                const reader = res.body.getReader();
                const chunks: Uint8Array[] = [];
                let received = 0;
                let sniffed = false;
                try {
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (!sniffed) {
                            sniffed = true;
                            // AO envelope guard BEFORE anything consumes or
                            // persists: the plain data URL can wrap items;
                            // /raw never should — if it does, that's fatal.
                            if (isMultipartEnvelope(value.subarray(0, Math.min(256, value.byteLength)))) {
                                void reader.cancel().catch(() => {});
                                throw new RawRangeError('/raw served a multipart envelope — gateway serving is broken');
                            }
                        }
                        if (!opts?.onChunk) chunks.push(value);
                        received += value.byteLength;
                        if (stalled) {
                            // Bytes landed — reset the stall clock.
                            clearTimeout(stalled);
                            armedDeadlineMs = RANGE_DEADLINE_MS;
                            stalled = setTimeout(() => {
                                deadlineFired = true;
                                controller.abort();
                            }, RANGE_DEADLINE_MS);
                        }
                        opts?.onProgress?.(received, want);
                        // Awaiting the consumer both applies backpressure
                        // and serializes its writes against the stream.
                        await opts?.onChunk?.(value, received);
                    }
                } catch (err) {
                    // Abort (stall or external) surfaces here mid-stream.
                    // Classify: our deadline is a gateway failure (transport
                    // shape, may fail over); a caller's signal is a cancel.
                    void reader.cancel().catch(() => {});
                    if (controller.signal.aborted) {
                        if (deadlineFired) {
                            console.warn(`[raw] ${host} ${start}-${endInclusive} stalled — no progress within ${Math.round(armedDeadlineMs / 1000)}s`);
                            emitActivity({ gateway: host, kind: 'stall', start, end: endInclusive, bytes: 0, ms: Math.round(now() - t0) });
                            throw new RawRangeError('gateway stall deadline');
                        }
                        throw new RawRangeError('range read aborted');
                    }
                    throw err;
                }
                if (received !== want) {
                    void reader.cancel().catch(() => {});
                    throw new RawRangeError(`range bytes=${start}-${endInclusive} delivered ${received}B of ${want}B`);
                }
                if (opts?.onChunk) {
                    // Consume-only — no assembly, the caller owns persistence.
                    finishLog(received);
                    return new Uint8Array(0);
                }
                const bytes = new Uint8Array(received);
                let pos = 0;
                for (const chunk of chunks) {
                    bytes.set(chunk, pos);
                    pos += chunk.byteLength;
                }
                finishLog(bytes.byteLength);
                await options.sparseCache?.writeRange(start, bytes, servedSize).catch(() => {});
                return bytes;
            } finally {
                if (stalled) clearTimeout(stalled);
                opts?.signal?.removeEventListener('abort', onAbort);
            }
        };

        const base = baseFor();
        const bustQ = bust();
        try {
            return await attempt(base, bustQ);
        } catch (err) {
            // A caller's cancellation is never a gateway failure — no
            // cross-gateway retry for it. An AbortError with our deadline
            // flag set is the gateway stalling, not a cancel.
            if (opts?.signal?.aborted || (isAbort(err) && !deadlineFired)) {
                throw new RawRangeError('range read aborted');
            }
            // A deadline abort that reached fetch as a bare AbortError
            // (gateway slow to deliver HEADERS) is a stall like any
            // other — normalize to the transport shape so the fallback
            // below treats it as the failure it is.
            if (isAbort(err)) {
                const host = base.replace(/^https?:\/\//, '');
                console.warn(`[raw] ${host} ${start}-${endInclusive} stalled before the first byte`);
                emitActivity({ gateway: host, kind: 'stall', start, end: endInclusive, bytes: 0, ms: Math.round(now() - t0) });
                err = new RawRangeError('gateway stall deadline');
            }
            // Fresh-window CDN poisons, stalls, and transient edge failures
            // get one fallback attempt on the other gateway (never inside
            // the 30-min window — that would touch arweave.net; never when
            // pinned — that's the point of pinning).
            let lastErr: unknown = err;
            if (!freshWindow() && !options.gatewayOverride && opts?.allowGatewayFallback !== false) {
                const other = base === options.gatewayBase.replace(/\/+$/, '')
                    ? options.freshGatewayBase.replace(/\/+$/, '')
                    : options.gatewayBase.replace(/\/+$/, '');
                console.warn(`[raw] ${base.replace(/^https?:\/\//, '')} failed for ${start}-${endInclusive} (${err instanceof Error ? err.message : err}) — falling back to ${other.replace(/^https?:\/\//, '')}`);
                try {
                    const next = await attempt(other, `?cb=${(now() * 1000) % 1e9}`);
                    preferGateway(other);
                    return next;
                } catch (err2) {
                    // The fallback attempt classifies by the same rules —
                    // never leak a raw DOMException to callers.
                    if (opts?.signal?.aborted || (isAbort(err2) && !deadlineFired)) {
                        throw new RawRangeError('range read aborted');
                    }
                    lastErr = isAbort(err2) ? new RawRangeError('gateway stall deadline') : err2;
                }
            }
            // The escalation lanes: deterministic extras, then the AR.IO
            // network via Wayfinder as the LAST door. Reached only after
            // both pinned gateways failed their deadline budgets — the
            // happy path never contacts these, and the SDK lazy-imports
            // on first escalation. Each lane's attempt carries the tier's
            // deadline cap so a read still ends in a loud, honest
            // failure; bytes verify against the chunk-0 attestation
            // upstream no matter which lane served them.
            const otherPinned = base === options.gatewayBase.replace(/\/+$/, '')
                ? options.freshGatewayBase.replace(/\/+$/, '')
                : options.gatewayBase.replace(/\/+$/, '');
            const lanes = [
                ...(options.fallbackGateways ?? []),
                ...(options.wayfinderFallback === false ? [] : ['wayfinder'] as const),
            ];
            for (const lane of lanes) {
                if (opts?.signal?.aborted) throw new RawRangeError('range read aborted');
                const laneBase = lane === 'wayfinder' ? await wayfinderBaseFor() : lane.replace(/\/+$/, '');
                if (!laneBase || laneBase === base || laneBase === otherPinned) continue;
                console.warn(`[raw] escalating to ${laneBase.replace(/^https?:\/\//, '')} for ${start}-${endInclusive}`);
                try {
                    const next = await attempt(laneBase, `?cb=${(now() * 1000) % 1e9}`, WAYFINDER_DEADLINE_MS);
                    preferGateway(laneBase);
                    return next;
                } catch (laneErr) {
                    if (opts?.signal?.aborted || (isAbort(laneErr) && !deadlineFired)) {
                        throw new RawRangeError('range read aborted');
                    }
                    // A lane's stall or failure moves to the next lane;
                    // after the last one the original pinned failure is
                    // what surfaces.
                    lastErr = laneErr;
                }
            }
            throw lastErr;
        }
    }

    return { resolvePlacement, rangeGet, freshWindow, baseFor, bust, setAuditGate, txId: options.txId };
}

export type RawClient = ReturnType<typeof createRawClient>;
