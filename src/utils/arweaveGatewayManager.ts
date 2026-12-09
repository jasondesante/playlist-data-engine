/**
 * Arweave Gateway Manager
 *
 * Manages gateway fallback for Arweave URLs. When a file fails to load on one gateway,
 * automatically tries alternate gateways. Uses in-memory caching to remember working
 * gateways for each transaction ID.
 *
 * Design decisions:
 * - Sequential step chain: original host → persisted → arweave.net → parallel
 *   static fallbacks → Wayfinder
 * - localStorage persistence for active gateway across sessions
 * - 5 second timeout per gateway check
 * - 24 hour cache TTL
 * - Active gateway is reused without HEAD checks; only real fetch failures trigger fallback
 *
 * @module utils/arweaveGatewayManager
 */

import type { GatewayConfig } from './arweaveUtils.js';
import {
    DEFAULT_GATEWAYS,
    KNOWN_GATEWAY_HOSTS,
    isLegacyRedirectHost,
    isArweaveUrl,
    parseArweaveUrl,
    constructGatewayUrl,
} from './arweaveUtils.js';
import {
    isMultipartEnvelope,
    extractEnvelopeContentType,
    getFreshExtraData,
    markExtraData,
    clearExtraData,
    getExtraDataCandidates,
    type AoExtraDataFinding,
    type ExtraDataCandidate,
    type ExtraDataRecoveryVia,
} from './arweaveExtraData.js';

/**
 * Strip a leading `www.` from a hostname when the bare host is itself a known
 * Arweave gateway. `www.arweave.net` serves the same content as `arweave.net`
 * but is far less reliable for CORS HEAD probes — Step 0 was burning a full
 * timeout (5s) on it before reaching the working bare host at Step 2.
 * Normalizing here makes Step 0 hit the known-good host directly and sets
 * `excludeHost` so Step 2 won't re-probe it.
 */
function normalizeGatewayHost(host: string): string {
    if (!host.startsWith('www.')) return host;
    const bare = host.slice(4);
    return KNOWN_GATEWAY_HOSTS.includes(bare as never) ? bare : host;
}
import { Logger, LogLevel, type StatusEvent } from './logger.js';

/**
 * Status event kinds emitted by the gateway manager (StatusEvent.kind values).
 * Sinks subscribe via Logger.addSink — see utils/logger.ts.
 */
export type GatewayEventKind =
    | 'gateway.init'
    | 'gateway.wayfinder-ready'
    | 'gateway.cache-hit'
    | 'gateway.inflight-reuse'
    | 'gateway.rotation'
    | 'gateway.chain.start'
    | 'gateway.chain.step'
    | 'gateway.probe.start'
    | 'gateway.probe.result'
    | 'gateway.chain.resolved'
    | 'gateway.chain.exhausted'
    | 'gateway.failure-retry'
    | 'gateway.prefetch'
    | 'gateway.path-manifest-check'
    | 'gateway.ao-extra-data';

/**
 * Correlation + position metadata threaded from a resolution walk into
 * checkGateway so probe events know where they sit ("step 4, probe 3 of 10").
 * `chainStart` stamps totalElapsedMs; `correlationId` groups one walk.
 */
export interface GatewayProbeMeta {
    correlationId?: string;
    phase?: StatusEvent['phase'];
    step?: number;
    stepTotal?: number;
    attempt?: number;
    attemptTotal?: number;
    chainStart?: number;
}

/**
 * Dynamically import Wayfinder to avoid bundling Node.js `crypto` polyfills
 * into the main build. Only used by resolveUrlWayfinder().
 */
type Wayfinder = Awaited<ReturnType<typeof import('@ar.io/wayfinder-core')['createWayfinderClient']>> & { resolveUrl: (opts: { originalUrl: string }) => Promise<{ hostname: string; protocol: string }> };

async function loadWayfinder(): Promise<typeof import('@ar.io/wayfinder-core') | null> {
    try {
        return await import('@ar.io/wayfinder-core');
    } catch {
        return null;
    }
}

async function loadArioSdk(): Promise<typeof import('@ar.io/sdk') | null> {
    try {
        return await import('@ar.io/sdk');
    } catch {
        return null;
    }
}

/**
 * Options for resolveUrl()
 */
export interface ResolveUrlOptions {
    /** Optional AbortSignal to cancel in-flight gateway checks */
    signal?: AbortSignal;
    /** Skip arweave.net in the resolution chain — go persisted → fallbacks → Wayfinder */
    bypassArweaveNet?: boolean;
    /** Skip Wayfinder in the resolution chain — only use static gateways */
    bypassWayfinder?: boolean;
    /**
     * Fail-only path-manifest diagnostic. When a manifest+path URL fails on
     * arweave.net, fetch the raw manifest from `arweave.net/raw/{txId}`, map
     * the path to its original per-file txId, and check whether arweave.net
     * serves that txId directly. Findings land in
     * `getDiagnostics().pathManifestFindings` — resolution is never delayed
     * and runs at most once per manifest+path per instance.
     */
    pathManifestVerification?: boolean;
}

/**
 * Caller-side content check for fetchArweaveVerified. This is where "is the
 * file actually usable" lives — JSON parse + field checks, an audio header
 * probe, whatever the consumer knows. The corruption machinery only wakes up
 * when this returns not-ok.
 */
export type VerifiedFetchValidation =
    | { ok: true }
    | { ok: false; reason: string; /** Short label for the finding's validatedAs (e.g. "json") */ label?: string };

export interface FetchArweaveVerifiedOptions {
    /** The consumer's content check — runs on every candidate's bytes */
    validate: (bytes: Uint8Array) => VerifiedFetchValidation | Promise<VerifiedFetchValidation>;
    /** Abort signal for the whole verified fetch, recovery chain included */
    signal?: AbortSignal;
    /** Per-fetch timeout in ms (default: the manager's configured timeout) */
    timeoutMs?: number;
}

export interface VerifiedFetchResult {
    /** Valid bytes were obtained (plain, fast-path, or recovered) */
    ok: boolean;
    /** The bytes that validated, when ok */
    bytes: Uint8Array | null;
    /** The URL the bytes (or final failure) came from */
    url: string;
    /** null when the plain URL worked first try (or nothing worked) */
    recoveredVia: ExtraDataRecoveryVia;
    /** Present only when the multipart envelope was confirmed on this fetch */
    finding: AoExtraDataFinding | null;
    /** Why it failed, when !ok */
    reason: string | null;
}

/**
 * Configuration for the gateway cache entry
 */
export interface GatewayCache {
    /** The 43-character Arweave transaction ID */
    txId: string;
    /** The gateway that was found to work for this txId */
    workingGateway: GatewayConfig;
    /** Timestamp when this cache entry was created (ms since epoch) */
    timestamp: number;
    /** Time-to-live in milliseconds */
    ttl: number;
}

/**
 * Result of a gateway URL resolution
 */
export interface GatewayCheckResult {
    /** The working URL that can be used to fetch the resource */
    workingUrl: string;
    /** The gateway that provided the working URL */
    gateway: GatewayConfig;
    /** Whether this result came from cache */
    cached: boolean;
}

/**
 * Configuration options for ArweaveGatewayManager
 */
export interface ArweaveGatewayManagerConfig {
    /** List of gateways to try in priority order */
    gateways?: GatewayConfig[];
    /** Timeout for each gateway check in milliseconds (default: 5000) */
    timeout?: number;
    /** Cache TTL in milliseconds (default: 86400000 = 24 hours) */
    cacheTTL?: number;
    /** Threshold in ms above which a fetch is considered "slow" (default: 8000) */
    slowResponseThreshold?: number;
    /** Number of consecutive slow responses before proactive gateway rotation (default: 3) */
    maxSlowResponses?: number;
    /**
     * Solana RPC URL used by the ar.io SDK to fetch the gateway registry for Wayfinder.
     * Defaults to `https://solana-rpc.publicnode.com` — a public CORS-enabled endpoint
     * that works without signup. For production / heavy use, pass a dedicated RPC
     * (Helius, QuickNode, Triton, Alchemy, etc.) to avoid rate limits.
     *
     * Note: `https://api.mainnet-beta.solana.com` does NOT work in browsers — it returns
     * 403 on browser-origin requests.
     */
    solanaRpcUrl?: string;
    /**
     * How AR.IO ranks gateways before building the Wayfinder candidate pool.
     * Defaults to `'weights.compositeWeight'` — AR.IO's protocol-level composite of
     * performance, tenure, stake, and observer behavior. See the `sortBy` table in
     * docs/features/core/GATEWAY_RESOLUTION.md for the full list of options.
     */
    wayfinderSortBy?: WayfinderSortBy;
    /**
     * Number of top-ranked gateways in the primary pool (used by `FastestPingRoutingStrategy`).
     * All N are pinged in parallel within the 3s timeout; the fastest wins. Default: 50.
     * Keep small enough that ping rounds stay responsive.
     */
    wayfinderPrimaryLimit?: number;
    /**
     * Number of top-ranked gateways in the fallback pool (used by `RandomRoutingStrategy`).
     * One is picked uniformly at random without pinging, so wider pools cost nothing and
     * add variety across sessions. Default: 100.
     */
    wayfinderFallbackLimit?: number;
    /**
     * Wayfinder routing strategy preset.
     *
     * - `'composite-ping-random'` (default): try `FastestPing` over the primary pool,
     *   fall back to `Random` over the fallback pool. Best balance of speed + resilience.
     * - `'random-only'`: pick uniformly at random from the fallback pool. Spreads load,
     *   maximizes variety across sessions, no ping overhead.
     * - `'ping-only'`: ping all of the primary pool, pick fastest. No random fallback —
     *   if all pings fail, Wayfinder returns nothing and the static fallback chain takes over.
     * - `'round-robin'`: cycle through the primary pool in order. Predictable distribution,
     *   no health awareness.
     */
    wayfinderStrategy?: WayfinderStrategy;
}

/**
 * Valid `sortBy` values accepted by `NetworkGatewaysProvider` for ranking gateways.
 * See docs/features/core/GATEWAY_RESOLUTION.md for guidance on which to pick.
 */
export type WayfinderSortBy =
    | 'weights.compositeWeight'
    | 'weights.normalizedCompositeWeight'
    | 'weights.gatewayPerformanceRatio'
    | 'weights.tenureWeight'
    | 'weights.stakeWeight'
    | 'stats.passedConsecutiveEpochs'
    | 'totalDelegatedStake'
    | 'startTimestamp'
    | 'operatorStake';

/**
 * Routing strategy presets for Wayfinder. Maps to combinations of `@ar.io/wayfinder-core`
 * strategy classes — exposed as presets (not raw strategy objects) so consumers don't
 * have to import the SDK themselves.
 */
export type WayfinderStrategy =
    | 'composite-ping-random'
    | 'random-only'
    | 'ping-only'
    | 'round-robin';

/**
 * Default Solana RPC URL used by the ar.io SDK to read the gateway registry.
 * Public, CORS-enabled, no signup required. Rate-limited — override via
 * `solanaRpcUrl` config option for production.
 */
const DEFAULT_SOLANA_RPC_URL = 'https://solana-rpc.publicnode.com';

/**
 * Options for prefetching URLs
 */
export interface PrefetchOptions {
    /** Maximum number of concurrent gateway checks (default: 5) */
    concurrency?: number;
    /** Whether to continue on errors (default: true) */
    continueOnError?: boolean;
}

/**
 * Result of prefetching a single URL
 */
export interface PrefetchResultEntry {
    /** The original URL that was prefetched */
    url: string;
    /** The transaction ID extracted from the URL */
    txId: string;
    /** Whether the prefetch succeeded */
    success: boolean;
    /** The working gateway (if successful) */
    gateway?: GatewayConfig;
    /** Error message (if failed) */
    error?: string;
}

/**
 * Result of prefetching multiple URLs
 */
export interface PrefetchResult {
    /** Total number of URLs processed */
    total: number;
    /** Number of successful prefetches */
    succeeded: number;
    /** Number of failed prefetches */
    failed: number;
    /** Number of URLs skipped (not Arweave URLs) */
    skipped: number;
    /** Detailed results for each URL */
    entries: PrefetchResultEntry[];
}

/**
 * Statistics about the gateway cache
 */
export interface CacheStats {
    /** Number of entries in the cache */
    size: number;
    /** List of cached transaction IDs */
    txIds: string[];
    /** Cache hit count (since last clear) */
    hitCount: number;
    /** Cache miss count (since last clear) */
    missCount: number;
    /** Cache TTL in milliseconds */
    ttl: number;
}

/**
 * Health statistics for a single gateway
 */
export interface GatewayHealthStats {
    /** Gateway hostname */
    host: string;
    /** Current priority (lower = higher priority) */
    priority: number;
    /** Original priority from configuration */
    originalPriority: number;
    /** Number of successful checks */
    successCount: number;
    /** Number of failed checks */
    failureCount: number;
    /** Total number of checks */
    totalChecks: number;
    /** Success rate (0-1) */
    successRate: number;
    /** Average response time in milliseconds */
    averageResponseTime: number;
    /** Last successful check timestamp (ms since epoch) */
    lastSuccess: number | null;
    /** Last failure timestamp (ms since epoch) */
    lastFailure: number | null;
    /** Whether the gateway is currently considered healthy */
    isHealthy: boolean;
}

/**
 * Result of running a health check on all gateways
 */
export interface HealthCheckResult {
    /** Timestamp when the health check was performed */
    timestamp: number;
    /** Health stats for each gateway */
    gateways: GatewayHealthStats[];
    /** List of healthy gateway hosts */
    healthyGateways: string[];
    /** List of unhealthy gateway hosts */
    unhealthyGateways: string[];
    /** Gateway with the best response time (if any) */
    fastestGateway: string | null;
    /** Total time taken for the health check in ms */
    totalTime: number;
}

/**
 * Options for running a health check
 */
export interface HealthCheckOptions {
    /** Transaction ID to use for health check (default: a well-known stable txId) */
    txId?: string;
    /** Whether to adjust priorities based on results (default: false) */
    adjustPriorities?: boolean;
    /** Minimum number of checks before considering adjusting priorities (default: 3) */
    minChecksForAdjustment?: number;
    /** Threshold for considering a gateway healthy (success rate, default: 0.5) */
    healthyThreshold?: number;
    /** Maximum response time to consider a gateway "fast" in ms (default: 2000) */
    fastThreshold?: number;
}

/**
 * Result of the fail-only path-manifest verification for one manifest+path URL.
 * A finding exists only because arweave.net failed to serve the path directly,
 * so "the path failed on arweave.net" is implied — the remaining fields answer
 * whether the failure is arweave.net's manifest handling or the upload itself.
 */
export interface PathManifestFinding {
    /** The manifest transaction ID from the failed URL */
    manifestTxId: string;
    /** The requested path after the manifest txId (no leading slash) */
    path: string;
    /** Whether `arweave.net/raw/{manifestTxId}` returned a parseable arweave/paths manifest (null = probe errored) */
    rawManifestFound: boolean | null;
    /** The original per-file txId from the manifest (null = path absent or manifest unreadable) */
    originalTxId: string | null;
    /** Whether arweave.net serves the original txId directly (null = not probed, or probe errored) */
    originalTxWorked: boolean | null;
    /** HTTP status of the original-txId probe, when one was made */
    originalTxStatus: number | null;
    /** When the check ran (ms since epoch) */
    checkedAt: number;
    /** Correlation id of the resolution walk that triggered the check */
    correlationId?: string;
}

/**
 * Diagnostic snapshot of the gateway manager's current state
 */
export interface GatewayDiagnostics {
    /** Currently active gateway host, or null */
    activeGateway: string | null;
    /** Milliseconds since the active gateway was set, or null */
    activeGatewayAge: number | null;
    /** Available gateway hosts in priority order */
    availableGateways: string[];
    /** Timing of the most recent real fetch (ms) */
    lastFetchTiming: number;
    /** Number of consecutive slow responses from the active gateway */
    consecutiveSlowResponses: number;
    /** Per-gateway health summary */
    healthSummary: { host: string; avgMs: number; successRate: number; checks: number }[];
    /** Findings from fail-only path-manifest verification (newest first) */
    pathManifestFindings?: PathManifestFinding[];
    /** Findings from AO extra-data detections (newest first) */
    extraDataFindings?: AoExtraDataFinding[];
}

/**
 * Response time record for tracking gateway performance
 */
interface ResponseTimeRecord {
    /** Response time in milliseconds */
    responseTime: number;
    /** Whether the check was successful */
    success: boolean;
    /** Timestamp of the check */
    timestamp: number;
}

/**
 * Default timeout for gateway checks (5 seconds)
 */
const DEFAULT_TIMEOUT = 5000;

/**
 * Default cache TTL (24 hours)
 */
const DEFAULT_CACHE_TTL = 86400000;

/**
 * localStorage key for persisting the active gateway across sessions
 */
const ACTIVE_GATEWAY_STORAGE_KEY = 'arweave_active_gateway';

/**
 * localStorage key for persisting the ranked gateway list (from Wayfinder's
 * `NetworkGatewaysProvider`) across sessions. Storing the list locally means
 * subsequent page loads can walk gateways without making any Solana RPC calls
 * — only the periodic refresh hits the network.
 */
const RANKED_GATEWAYS_STORAGE_KEY = 'arweave_ranked_gateways';

/**
 * ArweaveGatewayManager class
 *
 * Manages gateway fallback for Arweave URLs with caching support.
 *
 * @example
 * ```ts
 * import { arweaveGatewayManager } from 'playlist-data-engine';
 *
 * // Resolve an Arweave URL to a working gateway
 * const workingUrl = await arweaveGatewayManager.resolveUrl('https://arweave.net/abc123...');
 * // Returns working URL from first responding gateway
 * ```
 */
export class ArweaveGatewayManager {
    private gateways: GatewayConfig[];
    private timeout: number;
    private cacheTTL: number;
    private cache: Map<string, GatewayCache> = new Map();
    private logger = Logger.for('ArweaveGateway');
    /** Monotonic counter for per-walk status correlation ids */
    private statusSeq: number = 0;
    /** Cache hit counter for statistics */
    private hitCount: number = 0;
    /** Cache miss counter for statistics */
    private missCount: number = 0;
    /** Health tracking data for each gateway (keyed by host) */
    private healthData: Map<string, ResponseTimeRecord[]> = new Map();
    /** Original gateway priorities (for potential reset) */
    private originalPriorities: Map<string, number> = new Map();
    /** Maximum number of response time records to keep per gateway */
    private readonly MAX_HEALTH_RECORDS = 50;
    /** In-flight resolveUrl requests keyed by txId, for request deduplication */
    private inflightResolves: Map<string, Promise<string>> = new Map();
    /** AbortControllers for in-flight resolves, so stale chains can be cancelled */
    private inflightControllers: Map<string, AbortController> = new Map();
    /** AR.IO Wayfinder client for dynamic routing */
    private wayfinder: Wayfinder | null = null;
    /**
     * Reference to the primary gateways provider so we can fetch the ranked list
     * directly after Wayfinder's first pick fails — lets us walk the list instead
     * of re-running the full ping race for each retry.
     */
    private wayfinderGatewaysProvider: { getGateways(): Promise<URL[]> } | null = null;
    /**
     * In-memory cache of the ranked gateway list from the provider. Avoids hitting
     * the Solana RPC every time we need to walk gateways. Refreshed when stale.
     */
    private rankedGatewaysCache: URL[] | null = null;
    /** Timestamp (ms since epoch) when the ranked gateway list was last refreshed. */
    private rankedGatewaysCacheTimestamp: number = 0;
    /**
     * TTL for the ranked gateway list cache. The ar.io gateway registry changes
     * slowly, so we keep the list for a full day between refreshes. This is the
     * single lever that controls how often we hit Helius (the Solana RPC).
     */
    private readonly RANKED_GATEWAYS_TTL_MS = 24 * 60 * 60 * 1000;
    /** The currently active dynamic gateway. Used globally to prevent constant switching. */
    private activeGateway: GatewayConfig | null = null;
    /** Time of the most recent successful resolve/fetch for the active gateway (ms) */
    private lastFetchTiming: number = 0;
    /** Number of consecutive slow fetch responses from the active gateway */
    private consecutiveSlowResponses: number = 0;
    /** Threshold in ms above which a fetch is considered "slow" (default: 8000) */
    private readonly slowResponseThreshold: number;
    /** Number of consecutive slow responses before proactive gateway rotation (default: 3) */
    private readonly maxSlowResponses: number;
    /** Solana RPC URL used by ar.io SDK for the gateway registry (mutable via setSolanaRpcUrl) */
    private solanaRpcUrl: string;
    /**
     * Whether the consumer passed their own Solana RPC URL. Used to flip the
     * default of `bypassWayfinder` — when no custom RPC was provided, Wayfinder
     * is opt-in (caller must pass `bypassWayfinder: false`) so the default RPC's
     * rate limits don't silently degrade resolution.
     */
    private hasCustomSolanaRpc: boolean;
    /** Sort field used by NetworkGatewaysProvider when ranking gateways */
    private readonly wayfinderSortBy: WayfinderSortBy;
    /** Pool size for the primary (FastestPing) provider */
    private readonly wayfinderPrimaryLimit: number;
    /** Pool size for the fallback (Random) provider */
    private readonly wayfinderFallbackLimit: number;
    /** Routing strategy preset */
    private readonly wayfinderStrategy: WayfinderStrategy;
    /** Findings from fail-only path-manifest verification, newest first */
    private pathManifestFindings: PathManifestFinding[] = [];
    /** Dedup for path-manifest checks — one per manifest+path per instance */
    private pathManifestChecked: Set<string> = new Set();
    /** Cap on stored path-manifest findings (newest are kept) */
    private readonly MAX_PATH_MANIFEST_FINDINGS = 50;
    /** Findings from AO extra-data detections, newest first */
    private extraDataFindings: AoExtraDataFinding[] = [];
    /** Cap on stored extra-data findings (newest are kept) */
    private readonly MAX_EXTRA_DATA_FINDINGS = 50;

    /**
     * Correlation id for one resolution walk. Concurrent resolves dedupe per
     * txId, so events need txId + seq to attribute a chain unambiguously.
     */
    private nextCorrelationId(txId: string): string {
        this.statusSeq += 1;
        return `${txId}:${this.statusSeq}`;
    }

    /**
     * Emit a status event: sinks always receive it (bypassing the log level),
     * while the console leg keeps the given level's standard gate — so default
     * console output stays put and slow-path detail reaches the UI.
     */
    private emitStatus(
        kind: GatewayEventKind,
        phase: StatusEvent['phase'],
        message: string,
        detail: Omit<StatusEvent, 'kind' | 'phase'>,
        level: LogLevel = LogLevel.INFO,
        consoleData?: unknown,
    ): void {
        this.logger.status({ kind, phase, ...detail }, message, consoleData, level);
    }

    constructor(config?: ArweaveGatewayManagerConfig) {
        // Deep-clone gateways to avoid mutating the original config objects
        this.gateways = (config?.gateways ?? DEFAULT_GATEWAYS).map(g => ({ ...g }));
        this.timeout = config?.timeout ?? DEFAULT_TIMEOUT;
        this.cacheTTL = config?.cacheTTL ?? DEFAULT_CACHE_TTL;
        this.slowResponseThreshold = config?.slowResponseThreshold ?? 8000;
        this.maxSlowResponses = config?.maxSlowResponses ?? 3;
        this.solanaRpcUrl = config?.solanaRpcUrl ?? DEFAULT_SOLANA_RPC_URL;
        this.hasCustomSolanaRpc = typeof config?.solanaRpcUrl === 'string' && config.solanaRpcUrl.length > 0;
        this.wayfinderSortBy = config?.wayfinderSortBy ?? 'weights.compositeWeight';
        this.wayfinderPrimaryLimit = config?.wayfinderPrimaryLimit ?? 50;
        this.wayfinderFallbackLimit = config?.wayfinderFallbackLimit ?? 100;
        this.wayfinderStrategy = config?.wayfinderStrategy ?? 'composite-ping-random';

        // Sort gateways by priority
        this.gateways.sort((a, b) => a.priority - b.priority);

        // Store original priorities
        this.gateways.forEach(g => {
            this.originalPriorities.set(g.host, g.priority);
        });

        // Restore active gateway from localStorage (persists across sessions)
        this.activeGateway = this.loadPersistedGateway();

        // Restore the ranked gateway list from localStorage if it exists and is fresh.
        // This means subsequent sessions can walk gateways with zero Solana RPC calls
        // until the TTL expires.
        const restoredRanked = this.loadPersistedRankedGateways();
        if (restoredRanked) {
            this.rankedGatewaysCache = restoredRanked;
        }

        // Initialize Wayfinder lazily. The routing strategy and gateway pool are driven
        // by config: `wayfinderSortBy` controls how AR.IO ranks gateways, `wayfinderPrimaryLimit`
        // and `wayfinderFallbackLimit` size the candidate pools, and `wayfinderStrategy`
        // picks the routing preset. Defaults are tuned for good variety + speed.
        this.initWayfinder();

        this.logger.status({
            kind: 'gateway.init',
            phase: 'init',
            gateway: this.activeGateway?.host,
        }, 'Gateway manager initialized', {
            gateways: this.gateways.map(g => g.host),
            timeout: this.timeout,
            cacheTTL: this.cacheTTL,
            activeGateway: this.activeGateway?.host ?? null,
        });
    }

    /**
     * Build the Wayfinder client + ARIO providers on `this.solanaRpcUrl`.
     * Runs async/fire-and-forget — `this.wayfinder` is null until it lands,
     * and resolves fall back to the static gateway list meanwhile. Called
     * from the constructor and again by `setSolanaRpcUrl()` after a RPC swap.
     */
    private initWayfinder(): void {
        Promise.all([loadWayfinder(), loadArioSdk(), import('@solana/kit')]).then(([wfMod, sdkMod, solanaKit]) => {
            if (wfMod && sdkMod) {
                try {
                    const {
                        FastestPingRoutingStrategy,
                        RandomRoutingStrategy,
                        CompositeRoutingStrategy,
                        RoundRobinRoutingStrategy,
                        NetworkGatewaysProvider,
                    } = wfMod;
                    const ARIO = sdkMod.ARIO;
                    const rpc = solanaKit.createSolanaRpc(this.solanaRpcUrl);
                    const arioClient = ARIO.init({ rpc });

                    // Wrap BOTH providers in our 24h cache BEFORE handing them to the
                    // routing strategies. Without this, every call to wayfinder.resolveUrl()
                    // (tryWayfinder Step A) flows straight into the strategies, which call
                    // getGateways() on the raw NetworkGatewaysProvider — hitting Helius
                    // 2-6+ times per resolve. The cache makes the whole strategy chain share
                    // one cached list, so Helius is only hit ~once per RANKED_GATEWAYS_TTL_MS.
                    const primaryProvider = this.wrapProviderWithCache(
                        new NetworkGatewaysProvider({
                            ario: arioClient,
                            sortBy: this.wayfinderSortBy,
                            limit: this.wayfinderPrimaryLimit,
                        }),
                    );

                    const fallbackProvider = this.wrapProviderWithCache(
                        new NetworkGatewaysProvider({
                            ario: arioClient,
                            sortBy: this.wayfinderSortBy,
                            limit: this.wayfinderFallbackLimit,
                        }),
                    );

                    // Step B (tryWayfinder's ranked walk) reads from the same cached instance,
                    // so it no longer needs its own separate getRankedGatewaysCached() fetch.
                    this.wayfinderGatewaysProvider = primaryProvider;

                    const routingStrategy = (() => {
                        switch (this.wayfinderStrategy) {
                            case 'random-only':
                                return new RandomRoutingStrategy({ gatewaysProvider: fallbackProvider });
                            case 'ping-only':
                                return new FastestPingRoutingStrategy({ timeoutMs: 3000, gatewaysProvider: primaryProvider });
                            case 'round-robin':
                                return new RoundRobinRoutingStrategy({ gateways: [], gatewaysProvider: primaryProvider });
                            case 'composite-ping-random':
                            default:
                                return new CompositeRoutingStrategy({
                                    strategies: [
                                        new FastestPingRoutingStrategy({ timeoutMs: 3000, gatewaysProvider: primaryProvider }),
                                        new RandomRoutingStrategy({ gatewaysProvider: fallbackProvider }),
                                    ],
                                });
                        }
                    })();

                    this.wayfinder = wfMod.createWayfinderClient({ routingStrategy }) as Wayfinder;
                    this.logger.status({
                        kind: 'gateway.wayfinder-ready',
                        phase: 'init',
                        reason: 'configured',
                    }, 'Wayfinder client initialized', {
                        strategy: this.wayfinderStrategy,
                        sortBy: this.wayfinderSortBy,
                        primaryLimit: this.wayfinderPrimaryLimit,
                        fallbackLimit: this.wayfinderFallbackLimit,
                    });
                } catch (err) {
                    this.logger.warn('Failed to configure Wayfinder routing strategy, using defaults', { error: err });
                    this.wayfinder = wfMod.createWayfinderClient() as Wayfinder;
                    this.logger.status({
                        kind: 'gateway.wayfinder-ready',
                        phase: 'init',
                        reason: 'default-routing',
                    }, 'Wayfinder client initialized with default routing');
                }
            } else if (wfMod) {
                this.wayfinder = wfMod.createWayfinderClient() as Wayfinder;
                this.logger.status({
                    kind: 'gateway.wayfinder-ready',
                    phase: 'init',
                    reason: 'sdk-unavailable',
                }, 'Wayfinder client initialized with default routing (SDK unavailable)');
            }
        }).catch(() => {
            this.logger.status({
                kind: 'gateway.wayfinder-ready',
                phase: 'init',
                reason: 'failed',
            }, 'Wayfinder client initialization failed, using static gateways', undefined, LogLevel.DEBUG);
        });
    }

    /**
     * Whether the async Wayfinder init has landed. Constructor-time events
     * fire before any sink can attach, so late subscribers read this instead
     * of waiting for a wayfinder-ready replay.
     */
    get isWayfinderReady(): boolean {
        return this.wayfinder !== null;
    }

    /**
     * Swap the Solana RPC the ARIO gateway registry is read from. Invalidates
     * the ranked-gateway caches (memory + localStorage — a fresh 24h list
     * would otherwise keep serving rankings fetched via the old RPC) and
     * rebuilds the Wayfinder client on the new RPC. Resolves already in
     * flight finish on the old providers.
     */
    setSolanaRpcUrl(url: string): void {
        const next = (url ?? '').trim();
        this.solanaRpcUrl = next || DEFAULT_SOLANA_RPC_URL;
        this.hasCustomSolanaRpc = next.length > 0;
        this.rankedGatewaysCache = null;
        this.rankedGatewaysCacheTimestamp = 0;
        this.clearPersistedRankedGateways();
        try {
            // Host only — the URL may embed an API key.
            this.logger.info('Solana RPC updated', { host: new URL(this.solanaRpcUrl).host });
        } catch { /* non-URL value; the ARIO init will surface failures */ }
        this.initWayfinder();
    }

    /**
     * Wrap a promise with a timeout to prevent hanging indefinitely.
     * Useful for third-party calls (e.g., Wayfinder) that have no built-in timeout.
     */
    private withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(message)), ms);
            promise.then(
                (value) => { clearTimeout(timer); resolve(value); },
                (error) => { clearTimeout(timer); reject(error); },
            );
        });
    }

    /**
     * Wrap a raw upstream gateways provider (NetworkGatewaysProvider) in a
     * long-TTL cache. This is the single lever that keeps us off the Solana
     * RPC (Helius): every Wayfinder routing strategy and the ranked walk in
     * tryWayfinder() read through this wrapper, so the upstream is queried at
     * most once per RANKED_GATEWAYS_TTL_MS regardless of how many resolves fail.
     *
     * Behaviour:
     *   - Fresh cache → return immediately, no network.
     *   - Cache miss → one upstream fetch; concurrent callers share the in-flight
     *     promise (dedupe) so we never fire two fetches for the same refresh.
     *   - Fetch fails → serve the stale in-memory list if present (better than
     *     empty); otherwise let the upstream's [] fall through. This keeps a
     *     Helius rate-limit blip from restarting the hammering.
     *   - On success → write to both in-memory cache and localStorage so the
     *     list survives reloads.
     */
    private wrapProviderWithCache(
        upstream: { getGateways(): Promise<URL[]> },
    ): { getGateways(): Promise<URL[]> } {
        let cache: URL[] | null = null;
        let expiresAt = 0;
        let inflight: Promise<URL[]> | null = null;

        const isFresh = () => cache !== null && cache.length > 0 && Date.now() < expiresAt;

        const loadFromStorage = (): URL[] | null => this.loadPersistedRankedGateways();

        // Seed from localStorage on first use so the very first resolves after a
        // reload don't hit Helius either, as long as the persisted list is fresh.
        const seeded = loadFromStorage();
        if (seeded && seeded.length > 0) {
            cache = seeded;
            expiresAt = (this.rankedGatewaysCacheTimestamp || Date.now()) + this.RANKED_GATEWAYS_TTL_MS;
        }

        return {
            getGateways: async (): Promise<URL[]> => {
                if (isFresh()) return cache as URL[];
                if (inflight) return inflight;

                inflight = (async () => {
                    try {
                        const fresh = await upstream.getGateways();
                        if (fresh && fresh.length > 0) {
                            cache = fresh;
                            expiresAt = Date.now() + this.RANKED_GATEWAYS_TTL_MS;
                            this.rankedGatewaysCacheTimestamp = Date.now();
                            // Mirror to the shared cache fields + localStorage so Step B
                            // and any other readers stay in sync.
                            this.rankedGatewaysCache = fresh;
                            this.persistRankedGateways(fresh, this.rankedGatewaysCacheTimestamp);
                        }
                        return fresh;
                    } catch (err) {
                        // Helius failed (rate limit / outage). Serve stale if we have
                        // it — do NOT return [] and let callers re-hammer on the next resolve.
                        this.logger.warn('Ranked gateway fetch failed, serving stale list', { error: err });
                        if (cache && cache.length > 0) return cache;
                        throw err;
                    } finally {
                        inflight = null;
                    }
                })();

                return inflight;
            },
        };
    }

    /**
     * Resolve an Arweave URL to a gateway URL using the active gateway, with no network checks.
     *
     * This is the fast path — it returns instantly by reusing the current active gateway
     * (or arweave.net if none is set). Use this for the hot path where latency matters.
     * When real fetches fail, call {@link reportGatewayFailure} to trigger gateway rotation.
     *
     * @param url - The URL to resolve
     * @returns A gateway URL constructed from the active gateway, or the original URL if not Arweave
     */
    resolveUrlSimple(url: string): string {
        if (!isArweaveUrl(url)) return url;
        const parsed = parseArweaveUrl(url);
        if (!parsed) return url;
        const gateway = this.activeGateway ?? this.gateways[0];
        this.logger.debug('[gateway] resolveUrlSimple', {
            txId: parsed.txId,
            gateway: gateway.host,
            pathSuffix: parsed.pathSuffix || undefined,
        });
        return constructGatewayUrl(parsed.txId, gateway, parsed.pathSuffix);
    }

    /**
     * Set a preferred gateway by host name.
     *
     * If the host is in the known gateways list, it becomes the active gateway
     * and is persisted to localStorage. Returns true on success.
     *
     * @param host - Gateway hostname (e.g. 'ardrive.net')
     * @returns True if the gateway was found and set, false otherwise
     */
    setPreferredGateway(host: string): boolean {
        const gateway = this.gateways.find(g => g.host === host);
        if (!gateway) {
            this.logger.warn('Cannot set preferred gateway — not in gateway list', {
                host,
                available: this.gateways.map(g => g.host),
            });
            return false;
        }
        this.activeGateway = gateway;
        this.lastFetchTiming = 0;
        this.consecutiveSlowResponses = 0;
        this.persistGateway(gateway);
        this.logger.info('Preferred gateway set', { host });
        return true;
    }

    /**
     * Clear the preferred/active gateway.
     *
     * Removes the active gateway, clears the persisted gateway from localStorage,
     * and clears the cache. The next resolveUrl() call will re-discover the best gateway.
     */
    clearPreferredGateway(): void {
        this.activeGateway = null;
        this.lastFetchTiming = 0;
        this.consecutiveSlowResponses = 0;
        this.clearPersistedGateway();
        this.cache.clear();
        this.logger.info('Preferred gateway cleared, will re-discover on next resolve');
    }

    /**
     * Get a diagnostic snapshot of the gateway manager's current state.
     *
     * Useful for debugging and console inspection.
     *
     * @returns Current gateway manager diagnostics
     */
    getDiagnostics(): GatewayDiagnostics {
        const healthSummary = this.gateways.map(g => {
            const records = this.healthData.get(g.host) ?? [];
            const checks = records.length;
            const avgMs = checks > 0 ? Math.round(records.reduce((s, r) => s + r.responseTime, 0) / checks) : 0;
            const successRate = checks > 0 ? records.filter(r => r.success).length / checks : 1;
            return { host: g.host, avgMs, successRate: Math.round(successRate * 100) / 100, checks };
        });

        return {
            activeGateway: this.activeGateway?.host ?? null,
            activeGatewayAge: null, // not tracked currently — could add timestamp later
            availableGateways: this.gateways.map(g => g.host),
            lastFetchTiming: this.lastFetchTiming,
            consecutiveSlowResponses: this.consecutiveSlowResponses,
            healthSummary,
            pathManifestFindings: [...this.pathManifestFindings],
            extraDataFindings: [...this.extraDataFindings],
        };
    }

    /**
     * Findings from fail-only path-manifest verification, newest first.
     *
     * Populated only when resolveUrl runs with `pathManifestVerification: true`
     * and a manifest+path URL fails on arweave.net.
     */
    getPathManifestFindings(): PathManifestFinding[] {
        return [...this.pathManifestFindings];
    }

    /**
     * Fail-only diagnostic fired when arweave.net fails a manifest+path URL.
     *
     * Fetches the raw path manifest (`arweave.net/raw/{txId}`), maps the
     * requested path to its original per-file txId, and HEAD-checks whether
     * arweave.net serves that txId directly. A working original txId isolates
     * the failure to arweave.net's path-manifest handling; a failing one
     * points at the upload or the data. Fire-and-forget — the resolution
     * chain never waits on this, and it runs at most once per manifest+path.
     */
    private maybeVerifyPathManifest(txId: string, pathSuffix: string, host: string, correlationId: string, options?: ResolveUrlOptions): void {
        if (!options?.pathManifestVerification) return;
        if (host !== 'arweave.net' || !pathSuffix) return;

        const dedupKey = `${txId}${pathSuffix}`;
        if (this.pathManifestChecked.has(dedupKey)) return;
        this.pathManifestChecked.add(dedupKey);

        const path = pathSuffix.replace(/^\//, '');
        let decodedPath: string | null = null;
        try {
            decodedPath = decodeURIComponent(path);
        } catch {
            decodedPath = path;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.timeout * 2);

        void (async () => {
            const finding: PathManifestFinding = {
                manifestTxId: txId,
                path: decodedPath ?? path,
                rawManifestFound: null,
                originalTxId: null,
                originalTxWorked: null,
                originalTxStatus: null,
                checkedAt: Date.now(),
                correlationId,
            };
            try {
                const manifestRes = await fetch(`https://arweave.net/raw/${txId}`, { signal: controller.signal });
                if (!manifestRes.ok) {
                    finding.rawManifestFound = false;
                    return;
                }
                const manifest = await manifestRes.json() as { manifest?: string; paths?: Record<string, { id?: string }> };
                if (manifest?.manifest !== 'arweave/paths' || !manifest.paths) {
                    finding.rawManifestFound = false;
                    return;
                }
                finding.rawManifestFound = true;

                // Manifest keys are exact and unescaped; percent-encoded URL
                // paths decode to them, so try the decoded form then the raw one.
                const entry = manifest.paths[decodedPath ?? path] ?? manifest.paths[path];
                if (!entry?.id) return;
                finding.originalTxId = entry.id;

                const txRes = await fetch(`https://arweave.net/${entry.id}`, { method: 'HEAD', signal: controller.signal });
                finding.originalTxStatus = txRes.status;
                finding.originalTxWorked = txRes.ok;
            } catch {
                // Probe error (network/CORS/abort) leaves the fields null —
                // "unknown", not "failed".
            } finally {
                clearTimeout(timeout);
                this.pathManifestFindings.unshift(finding);
                if (this.pathManifestFindings.length > this.MAX_PATH_MANIFEST_FINDINGS) {
                    this.pathManifestFindings.length = this.MAX_PATH_MANIFEST_FINDINGS;
                }
                const reason = finding.rawManifestFound !== true
                    ? 'manifest-unreachable'
                    : finding.originalTxWorked === true
                        ? 'manifest-path-issue'
                        : finding.originalTxWorked === false
                            ? 'original-tx-unavailable'
                            : 'inconclusive';
                this.emitStatus('gateway.path-manifest-check', 'probe',
                    `[gateway] Path-manifest check ${finding.manifestTxId}${pathSuffix}: manifest=${finding.rawManifestFound} originalTx=${finding.originalTxWorked}`,
                    {
                        txId: finding.manifestTxId,
                        gateway: 'arweave.net',
                        correlationId,
                        reason,
                    },
                    LogLevel.INFO, finding);
            }
        })();
    }

    /**
     * Findings from AO extra-data detections, newest first. Populated only
     * when fetchArweaveVerified confirmed a wrapped copy.
     */
    getExtraDataFindings(): AoExtraDataFinding[] {
        return [...this.extraDataFindings];
    }

    /** Current gateway priority order — the recovery chain's mirror slot source. */
    private rankedGatewayHosts(): string[] {
        return this.gateways.map(g => g.host);
    }

    /** Fetch with the manager's timeout budget; network errors surface as rejects. */
    private fetchWithTimeout(url: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<Response> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });
        return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
    }

    /**
     * Corruption-aware fetch for the arweave.net AO multipart-envelope bug.
     *
     * Grabs the file's actual bytes through the normal resolution chain and
     * hands them to the caller's validator — the happy path is one resolve +
     * one fetch, nothing else. Only when validation fails does the sniff run,
     * on bytes already in hand. A confirmed wrap marks the sticky verdict
     * (session memory — see arweaveExtraData), records a finding, emits one
     * `gateway.ao-extra-data` event, and walks the /raw/-first recovery chain
     * (max 2 hosts: the failed host's raw, then arweave.net plain + raw, or a
     * mirror plain URL when the failed host was arweave.net). A fresh verdict
     * skips diagnosis entirely and starts at raw; forgiveness is the TTL plus
     * a clean plain-URL validation clearing the verdict on the spot.
     *
     * Not this method's bugs: 404/410 (missing) and 5xx/network (unhealthy)
     * are plain failures handed back — no sniff, no recovery, no health
     * reporting. Validation failures on non-wrapped bytes are genuine bad
     * content; every candidate serves identical bytes, so the walk stops.
     */
    async fetchArweaveVerified(url: string, options: FetchArweaveVerifiedOptions): Promise<VerifiedFetchResult> {
        const signal = options.signal;
        const timeoutMs = options.timeoutMs ?? this.timeout;
        const parsed = parseArweaveUrl(url);

        // Walk entries extend candidates with a null via for the plain
        // starting URL — succeeding there means nothing was recovered.
        type FetchEntry = ExtraDataCandidate | { kind: 'plain'; host: string; url: string; via: null };
        const queue: FetchEntry[] = [];
        const enqueue = (candidate: FetchEntry): void => {
            if (!queue.some(c => c.url === candidate.url)) queue.push(candidate);
        };

        // Sticky fast path: a fresh verdict means this tx already diagnosed
        // wrapped — skip diagnosis and start at its raw, recovery chain behind it.
        // Normal path: the resolved plain URL is the first entry, recovery
        // candidates behind it.
        const verdict = parsed ? getFreshExtraData(parsed.txId) : null;
        let primaryUrl = url;
        if (verdict) {
            enqueue({ kind: 'raw', host: verdict.host, url: `https://${verdict.host}/raw/${parsed!.txId}`, via: 'raw-same-host' });
        } else {
            primaryUrl = await this.resolveUrl(url, { signal });
            let primaryHost = 'arweave.net';
            try {
                const parsedPrimary = new URL(primaryUrl);
                if (parsedPrimary.protocol === 'http:' || parsedPrimary.protocol === 'https:') {
                    primaryHost = parsedPrimary.host.replace(/^www\./, '');
                }
            } catch {
                // keep the canonical default
            }
            enqueue({ kind: 'plain', host: primaryHost, url: primaryUrl, via: null });
        }
        if (parsed) {
            for (const candidate of getExtraDataCandidates(url, this.rankedGatewayHosts())) enqueue(candidate);
        }

        let finding: AoExtraDataFinding | null = null;
        let lastFailure: string | null = null;
        const finalize = (entry: FetchEntry | null): void => {
            if (!finding) return;
            if (entry) {
                finding.recoveredVia = entry.via;
                finding.recoveredUrl = entry.url;
            }
            this.extraDataFindings.unshift(finding);
            if (this.extraDataFindings.length > this.MAX_EXTRA_DATA_FINDINGS) {
                this.extraDataFindings.length = this.MAX_EXTRA_DATA_FINDINGS;
            }
            this.emitStatus('gateway.ao-extra-data', 'probe',
                `[gateway] AO extra-data on ${finding.host}/${finding.txId}: ${finding.recoveredVia ? `recovered via ${finding.recoveredVia}` : 'recovery exhausted'}`,
                {
                    txId: finding.txId,
                    gateway: finding.host,
                    correlationId: finding.correlationId,
                    reason: finding.recoveredVia ? 'extra-data' : 'extra-data-unresolved',
                },
                LogLevel.WARN, finding);
        };

        // Index walk over a mutable list: when the candidates exhaust on a
        // confirmed wrap, the full-chain last resort appends one more entry
        // and the walk continues to it.
        let walkIndex = 0;
        let fullChainAttempted = false;
        for (;;) {
            if (walkIndex >= queue.length) {
                if (!finding || fullChainAttempted) break;
                // Every early candidate failed on a confirmed wrap.
                // reportGatewayFailure is the full reset: it clears the active
                // gateway, the per-tx cache, and the persisted gateway — any of
                // which would otherwise hand back the broken host — then
                // re-resolves Wayfinder → ranked fallbacks with that host
                // excluded. Full gateway coverage for the rare² case where raw
                // and the ranked mirror are both down.
                fullChainAttempted = true;
                const lastResortUrl = await this.reportGatewayFailure(url, { signal, reason: 'load-error', excludeHost: finding.host });
                if (!queue.some(c => c.url === lastResortUrl)) {
                    let host = 'arweave.net';
                    try {
                        const parsedLast = new URL(lastResortUrl);
                        if (parsedLast.protocol === 'http:' || parsedLast.protocol === 'https:') {
                            host = parsedLast.host.replace(/^www\./, '');
                        }
                    } catch { /* keep canonical default */ }
                    queue.push({ kind: 'plain', host, url: lastResortUrl, via: 'mirror' });
                }
                if (walkIndex >= queue.length) break; // resolution gave nothing new
            }
            const entry = queue[walkIndex++];
            let response: Response;
            try {
                response = await this.fetchWithTimeout(entry.url, signal, timeoutMs);
            } catch {
                lastFailure = 'fetch-error';
                continue; // network/abort — availability, next candidate
            }
            if (!response.ok) {
                lastFailure = `HTTP ${response.status}`; // missing/unhealthy are other bugs' domain
                continue;
            }

            let bytes: Uint8Array;
            try {
                bytes = new Uint8Array(await response.arrayBuffer());
            } catch {
                lastFailure = 'body-read-error';
                continue;
            }

            let outcome: VerifiedFetchValidation;
            try {
                outcome = await options.validate(bytes);
            } catch (error) {
                outcome = { ok: false, reason: error instanceof Error ? error.message : String(error) };
            }

            if (outcome.ok) {
                // Forgiveness in its explicit form: a plain URL validated clean
                // on the blamed host (or with no fresh verdict — the TTL-expired
                // re-probe), so stop steering this tx to raw. A clean mirror
                // says nothing about the blamed host's plain URL, so a fresh
                // verdict survives a mirror success. Read the verdict fresh —
                // this walk itself may have marked it mid-flight.
                const currentVerdict = parsed ? getFreshExtraData(parsed.txId) : null;
                if (entry.kind === 'plain' && parsed && (!currentVerdict || entry.host === currentVerdict.host)) {
                    clearExtraData(parsed.txId);
                }
                finalize(entry);
                return { ok: true, bytes, url: entry.url, recoveredVia: entry.via, finding, reason: null };
            }

            const sniff = isMultipartEnvelope(bytes);
            if (!sniff) {
                // Pre-detection: genuine bad content — no candidate can serve
                // different bytes. Post-detection: this tx is already known
                // wrapped, so candidate failures are transport anomalies (the
                // raw endpoint itself can redirect to HTML) — keep walking.
                if (!finding) {
                    return { ok: false, bytes, url: entry.url, recoveredVia: null, finding: null, reason: outcome.reason };
                }
                continue;
            }

            // Confirmed wrap — record once, keep walking the recovery chain.
            if (!finding && parsed) {
                finding = {
                    txId: parsed.txId,
                    host: entry.host,
                    url: entry.url,
                    boundary: sniff.boundary,
                    sniffedContentType: extractEnvelopeContentType(bytes),
                    validatedAs: outcome.label ?? null,
                    recoveredVia: null,
                    recoveredUrl: null,
                    detectedAt: Date.now(),
                };
                markExtraData(parsed.txId, entry.host);
                // The gateway that served the wrap must not stay cached as the
                // tx's working gateway — drop it so later resolves re-probe.
                this.invalidateCacheForUrl(entry.url);
            }
        }

        finalize(null);
        return {
            ok: false,
            bytes: null,
            url: queue[0]?.url ?? url,
            recoveredVia: null,
            finding,
            reason: finding ? 'recovery-exhausted' : (lastFailure ?? 'validation-failed'),
        };
    }

    /**
     * Resolve an Arweave URL to a working gateway URL.
     *
     * Strategy: try static gateways first with real fetch checks (not HEAD),
     * fall back to Wayfinder only if all static gateways fail.
     *
     * @param url - The URL to resolve
     * @param options - Optional resolve options (signal, bypassArweaveNet, bypassWayfinder)
     * @returns A working URL (or original URL if all gateways fail or signal is aborted)
     */
    async resolveUrl(url: string, options?: ResolveUrlOptions): Promise<string> {
        const signal = options?.signal;

        // If already aborted, return original URL immediately
        if (signal?.aborted) {
            this.logger.debug('resolveUrl called with already-aborted signal, returning original URL');
            return url;
        }

        // Not an Arweave URL, return as-is
        if (!isArweaveUrl(url)) {
            return url;
        }

        // Parse the URL to get txId and pathSuffix
        const parsed = parseArweaveUrl(url);
        if (!parsed) {
            this.logger.warn('Failed to parse Arweave URL, returning original', { url });
            return url;
        }

        const { txId, pathSuffix } = parsed;

        // Check per-txId cache first
        const cachedGateway = this.getCachedGateway(txId);
        if (cachedGateway) {
            this.hitCount++;
            const workingUrl = constructGatewayUrl(txId, cachedGateway, pathSuffix);
            this.logger.status({
                kind: 'gateway.cache-hit',
                phase: 'chain',
                txId,
                gateway: cachedGateway.host,
                gatewayUrl: workingUrl,
                result: 'verified',
            }, 'Cache hit for txId', { txId, gateway: cachedGateway.host, pathSuffix }, LogLevel.DEBUG);
            return workingUrl;
        }

        // Capture before any narrowing clears it
        const activeGatewayHost = this.activeGateway?.host ?? 'none';

        // Proactive rotation: if active gateway is degrading, force a new selection
        if (this.consecutiveSlowResponses >= this.maxSlowResponses) {
            this.logger.status({
                kind: 'gateway.rotation',
                phase: 'rotation',
                gateway: activeGatewayHost,
                reason: 'slow-responses',
            }, 'Proactive gateway rotation triggered', {
                slowCount: this.consecutiveSlowResponses,
                threshold: this.maxSlowResponses,
                previousGateway: activeGatewayHost,
            }, LogLevel.WARN);
            this.activeGateway = null;
            this.consecutiveSlowResponses = 0;
            this.clearPersistedGateway();
            this.cache.clear();
        }

        // Deduplicate: if a resolve is already in-flight for this txId, reuse it
        // But cancel the old one first if a new external signal is provided
        const inflight = this.inflightResolves.get(txId);
        if (inflight) {
            // Reuse the in-flight resolve — don't cancel it.
            // Cancelling a working resolve just because a second caller
            // asked for the same txId causes false failures.
            this.logger.status({
                kind: 'gateway.inflight-reuse',
                phase: 'chain',
                txId,
            }, 'Reusing in-flight resolve for txId', { txId }, LogLevel.DEBUG);
            return inflight;
        }

        // Create a chain-level AbortController so the entire resolution chain
        // can be cancelled if a newer resolve supersedes this one
        const chainController = new AbortController();
        if (signal) {
            // If external signal aborts, also abort the chain
            signal.addEventListener('abort', () => chainController.abort(), { once: true });
        }

        const resolvePromise = this.resolveGatewayChain(url, txId, pathSuffix, chainController.signal, options)
            .finally(() => {
                this.inflightResolves.delete(txId);
                this.inflightControllers.delete(txId);
            });

        this.inflightResolves.set(txId, resolvePromise);
        this.inflightControllers.set(txId, chainController);
        return resolvePromise;
    }

    /**
     * The actual gateway fallback chain. Extracted from resolveUrl() for
     * request deduplication — concurrent callers for the same txId share
     * one instance of this chain.
     */
    private async resolveGatewayChain(url: string, txId: string, pathSuffix: string, signal?: AbortSignal, options?: ResolveUrlOptions): Promise<string> {
        const chainStart = Date.now();
        const bypassArweaveNet = options?.bypassArweaveNet ?? false;
        const correlationId = this.nextCorrelationId(txId);
        let excludeHost: string | null = null;

        this.emitStatus('gateway.chain.start', 'chain', `[gateway] Resolving ${txId}${pathSuffix}`, {
            txId,
            correlationId,
            stepTotal: 5,
            totalElapsedMs: 0,
        }, LogLevel.DEBUG);
        // Track a 'maybe' result as a last-resort fallback. The chain
        // prefers 'verified' results and continues walking past 'maybe's
        // to find one — but if no gateway verifies, returning the best
        // 'maybe' is better than returning the original URL unchanged.
        // Without this, manifest-path URLs where Step 0's host responded
        // via no-cors (status hidden) would short-circuit the chain and
        // never try ardrive.net / g8way / Wayfinder.
        let maybeFallback: string | null = null;

        // Step 0: Try the gateway already in the URL itself — if it's an HTTPS Arweave URL,
        // the gateway in the URL might just work. No sense skipping it.
        //
        // EXCEPTION: legacy redirecting hosts (see LEGACY_REDIRECT_HOSTS, e.g. gateway.irys.xyz).
        // These are read-layer fronts that 301/302 to an arbitrary backing gateway, which may be
        // dead or rate-limited. Probing them (or following their redirect) would hand back an
        // unverified URL and defeat the working-gateway chain. So we skip the probe entirely —
        // the txId has already been parsed upstream — and let Steps 1-4 resolve it through real,
        // verified gateways, exactly as if the URL had been `ar://{txId}`.
        if (url.startsWith('https://') || url.startsWith('http://')) {
            try {
                const parsed = new URL(url);
                const normalizedHost = normalizeGatewayHost(parsed.host);
                if (isLegacyRedirectHost(normalizedHost)) {
                    this.logger.info('[gateway] Step 0 (original): skipping legacy redirect host, re-resolving via chain', { host: parsed.host });
                    excludeHost = normalizedHost;
                } else {
                    const originalGateway: GatewayConfig = {
                        host: normalizedHost, // includes port if present; strips www. for known gateways
                        protocol: parsed.protocol.replace(':', '') as 'http' | 'https',
                        priority: 0,
                    };
                    const stepStart = Date.now();
                    const result = await this.checkAndSetGateway(url, txId, pathSuffix, originalGateway, signal, { correlationId, phase: 'chain', step: 0, stepTotal: 5, chainStart });
                    const stepMs = Date.now() - stepStart;
                    const totalMs = Date.now() - chainStart;
                    if (result) {
                        this.emitStatus('gateway.chain.step', 'chain', `[gateway] Step 0 (original): ${result.kind}`, {
                            step: 0, stepTotal: 5, gateway: originalGateway.host, txId, correlationId,
                            elapsedMs: stepMs, totalElapsedMs: totalMs, result: result.kind,
                        });
                        if (result.kind === 'verified') return result.url;
                        maybeFallback ??= result.url;
                    } else {
                        this.emitStatus('gateway.chain.step', 'chain', '[gateway] Step 0 (original): failed', {
                            step: 0, stepTotal: 5, gateway: originalGateway.host, txId, correlationId,
                            elapsedMs: stepMs, totalElapsedMs: totalMs, result: 'failed',
                        });
                        this.maybeVerifyPathManifest(txId, pathSuffix, originalGateway.host, correlationId, options);
                    }
                    excludeHost = originalGateway.host;
                }
            } catch {
                // URL parsing failed — skip this step
            }
        }

        // Step 1: Try persisted gateway first (user's known-working gateway from previous session)
        if (this.activeGateway && this.activeGateway.host !== excludeHost) {
            const persistedHost = this.activeGateway.host;
            const stepStart = Date.now();
            const result = await this.checkAndSetGateway(url, txId, pathSuffix, this.activeGateway, signal, { correlationId, phase: 'chain', step: 1, stepTotal: 5, chainStart });
            const stepMs = Date.now() - stepStart;
            const totalMs = Date.now() - chainStart;
            if (result) {
                this.emitStatus('gateway.chain.step', 'chain', `[gateway] Step 1 (persisted): ${result.kind}`, {
                    step: 1, stepTotal: 5, gateway: persistedHost, txId, correlationId,
                    elapsedMs: stepMs, totalElapsedMs: totalMs, result: result.kind,
                });
                if (result.kind === 'verified') return result.url;
                maybeFallback ??= result.url;
            } else {
                this.emitStatus('gateway.chain.step', 'chain', '[gateway] Step 1 (persisted): failed, clearing', {
                    step: 1, stepTotal: 5, gateway: persistedHost, txId, correlationId,
                    elapsedMs: stepMs, totalElapsedMs: totalMs, result: 'failed',
                });
                this.maybeVerifyPathManifest(txId, pathSuffix, persistedHost, correlationId, options);
                this.activeGateway = null;
                this.clearPersistedGateway();
                // Same contract as a Step 0 failure: the host was tried and is
                // dead. Without this, a persisted arweave.net gets re-probed at
                // Step 2 — two back-to-back 10s timeouts for the same host.
                excludeHost = persistedHost;
            }
        }

        // Step 2: Try arweave.net (the official gateway — reliable fallback)
        // When bypassArweaveNet is true, skip arweave.net in the chain entirely.
        // Also skip if it was already tried and failed in Step 0.
        if (!bypassArweaveNet && excludeHost !== 'arweave.net') {
            const arweaveNet = this.gateways.find(g => g.host === 'arweave.net');
            if (arweaveNet) {
                const stepStart = Date.now();
                const result = await this.checkAndSetGateway(url, txId, pathSuffix, arweaveNet, signal, { correlationId, phase: 'chain', step: 2, stepTotal: 5, chainStart });
                const stepMs = Date.now() - stepStart;
                const totalMs = Date.now() - chainStart;
                if (result) {
                    this.emitStatus('gateway.chain.step', 'chain', `[gateway] Step 2 (arweave.net): ${result.kind}`, {
                        step: 2, stepTotal: 5, gateway: arweaveNet.host, txId, correlationId,
                        elapsedMs: stepMs, totalElapsedMs: totalMs, result: result.kind,
                    });
                    if (result.kind === 'verified') return result.url;
                    maybeFallback ??= result.url;
                } else {
                    this.emitStatus('gateway.chain.step', 'chain', '[gateway] Step 2 (arweave.net): failed', {
                        step: 2, stepTotal: 5, gateway: arweaveNet.host, txId, correlationId,
                        elapsedMs: stepMs, totalElapsedMs: totalMs, result: 'failed',
                    });
                    this.maybeVerifyPathManifest(txId, pathSuffix, arweaveNet.host, correlationId, options);
                }
            }
        }

        // Step 3: Try remaining static fallback gateways in parallel (exclude any already-tried host)
        const stepStart = Date.now();
        const fallbackResult = await this.tryFallbackGateways(url, txId, pathSuffix, signal, excludeHost, { correlationId, phase: 'fallback', step: 3, stepTotal: 5, chainStart });
        const stepMs = Date.now() - stepStart;
        const totalMs = Date.now() - chainStart;
        if (fallbackResult) {
            this.emitStatus('gateway.chain.step', 'fallback', `[gateway] Step 3 (fallbacks): ${fallbackResult.kind}`, {
                step: 3, stepTotal: 5, txId, correlationId,
                elapsedMs: stepMs, totalElapsedMs: totalMs, result: fallbackResult.kind,
            });
            if (fallbackResult.kind === 'verified') return fallbackResult.url;
            maybeFallback ??= fallbackResult.url;
        } else {
            this.emitStatus('gateway.chain.step', 'fallback', '[gateway] Step 3 (fallbacks): failed', {
                step: 3, stepTotal: 5, txId, correlationId,
                elapsedMs: stepMs, totalElapsedMs: totalMs, result: 'failed',
            });
        }

        // Step 4: Try Wayfinder as last resort (wider pool, but slower).
        // Default for `bypassWayfinder` depends on whether a custom Solana RPC was provided:
        //   - Custom RPC provided → default is `false` (Wayfinder runs unless explicitly bypassed)
        //   - No custom RPC (using the rate-limited public default) → default is `true`
        //     (Wayfinder is skipped unless caller explicitly passes `bypassWayfinder: false`)
        // This avoids silently degrading resolution when the default RPC hits rate limits.
        const defaultBypassWayfinder = !this.hasCustomSolanaRpc;
        const bypassWayfinder = options?.bypassWayfinder ?? defaultBypassWayfinder;
        if (this.wayfinder && !bypassWayfinder) {
            const stepStart = Date.now();
            this.emitStatus('gateway.chain.step', 'wayfinder', '[gateway] Step 4 (wayfinder): trying', {
                step: 4, stepTotal: 5, txId, correlationId,
            });
            const wayfinderResult = await this.tryWayfinder(txId, pathSuffix, signal, excludeHost, { correlationId, phase: 'wayfinder', step: 4, stepTotal: 5, chainStart });
            const stepMs = Date.now() - stepStart;
            const totalMs = Date.now() - chainStart;
            if (wayfinderResult) {
                this.emitStatus('gateway.chain.step', 'wayfinder', `[gateway] Step 4 (wayfinder): ${wayfinderResult.kind}`, {
                    step: 4, stepTotal: 5, txId, correlationId,
                    elapsedMs: stepMs, totalElapsedMs: totalMs, result: wayfinderResult.kind,
                });
                if (wayfinderResult.kind === 'verified') return wayfinderResult.url;
                maybeFallback ??= wayfinderResult.url;
            } else {
                this.emitStatus('gateway.chain.step', 'wayfinder', '[gateway] Step 4 (wayfinder): failed', {
                    step: 4, stepTotal: 5, txId, correlationId,
                    elapsedMs: stepMs, totalElapsedMs: totalMs, result: 'failed',
                });
            }
        }

        // Everything failed — return the best 'maybe' we collected (if any)
        // before falling back to the original URL. A 'maybe' is a gateway
        // that responded via no-cors (status hidden) — better than nothing,
        // and the consumer's actual content fetch will catch any 404s.
        if (maybeFallback) {
            this.emitStatus('gateway.chain.exhausted', 'chain', 'No gateway verified, returning best maybe-result', {
                txId, correlationId, gatewayUrl: maybeFallback, result: 'maybe', totalElapsedMs: Date.now() - chainStart,
            }, LogLevel.WARN);
            return maybeFallback;
        }
        this.emitStatus('gateway.chain.exhausted', 'chain', 'All gateways (arweave.net + Wayfinder + fallbacks) failed, returning original URL', {
            txId, correlationId, gatewayUrl: url, result: 'failed', totalElapsedMs: Date.now() - chainStart,
        }, LogLevel.WARN);
        return url;
    }

    /**
     * Report that the active gateway failed a real fetch.
     *
     * Call this when the URL returned by resolveUrl() actually fails to load
     * (e.g. fetch() returns a 4xx/5xx or throws). This clears the active gateway
     * and finds a new one, persisting the result to localStorage.
     *
     * When reason is 'user-cancel-fast', the active gateway is preserved since
     * the user intentionally cancelled and the gateway is likely fine.
     *
     * @param url - The URL that failed
     * @param options - Optional signal for cancellation and reason to distinguish failure types
     * @returns A new working URL (or original if all gateways fail or user cancelled quickly)
     */
    async reportGatewayFailure(
        url: string,
        options?: { signal?: AbortSignal; reason?: 'load-error' | 'user-cancel-slow' | 'user-cancel-fast'; excludeHost?: string },
    ): Promise<string> {
        const { signal, reason, excludeHost } = options ?? {};

        // If already aborted, return original URL immediately
        if (signal?.aborted) {
            this.logger.debug('reportGatewayFailure called with already-aborted signal, returning original URL');
            return url;
        }

        // User cancelled quickly — gateway is probably fine, just return original URL
        if (reason === 'user-cancel-fast') {
            this.logger.debug('User cancelled quickly, keeping current gateway');
            return url;
        }

        const parsed = parseArweaveUrl(url);
        if (!parsed) return url;
        const { txId, pathSuffix } = parsed;

        const correlationId = this.nextCorrelationId(txId);
        const failureStart = Date.now();
        this.logger.status({
            kind: 'gateway.failure-retry',
            phase: 'failure',
            txId,
            correlationId,
            gateway: this.activeGateway?.host,
            reason: reason ?? 'load-error',
        }, 'Gateway failure reported, finding new gateway', {
            failedHost: this.activeGateway?.host,
            txId,
            reason: reason ?? 'load-error',
        }, LogLevel.WARN);

        // Capture failed host before clearing active gateway
        const failedHost = this.activeGateway?.host ?? excludeHost;

        this.activeGateway = null;
        this.cache.delete(txId);
        this.clearPersistedGateway();

        // Retry with same order: arweave.net → Wayfinder → fallbacks.
        // Each helper now returns {kind, url} | null — extract .url.
        const failureMeta: GatewayProbeMeta = { correlationId, phase: 'failure', chainStart: failureStart };
        const arweaveNet = this.gateways.find(g => g.host === 'arweave.net' && g.host !== failedHost);
        if (arweaveNet) {
            const result = await this.checkAndSetGateway(url, txId, pathSuffix, arweaveNet, signal, failureMeta);
            if (result) return result.url;
        }

        if (this.wayfinder) {
            const wayfinderResult = await this.tryWayfinder(txId, pathSuffix, signal, null, failureMeta);
            if (wayfinderResult) return wayfinderResult.url;
        }

        // Temporarily exclude the failed gateway from fallbacks
        const origGateways = this.gateways;
        if (failedHost) {
            this.gateways = this.gateways.filter(g => g.host !== failedHost);
        }
        const fallbackResult = await this.tryFallbackGateways(url, txId, pathSuffix, signal, null, failureMeta);
        this.gateways = origGateways;
        if (fallbackResult) return fallbackResult.url;

        // Close the failure walk — every correlationId must end in a terminal
        // (resolved or exhausted) or correlation-scoped consumers stay open forever.
        this.emitStatus('gateway.chain.exhausted', 'failure', 'Gateway failure retry exhausted, returning original URL', {
            txId, correlationId, gatewayUrl: url, result: 'failed', totalElapsedMs: Date.now() - failureStart,
        }, LogLevel.WARN);
        return url;
    }

    /**
     * Report that a fetch succeeded with timing data.
     *
     * Callers invoke this after a successful fetch to feed timing data back to the manager.
     * If the fetch was fast, the consecutive slow counter resets. If slow, it increments
     * and may trigger proactive gateway rotation on the next resolveUrl() call.
     *
     * @param timingMs - The time the fetch took in milliseconds
     */
    reportFetchSuccess(timingMs: number): void {
        this.lastFetchTiming = timingMs;

        if (timingMs >= this.slowResponseThreshold) {
            this.consecutiveSlowResponses++;
            this.logger.warn('Slow fetch response recorded', {
                timingMs,
                threshold: this.slowResponseThreshold,
                consecutiveSlow: this.consecutiveSlowResponses,
                maxAllowed: this.maxSlowResponses,
                gateway: this.activeGateway?.host ?? 'none',
            });
        } else {
            if (this.consecutiveSlowResponses > 0) {
                this.logger.info('Fetch timing recovered, resetting slow counter', {
                    timingMs,
                    previousSlowCount: this.consecutiveSlowResponses,
                });
            }
            this.consecutiveSlowResponses = 0;
        }
    }

    /**
     * Check a single gateway and set it as active if it works.
     *
     * Returns one of:
     *   - `{ kind: 'verified', url }`  — HEAD returned 2xx/3xx, gateway is confirmed working
     *   - `{ kind: 'maybe', url }`     — HEAD failed (likely CORS), no-cors GET didn't throw.
     *                                   Server responded but we can't verify status. Caller
     *                                   should keep looking for a 'verified' result and use
     *                                   'maybe' only as a last resort.
     *   - `null`                       — gateway definitively failed
     *
     * Previously this returned `string | null` for both 'verified' and 'maybe', which forced
     * `resolveGatewayChain` to bail on the first 'maybe' — even when other gateways might
     * have a verified 2xx response. For manifest-path Arweave URLs (where the txid root
     * serves a manifest and individual paths may 404), this meant the chain stopped at the
     * first gateway that responded at all (even with 404s hidden behind no-cors opacity)
     * and never tried alternates. Surfacing the distinction lets the chain prefer verified
     * results and use 'maybe' only as a fallback.
     */
    private async checkAndSetGateway(
        url: string,
        txId: string,
        pathSuffix: string,
        gateway: GatewayConfig,
        signal?: AbortSignal,
        meta?: GatewayProbeMeta,
    ): Promise<{ kind: 'verified' | 'maybe'; url: string } | null> {
        if (signal?.aborted) return null;

        const result = await this.checkGateway(txId, gateway, pathSuffix, signal, meta);
        if (result === true) {
            this.setActiveGateway(gateway, txId);
            const workingUrl = constructGatewayUrl(txId, gateway, pathSuffix);
            // Single terminal resolved event per walk — step and probe events
            // lead up to this, so sinks get one success instead of several.
            this.emitStatus('gateway.chain.resolved', meta?.phase ?? 'chain', 'Gateway resolved', {
                txId,
                correlationId: meta?.correlationId,
                gateway: gateway.host,
                gatewayUrl: workingUrl,
                step: meta?.step,
                stepTotal: meta?.stepTotal,
                result: 'verified',
                totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
            });
            return { kind: 'verified', url: workingUrl };
        }
        if (result === 'maybe') {
            // no-cors says server responded but we can't confirm — return URL without caching
            const workingUrl = constructGatewayUrl(txId, gateway, pathSuffix);
            this.emitStatus('gateway.chain.step', meta?.phase ?? 'chain', 'Gateway maybe resolved (no-cors)', {
                txId,
                correlationId: meta?.correlationId,
                gateway: gateway.host,
                gatewayUrl: workingUrl,
                step: meta?.step,
                stepTotal: meta?.stepTotal,
                result: 'maybe',
            }, LogLevel.DEBUG);
            return { kind: 'maybe', url: workingUrl };
        }

        return null;
    }

    /**
     * Try remaining fallback gateways (everything except arweave.net) in parallel.
     * Returns the URL of the first gateway that responds, or null if all fail.
     */
    private async tryFallbackGateways(
        url: string,
        txId: string,
        pathSuffix: string,
        signal?: AbortSignal,
        excludeHost?: string | null,
        meta?: GatewayProbeMeta,
    ): Promise<{ kind: 'verified' | 'maybe'; url: string } | null> {
        this.missCount++;

        const HEALTHY_FAILURE_THRESHOLD = 0.70;
        const MIN_CHECKS_FOR_FILTER = 3;

        const fallbackGateways = this.gateways.filter(g => g.host !== 'arweave.net' && g.host !== excludeHost);
        const healthyGateways = fallbackGateways.filter(gateway => {
            const { rate, totalChecks } = this.getFailureRate(gateway.host);
            if (totalChecks >= MIN_CHECKS_FOR_FILTER && rate > HEALTHY_FAILURE_THRESHOLD) return false;
            return true;
        });

        // Try healthy gateways first; if they all fail but some were excluded by health
        // filtering, retry with the full set — a previously "unhealthy" gateway may have recovered.
        const gatewaysToTry = healthyGateways.length > 0 ? healthyGateways : fallbackGateways;

        if (signal?.aborted) return null;
        if (gatewaysToTry.length === 0) return null;

        const correlationId = meta?.correlationId;
        // Thread the caller's walk context through — failure walks re-use this
        // helper with phase 'failure' and no step, so never fabricate chain steps.
        const phase = meta?.phase ?? 'fallback';
        const step = meta?.step;
        const stepTotal = meta?.stepTotal;
        const stepLabel = step !== undefined ? `Step ${step} (fallbacks): ` : '';
        this.emitStatus('gateway.chain.step', phase, `[gateway] ${stepLabel}checking ${gatewaysToTry.length} gateways in parallel`, {
            step, stepTotal, txId, correlationId,
            attemptTotal: gatewaysToTry.length,
            reason: 'parallel-race',
            totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
        }, LogLevel.DEBUG);

        // Promise.any returns the first fulfilled — but Promise.any's "fulfilled"
        // includes both verified AND maybe results (both are truthy in the inner
        // promise). Track the first verified AND the first maybe separately so
        // the caller can prefer verified.
        const tryGateways = async (gateways: GatewayConfig[]): Promise<{ kind: 'verified' | 'maybe'; url: string } | null> => {
            if (signal?.aborted || gateways.length === 0) return null;

            const controller = new AbortController();
            const onExternalAbort = () => controller.abort();
            signal?.addEventListener('abort', onExternalAbort, { once: true });

            let firstVerified: { kind: 'verified'; url: string } | null = null;
            let firstMaybe: { kind: 'maybe'; url: string } | null = null;
            let resolved = false;

            try {
                // Use Promise.allSettled so we collect BOTH verified and maybe
                // results across all gateways, then prefer verified. Promise.any
                // would return whatever resolved first regardless of kind.
                const settled = await Promise.allSettled(
                    gateways.map(async (gateway, gatewayIndex): Promise<{ kind: 'verified' | 'maybe'; url: string }> => {
                        const checkResult = await this.checkGateway(txId, gateway, pathSuffix, controller.signal, {
                            correlationId,
                            phase,
                            step,
                            stepTotal,
                            attempt: gatewayIndex + 1,
                            attemptTotal: gateways.length,
                            chainStart: meta?.chainStart,
                        });
                        if (!checkResult) throw new Error(`Gateway ${gateway.host} failed check`);
                        const workingUrl = constructGatewayUrl(txId, gateway, pathSuffix);
                        const kind = checkResult === true ? 'verified' as const : 'maybe' as const;
                        // Side effects: only the FIRST resolution sets active gateway,
                        // and only for verified results. The winner's step/resolved
                        // line is emitted by the caller — stay quiet here to keep
                        // one terminal event per walk.
                        if (!resolved) {
                            resolved = true;
                            if (kind === 'verified') {
                                this.setActiveGateway(gateway, txId);
                                this.emitStatus('gateway.chain.resolved', phase, 'Gateway resolved via fallback', {
                                    txId, correlationId, gateway: gateway.host, gatewayUrl: workingUrl,
                                    step, stepTotal, result: 'verified',
                                    totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                                }, LogLevel.DEBUG);
                            } else {
                                this.emitStatus('gateway.chain.step', phase, 'Gateway maybe resolved via fallback (no-cors)', {
                                    txId, correlationId, gateway: gateway.host, gatewayUrl: workingUrl,
                                    step, stepTotal, result: 'maybe',
                                }, LogLevel.DEBUG);
                            }
                        }
                        return { kind, url: workingUrl };
                    }),
                );

                // Cancel any in-flight checks once we've a verified result.
                // (allSettled already waited for all — but cancel safety in case
                // of partially-aborted inner controllers.)
                for (const s of settled) {
                    if (s.status !== 'fulfilled') continue;
                    const value = s.value as { kind: 'verified' | 'maybe'; url: string };
                    if (value.kind === 'verified' && !firstVerified) {
                        firstVerified = { kind: 'verified', url: value.url };
                    } else if (value.kind === 'maybe' && !firstMaybe) {
                        firstMaybe = { kind: 'maybe', url: value.url };
                    }
                    if (firstVerified) break;
                }

                return firstVerified ?? firstMaybe;
            } finally {
                signal?.removeEventListener('abort', onExternalAbort);
            }
        };

        // Try healthy subset first
        const result = await tryGateways(gatewaysToTry);
        if (result && result.kind === 'verified') return result;
        // Save maybe-result; fall through to retry with full set if we only got maybe.
        let bestResult = result;

        // If health filtering excluded some gateways, try the full set as a second pass
        if (healthyGateways.length < fallbackGateways.length && !signal?.aborted) {
            const excludedHosts = fallbackGateways
                .filter(g => !healthyGateways.some(h => h.host === g.host))
                .map(g => g.host);
            // Promoted from debug to info: "all healthy gateways exhausted" is a
            // status-worthy state — sinks and console both see it now.
            this.emitStatus('gateway.chain.step', phase, 'Healthy gateways exhausted, retrying with previously unhealthy', {
                step, stepTotal, txId, correlationId,
                reason: 'unhealthy-retry',
                attemptTotal: fallbackGateways.length,
                totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
            }, LogLevel.INFO, { excludedHosts });
            const fullResult = await tryGateways(fallbackGateways);
            if (fullResult) {
                // Prefer the full-set result if it's verified, or if we had no result before.
                if (fullResult.kind === 'verified' || !bestResult) return fullResult;
            }
        }

        return bestResult;
    }

    /**
     * Return the ranked gateway list. The provider itself is already wrapped in
     * the 24h cache (see wrapProviderWithCache), so this is now a thin reader —
     * no separate fetch, TTL, or stale logic here. Kept as an indirection point
     * so tryWayfinder's Step B reads through a named method. Returns null if the
     * provider is unavailable or both fetch and stale fallback fail.
     */
    private async getRankedGatewaysCached(signal?: AbortSignal): Promise<URL[] | null> {
        if (!this.wayfinderGatewaysProvider) return null;
        try {
            const gateways = await this.withTimeout(
                this.wayfinderGatewaysProvider.getGateways(),
                this.timeout + 2000,
                'Wayfinder provider getGateways timed out'
            );
            if (signal?.aborted) return null;
            return gateways && gateways.length > 0 ? gateways : null;
        } catch (err) {
            this.logger.debug('Ranked gateway list unavailable', { error: err });
            return null;
        }
    }

    private async tryWayfinder(txId: string, pathSuffix: string, signal?: AbortSignal, excludeHost?: string | null, meta?: GatewayProbeMeta): Promise<{ kind: 'verified' | 'maybe'; url: string } | null> {
        if (!this.wayfinder) return null;
        const correlationId = meta?.correlationId;
        // Thread the caller's walk context — failure walks carry phase 'failure'
        // and no step, so never fabricate "Step 4 of 5" for them.
        const phase = meta?.phase ?? 'wayfinder';
        const step = meta?.step;
        const stepTotal = meta?.stepTotal;

        // Best 'maybe' result seen so far. Like in tryFallbackGateways, we
        // prefer verified results and keep walking past 'maybe's — only
        // fall back to the best 'maybe' if no gateway verifies.
        let bestMaybe: { kind: 'maybe'; url: string } | null = null;

        // Maximum number of gateways we'll HEAD-check from the walk list after Wayfinder's
        // first pick. Caps worst-case latency — most files resolve in the first few tries.
        const MAX_WALK_DEPTH = 10;

        // Track hosts we've already verified-and-failed so we don't re-check them when
        // walking the list (Wayfinder's #1 pick is almost always in the ranked list too).
        const failedHosts = new Set<string>();
        if (excludeHost) failedHosts.add(excludeHost);

        // Build a normalized path-style URL to feed Wayfinder. The source `url` may have
        // a sandbox/ArNS subdomain hash (e.g. `https://<long-hash>.arweave.net/<txId>`),
        // which Wayfinder will preserve when building per-gateway ping URLs — causing
        // DNS failures against gateways that don't recognize that subdomain. Stripping
        // to a plain path-style URL forces Wayfinder to ping `https://<gateway>/<txId>`
        // instead, which is the canonical Arweave fetch convention.
        const normalizedUrl = `https://arweave.net/${txId}${pathSuffix}`;

        // Step A: Let Wayfinder's strategy make the smart first pick (e.g. FastestPing).
        // This benefits from Wayfinder's ping race + caching across calls.
        try {
            this.logger.debug('Resolving via Wayfinder (first pick)', { txId, normalizedUrl });
            const wayfinderUrlObj = await this.withTimeout(
                this.wayfinder.resolveUrl({ originalUrl: normalizedUrl }),
                this.timeout + 2000,
                'Wayfinder resolution timed out'
            );

            if (signal?.aborted) return null;

            const wayfinderHost = wayfinderUrlObj.hostname;

            if (!failedHosts.has(wayfinderHost)) {
                const wayfinderProtocol = wayfinderUrlObj.protocol.replace(':', '') as 'http' | 'https';
                const wayfinderGateway: GatewayConfig = {
                    host: wayfinderHost,
                    protocol: wayfinderProtocol,
                    priority: 0,
                };

                const checkResult = await this.checkGateway(txId, wayfinderGateway, pathSuffix, signal, {
                    correlationId,
                    phase,
                    step,
                    stepTotal,
                    chainStart: meta?.chainStart,
                });
                if (checkResult) {
                    const workingUrl = constructGatewayUrl(txId, wayfinderGateway, pathSuffix);
                    const kind = checkResult === true ? 'verified' as const : 'maybe' as const;
                    if (kind === 'verified') {
                        this.setActiveGateway(wayfinderGateway, txId);
                        this.emitStatus('gateway.chain.resolved', phase, 'Gateway resolved via Wayfinder (first pick)', {
                            txId, correlationId, gateway: wayfinderHost, gatewayUrl: workingUrl,
                            step, stepTotal, result: 'verified',
                            totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                        }, LogLevel.DEBUG);
                    } else {
                        this.emitStatus('gateway.chain.step', phase, 'Gateway maybe resolved via Wayfinder (first pick, no-cors)', {
                            txId, correlationId, gateway: wayfinderHost, gatewayUrl: workingUrl,
                            step, stepTotal, result: 'maybe',
                        }, LogLevel.DEBUG);
                    }
                    // Don't return immediately on 'maybe' — keep walking the
                    // ranked list to find a verified result.
                    if (kind === 'verified') return { kind, url: workingUrl };
                    bestMaybe ??= { kind, url: workingUrl };
                } else {
                    this.logger.debug('Wayfinder first pick failed verify, will walk ranked list', { host: wayfinderHost });
                }
                failedHosts.add(wayfinderHost);
            } else {
                this.logger.debug('Wayfinder first pick was already excluded, skipping to walk', { host: wayfinderHost });
            }
        } catch (err) {
            this.logger.debug('Wayfinder first pick threw, will walk ranked list', { error: err });
        }

        if (signal?.aborted) return bestMaybe;

        // Step B: Walk the ranked gateway list ourselves. No second ping race, no second
        // Solana RPC call — we cache the ranked list in memory and reuse it across requests
        // until the TTL expires.
        const rankedGateways = await this.getRankedGatewaysCached(signal);
        if (!rankedGateways || rankedGateways.length === 0) return bestMaybe;

        if (signal?.aborted) return bestMaybe;

        // Filter out hosts we've already tried/excluded, then walk in rank order
        const toWalk = rankedGateways
            .filter(g => !failedHosts.has(g.hostname))
            .slice(0, MAX_WALK_DEPTH);

        const walkLabel = step !== undefined ? `Step ${step} (wayfinder): ` : '';
        this.emitStatus('gateway.chain.step', phase, `[gateway] ${walkLabel}walking ${toWalk.length} ranked gateways`, {
            step, stepTotal, txId, correlationId,
            attemptTotal: toWalk.length,
            reason: 'ranked-walk',
            totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
        }, LogLevel.DEBUG);

        for (const [walkIndex, gatewayUrl] of toWalk.entries()) {
            if (signal?.aborted) return bestMaybe;

            const candidate: GatewayConfig = {
                host: gatewayUrl.hostname,
                protocol: gatewayUrl.protocol.replace(':', '') as 'http' | 'https',
                priority: 0,
            };

            const checkResult = await this.checkGateway(txId, candidate, pathSuffix, signal, {
                correlationId,
                phase,
                step,
                stepTotal,
                attempt: walkIndex + 1,
                attemptTotal: toWalk.length,
                chainStart: meta?.chainStart,
            });
            if (checkResult) {
                const workingUrl = constructGatewayUrl(txId, candidate, pathSuffix);
                const kind = checkResult === true ? 'verified' as const : 'maybe' as const;
                if (kind === 'verified') {
                    this.setActiveGateway(candidate, txId);
                    this.emitStatus('gateway.chain.resolved', phase, 'Gateway resolved via Wayfinder ranked walk', {
                        txId, correlationId, gateway: candidate.host, gatewayUrl: workingUrl,
                        step, stepTotal, result: 'verified',
                        attempt: walkIndex + 1, attemptTotal: toWalk.length,
                        totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                    }, LogLevel.DEBUG);
                    // Verified — stop walking, return immediately.
                    return { kind, url: workingUrl };
                }
                this.emitStatus('gateway.chain.step', phase, 'Gateway maybe resolved via Wayfinder ranked walk (no-cors)', {
                    txId, correlationId, gateway: candidate.host, gatewayUrl: workingUrl,
                    step, stepTotal, result: 'maybe',
                    attempt: walkIndex + 1, attemptTotal: toWalk.length,
                }, LogLevel.DEBUG);
                bestMaybe ??= { kind, url: workingUrl };
                // Continue walking — maybe a verified result is just around the corner.
            }
            failedHosts.add(candidate.host);
        }

        if (bestMaybe) {
            this.logger.debug('Wayfinder returning best maybe-result (no verified match)', {
                txId,
                checkedHosts: Array.from(failedHosts),
                maybeUrl: bestMaybe.url,
            });
        } else {
            this.logger.debug('Wayfinder ranked walk exhausted with no match', {
                txId,
                checkedHosts: Array.from(failedHosts),
            });
        }
        return bestMaybe;
    }

    /**
     * Set the active gateway, cache it for the txId, and persist to localStorage.
     */
    private setActiveGateway(gateway: GatewayConfig, txId: string): void {
        this.activeGateway = gateway;
        this.lastFetchTiming = 0;
        this.consecutiveSlowResponses = 0;
        this.setCache(txId, gateway);
        this.persistGateway(gateway);
    }

    /**
     * Load the persisted active gateway from localStorage.
     */
    private loadPersistedGateway(): GatewayConfig | null {
        try {
            if (typeof localStorage === 'undefined') return null;
            const stored = localStorage.getItem(ACTIVE_GATEWAY_STORAGE_KEY);
            if (!stored) return null;
            const parsed = JSON.parse(stored);
            if (parsed && typeof parsed.host === 'string' && typeof parsed.protocol === 'string') {
                const PERSISTED_GATEWAY_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
                if (typeof parsed.timestamp === 'number' && Date.now() - parsed.timestamp > PERSISTED_GATEWAY_TTL_MS) {
                    this.logger.info('Ignoring persisted gateway — expired (older than 2 hours)', { host: parsed.host });
                    this.clearPersistedGateway();
                    return null;
                }
                this.logger.info('Restored active gateway from localStorage', { host: parsed.host });
                const { timestamp: _timestamp, ...gateway } = parsed;
                return gateway as GatewayConfig;
            }
        } catch {
            // localStorage unavailable or corrupted — ignore
        }
        return null;
    }

    /**
     * Load the persisted ranked gateway list from localStorage. Returns null if
     * unavailable, malformed, or expired.
     */
    private loadPersistedRankedGateways(): URL[] | null {
        try {
            if (typeof localStorage === 'undefined') return null;
            const stored = localStorage.getItem(RANKED_GATEWAYS_STORAGE_KEY);
            if (!stored) return null;
            const parsed = JSON.parse(stored);
            if (!parsed || !Array.isArray(parsed.gateways) || typeof parsed.timestamp !== 'number') return null;
            const age = Date.now() - parsed.timestamp;
            if (age > this.RANKED_GATEWAYS_TTL_MS) {
                this.logger.info('Ignoring persisted ranked gateway list — expired', { ageMs: age });
                this.clearPersistedRankedGateways();
                return null;
            }
            const urls: URL[] = [];
            for (const s of parsed.gateways) {
                if (typeof s !== 'string') continue;
                try { urls.push(new URL(s)); } catch { /* skip malformed */ }
            }
            if (urls.length === 0) return null;
            this.rankedGatewaysCacheTimestamp = parsed.timestamp;
            this.logger.info('Restored ranked gateway list from localStorage', { size: urls.length, ageMs: age });
            return urls;
        } catch {
            return null;
        }
    }

    /**
     * Persist the ranked gateway list to localStorage so it survives reloads.
     */
    private persistRankedGateways(gateways: URL[], timestamp: number): void {
        try {
            if (typeof localStorage === 'undefined') return;
            const data = {
                gateways: gateways.map(g => g.toString()),
                timestamp,
            };
            localStorage.setItem(RANKED_GATEWAYS_STORAGE_KEY, JSON.stringify(data));
        } catch {
            // localStorage full or unavailable — ignore
        }
    }

    /**
     * Clear the persisted ranked gateway list from localStorage.
     */
    private clearPersistedRankedGateways(): void {
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.removeItem(RANKED_GATEWAYS_STORAGE_KEY);
        } catch {
            // ignore
        }
    }

    /**
     * Persist the active gateway to localStorage.
     */
    private persistGateway(gateway: GatewayConfig): void {
        try {
            if (typeof localStorage === 'undefined') return;
            const data = { ...gateway, timestamp: Date.now() };
            localStorage.setItem(ACTIVE_GATEWAY_STORAGE_KEY, JSON.stringify(data));
        } catch {
            // localStorage unavailable — ignore
        }
    }

    /**
     * Clear the persisted gateway from localStorage.
     */
    private clearPersistedGateway(): void {
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.removeItem(ACTIVE_GATEWAY_STORAGE_KEY);
        } catch {
            // localStorage unavailable — ignore
        }
    }

    /**
     * Check if a gateway can serve a transaction
     *
     * Uses a HEAD request with timeout to check if the gateway responds.
     * Handles CORS errors gracefully (treats as failure, not exception).
     * Emits gateway.probe.start / gateway.probe.result status events; pass
     * `meta` from a resolution walk so probes carry step/attempt/correlation.
     *
     * @param txId - The transaction ID to check
     * @param gateway - The gateway to check
     * @param pathSuffix - Optional path suffix to append after txId
     * @param signal - Optional external AbortSignal to cancel the check
     * @param meta - Optional chain position/correlation for status events
     * @returns true if the gateway can serve the transaction
     */
    async checkGateway(txId: string, gateway: GatewayConfig, pathSuffix: string = '', signal?: AbortSignal, meta?: GatewayProbeMeta): Promise<boolean | 'maybe'> {
        const url = constructGatewayUrl(txId, gateway, pathSuffix);
        const startTime = Date.now();
        const phase = meta?.phase ?? 'probe';

        const probeDetail = () => ({
            txId,
            correlationId: meta?.correlationId,
            gateway: gateway.host,
            gatewayUrl: url,
            step: meta?.step,
            stepTotal: meta?.stepTotal,
            attempt: meta?.attempt,
            attemptTotal: meta?.attemptTotal,
        });

        this.emitStatus('gateway.probe.start', phase, `[gateway] Probing ${gateway.host}${meta?.attempt != null && meta?.attemptTotal != null ? ` (${meta.attempt}/${meta.attemptTotal})` : ''}`, {
            ...probeDetail(),
            totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
        }, LogLevel.DEBUG);

        // Create AbortController for timeout, combined with external signal if provided
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        // If an external signal is provided, abort our controller when it fires
        const onExternalAbort = () => controller.abort();
        signal?.addEventListener('abort', onExternalAbort, { once: true });

        try {
            // Use HEAD request to check availability without downloading content
            const response = await fetch(url, {
                method: 'HEAD',
                mode: 'cors',
                signal: controller.signal,
            });

            clearTimeout(timeoutId);
            signal?.removeEventListener('abort', onExternalAbort);
            const responseTime = Date.now() - startTime;

            // Consider 2xx and 3xx responses as success
            const success = response.ok || (response.status >= 200 && response.status < 400);

            // Record response for health tracking
            this.recordGatewayResponse(gateway.host, responseTime, success);

            this.emitStatus('gateway.probe.result', phase, `[gateway] ${gateway.host} probe ${success ? 'verified' : 'failed'}`, {
                ...probeDetail(),
                elapsedMs: responseTime,
                totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                result: success ? ('verified' as const) : ('failed' as const),
            }, LogLevel.DEBUG);

            return success;
        } catch (error) {
            clearTimeout(timeoutId);
            signal?.removeEventListener('abort', onExternalAbort);
            const responseTime = Date.now() - startTime;

            // Record failed response for health tracking
            this.recordGatewayResponse(gateway.host, responseTime, false);

            // Handle timeout or external abort
            if (error instanceof Error && error.name === 'AbortError') {
                const wasExternal = signal?.aborted;
                this.emitStatus('gateway.probe.result', phase, wasExternal ? 'Gateway check aborted by external signal' : 'Gateway check timed out', {
                    ...probeDetail(),
                    elapsedMs: responseTime,
                    totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                    result: 'failed',
                    reason: wasExternal ? 'external-abort' : 'timeout',
                }, LogLevel.DEBUG);
                return false;
            }

            // TypeError from fetch = network failure, CORS block, or DNS failure.
            // A CORS error on HEAD doesn't mean the file isn't there — the gateway
            // may not support CORS on HEAD but still serves the file fine.
            // Try a no-cors GET as a fallback: if it doesn't throw, the server responded.
            // We can't read the status, so we return 'maybe' instead of true — the caller
            // decides whether to cache (no) or return the URL for external verification (yes).
            if (error instanceof TypeError) {
                this.emitStatus('gateway.probe.result', phase, 'HEAD failed (likely CORS), retrying with no-cors', {
                    ...probeDetail(),
                    elapsedMs: responseTime,
                    result: 'failed',
                    reason: 'cors-retry',
                }, LogLevel.DEBUG);
                // The HEAD timer was already cleared above — arm a fresh one so a
                // hung no-cors GET can't stall the probe past its timeout budget.
                signal?.addEventListener('abort', onExternalAbort, { once: true });
                const retryTimeoutId = setTimeout(() => controller.abort(), this.timeout);
                try {
                    await fetch(url, {
                        method: 'GET',
                        mode: 'no-cors',
                        signal: controller.signal,
                    });
                    // Didn't throw — server responded (but we can't read status)
                    const retryResponseTime = Date.now() - startTime;
                    this.recordGatewayResponse(gateway.host, retryResponseTime, true);
                    this.emitStatus('gateway.probe.result', phase, `[gateway] ${gateway.host} probe maybe (no-cors)`, {
                        ...probeDetail(),
                        elapsedMs: retryResponseTime,
                        totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                        result: 'maybe',
                        reason: 'cors-retry',
                    }, LogLevel.DEBUG);
                    return 'maybe';
                } catch {
                    const retryResponseTime = Date.now() - startTime;
                    this.recordGatewayResponse(gateway.host, retryResponseTime, false);
                    this.emitStatus('gateway.probe.result', phase, `[gateway] ${gateway.host} probe failed (no-cors)`, {
                        ...probeDetail(),
                        elapsedMs: retryResponseTime,
                        totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                        result: 'failed',
                        reason: 'cors-retry',
                    }, LogLevel.DEBUG);
                    return false;
                } finally {
                    clearTimeout(retryTimeoutId);
                    signal?.removeEventListener('abort', onExternalAbort);
                }
            }

            this.emitStatus('gateway.probe.result', phase, 'Gateway HEAD failed', {
                ...probeDetail(),
                elapsedMs: responseTime,
                totalElapsedMs: meta?.chainStart !== undefined ? Date.now() - meta.chainStart : undefined,
                result: 'failed',
                reason: 'error',
            }, LogLevel.DEBUG);

            return false;
        }
    }

    /**
     * Get the cached working gateway for a transaction ID
     *
     * @param txId - The transaction ID to look up
     * @returns The cached gateway config, or null if not cached or expired
     */
    getCachedGateway(txId: string): GatewayConfig | null {
        const cached = this.cache.get(txId);
        if (!cached) {
            return null;
        }

        // Check if cache entry is still valid
        if (!this.isCacheValid(cached)) {
            this.cache.delete(txId);
            return null;
        }

        return cached.workingGateway;
    }

    /**
     * Cache a working gateway for a transaction ID
     *
     * @param txId - The transaction ID
     * @param gateway - The working gateway to cache
     */
    setCache(txId: string, gateway: GatewayConfig): void {
        const cacheEntry: GatewayCache = {
            txId,
            workingGateway: gateway,
            timestamp: Date.now(),
            ttl: this.cacheTTL,
        };
        this.cache.set(txId, cacheEntry);
        this.logger.debug('Cached working gateway', { txId, gateway: gateway.host });
    }

    /**
     * Clear all cached gateway entries
     */
    clearCache(): void {
        const size = this.cache.size;
        this.cache.clear();
        this.hitCount = 0;
        this.missCount = 0;
        this.logger.info('Cache cleared', { entriesRemoved: size });
    }

    /**
     * Invalidate the cached gateway for a specific URL's transaction ID.
     * Also clears the active gateway and persisted gateway so that resolveUrl()
     * runs the full fallback chain instead of short-circuiting.
     */
    invalidateCacheForUrl(url: string): void {
        if (!isArweaveUrl(url)) return;
        const parsed = parseArweaveUrl(url);
        if (!parsed) return;
        this.cache.delete(parsed.txId);
        this.activeGateway = null;
        this.clearPersistedGateway();
    }

    /**
     * Prefetch and cache gateways for multiple URLs in parallel
     *
     * This is useful for warming up the cache at app startup with known model URLs.
     * URLs are resolved in parallel with configurable concurrency.
     *
     * @param urls - Array of URLs to prefetch (non-Arweave URLs are skipped)
     * @param options - Prefetch options
     * @returns Result summary with success/failure counts and details
     *
     * @example
     * ```ts
     * const result = await arweaveGatewayManager.prefetchUrls([
     *     'https://arweave.net/abc123.../model.json',
     *     'https://arweave.net/def456.../model.json',
     * ]);
     * console.log(`Prefetched ${result.succeeded}/${result.total} URLs`);
     * ```
     */
    async prefetchUrls(urls: string[], options?: PrefetchOptions): Promise<PrefetchResult> {
        const concurrency = options?.concurrency ?? 5;
        const continueOnError = options?.continueOnError ?? true;

        const entries: PrefetchResultEntry[] = [];
        let succeeded = 0;
        let failed = 0;
        let skipped = 0;

        // Process URLs in batches for controlled concurrency
        const batchCount = Math.ceil(urls.length / concurrency);
        let batchIndex = 0;
        for (let i = 0; i < urls.length; i += concurrency) {
            const batch = urls.slice(i, i + concurrency);
            batchIndex++;
            this.emitStatus('gateway.prefetch', 'prefetch', `[gateway] Prefetching batch ${batchIndex}/${batchCount} (${batch.length} URLs)`, {
                attempt: batchIndex,
                attemptTotal: batchCount,
            }, LogLevel.DEBUG);

            const batchResults = await Promise.allSettled(
                batch.map(async (url): Promise<PrefetchResultEntry> => {
                    // Skip non-Arweave URLs
                    if (!isArweaveUrl(url)) {
                        return {
                            url,
                            txId: '',
                            success: false,
                            error: 'Not an Arweave URL',
                        };
                    }

                    // Parse URL to get txId
                    const parsed = parseArweaveUrl(url);
                    if (!parsed) {
                        return {
                            url,
                            txId: '',
                            success: false,
                            error: 'Failed to parse Arweave URL',
                        };
                    }

                    // Check if already cached
                    const cached = this.getCachedGateway(parsed.txId);
                    if (cached) {
                        return {
                            url,
                            txId: parsed.txId,
                            success: true,
                            gateway: cached,
                        };
                    }

                    // Resolve URL (this will check gateways and cache the result)
                    await this.resolveUrl(url);
                    const resolvedGateway = this.getCachedGateway(parsed.txId);

                    if (resolvedGateway) {
                        return {
                            url,
                            txId: parsed.txId,
                            success: true,
                            gateway: resolvedGateway,
                        };
                    } else {
                        return {
                            url,
                            txId: parsed.txId,
                            success: false,
                            error: 'All gateways failed',
                        };
                    }
                })
            );

            // Collect results
            for (const result of batchResults) {
                if (result.status === 'fulfilled') {
                    const entry = result.value;
                    entries.push(entry);

                    if (entry.error === 'Not an Arweave URL') {
                        skipped++;
                    } else if (entry.success) {
                        succeeded++;
                    } else {
                        failed++;
                    }
                } else {
                    // Promise rejected (shouldn't happen with our implementation)
                    failed++;
                    entries.push({
                        url: 'unknown',
                        txId: '',
                        success: false,
                        error: result.reason?.message ?? 'Unknown error',
                    });
                }
            }

            // Stop processing if continueOnError is false and we have failures
            if (!continueOnError && failed > 0) {
                this.logger.warn('Prefetch stopped due to failures', { failed, processed: entries.length });
                break;
            }
        }

        this.logger.info('Prefetch complete', {
            total: urls.length,
            succeeded,
            failed,
            skipped,
        });

        return {
            total: urls.length,
            succeeded,
            failed,
            skipped,
            entries,
        };
    }

    /**
     * Get statistics about the gateway cache
     *
     * @returns Cache statistics including size, entries, and hit/miss counts
     *
     * @example
     * ```ts
     * const stats = arweaveGatewayManager.getCacheStats();
     * console.log(`Cache has ${stats.size} entries, hit rate: ${stats.hitCount / (stats.hitCount + stats.missCount)}`);
     * ```
     */
    getCacheStats(): CacheStats {
        const entries = Array.from(this.cache.entries());
        const now = Date.now();

        // Filter to only valid (non-expired) entries
        const validTxIds = entries
            .filter(([, cache]) => now - cache.timestamp < cache.ttl)
            .map(([txId]) => txId);

        return {
            size: validTxIds.length,
            txIds: validTxIds,
            hitCount: this.hitCount,
            missCount: this.missCount,
            ttl: this.cacheTTL,
        };
    }

    /**
     * Get all cached gateway entries (for debugging)
     *
     * @returns Array of all cache entries (including expired ones)
     */
    getCacheEntries(): GatewayCache[] {
        return Array.from(this.cache.values());
    }

    /**
     * Check if a cache entry is still valid
     *
     * @param cache - The cache entry to check
     * @returns true if the entry is still within its TTL
     */
    private isCacheValid(cache: GatewayCache): boolean {
        const now = Date.now();
        const age = now - cache.timestamp;
        return age < cache.ttl;
    }

    /**
     * Get the average response time for a gateway from health data.
     * Returns 0 if no records exist (indicates no history).
     *
     * @param host - Gateway hostname
     * @returns Average response time in ms, or 0 if no data
     */
    /**
     * Get the failure rate for a gateway based on health data.
     *
     * @param host - Gateway hostname
     * @returns Object with failure rate (0-1) and total check count
     */
    private getFailureRate(host: string): { rate: number; totalChecks: number } {
        const records = this.healthData.get(host);
        if (!records || records.length === 0) return { rate: 0, totalChecks: 0 };
        const failures = records.filter(r => !r.success).length;
        return { rate: failures / records.length, totalChecks: records.length };
    }

    private getAverageResponseTime(host: string): number {
        const records = this.healthData.get(host);
        if (!records || records.length === 0) return 0;
        return records.reduce((sum, r) => sum + r.responseTime, 0) / records.length;
    }

    /**
     * Record a gateway response for health tracking
     *
     * @param host - Gateway hostname
     * @param responseTime - Response time in milliseconds
     * @param success - Whether the check was successful
     */
    private recordGatewayResponse(host: string, responseTime: number, success: boolean): void {
        if (!this.healthData.has(host)) {
            this.healthData.set(host, []);
        }

        const records = this.healthData.get(host)!;
        records.push({
            responseTime,
            success,
            timestamp: Date.now(),
        });

        // Keep only the most recent records
        if (records.length > this.MAX_HEALTH_RECORDS) {
            records.shift();
        }
    }

    /**
     * Report real fetch timing data for a gateway.
     *
     * Callers invoke this after an actual data-transfer fetch (not just a HEAD check)
     * to feed real performance data into health tracking. This is separate from the
     * HEAD-based timing recorded by checkGateway(), and gives a more accurate picture
     * of actual download performance.
     *
     * @param host - Gateway hostname that served the fetch
     * @param timingMs - Time the full fetch took in milliseconds
     * @param success - Whether the fetch succeeded
     */
    reportFetchTiming(host: string, timingMs: number, success: boolean): void {
        this.recordGatewayResponse(host, timingMs, success);
        this.logger.debug('Fetch timing reported', { host, timingMs, success });
    }

    /**
     * Get health statistics for a specific gateway
     *
     * @param host - Gateway hostname
     * @returns Health statistics for the gateway, or undefined if not tracked
     */
    getGatewayHealth(host: string): GatewayHealthStats | undefined {
        const gateway = this.gateways.find(g => g.host === host);
        if (!gateway) {
            return undefined;
        }

        const records = this.healthData.get(host) || [];
        const originalPriority = this.originalPriorities.get(host) ?? gateway.priority;

        if (records.length === 0) {
            return {
                host,
                priority: gateway.priority,
                originalPriority,
                successCount: 0,
                failureCount: 0,
                totalChecks: 0,
                successRate: 0,
                averageResponseTime: 0,
                lastSuccess: null,
                lastFailure: null,
                isHealthy: true, // Assume healthy until we have data
            };
        }

        const successCount = records.filter(r => r.success).length;
        const failureCount = records.filter(r => !r.success).length;
        const successRate = successCount / records.length;
        const averageResponseTime = Math.round(
            records.reduce((sum, r) => sum + r.responseTime, 0) / records.length
        );
        const lastSuccess = records.filter(r => r.success).pop()?.timestamp ?? null;
        const lastFailure = records.filter(r => !r.success).pop()?.timestamp ?? null;

        // Consider healthy if success rate is >= 50% or no failures yet
        const isHealthy = successRate >= 0.5;

        return {
            host,
            priority: gateway.priority,
            originalPriority,
            successCount,
            failureCount,
            totalChecks: records.length,
            successRate,
            averageResponseTime,
            lastSuccess,
            lastFailure,
            isHealthy,
        };
    }

    /**
     * Get health statistics for all gateways
     *
     * @returns Array of health statistics for each gateway
     */
    getAllGatewayHealth(): GatewayHealthStats[] {
        return this.gateways.map(g => this.getGatewayHealth(g.host)!);
    }

    /**
     * Adjust gateway priorities based on health data
     *
     * This method reorders gateways based on:
     * 1. Health status (healthy gateways first)
     * 2. Average response time (faster gateways first among healthy)
     * 3. Success rate (higher success rate first)
     *
     * @param options - Options for priority adjustment
     * @returns The new gateway order after adjustment
     */
    adjustGatewayPriorities(options?: {
        /** Minimum number of checks required before adjusting (default: 3) */
        minChecks?: number;
        /** Threshold for considering a gateway healthy (default: 0.5) */
        healthyThreshold?: number;
    }): GatewayConfig[] {
        const minChecks = options?.minChecks ?? 3;
        const healthyThreshold = options?.healthyThreshold ?? 0.5;

        // Get health stats for all gateways
        const healthStats = this.getAllGatewayHealth();

        // Check if we have enough data to make adjustments
        const totalChecks = healthStats.reduce((sum, h) => sum + h.totalChecks, 0);
        if (totalChecks < minChecks) {
            this.logger.debug('Not enough health data to adjust priorities', {
                totalChecks,
                required: minChecks,
            });
            return [...this.gateways];
        }

        // Sort gateways based on health metrics (with stable sort using original index)
        const indexedGateways = this.gateways.map((g, index) => ({ gateway: g, originalIndex: index }));

        indexedGateways.sort((a, b) => {
            const healthA = this.getGatewayHealth(a.gateway.host)!;
            const healthB = this.getGatewayHealth(b.gateway.host)!;

            // First: unhealthy gateways go to the end
            const aHealthy = healthA.successRate >= healthyThreshold || healthA.totalChecks === 0;
            const bHealthy = healthB.successRate >= healthyThreshold || healthB.totalChecks === 0;

            if (aHealthy && !bHealthy) return -1;
            if (!aHealthy && bHealthy) return 1;

            // Second: faster response time wins (among healthy or equally unhealthy)
            if (healthA.totalChecks > 0 && healthB.totalChecks > 0) {
                const timeDiff = healthA.averageResponseTime - healthB.averageResponseTime;
                if (Math.abs(timeDiff) > 100) { // Only consider significant differences (>100ms)
                    return timeDiff;
                }
            }

            // Third: higher success rate wins
            if (healthA.totalChecks > 0 && healthB.totalChecks > 0) {
                const rateDiff = healthB.successRate - healthA.successRate;
                if (Math.abs(rateDiff) > 0.1) { // Only consider significant differences (>10%)
                    return rateDiff;
                }
            }

            // Keep original order if no significant difference (stable sort)
            return a.originalIndex - b.originalIndex;
        });

        const sortedGateways = indexedGateways.map(item => item.gateway);

        // Update priorities based on new order (preserve original priority range)
        const minPriority = Math.min(...Array.from(this.originalPriorities.values()));
        sortedGateways.forEach((gateway, index) => {
            gateway.priority = minPriority + index;
        });

        // Re-sort the main gateways array
        this.gateways = sortedGateways;

        this.logger.info('Gateway priorities adjusted', {
            newOrder: this.gateways.map(g => ({
                host: g.host,
                priority: g.priority,
                health: this.getGatewayHealth(g.host),
            })),
        });

        return [...this.gateways];
    }

    /**
     * Run a health check on all gateways
     *
     * Tests each gateway by making a HEAD request to a known transaction.
     * Optionally adjusts priorities based on results.
     *
     * @param options - Health check options
     * @returns Health check results
     *
     * @example
     * ```ts
     * const result = await arweaveGatewayManager.runHealthCheck({
     *     adjustPriorities: true,
     * });
     * console.log(`Fastest gateway: ${result.fastestGateway}`);
     * console.log(`Healthy gateways: ${result.healthyGateways.join(', ')}`);
     * ```
     */
    async runHealthCheck(options?: HealthCheckOptions): Promise<HealthCheckResult> {
        const startTime = Date.now();
        const txId = options?.txId ?? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijk012345'; // Default test txId
        const healthyThreshold = options?.healthyThreshold ?? 0.5;
        const fastThreshold = options?.fastThreshold ?? 2000;

        this.logger.info('Starting gateway health check', {
            txId,
            gateways: this.gateways.map(g => g.host),
        });

        // Check each gateway in parallel
        const checkPromises = this.gateways.map(async (gateway) => {
            const checkStart = Date.now();
            let success = false;
            let responseTime = this.timeout; // Default to timeout on failure

            try {
                const url = constructGatewayUrl(txId, gateway);
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), this.timeout);

                const response = await fetch(url, {
                    method: 'HEAD',
                    mode: 'cors',
                    signal: controller.signal,
                });

                clearTimeout(timeoutId);
                responseTime = Date.now() - checkStart;
                success = response.ok || (response.status >= 200 && response.status < 400);
            } catch (error) {
                responseTime = Date.now() - checkStart;
                success = false;
            }

            // Record the result
            this.recordGatewayResponse(gateway.host, responseTime, success);

            return {
                host: gateway.host,
                success,
                responseTime,
            };
        });

        const results = await Promise.all(checkPromises);

        // Build health stats
        const gatewayStats = this.getAllGatewayHealth();

        // Determine healthy/unhealthy gateways
        const healthyGateways: string[] = [];
        const unhealthyGateways: string[] = [];
        let fastestGateway: string | null = null;
        let fastestTime = Infinity;

        for (const result of results) {
            const stats = gatewayStats.find(s => s.host === result.host)!;

            if (result.success && result.responseTime < fastestTime) {
                fastestTime = result.responseTime;
                fastestGateway = result.host;
            }

            if (stats.successRate >= healthyThreshold || stats.totalChecks === 1) {
                // First check or healthy threshold met
                if (result.success) {
                    healthyGateways.push(result.host);
                } else {
                    unhealthyGateways.push(result.host);
                }
            } else {
                unhealthyGateways.push(result.host);
            }
        }

        const totalTime = Date.now() - startTime;

        // Optionally adjust priorities
        if (options?.adjustPriorities) {
            this.adjustGatewayPriorities({
                minChecks: options.minChecksForAdjustment ?? 1,
                healthyThreshold,
            });
        }

        const healthCheckResult: HealthCheckResult = {
            timestamp: startTime,
            gateways: gatewayStats,
            healthyGateways,
            unhealthyGateways,
            fastestGateway,
            totalTime,
        };

        this.logger.info('Health check complete', {
            healthyGateways,
            unhealthyGateways,
            fastestGateway,
            totalTime,
        });

        return healthCheckResult;
    }

    /**
     * Reset gateway priorities to their original values
     */
    resetGatewayPriorities(): void {
        // Reset each gateway's priority to its original value
        this.gateways.forEach(gateway => {
            const original = this.originalPriorities.get(gateway.host);
            if (original !== undefined) {
                gateway.priority = original;
            }
        });

        // Re-sort by original priorities
        this.gateways.sort((a, b) => {
            const aOriginal = this.originalPriorities.get(a.host) ?? a.priority;
            const bOriginal = this.originalPriorities.get(b.host) ?? b.priority;
            return aOriginal - bOriginal;
        });

        this.logger.info('Gateway priorities reset to original values', {
            gateways: this.gateways.map(g => ({ host: g.host, priority: g.priority })),
        });
    }

    /**
     * Clear all health tracking data
     */
    clearHealthData(): void {
        this.healthData.clear();
        this.logger.info('Health data cleared');
    }
}

/**
 * Singleton instance of ArweaveGatewayManager
 *
 * Uses default configuration. For custom configuration, create a new instance.
 *
 * @example
 * ```ts
 * import { arweaveGatewayManager } from 'playlist-data-engine';
 *
 * // Use the singleton
 * const url = await arweaveGatewayManager.resolveUrl('https://arweave.net/abc...');
 * ```
 */
export const arweaveGatewayManager = new ArweaveGatewayManager();
