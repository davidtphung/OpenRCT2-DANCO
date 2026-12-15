// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Contract tests for EIAProvider against SYNTHETIC fixtures shaped like the documented EIA API v2
// responses (see fixtures/README.md). They check request construction and parsing, not the live API.

import { describe, expect, it } from 'vitest';
import { ProviderUnavailable } from '../../server/market/errors.js';
import { EIAProvider } from '../../server/market/providers/eia.js';
import fuelTypeFixture from './fixtures/eia-fuel-type.ERCO.json';
import gasFixture from './fixtures/eia-natural-gas-daily.RNGWHHD.json';
import retailFixture from './fixtures/eia-retail-sales.TX.IND.json';
import { fakeFetch, hangingFetch, jsonResponse, providerDeps, testRegion } from './helpers.js';

const KEY = 'SECRET_EIA_KEY_123';
const texas = testRegion('texas');

/** `key` omitted = configured with KEY; pass undefined or '' explicitly for "no key". */
function provider(respond: Parameters<typeof fakeFetch>[0], ...key: [string | undefined] | []) {
  const fake = fakeFetch(respond);
  return { eia: new EIAProvider(providerDeps(fake.fetch), key.length > 0 ? key[0] : KEY), calls: fake.calls };
}

describe('EIAProvider retail rates', () => {
  it('builds the documented retail-sales query with the key in api_key', async () => {
    const { eia, calls } = provider(() => jsonResponse(retailFixture));
    await eia.getRetailRate(texas, 'industrial');
    expect(calls).toHaveLength(1);
    const { url, method } = calls[0]!;
    expect(method).toBe('GET');
    expect(url.origin).toBe('https://api.eia.gov');
    expect(url.pathname).toBe('/v2/electricity/retail-sales/data/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      frequency: 'monthly',
      'data[0]': 'price',
      'facets[stateid][]': 'TX',
      'facets[sectorid][]': 'IND',
      'sort[0][column]': 'period',
      'sort[0][direction]': 'desc',
      length: '14',
      api_key: KEY,
    });
  });

  it('uses sector code COM for commercial', async () => {
    const { eia, calls } = provider(() => jsonResponse({ response: { data: [{ period: '2026-09', stateid: 'TX', sectorid: 'COM', price: 8.8, 'price-units': 'cents per kilowatt-hour' }] } }));
    const point = await eia.getRetailRate(texas, 'commercial');
    expect(calls[0]!.url.searchParams.get('facets[sectorid][]')).toBe('COM');
    expect(point.value).toBe(8.8);
  });

  it('returns the latest non-null price in cents/kWh (numeric strings accepted) and never the key', async () => {
    const { eia } = provider(() => jsonResponse(retailFixture));
    const point = await eia.getRetailRate(texas, 'industrial');
    // 2026-10 is null (not yet published) so 2026-09, a numeric string "6.71", is the latest.
    expect(point).toMatchObject({ value: 6.71, unit: 'cents/kWh', asOf: '2026-09', isLive: true, isStale: false, source: 'EIA API v2 electricity/retail-sales' });
    expect(point.sourceUrl).toBe('https://www.eia.gov/opendata/browser/electricity/retail-sales');
    expect(JSON.stringify(point)).not.toContain(KEY);
  });

  it('serves the monthly series as retail history, oldest first, nulls skipped', async () => {
    const { eia } = provider(() => jsonResponse(retailFixture));
    const history = await eia.getHistory({ kind: 'retail', id: 'texas', sector: 'industrial', days: 365 });
    expect(history).toMatchObject({ unit: 'cents/kWh', asOf: '2026-09', isLive: true });
    expect(history.value).toHaveLength(13);
    expect(history.value[0]).toEqual({ t: '2025-09', value: 6.44 });
    expect(history.value[12]).toEqual({ t: '2026-09', value: 6.71 });
    expect(history.value.every((p) => typeof p.value === 'number')).toBe(true);
    expect(JSON.stringify(history)).not.toContain(KEY);
  });

  it('reads value and history from one upstream request', async () => {
    const { eia, calls } = provider(() => jsonResponse(retailFixture));
    await Promise.all([eia.getRetailRate(texas, 'industrial'), eia.getHistory({ kind: 'retail', id: 'texas', sector: 'industrial', days: 365 })]);
    expect(calls).toHaveLength(1);
  });

  it('ignores rows for another state or sector (a facet that was not applied) rather than mislabel them', async () => {
    const rows = [
      { period: '2026-09', stateid: 'CA', sectorid: 'IND', price: 21.0 },
      { period: '2026-09', stateid: 'TX', sectorid: 'RES', price: 14.0 },
      { period: '2026-08', stateid: 'TX', sectorid: 'IND', price: 7.02 },
    ];
    const { eia } = provider(() => jsonResponse({ response: { data: rows } }));
    expect(await eia.getRetailRate(texas, 'industrial')).toMatchObject({ value: 7.02, asOf: '2026-08' });
  });

  it('refuses a price in an unexpected unit', async () => {
    const { eia } = provider(() => jsonResponse({ response: { data: [{ period: '2026-09', price: 67.1, 'price-units': 'dollars per megawatthour' }] } }));
    await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
  });
});

describe('EIAProvider commodities', () => {
  it('builds the series query from data/commodities.json `live` (route + series id)', async () => {
    const { eia, calls } = provider(() => jsonResponse(gasFixture));
    await eia.getCommodity('gas');
    const { url } = calls[0]!;
    expect(url.origin + url.pathname).toBe('https://api.eia.gov/v2/natural-gas/pri/fut/data/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      frequency: 'daily',
      'data[0]': 'value',
      'facets[series][]': 'RNGWHHD',
      'sort[0][column]': 'period',
      'sort[0][direction]': 'desc',
      length: '365',
      api_key: KEY,
    });
  });

  it('returns the latest daily value in the unit from commodities.json', async () => {
    const { eia } = provider(() => jsonResponse(gasFixture));
    const point = await eia.getCommodity('gas');
    expect(point).toMatchObject({ value: 3.41, unit: '$/MMBtu', asOf: '2026-12-14', isLive: true, isStale: false, source: 'EIA API v2 natural-gas/pri/fut (RNGWHHD)' });
    expect(point.note).toBeUndefined(); // upstream '$/MMBTU' is the same unit
    expect(JSON.stringify(point)).not.toContain(KEY);
  });

  it('serves the daily history oldest first, skipping null rows and parsing numeric strings', async () => {
    const { eia, calls } = provider(() => jsonResponse(gasFixture));
    const history = await eia.getHistory({ kind: 'commodity', id: 'gas', days: 365 });
    expect(history.value).toHaveLength(11); // 12 rows, one null
    expect(history.value[0]).toEqual({ t: '2025-12-15', value: 2.95 });
    expect(history.value.find((p) => p.t === '2026-12-11')?.value).toBe(3.38);
    expect(history.value.some((p) => p.t === '2026-12-10')).toBe(false);
    expect(history.asOf).toBe('2026-12-14');
    await eia.getCommodity('gas');
    expect(calls).toHaveLength(1);
  });

  it('notes an upstream unit that differs from ours', async () => {
    const { eia } = provider(() => jsonResponse({ response: { data: [{ period: '2026-12-14', series: 'RNGWHHD', value: 3.4, units: '$/GJ' }] } }));
    expect((await eia.getCommodity('gas')).note).toBe('upstream unit: $/GJ');
  });

  it('declines symbols that have no EIA series, without calling fetch', async () => {
    const { eia, calls } = provider(() => jsonResponse(gasFixture));
    for (const symbol of ['coal', 'lithium', 'unobtainium']) {
      await expect(eia.getCommodity(symbol)).rejects.toMatchObject({ reason: 'unsupported' });
      await expect(eia.getHistory({ kind: 'commodity', id: symbol, days: 30 })).rejects.toMatchObject({ reason: 'unsupported' });
    }
    expect(calls).toHaveLength(0);
  });
});

describe('EIAProvider grid mix', () => {
  it('builds the fuel-type query for the balancing authority', async () => {
    const { eia, calls } = provider(() => jsonResponse(fuelTypeFixture));
    await eia.getGridMix(texas);
    const { url } = calls[0]!;
    expect(url.origin + url.pathname).toBe('https://api.eia.gov/v2/electricity/rto/fuel-type-data/data/');
    expect(url.searchParams.get('frequency')).toBe('hourly');
    expect(url.searchParams.get('data[0]')).toBe('value');
    expect(url.searchParams.get('facets[respondent][]')).toBe('ERCO');
    expect(url.searchParams.get('sort[0][direction]')).toBe('desc');
    expect(url.searchParams.get('api_key')).toBe(KEY);
  });

  it('takes the latest hour with data, maps fuel codes and normalises to shares', async () => {
    const { eia } = provider(() => jsonResponse(fuelTypeFixture));
    const mix = await eia.getGridMix(texas);
    // Hour 17 is all null, so hour 16 is used. Total 50,000 MWh: the battery row (-800) counts as 0,
    // SNB is added to solar, OTH goes to `other`.
    expect(mix.value).toEqual({ gas: 0.44, coal: 0.14, nuclear: 0.1, solar: 0.13, wind: 0.18, hydro: 0.002, geothermal: 0, other: 0.008 });
    expect(Object.values(mix.value).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(mix).toMatchObject({ asOf: '2026-12-15T16:00:00Z', isLive: true, isStale: false, source: 'EIA API v2 electricity/rto/fuel-type-data (ERCO)' });
    expect(mix.note).toContain('whole ERCO balancing authority');
    expect(JSON.stringify(mix)).not.toContain(KEY);
  });

  it('treats unknown and hostile fuel codes as `other`', async () => {
    const rows = [
      { period: '2026-12-15T16', respondent: 'ERCO', fueltype: 'NG', value: 50 },
      { period: '2026-12-15T16', respondent: 'ERCO', fueltype: 'constructor', value: 30 },
      { period: '2026-12-15T16', respondent: 'ERCO', fueltype: 'XYZ', value: 20 },
    ];
    const { eia } = provider(() => jsonResponse({ response: { data: rows } }));
    expect((await eia.getGridMix(texas)).value).toMatchObject({ gas: 0.5, other: 0.5 });
  });

  it('fails when no hour has any generation', async () => {
    const rows = [{ period: '2026-12-15T16', respondent: 'ERCO', fueltype: 'NG', value: null }, { period: '2026-12-15T16', respondent: 'PJM', fueltype: 'NG', value: 5 }];
    const { eia } = provider(() => jsonResponse({ response: { data: rows } }));
    await expect(eia.getGridMix(texas)).rejects.toMatchObject({ reason: 'malformed' });
  });
});

describe('EIAProvider failures', () => {
  it('does not serve wholesale prices (EIA has no LMPs)', async () => {
    const { eia, calls } = provider(() => jsonResponse(retailFixture));
    await expect(eia.getWholesalePrice(texas)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'unsupported' });
    await expect(eia.getHistory({ kind: 'wholesale', id: 'texas', days: 30 })).rejects.toMatchObject({ reason: 'unsupported' });
    expect(calls).toHaveLength(0);
  });

  it('missing key -> ProviderUnavailable without calling fetch', async () => {
    for (const key of [undefined, '']) {
      const { eia, calls } = provider(() => jsonResponse(retailFixture), key);
      await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'missing-key', message: 'eia: missing EIA_API_KEY' });
      await expect(eia.getCommodity('gas')).rejects.toMatchObject({ reason: 'missing-key' });
      await expect(eia.getGridMix(texas)).rejects.toMatchObject({ reason: 'missing-key' });
      await expect(eia.getHistory({ kind: 'retail', id: 'texas', days: 365 })).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(calls).toHaveLength(0);
    }
  });

  it.each([429, 500, 403])('HTTP %i -> ProviderUnavailable that does not leak the key', async (status) => {
    const { eia } = provider(() => jsonResponse({ error: `bad key ${KEY}` }, status));
    const err: unknown = await eia.getRetailRate(texas, 'industrial').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderUnavailable);
    expect(err).toMatchObject({ reason: 'http', message: `eia: HTTP ${status}` });
    expect(String(err)).not.toContain(KEY);
  });

  it.each([
    ['an empty object', {}],
    ['response.data that is not an array', { response: { data: 'nope' } }],
    ['no rows', { response: { data: [] } }],
    ['only unusable rows', { response: { data: [null, 7, { period: '2026-09', price: null }, { period: 'September', price: 6.7 }, { price: 6.7 }] } }],
  ])('malformed payload (%s) -> ProviderUnavailable', async (_label, payload) => {
    const { eia } = provider(() => jsonResponse(payload));
    await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
    await expect(eia.getCommodity('gas')).rejects.toMatchObject({ reason: 'malformed' });
    await expect(eia.getGridMix(texas)).rejects.toMatchObject({ reason: 'malformed' });
  });

  it('a body that is not JSON -> ProviderUnavailable', async () => {
    const { eia } = provider(() => new Response('<html>maintenance</html>', { status: 200 }));
    await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'malformed' });
  });

  it('a network error -> ProviderUnavailable without the request URL (which carries the key)', async () => {
    const { eia } = provider((call) => {
      throw new TypeError(`fetch failed for ${call.url.toString()}`, { cause: { code: 'ENOTFOUND' } });
    });
    const err: unknown = await eia.getRetailRate(texas, 'industrial').catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'ProviderUnavailable', reason: 'network', message: 'eia: network error (ENOTFOUND)' });
    expect(String(err)).not.toContain(KEY);
  });

  it('a request that never answers times out', async () => {
    const eia = new EIAProvider(providerDeps(hangingFetch, { timeoutMs: 20 }), KEY);
    await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'timeout', message: 'eia: timed out after 20 ms' });
  });

  it('a failed request is not memoised: the next call tries again', async () => {
    let attempt = 0;
    const { eia, calls } = provider(() => (attempt++ === 0 ? jsonResponse({}, 500) : jsonResponse(retailFixture)));
    await expect(eia.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'http' });
    expect((await eia.getRetailRate(texas, 'industrial')).value).toBe(6.71);
    expect(calls).toHaveLength(2);
  });
});
