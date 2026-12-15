// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// HTTP handler for /api/market/*: every route with no keys (all seeded, OFFLINE) and with keys
// against SYNTHETIC upstream fixtures; validation; cache headers; and the guarantee that no
// configured secret ever appears in a response.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import commoditiesJson from '@data/commodities.json';
import regionsJson from '@data/regions.json';
import { handleMarketRequest } from '../../server/market/handler.js';
import { snapshotBadge } from '../../src/market/client.js';
import { badgeOf } from '../../src/market/types.js';
import type { DataPoint, HistoryPoint, MarketSnapshot } from '../../src/market/types.js';
import fuelTypeFixture from './fixtures/eia-fuel-type.ERCO.json';
import gasFixture from './fixtures/eia-natural-gas-daily.RNGWHHD.json';
import retailFixture from './fixtures/eia-retail-sales.TX.IND.json';
import sppFixture from './fixtures/ercot-spp.HB_NORTH.json';
import tokenFixture from './fixtures/ercot-token.json';
import coalFixture from './fixtures/fred-observations.PCOALAUUSDM.json';
import lmpFixture from './fixtures/pjm-rt-hrl-lmps.DOM.json';
import { NOW, buildZip, fakeFetch, jsonResponse } from './helpers.js';
import type { FetchCall } from './helpers.js';

const SYMBOLS = commoditiesJson.commodities.map((c) => c.symbol);
const REGION_IDS = regionsJson.regions.map((r) => r.id);
const CAISO_CSV = readFileSync(path.join(process.cwd(), 'tests', 'market', 'fixtures', 'caiso-prc-lmp-dam.synthetic.csv'), 'utf8');

const SECRETS = {
  EIA_API_KEY: 'SECRET_EIA_KEY_123',
  FRED_API_KEY: 'SECRET_FRED_KEY_456',
  PJM_API_KEY: 'SECRET_PJM_KEY_321',
  ERCOT_SUBSCRIPTION_KEY: 'SECRET_ERCOT_SUBSCRIPTION_789',
  ERCOT_USERNAME: 'secret.player@example.org',
  ERCOT_PASSWORD: 'SECRET_ERCOT_PASSWORD_000',
};

const ROUTES = [
  '/api/market/health',
  '/api/market/retail?region=texas&sector=industrial',
  '/api/market/retail?region=texas&sector=commercial',
  '/api/market/wholesale?region=texas',
  '/api/market/wholesale?region=nova',
  '/api/market/wholesale?region=california',
  '/api/market/wholesale?region=arizona',
  '/api/market/commodity?symbol=gas',
  '/api/market/commodity?symbol=coal',
  '/api/market/gridmix?region=texas',
  '/api/market/history?kind=retail&id=texas&sector=industrial&days=365',
  '/api/market/history?kind=wholesale&id=texas&days=30',
  '/api/market/history?kind=commodity&id=gas&days=90',
  '/api/market/snapshot?region=texas',
  '/api/market/ratecard?region=texas',
];

/** Answers like the upstream APIs would, from the synthetic fixtures. */
function upstream(call: FetchCall): Response {
  const { host, pathname, searchParams: q } = call.url;
  if (host === 'api.eia.gov' && pathname.includes('retail-sales')) {
    const rows = retailFixture.response.data.map((r) => ({ ...r, stateid: q.get('facets[stateid][]'), sectorid: q.get('facets[sectorid][]') }));
    return jsonResponse({ response: { data: rows } });
  }
  if (host === 'api.eia.gov' && pathname.includes('fuel-type-data')) return jsonResponse(fuelTypeFixture);
  if (host === 'api.eia.gov') return jsonResponse({ response: { data: gasFixture.response.data.map((r) => ({ ...r, series: q.get('facets[series][]') })) } });
  if (host === 'api.stlouisfed.org') return jsonResponse(coalFixture);
  if (host === 'ercotb2c.b2clogin.com') return jsonResponse(tokenFixture);
  if (host === 'api.ercot.com') return jsonResponse(sppFixture);
  if (host === 'api.pjm.com') return jsonResponse(lmpFixture);
  if (host === 'oasis.caiso.com') return new Response(buildZip('PRC_LMP_DAM.csv', CAISO_CSV));
  if (host === 'console.vast.ai') return jsonResponse({ offers: [1.9, 2.1, 2.3, 2.5].map((p) => ({ dph_total: p * 2, num_gpus: 2 })) });
  return new Response('not found', { status: 404 });
}

type Env = Record<string, string | undefined>;
const now = (): number => NOW;

async function get(url: string, env: Env = {}, fetchFn?: typeof fetch): Promise<{ res: Response; text: string; body: unknown }> {
  const res = await handleMarketRequest(new Request(`http://localhost${url}`), env, { fetch: fetchFn ?? fakeFetch(() => new Response('', { status: 500 })).fetch, now });
  const text = await res.text();
  return { res, text, body: JSON.parse(text) as unknown };
}

const point = (body: unknown): DataPoint => body as DataPoint;
const CACHE = (ttl: number): string => `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`;

describe('handleMarketRequest without keys: everything is the seeded baseline', () => {
  it('answers every route with JSON, CORS and a cache header', async () => {
    const env: Env = {};
    const upstreamCalls = fakeFetch(upstream);
    for (const url of ROUTES.filter((u) => !u.includes('california'))) {
      const { res } = await get(url, env, upstreamCalls.fetch);
      expect(res.status, url).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
      expect(res.headers.get('cache-control'), url).toMatch(url.includes('health') ? /^no-store$/ : /^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
    }
    // No key, no keyed upstream request. Keyless sources (CAISO, Vast.ai GPU prices) may still be called.
    expect(upstreamCalls.calls.filter((c) => !/caiso|vast|www\.ercot\.com/.test(String(c.url ?? c)))).toHaveLength(0);
  });

  it('health reports provider configuration, never keys', async () => {
    expect((await get('/api/market/health')).body).toEqual({
      ok: true,
      time: new Date(NOW).toISOString(),
      providers: { eia: 'missing-key', fred: 'missing-key', ercot: 'missing-key', pjm: 'missing-key', caiso: 'no-key-needed', vast: 'no-key-needed', openrouter: 'missing-key' },
      cache: { entries: 0 },
    });
  });

  it('retail, wholesale, commodity and gridmix serve labelled seed values with the TTL of their kind', async () => {
    const texas = regionsJson.regions.find((r) => r.id === 'texas')!;
    const retail = await get('/api/market/retail?region=texas&sector=commercial');
    expect(retail.body).toMatchObject({ value: texas.market.retailCommercialCents, unit: 'cents/kWh', isLive: false, isStale: false, source: 'Seeded baseline (data/regions.json, ILLUSTRATIVE)', asOf: regionsJson._meta.seedDate });
    expect(point(retail.body).note).toContain('eia: missing EIA_API_KEY');
    expect(retail.res.headers.get('cache-control')).toBe(CACHE(86400));
    expect(point((await get('/api/market/retail?region=texas')).body).value).toBe(texas.market.retailIndustrialCents); // sector defaults to industrial

    // Virginia (PJM) has no keyless wholesale source, so it shows the seeded value with the normal TTL.
    // (Texas would try ERCOT's public page first.)
    const nova = regionsJson.regions.find((r) => r.id === 'nova')!;
    const wholesale = await get('/api/market/wholesale?region=nova');
    expect(wholesale.body).toMatchObject({ value: nova.market.wholesaleUsdMWh, unit: '$/MWh', isLive: false });
    expect(wholesale.res.headers.get('cache-control')).toBe(CACHE(600));
    expect(point((await get('/api/market/wholesale?region=arizona')).body).note).toMatch(/^no ISO in this region: simulated hub proxy/);

    const gas = await get('/api/market/commodity?symbol=gas');
    expect(gas.body).toMatchObject({ value: commoditiesJson.commodities.find((c) => c.symbol === 'gas')!.basePrice, unit: '$/MMBtu', isLive: false, source: 'Seeded baseline (data/commodities.json, ILLUSTRATIVE)' });
    expect(gas.res.headers.get('cache-control')).toBe(CACHE(900));

    const mix = await get('/api/market/gridmix?region=texas');
    expect(mix.body).toMatchObject({ value: texas.gridMix, isLive: false });
    expect(mix.res.headers.get('cache-control')).toBe(CACHE(900));
  });

  it('history serves the simulated series for the requested window', async () => {
    const h = await get('/api/market/history?kind=commodity&id=gas&days=90');
    const body = h.body as DataPoint<HistoryPoint[]>;
    expect(body.value).toHaveLength(90);
    expect(body).toMatchObject({ isLive: false, unit: '$/MMBtu' });
    expect(body.note).toContain('simulated history');
    expect(h.res.headers.get('cache-control')).toBe(CACHE(21600));
    expect(((await get('/api/market/history?kind=wholesale&id=texas')).body as DataPoint<HistoryPoint[]>).value).toHaveLength(365);
    expect(((await get('/api/market/history?kind=retail&id=texas&sector=commercial&days=5000')).body as DataPoint<HistoryPoint[]>).value).toHaveLength(13);
  });

  it('snapshot covers every commodity symbol, is all OFFLINE, and has trends for every history', async () => {
    for (const regionId of REGION_IDS) {
      const s = (await get(`/api/market/snapshot?region=${regionId}`)).body as MarketSnapshot;
      expect(s.regionId).toBe(regionId);
      expect(s.fetchedAt).toBe(new Date(NOW).toISOString());
      expect(Object.keys(s.commodities)).toEqual(SYMBOLS);
      expect(Object.keys(s.history).sort()).toEqual([...SYMBOLS, 'retailIndustrial', 'wholesale'].sort());
      expect(Object.keys(s.trends).sort()).toEqual(Object.keys(s.history).sort());
      const points = [s.retailIndustrial, s.retailCommercial, s.wholesale, s.gridMix, s.carbonIntensity, ...Object.values(s.commodities), ...Object.values(s.history)];
      for (const p of points) expect(badgeOf(p)).toBe('OFFLINE');
      expect(snapshotBadge(s)).toBe('OFFLINE');
      expect(s.carbonIntensity.note).toContain('derived, simplified');
      expect(s.carbonIntensity.unit).toBe('tCO2/MWh');
    }
  });

  it('ratecard has the documented shape', async () => {
    const { body, res } = await get('/api/market/ratecard?region=nova');
    const nova = regionsJson.regions.find((r) => r.id === 'nova')!;
    expect(body).toMatchObject({
      region: { id: 'nova', name: nova.name, state: 'VA', utility: nova.utility, iso: 'PJM', hubLabel: nova.hubLabel },
      retailIndustrial: { value: nova.market.retailIndustrialCents, isLive: false },
      retailCommercial: { value: nova.market.retailCommercialCents },
      wholesale: { value: nova.market.wholesaleUsdMWh },
      gridMix: { isLive: false },
      carbonIntensity: { unit: 'tCO2/MWh' },
      trends: { wholesale: { d7: expect.any(Number), d30: expect.any(Number), d365: expect.any(Number) }, retailIndustrial: { d7: null } },
      capacityMarket: nova.market.capacityMarket,
      demandChargeUsdKwMonth: { value: nova.market.demandChargeUsdKwMonth, unit: '$/kW-month', isLive: false },
      disclaimer: 'Educational simulation. Not financial advice.',
    });
    expect(res.headers.get('cache-control')).toBe(CACHE(600));
  });
});

describe('handleMarketRequest validation and routing', () => {
  it.each([
    '/api/market/retail?region=atlantis',
    '/api/market/retail',
    '/api/market/retail?region=texas&sector=residential',
    '/api/market/wholesale?region=',
    '/api/market/commodity?symbol=unobtainium',
    '/api/market/commodity?symbol=components', // a `derived` good is not a commodity
    '/api/market/commodity?symbol=compute',
    '/api/market/gridmix?region=TEXAS',
    '/api/market/history?kind=weather&id=texas',
    '/api/market/history?kind=commodity&id=texas',
    '/api/market/history?kind=wholesale&id=gas',
    '/api/market/history?kind=commodity&id=gas&days=0',
    '/api/market/history?kind=commodity&id=gas&days=abc',
    '/api/market/snapshot?region=__proto__',
    '/api/market/ratecard',
  ])('400 for %s', async (url) => {
    const { res, body } = await get(url);
    expect(res.status).toBe(400);
    expect(body).toEqual({ error: expect.any(String) });
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it.each(['/api/market/nope', '/api/market', '/api/market/', '/api/market/snapshot/extra?region=texas', '/somewhere/else'])('404 for %s', async (url) => {
    const { res, body } = await get(url);
    expect(res.status).toBe(404);
    expect(body).toEqual({ error: expect.stringContaining('Unknown route') });
  });

  it.each(['POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'])('405 for %s', async (method) => {
    const res = await handleMarketRequest(new Request('http://localhost/api/market/health', { method }), {});
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
  });

  it('accepts the ?route= fallback used by the Vercel rewrite, and a trailing slash', async () => {
    expect((await get('/api/market?route=health')).body).toMatchObject({ ok: true });
    expect(point((await get('/api/market?route=wholesale&region=texas')).body).unit).toBe('$/MWh');
    expect((await get('/api/market/health/')).res.status).toBe(200);
  });
});

describe('handleMarketRequest with keys (synthetic upstream fixtures)', () => {
  it('serves live values through the snapshot and reports LIVE', async () => {
    const fake = fakeFetch(upstream);
    const { res, body } = await get('/api/market/snapshot?region=texas', { ...SECRETS }, fake.fetch);
    const s = body as MarketSnapshot;
    expect(s.retailIndustrial).toMatchObject({ value: 6.71, asOf: '2026-09', isLive: true, isStale: false });
    expect(s.retailCommercial).toMatchObject({ value: 6.71, isLive: true });
    expect(s.wholesale).toMatchObject({ value: 31.25, isLive: true, isStale: false, asOf: '2026-12-15T17:15:00.000Z' });
    expect(s.gridMix).toMatchObject({ isLive: true, value: { gas: 0.44, wind: 0.18 } });
    expect(s.carbonIntensity).toMatchObject({ isLive: true, value: expect.closeTo(0.44 * 0.41 + 0.14 + 0.008 * 0.4, 3) });
    expect(s.commodities['gas']).toMatchObject({ value: 3.41, isLive: true, isStale: false });
    expect(s.commodities['oil']).toMatchObject({ value: 3.41, isLive: true }); // the stub answers every EIA series with the gas fixture
    expect(s.commodities['coal']).toMatchObject({ value: 131.25, isLive: true, note: expect.stringContaining('proxy: ') });
    expect(s.commodities['lithium']).toMatchObject({ isLive: false }); // no live source exists
    expect(s.history['gas']).toMatchObject({ isLive: true });
    expect(s.history['wholesale']!.value).toHaveLength(6);
    expect(s.trends['retailIndustrial']!.d365).toBeCloseTo((6.71 - 6.44) / 6.44, 10);
    expect(snapshotBadge(s)).toBe('LIVE');
    expect(res.headers.get('cache-control')).toBe(CACHE(600));
    // One upstream request per series even though value and history are both asked for.
    expect(fake.calls.filter((c) => c.url.host === 'api.ercot.com')).toHaveLength(1);
    expect(fake.calls.filter((c) => c.url.searchParams.get('facets[series][]') === 'RNGWHHD')).toHaveLength(1);
  });

  it('serves PJM and CAISO wholesale prices for their regions', async () => {
    const env = { ...SECRETS };
    expect((await get('/api/market/wholesale?region=nova', env, fakeFetch(upstream).fetch)).body).toMatchObject({ value: 44.75, isLive: true, isStale: false });
    expect((await get('/api/market/wholesale?region=california', {}, fakeFetch(upstream).fetch)).body).toMatchObject({ value: 41.83, isLive: true, isStale: false });
  });

  it('builds the providers once per env: a second request is served from the in-memory cache', async () => {
    const env = { ...SECRETS };
    const fake = fakeFetch(upstream);
    await get('/api/market/commodity?symbol=gas', env, fake.fetch);
    await get('/api/market/commodity?symbol=gas', env, fake.fetch);
    expect(fake.calls).toHaveLength(1);
    expect((await get('/api/market/health', env, fake.fetch)).body).toMatchObject({
      providers: { eia: 'configured', fred: 'configured', ercot: 'configured', pjm: 'configured', caiso: 'no-key-needed', vast: 'no-key-needed' },
      cache: { entries: 1 },
    });
    expect((await get('/api/market/health', { ...env, ERCOT_PASSWORD: '' }, fake.fetch)).body).toMatchObject({ providers: { ercot: 'missing-key' } });
  });

  it('an upstream failure falls back to the seed, says why, and is cached only briefly', async () => {
    const { res, body } = await get('/api/market/retail?region=texas', { ...SECRETS }, fakeFetch(() => jsonResponse({ error: 'boom' }, 500)).fetch);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ isLive: false, source: 'Seeded baseline (data/regions.json, ILLUSTRATIVE)' });
    expect(point(body).note).toContain('eia: HTTP 500');
    expect(res.headers.get('cache-control')).toBe(CACHE(60));
  });

  it('never puts a secret in any response body or header', async () => {
    const upstreams: [string, (call: FetchCall) => Response][] = [
      ['healthy', upstream],
      ['failing and echoing credentials', (call) => jsonResponse({ error: `denied ${call.url.toString()} ${Object.values(SECRETS).join(' ')}` }, 403)],
      ['throwing with the request URL in the message', (call) => {
        throw new TypeError(`fetch failed: ${call.url.toString()} ${call.body} ${call.headers.get('ocp-apim-subscription-key') ?? ''}`);
      }],
      ['answering garbage', () => new Response(Object.values(SECRETS).join(','))],
    ];
    for (const [label, respond] of upstreams) {
      const env = { ...SECRETS };
      const fake = fakeFetch(respond);
      for (const url of [...ROUTES, '/api/market/retail?region=atlantis', '/api/market/nope']) {
        const { res, text } = await get(url, env, fake.fetch);
        const headers = [...res.headers].flat().join(' ');
        for (const secret of [...Object.values(SECRETS), 'SYNTHETIC_ID_TOKEN']) {
          expect(text, `${label}: ${url}`).not.toContain(secret);
          expect(headers).not.toContain(secret);
        }
      }
      expect(fake.calls.length, label).toBeGreaterThan(0); // the keys really were in use
    }
  });
});
