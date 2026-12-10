/**
 * @file `createDirectoryClient` — the query layer's front door.
 *
 * One closure holds the three readers (each with its own open
 * single-flight), the derived caches, and the download wiring; the
 * query namespaces (genres / artists / playlists / tracks / search)
 * work through the context this module fills. Semantics ported
 * function-for-function from the site's remote data source:
 *
 * - Cached mode retires the open promise on settle (the next call
 *   re-reads publish state; a republish rebuilds); fresh mode shares
 *   one open across a short burst window that OPENS ON SETTLE — armed
 *   at creation it would never retire a settled reader and a failed
 *   open would poison later callers.
 * - The span gap is mode-scoped: fresh mode always pins 512 KiB (it
 *   fetches only what it needs), cached mode takes the config gap
 *   (merged spans land in the download store — fewer requests AND
 *   download progress).
 * - Browse-is-download: cached mode wires the kind-namespaced sparse
 *   store into every reader, and every open stamps the store index
 *   (both modes — the held-% denominator is true even in fresh mode,
 *   which writes no blocks).
 * - Only `resolveState` returning null (an explicitly unpublished kind)
 *   throws the sentinel error; every other failure propagates raw.
 */

import {
    createMainExtractReader,
    FRESH_SPAN_MERGE_GAP_BYTES,
    type MainExtractReader,
    type OpenedExtract,
} from './reader/readMain.js';
import { createGenerativeExtractReader } from './reader/readGenerative.js';
import { createPlaylistExtractReader, type PlaylistExtractReader } from './reader/readPlaylist.js';
import { createRawClient } from './reader/rawClient.js';
import {
    clearAll,
    fillFromSparse,
    getCoverage,
    initIndex,
    isFillRunning,
    readCachedRange,
    storedSizeFor,
    subscribeDownloadStore,
    writeCachedRange,
} from './reader/downloadStore.js';
import { clearAllReadCache } from './reader/sessionCache.js';
import { ApexKind, SECTION_TAGS } from './codec/layout.js';
import type { ArtistRecordDecoded } from './codec/decode.js';
import { DirectoryUnavailableError, type DirectoryKind } from './errors.js';
import {
    DEFAULT_DIRECTORY_EXTRACT_VERSION,
    DEFAULT_DIRECTORY_GATEWAYS,
    DEFAULT_DIRECTORY_PUBLISHED_AT,
    DEFAULT_DIRECTORY_TX_IDS,
} from './pins.js';
import type {
    DirectoryArtist,
    DirectoryClient,
    DirectoryClientConfig,
    DirectoryClientMode,
    DirectoryDownloadStatus,
    DownloadProgress,
} from './types.js';
import { FP_PREFIX, toWallArtist, type ClientContext, type ResolvedPublishState } from './query/context.js';
import { createGenresQuery } from './query/genres.js';
import { createArtistsQuery } from './query/artists.js';
import { createPlaylistsQuery } from './query/playlists.js';
import { createTracksQuery } from './query/tracks.js';
import { createSearchQuery } from './query/search.js';
import {
    clearDerivedCaches,
    persistArtistsWall,
    persistGenerativeArtists,
    persistPlaylistCount,
    readPersistedArtistsWall,
    readPersistedGenerativeArtists,
    readPersistedPlaylistCount,
    writeCensusMirror,
} from './query/mirrors.js';

const FRESH_BURST_MS = 30000;
/** Stagger before the siblings warm — the heads never race at t=0. */
const SIBLING_WARM_DELAY_MS = 4000;
/** The 30-minute fresh-window rule (display getter mirrors the readers'). */
const FRESH_WINDOW_MS = 30 * 60 * 1000;

export function createDirectoryClient(config: DirectoryClientConfig = {}): DirectoryClient {
    const noCache = config.noCache === true;
    const mode: DirectoryClientMode = noCache ? 'arweave-fresh' : 'arweave-cached';
    const gateways = {
        base: config.gateways?.base ?? DEFAULT_DIRECTORY_GATEWAYS.base!,
        freshBase: config.gateways?.freshBase ?? DEFAULT_DIRECTORY_GATEWAYS.freshBase!,
    };
    const freshBurstMs = config.freshBurstMs ?? FRESH_BURST_MS;
    /** The escalation lanes ride every raw client this client builds —
     *  deterministic extras first, then the AR.IO Wayfinder tier. */
    const escalation = {
        fallbackGateways: config.fallbackGateways,
        wayfinderFallback: config.wayfinderFallback,
    };

    function resolveState(kind: DirectoryKind): ResolvedPublishState | null {
        const txId = config.txIds?.[kind] ?? DEFAULT_DIRECTORY_TX_IDS[kind];
        if (!txId) return null; // explicitly unpublished — the sentinel path
        return {
            txId,
            publishedAt: config.publishedAt ?? DEFAULT_DIRECTORY_PUBLISHED_AT,
            extractVersion: config.extractVersion ?? DEFAULT_DIRECTORY_EXTRACT_VERSION,
        };
    }

    // ---- Main reader -------------------------------------------------------
    let opened: OpenedExtract | null = null;
    let reader: MainExtractReader | null = null;
    let openedTxId = '';
    let lastPublishedAt: number | null = null;
    let openPromise: Promise<{ reader: MainExtractReader; opened: OpenedExtract }> | null = null;
    /** 0x0005 presence, learned at open — searchSupported reads it. */
    let searchAvailable = false;
    let artistsCache: ArtistRecordDecoded[] | null = null;
    let artistsWallSync: DirectoryArtist[] | null = null;

    function ensureOpened(): Promise<{ reader: MainExtractReader; opened: OpenedExtract }> {
        if (openPromise) return openPromise;
        openPromise = (async () => {
            const state = resolveState('main');
            if (!state) throw new DirectoryUnavailableError('main');
            lastPublishedAt = state.publishedAt;
            if (!noCache && opened && reader && openedTxId === state.txId) return { reader, opened };
            artistsCache = null;
            artistsWallSync = null;
            const t0 = performance.now();
            const r = createMainExtractReader({
                txId: state.txId,
                gatewayBase: gateways.base,
                freshGatewayBase: gateways.freshBase,
                publishedAt: state.publishedAt,
                fetchImpl: config.fetchImpl,
                now: config.now,
                useCache: !noCache,
                ...escalation,
                // A crossed publish (generative bytes under the main key)
                // must fail honestly at open, never serve the wrong
                // directory through the main surface.
                expectedKind: ApexKind.MAIN,
                // Gap merging follows the mode's economics: cached mode's
                // merged spans land in the download store (fewer requests
                // AND download progress); fresh mode fetches only what it
                // needs, ignoring the config gap.
                spanMergeGapBytes: noCache ? FRESH_SPAN_MERGE_GAP_BYTES : (config.spanGapBytes ?? FRESH_SPAN_MERGE_GAP_BYTES),
                // Browse-is-download: cached mode reads held download
                // blocks first and lands fetched ranges in the store.
                sparseCache: noCache ? undefined : {
                    readRange: (start, endInclusive) => readCachedRange('main', state.txId, start, endInclusive),
                    writeRange: (start, bytes, size) => writeCachedRange('main', state.txId, start, bytes, size, { extractVersion: state.extractVersion }),
                    storedSize: () => storedSizeFor('main', state.txId),
                },
            });
            const manifest = await r.open();
            console.info(`[dataSource] extract open (${noCache ? 'fresh' : 'cached'}) in ${Math.round(performance.now() - t0)}ms — ${manifest.counts.trackCount.toLocaleString()} tracks, ${(manifest.size / 1048576).toFixed(1)} MB file`);
            // Stamp the store's total in BOTH modes — the held-% line needs
            // the true denominator even in fresh mode, which writes no
            // blocks (held stays 0 while the mode is fresh).
            void initIndex('main', state.txId, manifest.size, { extractVersion: state.extractVersion, buildTime: manifest.header.buildTime });
            if (!noCache) {
                opened = manifest;
                reader = r;
                openedTxId = state.txId;
            }
            writeCensusMirror(state.txId, manifest.header.buildTime, manifest.census, noCache);
            if (manifest.entry(SECTION_TAGS.TITLES_SEARCH)) searchAvailable = true;
            setTimeout(() => { void warmSiblings(); }, SIBLING_WARM_DELAY_MS);
            return { reader: r, opened: manifest };
        })();
        const retire = (): void => { openPromise = null; };
        if (noCache && freshBurstMs > 0) {
            // The burst window OPENS when the open settles successfully
            // and closes burstMs later. Armed at creation it would fire
            // only for slow opens — a settled reader would never retire
            // (reused all session in fresh mode) and a failed open would
            // poison every later caller with its settled rejection.
            openPromise.then(
                () => { setTimeout(retire, freshBurstMs); },
                () => { retire(); },
            );
        } else {
            openPromise.then(retire, retire);
        }
        return openPromise;
    }

    // ---- Playlist reader (File 2) ------------------------------------------
    let playlistReader: PlaylistExtractReader | null = null;
    let playlistTxId = '';
    let playlistOpenPromise: Promise<PlaylistExtractReader> | null = null;

    function ensurePlaylistOpened(): Promise<PlaylistExtractReader> {
        if (playlistOpenPromise) return playlistOpenPromise;
        playlistOpenPromise = (async () => {
            const state = resolveState('playlist');
            if (!state) throw new DirectoryUnavailableError('playlist');
            if (playlistReader && playlistTxId === state.txId) return playlistReader;
            const t0 = performance.now();
            const r = createPlaylistExtractReader({
                txId: state.txId,
                gatewayBase: gateways.base,
                freshGatewayBase: gateways.freshBase,
                publishedAt: state.publishedAt,
                fetchImpl: config.fetchImpl,
                now: config.now,
                useCache: !noCache,
                ...escalation,
                // Browse-is-download for File 2 — the store is
                // kind-namespaced, so a playlist fill can never sweep the
                // main extract's held copy.
                sparseCache: noCache ? undefined : {
                    readRange: (start, endInclusive) => readCachedRange('playlist', state.txId, start, endInclusive),
                    writeRange: (start, bytes, size) => writeCachedRange('playlist', state.txId, start, bytes, size, { extractVersion: state.extractVersion }),
                    storedSize: () => storedSizeFor('playlist', state.txId),
                },
            });
            const openedPlaylist = await r.open();
            playlistReader = r;
            playlistTxId = state.txId;
            void initIndex('playlist', state.txId, openedPlaylist.size, { extractVersion: state.extractVersion });
            console.info(`[dataSource] playlist extract open (${noCache ? 'fresh' : 'cached'}) in ${Math.round(performance.now() - t0)}ms`);
            return r;
        })();
        const retire = (): void => {
            playlistOpenPromise = null;
            // Fresh mode re-opens (and re-fetches) per distinct action.
            if (noCache) {
                playlistReader = null;
                playlistTxId = '';
            }
        };
        if (noCache && freshBurstMs > 0) {
            playlistOpenPromise.then(
                () => { setTimeout(retire, freshBurstMs); },
                () => { retire(); },
            );
        } else {
            playlistOpenPromise.then(retire, retire);
        }
        return playlistOpenPromise;
    }

    // ---- Generative reader (File 3) ----------------------------------------
    let genReader: MainExtractReader | null = null;
    let genTxId = '';
    let genOpenPromise: Promise<MainExtractReader> | null = null;
    let genArtistsCache: ArtistRecordDecoded[] | null = null;

    function ensureGenerativeOpened(): Promise<MainExtractReader> {
        if (genOpenPromise) return genOpenPromise;
        genOpenPromise = (async () => {
            const state = resolveState('generative');
            if (!state) throw new DirectoryUnavailableError('generative');
            if (genReader && genTxId === state.txId) return genReader;
            const t0 = performance.now();
            const r = createGenerativeExtractReader({
                txId: state.txId,
                gatewayBase: gateways.base,
                freshGatewayBase: gateways.freshBase,
                publishedAt: state.publishedAt,
                fetchImpl: config.fetchImpl,
                now: config.now,
                useCache: !noCache,
                ...escalation,
                sparseCache: noCache ? undefined : {
                    readRange: (start, endInclusive) => readCachedRange('generative', state.txId, start, endInclusive),
                    writeRange: (start, bytes, size) => writeCachedRange('generative', state.txId, start, bytes, size, { extractVersion: state.extractVersion }),
                    storedSize: () => storedSizeFor('generative', state.txId),
                },
            });
            await r.open();
            genReader = r;
            genTxId = state.txId;
            genArtistsCache = null;
            void initIndex('generative', state.txId, r.size, { extractVersion: state.extractVersion });
            console.info(`[dataSource] generative extract open (${noCache ? 'fresh' : 'cached'}) in ${Math.round(performance.now() - t0)}ms`);
            return r;
        })();
        const retire = (): void => {
            genOpenPromise = null;
            if (noCache) {
                genReader = null;
                genTxId = '';
            }
        };
        if (noCache && freshBurstMs > 0) {
            genOpenPromise.then(
                () => { setTimeout(retire, freshBurstMs); },
                () => { retire(); },
            );
        } else {
            genOpenPromise.then(retire, retire);
        }
        return genOpenPromise;
    }

    // ---- Derived caches ------------------------------------------------------

    async function getArtistsCached(): Promise<ArtistRecordDecoded[]> {
        const { reader: r } = await ensureOpened();
        if (!noCache) {
            if (artistsCache) return artistsCache;
            // The decoded wall is immutable per tx id — persist it so a
            // new session skips the multi-MB section decode entirely.
            const persisted = await readPersistedArtistsWall(openedTxId);
            if (persisted) {
                artistsCache = persisted;
                return artistsCache;
            }
            artistsCache = await r.getArtists();
            void persistArtistsWall(openedTxId, artistsCache);
            return artistsCache;
        }
        return r.getArtists();
    }

    async function getGenerativeArtistsCached(): Promise<ArtistRecordDecoded[]> {
        // The persisted decode reads WITHOUT opening the extract — badges
        // and counts must never pay a head fetch.
        if (!noCache) {
            const state = resolveState('generative');
            if (state) {
                const persisted = await readPersistedGenerativeArtists(state.txId);
                if (persisted) return persisted;
            }
        }
        const r = await ensureGenerativeOpened();
        if (!noCache) {
            if (genArtistsCache) return genArtistsCache;
            genArtistsCache = await r.getArtists();
            void persistGenerativeArtists(genTxId, genArtistsCache);
            return genArtistsCache;
        }
        return r.getArtists();
    }

    function wallSync(): DirectoryArtist[] | null {
        if (noCache) return null;
        if (artistsWallSync) return artistsWallSync;
        if (artistsCache) {
            artistsWallSync = artistsCache.map(toWallArtist);
            return artistsWallSync;
        }
        return null;
    }

    async function wallAll(): Promise<DirectoryArtist[]> {
        // The persisted wall is LOCAL data — it doesn't need the open,
        // so it must not wait on the open's placement/sentinel (those
        // gate gateway reads, not already-held bytes). The open runs in
        // the background; its audit still precedes any gateway read.
        if (!noCache) {
            try {
                const state = resolveState('main');
                if (state) {
                    const persisted = await readPersistedArtistsWall(state.txId);
                    if (persisted) {
                        artistsCache = persisted;
                        if (!artistsWallSync) artistsWallSync = persisted.map(toWallArtist);
                        // Snapshot BEFORE the background warm — a sync
                        // resolveState lets the open's rebuild path null
                        // the memo synchronously (the site's async
                        // loadState masked this ordering), and the caller
                        // must get the served wall, not the null it was
                        // reset to.
                        const wall = artistsWallSync;
                        void ensureOpened().catch(() => { /* background warm */ });
                        return wall;
                    }
                }
            } catch { /* fall through to the open path */ }
        }
        const artists = await getArtistsCached();
        if (!artistsWallSync) artistsWallSync = artists.map(toWallArtist);
        return artistsWallSync;
    }

    async function playlistCount(): Promise<number> {
        const state = resolveState('playlist');
        if (state && !noCache) {
            const cached = await readPersistedPlaylistCount(state.txId);
            if (cached !== null) return cached;
        }
        const r = await ensurePlaylistOpened();
        const count = await r.getPlaylistCount();
        if (state && !noCache && count > 0) void persistPlaylistCount(state.txId, count);
        return count;
    }

    /** First session on a device (or after a republish): the siblings'
     *  count records don't exist yet — warm them ONCE, staggered after
     *  the main open settles. Fresh mode never warms. */
    let siblingsWarmed = false;
    async function warmSiblings(): Promise<void> {
        if (siblingsWarmed || noCache) return;
        siblingsWarmed = true;
        try { await playlistCount(); } catch { /* unpublished File 2 */ }
        try { await generativeCounts(); } catch { /* unpublished File 3 */ }
    }

    /** File 3's published per-artist counts. The site's version merges a
     *  LOCAL mirror map underneath (owner-device badges that predate
     *  File 3) — that base stays app-side; the app overlays this map on
     *  top of it. Unpublished File 3 → an empty map (badges honestly
     *  absent, the local base stands alone). */
    async function generativeCounts(): Promise<Map<string, number>> {
        const counts = new Map<string, number>();
        try {
            const artists = await getGenerativeArtistsCached();
            for (const row of artists) counts.set(row.artistKey, row.totalTracks);
        } catch { /* unpublished File 3 */ }
        return counts;
    }

    // ---- Download surfaces ----------------------------------------------------

    const controllers = new Map<DirectoryKind, AbortController>();

    async function downloadStatus(kind: DirectoryKind): Promise<DirectoryDownloadStatus> {
        const state = resolveState(kind);
        if (!state) {
            return { txId: null, heldBytes: 0, totalBytes: 0, percent: 0, heldCount: 0, totalCount: 0, complete: false, downloading: isFillRunning(kind) };
        }
        const coverage = await getCoverage(kind, state.txId, 0);
        return {
            txId: state.txId,
            heldBytes: coverage.heldBytes,
            totalBytes: coverage.totalBytes,
            percent: coverage.percent,
            heldCount: coverage.heldCount,
            totalCount: coverage.totalCount,
            complete: coverage.complete,
            downloading: isFillRunning(kind),
        };
    }

    async function downloadStart(
        kind: DirectoryKind,
        opts?: { onProgress?: (progress: DownloadProgress) => void; signal?: AbortSignal },
    ): Promise<boolean> {
        // One fill at a time, module-wide — a second click while any
        // kind's fill runs is a false, not a queued download.
        if (isFillRunning()) return false;
        const state = resolveState(kind);
        if (!state) return false;
        const controller = new AbortController();
        controllers.set(kind, controller);
        // A caller-supplied signal forwards into the client-owned
        // controller, so download.cancel(kind) stays authoritative even
        // then — one abort path, whichever switch flips first.
        if (opts?.signal) {
            if (opts.signal.aborted) controller.abort();
            else opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
        }
        try {
            const gw = { gatewayBase: gateways.base, freshGatewayBase: gateways.freshBase, publishedAt: state.publishedAt };
            let totalSize: number;
            let buildTime = 0;
            let fetchRange: (start: number, endInclusive: number, o?: { onProgress?: (received: number, total: number) => void; onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void; signal?: AbortSignal }) => Promise<Uint8Array>;
            if (kind === 'playlist') {
                // The fill streams two big flanks — raw ranged GETs only,
                // no section machinery.
                const raw = createRawClient({ txId: state.txId, ...gw, fetchImpl: config.fetchImpl, now: config.now, ...escalation });
                const placement = await raw.resolvePlacement();
                totalSize = placement.size;
                fetchRange = (start, endInclusive, o) => raw.rangeGet(start, endInclusive, o);
            } else {
                // Main-shaped kinds ride the full reader — the kind
                // namespaces the session cache; the expected-kind gate
                // refuses a crossed tx honestly.
                const r = kind === 'generative'
                    ? createGenerativeExtractReader({ txId: state.txId, ...gw, fetchImpl: config.fetchImpl, now: config.now, ...escalation })
                    : createMainExtractReader({ txId: state.txId, ...gw, fetchImpl: config.fetchImpl, now: config.now, ...escalation, expectedKind: ApexKind.MAIN });
                const o = await r.open();
                totalSize = o.size;
                buildTime = o.header.buildTime;
                fetchRange = (start, endInclusive, o) => r.fetchRange(start, endInclusive, o);
            }
            // Stamp the store's size + generation BEFORE the flanks
            // stream so coverage reads correctly from the first block.
            await initIndex(kind, state.txId, totalSize, { extractVersion: state.extractVersion, buildTime });
            await fillFromSparse(kind, state.txId, totalSize, fetchRange, {
                signal: controller.signal,
                onProgress: (phase, received, total) => opts?.onProgress?.({ phase, received, total }),
            });
            return true;
        } catch (err) {
            // The console trail every Retry box needs a matching line of.
            console.warn('[download] attempt failed:', err instanceof Error ? err.message : err);
            throw err;
        } finally {
            if (controllers.get(kind) === controller) controllers.delete(kind);
        }
    }

    function downloadCancel(kind?: DirectoryKind): void {
        if (kind) controllers.get(kind)?.abort();
        else for (const c of controllers.values()) c.abort();
    }

    async function cacheClear(): Promise<void> {
        try {
            await Promise.all([
                clearAll(),
                clearAllReadCache(),
                clearDerivedCaches(),
            ]);
        } catch (err) {
            console.warn('[dataSource] cache clear failed:', err instanceof Error ? err.message : err);
        }
    }

    // ---- Context + client assembly --------------------------------------------

    const ctx: ClientContext = {
        mode,
        noCache,
        gateways,
        fetchImpl: config.fetchImpl,
        spanGapBytes: config.spanGapBytes,
        freshBurstMs,
        resolveState,
        ensureOpened,
        ensurePlaylistOpened,
        ensureGenerativeOpened,
        getArtistsCached,
        getGenerativeArtistsCached,
        wallSync,
        wallAll,
        playlistCount,
        getOpenedTxId: () => openedTxId,
        getGenerativeTxId: () => genTxId,
        generativeCounts,
    };

    return {
        mode,
        get gateway(): string {
            // Mirror the raw client's 30-minute rule — display only; the
            // readers run their own baseFor() logic for actual reads.
            const fresh = lastPublishedAt !== null && Date.now() - lastPublishedAt < FRESH_WINDOW_MS;
            return (fresh ? gateways.freshBase : gateways.base).replace(/^https?:\/\//, '');
        },
        get playlistGateway(): string | null {
            return playlistReader ? playlistReader.gateway : null;
        },
        get searchSupported(): boolean {
            return searchAvailable;
        },
        async fingerprint(): Promise<string> {
            const { opened: o } = await ensureOpened();
            // Fresh mode never assigns openedTxId — the fingerprint reads
            // `extract::<buildTime>` there, self-consistent with the
            // resolve guard's own template.
            return `${FP_PREFIX}${openedTxId}:${o.header.buildTime}`;
        },
        genres: createGenresQuery(ctx),
        artists: createArtistsQuery(ctx),
        playlists: createPlaylistsQuery(ctx),
        tracks: createTracksQuery(ctx),
        search: createSearchQuery(ctx),
        download: {
            status: downloadStatus,
            start: downloadStart,
            cancel: downloadCancel,
            subscribe: subscribeDownloadStore,
        },
        cache: {
            clear: cacheClear,
        },
    };
}
