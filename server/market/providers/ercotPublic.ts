// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// ERCOT real-time settlement point prices from ERCOT's public web display (no account, no key).
// The page is an HTML table of today's 15-minute intervals with one column per hub and load zone.
// Used when the keyed ERCOT Public API is not configured. Verified live 2026-12-15.
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef } from '../../../src/market/types.js';
import { requestBytes } from '../http.js';
import { zonedTimeToUtcMs } from '../tz.js';
import { BaseProvider } from './base.js';

export const ERCOT_PUBLIC = {
  pageUrl: 'https://www.ercot.com/content/cdr/html/real_time_spp.html',
  timeZone: 'America/Chicago',
} as const;

interface Interval {
  ms: number;
  price: number;
}

const strip = (s: string): string => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();

/** Parses the page into intervals for one settlement point (column), oldest first. Exported for tests. */
export function parseErcotPublic(html: string, point: string): Interval[] {
  const headers = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => strip(m[1] ?? ''));
  const col = headers.indexOf(point);
  const dayCol = headers.indexOf('Oper Day');
  const endCol = headers.indexOf('Interval Ending');
  if (col < 0 || dayCol < 0 || endCol < 0) return [];
  const out: Interval[] = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...(row[1] ?? '').matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1] ?? ''));
    if (cells.length <= col) continue;
    const day = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[dayCol] ?? '');
    const end = /^(\d{2})(\d{2})$/.exec(cells[endCol] ?? '');
    const price = Number(cells[col]);
    if (!day || !end || !Number.isFinite(price)) continue;
    const [, mm, dd, yyyy] = day;
    const ms = zonedTimeToUtcMs(ERCOT_PUBLIC.timeZone, Number(yyyy), Number(mm), Number(dd), Number(end[1]), Number(end[2]));
    out.push({ ms, price });
  }
  return out.sort((a, b) => a.ms - b.ms);
}

export class ErcotPublicProvider extends BaseProvider {
  readonly id = 'ercot-public';

  override async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    const intervals = await this.intervals(region);
    const latest = intervals[intervals.length - 1]!;
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    throw this.unavailable('unsupported', `ERCOT's public page has today only (${req.id})`);
  }

  private meta(region: RegionRef): Omit<DataPoint<never>, 'value' | 'asOf'> {
    return {
      unit: '$/MWh',
      source: `ERCOT real-time settlement point price (${region.isoZone}, public display)`,
      sourceUrl: ERCOT_PUBLIC.pageUrl,
      isLive: true,
      isStale: false,
      note: '15-minute real-time price at the hub',
    };
  }

  private intervals(region: RegionRef): Promise<Interval[]> {
    if (region.iso !== 'ERCOT') throw this.unavailable('unsupported', 'not an ERCOT region');
    return this.memo.get(`spp:${region.isoZone}`, async () => {
      const bytes = await requestBytes(this.id, this.http, ERCOT_PUBLIC.pageUrl, { headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; PoweredLandTycoon/0.1)' } });
      const rows = parseErcotPublic(new TextDecoder().decode(bytes), region.isoZone);
      if (rows.length === 0) throw this.unavailable('malformed', `no ${region.isoZone} prices on the page`);
      return rows;
    });
  }
}
