/**
 * @file Tracks namespace — ordinals resolve (the fingerprint guard
 * lives here), the estimate, and the three identity lookups. Ported
 * from the seam's remote source; semantics identical.
 */

import type { ClientContext } from './context.js';
import { FP_PREFIX, recordToTrack } from './context.js';
import type {
    DisplayRecord,
    DirectoryTrackRecord,
    ResolveEstimate,
    ResolveProgress,
    TrackLookupHit,
} from '../types.js';

export function createTracksQuery(ctx: ClientContext) {
    return {
        /** Input-order records with null gaps (a missing rowid resolves
         *  to the reader's empty-object placeholder → null).
         *
         *  The fingerprint guard: rowids belong to one generation — a
         *  caller holding ordinals of a superseded extract (republish
         *  mid-session) must not resolve them against a different
         *  build. Empty input short-circuits BEFORE the guard; a falsy
         *  fingerprint skips the guard entirely; only a non-empty
         *  mismatch returns null (the caller's retryable stale cue,
         *  never "empty"). */
        async resolve(ordinals: number[], fingerprint: string, onProgress?: ResolveProgress): Promise<(DirectoryTrackRecord | null)[] | null> {
            const { reader: r, opened: o } = await ctx.ensureOpened();
            if (ordinals.length === 0) return [];
            if (fingerprint && fingerprint !== `${FP_PREFIX}${ctx.getOpenedTxId()}:${o.header.buildTime}`) return null;
            const t0 = performance.now();
            const records = await r.resolveTrackRowids(ordinals, onProgress);
            console.info(`[dataSource] resolve ${ordinals.length} rowids in ${Math.round(performance.now() - t0)}ms via ${ctx.noCache ? 'fresh' : 'cached'}`);
            return records.map(recordToTrack);
        },

        /** Pre-flight estimate under the reader's configured gap
         *  (512 KiB fresh / config-or-512 KiB cached) — pure arithmetic
         *  on the already-held offsets table, no data fetches. */
        async estimate(ordinals: number[]): Promise<ResolveEstimate> {
            const { reader: r } = await ctx.ensureOpened();
            return r.estimateSpanRequests(ordinals);
        },

        /** Remote haystacks stay null — the trigram path replaced the
         *  load-a-haystack-and-filter shape. */
        async displayRecord(): Promise<DisplayRecord | null> {
            return null;
        },

        /** Identity pair → the 0x0004 hash-bucket lookup with re-hash
         *  verification. Found → `{ rowid }` only (the record is
         *  dropped); null = not in the directory. */
        async lookup(artistId: string, trackId: string): Promise<{ rowid: number } | null> {
            const { reader: r } = await ctx.ensureOpened();
            const found = await r.lookupTrack(artistId, trackId);
            return found ? { rowid: found.rowid } : null;
        },

        /** Bare-id lookup → the 0x000A by-track index. Found → the full
         *  lossless record rides along (it IS the lookup's verification
         *  step). Backs `/track/dir/<trackId>` permalinks; older
         *  extracts → null. */
        async lookupById(trackId: string): Promise<TrackLookupHit | null> {
            const { reader: r } = await ctx.ensureOpened();
            const found = await r.lookupTrackById(trackId);
            return found ? { rowid: found.rowid, record: found.record } : null;
        },

        /** The 24-hex by-track key form — the permalink carries the
         *  key, not the raw id. */
        async lookupByHashHex(keyHex: string): Promise<TrackLookupHit | null> {
            const { reader: r } = await ctx.ensureOpened();
            const found = await r.lookupTrackByHashHex(keyHex);
            return found ? { rowid: found.rowid, record: found.record } : null;
        },
    };
}
