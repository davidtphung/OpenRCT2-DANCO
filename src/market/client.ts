// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Browser market-data client. The game never calls data APIs directly: it asks our own backend
// (GET /api/market/snapshot) and, if that fails for ANY reason (offline, static hosting without
// the function, timeout, bad JSON), falls back to the seeded baseline bundled with the game and
// says so in every DataPoint's `note`. No Node APIs here.

import commoditiesJson from '@data/commodities.json';
import regionsJson from '@data/regions.json';
import { isRecord } from './narrow.js';
import { findRegion, parseSeedData } from './seeded.js';
import type { SeedData } from './seeded.js';
import { buildSeededSnapshot } from './snapshot.js';
import { badgeOf } from './types.js';
import type { Badge, DataPoint, MarketSnapshot } from './types.js';

export { seasonalFactors, trendPct } from './series.js';

/** A cold backend fetches ~40 upstream series; measured up to ~15 s on 2026-12-15. */
const DEFAULT_TIMEOUT_MS = 25_000;
const SNAPSHOT_PATH = '/api/market/snapshot';

let seedMemo: SeedData | undefined;
function seed(): SeedData {
  seedMemo ??= parseSeedData(regionsJson, commoditiesJson);
  return seedMemo;
}

/** Applies `fn` to every DataPoint in a snapshot (current values, derived values and histories). */
function mapPoints(s: MarketSnapshot, fn: <T>(p: DataPoint<T>) => DataPoint<T>): MarketSnapshot {
  const mapRecord = <T>(r: Record<string, DataPoint<T>>): Record<string, DataPoint<T>> => {
    const out: Record<string, DataPoint<T>> = {};
    for (const [key, point] of Object.entries(r)) out[key] = fn(point);
    return out;
  };
  return {
    ...s,
    retailIndustrial: fn(s.retailIndustrial),
    retailCommercial: fn(s.retailCommercial),
    wholesale: fn(s.wholesale),
    gridMix: fn(s.gridMix),
    carbonIntensity: fn(s.carbonIntensity),
    commodities: mapRecord(s.commodities),
    history: mapRecord(s.history),
  };
}

/**
 * Snapshot built in the browser from the bundled data/*.json: every DataPoint is `isLive: false`
 * (badge OFFLINE). Deterministic: the same region always gives the same snapshot, and `fetchedAt`
 * is the seed date. Throws RangeError for a region id that is not in data/regions.json.
 */
export function seededSnapshot(regionId: string, opts?: { source?: string }): MarketSnapshot {
  const snapshot = buildSeededSnapshot(seed(), regionId);
  const source = opts?.source;
  return source ? mapPoints(snapshot, (p) => ({ ...p, source })) : snapshot;
}

/**
 * The same numbers as `seededSnapshot`, labelled as a frozen scenario: for fair, replayable,
 * classroom and leaderboard play where every player must see identical prices.
 */
export function fixedSnapshot(regionId: string): MarketSnapshot {
  return seededSnapshot(regionId, { source: `Fixed scenario snapshot (seed data ${seed().regionsSeedDate})` });
}

class SnapshotUnavailable extends Error {}

function isDataPoint(x: unknown, valueOk: (v: unknown) => boolean): boolean {
  return (
    isRecord(x) &&
    valueOk(x['value']) &&
    typeof x['unit'] === 'string' &&
    typeof x['asOf'] === 'string' &&
    typeof x['source'] === 'string' &&
    typeof x['isLive'] === 'boolean' &&
    typeof x['isStale'] === 'boolean'
  );
}

const isFiniteNumber = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
const isNumberRecord = (v: unknown): boolean => isRecord(v) && Object.values(v).every(isFiniteNumber);
const isHistory = (v: unknown): boolean =>
  Array.isArray(v) && v.every((p) => isRecord(p) && typeof p['t'] === 'string' && isFiniteNumber(p['value']));
const isTrend = (v: unknown): boolean =>
  isRecord(v) && ['d7', 'd30', 'd365'].every((k) => v[k] === null || isFiniteNumber(v[k]));

/** Structural check of an /api/market/snapshot response: anything else is treated as a failure. */
function isMarketSnapshot(x: unknown): x is MarketSnapshot {
  if (!isRecord(x) || typeof x['regionId'] !== 'string' || typeof x['fetchedAt'] !== 'string') return false;
  const { commodities, trends, history } = x;
  return (
    isDataPoint(x['retailIndustrial'], isFiniteNumber) &&
    isDataPoint(x['retailCommercial'], isFiniteNumber) &&
    isDataPoint(x['wholesale'], isFiniteNumber) &&
    isDataPoint(x['gridMix'], isNumberRecord) &&
    isDataPoint(x['carbonIntensity'], isFiniteNumber) &&
    isRecord(commodities) &&
    Object.values(commodities).every((p) => isDataPoint(p, isFiniteNumber)) &&
    isRecord(trends) &&
    Object.values(trends).every(isTrend) &&
    isRecord(history) &&
    Object.values(history).every((p) => isDataPoint(p, isHistory))
  );
}

/**
 * GET {baseUrl}/api/market/snapshot?region=<id>. On ANY failure (network error, non-2xx such as a
 * 404 on static hosting, invalid JSON, unexpected shape, timeout: default 25 s) resolves the seeded
 * snapshot with the reason appended to every note. Never rejects for a known region; an id that
 * is not in data/regions.json is a programming error and rejects with RangeError.
 */
// One shared request per region: the new-game screen starts it, Start reuses it.
const inflight = new Map<string, { at: number; p: Promise<MarketSnapshot> }>();
const SHARE_MS = 5 * 60_000;
const LAST_GOOD_KEY = 'plt.market.lastGood.';
const LAST_GOOD_MAX_AGE_MS = 7 * 24 * 3_600_000;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * The browser's market snapshot for a region: shares one in-flight request, remembers the last
 * snapshot that had live data, and when the backend cannot be reached serves that last live
 * snapshot (every live reading flagged stale, so it shows DELAYED with its date) instead of the
 * seeded baseline. Only with nothing remembered does it fall back to seeded (OFFLINE).
 */
export function getMarketSnapshot(regionId: string): Promise<MarketSnapshot> {
  const hit = inflight.get(regionId);
  const now = Date.now();
  if (hit && now - hit.at < SHARE_MS) return hit.p;
  const p = fetchSnapshot(regionId).then((snap) => {
    const store = storage();
    if (snapshotBadge(snap) !== 'OFFLINE') {
      try {
        store?.setItem(LAST_GOOD_KEY + regionId, JSON.stringify(snap));
      } catch {
        // storage full or blocked: keep going without the backup
      }
      return snap;
    }
    inflight.delete(regionId); // do not keep sharing a failure
    try {
      const raw = store?.getItem(LAST_GOOD_KEY + regionId);
      const last = raw ? (JSON.parse(raw) as unknown) : null;
      if (last && isMarketSnapshot(last) && last.regionId === regionId && now - Date.parse(last.fetchedAt) < LAST_GOOD_MAX_AGE_MS) {
        const why = `market API unreachable just now; showing the last live snapshot from ${last.fetchedAt.slice(0, 16).replace('T', ' ')} UTC`;
        return mapPoints(last, (pt) => (pt.isLive ? { ...pt, isStale: true, note: pt.note ? `${pt.note}; ${why}` : why } : pt));
      }
    } catch {
      // unreadable backup: fall through to seeded
    }
    return snap;
  });
  inflight.set(regionId, { at: now, p });
  return p;
}

export async function fetchSnapshot(
  regionId: string,
  opts?: { fetch?: typeof fetch; timeoutMs?: number; baseUrl?: string },
): Promise<MarketSnapshot> {
  if (!findRegion(seed(), regionId)) throw new RangeError(`Unknown region: ${regionId}`);
  const offline = (reason: string): MarketSnapshot => {
    const extra = `offline: market API unavailable (${reason}), showing the seeded baseline`;
    return mapPoints(seededSnapshot(regionId), (p) => ({ ...p, note: p.note ? `${p.note}; ${extra}` : extra }));
  };

  const fetchFn = opts?.fetch ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') return offline('fetch is not available');
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `${(opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '')}${SNAPSHOT_PATH}?region=${encodeURIComponent(regionId)}`;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new SnapshotUnavailable(`timeout after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  const attempt = (async (): Promise<MarketSnapshot> => {
    const res = await fetchFn(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new SnapshotUnavailable(`HTTP ${res.status}`);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new SnapshotUnavailable('invalid JSON');
    }
    if (!isMarketSnapshot(body) || body.regionId !== regionId) throw new SnapshotUnavailable('unexpected response shape');
    return body;
  })();
  attempt.catch(() => undefined); // if the timeout wins, a later rejection must not go unhandled

  try {
    return await Promise.race([attempt, timeout]);
  } catch (err) {
    return offline(err instanceof SnapshotUnavailable ? err.message : 'network error');
  } finally {
    clearTimeout(timer);
  }
}

/** OFFLINE if nothing is live, LIVE if wholesale or retailIndustrial is LIVE, else DELAYED. */
export function snapshotBadge(s: MarketSnapshot): Badge {
  const points: { isLive: boolean; isStale: boolean }[] = [
    s.retailIndustrial,
    s.retailCommercial,
    s.wholesale,
    s.gridMix,
    s.carbonIntensity,
    ...Object.values(s.commodities),
    ...Object.values(s.history),
  ];
  if (!points.some((p) => p.isLive)) return 'OFFLINE';
  if (badgeOf(s.wholesale) === 'LIVE' || badgeOf(s.retailIndustrial) === 'LIVE') return 'LIVE';
  return 'DELAYED';
}

/**
 * Where the market backend lives. Empty means the same site (/api/market on Vercel, Cloudflare or the
 * dev server). Static hosting such as GitHub Pages sets VITE_MARKET_API_BASE to the Supabase Edge
 * Function root, for example https://<project>.supabase.co/functions/v1.
 */
export function defaultMarketBase(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_MARKET_API_BASE?.trim() ?? '';
}

export interface LiveHazard {
  event: string;
  label: string;
  source: string;
}

/** Real hazards near a location (NWS alerts, USGS quakes) from the market backend. Never rejects. */
export async function fetchHazards(lat: number, lon: number, opts?: { fetch?: typeof fetch; timeoutMs?: number; baseUrl?: string }): Promise<LiveHazard[]> {
  const f = opts?.fetch ?? globalThis.fetch.bind(globalThis);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts?.timeoutMs ?? 12000);
  try {
    const base = (opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '');
    const res = await f(`${base}/api/market/hazards?lat=${lat}&lon=${lon}`, { signal: ctrl.signal });
    if (!res.ok) return [];
    const body = (await res.json()) as { signals?: unknown };
    if (!Array.isArray(body.signals)) return [];
    return body.signals
      .filter((s): s is { event: string; label: string; source: string } => typeof s === 'object' && s !== null && typeof (s as { event?: unknown }).event === 'string' && typeof (s as { label?: unknown }).label === 'string')
      .map((s) => ({ event: s.event, label: s.label, source: String(s.source ?? '') }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export interface LiveConditions {
  tempC?: number;
  tempLabel?: string;
  nuclearOutagePct?: number;
  sources: string[];
}

/** Real conditions right now at a location (NWS temperature, EIA nuclear outages). Undefined when unavailable. */
export async function fetchConditions(lat: number, lon: number, opts?: { fetch?: typeof fetch; timeoutMs?: number; baseUrl?: string }): Promise<LiveConditions | undefined> {
  const f = opts?.fetch ?? globalThis.fetch.bind(globalThis);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts?.timeoutMs ?? 15000);
  try {
    const base = (opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '');
    const res = await f(`${base}/api/market/conditions?lat=${lat}&lon=${lon}`, { signal: ctrl.signal });
    if (!res.ok) return undefined;
    const b = (await res.json()) as Record<string, unknown>;
    const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const out: LiveConditions = {
      tempC: num(b['tempC']),
      tempLabel: typeof b['tempLabel'] === 'string' ? b['tempLabel'].slice(0, 60) : undefined,
      nuclearOutagePct: num(b['nuclearOutagePct']),
      sources: Array.isArray(b['sources']) ? b['sources'].filter((s): s is string => typeof s === 'string') : [],
    };
    return out.tempC === undefined && out.nuclearOutagePct === undefined ? undefined : out;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export interface GpuQuoteView {
  id: string;
  label: string;
  tier: string;
  usdPerGpuHour: number;
  low: number;
  high: number;
  offers: number;
}

/** Live GPU rental prices (Vast.ai marketplace via the market backend). Null when unavailable. */
export async function fetchGpuBoard(opts?: { fetch?: typeof fetch; baseUrl?: string }): Promise<{ quotes: GpuQuoteView[]; asOf: string; source: string; note: string } | null> {
  const f = opts?.fetch ?? globalThis.fetch.bind(globalThis);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const base = (opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '');
    const res = await f(`${base}/api/market/gpus`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const b = (await res.json()) as { quotes?: unknown; asOf?: unknown; source?: unknown; note?: unknown };
    if (!Array.isArray(b.quotes)) return null;
    const quotes = (b.quotes as Record<string, unknown>[])
      .filter((q) => typeof q?.['label'] === 'string' && typeof q?.['usdPerGpuHour'] === 'number')
      .map((q) => ({ id: String(q['id']), label: String(q['label']), tier: String(q['tier'] ?? ''), usdPerGpuHour: Number(q['usdPerGpuHour']), low: Number(q['low']), high: Number(q['high']), offers: Number(q['offers']) }));
    return quotes.length ? { quotes, asOf: String(b.asOf ?? ''), source: String(b.source ?? ''), note: String(b.note ?? '') } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
