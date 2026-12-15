// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Contract tests for FredProvider against a SYNTHETIC fixture shaped like the documented
// fred/series/observations response (see fixtures/README.md). Not a test of the live API.

import { describe, expect, it } from 'vitest';
import { ProviderUnavailable } from '../../server/market/errors.js';
import { FredProvider } from '../../server/market/providers/fred.js';
import { parseSeedData } from '../../src/market/seeded.js';
import coalFixture from './fixtures/fred-observations.PCOALAUUSDM.json';
import { fakeFetch, hangingFetch, jsonResponse, providerDeps, testRegion } from './helpers.js';

const KEY = 'SECRET_FRED_KEY_456';

/** `key` omitted = configured with KEY; pass undefined or '' explicitly for "no key". */
function provider(respond: Parameters<typeof fakeFetch>[0], ...key: [string | undefined] | []) {
  const fake = fakeFetch(respond);
  return { fred: new FredProvider(providerDeps(fake.fetch), key.length > 0 ? key[0] : KEY), calls: fake.calls };
}

describe('FredProvider', () => {
  it('builds the documented observations query with the key in api_key', async () => {
    const { fred, calls } = provider(() => jsonResponse(coalFixture));
    await fred.getCommodity('coal');
    expect(calls).toHaveLength(1);
    const { url, method } = calls[0]!;
    expect(method).toBe('GET');
    expect(url.origin + url.pathname).toBe('https://api.stlouisfed.org/fred/series/observations');
    expect(Object.fromEntries(url.searchParams)).toEqual({ series_id: 'PCOALAUUSDM', api_key: KEY, file_type: 'json', sort_order: 'desc', limit: '14' });
  });

  it("returns the latest observation, skipping '.' (missing) values, with the proxy text as note", async () => {
    const { fred } = provider(() => jsonResponse(coalFixture));
    const point = await fred.getCommodity('coal');
    // 2026-11-01 is "." so 2026-10-01 ("131.25", a string) is the latest. Monthly series are labelled YYYY-MM.
    expect(point).toEqual({
      value: 131.25,
      unit: '$/short ton',
      asOf: '2026-10',
      source: 'FRED series PCOALAUUSDM',
      sourceUrl: 'https://fred.stlouisfed.org/series/PCOALAUUSDM',
      isLive: true,
      isStale: false,
      note: 'proxy: Australian thermal coal, $/metric ton (global benchmark, not a US delivered price)',
    });
    expect(JSON.stringify(point)).not.toContain(KEY);
  });

  it('serves the history oldest first without the missing months', async () => {
    const { fred, calls } = provider(() => jsonResponse(coalFixture));
    const history = await fred.getHistory({ kind: 'commodity', id: 'coal', days: 365 });
    expect(history.value).toHaveLength(12); // 14 observations, two are "."
    expect(history.value[0]).toEqual({ t: '2025-10', value: 125 });
    expect(history.value[11]).toEqual({ t: '2026-10', value: 131.25 });
    expect(history.value.some((p) => p.t === '2026-07' || p.t === '2026-11')).toBe(false);
    expect(history).toMatchObject({ asOf: '2026-10', unit: '$/short ton', isLive: true, note: expect.stringContaining('proxy: ') });
    await fred.getCommodity('coal');
    expect(calls).toHaveLength(1); // value and history share one request
    expect(JSON.stringify(history)).not.toContain(KEY);
  });

  it('labels a daily series by day, omits the note without a proxy, and applies an optional scale', async () => {
    const seed = parseSeedData(
      { _meta: { seedDate: '2026-12-15' }, regions: [] },
      { _meta: { seedDate: '2026-12-15' }, commodities: [{ symbol: 'oil', unit: '$/bbl', basePrice: 74, live: { provider: 'fred', series: 'DCOILWTICO', frequency: 'daily', scale: 2 } }] },
    );
    const fake = fakeFetch(() => jsonResponse({ observations: [{ date: '2026-12-14', value: '70.5' }, { date: '2026-12-11', value: '.' }, { date: '2026-12-10', value: 69 }] }));
    const fred = new FredProvider(providerDeps(fake.fetch, { seed: () => seed }), KEY);
    const point = await fred.getCommodity('oil');
    expect(point).toMatchObject({ value: 141, asOf: '2026-12-14', unit: '$/bbl' });
    expect(point.note).toBeUndefined();
    expect(fake.calls[0]!.url.searchParams.get('limit')).toBe('365');
    expect((await fred.getHistory({ kind: 'commodity', id: 'oil', days: 30 })).value).toEqual([{ t: '2026-12-10', value: 138 }, { t: '2026-12-14', value: 141 }]);
  });

  it('declines everything that is not one of its commodities, without calling fetch', async () => {
    const { fred, calls } = provider(() => jsonResponse(coalFixture));
    const texas = testRegion('texas');
    await expect(fred.getCommodity('gas')).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'unsupported' }); // an EIA series
    await expect(fred.getCommodity('lithium')).rejects.toMatchObject({ reason: 'unsupported' }); // live: null
    await expect(fred.getCommodity('unobtainium')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(fred.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(fred.getWholesalePrice(texas)).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(fred.getHistory({ kind: 'wholesale', id: 'texas', days: 30 })).rejects.toMatchObject({ reason: 'unsupported' });
    expect(calls).toHaveLength(0);
  });

  it('missing key -> ProviderUnavailable without calling fetch', async () => {
    for (const key of [undefined, '']) {
      const { fred, calls } = provider(() => jsonResponse(coalFixture), key);
      await expect(fred.getCommodity('coal')).rejects.toMatchObject({ reason: 'missing-key', message: 'fred: missing FRED_API_KEY' });
      await expect(fred.getHistory({ kind: 'commodity', id: 'coal', days: 365 })).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(calls).toHaveLength(0);
    }
  });

  it.each([429, 500, 400])('HTTP %i -> ProviderUnavailable that does not leak the key', async (status) => {
    const { fred } = provider(() => jsonResponse({ error_code: status, error_message: `Bad Request. The value for variable api_key (${KEY}) is not registered.` }, status));
    const err: unknown = await fred.getCommodity('coal').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderUnavailable);
    expect(err).toMatchObject({ reason: 'http', message: `fred: HTTP ${status}` });
    expect(String(err)).not.toContain(KEY);
  });

  it.each([
    ['an empty object', {}],
    ['observations that is not an array', { observations: {} }],
    ['no observations', { observations: [] }],
    ['only missing or unusable observations', { observations: [{ date: '2026-11-01', value: '.' }, { date: 'soon', value: '5' }, { value: '5' }, null, { date: '2026-10-01', value: 'n/a' }] }],
  ])('malformed payload (%s) -> ProviderUnavailable', async (_label, payload) => {
    const { fred } = provider(() => jsonResponse(payload));
    await expect(fred.getCommodity('coal')).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
  });

  it('a body that is not JSON, a network error and a hang all become ProviderUnavailable', async () => {
    await expect(provider(() => new Response('not json')).fred.getCommodity('coal')).rejects.toMatchObject({ reason: 'malformed' });
    const failing = provider((call) => {
      throw new TypeError(`fetch failed ${call.url.toString()}`);
    });
    const err: unknown = await failing.fred.getCommodity('coal').catch((e: unknown) => e);
    expect(err).toMatchObject({ reason: 'network', message: 'fred: network error' });
    expect(String(err)).not.toContain(KEY);
    const hanging = new FredProvider(providerDeps(hangingFetch, { timeoutMs: 20 }), KEY);
    await expect(hanging.getCommodity('coal')).rejects.toMatchObject({ reason: 'timeout' });
  });
});
