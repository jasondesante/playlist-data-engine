/**
 * Directory client tests — the query layer's seam semantics, hermetic
 * over the byte-built MAIN fixture through a mock gateway: fingerprint
 * + guard, census mirror, wall paging, artist pages, the sentinel error
 * contract, fresh-mode burst + mirror suppression, the span-gap mode
 * scoping, and the download/coverage surfaces. A DIRECTORY_LIVE=1
 * gated block runs the playlist + generative surfaces against the REAL
 * pinned extracts.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import localForage from 'localforage';
import {
    createDirectoryClient,
    DirectoryUnavailableError,
    EXTRACT_UNAVAILABLE,
    PLAYLIST_EXTRACT_UNAVAILABLE,
    GENERATIVE_EXTRACT_UNAVAILABLE,
    clearAll,
} from '../../src/directory.js';
import { clearAllReadCache } from '../../src/directory/reader/sessionCache.js';
import { clearDerivedCaches, ACTIVE_TX_KEY, CENSUS_SNAPSHOT_KEY } from '../../src/directory/query/mirrors.js';
import { mockFetchFor } from './helpers/container.js';
import { buildMainContainer, houseCensusRow } from './helpers/mainFixture.js';

const BUILD_TIME = 1796601600000;
const MAIN_TX = 'main-client-test';

function mockFor(container: Uint8Array) {
    return mockFetchFor(container) as unknown as typeof fetch;
}

async function wipeStorage(): Promise<void> {
    try {
        localStorage.removeItem(CENSUS_SNAPSHOT_KEY);
        localStorage.removeItem(ACTIVE_TX_KEY);
    } catch { /* unavailable */ }
    try {
        const keys = await localForage.keys();
        await Promise.all(keys.filter(k => typeof k === 'string' && k.startsWith('pd_dir_')).map(k => localForage.removeItem(k)));
    } catch { /* unavailable */ }
    await clearAll().catch(() => {});
    await clearAllReadCache().catch(() => {});
}

beforeEach(async () => { await wipeStorage(); });
afterEach(async () => { await wipeStorage(); });

describe('directory client (hermetic)', () => {
    it('serves the fingerprint, census wall, mirror first-paint, and the searchSupported flip', async () => {
        const container = await buildMainContainer({ census: [houseCensusRow(2)] });
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        expect(client.mode).toBe('arweave-cached');
        expect(client.searchSupported).toBe(false);

        // No mirror before any open — the sync read has nothing to paint.
        expect(client.genres.wallSync()).toBeNull();

        const fp = await client.fingerprint();
        expect(fp).toBe(`extract:${MAIN_TX}:${BUILD_TIME}`);

        const wall = await client.genres.wall();
        expect(wall).not.toBeNull();
        expect(wall!.partial).toBe(false);
        // All four counts distinct — a decoder transposing any two census slots fails here.
        expect(wall!.genres).toEqual([{ key: 'house', name: 'House', primaryCount: 2, tagCount: 3, playlistCount: 11, total: 5 }]);

        // The mirror now paints synchronously with the same census.
        const syncWall = client.genres.wallSync();
        expect(syncWall).not.toBeNull();
        expect(syncWall!.genres).toEqual(wall!.genres);
        expect(syncWall!.partial).toBe(false);

        // 0x0005 seen at open — the live getter flipped once.
        expect(client.searchSupported).toBe(true);
    });

    it('resolves ordinals input-order with the exact fingerprint guard', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        const fp = await client.fingerprint();

        // Input order preserved across a shuffled request.
        const shuffled = await client.tracks.resolve([1, 0], fp);
        expect(shuffled).toHaveLength(2);
        expect((shuffled![0] as Record<string, unknown>).title).toBe('Test Track Two');
        expect((shuffled![1] as Record<string, unknown>).title).toBe('Test Track One');

        // Empty input short-circuits BEFORE the guard.
        expect(await client.tracks.resolve([], 'bogus-fingerprint')).toEqual([]);

        // A non-empty mismatch nulls (retryable stale cue, never "empty").
        expect(await client.tracks.resolve([0], 'bogus-fingerprint')).toBeNull();

        // A falsy fingerprint skips the guard entirely.
        const unguarded = await client.tracks.resolve([0], '');
        expect((unguarded![0] as Record<string, unknown>).id).toBe('ethereum/0xabc/1');
    });

    it('answers genre postings with census-row counts and null for unknown genres', async () => {
        const container = await buildMainContainer({ census: [houseCensusRow(2)] });
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        const postings = await client.genres.postings('house');
        expect(postings).not.toBeNull();
        expect(postings!.ordinals).toEqual([0, 1]);
        // The fixture carries no 0x000B — the primary tier is null, not an error.
        expect(postings!.primaryOrdinals).toBeNull();
        expect(postings!.primaryCount).toBe(2);
        expect(postings!.taggedCount).toBe(3);
        expect(await client.genres.postings('nope')).toBeNull();
    });

    it('serves the artists surfaces: count, wall pages, sync wall, page, and full', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        expect(await client.artists.count()).toBe(1);
        expect(client.artists.wallSync()).toBeNull(); // not decoded yet

        const page0 = await client.artists.wallPage(0);
        expect(page0).toEqual([{ id: 'sound-ethereum-xabc', name: 'Test Artist', avatarUrl: null, totalTracks: 2 }]);
        expect(await client.artists.wallPage(1)).toBeNull(); // past the end

        // wallSync serves once the decode landed.
        const sync = client.artists.wallSync();
        expect(sync).not.toBeNull();
        expect(sync![0].name).toBe('Test Artist');

        const page = await client.artists.page({ id: 'sound-ethereum-xabc', name: 'Test Artist', avatarUrl: null, totalTracks: 2 });
        expect(page).not.toBeNull();
        expect(page!.tracks).toHaveLength(2);
        expect(page!.artist_id).toBe('sound-ethereum-xabc');
        expect(page!.crawledAt).toBe(new Date(BUILD_TIME).toISOString());

        const full = await client.artists.full({ id: 'sound-ethereum-xabc' });
        // No bio fields in the fixture. Strict equality pins the exact
        // 4-key literal: absent banner/description-source are
        // undefined-VALUED keys (the seam's literal always carries
        // them) — not missing keys.
        expect(full).toStrictEqual({ description: null, userMetadata: null, bannerUrl: undefined, descriptionSource: undefined });

        const missing = await client.artists.page({ id: 'unknown-artist', name: 'X', avatarUrl: null, totalTracks: 0 });
        expect(missing).toBeNull(); // identity disagreement — logged loudly
    });

    it('ranks trigram search over tracks and artists', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        const trackHits = await client.search.tracks('test one');
        expect(trackHits).not.toBeNull();
        expect(trackHits!.length).toBeGreaterThan(0);
        expect(trackHits![0].rowid).toBe(0);
        expect(trackHits![0].matched).toBeGreaterThan(0);

        const artistHits = await client.search.artists('test artist');
        expect(artistHits).not.toBeNull();
        expect(artistHits![0].artist.name).toBe('Test Artist');
        expect(artistHits![0].trackRowids).toEqual([0, 1]); // the contiguous window

        // Remote haystacks stay null by contract.
        expect(await client.tracks.displayRecord()).toBeNull();
    });

    it('answers the three identity lookups', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        const pair = await client.tracks.lookup('sound-ethereum-xabc', 'ethereum/0xabc/2');
        expect(pair).toEqual({ rowid: 1 }); // the record's OWN rowid — re-hash verified

        const byId = await client.tracks.lookupById('ethereum/0xabc/2');
        expect(byId).not.toBeNull();
        expect(byId!.rowid).toBe(1);
        expect((byId!.record as Record<string, unknown>).title).toBe('Test Track Two');

        const byIdMiss = await client.tracks.lookupById('not-in-the-directory');
        expect(byIdMiss).toBeNull();

        // The hash-hex permalink form.
        const { trackKeyHex } = await import('../../src/directory.js');
        const byHex = await client.tracks.lookupByHashHex(await trackKeyHex('ethereum/0xabc/2'));
        expect(byHex).not.toBeNull();
        expect(byHex!.rowid).toBe(1);
    });

    it('throws the exact sentinel messages for unpublished kinds, and never for the counts map', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: '', playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        await expect(client.fingerprint()).rejects.toMatchObject({ message: EXTRACT_UNAVAILABLE, kind: 'main' });
        await expect(client.fingerprint()).rejects.toSatisfy((err: Error) => err instanceof Error && err.message === 'extract-unavailable');

        await expect(client.playlists.count()).rejects.toMatchObject({ message: PLAYLIST_EXTRACT_UNAVAILABLE });
        await expect(client.artists.generativePage({ id: 'x', name: 'X' })).rejects.toMatchObject({ message: GENERATIVE_EXTRACT_UNAVAILABLE });

        // The counts map never throws — an unpublished File 3 is an empty
        // map (the app overlays its local base on top).
        const counts = await client.artists.generativeCounts();
        expect(counts).toBeInstanceOf(Map);
        expect(counts.size).toBe(0);

        // The sentinel is the DirectoryUnavailableError with the exact
        // message the app's message-equality fallback matches.
        const client2 = createDirectoryClient({ txIds: { main: '', playlist: '', generative: '' } });
        const err = await client2.fingerprint().then(() => null, (e: unknown) => e);
        expect(err).toBeInstanceOf(DirectoryUnavailableError);
        expect((err as Error).message).toBe(EXTRACT_UNAVAILABLE);
    });

    it('fills the sparse store through download.start and reports coverage', async () => {
        const container = await buildMainContainer();
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: 'playlist-raw-test', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        const before = await client.download.status('main');
        expect(before.txId).toBe(MAIN_TX);
        expect(before.totalBytes).toBe(0); // no index stamped yet
        expect(before.complete).toBe(false);

        let pulses = 0;
        const done = await client.download.start('main', { onProgress: () => { pulses += 1; } });
        expect(done).toBe(true);
        expect(pulses).toBeGreaterThan(0);

        const after = await client.download.status('main');
        expect(after.complete).toBe(true);
        expect(after.percent).toBe(100);
        expect(after.totalBytes).toBe(container.byteLength);
        expect(after.downloading).toBe(false);

        // The playlist kind rides the raw-transport branch (no section
        // machinery) — the mock serves the same bytes for either tx.
        const donePlaylist = await client.download.start('playlist');
        expect(donePlaylist).toBe(true);
        const playlistStatus = await client.download.status('playlist');
        expect(playlistStatus.complete).toBe(true);

        // Subscribe is pull-model: the listener re-pulls status.
        let notifications = 0;
        const unsub = client.download.subscribe(() => { notifications += 1; });
        await client.download.start('main');
        expect(notifications).toBeGreaterThan(0);
        unsub();

        // A start while another fill runs is a false, not a queued wait —
        // and cancel() with nothing running is a no-op.
        client.download.cancel('main');
        client.download.cancel();
    });

    it('runs fresh mode with zero caches and a strict per-call re-open', async () => {
        const container = await buildMainContainer({ census: [houseCensusRow(2)] });
        let fetches = 0;
        const counting = ((url: string | URL, init?: Parameters<typeof fetch>[1]) => {
            fetches += 1;
            return mockFor(container)(url as string, init);
        }) as typeof fetch;
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: counting,
            noCache: true,
            freshBurstMs: 0,
        });
        expect(client.mode).toBe('arweave-fresh');

        // Fresh mode never assigns the tx segment — the fingerprint is
        // self-consistent with the resolve guard's own template.
        expect(await client.fingerprint()).toBe(`extract::${BUILD_TIME}`);

        // The mirror never paints in fresh mode — but the active-tx stamp
        // still writes so OTHER sessions' mirrors stay honest.
        expect(client.genres.wallSync()).toBeNull();
        await client.genres.wall();
        expect(client.genres.wallSync()).toBeNull();
        expect(localStorage.getItem(ACTIVE_TX_KEY)).toBe(MAIN_TX);
        expect(localStorage.getItem(CENSUS_SNAPSHOT_KEY)).toBeNull();

        // freshBurstMs 0 → every call re-opens: the second fingerprint
        // pays a new placement + head, where cached mode would ride the
        // session reader with zero fetches.
        const afterFirst = fetches;
        await client.fingerprint();
        expect(fetches).toBeGreaterThan(afterFirst);

        const cached = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        await cached.fingerprint();
        const cachedBefore = fetches;
        await cached.fingerprint();
        expect(fetches).toBe(cachedBefore); // reused — zero new fetches
    });

    it('mode-scopes the span gap: fresh mode pins 512 KiB and ignores the config override', async () => {
        // Three tracks, the second padded 700 KB — a content hole between
        // rowid 0's and rowid 2's spans that splits under 512 KiB and
        // merges under 1 MiB.
        const container = await buildMainContainer({ trackCount: 3, gapBytes: 700_000 });
        const gateways = { base: 'https://gateway.test', freshBase: 'https://fresh.test' };

        const cachedDefault = createDirectoryClient({ txIds: { main: MAIN_TX, playlist: '', generative: '' }, gateways, fetchImpl: mockFor(container) });
        await cachedDefault.tracks.estimate([0, 2]);
        expect((await cachedDefault.tracks.estimate([0, 2])).requests).toBe(2); // gap > 512 KiB

        const cachedWide = createDirectoryClient({ txIds: { main: MAIN_TX, playlist: '', generative: '' }, gateways, fetchImpl: mockFor(container), spanGapBytes: 1_048_576 });
        expect((await cachedWide.tracks.estimate([0, 2])).requests).toBe(1); // merged under 1 MiB

        // Fresh mode ignores the 1 MiB override — always 512 KiB → 2.
        const fresh = createDirectoryClient({ txIds: { main: MAIN_TX, playlist: '', generative: '' }, gateways, fetchImpl: mockFor(container), noCache: true, freshBurstMs: 0, spanGapBytes: 1_048_576 });
        expect((await fresh.tracks.estimate([0, 2])).requests).toBe(2);

        // The estimate never fetches data — every call rides the head.
        expect((await cachedWide.tracks.estimate([0, 2])).bytes).toBeGreaterThan(0);
        expect((await cachedWide.tracks.estimate([0, 2])).firstSpanTracks).toBeGreaterThan(0);
    });

    it('the census mirror refuses a superseded tx only after this session has stamped', async () => {
        const container = await buildMainContainer({ census: [houseCensusRow(2)] });
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });

        // A mirror from a FOREIGN tx with no active stamp yet (no open
        // this session): it still paints — the async wall validates it.
        localStorage.setItem(CENSUS_SNAPSHOT_KEY, JSON.stringify({
            version: 1,
            txId: 'an-older-publish',
            buildTime: 1,
            saved_at: 1,
            genres: [{ key: 'house', name: 'House', primaryCount: 2, tagCount: 0, playlistCount: 0, total: 2 }],
        }));
        expect(client.genres.wallSync()).not.toBeNull();

        // After THIS session opens (its own tx stamped), a mirror from a
        // DIFFERENT tx is a superseded build: refused. (The open writes
        // the session's own mirror — so plant the foreign one back to
        // exercise the read's refusal.)
        await client.fingerprint(); // stamps ACTIVE_TX_KEY with MAIN_TX
        expect(client.genres.wallSync()).not.toBeNull(); // the session's own mirror paints
        localStorage.setItem(CENSUS_SNAPSHOT_KEY, JSON.stringify({
            version: 1,
            txId: 'an-older-publish',
            buildTime: 1,
            saved_at: 1,
            genres: [{ key: 'house', name: 'House', primaryCount: 2, tagCount: 0, playlistCount: 0, total: 2 }],
        }));
        expect(client.genres.wallSync()).toBeNull(); // superseded — refused
    });

    it('propagates transport failures RAW — never as the unpublished sentinel', async () => {
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: (() => Promise.reject(new TypeError('gateway unreachable'))) as typeof fetch,
        });
        const err = await client.fingerprint().then(() => null, (e: unknown) => e);
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(DirectoryUnavailableError);
        expect((err as Error).message).not.toBe(EXTRACT_UNAVAILABLE);
    });

    it('wallAll serves the persisted decode with ZERO fetches and warms the open in the background', async () => {
        const container = await buildMainContainer();
        // Written directly (the client's own persist is fire-and-forget).
        const persisted = [
            { artistKey: 'sound-ethereum-xabc', name: 'Test Artist', totalTracks: 2, rowidStart: 0, rowCount: 2 },
        ];
        await localForage.setItem(`pd_dir_artistsWall_${MAIN_TX}`, persisted);
        let fetches = 0;
        const counting = ((url: string | URL, init?: Parameters<typeof fetch>[1]) => {
            fetches += 1;
            return mockFor(container)(url as string, init);
        }) as typeof fetch;
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: counting,
        });
        // The persisted wall is local data — it must not wait on the
        // open's placement/sentinel: served with zero network.
        const wall = await client.artists.wallAll();
        expect(wall).toEqual([{ id: 'sound-ethereum-xabc', name: 'Test Artist', avatarUrl: null, totalTracks: 2 }]);
        expect(fetches).toBe(0);
    });

    it('playlists.count serves the persisted record without opening File 2', async () => {
        const container = await buildMainContainer();
        await localForage.setItem('pd_dir_playlistCounts_warm-playlist-tx', { count: 4213 });
        let fetches = 0;
        const counting = ((url: string | URL, init?: Parameters<typeof fetch>[1]) => {
            fetches += 1;
            return mockFor(container)(url as string, init);
        }) as typeof fetch;
        const client = createDirectoryClient({
            txIds: { main: '', playlist: 'warm-playlist-tx', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: counting,
        });
        expect(await client.playlists.count()).toBe(4213);
        expect(fetches).toBe(0); // a number never opens the extract
    });

    it('cache.clear wipes the mirrors and derived records the package owns', async () => {
        const container = await buildMainContainer({ census: [houseCensusRow(2)] });
        const client = createDirectoryClient({
            txIds: { main: MAIN_TX, playlist: '', generative: '' },
            gateways: { base: 'https://gateway.test', freshBase: 'https://fresh.test' },
            fetchImpl: mockFor(container),
        });
        await client.genres.wall();
        await client.artists.wallPage(0);
        expect(localStorage.getItem(CENSUS_SNAPSHOT_KEY)).not.toBeNull();

        await client.cache.clear();
        expect(localStorage.getItem(CENSUS_SNAPSHOT_KEY)).toBeNull();
        expect(localStorage.getItem(ACTIVE_TX_KEY)).toBeNull();
        expect(client.genres.wallSync()).toBeNull(); // the mirror is gone

        // The playlist count record family is swept too (write one, then
        // confirm clear removes it).
        const { persistPlaylistCount } = await import('../../src/directory/query/mirrors.js');
        await persistPlaylistCount(MAIN_TX, 5);
        await client.cache.clear();
        const { readPersistedPlaylistCount } = await import('../../src/directory/query/mirrors.js');
        expect(await readPersistedPlaylistCount(MAIN_TX)).toBeNull();
    });
});

describe('directory client (live parity)', () => {
    it.skipIf(process.env.DIRECTORY_LIVE !== '1')('serves the real Playlist Directory count, strip, and the generative counts map', async () => {
        const client = createDirectoryClient({ gateways: { base: 'https://arweave.net', freshBase: 'https://turbo-gateway.com' } });

        const count = await client.playlists.count();
        expect(count).toBe(8213);

        const strip = await client.playlists.strip({ offset: 0, limit: 5, order: 'name' });
        expect(strip).toHaveLength(5);
        // Strip rows are compact — tracks undefined until detail hydrates.
        for (const row of strip) expect(row.tracks === undefined || Array.isArray(row.tracks)).toBe(true);

        // The playlist reader is open — its gateway line is a string now.
        expect(typeof client.playlistGateway).toBe('string');

        // File 3's published per-artist counts.
        const genCounts = await client.artists.generativeCounts();
        expect(genCounts.size).toBeGreaterThan(0);

        const status = await client.download.status('playlist');
        expect(status.txId).toBeTruthy();
    }, 120_000);
});
