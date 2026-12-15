// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The fallback chain: fresh cache -> live providers -> stale cache -> seeded baseline, plus the
// freshness windows. Uses stub providers and an injected clock; no network.

import { describe, expect, it } from 'vitest';
import { TtlCache } from '../../server/market/cache.js';
import { FRESHNESS_WINDOW_MS, MarketChain } from '../../server/market/chain.js';
import { ProviderUnavailable } from '../../server/market/errors.js';
import type { UnavailableReason } from '../../server/market/errors.js';
import { SeededProvider } from '../../server/market/providers/seeded.js';
import { badgeOf } from '../../src/market/types.js';
import type { DataPoint, HistoryPoint, HistoryRequest, MarketDataProvider, RegionRef, Sector } from '../../src/market/types.js';
import { DAY, HOUR, NOW, TEST_SEED, testRegion } from './helpers.js';

const texas = testRegion('texas');
const arizona = testRegion('arizona');

function livePoint<T>(value: T, asOf: string, unit = '$/MWh'): DataPoint<T> {
  return { value, unit, asOf, source: 'Stub live source', isLive: true, isStale: false };
}

type Behaviour<T> = () => Promise<DataPoint<T>>;

/** A provider whose every method runs the given behaviour and counts calls. */
class StubProvider implements MarketDataProvider {
  readonly id: string;
  calls = 0;
  wholesale: Behaviour<number>;
  retail: Behaviour<number>;
  commodity: Behaviour<number>;
  mix: Behaviour<Record<string, number>>;
  history: (req: HistoryRequest) => Promise<DataPoint<HistoryPoint[]>>;

  constructor(id: string, behaviour?: Behaviour<number>) {
    const fallback: Behaviour<never> = () => Promise.reject(new ProviderUnavailable(id, 'unsupported', 'not served'));
    this.id = id;
    this.wholesale = behaviour ?? fallback;
    this.retail = behaviour ?? fallback;
    this.commodity = behaviour ?? fallback;
    this.mix = fallback;
    this.history = fallback;
  }
  getRetailRate(_region: RegionRef, _sector: Sector): Promise<DataPoint> {
    this.calls++;
    return this.retail();
  }
  getWholesalePrice(_region: RegionRef): Promise<DataPoint> {
    this.calls++;
    return this.wholesale();
  }
  getCommodity(_symbol: string): Promise<DataPoint> {
    this.calls++;
    return this.commodity();
  }
  getGridMix(_region: RegionRef): Promise<DataPoint<Record<string, number>>> {
    this.calls++;
    return this.mix();
  }
  getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    this.calls++;
    return this.history(req);
  }
}

const failing = (id: string, reason: UnavailableReason, detail: string): Behaviour<number> => () => Promise.reject(new ProviderUnavailable(id, reason, detail));

function setup(live: MarketDataProvider[], options: { timeoutMs?: number; retryAfterMs?: number } = {}) {
  let now = NOW;
  const clock = { now: () => now, advance: (ms: number) => void (now += ms) };
  const cache = new TtlCache(clock.now);
  const chain = new MarketChain({ live, seeded: new SeededProvider(() => TEST_SEED), cache, now: clock.now, ...options });
  return { chain, cache, clock };
}

const recent = (msAgo: number): string => new Date(NOW - msAgo).toISOString();

describe('MarketChain: order of the chain', () => {
  it('live wins, is cached, and is served from the cache while fresh', async () => {
    const live = new StubProvider('iso', async () => livePoint(41.5, recent(10 * 60_000)));
    const { chain, clock } = setup([live]);
    const first = await chain.wholesale(texas);
    expect(first).toMatchObject({ via: 'live', degraded: false });
    expect(first.point).toMatchObject({ value: 41.5, isLive: true, isStale: false });
    expect(badgeOf(first.point)).toBe('LIVE');

    clock.advance(9 * 60_000); // wholesale TTL is 10 minutes
    const second = await chain.wholesale(texas);
    expect(second.via).toBe('cache');
    expect(second.point.value).toBe(41.5);
    expect(live.calls).toBe(1);

    clock.advance(2 * 60_000);
    expect((await chain.wholesale(texas)).via).toBe('live');
    expect(live.calls).toBe(2);
  });

  it('asks providers in priority order and stops at the first success', async () => {
    const first = new StubProvider('first', failing('first', 'unsupported', 'not mine'));
    const second = new StubProvider('second', async () => livePoint(30, recent(0)));
    const third = new StubProvider('third', async () => livePoint(99, recent(0)));
    const { chain } = setup([first, second, third]);
    expect((await chain.wholesale(texas)).point.value).toBe(30);
    expect([first.calls, second.calls, third.calls]).toEqual([1, 1, 0]);
  });

  it('live fails with a warm but expired cache -> the stale value, still live, flagged stale, with the reason', async () => {
    let up = true;
    const live = new StubProvider('iso', () => (up ? Promise.resolve(livePoint(41.5, recent(10 * 60_000))) : Promise.reject(new ProviderUnavailable('iso', 'http', 'HTTP 500'))));
    const { chain, clock } = setup([live]);
    await chain.wholesale(texas);
    up = false;
    clock.advance(11 * 60_000); // past the 10 minute TTL
    const result = await chain.wholesale(texas);
    expect(result).toMatchObject({ via: 'stale-cache', degraded: true });
    expect(result.point).toMatchObject({ value: 41.5, isLive: true, isStale: true, source: 'Stub live source' });
    expect(result.point.note).toBe(`stale: last fetched ${new Date(NOW).toISOString()}, refresh failed (iso: HTTP 500)`);
    expect(badgeOf(result.point)).toBe('DELAYED');
  });

  it('recovers from stale to live when the provider comes back', async () => {
    const upstream = { up: true, price: 50, asOf: recent(0) };
    const live = new StubProvider('iso', () =>
      upstream.up ? Promise.resolve(livePoint(upstream.price, upstream.asOf)) : Promise.reject(new ProviderUnavailable('iso', 'timeout', 'timed out')),
    );
    const { chain, clock } = setup([live]);
    await chain.wholesale(texas);
    upstream.up = false;
    clock.advance(11 * 60_000);
    expect((await chain.wholesale(texas)).via).toBe('stale-cache');

    Object.assign(upstream, { up: true, price: 52, asOf: new Date(NOW + 12 * 60_000).toISOString() });
    clock.advance(61_000); // past the retry pause
    const back = await chain.wholesale(texas);
    expect(back).toMatchObject({ via: 'live', degraded: false });
    expect(back.point).toMatchObject({ value: 52, isLive: true, isStale: false });
    expect(back.point.note).toBeUndefined();
  });

  it('live fails with a cold cache -> the seeded baseline, not live, with the reason', async () => {
    const { chain } = setup([new StubProvider('iso', failing('iso', 'http', 'HTTP 503'))]);
    const result = await chain.wholesale(texas);
    expect(result).toMatchObject({ via: 'seeded', degraded: true });
    expect(result.point).toMatchObject({ value: 33, isLive: false, isStale: false, source: 'Seeded baseline (data/regions.json, ILLUSTRATIVE)' });
    expect(result.point.note).toContain('simulated');
    expect(result.point.note).toContain('live source unavailable (iso: HTTP 503)');
    expect(badgeOf(result.point)).toBe('OFFLINE');
  });

  it('missing key -> seeded, says which key, and is not treated as a transient failure', async () => {
    const live = new StubProvider('eia', failing('eia', 'missing-key', 'missing EIA_API_KEY'));
    const { chain } = setup([live]);
    const result = await chain.retail(texas, 'industrial');
    expect(result).toMatchObject({ via: 'seeded', degraded: false });
    expect(result.point).toMatchObject({ value: 6.6, isLive: false });
    expect(result.point.note).toContain('live source unavailable (eia: missing EIA_API_KEY)');
    await chain.retail(texas, 'industrial');
    expect(live.calls).toBe(2); // nothing to pause: a missing key costs no upstream call
  });

  it('no live provider at all -> seeded with its own note only', async () => {
    const { chain } = setup([]);
    const result = await chain.commodity('lithium');
    expect(result).toMatchObject({ via: 'seeded', degraded: false });
    expect(result.point).toMatchObject({ value: 12500, isLive: false, note: 'simulated: seeded baseline value, not a live quote' });
  });

  it('a region without an ISO falls to the seeded hub proxy and says so, without listing who declined', async () => {
    const isos = ['caiso', 'ercot', 'pjm'].map((id) => new StubProvider(id, failing(id, 'unsupported', `region is not in ${id}`)));
    const { chain } = setup(isos);
    const result = await chain.wholesale(arizona);
    expect(result).toMatchObject({ via: 'seeded', degraded: false });
    expect(result.point).toMatchObject({ value: 46, isLive: false, note: 'no ISO in this region: simulated hub proxy' });
    expect(isos.map((p) => p.calls)).toEqual([1, 1, 1]);
  });

  it('a provider that never answers times out and the chain falls back', async () => {
    const hanging = new StubProvider('slow', () => new Promise<DataPoint>(() => undefined));
    const { chain } = setup([hanging], { timeoutMs: 20 });
    const started = Date.now();
    const result = await chain.wholesale(texas);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(result).toMatchObject({ via: 'seeded', degraded: true });
    expect(result.point.isLive).toBe(false);
    expect(result.point.note).toContain('slow: timed out after 20 ms');
  });

  it('a slow provider does not stop a later one from answering', async () => {
    const hanging = new StubProvider('slow', () => new Promise<DataPoint>(() => undefined));
    const good = new StubProvider('good', async () => livePoint(28, recent(0)));
    const { chain } = setup([hanging, good], { timeoutMs: 20 });
    expect((await chain.wholesale(texas)).point).toMatchObject({ value: 28, isLive: true });
  });

  it('never throws: an unexpected provider error becomes a fallback and its message is not echoed', async () => {
    const buggy = new StubProvider('buggy', () => Promise.reject(new TypeError('cannot read https://api.example/?api_key=SECRET_KEY_XYZ')));
    const throwsSync = new StubProvider('sync');
    throwsSync.getWholesalePrice = () => {
      throw new Error('SECRET_KEY_XYZ exploded synchronously');
    };
    const { chain } = setup([buggy, throwsSync]);
    const result = await chain.wholesale(texas);
    expect(result).toMatchObject({ via: 'seeded', degraded: true });
    expect(result.point.isLive).toBe(false);
    expect(result.point.note).toContain('buggy: unexpected error; sync: unexpected error');
    expect(JSON.stringify(result)).not.toContain('SECRET_KEY_XYZ');

    // Every entry point answers for a known region/symbol, whatever the providers do.
    const { chain: broken } = setup([buggy, throwsSync]);
    await expect(broken.getRetailRate(texas, 'commercial')).resolves.toMatchObject({ value: 8.9, isLive: false });
    await expect(broken.getWholesalePrice(texas)).resolves.toMatchObject({ isLive: false });
    await expect(broken.getCommodity('gas')).resolves.toMatchObject({ value: 3.2, isLive: false });
    await expect(broken.getGridMix(texas)).resolves.toMatchObject({ isLive: false });
    await expect(broken.getHistory({ kind: 'commodity', id: 'gas', days: 30 })).resolves.toMatchObject({ isLive: false });
  });

  it('pauses calls to a failing upstream for a minute, then tries again', async () => {
    const live = new StubProvider('iso', failing('iso', 'http', 'HTTP 500'));
    const { chain, clock } = setup([live]);
    await chain.wholesale(texas);
    await chain.wholesale(texas);
    clock.advance(59_000);
    const paused = await chain.wholesale(texas);
    expect(live.calls).toBe(1);
    expect(paused.point.note).toContain('iso: HTTP 500'); // the reason is still reported while paused
    expect(paused.degraded).toBe(true);
    clock.advance(2_000);
    await chain.wholesale(texas);
    expect(live.calls).toBe(2);
    await chain.wholesale(arizona); // the pause is per key: another region is still tried
    expect(live.calls).toBe(3);
  });

  it('concurrent identical requests share one upstream call', async () => {
    const live = new StubProvider('iso', async () => livePoint(41.5, recent(0)));
    const { chain } = setup([live]);
    const results = await Promise.all([chain.wholesale(texas), chain.wholesale(texas), chain.wholesale(texas)]);
    expect(live.calls).toBe(1);
    expect(results.map((r) => r.point.value)).toEqual([41.5, 41.5, 41.5]);
  });

  it('keeps separate cache entries per region, sector and symbol', async () => {
    let n = 0;
    const live = new StubProvider('eia', async () => livePoint(++n, '2026-09', 'cents/kWh'));
    const { chain, cache } = setup([live]);
    const values = [
      (await chain.retail(texas, 'industrial')).point.value,
      (await chain.retail(texas, 'commercial')).point.value,
      (await chain.retail(arizona, 'industrial')).point.value,
      (await chain.retail(texas, 'industrial')).point.value,
    ];
    expect(values).toEqual([1, 2, 3, 1]);
    expect(cache.size).toBe(3);
  });

  it('grid mix: uses a provider that serves it, skips one that does not, else the seed', async () => {
    const withoutMix: MarketDataProvider = {
      id: 'nomix',
      getRetailRate: failing('nomix', 'unsupported', 'x'),
      getWholesalePrice: failing('nomix', 'unsupported', 'x'),
      getCommodity: failing('nomix', 'unsupported', 'x'),
      getHistory: () => Promise.reject(new ProviderUnavailable('nomix', 'unsupported', 'x')),
    };
    const withMix = new StubProvider('eia');
    withMix.mix = async () => livePoint({ gas: 0.6, wind: 0.4 }, recent(HOUR), 'share of generation');
    expect((await setup([withoutMix, withMix]).chain.gridMix(texas)).point).toMatchObject({ value: { gas: 0.6, wind: 0.4 }, isLive: true, isStale: false });
    const seeded = await setup([withoutMix]).chain.gridMix(texas);
    expect(seeded).toMatchObject({ via: 'seeded', degraded: false });
    expect(seeded.point.isLive).toBe(false);
  });
});

describe('MarketChain: freshness windows', () => {
  it('uses the windows from the brief', () => {
    expect(FRESHNESS_WINDOW_MS).toMatchObject({ wholesale: 2 * HOUR, dailySeries: 4 * DAY, monthlySeries: 100 * DAY });
  });

  const wholesaleAt = async (asOf: string) => (await setup([new StubProvider('iso', async () => livePoint(40, asOf))]).chain.wholesale(texas)).point;
  const commodityAt = async (asOf: string) => (await setup([new StubProvider('eia', async () => livePoint(3.4, asOf, '$/MMBtu'))]).chain.commodity('gas')).point;
  const retailAt = async (asOf: string) => (await setup([new StubProvider('eia', async () => livePoint(6.7, asOf, 'cents/kWh'))]).chain.retail(texas, 'industrial')).point;

  it('a wholesale reading older than 2 h is live but stale (DELAYED), even on a successful fetch', async () => {
    expect(await wholesaleAt(recent(119 * 60_000))).toMatchObject({ isLive: true, isStale: false });
    const old = await wholesaleAt(recent(3 * HOUR));
    expect(old).toMatchObject({ value: 40, isLive: true, isStale: true });
    expect(old.note).toBe('delayed: the latest reading is 3 h old');
    expect(badgeOf(old)).toBe('DELAYED');
  });

  it('a daily commodity older than 4 days is stale; age counts from the end of the day', async () => {
    // "Now" is 2026-12-15 18:00Z. The 12-11 reading ended at 12-12 00:00Z: 3.75 days ago.
    expect(await commodityAt('2026-12-11')).toMatchObject({ isLive: true, isStale: false });
    const old = await commodityAt('2026-12-10'); // ended 4.75 days ago
    expect(old).toMatchObject({ isLive: true, isStale: true });
    expect(old.note).toBe('delayed: the latest reading is 5 days old');
  });

  it('a monthly series older than 100 days is stale; age counts from the end of the month', async () => {
    // 2026-09 ended on 10-01: 75 days before "now". 2026-08 ended on 09-01: 105 days.
    expect(await retailAt('2026-09')).toMatchObject({ isLive: true, isStale: false });
    expect(await retailAt('2026-08')).toMatchObject({ isLive: true, isStale: true });
    expect(await commodityAt('2026-09')).toMatchObject({ isStale: false }); // a monthly commodity uses the monthly window
    expect(await commodityAt('2026-08')).toMatchObject({ isStale: true });
  });

  it('a cached reading turns stale as the clock moves past its window', async () => {
    const live = new StubProvider('eia', async () => livePoint(3.4, '2026-12-14', '$/MMBtu'));
    const { chain, clock } = setup([live]);
    expect((await chain.commodity('gas')).point.isStale).toBe(false);
    clock.advance(5 * 60_000); // within the 15 minute TTL
    expect((await chain.commodity('gas')).point.isStale).toBe(false);
    live.commodity = async () => livePoint(3.4, '2026-12-14', '$/MMBtu'); // upstream has nothing newer
    clock.advance(4 * DAY);
    expect((await chain.commodity('gas')).point).toMatchObject({ isLive: true, isStale: true });
  });

  it('a live reading with an unreadable time is flagged rather than trusted', async () => {
    expect(await wholesaleAt('sometime')).toMatchObject({ isLive: true, isStale: true, note: 'delayed: the time of the latest reading is unknown' });
  });

  it('never flags the seeded baseline as stale', async () => {
    const { chain, clock } = setup([]);
    clock.advance(400 * DAY);
    expect((await chain.wholesale(texas)).point).toMatchObject({ isLive: false, isStale: false });
  });
});

describe('MarketChain: history', () => {
  const dailyHistory = (n: number): HistoryPoint[] =>
    Array.from({ length: n }, (_, i) => ({ t: new Date(NOW - (n - 1 - i) * DAY).toISOString().slice(0, 10), value: 3 + i / 1000 }));

  it('fetches the full window once, caches it, and trims it to the requested days', async () => {
    const live = new StubProvider('eia');
    const requested: number[] = [];
    live.history = async (req) => {
      requested.push(req.days);
      return livePoint(dailyHistory(500), '2026-12-15', '$/MMBtu');
    };
    const { chain, cache } = setup([live]);
    const month = await chain.history({ kind: 'commodity', id: 'gas', days: 30 });
    const year = await chain.history({ kind: 'commodity', id: 'gas', days: 365 });
    expect(requested).toEqual([365]); // one upstream call, always for the full window
    expect(cache.size).toBe(1);
    expect(month.point.value).toHaveLength(31);
    expect(month.point.value[30]!.t).toBe('2026-12-15');
    expect(year.point.value).toHaveLength(366);
    expect(year.point).toMatchObject({ isLive: true, isStale: false, unit: '$/MMBtu' });
    expect(year.via).toBe('cache');
  });

  it('falls back to the simulated history for exactly the requested days', async () => {
    const { chain } = setup([new StubProvider('eia', failing('eia', 'http', 'HTTP 500'))]);
    const result = await chain.history({ kind: 'commodity', id: 'gas', days: 30 });
    expect(result).toMatchObject({ via: 'seeded', degraded: false }); // the stub declines history: nothing failed
    expect(result.point.value).toHaveLength(30);
    expect(result.point).toMatchObject({ isLive: false });
    expect(result.point.note).toContain('simulated history');
  });

  it('applies the wholesale window to wholesale history and the monthly window to retail history', async () => {
    const live = new StubProvider('iso');
    live.history = async (req) =>
      req.kind === 'wholesale'
        ? livePoint([{ t: recent(5 * HOUR), value: 30 }, { t: recent(4 * HOUR), value: 31 }], recent(4 * HOUR))
        : livePoint([{ t: '2026-08', value: 6.5 }, { t: '2026-09', value: 6.7 }], '2026-09', 'cents/kWh');
    const { chain } = setup([live]);
    expect((await chain.history({ kind: 'wholesale', id: 'texas', days: 365 })).point).toMatchObject({ isLive: true, isStale: true });
    const retail = await chain.history({ kind: 'retail', id: 'texas', days: 365 });
    expect(retail.point).toMatchObject({ isLive: true, isStale: false });
    expect(retail.point.value).toHaveLength(2);
  });

  it('keeps industrial and commercial retail history apart and defaults to industrial', async () => {
    const live = new StubProvider('eia');
    const sectors: (string | undefined)[] = [];
    live.history = async (req) => {
      sectors.push(req.sector);
      return livePoint([{ t: '2026-09', value: req.sector === 'commercial' ? 9 : 6 }], '2026-09', 'cents/kWh');
    };
    const { chain } = setup([live]);
    expect((await chain.history({ kind: 'retail', id: 'texas', days: 365 })).point.value[0]!.value).toBe(6);
    expect((await chain.history({ kind: 'retail', id: 'texas', sector: 'commercial', days: 365 })).point.value[0]!.value).toBe(9);
    expect((await chain.history({ kind: 'retail', id: 'texas', sector: 'industrial', days: 365 })).via).toBe('cache');
    expect(sectors).toEqual(['industrial', 'commercial']);
  });
});
