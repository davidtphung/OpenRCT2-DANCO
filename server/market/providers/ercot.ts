// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// ERCOT Public API provider: real-time 15-minute settlement point prices for a hub, wholesale only.
// Needs three env vars (subscription key + the registered user's name and password). An ID token
// is obtained with the documented ROPC flow and cached until shortly before it expires.
//
// NOT VERIFIED AGAINST THE LIVE API: written from the public documentation, tested only against
// synthetic fixtures. See docs/MARKET_DATA.md for the first-live-run checklist.

import { asNumber, asString, isRecord } from '../../../src/market/narrow.js';
import { findRegion } from '../../../src/market/seeded.js';
import type { DataPoint, HistoryPoint, HistoryRequest, RegionRef } from '../../../src/market/types.js';
import { ProviderUnavailable } from '../errors.js';
import { requestJson } from '../http.js';
import { isoDate, wallClockAt, zonedTimeToUtcMs } from '../tz.js';
import { BaseProvider } from './base.js';
import type { ProviderDeps } from './base.js';

/**
 * Every URL and parameter in one place, so it is easy to correct after the first live run.
 * Docs: https://developer.ercot.com/applications/pubapi/user-guide/registration-and-authentication/
 * and https://developer.ercot.com/applications/pubapi/user-guide/using-api/ (API explorer:
 * https://apiexplorer.ercot.com/).
 */
export const ERCOT_API = {
  docsUrl: 'https://developer.ercot.com/applications/pubapi/user-guide/registration-and-authentication/',
  productUrl: 'https://www.ercot.com/mp/data-products/data-product-details?id=NP6-905-CD',
  subscriptionKeyEnv: 'ERCOT_SUBSCRIPTION_KEY',
  usernameEnv: 'ERCOT_USERNAME',
  passwordEnv: 'ERCOT_PASSWORD',
  token: {
    /** Azure AD B2C resource-owner-password-credentials flow. */
    url: 'https://ercotb2c.b2clogin.com/ercotb2c.onmicrosoft.com/B2C_1_PUBAPI-ROPC-FLOW/oauth2/v2.0/token',
    /** Public client id of the ERCOT Public API application (documented by ERCOT: not a secret). */
    clientId: 'fec253ea-0d06-4272-a5e6-b478baeecd70',
    scope: 'openid fec253ea-0d06-4272-a5e6-b478baeecd70 offline_access',
    grantType: 'password',
    responseType: 'id_token',
    tokenField: 'id_token',
    expiresInField: 'expires_in',
    defaultLifetimeSeconds: 3600,
    /** Ask for a new token this long before the current one expires. */
    refreshMarginMs: 5 * 60_000,
  },
  data: {
    /** NP6-905-CD: Settlement Point Prices at Resource Nodes, Hubs and Load Zones. */
    url: 'https://api.ercot.com/api/public-reports/np6-905-cd/spp_node_zone_hub',
    subscriptionKeyHeader: 'Ocp-Apim-Subscription-Key',
    settlementPointParam: 'settlementPoint',
    dateFromParam: 'deliveryDateFrom',
    dateToParam: 'deliveryDateTo',
    fields: {
      date: 'deliveryDate',
      hour: 'deliveryHour', // hour ending, 1..24
      interval: 'deliveryInterval', // 1..4 (15 minutes each)
      point: 'settlementPoint',
      price: 'settlementPointPrice',
    },
  },
  /** Delivery dates and hours are Central Prevailing Time. */
  timeZone: 'America/Chicago',
} as const;

export interface ErcotCredentials {
  subscriptionKey: string | undefined;
  username: string | undefined;
  password: string | undefined;
}

interface Interval {
  ms: number;
  price: number;
}

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

export class ErcotProvider extends BaseProvider {
  readonly id = 'ercot';
  private readonly credentials: ErcotCredentials;
  private token: { value: string; expiresAt: number } | undefined;
  private tokenRequest: Promise<string> | undefined;

  constructor(deps: ProviderDeps, credentials: ErcotCredentials) {
    super(deps);
    this.credentials = credentials;
  }

  override async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    const intervals = await this.intervals(region);
    const latest = intervals[intervals.length - 1]!;
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }

  override async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    if (req.kind !== 'wholesale') throw this.unavailable('unsupported', 'ERCOT serves wholesale prices only');
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable('unsupported', 'unknown region');
    const intervals = await this.intervals(region);
    const points = intervals.map((i) => ({ t: new Date(i.ms).toISOString(), value: i.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1]!.t };
  }

  private meta(region: RegionRef): Omit<DataPoint<never>, 'value' | 'asOf'> {
    return {
      unit: '$/MWh',
      source: `ERCOT Public API NP6-905-CD settlement point prices (${region.isoZone})`,
      sourceUrl: ERCOT_API.productUrl,
      isLive: true,
      isStale: false,
      note: 'real-time 15-minute settlement point price',
    };
  }

  /** Yesterday's and today's 15-minute intervals for the region's settlement point, oldest first. */
  private intervals(region: RegionRef): Promise<Interval[]> {
    if (region.iso !== 'ERCOT' || !region.isoZone) return Promise.reject(this.unavailable('unsupported', 'region is not in ERCOT'));
    const point = region.isoZone;
    const now = this.deps.now();
    const from = isoDate(wallClockAt(ERCOT_API.timeZone, now - DAY_MS));
    const to = isoDate(wallClockAt(ERCOT_API.timeZone, now));

    return this.memo.get(`spp:${point}:${from}:${to}`, async () => {
      const cfg = ERCOT_API.data;
      const subscriptionKey = this.requireKey(this.credentials.subscriptionKey, ERCOT_API.subscriptionKeyEnv);
      const idToken = await this.idToken();
      const url = new URL(cfg.url);
      url.searchParams.set(cfg.settlementPointParam, point);
      url.searchParams.set(cfg.dateFromParam, from);
      url.searchParams.set(cfg.dateToParam, to);
      let payload: unknown;
      try {
        payload = await requestJson(this.id, this.http, url.toString(), {
          headers: { accept: 'application/json', [cfg.subscriptionKeyHeader]: subscriptionKey, authorization: `Bearer ${idToken}` },
        });
      } catch (err) {
        if (err instanceof ProviderUnavailable && err.reason === 'http') this.token = undefined; // e.g. 401: sign in again next time
        throw err;
      }
      return this.parse(payload, point);
    });
  }

  private parse(payload: unknown, point: string): Interval[] {
    const names = ERCOT_API.data.fields;
    const fields = isRecord(payload) ? payload['fields'] : undefined;
    const data = isRecord(payload) ? payload['data'] : undefined;
    if (!Array.isArray(fields) || !Array.isArray(data)) throw this.unavailable('malformed', 'fields/data arrays are missing');
    const columns = fields.map((f) => (isRecord(f) ? asString(f['name']) : null));
    const col = { date: columns.indexOf(names.date), hour: columns.indexOf(names.hour), interval: columns.indexOf(names.interval), point: columns.indexOf(names.point), price: columns.indexOf(names.price) };
    if (col.date < 0 || col.hour < 0 || col.interval < 0 || col.price < 0) throw this.unavailable('malformed', 'expected fields are missing');

    const byStart = new Map<number, Interval>();
    for (const row of data) {
      if (!Array.isArray(row)) continue;
      const cells: unknown[] = row;
      const date = DATE_RE.exec(asString(cells[col.date]) ?? '');
      const hour = asNumber(cells[col.hour]);
      const interval = asNumber(cells[col.interval]);
      const price = asNumber(cells[col.price]);
      if (!date || hour === null || interval === null || price === null) continue;
      if (hour < 1 || hour > 24 || interval < 1 || interval > 4) continue;
      if (col.point >= 0 && typeof cells[col.point] === 'string' && cells[col.point] !== point) continue;
      const ms = zonedTimeToUtcMs(ERCOT_API.timeZone, Number(date[1]), Number(date[2]), Number(date[3]), hour - 1, (interval - 1) * 15);
      byStart.set(ms, { ms, price });
    }
    const intervals = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (intervals.length === 0) throw this.unavailable('malformed', 'no usable settlement point price rows');
    return intervals;
  }

  /** Cached ID token; one sign-in at a time. Credentials go only to the token endpoint, in the form body. */
  private idToken(): Promise<string> {
    const now = this.deps.now();
    if (this.token && now < this.token.expiresAt) return Promise.resolve(this.token.value);
    this.tokenRequest ??= this.signIn().finally(() => {
      this.tokenRequest = undefined;
    });
    return this.tokenRequest;
  }

  private async signIn(): Promise<string> {
    const cfg = ERCOT_API.token;
    const username = this.requireKey(this.credentials.username, ERCOT_API.usernameEnv);
    const password = this.requireKey(this.credentials.password, ERCOT_API.passwordEnv);
    const form = new URLSearchParams({
      username,
      password,
      grant_type: cfg.grantType,
      scope: cfg.scope,
      client_id: cfg.clientId,
      response_type: cfg.responseType,
    });
    let payload: unknown;
    try {
      payload = await requestJson(this.id, this.http, cfg.url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: form.toString(),
      });
    } catch (err) {
      if (err instanceof ProviderUnavailable && err.reason === 'http') {
        throw this.unavailable('http', `sign-in was rejected (${err.message.replace(/^ercot: /, '')})`);
      }
      throw err;
    }
    const value = isRecord(payload) ? asString(payload[cfg.tokenField]) : null;
    if (!value) throw this.unavailable('malformed', 'sign-in response had no id_token');
    const lifetime = (isRecord(payload) ? asNumber(payload[cfg.expiresInField]) : null) ?? cfg.defaultLifetimeSeconds;
    this.token = { value, expiresAt: this.deps.now() + lifetime * 1000 - cfg.refreshMarginMs };
    return value;
  }
}
