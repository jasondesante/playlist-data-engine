/**
 * The raw client's escalation ladder — deterministic lanes then the AR.IO
 * Wayfinder tier, each reached only after both pinned gateways failed.
 * Hermetic: a routing mock serves/fails by host; the Wayfinder SDK is a
 * full manual stub (the manager destructures strategy classes from the
 * module, and its real client needs network).
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createMainExtractReader } from '../../src/directory.js';
import { buildMainContainer } from './helpers/mainFixture.js';

const wfState = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('@ar.io/wayfinder-core', () => {
    class Stub {
        constructor(_opts?: unknown) { void _opts; }
    }
    return {
        FastestPingRoutingStrategy: Stub,
        RandomRoutingStrategy: Stub,
        CompositeRoutingStrategy: Stub,
        RoundRobinRoutingStrategy: Stub,
        NetworkGatewaysProvider: Stub,
        createWayfinderClient: () => {
            wfState.calls.push('constructed');
            return {
                resolveUrl: async () => ({ hostname: 'wayfinder.test', protocol: 'https:' }),
            };
        },
    };
});

const BUILD_TIME = 1796601600000;
const MAIN_TX = 'resilience-test';

/** A gateway that routes by host: the pinned pair always 503s, a lane
 *  host serves the container. Counts requests per host. */
function routingMock(container: Uint8Array, lanes: string[]) {
    const counts = new Map<string, number>();
    const serve = (url: string | URL, init?: { headers?: Record<string, string> }) => {
        const host = new URL(url).host;
        counts.set(host, (counts.get(host) ?? 0) + 1);
        if (!lanes.includes(host)) {
            return Promise.resolve(new Response('pinned gateway down', { status: 503 }));
        }
        const range = init?.headers?.Range ?? '';
        const m = /bytes=(\d+)-(\d+)/.exec(range);
        if (!m) return Promise.resolve(new Response('range required', { status: 400 }));
        const start = Number(m[1]);
        const end = Number(m[2]);
        const slice = container.slice(start, end + 1);
        return Promise.resolve(new Response(slice, {
            status: 206,
            headers: { 'content-range': `bytes ${start}-${end}/${container.byteLength}` },
        }));
    };
    return { counts, fetch: serve as unknown as typeof fetch };
}

beforeEach(() => {
    wfState.calls.length = 0;
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe('escalation ladder (hermetic)', () => {
    it('the happy path never contacts the escalation lanes', async () => {
        const container = await buildMainContainer();
        const { counts, fetch } = routingMock(container, ['gateway.test', 'fresh.test', 'ardrive.test']);
        const client = createMainExtractReader({
            txId: MAIN_TX,
            gatewayBase: 'https://gateway.test',
            freshGatewayBase: 'https://fresh.test',
            fallbackGateways: ['https://ardrive.test'],
            fetchImpl: fetch,
        });
        await client.open();
        expect((counts.get('ardrive.test') ?? 0)).toBe(0);
        expect((counts.get('gateway.test') ?? 0)).toBeGreaterThan(0);
        expect(wfState.calls).toEqual([]); // the SDK never even imported
    });

    it('escalates to the deterministic lane after both pinned gateways fail', async () => {
        const container = await buildMainContainer();
        const { counts, fetch } = routingMock(container, ['ardrive.test']);
        const client = createMainExtractReader({
            txId: MAIN_TX,
            gatewayBase: 'https://gateway.test',
            freshGatewayBase: 'https://fresh.test',
            fallbackGateways: ['https://ardrive.test'],
            fetchImpl: fetch,
        });
        const opened = await client.open();
        expect(opened.counts.trackCount).toBe(2);
        const rec = await client.getTrackByRowid(0) as Record<string, unknown>;
        expect(rec.id).toBe('ethereum/0xabc/1');
        // Every read landed on the lane — the pinned pair never served.
        expect((counts.get('ardrive.test') ?? 0)).toBeGreaterThan(0);
        // The winning lane rides the 5-minute session preference: after a
        // success, new reads go to it FIRST (no pinned 503 round trips).
        const before = counts.get('gateway.test') ?? 0;
        await client.getTrackByRowid(1);
        expect((counts.get('gateway.test') ?? 0)).toBe(before);
    });

    it('the Wayfinder tier is the LAST door and lazy-imports only on escalation', async () => {
        const container = await buildMainContainer();
        const { counts, fetch } = routingMock(container, ['wayfinder.test']);
        const client = createMainExtractReader({
            txId: MAIN_TX,
            gatewayBase: 'https://gateway.test',
            freshGatewayBase: 'https://fresh.test',
            fetchImpl: fetch,
            // No fallbackGateways — the Wayfinder tier is the only lane.
        });
        const opened = await client.open();
        expect(opened.counts.trackCount).toBe(2);
        expect(wfState.calls).toEqual(['constructed']); // imported + built exactly once
        expect((counts.get('wayfinder.test') ?? 0)).toBeGreaterThan(0);
    });

    it('fails loudly when every lane is exhausted', async () => {
        const container = await buildMainContainer();
        const { fetch } = routingMock(container, []); // nothing serves
        const client = createMainExtractReader({
            txId: MAIN_TX,
            gatewayBase: 'https://gateway.test',
            freshGatewayBase: 'https://fresh.test',
            fallbackGateways: ['https://ardrive.test'],
            wayfinderFallback: false, // the tier off — the kill switch
            fetchImpl: fetch,
        });
        await expect(client.open()).rejects.toThrow(/503|stall|failed|placement/i);
    });
});
