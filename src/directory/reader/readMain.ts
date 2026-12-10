/**
 * Main-extract reader — opens a published APEX MAIN file over the wire
 * and answers queries with minimal byte transfer:
 *
 *   open            placement + head (header, table, chunk-0) — one window
 *   readSection     ONE /raw Range GET per section → decompress →
 *                   SHA-256 vs the chunk-0 attestation → session cache
 *   point lookup    ID_DIRECTORY binary search + TRACKS_OFFSETS + record
 *                   assembly across chunk servings
 *   resolve rowids  sorted-offset span merging over TRACKS — the
 *                   ≥512 KiB-contiguous rule: nearby rowids ride ONE
 *                   range GET instead of N
 *   artist detail   ARTISTS_FULL packed section: offset row + covering
 *                   blocks only — one full record out of a packed section
 *
 * Verification is bundling-free: every section's raw bytes hash against
 * the attestation carried in chunk-0, which itself arrived inside the
 * head window whose header/table were decoded (and whose served chunks
 * byte-verify against the local build when the owner still holds it).
 */

import {
    attestationByTag,
    binarySearchIdDirectory,
    decodeApexHeader,
    decodeArtistsSection,
    decodeChunk0,
    decodeIdDirectoryEntry,
    decodeJsonRecordAt,
    decodePostingsSection,
    getSectionEntry,
    idDirectoryCount,
    decompressSectionBody,
    decompressPackedSectionBody,
} from '../codec/decode.js';
import type { ApexHeader, CensusRowDecoded, Chunk0Decoded, PostingListDecoded, ArtistRecordDecoded } from '../codec/decode.js';
import { decompressFromBlocks, inflateRawBounded } from '../codec/blocks.js';
import { ApexCodec, ApexError, ERROR_CODES, SECTION_TAGS, BLOCK_SIZE_BYTES, readU32, readU64, writeU32, concatBytes } from '../codec/layout.js';
import type { SectionTableEntry } from '../codec/layout.js';
import { truncateSha256Key, truncateSha256TrackKey } from '../codec/keys.js';
import { sha256Bytes } from '../codec/merkle.js';
import { createRawClient, RawRangeError, type RawClient, type SparseCacheHooks } from './rawClient.js';
import { createPackedBlockMemo } from './packedBlockMemo.js';
import { openSearchIndex, rankedQuery, type SearchIndex } from './search.js';
import { createChunkClient, WEAVE_CHUNK_BYTES, type ChunkClient } from './chunkClient.js';
import {
    loadReadManifest,
    resetReadCache,
    readBlock,
    writeBlock,
} from './sessionCache.js';
import type { ReadManifest } from './sessionCache.js';
import type { DirectoryKind } from '../errors.js';
import localForage from 'localforage';

/** Sections at or under this size cache decoded-bytes-wise; the multi-MB
 *  record sections never do (they're queried by offset, not read whole). */
const SECTION_CACHE_MAX_BYTES = 4 * 1024 * 1024;
/** Default gap for merging nearby rowids into one range GET — overridable
 *  per reader (spanMergeGapBytes) because the right size depends on whether
 *  the gap bytes have value: in cached modes they land in the sparse
 *  download store (merging accumulates the download — big gap wins); in
 *  no-cache mode they're thrown away (small gap wins). */
const SPAN_MERGE_GAP_BYTES = 4 * 1024 * 1024;
/** The no-cache mode's gap — waste nothing. */
export const FRESH_SPAN_MERGE_GAP_BYTES = 512 * 1024;
/** Sanity bound for one merged span — chunk-reservation fetches (~5k
 *  rows ≈ 11 MB) always ride as ONE request, and the download fill's
 *  flanks were already unbounded streamed requests, so this only catches
 *  pathological mega-spans (a "genre" spanning the whole directory).
 *  Sized at the owner's 64 MB call; was 8 MiB — a Phase 5 memory bound
 *  sized for the compact-record era that the lossless flip made stale. */
const SPAN_MAX_BYTES = 64 * 1024 * 1024;
/** The format-sentinel verdict's TTL per tx id + gateway — the audited
 *  bytes are immutable and the chunk-0 attestation backstops real
 *  corruption, so a warm session re-audits at most daily. */
const SENTINEL_AUDIT_TTL_MS = 24 * 60 * 60 * 1000;

export interface MainExtractOptions {
    txId: string;
    gatewayBase: string;
    freshGatewayBase: string;
    publishedAt?: number;
    /** Pin every read to one gateway — disables the 30-min rule and
     *  cross-gateway fallback (the demo's gateway control). */
    gatewayOverride?: 'arweave' | 'turbo';
    /** Expected total size; mismatch with the served size throws. */
    expectedSize?: number;
    /** The owner's locally built bytes — served chunks byte-verify. */
    localBytes?: Uint8Array;
    /** Sparse download store hooks (browse-is-download) — held ranges
     *  serve with zero network; fetched ranges land as grid blocks. */
    sparseCache?: SparseCacheHooks;
    /** Gap threshold for merging nearby rowids into one range GET
     *  (defaults to SPAN_MERGE_GAP_BYTES). */
    spanMergeGapBytes?: number;
    fetchImpl?: typeof fetch;
    now?: () => number;
    /** Deterministic escalation lanes after both pinned gateways fail —
     *  passed through to the raw client (never contacted on the happy
     *  path). */
    fallbackGateways?: string[];
    /** The last-resort AR.IO Wayfinder tier (default ON, lazy-imported
     *  on first escalation) — passed through to the raw client. */
    wayfinderFallback?: boolean;
    /** Session-cache reads (default true). */
    useCache?: boolean;
    /** Packed block session-memo byte cap — tests shrink it to pin the
     *  LRU eviction. Default 8 MiB (blocks are ≤64 KiB inflated). */
    packedMemoCapBytes?: number;
    /** Session-cache namespace — which extract kind this reader serves.
     *  Main (default) and playlist readers partition the cache so both
     *  can run concurrently. */
    kind?: DirectoryKind;
    /** Refuse txs whose header kind byte differs (crossed state records
     *  or a mistyped tx id must fail honestly, never serve the wrong
     *  directory). Undefined = no check (the legacy behavior). */
    expectedKind?: number;
}

export interface TrackCountInfo {
    trackCount: number;
    artistCount: number;
    playlistCount: number;
    genreCount: number;
}

export interface OpenedExtract {
    header: ApexHeader;
    chunk0: Chunk0Decoded;
    census: CensusRowDecoded[];
    counts: TrackCountInfo;
    /** Total served size in bytes. */
    size: number;
    /** True when the head byte-verified against the owner's local build. */
    headVerified: boolean;
    /** Section table lookup helper. */
    entry(tag: number): SectionTableEntry | undefined;
    attestation(tag: number): Uint8Array | undefined;
}

export interface FetchedSection {
    tag: number;
    /** Decompressed raw section bytes (attested). */
    raw: Uint8Array;
    bytesOnDisk: number;
    fromCache: boolean;
    ms: number;
}

export class ExtractReadError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ExtractReadError';
    }
}

export function createMainExtractReader(options: MainExtractOptions) {
    const raw: RawClient = createRawClient(options);
    // The chunk client needs the served size, which only placement
    // reveals — mutate the shared options object once it lands.
    const chunkOptions: { size: number; localBytes?: Uint8Array; fetchImpl?: typeof fetch } = {
        size: 0,
        localBytes: options.localBytes,
        fetchImpl: options.fetchImpl,
    };
    const chunk: ChunkClient = createChunkClient(raw, chunkOptions);
    const useCache = options.useCache !== false;

    let manifest: OpenedExtract | null = null;
    let openInflight: Promise<OpenedExtract> | null = null;
    let size = 0;
    let cacheManifest: ReadManifest | null = null;
    /** The format-sentinel audit — set during open; every network range
     *  read (rawClient's audit gate) awaits it once set. */
    let sentinelAudit: Promise<void> | null = null;
    const singleFlight = new Map<string, Promise<Uint8Array>>();
    /** Per-reader decoded-section memo — sits in front of the session
     *  cache so repeated reads of a small section (the artists wall's
     *  pages, track offsets) cost ONE fetch per reader lifetime. In
     *  no-cache mode the reader lives for one burst, so this is burst-local
     *  memory, not a persistent cache. Sections over the cache-size cap
     *  never enter it. */
    const sectionMemo = new Map<number, Uint8Array>();

    // ---- HEAD ------------------------------------------------------------

    /** Head bytes = header + table + chunk-0 payload (≤ budget + slack). */
    async function readHead(): Promise<Uint8Array> {
        const placement = await raw.resolvePlacement();
        size = placement.size;
        chunkOptions.size = size;
        if (options.expectedSize !== undefined && options.expectedSize !== size) {
            throw new ExtractReadError(`served size ${size} != expected ${options.expectedSize}`);
        }
        // The chunk-0 region is budget-capped; +64 KiB covers header+table
        // growth headroom. Larger published regions still work — a second
        // range read tops up once the header names chunk0End.
        const headLen = Math.min(64 * 1024 + 200 * 1024, size);
        let head = await raw.rangeGet(0, headLen - 1);
        const header = decodeApexHeader(head);
        // A hostile/corrupt header naming a chunk-0 region past the file's
        // end must not trick the top-up into buffering the whole file.
        if (header.chunk0End > size) {
            throw new ExtractReadError(`header chunk-0 region ${header.chunk0End} exceeds the served size ${size}`);
        }
        if (header.chunk0End > head.byteLength) {
            const topUp = Math.min(header.chunk0End, size);
            const rest = await raw.rangeGet(head.byteLength, topUp - 1);
            head = concatBytes([head, rest]);
        }
        return head.subarray(0, Math.min(header.chunk0End, head.byteLength));
    }

    /** Opens the extract: head decode, census, counts, attestation map. */
    async function open(): Promise<OpenedExtract> {
        if (manifest) return manifest;
        if (openInflight) return openInflight;
        openInflight = doOpen();
        try {
            return await openInflight;
        } finally {
            openInflight = null;
        }
    }

    async function doOpen(): Promise<OpenedExtract> {
        let headBytes: Uint8Array | null = null;
        if (useCache) {
            cacheManifest = await loadReadManifest(options.txId, options.kind ?? 'main');
            if (!cacheManifest) cacheManifest = await resetReadCache(options.txId, 0, options.kind ?? 'main');
            headBytes = await readBlock(cacheManifest, 'head');
            // A corrupted cached head must never poison open — decode it
            // defensively and fall through to a fresh fetch on failure.
            if (headBytes) {
                try {
                    const probe = decodeApexHeader(headBytes);
                    const probeEntry = getSectionEntry(probe, SECTION_TAGS.CHUNK0);
                    if (probeEntry) decodeChunk0(readSectionOnDiskLocal(headBytes, probeEntry));
                } catch {
                    headBytes = null;
                }
            }
        }
        let head: Uint8Array;
        let headVerified = false;
        if (headBytes) {
            head = headBytes;
            const placement = await raw.resolvePlacement();
            size = placement.size;
            chunkOptions.size = size;
            if (options.expectedSize !== undefined && options.expectedSize !== size) {
                throw new ExtractReadError(`served size ${size} != expected ${options.expectedSize}`);
            }
        } else {
            head = await readHead();
        }
        // Gates run BEFORE the head lands in the session cache — a refused
        // tx (wrong kind, foreign build) must never persist bytes that can
        // never serve (the fresh head's write follows these checks).
        const header = decodeApexHeader(head);
        if (options.expectedKind !== undefined && header.kind !== options.expectedKind) {
            throw new ExtractReadError(`this tx is a kind-${header.kind} extract, not the kind-${options.expectedKind} directory this reader serves`);
        }
        // When the owner's local build is held, the head must byte-match
        // it — a mismatch means the published tx and the local copy are
        // DIFFERENT builds, and no downstream comparison can be trusted.
        if (options.localBytes && head.byteLength <= options.localBytes.byteLength) {
            let differs = false;
            for (let i = 0; i < head.byteLength; i++) {
                if (head[i] !== options.localBytes[i]) {
                    differs = true;
                    break;
                }
            }
            if (differs) {
                throw new ExtractReadError('published head bytes differ from the local build — the published extract and your local copy are different builds; republish with the current app before querying');
            }
            headVerified = true;
        }
        if (!headBytes && useCache && cacheManifest) await writeBlock(cacheManifest, 'head', head);

        const chunk0Entry = getSectionEntry(header, SECTION_TAGS.CHUNK0);
        if (!chunk0Entry) throw new ExtractReadError('no CHUNK0 table entry');
        const chunk0 = decodeChunk0(readSectionOnDiskLocal(head, chunk0Entry));
        const attestations = attestationByTag(header, chunk0);
        const census = chunk0.census ?? [];
        const counts: TrackCountInfo = {
            trackCount: chunk0.counts?.trackCount ?? 0,
            artistCount: chunk0.counts?.artistCount ?? 0,
            playlistCount: chunk0.counts?.playlistCount ?? 0,
            genreCount: chunk0.counts?.genreCount ?? census.length,
        };
        // Format sentinel: the TRACKS section must OPEN with a sane u32
        // record length (0 < len ≤ section size). Extracts from before the
        // full-record upgrade carry compact bitstream records whose first
        // u32 reads as garbage — refuse with an actionable error instead
        // of a cryptic decode failure at every query. The gate is ARMED
        // BEFORE the sentinel's own read starts, and that read is
        // gate-exempt — otherwise the sentinel would await its own
        // promise (the sparse-read suspension opens exactly that window)
        // and deadlock every network read behind it. The verdict carries
        // a TTL per tx+gateway: the audited bytes are immutable, the
        // attestation backstop catches real corruption, and a warm
        // session shouldn't stall on a 64-byte audit.
        const tracksEntry = getSectionEntry(header, SECTION_TAGS.TRACKS);
        if (tracksEntry && counts.trackCount > 0) {
            const auditKey = `pd_dir_sentinel_${options.txId}_${raw.baseFor().replace(/^https?:\/\//, '')}`;
            let skipLive = false;
            try {
                const last = await localForage.getItem<{ verifiedAt: number }>(auditKey);
                if (last && Number.isFinite(last.verifiedAt) && Date.now() - last.verifiedAt < SENTINEL_AUDIT_TTL_MS) {
                    skipLive = true;
                }
            } catch { /* audit live on storage failure */ }
            if (skipLive) {
                sentinelAudit = Promise.resolve();
                raw.setAuditGate?.(sentinelAudit);
                console.info('[reader] sentinel audit fresh (24h TTL) — skipped');
            } else {
                let resolveAudit: () => void = () => {};
                let rejectAudit: (err: Error) => void = () => {};
                sentinelAudit = new Promise<void>((resolve, reject) => {
                    resolveAudit = resolve;
                    rejectAudit = reject;
                });
                sentinelAudit.catch((err) => {
                    console.error('[reader] format sentinel FAILED — network reads will error until this passes:', err instanceof Error ? err.message : err);
                });
                raw.setAuditGate?.(sentinelAudit);
                void (async () => {
                    // Transport failures (a stalled gateway) retry with
                    // backoff while the gate stays PENDING — reads wait
                    // honestly instead of this 64-byte check bricking the
                    // reader for the session. A structural verdict rejects
                    // immediately: a format violation is not transient.
                    const backoffMs = [2000, 8000];
                    for (let attempt = 0; ; attempt += 1) {
                        try {
                            const first64 = await raw.rangeGet(tracksEntry.offset, tracksEntry.offset + 63, { skipAudit: true });
                            if (tracksEntry.codec === ApexCodec.RAW) {
                                const firstLen = readU32(first64, 0);
                                if (firstLen <= 0 || firstLen > tracksEntry.compLen) {
                                    throw new ExtractReadError('this extract predates the lossless full-record format — its TRACKS section is not readable by this app. Republish with the current app (Test Lab: Build + Publish, or the Directory Uploader).');
                                }
                            } else {
                                // Packed TRACKS (generative): the section opens with
                                // the u64 offset prefix — record 0 must start at
                                // content offset 0.
                                if (readU64(first64, 0) !== 0) {
                                    throw new ExtractReadError('packed TRACKS framing is inconsistent — the first offset entry is not zero');
                                }
                            }
                            void localForage.setItem(auditKey, { verifiedAt: Date.now() }).catch(() => { /* best-effort */ });
                            resolveAudit();
                            return;
                        } catch (err) {
                            const retryable = err instanceof RawRangeError && attempt < backoffMs.length;
                            if (!retryable) {
                                rejectAudit(err instanceof Error ? err : new ExtractReadError(String(err)));
                                return;
                            }
                            console.warn(`[reader] sentinel audit transport failure — retrying in ${backoffMs[attempt] / 1000}s:`, err.message);
                            await new Promise((r) => setTimeout(r, backoffMs[attempt]));
                        }
                    }
                })();
            }
        }
        manifest = {
            header,
            chunk0,
            census,
            counts,
            size,
            headVerified,
            entry: (tag: number) => getSectionEntry(header, tag),
            attestation: (tag: number) => attestations.get(tag),
        };
        return manifest;
    }

    // ---- SECTIONS --------------------------------------------------------

    /** Slices a section body from bytes already fully in memory. */
    function readSectionOnDiskLocal(fileBytes: Uint8Array, entry: SectionTableEntry): Uint8Array {
        return fileBytes.subarray(entry.offset, entry.offset + entry.compLen);
    }

    /**
     * ONE range GET over the section's on-disk bytes → decompress by
     * codec → SHA-256 vs attestation → session cache for small sections.
     * Single-flight: concurrent callers share the fetch.
     */
    async function readSectionRaw(tag: number): Promise<FetchedSection> {
        const opened = await open();
        const entry = opened.entry(tag);
        if (!entry) throw new ExtractReadError(`no section 0x${tag.toString(16)} in this extract`);

        const cacheKey = `sec_${tag.toString(16)}`;
        const t0 = options.now?.() ?? Date.now();
        const memoized = sectionMemo.get(tag);
        if (memoized) {
            return { tag, raw: memoized, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
        }
        if (useCache && cacheManifest) {
            const cached = await readBlock(cacheManifest, cacheKey);
            if (cached) {
                const att = opened.attestation(tag);
                if (att) {
                    // Cached bytes are trusted only while they still hash
                    // clean — a silently corrupted cache entry fails here
                    // and falls through to a fresh fetch.
                    const hex = toHex(await sha256Bytes(cached));
                    if (hex === toHex(att)) {
                        return { tag, raw: cached, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
                    }
                } else {
                    return { tag, raw: cached, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
                }
            }
        }

        let inflight = singleFlight.get(cacheKey);
        if (!inflight) {
            inflight = (async (): Promise<Uint8Array> => {
                const onDisk = await raw.rangeGet(entry.offset, entry.offset + entry.compLen - 1);
                const decompressed = await decompressSection(tag, entry, onDisk);
                const att = opened.attestation(tag);
                if (att) {
                    const hex = toHex(await sha256Bytes(decompressed));
                    if (hex !== toHex(att)) {
                        throw new ExtractReadError(`section 0x${tag.toString(16)} sha-256 ${hex.slice(0, 16)}… != attested ${toHex(att).slice(0, 16)}…`);
                    }
                }
                return decompressed;
            })();
            singleFlight.set(cacheKey, inflight);
            try {
                const rawBytes = await inflight;
                if (rawBytes.byteLength <= SECTION_CACHE_MAX_BYTES) {
                    sectionMemo.set(tag, rawBytes);
                    if (useCache && cacheManifest) {
                        await writeBlock(cacheManifest, cacheKey, rawBytes);
                    }
                }
                return { tag, raw: rawBytes, bytesOnDisk: entry.compLen, fromCache: false, ms: (options.now?.() ?? Date.now()) - t0 };
            } finally {
                // Clear on failure too — a poisoned entry would rethrow the
                // same error on every retry until reload.
                singleFlight.delete(cacheKey);
            }
        }
        const result = await inflight;
        return { tag, raw: result, bytesOnDisk: entry.compLen, fromCache: false, ms: (options.now?.() ?? Date.now()) - t0 };
    }

    async function decompressSection(tag: number, entry: SectionTableEntry, onDisk: Uint8Array): Promise<Uint8Array> {
        // Packed sections carry their own [prefix][blocks][index] layout;
        // the attestation covers prefix + decompressed content.
        if (tag === SECTION_TAGS.PLAYLISTS_FULL || tag === SECTION_TAGS.ARTISTS_FULL) {
            const count = tag === SECTION_TAGS.ARTISTS_FULL
                ? (await open()).counts.artistCount
                : (await open()).counts.playlistCount;
            const { prefix, content } = await decompressPackedSectionBody(entry, onDisk, count * 8);
            return concatBytes([prefix, content]);
        }
        if (tag === SECTION_TAGS.TRACKS && entry.codec !== ApexCodec.RAW) {
            // Packed TRACKS (generative): same framing, prefix = count × 8.
            // NOTE the returned shape is [prefix][content] — the attestation
            // subject — NOT the bare record stream; record decoding goes
            // through the packed accessor paths, never this output.
            const { prefix, content } = await decompressPackedSectionBody(entry, onDisk, (await open()).counts.trackCount * 8);
            return concatBytes([prefix, content]);
        }
        return decompressSectionBody(entry, onDisk);
    }

    // ---- TRACKS ----------------------------------------------------------

    /**
     * PACKED TRACKS framing (codec-1 TRACKS — the generative kind): the
     * record stream ships as [u64 offset prefix × count][deflate blocks]
     * [block index], so a record resolve fetches covering blocks instead
     * of raw slices. Memoized per reader — immutable for the file's life.
     */
    interface PackedTracksFraming {
        /** count×4 readU32-compatible offsets, synthesized from the u64 prefix. */
        offsetsU32: Uint8Array;
        contentRawLen: number;
        blocks: { diskStart: number; diskEnd: number; rawStart: number; rawLen: number }[];
    }
    let packedTracks: PackedTracksFraming | null = null;
    let packedTracksInflight: Promise<PackedTracksFraming> | null = null;

    async function packedTracksFraming(tracksEntry: SectionTableEntry, count: number): Promise<PackedTracksFraming> {
        if (packedTracks) return packedTracks;
        // Single-flight: estimate + resolve race on a cold reader — the
        // framing's two range GETs (opposite ends of the section) must not
        // duplicate (same discipline as readSectionRaw's single-flight).
        if (packedTracksInflight) return packedTracksInflight;
        packedTracksInflight = (async () => {
            const prefixLen = count * 8;
            if (tracksEntry.blockIndexOffset < tracksEntry.offset + prefixLen) {
                throw new ExtractReadError('packed TRACKS framing is inconsistent — the block index starts inside the offset prefix');
            }
            const tableBytes = await verifiedRange(tracksEntry.offset, tracksEntry.offset + prefixLen - 1);
            const indexStart = tracksEntry.blockIndexOffset - tracksEntry.offset;
            const indexLen = tracksEntry.blockCount * 8;
            const indexBytes = await verifiedRange(tracksEntry.offset + indexStart, tracksEntry.offset + indexStart + indexLen - 1);
            const offsetsU32 = new Uint8Array(count * 4);
            const blocks: PackedTracksFraming['blocks'] = [];
            let diskPos = prefixLen;
            let rawPos = 0;
            for (let i = 0; i < tracksEntry.blockCount; i++) {
                const compLen = readU32(indexBytes, i * 8);
                const blockRawLen = readU32(indexBytes, i * 8 + 4);
                // Encoder invariant — the DECLARED length is checked here;
                // the inflate itself is byte-budgeted (inflateRawBounded),
                // since a hostile index can declare honest sizes over a
                // maximal-ratio stream.
                if (blockRawLen > BLOCK_SIZE_BYTES) {
                    throw new ExtractReadError(`block ${i} declares ${blockRawLen} raw bytes, over the ${BLOCK_SIZE_BYTES} block size`);
                }
                blocks.push({
                    diskStart: tracksEntry.offset + diskPos,
                    diskEnd: tracksEntry.offset + diskPos + compLen,
                    rawStart: rawPos,
                    rawLen: blockRawLen,
                });
                diskPos += compLen;
                rawPos += blockRawLen;
            }
            // Placement invariants: the blocks must tile exactly the content
            // between the prefix and the index, and the declared rawLen must
            // be prefix + content — structural refuse, not a downstream
            // transport/deflate mystery.
            if (tracksEntry.offset + diskPos !== tracksEntry.blockIndexOffset) {
                throw new ExtractReadError('packed TRACKS framing is inconsistent — blocks do not end at the block index');
            }
            if (prefixLen + rawPos !== tracksEntry.rawLen) {
                throw new ExtractReadError('packed TRACKS framing is inconsistent — content length disagrees with the section table');
            }
            for (let i = 0; i < count; i++) {
                const off = readU64(tableBytes, i * 8);
                if (off > 0xFFFFFFFF) throw new ExtractReadError(`packed record offset at ${i} exceeds the u32 record space`);
                writeU32(offsetsU32, i * 4, off);
            }
            const framing: PackedTracksFraming = { offsetsU32, contentRawLen: rawPos, blocks };
            packedTracks = framing;
            return framing;
        })().finally(() => { packedTracksInflight = null; });
        return packedTracksInflight;
    }

    /** Contiguous covering blocks of the logical content range [from, to),
     *  grouped into coalesced runs — one range GET per run. */
    function packedBlockRuns(
        framing: PackedTracksFraming,
        from: number,
        to: number,
    ): { diskStart: number; diskEnd: number; blocks: PackedTracksFraming['blocks'] }[] {
        const covering = framing.blocks.filter(b => b.rawStart < to && b.rawStart + b.rawLen > from);
        if (covering.length === 0) throw new ExtractReadError(`no packed blocks cover the record range [${from}, ${to})`);
        const runs: { diskStart: number; diskEnd: number; blocks: PackedTracksFraming['blocks'] }[] = [];
        for (const block of covering) {
            const last = runs[runs.length - 1];
            if (last && last.diskEnd === block.diskStart) {
                last.diskEnd = block.diskEnd;
                last.blocks.push(block);
            } else {
                runs.push({ diskStart: block.diskStart, diskEnd: block.diskEnd, blocks: [block] });
            }
        }
        return runs;
    }

    // Packed block session memo — the shared factory, fed by verifiedRange
    // so memo-misses keep the byte-compare verification on first fetch.
    const packedBlocks = createPackedBlockMemo({ capBytes: options.packedMemoCapBytes });
    // ARTISTS_FULL framing memos — the offset prefix and block index are
    // immutable for the file's life; a repeat artist-detail click fetches
    // only its covering blocks, never the framing.
    let artistPrefixMemo: Uint8Array | null = null;
    let artistIndexMemo: Uint8Array | null = null;

    /** Inflates a coalesced block run into the logical byte union through
     *  the session memo — memo-held blocks splice in wire-free, concurrent
     *  identical runs share one fetch. */
    async function inflateBlockRun(run: { diskStart: number; diskEnd: number; blocks: PackedTracksFraming['blocks'] }): Promise<Uint8Array> {
        return packedBlocks.inflateRun(run, verifiedRange);
    }

    /** TRACKS_OFFSETS (cached — a few hundred KB) → u32 offset per rowid.
     *  Packed TRACKS synthesizes the same table from its u64 prefix. */
    async function trackOffsets(): Promise<Uint8Array> {
        const opened = await open();
        const tracksEntry = opened.entry(SECTION_TAGS.TRACKS);
        if (!tracksEntry) throw new ExtractReadError('no TRACKS section');
        if (tracksEntry.codec !== ApexCodec.RAW) {
            return (await packedTracksFraming(tracksEntry, opened.counts.trackCount)).offsetsU32;
        }
        const fetched = await readSectionRaw(SECTION_TAGS.TRACKS_OFFSETS);
        return fetched.raw;
    }

    /**
     * Range read with the strongest available check: when the owner's
     * local build is held, served bytes byte-compare against it. Record
     * reads are slices — they can't hash against the whole-section
     * attestation — so this is their verification.
     */
    async function verifiedRange(start: number, endInclusive: number): Promise<Uint8Array> {
        const bytes = await raw.rangeGet(start, endInclusive);
        if (options.localBytes) {
            const compareLen = Math.min(bytes.byteLength, options.localBytes.byteLength - start);
            if (compareLen > 0) {
                for (let i = 0; i < compareLen; i++) {
                    if (bytes[i] !== options.localBytes[start + i]) {
                        throw new ExtractReadError(`served bytes differ from the local build at file offset ${start + i}`);
                    }
                }
            }
        }
        return bytes;
    }

    /**
     * One full track record by rowid: directory reads + record assembly.
     * RAW TRACKS (main) assembles across chunk servings (records are JSON
     * and can span chunks); PACKED TRACKS (generative) fetches the record's
     * covering blocks coalesced into ONE range GET and inflates locally.
     */
    async function getTrackByRowid(rowid: number): Promise<Record<string, unknown>> {
        const opened = await open();
        const tracksEntry = opened.entry(SECTION_TAGS.TRACKS);
        if (!tracksEntry) throw new ExtractReadError('no TRACKS section');
        if (tracksEntry.codec !== ApexCodec.RAW) {
            const framing = await packedTracksFraming(tracksEntry, opened.counts.trackCount);
            if (rowid < 0 || rowid >= opened.counts.trackCount) throw new ExtractReadError(`rowid ${rowid} out of range`);
            const start = readU32(framing.offsetsU32, rowid * 4);
            const end = rowid + 1 < opened.counts.trackCount
                ? readU32(framing.offsetsU32, (rowid + 1) * 4)
                : framing.contentRawLen;
            // Packed blocks tile the content contiguously and sit back-to-back
            // on disk, so one record's covering blocks always form ONE run —
            // anything else is a framing fault, refused before any inflate.
            const runs = packedBlockRuns(framing, start, end);
            if (runs.length > 1) {
                throw new ExtractReadError(`record ${rowid} spans multiple block runs — packed framing is inconsistent`);
            }
            const content = await inflateBlockRun(runs[0]);
            const localStart = start - runs[0].blocks[0].rawStart;
            const { record } = decodeJsonRecordAt(content, localStart);
            return record as Record<string, unknown>;
        }
        const offsets = await trackOffsets();
        if (rowid < 0 || rowid * 4 + 4 > offsets.byteLength) throw new ExtractReadError(`rowid ${rowid} out of range`);
        const recordOffset = readU32(offsets, rowid * 4);
        const nextOffset = rowid + 1 < opened.counts.trackCount
            ? readU32(offsets, (rowid + 1) * 4)
            : tracksEntry.compLen;
        return readRecordSpan(tracksEntry, recordOffset, nextOffset);
    }

    /** Reads [start,end) within the TRACKS body and parses one record. */
    async function readRecordSpan(tracksEntry: SectionTableEntry, start: number, end: number): Promise<Record<string, unknown>> {
        const bodyOffset = tracksEntry.offset + start;
        const want = end - start;
        // One range GET usually does it; a multi-MB record would exceed the
        // single-serving path, so chunk-walk as the probe did.
        if (want <= WEAVE_CHUNK_BYTES * 2) {
            const bytes = await verifiedRange(bodyOffset, bodyOffset + want - 1);
            const { record } = decodeJsonRecordAt(bytes, 0);
            return record as Record<string, unknown>;
        }
        let sliceStart = bodyOffset;
        const parts: Uint8Array[] = [];
        for (let attempt = 0; attempt < 16; attempt++) {
            const { bytes, fileStart } = await chunk.fetchChunkAt(sliceStart);
            const slice = bytes.subarray(Math.max(0, sliceStart - fileStart));
            parts.push(slice);
            const joined = parts.length === 1 ? slice : concatBytes(parts);
            try {
                const { record } = decodeJsonRecordAt(joined, 0);
                return record as Record<string, unknown>;
            } catch (err) {
                if (!(err instanceof ApexError) || err.code !== ERROR_CODES.TRUNCATED) throw err;
                sliceStart = fileStart + bytes.byteLength;
            }
        }
        throw new ExtractReadError(`record at body offset ${start} never completed across ${parts.length} servings`);
    }

    /**
     * Resolves MANY rowids with minimal requests: sort, merge into spans
     * (gap ≤ 512 KiB, span ≤ 8 MiB), ONE range GET per span, split into
     * records locally by the u32 prefixes. Returns records indexed by
     * input position.
     */
    async function resolveTrackRowids(
        rowids: number[],
        onProgress?: (done: number, total: number) => void,
    ): Promise<Record<string, unknown>[]> {
        const opened = await open();
        const tracksEntry = opened.entry(SECTION_TAGS.TRACKS);
        if (!tracksEntry) throw new ExtractReadError('no TRACKS section');
        if (rowids.length === 0) return [];
        const packed = tracksEntry.codec !== ApexCodec.RAW
            ? await packedTracksFraming(tracksEntry, opened.counts.trackCount)
            : null;
        const offsets = packed ? packed.offsetsU32 : await trackOffsets();
        const count = opened.counts.trackCount;

        const unique = Array.from(new Set(rowids)).filter(id => id >= 0 && id < count);
        const starts = new Map<number, number>();
        const ends = new Map<number, number>();
        // The sentinel end is CONTENT space: raw TRACKS = the section body;
        // packed TRACKS = the decompressed record stream (compLen counts
        // prefix + compressed blocks — a different space entirely).
        const contentEnd = packed ? packed.contentRawLen : tracksEntry.compLen;
        for (const rowid of unique) {
            starts.set(rowid, readU32(offsets, rowid * 4));
            ends.set(rowid, rowid + 1 < count ? readU32(offsets, (rowid + 1) * 4) : contentEnd);
        }
        const sorted = [...unique].sort((a, b) => starts.get(a)! - starts.get(b)!);

        interface Span { from: number; to: number; rowids: number[] }
        const spans: Span[] = [];
        for (const rowid of sorted) {
            const start = starts.get(rowid)!;
            const end = ends.get(rowid)!;
            const last = spans[spans.length - 1];
            if (
                last &&
                start - last.to <= (options.spanMergeGapBytes ?? SPAN_MERGE_GAP_BYTES) &&
                end - last.from <= SPAN_MAX_BYTES
            ) {
                last.to = end;
                last.rowids.push(rowid);
            } else {
                spans.push({ from: start, to: end, rowids: [rowid] });
            }
        }

        const recordAt = new Map<number, Record<string, unknown>>();
        let done = 0;
        // Spans fetch through a small worker pool. Dense genres resolve as
        // one big contiguous span; a NICHE tagged genre is one or two
        // tracks per artist, dispersed across the artist-sorted file —
        // dozens of small regions — and fetching those serially is latency
        // × regions. The lab's rate ramp proved 8-way parallel chunk
        // fetches with zero gateway errors; 6-wide keeps the same margin.
        const SPAN_FETCH_CONCURRENCY = 6;
        let nextSpan = 0;
        const worker = async (): Promise<void> => {
            while (nextSpan < spans.length) {
                const span = spans[nextSpan++];
                let bytes: Uint8Array;
                let contentStart: number;
                if (packed) {
                    // Packed TRACKS: the logical span maps to its covering
                    // block run (blocks tile the content contiguously and
                    // sit back-to-back — one run, one range GET), inflated
                    // locally; wire bytes are the COMPRESSED blocks.
                    const runs = packedBlockRuns(packed, span.from, span.to);
                    if (runs.length > 1) {
                        throw new ExtractReadError(`span [${span.from}, ${span.to}) spans multiple block runs — packed framing is inconsistent`);
                    }
                    bytes = await inflateBlockRun(runs[0]);
                    contentStart = runs[0].blocks[0].rawStart;
                } else {
                    bytes = await verifiedRange(
                        tracksEntry.offset + span.from,
                        tracksEntry.offset + span.to - 1,
                    );
                    contentStart = span.from;
                }
                for (const rowid of span.rowids) {
                    const localStart = starts.get(rowid)! - contentStart;
                    const { record } = decodeJsonRecordAt(bytes, localStart);
                    recordAt.set(rowid, record as Record<string, unknown>);
                    done += 1;
                    onProgress?.(done, unique.length);
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(SPAN_FETCH_CONCURRENCY, spans.length) }, worker));
        return rowids.map(id => recordAt.get(id) ?? ({} as Record<string, unknown>));
    }

    /**
     * Pre-flight estimate — how many merged-range requests and bytes a
     * rowid resolve WILL cost, computed from the offsets table we already
     * hold. Zero network beyond the (memoized) offsets read. The UI shows
     * this before/while a resolve runs so the request count is known up
     * front.
     */
    async function estimateSpanRequests(rowids: number[]): Promise<{ requests: number; bytes: number; firstSpanTracks: number }> {
        const opened = await open();
        const tracksEntry = opened.entry(SECTION_TAGS.TRACKS);
        if (!tracksEntry) throw new ExtractReadError('no TRACKS section');
        if (rowids.length === 0) return { requests: 0, bytes: 0, firstSpanTracks: 0 };
        const packed = tracksEntry.codec !== ApexCodec.RAW
            ? await packedTracksFraming(tracksEntry, opened.counts.trackCount)
            : null;
        const offsets = packed ? packed.offsetsU32 : await trackOffsets();
        const count = opened.counts.trackCount;
        const gap = options.spanMergeGapBytes ?? SPAN_MERGE_GAP_BYTES;
        const contentEnd = packed ? packed.contentRawLen : tracksEntry.compLen;
        const unique = Array.from(new Set(rowids)).filter(id => id >= 0 && id < count);
        const sorted = unique
            .map(id => ({
                start: readU32(offsets, id * 4),
                end: id + 1 < count ? readU32(offsets, (id + 1) * 4) : contentEnd,
            }))
            .sort((a, b) => a.start - b.start);
        let requests = 0;
        let bytes = 0;
        // Tracks covered by the FIRST span — one request's yield, the
        // stop-rule's page size for scattered regions.
        let firstSpanTracks = 0;
        let curFrom = -1;
        let curTo = -1;
        let curTracks = 0;
        const closeSpan = (): void => {
            requests += 1;
            if (packed) {
                // Packed spans ride the wire as COMPRESSED covering blocks —
                // the honest estimate sums the block bytes, not logical ones.
                for (const run of packedBlockRuns(packed, curFrom, curTo)) {
                    bytes += run.diskEnd - run.diskStart;
                }
            } else {
                bytes += curTo - curFrom;
            }
            if (requests === 1) firstSpanTracks = curTracks;
        };
        for (const s of sorted) {
            if (curFrom < 0) {
                curFrom = s.start;
                curTo = s.end;
                curTracks = 1;
            } else if (s.start - curTo <= gap && s.end - curFrom <= SPAN_MAX_BYTES) {
                curTo = Math.max(curTo, s.end);
                curTracks += 1;
            } else {
                closeSpan();
                curFrom = s.start;
                curTo = s.end;
                curTracks = 1;
            }
        }
        if (curFrom >= 0) closeSpan();
        return { requests, bytes, firstSpanTracks };
    }

    /**
     * artistId + id → hash12 → binary search → rowid → record. The
     * directory's truncated hashes are buckets — a found hit is verified
     * by re-hashing the fetched record's own identity; a mismatch means
     * the bucket held a different key (treated as not-found).
     */
    async function lookupTrack(artistId: string, id: string): Promise<{ rowid: number; record: Record<string, unknown> } | null> {
        const opened = await open();
        const idsEntry = opened.entry(SECTION_TAGS.ID_DIRECTORY);
        if (!idsEntry) throw new ExtractReadError('no ID_DIRECTORY section');
        const idsBytes = await readSectionRaw(SECTION_TAGS.ID_DIRECTORY).then(f => f.raw);
        const hash12 = await truncateSha256Key(artistId, id);
        const search = binarySearchIdDirectory(idsBytes, hash12);
        if (!search.found) return null;
        const hit = decodeIdDirectoryEntry(idsBytes, search.index);
        void idDirectoryCount(idsBytes);
        const record = await getTrackByRowid(hit.rowid);
        const recordHash = await truncateSha256Key(String(record.artist_id ?? ''), String(record.id ?? ''));
        if (toHex(recordHash) !== toHex(hash12)) return null;
        return { rowid: hit.rowid, record };
    }

    /**
     * keyHex (the 24-hex by-track key) → binary search over the BY-TRACK
     * index → rowid → record, verified by re-hashing the record's own id —
     * hashes are truncated buckets, so adjacent equal-key entries are walked
     * until one verifies. Old extracts without the section answer null (the
     * feature postdates their publish — unknown, not absent).
     */
    async function lookupTrackByHashHex(keyHex: string): Promise<{ rowid: number; record: Record<string, unknown> } | null> {
        if (!/^[0-9a-f]{24}$/i.test(keyHex)) return null;
        const opened = await open();
        const entry = opened.entry(SECTION_TAGS.ID_DIRECTORY_BY_TRACK);
        if (!entry) return null;
        const bytes = await readSectionRaw(SECTION_TAGS.ID_DIRECTORY_BY_TRACK).then(f => f.raw);
        const hash12 = Uint8Array.from(keyHex.match(/.{2}/g)!.map(h => parseInt(h, 16)));
        const search = binarySearchIdDirectory(bytes, hash12);
        if (!search.found) return null;
        void idDirectoryCount(bytes);
        const entryCount = bytes.byteLength / 16;
        for (let i = search.index; i < entryCount; i++) {
            const candidate = decodeIdDirectoryEntry(bytes, i);
            if (toHex(candidate.hash12) !== toHex(hash12)) break;
            const record = await getTrackByRowid(candidate.rowid);
            if (toHex(await truncateSha256TrackKey(String(record.id ?? ''))) === keyHex.toLowerCase()) {
                return { rowid: candidate.rowid, record };
            }
        }
        return null;
    }

    /** Bare track id → its by-track key hex → the hash-key lookup, with the
     *  extra id-equality check on the returned record. */
    async function lookupTrackById(id: string): Promise<{ rowid: number; record: Record<string, unknown> } | null> {
        const found = await lookupTrackByHashHex(await truncateSha256TrackKey(id).then(t => Array.from(t).map(b => b.toString(16).padStart(2, '0')).join('')));
        if (found && String(found.record.id ?? '') === id) return found;
        return null;
    }

    // ---- ARTISTS ---------------------------------------------------------

    /** The full compact artist wall (cached; a few hundred KB raw). */
    async function getArtists(): Promise<ArtistRecordDecoded[]> {
        const opened = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.ARTISTS);
        return decodeArtistsSection(fetched.raw, opened.counts.artistCount);
    }

    /**
     * ONE artist's FULL record out of the packed ARTISTS_FULL section:
     * offset row (8 B) + block index + only the covering blocks. The
     * packed layout is [u64 offsets × count][deflate blocks][index];
     * blocks are independent deflate streams inflated separately.
     */
    async function getArtistFullRecord(artistIdx: number): Promise<Record<string, unknown>> {
        const opened = await open();
        const entry = opened.entry(SECTION_TAGS.ARTISTS_FULL);
        if (!entry) throw new ExtractReadError('no ARTISTS_FULL section in this extract');
        const count = opened.counts.artistCount;
        if (artistIdx < 0 || artistIdx >= count) throw new ExtractReadError(`artist index ${artistIdx} out of range`);

        const prefixLen = count * 8;
        const tableBytes = artistPrefixMemo ?? await verifiedRange(entry.offset, entry.offset + prefixLen - 1);
        artistPrefixMemo = tableBytes;
        const start = readU64(tableBytes, artistIdx * 8);
        const end = artistIdx + 1 < count ? readU64(tableBytes, (artistIdx + 1) * 8) : entry.rawLen - prefixLen;
        if (end <= start) throw new ExtractReadError(`artist ${artistIdx} has an empty record span`);

        // Block index: blockCount entries of (compLen u32 + rawLen u32).
        const indexStart = entry.blockIndexOffset - entry.offset;
        const indexLen = entry.blockCount * 8;
        const indexBytes = artistIndexMemo ?? await verifiedRange(entry.offset + indexStart, entry.offset + indexStart + indexLen - 1);
        artistIndexMemo = indexBytes;

        // Walk the index for blocks covering content range [start, end).
        const blockRanges: { diskStart: number; diskEnd: number; rawStart: number; rawLen: number }[] = [];
        let diskPos = prefixLen; // block region offset, in on-disk bytes
        let rawPos = 0; // content offset, in decompressed bytes
        for (let i = 0; i < entry.blockCount && rawPos < end; i++) {
            const compLen = readU32(indexBytes, i * 8);
            const blockRawLen = readU32(indexBytes, i * 8 + 4);
            if (blockRawLen > BLOCK_SIZE_BYTES) {
                // Encoder invariant — check BEFORE inflating (a hostile
                // index must not spring a deflate bomb).
                throw new ExtractReadError(`block ${i} declares ${blockRawLen} raw bytes, over the ${BLOCK_SIZE_BYTES} block size`);
            }
            if (compLen > 0 && rawPos + blockRawLen > start) {
                blockRanges.push({
                    diskStart: entry.offset + diskPos,
                    diskEnd: entry.offset + diskPos + compLen,
                    rawStart: rawPos,
                    rawLen: blockRawLen,
                });
            }
            diskPos += compLen;
            rawPos += blockRawLen;
        }
        if (blockRanges.length === 0) throw new ExtractReadError(`no blocks cover artist ${artistIdx} in ARTISTS_FULL`);

        // Contiguous covering blocks share the wire — ONE range GET per run
        // through the shared memoized block inflator (repeat artist-page
        // visits ride the session memo, never the gateway).
        const runs: { diskStart: number; diskEnd: number; ranges: typeof blockRanges }[] = [];
        for (const range of blockRanges) {
            const last = runs[runs.length - 1];
            if (last && last.diskEnd === range.diskStart) {
                last.diskEnd = range.diskEnd;
                last.ranges.push(range);
            } else {
                runs.push({ diskStart: range.diskStart, diskEnd: range.diskEnd, ranges: [range] });
            }
        }
        const parts: Uint8Array[] = [];
        for (const run of runs) {
            parts.push(await inflateBlockRun({ diskStart: run.diskStart, diskEnd: run.diskEnd, blocks: run.ranges }));
        }
        const content = concatBytes(parts);
        const localStart = start - blockRanges[0].rawStart;
        const slice = content.subarray(localStart, localStart + (end - start));
        return JSON.parse(new TextDecoder().decode(slice)) as Record<string, unknown>;
    }

    // ---- GENRES ----------------------------------------------------------

    /** Genre → rowid posting lists (fetched once, session-cached). */
    async function getGenrePostings(): Promise<PostingListDecoded[]> {
        const opened = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.GENRE_POSTINGS);
        return decodePostingsSection(fetched.raw, opened.counts.genreCount);
    }

    /** Genre → PRIMARY-lane rowids (0x000B): the tier filter's index.
     *  Null when the extract predates the section — the tier split is
     *  then unavailable at query time (chips stay hidden). Decoded lists
     *  memoize per reader; the section bytes ride the shared caches. */
    let primaryPostingsMemo: { lists: PostingListDecoded[] } | null = null;
    async function getGenrePrimaryPostings(): Promise<PostingListDecoded[] | null> {
        const opened = await open();
        if (!opened.entry(SECTION_TAGS.GENRE_PRIMARY_POSTINGS)) return null;
        if (primaryPostingsMemo) return primaryPostingsMemo.lists;
        const fetched = await readSectionRaw(SECTION_TAGS.GENRE_PRIMARY_POSTINGS);
        const lists = decodePostingsSection(fetched.raw, opened.counts.genreCount);
        primaryPostingsMemo = { lists };
        return lists;
    }

    // ---- Trigram search (0x0005) --------------------------------------
    // The section rides readSectionRaw whole (one range GET, attestation-
    // verified, session-cached — ~3.7 MB fits the cache cap); the decoded
    // header memoizes per reader and slices decode per query.

    let searchIndexMemo: { index: SearchIndex } | null = null;
    async function titlesSearchIndex(): Promise<SearchIndex | null> {
        const opened = await open();
        if (!opened.entry(SECTION_TAGS.TITLES_SEARCH)) return null;
        if (searchIndexMemo) return searchIndexMemo.index;
        const fetched = await readSectionRaw(SECTION_TAGS.TITLES_SEARCH);
        const index = openSearchIndex(fetched.raw, opened.counts.trackCount, opened.counts.artistCount);
        searchIndexMemo = { index };
        return index;
    }

    /** Ranked track search: title trigram matches. `resolveRecords` also
     *  fetches the hit records (the demo's byte counter + the conformance
     *  gate) — the browse seam passes false and resolves only its
     *  displayed survivors through resolveOrdinals, one fetch instead of
     *  two. Null when the extract predates 0x0005 (searchSupported flips
     *  on its presence). */
    async function searchTracksRanked(query: string, limit: number, opts?: { resolveRecords?: boolean }): Promise<Array<{ rowid: number; score: number; matched: number; record?: Record<string, unknown> }> | null> {
        const index = await titlesSearchIndex();
        if (!index) return null;
        const hits = rankedQuery(index, query, 'a').slice(0, limit);
        if (hits.length === 0) return [];
        if (opts?.resolveRecords === false) {
            return hits.map(hit => ({ rowid: hit.value, score: hit.score, matched: hit.matched }));
        }
        const records = await resolveTrackRowids(hits.map(h => h.value));
        return hits
            .map((hit, i) => ({ rowid: hit.value, score: hit.score, matched: hit.matched, record: records[i] }))
            .filter(r => r.record && Object.keys(r.record).length > 0);
    }

    /** Ranked artist search: name trigram matches → ARTISTS display rows
     *  with their contiguous track windows (rowidStart/rowCount) so a
     *  strong artist hit can expand into their tracks. */
    async function searchArtistsRanked(query: string, limit: number): Promise<Array<{ row: ArtistRecordDecoded; score: number; matched: number }> | null> {
        const index = await titlesSearchIndex();
        if (!index) return null;
        const hits = rankedQuery(index, query, 'b').slice(0, limit);
        if (hits.length === 0) return [];
        const artists = await getArtists();
        return hits
            .map(hit => ({ row: artists[hit.value], score: hit.score, matched: hit.matched }))
            .filter(r => r.row);
    }

    return {
        open,
        readSectionRaw,
        getTrackByRowid,
        resolveTrackRowids,
        lookupTrack,
        lookupTrackById,
        lookupTrackByHashHex,
        getArtists,
        getArtistFullRecord,
        getGenrePostings,
        getGenrePrimaryPostings,
        searchTracksRanked,
        searchArtistsRanked,
        /** Pre-flight resolve estimate — requests + bytes a rowid resolve
         *  will cost under the current gap setting (computed from the
         *  already-held offsets table; no data fetch). */
        estimateSpanRequests: (rowids: number[]): Promise<{ requests: number; bytes: number; firstSpanTracks: number }> => estimateSpanRequests(rowids),
        /** One raw range read with progress/chunk streaming — the sparse
         *  download store's two-flank fill rides this (one request per
         *  flank), with the same 206/exact-delivery/stall contracts. */
        fetchRange: (
            start: number,
            endInclusive: number,
            opts?: {
                onProgress?: (received: number, total: number) => void;
                onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void;
                signal?: AbortSignal;
            },
        ): Promise<Uint8Array> => raw.rangeGet(start, endInclusive, opts),
        /** The gateway this reader's reads currently ride (the 30-minute
         *  rule picks fresh vs indexed) — protocol stripped for display. */
        get gateway(): string {
            return raw.baseFor().replace(/^https?:\/\//, '');
        },
        get size(): number {
            return size;
        },
        get txId(): string {
            return options.txId;
        },
    };
}

export type MainExtractReader = ReturnType<typeof createMainExtractReader>;

function toHex(bytes: Uint8Array): string {
    let hex = '';
    for (let i = 0; i < bytes.byteLength; i++) hex += bytes[i].toString(16).padStart(2, '0');
    return hex;
}

// RawRangeError re-exported for callers that distinguish transport vs
// structural failures.
export { RawRangeError };
