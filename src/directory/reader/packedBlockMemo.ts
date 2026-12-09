/**
 * Packed block session memo — shared by the MAIN reader (packed TRACKS +
 * ARTISTS_FULL) and the playlist reader (PLAYLISTS_FULL). Inflated block
 * bytes keyed by ABSOLUTE disk start (blocks sit back-to-back within a
 * section and sections occupy disjoint file regions, so one key space is
 * collision-free). Insertion-order LRU, byte-accounted, per-reader
 * instance: GC'd with the reader, never crosses files. Bytes already
 * fetched and verified this session never re-fetch — repeat queries and
 * doubled callers ride memory. Concurrent identical runs share ONE
 * signal-free in-flight promise (a caller's cancellation must not kill a
 * shared fetch out from under others); a rejected fetch clears its entry
 * unconditionally so callers retry fresh — never a poisoned single-flight.
 */

import { inflateRawBounded } from '../codec/blocks.js';

export interface PackedMemoBlock {
    diskStart: number;
    diskEnd: number;
    rawStart: number;
    rawLen: number;
}
export interface PackedMemoRun {
    diskStart: number;
    diskEnd: number;
    blocks: PackedMemoBlock[];
}

export interface PackedBlockMemo {
    /** Run union: memo-held blocks splice in wire-free; the rest fetch as
     *  ONE range GET per disk-contiguous hole via the supplied fetcher.
     *  Output begins at run.blocks[0].rawStart — callers compute their
     *  record-local offsets against it. */
    inflateRun: (
        run: PackedMemoRun,
        fetchRange: (start: number, endInclusive: number) => Promise<Uint8Array>,
    ) => Promise<Uint8Array>;
}

const DEFAULT_CAP_BYTES = 8 * 1024 * 1024;

export function createPackedBlockMemo(opts?: { capBytes?: number }): PackedBlockMemo {
    const cap = opts?.capBytes ?? DEFAULT_CAP_BYTES;
    const memo = new Map<number, Uint8Array>();
    let memoBytes = 0;
    const inflight = new Map<string, Promise<Uint8Array>>();

    function memoBlock(diskStart: number, bytes: Uint8Array): void {
        const held = memo.get(diskStart);
        if (held === bytes) return;
        if (held) {
            memoBytes -= held.byteLength;
            memo.delete(diskStart);
        }
        memo.set(diskStart, bytes);
        memoBytes += bytes.byteLength;
        while (memoBytes > cap && memo.size > 1) {
            const oldestKey = memo.keys().next().value;
            if (oldestKey === undefined) break;
            const oldest = memo.get(oldestKey);
            memo.delete(oldestKey);
            memoBytes -= oldest ? oldest.byteLength : 0;
        }
    }

    return {
        async inflateRun(run, fetchRange) {
            const key = `${run.diskStart}:${run.diskEnd}`;
            const joined = inflight.get(key);
            if (joined) return joined;
            const task = (async () => {
                const parts: Uint8Array[] = [];
                let pending: PackedMemoBlock[] = [];
                let pendingDiskStart = 0;
                const flush = async (): Promise<void> => {
                    if (pending.length === 0) return;
                    const merged = await fetchRange(pendingDiskStart, pending[pending.length - 1].diskEnd - 1);
                    let offset = 0;
                    for (const block of pending) {
                        const compressed = merged.subarray(offset, offset + (block.diskEnd - block.diskStart));
                        offset += block.diskEnd - block.diskStart;
                        const inflated = await inflateRawBounded(compressed, block.rawLen);
                        if (inflated.byteLength !== block.rawLen) {
                            throw new Error(`block inflated to ${inflated.byteLength}B, index says ${block.rawLen}B`);
                        }
                        memoBlock(block.diskStart, inflated);
                        parts.push(inflated);
                    }
                    pending = [];
                };
                for (const block of run.blocks) {
                    const held = memo.get(block.diskStart);
                    if (held) {
                        memo.delete(block.diskStart);
                        memo.set(block.diskStart, held); // touch → LRU recency
                        await flush();
                        parts.push(held);
                    } else {
                        if (pending.length === 0) pendingDiskStart = block.diskStart;
                        pending.push(block);
                    }
                }
                await flush();
                return parts.length === 1 ? parts[0] : concatParts(parts);
            })().finally(() => { inflight.delete(key); });
            inflight.set(key, task);
            return task;
        },
    };
}

function concatParts(parts: Uint8Array[]): Uint8Array {
    if (parts.length === 1) return parts[0];
    const total = parts.reduce((n, p) => n + p.byteLength, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.byteLength;
    }
    return out;
}
