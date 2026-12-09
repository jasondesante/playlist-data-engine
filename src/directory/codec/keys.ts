/**
 * @file Directory identity keys — the truncated-SHA-256 derivations the
 * ID_DIRECTORY (0x0004) and ID_DIRECTORY_BY_TRACK (0x000A) indexes hash
 * against. Relocated from the builder's encode.ts: the reader derives the
 * same keys at query time (lookup keys are buckets — the fetched record's
 * own identity is re-hashed to verify).
 */

import { encodeUtf8 } from './layout.js';
import { sha256Bytes } from './merkle.js';

/** First 12 bytes of SHA-256 over the dedup key `artistId:String(trackId)`. */
export async function truncateSha256Key(artistId: string, trackId: string): Promise<Uint8Array> {
    const digest = await sha256Bytes(encodeUtf8(`${artistId}:${String(trackId)}`));
    return digest.subarray(0, 12);
}

/** First 12 bytes of SHA-256 over the bare track id — the by-track index key. */
export async function truncateSha256TrackKey(trackId: string): Promise<Uint8Array> {
    const digest = await sha256Bytes(encodeUtf8(String(trackId)));
    return digest.subarray(0, 12);
}

/** The by-track index key as 24 hex chars — the /track/dir permalink form. */
export async function trackKeyHex(trackId: string): Promise<string> {
    const bytes = await truncateSha256TrackKey(trackId);
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
