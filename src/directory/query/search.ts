/**
 * @file Search namespace — the three trigram surfaces. Null = the
 * extract predates the search sections (the same presence gate
 * `searchSupported` exposes). Ported from the seam's remote source.
 */

import type { ClientContext } from './context.js';
import { SEARCH_RESULT_LIMIT, toWallArtist } from './context.js';
import type {
    DirectoryArtistSearchHit,
    DirectoryPlaylistSearchHit,
    DirectoryTrackSearchHit,
} from '../types.js';

export function createSearchQuery(ctx: ClientContext) {
    return {
        /** Hits only — records are deliberately NOT fetched; the caller
         *  resolves its displayed survivors once through tracks.resolve. */
        async tracks(query: string, limit?: number): Promise<DirectoryTrackSearchHit[] | null> {
            const { reader: r } = await ctx.ensureOpened();
            const hits = await r.searchTracksRanked(query, limit ?? SEARCH_RESULT_LIMIT, { resolveRecords: false });
            if (hits === null) return null;
            return hits.map(hit => ({ rowid: hit.rowid, score: hit.score, matched: hit.matched }));
        },

        /** Artist hits carry the contiguous track-rowid window
         *  (rowidStart…+rowCount) so a strong hit can expand into the
         *  artist's whole run. */
        async artists(query: string, limit?: number): Promise<DirectoryArtistSearchHit[] | null> {
            const { reader: r } = await ctx.ensureOpened();
            const rows = await r.searchArtistsRanked(query, limit ?? SEARCH_RESULT_LIMIT);
            if (rows === null) return null;
            return rows.map(row => ({
                artist: toWallArtist(row.row),
                trackRowids: Array.from({ length: row.row.rowCount }, (_, i) => row.row.rowidStart + i),
                score: row.score,
                matched: row.matched,
            }));
        },

        /** Playlist hits ride rowsByRowids (unlike tracks/artists, this
         *  fetches strip rows) — the result may be shorter than the hit
         *  list when a rowid has no strip row. */
        async playlists(query: string, limit?: number): Promise<DirectoryPlaylistSearchHit[] | null> {
            const r = await ctx.ensurePlaylistOpened();
            const hits = await r.searchPlaylistsRanked(query, limit ?? SEARCH_RESULT_LIMIT);
            if (hits === null) return null;
            const rows = await r.rowsByRowids(hits.map(hit => hit.rowid));
            return hits
                .map((hit, i) => ({ row: rows[i], score: hit.score, matched: hit.matched, via: hit.via }))
                .filter((h): h is DirectoryPlaylistSearchHit => h.row !== null);
        },
    };
}
