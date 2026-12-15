// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// PJM Data Miner 2 provider: real-time hourly zonal LMP, wholesale only. Needs PJM_API_KEY.
//
// TERMS: PJM prohibits redistributing Data Miner 2 data without a PJM redistribution licence.
// Serving these values to players is redistribution: leave PJM_API_KEY unset unless you hold one.
//
// NOT VERIFIED AGAINST THE LIVE API: written from the public API guide, tested only against
// synthetic fixtures. See docs/MARKET_DATA.md for the first-live-run checklist.

import { asNumber, asString, isRecord } from '../../../src/market/narrow.js';
import { findRegion } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef } from '../../../src/market/types.js';
import { requestJson } from '../http.js';
import { wallClockAt, zonedTimeToUtcMs } from '../tz.js';
import type { WallClock } from '../tz.js';
import { BaseProvider } from './base.js';
import type { ProviderDeps } from './base.js';

/**
 * Every URL and parameter in one place, so it is easy to correct after the first live run.
 * Docs: "Data Miner 2 API Guide" https://www.pjm.com/-/media/etools/data-miner-2/data-miner-2-api-guide.ashx
 * (feed definition: https://dataminer2.pjm.com/feed/rt_hrl_lmps/definition, portal: https://apiportal.pjm.com/).
 */
export const PJM_API = {
  docsUrl: 'https://www.pjm.com/-/media/etools/data-miner-2/data-miner-2-api-guide.ashx',
  feedUrl: 'https://dataminer2.pjm.com/feed/rt_hrl_lmps',
  endpoint: 'https://api.pjm.com/api/v1/rt_hrl_lmps',
  keyEnv: 'PJM_API_KEY',
  keyHeader: 'Ocp-Apim-Subscription-Key',
  /** Yesterday and today, one row per hour for one zone aggregate. */
  rowCount: '48',
  startRow: '1',
  type: 'ZONE',
  fields: 'datetime_beginning_ept,pnode_name,total_lmp_rt',
  rangeParam: 'datetime_beginning_ept',
  item: {
    ept: 'datetime_beginning_ept',
    /** Not requested by default; used instead of the EPT conversion if it is ever added to `fields`. */
    utc: 'datetime_beginning_utc',
    pnode: 'pnode_name',
    price: 'total_lmp_rt',
  },
  /** `datetime_beginning_ept` is Eastern Prevailing Time. */
  timeZone: 'America/New_York',
} as const;

const DAY_MS = 86_400_000;
const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/**
 * Explicit range filter in the API guide's form 'M-D-YYYY HH:mm to M-D-YYYY HH:mm' (Eastern time).
 * The guide also lists keywords such as 'Yesterday' and 'Today'; a keyword cannot cover both days.
 */
export function pjmDateRange(from: WallClock, to: WallClock): string {
  return `${from.month}-${from.day}-${from.year} 00:00 to ${to.month}-${to.day}-${to.year} 23:59`;
}

interface Hour {
  ms: number;
  price: number;
}

export class PjmProvider extends BaseProvider {
  readonly id = 'pjm';
  private readonly apiKey: string | undefined;

  constructor(deps: ProviderDeps, apiKey: string | undefined) {
    super(deps);
    this.apiKey = apiKey;
  }

  override async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    const hours = await this.hours(region);
    const latest = hours[hours.length - 1]!;
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    if (req.kind !== 'wholesale') throw this.unavailable('unsupported', 'PJM serves wholesale prices only');
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable('unsupported', 'unknown region');
    const hours = await this.hours(region);
    const points = hours.map((h) => ({ t: new Date(h.ms).toISOString(), value: h.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1]!.t };
  }

  private meta(region: RegionRef): Omit<DataPoint<never>, 'value' | 'asOf'> {
    return {
      unit: '$/MWh',
      source: `PJM Data Miner 2 rt_hrl_lmps (${region.isoZone} zone)`,
      sourceUrl: PJM_API.feedUrl,
      isLive: true,
      isStale: false,
      note: 'real-time hourly zonal LMP; this feed may be published with a delay',
    };
  }

  /** Yesterday's and today's hourly LMPs for the region's zone, oldest first. */
  private hours(region: RegionRef): Promise<Hour[]> {
    if (region.iso !== 'PJM' || !region.isoZone) return Promise.reject(this.unavailable('unsupported', 'region is not in PJM'));
    const zone = region.isoZone;
    const now = this.deps.now();
    const range = pjmDateRange(wallClockAt(PJM_API.timeZone, now - DAY_MS), wallClockAt(PJM_API.timeZone, now));

    return this.memo.get(`lmp:${zone}:${range}`, async () => {
      const key = this.requireKey(this.apiKey, PJM_API.keyEnv);
      const url = new URL(PJM_API.endpoint);
      const q = url.searchParams;
      q.set('rowCount', PJM_API.rowCount);
      q.set('startRow', PJM_API.startRow);
      q.set(PJM_API.rangeParam, range);
      q.set('type', PJM_API.type);
      q.set('zone', zone);
      q.set('fields', PJM_API.fields);
      const payload = await requestJson(this.id, this.http, url.toString(), {
        headers: { accept: 'application/json', [PJM_API.keyHeader]: key },
      });
      return this.parse(payload, zone);
    });
  }

  private parse(payload: unknown, zone: string): Hour[] {
    const items = isRecord(payload) ? payload['items'] : undefined;
    if (!Array.isArray(items)) throw this.unavailable('malformed', 'items array is missing');
    const f = PJM_API.item;
    const rows = items.filter(isRecord);

    // One zone aggregate is expected. If several pricing nodes come back, only the one named
    // after the zone is trusted; an ambiguous answer is refused rather than averaged.
    const names = new Set(rows.map((r) => asString(r[f.pnode])).filter((n): n is string => n !== null));
    if (names.size > 1 && !names.has(zone)) throw this.unavailable('malformed', 'response mixes several pricing nodes');
    const wanted = names.size > 1 ? zone : null;

    const byStart = new Map<number, Hour>();
    for (const row of rows) {
      if (wanted !== null && row[f.pnode] !== wanted) continue;
      const price = asNumber(row[f.price]);
      const ms = this.startMs(row);
      if (price === null || ms === null) continue;
      byStart.set(ms, { ms, price }); // a later row for the same hour is a newer version
    }
    const hours = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (hours.length === 0) throw this.unavailable('malformed', 'no usable LMP rows');
    return hours;
  }

  /** Hour start in epoch ms: from the UTC field when present, else by converting Eastern time. */
  private startMs(row: Record<string, unknown>): number | null {
    const utc = asString(row[PJM_API.item.utc]);
    if (utc) {
      const ms = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(utc) ? utc : `${utc}Z`);
      if (!Number.isNaN(ms)) return ms;
    }
    const m = LOCAL_DATETIME_RE.exec(asString(row[PJM_API.item.ept]) ?? '');
    if (!m) return null;
    const ms = zonedTimeToUtcMs(PJM_API.timeZone, Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
    return Number.isNaN(ms) ? null : ms;
  }
}
