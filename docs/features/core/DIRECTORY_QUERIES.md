# Directory Queries

## Overview

The **Track Directory** (File 1), the **Playlist Directory** (File 2), and the **Generative Directory** (File 3) are three curated, attested APEX v1 containers on Arweave. Each is published once (its transaction ID is immutable, so a pin can never rot into different content than it names), and a client reads them with small byte-range requests: no server, no API key, and never a full download. Index sections inside each file answer the browse questions (walls, postings, strip pages, point lookups, trigram search) from a few kilobytes to a few megabytes of range traffic.

The directory module is the engine's typed client over those files:

```typescript
import { createDirectoryClient } from 'playlist-data-engine/directory';

const client = createDirectoryClient();   // shipped pins, default gateways, caching on

const wall = await client.genres.wall();          // the full census wall
const page = await client.artists.wallPage(0);    // first 2,000 artists, A–Z
const hits = await client.search.tracks('night drive');  // trigram-ranked rowids
```

The current publish (the batch pinned 2026-12-07, on-chain in block 2058151 early 2026-12-08 UTC):

| File | Kind key | Holds | Size | Counts |
|------|----------|-------|------|--------|
| File 1: Track Directory | `main` | Track records, artists wall + full records, genre census + postings, hash-bucket and by-track lookups, trigram search | 53.51 MB (53,508,916 B) | 104,676 tracks · 16,189 artists · 3,074 genres |
| File 2: Playlist Directory | `playlist` | Lossless playlist records (entries embedded in full), strip rows, genre/artist/track rails | 31.56 MB (31,555,659 B) | 8,213 playlists |
| File 3: Generative Directory | `generative` | Main-shaped extract over the generative store: track records, its own artists wall | 11.98 MB (11,978,506 B) | per-artist track counts |

The three files are cross-referenced internally: a track's artist id is the same key on Files 1 and 3, and playlist rails resolve fingerprints across the batch. The census counts ride File 1's chunk-0 attestation and are echoed by `client.genres.wall()` and `client.artists.count()`.

The module ships as the `playlist-data-engine/directory` subpath (the main entry stays TF-free). The full reader stack under the client (raw range transport, attestation, packed-record reads, the sparse download store, the trigram index) is exported alongside it for hosts that need a lower layer; see [Beyond the client](#beyond-the-client).

---

## Configuration

`createDirectoryClient(config?)` takes `DirectoryClientConfig`, every field optional. Bare construction is the happy path: shipped pins, the default gateways, a 512 KiB span gap, caching enabled (`mode: 'arweave-cached'`).

```typescript
const client = createDirectoryClient({
    txIds: { generative: '<your-file-3-tx>' },  // override any of the three pins
    publishedAt: 1796601600000,                 // the override's publish stamp (unix ms)
    extractVersion: 1,                          // the override's format version
    gateways: { base: 'https://arweave.net', freshBase: 'https://turbo-gateway.com' },
    spanGapBytes: 512 * 1024,                   // cached-mode rowid merge gap
    noCache: true,                              // fresh mode, skips every cache
    freshBurstMs: 30_000,                       // fresh-mode shared-open window
    now: () => Date.now(),                      // injectable clock (tests)
    fetchImpl: fetch,                           // injectable transport (tests, proxies)
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `txIds` | `Partial<DirectoryTxIds>` | shipped pins | Override any of the three directory tx ids (`main` / `playlist` / `generative`). An **empty string marks the kind explicitly unpublished** (the sentinel path). |
| `publishedAt` | `number` | `DEFAULT_DIRECTORY_PUBLISHED_AT` | Publish timestamp of the pinned batch, the 30-minute fresh-window rule's input. Set it when overriding `txIds` with a publish the package doesn't know. |
| `extractVersion` | `number` | `DEFAULT_DIRECTORY_EXTRACT_VERSION` | The publish's extract format version, stamped into the sparse download store so a store built against an older format is swept on republish. |
| `gateways` | `DirectoryGateways` | `arweave.net` + `turbo-gateway.com` | `base` (indexed gateway) and `freshBase` (serves a publish the moment it lands). Both serve every cache mode. |
| `spanGapBytes` | `number` | `524288` | Gap threshold for merging nearby rowid reads into one range request. Cached mode only; fresh mode always pins 512 KiB. |
| `noCache` | `boolean` | `false` | Fresh mode (`mode: 'arweave-fresh'`): skips every cache, every read is a real round trip. |
| `freshBurstMs` | `number` | `30000` | The fresh burst window: internal calls of one user action share a single open, then the reader retires. Tests pass `0` for strict per-call re-opening. |
| `now` | `() => number` | `Date.now` | Injectable clock for the fresh-window rule and cache TTLs. |
| `fetchImpl` | `typeof fetch` | global `fetch` | Injectable fetch for tests and custom transports. |

The mode is frozen at construction: `client.mode` is `'arweave-cached'` or `'arweave-fresh'` for the client's lifetime.

> **Pins are the trust anchor.** A tag-based "find the newest" query would let any uploader's transaction masquerade as the directory, so the tx ids ship in the package (`DEFAULT_DIRECTORY_TX_IDS`) and the release is the trust statement. The owner bumps the pins on each republish; pointing a client at your own publish is `txIds` + `publishedAt` + `extractVersion` together.

---

## Gateways

Reads ride arweave.net, with one publish-day safeguard: for the first 30 minutes after a publish, before arweave.net has indexed the new transaction, reads route to turbo-gateway.com instead (cache-busted with `?cb=`, since turbo's CDN holds /raw ranges for ~90 days). The window is deliberately narrow and mostly a curiosity: shipped pins arrive long after it closes, so in practice it only activates on a device that learns about a publish immediately, like the owner's right after uploading. Consumers overriding `txIds` should pass `publishedAt` to keep the safeguard functional; otherwise it stays inert. `client.gateway` and `client.playlistGateway` mirror the choice for display.

Both gateways are also the whole happy path. A failing read falls back across them once; if both fail, the escalation lanes take over: `fallbackGateways` first (deterministic extras, ardrive.net the natural third), then the AR.IO network via Wayfinder as the last door. The Wayfinder client lazy-imports on first escalation, so the normal path never downloads it, and lane attempts carry a 30-second cap so a read still ends in a loud, honest failure. Every lane's bytes verify against the chunk-0 attestation, so trust never depends on which server answered. `fallbackGateways: []` and `wayfinderFallback: false` turn the tiers off, and a held download store keeps the client readable offline beneath all of it.

---

## Reading model: null vs throw, opens, and caches

Three contracts shape every namespace call:

**Null = absent, throw = trouble.** A method returns `null` when the thing genuinely isn't there: an unknown genre key, an artist with no File 3 row, a playlist ref that matches nothing, an extract that predates the search sections. It throws only when the extract cannot be served at all: the unpublished sentinel (see [Sentinel errors](#sentinel-errors)) or a raw reader failure (unreachable gateway, refused bytes, framing faults). Raw failures are never swallowed into `null`; a data source that can't be reached must stay visible.

**Opens are single-flight.** Each of the three readers holds one open promise. Cached mode retires it on settle; the next call re-reads publish state against the memoized reader, so a republish rebuilds instead of serving stale sections. Fresh mode shares one open across the `freshBurstMs` burst window, which **opens on settle** (armed at creation it would never retire a settled reader, and a failed open would poison later callers with its rejection). Every surface that touches File 2's count record or File 3's persisted decode can answer from already-held local data without awaiting an open at all.

**Derived state persists per tx id.** The decoded artists wall, the playlist count record, the census mirror, and per-artist page reads persist locally under the tx they were decoded from: a new session skips the multi-MB section decode, and a republish keys everything under the new tx instead. After the main open settles, the siblings warm once, staggered 4 seconds behind (playlist count, then generative counts); fresh mode never warms.

Four live getters sit next to the namespaces:

| Getter | Type | Meaning |
|--------|------|---------|
| `mode` | `'arweave-cached' \| 'arweave-fresh'` | Frozen at construction |
| `gateway` | `string` | Host currently serving main-directory reads per the fresh-window rule (display) |
| `playlistGateway` | `string \| null` | Host serving File 2; null until that reader has opened |
| `searchSupported` | `boolean` | True once an open has seen the search sections, the same gate that makes `search.*` return null |

`client.fingerprint()` returns `extract:<txId>:<buildTime>` after open, equality-only by contract, never parsed. It is the guard token for `tracks.resolve`.

---

## The namespaces

### genres: census + postings (File 1)

```typescript
const sync = client.genres.wallSync();   // first paint from the localStorage mirror (no network)
const wall = await client.genres.wall(); // full census, always partial: false (never nulls)
const g = await client.genres.postings('ambient');
if (g) {
    g.ordinals;        // merged ascending rowids, resolve them through tracks.resolve
    g.primaryOrdinals; // Set of rowids whose PRIMARY genre is this one; null = extract predates the Primary index
    g.primaryCount; g.taggedCount; // tier counts, from the census row
}
```

| Method | Returns | Semantics |
|--------|---------|-----------|
| `wall()` | `Promise<GenresWall \| null>` | The census wall sorted by popularity desc (ties alphabetical). Never nulls: open failures throw and the caller shows its error state. |
| `wallSync()` | `GenresWall \| null` | Synchronous first paint from the persisted census mirror. Null when nothing valid is held. Fresh mode never paints; its point is zero cache. |
| `postings(genreKey)` | `Promise<GenreOrdinals \| null>` | Null (never throw) = the genre isn't in the directory or has no lane list. Keys are lowercase match keys: the census row's `key`, also the postings-map key everywhere. |

Hosts that need the first-paint wall before (or without) a client instance can import `readCensusMirrorSync()` directly from the package.

### artists: walls, pages, and the File 3 surfaces

```typescript
const total  = await client.artists.count();       // 16189
const first  = await client.artists.wallPage(0);   // 2,000-row A–Z page; null past the end
const all    = await client.artists.wallAll();     // the whole wall, from the persisted decode
const bio    = await client.artists.full({ id });  // ARTISTS_FULL point read: description/socials/banner
const artist = first?.find(a => a.name === 'Whoever');
const data   = artist && await client.artists.page(artist);      // their track records
const gen    = await client.artists.generativePage({ id, name }); // their File 3 window
```

| Method | Returns | Semantics |
|--------|---------|-----------|
| `count()` | `Promise<number \| null>` | From the opened manifest's counts. |
| `wallPage(index)` | `Promise<DirectoryArtist[] \| null>` | 2,000-row A–Z pages sliced from the in-memory decode; null past the end (hides Load-more). |
| `wallSync()` | `DirectoryArtist[] \| null` | The decoded wall synchronously; null until first decode. Always null in fresh mode. |
| `wallAll()` | `Promise<DirectoryArtist[] \| null>` | Cached mode tries the persisted decode first (local data must not wait on the open's placement and sentinel); the open runs as a swallowed background warm. |
| `full(artist)` | `Promise<ArtistFullRecord \| null>` | One index lookup over the wall (its display order IS the record order), then the packed point read. Null = nothing beyond the wall row (or unknown id); **any throw means the same to callers**: an extract without the section throws out of the reader. `description`/`userMetadata` null means genuinely absent; `bannerUrl`/`descriptionSource` undefined when absent. |
| `page(artist)` | `Promise<DirectoryArtistData \| null>` | The artist's resolved rowid window, typically ONE merged range GET (the file is artist-sorted), persisted per tx id (the sparse store discards incomplete grid blocks, so without this persist every visit re-fetched). Null = the clicked wall row and the decoded records disagree on identity, which is logged loudly, never a silent null. |
| `generativePage(artist)` | `Promise<DirectoryArtistData \| null>` | The artist's File 3 window through the kind-gated reader. **Throws the generative sentinel when File 3 is unpublished; returns null when the artist has no File 3 row**: the app layer serves its local shard there, because the wall's ◆ badge can know tracks File 3 doesn't hold yet and badge and page must never disagree. |
| `generativeCounts()` | `Promise<Map<string, number>>` | File 3's published per-artist track counts, artistKey → count. Empty map (never a throw) when File 3 is unpublished, so the app's local badge map stands alone under the overlay. Reads from the persisted decode without opening the extract; badges never pay a head fetch. |

Wall rows are cooked for display: `DirectoryArtist` is the decoded ARTISTS record projected to `id` / `name` / `avatarUrl` (txid avatars resolve to `arweave.net` URLs) / `totalTracks`. On the File 1 wall `totalTracks` is the main-directory count; File 3's wall rows carry the generative count.

### playlists: File 2

Every method throws the playlist sentinel when File 2 is unpublished; the consumer degrades on that exact message. Rows returned are strip rows: compact records with the composition flags stamped (`generative`, `web2`, `web2Pure`, `genPure`), `tracks` undefined until hydration.

```typescript
const n = await client.playlists.count();   // 8213, served without opening the extract
const rows = await client.playlists.strip({ offset: 0, limit: 50, order: 'recent' });
const full = await client.playlists.detail({ localUuid: '…' });  // hydrates the embedded entries
const rails = await client.playlists.artistPlaylists({ id, name });
const inPlaylists = await client.playlists.trackPlaylists({ artistId, trackId });
```

| Method | Returns | Semantics |
|--------|---------|-----------|
| `genrePlaylists(genreKey)` | `Promise<DirectoryPlaylistStripRow[] \| null>` | Null = the genre key isn't in the postings (an unknown genre). |
| `count()` | `Promise<number \| null>` | Served from the per-tx persisted count record without opening the extract. A cold device pays the first open, which persists the record. |
| `strip({ offset, limit, order? })` | `Promise<DirectoryPlaylistStripRow[] \| null>` | `'recent'` = newest first (strip rowid order); `'name'` = alphabetical by lowercase name (the extract's name-order index). |
| `detail(ref, opts?)` | `Promise<DirectoryPlaylistRecord \| null>` | Identity chain `local_uuid → tx_id → name`; fields not provided are skipped. The FIRST strip row (newest first) matching ANY provided identity wins; null = no row matches. The `AbortSignal` plumbs through; aborted reads are silence, not errors, at the call sites that use it. |
| `artistPlaylists(artist)` | `Promise<ArtistPlaylists \| null>` | Two rails kept SEPARATE, never merged: `direct` = playlists whose `playlist_artist` matches (a name match); `viaTracks` = playlists containing an embedded track by the artist, excluding direct. Both carry the fingerprint they were resolved against. |
| `trackPlaylists(identity)` | `Promise<TrackPlaylists \| null>` | The directory playlists containing one track, ascending strip order. **Empty array = the track is in no directory playlist** (≠ null; null means the lookup could not be served). Web2 callers pass the platform namespace as `artistId`. |

### tracks: records and identity lookups (File 1)

```typescript
// The resolve path: rowids from a wall/postings/search surface + the fingerprint you got them under
const fp = await client.fingerprint();
const records = await client.tracks.resolve(ordinals, fp);
if (records === null) { /* superseded fingerprint; re-fetch the rowids under the new one */ }

// The identity paths: find a track from its ids
const hit    = await client.tracks.lookup(artistId, trackId);        // { rowid }
const byId   = await client.tracks.lookupById(trackId);              // { rowid, record }
const byHex  = await client.tracks.lookupByHashHex(keyHex);          // { rowid, record }

// The pre-flight: what will this resolve cost? Pure arithmetic, zero data fetches.
const est = await client.tracks.estimate(ordinals);   // { requests, bytes, firstSpanTracks }
```

| Method | Returns | Semantics |
|--------|---------|-----------|
| `resolve(ordinals, fingerprint, onProgress?)` | `Promise<(DirectoryTrackRecord \| null)[] \| null>` | Input-order records with null gaps (a missing rowid resolves null). See the guard below. `onProgress` fires per resolved unique track (`done`, `total`) for long resolves. |
| `estimate(ordinals)` | `Promise<ResolveEstimate>` | Request/byte estimate under the reader's configured gap (512 KiB fresh, config-or-512 KiB cached). No data fetches. |
| `displayRecord()` | `Promise<DisplayRecord \| null>` | Always null: the trigram path replaced the remote load-a-haystack-and-filter shape. Kept so old call sites type-check. |
| `lookup(artistId, trackId)` | `Promise<{ rowid } \| null>` | The hash-bucket lookup with re-hash verification. Found → the rowid only; the record is dropped (call `resolve` when you need it). Null = not in the directory. |
| `lookupById(trackId)` | `Promise<TrackLookupHit \| null>` | The by-track index. Found → the full lossless record rides along; the record IS the lookup's verification step. Backs `/track/dir/<trackId>` permalinks; older extracts → null. |
| `lookupByHashHex(keyHex)` | `Promise<TrackLookupHit \| null>` | The 24-hex by-track key form: the permalink carries the key, not the raw id. |

#### The fingerprint guard

Rowids belong to one generation. A caller holding ordinals of a superseded extract (a republish landing mid-session) must not resolve them against a different build, or a genre wall silently resolves into the wrong songs.

- Empty input short-circuits to `[]` **before** the guard.
- A falsy fingerprint skips the guard entirely (callers that genuinely don't care).
- Only a non-empty mismatch returns `null`: the caller's retryable stale cue, never "empty results".

The guard compares against the same template `fingerprint()` emits, so resolve-loop callers hold one string for both purposes. In fresh mode the template is `extract::<buildTime>` (no tx segment; fresh mode never assigns one), self-consistent on both sides.

Resolved records are lossless store records: `DirectoryTrackRecord` is the store record with the directory's identity fields (`id`, `artist_id`, `artist_name`, `nft`, `first_seen_at`, …) stamped. The `generative` flag on that type is stamped app-side after a resolve; the package's own readers return raw wire records where it stays absent.

### search: trigram ranking

All three surfaces return `null` when the extract predates the search sections, the same presence gate `searchSupported` exposes. Default limit is 60.

```typescript
const tracks = await client.search.tracks('night drive');
// [{ rowid, score, matched }]: hits only; resolve displayed survivors via tracks.resolve
const artists = await client.search.artists('vale');
// [{ artist, trackRowids, score, matched }]: trackRowids is the artist's contiguous window
const playlists = await client.search.playlists('summer mix');
// [{ row, score, matched, via: 'name' | 'content' }]: strip rows already fetched
```

| Method | Returns | Semantics |
|--------|---------|-----------|
| `tracks(query, limit?)` | `Promise<DirectoryTrackSearchHit[] \| null>` | Hits over titles/artists per rowid, score-ordered. Records are deliberately NOT fetched; the caller resolves its displayed survivors once through `tracks.resolve` instead of paying a record per hit. |
| `artists(query, limit?)` | `Promise<DirectoryArtistSearchHit[] \| null>` | Artist hits carry the contiguous track-rowid window (`rowidStart…+rowCount`) so a strong hit can expand into the artist's whole run. The `artist` row is the cooked display row, not the raw decode. |
| `playlists(query, limit?)` | `Promise<DirectoryPlaylistSearchHit[] \| null>` | Unlike tracks/artists, this fetches strip rows: `via` says whether the playlist's own name matched (`'name'`) or something inside it did (`'content'`). The result may be shorter than the hit list when a rowid has no strip row. |

---

## Sentinel errors

The unavailable-surface contract is **message equality**. Three exact strings, one per kind:

| Kind | Sentinel | Thrown by |
|------|----------|-----------|
| `main` | `'extract-unavailable'` | `genres.wall`/`postings`, `artists.count`/`wallPage`/`wallAll`/`full`/`page`, `tracks.*`, `search.tracks`/`artists` |
| `playlist` | `'playlist-extract-unavailable'` | every `playlists.*` surface and `search.playlists` |
| `generative` | `'generative-extract-unavailable'` | `artists.generativePage` |

```typescript
import { EXTRACT_UNAVAILABLE } from 'playlist-data-engine/directory';

try {
    const rows = await client.playlists.strip({ offset: 0, limit: 50 });
} catch (err) {
    if (err instanceof Error && err.message === 'playlist-extract-unavailable') {
        // File 2 is unpublished; degrade to the local source
        return localStrip(opts);
    }
    throw err;   // anything else is a real failure; let it fly
}
```

The rules, exactly:

- **Match by message equality:** `err instanceof Error && err.message === SENTINEL`. No class check, no reason inspection, no substring. The strings are exported (`EXTRACT_UNAVAILABLE`, `PLAYLIST_EXTRACT_UNAVAILABLE`, `GENERATIVE_EXTRACT_UNAVAILABLE`) for callers who'd rather not inline them.
- **The sentinel fires ONLY when nothing is published for the kind:** the state where a config `txIds` override is an empty string, or an installed pin predates the kind. That is the one failure a caller should degrade on.
- **Everything else propagates raw.** Unreachable gateways, refused bytes, framing faults surface as the reader's own errors and must stay visible; never degrade a data source on them. `DirectoryUnavailableError` itself is constructed only for the unpublished case; `kind` rides along as metadata.
- One sanctioned asymmetry: `artists.generativeCounts()` never throws the sentinel; unpublished File 3 yields an **empty map**, so the app's local badge layer stands alone rather than disappearing.

---

## Downloads and coverage

The `download` namespace is the sparse download store's surface: the "directory held: N%" display, the download button, and its stop. Coverage is tracked on a 4 MiB grid (`EXTRACT_BLOCK_BYTES`); `heldBytes`/`percent` come from the same blocks, so the display and the capability never disagree.

```typescript
const s = await client.download.status('main');
// { txId, heldBytes, totalBytes, percent, heldCount, totalCount, complete, downloading }

const started = await client.download.start('playlist', {
    onProgress: ({ phase, received, total }) => render(phase, received, total),  // 'flank-1' | 'flank-2'
    signal: myAbortSignal,
});
// false = a fill is already running (module-wide) or the kind is unpublished, not an error

client.download.cancel('playlist');   // or omit the kind to cancel every running fill

const unsub = client.download.subscribe(() => { /* re-pull status() here */ });
```

| Method | Semantics |
|--------|-----------|
| `status(kind)` | Coverage + fill-running state for one kind. All numbers zero (with `txId: null`) when the kind is unpublished or nothing is held yet. |
| `start(kind, opts?)` | The two-flank finish pass: flank-1 fills from block 0 up to the browse head, flank-2 fills from the end backward; the bytes browsing already held are never re-fetched. Flanks stream in 8 MiB segments, so a stall aborts one segment and a resume lands where it stopped. Returns `false` when a fill is already running anywhere (one fill at a time, module-wide) or the kind is unpublished. **Transport failures THROW raw**: abort errors match `/abort/i`, a store superseded mid-fill throws `StoreGenerationError`, and the UI layer maps them to friendly copy. A caller-supplied `signal` forwards into the client-owned controller, so `cancel(kind)` stays authoritative either way. |
| `cancel(kind?)` | Abort one kind's running start, or every kind when omitted. |
| `subscribe(fn)` | Pull-model listener: re-pull `status()` inside the callback; the store does not push state. Returns the unsubscribe. |

`client.cache.clear()` wipes everything the package owns: the sparse store, the session read cache, and its derived caches (persisted walls, count records, pages, mirrors). Failures warn and resolve; clearing must never become its own crash.

---

## Browse-is-download

Cached mode wires the kind-namespaced sparse store into every reader: **every range a browse surface fetches lands in the store, and every read checks held blocks first.** Browsing *is* the download: a session that has walked walls, opened artists, and paged playlists has already banked those bytes, and the held-% line is an honest measure of how much of the directory works offline.

The store is kind-namespaced, so a playlist fill can never sweep the main extract's held copy, and every open stamps the store index in **both** modes; the held-% denominator is true even in fresh mode, which writes no blocks (held stays 0 while the mode is fresh).

Two consequences worth knowing:

- **Republishes sweep cleanly.** The index and block writes carry the publish's `extractVersion`; a store built against an older format is recognized and swept when the new pins first open. Per-tx keying does the rest: old-tx bytes simply stop being asked for.
- **Grid blocks are all-or-nothing.** Incomplete 4 MiB blocks aren't retained as coverage, which is why per-artist pages and the decoded wall persist as their own records: sub-block reads stay cheap across sessions even though they don't move the held-% line.

The ApeTapes site is the reference consumer: its directory data source seam now runs this module as the **default package backend** (the in-app remote path remains switchable in Settings), so the held-% display and the download buttons in its UI read `download.status()` directly off this client.

---

## Architecture decisions

**Why pins instead of discovery.** The release is the trust anchor. Directory content is curated and attested; letting a tag query pick "the newest extract" hands the namespace to whoever uploaded last. Tx ids are immutable on Arweave, so a shipped pin degrades never; the only update path is a package release, which is exactly the review point you want.

**Why null and throw mean different things.** Every fallback in a consumer collapses to "what do I do when this fails," and that question has two different answers: the record isn't there (render empty, try the local source) versus the network is broken (show the error, retry). Collapsing them produces UIs that show empty states during outages. The contract splits them: null = absent, throw = unreachable or unpublished, and only the unpublished case carries the sentinel.

**Why the span gap is mode-scoped.** Cached mode's merged spans land in the download store: merging is free wins (fewer requests AND download progress), so it takes the config gap (default 512 KiB). Fresh mode fetches only what it needs, so merging would be pure waste and it pins 512 KiB regardless of config.

**Why the fresh burst opens on settle.** Arming a burst timer at open creation means it only ever fires for slow opens: a fast reader never retires (reused all session in a "no cache" mode) and a failed open leaves a settled rejection that poisons every later caller. Opening the window when the open settles closes both.

**Why sibling warms exist at all.** File 2's count record and File 3's decoded artists wall are the two tiles every session reads first from local data that doesn't exist yet on a cold device. One staggered warm per session (4 s after the main open, cached mode only) pays them once instead of letting the first visit to each pay a full open on the interaction path.

---

## Source files

| File | Purpose |
|------|---------|
| [src/directory.ts](../../../src/directory.ts) | The export surface: client front door, readers, raw transport, search, download store, codec utils, pins, errors |
| [src/directory/client.ts](../../../src/directory/client.ts) | `createDirectoryClient`: reader lifecycle, derived caches, download wiring, client assembly |
| [src/directory/types.ts](../../../src/directory/types.ts) | `DirectoryClient` interface, `DirectoryClientConfig`, record/search/status shapes |
| [src/directory/pins.ts](../../../src/directory/pins.ts) | Shipped tx ids, publish stamp, extract version, default gateways |
| [src/directory/errors.ts](../../../src/directory/errors.ts) | `DirectoryUnavailableError`, the sentinel strings, `DirectoryKind` |
| [src/directory/query/genres.ts](../../../src/directory/query/genres.ts) | Census wall, wallSync, postings |
| [src/directory/query/artists.ts](../../../src/directory/query/artists.ts) | Wall paging/sync/all, ARTISTS_FULL, artist pages, File 3 surfaces |
| [src/directory/query/playlists.ts](../../../src/directory/query/playlists.ts) | The six File 2 surfaces (search.playlists rides query/search.ts) |
| [src/directory/query/tracks.ts](../../../src/directory/query/tracks.ts) | Resolve + fingerprint guard, estimate, identity lookups |
| [src/directory/query/search.ts](../../../src/directory/query/search.ts) | The three trigram surfaces |
| [src/directory/query/mirrors.ts](../../../src/directory/query/mirrors.ts) | Persisted walls/counts/pages, census mirror |
| [src/directory/reader/rawClient.ts](../../../src/directory/reader/rawClient.ts) | Raw range transport: fresh-window rule, placement, watchdogs, activity feed |
| [src/directory/reader/downloadStore.ts](../../../src/directory/reader/downloadStore.ts) | Sparse store: coverage grid, two-flank fill, generation sweeps |
| [tests/directory/client.test.ts](../../../tests/directory/client.test.ts) | Client behavior tests |
| [tests/directory/readerMain.test.ts](../../../tests/directory/readerMain.test.ts) | Reader tests against the published fixture sizes/counts |

### Beyond the client

The package exports the layers under the client for hosts that need them: the per-kind readers (`createMainExtractReader`, `createPlaylistExtractReader`, `createGenerativeExtractReader`), the raw range transport (`RawRangeError`, `subscribeRawActivity`), the reader-level trigram index (`openSearchIndex`, `rankedQuery`), the sparse store primitives (`getCoverage`, `fillFromSparse`, `readCachedRange`, …), codec utilities (`trackKeyHex`, `searchTrigrams`, varint/merkle helpers), and `readCensusMirrorSync` for the first-paint wall without a client instance. See [src/directory.ts](../../../src/directory.ts) for the full list; the client is the supported shape for everything in this doc.
