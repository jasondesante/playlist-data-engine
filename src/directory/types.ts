/**
 * @file Types for the directory module — typed access to the published
 * Track/Playlist/Generative Directory extracts (APEX v1 containers on
 * Arweave).
 *
 * The records below are the LOSSLESS store records the extracts carry —
 * the same objects the ApeTapes directory tools hold. Per the lossless
 * contract, decoding a track entry yields a `DirectoryTrackRecord`, and
 * decoding a playlist entry yields a `DirectoryPlaylistRecord`, field for
 * field. The playlist record mirrors the store's `ServerlessPlaylist`
 * shape (including its index signature for preserved extra fields) — it
 * is NOT the parser's normalized projection type.
 */

// ============================================================================
// Playlist-side records (File 2 — the Playlist Directory)
// ============================================================================

/**
 * One track entry embedded inside a {@link DirectoryPlaylistRecord}.
 *
 * Mirrors the store record's playlist-entry shape: most fields are
 * optional, `metadata` may arrive stringified (uploaded playlists) or as a
 * plain object (directory-normalized entries), and web2 (YouTube) entries
 * carry platform identity only — `chain_name`/`platform`/`tx_id` with no
 * token or audio fields.
 */
export interface DirectoryPlaylistTrackRecord {
    /** Track metadata — stringified JSON for uploaded entries, plain object for directory-normalized ones */
    metadata?: string | Record<string, unknown>;
    /** Token address on the blockchain */
    token_address?: string;
    /** Token ID */
    token_id?: string;
    /** Chain name (e.g., "ethereum", "ar", "youtube") */
    chain_name?: string;
    /**
     * Denormalized artist name — the cached copy of what
     * `MetadataExtractor.extractArtist` would return from `metadata`.
     * Source of truth lives in `metadata.artist`.
     */
    artist_name?: string;
    /** Unique identifier for this playlist entry */
    uuid?: string;
    /** Index of this track in the playlist */
    playlist_index?: number;
    /** Selected mix name for playback */
    selected_mix?: string;
    /** Contract address */
    contract?: string;
    /** Owner address */
    owner_of?: string;
    /** Block number when minted */
    block_number?: string;
    /** Block timestamp */
    block_number_minted?: string;
    /** Token URI */
    token_uri?: string;
    /** Amount (for ERC1155) */
    amount?: string;
    /** Contract type */
    contract_type?: string;
    /** Name from contract */
    name?: string;
    /** Symbol from contract */
    symbol?: string;
    /** Token hash */
    token_hash?: string;
    /** Whether token is possible spam */
    possible_spam?: boolean;
    /** Collection logo */
    collection_logo?: string;
    /** Collection banner image */
    collection_banner_image?: string;
    /** Preferred mint function name (e.g., "mint", "mintCopy") — v0.4 wrapper-level snapshot */
    mint_function?: string;
    /** Mint price in wei */
    mint_price?: string;
    /** Unix timestamp of when mint status/price was taken */
    mint_snapshot_time?: number;
    /** ERC20 token address if the preferred sale uses a token (e.g., USDC) */
    mint_token?: string;
    /** IPFS CID of the uploaded audio file */
    audio_ipfs_hash?: string;
    /** IPFS CID of the uploaded image/artwork file */
    artwork_ipfs_hash?: string;
    /** Resolved best audio URL (gateway-resolved, e.g. https://arweave.net/abc123) */
    audio_url?: string;
    /** Resolved best image/artwork URL (gateway-resolved) */
    artwork_url?: string;
    /** Additional store fields preserved losslessly — third-party playlists embed entries with platform-specific fields beyond the declared ones */
    [key: string]: unknown;
}

/**
 * Every {@link DirectoryPlaylistRecord} field EXCEPT `tracks`. Split out so
 * the full record (required `tracks`, plus its index signature) and the
 * compact strip row (optional `tracks`, plus the STRIP composition flags)
 * can both extend it — an index signature would make `Omit`/`keyof`
 * collapse the named fields, which is why the split exists.
 */
export interface DirectoryPlaylistFields {
    /** Type discriminator — always "Serverless-Playlist" */
    type: 'Serverless-Playlist';
    /** Display name of the playlist */
    name: string;
    /** Cover image URL */
    image?: string;
    /** Resized small (500px) variant of the cover */
    image_small?: string;
    /** Resized thumb (50px) variant of the cover. On strip rows the value rides the builder's fallback chain (`image_thumb || image_small || image`), so it may hold the small variant or the full cover URL */
    image_thumb?: string;
    /** Next index to assign when adding tracks */
    next_index: number;
    /** Playlist description */
    description?: string;
    /** Genre classification */
    genre?: string;
    /** Tags for discoverability */
    tags?: string[];
    /** Playlist type classification (v0.4) */
    playlist_type?: 'new' | 'remix' | 'ep' | 'lp' | 'single';
    /** Original playlist tx_id for remix playlists */
    original_playlist_tx_id?: string;
    /** Artist name — any type; emitted as the on-chain Artist tag whenever set */
    playlist_artist?: string;
    /** Epoch ms of the most recent play-press from this playlist */
    lastPlayed?: number;
    /**
     * Arweave transaction ID of the most recent upload. Absent until the
     * playlist is uploaded; re-uploading replaces it.
     */
    tx_id?: string;
    /** Unix timestamp of the most recent upload to Arweave */
    uploadedAt?: number;
    /** Parse object ID after sync (optional) */
    objectId?: string;
    /**
     * Directory-local stable identifier, generated client-side when the
     * playlist was saved via the directory tools. Absent on legacy
     * entries; readers fall back to `tx_id || name`.
     */
    local_uuid?: string;
    /** Number of tracks (computed field) */
    length?: number;
    /** Unix timestamp when the playlist was created */
    createdAt?: number;
    /** Unix timestamp when the playlist was last updated */
    updatedAt?: number;
    /** Origin platform ("contract-wizard" or "nina") for directory playlists */
    platform?: 'contract-wizard' | 'nina' | (string & {});
    /**
     * True when the directory copy was changed by an editor write after
     * the upload recorded in `tx_id`. Cleared when a verify confirms the
     * copy matches the uploaded body again, or when a re-upload is
     * adopted via a new `tx_id`.
     */
    edited_since_upload?: boolean;
    /** Result of the most recent verify against the uploaded Arweave body */
    upload_check?: {
        /** Unix timestamp of the verify */
        at: number;
        /** True when the stored copy matched the uploaded body */
        ok: boolean;
        /** Number of field-level differences found */
        differences: number;
        /** 'playlist-verify' = the batch verifier's pipeline; absent = the editor's manual verify */
        source?: 'playlist-verify';
    };
}

/**
 * One playlist's lossless record inside the Playlist Directory — the
 * complete Serverless Playlist object as published: entries embedded in
 * full (not pointers), so the record is a complete portable artifact.
 * Extra store fields ride the index signature, preserved losslessly.
 */
export interface DirectoryPlaylistRecord extends DirectoryPlaylistFields {
    /** Array of embedded track entries */
    tracks: DirectoryPlaylistTrackRecord[];
    /** Additional properties preserved losslessly from the store record */
    [key: string]: unknown;
}

/**
 * A Playlist Directory strip row — a compact {@link DirectoryPlaylistRecord}
 * (`tracks` undefined; hydrate through the full record lookup) with the
 * STRIP section's composition flags stamped. This is the row shape the
 * strip paging, genre/artist rails, track→playlists, and playlist search
 * all return.
 */
/**
 * A Playlist Directory strip row — a compact {@link DirectoryPlaylistRecord}
 * (`tracks` undefined; hydrate through the full record lookup) with the
 * STRIP section's composition flags stamped. This is the row shape the
 * strip paging, genre/artist rails, track→playlists, and playlist search
 * all return. Strip rows carry `next_index` nowhere — the STRIP section's
 * field mask has no such field; only full records do.
 */
export interface DirectoryPlaylistStripRow extends Omit<DirectoryPlaylistFields, 'next_index'> {
    /** Compact rows omit the embedded entries — hydrate on open */
    tracks?: DirectoryPlaylistTrackRecord[];
    /** ◆ curated generative label (STRIP bit 11) */
    generative?: boolean;
    /** Embeds ≥1 web2 entry (STRIP bit 12) */
    web2?: boolean;
    /** 100% web2 — every embedded entry is web2 (bits 12∧¬13). Absent on mixed playlists */
    web2Pure?: boolean;
    /** 100% generative — every embedded entry is a generative-store track (bits 14∧¬15). Absent on mixed playlists */
    genPure?: boolean;
    /** Extra fields the STRIP section's mask carries beyond the ones named here */
    [key: string]: unknown;
}

// ============================================================================
// Track-side records (File 1 — the Track Directory; File 3 — generative)
// ============================================================================

/**
 * A track's lossless record in the Track Directory, as returned by
 * resolve-style queries: the full store record (playlist-compatible —
 * immediately usable as a playlist entry) with the directory's own
 * identity fields stamped.
 */
export interface DirectoryTrackRecord extends DirectoryPlaylistTrackRecord {
    /** The directory's composite track id */
    id: string;
    /** Whether this track is backed by an NFT */
    nft: boolean;
    /** Platform source (e.g. "soundxyz", "zora", "contract-wizard") */
    platform?: string | null;
    /** Crawl status of this track's source data */
    crawl_status?: 'ok' | 'partial' | 'failed' | 'confirmed_failed';
    /** Error message if the crawl failed */
    crawlError?: string;
    /** Track metadata as a plain object (never stringified on directory records) */
    metadata?: Record<string, unknown>;
    /** MIME type of the audio URL — detected by magic bytes, not trusted from source */
    audio_url_mime_type?: string | null;
    /** MIME type of the artwork URL */
    artwork_url_mime_type?: string | null;
    /** Whether the audio URL failed verification */
    audioUrlFailed?: boolean;
    /** Whether the artwork URL failed verification */
    artworkUrlFailed?: boolean;
    /** ISO timestamp of when this track first entered the directory — set once, preserved across merges */
    first_seen_at?: string;
    /** ISO timestamp of the most recent merge that touched this track */
    last_merge_at?: string;
    /** Audio-analysis lifecycle: analyzed / failed / confirmed_failed / skipped */
    analysis_status?: 'analyzed' | 'failed' | 'confirmed_failed' | 'skipped';
    /** Duration-only probe outcome — two-strike ledger, orthogonal to analysis_status */
    duration_probe_status?: 'failed' | 'confirmed_failed';
    /** ISO timestamp of the last successful audio analysis */
    analyzed_at?: string;
    /** What the LAST analysis pass merged into this track's metadata, so re-analysis knows what to undo */
    analysis_merged?: {
        /** The ML genre written to metadata.genre */
        genre: string;
        /** The exact ML tags merged into metadata.tags */
        tags: string[];
    };
    /** The directory's shared artist id — same artist across platforms collapses to one id */
    artist_id: string;
    /** The artist's display name */
    artist_name: string;
    /** True when sourced from the generative directory. The site stamps this app-side after a resolve; the package's own readers return raw wire records where it stays absent */
    generative?: boolean;
}

// ============================================================================
// Artists
// ============================================================================

/**
 * An artist row in the Track Directory's artists wall — also the shape of
 * the full record behind it (the wall carries display fields; the packed
 * ARTISTS_FULL section additionally holds bio/socials/banner, which the
 * full-record lookup returns).
 */
export interface DirectoryArtistRecord {
    /** The directory's shared artist id */
    id: string;
    /** Display name */
    name: string;
    /** Avatar art (or null — UIs render a colored initial) */
    avatarUrl: string | null;
    /** The directory's track count for this artist — on the File 1 wall this is the main-directory count; File 3's wall rows carry the generative count */
    totalTracks: number;
    /** Enrichment flag from the research tooling */
    enriched?: boolean;
    /** Crawl state of this artist's shard */
    crawledStatus?: 'pending' | 'done' | 'partial';
    /** Number of tracks actually crawled */
    crawledCount?: number;
    /** True when some crawled tracks are only 'partial' */
    hasPartialTracks?: boolean;
    /** Accepted bio */
    description?: string | null;
    /** IPFS hash of the avatar */
    avatarIpfsHash?: string | null;
    /** Curated user metadata (socials etc.) */
    userMetadata?: Record<string, unknown> | null;
    /** Accepted banner art */
    bannerUrl?: string | null;
    /** Where an accepted bio came from, when it wasn't Spinamp (contract address, or 'track metadata') */
    descriptionSource?: string | null;
    /** Main-directory track mirror ({id, title}) */
    tracks?: { id: string; title: string }[];
    /** Generative-shard track mirror — a track lives in exactly one store */
    generativeTracks?: { id: string; title: string }[];
    /** MIME type of the avatar */
    avatarUrlMimeType?: string | null;
    /** Whether the avatar URL failed verification */
    avatarUrlFailed?: boolean;
}

/** One artist's track listing — the artist page payload. */
export interface DirectoryArtistTracks {
    artist_id: string;
    artist_name: string;
    /** The artist's full track records */
    tracks: DirectoryTrackRecord[];
    /** ISO timestamp of the shard crawl */
    crawledAt: string;
}

// ============================================================================
// Genres
// ============================================================================

/** Per-genre stats — one row of the genres wall (from chunk-0's census). */
export interface GenreStats {
    /** Lowercase match key — also the postings-map key everywhere */
    key: string;
    /** Display casing — the first casing seen in the directory wins */
    name: string;
    primaryCount: number;
    tagCount: number;
    playlistCount: number;
    /** primaryCount + tagCount — the popularity sort */
    total: number;
}

/** The genres wall. Remote census is always complete (`partial` false). */
export interface GenresWall {
    /** Sorted by popularity desc, ties alphabetical */
    genres: GenreStats[];
    /** True when per-genre drill-in data still builds in the background (local snapshot path only) */
    partial: boolean;
}

/** Genre key → the merged ordinal list + Primary/Tagged tier partition. */
export interface GenreOrdinals {
    /** Merged ascending rowid list (physical rowid order) */
    ordinals: number[];
    /** Rowids whose PRIMARY genre is this genre; null = the extract predates the Primary index */
    primaryOrdinals: Set<number> | null;
    primaryCount: number;
    taggedCount: number;
}

// ============================================================================
// Search + playlists-surface shapes
// ============================================================================

/** Search haystacks — titles/artists per rowid. */
export interface DisplayRecord {
    titles: string[];
    artists: string[];
}

/** A track hit in directory search — rowid + trigram scores. */
export interface DirectoryTrackSearchHit {
    /** The track's rowid — resolve it for the full record */
    rowid: number;
    score: number;
    /** How many of the query's trigrams matched */
    matched: number;
}

/** An artist hit — carries the contiguous track-rowid window so a strong
 *  artist hit can expand into their tracks. */
export interface DirectoryArtistSearchHit {
    artist: DirectoryArtistRecord;
    /** The artist's contiguous track-rowid window */
    trackRowids: number[];
    score: number;
    matched: number;
}

/** A playlist hit — strip row + which namespace matched. */
export interface DirectoryPlaylistSearchHit {
    row: DirectoryPlaylistStripRow;
    score: number;
    matched: number;
    /** 'name' = the playlist's own name matched; 'content' = something inside it did */
    via: 'name' | 'content';
}

/** Identity fields for looking up one playlist. Lookup semantics: the
 *  FIRST strip row (newest first) matching ANY of the provided identities
 *  wins — fields not provided are skipped; null when no row matches. */
export interface PlaylistRef {
    localUuid?: string;
    txId?: string;
    name?: string;
}

/** Strip sort orders. 'recent' = recency order (STRIP rowid order);
 *  'name' = alphabetical by lowercase name (the extract's name-order index). */
export type DirectoryPlaylistSortOrder = 'recent' | 'name';

/** The artist page's two playlist rails, tiers kept separate (never merged). */
export interface ArtistPlaylists {
    /** Source-prefixed fingerprint the tiers were resolved against */
    fingerprint: string;
    /** Playlists whose playlist_artist matches the artist (a name match) */
    direct: DirectoryPlaylistStripRow[];
    /** Playlists containing an embedded track by the artist, EXCLUDING direct */
    viaTracks: DirectoryPlaylistStripRow[];
}

/** The directory playlists containing one track, in ascending strip order. */
export interface TrackPlaylists {
    /** Source-prefixed fingerprint the lookup was resolved against */
    fingerprint: string;
    playlists: DirectoryPlaylistStripRow[];
}

/** Pre-flight resolve estimate — zero network beyond already-held bytes. */
export interface ResolveEstimate {
    requests: number;
    bytes: number;
    firstSpanTracks: number;
}

/** Progress pulse for long resolves — fires per resolved (unique) track. */
export type ResolveProgress = (done: number, total: number) => void;

// ============================================================================
// Client configuration + status
// ============================================================================

/** The three published directory transactions, keyed by kind. */
export interface DirectoryTxIds {
    /** The Track Directory (File 1) */
    main: string;
    /** The Playlist Directory (File 2) */
    playlist: string;
    /** The Generative Directory (File 3) */
    generative: string;
}

/**
 * Gateway bases for extract reads. BOTH bases serve every cache mode;
 * which one a read rides is the 30-minute fresh-window rule — within 30
 * minutes of {@link DirectoryClientConfig.publishedAt} reads go to
 * `freshBase` (it serves new publishes before arweave.net finishes
 * indexing), after that to `base`.
 */
export interface DirectoryGateways {
    base?: string;
    freshBase?: string;
}

/**
 * Configuration for `createDirectoryClient` — every field optional. Bare
 * `createDirectoryClient()` uses the shipped pins, the default gateways, a
 * 512 KiB span gap, and caching enabled.
 */
export interface DirectoryClientConfig {
    /** Override any of the three default directory tx ids */
    txIds?: Partial<DirectoryTxIds>;
    /** Override the gateway bases */
    gateways?: DirectoryGateways;
    /**
     * Publish timestamp (unix ms) of the pinned batch — drives the 30-minute
     * fresh-window gateway rule. The shipped pins carry their own stamps;
     * set this when overriding txIds with a publish the package doesn't know.
     */
    publishedAt?: number;
    /**
     * Gap threshold for merging nearby rowid reads into one range request.
     * Applies to cached mode only — fresh mode always pins 512 KiB.
     */
    spanGapBytes?: number;
    /** Fresh mode — skips every cache; every read is a real round trip */
    noCache?: boolean;
    /** Injectable clock for the fresh-window rule and cache TTLs (tests) */
    now?: () => number;
    /** Injectable fetch (tests, custom transports) */
    fetchImpl?: typeof fetch;
}

/**
 * Live status surface for a directory client. ALL members are live
 * accessors evaluated at read time (they change as the client opens
 * readers and learns which gateway is serving) — consumers and adapters
 * must forward them as accessors, never spread them into a snapshot.
 */
export interface DirectoryClientStatus {
    /** The gateway currently serving main-directory reads (display copy) */
    readonly gateway: string;
    /** The gateway serving Playlist Directory reads. Null = the playlist reader has not opened yet; a string once it has. Undefined = the question doesn't apply on this line (local sources, or no published Playlist Directory) */
    readonly playlistGateway?: string | null;
    /** Whether the extract carries the search sections (live getter — it flips on first open) */
    readonly searchSupported: boolean;
}

/**
 * Download/coverage status for one directory kind's sparse store — the
 * inputs behind a "directory held: N%" display and its download button.
 */
export interface DirectoryDownloadStatus {
    heldBytes: number;
    totalBytes: number;
    percent: number;
    /** True when the whole file is held */
    complete: boolean;
    /** True while a finish pass is running */
    downloading: boolean;
}
