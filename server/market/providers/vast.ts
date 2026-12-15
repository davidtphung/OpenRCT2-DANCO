// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// GPU rental prices from the Vast.ai marketplace (public listing search, no key). The value is
// the median on-demand price per GPU-hour across currently rentable offers for one GPU model.
// It is a marketplace snapshot, not an index: offers come and go, so the note says so.
// Verified live 2026-12-15 against console.vast.ai.
import { asNumber, isRecord } from '../../../src/market/narrow.js';
import { findCommodity } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest } from '../../../src/market/types.js';
import { requestJson } from '../http.js';
import { BaseProvider } from './base.js';

export const VAST_API = {
  endpoint: 'https://console.vast.ai/api/v0/bundles/',
  pageUrl: 'https://cloud.vast.ai/create/',
  /** At least this many offers before the median is trusted. */
  minOffers: 3,
  limit: 64,
} as const;

export class VastProvider extends BaseProvider {
  readonly id = 'vast';

  override async getCommodity(symbol: string): Promise<DataPoint> {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== 'vast') throw this.unavailable('unsupported', 'no Vast.ai series for this commodity');
    const { median, count } = await this.memo.get(`gpu:${live.series}`, () => this.fetchMedian(live.series));
    return {
      value: Math.round(median * 1000) / 1000,
      unit: commodity.unit,
      asOf: new Date(this.deps.now()).toISOString(),
      source: `Vast.ai marketplace, ${live.series} on-demand (median of ${count} offers)`,
      sourceUrl: VAST_API.pageUrl,
      isLive: true,
      isStale: false,
      note: 'marketplace snapshot: median asking price per GPU-hour, not a contract or index price',
    };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    throw this.unavailable('unsupported', `Vast.ai provides no price history (${req.id})`);
  }

  private async fetchMedian(gpuName: string): Promise<{ median: number; count: number }> {
    const q = { gpu_name: { eq: gpuName }, rentable: { eq: true }, type: 'on-demand', limit: VAST_API.limit };
    const url = `${VAST_API.endpoint}?q=${encodeURIComponent(JSON.stringify(q))}`;
    const payload = await requestJson(this.id, this.http, url, { headers: { accept: 'application/json' } });
    const offers = isRecord(payload) ? payload['offers'] : undefined;
    if (!Array.isArray(offers)) throw this.unavailable('malformed', 'offers array is missing');
    const perGpu: number[] = [];
    for (const o of offers) {
      if (!isRecord(o)) continue;
      const total = asNumber(o['dph_total']);
      const gpus = asNumber(o['num_gpus']);
      if (total === null || gpus === null || gpus <= 0 || total <= 0) continue;
      perGpu.push(total / gpus);
    }
    if (perGpu.length < VAST_API.minOffers) throw this.unavailable('malformed', `only ${perGpu.length} usable offers`);
    perGpu.sort((a, b) => a - b);
    const mid = Math.floor(perGpu.length / 2);
    const median = perGpu.length % 2 ? perGpu[mid]! : (perGpu[mid - 1]! + perGpu[mid]!) / 2;
    return { median, count: perGpu.length };
  }
}
