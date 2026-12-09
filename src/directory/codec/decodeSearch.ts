/**
 * Trigram search section decoder (0x0005 / 0x0108) — strict mirror of
 * encodeSearch.ts. The header (head + dictionary + offset table + doc
 * lengths) parses once per session; posting slices decode per query via
 * `decodeSearchSlice`. All offsets in the table are ABSOLUTE from the
 * section start. Doc counts come from the caller (chunk-0's counts).
 */

import { ApexError, ERROR_CODES } from './layout.js';
import { decodeDeltaVarints } from './varint.js';

export interface SearchSliceLists {
    a: Uint32Array;
    b: Uint32Array;
}

export interface SearchSectionHeader {
    trigramCount: number;
    /** Dictionary keys, code-unit ascending. */
    keys: string[];
    /** Per key: ABSOLUTE postings offset + the two namespace byte spans. */
    entries: Array<{ offset: number; aBytes: number; bBytes: number }>;
    aTotal: number;
    bTotal: number;
    /** Trigram count per namespace-A/B document (length-normalized scoring). */
    aDocGrams: Uint16Array;
    bDocGrams: Uint16Array;
    /** Where the postings region begins (head + dictionary + table + doc tables). */
    postingsStart: number;
}

function readU32(body: Uint8Array, pos: number): number {
    if (pos + 4 > body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `search section u32 overruns at ${pos}`);
    }
    return (body[pos] | (body[pos + 1] << 8) | (body[pos + 2] << 16) | (body[pos + 3] << 24)) >>> 0;
}

export function decodeSearchHeader(body: Uint8Array, aDocCount: number, bDocCount: number): SearchSectionHeader {
    if (body.byteLength < 20) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `search section too short: ${body.byteLength}`);
    }
    const trigramCount = readU32(body, 0);
    const aTotal = readU32(body, 4);
    const bTotal = readU32(body, 8);
    const aDocCountInBand = readU32(body, 12);
    const bDocCountInBand = readU32(body, 16);
    if (aDocCountInBand !== aDocCount || bDocCountInBand !== bDocCount) {
        throw new ApexError(ERROR_CODES.BAD_SECTION_TABLE, `search doc counts ${aDocCountInBand}/${bDocCountInBand} do not match the extract counts ${aDocCount}/${bDocCount}`);
    }
    let pos = 20;
    const decoder = new TextDecoder();
    const keys: string[] = [];
    for (let i = 0; i < trigramCount; i++) {
        if (pos + 2 > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `search dictionary overruns at ${pos}`);
        }
        const len = body[pos] | (body[pos + 1] << 8);
        const start = pos + 2;
        if (start + len > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `search key overruns at ${start}`);
        }
        keys.push(decoder.decode(body.subarray(start, start + len)));
        pos = start + len;
    }
    const entries: Array<{ offset: number; aBytes: number; bBytes: number }> = [];
    const tableStart = pos;
    for (let i = 0; i < trigramCount; i++) {
        const base = tableStart + i * 16;
        if (base + 16 > body.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `search offset table overruns at ${base}`);
        }
        let offset = 0;
        for (let b = 7; b >= 0; b--) offset = offset * 256 + body[base + b];
        entries.push({ offset, aBytes: readU32(body, base + 8), bBytes: readU32(body, base + 12) });
    }
    const aGramsStart = tableStart + trigramCount * 16;
    if (aGramsStart + (aDocCount + bDocCount) * 2 > body.byteLength) {
        throw new ApexError(ERROR_CODES.TRUNCATED, 'search doc-length tables overrun the section');
    }
    const aDocGrams = new Uint16Array(aDocCount);
    for (let i = 0; i < aDocCount; i++) aDocGrams[i] = body[aGramsStart + i * 2] | (body[aGramsStart + i * 2 + 1] << 8);
    const bGramsStart = aGramsStart + aDocCount * 2;
    const bDocGrams = new Uint16Array(bDocCount);
    for (let i = 0; i < bDocCount; i++) bDocGrams[i] = body[bGramsStart + i * 2] | (body[bGramsStart + i * 2 + 1] << 8);
    const postingsStart = bGramsStart + bDocCount * 2;
    // LEGACY TOLERANCE: sections built before the code-point-window
    // tokenizer hold lone-surrogate keys that TextEncoder rewrote to
    // U+FFFD at write time — their on-disk order can violate ascending.
    // The attestation guarantees these bytes are the builder's; sort the
    // pairs by decoded key and drop duplicate keys (rare U+FFFD
    // collapses) so every published search section reads.
    const pairs = keys.map((key, i) => ({ key, entry: entries[i] }));
    pairs.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const finalKeys: string[] = [];
    const finalEntries: Array<{ offset: number; aBytes: number; bBytes: number }> = [];
    for (let i = 0; i < pairs.length; i++) {
        if (i > 0 && pairs[i].key === pairs[i - 1].key) continue;
        finalKeys.push(pairs[i].key);
        finalEntries.push(pairs[i].entry);
    }
    return { trigramCount: finalKeys.length, keys: finalKeys, entries: finalEntries, aTotal, bTotal, aDocGrams, bDocGrams, postingsStart };
}

/** Binary search the dictionary. Returns the entry index, or -1. */
export function findTrigram(header: SearchSectionHeader, key: string): number {
    let lo = 0;
    let hi = header.keys.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const cmp = header.keys[mid] < key ? -1 : header.keys[mid] > key ? 1 : 0;
        if (cmp === 0) return mid;
        if (cmp < 0) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}

export function decodeSearchSlice(body: Uint8Array, header: SearchSectionHeader, index: number): SearchSliceLists {
    if (index < 0 || index >= header.trigramCount) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `trigram index ${index} out of range`);
    }
    const e = header.entries[index];
    const a = decodeDeltaVarints(readU32(body, e.offset), body, e.offset + 4);
    const b = decodeDeltaVarints(readU32(body, e.offset + e.aBytes), body, e.offset + e.aBytes + 4);
    return { a: a.rowids, b: b.rowids };
}
