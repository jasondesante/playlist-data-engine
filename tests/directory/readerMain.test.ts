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
    searchTrigrams,
    sha256Bytes,
    truncateSha256Key,
    truncateSha256TrackKey,
    trackKeyHex,
    encodeDeltaVarints,
    DEFAULT_DIRECTORY_TX_IDS,
} from '../../src/directory.js';
import {
    ApexCodec,
    SECTION_TAGS,
    concatBytes,
    writeU16,
    writeU32,
    writeU64,
} from '../../src/directory/codec/layout.js';
import { compressIntoBlocks } from '../../src/directory/codec/blocks.js';
import { buildContainer, mockFetchFor, u8, utf16LenPrefixedBuf, type TestSection } from './helpers/container.js';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const u16 = (n: number): Uint8Array => { const b = new Uint8Array(2); writeU16(b, 0, n); return b; };
const u32 = (n: number): Uint8Array => { const b = new Uint8Array(4); writeU32(b, 0, n); return b; };
const hex = (bytes: Uint8Array): string => Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
const concat = (parts: Uint8Array[]): Uint8Array => concatBytes(parts);
const compareBytes = (a: Uint8Array, b: Uint8Array): number => {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return a.length - b.length;
};

const RECORDS = [
    { id: 'ethereum/0xabc/1', nft: true, title: 'Test Track One', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist', metadata: { genre: 'house' } },
    { id: 'ethereum/0xabc/2', nft: true, title: 'Test Track Two', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist', metadata: { genre: 'house' } },
];

function tlv(type: number, bytes: Uint8Array): Uint8Array {
    return concat([u8(type), u32(bytes.byteLength), bytes]);
}

function lengthPrefixed(json: Uint8Array): Uint8Array {
    const out = new Uint8Array(4 + json.byteLength);
    writeU32(out, 0, json.byteLength);
    out.set(json, 4);
    return out;
}

/** Packed section: [u64 offsets × records][deflate blocks][block index]. */
async function packedSectionOf(records: Uint8Array[]): Promise<TestSection> {
    const offsetsPrefix = new Uint8Array(records.length * 8);
    let contentCursor = 0;
    records.forEach((j, i) => {
        writeU64(offsetsPrefix, i * 8, contentCursor);
        contentCursor += 4 + j.byteLength;
    });
    const recordsBody = concat(records.map(lengthPrefixed));
    const packed = await compressIntoBlocks(recordsBody);
    return {
        tag: 0, // set by the caller
        codec: ApexCodec.DEFLATE_RAW_64K,
        body: concat([offsetsPrefix, packed.body]),
        prefixLen: offsetsPrefix.byteLength,
        blockIndexOffsetInBody: packed.blockIndexOffsetInBody,
        rawLen: offsetsPrefix.byteLength + recordsBody.byteLength,
        blockCount: packed.blockCount,
    };
}

/** Hand-built trigram search section. Layout: head(dictCount, aTotal,
 *  bTotal, aDocCount, bDocCount) + dictionary (u16 LE len + bytes) +
 *  offset table (u64 offset, u32 aBytes, u32 bBytes) + doc-gram u16
 *  tables (a docs then b docs) + per-key slices ([u32 aCount][a varints]
 *  [u32 bCount][b varints], laid out a-then-b per key). */
function buildTitlesSection(docs: string[], bDocs: string[]): Uint8Array {
    const tri = new Map<string, { a: Set<number>; b: Set<number> }>();
    const aDocGrams = docs.map(d => searchTrigrams(d));
    const bGramLists = bDocs.map(d => searchTrigrams(d));
    aDocGrams.forEach((grams, value) => grams.forEach(g => {
        let e = tri.get(g);
        if (!e) { e = { a: new Set(), b: new Set() }; tri.set(g, e); }
        e.a.add(value);
    }));
    bGramLists.forEach((grams, value) => grams.forEach(g => {
        let e = tri.get(g);
        if (!e) { e = { a: new Set(), b: new Set() }; tri.set(g, e); }
        e.b.add(value);
    }));
    const keys = Array.from(tri.keys()).sort();
    const aParts = keys.map(key => {
        const list = Array.from(tri.get(key)!.a).sort((x, y) => x - y);
        return concat([u32(list.length), encodeDeltaVarints(list)]);
    });
    const bParts = keys.map(key => {
        const list = Array.from(tri.get(key)!.b).sort((x, y) => x - y);
        return concat([u32(list.length), encodeDeltaVarints(list)]);
    });
    const head = concat([
        u32(keys.length),
        u32(keys.reduce((n, key) => n + tri.get(key)!.a.size, 0)), // summed posting-entry counts, per the builder
        u32(keys.reduce((n, key) => n + tri.get(key)!.b.size, 0)),
        u32(docs.length),
        u32(bDocs.length),
    ]);
    const dictParts: Uint8Array[] = [head];
    for (const key of keys) {
        const e = enc(key);
        dictParts.push(u8(e.byteLength & 0xff, e.byteLength >> 8), e); // u16 LE length
    }
    const dict = concat(dictParts);
    const tableLen = keys.length * 16;
    const gramsLen = (aDocGrams.length + bGramLists.length) * 2;
    const postingsStart = dict.byteLength + tableLen + gramsLen;
    const table = new Uint8Array(tableLen);
    let sliceCursor = postingsStart;
    keys.forEach((_, i) => {
        writeU64(table, i * 16, sliceCursor);
        writeU32(table, i * 16 + 8, aParts[i].byteLength);
        writeU32(table, i * 16 + 12, bParts[i].byteLength);
        sliceCursor += aParts[i].byteLength + bParts[i].byteLength;
    });
    const grams = new Uint8Array(gramsLen);
    aDocGrams.forEach((g, i) => writeU16(grams, i * 2, g.length));
    bGramLists.forEach((g, i) => writeU16(grams, (aDocGrams.length + i) * 2, g.length));
    const sliceParts: Uint8Array[] = [];
    keys.forEach((_, i) => sliceParts.push(aParts[i], bParts[i])); // a-then-b per key
    return concat([dict, table, grams, ...sliceParts]);
}

async function buildMainContainer(): Promise<Uint8Array> {
    const jsons = RECORDS.map(r => enc(JSON.stringify(r)));
    const offsetsPrefix = new Uint8Array(jsons.length * 8);
    let contentCursor = 0;
    jsons.forEach((j, i) => {
        writeU64(offsetsPrefix, i * 8, contentCursor);
        contentCursor += 4 + j.byteLength;
    });
    const recordsBody = concat(jsons.map(lengthPrefixed));
    const tracksRaw = concat([offsetsPrefix, recordsBody]);
    const tracksPacked = await compressIntoBlocks(recordsBody);

    const artistFullJson = enc(JSON.stringify({ artistKey: 'sound-ethereum-xabc', name: 'Test Artist', totalTracks: 2 }));
    const artistFullPacked = await compressIntoBlocks(artistFullJson);
    const artistOffsets = new Uint8Array(8); // one artist → content offset 0

    const keyBytes = enc('sound-ethereum-xabc');
    const nameBytes = enc('Test Artist');
    const artistsWall = concat([
        u16(1 + keyBytes.byteLength + 2 + nameBytes.byteLength + 12 + 1),
        u8(keyBytes.byteLength), keyBytes,
        u16(nameBytes.byteLength), nameBytes,
        u32(2), u32(0), u32(2),
        u8(0),
    ]);
    const artistsPacked = await compressIntoBlocks(artistsWall); // the real build ships ARTISTS codec-1

    const idHashes = await Promise.all(RECORDS.map(r => truncateSha256Key(r.artist_id, r.id)));
    idHashes.sort(compareBytes);
    const idDirectory = concat(idHashes.map(h => concat([h, u32(0)])));

    const byTrackHashes = await Promise.all(RECORDS.map(r => truncateSha256TrackKey(r.id)));
    byTrackHashes.sort(compareBytes);
    const idByTrack = concat(byTrackHashes.map(h => concat([h, u32(0)])));

    const genrePostings = concat([u32(2), encodeDeltaVarints([0, 1])]);
    const genresPacked = await compressIntoBlocks(genrePostings);

    const titlesSearch = buildTitlesSection(
        RECORDS.map(r => r.title),
        ['Test Artist'],
    );

    const attestation = await Promise.all([
        sha256Bytes(artistsWall),
        sha256Bytes(tracksRaw),
        sha256Bytes(idDirectory),
        sha256Bytes(idByTrack),
        sha256Bytes(genrePostings),
        sha256Bytes(concat([artistOffsets, artistFullJson])), // packed sections attest prefix + content
        sha256Bytes(titlesSearch),
    ]);
    const chunk0 = concat([
        tlv(Chunk0SubBlock.DICTIONARIES, concat([
            concat([u16(1), utf16LenPrefixedBuf('contract-wizard')]),
            concat([u16(1), utf16LenPrefixedBuf('ethereum')]),
            concat([u16(1), utf16LenPrefixedBuf('audio/mpeg')]),
        ])),
        tlv(Chunk0SubBlock.BUILD_META, concat([u32(2), u32(1), u32(0), u32(1)])),
        tlv(Chunk0SubBlock.ATTESTATION, concat(attestation)),
    ]);

    const tracks: TestSection = { tag: SECTION_TAGS.TRACKS, codec: ApexCodec.DEFLATE_RAW_64K, body: concat([offsetsPrefix, tracksPacked.body]), prefixLen: offsetsPrefix.byteLength, blockIndexOffsetInBody: tracksPacked.blockIndexOffsetInBody, rawLen: tracksRaw.byteLength, blockCount: tracksPacked.blockCount };
    const artists: TestSection = { tag: SECTION_TAGS.ARTISTS, codec: ApexCodec.DEFLATE_RAW_64K, body: artistsPacked.body, blockIndexOffsetInBody: artistsPacked.blockIndexOffsetInBody, rawLen: artistsWall.byteLength, blockCount: artistsPacked.blockCount };
    const ids: TestSection = { tag: SECTION_TAGS.ID_DIRECTORY, codec: ApexCodec.RAW, body: idDirectory };
    const byTrack: TestSection = { tag: SECTION_TAGS.ID_DIRECTORY_BY_TRACK, codec: ApexCodec.RAW, body: idByTrack };
    const genres: TestSection = { tag: SECTION_TAGS.GENRE_POSTINGS, codec: ApexCodec.DEFLATE_RAW_64K, body: genresPacked.body, blockIndexOffsetInBody: genresPacked.blockIndexOffsetInBody, rawLen: genrePostings.byteLength, blockCount: genresPacked.blockCount };
    const full: TestSection = { tag: SECTION_TAGS.ARTISTS_FULL, codec: ApexCodec.DEFLATE_RAW_64K, body: concat([artistOffsets, artistFullPacked.body]), prefixLen: 8, blockIndexOffsetInBody: artistFullPacked.blockIndexOffsetInBody, rawLen: artistFullJson.byteLength + 8, blockCount: artistFullPacked.blockCount };
    const titles: TestSection = { tag: SECTION_TAGS.TITLES_SEARCH, codec: ApexCodec.RAW, body: titlesSearch };

    const chunk0Section: TestSection = { tag: SECTION_TAGS.CHUNK0, codec: ApexCodec.RAW, body: chunk0 };
    return buildContainer(0, [chunk0Section, artists, tracks, ids, byTrack, genres, full, titles]);
}

const Chunk0SubBlock = { DICTIONARIES: 0x01, BUILD_META: 0x03, ATTESTATION: 0x10 } as const;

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
