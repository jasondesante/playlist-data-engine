# Directory Module — Implementation Plan

Port ApeTapes' directory query layer (the APEX reader stack + the dataSource seam's remote query functions) into the `playlist-data-engine` npm package as clean, namespaced public functions. The ApeTapes dataSource seam becomes a thin adapter over the package with **zero functionality change**: identical behaviors, null semantics, ordering, caches semantics, gateway display, fallback wrappers, and the local working-copy mode intact (app-side, untouched).

Owner decisions locked in (2026-12-09):
- **Fresh clean API** designed for outsiders, grouped by resource; the site's seam maps onto it internally.
- **Fresh cache namespace** — the package defines its own keys; existing visitor caches are abandoned (one-time refetch accepted).
- **Pins**: package ships hard-coded default tx ids per directory kind, updated manually by the owner per republish; consumers can override all three per client instance. No discovery query, no GraphQL, ever.
- **Vertical slices**: reader first with live-bytes parity verification, then one surface cluster rerouted end-to-end at a time.
- **No writes, no upload, no GraphQL** in the package. Read-only consumer of the published extracts.

## Target shape

```
playlist-data-engine/
├── src/directory.ts                  # new entry point: createDirectoryClient(config)
├── src/directory/
│   ├── types.ts                      # DirectoryArtistRecord, DirectoryPlaylistRecord (full
│   │                                 #   ServerlessPlaylist incl. local_uuid), GenreStats,
│   │                                 #   GenreOrdinals, PlaylistStripRow, ArtistPlaylists,
│   │                                 #   TrackPlaylists, DisplayRecord, WallPage, sentinel
│   │                                 #   error classes, config types
│   ├── pins.ts                       # DEFAULT_DIRECTORY_TX_IDS {main, playlist, generative}
│   │                                 #   + version stamp; owner updates per republish
│   ├── codec/                        # decode side of APEX only (no encoders — building
│   │                                 #   stays in ApeTapes): layout constants, decode,
│   │                                 #   blocks/decompress, varint, attestation verify,
│   │                                 #   normalize (tokenizer), decodeSearch, decodePlaylist
│   ├── reader/                       # rawClient (range GETs, failover, activity feed),
│   │                                 #   chunkClient, sessionCache (fresh key namespace),
│   │                                 #   readMain, readPlaylist, readGenerative,
│   │                                 #   packedBlockMemo, downloadStore (sparse store),
│   │                                 #   attestation/verified fetch helpers
│   └── query/                        # the namespaced API implementation over the reader:
│                                      #   artists/, genres/, playlists/, tracks/, search/
└── tests/directory/                  # ported decode tests + parity harness + client tests
```

Entry point wiring: `package.json` exports + `vite.config.ts` lib.entry gain `./directory` (pattern per `./gateway`/`./analysis`). TF-free. Uses the default-entry localforage dependency already in the package.

### Client shape

```ts
import { createDirectoryClient } from 'playlist-data-engine/directory';

// Zero-config is the happy path: shipped pins, default gateways, 512 KiB span
// gap, caching on. Every parameter is optional and overridable.
const dir = createDirectoryClient();

const dir = createDirectoryClient({
  txIds: { main: '...', playlist: '...', generative: '...' },   // defaults shipped; override any
  gateways: { base: 'https://arweave.net', freshBase: 'https://turbo-gateway.com' },
  spanGapBytes: 512 * 1024,        // app persists its own preference and passes it in
  noCache: false,                  // fresh mode equivalent
});

// Download / cache control — the same machinery behind the site's
// "directory held: N%" line, its download-the-rest button, and cache clear:
dir.download.status();      // { heldBytes, totalBytes, percent, complete, downloading }
dir.download.start();       // two-flank finish pass (streams the whole file into the cache)
dir.download.cancel();
dir.download.subscribe(fn); // live coverage updates while browsing or downloading
dir.cache.clear();          // wipes held bytes + caches; pins/records unaffected

dir.fingerprint.get();                      // 'extract:<txId>:<buildTime>'
dir.genres.wall();  dir.genres.postings(key);
dir.artists.count(); dir.artists.wallPage(i); dir.artists.wallAll(); dir.artists.get(id);
dir.artists.page(artist); dir.artists.playlists(artist); dir.artists.generativeCounts();
dir.playlists.count(); dir.playlists.strip({offset, limit, order}); dir.playlists.detail(ref);
dir.tracks.resolve(ordinals, fingerprint, onProgress); dir.tracks.estimate(ordinals);
dir.tracks.lookup(artistId, trackId); dir.tracks.lookupById(id); dir.tracks.lookupByHashHex(hex);
dir.tracks.playlists(identity);             // 'featured in N playlists'
dir.search.tracks(q, limit); dir.search.artists(q, limit); dir.search.playlists(q, limit);
dir.search.haystacks(fingerprint);          // DisplayRecord
dir.status;                                 // LIVE accessors: mode, gateway,
                                            //   playlistGateway, searchSupported
dir.spanGap.get(); dir.spanGap.set(bytes);  // cached-mode only; fresh pins 512 KiB
```

Status and download/status are accessor surfaces (getters evaluated at read
time — the site's own wrappers once froze `searchSupported` by spreading it);
the Phase 5 adapter must forward accessors, never spread the client.

Return values are the **lossless stored records** (the DirectoryTrack / ServerlessPlaylist objects themselves). The playback projection (ViewerTrack synthesis, `resolveLink` normalization) stays in ApeTapes' adapter — it is a site concern.

## Phase 1 — Types + scaffold
- [x] Define `src/directory/types.ts`: full record types reconciled with PDE's existing ServerlessPlaylist (which lacks `local_uuid`, the type discriminator, and optional-field track shapes — extend or add a dedicated `DirectoryPlaylistRecord`; do NOT silently reuse the divergent type), plus GenreStats, GenreOrdinals, PlaylistStripRow, ArtistPlaylists, TrackPlaylists, DisplayRecord, error sentinels, config types
- [x] Scaffold `src/directory.ts` entry + `package.json` exports + `vite.config.ts` lib.entry + declaration config
- [x] `src/directory/pins.ts` with current published tx ids + owner-override plumbing in client config
- Dependencies: none

## Phase 2 — Codec port (decode side only)
- [x] Port `apex/layout.ts` constants + error codes (+ the `SectionTableEntry` shape, relocated from encode.ts — decode's only builder-file coupling)
- [x] Port `apex/decode.ts`, `blocks.ts` (decompress path), `varint.ts`, attestation SHA-256 verify, `normalize.ts`, `decodeSearch.ts`, `decodePlaylist.ts` into `src/directory/codec/` (encode.ts / encodePlaylist.ts / encodeSearch.ts stay with the ApeTapes builder)
- [x] Port the normalize unit tests + hermetic container tests (a minimal APEX container built byte-by-byte in-test, driving header → chunk-0 TLVs → attestation → packed TRACKS → ID_DIRECTORY → search section → strip rows; encode-side round-trip tests stay with the ApeTapes builder suite)
- [ ] Multipart-envelope check — belongs to Phase 3 (the codec never sees multipart envelopes; rawClient's verified fetch does)
- Dependencies: Phase 1
- Status: complete — 15/15 directory tests pass (8 normalize + 7 codec), type-check + build green; adversarial review round 1 found 8 findings (1 tsc-proven blocker: Omit over an index-signature interface collapsing the strip row's named fields), all fixed, round 2 fresh-eyes pass found no way to break it; round 3 byte-fidelity audit: all 8 codec files diffed against the apex originals, every hunk is an intended change (import .js suffixes + the SectionTableEntry relocation), mechanical reconstruction reproduces each ported file byte-for-byte, type-check green; round 4 completeness/regression review confirmed the reader/query stack's apex imports are all covered except the truncate-key helpers (added to Phase 3 below); round 5 live-bytes parity (2026-12-09): the ported codec decoded the REAL pinned published MAIN (ZO1uoGPY04Xbl_v3NoLZRUxTIGMtzYWd4Da_hHQap0M) straight from arweave.net — header version 1 / kind 0, fingerprint `1796701723147|720fb1f584ecdf2b`, buildTime 1796701924145, 9-section table in documented order (CHUNK0 402/117193, TRACKS packed compLen 38403445), chunk-0 counts {104676 tracks, 16189 artists, 8213 playlists, 3074 genres}, platforms dict contains 'contract-wizard', 8-hash attestation, ID_DIRECTORY range fetch sha256 === attestation[0x0004], binary-search miss on sha256('test')[:12] with a valid index, TITLES_SEARCH (4,031,700 B) parsed with chunk-0 doc counts + strictly ascending keys + 'the' slice decoding — 7/7 gated vitest assertions green (temp test, deleted after the run). One correction vs an earlier probe note: the published fingerprint is `artistListTime|censusHash` (builder contract), NOT `buildTime|hash` — the note's `1796601723147|…`/buildTime 1796601723147 conflated the two; the immutable bytes give the values above

## Phase 3 — Reader port
- [ ] Relocate `truncateSha256Key` / `truncateSha256TrackKey` (+ `trackKeyHex`, Phase 4's byHashHex surface needs it) out of ApeTapes `apex/encode.ts` into the PDE codec — the reader imports them from the builder file (readMain.ts:40, readPlaylist.ts:32); they only need the already-ported `sha256Bytes` + `encodeUtf8`
- [ ] Port `rawClient.ts` (range GETs, failover chains, graduated stall deadlines, gateway cooldown, placement cache — **fresh key namespace**, activity feed `subscribeRawActivity`)
- [ ] Port `chunkClient.ts`, `sessionCache.ts` (fresh key namespace), `packedBlockMemo.ts`, `readMain.ts`, `readPlaylist.ts`, `readGenerative.ts`
- [ ] Port `downloadStore.ts` sparse store (fresh key namespace; keep the one-fill lock + two-flank finish semantics — the site's download/coverage UI depends on them)
- [ ] Port reader unit tests; add a **live parity harness**: open the pinned published files through the PDE reader and diff decoded payloads (walls, postings, search slices, one packed record per kind) against golden outputs captured from the ApeTapes reader
- [ ] Preserve the display gateway getters' 30-minute fresh-window rule and the reader options (`fetchImpl`, `now`, `noPlacementCache`) injection points
- Dependencies: Phase 2

## Phase 4 — Query layer (the clean API)
- [ ] Implement `query/` namespaces over the reader, reproducing seam semantics exactly: fingerprint guard (an EMPTY/absent fingerprint skips the guard; only a NON-EMPTY fingerprint that doesn't match the open extract returns null — a stricter rule would break callers that resolve before fingerprint state loads), empty input → [], input-order results with null gaps, null = genre-absent vs throw = extract-unavailable, playlist detail = FIRST strip row (newest first) matching ANY provided identity (not a precedence chain), strips sliced from memory, estimate-without-network, searchSupported as a live getter, sentinel errors as DirectoryUnavailableError {kind, reason}
- [ ] Port the census mirror (fresh localStorage keys) + expose the sync surfaces: `dir.genres.wallSync()` (first-paint wall; noCache skips the mirror write; superseded-publish mirrors refuse to paint) and the in-memory artists wall sync accessor
- [ ] Mode-scope the span gap: the caller's spanGapBytes applies to cached mode; fresh mode always pins 512 KiB — the parity harness must compare REQUEST COUNTS for this knob, not just payloads
- [ ] Wire config: txId overrides, gateway bases, 30-minute rule, span gap, noCache/fresh burst behavior
- [ ] Expose the download/coverage + cache-control API (`dir.download.status/start/cancel/subscribe`, `dir.cache.clear`) over the ported sparse store — this is the same mechanism as the site's held-percentage display, download-the-rest button, and cache clear
- [ ] Port the framework-free parts of the dataSource tests; add client-level tests with a mocked transport
- Dependencies: Phase 3

## Phase 5 — Site reroute: toggle first, then clusters (vertical slices)
The reroute mechanism is a **runtime backend toggle**: the site's remote source gains an implementation switch (`site` = the current in-app query code, `package` = the PDE client), exposed as a Settings-page row so the owner can flip it in the real app and compare live behavior. Flipping back is instant and total — the old path stays intact until final cutover.

- [ ] Build the toggle: `RemoteDeps.backend: 'site' | 'package'` (default `'site'`), the Settings-page row (near the Directory Data Source modal), and seam dispatch that routes remote calls to the in-app implementation or a PDE-client adapter. The adapter must FORWARD the client's accessor surfaces (gateway, playlistGateway, searchSupported) as getters — spreading them freezes pre-open values, a bug class the site's own wrappers already hit
- [ ] Build the **parity harness**: a dev script/page that runs BOTH implementations against the same pinned files across every cluster and diffs outputs (walls, postings, search results, lookups, resolveOrdinals) — catches data-level problems before the owner flips anything
- [ ] Cluster A — Artists: wall (all/page/sync), artist page, artist full record — harness green, then owner flip-testing
- [ ] Cluster B — Genres: wall, wallSync, postings + primary postings, genre playlists
- [ ] Cluster C — Playlists: count, strip (both orders), detail (identity chain), artist rails, track→playlists
- [ ] Cluster D — Search: tracks/artists/playlists + searchSupported
- [ ] Cluster E — Track lookups: pair lookup, byId, byHashHex (permalinks + drawer)
- [ ] Cluster F — Generative: counts, artist generative page (local-shard fallback stays app-side)
- [ ] After all clusters green: flip the default to `package`; the old path stays until a soak period passes, then final cutover
- Dependencies: Phase 4 for the matching cluster's functions; the owner's flip-testing is the acceptance gate per cluster (automated harness first, human second)

## Phase 6 — Release + docs
- [ ] Full-cutover cleanup: retire seam code paths the client replaced; decide (follow-up ok) whether the uploader's build-side reader usage migrates to the PDE reader or stays app-side
- [ ] Bump `pins.ts`, release the package version
- [ ] PDE docs: the directory reader/query documentation lives in `docs/features/core/` — same folder, same structure and style as the rest of the core docs (PLAYLIST_PARSING.md, GATEWAY_RESOLUTION.md); no new folder
- [ ] Update `docs/DATA_ENGINE_REFERENCE.md` (one row per new export, per its style guide) and `docs/USAGE_IN_OTHER_PROJECTS.md` (a worked example or two — getting lists back from the directories is a core use)
- [ ] README + `llms.txt` + `SKILL.md` map rows + engineDocs topics entry
- [ ] ApeTapes side only: the apex-extracts skill (in the main project's .claude/skills) gains a pointer noting the query layer now lives in playlist-data-engine/directory. The PACKAGE's own docs never mention apex-extracts — it references only its own docs. Gitbook querying section unaffected (conceptual)
- Dependencies: Phase 5 complete

## Dependencies
- Phase order is strict: types → codec → reader → query → reroute clusters → release
- The site's `dataSource/remote.ts` remains the behavior reference for every cluster (parity target), and `dataSource/types.ts` is the API contract
- Local mode (`dataSource/local.ts`), the read layers, mode dispatch, and fallback wrappers stay app-side permanently

## Questions/Unknowns
- **PDE ServerlessPlaylist reconciliation**: extend the existing (divergent) type vs dedicated `DirectoryPlaylistRecord` — decide during Phase 1 with both type files open; the lossless contract says the directory record shape wins
- **Node support**: reader needs `crypto.subtle`, `CompressionStream('deflate-raw')`, fetch — browser-first; document Node 18+/polyfill as out of scope until asked
- **Uploader build-side reader**: stays app-side in this plan; migrating it to the PDE reader later would shrink ApeTapes further but touches the publish path — separate decision
- **Final API names**: the namespaced names above are the proposal; final naming review happens at Phase 4 exit with the exported surface in front of us
