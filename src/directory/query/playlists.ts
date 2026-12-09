/**
 * @file Playlists namespace — the seven File 2 surfaces. Thin
 * passthroughs over the playlist reader (no fingerprint logic at this
 * layer — the reader stamps `extract:<playlistTxId>:<buildTime>` on the
 * rails itself). Every method throws the playlist sentinel when File 2
 * is unpublished; the app's adapter is what degrades to its local
 * source on that exact message.
 */

import type { ClientContext } from './context.js';
import type {
    ArtistPlaylists,
    DirectoryPlaylistRecord,
    DirectoryPlaylistSortOrder,
    DirectoryPlaylistStripRow,
    PlaylistRef,
    TrackPlaylists,
} from '../types.js';

export function createPlaylistsQuery(ctx: ClientContext) {
    return {
        /** Null = genre key not in the postings (an unknown genre). */
        async genrePlaylists(genreKey: string): Promise<DirectoryPlaylistStripRow[] | null> {
            const reader = await ctx.ensurePlaylistOpened();
            return reader.getGenrePlaylists(genreKey);
        },

        /** The browse tile's total — served from the per-tx persisted
         *  count record without opening the extract. */
        count(): Promise<number | null> {
            return ctx.playlistCount();
        },

        /** Strip rows; rows may be compact (`tracks` undefined) — detail
         *  hydrates. */
        async strip(opts: { offset: number; limit: number; order?: DirectoryPlaylistSortOrder }): Promise<DirectoryPlaylistStripRow[] | null> {
            const reader = await ctx.ensurePlaylistOpened();
            return reader.getStripPage(opts);
        },

        /** Identity chain local_uuid → tx_id → name. Null = no strip row
         *  matches. The AbortSignal plumbs through; aborted reads are
         *  silence, not errors, at the call sites that use it. */
        async detail(ref: PlaylistRef, opts?: { signal?: AbortSignal }): Promise<DirectoryPlaylistRecord | null> {
            const reader = await ctx.ensurePlaylistOpened();
            return reader.getPlaylistDetail(ref, opts);
        },

        /** Two rails kept SEPARATE, never merged: direct = playlist_artist
         *  match; viaTracks = embedded-entry match excluding direct. */
        async artistPlaylists(artist: { id: string; name?: string }): Promise<ArtistPlaylists | null> {
            const reader = await ctx.ensurePlaylistOpened();
            return reader.getArtistPlaylists(artist);
        },

        /** 0x0107 identity lookup. Empty array = the track is in no
         *  directory playlist (≠ null). Web2 callers pass the platform
         *  namespace as artistId. */
        async trackPlaylists(identity: { artistId: string; trackId: string }): Promise<TrackPlaylists | null> {
            const reader = await ctx.ensurePlaylistOpened();
            return reader.getTrackPlaylists(identity);
        },
    };
}
