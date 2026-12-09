/**
 * @file Artists namespace — wall paging/sync/all, the ARTISTS_FULL
 * point read, artist pages, and the File 3 (generative) surfaces.
 * Ported from the seam's remote source; semantics identical. The one
 * sanctioned divergence: the seam's local-shard fallback for artists
 * missing from File 3 stays app-side — this namespace returns null
 * there, and the app layer serves its shard on that null.
 */

import type { ClientContext } from './context.js';
import { recordToTrack, toWallArtist, WALL_PAGE } from './context.js';
import { persistArtistPage, persistGenerativePage, readPersistedArtistPage, readPersistedGenerativePage } from './mirrors.js';
import type { ArtistFullRecord, DirectoryArtist, DirectoryArtistData } from '../types.js';

export function createArtistsQuery(ctx: ClientContext) {
    return {
        async count(): Promise<number | null> {
            const { opened: o } = await ctx.ensureOpened();
            return o.counts.artistCount;
        },

        /** 2000-row A–Z pages sliced from the in-memory decode; null past
         *  the end (hides Load-more). */
        async wallPage(index: number): Promise<DirectoryArtist[] | null> {
            const artists = await ctx.getArtistsCached();
            const start = index * WALL_PAGE;
            if (start >= artists.length) return null;
            return artists.slice(start, start + WALL_PAGE).map(toWallArtist);
        },

        /** The decoded wall synchronously; null until first decode.
         *  Fresh mode never fills — always null there. */
        wallSync(): DirectoryArtist[] | null {
            return ctx.wallSync();
        },

        /** The whole wall. Cached mode tries the PERSISTED decode first —
         *  it's local data and must not wait on the open's placement and
         *  sentinel (those gate gateway reads, not already-held bytes);
         *  the open runs as a swallowed background warm. */
        async wallAll(): Promise<DirectoryArtist[] | null> {
            return ctx.wallAll();
        },

        /** The wall's display order IS the ARTISTS_FULL record order —
         *  one index lookup over the already-held rows, then the packed
         *  point read (offset row + covering blocks only). An extract
         *  without the section throws out of the reader; callers treat
         *  ANY failure as "no fields beyond the wall row". */
        async full(artist: { id: string }): Promise<ArtistFullRecord | null> {
            const { reader: r } = await ctx.ensureOpened();
            const rows = await ctx.getArtistsCached();
            const idx = rows.findIndex((row) => row.artistKey === artist.id);
            if (idx < 0) return null;
            const record = await r.getArtistFullRecord(idx);
            return {
                description: typeof record.description === 'string' && record.description.trim() ? record.description : null,
                userMetadata: record.userMetadata && typeof record.userMetadata === 'object' && !Array.isArray(record.userMetadata)
                    ? record.userMetadata as Record<string, unknown>
                    : null,
                bannerUrl: typeof record.bannerUrl === 'string' && record.bannerUrl ? record.bannerUrl : undefined,
                descriptionSource: typeof record.descriptionSource === 'string' && record.descriptionSource ? record.descriptionSource : undefined,
            };
        },

        /** The artist's resolved track window — typically ONE merged
         *  range GET (the file is artist-sorted). Persisted per tx id:
         *  the sparse store discards incomplete 4 MiB grid blocks, so
         *  sub-block reads can't be retained — without this persist
         *  every artist visit re-fetched its span. The main page's
         *  persist write is unconditional (fresh mode writes under the
         *  empty-tx key) — the seam's asymmetry, ported as-is. */
        async page(artist: DirectoryArtist): Promise<DirectoryArtistData | null> {
            if (!ctx.noCache) {
                const state = ctx.resolveState('main');
                if (state) {
                    const cached = await readPersistedArtistPage(state.txId, artist.id);
                    if (cached) {
                        console.info(`[artists] page "${artist.name}" — ${cached.tracks.length.toLocaleString()} tracks from cache`);
                        return cached;
                    }
                }
            }
            console.info(`[artists] page "${artist.name}" — opening source`);
            const { reader: r, opened: o } = await ctx.ensureOpened();
            const artists = await ctx.getArtistsCached();
            const idx = artists.findIndex((a) => a.artistKey === artist.id);
            // A miss here means the clicked wall row and the decoded
            // records disagree on identity — logged loudly, never a
            // silent null.
            if (idx < 0) {
                console.error(`[artists] page "${artist.name}" — no decoded record matches wall id "${artist.id}"`);
                return null;
            }
            const row = artists[idx];
            console.info(`[artists] page "${artist.name}" — resolving ${row.rowCount} rowids from #${row.rowidStart}`);
            const window_ = Array.from({ length: row.rowCount }, (_, i) => row.rowidStart + i);
            const records = await r.resolveTrackRowids(window_);
            const tracks = records
                .map(recordToTrack)
                .filter((t): t is NonNullable<ReturnType<typeof recordToTrack>> => t !== null);
            console.info(`[artists] page "${artist.name}" — ${tracks.length.toLocaleString()} tracks resolved`);
            const page: DirectoryArtistData = {
                artist_id: artist.id,
                artist_name: artist.name,
                tracks,
                crawledAt: new Date(o.header.buildTime).toISOString(),
            };
            void persistArtistPage(ctx.getOpenedTxId(), artist.id, page);
            return page;
        },

        /** The artist's File 3 rowid window through the kind-gated
         *  generative reader. NULL when the artist has no File 3 row —
         *  the app layer serves its local shard there (the wall's ◆
         *  badge knows tracks File 3 doesn't hold yet; badge and page
         *  must never disagree); a shard-less artist stays null. Page
         *  writes, unlike the main page's, are guarded to cached mode. */
        async generativePage(artist: { id: string; name: string }): Promise<DirectoryArtistData | null> {
            if (!ctx.noCache) {
                const state = ctx.resolveState('generative');
                if (state) {
                    const cached = await readPersistedGenerativePage(state.txId, artist.id);
                    if (cached) return cached;
                }
            }
            const r = await ctx.ensureGenerativeOpened();
            const artists = await ctx.getGenerativeArtistsCached();
            const row = artists.find((a) => a.artistKey === artist.id);
            if (!row) return null; // the app layer's local-shard fallback lives here
            const window_ = Array.from({ length: row.rowCount }, (_, i) => row.rowidStart + i);
            const records = await r.resolveTrackRowids(window_);
            const tracks = records
                .map(recordToTrack)
                .filter((t): t is NonNullable<ReturnType<typeof recordToTrack>> => t !== null);
            const page: DirectoryArtistData = {
                artist_id: artist.id,
                artist_name: row.name || artist.name,
                tracks,
                crawledAt: new Date((await r.open()).header.buildTime).toISOString(),
            };
            if (!ctx.noCache && ctx.getGenerativeTxId()) {
                void persistGenerativePage(ctx.getGenerativeTxId(), artist.id, page);
            }
            return page;
        },

        /** File 3's published per-artist counts — empty (never a throw)
         *  when File 3 is unpublished, so the app's local badge map
         *  stands alone under the overlay. */
        generativeCounts: () => ctx.generativeCounts(),
    };
}
