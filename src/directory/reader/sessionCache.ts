/**
 * Session cache for extract reads — decoded section payloads persisted
 * under PER-KIND keys (`extractRead_<kind>_manifest` /
 * `extractRead_<kind>_block_<key>`) so the main and playlist readers run
 * concurrently without thrashing each other, while a new tx WITHIN one
 * kind still wholesale-overwrites the old generation instead of
 * accumulating (deliberate single-generation design). Mirrors the
 * genreReadLayer skeleton: manifest written LAST (a torn write loses the
 * index, never poisons reads), every read validates {version, kind, txId}
 * → null on mismatch, insertion-ordered LRU (cap 48), quota failures
 * SWALLOWED (a dropped cache entry just re-fetches — never fail a read
 * because the cache died).
 */

import localForage from 'localforage';
import type { DirectoryKind } from '../errors.js';

export const EXTRACT_READ_VERSION = 1;

const manifestKeyFor = (kind: DirectoryKind): string => `pd_dir_read_${kind}_manifest`;
const blockPrefixFor = (kind: DirectoryKind): string => `pd_dir_read_${kind}_block_`;
const LRU_CAP = 48;

export interface ReadManifest {
    version: number;
    kind: DirectoryKind;
    txId: string;
    buildTime: number;
    /** LRU order — first entry is least-recently used. */
    order: string[];
    /** key → byte size, for quota awareness and debugging. */
    sizes: Record<string, number>;
}

export async function loadReadManifest(txId: string, kind: DirectoryKind): Promise<ReadManifest | null> {
    const value = await localForage.getItem<ReadManifest>(manifestKeyFor(kind));
    if (!value || value.version !== EXTRACT_READ_VERSION || value.kind !== kind || value.txId !== txId || !Array.isArray(value.order)) {
        return null;
    }
    return value;
}

/** New tx (or missing manifest) → clear THIS kind's generation + sweep
 *  orphans. The fallback sweep is scoped to the kind's own prefix — the
 *  other kinds' manifests still reference their blocks. */
export async function resetReadCache(txId: string, buildTime: number, kind: DirectoryKind): Promise<ReadManifest> {
    const stale = await localForage.getItem<ReadManifest>(manifestKeyFor(kind));
    let orphanKeys: string[] = [];
    if (stale && Array.isArray(stale.order)) {
        orphanKeys = stale.order.map(key => blockPrefixFor(kind) + key);
    } else {
        // Manifest lost — sweep this kind's block keys so nothing lingers.
        try {
            const allKeys = await localForage.keys();
            orphanKeys = allKeys.filter(key => typeof key === 'string' && key.startsWith(blockPrefixFor(kind)));
        } catch {
            // keys() unavailable on this driver — reads still work.
        }
    }
    await Promise.all(orphanKeys.map(key => localForage.removeItem(key).catch(() => {})));
    const manifest: ReadManifest = { version: EXTRACT_READ_VERSION, kind, txId, buildTime, order: [], sizes: {} };
    return manifest;
}

/** Reads one cached payload; null on miss/version mismatch/quota death. */
export async function readBlock(manifest: ReadManifest, key: string): Promise<Uint8Array | null> {
    const value = await localForage.getItem<Uint8Array>(blockPrefixFor(manifest.kind) + key);
    if (!(value instanceof Uint8Array) || value.byteLength === 0) return null;
    touch(manifest, key);
    return value;
}

/**
 * Writes one payload and the manifest AFTER it (manifest-last: a crash
 * between the two writes costs the new entry, not the cache's integrity).
 * Quota failures swallow — the entry is dropped, reads re-fetch.
 */
export async function writeBlock(manifest: ReadManifest, key: string, bytes: Uint8Array): Promise<void> {
    try {
        await localForage.setItem(blockPrefixFor(manifest.kind) + key, bytes);
    } catch {
        // Quota/driver death — drop the entry, keep the manifest usable.
        return;
    }
    touch(manifest, key);
    manifest.sizes[key] = bytes.byteLength;
    await persistManifest(manifest);
}

export async function persistManifest(manifest: ReadManifest): Promise<void> {
    try {
        await localForage.setItem(manifestKeyFor(manifest.kind), manifest);
    } catch {
        // Manifest write failed — cache entries become orphans swept on
        // the next reset; reads still work (they just re-fetch).
    }
}

/** Wipe every kind's session cache (manifests + blocks) — the cache-clear
 *  surface's read-cache half. Best-effort per key; failures swallow. */
export async function clearAllReadCache(): Promise<void> {
    try {
        const allKeys = await localForage.keys();
        const mine = allKeys.filter(key => typeof key === 'string' && (key.startsWith('pd_dir_read_')));
        await Promise.all(mine.map(key => localForage.removeItem(key).catch(() => {})));
    } catch {
        // keys() unavailable on this driver — nothing to sweep.
    }
}

/** Insertion-ordered LRU: move-to-end on touch, evict from the front.
 *  Read-triggered evictions persist the manifest too — otherwise the
 *  stored index lists blocks already deleted from disk (stale entries
 *  that read as misses until the next write). */
function touch(manifest: ReadManifest, key: string): void {
    const idx = manifest.order.indexOf(key);
    if (idx >= 0) manifest.order.splice(idx, 1);
    manifest.order.push(key);
    let evictedAny = false;
    while (manifest.order.length > LRU_CAP) {
        const evicted = manifest.order.shift();
        if (evicted && evicted !== key) {
            void localForage.removeItem(blockPrefixFor(manifest.kind) + evicted).catch(() => {});
            delete manifest.sizes[evicted];
            evictedAny = true;
        }
    }
    if (evictedAny) void persistManifest(manifest);
}
