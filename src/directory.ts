/**
 * @file Directory entry point — typed access to the published Track,
 * Playlist, and Generative Directory extracts on Arweave.
 *
 * The directories are curated, attested APEX v1 containers: a client reads
 * them with small byte-range requests, no server, never the whole file.
 * Bare `createDirectoryClient()` is the happy path — shipped pins, default
 * gateways, caching on — with every parameter overridable.
 *
 * Types + pins + errors ship here now; the client factory
 * (`createDirectoryClient`) and the query namespaces (artists / genres /
 * playlists / tracks / search) land with the query layer.
 */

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

// Pins + gateway defaults + publish stamp
export {
    DEFAULT_DIRECTORY_TX_IDS,
    DEFAULT_DIRECTORY_PUBLISHED_AT,
    DEFAULT_DIRECTORY_GATEWAYS,
} from './directory/pins.js';
