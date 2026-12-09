/**
 * @file Derived caches the query layer owns: the localStorage census
 * mirror (the genres wall's synchronous first paint), the active-tx
 * supersede stamp, and the per-tx localForage decode records (artists
 * wall, artist pages, generative decodes, playlist counts). Fresh
 * `pd_dir_` namespace — nothing here touches the site's keys.
 *
 * Every access is best-effort: quota death or unavailable storage never
 * breaks a query — the async wall re-fetches, the decode re-decodes.
 */

import localForage from 'localforage';
import type { ArtistRecordDecoded } from '../codec/decode.js';
import type { GenresWall } from '../types.js';
import type { DirectoryArtistData } from '../types.js';

export const CENSUS_SNAPSHOT_KEY = 'pd_dir_censusSnapshot';
/** localStorage stamp of the tx this session last opened — lets the sync
 *  mirror read refuse a superseded extract's wall. */
export const ACTIVE_TX_KEY = 'pd_dir_activeTx';
const CENSUS_SNAPSHOT_VERSION = 1;
export const PLAYLIST_COUNTS_KEY_PREFIX = 'pd_dir_playlistCounts_';

export interface CensusSnapshotMirror {
    version: number;
    txId: string;
    buildTime: number;
    saved_at: number;
    genres: GenresWall['genres'];
}

export function writeCensusMirror(txId: string, buildTime: number, census: GenresWall['genres'], noCache: boolean): void {
    try {
        // The stamp writes in BOTH modes — other sessions' mirrors stay
        // honest even when this one never paints.
        localStorage.setItem(ACTIVE_TX_KEY, txId);
        if (noCache) return;
        const payload: CensusSnapshotMirror = {
            version: CENSUS_SNAPSHOT_VERSION,
            txId,
            buildTime,
            saved_at: Date.now(),
            genres: census.map((row) => ({ ...row })),
        };
        localStorage.setItem(CENSUS_SNAPSHOT_KEY, JSON.stringify(payload));
    } catch { /* quota or unavailable — the async wall still works */ }
}

export function readCensusMirrorSync(noCache: boolean): CensusSnapshotMirror | null {
    if (noCache) return null;
    try {
        const raw = localStorage.getItem(CENSUS_SNAPSHOT_KEY);
        if (!raw) return null;
        const snap = JSON.parse(raw) as CensusSnapshotMirror;
        if (snap.version !== CENSUS_SNAPSHOT_VERSION || !Array.isArray(snap.genres)) return null;
        // Before this session's first open completes there is no active
        // stamp to compare — the mirror paints (the async wall validates
        // and corrects it moments later). After an open, a mirror from a
        // DIFFERENT tx is a superseded build: skip it.
        const activeTx = localStorage.getItem(ACTIVE_TX_KEY);
        if (activeTx && activeTx !== snap.txId) return null;
        return snap;
    } catch {
        return null;
    }
}

export async function readPersistedArtistsWall(txId: string): Promise<ArtistRecordDecoded[] | null> {
    try {
        const persisted = await localForage.getItem<ArtistRecordDecoded[]>(`pd_dir_artistsWall_${txId}`);
        if (Array.isArray(persisted) && persisted.length > 0) return persisted;
    } catch { /* cache miss — decode proceeds */ }
    return null;
}

export async function persistArtistsWall(txId: string, rows: ArtistRecordDecoded[]): Promise<void> {
    void localForage.setItem(`pd_dir_artistsWall_${txId}`, rows).catch(() => { /* best-effort */ });
}

export async function readPersistedArtistPage(txId: string, artistId: string): Promise<DirectoryArtistData | null> {
    try {
        const cached = await localForage.getItem<DirectoryArtistData>(`pd_dir_artistPage_${txId}_${artistId}`);
        if (cached && Array.isArray(cached.tracks)) return cached;
    } catch { /* cache miss — fetch */ }
    return null;
}

export async function persistArtistPage(txId: string, artistId: string, page: DirectoryArtistData): Promise<void> {
    void localForage.setItem(`pd_dir_artistPage_${txId}_${artistId}`, page).catch(() => { /* best-effort */ });
}

export async function readPersistedGenerativeArtists(txId: string): Promise<ArtistRecordDecoded[] | null> {
    try {
        const persisted = await localForage.getItem<ArtistRecordDecoded[]>(`pd_dir_genArtists_${txId}`);
        if (Array.isArray(persisted) && persisted.length > 0) return persisted;
    } catch { /* cache miss — the open path proceeds */ }
    return null;
}

export async function persistGenerativeArtists(txId: string, rows: ArtistRecordDecoded[]): Promise<void> {
    void localForage.setItem(`pd_dir_genArtists_${txId}`, rows).catch(() => { /* best-effort */ });
}

export async function readPersistedGenerativePage(txId: string, artistId: string): Promise<DirectoryArtistData | null> {
    try {
        const cached = await localForage.getItem<DirectoryArtistData>(`pd_dir_genPage_${txId}_${artistId}`);
        if (cached && Array.isArray(cached.tracks)) return cached;
    } catch { /* cache miss — fetch */ }
    return null;
}

export async function persistGenerativePage(txId: string, artistId: string, page: DirectoryArtistData): Promise<void> {
    void localForage.setItem(`pd_dir_genPage_${txId}_${artistId}`, page).catch(() => { /* best-effort */ });
}

export async function readPersistedPlaylistCount(txId: string): Promise<number | null> {
    try {
        const cached = await localForage.getItem<{ count: number }>(`${PLAYLIST_COUNTS_KEY_PREFIX}${txId}`);
        if (cached && Number.isSafeInteger(cached.count) && cached.count > 0) return cached.count;
    } catch { /* cache miss — open */ }
    return null;
}

export async function persistPlaylistCount(txId: string, count: number): Promise<void> {
    void localForage.setItem(`${PLAYLIST_COUNTS_KEY_PREFIX}${txId}`, { count }).catch(() => { /* best-effort */ });
}

/** Wipe the localStorage mirrors + every per-tx decode record — the
 *  cache-clear surface's derived-cache half. */
export async function clearDerivedCaches(): Promise<void> {
    try {
        localStorage.removeItem(CENSUS_SNAPSHOT_KEY);
        localStorage.removeItem(ACTIVE_TX_KEY);
    } catch { /* unavailable — nothing else to do here */ }
    try {
        const allKeys = await localForage.keys();
        const prefixes = ['pd_dir_artistsWall_', 'pd_dir_artistPage_', 'pd_dir_genArtists_', 'pd_dir_genPage_', PLAYLIST_COUNTS_KEY_PREFIX];
        const mine = allKeys.filter(key => typeof key === 'string' && prefixes.some(p => key.startsWith(p)));
        await Promise.all(mine.map(key => localForage.removeItem(key).catch(() => {})));
    } catch { /* keys() unavailable — nothing to sweep */ }
}
