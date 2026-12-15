// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// FRED (Federal Reserve Bank of St. Louis) provider: the optional commodities source. Serves the
// symbols that data/commodities.json marks `live.provider: 'fred'` (mostly monthly IMF benchmark
// series). When an entry has a `proxy` text it is copied into the DataPoint note.
//
// NOT VERIFIED AGAINST THE LIVE API: written from the public documentation, tested only against
// synthetic fixtures. See docs/MARKET_DATA.md for the first-live-run checklist.

import { asNumber, asString, isRecord } from '../../../src/market/narrow.js';
import { findCommodity } from '../../../src/market/seeded.js';
import type { CommoditySeed, LiveSeriesRef } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest } from '../../../src/market/types.js';
import { requestJson } from '../http.js';
import { BaseProvider } from './base.js';
import type { ProviderDeps } from './base.js';

/**
 * Every URL and parameter in one place, so it is easy to correct after the first live run.
 * Docs: https://fred.stlouisfed.org/docs/api/fred/series_observations.html
 */
export const FRED_API = {
  docsUrl: 'https://fred.stlouisfed.org/docs/api/fred/series_observations.html',
  endpoint: 'https://api.stlouisfed.org/fred/series/observations',
  seriesPageUrl: 'https://fred.stlouisfed.org/series/',
  keyEnv: 'FRED_API_KEY',
  /** The key travels in the query string (never logged, never copied into errors). */
  keyParam: 'api_key',
  fileType: 'json',
  sortOrder: 'desc',
  /** 13 months gives a year-over-year trend; one spare row for a missing ('.') latest month. */
  monthlyRows: 14,
  dailyRows: 365,
  /** FRED writes a missing observation as '.'. */
  missingValue: '.',
} as const;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export class FredProvider extends BaseProvider {
  readonly id = 'fred';
  private readonly apiKey: string | undefined;

  constructor(deps: ProviderDeps, apiKey: string | undefined) {
    super(deps);
    this.apiKey = apiKey;
  }

  override async getCommodity(symbol: string): Promise<DataPoint> {
    const { commodity, live } = this.liveCommodity(symbol);
    const points = await this.observations(live);
    const latest = points[points.length - 1]!;
    return { ...this.meta(commodity, live), value: latest.value, asOf: latest.t };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    if (req.kind !== 'commodity') throw this.unavailable('unsupported', 'FRED is used for commodities only');
    const { commodity, live } = this.liveCommodity(req.id);
    const points = await this.observations(live);
    return { ...this.meta(commodity, live), value: points, asOf: points[points.length - 1]!.t };
  }

  private liveCommodity(symbol: string): { commodity: CommoditySeed; live: LiveSeriesRef } {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== 'fred') throw this.unavailable('unsupported', 'no FRED series for this commodity');
    return { commodity, live };
  }

  private meta(commodity: CommoditySeed, live: LiveSeriesRef): Omit<DataPoint<never>, 'value' | 'asOf'> {
    const meta: Omit<DataPoint<never>, 'value' | 'asOf'> = {
      unit: commodity.unit,
      source: `FRED series ${live.series}`,
      sourceUrl: `${FRED_API.seriesPageUrl}${encodeURIComponent(live.series)}`,
      isLive: true,
      isStale: false,
    };
    if (live.proxy) meta.note = `proxy: ${live.proxy}`;
    return meta;
  }

  /** Observations oldest first. Monthly series are labelled 'YYYY-MM', daily ones 'YYYY-MM-DD'. */
  private observations(live: LiveSeriesRef): Promise<HistoryPoint[]> {
    return this.memo.get(`series:${live.series}`, async () => {
      const key = this.requireKey(this.apiKey, FRED_API.keyEnv);
      const monthly = live.frequency === 'monthly';
      const url = new URL(FRED_API.endpoint);
      const q = url.searchParams;
      q.set('series_id', live.series);
      q.set(FRED_API.keyParam, key);
      q.set('file_type', FRED_API.fileType);
      q.set('sort_order', FRED_API.sortOrder);
      q.set('limit', String(monthly ? FRED_API.monthlyRows : FRED_API.dailyRows));
      const payload = await requestJson(this.id, this.http, url.toString(), { headers: { accept: 'application/json' } });
      const observations = isRecord(payload) ? payload['observations'] : undefined;
      if (!Array.isArray(observations)) throw this.unavailable('malformed', 'observations array is missing');

      const byPeriod = new Map<string, HistoryPoint>();
      for (const row of observations) {
        if (!isRecord(row)) continue;
        const date = asString(row['date']);
        const raw = row['value'];
        if (!date || !DAY_RE.test(date) || raw === FRED_API.missingValue) continue;
        const value = asNumber(raw);
        if (value === null) continue;
        const t = monthly ? date.slice(0, 7) : date;
        if (!byPeriod.has(t)) byPeriod.set(t, { t, value: value * (live.scale ?? 1) });
      }
      const points = [...byPeriod.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
      if (points.length === 0) throw this.unavailable('malformed', 'no usable observations in the response');
      return points;
    });
  }
}
