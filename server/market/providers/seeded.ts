// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// SeededProvider: the always-available last link of the fallback chain. Serves the ILLUSTRATIVE
// baseline from data/regions.json and data/commodities.json with `isLive: false`, and a
// deterministic simulated history. All numbers come from the shared pure code in
// src/market/seeded.ts, so the browser's offline snapshot matches exactly.

import {
  findCommodity,
  findRegion,
  seededCommodity,
  seededDemandCharge,
  seededGridMix,
  seededHistory,
  seededRetail,
  seededWholesale,
} from '../../../src/market/seeded.js';
import type { RegionSeed, SeedData } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, MarketDataProvider, RegionRef, Sector } from '../../../src/market/types.js';
import { ProviderUnavailable } from '../errors.js';

export class SeededProvider implements MarketDataProvider {
  readonly id = 'seeded';
  private readonly seed: () => SeedData;

  constructor(seed: () => SeedData) {
    this.seed = seed;
  }

  async getRetailRate(region: RegionRef, sector: Sector): Promise<DataPoint> {
    return seededRetail(this.seed(), this.region(region.id), sector);
  }

  async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    return seededWholesale(this.seed(), this.region(region.id));
  }

  async getCommodity(symbol: string): Promise<DataPoint> {
    const commodity = findCommodity(this.seed(), symbol);
    if (!commodity) throw new ProviderUnavailable(this.id, 'unsupported', 'unknown commodity symbol');
    return seededCommodity(this.seed(), commodity);
  }

  async getGridMix(region: RegionRef): Promise<DataPoint<Record<string, number>>> {
    return seededGridMix(this.seed(), this.region(region.id));
  }

  async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    try {
      return seededHistory(this.seed(), req);
    } catch (err) {
      if (err instanceof RangeError) throw new ProviderUnavailable(this.id, 'unsupported', 'unknown region or commodity symbol');
      throw err;
    }
  }

  /** Not part of MarketDataProvider: demand charges have no live source, so only the seed serves them. */
  demandCharge(region: RegionRef): DataPoint {
    return seededDemandCharge(this.seed(), this.region(region.id));
  }

  private region(id: string): RegionSeed {
    const region = findRegion(this.seed(), id);
    if (!region) throw new ProviderUnavailable(this.id, 'unsupported', 'unknown region');
    return region;
  }
}
