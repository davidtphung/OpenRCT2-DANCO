// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// CAISO OASIS provider (no key): day-ahead hourly LMP for a hub/node, wholesale only.
// OASIS answers with a ZIP holding one CSV; see ../zip.ts for the reader.
//
// NOT VERIFIED AGAINST THE LIVE API: written from the public interface specification, tested only
// against a synthetic CSV. See docs/MARKET_DATA.md for the first-live-run checklist.

import { asNumber } from '../../../src/market/narrow.js';
import { findRegion } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef } from '../../../src/market/types.js';
import { requestBytes } from '../http.js';
import { readFirstZipEntry } from '../zip.js';
import { BaseProvider } from './base.js';

/**
 * Every URL and parameter in one place, so it is easy to correct after the first live run.
 * Docs: CAISO "OASIS Interface Specification" (PDF):
 * https://www.caiso.com/Documents/OASIS-InterfaceSpecification_v5_1_1Clean_Fall2017Release.pdf
 * (portal: http://oasis.caiso.com/). OASIS throttles anonymous clients to roughly one request
 * every 5 seconds, which is why value and history share one download (see ../memo.ts).
 */
export const CAISO_API = {
  docsUrl: 'https://www.caiso.com/Documents/OASIS-InterfaceSpecification_v5_1_1Clean_Fall2017Release.pdf',
  portalUrl: 'http://oasis.caiso.com/',
  /** Verified live 2026-12-15: https answers with the ZIP; plain http does not. */
  endpoint: 'https://oasis.caiso.com/oasisapi/SingleZip',
  queryName: 'PRC_LMP',
  marketRunId: 'DAM',
  version: '12',
  /** 6 = CSV */
  resultFormat: '6',
  /** Trading days are requested from 07:00 UTC (midnight Pacific daylight time) for 24 hours. */
  dayStartUtcHour: 7,
  columns: {
    intervalStart: 'INTERVALSTARTTIME_GMT',
    node: 'NODE',
    lmpType: 'LMP_TYPE',
    /** The $/MWh column: 'MW' in PRC_LMP downloads, 'VALUE' or 'PRC' in sibling reports. First one present wins. */
    price: ['MW', 'VALUE', 'PRC'],
  },
  /** Rows also carry the congestion, energy and loss components (MCC, MCE, MCL): only the total LMP is used. */
  lmpTypeTotal: 'LMP',
  /**
   * Western Energy Imbalance Market areas (Arizona, Nevada, the Pacific Northwest): 15-minute
   * real-time prices at each area's load aggregation point. Verified live 2026-12-15.
   */
  realTime: { queryName: 'PRC_RTPD_LMP', marketRunId: 'RTPD', version: '3', lookbackMs: 6 * 3600_000 },
} as const;

const DAY_MS = 86_400_000;

/** OASIS refuses anonymous clients that ask more than about once every 5 seconds: queue our calls. */
const OASIS_GAP_MS = 5_500;
let nextOasisSlot = 0;
async function oasisTurn(now: () => number, wait: (ms: number) => Promise<void>): Promise<void> {
  const t = now();
  const at = Math.max(t, nextOasisSlot);
  nextOasisSlot = at + OASIS_GAP_MS;
  if (at > t) await wait(at - t);
}
const realWait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const pad = (n: number): string => String(n).padStart(2, '0');

/** 'YYYYMMDDTHH:mm-0000' in UTC, the OASIS datetime format. */
export function oasisDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}-0000`;
}

/** Minimal CSV parser (double-quoted fields, doubled quotes inside them). Empty lines are dropped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const fields: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        fields.push(field);
        field = '';
      } else field += ch;
    }
    fields.push(field);
    rows.push(fields.map((f) => f.trim()));
  }
  return rows;
}

interface Interval {
  ms: number;
  price: number;
}

export class CaisoProvider extends BaseProvider {
  readonly id = 'caiso';

  override async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    if (region.iso !== 'CAISO' && region.rtNode) {
      const rt = await this.realTime(region.rtNode);
      const now = this.deps.now();
      const started = rt.filter((i) => i.ms <= now);
      const cur = started.length > 0 ? started[started.length - 1]! : rt[rt.length - 1]!;
      return {
        unit: '$/MWh',
        source: `CAISO OASIS ${CAISO_API.realTime.queryName} (${region.rtNode}, Western EIM)`,
        sourceUrl: CAISO_API.portalUrl,
        isLive: true,
        isStale: false,
        note: '15-minute real-time price in the Western Energy Imbalance Market at this area’s load point',
        value: cur.price,
        asOf: new Date(cur.ms).toISOString(),
      };
    }
    const intervals = await this.intervals(region);
    const now = this.deps.now();
    // Day-ahead rows cover the whole trading day, including hours that have not started yet:
    // "current" is the latest interval that has started (or the first one, if none has).
    const started = intervals.filter((i) => i.ms <= now);
    const current = started.length > 0 ? started[started.length - 1]! : intervals[0]!;
    return { ...this.meta(region), value: current.price, asOf: new Date(current.ms).toISOString() };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    if (req.kind !== 'wholesale') throw this.unavailable('unsupported', 'CAISO serves wholesale prices only');
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable('unsupported', 'unknown region');
    if (region.iso !== 'CAISO') throw this.unavailable('unsupported', 'history is day-ahead CAISO only');
    const intervals = await this.intervals(region);
    const points = intervals.map((i) => ({ t: new Date(i.ms).toISOString(), value: i.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1]!.t };
  }

  private meta(region: RegionRef): Omit<DataPoint<never>, 'value' | 'asOf'> {
    return {
      unit: '$/MWh',
      source: `CAISO OASIS ${CAISO_API.queryName} ${CAISO_API.marketRunId} (${region.isoZone})`,
      sourceUrl: CAISO_API.portalUrl,
      isLive: true,
      isStale: false,
      note: 'day-ahead market hourly LMP (cleared the day before), not the real-time price',
    };
  }

  /** The last few hours of 15-minute real-time prices at a Western EIM node, oldest first. */
  private realTime(node: string): Promise<Interval[]> {
    const rt = CAISO_API.realTime;
    const now = this.deps.now();
    // Quarter-hour buckets keep the shared download (and OASIS's rate limit) to one per 15 minutes.
    const end = Math.floor(now / 900_000) * 900_000 + 900_000;
    return this.memo.get(`rt:${node}:${end}`, async () => {
      const url = new URL(CAISO_API.endpoint);
      const q = url.searchParams;
      q.set('queryname', rt.queryName);
      q.set('market_run_id', rt.marketRunId);
      q.set('node', node);
      q.set('startdatetime', oasisDateTime(end - rt.lookbackMs));
      q.set('enddatetime', oasisDateTime(end));
      q.set('version', rt.version);
      q.set('resultformat', CAISO_API.resultFormat);
      return this.fetchParsed(url.toString(), node);
    });
  }

  /** Throttled OASIS download with one retry (a throttled or reset request usually works next turn). */
  private async fetchParsed(url: string, node: string): Promise<Interval[]> {
    const wait = this.deps.now === Date.now ? realWait : async () => undefined;
    for (let attempt = 0; ; attempt++) {
      await oasisTurn(this.deps.now, wait);
      try {
        return this.parse(await requestBytes(this.id, this.http, url), node);
      } catch (err) {
        // A malformed reply is a real answer; only dropped or refused connections are worth a retry.
        const reason = (err as { reason?: string }).reason;
        if (attempt >= 1 || reason === 'malformed' || reason === 'timeout') throw err;
      }
    }
  }

  /** The day's LMP intervals for the region's node, oldest first. */
  private intervals(region: RegionRef): Promise<Interval[]> {
    if (region.iso !== 'CAISO' || !region.isoZone) return Promise.reject(this.unavailable('unsupported', 'region is not in CAISO'));
    const node = region.isoZone;
    const now = this.deps.now();
    const today = new Date(now);
    let start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), CAISO_API.dayStartUtcHour);
    if (now < start) start -= DAY_MS;

    return this.memo.get(`lmp:${node}:${start}`, async () => {
      const url = new URL(CAISO_API.endpoint);
      const q = url.searchParams;
      q.set('queryname', CAISO_API.queryName);
      q.set('market_run_id', CAISO_API.marketRunId);
      q.set('node', node);
      q.set('startdatetime', oasisDateTime(start));
      q.set('enddatetime', oasisDateTime(start + DAY_MS));
      q.set('version', CAISO_API.version);
      q.set('resultformat', CAISO_API.resultFormat);
      return this.fetchParsed(url.toString(), node);
    });
  }

  private parse(zip: Uint8Array, node: string): Interval[] {
    let name: string;
    let text: string;
    try {
      const entry = readFirstZipEntry(zip);
      name = entry.name;
      text = new TextDecoder().decode(entry.data);
    } catch {
      throw this.unavailable('malformed', 'response was not a readable ZIP');
    }
    // On a bad request OASIS still answers 200 with a ZIP, but it holds an XML error report.
    if (!/\.csv$/i.test(name)) throw this.unavailable('malformed', 'OASIS returned an error report instead of CSV');

    const rows = parseCsv(text);
    const header = rows[0] ?? [];
    const cols = CAISO_API.columns;
    const startCol = header.indexOf(cols.intervalStart);
    const typeCol = header.indexOf(cols.lmpType);
    const nodeCol = header.indexOf(cols.node);
    const priceCol = cols.price.map((c) => header.indexOf(c)).find((i) => i >= 0) ?? -1;
    if (startCol < 0 || typeCol < 0 || priceCol < 0) throw this.unavailable('malformed', 'CSV is missing the expected columns');

    const byStart = new Map<number, Interval>();
    for (const row of rows.slice(1)) {
      if (row[typeCol] !== CAISO_API.lmpTypeTotal) continue;
      if (nodeCol >= 0 && row[nodeCol] !== node) continue;
      const ms = Date.parse(row[startCol] ?? '');
      const price = asNumber(row[priceCol]);
      if (Number.isNaN(ms) || price === null) continue;
      byStart.set(ms, { ms, price });
    }
    const intervals = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (intervals.length === 0) throw this.unavailable('malformed', 'no LMP rows for the node');
    return intervals;
  }
}
