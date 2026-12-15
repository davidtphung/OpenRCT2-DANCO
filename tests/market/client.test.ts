// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Browser client: seeded/fixed snapshots, fetchSnapshot's fall-back-never-reject contract,
// the snapshot badge, and agreement between the offline snapshot and the server's seeded answer.

import { describe, expect, it } from 'vitest';
import commoditiesJson from '@data/commodities.json';
import regionsJson from '@data/regions.json';
import { handleMarketRequest } from '../../server/market/handler.js';
import { fetchSnapshot, fixedSnapshot, seasonalFactors, seededSnapshot, snapshotBadge, trendPct } from '../../src/market/client.js';
import type { DataPoint, MarketSnapshot } from '../../src/market/types.js';
import { fakeFetch, hangingFetch, jsonResponse } from './helpers.js';

const SYMBOLS = commoditiesJson.commodities.map((c) => c.symbol);
const SEED_DATE = regionsJson._meta.seedDate;
const texas = regionsJson.regions.find((r) => r.id === 'texas')!;

function allPoints(s: MarketSnapshot): DataPoint<unknown>[] {
  return [s.retailIndustrial, s.retailCommercial, s.wholesale, s.gridMix, s.carbonIntensity, ...Object.values(s.commodities), ...Object.values(s.history)];
}

/** The real handler with no keys, as the browser would reach it. */
// Upstream data sources are unreachable here, so the server falls back to its seed data
// (keyless sources such as ERCOT's public page would otherwise answer live).
const offlineUpstream = (() => Promise.reject(new TypeError('offline'))) as typeof fetch;
const server = fakeFetch((call) => handleMarketRequest(new Request(call.url), {}, { fetch: offlineUpstream }));

describe('seededSnapshot / fixedSnapshot', () => {
  it('is deterministic and covers every commodity symbol (not the derived goods)', () => {
    const s = seededSnapshot('texas');
    expect(s).toEqual(seededSnapshot('texas'));
    expect(Object.keys(s.commodities)).toEqual(SYMBOLS);
    for (const d of commoditiesJson.derived) expect(s.commodities[d.symbol]).toBeUndefined();
    expect(Object.keys(s.history).sort()).toEqual([...SYMBOLS, 'retailIndustrial', 'wholesale'].sort());
    expect(s).toMatchObject({ regionId: 'texas', fetchedAt: `${SEED_DATE}T00:00:00.000Z` });
    expect(s.retailIndustrial.value).toBe(texas.market.retailIndustrialCents);
    expect(s.wholesale.value).toBe(texas.market.wholesaleUsdMWh);
    for (const p of allPoints(s)) expect(p).toMatchObject({ isLive: false, isStale: false });
    expect(snapshotBadge(s)).toBe('OFFLINE');
    expect(() => seededSnapshot('atlantis')).toThrow(RangeError);
  });

  it('accepts a source label override', () => {
    for (const p of allPoints(seededSnapshot('texas', { source: 'Classroom pack' }))) expect(p.source).toBe('Classroom pack');
  });

  it('fixedSnapshot has the same numbers, a frozen-scenario label, and is flagged not live', () => {
    const fixed = fixedSnapshot('texas');
    const seeded = seededSnapshot('texas');
    for (const p of allPoints(fixed)) {
      expect(p.source).toBe(`Fixed scenario snapshot (seed data ${SEED_DATE})`);
      expect(p.isLive).toBe(false);
    }
    expect(allPoints(fixed).map((p) => p.value)).toEqual(allPoints(seeded).map((p) => p.value));
    expect(fixed.trends).toEqual(seeded.trends);
    expect(snapshotBadge(fixed)).toBe('OFFLINE');
  });
});

describe('fetchSnapshot', () => {
  it('returns the server snapshot, which with no keys carries the same numbers as the offline one', async () => {
    const s = await fetchSnapshot('texas', { fetch: server.fetch, baseUrl: 'https://game.example/' });
    const lastCall = server.calls[server.calls.length - 1]!;
    expect(lastCall.url.toString()).toBe('https://game.example/api/market/snapshot?region=texas');
    const offline = seededSnapshot('texas');
    expect(s.fetchedAt).not.toBe(offline.fetchedAt); // it really came from the server
    expect(allPoints(s).map((p) => [p.value, p.unit, p.asOf, p.source, p.isLive, p.isStale])).toEqual(
      allPoints(offline).map((p) => [p.value, p.unit, p.asOf, p.source, p.isLive, p.isStale]),
    );
    expect(s.trends).toEqual(offline.trends);
    expect(Object.keys(s.commodities)).toEqual(SYMBOLS);
  });

  it('defaults to a relative /api/market/snapshot URL', async () => {
    const fake = fakeFetch(() => new Response('', { status: 404 }));
    await fetchSnapshot('nova', { fetch: fake.fetch });
    expect(fake.calls[0]!.url.pathname + fake.calls[0]!.url.search).toBe('/api/market/snapshot?region=nova');
  });

  it.each<[string, typeof fetch, string, number?]>([
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch')), 'network error'],
    ['a 404 on static hosting', fakeFetch(() => new Response('<html>Not found</html>', { status: 404 })).fetch, 'HTTP 404'],
    ['a 500', fakeFetch(() => jsonResponse({ error: 'x' }, 500)).fetch, 'HTTP 500'],
    ['invalid JSON (an SPA index.html served with 200)', fakeFetch(() => new Response('<!doctype html><html></html>')).fetch, 'invalid JSON'],
    ['JSON of the wrong shape', fakeFetch(() => jsonResponse({ regionId: 'texas' })).fetch, 'unexpected response shape'],
    ['a snapshot for another region', fakeFetch(() => jsonResponse(seededSnapshot('nova'))).fetch, 'unexpected response shape'],
    ['a timeout', hangingFetch, 'timeout after 20 ms', 20],
  ])('falls back to the seeded snapshot on %s, and says so', async (_label, fetchFn, reason, timeoutMs) => {
    const s = await fetchSnapshot('texas', { fetch: fetchFn, timeoutMs });
    const offline = seededSnapshot('texas');
    expect(allPoints(s).map((p) => p.value)).toEqual(allPoints(offline).map((p) => p.value));
    for (const p of allPoints(s)) {
      expect(p.isLive).toBe(false);
      expect(p.note).toContain(`offline: market API unavailable (${reason})`);
    }
    expect(snapshotBadge(s)).toBe('OFFLINE');
  });

  it('rejects only for a region that does not exist (a programming error), without calling the network', async () => {
    const fake = fakeFetch(() => jsonResponse({}));
    await expect(fetchSnapshot('atlantis', { fetch: fake.fetch })).rejects.toBeInstanceOf(RangeError);
    expect(fake.calls).toHaveLength(0);
  });
});

describe('snapshotBadge', () => {
  const live = { isLive: true, isStale: false };
  const delayed = { isLive: true, isStale: true };

  it('is LIVE when wholesale or the industrial retail rate is LIVE', () => {
    const s = seededSnapshot('texas');
    expect(snapshotBadge({ ...s, wholesale: { ...s.wholesale, ...live } })).toBe('LIVE');
    expect(snapshotBadge({ ...s, retailIndustrial: { ...s.retailIndustrial, ...live } })).toBe('LIVE');
    expect(snapshotBadge({ ...s, wholesale: { ...s.wholesale, ...delayed }, retailIndustrial: { ...s.retailIndustrial, ...live } })).toBe('LIVE');
  });

  it('is DELAYED when something is live but neither headline number is LIVE', () => {
    const s = seededSnapshot('texas');
    expect(snapshotBadge({ ...s, wholesale: { ...s.wholesale, ...delayed } })).toBe('DELAYED');
    expect(snapshotBadge({ ...s, commodities: { ...s.commodities, gas: { ...s.commodities['gas']!, ...live } } })).toBe('DELAYED');
    expect(snapshotBadge({ ...s, retailCommercial: { ...s.retailCommercial, ...live } })).toBe('DELAYED');
  });

  it('is OFFLINE when nothing is live', () => {
    expect(snapshotBadge(seededSnapshot('texas'))).toBe('OFFLINE');
  });
});

describe('trendPct and seasonalFactors (re-exported by the client)', () => {
  it('compute trends and seasonality from a snapshot history', () => {
    const history = seededSnapshot('texas').history['wholesale']!.value;
    const last = history[history.length - 1]!.value;
    expect(trendPct(history, 7)).toBeCloseTo((last - history[history.length - 8]!.value) / history[history.length - 8]!.value, 12);
    expect(trendPct(history.slice(-5), 30)).toBeNull();
    expect(trendPct([{ t: '2026-01-01', value: 100 }, { t: '2026-01-08', value: 110 }], 7)).toBeCloseTo(0.1, 12);
    const factors = seasonalFactors(history);
    expect(factors).toHaveLength(12);
    expect(factors.reduce((a, b) => a + b, 0) / 12).toBeCloseTo(1, 10);
    expect(factors[6]).toBeGreaterThan(factors[3]!); // the simulated summer bump: July above April
    expect(seasonalFactors(history.slice(-60))).toEqual(Array.from({ length: 12 }, () => 1));
  });
});
