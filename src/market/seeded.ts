// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Seeded (OFFLINE, simulated) market baseline: parses data/regions.json + data/commodities.json
// and builds the `isLive: false` DataPoints and the deterministic simulated history.
//
// Shared by the browser client (offline snapshot) and the server (last link of the fallback
// chain) so both agree exactly. Pure: no I/O, no wall clock, no Math.random. The generator uses
// only IEEE-exact operations (+ - * /, Math.imul, toPrecision), never Math.exp/log/sin/cos, whose
// last bit may differ between JS engines: the same input gives bit-identical output everywhere.

import { asNumber, asString, isRecord } from './narrow.js';
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef, Sector } from './types.js';

export const GRID_MIX_KEYS = ['gas', 'coal', 'nuclear', 'solar', 'wind', 'hydro', 'geothermal', 'other'] as const;
export const HISTORY_MAX_DAYS = 365;

export const SEED_SOURCE_REGIONS = 'Seeded baseline (data/regions.json, ILLUSTRATIVE)';
export const SEED_SOURCE_COMMODITIES = 'Seeded baseline (data/commodities.json, ILLUSTRATIVE)';
export const NOTE_SIMULATED = 'simulated: seeded baseline value, not a live quote';
export const NOTE_NO_ISO = 'no ISO in this region: simulated hub proxy';
export const NOTE_SIMULATED_HISTORY =
  'simulated history: deterministic seeded random walk anchored to the seeded baseline, not real market data';

/** Where a real series for a commodity can be fetched (data/commodities.json `live`). */
export interface LiveSeriesRef {
  provider: string;
  series: string;
  route?: string;
  frequency: 'daily' | 'monthly';
  /** Set when the series tracks a related benchmark rather than the exact commodity. */
  proxy?: string;
  /** Optional multiplier converting the upstream series into the commodity's `unit` (default 1). */
  scale?: number;
}

export interface CommoditySeed {
  symbol: string;
  name: string;
  unit: string;
  basePrice: number;
  /** Approximate daily log-return standard deviation. */
  volatility: number;
  /** Daily pull back towards the base price (0..1). */
  reversion: number;
  live: LiveSeriesRef | null;
}

export interface RegionSeed extends RegionRef {
  name: string;
  utility: string;
  hubLabel: string;
  retailIndustrialCents: number;
  retailCommercialCents: number;
  wholesaleUsdMWh: number;
  demandChargeUsdKwMonth: number;
  capacityMarket: boolean;
  gridMix: Record<string, number>;
}

export interface SeedData {
  /** `_meta.seedDate` of data/regions.json (YYYY-MM-DD). */
  regionsSeedDate: string;
  /** `_meta.seedDate` of data/commodities.json (YYYY-MM-DD). */
  commoditiesSeedDate: string;
  regions: RegionSeed[];
  commodities: CommoditySeed[];
}

// ---------------------------------------------------------------------------------------------
// Parsing the seed files (defensive: the same code reads a bundled import and a JSON.parse result)
// ---------------------------------------------------------------------------------------------

function fail(file: string, what: string): never {
  throw new Error(`Malformed data/${file}: ${what}`);
}

function seedDateOf(json: Record<string, unknown>, file: string): string {
  const meta = json['_meta'];
  const date = isRecord(meta) ? asString(meta['seedDate']) : null;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) fail(file, '_meta.seedDate must be YYYY-MM-DD');
  return date;
}

function parseIso(x: unknown): RegionRef['iso'] {
  return x === 'PJM' || x === 'ERCOT' || x === 'CAISO' ? x : 'NONE';
}

function parseRegion(x: unknown, index: number): RegionSeed {
  const file = 'regions.json';
  if (!isRecord(x)) fail(file, `regions[${index}] is not an object`);
  const id = asString(x['id']);
  const state = asString(x['state']);
  const market = x['market'];
  const mix = x['gridMix'];
  if (!id || !state || !isRecord(market) || !isRecord(mix)) fail(file, `regions[${index}] needs id, state, market and gridMix`);
  const num = (key: string): number => {
    const n = asNumber(market[key]);
    if (n === null || n < 0) fail(file, `region ${id}: market.${key} must be a non-negative number`);
    return n;
  };
  const gridMix: Record<string, number> = {};
  for (const key of GRID_MIX_KEYS) gridMix[key] = Math.max(0, asNumber(mix[key]) ?? 0);
  return {
    id,
    state,
    iso: parseIso(x['iso']),
    isoZone: asString(x['isoZone']) ?? '',
    balancingAuthority: asString(x['balancingAuthority']) ?? '',
    rtNode: asString(x['caisoRtNode']) ?? undefined,
    name: asString(x['name']) ?? id,
    utility: asString(x['utility']) ?? '',
    hubLabel: asString(x['hubLabel']) ?? '',
    retailIndustrialCents: num('retailIndustrialCents'),
    retailCommercialCents: num('retailCommercialCents'),
    wholesaleUsdMWh: num('wholesaleUsdMWh'),
    demandChargeUsdKwMonth: num('demandChargeUsdKwMonth'),
    capacityMarket: market['capacityMarket'] === true,
    gridMix,
  };
}

function parseLive(x: unknown): LiveSeriesRef | null {
  if (!isRecord(x)) return null;
  const provider = asString(x['provider']);
  const series = asString(x['series']);
  if (!provider || !series) return null;
  const live: LiveSeriesRef = { provider, series, frequency: x['frequency'] === 'monthly' ? 'monthly' : 'daily' };
  const route = asString(x['route']);
  if (route) live.route = route;
  const proxy = asString(x['proxy']);
  if (proxy) live.proxy = proxy;
  const scale = asNumber(x['scale']);
  if (scale !== null && scale > 0) live.scale = scale;
  return live;
}

function parseCommodity(x: unknown, index: number): CommoditySeed {
  const file = 'commodities.json';
  if (!isRecord(x)) fail(file, `commodities[${index}] is not an object`);
  const symbol = asString(x['symbol']);
  const unit = asString(x['unit']);
  const basePrice = asNumber(x['basePrice']);
  if (!symbol || !unit || basePrice === null || basePrice <= 0) fail(file, `commodities[${index}] needs symbol, unit and a positive basePrice`);
  return {
    symbol,
    name: asString(x['name']) ?? symbol,
    unit,
    basePrice,
    volatility: Math.min(0.5, Math.max(0, asNumber(x['volatility']) ?? 0.02)),
    reversion: Math.min(1, Math.max(0, asNumber(x['reversion']) ?? 0.006)),
    live: parseLive(x['live']),
  };
}

/** Narrows the two seed files into the fields the market layer needs. Throws on a malformed file. */
export function parseSeedData(regionsJson: unknown, commoditiesJson: unknown): SeedData {
  if (!isRecord(regionsJson) || !Array.isArray(regionsJson['regions'])) fail('regions.json', 'missing `regions` array');
  if (!isRecord(commoditiesJson) || !Array.isArray(commoditiesJson['commodities'])) fail('commodities.json', 'missing `commodities` array');
  return {
    regionsSeedDate: seedDateOf(regionsJson, 'regions.json'),
    commoditiesSeedDate: seedDateOf(commoditiesJson, 'commodities.json'),
    regions: regionsJson['regions'].map(parseRegion),
    commodities: commoditiesJson['commodities'].map(parseCommodity),
  };
}

export function findRegion(seed: SeedData, id: string): RegionSeed | undefined {
  return seed.regions.find((r) => r.id === id);
}

export function findCommodity(seed: SeedData, symbol: string): CommoditySeed | undefined {
  return seed.commodities.find((c) => c.symbol === symbol);
}

// ---------------------------------------------------------------------------------------------
// Seeded "current" values
// ---------------------------------------------------------------------------------------------

function seeded<T>(value: T, unit: string, asOf: string, source: string, note: string): DataPoint<T> {
  return { value, unit, asOf, source, isLive: false, isStale: false, note };
}

export function seededRetail(seed: SeedData, region: RegionSeed, sector: Sector): DataPoint {
  const cents = sector === 'industrial' ? region.retailIndustrialCents : region.retailCommercialCents;
  return seeded(cents, 'cents/kWh', seed.regionsSeedDate, SEED_SOURCE_REGIONS, NOTE_SIMULATED);
}

export function seededWholesale(seed: SeedData, region: RegionSeed): DataPoint {
  const note = region.iso === 'NONE' ? NOTE_NO_ISO : NOTE_SIMULATED;
  return seeded(region.wholesaleUsdMWh, '$/MWh', seed.regionsSeedDate, SEED_SOURCE_REGIONS, note);
}

export function seededGridMix(seed: SeedData, region: RegionSeed): DataPoint<Record<string, number>> {
  return seeded(
    { ...region.gridMix },
    'share of generation',
    seed.regionsSeedDate,
    SEED_SOURCE_REGIONS,
    'simulated: seeded approximate annual generation shares, not a live reading',
  );
}

export function seededDemandCharge(seed: SeedData, region: RegionSeed): DataPoint {
  return seeded(
    region.demandChargeUsdKwMonth,
    '$/kW-month',
    seed.regionsSeedDate,
    SEED_SOURCE_REGIONS,
    'simulated: illustrative demand charge; real tariffs vary by utility and rate schedule',
  );
}

export function seededCommodity(seed: SeedData, commodity: CommoditySeed): DataPoint {
  return seeded(commodity.basePrice, commodity.unit, seed.commoditiesSeedDate, SEED_SOURCE_COMMODITIES, NOTE_SIMULATED);
}

// ---------------------------------------------------------------------------------------------
// Deterministic simulated history
// ---------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** Daily wholesale averages: noisier and faster to revert than fuel prices. */
const WHOLESALE_WALK = { volatility: 0.08, reversion: 0.25 } as const;
/** Monthly average retail rates barely move. */
const RETAIL_WALK = { volatility: 0.012, reversion: 0.15 } as const;
const RETAIL_MAX_MONTHS = 13;
/** Hard bound on the log deviation, so a simulated price stays within ~4.5x of its base. */
const MAX_LOG_DEVIATION = 1.5;

/** FNV-1a 32-bit hash of the series key: the PRNG seed. */
function hashKey(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, integer-exact PRNG returning uniforms in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximately standard normal: sum of 12 uniforms minus 6 (Irwin-Hall), arithmetic only. */
function gauss(rand: () => number): number {
  let s = 0;
  for (let i = 0; i < 12; i++) s += rand();
  return s - 6;
}

/** exp(x) from + and * only (Taylor series on x/1024, then ten squarings): identical on every engine. */
function exactExp(x: number): number {
  const y = x / 1024;
  let term = 1;
  let sum = 1;
  for (let i = 1; i <= 8; i++) {
    term *= y / i;
    sum += term;
  }
  for (let i = 0; i < 10; i++) sum *= sum;
  return sum;
}

/** Smooth bump: 1 at distance 0, falling towards 0 (rational, so no transcendental functions). */
function bump(distanceDays: number, widthDays: number): number {
  const q = distanceDays / widthDays;
  const d = 1 + q * q;
  return 1 / (d * d);
}

/**
 * Seasonal multiplier for simulated wholesale prices: a summer (air-conditioning) bump peaking in
 * late July and a smaller winter (heating) bump peaking in late January.
 */
export function wholesaleSeasonalFactor(ms: number): number {
  const date = new Date(ms);
  const dayOfYear = (ms - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY_MS;
  const circular = (center: number): number => {
    const d = Math.abs(dayOfYear - center);
    return Math.min(d, 365 - d);
  };
  return 1 + 0.22 * bump(circular(205), 32) + 0.12 * bump(circular(20), 24);
}

interface WalkSpec {
  key: string;
  base: number;
  volatility: number;
  reversion: number;
  /** Point times in epoch ms, oldest first. */
  times: number[];
  seasonal?: (ms: number) => number;
}

/**
 * Mean-reverting log random walk around `base`, generated BACKWARDS from the last point, which is
 * pinned to `base` exactly. Consequences: the series always ends at the seeded current value, and
 * a shorter request is exactly the tail of a longer one.
 */
function simulate(spec: WalkSpec): number[] {
  const n = spec.times.length;
  const out = new Array<number>(n);
  if (n === 0) return out;
  const rand = mulberry32(hashKey(spec.key));
  const endMs = spec.times[n - 1]!;
  const endSeason = spec.seasonal ? spec.seasonal(endMs) : 1;
  let x = 0;
  out[n - 1] = spec.base;
  for (let i = n - 2; i >= 0; i--) {
    x = x * (1 - spec.reversion) + spec.volatility * gauss(rand);
    x = Math.min(MAX_LOG_DEVIATION, Math.max(-MAX_LOG_DEVIATION, x));
    const season = spec.seasonal ? spec.seasonal(spec.times[i]!) / endSeason : 1;
    out[i] = Number((spec.base * exactExp(x) * season).toPrecision(5));
  }
  return out;
}

function clampDays(days: number): number {
  if (!Number.isFinite(days)) return HISTORY_MAX_DAYS;
  return Math.min(HISTORY_MAX_DAYS, Math.max(1, Math.floor(days)));
}

function dailySeries(spec: Omit<WalkSpec, 'times'>, endDate: string, days: number): HistoryPoint[] {
  const endMs = Date.parse(endDate);
  const n = clampDays(days);
  const times = Array.from({ length: n }, (_, i) => endMs - (n - 1 - i) * DAY_MS);
  const values = simulate({ ...spec, times });
  return times.map((ms, i) => ({ t: new Date(ms).toISOString().slice(0, 10), value: values[i]! }));
}

function monthlySeries(spec: Omit<WalkSpec, 'times'>, endDate: string, days: number): HistoryPoint[] {
  const end = new Date(Date.parse(endDate));
  const n = Math.min(RETAIL_MAX_MONTHS, Math.max(2, Math.floor(clampDays(days) / 30) + 1));
  const times = Array.from({ length: n }, (_, i) => Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (n - 1 - i), 1));
  const values = simulate({ ...spec, times });
  return times.map((ms, i) => ({ t: new Date(ms).toISOString().slice(0, 7), value: values[i]! }));
}

/**
 * Deterministic simulated history for a region's retail rate (monthly points), a region's wholesale
 * price (daily points with a summer/winter bump) or a commodity (daily points), oldest first.
 * The series ends on the seed date at the seeded baseline value. Throws RangeError for an unknown id.
 */
export function seededHistory(seed: SeedData, req: HistoryRequest): DataPoint<HistoryPoint[]> {
  if (req.kind === 'commodity') {
    const c = findCommodity(seed, req.id);
    if (!c) throw new RangeError(`Unknown commodity symbol: ${req.id}`);
    const points = dailySeries(
      { key: `commodity:${c.symbol}`, base: c.basePrice, volatility: c.volatility, reversion: c.reversion },
      seed.commoditiesSeedDate,
      req.days,
    );
    return seeded(points, c.unit, seed.commoditiesSeedDate, SEED_SOURCE_COMMODITIES, NOTE_SIMULATED_HISTORY);
  }
  const region = findRegion(seed, req.id);
  if (!region) throw new RangeError(`Unknown region: ${req.id}`);
  if (req.kind === 'wholesale') {
    const points = dailySeries(
      { key: `wholesale:${region.id}`, base: region.wholesaleUsdMWh, ...WHOLESALE_WALK, seasonal: wholesaleSeasonalFactor },
      seed.regionsSeedDate,
      req.days,
    );
    const note = region.iso === 'NONE' ? `${NOTE_SIMULATED_HISTORY} (${NOTE_NO_ISO})` : NOTE_SIMULATED_HISTORY;
    return seeded(points, '$/MWh', seed.regionsSeedDate, SEED_SOURCE_REGIONS, note);
  }
  const sector: Sector = req.sector ?? 'industrial';
  const base = sector === 'industrial' ? region.retailIndustrialCents : region.retailCommercialCents;
  const points = monthlySeries({ key: `retail:${region.id}:${sector}`, base, ...RETAIL_WALK }, seed.regionsSeedDate, req.days);
  return seeded(points, 'cents/kWh', seed.regionsSeedDate, SEED_SOURCE_REGIONS, NOTE_SIMULATED_HISTORY);
}
