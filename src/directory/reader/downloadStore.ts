/**
 * The sparse extract download store — browse-is-download (directoryExtract_*
 * in localForage). The published file is divided into a 4 MiB grid, and
 * every range the reader fetches is RETAINED as byte fragments inside the
 * grid blocks it touches: small slices (an artist page, a genre span) no
 * longer re-fetch on every visit — they accumulate toward complete blocks
 * organically as the directory is browsed. A block whose fragments cover
 * it entirely is promoted to HELD (the index's heldBlocks bitmap — the
 * same downstream contract the two-flank finish and the download offer
 * have always used). Reads serve from fragments when they fully cover the
 * requested range; anything less is a miss, and the reader fetches only
 * what's missing before the merge lands it.
 *
 * Coverage is byte-true: complete blocks count their full length, partial
 * blocks count their fragment bytes, so the held-percentage ticks on every
 * read. Trust is unchanged — assembled sections verify against the chunk-0
 * attestation, and blocks only ever hold bytes the same trust model
 * already accepted. The finish pass is still a TWO-FLANK download (largest
 * held run stays; everything before and after is fetched), and at 100%
 * coverage the store IS the full published file.
 *
 * Store discipline (audioCache class, not genreReadLayer class — these
 * bytes are expensive): the index is written AFTER each block's bytes
 * land, failures are LOGGED not swallowed, and clear() deletes the index
 * first then blobs in bounded batches. Single-generation: a different txId
 * sweeping through writeRange resets the store (old-extract blocks are
 * useless bytes). Existing pieces are byte-authoritative for their ranges
 * — new writes only ever fill gaps, so overlapping writes never duplicate
 * storage.
 */

import localForage from 'localforage';
import type { DirectoryKind } from '../errors.js';

/** Grid block size — bounded IndexedDB records. */
export const EXTRACT_BLOCK_BYTES = 4 * 1024 * 1024;
/** Fill segments — 8 MiB per ranged request. A stall aborts one segment;
 *  retries skip landed segments instead of restarting the attempt. */
const FILL_SEGMENT_BLOCKS = 2;

/** Per-kind store namespaces under the package's fresh key scheme — one
 *  kind's sweep never touches another kind's held bytes. */
const indexKeyFor = (kind: DirectoryKind): string => `pd_dir_store_index_${kind}`;
const blockKeyFor = (kind: DirectoryKind, index: number): string => `pd_dir_store_block_${kind}_${index}`;
const ALL_KINDS: DirectoryKind[] = ['main', 'playlist', 'generative'];
const blockPatternFor = (kind: DirectoryKind): RegExp => new RegExp(`^pd_dir_store_block_${kind}_\\d+$`);
const INDEX_VERSION = 1;

interface SparseIndex {
    version: number;
    txId: string;
    /** Published file size in bytes. */
    size: number;
    extractVersion: number;
    buildTime: number;
    /** Sorted indices of FULLY held grid blocks (the final block counts
     *  as held when its tail bytes are stored). */
    heldBlocks: number[];
    /** Byte totals per PARTIALLY held block (fragment coverage). Blocks
     *  promoted to heldBlocks drop their entry. */
    partialBytes?: Record<number, number>;
    updated_at: number;
}

/** One retained byte range inside a block: block-relative offset + bytes.
 *  Pieces are sorted, non-overlapping, and byte-identical to the file. */
interface BlockPiece {
    s: number;
    b: Uint8Array;
}

interface BlockStoreV2 {
    v: 2;
    pieces: BlockPiece[];
}

// One listener set — coverage UI (Settings chip, download buttons, the
// uploader card) re-renders as blocks land.
type Listener = () => void;
const listeners = new Set<Listener>();
function notify(): void {
    for (const fn of listeners) {
        try { fn(); } catch { /* a broken subscriber never blocks the store */ }
    }
}

export function subscribeDownloadStore(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

async function loadIndex(kind: DirectoryKind): Promise<SparseIndex | null> {
    try {
        const idx = await localForage.getItem<SparseIndex>(indexKeyFor(kind));
        if (!idx || idx.version !== INDEX_VERSION || typeof idx.txId !== 'string' || !idx.txId) return null;
        return idx;
    } catch {
        return null;
    }
}

async function saveIndex(idx: SparseIndex, kind: DirectoryKind): Promise<void> {
    idx.updated_at = Date.now();
    await localForage.setItem(indexKeyFor(kind), idx);
}

/** Write/clear serialization: every mutating store operation runs inside
 *  this chain, so load-merge-save sequences are atomic against each other
 *  (a fill flush and a browse write can no longer lose each other's
 *  pieces or promotions, and a sweep can't interleave with a write's
 *  index merge). Reads stay lockless. */
let storeChain: Promise<unknown> = Promise.resolve();
function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = storeChain.then(fn, fn);
    storeChain = run.catch(() => { /* the chain survives rejections */ });
    return run;
}

export function totalBlockCount(size: number): number {
    return Math.max(1, Math.ceil(size / EXTRACT_BLOCK_BYTES));
}

/** Length of block i for a file of `size` bytes (the final block is a tail). */
export function blockLength(index: number, size: number): number {
    const start = index * EXTRACT_BLOCK_BYTES;
    return Math.min(EXTRACT_BLOCK_BYTES, size - start);
}

/** Load a block entry as pieces. Legacy complete-block entries (raw
 *  bytes) load as one full piece; missing entries load empty. */
async function loadBlockPieces(kind: DirectoryKind, index: number): Promise<BlockPiece[]> {
    const raw = await localForage.getItem<BlockStoreV2 | Uint8Array | ArrayBuffer>(blockKeyFor(kind, index));
    if (!raw) return [];
    if (raw instanceof Uint8Array) return [{ s: 0, b: raw }];
    if (raw instanceof ArrayBuffer) return [{ s: 0, b: new Uint8Array(raw) }];
    const store = raw as BlockStoreV2;
    if (store && store.v === 2 && Array.isArray(store.pieces)) return store.pieces;
    return [];
}

/** Sub-ranges of [from, to) NOT covered by the sorted-union of `covered`. */
function gapsWithin(covered: Array<[number, number]>, from: number, to: number): Array<[number, number]> {
    const sorted = [...covered].sort((a, b) => a[0] - b[0]);
    const out: Array<[number, number]> = [];
    let cur = from;
    for (const [s, e] of sorted) {
        if (e <= cur) continue;
        if (s > cur) out.push([cur, Math.min(s, to)]);
        cur = Math.max(cur, e);
        if (cur >= to) break;
    }
    if (cur < to) out.push([cur, to]);
    return out.filter(([a, b]) => b > a);
}

/** Insert a gap-piece into the sorted piece list (non-overlapping by
 *  construction — gap pieces only fill uncovered sub-ranges), coalescing
 *  exact adjacency so fragmentation stays bounded. */
function insertPiece(pieces: BlockPiece[], piece: BlockPiece): void {
    const idx = pieces.findIndex((p) => p.s > piece.s);
    const at = idx === -1 ? pieces.length : idx;
    pieces.splice(at, 0, piece);
    const prev = pieces[at - 1];
    if (prev && prev.s + prev.b.byteLength === piece.s) {
        const merged = new Uint8Array(prev.b.byteLength + piece.b.byteLength);
        merged.set(prev.b, 0);
        merged.set(piece.b, prev.b.byteLength);
        pieces.splice(at - 1, 2, { s: prev.s, b: merged });
    }
}

/** Coverage of the sparse store for one tx. `size` is the published file
 *  size where known (the reader's placement); the index's own stamp fills
 *  in when the caller hasn't learned it yet. Partial blocks count their
 *  fragment bytes. */
export async function getCoverage(kind: DirectoryKind, txId: string, size: number): Promise<{
    heldBytes: number;
    totalBytes: number;
    percent: number;
    heldCount: number;
    totalCount: number;
    complete: boolean;
}> {
    const idx = await loadIndex(kind);
    const effSize = size > 0 ? size : (idx && idx.txId === txId ? idx.size : 0);
    const totalCount = effSize > 0 ? totalBlockCount(effSize) : 0;
    if (!idx || idx.txId !== txId || effSize <= 0) {
        return { heldBytes: 0, totalBytes: effSize, percent: 0, heldCount: 0, totalCount, complete: false };
    }
    const held = new Set(idx.heldBlocks);
    const heldCount = idx.heldBlocks.length;
    let heldBytes = idx.heldBlocks.reduce((sum, i) => sum + blockLength(i, effSize), 0);
    for (const [k, v] of Object.entries(idx.partialBytes ?? {})) {
        if (!held.has(Number(k))) heldBytes += v;
    }
    return {
        heldBytes,
        totalBytes: effSize,
        percent: effSize > 0 ? Math.min(100, (heldBytes / effSize) * 100) : 0,
        heldCount,
        totalCount,
        complete: heldCount >= totalCount && totalCount > 0,
    };
}

/** Stamp the store's generation + size without writing blocks — the
 *  download offer's first touch, so coverage reads correctly before the
 *  flanks stream. */
export async function initIndex(kind: DirectoryKind, txId: string, size: number, meta?: { extractVersion?: number; buildTime?: number }): Promise<void> {
    try {
        let idx = await loadIndex(kind);
        if (idx && idx.txId !== txId) {
            await clearAllLocked(kind);
            idx = null;
        }
        if (!idx) {
            idx = {
                version: INDEX_VERSION,
                txId,
                size,
                extractVersion: meta?.extractVersion ?? 1,
                buildTime: meta?.buildTime ?? 0,
                heldBlocks: [],
                partialBytes: {},
                updated_at: Date.now(),
            };
            await saveIndex(idx, kind);
            notify();
        } else if (idx.size !== size && size > 0) {
            idx.size = size;
            await saveIndex(idx, kind);
            notify();
        }
    } catch (err) {
        console.warn('[downloadStore] init failed:', err);
    }
}

/**
 * Serve a byte range from held data — null unless every byte of the range
 * is retained (complete blocks AND accumulated fragments both count).
 * Blocks hold raw file bytes, so serving is a concat + slice with gap
 * detection: a single missing byte means a miss, never partial data.
 */
export async function readCachedRange(kind: DirectoryKind, txId: string, start: number, endInclusive: number): Promise<Uint8Array | null> {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(endInclusive) || start < 0 || endInclusive < start) return null;
    const idx = await loadIndex(kind);
    if (!idx || idx.txId !== txId) return null;
    // A range reaching past the stored size is bogus — miss it (the
    // network path handles the request; serving zero-fill would corrupt).
    if (idx.size > 0 && endInclusive >= idx.size) return null;
    const held = new Set(idx.heldBlocks);
    const partial = idx.partialBytes ?? {};
    const firstBlock = Math.floor(start / EXTRACT_BLOCK_BYTES);
    const lastBlock = Math.floor(endInclusive / EXTRACT_BLOCK_BYTES);
    const all = new Uint8Array(endInclusive - start + 1);
    for (let i = firstBlock; i <= lastBlock; i++) {
        const blockStart = i * EXTRACT_BLOCK_BYTES;
        const from = Math.max(0, start - blockStart);
        const to = Math.min(endInclusive - blockStart + 1, blockLength(i, idx.size));
        if (to <= from) return null;
        // Cheap index pre-check for partial blocks (held blocks skip it —
        // their pieces cover fully by definition).
        if (!held.has(i) && (partial[i] ?? 0) < to - from) return null;
        const pieces = await loadBlockPieces(kind, i);
        if (held.has(i) && pieces.length === 0) {
            // Legacy complete entry stored as raw bytes (pre-fragments).
            const raw = await localForage.getItem<Uint8Array | ArrayBuffer>(blockKeyFor(kind, i));
            if (!raw) return null; // index lied — treat as uncovered
            pieces.push({ s: 0, b: raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer) });
        }
        if (pieces.length === 0) return null;
        // Assemble [from, to) from the pieces; any gap → uncovered.
        let wrote = from;
        for (const p of pieces) {
            const pieceEnd = p.s + p.b.byteLength;
            if (pieceEnd <= from) continue;
            if (p.s >= to) break;
            const s = Math.max(p.s, from);
            const e = Math.min(pieceEnd, to);
            if (s > wrote) return null; // a gap — uncovered
            all.set(p.b.subarray(s - p.s, e - p.s), blockStart - start + s);
            wrote = e;
        }
        if (wrote < to) return null;
    }
    return all;
}

/**
 * Write a fetched range into the store as byte fragments: each grid block
 * the range touches gains the gap pieces it was missing, and a block whose
 * fragments now cover it entirely is PROMOTED to held. A different txId
 * sweeps the store first. The index lands AFTER the block bytes, and is
 * RE-READ after those awaits — a sweep that landed mid-write aborts the
 * merge instead of restoring a stale generation. Returns the store's
 * generation after the attempt, so a running fill can detect it lost the
 * store.
 */
export async function writeCachedRange(kind: DirectoryKind, txId: string, start: number, bytes: Uint8Array, size: number, meta?: { extractVersion?: number; buildTime?: number; noSweep?: boolean }): Promise<string | null> {
    if (!Number.isSafeInteger(start) || start < 0 || bytes.byteLength === 0) {
        const idx = await loadIndex(kind);
        return idx?.txId ?? null;
    }
    // Serialized: the load-merge-save sequences below are atomic against
    // other writes and sweeps (a fill flush and a browse write can no
    // longer lose each other's fragments, and a mid-write sweep can't
    // transplant an old generation's coverage into a new index).
    return withStoreLock(() => writeCachedRangeLocked(kind, txId, start, bytes, size, meta));
}

async function writeCachedRangeLocked(kind: DirectoryKind, txId: string, start: number, bytes: Uint8Array, size: number, meta?: { extractVersion?: number; buildTime?: number; noSweep?: boolean }): Promise<string | null> {
    try {
        let idx = await loadIndex(kind);
        if (!idx && meta?.noSweep) {
            // The index vanished mid-fill (a sweep's clearAll) — the fill
            // must STOP, not recreate the dead generation.
            throw new StoreGenerationError('the published directory changed mid-download — restart against the new publish');
        }
        if (idx && idx.txId !== txId) {
            // noSweep (the running fill): losing the store means STOP, not
            // sweep back and fight the newer generation.
            if (meta?.noSweep) return idx.txId;
            await clearAllLocked(kind);
            idx = null;
        }
        if (!idx) {
            idx = {
                version: INDEX_VERSION,
                txId,
                size,
                extractVersion: meta?.extractVersion ?? 1,
                buildTime: meta?.buildTime ?? 0,
                heldBlocks: [],
                partialBytes: {},
                updated_at: Date.now(),
            };
        }
        const rangeEnd = start + bytes.byteLength; // exclusive
        const firstBlock = Math.floor(start / EXTRACT_BLOCK_BYTES);
        const lastBlock = Math.floor((rangeEnd - 1) / EXTRACT_BLOCK_BYTES);
        const held = new Set(idx.heldBlocks);
        const partial: Record<number, number> = { ...(idx.partialBytes ?? {}) };
        const newlyHeld: number[] = [];
        for (let i = firstBlock; i <= lastBlock; i++) {
            if (held.has(i)) continue; // immutable bytes — never rewrite
            const blockStart = i * EXTRACT_BLOCK_BYTES;
            const length = blockLength(i, size);
            const from = Math.max(0, start - blockStart);
            const to = Math.min(rangeEnd - blockStart, length);
            if (to - from <= 0) continue;
            const pieces = await loadBlockPieces(kind, i);
            const covered: Array<[number, number]> = pieces.map((p) => [p.s, p.s + p.b.byteLength]);
            const gaps = gapsWithin(covered, from, to);
            for (const [a, b] of gaps) {
                insertPiece(pieces, {
                    s: a,
                    b: bytes.slice((blockStart + a) - start, (blockStart + b) - start),
                });
            }
            let coveredBytes = 0;
            for (const p of pieces) coveredBytes += p.b.byteLength;
            await localForage.setItem(blockKeyFor(kind, i), { v: 2, pieces } satisfies BlockStoreV2);
            if (coveredBytes >= length) {
                newlyHeld.push(i);
                delete partial[i];
            } else {
                partial[i] = coveredBytes;
            }
        }
        // Under the store lock, `current` can only be OUR generation (a
        // sweep runs through the same lock) — but the txId check stays as
        // defense-in-depth for anything that ever bypasses the lock.
        const current = await loadIndex(kind);
        if (current && current.txId !== txId) {
            return current.txId; // lost the store to a newer generation
        }
        const base = current ?? idx;
        const baseHeld = new Set(base.heldBlocks);
        for (const i of newlyHeld) baseHeld.add(i);
        base.heldBlocks = [...baseHeld].sort((a, b) => a - b);
        const mergedPartial: Record<number, number> = { ...(base.partialBytes ?? {}), ...partial };
        for (const i of newlyHeld) delete mergedPartial[i];
        base.partialBytes = mergedPartial;
        await saveIndex(base, kind);
        notify();
        return base.txId;
    } catch (err) {
        if (err instanceof StoreGenerationError) throw err;
        // Expensive bytes — log, never silently pretend coverage exists.
        console.warn('[downloadStore] block write failed:', err);
        const idx = await loadIndex(kind).catch(() => null);
        return idx?.txId ?? null;
    }
}

/** The published size when THIS tx has any held data (complete blocks or
 *  fragments) — the reader's offline placement fallback. */
export async function storedSizeFor(kind: DirectoryKind, txId: string): Promise<number> {
    const idx = await loadIndex(kind);
    if (!idx || idx.txId !== txId) return 0;
    const partial = idx.partialBytes ?? {};
    const hasFragments = Object.values(partial).some((v) => v > 0);
    return idx.heldBlocks.length > 0 || hasFragments ? idx.size : 0;
}

/** The largest contiguous run of held blocks — the two-flank fill keeps
 *  it and downloads around it. */
export async function largestHeldRun(kind: DirectoryKind, txId: string, size: number): Promise<{ startBlock: number; endBlockExclusive: number }> {
    const idx = await loadIndex(kind);
    if (!idx || idx.txId !== txId || idx.heldBlocks.length === 0) return { startBlock: 0, endBlockExclusive: 0 };
    const held = new Set(idx.heldBlocks);
    const total = totalBlockCount(size);
    let bestStart = 0;
    let bestLen = 0;
    let runStart = -1;
    for (let i = 0; i < total; i++) {
        if (held.has(i)) {
            if (runStart < 0) runStart = i;
        } else if (runStart >= 0) {
            const len = i - runStart;
            if (len > bestLen) { bestLen = len; bestStart = runStart; }
            runStart = -1;
        }
    }
    if (runStart >= 0) {
        const len = total - runStart;
        if (len > bestLen) { bestLen = len; bestStart = runStart; }
    }
    return { startBlock: bestStart, endBlockExclusive: bestStart + bestLen };
}

/** Delete held data. WITHOUT a kind: every kind's store (the science
 *  button). WITH a kind: just that kind's (generation sweeps). Serialized
 *  with writes so a sweep and a write's index merge can never
 *  interleave. */
export async function clearAll(kind?: DirectoryKind): Promise<void> {
    if (kind) return withStoreLock(() => clearAllLocked(kind));
    return withStoreLock(() => Promise.all(ALL_KINDS.map((k) => clearAllLocked(k))).then(() => {}));
}

async function clearAllLocked(kind?: DirectoryKind): Promise<void> {
    try {
        const kinds = kind ? [kind] : ALL_KINDS;
        for (const k of kinds) {
            await localForage.removeItem(indexKeyFor(k));
        }
        notify();
        const allKeys = (await localForage.keys()) as string[];
        const patterns = kinds.map(blockPatternFor);
        const blockKeys = allKeys.filter((k) => typeof k === 'string' && patterns.some((p) => p.test(k)));
        for (let i = 0; i < blockKeys.length; i += 50) {
            await Promise.all(blockKeys.slice(i, i + 50).map((k) => localForage.removeItem(k)));
        }
    } catch (err) {
        console.warn('[downloadStore] clear failed:', err);
    }
}

/** Thrown when the store's generation changed under a running fill (a
 *  republish swept it) — the download must restart against the new tx. */
export class StoreGenerationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'StoreGenerationError';
    }
}

/**
 * The TWO-FLANK finish pass. Finds the largest held run and downloads
 * everything BEFORE it and everything AFTER it — one streamed range
 * request per flank (2–3 requests total), landing bytes as fragments that
 * accumulate into held blocks. Interrupted fills self-consolidate: a
 * completed flank extends the largest run, so a resume is the same shape.
 * `fetchRange(start, endInclusive, opts)` is the reader's raw range
 * transport. One fill at a time, module-wide (multiple surfaces share the
 * store). If the store's generation changes under the fill (a republish
 * sweeps it), the fill aborts with StoreGenerationError instead of
 * sweeping back.
 */
/** ONE fill at a time module-wide — two kinds' flanks would contend for
 *  bandwidth and the store lock — but tracked PER KIND so the chips can
 *  light independently. The legacy no-arg form reads "any fill". */
const fillRunningByKind = new Map<DirectoryKind, boolean>();

export function isFillRunning(kind?: DirectoryKind): boolean {
    if (kind) return fillRunningByKind.get(kind) ?? false;
    return ALL_KINDS.some((k) => fillRunningByKind.get(k) ?? false);
}

export async function fillFromSparse(
    kind: DirectoryKind,
    txId: string,
    size: number,
    fetchRange: (start: number, endInclusive: number, opts?: { onProgress?: (received: number, total: number) => void; onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void; signal?: AbortSignal }) => Promise<Uint8Array>,
    opts: { onProgress?: (phase: 'flank-1' | 'flank-2', received: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<void> {
    if (isFillRunning()) throw new Error('a directory download is already running');
    fillRunningByKind.set(kind, true);
    notify();
    try {
        await runFill(kind, txId, size, fetchRange, opts);
    } finally {
        fillRunningByKind.set(kind, false);
        notify();
    }
}

async function runFill(
    kind: DirectoryKind,
    txId: string,
    size: number,
    fetchRange: (start: number, endInclusive: number, opts?: { onProgress?: (received: number, total: number) => void; onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void; signal?: AbortSignal }) => Promise<Uint8Array>,
    opts: { onProgress?: (phase: 'flank-1' | 'flank-2', received: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<void> {
    const { startBlock, endBlockExclusive } = await largestHeldRun(kind, txId, size);
    const total = totalBlockCount(size);
    const meta = await loadIndex(kind);

    const flank = async (fromBlock: number, toBlockExclusive: number, phase: 'flank-1' | 'flank-2') => {
        if (fromBlock >= toBlockExclusive) return;
        if (opts.signal?.aborted) throw new RawAbort();
        // SEGMENTED flanks (8 MiB): a stall aborts one segment and the
        // raw client's fallback handles recovery — never the whole
        // attempt. Segments already fully held are SKIPPED, so a retry
        // after a failure CONTINUES the previous attempt instead of
        // re-downloading it.
        const segments: Array<{ startByte: number; endByte: number; bytes: number }> = [];
        for (let b = fromBlock; b < toBlockExclusive; b += FILL_SEGMENT_BLOCKS) {
            const segEndBlock = Math.min(b + FILL_SEGMENT_BLOCKS, toBlockExclusive);
            const startByte = b * EXTRACT_BLOCK_BYTES;
            const endByte = Math.min(segEndBlock * EXTRACT_BLOCK_BYTES, size) - 1;
            if (endByte < startByte) continue;
            segments.push({ startByte, endByte, bytes: endByte - startByte + 1 });
        }
        let doneBytes = 0;
        let pendingBytes = 0;
        const pending: typeof segments = [];
        for (const seg of segments) {
            const held = await readCachedRange(kind, txId, seg.startByte, seg.endByte);
            if (held) { doneBytes += seg.bytes; continue; }
            pending.push(seg);
            pendingBytes += seg.bytes;
        }
        const reportTotal = doneBytes + pendingBytes;
        if (pending.length === 0) {
            opts.onProgress?.(phase, reportTotal, reportTotal);
            return;
        }
        for (const seg of pending) {
            if (opts.signal?.aborted) throw new RawAbort();
            let chunkStart = seg.startByte;
            let buffer: Uint8Array[] = [];
            let buffered = 0;
            let flushChain: Promise<void> = Promise.resolve();
            let storeTxId = txId;
            const flush = async (upTo: number) => {
                if (upTo <= chunkStart) return;
                const spanBytes = upTo - chunkStart;
                const assembled = new Uint8Array(spanBytes);
                let pos = 0;
                while (buffered > 0 && pos < spanBytes) {
                    const head = buffer[0];
                    const take = Math.min(head.byteLength, spanBytes - pos);
                    assembled.set(head.subarray(0, take), pos);
                    pos += take;
                    if (take === head.byteLength) {
                        buffer.shift();
                        buffered -= head.byteLength;
                    } else {
                        buffer[0] = head.subarray(take);
                        buffered -= take;
                    }
                }
                storeTxId = (await writeCachedRange(kind, txId, chunkStart, assembled, size, { extractVersion: meta?.extractVersion, buildTime: meta?.buildTime, noSweep: true })) ?? storeTxId;
                chunkStart += spanBytes;
            };
            const enqueueFlush = (upTo: number): void => {
                flushChain = flushChain.then(() => flush(upTo));
            };
            await fetchRange(seg.startByte, seg.endByte, {
                signal: opts.signal,
                onProgress: (received) => opts.onProgress?.(phase, doneBytes + Math.min(received, seg.bytes), reportTotal),
                onChunk: (chunk) => {
                    buffer.push(chunk);
                    buffered += chunk.byteLength;
                    const nextWhole = chunkStart - seg.startByte + Math.floor(buffered / EXTRACT_BLOCK_BYTES) * EXTRACT_BLOCK_BYTES;
                    if (nextWhole > chunkStart - seg.startByte) {
                        enqueueFlush(seg.startByte + nextWhole);
                    }
                },
            });
            // The tail piece is smaller than a block — fragment retention
            // lands it (nothing is discarded for being partial).
            await flushChain;
            await flush(seg.endByte + 1);
            // A republish mid-fill swept the store — continuing would write
            // the old generation's blocks over the new one's. Abort, honestly.
            if (storeTxId !== txId) {
                throw new StoreGenerationError('the published directory changed mid-download — restart against the new publish');
            }
            doneBytes += seg.bytes;
            opts.onProgress?.(phase, doneBytes, reportTotal);
        }
    };

    // Flank 1: everything before the largest held run.
    await flank(0, startBlock, 'flank-1');
    if (opts.signal?.aborted) throw new RawAbort();
    // Flank 2: everything after it, to the end of the file.
    await flank(endBlockExclusive, total, 'flank-2');
}

class RawAbort extends Error {
    constructor() {
        super('range read aborted');
        this.name = 'RawRangeError';
    }
}
