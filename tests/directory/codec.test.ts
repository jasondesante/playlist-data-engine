/**
 * Hermetic APEX container tests — a minimal container is built byte-by-byte
 * with the ported codec primitives, then decoded through the whole stack:
 * header, section table, chunk-0 TLVs, attestation, packed TRACKS, raw
 * sections, ID_DIRECTORY binary search, the search section, strip rows,
 * and the varint codec. Hostile inputs (bad magic, version-too-new,
 * declared-rawLen over the block size) must throw, never degrade.
 *
 * Layout write-helpers MUTATE their buffer and return the next position —
 * assemble by mutating a buffer, then pushing the buffer itself.
 */
import { describe, expect, it } from 'vitest';
import {
    APEX_VERSION,
    ApexCodec,
    ApexError,
    Chunk0SubBlock,
    SECTION_TAGS,
    concatBytes,
    encodeDeltaVarints,
    writeLenPrefixedUtf16,
    writeU16,
    writeU32,
    writeU64,
} from '../../src/directory/codec/layout.js';
import { compressIntoBlocks, decompressFromBlocks, inflateRawBounded } from '../../src/directory/codec/blocks.js';
import { decodeDeltaVarints, encodeDeltaVarints } from '../../src/directory/codec/varint.js';
import { sha256Bytes } from '../../src/directory/codec/merkle.js';
import { normalizeSearchText, searchTrigrams } from '../../src/directory/codec/normalize.js';
import {
    attestationByTag,
    binarySearchIdDirectory,
    decodeApexHeader,
    decodeChunk0,
    decodeJsonRecordSection,
    decodePostingsSection,
    decompressPackedSectionBody,
    decompressSectionBody,
    getSectionEntry,
    readSectionOnDisk,
} from '../../src/directory/codec/decode.js';
import { decodeSearchHeader, decodeSearchSlice, findTrigram } from '../../src/directory/codec/decodeSearch.js';
import { decodeStripSection } from '../../src/directory/codec/decodePlaylist.js';

// --- assembly helpers ---------------------------------------------------------

function u8(...bytes: number[]): Uint8Array {
    return new Uint8Array(bytes);
}

function u32Buf(n: number): Uint8Array {
    const b = new Uint8Array(4);
    writeU32(b, 0, n);
    return b;
}

function u16Buf(n: number): Uint8Array {
    const b = new Uint8Array(2);
    writeU16(b, 0, n);
    return b;
}

function utf16LenPrefixedBuf(value: string): Uint8Array {
    const enc = new TextEncoder().encode(value);
    const b = new Uint8Array(2 + enc.byteLength);
    writeU16(b, 0, enc.byteLength);
    b.set(enc, 2);
    return b;
}

function tlv(type: number, bytes: Uint8Array): Uint8Array {
    const head = new Uint8Array(5);
    head[0] = type;
    writeU32(head, 1, bytes.byteLength);
    return concatBytes([head, bytes]);
}

interface TestSection {
    tag: number;
    codec: ApexCodec;
    /** Full on-disk section body */
    body: Uint8Array;
    /** codec-1 only: absolute-in-body offset of the block index */
    blockIndexOffsetInBody?: number;
    /** packed sections only: uncompressed prefix length */
    prefixLen?: number;
    /** codec-1 only: uncompressed content length (defaults to body minus prefix) */
    rawLen?: number;
    blockCount?: number;
}

function buildContainer(sections: TestSection[]): Uint8Array {
    const n = sections.length;
    const fingerprint = new TextEncoder().encode('test-fingerprint');
    // 19 fixed bytes INCLUDE the u16 fingerprint length at offsets 17-18
    const head = new Uint8Array(19 + fingerprint.byteLength + 2);
    head.set([0x41, 0x50, 0x45, 0x58], 0); // "APEX"
    writeU16(head, 4, APEX_VERSION);
    head[6] = 0; // kind: main
    writeU16(head, 7, 0); // flags
    writeU64(head, 9, 1796601600000); // buildTime
    writeU16(head, 17, fingerprint.byteLength);
    head.set(fingerprint, 19);
    writeU16(head, 19 + fingerprint.byteLength, n);
    const tableStart = head.byteLength;

    const table = new Uint8Array(n * 39);
    const bodies: Uint8Array[] = [];
    let cursor = tableStart + n * 39; // first section offset = table end
    sections.forEach((s, i) => {
        writeU16(table, i * 39, s.tag);
        table[i * 39 + 2] = s.codec;
        writeU64(table, i * 39 + 3, cursor);
        writeU64(table, i * 39 + 11, s.body.byteLength);
        const rawLen = s.rawLen ?? s.body.byteLength;
        writeU64(table, i * 39 + 19, rawLen);
        const blockIndexOffset = s.codec === ApexCodec.RAW ? 0 : cursor + (s.prefixLen ?? 0) + s.blockIndexOffsetInBody!;
        writeU64(table, i * 39 + 27, blockIndexOffset);
        writeU32(table, i * 39 + 35, s.codec === ApexCodec.RAW ? 0 : s.blockCount ?? 1);
        bodies.push(s.body);
        cursor += s.body.byteLength;
    });

    return concatBytes([head, table, ...bodies]);
}

// --- varints -----------------------------------------------------------------

describe('varint codec', () => {
    it('round-trips ascending rowid lists through delta encoding', () => {
        const rowids = [3, 9, 10, 700, 65535, 70000];
        const bytes = encodeDeltaVarints(rowids);
        const out = decodeDeltaVarints(rowids.length, bytes, 0);
        expect(Array.from(out.rowids)).toEqual(rowids);
        expect(out.nextPos).toBe(bytes.byteLength);
    });
});

// --- the container -----------------------------------------------------------

async function buildTestContainer(): Promise<Uint8Array> {
    // TRACKS: two lossless JSON records behind a u64 offset prefix, packed.
    const records = [
        { id: 'ethereum/0xabc/1', nft: true, title: 'Test Track One', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist' },
        { id: 'ethereum/0xabc/2', nft: true, title: 'Test Track Two', artist_id: 'sound-ethereum-xabc', artist_name: 'Test Artist' },
    ];
    const jsons = records.map(r => new TextEncoder().encode(JSON.stringify(r)));
    const offsetsPrefix = new Uint8Array(jsons.length * 8);
    let contentCursor = 0;
    jsons.forEach((j, i) => {
        writeU64(offsetsPrefix, i * 8, contentCursor);
        contentCursor += 4 + j.byteLength;
    });
    const recordsBody = concatBytes(jsons.map(lengthPrefixed));
    const tracksPacked = await compressIntoBlocks(recordsBody);
    const tracksSection: TestSection = {
        tag: SECTION_TAGS.TRACKS,
        codec: ApexCodec.DEFLATE_RAW_64K,
        body: concatBytes([offsetsPrefix, tracksPacked.body]),
        prefixLen: offsetsPrefix.byteLength,
        blockIndexOffsetInBody: tracksPacked.blockIndexOffsetInBody,
        rawLen: offsetsPrefix.byteLength + recordsBody.byteLength,
        blockCount: tracksPacked.blockCount,
    };

    // GENRE_POSTINGS: two census genres with delta-varint rowids (codec 1).
    const postingsBody = concatBytes([
        u32Buf(2), encodeDeltaVarints([0, 5]),
        u32Buf(1), encodeDeltaVarints([3]),
    ]);
    const postings = await compressIntoBlocks(postingsBody);
    const postingsSection: TestSection = {
        tag: SECTION_TAGS.GENRE_POSTINGS,
        codec: ApexCodec.DEFLATE_RAW_64K,
        body: postings.body,
        blockIndexOffsetInBody: postings.blockIndexOffsetInBody,
        rawLen: postingsBody.byteLength,
        blockCount: postings.blockCount,
    };

    // ID_DIRECTORY: two 16-byte entries, ascending hashes.
    const idEntryBuf = (hash: number[], rowid: number): Uint8Array => {
        const b = new Uint8Array(16);
        b.set(hash, 0);
        writeU32(b, 12, rowid);
        return b;
    };
    const idDirectory = concatBytes([
        idEntryBuf([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77], 0),
        idEntryBuf([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x88], 1),
    ]);
    const idSection: TestSection = { tag: SECTION_TAGS.ID_DIRECTORY, codec: ApexCodec.RAW, body: idDirectory };

    // CHUNK0: dictionaries + build meta + attestation (table order, excluding CHUNK0,
    // over the RAW bytes: packed TRACKS hashes prefix + content).
    // THREE dictionaries, each with its own leading u16 count:
    // platforms (1 entry), chains (1 entry), mimes (1 entry)
    const dicts = concatBytes([
        u16Buf(1), utf16LenPrefixedBuf('contract-wizard'),
        u16Buf(1), utf16LenPrefixedBuf('ethereum'),
        u16Buf(1), utf16LenPrefixedBuf('audio/mpeg'),
    ]);
    const buildMeta = new Uint8Array(16);
    writeU32(buildMeta, 0, 2);  // trackCount
    writeU32(buildMeta, 4, 1);  // artistCount
    writeU32(buildMeta, 8, 0);  // playlistCount
    writeU32(buildMeta, 12, 2); // genreCount
    const tracksRaw = concatBytes([offsetsPrefix, recordsBody]);
    const attestation = await Promise.all([
        sha256Bytes(tracksRaw),
        sha256Bytes(idDirectory),
        sha256Bytes(postingsBody),
    ]);
    const chunk0Body = concatBytes([
        tlv(Chunk0SubBlock.DICTIONARIES, dicts),
        tlv(Chunk0SubBlock.BUILD_META, buildMeta),
        tlv(Chunk0SubBlock.ATTESTATION, concatBytes(attestation)),
    ]);
    const chunk0Section: TestSection = { tag: SECTION_TAGS.CHUNK0, codec: ApexCodec.RAW, body: chunk0Body };

    return buildContainer([chunk0Section, tracksSection, idSection, postingsSection]);
}

describe('APEX container decode (hermetic)', () => {
    it('decodes header, chunk-0 TLVs, attestation, packed TRACKS, ID_DIRECTORY, and postings from one built container', async () => {
        const bytes = await buildTestContainer();

        const header = decodeApexHeader(bytes);
        expect(header.version).toBe(APEX_VERSION);
        expect(header.kind).toBe(0);
        expect(header.fingerprint).toBe('test-fingerprint');
        expect(header.sections).toHaveLength(4);

        // chunk-0: TLVs, dictionaries, build meta, attestation (table order minus CHUNK0)
        const chunk0Entry = getSectionEntry(header, SECTION_TAGS.CHUNK0)!;
        const chunk0 = decodeChunk0(readSectionOnDisk(bytes, chunk0Entry));
        expect(chunk0.counts).toEqual({ trackCount: 2, artistCount: 1, playlistCount: 0, genreCount: 2 });
        expect(chunk0.dicts?.platforms).toEqual(['contract-wizard']);
        const byTag = attestationByTag(header, chunk0);
        expect(byTag.size).toBe(3);

        // raw section passthrough, verified against the attestation
        const idEntry = getSectionEntry(header, SECTION_TAGS.ID_DIRECTORY)!;
        const idBytes = readSectionOnDisk(bytes, idEntry);
        const idHash = byTag.get(SECTION_TAGS.ID_DIRECTORY)!;
        expect(Buffer.from(await sha256Bytes(idBytes)).toString('hex')).toBe(Buffer.from(idHash).toString('hex'));

        // packed TRACKS: prefix + decompressed content, verified, then records
        const tracksEntry = getSectionEntry(header, SECTION_TAGS.TRACKS)!;
        const tracksOnDisk = readSectionOnDisk(bytes, tracksEntry);
        const packed = await decompressPackedSectionBody(tracksEntry, tracksOnDisk, 16);
        const tracksHash = byTag.get(SECTION_TAGS.TRACKS)!;
        expect(Buffer.from(await sha256Bytes(concatBytes([packed.prefix, packed.content]))).toString('hex'))
            .toBe(Buffer.from(tracksHash).toString('hex'));
        const records = decodeJsonRecordSection(packed.content, 2) as Array<{ id: string; title: string }>;
        expect(records.map(r => r.title)).toEqual(['Test Track One', 'Test Track Two']);

        // generic codec-1 decode refuses packed TRACKS, handles codec-1 postings
        await expect(decompressSectionBody(tracksEntry, tracksOnDisk)).rejects.toThrow(/packed/);
        const postingsEntry = getSectionEntry(header, SECTION_TAGS.GENRE_POSTINGS)!;
        const postingsBytes = readSectionOnDisk(bytes, postingsEntry);
        const postings = await decompressSectionBody(postingsEntry, postingsBytes);
        const lists = decodePostingsSection(postings, 2);
        expect(Array.from(lists[0].rowids)).toEqual([0, 5]);
        expect(Array.from(lists[1].rowids)).toEqual([3]);

        // ID_DIRECTORY binary search: buckets, ascending hashes
        const needle = u8(0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x88);
        const hit = binarySearchIdDirectory(idBytes, needle);
        expect(hit.found).toBe(true);
        expect(hit.index).toBe(1);
        const miss = binarySearchIdDirectory(idBytes, u8(0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0));
        expect(miss.found).toBe(false);
    });

    it('refuses hostile inputs: bad magic, version-too-new, oversized declared block', async () => {
        const bytes = await buildTestContainer();

        const badMagic = bytes.slice();
        badMagic[0] = 0x00;
        expect(() => decodeApexHeader(badMagic)).toThrow(ApexError);

        const tooNew = bytes.slice();
        tooNew[4] = APEX_VERSION + 1;
        expect(() => decodeApexHeader(tooNew)).toThrow(/needs a newer app/);

        // A codec-1 block index declaring more raw bytes than one 64 KiB
        // block can carry is refused before inflating.
        const raw = u8(1, 2, 3);
        const body = concatBytes([raw, u32Buf(raw.byteLength), u32Buf(128 * 1024)]);
        await expect(decompressFromBlocks(body, raw.byteLength, 1, 128 * 1024)).rejects.toThrow(/over the/);
    });

    it('bounded inflate caps output at the declared budget', async () => {
        // A well-compressing stream whose decompressed size exceeds the
        // budget: the bound aborts mid-stream instead of buffering it all.
        const bigRaw = new Uint8Array(128 * 1024).fill(7);
        const compressed = await compressIntoBlocks(bigRaw);
        const firstBlock = compressed.body.subarray(0, compressed.index[0].compLen);
        await expect(inflateRawBounded(firstBlock, 64)).rejects.toThrow(/budget/);
        // The same block within budget inflates fully.
        const ok = await inflateRawBounded(firstBlock, 64 * 1024);
        expect(ok.byteLength).toBe(64 * 1024);
    });
});

// --- search section (hand-built bytes) ---------------------------------------

describe('search section decode (hermetic)', () => {
    it('decodes dictionary, offset table, doc-gram tables, and posting slices', () => {
        const keys = [' ab', 'abc', 'bc '];
        const aLists = [[0, 4], [1], [2, 9]];
        const bLists = [[7], [2], [5]];
        const aDocGrams = [4, 6];
        const bDocGrams = [3];

        const head = new Uint8Array(20);
        writeU32(head, 0, keys.length);
        writeU32(head, 4, 2); // aTotal
        writeU32(head, 8, 1); // bTotal
        writeU32(head, 12, aDocGrams.length);
        writeU32(head, 16, bDocGrams.length);

        const dictParts: Uint8Array[] = [head];
        for (const key of keys) {
            const enc = new TextEncoder().encode(key);
            dictParts.push(u8(enc.length & 0xff, enc.length >> 8), enc); // u16 LE
        }
        const dictBytes = concatBytes(dictParts);

        // postings follow the doc tables, laid out per key: the a-slice then
        // the b-slice for key 0, then key 1's pair, etc. — the offset-table
        // cursor walks key by key. aBytes/bBytes in the table are the two
        // slice lengths the decoder reads separately.
        const aParts = aLists.map(list => concatBytes([u32Buf(list.length), encodeDeltaVarints(list)]));
        const bParts = bLists.map(list => concatBytes([u32Buf(list.length), encodeDeltaVarints(list)]));
        const postingsBytes = concatBytes(aParts.flatMap((a, i) => [a, bParts[i]]));
        const aGramsStart = dictBytes.byteLength + keys.length * 16;
        const bGramsStart = aGramsStart + aDocGrams.length * 2;
        const postingsStart = bGramsStart + bDocGrams.length * 2;

        const table = new Uint8Array(keys.length * 16);
        let cursor = postingsStart;
        keys.forEach((_, i) => {
            writeU64(table, i * 16, cursor);
            writeU32(table, i * 16 + 8, aParts[i].byteLength);
            writeU32(table, i * 16 + 12, bParts[i].byteLength);
            cursor += aParts[i].byteLength + bParts[i].byteLength;
        });

        const grams = new Uint8Array((aDocGrams.length + bDocGrams.length) * 2);
        aDocGrams.forEach((g, i) => writeU16(grams, i * 2, g));
        bDocGrams.forEach((g, i) => writeU16(grams, (aDocGrams.length + i) * 2, g));

        const body = concatBytes([dictBytes, table, grams, postingsBytes]);
        const header = decodeSearchHeader(body, aDocGrams.length, bDocGrams.length);
        expect(header.keys).toEqual(keys);
        for (let i = 0; i < keys.length; i++) {
            expect(findTrigram(header, keys[i])).toBe(i);
            const slice = decodeSearchSlice(body, header, i);
            expect(Array.from(slice.a)).toEqual(aLists[i]);
        }
        expect(findTrigram(header, 'zzz')).toBe(-1);
    });
});

// --- strip rows (hand-built bytes) --------------------------------------------

describe('strip row decode (hermetic)', () => {
    it('decodes a masked row with flags, strings, tx_id, and tags', () => {
        const name = new TextEncoder().encode('My Mixtape');
        const artist = new TextEncoder().encode('DJ Test');
        const genre = new TextEncoder().encode('house');
        const tag = new TextEncoder().encode('nina');
        const txId = new TextEncoder().encode('a'.repeat(43));

        // mask: bit0 name | bit2 tx_id | bit3 playlist_artist | bit4 genre
        //     | bit7 tags | bit11 generative | bit12 web2 | bit15 normal
        const mask = (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 7) | (1 << 11) | (1 << 12) | (1 << 15);
        const parts: Uint8Array[] = [u8(mask & 0xff, (mask >> 8) & 0xff)];
        parts.push(u8(name.length), name);
        parts.push(txId);
        parts.push(u8(artist.length), artist);
        parts.push(u8(genre.length), genre);
        parts.push(u8(1), u8(tag.length), tag);
        const body = concatBytes(parts);

        const rows = decodeStripSection(body, 1);
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe('My Mixtape');
        expect(rows[0].txId).toBe('a'.repeat(43));
        expect(rows[0].playlistArtist).toBe('DJ Test');
        expect(rows[0].genre).toBe('house');
        expect(rows[0].tags).toEqual(['nina']);
        expect(rows[0].generative).toBe(true);
        expect(rows[0].web2).toBe(true);
        expect(rows[0].genNormal).toBe(true);
        expect(rows[0].web3).toBe(false);
    });
});

// --- normalize (the query-side tokenizer lives with the codec) ----------------

describe('normalize (ported tokenizer)', () => {
    it('normalizes and extracts trigrams identically to the builder convention', () => {
        expect(normalizeSearchText('  Beyoncé × M83  ')).toBe('beyonce m83');
        expect(searchTrigrams('abc')).toEqual([' ab', 'abc', 'bc ']);
    });
});

function lengthPrefixed(json: Uint8Array): Uint8Array {
    const out = new Uint8Array(4 + json.byteLength);
    writeU32(out, 0, json.byteLength);
    out.set(json, 4);
    return out;
}
