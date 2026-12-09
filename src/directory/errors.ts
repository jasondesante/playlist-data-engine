/**
 * @file Error classes for the directory module.
 *
 * Callers and adapters branch on BOTH `kind` (which directory a failed
 * surface belongs to) and `reason` (why it failed). The distinction is
 * load-bearing: only `reason: 'unpublished'` means "degrade to an
 * alternate data source" — `'unreachable'` and `'refused'` are real
 * failures that must surface as visible errors, because retrying another
 * publish or another read of the same bytes cannot fix them.
 */

/** Which directory kind a failed surface belongs to. */
export type DirectoryKind = 'main' | 'playlist' | 'generative';

/** Why a directory surface could not be served. */
export type DirectoryUnavailableReason =
    /** The kind is not published (or the installed pins predate it) */
    | 'unpublished'
    /** Every gateway attempt failed (transient — retry may work) */
    | 'unreachable'
    /** A gateway served bytes the open refused (format version, corrupted section) */
    | 'refused';

/**
 * Thrown when a surface's directory extract cannot be served. Adapters
 * implementing a local fallback must degrade ONLY on
 * `reason === 'unpublished'`; `'unreachable'` and `'refused'` must
 * propagate as visible errors.
 */
export class DirectoryUnavailableError extends Error {
    /** Which directory kind could not be served */
    readonly kind: DirectoryKind;
    /** Why the surface failed — the fallback decision input */
    readonly reason: DirectoryUnavailableReason;

    constructor(kind: DirectoryKind, reason: DirectoryUnavailableReason, message?: string) {
        super(message ?? `The ${kind} directory is not available right now (${reason})`);
        this.name = 'DirectoryUnavailableError';
        this.kind = kind;
        this.reason = reason;
    }
}
