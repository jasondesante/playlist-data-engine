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
- [x] Multipart-envelope check — belongs to Phase 3 (the codec never sees multipart envelopes; rawClient's verified fetch does) — done with Phase 3: the ported rawClient imports `isMultipartEnvelope` from the package's own gateway entry and screens both the initial head window and streamed chunks
- Dependencies: Phase 1
- Status: complete — 15/15 directory tests pass (8 normalize + 7 codec), type-check + build green; adversarial review round 1 found 8 findings (1 tsc-proven blocker: Omit over an index-signature interface collapsing the strip row's named fields), all fixed, round 2 fresh-eyes pass found no way to break it; round 3 byte-fidelity audit: all 8 codec files diffed against the apex originals, every hunk is an intended change (import .js suffixes + the SectionTableEntry relocation), mechanical reconstruction reproduces each ported file byte-for-byte, type-check green; round 4 completeness/regression review confirmed the reader/query stack's apex imports are all covered except the truncate-key helpers (added to Phase 3 below); round 5 live-bytes parity (2026-12-09): the ported codec decoded the REAL pinned published MAIN (ZO1uoGPY04Xbl_v3NoLZRUxTIGMtzYWd4Da_hHQap0M) straight from arweave.net — header version 1 / kind 0, fingerprint `1796701723147|720fb1f584ecdf2b`, buildTime 1796701924145, 9-section table in documented order (CHUNK0 402/117193, TRACKS packed compLen 38403445), chunk-0 counts {104676 tracks, 16189 artists, 8213 playlists, 3074 genres}, platforms dict contains 'contract-wizard', 8-hash attestation, ID_DIRECTORY range fetch sha256 === attestation[0x0004], binary-search miss on sha256('test')[:12] with a valid index, TITLES_SEARCH (4,031,700 B) parsed with chunk-0 doc counts + strictly ascending keys + 'the' slice decoding — 7/7 gated vitest assertions green (temp test, deleted after the run). One correction vs an earlier probe note: the published fingerprint is `artistListTime|censusHash` (builder contract), NOT `buildTime|hash` — the note's `1796601723147|…`/buildTime 1796601723147 conflated the two; the immutable bytes give the values above

## Phase 3 — Reader port
- [x] Relocate `truncateSha256Key` / `truncateSha256TrackKey` (+ `trackKeyHex`, Phase 4's byHashHex surface needs it) out of ApeTapes `apex/encode.ts` into the PDE codec — now `src/directory/codec/keys.ts`; they only need the already-ported `sha256Bytes` + `encodeUtf8`
- [x] Port `rawClient.ts` (range GETs, failover chains, graduated stall deadlines, gateway cooldown, placement cache — **fresh `pd_dir_placement_` key namespace**, activity feed `subscribeRawActivity`)
- [x] Port `chunkClient.ts`, `sessionCache.ts` (fresh `pd_dir_read_` keys), `packedBlockMemo.ts`, `readMain.ts` (fresh `pd_dir_sentinel_` keys), `readPlaylist.ts`, `readGenerative.ts`
- [x] Port `downloadStore.ts` sparse store (fresh `pd_dir_store_` keys; one-fill lock + two-flank finish semantics kept — the site's download/coverage UI depends on them)
- [x] Port reader unit tests; add a **live parity harness**: `tests/directory/readerMain.test.ts` runs the full reader stack hermetically (7 tests over a byte-built container served through a mock gateway fetch — counts, attestation, packed point reads, span resolves with progress, pair/byId/byHashHex lookups with re-hash verification, artist wall + packed full record, genre postings + ranked trigram search, two-flank sparse download fill) and a `DIRECTORY_LIVE=1`-gated block opens ALL THREE real pinned extracts straight from arweave.net and reads one packed record per kind: MAIN (golden counts 104,676/16,189/8,213/3,074 + fingerprint + size 53,508,916 + ranked search + record resolves), PLAYLIST (8,213 playlists / 31,555,659 B / fingerprint `1796701723147|1796532670169` + packed PLAYLISTS_FULL rowid 0 with embedded tracks), GENERATIVE (54,715 tracks / 11,978,506 B / fingerprint `1796701723147|0` + packed TRACKS rowid 0) — all green 2026-12-09
- [x] Preserve the display gateway getters' 30-minute fresh-window rule and the reader options (`fetchImpl`, `now`, `noPlacementCache`) injection points
- Dependencies: Phase 2
- Status: implementation complete — 22 hermetic directory tests pass (8 normalize + 7 codec + 7 reader), 3 live-gated parity tests green on demand (all three kinds). Adversarial review round 1, three independent reviewers:
  - **Port fidelity** (all 9 reader files diffed against the apex originals, every hunk inspected): PORT CLEAN — 0 behavioral findings; sanctioned changes only (fresh `pd_dir_*` keys, `DirectoryKind`/record-type imports, keys.ts relocation, legacy-sweep drop, PDE gateway import). Two cosmetic notes: `SectionTableEntry.codec` typed `number` vs the original's `ApexCodec` (deliberate at the decode boundary — the raw table byte lands there and `decompressSection` validates codec ∈ {0,1} before use; tighten with a cast at decode.ts when a type-check pass runs), and two `as`-cast forms changed in readPlaylist (runtime-erased).
  - **Type surface** (82 named exports mechanically verified; record shapes cross-checked field-for-field against the store types and wire decoders; pins verified against the publish table; `tsc --noEmit -p tsconfig.declarations.json` green at review time): 5 findings, all fixed — 1 real bug (strip rows typed with required `next_index` the STRIP section never carries → `Omit<Fields,'next_index'>`; zero code reads it, compile-safe) + 4 doc-provenance fixes (generative stamping happens app-side, `image_thumb` rides the builder's fallback chain on strip rows, strip index-signature provenance, `playlistGateway` null/undefined semantics re-anchored to the seam contract).
  - **Fixture fidelity** (every fixture element checked against the builder + format.md spec): 4 findings, all fixed — ARTISTS_FULL attestation now covers prefix+content per the builder (was content-only, a dormant wrong-spec value), TITLES_SEARCH `aTotal`/`bTotal` now summed posting-entry counts (was byte totals), ARTISTS now ships codec-1 like the real build (was RAW), and the triplicated container builder collapsed into `helpers/container.ts` (readerMain had been shadowing the helper it imported). 11 elements verified spec-true, incl. head layout, table entries, chunk-0 TLVs, wall record, packed framing, id directories, postings, search body, mock-gateway shape, and the live goldens.
  - Re-verified after fixes: 22/22 hermetic green; live run (10/10, all three real directories) pre-dates only types-only edits — no reader bytes changed after it

## Phase 4 — Query layer (the clean API)
- [x] Implement `query/` namespaces over the reader, reproducing seam semantics exactly: fingerprint guard (an EMPTY/absent fingerprint skips the guard; only a NON-EMPTY fingerprint that doesn't match the open extract returns null — a stricter rule would break callers that resolve before fingerprint state loads), empty input → [], input-order results with null gaps, null = genre-absent vs throw = extract-unavailable, playlist detail = FIRST strip row (newest first) matching ANY provided identity (not a precedence chain), strips sliced from memory, estimate-without-network, searchSupported as a live getter, sentinel errors as DirectoryUnavailableError {kind, reason} — landed as `createDirectoryClient(config)` returning namespaced surfaces (genres / artists / playlists / tracks / search / download / cache) with the sentinel `.message` set to the EXACT strings the site's message-equality fallback matches ('extract-unavailable' / 'playlist-extract-unavailable' / 'generative-extract-unavailable'; the reason enum collapsed to 'unpublished', the only throw case — every other failure propagates raw, which is the site's actual doctrine)
- [x] Port the census mirror (fresh localStorage keys `pd_dir_censusSnapshot` + `pd_dir_activeTx`) + expose the sync surfaces: `genres.wallSync()` (first-paint wall; noCache skips the mirror write but never the active-tx stamp; superseded-publish mirrors refuse to paint once the session has stamped) and the in-memory artists wall sync accessor (`artists.wallSync()`)
- [x] Mode-scope the span gap: the caller's spanGapBytes applies to cached mode; fresh mode always pins 512 KiB — pinned by a request-count test (3-track fixture with a 700 KB content hole: cached default 2 requests, cached 1 MiB override 1, fresh ignoring the override 2)
- [x] Wire config: txId overrides (empty string = explicitly unpublished → the sentinel), gateway bases, 30-minute rule, span gap, noCache/fresh burst behavior (burst window OPENS ON SETTLE, failures retire immediately, freshBurstMs default 30 s, 0 = strict per-call re-open)
- [x] Expose the download/coverage + cache-control API (`download.status/start/cancel/subscribe`, `cache.clear`) over the ported sparse store — status carries {txId, heldBytes, totalBytes, percent, heldCount, totalCount, complete, downloading}; start replicates the site hook's per-kind transports (playlist = raw ranged GETs, main/generative = the full reader with the kind gate) and stamps initIndex BEFORE the flanks; cancel forwards caller signals into the client-owned controller so it stays authoritative; cache.clear wipes the store + session read cache + all derived `pd_dir_` records (app-side legacy keys stay the adapter's job)
- [x] Port the framework-free parts of the dataSource tests; add client-level tests with a mocked transport — `tests/directory/client.test.ts`: 15 hermetic tests over the byte-built MAIN fixture (fingerprint + guard ordering, census mirror paint/supersede, wall paging + sync + persisted-hit wallAll with zero fetches, artist pages, strict 4-key full-record shape, search ranking, identity lookups, exact sentinel messages + raw-failure propagation, download fill + coverage + pull-model subscribe, fresh-mode suppression + burst, span-gap mode scoping, cache clear) plus a DIRECTORY_LIVE=1 block against the real pinned Playlist + Generative extracts
- Dependencies: Phase 3
- Status: implementation complete — 37 hermetic directory tests pass (8 normalize + 7 codec + 7 reader + 15 client), 4 live-gated parity tests green on demand (all three extracts + the client's playlist/generative surfaces). Sanctioned divergences from the seam (each documented on its method): sync resolveState from config/pins replaces the site's async device-state loader (the site's raw-import asymmetry collapses — one state source for all callers); the local generative shard fallback stays app-side (client returns null on a missing File 3 row; the adapter serves its shard there); generativeCounts returns the File 3 overlay only (the app merges its local base map underneath); storage keys are the fresh `pd_dir_` namespace. API naming flattened the plan's `dir.status` sketch onto the client root (mode/gateway/playlistGateway/searchSupported as live getters) and chose playlists.artistPlaylists/trackPlaylists — the plan's names were placeholders, this is the Phase 4-exit naming. Adversarial review round 1 (three independent reviewers): **seam fidelity — PORT FAITHFUL**, 0 behavioral findings across every function group (both fresh-mode quirks preserved: the `extract::<buildTime>` fingerprint and the unconditional empty-tx artist-page write); **surface contract** — 3 bugs, all fixed (duplicate PlaylistExtractReader type import + undeclared config.freshBurstMs — both tsc-proven build blockers — and download.cancel being a no-op when a caller signal was attached; cancel now forwards caller signals into the client-owned controller) + 6 doc/type cleanups (dead DirectoryClientStatus interface removed, strict full-record pin, doc softenings); **test audit** — fixture verified spec-true against the real builder byte-for-byte (census sub-block 0x02 encoding + placement, packed framing, id directories, attestation inputs, search section), 4 census-slot transposition/detection upgrades + 2 must-add coverage gaps closed (raw-failure propagation, wallAll persisted-hit) + hygiene (single container builder, no phase numbers in comments). The suite also caught one REAL port bug the reviews missed: wallAll's background warm nulled the served wall synchronously under the sync resolveState (the site's async loadState had masked the ordering) — fixed by snapshotting before the warm, pinned by the zero-fetch wallAll test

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
