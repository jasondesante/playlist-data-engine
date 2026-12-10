/**
 * createPlaylistExtractReader — the File 2 (playlist extract) reader.
 * Shares the transport (rawClient/chunkClient/sessionCache) with the main
 * reader but is a SEPARATE open/section implementation — two
 * implementations of one contract cross-check each other (the Lab
 * precedent). The session cache runs under the 'playlist' namespace so
 * both readers serve concurrently without thrashing each other.
 *
 * Rowid = STRIP ordinal everywhere; the section set (0x0101..0x0107)
 * joins through it. Point lookups into PLAYLISTS_FULL fetch the offset
 * row + covering blocks only — a 31.9 MB playlist costs its blocks, not
 * the section.
 */

import {
    BLOCK_SIZE_BYTES,
    SECTION_TAGS,
    concatBytes,
    readU32,
    readU64,
} from '../codec/layout.js';
import {
    attestationByTag,
    decodeApexHeader,
    decodeChunk0,
    decompressPackedSectionBody,
    decompressSectionBody,
    getSectionEntry,
} from '../codec/decode.js';
import type { ApexHeader, Chunk0Decoded } from '../codec/decode.js';
import type { SectionTableEntry } from '../codec/layout.js';
import { truncateSha256Key } from '../codec/keys.js';
import { sha256Bytes } from '../codec/merkle.js';
import { createRawClient, RawRangeError, type RawClient, type SparseCacheHooks } from './rawClient.js';
import { createPackedBlockMemo } from './packedBlockMemo.js';
import { openSearchIndex, rankedQuery, type SearchIndex } from './search.js';
import { searchTrigrams } from '../codec/normalize.js';
import {
    loadReadManifest,
    readBlock,
    resetReadCache,
    writeBlock,
} from './sessionCache.js';
import type { ReadManifest } from './sessionCache.js';
import {
    decodeArtistPlaylistPostings,
    decodeKeyedPostings,
    decodePlaylistFingerprints,
    decodePlaylistNameOrder,
    decodeStripSection,
    decodeTrackPlaylistPostings,
} from '../codec/decodePlaylist.js';
import type {
    ArtistPlaylistPostingsDecoded,
    KeyedPostingsDecoded,
    StripRowDecoded,
    TrackPostingsDecoded,
} from '../codec/decodePlaylist.js';
import type { DirectoryPlaylistRecord, DirectoryPlaylistSortOrder, DirectoryPlaylistStripRow } from '../types.js';

/** Source-prefix for playlist fingerprints — same convention as the main
 *  source's (`extract:<txId>:<buildTime>`); source-prefixed fingerprints
 *  self-partition local vs remote rows. */
export const PLAYLIST_FP_PREFIX = 'extract:';

/** Sections at or under this size memoize decoded-bytes-wise; the packed
 *  PLAYLISTS_FULL is queried by offset, never read whole. */
const SECTION_CACHE_MAX_BYTES = 4 * 1024 * 1024;

export class PlaylistExtractReadError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PlaylistExtractReadError';
    }
}

export interface PlaylistExtractOptions {
    txId: string;
    gatewayBase: string;
    freshGatewayBase: string;
    publishedAt?: number;
    /** Pin every read to one gateway — disables the 30-min rule and
     *  cross-gateway fallback (the demo's gateway control). */
    gatewayOverride?: 'arweave' | 'turbo';
    fetchImpl?: typeof fetch;
    /** Deterministic escalation lanes after both pinned gateways fail —
     *  passed through to the raw client (never contacted on the happy
     *  path). */
    fallbackGateways?: string[];
    /** The last-resort AR.IO Wayfinder tier (default ON, lazy-imported
     *  on first escalation) — passed through to the raw client. */
    wayfinderFallback?: boolean;
    now?: () => number;
    /** Session-cache reads (default true). */
    useCache?: boolean;
    /** Sparse download store hooks (browse-is-download) — held ranges
     *  serve with zero network; fetched ranges land as grid blocks. */
    sparseCache?: SparseCacheHooks;
}

export interface OpenedPlaylistExtract {
    header: ApexHeader;
    chunk0: Chunk0Decoded;
    /** The main extract this File 2 build cross-references (chunk-0
     *  MAIN_TX_ID record) — the web3 identity space 0x0107 hashes
     *  against (web2 entries hash their platform identity instead:
     *  '<platform-id>:<platform-track-id>'). */
    mainTxId?: string;
    counts: {
        playlistCount: number;
        trackCount: number;
        artistCount: number;
        genreCount: number;
    };
    /** Total served size in bytes. */
    size: number;
    /** Build-instant fingerprint the publish tagged. */
    fingerprint: string;
    entry(tag: number): SectionTableEntry | undefined;
    attestation(tag: number): Uint8Array | undefined;
}

export interface FetchedPlaylistSection {
    tag: number;
    raw: Uint8Array;
    bytesOnDisk: number;
    fromCache: boolean;
    ms: number;
}

export function createPlaylistExtractReader(options: PlaylistExtractOptions) {
    const raw: RawClient = createRawClient(options);
    const useCache = options.useCache !== false;
    const sparseCache = options.sparseCache;

    let opened: OpenedPlaylistExtract | null = null;
    let openInflight: Promise<OpenedPlaylistExtract> | null = null;
    let size = 0;
    let cacheManifest: ReadManifest | null = null;
    const singleFlight = new Map<string, Promise<Uint8Array>>();
    /** Per-reader decoded-section memo (small sections only). */
    const sectionMemo = new Map<number, Uint8Array>();
    /** Packed-section framing memos — the offset table and block index
     *  are immutable for the life of the extract; memoized per reader so
     *  every detail click costs ONE request (the covering blocks). */
    let offsetTableMemo: Uint8Array | null = null;
    let blockIndexMemo: Uint8Array | null = null;
    // Packed block session memo (the main reader's discipline — see
    // packedBlockMemo.ts). Repeat detail clicks ride memory, not the wire.
    const packedBlocks = createPackedBlockMemo();

    /** Rejects with the canonical transport-abort shape if the caller's
     *  signal fires first — the shared fetch itself keeps running for
     *  other callers and memoizes on settle. */
    function raceAbort<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const onAbort = () => reject(new RawRangeError('range read aborted'));
            if (signal.aborted) { onAbort(); return; }
            signal.addEventListener('abort', onAbort, { once: true });
            task.then(
                (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
                (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
            );
        });
    }
    /** Decoded-structure memos — decode once per reader lifetime. */
    let stripMemo: StripRowDecoded[] | null = null;
    let nameOrderMemo: number[] | null = null;
    let genrePostingsMemo: KeyedPostingsDecoded | null = null;
    let artistPostingsMemo: ArtistPlaylistPostingsDecoded | null = null;
    let trackPostingsMemo: TrackPostingsDecoded | null = null;
    let fingerprintsMemo: ReturnType<typeof decodePlaylistFingerprints> | null = null;

    // ---- HEAD ------------------------------------------------------------

    /** Head bytes = header + table + chunk-0 payload (≤ budget + slack). */
    async function readHead(): Promise<Uint8Array> {
        const placement = await raw.resolvePlacement();
        size = placement.size;
        const headLen = Math.min(64 * 1024 + 200 * 1024, size);
        let head = await raw.rangeGet(0, headLen - 1);
        const header = decodeApexHeader(head);
        if (header.chunk0End > size) {
            throw new PlaylistExtractReadError(`header chunk-0 region ${header.chunk0End} exceeds the served size ${size}`);
        }
        if (header.chunk0End > head.byteLength) {
            const topUp = Math.min(header.chunk0End, size);
            const rest = await raw.rangeGet(head.byteLength, topUp - 1);
            head = concatBytes([head, rest]);
        }
        return head.subarray(0, Math.min(header.chunk0End, head.byteLength));
    }

    async function open(): Promise<OpenedPlaylistExtract> {
        if (opened) return opened;
        if (openInflight) return openInflight;
        openInflight = doOpen();
        try {
            return await openInflight;
        } finally {
            openInflight = null;
        }
    }

    function readSectionOnDiskLocal(fileBytes: Uint8Array, entry: SectionTableEntry): Uint8Array {
        return fileBytes.subarray(entry.offset, entry.offset + entry.compLen);
    }

    async function doOpen(): Promise<OpenedPlaylistExtract> {
        let headBytes: Uint8Array | null = null;
        if (useCache) {
            cacheManifest = await loadReadManifest(options.txId, 'playlist');
            if (!cacheManifest) cacheManifest = await resetReadCache(options.txId, 0, 'playlist');
            headBytes = await readBlock(cacheManifest, 'head');
            if (headBytes) {
                try {
                    const probe = decodeApexHeader(headBytes);
                    const probeEntry = getSectionEntry(probe, SECTION_TAGS.CHUNK0);
                    if (probeEntry) decodeChunk0(readSectionOnDiskLocal(headBytes, probeEntry));
                } catch {
                    headBytes = null;
                }
            }
        }
        let head: Uint8Array;
        if (headBytes) {
            head = headBytes;
            const placement = await raw.resolvePlacement();
            size = placement.size;
        } else {
            head = await readHead();
            if (useCache && cacheManifest) await writeBlock(cacheManifest, 'head', head);
        }

        const header = decodeApexHeader(head);
        const chunk0Entry = getSectionEntry(header, SECTION_TAGS.CHUNK0);
        if (!chunk0Entry) throw new PlaylistExtractReadError('no CHUNK0 table entry');
        const chunk0 = decodeChunk0(readSectionOnDiskLocal(head, chunk0Entry));
        const attestations = attestationByTag(header, chunk0);
        const counts = {
            playlistCount: chunk0.counts?.playlistCount ?? 0,
            trackCount: chunk0.counts?.trackCount ?? 0,
            artistCount: chunk0.counts?.artistCount ?? 0,
            genreCount: chunk0.counts?.genreCount ?? 0,
        };
        // Format gate: a File 2 extract without its full-objects section is
        // not readable by this app — refuse with an actionable error (the
        // main reader's sentinel doctrine, pointed at the packed section).
        if (!getSectionEntry(header, SECTION_TAGS.PLAYLISTS_FULL)) {
            throw new PlaylistExtractReadError('this extract has no PLAYLISTS_FULL section — not a readable playlist extract');
        }
        if (counts.playlistCount <= 0) {
            throw new PlaylistExtractReadError('this extract reports zero playlists — nothing to serve');
        }
        opened = {
            header,
            chunk0,
            mainTxId: chunk0.mainTxId,
            counts,
            size,
            fingerprint: header.fingerprint ?? '',
            entry: (tag: number) => getSectionEntry(header, tag),
            attestation: (tag: number) => attestations.get(tag),
        };
        console.info(`[playlistReader] open — ${counts.playlistCount.toLocaleString()} playlists, ${(size / 1048576).toFixed(1)} MB file`);
        return opened;
    }

    // ---- SECTIONS --------------------------------------------------------

    /**
     * ONE range GET → decompress → SHA-256 vs attestation → session cache
     * for small sections. Single-flight per section; a failed fetch clears
     * its entry (poisoned-retry bug class).
     */
    async function readSectionRaw(tag: number): Promise<FetchedPlaylistSection> {
        const o = await open();
        const entry = o.entry(tag);
        if (!entry) throw new PlaylistExtractReadError(`no section 0x${tag.toString(16)} in this extract`);

        const cacheKey = `sec_${tag.toString(16)}`;
        const t0 = options.now?.() ?? Date.now();
        const memoized = sectionMemo.get(tag);
        if (memoized) {
            return { tag, raw: memoized, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
        }
        if (useCache && cacheManifest) {
            const cached = await readBlock(cacheManifest, cacheKey);
            if (cached) {
                const att = o.attestation(tag);
                if (att) {
                    const hex = toHex(await sha256Bytes(cached));
                    if (hex === toHex(att)) {
                        return { tag, raw: cached, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
                    }
                } else {
                    return { tag, raw: cached, bytesOnDisk: 0, fromCache: true, ms: (options.now?.() ?? Date.now()) - t0 };
                }
            }
        }

        let inflight = singleFlight.get(cacheKey);
        if (!inflight) {
            inflight = (async (): Promise<Uint8Array> => {
                const onDisk = await raw.rangeGet(entry.offset, entry.offset + entry.compLen - 1);
                // Packed sections carry their own [prefix][blocks][index]
                // layout; the attestation covers prefix + decompressed
                // content — decompressed whole only here (rehydration),
                // never per query.
                const decompressed = await (tag === SECTION_TAGS.PLAYLISTS_FULL
                    ? (async () => {
                        const { prefix, content } = await decompressPackedSectionBody(entry, onDisk, (await open()).counts.playlistCount * 8);
                        return concatBytes([prefix, content]);
                    })()
                    : decompressSectionBody(entry, onDisk));
                const att = o.attestation(tag);
                if (att) {
                    const hex = toHex(await sha256Bytes(decompressed));
                    if (hex !== toHex(att)) {
                        throw new PlaylistExtractReadError(`section 0x${tag.toString(16)} sha-256 ${hex.slice(0, 16)}… != attested ${toHex(att).slice(0, 16)}…`);
                    }
                }
                return decompressed;
            })();
            singleFlight.set(cacheKey, inflight);
            try {
                const rawBytes = await inflight;
                if (rawBytes.byteLength <= SECTION_CACHE_MAX_BYTES) {
                    sectionMemo.set(tag, rawBytes);
                    if (useCache && cacheManifest) {
                        await writeBlock(cacheManifest, cacheKey, rawBytes);
                    }
                }
                return { tag, raw: rawBytes, bytesOnDisk: entry.compLen, fromCache: false, ms: (options.now?.() ?? Date.now()) - t0 };
            } finally {
                singleFlight.delete(cacheKey);
            }
        }
        const result = await inflight;
        return { tag, raw: result, bytesOnDisk: entry.compLen, fromCache: false, ms: (options.now?.() ?? Date.now()) - t0 };
    }

    // ---- DECODED STRUCTURES (memoized per reader) ------------------------

    /** STRIP rows in rowid order. */
    async function stripRows(): Promise<StripRowDecoded[]> {
        if (stripMemo) return stripMemo;
        const o = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.STRIP);
        stripMemo = decodeStripSection(fetched.raw, o.counts.playlistCount);
        return stripMemo;
    }

    /** 0x0106 name order rowids. */
    async function nameOrder(): Promise<number[]> {
        if (nameOrderMemo) return nameOrderMemo;
        const o = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.PLAYLIST_NAME_ORDER);
        nameOrderMemo = decodePlaylistNameOrder(fetched.raw, o.counts.playlistCount);
        return nameOrderMemo;
    }

    async function genrePostings(): Promise<KeyedPostingsDecoded> {
        if (genrePostingsMemo) return genrePostingsMemo;
        const fetched = await readSectionRaw(SECTION_TAGS.GENRE_PLAYLIST_POSTINGS);
        genrePostingsMemo = decodeKeyedPostings(fetched.raw);
        return genrePostingsMemo;
    }

    async function artistPostings(): Promise<ArtistPlaylistPostingsDecoded> {
        if (artistPostingsMemo) return artistPostingsMemo;
        const o = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.ARTIST_PLAYLIST_POSTINGS);
        artistPostingsMemo = decodeArtistPlaylistPostings(fetched.raw, o.counts.artistCount);
        return artistPostingsMemo;
    }

    async function trackPostings(): Promise<TrackPostingsDecoded> {
        if (trackPostingsMemo) return trackPostingsMemo;
        const fetched = await readSectionRaw(SECTION_TAGS.TRACK_PLAYLIST_POSTINGS);
        trackPostingsMemo = decodeTrackPlaylistPostings(fetched.raw);
        return trackPostingsMemo;
    }

    /** 0x0102 fingerprints (drift checks / track counts per rowid). */
    async function playlistFingerprints() {
        if (fingerprintsMemo) return fingerprintsMemo;
        const o = await open();
        const fetched = await readSectionRaw(SECTION_TAGS.PLAYLIST_FINGERPRINTS);
        fingerprintsMemo = decodePlaylistFingerprints(fetched.raw, o.counts.playlistCount);
        return fingerprintsMemo;
    }

    // ---- CARD SHAPING ----------------------------------------------------

    /** Strip row → the compact card copy (compactPlaylist's shape: full
     *  field names, tracks stripped, length stamped, generative bit on). */
    function stripRowToCompact(row: StripRowDecoded): DirectoryPlaylistStripRow {
        return {
            type: 'Serverless-Playlist',
            name: row.name ?? '',
            local_uuid: row.localUuid,
            tx_id: row.txId,
            playlist_artist: row.playlistArtist,
            genre: row.genre,
            length: row.length ?? 0,
            playlist_type: row.playlistType,
            tags: row.tags.length > 0 ? row.tags : undefined,
            image: row.image,
            image_thumb: row.thumb,
            original_playlist_tx_id: row.originalPlaylistTxId,
            tracks: undefined,
            generative: row.generative || undefined,
            web2: row.web2 || undefined,
            web2Pure: (row.web2 && !row.web3) || undefined,
            genPure: (row.genTrack && !row.genNormal) || undefined,
        } as DirectoryPlaylistStripRow;
    }

    async function compactRows(rowids: number[]): Promise<DirectoryPlaylistStripRow[]> {
        const rows = await stripRows();
        return rowids.map((i) => {
            const row = rows[i];
            return row ? stripRowToCompact(row) : null;
        }).filter((r): r is DirectoryPlaylistStripRow => r !== null);
    }

    // ---- Trigram search (0x0108) --------------------------------------
    // Same section shape as File 1's TITLES_SEARCH; the whole section
    // rides readSectionRaw (one range GET, attested, session-cached).

    let searchMemo: { index: SearchIndex } | null = null;
    async function playlistSearchIndex(): Promise<SearchIndex | null> {
        const o = await open();
        if (!o.entry(SECTION_TAGS.PLAYLIST_SEARCH)) return null;
        if (searchMemo) return searchMemo.index;
        const fetched = await readSectionRaw(SECTION_TAGS.PLAYLIST_SEARCH);
        const index = openSearchIndex(fetched.raw, o.counts.playlistCount, o.counts.playlistCount);
        searchMemo = { index };
        return index;
    }

    /** Ranked playlist search. Name and embedded-entry matches merge on
     *  MATCH QUALITY first — how much of the query matched — then the
     *  length-normalized score; no tier wall. Content hits get a softened
     *  doc-size factor: an exact entry-title match inside a 14-entry
     *  album's content doc must not lose to a fuzzy name-word overlap.
     *  Null when the extract predates 0x0108. */
    async function searchPlaylistsRanked(query: string, limit: number): Promise<Array<{ row: DirectoryPlaylistStripRow; rowid: number; score: number; via: 'name' | 'content'; matched: number }> | null> {
        const index = await playlistSearchIndex();
        if (!index) return null;
        const rows = await stripRows();
        const gramCount = searchTrigrams(query).length || 1;
        const rank = (ns: 'a' | 'b') => rankedQuery(index, query, ns).slice(0, limit);
        const nameHits = rank('a').map(hit => ({ rowid: hit.value, score: hit.score, matched: hit.matched, run: hit.run, via: 'name' as const }));
        const contentHits = rank('b').map(hit => {
            const coverage = hit.matched / gramCount;
            const lenFactor = hit.matched / (index.header.bDocGrams[hit.value] || gramCount);
            const runFactor = 0.5 + 0.5 * (hit.run / hit.matched);
            return { rowid: hit.value, score: coverage * (0.5 + 0.5 * lenFactor) * runFactor, matched: hit.matched, run: hit.run, via: 'content' as const };
        });
        // Same rowid hit both tiers → keep the better match.
        const byRowid = new Map<number, { rowid: number; score: number; matched: number; via: 'name' | 'content' }>();
        for (const hit of [...nameHits, ...contentHits]) {
            const held = byRowid.get(hit.rowid);
            if (!held || hit.matched > held.matched || (hit.matched === held.matched && hit.score > held.score)) byRowid.set(hit.rowid, hit);
        }
        const merged = Array.from(byRowid.values());
        merged.sort((x, y) => y.matched - x.matched || y.score - x.score);
        return merged.slice(0, limit)
            .filter(hit => rows[hit.rowid])
            .map(hit => ({
                row: stripRowToCompact(rows[hit.rowid]),
                rowid: hit.rowid,
                score: hit.score,
                via: hit.via,
                matched: hit.matched,
            }));
    }

    // ---- QUERIES ---------------------------------------------------------

    /**
     * ONE playlist's FULL record out of the packed PLAYLISTS_FULL section:
     * offset row + block index + covering blocks only (the main reader's
     * ARTISTS_FULL pattern, pointed at File 2's section).
     */
    async function getPlaylistFullByRowid(rowid: number, opts?: { signal?: AbortSignal }): Promise<Record<string, unknown>> {
        const o = await open();
        const entry = o.entry(SECTION_TAGS.PLAYLISTS_FULL);
        if (!entry) throw new PlaylistExtractReadError('no PLAYLISTS_FULL section in this extract');
        const count = o.counts.playlistCount;
        if (rowid < 0 || rowid >= count) throw new PlaylistExtractReadError(`playlist rowid ${rowid} out of range`);

        const prefixLen = count * 8;
        const tableBytes = offsetTableMemo ?? await raw.rangeGet(entry.offset, entry.offset + prefixLen - 1, { signal: opts?.signal });
        offsetTableMemo = tableBytes;
        const start = readU64(tableBytes, rowid * 8);
        const end = rowid + 1 < count ? readU64(tableBytes, (rowid + 1) * 8) : entry.rawLen - prefixLen;
        if (end <= start) throw new PlaylistExtractReadError(`playlist ${rowid} has an empty record span`);

        const indexStart = entry.blockIndexOffset - entry.offset;
        const indexLen = entry.blockCount * 8;
        const indexBytes = blockIndexMemo ?? await raw.rangeGet(entry.offset + indexStart, entry.offset + indexStart + indexLen - 1, { signal: opts?.signal });
        blockIndexMemo = indexBytes;

        const blockRanges: { diskStart: number; diskEnd: number; rawStart: number; rawLen: number }[] = [];
        let diskPos = prefixLen;
        let rawPos = 0;
        for (let i = 0; i < entry.blockCount && rawPos < end; i++) {
            const compLen = readU32(indexBytes, i * 8);
            const blockRawLen = readU32(indexBytes, i * 8 + 4);
            if (blockRawLen > BLOCK_SIZE_BYTES) {
                throw new PlaylistExtractReadError(`block ${i} declares ${blockRawLen} raw bytes, over the ${BLOCK_SIZE_BYTES} block size`);
            }
            if (compLen > 0 && rawPos + blockRawLen > start) {
                blockRanges.push({
                    diskStart: entry.offset + diskPos,
                    diskEnd: entry.offset + diskPos + compLen,
                    rawStart: rawPos,
                    rawLen: blockRawLen,
                });
            }
            diskPos += compLen;
            rawPos += blockRawLen;
        }
        if (blockRanges.length === 0) throw new PlaylistExtractReadError(`no blocks cover playlist ${rowid} in PLAYLISTS_FULL`);

        // Contiguous covering blocks share the wire — ONE range GET per run
        // through the session memo (repeat detail clicks ride memory, never
        // the gateway). Runs fetch signal-free so concurrent detail opens
        // share one fetch; a caller's own cancellation races its signal
        // against the shared promise without killing it for others.
        const runs: { diskStart: number; diskEnd: number; ranges: typeof blockRanges }[] = [];
        for (const range of blockRanges) {
            const last = runs[runs.length - 1];
            if (last && last.diskEnd === range.diskStart) {
                last.diskEnd = range.diskEnd;
                last.ranges.push(range);
            } else {
                runs.push({ diskStart: range.diskStart, diskEnd: range.diskEnd, ranges: [range] });
            }
        }
        const parts: Uint8Array[] = [];
        for (const run of runs) {
            const task = packedBlocks.inflateRun(
                { diskStart: run.diskStart, diskEnd: run.diskEnd, blocks: run.ranges },
                (start, endInclusive) => raw.rangeGet(start, endInclusive),
            );
            if (opts?.signal) {
                parts.push(await raceAbort(task, opts.signal));
            } else {
                parts.push(await task);
            }
        }
        const content = concatBytes(parts);
        const localStart = start - blockRanges[0].rawStart;
        const slice = content.subarray(localStart, localStart + (end - start));
        return JSON.parse(new TextDecoder().decode(slice)) as Record<string, unknown>;
    }

    /** Strip-scan ref resolution — ONE pass, first row satisfying ANY of
     *  the three identities wins (the local source's exact match
     *  predicate, copied not re-derived). STRIP is memoized, so this is a
     *  memory scan. */
    async function resolvePlaylistRowid(ref: { localUuid?: string; txId?: string; name?: string }): Promise<number | null> {
        const rows = await stripRows();
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            if ((ref.localUuid && row.localUuid === ref.localUuid)
                || (ref.txId && row.txId === ref.txId)
                || (ref.name && row.name === ref.name)) return i;
        }
        return null;
    }

    /** 0x0107 dictionary lookup (both key namespaces — see the public
     *  method's doc). Ascending playlist rowids (strip rowid 0 = newest),
     *  or null = in no postings. Unlike MAIN's 0x0004 (which re-hashes the
     *  fetched record), the bucket hit is trusted: the section carries no
     *  full identity to verify against, and the encoder rejects duplicate
     *  keys outright — a truncation collision fails the BUILD, never a
     *  published read. */
    async function trackPlaylistRowids(artistId: string, trackId: string): Promise<number[] | null> {
        const postings = await trackPostings();
        const hash = await truncateSha256Key(artistId, trackId);
        // Dictionary is ascending — binary search, then verify identity
        // (truncated hashes are buckets, not exact keys).
        let lo = 0;
        let hi = postings.keys.length - 1;
        let found = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const cmp = compareHash12(postings.keys[mid], hash);
            if (cmp === 0) { found = mid; break; }
            if (cmp < 0) lo = mid + 1;
            else hi = mid - 1;
        }
        if (found < 0) return null;
        return postings.lists[found] ?? null;
    }

    return {
        open,
        readSectionRaw,
        /** Exposed for the Reader Demo + rehydration tooling — the packed
         *  point fetch by strip rowid. */
        getPlaylistFullByRowid,
        /** One raw range read with progress/signal streaming — the sparse
         *  download store's fill rides this. */
        fetchRange: (
            start: number,
            endInclusive: number,
            opts?: { onProgress?: (received: number, total: number) => void; onChunk?: (chunk: Uint8Array, receivedSoFar: number) => void; signal?: AbortSignal },
        ): Promise<Uint8Array> => raw.rangeGet(start, endInclusive, opts),

        getPlaylistCount: async (): Promise<number> => (await open()).counts.playlistCount,

        /** A strip page. order 'name' reads 0x0106 and maps; 'recent' is
         *  rowid paging. Rows are compact (tracks undefined) — detail
         *  hydrates through getPlaylistDetail. */
        getStripPage: async (opts: { offset: number; limit: number; order?: DirectoryPlaylistSortOrder }): Promise<DirectoryPlaylistStripRow[]> => {
            if (opts.order === 'name') {
                const order = await nameOrder();
                return compactRows(order.slice(opts.offset, opts.offset + opts.limit));
            }
            const ordinals = Array.from({ length: Math.max(0, opts.limit) }, (_, i) => opts.offset + i);
            return compactRows(ordinals);
        },

        /** The FULL playlist object (PLAYLISTS_FULL point fetch). Null when
         *  the ref matches no strip row. */
        getPlaylistDetail: async (ref: { localUuid?: string; txId?: string; name?: string }, opts?: { signal?: AbortSignal }): Promise<DirectoryPlaylistRecord | null> => {
            const rowid = await resolvePlaylistRowid(ref);
            if (rowid === null) return null;
            return await getPlaylistFullByRowid(rowid, opts) as DirectoryPlaylistRecord;
        },

        /** Genre/tag key → compact card rows. Null = the key isn't in the
         *  postings (an unknown genre, mirroring the local source's null). */
        getGenrePlaylists: async (genreKey: string): Promise<DirectoryPlaylistStripRow[] | null> => {
            const postings = await genrePostings();
            const idx = postings.keys.indexOf(genreKey);
            if (idx < 0) return null;
            return compactRows(postings.lists[idx] ?? []);
        },

        /** Trigram playlist search (0x0108): names+curator matches tier
         *  above embedded-entry matches; rows come off the memoized STRIP.
         *  Null when the extract predates the section. */
        searchPlaylistsRanked: (query: string, limit: number) => searchPlaylistsRanked(query, limit),
        /** Strip rows for arbitrary rowids (search results ride this). */
        /** Strip rows for arbitrary rowids (search results ride this) —
         *  ALIGNED with the input (null where a rowid has no strip row) so
         *  callers can zip scores back positionally. */
        rowsByRowids: async (rowids: number[]): Promise<(DirectoryPlaylistStripRow | null)[]> => {
            const rows = await stripRows();
            return rowids.map((i) => (rows[i] ? stripRowToCompact(rows[i]) : null));
        },

        /** Artist rails: direct (playlist_artist matched this artist key at
         *  build) + viaTracks (embedded-entry join) EXCLUDING direct — the
         *  two rails never duplicate a card. */
        getArtistPlaylists: async (artist: { id: string; name?: string }): Promise<{ fingerprint: string; direct: DirectoryPlaylistStripRow[]; viaTracks: DirectoryPlaylistStripRow[] }> => {
            const o = await open();
            const postings = await artistPostings();
            const idx = postings.keys.indexOf(artist.id);
            const fingerprint = `${PLAYLIST_FP_PREFIX}${options.txId}:${o.header.buildTime}`;
            if (idx < 0) return { fingerprint, direct: [], viaTracks: [] };
            const directList = postings.direct[idx] ?? [];
            const directSet = new Set(directList);
            // Ascending rowids — an adjacent-dup filter (defense over the
            // builder's own per-playlist dedupe) keeps one card per playlist.
            const via = (postings.tracks[idx] ?? []).filter((r, i, list) => i === 0 || r !== list[i - 1]).filter((r) => !directSet.has(r));
            return {
                fingerprint,
                direct: await compactRows(directList),
                viaTracks: await compactRows(via),
            };
        },

        /** 0x0107 — the playlists a track appears in (ascending rowids).
         *  Two key namespaces share the dictionary: directory tracks key
         *  on the main identity (artist_id:id) and web2 entries (YouTube)
         *  key on their deterministic platform identity (today
         *  getTrackPlaylistRowids('youtube', videoId) — the namespace
         *  prefix is a hash-key convention only; entries carry no artist
         *  field). Null = the track is in no playlist postings. */
        getTrackPlaylistRowids: (artistId: string, trackId: string): Promise<number[] | null> =>
            trackPlaylistRowids(artistId, trackId),

        /** 0x0107 resolved to compact card rows (getArtistPlaylists' mold).
         *  Playlists ride ascending strip order — newest publish first
         *  (strip rowid 0 is the newest). Empty (not null) when the track
         *  is in no directory playlist — a lookup miss IS the empty list. */
        getTrackPlaylists: async (identity: { artistId: string; trackId: string }): Promise<{ fingerprint: string; playlists: DirectoryPlaylistStripRow[] }> => {
            const rowids = await trackPlaylistRowids(identity.artistId, identity.trackId);
            const o = await open();
            const fingerprint = `${PLAYLIST_FP_PREFIX}${options.txId}:${o.header.buildTime}`;
            if (!rowids || rowids.length === 0) return { fingerprint, playlists: [] };
            return { fingerprint, playlists: await compactRows(rowids) };
        },

        /** Per-rowid fingerprint rows (0x0102) — published-vs-local drift
         *  checks and the track count column. */
        getPlaylistFingerprints: playlistFingerprints,

        /** The decoded name order (0x0106) raw rowids — rehydration and
         *  cross-checks. */
        getNameOrder: nameOrder,

        /** 0x0103 key inventory (demo/tooling): every genre/tag key and
         *  its posting-list length. */
        getGenreKeyInventory: async (): Promise<{ key: string; count: number }[]> => {
            const p = await genrePostings();
            return p.keys.map((key, i) => ({ key, count: (p.lists[i] ?? []).length }));
        },

        /** 0x0105 inventory (demo/tooling): per artist key, both tiers'
         *  lengths. */
        getArtistRailInventory: async (): Promise<{ key: string; direct: number; via: number }[]> => {
            const p = await artistPostings();
            return p.keys.map((key, i) => ({ key, direct: (p.direct[i] ?? []).length, via: (p.tracks[i] ?? []).length }));
        },

        get gateway(): string {
            return raw.baseFor().replace(/^https?:\/\//, '');
        },
        get size(): number {
            return size;
        },
        get txId(): string {
            return options.txId;
        },
    };
}

function compareHash12(a: Uint8Array, b: Uint8Array): number {
    for (let i = 0; i < 12; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
}

function toHex(bytes: Uint8Array): string {
    let out = '';
    for (let i = 0; i < bytes.byteLength; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
}

export type PlaylistExtractReader = ReturnType<typeof createPlaylistExtractReader>;
