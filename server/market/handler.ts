// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// HTTP handler for /api/market/* (Web Fetch API: Request in, Response out). Mounted by
// api/market.ts on Vercel and by vite.config.ts in `vite dev` / `vite preview`.
// GET only. Every answer is JSON; data answers carry a CDN cache header; no answer carries a key.

import { findCommodity, findRegion } from '../../src/market/seeded.js';
import { getHazards } from './hazards.js';
import { getConditions } from './conditions.js';
import { getGpuBoard } from './gpuBoard.js';
import { AdvisorError, advisorModels, askAdvisor } from './advisor.js';
import type { RegionSeed, SeedData } from '../../src/market/seeded.js';
import { trendsOf } from '../../src/market/series.js';
import { assembleSnapshot, carbonIntensityOf } from '../../src/market/snapshot.js';
import type { DataPoint, HistoryPoint, HistoryRequest, Sector } from '../../src/market/types.js';
import { TTL_SECONDS } from './cache.js';
import type { ChainResult } from './chain.js';
import { getContext } from './context.js';
import type { Env, MarketContext, MarketDeps } from './context.js';

const ROUTES = ['health', 'retail', 'wholesale', 'commodity', 'gridmix', 'history', 'snapshot', 'ratecard', 'hazards', 'conditions', 'gpus', 'advisor'] as const;
const DISCLAIMER = 'Educational simulation. Not financial advice.';
const NO_STORE = 'no-store';
/**
 * CDN lifetime for an answer that stands in for a live source that just failed (stale cache or
 * seeded fallback after an HTTP error / timeout): short, so recovery shows up within a minute
 * instead of being pinned for the full TTL (24 h for retail).
 */
const DEGRADED_S_MAXAGE = 60;

function cacheControl(ttlSeconds: number, degraded: boolean): string {
  const ttl = degraded ? Math.min(ttlSeconds, DEGRADED_S_MAXAGE) : ttlSeconds;
  return `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`;
}

function json(status: number, body: unknown, cache: string, redact: (text: string) => string = (t) => t, extra?: Record<string, string>): Response {
  return new Response(redact(JSON.stringify(body)), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': cache,
      ...extra,
    },
  });
}

/** A request the client got wrong: answered with 400 and this message. */
class BadRequest extends Error {}

/** Path segment after /api/market/, else the `?route=` fallback (the Vercel rewrite may drop the path). */
function routeOf(url: URL): string {
  const fromPath = /^\/api\/market(?:\/(.*))?$/.exec(url.pathname)?.[1] ?? '';
  const raw = fromPath.replace(/^\/+|\/+$/g, '') || (url.searchParams.get('route') ?? '');
  return raw.replace(/^\/+|\/+$/g, '').toLowerCase();
}

function regionParam(seed: SeedData, url: URL, name = 'region'): RegionSeed {
  const region = findRegion(seed, url.searchParams.get(name) ?? '');
  if (!region) throw new BadRequest(`Unknown or missing ${name}. Valid region ids: ${seed.regions.map((r) => r.id).join(', ')}`);
  return region;
}

function symbolParam(seed: SeedData, url: URL, name = 'symbol'): string {
  const commodity = findCommodity(seed, url.searchParams.get(name) ?? '');
  if (!commodity) throw new BadRequest(`Unknown or missing ${name}. Valid commodity symbols: ${seed.commodities.map((c) => c.symbol).join(', ')}`);
  return commodity.symbol;
}

function sectorParam(url: URL): Sector {
  const sector = url.searchParams.get('sector') || 'industrial';
  if (sector !== 'industrial' && sector !== 'commercial') throw new BadRequest('sector must be industrial or commercial');
  return sector;
}

function daysParam(url: URL): number {
  const raw = url.searchParams.get('days');
  if (raw === null || raw === '') return 365;
  if (!/^\d{1,6}$/.test(raw) || Number(raw) < 1) throw new BadRequest('days must be a whole number from 1 to 365');
  return Math.min(365, Number(raw));
}

const anyDegraded = (results: ChainResult<unknown>[]): boolean => results.some((r) => r.degraded);

async function snapshot(ctx: MarketContext, seed: SeedData, region: RegionSeed): Promise<Response> {
  const { chain } = ctx;
  const symbols = seed.commodities.map((c) => c.symbol);
  // Every chain call has its own timeout and never rejects, so one slow provider delays only
  // its own fields (bounded) and cannot fail the snapshot.
  const [retailIndustrial, retailCommercial, wholesale, gridMix, spot, wholesaleHistory, retailHistory, commodityHistory] = await Promise.all([
    chain.retail(region, 'industrial'),
    chain.retail(region, 'commercial'),
    chain.wholesale(region),
    chain.gridMix(region),
    Promise.all(symbols.map((s) => chain.commodity(s))),
    chain.history({ kind: 'wholesale', id: region.id, days: 365 }),
    chain.history({ kind: 'retail', id: region.id, sector: 'industrial', days: 365 }),
    Promise.all(symbols.map((s) => chain.history({ kind: 'commodity', id: s, days: 365 }))),
  ]);
  const commodities: Record<string, DataPoint> = {};
  const history: Record<string, DataPoint<HistoryPoint[]>> = {
    wholesale: wholesaleHistory.point,
    retailIndustrial: retailHistory.point,
  };
  symbols.forEach((symbol, i) => {
    commodities[symbol] = spot[i]!.point;
    history[symbol] = commodityHistory[i]!.point;
  });
  const body = assembleSnapshot({
    regionId: region.id,
    fetchedAt: new Date(ctx.now()).toISOString(),
    retailIndustrial: retailIndustrial.point,
    retailCommercial: retailCommercial.point,
    wholesale: wholesale.point,
    gridMix: gridMix.point,
    commodities,
    history,
  });
  const degraded = anyDegraded([retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory, ...spot, ...commodityHistory]);
  // The fastest-moving part (wholesale) sets how long the whole snapshot may be cached.
  return json(200, body, cacheControl(TTL_SECONDS.wholesale, degraded), ctx.redact);
}

async function ratecard(ctx: MarketContext, region: RegionSeed): Promise<Response> {
  const { chain } = ctx;
  const [retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory] = await Promise.all([
    chain.retail(region, 'industrial'),
    chain.retail(region, 'commercial'),
    chain.wholesale(region),
    chain.gridMix(region),
    chain.history({ kind: 'wholesale', id: region.id, days: 365 }),
    chain.history({ kind: 'retail', id: region.id, sector: 'industrial', days: 365 }),
  ]);
  const body = {
    region: { id: region.id, name: region.name, state: region.state, utility: region.utility, iso: region.iso, hubLabel: region.hubLabel },
    retailIndustrial: retailIndustrial.point,
    retailCommercial: retailCommercial.point,
    wholesale: wholesale.point,
    gridMix: gridMix.point,
    carbonIntensity: carbonIntensityOf(gridMix.point),
    trends: { wholesale: trendsOf(wholesaleHistory.point.value), retailIndustrial: trendsOf(retailHistory.point.value) },
    capacityMarket: region.capacityMarket,
    demandChargeUsdKwMonth: ctx.seeded.demandCharge(region),
    disclaimer: DISCLAIMER,
  };
  const degraded = anyDegraded([retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory]);
  return json(200, body, cacheControl(TTL_SECONDS.wholesale, degraded), ctx.redact);
}

async function route(name: string, url: URL, ctx: MarketContext, env: Env = {}): Promise<Response> {
  const one = <T>(result: ChainResult<T>, ttl: number): Response => json(200, result.point, cacheControl(ttl, result.degraded), ctx.redact);
  switch (name) {
    case 'health':
      // Not cached: it reports this instance's state right now.
      return json(200, { ok: true, time: new Date(ctx.now()).toISOString(), providers: { ...ctx.status, openrouter: env['OPENROUTER_API_KEY']?.trim() ? 'configured' : 'missing-key' }, cache: { entries: ctx.cache.size } }, NO_STORE);
    case 'retail':
      return one(await ctx.chain.retail(regionParam(ctx.seed(), url), sectorParam(url)), TTL_SECONDS.retail);
    case 'wholesale':
      return one(await ctx.chain.wholesale(regionParam(ctx.seed(), url)), TTL_SECONDS.wholesale);
    case 'commodity':
      return one(await ctx.chain.commodity(symbolParam(ctx.seed(), url)), TTL_SECONDS.commodity);
    case 'gridmix':
      return one(await ctx.chain.gridMix(regionParam(ctx.seed(), url)), TTL_SECONDS.gridmix);
    case 'history': {
      const kind = url.searchParams.get('kind');
      if (kind !== 'retail' && kind !== 'wholesale' && kind !== 'commodity') throw new BadRequest('kind must be retail, wholesale or commodity');
      const seed = ctx.seed();
      const req: HistoryRequest = {
        kind,
        id: kind === 'commodity' ? symbolParam(seed, url, 'id') : regionParam(seed, url, 'id').id,
        days: daysParam(url),
      };
      if (kind === 'retail') req.sector = sectorParam(url);
      return one(await ctx.chain.history(req), TTL_SECONDS.history);
    }
    case 'snapshot':
      return snapshot(ctx, ctx.seed(), regionParam(ctx.seed(), url));
    case 'ratecard':
      return ratecard(ctx, regionParam(ctx.seed(), url));
    case 'advisor':
      // GET: is the AI advisor set up? (the key itself never leaves the server)
    {
      // Free models only, tried in this order; the first is the one normally answering.
      const configured = !!env['OPENROUTER_API_KEY']?.trim();
      const models = configured ? await advisorModels(env, (i, init) => globalThis.fetch(i, init), Date.now(), url.searchParams.get('all') === '1') : [];
      return json(200, { configured, models, freeOnly: !env['OPENROUTER_MODEL']?.trim() }, NO_STORE);
    }
    case 'gpus': {
      const board = await getGpuBoard((input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, board, cacheControl(1200, !board.isLive), ctx.redact);
    }
    case 'conditions': {
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 15 || lat > 72 || lon < -180 || lon > -60) throw new BadRequest('lat and lon must be a US location');
      const c = await getConditions(lat, lon, env['EIA_API_KEY']?.trim() || undefined, (input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, c, cacheControl(1800, !c.isLive), ctx.redact);
    }
    case 'hazards': {
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 15 || lat > 72 || lon < -180 || lon > -60) throw new BadRequest('lat and lon must be a US location');
      const report = await getHazards(lat, lon, (input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, report, cacheControl(900, !report.isLive), ctx.redact);
    }
    default:
      return json(404, { error: `Unknown route. Available under /api/market/: ${ROUTES.join(', ')}` }, NO_STORE);
  }
}

/**
 * `deps` is for tests and embedding: `fetch` replaces the upstream fetch, `now` the clock.
 * The provider list, cache and chain are built once per `env` object and reused (see context.ts).
 */
export async function handleMarketRequest(request: Request, env: Env, deps?: MarketDeps): Promise<Response> {
  if (request.method === 'POST' && routeOf(new URL(request.url)) === 'advisor') {
    try {
      const raw = await request.text();
      if (raw.length > 12_000) return json(413, { error: 'Question too long.' }, NO_STORE);
      let input: { question?: unknown; context?: unknown } = {};
      try {
        input = JSON.parse(raw) as typeof input;
      } catch {
        return json(400, { error: 'Send JSON: { question, context }' }, NO_STORE);
      }
      const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
      const fetchFn = deps?.fetch ?? ((i: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(i, init));
      const ans = await askAdvisor(input, env, ip, fetchFn, (deps?.now ?? Date.now)());
      return json(200, ans, NO_STORE);
    } catch (err) {
      if (err instanceof AdvisorError) return json(err.status, { error: err.message }, NO_STORE);
      console.error('[advisor] unexpected error');
      return json(500, { error: 'Advisor error' }, NO_STORE);
    }
  }
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed: use GET' }, NO_STORE, undefined, { allow: 'GET' });
  try {
    const url = new URL(request.url);
    return await route(routeOf(url), url, getContext(env, deps), env);
  } catch (err) {
    if (err instanceof BadRequest) return json(400, { error: err.message }, NO_STORE);
    // Deliberately no detail, in the log or the answer: an unexpected error's message is not
    // guaranteed to be free of secrets (request URLs can carry a key).
    console.error(`[market] unexpected ${err instanceof Error ? err.name : typeof err} while handling a request`);
    return json(500, { error: 'Market data service error' }, NO_STORE);
  }
}
