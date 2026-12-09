/**
 * APEX v1 container layout — the format contract.
 *
 * A published extract is ONE Arweave transaction whose data is a single
 * APEX file. Every internal read is a byte range whose address derives
 * from bytes already fetched:
 *
 *   [header][section table][section payloads][block indexes]
 *
 * Header (little-endian throughout):
 *   magic "APEX" (4 B) | version u16 | kind u8 (0 main / 1 playlist /
 *   2 generative) | flags u16 (reserved, 0) | buildTime u64 ms |
 *   fingerprint u16-length-prefixed UTF-8 | sectionCount u16
 *
 * Section table entry — exactly 39 bytes:
 *   tag u16 | codec u8 | offset u64 | compLen u64 | rawLen u64 |
 *   blockIndexOffset u64 | blockCount u32
 *   (offset/compLen are absolute file byte ranges. Codec-1 sections
 *   store [deflate-raw blocks][block index]; compLen covers both;
 *   blockIndexOffset is the absolute offset of the index. Codec-0
 *   sections store raw bytes: compLen == rawLen, blockIndexOffset 0,
 *   blockCount 0.)
 *
 * CHUNK0 (tag 0x0001) is always the first table entry and always codec 0.
 * The region [0, chunk0.offset + chunk0.compLen) must stay within
 * CHUNK0_BUDGET_BYTES so ONE verified /chunk GET carries the header,
 * table, and chunk-0 payload together. Chunk-0 payload is a sequence of
 * TLV sub-blocks {type u8, len u32, bytes}:
 *   0x01 string dictionaries (platform / chain / mime)
 *   0x02 census pack (main + generative kinds)
 *   0x03 build-meta counts
 *   0x04 main txId dependency record (playlist kind)
 *   0x10 section attestation (SHA-256 per non-chunk-0 section, table order)
 *   0xF0+ experiment range — readers skip unknown types via len.
 *
 * Section registry (THE CONTRACT — additive tags only, never renumber):
 *   0x0001 CHUNK0                   codec 0  header+table+census+dicts+attestation
 *   0x0002 ARTISTS                  codec 1  artist records in artistIdx order
 *   0x0003 TRACKS                   raw|packed  FULL lossless track records
 *                                            (canonical JSON, u32-prefixed);
 *                                            main builds ship PACKED (codec 1,
 *                                            u64 offset prefix REPLACES 0x0008)
 *   0x0004 ID_DIRECTORY             codec 0  16 B entries: 12 B truncated SHA-256 + u32 rowid
 *   0x000A ID_DIRECTORY_BY_TRACK    codec 0  16 B entries: 12 B truncated SHA-256(trackId) + u32 rowid
 *   0x0005 TITLES_SEARCH            codec 0  trigram search: titles→rowids +
 *                                            artist names→artist ordinals
 *   0x0006                          —        retired (was reserved TRACKS_FULL — moot: 0x0003 IS full)
 *   0x0007 GENRE_POSTINGS           codec 1  per census genre: u32 count + delta-varint rowids
 *                                            (merged primary+tagged lanes)
 *   0x000B GENRE_PRIMARY_POSTINGS   codec 1  per census genre: u32 count + delta-varint
 *                                            PRIMARY-lane rowids only (tagged = merged − primary)
 *   0x0008 TRACKS_OFFSETS           codec 0  u32 body offset per rowid into TRACKS
 *   0x0101 STRIP                    codec 1  playlist browse rows in upload order (newest first)
 *   0x0102 PLAYLIST_FINGERPRINTS    codec 1  per playlist: u32 rowid + u64 fingerprint + u32 count
 *   0x0103 GENRE_PLAYLIST_POSTINGS  codec 1  per genre: u32 count + delta-varint playlist rowids
 *   0x0104 PLAYLISTS_FULL           codec 1  [u64 body offset x playlistCount][blocks][block index]
 *   0x0105 ARTIST_PLAYLIST_POSTINGS codec 1  per artist: direct (playlist_artist) + via-track posting lists
 *   0x0106 PLAYLIST_NAME_ORDER      codec 0  u32 playlist rowids sorted by lowercase name
 *   0x0108 PLAYLIST_SEARCH          codec 0  trigram search: names+curator and
 *                                            embedded-entry text → playlist rowids
 *   0x0109 ARTISTS_FULL             codec 1  [u64 offset x artistCount][blocks][block index] — artist parity
 *   0xF000+                         experiment range (skipped by readers, hash still verified)
 *
 * TRACKS carries the COMPLETE store record per rowid — canonical JSON
 * (u32 length prefix), lossless by contract in BOTH codecs. Raw puts a
 * point lookup on record bytes with one fetch; packed (the main
 * republish codec, measured 4.9× smaller on the real store) trades
 * block-granular fetches for the compression — the reader dispatches on
 * the section's codec byte and every query path unzips transparently.
 * The attestation (SHA-256 of each section's RAW bytes, carried in chunk 0
 * — which is itself Merkle-verified) is the trust anchor for every /raw
 * range read.
 *
 * ID_DIRECTORY hashes are truncated — buckets, not exact keys. The
 * reader must re-check the decoded record after fetch.
 *
 * Reader design rule: any contiguous need >= 512 KiB is ONE /raw Range
 * GET covering the needed blocks — never per-chunk scatter.
 */

export const MAGIC_BYTES = new Uint8Array([0x41, 0x50, 0x45, 0x58]); // "APEX"
export const APEX_VERSION = 1;
export const MIN_SUPPORTED_VERSION = 1;

export enum ApexKind {
    MAIN = 0,
    PLAYLIST = 1,
    GENERATIVE = 2,
}

export enum ApexCodec {
    RAW = 0,
    DEFLATE_RAW_64K = 1,
}

export const HEADER_FIXED_BYTES = 19; // magic 4 + version 2 + kind 1 + flags 2 + buildTime 8 + sectionCount 2
export const FINGERPRINT_PREFIX_BYTES = 2;
export const SECTION_ENTRY_BYTES = 39;
export const CHUNK0_BUDGET_BYTES = 200 * 1024;

/** One section-table entry (39 bytes, little-endian — see the header contract). */
export interface SectionTableEntry {
    tag: number;
    /** ApexCodec numeric value: 0 raw, 1 deflate-raw 64 KiB blocks */
    codec: number;
    offset: number;
    compLen: number;
    rawLen: number;
    blockIndexOffset: number;
    blockCount: number;
}

export const BLOCK_SIZE_BYTES = 64 * 1024;
export const BLOCK_INDEX_ENTRY_BYTES = 8; // compLen u32 + rawLen u32
export const BULK_RANGE_THRESHOLD_BYTES = 512 * 1024;

export const ID_DIRECTORY_ENTRY_BYTES = 16;
export const ID_HASH_BYTES = 12;

export const GENRE_ID_NONE = 0xffff;
export const DICT_ID_NONE = 0xff;

export enum Chunk0SubBlock {
    DICTIONARIES = 0x01,
    CENSUS_PACK = 0x02,
    BUILD_META = 0x03,
    MAIN_TX_ID = 0x04,
    ATTESTATION = 0x10,
    EXPERIMENT_MIN = 0xf0,
}

/** Section registry — additive only, never renumber (see header contract). */
export const SECTION_TAGS = {
    CHUNK0: 0x0001,
    ARTISTS: 0x0002,
    /** FULL lossless track records: canonical JSON, u32-prefixed, upload order. */
    TRACKS: 0x0003,
    ID_DIRECTORY: 0x0004,
    /** Track-id-only point lookup: 12-byte truncated SHA-256 of the bare
     *  track id + u32 rowid — the /track/dir/<trackId> permalink's index.
     *  Added 2026-12-05; older extracts simply lack the section. */
    ID_DIRECTORY_BY_TRACK: 0x000a,
    /** Trigram search: display titles → track rowids (namespace A),
     *  artist names → artist ordinals (namespace B). Codec 0 — queries
     *  fetch per-trigram slices. */
    TITLES_SEARCH: 0x0005,
    GENRE_POSTINGS: 0x0007,
    /** Per census genre: u32 count + delta-varint rowids of ONLY the tracks
     *  whose primary genre is that key (the same lane read the census's
     *  primaryCount tallies) — the tier filter's index; tagged = merged
     *  (0x0007) minus this. Added 2026-12-05; older extracts simply lack
     *  the section. MAIN file only — the generative builder omits it. */
    GENRE_PRIMARY_POSTINGS: 0x000b,
    /** u32 byte offset per rowid into TRACKS (point lookups). */
    TRACKS_OFFSETS: 0x0008,
    STRIP: 0x0101,
    PLAYLIST_FINGERPRINTS: 0x0102,
    GENRE_PLAYLIST_POSTINGS: 0x0103,
    PLAYLISTS_FULL: 0x0104,
    /** Per artist: playlists as playlist_artist (direct) + playlists containing
     *  that artist's tracks (via-track tier). */
    ARTIST_PLAYLIST_POSTINGS: 0x0105,
    /** u32 playlist rowids sorted by lowercase name — alphabetical browse. */
    PLAYLIST_NAME_ORDER: 0x0106,
    /** Track → playlists: sorted 12-byte truncated SHA-256 key dictionary
     *  (identity `artist_id:id`, mirroring ID_DIRECTORY) + positional
     *  delta-varint posting lists — connections, rankings, suggestions. */
    TRACK_PLAYLIST_POSTINGS: 0x0107,
    /** Trigram search: playlist names + curator (namespace A) and ALL
     *  embedded entries' display text (namespace B) → playlist rowids.
     *  Codec 0, same shape as TITLES_SEARCH. */
    PLAYLIST_SEARCH: 0x0108,
    /** FULL lossless artist records: [u64 offset x artistCount][blocks][index], packed. */
    ARTISTS_FULL: 0x0109,
    EXPERIMENT_MIN: 0xf000,
} as const;

// RETIRED compact-record constants (2026-11-23 — section 0x0003 now carries
// full JSON records). Kept only until Phase 3's conversion removes their
// last references; do not build new formats on these.
export const COMPACT_BIT_TITLE = 1 << 0;
export const COMPACT_BIT_AUDIO_REF = 1 << 1;
export const COMPACT_BIT_ARTWORK_REF = 1 << 2;
export const COMPACT_BIT_TOKEN_ADDRESS = 1 << 3;
export const COMPACT_BIT_TOKEN_ID = 1 << 4;
export const COMPACT_BIT_DURATION = 1 << 5;
export const COMPACT_BIT_MIME = 1 << 6;
export const COMPACT_BIT_METADATA_EXTRA = 1 << 7;
// bits 8-15 reserved, must be 0

// Compact record flags u8.
export const COMPACT_FLAG_NFT = 1 << 0;
export const COMPACT_FLAG_AUDIO_URL_FAILED = 1 << 1;
export const COMPACT_FLAG_ARTWORK_URL_FAILED = 1 << 2;
// bits 3-7 reserved, must be 0

// Audio/artwork reference kinds: 0 = raw 43-char Arweave txid, 1 = URL string.
export const REF_KIND_TXID = 0;
export const REF_KIND_URL = 1;
export const TXID_BYTES = 43;
export const AVATAR_KIND_NONE = 0;
export const AVATAR_KIND_TXID = 1;
export const AVATAR_KIND_URL = 2;

export const ERROR_CODES = {
    BAD_MAGIC: 'APEX_BAD_MAGIC',
    VERSION_TOO_NEW: 'APEX_VERSION_TOO_NEW',
    VERSION_TOO_OLD: 'APEX_VERSION_TOO_OLD',
    TRUNCATED: 'APEX_TRUNCATED',
    BAD_SECTION_TABLE: 'APEX_BAD_SECTION_TABLE',
    CHUNK0_BUDGET_EXCEEDED: 'APEX_CHUNK0_BUDGET_EXCEEDED',
    CHUNK0_NOT_FIRST: 'APEX_CHUNK0_NOT_FIRST',
    DUPLICATE_TAG: 'APEX_DUPLICATE_TAG',
    UNSORTED: 'APEX_UNSORTED',
    FIELD_OUT_OF_RANGE: 'APEX_FIELD_OUT_OF_RANGE',
    BAD_DICTIONARY: 'APEX_BAD_DICTIONARY',
    BAD_BLOCK_INDEX: 'APEX_BAD_BLOCK_INDEX',
    DEFLATE_FAILED: 'APEX_DEFLATE_FAILED',
    HASH_MISMATCH: 'APEX_HASH_MISMATCH',
    PROOF_INVALID: 'APEX_PROOF_INVALID',
} as const;

export class ApexError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.name = 'ApexError';
        this.code = code;
    }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function encodeUtf8(s: string): Uint8Array {
    return encoder.encode(s);
}

export function decodeUtf8(bytes: Uint8Array): string {
    return decoder.decode(bytes);
}

function assertReadable(bytes: Uint8Array, pos: number, width: number): void {
    if (pos < 0 || pos + width > bytes.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `read of ${width} bytes at ${pos} overruns a ${bytes.byteLength}-byte buffer`);
    }
}

export function readU16(bytes: Uint8Array, pos: number): number {
    assertReadable(bytes, pos, 2);
    return bytes[pos] | (bytes[pos + 1] << 8);
}

export function readU32(bytes: Uint8Array, pos: number): number {
    assertReadable(bytes, pos, 4);
    return (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
}

export function readU64(bytes: Uint8Array, pos: number): number {
    assertReadable(bytes, pos, 8);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const v = dv.getBigUint64(pos, true);
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `u64 value exceeds safe integer range at ${pos}`);
    }
    return Number(v);
}

export function writeU16(out: Uint8Array, pos: number, value: number): number {
    if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `u16 value out of range: ${value}`);
    }
    out[pos] = value & 0xff;
    out[pos + 1] = (value >>> 8) & 0xff;
    return pos + 2;
}

export function writeU32(out: Uint8Array, pos: number, value: number): number {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `u32 value out of range: ${value}`);
    }
    const v = value >>> 0;
    out[pos] = v & 0xff;
    out[pos + 1] = (v >>> 8) & 0xff;
    out[pos + 2] = (v >>> 16) & 0xff;
    out[pos + 3] = (v >>> 24) & 0xff;
    return pos + 4;
}

export function writeU64(out: Uint8Array, pos: number, value: number): number {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `u64 value must be a safe non-negative integer, got ${value}`);
    }
    new DataView(out.buffer, out.byteOffset, out.byteLength).setBigUint64(pos, BigInt(value), true);
    return pos + 8;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

/** Unsigned byte-wise comparison (ID_DIRECTORY sort/search order). */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
        if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    }
    return a.length - b.length;
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of parts) {
        out.set(p, pos);
        pos += p.byteLength;
    }
    return out;
}

/** u16-length-prefixed UTF-8 string. */
export function writeLenPrefixedUtf16(out: Uint8Array, pos: number, value: string): number {
    const encoded = encodeUtf8(value);
    if (encoded.byteLength > 0xffff) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `string exceeds u16 length: ${encoded.byteLength} bytes`);
    }
    pos = writeU16(out, pos, encoded.byteLength);
    out.set(encoded, pos);
    return pos + encoded.byteLength;
}

export function readLenPrefixedUtf16(bytes: Uint8Array, pos: number): { value: string; nextPos: number } {
    assertReadable(bytes, pos, 2);
    const len = readU16(bytes, pos);
    const end = pos + 2 + len;
    if (end > bytes.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `u16-prefixed string overruns buffer at ${pos}`);
    return { value: decodeUtf8(bytes.subarray(pos + 2, end)), nextPos: end };
}

/** u8-length-prefixed UTF-8 string (255-byte cap is builder policy). */
export function writeLenPrefixedUtf8(out: Uint8Array, pos: number, value: string): number {
    const encoded = encodeUtf8(value);
    if (encoded.byteLength > 0xff) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `string exceeds u8 length: ${encoded.byteLength} bytes`);
    }
    out[pos] = encoded.byteLength;
    out.set(encoded, pos + 1);
    return pos + 1 + encoded.byteLength;
}

export function readLenPrefixedUtf8(bytes: Uint8Array, pos: number): { value: string; nextPos: number } {
    assertReadable(bytes, pos, 1);
    const len = bytes[pos];
    const end = pos + 1 + len;
    if (end > bytes.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `u8-prefixed string overruns buffer at ${pos}`);
    return { value: decodeUtf8(bytes.subarray(pos + 1, end)), nextPos: end };
}

export function utf8ByteLength(s: string): number {
    return encoder.encode(s).byteLength;
}
