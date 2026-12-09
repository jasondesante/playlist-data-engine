/**
 * The generative-directory reader (File 3) — a thin wrapper over the
 * main extract reader. The generative file is MAIN-SHAPED (same section
 * set and query shapes as the Track Directory; the playlist reader is a
 * separate implementation because ITS query shapes differ, but File 3's
 * are identical), so this module exists to pin the kind contract rather
 * than reimplement queries:
 * - the session cache namespaces under 'generative' (both other readers
 *   run concurrently),
 * - open() refuses txs whose header kind byte is not GENERATIVE.
 *
 * Section map (File 1's tags): 0x0001 CHUNK0 — census tallies the
 * generative store only + the MAIN_TX_ID dependency record · 0x0002
 * ARTISTS — one row per artist owning a generative shard (totalTracks IS
 * that artist's generative count; the remote artists wall badges from
 * it) · 0x0003 TRACKS — lossless generative store records · 0x0004
 * ID_DIRECTORY · 0x0007 GENRE_POSTINGS (generative drill-ins; the browse
 * genres page does not consume them) · 0x0008 TRACKS_OFFSETS · 0x0109
 * ARTISTS_FULL (packed parity).
 */

import { ApexKind } from '../codec/layout.js';
import { createMainExtractReader } from './readMain.js';
import type { MainExtractOptions, MainExtractReader } from './readMain.js';

export type GenerativeExtractOptions = Omit<MainExtractOptions, 'kind' | 'expectedKind'>;

export function createGenerativeExtractReader(options: GenerativeExtractOptions): MainExtractReader {
    return createMainExtractReader({ ...options, kind: 'generative', expectedKind: ApexKind.GENERATIVE });
}
