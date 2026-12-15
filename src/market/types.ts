// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Shared market-data types for the browser client and the /api/market backend.
// Pure types plus two tiny pure helpers: no I/O, no Node APIs, no path aliases
// (server code imports this file through a relative `.js` path).

export type Sector = 'industrial' | 'commercial';
export type Badge = 'LIVE' | 'DELAYED' | 'OFFLINE';

export interface DataPoint<T = number> {
  value: T;
  /** e.g. 'cents/kWh', '$/MWh', '$/MMBtu' */
  unit: string;
  /** ISO timestamp or period the value refers to (e.g. '2026-09' for a monthly series). */
  asOf: string;
  /** Human label, e.g. 'EIA API v2 electricity/retail-sales' or 'Seeded baseline (data/regions.json, ILLUSTRATIVE)'. */
  source: string;
  /** Public documentation/landing URL, never containing a key. */
  sourceUrl?: string;
  /** True only if the value came from a real upstream provider (fresh or cached). */
  isLive: boolean;
  /** True if served from an expired cache after a failed refresh, or the reading is older than the freshness window for its kind. */
  isStale: boolean;
  /** Why it is stale / simulated / a proxy. */
  note?: string;
}

export interface HistoryPoint {
  t: string;
  value: number;
}

export interface RegionRef {
  id: string;
  state: string;
  iso: 'PJM' | 'ERCOT' | 'CAISO' | 'NONE';
  isoZone: string;
  balancingAuthority: string;
  /** CAISO real-time (Western Energy Imbalance Market) price node for regions outside CAISO itself. */
  rtNode?: string;
}

export interface HistoryRequest {
  kind: 'retail' | 'wholesale' | 'commodity';
  id: string;
  sector?: Sector;
  days: number;
}

export interface MarketDataProvider {
  readonly id: string;
  /** cents/kWh */
  getRetailRate(region: RegionRef, sector: Sector): Promise<DataPoint>;
  /** $/MWh */
  getWholesalePrice(region: RegionRef): Promise<DataPoint>;
  /** Unit from data/commodities.json. */
  getCommodity(symbol: string): Promise<DataPoint>;
  getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>>;
  /** Generation shares summing to ~1, keys: gas, coal, nuclear, solar, wind, hydro, geothermal, other. */
  getGridMix?(region: RegionRef): Promise<DataPoint<Record<string, number>>>;
}

export interface MarketSnapshot {
  regionId: string;
  fetchedAt: string;
  retailIndustrial: DataPoint;
  retailCommercial: DataPoint;
  wholesale: DataPoint;
  gridMix: DataPoint<Record<string, number>>;
  /** tCO2/MWh, derived from the grid mix with simplified per-fuel factors; note says 'derived, simplified'. */
  carbonIntensity: DataPoint;
  /** Every symbol in data/commodities.json `commodities` (not the `derived` list). */
  commodities: Record<string, DataPoint>;
  /** Fractional change, keys: 'wholesale', 'retailIndustrial' and each commodity symbol. */
  trends: Record<string, { d7: number | null; d30: number | null; d365: number | null }>;
  /** Same keys as trends; up to 365 daily (or monthly) points, oldest first. */
  history: Record<string, DataPoint<HistoryPoint[]>>;
}

/** LIVE = isLive && !isStale; DELAYED = isLive && isStale; OFFLINE = !isLive. */
export function badgeOf(dp: { isLive: boolean; isStale: boolean }): Badge {
  if (!dp.isLive) return 'OFFLINE';
  return dp.isStale ? 'DELAYED' : 'LIVE';
}

export function badgeLabel(b: Badge): string {
  switch (b) {
    case 'LIVE':
      return 'LIVE';
    case 'DELAYED':
      return 'DELAYED';
    case 'OFFLINE':
      return 'OFFLINE (simulated)';
  }
}
