/**
 * Shared hermetic APEX container primitives — the generic container
 * builder (19-byte head incl. the u16 fingerprint length, 39-byte
 * section table entries, RAW vs codec-1 sections) and the mock
 * Range-fetch that serves a container to the readers as a gateway
 * would: 206 + content-range, no data-offset header (txStart resolves
 * NaN — the readers query by absolute section offsets, which is the
 * normal path for records under two 64 KiB chunks). The MAIN-shaped
 * fixture lives in mainFixture.ts; PLAYLIST/GENERATIVE conformance
 * rides the live gate against the real pinned files.
 */
import {
    APEX_VERSION,
    ApexCodec,
    SECTION_TAGS,
    concatBytes,
    encodeDeltaVarints,
    encodeUtf8,
    writeU16,
    writeU32,
    writeU64,
} from '../../../src/directory/codec/layout.js';
import { compressIntoBlocks } from '../../../src/directory/codec/blocks.js';
import { sha256Bytes, truncateSha256Key, truncateSha256TrackKey, trackKeyHex } from '../../../src/directory/codec/keys.js';
import { normalizeSearchText, searchTrigrams } from '../../../src/directory/codec/normalize.js';

export { compressIntoBlocks, encodeDeltaVarints, normalizeSearchText, searchTrigrams, sha256Bytes, truncateSha256Key, truncateSha256TrackKey, trackKeyHex };

export function u8(...bytes: number[]): Uint8Array {
    return new Uint8Array(bytes);
}

export function u32Buf(n: number): Uint8Array {
    const b = new Uint8Array(4);
    writeU32(b, 0, n);
    return b;
}

export function utf16LenPrefixedBuf(value: string): Uint8Array {
    const enc = encodeUtf8(value);
    const b = new Uint8Array(2 + enc.byteLength);
    writeU16(b, 0, enc.byteLength);
    b.set(enc, 2);
    return b;
}

export function tlv(type: number, bytes: Uint8Array): Uint8Array {
    const head = new Uint8Array(5);
    head[0] = type;
    writeU32(head, 1, bytes.byteLength);
    return concatBytes([head, bytes]);
}

export interface TestSection {
    tag: number;
    codec: ApexCodec;
    body: Uint8Array;
    blockIndexOffsetInBody?: number;
    prefixLen?: number;
    rawLen?: number;
    blockCount?: number;
}

export function buildContainer(kindByte: number, sections: TestSection[]): Uint8Array {
    const n = sections.length;
    const fingerprint = new TextEncoder().encode('test-fingerprint');
    // 19 fixed bytes INCLUDE the u16 fingerprint length at offsets 17-18
    const head = new Uint8Array(19 + fingerprint.byteLength + 2);
    head.set([0x41, 0x50, 0x45, 0x58], 0); // "APEX"
    writeU16(head, 4, APEX_VERSION);
    head[6] = kindByte;
    writeU16(head, 7, 0); // flags
    writeU64(head, 9, 1796601600000); // buildTime
    writeU16(head, 17, fingerprint.byteLength);
    head.set(fingerprint, 19);
    writeU16(head, 19 + fingerprint.byteLength, n);
    const tableStart = head.byteLength;

    const table = new Uint8Array(n * 39);
    const bodies: Uint8Array[] = [];
    let cursor = tableStart + n * 39; // first section offset = table end
    sections.forEach((s, i) => {
        writeU16(table, i * 39, s.tag);
        table[i * 39 + 2] = s.codec;
        writeU64(table, i * 39 + 3, cursor);
        writeU64(table, i * 39 + 11, s.body.byteLength);
        const rawLen = s.rawLen ?? s.body.byteLength;
        writeU64(table, i * 39 + 19, rawLen);
        const blockIndexOffset = s.codec === ApexCodec.RAW ? 0 : cursor + (s.prefixLen ?? 0) + s.blockIndexOffsetInBody!;
        writeU64(table, i * 39 + 27, blockIndexOffset);
        writeU32(table, i * 39 + 35, s.codec === ApexCodec.RAW ? 0 : s.blockCount ?? 1);
        bodies.push(s.body);
        cursor += s.body.byteLength;
    });

    return concatBytes([head, table, ...bodies]);
}

export function lengthPrefixed(json: Uint8Array): Uint8Array {
    const out = new Uint8Array(4 + json.byteLength);
    writeU32(out, 0, json.byteLength);
    out.set(json, 4);
    return out;
}

/** A mock gateway fetch: serves the container over Range requests with
 *  206 + content-range. No data-offset header — placement resolves
 *  size-only (txStart NaN), which the readers handle by querying with
 *  absolute section offsets. */
export function mockFetchFor(container: Uint8Array) {
    return async (url: string | URL, init?: { headers?: Record<string, string> }): Promise<OKResponse> => {
        const range = init?.headers?.Range ?? '';
        const m = /bytes=(\d+)-(\d+)/.exec(range);
        if (!m) throw new Error(`mock gateway: no Range header on ${url}`);
        const start = Number(m[1]);
        const end = Number(m[2]);
        const slice = container.subarray(start, end + 1);
        return {
            status: 206,
            headers: { get: (name: string) => (name === 'content-range' ? `bytes ${start}-${end}/${container.byteLength}` : null) },
            arrayBuffer: async () => slice.slice().buffer,
            body: null,
        };
    };
}

export interface OKResponse {
    status: number;
    headers: { get(name: string): string | null };
    arrayBuffer(): Promise<ArrayBuffer>;
    body: null;
}

// --- additional shared primitives --------------------------------------------

export function u16Buf(n: number): Uint8Array {
    const b = new Uint8Array(2);
    writeU16(b, 0, n);
    return b;
}

export function hexOf(bytes: Uint8Array): string {
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
