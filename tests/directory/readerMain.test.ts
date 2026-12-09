/**
 * Main reader port tests (File 1) — the full reader runs end-to-end
 * against a hermetic container served through a mock gateway fetch.
 * Covers: open + counts, attestation, packed TRACKS point reads and span
 * resolves, ID_DIRECTORY pair + by-track + permalink lookups, artist
 * wall + packed full records, genre postings, trigram search, and the
 * sparse download store's two-flank fill. A DIRECTORY_LIVE=1 gated block
 * runs the same reader against the REAL pinned Track Directory.
 */
import { describe, expect, it } from 'vitest';
import {
    createMainExtractReader,
    createPlaylistExtractReader,
    createGenerativeExtractReader,
    getCoverage,
    fillFromSparse,
    initIndex,
    trackKeyHex,
    DEFAULT_DIRECTORY_TX_IDS,
} from '../../src/directory.js';
import { mockFetchFor } from './helpers/container.js';
import { buildMainContainer } from './helpers/mainFixture.js';

describe('main extract reader (hermetic)', () => {
    it('opens with the documented counts and serves track records by rowid', async () => {
        const container = await buildMainContainer();
        const reader = createMainExtractReader({
            txId: 'main-hermetic',
            gatewayBase: 'https://gateway.test',
            freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        const opened = await reader.open();
        expect(opened.counts).toEqual({ trackCount: 2, artistCount: 1, playlistCount: 0, genreCount: 1 });
        expect(opened.census).toHaveLength(0);

        const track0 = await reader.getTrackByRowid(0);
        expect((track0 as Record<string, unknown>).id).toBe('ethereum/0xabc/1');
        const track1 = await reader.getTrackByRowid(1);
        expect((track1 as Record<string, unknown>).title).toBe('Test Track Two');
    });

    it('resolves rowid spans in input order with progress pulses', async () => {
        const container = await buildMainContainer();
        const reader = createMainExtractReader({
            txId: 'main-hermetic-2', gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        const progress: Array<[number, number]> = [];
        const resolved = await reader.resolveTrackRowids([1, 0], (done, total) => progress.push([done, total]));
        expect(resolved).toHaveLength(2);
        expect((resolved[0] as Record<string, unknown>).title).toBe('Test Track Two'); // input order
        expect((resolved[1] as Record<string, unknown>).title).toBe('Test Track One');
        expect(progress.length).toBe(2);
        expect(progress[progress.length - 1]).toEqual([2, 2]);
    });

    it('answers identity lookups with re-hash verification', async () => {
        const container = await buildMainContainer();
        const reader = createMainExtractReader({
            txId: 'main-hermetic-3', gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        const pair = await reader.lookupTrack('sound-ethereum-xabc', 'ethereum/0xabc/1');
        expect(pair).not.toBeNull();
        expect(pair!.rowid).toBe(0);
        const wrongArtist = await reader.lookupTrack('other-artist', 'ethereum/0xabc/1');
        expect(wrongArtist).toBeNull();

        const byId = await reader.lookupTrackById('ethereum/0xabc/1');
        expect(byId).not.toBeNull();
        expect(byId!.rowid).toBe(0);
        const byHex = await reader.lookupTrackByHashHex(await trackKeyHex('ethereum/0xabc/1'));
        expect(byHex).not.toBeNull();
        expect((byHex!.record as Record<string, unknown>).title).toBe('Test Track One');
        expect(await reader.lookupTrackById('not-in-the-directory')).toBeNull();
    });

    it('serves the artists wall and packed full artist records', async () => {
        const container = await buildMainContainer();
        const reader = createMainExtractReader({
            txId: 'main-hermetic-4', gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        const artists = await reader.getArtists();
        expect(artists).toHaveLength(1);
        expect(artists[0].name).toBe('Test Artist');
        expect(artists[0].totalTracks).toBe(2);
        const full = await reader.getArtistFullRecord(0) as Record<string, unknown>;
        expect(full.artistKey).toBe('sound-ethereum-xabc');
        expect(full.name).toBe('Test Artist');
    });

    it('serves genre postings and ranked trigram search', async () => {
        const container = await buildMainContainer();
        const reader = createMainExtractReader({
            txId: 'main-hermetic-5', gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        const postings = await reader.getGenrePostings();
        expect(postings).toHaveLength(1);
        expect(Array.from(postings[0].rowids)).toEqual([0, 1]);

        const hits = await reader.searchTracksRanked('test one', 5, { resolveRecords: false });
        expect(hits).not.toBeNull();
        expect(hits!.length).toBe(2);
        // Track One matched title + artist grams; Two matched fewer.
        expect(hits![0].rowid).toBe(0);
        expect(hits![0].matched).toBeGreaterThan(hits![1].matched);

        const artists = await reader.searchArtistsRanked('test artist', 5);
        expect(artists).not.toBeNull();
        expect(artists![0].row.name).toBe('Test Artist');

        const estimate = await reader.estimateSpanRequests([0, 1]);
        expect(estimate.requests).toBeGreaterThanOrEqual(1);
        expect(estimate.bytes).toBeGreaterThan(0);
    });

    it('fills the sparse download store to complete coverage via fetchRange', async () => {
        const container = await buildMainContainer();
        const txId = 'main-hermetic-download';
        const reader = createMainExtractReader({
            txId, gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        await reader.open();
        const size = reader.size;
        await initIndex('main', txId, size);
        await fillFromSparse('main', txId, size, (start, endInclusive, opts) =>
            reader.fetchRange(start, endInclusive, opts));
        const coverage = await getCoverage('main', txId, size);
        expect(coverage.complete).toBe(true);
        expect(coverage.percent).toBe(100);
    });
});

describe('generative reader kind gate', () => {
    it('refuses a MAIN-kind tx honestly', async () => {
        const container = await buildMainContainer();
        const reader = createGenerativeExtractReader({
            txId: 'main-as-generative', gatewayBase: 'https://gateway.test', freshGatewayBase: 'https://fresh.test',
            fetchImpl: mockFetchFor(container) as unknown as typeof fetch,
        });
        await expect(reader.open()).rejects.toThrow(/kind-0.*kind-2|not the kind/s);
    });
});

describe.skipIf(process.env.DIRECTORY_LIVE !== '1')('live parity — pinned published MAIN', () => {
    it('opens the real Track Directory and answers the golden queries', async () => {
        const reader = createMainExtractReader({
            txId: DEFAULT_DIRECTORY_TX_IDS.main,
            gatewayBase: 'https://arweave.net',
            freshGatewayBase: 'https://turbo-gateway.com',
        });
        const opened = await reader.open();
        expect(opened.counts).toEqual({ trackCount: 104676, artistCount: 16189, playlistCount: 8213, genreCount: 3074 });
        expect(opened.header.fingerprint).toBe('1796701723147|720fb1f584ecdf2b');
        expect(opened.size).toBe(53508916);

        const hits = await reader.searchTracksRanked('test', 5, { resolveRecords: false });
        expect(hits).not.toBeNull();
        expect(hits!.length).toBeGreaterThan(0);

        const records = await reader.resolveTrackRowids(hits!.slice(0, 2).map(h => h.rowid));
        expect(records.filter(r => r && Object.keys(r).length > 0)).toHaveLength(2);
    }, 120_000);

    it('opens the real Playlist Directory and reads one packed full record', async () => {
        const reader = createPlaylistExtractReader({
            txId: DEFAULT_DIRECTORY_TX_IDS.playlist,
            gatewayBase: 'https://arweave.net',
            freshGatewayBase: 'https://turbo-gateway.com',
        });
        const opened = await reader.open();
        expect(opened.counts.playlistCount).toBe(8213);
        expect(opened.size).toBe(31555659);
        expect(opened.fingerprint).toBe('1796701723147|1796532670169');

        const full = await reader.getPlaylistFullByRowid(0) as Record<string, unknown>;
        expect(typeof full.name).toBe('string');
        expect(Array.isArray(full.tracks)).toBe(true);
        expect((full.tracks as unknown[]).length).toBeGreaterThan(0);
    }, 120_000);

    it('opens the real Generative Directory and serves one packed track record', async () => {
        const reader = createGenerativeExtractReader({
            txId: DEFAULT_DIRECTORY_TX_IDS.generative,
            gatewayBase: 'https://arweave.net',
            freshGatewayBase: 'https://turbo-gateway.com',
        });
        const opened = await reader.open();
        expect(opened.counts.trackCount).toBe(54715);
        expect(opened.size).toBe(11978506);
        expect(opened.header.fingerprint).toBe('1796701723147|0');

        const rec = await reader.getTrackByRowid(0) as Record<string, unknown>;
        expect(typeof rec.id).toBe('string');
    }, 120_000);
});
