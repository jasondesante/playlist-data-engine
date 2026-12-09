/**
 * ULEB128 varints + delta encoding for ascending u32 rowid lists
 * (genre/playlist postings). First value is absolute, the rest are
 * gaps against the previous value.
 */

import { ApexError, ERROR_CODES } from './layout.js';

export function u32VarintLength(value: number): number {
    const v = value >>> 0;
    return v <= 1 ? 1 : Math.floor(Math.log2(v) / 7) + 1;
}

/** Writes the varint, returns the next position. */
export function writeU32Varint(out: Uint8Array, pos: number, value: number): number {
    let v = value >>> 0;
    do {
        let byte = v & 0x7f;
        v >>>= 7;
        if (v !== 0) byte |= 0x80;
        out[pos++] = byte;
    } while (v !== 0);
    return pos;
}

export function readU32Varint(bytes: Uint8Array, pos: number): { value: number; nextPos: number } {
    let value = 0;
    let shift = 0;
    for (;;) {
        if (pos >= bytes.byteLength) {
            throw new ApexError(ERROR_CODES.TRUNCATED, `varint overruns buffer at ${pos}`);
        }
        const byte = bytes[pos++];
        // The 5th (shift 28) byte may only carry u32 bits 28-31.
        if (shift === 28 && (byte & 0x7f) > 0x0f) {
            throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `varint exceeds u32 at ${pos - 1}`);
        }
        value |= (byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) break;
        shift += 7;
        if (shift > 28) {
            throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, `varint exceeds u32 at ${pos - 1}`);
        }
    }
    return { value: value >>> 0, nextPos: pos };
}

export function encodeDeltaVarints(ascending: number[]): Uint8Array {
    let total = 0;
    let prev = 0;
    for (let i = 0; i < ascending.length; i++) {
        const value = i === 0 ? ascending[0] : ascending[i] - prev;
        total += u32VarintLength(value);
        prev = ascending[i];
    }
    const out = new Uint8Array(total);
    let pos = 0;
    prev = 0;
    for (let i = 0; i < ascending.length; i++) {
        const value = i === 0 ? ascending[0] : ascending[i] - prev;
        pos = writeU32Varint(out, pos, value);
        prev = ascending[i];
    }
    return out;
}

export function decodeDeltaVarints(count: number, bytes: Uint8Array, pos: number): { rowids: Uint32Array; nextPos: number } {
    // Every varint is at least one byte — a count beyond the remaining
    // bytes cannot be satisfiable, so reject before allocating.
    if (count < 0 || count > bytes.byteLength - pos) {
        throw new ApexError(ERROR_CODES.TRUNCATED, `posting count ${count} exceeds remaining ${bytes.byteLength - pos} bytes`);
    }
    const rowids = new Uint32Array(count);
    let value = 0;
    for (let i = 0; i < count; i++) {
        const { value: raw, nextPos } = readU32Varint(bytes, pos);
        value = i === 0 ? raw : value + raw;
        rowids[i] = value;
        pos = nextPos;
    }
    return { rowids, nextPos: pos };
}
