/**
 * APEX v1 decoders. Reader tolerance rules: unknown section tags are
 * skipped via the table (their attested hash is still verified by the
 * caller), and unknown chunk-0 sub-block types are skipped via their
 * length prefix. Version gates refuse newer files with a "needs a
 * newer app" error and older files with a minimum-version error.
 */

import { decompressFromBlocks } from './blocks.js';
import {
    APEX_VERSION,
    ApexCodec,
    ApexError,
    ERROR_CODES,
    ID_DIRECTORY_ENTRY_BYTES,
    ID_HASH_BYTES,
    MIN_SUPPORTED_VERSION,
    SECTION_ENTRY_BYTES,
    SECTION_TAGS,
    bytesEqual,
    compareBytes,
    decodeUtf8,
    readLenPrefixedUtf8,
    readLenPrefixedUtf16,
    readU16,
    readU32,
    readU64,
} from './layout.js';
import type { SectionTableEntry } from './layout.js';
import { decodeDeltaVarints } from './varint.js';

export interface ApexHeader {
    version: number;
    kind: number;
    flags: number;
    buildTime: number;
    fingerprint: string;
    sections: SectionTableEntry[];
    /** Absolute end offset of the chunk-0 region (the budget boundary). */
    chunk0End: number;
}

export function decodeApexHeader(bytes: Uint8Array): ApexHeader {
    if (bytes.byteLength < 4 || bytes[0] !== 0x41 || bytes[1] !== 0x50 || bytes[2] !== 0x45 || bytes[3] !== 0x58) {
        throw new ApexError(ERROR_CODES.BAD_MAGIC, 'not an APEX container (bad magic)');
    }
    const version = readU16(bytes, 4);
    if (version > APEX_VERSION) {
        throw new ApexError(ERROR_CODES.VERSION_TOO_NEW, 'this extract needs a newer app');
    }
    if (version < MIN_SUPPORTED_VERSION) {
        throw new ApexError(ERROR_CODES.VERSION_TOO_OLD, `extract version ${version} is no longer supported`);
    }
    const kind = bytes[6];
    const flags = readU16(bytes, 7);
    const buildTime = readU64(bytes, 9);
    const fingerprint = readLenPrefixedUtf16(bytes, 17);
    const sectionCount = readU16(bytes, fingerprint.nextPos);
    const tableStart = fingerprint.nextPos + 2;
    const tableEnd = tableStart + sectionCount * SECTION_ENTRY_BYTES;
    if (tableEnd > bytes.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, 'section table overruns the file');
    }
    const sections: SectionTableEntry[] = [];
    for (let i = 0; i < sectionCount; i++) {
        const pos = tableStart + i * SECTION_ENTRY_BYTES;
        sections.push({
            tag: readU16(bytes, pos),
            codec: bytes[pos + 2],
            offset: readU64(bytes, pos + 3),
            compLen: readU64(bytes, pos + 11),
            rawLen: readU64(bytes, pos + 19),
            blockIndexOffset: readU64(bytes, pos + 27),
            blockCount: readU32(bytes, pos + 35),
        });
    }
    const chunk0 = sections.find(s => s.tag === 0x0001);
    const chunk0End = chunk0 ? chunk0.offset + chunk0.compLen : tableEnd;
    return { version, kind, flags, buildTime, fingerprint: fingerprint.value, sections, chunk0End };
}

export function getSectionEntry(header: ApexHeader, tag: number): SectionTableEntry | undefined {
    return header.sections.find(s => s.tag === tag);
}

/** On-disk bytes of one section, sliced from the full file. */
export function readSectionOnDisk(fileBytes: Uint8Array, entry: SectionTableEntry): Uint8Array {
    const end = entry.offset + entry.compLen;
    if (entry.offset > fileBytes.byteLength || end > fileBytes.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `section 0x${entry.tag.toString(16)} range overruns the file`);
    }
    return fileBytes.subarray(entry.offset, end);
}

/** Codec dispatch: raw sections pass through; codec-1 sections decompress.
 * Packed sections (registry: PLAYLISTS_FULL) must go through decompressPackedSectionBody. */
export async function decompressSectionBody(entry: SectionTableEntry, onDisk: Uint8Array): Promise<Uint8Array> {
    if (entry.tag === SECTION_TAGS.PLAYLISTS_FULL || entry.tag === SECTION_TAGS.ARTISTS_FULL) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `section 0x${entry.tag.toString(16)} is packed — use decompressPackedSectionBody`);
    }
    if (entry.tag === SECTION_TAGS.TRACKS && entry.codec !== ApexCodec.RAW) {
        // Packed TRACKS (generative kind): [u64 prefix][blocks][index] —
        // the generic codec-1 path would mis-slice it; the caller must
        // split with decompressPackedSectionBody(prefixLength = count × 8).
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, 'TRACKS is packed — use decompressPackedSectionBody');
    }
    if (entry.codec !== ApexCodec.RAW && entry.codec !== ApexCodec.DEFLATE_RAW_64K) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `section 0x${entry.tag.toString(16)} uses unknown codec ${entry.codec} — needs a newer app`);
    }
    if (onDisk.byteLength !== entry.compLen) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `section 0x${entry.tag.toString(16)} fetched ${onDisk.byteLength} bytes, table says ${entry.compLen}`);
    }
    if (entry.codec === ApexCodec.RAW) {
        if (onDisk.byteLength !== entry.rawLen || entry.blockCount !== 0 || entry.blockIndexOffset !== 0) {
            throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `raw section 0x${entry.tag.toString(16)} has inconsistent table entry`);
        }
        return onDisk;
    }
    const indexOffsetInBody = entry.blockIndexOffset - entry.offset;
    if (indexOffsetInBody < 0 || indexOffsetInBody > onDisk.byteLength) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `section 0x${entry.tag.toString(16)} block index offset out of range`);
    }
    return decompressFromBlocks(onDisk, indexOffsetInBody, entry.blockCount, entry.rawLen);
}

// --- Packed sections (raw prefix + compressed content) ----------------------

export interface PackedSectionParts {
    /** The uncompressed prefix, sliced from the on-disk bytes. */
    prefix: Uint8Array;
    /** The decompressed content that follows the prefix. */
    content: Uint8Array;
}

/**
 * Splits a packed section (registry: PLAYLISTS_FULL) into prefix and
 * content. Callers verify the attestation over concat(prefix, content).
 * The generic decompressor cannot handle packed sections — dispatch by
 * tag before calling it.
 */
export async function decompressPackedSectionBody(
    entry: SectionTableEntry,
    onDisk: Uint8Array,
    prefixLength: number,
): Promise<PackedSectionParts> {
    if (entry.codec !== ApexCodec.DEFLATE_RAW_64K) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `packed section 0x${entry.tag.toString(16)} must use codec 1`);
    }
    if (onDisk.byteLength !== entry.compLen) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `section 0x${entry.tag.toString(16)} fetched ${onDisk.byteLength} bytes, table says ${entry.compLen}`);
    }
    if (prefixLength < 0 || prefixLength > onDisk.byteLength) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `packed prefix length ${prefixLength} out of range for section 0x${entry.tag.toString(16)}`);
    }
    const prefix = onDisk.subarray(0, prefixLength);
    const blocksRegion = onDisk.subarray(prefixLength);
    const indexOffsetInBody = entry.blockIndexOffset - entry.offset - prefixLength;
    if (indexOffsetInBody < 0 || indexOffsetInBody > blocksRegion.byteLength) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `section 0x${entry.tag.toString(16)} block index offset out of range`);
    }
    const contentRawLen = entry.rawLen - prefixLength;
    const content = await decompressFromBlocks(blocksRegion, indexOffsetInBody, entry.blockCount, contentRawLen);
    return { prefix, content };
}

// --- Chunk-0 TLV sub-blocks -------------------------------------------------

export interface Chunk0SubBlockDecoded {
    type: number;
    bytes: Uint8Array;
}

export function decodeChunk0SubBlocks(payload: Uint8Array): Chunk0SubBlockDecoded[] {
    const blocks: Chunk0SubBlockDecoded[] = [];
    let pos = 0;
    while (pos < payload.byteLength) {
        if (pos + 5 > payload.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `chunk-0 sub-block header overruns payload at ${pos}`);
        }
        const type = payload[pos];
        const len = readU32(payload, pos + 1);
        const end = pos + 5 + len;
        if (end > payload.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `chunk-0 sub-block 0x${type.toString(16)} overruns payload`);
        }
        blocks.push({ type, bytes: payload.subarray(pos + 5, end) });
        pos = end;
    }
    return blocks;
}

// --- Dictionaries -----------------------------------------------------------

function decodeOneDictionary(bytes: Uint8Array, pos: number): { values: string[]; nextPos: number } {
    const count = readU16(bytes, pos);
    pos += 2;
    const values: string[] = [];
    for (let i = 0; i < count; i++) {
        const decoded = readLenPrefixedUtf16(bytes, pos);
        values.push(decoded.value);
        pos = decoded.nextPos;
    }
    return { values, nextPos: pos };
}

export interface StringDictionariesDecoded {
    platforms: string[];
    chains: string[];
    mimes: string[];
}

export function decodeStringDictionaries(bytes: Uint8Array): StringDictionariesDecoded {
    const platforms = decodeOneDictionary(bytes, 0);
    const chains = decodeOneDictionary(bytes, platforms.nextPos);
    const mimes = decodeOneDictionary(bytes, chains.nextPos);
    if (mimes.nextPos !== bytes.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, 'dictionaries sub-block has trailing bytes');
    }
    return { platforms: platforms.values, chains: chains.values, mimes: mimes.values };
}

// --- Census pack ------------------------------------------------------------

export interface CensusRowDecoded {
    key: string;
    name: string;
    primaryCount: number;
    tagCount: number;
    playlistCount: number;
    total: number;
}

export function decodeCensusPack(bytes: Uint8Array): CensusRowDecoded[] {
    const count = readU16(bytes, 0);
    let pos = 2;
    const rows: CensusRowDecoded[] = [];
    for (let i = 0; i < count; i++) {
        const key = readLenPrefixedUtf16(bytes, pos);
        const name = readLenPrefixedUtf16(bytes, key.nextPos);
        const countsPos = name.nextPos;
        if (countsPos + 16 > bytes.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `census row ${i} overruns buffer`);
        }
        rows.push({
            key: key.value,
            name: name.value,
            primaryCount: readU32(bytes, countsPos),
            tagCount: readU32(bytes, countsPos + 4),
            playlistCount: readU32(bytes, countsPos + 8),
            total: readU32(bytes, countsPos + 12),
        });
        pos = countsPos + 16;
    }
    if (pos !== bytes.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, 'census pack has trailing bytes');
    }
    return rows;
}

// --- Build meta -------------------------------------------------------------

export interface BuildMetaCountsDecoded {
    trackCount: number;
    artistCount: number;
    playlistCount: number;
    genreCount: number;
}

export function decodeBuildMeta(bytes: Uint8Array): BuildMetaCountsDecoded {
    if (bytes.byteLength !== 16) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `build meta must be 16 bytes, got ${bytes.byteLength}`);
    }
    return {
        trackCount: readU32(bytes, 0),
        artistCount: readU32(bytes, 4),
        playlistCount: readU32(bytes, 8),
        genreCount: readU32(bytes, 12),
    };
}

export function decodeMainTxId(bytes: Uint8Array): string {
    const { value } = readLenPrefixedUtf8(bytes, 0);
    return value;
}

export function decodeAttestation(bytes: Uint8Array): Uint8Array[] {
    if (bytes.byteLength % 32 !== 0 || bytes.byteLength === 0) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `attestation must be a multiple of 32 bytes, got ${bytes.byteLength}`);
    }
    const hashes: Uint8Array[] = [];
    for (let pos = 0; pos < bytes.byteLength; pos += 32) {
        hashes.push(bytes.subarray(pos, pos + 32));
    }
    return hashes;
}

export interface Chunk0Decoded {
    dicts?: StringDictionariesDecoded;
    census?: CensusRowDecoded[];
    counts?: BuildMetaCountsDecoded;
    mainTxId?: string;
    /** SHA-256 per non-chunk-0 section, in table order. */
    attestation: Uint8Array[];
    /** Raw sub-blocks for forward compatibility (unknown types included). */
    subBlocks: Chunk0SubBlockDecoded[];
}

export function decodeChunk0(payload: Uint8Array): Chunk0Decoded {
    const subBlocks = decodeChunk0SubBlocks(payload);
    const decoded: Chunk0Decoded = { attestation: [], subBlocks };
    for (const block of subBlocks) {
        switch (block.type) {
            case 0x01: decoded.dicts = decodeStringDictionaries(block.bytes); break;
            case 0x02: decoded.census = decodeCensusPack(block.bytes); break;
            case 0x03: decoded.counts = decodeBuildMeta(block.bytes); break;
            case 0x04: decoded.mainTxId = decodeMainTxId(block.bytes); break;
            case 0x10: decoded.attestation = decodeAttestation(block.bytes); break;
            default: break; // unknown sub-block — skipped via length prefix
        }
    }
    return decoded;
}

/**
 * Attestation order is table order excluding CHUNK0. Returns the
 * expected hash for each section entry (or null for CHUNK0), so the
 * caller can verify every fetched section — unknown tags included.
 */
export function attestationByTag(header: ApexHeader, chunk0: Chunk0Decoded): Map<number, Uint8Array> {
    const byTag = new Map<number, Uint8Array>();
    const nonChunk0 = header.sections.filter(s => s.tag !== 0x0001);
    if (chunk0.attestation.length !== nonChunk0.length) {
        throw new ApexError(ERROR_CODES.HASH_MISMATCH, `attestation carries ${chunk0.attestation.length} hashes for ${nonChunk0.length} sections`);
    }
    nonChunk0.forEach((entry, i) => byTag.set(entry.tag, chunk0.attestation[i]));
    return byTag;
}

// --- Full track records (JSON) ----------------------------------------------

/**
 * Decodes one JSON record at a u32-prefixed offset within the TRACKS
 * body. Returns the parsed record (the lossless store object) and the
 * position after it.
 */
export function decodeJsonRecordAt(body: Uint8Array, offset: number): { record: unknown; nextPos: number } {
    const len = readU32(body, offset);
    const contentStart = offset + 4;
    const nextPos = contentStart + len;
    if (nextPos > body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `JSON record at ${offset} overruns body (${len}B)`);
    }
    return {
        record: JSON.parse(decodeUtf8(body.subarray(contentStart, nextPos))),
        nextPos,
    };
}

/** Walks a whole JSON-record section (TRACKS). */
export function decodeJsonRecordSection(body: Uint8Array, trackCount: number): unknown[] {
    const records: unknown[] = [];
    let pos = 0;
    for (let i = 0; i < trackCount; i++) {
        if (pos + 4 > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `record ${i} prefix overruns body at ${pos}`);
        }
        const { record, nextPos } = decodeJsonRecordAt(body, pos);
        records.push(record);
        pos = nextPos;
    }
    if (pos !== body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `track records have ${body.byteLength - pos} trailing bytes`);
    }
    return records;
}

// --- Artists -----------------------------------------------------------------// --- Artists -----------------------------------------------------------------

export interface AudioRefDecoded {
    kind: 'txid' | 'url';
    value: string;
}

export interface ArtistRecordDecoded {
    artistKey: string;
    name: string;
    avatar?: AudioRefDecoded;
    totalTracks: number;
    rowidStart: number;
    rowCount: number;
}

export function decodeArtistsSection(body: Uint8Array, artistCount: number): ArtistRecordDecoded[] {
    const artists: ArtistRecordDecoded[] = [];
    let pos = 0;
    for (let i = 0; i < artistCount; i++) {
        if (pos + 2 > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} prefix overruns body at ${pos}`);
        }
        const len = readU16(body, pos);
        const end = pos + 2 + len;
        if (end > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} overruns body`);
        }
        const content = body.subarray(pos + 2, end);
        let cpos = 0;
        // Explicit per-field bounds — undefined-coerced lengths must never
        // reach an arithmetic check.
        if (content.byteLength < 1) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} record is empty`);
        const keyLen = content[cpos];
        cpos += 1;
        if (cpos + keyLen + 2 > content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} key overruns record`);
        const artistKey = decodeUtf8(content.subarray(cpos, cpos + keyLen));
        cpos += keyLen;
        const nameLen = readU16(content, cpos);
        cpos += 2;
        if (cpos + nameLen + 12 > content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} fields overrun record`);
        const name = decodeUtf8(content.subarray(cpos, cpos + nameLen));
        cpos += nameLen;
        const totalTracks = readU32(content, cpos);
        const rowidStart = readU32(content, cpos + 4);
        const rowCount = readU32(content, cpos + 8);
        cpos += 12;
        const artist: ArtistRecordDecoded = { artistKey, name, totalTracks, rowidStart, rowCount };
        if (cpos < content.byteLength) {
            const kind = content[cpos];
            if (kind === 1) {
                const end2 = cpos + 1 + 43;
                if (end2 !== content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} avatar overruns record`);
                artist.avatar = { kind: 'txid', value: String.fromCharCode(...content.subarray(cpos + 1, end2)) };
            } else if (kind === 2) {
                if (cpos + 3 > content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} avatar overruns record`);
                const urlLen = readU16(content, cpos + 1);
                const end2 = cpos + 3 + urlLen;
                if (end2 !== content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} avatar overruns record`);
                artist.avatar = { kind: 'url', value: decodeUtf8(content.subarray(cpos + 3, end2)) };
            } else if (kind === 0) {
                if (cpos + 1 !== content.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} has trailing bytes after the avatar`);
            } else {
                throw new ApexError(ERROR_CODES.TRUNCATED, `artist ${i} has unknown avatar kind ${kind}`);
            }
        }
        artists.push(artist);
        pos = end;
    }
    if (pos !== body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `artists section has ${body.byteLength - pos} trailing bytes`);
    }
    return artists;
}

// --- ID_DIRECTORY -------------------------------------------------------------

export interface IdDirectoryEntryDecoded {
    hash12: Uint8Array;
    rowid: number;
}

export function decodeIdDirectoryEntry(body: Uint8Array, index: number): IdDirectoryEntryDecoded {
    if (!Number.isInteger(index) || index < 0) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `ID entry index must be a non-negative integer, got ${index}`);
    }
    const start = index * ID_DIRECTORY_ENTRY_BYTES;
    if (start + ID_DIRECTORY_ENTRY_BYTES > body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `ID entry ${index} overruns body`);
    }
    return {
        hash12: body.subarray(start, start + ID_HASH_BYTES),
        rowid: readU32(body, start + ID_HASH_BYTES),
    };
}

export function idDirectoryCount(body: Uint8Array): number {
    if (body.byteLength % ID_DIRECTORY_ENTRY_BYTES !== 0) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `ID_DIRECTORY size ${body.byteLength} is not a multiple of ${ID_DIRECTORY_ENTRY_BYTES}`);
    }
    return body.byteLength / ID_DIRECTORY_ENTRY_BYTES;
}

/**
 * Byte-wise binary search over the sorted 12-byte hashes. Truncated
 * hashes are buckets — a `found` hit still requires the reader to
 * verify the decoded record's actual identity after fetch.
 */
export function binarySearchIdDirectory(body: Uint8Array, hash12: Uint8Array): { found: boolean; index: number } {
    if (hash12.byteLength !== ID_HASH_BYTES) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, 'search hash must be 12 bytes');
    }
    let low = 0;
    let high = idDirectoryCount(body);
    while (low < high) {
        const mid = (low + high) >>> 1;
        const entry = decodeIdDirectoryEntry(body, mid);
        const cmp = compareBytes(entry.hash12, hash12);
        if (cmp < 0) low = mid + 1;
        else high = mid;
    }
    if (low < idDirectoryCount(body)) {
        const entry = decodeIdDirectoryEntry(body, low);
        if (bytesEqual(entry.hash12, hash12)) return { found: true, index: low };
    }
    return { found: false, index: low };
}

// --- Genre postings -----------------------------------------------------------

export interface PostingListDecoded {
    count: number;
    rowids: Uint32Array;
}

export function decodePostingsSection(body: Uint8Array, genreCount: number): PostingListDecoded[] {
    const lists: PostingListDecoded[] = [];
    let pos = 0;
    for (let g = 0; g < genreCount; g++) {
        if (pos + 4 > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `posting list ${g} count overruns body`);
        }
        const count = readU32(body, pos);
        pos += 4;
        const { rowids, nextPos } = decodeDeltaVarints(count, body, pos);
        lists.push({ count, rowids });
        pos = nextPos;
    }
    if (pos !== body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `postings section has ${body.byteLength - pos} trailing bytes`);
    }
    return lists;
}
