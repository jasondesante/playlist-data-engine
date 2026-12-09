/**
 * The hermetic MAIN-shaped container fixture — shared by the reader and
 * client suites. Byte-layout verified field-for-field against the real
 * builder: head, 39-byte table entries, chunk-0 TLVs (per-dict counts,
 * build-meta, census, attestation over decompressed content — packed
 * sections attest prefix + content), codec-1
 * ARTISTS/TRACKS/GENRE_POSTINGS/ARTISTS_FULL with real block indexes,
 * id directories of (hash, rowid) pairs sorted by hash bytes, and an
 * interleaved a/b trigram search section.
 */
import {
    ApexCodec,
    SECTION_TAGS,
    concatBytes,
    writeU16,
    writeU32,
    writeU64,
} from '../../../src/directory/codec/layout.js';
import { encodeDeltaVarints } from '../../../src/directory/codec/varint.js';
import { compressIntoBlocks } from '../../../src/directory/codec/blocks.js';
import { truncateSha256Key, truncateSha256TrackKey } from '../../../src/directory/codec/keys.js';
import { sha256Bytes } from '../../../src/directory/codec/merkle.js';
import { searchTrigrams } from '../../../src/directory/codec/normalize.js';
import { buildContainer, lengthPrefixed, tlv, u8, utf16LenPrefixedBuf, type TestSection } from './container.js';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const u16 = (n: number): Uint8Array => { const b = new Uint8Array(2); writeU16(b, 0, n); return b; };
const u32 = (n: number): Uint8Array => { const b = new Uint8Array(4); writeU32(b, 0, n); return b; };
const concat = (parts: Uint8Array[]): Uint8Array => concatBytes(parts);
const compareBytes = (a: Uint8Array, b: Uint8Array): number => {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return a.length - b.length;
};

const Chunk0SubBlock = { DICTIONARIES: 0x01, CENSUS: 0x02, BUILD_META: 0x03, ATTESTATION: 0x10 } as const;

export interface CensusRow {
    key: string;
    name: string;
    primaryCount: number;
    tagCount: number;
    playlistCount: number;
    total: number;
}

export interface MainFixtureOptions {
    /** Append 'Test Track Three' (same artist, same genre) — 3 tracks */
    trackCount?: 2 | 3;
    /** Pad the SECOND record's JSON with a filler string — creates a
     *  content hole between rowid 0's and rowid 2's spans (with 3
     *  tracks) for gap/estimate tests */
    gapBytes?: number;
    /** Census rows for the chunk-0 census pack (default: none) */
    census?: CensusRow[];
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

export async function buildMainContainer(opts: MainFixtureOptions = {}): Promise<Uint8Array> {
    const trackCount = opts.trackCount ?? 2;
    const records: Array<Record<string, unknown>> = [
        { id: 'ethereum/0xabc/1', nft: true, title: 'Test Track One', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist', metadata: { genre: 'house' } },
        { id: 'ethereum/0xabc/2', nft: true, title: 'Test Track Two', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist', metadata: opts.gapBytes ? { genre: 'house', filler: 'g'.repeat(opts.gapBytes) } : { genre: 'house' } },
    ];
    if (trackCount === 3) {
        records.push({ id: 'ethereum/0xabc/3', nft: true, title: 'Test Track Three', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist', metadata: { genre: 'house' } });
    }

    const jsons = records.map(r => enc(JSON.stringify(r)));
    const offsetsPrefix = new Uint8Array(jsons.length * 8);
    let contentCursor = 0;
    jsons.forEach((j, i) => {
        writeU64(offsetsPrefix, i * 8, contentCursor);
        contentCursor += 4 + j.byteLength;
    });
    const recordsBody = concat(jsons.map(lengthPrefixed));
    const tracksRaw = concat([offsetsPrefix, recordsBody]);
    const tracksPacked = await compressIntoBlocks(recordsBody);

    const artistFullJson = enc(JSON.stringify({ artistKey: 'sound-ethereum-xabc', name: 'Test Artist', totalTracks: trackCount }));
    const artistFullPacked = await compressIntoBlocks(artistFullJson);
    const artistOffsets = new Uint8Array(8); // one artist → content offset 0

    const keyBytes = enc('sound-ethereum-xabc');
    const nameBytes = enc('Test Artist');
    const artistsWall = concat([
        u16(1 + keyBytes.byteLength + 2 + nameBytes.byteLength + 12 + 1),
        u8(keyBytes.byteLength), keyBytes,
        u16(nameBytes.byteLength), nameBytes,
        u32(trackCount), u32(0), u32(trackCount),
        u8(0),
    ]);
    const artistsPacked = await compressIntoBlocks(artistsWall); // the real build ships ARTISTS codec-1

    // (hash, rowid) pairs sorted by hash bytes — the rowid is the
    // record's OWN rowid, so the reader's re-hash verification can
    // actually succeed for every record.
    const idEntries = await Promise.all(records.map(async (r, rowid) => ({ hash: await truncateSha256Key(String(r.artist_id), String(r.id)), rowid })));
    idEntries.sort((a, b) => compareBytes(a.hash, b.hash));
    const idDirectory = concat(idEntries.map(e => concat([e.hash, u32(e.rowid)])));

    const byTrackEntries = await Promise.all(records.map(async (r, rowid) => ({ hash: await truncateSha256TrackKey(String(r.id)), rowid })));
    byTrackEntries.sort((a, b) => compareBytes(a.hash, b.hash));
    const idByTrack = concat(byTrackEntries.map(e => concat([e.hash, u32(e.rowid)])));

    const genrePostings = concat([u32(trackCount), encodeDeltaVarints(Array.from({ length: trackCount }, (_, i) => i))]);
    const genresPacked = await compressIntoBlocks(genrePostings);

    const titlesSearch = buildTitlesSection(
        records.map(r => String(r.title)),
        ['Test Artist'],
    );

    const censusRows = opts.census ?? [];
    const censusBody = concat([
        u16(censusRows.length),
        ...censusRows.flatMap(row => {
            const keyBytes = enc(row.key);
            const nameBytes = enc(row.name);
            return [
                u8(keyBytes.byteLength & 0xff, keyBytes.byteLength >> 8), keyBytes,
                u8(nameBytes.byteLength & 0xff, nameBytes.byteLength >> 8), nameBytes,
                u32(row.primaryCount), u32(row.tagCount), u32(row.playlistCount), u32(row.total),
            ];
        }),
    ]);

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
        ...(censusRows.length > 0 ? [tlv(Chunk0SubBlock.CENSUS, censusBody)] : []),
        tlv(Chunk0SubBlock.BUILD_META, concat([u32(trackCount), u32(1), u32(0), u32(1)])),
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

/** The default fixture's track records — tests assert against these. */
export const FIXTURE_RECORDS = [
    { id: 'ethereum/0xabc/1', title: 'Test Track One', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist' },
    { id: 'ethereum/0xabc/2', title: 'Test Track Two', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist' },
    { id: 'ethereum/0xabc/3', title: 'Test Track Three', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist' },
];

/** Census row matching the default fixture's single 'house' genre. All
 *  four counts distinct so a decoder transposing any two slots fails. */
export function houseCensusRow(trackCount: number): CensusRow {
    return { key: 'house', name: 'House', primaryCount: trackCount, tagCount: trackCount + 1, playlistCount: 11, total: trackCount * 2 + 1 };
}
