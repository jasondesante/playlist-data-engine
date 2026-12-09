/**
 * /chunk client — single-chunk fetches at weave offsets. /chunk serves
 * BUNDLE-ALIGNED chunks on both gateways (verified live: the APEX magic
 * sat at +132872 inside the chunk containing the item start), so the
 * served chunk can begin before the item's first byte — slices are
 * clamped back into item coordinates. Proofs anchor to the bundle root
 * rather than the item's, so when the locally built bytes are available
 * they serve as the verification (byte comparison); without them the
 * caller falls back to /raw ranges, whose attestation backbone is
 * bundling-free. Gateways that omit chunk_size/absolute_end_offset
 * (turbo) get an equivalent /raw range read of the same window instead.
 */

import { b64UrlDecode } from '../codec/merkle.js';
import { RANGE_DEADLINE_MS, RawRangeError, type RawClient } from './rawClient.js';

/** Arweave's fixed chunk size — the granularity floor for /chunk reads. */
export const WEAVE_CHUNK_BYTES = 262144;

export interface ChunkClientOptions {
    /** Total item size — clamps tail chunks. */
    size: number;
    /** Locally built bytes; served chunks byte-verify against them. */
    localBytes?: Uint8Array;
    fetchImpl?: typeof fetch;
}

export interface ChunkSlice {
    /** The item's own bytes starting at `fileStart`. */
    bytes: Uint8Array;
    fileStart: number;
    via: 'chunk' | 'raw';
    localVerified: boolean | null;
}

export function createChunkClient(raw: RawClient, options: ChunkClientOptions) {
    const fetchImpl = options.fetchImpl ?? fetch;

    /** /chunk JSON body — same stall deadline as the range reads. */
    async function fetchJson(url: string): Promise<Record<string, unknown>> {
        const controller = new AbortController();
        const deadline = setTimeout(() => controller.abort(), RANGE_DEADLINE_MS);
        try {
            const res = await fetchImpl(url, { cache: 'no-store', signal: controller.signal });
            if (!res.ok) throw new RawRangeError(`${url.replace(/^https?:\/\/[^/]+/, '')} → HTTP ${res.status}`);
            return JSON.parse(await res.text()) as Record<string, unknown>;
        } finally {
            clearTimeout(deadline);
        }
    }

    function bytesEqualSlice(a: Uint8Array, b: Uint8Array, bStart: number, len: number): boolean {
        if (bStart < 0 || bStart + len > b.byteLength) return false;
        for (let i = 0; i < len; i++) if (a[i] !== b[bStart + i]) return false;
        return true;
    }

    /**
     * Fetches the item's bytes covering `fileOffset` — up to one serving
     * (a weave chunk, or the same window via /raw when the gateway omits
     * chunk bounds). Throws when served bytes disagree with the local
     * build: the strongest verification available for bundle-wrapped
     * items.
     */
    async function fetchChunkAt(fileOffset: number): Promise<ChunkSlice> {
        if (fileOffset < 0 || fileOffset >= options.size) {
            throw new RawRangeError(`file offset ${fileOffset} outside the item (size ${options.size})`);
        }
        const placement = await raw.resolvePlacement();
        const len = Math.min(WEAVE_CHUNK_BYTES, options.size - fileOffset);
        let via: 'chunk' | 'raw' = 'chunk';
        let bytes: Uint8Array;
        let fileStart = fileOffset;

        if (!Number.isSafeInteger(placement.txStart)) {
            // No weave placement (fresh gateway withheld data-offset) —
            // serve the same window from /raw and mark it as such.
            via = 'raw';
            bytes = await raw.rangeGet(fileOffset, fileOffset + len - 1);
        } else {
            const weaveOffset = placement.txStart + fileOffset;
            const body = await fetchJson(`${raw.baseFor()}/chunk/${weaveOffset}${raw.bust()}`);
            const hasBounds = body.chunk_size !== undefined && body.absolute_end_offset !== undefined;
            if (!hasBounds) {
                via = 'raw';
                bytes = await raw.rangeGet(fileOffset, fileOffset + len - 1);
            } else {
                const chunk = b64UrlDecode(String(body.chunk));
                const end = Number(body.absolute_end_offset);
                const chunkSize = Number(body.chunk_size);
                const chunkStart = end - chunkSize + 1;
                // The first bundle chunk can start BEFORE the item's first
                // byte; chunks fully inside the item start at/after it.
                const itemInChunk = Math.max(0, placement.txStart - chunkStart);
                if (itemInChunk >= chunkSize) {
                    throw new RawRangeError(`served chunk [${chunkStart}..${end}] ends before the item start ${placement.txStart}`);
                }
                fileStart = Math.max(0, chunkStart - placement.txStart);
                const slice = chunk.subarray(itemInChunk);
                bytes = slice.subarray(0, Math.min(slice.byteLength, options.size - fileStart));
            }
        }
        if (bytes.byteLength <= 0) throw new RawRangeError(`chunk slice empty at file offset ${fileOffset}`);

        let localVerified: boolean | null = null;
        if (options.localBytes) {
            const compareLen = Math.min(bytes.byteLength, options.localBytes.byteLength - fileStart);
            if (compareLen > 0 && !bytesEqualSlice(bytes, options.localBytes, fileStart, compareLen)) {
                throw new RawRangeError(`served chunk bytes differ from the local build at file offset ${fileStart}`);
            }
            // Honest reporting: verified only when the WHOLE slice lies
            // within the local build — a tail overlap is checked but
            // counts as unverifiable.
            localVerified = compareLen === bytes.byteLength;
        }
        return { bytes, fileStart, via, localVerified };
    }

    return { fetchChunkAt, WEAVE_CHUNK_BYTES };
}

export type ChunkClient = ReturnType<typeof createChunkClient>;
