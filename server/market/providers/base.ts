// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Base class for live providers: every method is "unsupported" until a subclass overrides it,
// so each provider file only contains what that source really serves.

import type { SeedData } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, MarketDataProvider, RegionRef, Sector } from '../../../src/market/types.js';
import { ProviderUnavailable } from '../errors.js';
import type { UnavailableReason } from '../errors.js';
import type { HttpDeps } from '../http.js';
import { ShortMemo } from '../memo.js';

export interface ProviderDeps {
  fetch: typeof fetch;
  /** Epoch ms: injectable so tests control "now". */
  now: () => number;
  /** Per-request upstream timeout. */
  timeoutMs: number;
  /** Seed data: region lookups and the `live` series ids of data/commodities.json. */
  seed: () => SeedData;
}

export abstract class BaseProvider implements MarketDataProvider {
  abstract readonly id: string;
  protected readonly deps: ProviderDeps;
  protected readonly memo: ShortMemo;

  constructor(deps: ProviderDeps) {
    this.deps = deps;
    this.memo = new ShortMemo(deps.now);
  }

  protected get http(): HttpDeps {
    return { fetch: this.deps.fetch, timeoutMs: this.deps.timeoutMs };
  }

  protected unavailable(reason: UnavailableReason, detail: string): ProviderUnavailable {
    return new ProviderUnavailable(this.id, reason, detail);
  }

  /** The key, or a 'missing-key' failure naming the env var (the name is not a secret). */
  protected requireKey(value: string | undefined, envName: string): string {
    if (!value) throw this.unavailable('missing-key', `missing ${envName}`);
    return value;
  }

  async getRetailRate(_region: RegionRef, _sector: Sector): Promise<DataPoint> {
    throw this.unavailable('unsupported', 'does not serve retail rates');
  }

  async getWholesalePrice(_region: RegionRef): Promise<DataPoint> {
    throw this.unavailable('unsupported', 'does not serve wholesale prices');
  }

  async getCommodity(_symbol: string): Promise<DataPoint> {
    throw this.unavailable('unsupported', 'does not serve commodity prices');
  }

  async getHistory(_req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    throw this.unavailable('unsupported', 'does not serve this history');
  }
}

/** Upstream text is untrusted: keep it short and printable before it goes into a note. */
export function cleanText(x: unknown, maxLength = 60): string {
  if (typeof x !== 'string') return '';
  return x.replace(/[^\x20-\x7e]/g, '').slice(0, maxLength).trim();
}
