/**
 * @file Directory entry point — typed access to the published Track,
 * Playlist, and Generative Directory extracts on Arweave.
 *
 * The directories are curated, attested APEX v1 containers: a client reads
 * them with small byte-range requests, no server, never the whole file.
 * Bare `createDirectoryClient()` is the happy path — shipped pins, default
 * gateways, caching on — with every parameter overridable.
 *
 * Shipped now: the full reader stack (raw range transport, attestation,
 * packed-record reads, trigram search) and the sparse download store.
 * The client factory (`createDirectoryClient`) and the query namespaces
 * (artists / genres / playlists / tracks / search) land with the query
 * layer.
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
    type DirectoryClientStatus,
    type DirectoryDownloadStatus,
} from './directory/types.js';

// Errors
export {
    DirectoryUnavailableError,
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
    DEFAULT_DIRECTORY_GATEWAYS,
} from './directory/pins.js';
