/**
 * @file Shared client context + pure helpers for the query namespaces.
 *
 * The client (../client.ts) owns the closure state — readers, open
 * single-flights, caches — and hands the namespaces a context to work
 * through. The helpers here are ported verbatim from the site seam: an
 * extract record IS the store record, so the viewer projection is a
 * pass-through cast, and the wall row cooking only resolves the avatar.
 */

import type { ArtistRecordDecoded } from '../codec/decode.js';
import type { MainExtractReader, OpenedExtract } from '../reader/readMain.js';
import type { PlaylistExtractReader } from '../reader/readPlaylist.js';
import type { DirectoryArtist, DirectoryClientMode, DirectoryTrackRecord } from '../types.js';
import type { DirectoryKind } from '../errors.js';

/** The publish record one kind resolves to — the pins/config analogue of
 *  the site's shared extract state (txId + the two stamps readers and
 *  the download store consume). */
export interface ResolvedPublishState {
    txId: string;
    publishedAt: number;
    extractVersion: number;
}

/** Everything the query namespaces reach through — the client fills it. */
export interface ClientContext {
    readonly mode: DirectoryClientMode;
    readonly noCache: boolean;
    readonly gateways: { base: string; freshBase: string };
    readonly fetchImpl?: typeof fetch;
    /** Cached mode's gap override; fresh mode always pins 512 KiB */
    readonly spanGapBytes: number | undefined;
    readonly freshBurstMs: number;
    /** The publish record for one kind, or null when the kind is
     *  explicitly unpublished (an empty tx override) */
    resolveState(kind: DirectoryKind): ResolvedPublishState | null;
    ensureOpened(): Promise<{ reader: MainExtractReader; opened: OpenedExtract }>;
    ensurePlaylistOpened(): Promise<PlaylistExtractReader>;
    ensureGenerativeOpened(): Promise<MainExtractReader>;
    /** The decoded ARTISTS wall, held per generation */
    getArtistsCached(): Promise<ArtistRecordDecoded[]>;
    /** File 3's decoded wall, held per generation */
    getGenerativeArtistsCached(): Promise<ArtistRecordDecoded[]>;
    /** The cooked wall synchronously; null until first decode */
    wallSync(): DirectoryArtist[] | null;
    /** The whole wall; the persisted decode serves without awaiting the open */
    wallAll(): Promise<DirectoryArtist[]>;
    /** The browse tile's playlist total (persisted-record backed) */
    playlistCount(): Promise<number>;
    /** File 3's published per-artist counts; empty when File 3 is unpublished */
    generativeCounts(): Promise<Map<string, number>>;
    /** The main tx the session last opened under — '' in fresh mode */
    getOpenedTxId(): string;
    /** File 3's tx for the session — '' in fresh mode */
    getGenerativeTxId(): string;
}

export const FP_PREFIX = 'extract:';
export const WALL_PAGE = 2000;
export const SEARCH_RESULT_LIMIT = 60;

export function avatarUrlOf(row: ArtistRecordDecoded): string | null {
    if (!row.avatar) return null;
    return row.avatar.kind === 'txid' ? `https://arweave.net/${row.avatar.value}` : row.avatar.value;
}

export function toWallArtist(row: ArtistRecordDecoded): DirectoryArtist {
    return {
        id: row.artistKey,
        name: row.name,
        avatarUrl: avatarUrlOf(row),
        totalTracks: row.totalTracks,
    };
}

/** A decoded extract record IS the store record (lossless JSON) — an
 *  empty object is the reader's missing-rowid placeholder, surfaced as
 *  null. */
export function recordToTrack(record: Record<string, unknown>): DirectoryTrackRecord | null {
    if (!record || Object.keys(record).length === 0) return null;
    return record as unknown as DirectoryTrackRecord;
}
