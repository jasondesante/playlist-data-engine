/**
 * Codec-1 section bodies: independent deflate-raw 64 KiB blocks followed
 * by an uncompressed flat block index {compLen u32, rawLen u32} per
 * block. Any single block decompresses on its own, so a reader can
 * fetch one /raw range spanning just the blocks it needs.
 */

import {
    ApexError,
    BLOCK_INDEX_ENTRY_BYTES,
    BLOCK_SIZE_BYTES,
    ERROR_CODES,
    concatBytes,
    readU32,
    writeU32,
} from './layout.js';

export interface BlockIndexEntry {
    compLen: number;
    rawLen: number;
}

function bytesToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
    return new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(bytes);
            controller.close();
        },
    });
}

async function collectStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
    const reader = stream.getReader();
    const parts: Uint8Array[] = [];
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
    }
    return concatBytes(parts);
}

// lib.dom types the stream constructors as WritableStream<BufferSource>;
// our byte streams are Uint8Array — narrow at the boundary.
type StreamPair = ReadableWritablePair<Uint8Array, Uint8Array>;

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
    try {
        const stream = bytesToStream(input).pipeThrough(new CompressionStream('deflate-raw') as unknown as StreamPair);
        return await collectStream(stream);
    } catch (e) {
        throw new ApexError(ERROR_CODES.DEFLATE_FAILED, `deflate failed: ${e instanceof Error ? e.message : String(e)}`);
    }
}

/** Unbounded inflate — prefer inflateRawBounded for any index-addressed
 *  block (hostile indexes can declare honest sizes over bomb streams). */
export async function inflateRaw(input: Uint8Array): Promise<Uint8Array> {
    try {
        const stream = bytesToStream(input).pipeThrough(new DecompressionStream('deflate-raw') as unknown as StreamPair);
        return await collectStream(stream);
    } catch (e) {
        throw new ApexError(ERROR_CODES.DEFLATE_FAILED, `inflate failed on ${input.byteLength} compressed bytes: ${e instanceof Error ? e.message : String(e)}`);
    }
}

/**
 * Bounded inflate — aborts (canceling the stream) once the output passes
 * maxRaw bytes. The declared block length is checked BEFORE inflating,
 * but a hostile index can declare an honest 64 KiB while carrying a
 * maximal-ratio stream; the budget is what actually caps memory. Good
 * data never exceeds its declared length, so behavior is identical there.
 */
export async function inflateRawBounded(input: Uint8Array, maxRaw: number): Promise<Uint8Array> {
    try {
        const stream = bytesToStream(input).pipeThrough(new DecompressionStream('deflate-raw') as unknown as StreamPair);
        const reader = stream.getReader();
        const parts: Uint8Array[] = [];
        let total = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxRaw) {
                void reader.cancel().catch(() => { /* the budget breach is the error */ });
                throw new ApexError(ERROR_CODES.DEFLATE_FAILED, `inflate exceeds its ${maxRaw}-byte budget — hostile block refused`);
            }
            parts.push(value);
        }
        return parts.length === 1 ? parts[0] : concatBytes(parts);
    } catch (e) {
        if (e instanceof ApexError) throw e;
        throw new ApexError(ERROR_CODES.DEFLATE_FAILED, `inflate failed on ${input.byteLength} compressed bytes: ${e instanceof Error ? e.message : String(e)}`);
    }
}

export interface CompressedSection {
    /** On-disk body: [blocks][block index]. */
    body: Uint8Array;
    blockCount: number;
    /** Absolute offset of the block index within the body. */
    blockIndexOffsetInBody: number;
    rawLen: number;
    compLen: number;
    index: BlockIndexEntry[];
}

export async function compressIntoBlocks(raw: Uint8Array): Promise<CompressedSection> {
    if (raw.byteLength === 0) {
        throw new ApexError(ERROR_CODES.FIELD_OUT_OF_RANGE, 'empty sections are not published');
    }
    const blockCount = Math.ceil(raw.byteLength / BLOCK_SIZE_BYTES);
    const blocks: Uint8Array[] = [];
    const index: BlockIndexEntry[] = [];
    for (let i = 0; i < blockCount; i++) {
        const slice = raw.subarray(i * BLOCK_SIZE_BYTES, Math.min((i + 1) * BLOCK_SIZE_BYTES, raw.byteLength));
        const compressed = await deflateRaw(slice);
        blocks.push(compressed);
        index.push({ compLen: compressed.byteLength, rawLen: slice.byteLength });
    }
    const indexBytes = new Uint8Array(blockCount * BLOCK_INDEX_ENTRY_BYTES);
    let pos = 0;
    for (const entry of index) {
        pos = writeU32(indexBytes, pos, entry.compLen);
        pos = writeU32(indexBytes, pos, entry.rawLen);
    }
    const blocksBytes = concatBytes(blocks);
    const body = concatBytes([blocksBytes, indexBytes]);
    return {
        body,
        blockCount,
        blockIndexOffsetInBody: blocksBytes.byteLength,
        rawLen: raw.byteLength,
        compLen: body.byteLength,
        index,
    };
}

function readBlockIndex(body: Uint8Array, indexOffsetInBody: number, blockCount: number): BlockIndexEntry[] {
    const index: BlockIndexEntry[] = [];
    let pos = indexOffsetInBody;
    for (let i = 0; i < blockCount; i++) {
        if (pos + BLOCK_INDEX_ENTRY_BYTES > body.byteLength) {
            throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `block index entry ${i} overruns body`);
        }
        index.push({ compLen: readU32(body, pos), rawLen: readU32(body, pos + 4) });
        pos += BLOCK_INDEX_ENTRY_BYTES;
    }
    return index;
}

export async function decompressFromBlocks(
    body: Uint8Array,
    blockIndexOffsetInBody: number,
    blockCount: number,
    rawLen: number,
): Promise<Uint8Array> {
    const index = readBlockIndex(body, blockIndexOffsetInBody, blockCount);
    const parts: Uint8Array[] = [];
    let cursor = 0;
    let totalRaw = 0;
    for (let i = 0; i < blockCount; i++) {
        const { compLen, rawLen: blockRawLen } = index[i];
        if (cursor + compLen > blockIndexOffsetInBody) {
            throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `block ${i} overruns the block region`);
        }
        // Encoder invariant: no block carries more than one 64 KiB slice —
        // check before inflating to cap hostile deflate bombs.
        if (blockRawLen > BLOCK_SIZE_BYTES) {
            throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `block ${i} declares ${blockRawLen} raw bytes, over the ${BLOCK_SIZE_BYTES} block size`);
        }
        const compressed = body.subarray(cursor, cursor + compLen);
        const inflated = await inflateRawBounded(compressed, blockRawLen);
        if (inflated.byteLength !== blockRawLen) {
            throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `block ${i} inflated to ${inflated.byteLength}, index says ${blockRawLen}`);
        }
        parts.push(inflated);
        totalRaw += blockRawLen;
        cursor += compLen;
    }
    if (cursor !== blockIndexOffsetInBody) {
        throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `blocks end at ${cursor}, index starts at ${blockIndexOffsetInBody}`);
    }
    if (totalRaw !== rawLen) {
        throw new ApexError(ERROR_CODES.BAD_BLOCK_INDEX, `blocks sum to ${totalRaw} raw bytes, section declares ${rawLen}`);
    }
    return concatBytes(parts);
}

export function readBlockIndexEntries(body: Uint8Array, blockIndexOffsetInBody: number, blockCount: number): BlockIndexEntry[] {
    return readBlockIndex(body, blockIndexOffsetInBody, blockCount);
}
