/**
 * Client-side Merkle verification of Arweave /chunk responses.
 *
 * Faithful port of arweave-js validatePath (node construction proven
 * byte-identical; walk verified live against production containers).
 * A chunk is trusted only when BOTH hold:
 *   1. SHA256(chunk) equals the proof leaf's data_hash, and
 *   2. the data_path record walk re-hashes exactly to the container
 *      data_root.
 * A failed verification must error, never degrade into trusting bytes.
 *
 * data_path layout: N x 96-byte branch records (left hash 32, right
 * hash 32, note 32 = big-endian segment end offset) root-first, then
 * the 64-byte leaf record (data_hash 32 + note 32). The walk's reseed
 * branches are reference-faithful but unreachable from verifyChunkProof:
 * dest = min(relativeEndOffset, totalDataSize) - 1 always lands inside
 * [0, totalDataSize), so final chunks verify via the -1 decrement plus
 * the min() clamp.
 */

import { ApexError, ERROR_CODES } from './layout.js';

export const HASH_BYTES = 32;
export const NOTE_BYTES = 32;
export const LEAF_RECORD_BYTES = HASH_BYTES + NOTE_BYTES;
export const BRANCH_RECORD_BYTES = HASH_BYTES * 2 + NOTE_BYTES;

export async function sha256Bytes(input: Uint8Array): Promise<Uint8Array> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, 'crypto.subtle unavailable in this environment');
    }
    const digest = await subtle.digest('SHA-256', input as BufferSource);
    return new Uint8Array(digest);
}

export function b64UrlDecode(value: string): Uint8Array {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

export function b64UrlEncode(bytes: Uint8Array): string {
    let bin = '';
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hashParts(parts: Uint8Array[]): Promise<Uint8Array> {
    return sha256Bytes(concatAll(parts));
}

function concatAll(parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of parts) {
        out.set(p, pos);
        pos += p.byteLength;
    }
    return out;
}

function bufferToIntBE(bytes: Uint8Array): number {
    let value = 0;
    for (let i = 0; i < bytes.byteLength; i++) value = value * 256 + bytes[i];
    return value;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

interface WalkSuccess {
    valid: true;
    offset: number;
    chunkSize: number;
}

type WalkResult = WalkSuccess | false;

async function walkPath(
    id: Uint8Array,
    dest: number,
    leftBound: number,
    rightBound: number,
    path: Uint8Array,
    remainingPathBytes: number,
): Promise<WalkResult> {
    if (rightBound <= 0) return false;
    if (dest >= rightBound) {
        return walkPath(id, 0, rightBound - 1, rightBound, path, remainingPathBytes);
    }
    if (dest < 0) {
        return walkPath(id, 0, 0, rightBound, path, remainingPathBytes);
    }
    if (remainingPathBytes === LEAF_RECORD_BYTES) {
        const pathData = path.subarray(path.byteLength - remainingPathBytes, path.byteLength - remainingPathBytes + HASH_BYTES);
        const endOffsetBuffer = path.subarray(path.byteLength - NOTE_BYTES, path.byteLength);
        const pathDataHash = await hashParts([await sha256Bytes(pathData), await sha256Bytes(endOffsetBuffer)]);
        if (!bytesEqual(id, pathDataHash)) return false;
        return { valid: true, offset: rightBound - 1, chunkSize: rightBound - leftBound };
    }
    if (remainingPathBytes < LEAF_RECORD_BYTES || (remainingPathBytes - LEAF_RECORD_BYTES) % BRANCH_RECORD_BYTES !== 0) {
        return false;
    }
    const start = path.byteLength - remainingPathBytes;
    const left = path.subarray(start, start + HASH_BYTES);
    const right = path.subarray(start + HASH_BYTES, start + HASH_BYTES * 2);
    const offsetBuffer = path.subarray(start + HASH_BYTES * 2, start + BRANCH_RECORD_BYTES);
    const offset = bufferToIntBE(offsetBuffer);
    const pathHash = await hashParts([await sha256Bytes(left), await sha256Bytes(right), await sha256Bytes(offsetBuffer)]);
    if (!bytesEqual(id, pathHash)) return false;
    if (dest < offset) {
        return walkPath(left, dest, leftBound, Math.min(rightBound, offset), path, remainingPathBytes - BRANCH_RECORD_BYTES);
    }
    return walkPath(right, dest, Math.max(leftBound, offset), rightBound, path, remainingPathBytes - BRANCH_RECORD_BYTES);
}

export interface ChunkProofInput {
    /** Raw chunk bytes from the gateway response. */
    chunk: Uint8Array;
    /** Raw decoded data_path bytes (base64url decoded by the caller). */
    dataPath: Uint8Array;
    /** Raw 32-byte data_root of the container transaction. */
    dataRoot: Uint8Array;
    /** Chunk's 1-indexed end offset relative to the transaction start. */
    relativeEndOffset: number;
    /** Total transaction data size in bytes. */
    totalDataSize: number;
}

export type ChunkProofResult =
    | { verified: true; chunkSize: number; /** Chunk's last byte offset relative to tx start. */ chunkEndOffset: number }
    | { verified: false; reason: string };

export async function verifyChunkProof(input: ChunkProofInput): Promise<ChunkProofResult> {
    const { chunk, dataPath, dataRoot, relativeEndOffset, totalDataSize } = input;
    if (dataRoot.byteLength !== HASH_BYTES) {
        return { verified: false, reason: 'data_root must be 32 bytes' };
    }
    if (dataPath.byteLength < LEAF_RECORD_BYTES || (dataPath.byteLength - LEAF_RECORD_BYTES) % BRANCH_RECORD_BYTES !== 0) {
        return { verified: false, reason: `malformed data_path length ${dataPath.byteLength}` };
    }
    if (!Number.isFinite(relativeEndOffset) || relativeEndOffset < 1) {
        return { verified: false, reason: `relativeEndOffset must be a 1-indexed chunk end, got ${relativeEndOffset}` };
    }
    // Trust gate 1: the chunk bytes hash to the leaf's data_hash (last record).
    const leafDataHash = dataPath.subarray(dataPath.byteLength - LEAF_RECORD_BYTES, dataPath.byteLength - LEAF_RECORD_BYTES + HASH_BYTES);
    const chunkHash = await sha256Bytes(chunk);
    if (!bytesEqual(chunkHash, leafDataHash)) {
        return { verified: false, reason: 'SHA256(chunk) does not match the proof leaf data_hash' };
    }
    // Trust gate 2: the proof walk re-hashes to the container data_root.
    const dest = Math.min(relativeEndOffset, totalDataSize) - 1;
    const walk = await walkPath(dataRoot, dest, 0, totalDataSize, dataPath, dataPath.byteLength);
    if (walk === false) {
        return { verified: false, reason: 'data_path walk did not land on data_root' };
    }
    return { verified: true, chunkSize: walk.chunkSize, chunkEndOffset: walk.offset + 1 };
}
