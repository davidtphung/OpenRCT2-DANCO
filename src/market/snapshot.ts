// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Pure assembly of a MarketSnapshot from its parts: derives carbon intensity from the grid mix
// and the 7/30/365-day trends from the histories. Shared by the server (`/api/market/snapshot`)
// and the browser (offline seeded snapshot) so both produce the same shape and numbers.

import { GRID_MIX_KEYS, findRegion, seededCommodity, seededGridMix, seededHistory, seededRetail, seededWholesale } from './seeded.js';
import type { SeedData } from './seeded.js';
import { trendsOf } from './series.js';
import type { DataPoint, HistoryPoint, MarketSnapshot } from './types.js';

/**
 * Simplified direct (stack) emission factors in tCO2 per MWh generated. Illustrative round
 * numbers for teaching, not an inventory: gas is a typical combined-cycle plant, coal a typical
 * steam plant, `other` a guess for oil/biomass/unknown. Life-cycle emissions are ignored.
 */
export const EMISSION_FACTORS_T_PER_MWH: Record<string, number> = {
  gas: 0.41,
  coal: 1.0,
  nuclear: 0,
  solar: 0,
  wind: 0,
  hydro: 0,
  geothermal: 0,
  other: 0.4,
};

/** tCO2/MWh for a generation mix: sum of share x factor, renormalised if the shares do not sum to 1. */
export function carbonIntensityOf(gridMix: DataPoint<Record<string, number>>): DataPoint {
  let total = 0;
  let emissions = 0;
  for (const key of GRID_MIX_KEYS) {
    const share = gridMix.value[key];
    if (typeof share !== 'number' || !Number.isFinite(share) || share <= 0) continue;
    total += share;
    emissions += share * (EMISSION_FACTORS_T_PER_MWH[key] ?? 0);
  }
  const value = total > 0 ? Number((emissions / total).toFixed(4)) : 0;
  const out: DataPoint = {
    value,
    unit: 'tCO2/MWh',
    asOf: gridMix.asOf,
    source: `Derived from grid mix: ${gridMix.source}`,
    isLive: gridMix.isLive,
    isStale: gridMix.isStale,
    note: 'derived, simplified: grid-mix shares x per-fuel direct emission factors (gas 0.41, coal 1.00, other 0.40 tCO2/MWh; nuclear, solar, wind, hydro and geothermal counted as 0)',
  };
  if (gridMix.sourceUrl) out.sourceUrl = gridMix.sourceUrl;
  return out;
}

export interface SnapshotParts {
  regionId: string;
  fetchedAt: string;
  retailIndustrial: DataPoint;
  retailCommercial: DataPoint;
  wholesale: DataPoint;
  gridMix: DataPoint<Record<string, number>>;
  commodities: Record<string, DataPoint>;
  /** Keys: 'wholesale', 'retailIndustrial' and each commodity symbol. */
  history: Record<string, DataPoint<HistoryPoint[]>>;
}

export function assembleSnapshot(parts: SnapshotParts): MarketSnapshot {
  const trends: MarketSnapshot['trends'] = {};
  for (const [key, series] of Object.entries(parts.history)) trends[key] = trendsOf(series.value);
  return {
    regionId: parts.regionId,
    fetchedAt: parts.fetchedAt,
    retailIndustrial: parts.retailIndustrial,
    retailCommercial: parts.retailCommercial,
    wholesale: parts.wholesale,
    gridMix: parts.gridMix,
    carbonIntensity: carbonIntensityOf(parts.gridMix),
    commodities: parts.commodities,
    trends,
    history: parts.history,
  };
}

/**
 * The all-seeded snapshot for a region (every DataPoint `isLive: false`). Deterministic:
 * `fetchedAt` is the seed date, not the wall clock. Throws RangeError for an unknown region.
 */
export function buildSeededSnapshot(seed: SeedData, regionId: string): MarketSnapshot {
  const region = findRegion(seed, regionId);
  if (!region) throw new RangeError(`Unknown region: ${regionId}`);
  const commodities: Record<string, DataPoint> = {};
  const history: Record<string, DataPoint<HistoryPoint[]>> = {
    wholesale: seededHistory(seed, { kind: 'wholesale', id: region.id, days: 365 }),
    retailIndustrial: seededHistory(seed, { kind: 'retail', id: region.id, sector: 'industrial', days: 365 }),
  };
  for (const c of seed.commodities) {
    commodities[c.symbol] = seededCommodity(seed, c);
    history[c.symbol] = seededHistory(seed, { kind: 'commodity', id: c.symbol, days: 365 });
  }
  return assembleSnapshot({
    regionId: region.id,
    fetchedAt: `${seed.regionsSeedDate}T00:00:00.000Z`,
    retailIndustrial: seededRetail(seed, region, 'industrial'),
    retailCommercial: seededRetail(seed, region, 'commercial'),
    wholesale: seededWholesale(seed, region),
    gridMix: seededGridMix(seed, region),
    commodities,
    history,
  });
}
