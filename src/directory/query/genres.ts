/**
 * @file Genres namespace — census wall + wallSync + postings drill-ins
 * (File 1). Ported from the seam's remote source; semantics identical.
 */

import type { ClientContext } from './context.js';
import { readCensusMirrorSync } from './mirrors.js';
import type { GenreOrdinals, GenresWall } from '../types.js';

export function createGenresQuery(ctx: ClientContext) {
    return {
        /** The full census wall off the opened manifest — the census is
         *  complete, so always `partial: false`. Never nulls; open
         *  failures throw (the caller shows its error state). */
        async wall(): Promise<GenresWall | null> {
            const { opened: o } = await ctx.ensureOpened();
            return { genres: o.census.map((row) => ({ ...row })), partial: false };
        },

        /** Synchronous first paint from the localStorage census mirror.
         *  No network, no fingerprint wait; null = nothing valid held.
         *  Fresh mode never paints (its point is zero cache). */
        wallSync(): GenresWall | null {
            const snap = readCensusMirrorSync(ctx.noCache);
            return snap ? { genres: snap.genres, partial: false } : null;
        },

        /** Genre key → merged-ascending ordinals + the primary tier when
         *  the extract carries 0x000B. Null (never throw) = the genre
         *  isn't in the directory or has no lane list. The tier counts
         *  come from the census row, not the postings. */
        async postings(genreKey: string): Promise<GenreOrdinals | null> {
            const { reader: r, opened: o } = await ctx.ensureOpened();
            const idx = o.census.findIndex((row) => row.key === genreKey);
            if (idx < 0) return null;
            const row = o.census[idx];
            const t0 = performance.now();
            const [lists, primaryLists] = await Promise.all([r.getGenrePostings(), r.getGenrePrimaryPostings()]);
            const list = lists[idx];
            if (!list) return null;
            const primary = primaryLists?.[idx];
            console.info(`[dataSource] postings "${genreKey}" (${list.count.toLocaleString()} rowids${primary ? `, ${primary.count.toLocaleString()} primary` : ''}) in ${Math.round(performance.now() - t0)}ms via ${ctx.noCache ? 'fresh' : 'cached'}`);
            return {
                ordinals: Array.from(list.rowids),
                primaryOrdinals: primary ? new Set(Array.from(primary.rowids)) : null,
                primaryCount: row.primaryCount,
                taggedCount: row.tagCount,
            };
        },
    };
}
