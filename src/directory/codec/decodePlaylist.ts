/**
 * Playlist section decoders (File 2) — strict mirrors of
 * encodePlaylist.ts. Bounds-checked throughout; trailing bytes throw
 * (the codec discipline: decode faults must error, never degrade).
 */

import { ApexError, ERROR_CODES } from './layout.js';
import { decodeDeltaVarints } from './varint.js';

export interface StripRowDecoded {
    name?: string;
    localUuid?: string;
    txId?: string;
    playlistArtist?: string;
    genre?: string;
    length?: number;
    playlistType?: string;
    tags: string[];
    thumb?: string;
    image?: string;
    originalPlaylistTxId?: string;
    generative: boolean;
    /** Pure mask flag (bit 12): the playlist embeds ≥1 web2 entry. */
    web2: boolean;
    /** Pure mask flag (bit 13): the playlist embeds ≥1 non-web2 entry —
     *  with web2 this separates pure-web2 from mixed. */
    web3: boolean;
    /** Pure mask flag (bit 14): the playlist embeds ≥1 generative-store
     *  track. */
    genTrack: boolean;
    /** Pure mask flag (bit 15): the playlist embeds ≥1 non-generative
     *  entry — with genTrack this separates pure-generative from mixed. */
    genNormal: boolean;
}

/** playlist_type dictionary — mirrors encodePlaylist.PLAYLIST_TYPES. */
const PLAYLIST_TYPES = ['new', 'remix', 'ep', 'lp', 'single'] as const;

function u16At(bytes: Uint8Array, pos: number): number {
    return bytes[pos] | (bytes[pos + 1] << 8);
}

function u32At(bytes: Uint8Array, pos: number): number {
    return (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
}

function decodeRef(bytes: Uint8Array, pos: number): { value?: string; nextPos: number } {
    const kind = bytes[pos];
    if (kind === 0) return { nextPos: pos + 1 };
    if (kind === 1) {
        if (pos + 1 + 43 > bytes.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'txid ref truncated');
        return { value: new TextDecoder().decode(bytes.subarray(pos + 1, pos + 1 + 43)), nextPos: pos + 1 + 43 };
    }
    if (kind === 2) {
        const len = u16At(bytes, pos + 1);
        if (pos + 3 + len > bytes.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'URL ref truncated');
        return { value: new TextDecoder().decode(bytes.subarray(pos + 3, pos + 3 + len)), nextPos: pos + 3 + len };
    }
    throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `unknown ref kind ${kind}`);
}

export function decodeStripSection(body: Uint8Array, count: number): StripRowDecoded[] {
    const rows: StripRowDecoded[] = [];
    let pos = 0;
    const decoder = new TextDecoder();
    const readLenField = (): string => {
        if (pos + 1 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated in a length field');
        const len = body[pos];
        if (pos + 1 + len > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated in a string field');
        const value = decoder.decode(body.subarray(pos + 1, pos + 1 + len));
        pos += 1 + len;
        return value;
    };
    for (let row = 0; row < count; row++) {
        if (pos + 2 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `strip row ${row} truncated (mask)`);
        const mask = u16At(body, pos);
        // Bits 0–15 are ALL defined — the u16 mask is fully allocated
        // (generative label, web2/web3, gen-track/normal). A future flag
        // needs an extension section or a v2 mask byte; this check stays
        // as the documented saturation invariant.
        if (mask > 0xffff) throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, 'strip row mask exceeds u16');
        pos += 2;
        const decoded: StripRowDecoded = { tags: [], generative: (mask & (1 << 11)) !== 0, web2: (mask & (1 << 12)) !== 0, web3: (mask & (1 << 13)) !== 0, genTrack: (mask & (1 << 14)) !== 0, genNormal: (mask & (1 << 15)) !== 0 };
        if (mask & (1 << 0)) decoded.name = readLenField();
        if (mask & (1 << 1)) decoded.localUuid = readLenField();
        if (mask & (1 << 2)) {
            if (pos + 43 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated (tx_id)');
            decoded.txId = decoder.decode(body.subarray(pos, pos + 43));
            pos += 43;
        }
        if (mask & (1 << 3)) decoded.playlistArtist = readLenField();
        if (mask & (1 << 4)) decoded.genre = readLenField();
        if (mask & (1 << 5)) {
            if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated (length)');
            decoded.length = u32At(body, pos);
            pos += 4;
        }
        if (mask & (1 << 6)) {
            if (pos + 1 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated (type)');
            const idx = body[pos];
            pos += 1;
            if (idx !== 0xff) decoded.playlistType = PLAYLIST_TYPES[idx];
        }
        if (mask & (1 << 7)) {
            if (pos + 1 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated (tag count)');
            const tagCount = body[pos];
            pos += 1;
            for (let t = 0; t < tagCount; t++) decoded.tags.push(readLenField());
        }
        if (mask & (1 << 8)) {
            const ref = decodeRef(body, pos);
            decoded.thumb = ref.value;
            pos = ref.nextPos;
        }
        if (mask & (1 << 9)) {
            const ref = decodeRef(body, pos);
            decoded.image = ref.value;
            pos = ref.nextPos;
        }
        if (mask & (1 << 10)) {
            if (pos + 1 + 43 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'strip row truncated (original tx)');
            decoded.originalPlaylistTxId = decoder.decode(body.subarray(pos + 1, pos + 1 + 43));
            pos += 1 + 43;
        }
        rows.push(decoded);
    }
    if (pos !== body.byteLength) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `strip section has ${body.byteLength - pos} trailing bytes`);
    }
    return rows;
}

export interface FingerprintRowDecoded {
    rowid: number;
    hi: number;
    lo: number;
    count: number;
    reserved: number;
}

export function decodePlaylistFingerprints(body: Uint8Array, count: number): FingerprintRowDecoded[] {
    if (body.byteLength !== count * 20) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `fingerprints section is ${body.byteLength} bytes, expected ${count * 20}`);
    }
    const rows: FingerprintRowDecoded[] = [];
    for (let i = 0; i < count; i++) {
        const pos = i * 20;
        rows.push({
            rowid: u32At(body, pos),
            hi: u32At(body, pos + 4),
            lo: u32At(body, pos + 8),
            count: u32At(body, pos + 12),
            reserved: u32At(body, pos + 16),
        });
    }
    return rows;
}

export interface KeyedPostingsDecoded {
    keys: string[];
    lists: number[][];
}

/** 0x0103 — key-addressed genre postings. */
export function decodeKeyedPostings(body: Uint8Array): KeyedPostingsDecoded {
    const decoder = new TextDecoder();
    let pos = 0;
    if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'keyed postings truncated (count)');
    const keyCount = u32At(body, pos);
    pos += 4;
    const keys: string[] = [];
    const lists: number[][] = [];
    for (let i = 0; i < keyCount; i++) {
        if (pos + 2 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `keyed postings truncated (key ${i})`);
        const keyLen = u16At(body, pos);
        pos += 2;
        if (pos + keyLen > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `keyed postings truncated (key ${i} bytes)`);
        keys.push(decoder.decode(body.subarray(pos, pos + keyLen)));
        pos += keyLen;
        if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `keyed postings truncated (list ${i} count)`);
        const listCount = u32At(body, pos);
        pos += 4;
        const decoded = decodeDeltaVarints(listCount, body, pos);
        lists.push([...decoded.rowids]);
        pos = decoded.nextPos;
    }
    if (pos !== body.byteLength) throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `keyed postings has ${body.byteLength - pos} trailing bytes`);
    // The encoder writes keys code-unit sorted — the strict-mirror doctrine
    // asserts it instead of trusting the bytes.
    for (let i = 1; i < keys.length; i++) {
        if (!(keys[i - 1] < keys[i])) throw new ApexError(ERROR_CODES.UNSORTED, 'keyed postings dictionary is not strictly ascending');
    }
    return { keys, lists };
}

export interface ArtistPlaylistPostingsDecoded {
    keys: string[];
    direct: number[][];
    tracks: number[][];
}

/** 0x0105 — per artist (MAIN ARTISTS order), direct + via-tracks tiers. */
export function decodeArtistPlaylistPostings(body: Uint8Array, artistCount: number): ArtistPlaylistPostingsDecoded {
    const decoder = new TextDecoder();
    let pos = 0;
    if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'artist postings truncated (count)');
    const declared = u32At(body, pos);
    pos += 4;
    if (declared !== artistCount) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `artist postings count ${declared} != expected ${artistCount}`);
    }
    const keys: string[] = [];
    const direct: number[][] = [];
    const tracks: number[][] = [];
    for (let i = 0; i < artistCount; i++) {
        if (pos + 2 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist postings truncated (key ${i})`);
        const keyLen = u16At(body, pos);
        pos += 2;
        if (pos + keyLen > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist postings truncated (key ${i} bytes)`);
        keys.push(decoder.decode(body.subarray(pos, pos + keyLen)));
        pos += keyLen;
        const readList = (): number[][] => {
            if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `artist postings truncated (tier, artist ${i})`);
            const count = u32At(body, pos);
            pos += 4;
            const decoded = decodeDeltaVarints(count, body, pos);
            pos = decoded.nextPos;
            return [[...decoded.rowids]];
        };
        direct.push(readList()[0]);
        tracks.push(readList()[0]);
    }
    if (pos !== body.byteLength) throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `artist postings has ${body.byteLength - pos} trailing bytes`);
    return { keys, direct, tracks };
}

export interface TrackPostingsDecoded {
    /** 12-byte truncated identity hashes, ascending. */
    keys: Uint8Array[];
    lists: number[][];
}

/** 0x0107 — sorted hash dictionary + positional postings. */
export function decodeTrackPlaylistPostings(body: Uint8Array): TrackPostingsDecoded {
    let pos = 0;
    if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'track postings truncated (count)');
    const keyCount = u32At(body, pos);
    pos += 4;
    if (pos + keyCount * 12 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, 'track postings truncated (dictionary)');
    const keys: Uint8Array[] = [];
    for (let i = 0; i < keyCount; i++) {
        keys.push(body.subarray(pos + i * 12, pos + (i + 1) * 12));
    }
    pos += keyCount * 12;
    const lists: number[][] = [];
    for (let i = 0; i < keyCount; i++) {
        if (pos + 4 > body.byteLength) throw new ApexError(ERROR_CODES.TRUNCATED, `track postings truncated (list ${i})`);
        const count = u32At(body, pos);
        pos += 4;
        const decoded = decodeDeltaVarints(count, body, pos);
        lists.push([...decoded.rowids]);
        pos = decoded.nextPos;
    }
    if (pos !== body.byteLength) throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `track postings has ${body.byteLength - pos} trailing bytes`);
    // Dictionary must be STRICTLY ascending — duplicates AND descending
    // keys reject (the binary-search lookup degrades silently otherwise).
    for (let i = 1; i < keys.length; i++) {
        let cmp = 0;
        for (let b = 0; b < 12; b++) {
            if (keys[i - 1][b] !== keys[i][b]) { cmp = keys[i - 1][b] - keys[i][b]; break; }
        }
        if (cmp >= 0) throw new ApexError(ERROR_CODES.UNSORTED, 'track posting dictionary is not strictly ascending');
    }
    return { keys, lists };
}

/** 0x0106 — raw u32 rowids. */
export function decodePlaylistNameOrder(body: Uint8Array, playlistCount: number): number[] {
    if (body.byteLength !== playlistCount * 4) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `name order is ${body.byteLength} bytes, expected ${playlistCount * 4}`);
    }
    const out: number[] = [];
    for (let i = 0; i < playlistCount; i++) out.push(u32At(body, i * 4));
    return out;
}
