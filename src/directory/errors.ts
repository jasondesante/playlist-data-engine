/**
 * @file Error classes for the directory module.
 *
 * The unavailable-surface contract is MESSAGE equality: consumers match
 * `err instanceof Error && err.message === SENTINEL` against the exact
 * sentinel strings below — no class check, no reason inspection. The
 * sentinel fires ONLY when nothing is published for the kind (the state
 * resolution returns null); every other failure (unreachable gateways,
 * refused bytes, framing faults) propagates as the reader's own raw
 * error and must stay visible — never degrade a data source on it.
 */

/** Which directory kind a failed surface belongs to. */
export type DirectoryKind = 'main' | 'playlist' | 'generative';

/** Why a directory surface could not be served. */
export type DirectoryUnavailableReason =
    /** The kind is not published (or the installed pins predate it) */
    | 'unpublished';

/**
 * The exact per-kind sentinel strings the fallback contract matches on.
 * Equality-only — never parse, never substring.
 */
export const EXTRACT_UNAVAILABLE = 'extract-unavailable';
export const PLAYLIST_EXTRACT_UNAVAILABLE = 'playlist-extract-unavailable';
export const GENERATIVE_EXTRACT_UNAVAILABLE = 'generative-extract-unavailable';

const SENTINEL_BY_KIND: Record<DirectoryKind, string> = {
    main: EXTRACT_UNAVAILABLE,
    playlist: PLAYLIST_EXTRACT_UNAVAILABLE,
    generative: GENERATIVE_EXTRACT_UNAVAILABLE,
};

/**
 * Thrown when a surface's directory extract cannot be served because
 * nothing is published for the kind. The `.message` IS the sentinel
 * string the fallback contract matches; `kind` rides along as metadata.
 * Construct this class ONLY for the unpublished case — unreachable and
 * refused failures propagate as the reader's own errors.
 */
export class DirectoryUnavailableError extends Error {
    /** Which directory kind could not be served */
    readonly kind: DirectoryKind;
    /** Why the surface failed — always 'unpublished' today */
    readonly reason: DirectoryUnavailableReason;

    constructor(kind: DirectoryKind, reason: DirectoryUnavailableReason = 'unpublished') {
        super(SENTINEL_BY_KIND[kind]);
        this.name = 'DirectoryUnavailableError';
        this.kind = kind;
        this.reason = reason;
    }
}
