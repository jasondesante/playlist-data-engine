/**
 * @file The published directory transactions this package reads by default.
 *
 * Pins are hard-coded BY DESIGN: a tag-based "find the newest" query would
 * let any uploader's transaction masquerade as the directory, so the tx
 * ids ship with the package and the release is the trust anchor. The owner
 * updates the pins as part of each republish; consumers can point a client
 * at their own publishes via `txIds` + `publishedAt` on the client config.
 * Directory tx ids are immutable on Arweave — a pin never rots into
 * different content than it names.
 */

import type { DirectoryGateways, DirectoryTxIds } from './types.js';

/**
 * The published directory extracts this package version reads.
 * Current publish: the coordinated batch pinned 2026-12-07 (publishedAt
 * 1796601600000; the batch landed on-chain in block 2058151 early
 * 2026-12-08 UTC) — Track / Playlist / Generative, cross-referenced
 * internally.
 */
export const DEFAULT_DIRECTORY_TX_IDS: Readonly<DirectoryTxIds> = {
    main: 'ZO1uoGPY04Xbl_v3NoLZRUxTIGMtzYWd4Da_hHQap0M',
    playlist: '1guRufu2in2ff1oglOpbH_u4Se8Z8FLCL2rKIBhLYmw',
    generative: 'Bo2kRvgD_gJNnMEE_ht-QHhPjOjUiOGQDo1o9q20YJk',
};

/** Publish timestamp (unix ms) of the pinned batch — the 30-minute
 *  fresh-window rule's input. Bump alongside the tx ids on republish. */
export const DEFAULT_DIRECTORY_PUBLISHED_AT = 1796601600000;

/** The pinned batch's extract format version — stamped into the sparse
 *  download store's index and block writes so a store built against an
 *  older format is recognized and swept on republish. */
export const DEFAULT_DIRECTORY_EXTRACT_VERSION = 1;

/**
 * Gateway bases for extract reads. Both serve every cache mode; selection
 * between them is the 30-minute fresh-window rule (see
 * DEFAULT_DIRECTORY_PUBLISHED_AT).
 */
export const DEFAULT_DIRECTORY_GATEWAYS: Readonly<DirectoryGateways> = {
    base: 'https://arweave.net',
    freshBase: 'https://turbo-gateway.com',
};
