// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// EIA API v2 provider: state retail electricity prices (monthly), balancing-authority generation
// mix (hourly) and the commodity series that data/commodities.json marks `live.provider: 'eia'`.
// EIA does not publish wholesale LMPs: getWholesalePrice stays unsupported.
//
// NOT VERIFIED AGAINST THE LIVE API: written from the public documentation, tested only against
// synthetic fixtures. See docs/MARKET_DATA.md for the first-live-run checklist.

import { asNumber, asString, isRecord } from '../../../src/market/narrow.js';
import { GRID_MIX_KEYS, findCommodity, findRegion } from '../../../src/market/seeded.js';
import type { CommoditySeed, LiveSeriesRef } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef, Sector } from '../../../src/market/types.js';
import { requestJson } from '../http.js';
import { BaseProvider, cleanText } from './base.js';
import type { ProviderDeps } from './base.js';

/**
 * Every URL and parameter in one place, so it is easy to correct after the first live run.
 * Docs: https://www.eia.gov/opendata/documentation.php (API v2; the browser at
 * https://www.eia.gov/opendata/browser/ shows the exact query for any route).
 */
export const EIA_API = {
  docsUrl: 'https://www.eia.gov/opendata/documentation.php',
  browserUrl: 'https://www.eia.gov/opendata/browser/',
  baseUrl: 'https://api.eia.gov/v2',
  keyEnv: 'EIA_API_KEY',
  /** The key travels in the query string (never logged, never copied into errors). */
  keyParam: 'api_key',
  retail: {
    route: 'electricity/retail-sales',
    frequency: 'monthly',
    column: 'price',
    unitField: 'price-units',
    stateFacet: 'stateid',
    sectorFacet: 'sectorid',
    sectorCode: { industrial: 'IND', commercial: 'COM' },
    /** 13 months gives a year-over-year trend; one spare row for a null latest month. */
    rows: 14,
  },
  fuelMix: {
    route: 'electricity/rto/fuel-type-data',
    frequency: 'hourly', // periods are UTC hours, 'YYYY-MM-DDTHH'
    column: 'value',
    respondentFacet: 'respondent',
    fuelField: 'fueltype',
    /** About a dozen fuel rows per hour: this covers roughly the last 12 hours. */
    rows: 150,
    /** EIA-930 fuel codes -> our grid-mix keys. Anything else (OIL, OTH, UNK, BAT, PS, ...) is 'other'. */
    fuelCodes: { NG: 'gas', COL: 'coal', NUC: 'nuclear', SUN: 'solar', SNB: 'solar', WND: 'wind', WNB: 'wind', WAT: 'hydro', GEO: 'geothermal' },
  },
  series: {
    column: 'value',
    seriesFacet: 'series',
    dailyRows: 365,
    monthlyRows: 14,
  },
} as const;

const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOUR_RE = /^\d{4}-\d{2}-\d{2}T\d{2}$/;

interface Series {
  /** Oldest first. */
  points: HistoryPoint[];
  /** Upstream unit label, if the payload carried one. */
  upstreamUnit: string;
}

export class EIAProvider extends BaseProvider {
  readonly id = 'eia';
  private readonly apiKey: string | undefined;

  constructor(deps: ProviderDeps, apiKey: string | undefined) {
    super(deps);
    this.apiKey = apiKey;
  }

  override async getRetailRate(region: RegionRef, sector: Sector): Promise<DataPoint> {
    const series = await this.retailSeries(region.state, sector);
    const latest = series.points[series.points.length - 1]!;
    return { ...this.retailMeta(), value: latest.value, asOf: latest.t };
  }

  override async getCommodity(symbol: string): Promise<DataPoint> {
    const { commodity, live } = this.liveCommodity(symbol);
    const series = await this.commoditySeries(live);
    const latest = series.points[series.points.length - 1]!;
    return { ...this.commodityMeta(commodity, live, series), value: latest.value, asOf: latest.t };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    if (req.kind === 'retail') {
      const region = findRegion(this.deps.seed(), req.id);
      if (!region) throw this.unavailable('unsupported', 'unknown region');
      const series = await this.retailSeries(region.state, req.sector ?? 'industrial');
      return { ...this.retailMeta(), value: series.points, asOf: series.points[series.points.length - 1]!.t };
    }
    if (req.kind === 'commodity') {
      const { commodity, live } = this.liveCommodity(req.id);
      const series = await this.commoditySeries(live);
      return { ...this.commodityMeta(commodity, live, series), value: series.points, asOf: series.points[series.points.length - 1]!.t };
    }
    throw this.unavailable('unsupported', 'EIA does not publish wholesale LMPs');
  }

  async getGridMix(region: RegionRef): Promise<DataPoint<Record<string, number>>> {
    const ba = region.balancingAuthority;
    if (!ba) throw this.unavailable('unsupported', 'region has no balancing authority code');
    const cfg = EIA_API.fuelMix;
    const rows = await this.memo.get(`mix:${ba}`, () =>
      this.rows(cfg.route, cfg.frequency, cfg.column, { [cfg.respondentFacet]: ba }, cfg.rows),
    );
    // Sum MWh per fuel for each hour, then use the latest hour that has any generation.
    const hours = new Map<string, Record<string, number>>();
    for (const row of rows) {
      const period = asString(row['period']);
      const mwh = asNumber(row[cfg.column]);
      const respondent = row[cfg.respondentFacet];
      if (!period || !HOUR_RE.test(period) || mwh === null) continue;
      if (typeof respondent === 'string' && respondent !== ba) continue; // the facet was not applied: not our rows
      const code = asString(row[cfg.fuelField]) ?? '';
      const codes: Record<string, string> = cfg.fuelCodes;
      const key = Object.hasOwn(codes, code) ? codes[code]! : 'other';
      const hour = hours.get(period) ?? {};
      hour[key] = (hour[key] ?? 0) + Math.max(0, mwh); // storage charging is reported as negative generation
      hours.set(period, hour);
    }
    const latest = [...hours.entries()]
      .map(([period, byFuel]) => ({ period, byFuel, total: Object.values(byFuel).reduce((a, b) => a + b, 0) }))
      .filter((h) => h.total > 0)
      .sort((a, b) => (a.period < b.period ? 1 : -1))[0];
    if (!latest) throw this.unavailable('malformed', 'no usable fuel-type rows');
    const shares: Record<string, number> = {};
    for (const key of GRID_MIX_KEYS) shares[key] = Number(((latest.byFuel[key] ?? 0) / latest.total).toFixed(4));
    return {
      value: shares,
      unit: 'share of generation',
      asOf: `${latest.period}:00:00Z`,
      source: `EIA API v2 ${cfg.route} (${ba})`,
      sourceUrl: `${EIA_API.browserUrl}${cfg.route}`,
      isLive: true,
      isStale: false,
      note: `hourly net generation by fuel for the whole ${ba} balancing authority, not only this state`,
    };
  }

  // -------------------------------------------------------------------------------------------

  private liveCommodity(symbol: string): { commodity: CommoditySeed; live: LiveSeriesRef } {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== 'eia' || !live.route) {
      throw this.unavailable('unsupported', 'no EIA series for this commodity');
    }
    return { commodity, live };
  }

  private retailMeta(): Omit<DataPoint<never>, 'value' | 'asOf'> {
    return {
      unit: 'cents/kWh',
      source: `EIA API v2 ${EIA_API.retail.route}`,
      sourceUrl: `${EIA_API.browserUrl}${EIA_API.retail.route}`,
      isLive: true,
      isStale: false,
      note: 'state-wide monthly average price for the sector, not a specific utility tariff',
    };
  }

  private commodityMeta(commodity: CommoditySeed, live: LiveSeriesRef, series: Series): Omit<DataPoint<never>, 'value' | 'asOf'> {
    const notes: string[] = [];
    if (live.proxy) notes.push(`proxy: ${live.proxy}`);
    if (series.upstreamUnit && series.upstreamUnit.toLowerCase() !== commodity.unit.toLowerCase()) {
      notes.push(`upstream unit: ${series.upstreamUnit}`);
    }
    const meta: Omit<DataPoint<never>, 'value' | 'asOf'> = {
      unit: commodity.unit,
      source: `EIA API v2 ${live.route} (${live.series})`,
      sourceUrl: `${EIA_API.browserUrl}${live.route}`,
      isLive: true,
      isStale: false,
    };
    if (notes.length > 0) meta.note = notes.join('; ');
    return meta;
  }

  private retailSeries(state: string, sector: Sector): Promise<Series> {
    const cfg = EIA_API.retail;
    const sectorCode = cfg.sectorCode[sector];
    return this.memo.get(`retail:${state}:${sectorCode}`, async () => {
      const rows = await this.rows(cfg.route, cfg.frequency, cfg.column, { [cfg.stateFacet]: state, [cfg.sectorFacet]: sectorCode }, cfg.rows);
      const points: HistoryPoint[] = [];
      for (const row of rows) {
        const period = asString(row['period']);
        const price = asNumber(row[cfg.column]);
        if (!period || !MONTH_RE.test(period) || price === null) continue; // months not yet published are null
        if (typeof row[cfg.stateFacet] === 'string' && row[cfg.stateFacet] !== state) continue;
        if (typeof row[cfg.sectorFacet] === 'string' && row[cfg.sectorFacet] !== sectorCode) continue;
        const unit = row[cfg.unitField];
        if (typeof unit === 'string' && !/cents per kilowatt-?hour/i.test(unit)) {
          throw this.unavailable('malformed', 'retail price is not in cents per kilowatt-hour');
        }
        points.push({ t: period, value: price });
      }
      return this.finish(points, '');
    });
  }

  private commoditySeries(live: LiveSeriesRef): Promise<Series> {
    const cfg = EIA_API.series;
    const route = live.route ?? '';
    const periodRe = live.frequency === 'monthly' ? MONTH_RE : DAY_RE;
    return this.memo.get(`series:${route}:${live.series}`, async () => {
      const rows = await this.rows(
        route,
        live.frequency,
        cfg.column,
        { [cfg.seriesFacet]: live.series },
        live.frequency === 'monthly' ? cfg.monthlyRows : cfg.dailyRows,
      );
      const points: HistoryPoint[] = [];
      let upstreamUnit = '';
      for (const row of rows) {
        const period = asString(row['period']);
        const value = asNumber(row[cfg.column]);
        if (!period || !periodRe.test(period) || value === null) continue;
        if (typeof row[cfg.seriesFacet] === 'string' && row[cfg.seriesFacet] !== live.series) continue;
        upstreamUnit ||= cleanText(row['units'], 24);
        points.push({ t: period, value: value * (live.scale ?? 1) });
      }
      return this.finish(points, upstreamUnit);
    });
  }

  /** Sorts oldest first, drops duplicate periods, and refuses an empty series. */
  private finish(points: HistoryPoint[], upstreamUnit: string): Series {
    const byPeriod = new Map<string, HistoryPoint>();
    for (const p of points) if (!byPeriod.has(p.t)) byPeriod.set(p.t, p);
    const sorted = [...byPeriod.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
    if (sorted.length === 0) throw this.unavailable('malformed', 'no usable rows in the response');
    return { points: sorted, upstreamUnit };
  }

  /** GET {base}/{route}/data/ newest first, returning `response.data` rows (objects only). */
  private async rows(
    route: string,
    frequency: string,
    column: string,
    facets: Record<string, string>,
    length: number,
  ): Promise<Record<string, unknown>[]> {
    const key = this.requireKey(this.apiKey, EIA_API.keyEnv);
    const url = new URL(`${EIA_API.baseUrl}/${route}/data/`);
    const q = url.searchParams;
    q.set('frequency', frequency);
    q.set('data[0]', column);
    for (const [facet, value] of Object.entries(facets)) q.set(`facets[${facet}][]`, value);
    q.set('sort[0][column]', 'period');
    q.set('sort[0][direction]', 'desc');
    q.set('length', String(length));
    q.set(EIA_API.keyParam, key);
    const payload = await requestJson(this.id, this.http, url.toString(), { headers: { accept: 'application/json' } });
    const response = isRecord(payload) ? payload['response'] : undefined;
    const data = isRecord(response) ? response['data'] : undefined;
    if (!Array.isArray(data)) throw this.unavailable('malformed', 'response.data is missing');
    return data.filter(isRecord);
  }
}
