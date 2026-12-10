/**
 * @file Directory entry point — typed access to the published Track,
 * Playlist, and Generative Directory extracts on Arweave.
 *
 * The directories are curated, attested APEX v1 containers: a client reads
 * them with small byte-range requests, no server, never the whole file.
 * Bare `createDirectoryClient()` is the happy path — shipped pins, default
 * gateways, caching on — with every parameter overridable.
 *
 * Shipped: the full reader stack (raw range transport, attestation,
 * packed-record reads, trigram search), the sparse download store, and
 * the query layer — `createDirectoryClient()` and its namespaced
 * surfaces (genres / artists / playlists / tracks / search / download /
 * cache).
 */

// Readers — one per directory kind (main / playlist / generative)
export {
    createMainExtractReader,
    ExtractReadError,
    FRESH_SPAN_MERGE_GAP_BYTES,
    type MainExtractOptions,
    type MainExtractReader,
    type OpenedExtract,
    type TrackCountInfo,
    type FetchedSection,
} from './directory/reader/readMain.js';
export {
    createPlaylistExtractReader,
    PlaylistExtractReadError,
    PLAYLIST_FP_PREFIX,
    type PlaylistExtractOptions,
    type PlaylistExtractReader,
    type OpenedPlaylistExtract,
} from './directory/reader/readPlaylist.js';
export { createGenerativeExtractReader, type GenerativeExtractOptions } from './directory/reader/readGenerative.js';

// Raw transport + activity feed
export {
    RawRangeError,
    subscribeRawActivity,
    type RawActivityEvent,
    RANGE_DEADLINE_MS,
    PROBE_DEADLINE_MS,
    type RawClientOptions,
    type RawClient,
    type Placement,
    type SparseCacheHooks,
} from './directory/reader/rawClient.js';

// Reader-level search (trigram ranking over a decoded section)
export {
    openSearchIndex,
    rankedQuery,
    type SearchIndex,
    type RankedHit,
} from './directory/reader/search.js';

// Sparse download store (browse-is-download)
export {
    EXTRACT_BLOCK_BYTES,
    totalBlockCount,
    blockLength,
    getCoverage,
    initIndex,
    readCachedRange,
    writeCachedRange,
    storedSizeFor,
    largestHeldRun,
    fillFromSparse,
    isFillRunning,
    clearAll,
    subscribeDownloadStore,
    StoreGenerationError,
} from './directory/reader/downloadStore.js';

// Domain types (records, walls, postings, search shapes, client config)
export {
    type DirectoryPlaylistTrackRecord,
    type DirectoryPlaylistFields,
    type DirectoryPlaylistRecord,
    type DirectoryPlaylistStripRow,
    type DirectoryTrackRecord,
    type DirectoryArtistRecord,
    type DirectoryArtistTracks,
    type DirectoryArtist,
    type DirectoryArtistData,
    type ArtistFullRecord,
    type TrackLookupHit,
    type GenreStats,
    type GenresWall,
    type GenreOrdinals,
    type DisplayRecord,
    type PlaylistRef,
    type DirectoryPlaylistSortOrder,
    type ArtistPlaylists,
    type TrackPlaylists,
    type DirectoryTrackSearchHit,
    type DirectoryArtistSearchHit,
    type DirectoryPlaylistSearchHit,
    type ResolveEstimate,
    type ResolveProgress,
    type DirectoryTxIds,
    type DirectoryGateways,
    type DirectoryClientConfig,
    type DirectoryDownloadStatus,
    type DownloadProgress,
    type DirectoryClientMode,
    type DirectoryClient,
} from './directory/types.js';

// The query layer's front door
export { createDirectoryClient } from './directory/client.js';
// The census mirror's synchronous read — for hosts that need the
// first-paint wall before (or without) a client instance.
export { readCensusMirrorSync, type CensusSnapshotMirror } from './directory/query/mirrors.js';

// Errors
export {
    DirectoryUnavailableError,
    EXTRACT_UNAVAILABLE,
    PLAYLIST_EXTRACT_UNAVAILABLE,
    GENERATIVE_EXTRACT_UNAVAILABLE,
    type DirectoryKind,
    type DirectoryUnavailableReason,
} from './directory/errors.js';

// Query utilities — identity-key derivation, hashing, trigrams, varints
export {
    truncateSha256Key,
    truncateSha256TrackKey,
    trackKeyHex,
} from './directory/codec/keys.js';
export { sha256Bytes } from './directory/codec/merkle.js';
export { normalizeSearchText, searchTrigrams } from './directory/codec/normalize.js';
export { encodeDeltaVarints, decodeDeltaVarints } from './directory/codec/varint.js';

// Pins + gateway defaults + publish stamp
export {
    DEFAULT_DIRECTORY_TX_IDS,
    DEFAULT_DIRECTORY_PUBLISHED_AT,
    DEFAULT_DIRECTORY_EXTRACT_VERSION,
    DEFAULT_DIRECTORY_GATEWAYS,
} from './directory/pins.js';
