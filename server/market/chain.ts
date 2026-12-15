// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The fallback chain. For every request, in this order:
//   1. a fresh cache hit of live data;
//   2. the live providers in priority order (first success wins and is cached);
//   3. an expired cached live value, flagged `isStale: true` with when it was fetched and why
//      the refresh failed;
//   4. the seeded baseline (`isLive: false`), with the reason live data is missing in the note.
// It never throws for a region/symbol the seed knows, and it never invents a number: every
// value is either a provider's reading or the labelled seed.

import { HISTORY_MAX_DAYS } from '../../src/market/seeded.js';
import { DAY_MS, lastDays, periodEndMs, periodKind } from '../../src/market/series.js';
import type { DataPoint, HistoryPoint, HistoryRequest, MarketDataProvider, RegionRef, Sector } from '../../src/market/types.js';
import { TTL_SECONDS } from './cache.js';
import type { CacheKind, TtlCache } from './cache.js';
import { ProviderUnavailable } from './errors.js';
import { DEFAULT_TIMEOUT_MS } from './http.js';

const HOUR_MS = 3_600_000;

/**
 * A successfully fetched reading older than this is still served, but flagged `isStale`
 * (badge DELAYED). Age is measured from the END of the period the reading refers to.
 */
export const FRESHNESS_WINDOW_MS = {
  wholesale: 2 * HOUR_MS,
  dailySeries: 4 * DAY_MS,
  monthlySeries: 100 * DAY_MS,
  /** Not in the original brief: hourly generation mix older than a day is flagged too. */
  gridmix: 24 * HOUR_MS,
} as const;

/** After a failed refresh, do not call the failing upstream again for this long (per cache key). */
const DEFAULT_RETRY_AFTER_MS = 60_000;

export interface ChainResult<T> {
  point: DataPoint<T>;
  /** Which link of the chain answered. */
  via: 'cache' | 'live' | 'stale-cache' | 'seeded';
  /**
   * True when a live source that should have answered failed (HTTP error, timeout, bad payload),
   * so this answer is a stand-in that may improve soon. False for "no key configured" and
   * "no live source exists": those do not change from one minute to the next.
   */
  degraded: boolean;
}

export interface ChainOptions {
  /** Live providers in priority order. */
  live: MarketDataProvider[];
  /** The always-available baseline. Must implement getGridMix. */
  seeded: MarketDataProvider;
  cache: TtlCache;
  now?: () => number;
  /** Budget for one provider call, including every request it makes. */
  timeoutMs?: number;
  retryAfterMs?: number;
}

interface Failure {
  transient: boolean;
  /** Shown in notes: '<provider>: <detail>', free of secrets by ProviderUnavailable's contract. */
  text: string;
  unsupported: boolean;
}

interface Request<T> {
  kind: CacheKind;
  key: string;
  fromLive: (provider: MarketDataProvider) => Promise<DataPoint<T>>;
  fromSeed: () => Promise<DataPoint<T>>;
  /** Freshness window for a reading with this `asOf`. */
  windowMs: (asOf: string) => number;
}

const seriesWindow = (asOf: string): number =>
  periodKind(asOf) === 'month' ? FRESHNESS_WINDOW_MS.monthlySeries : FRESHNESS_WINDOW_MS.dailySeries;

function joinNotes(...parts: (string | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join('; ');
}

function describeAge(ms: number): string {
  return ms < 2 * DAY_MS ? `${Math.max(1, Math.round(ms / HOUR_MS))} h` : `${Math.round(ms / DAY_MS)} days`;
}

function clampDays(days: number): number {
  return Number.isFinite(days) ? Math.min(HISTORY_MAX_DAYS, Math.max(1, Math.floor(days))) : HISTORY_MAX_DAYS;
}

export class MarketChain implements MarketDataProvider {
  readonly id = 'chain';
  private readonly live: MarketDataProvider[];
  private readonly seeded: MarketDataProvider;
  private readonly cache: TtlCache;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly retryAfterMs: number;
  private readonly inflight = new Map<string, Promise<ChainResult<unknown>>>();
  private readonly recentFailures = new Map<string, { at: number; failures: Failure[] }>();

  constructor(options: ChainOptions) {
    this.live = options.live;
    this.seeded = options.seeded;
    this.cache = options.cache;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.retryAfterMs = options.retryAfterMs ?? DEFAULT_RETRY_AFTER_MS;
  }

  // MarketDataProvider: the chain is itself a provider that always answers.
  async getRetailRate(region: RegionRef, sector: Sector): Promise<DataPoint> {
    return (await this.retail(region, sector)).point;
  }
  async getWholesalePrice(region: RegionRef): Promise<DataPoint> {
    return (await this.wholesale(region)).point;
  }
  async getCommodity(symbol: string): Promise<DataPoint> {
    return (await this.commodity(symbol)).point;
  }
  async getGridMix(region: RegionRef): Promise<DataPoint<Record<string, number>>> {
    return (await this.gridMix(region)).point;
  }
  async getHistory(req: HistoryRequest): Promise<DataPoint<HistoryPoint[]>> {
    return (await this.history(req)).point;
  }

  retail(region: RegionRef, sector: Sector): Promise<ChainResult<number>> {
    return this.resolve({
      kind: 'retail',
      key: `retail:${region.id}:${sector}`,
      fromLive: (p) => p.getRetailRate(region, sector),
      fromSeed: () => this.seeded.getRetailRate(region, sector),
      windowMs: () => FRESHNESS_WINDOW_MS.monthlySeries,
    });
  }

  wholesale(region: RegionRef): Promise<ChainResult<number>> {
    return this.resolve({
      kind: 'wholesale',
      key: `wholesale:${region.id}`,
      fromLive: (p) => p.getWholesalePrice(region),
      fromSeed: () => this.seeded.getWholesalePrice(region),
      windowMs: () => FRESHNESS_WINDOW_MS.wholesale,
    });
  }

  commodity(symbol: string): Promise<ChainResult<number>> {
    return this.resolve({
      kind: 'commodity',
      key: `commodity:${symbol}`,
      fromLive: (p) => p.getCommodity(symbol),
      fromSeed: () => this.seeded.getCommodity(symbol),
      windowMs: seriesWindow,
    });
  }

  gridMix(region: RegionRef): Promise<ChainResult<Record<string, number>>> {
    const mixOf = (p: MarketDataProvider): Promise<DataPoint<Record<string, number>>> =>
      p.getGridMix ? p.getGridMix(region) : Promise.reject(new ProviderUnavailable(p.id, 'unsupported', 'does not serve the grid mix'));
    return this.resolve({
      kind: 'gridmix',
      key: `gridmix:${region.id}`,
      fromLive: mixOf,
      fromSeed: () => mixOf(this.seeded),
      windowMs: () => FRESHNESS_WINDOW_MS.gridmix,
    });
  }

  /**
   * Live history is always fetched and cached as the full 365-day window (one cache entry per
   * series, whatever `days` is asked for) and trimmed on the way out.
   */
  async history(req: HistoryRequest): Promise<ChainResult<HistoryPoint[]>> {
    const days = clampDays(req.days);
    const sector = req.kind === 'retail' ? (req.sector ?? 'industrial') : undefined;
    const full: HistoryRequest = { kind: req.kind, id: req.id, days: HISTORY_MAX_DAYS };
    if (sector) full.sector = sector;
    const result = await this.resolve<HistoryPoint[]>({
      kind: 'history',
      key: `history:${req.kind}:${req.id}:${sector ?? ''}`,
      fromLive: (p) => p.getHistory(full),
      fromSeed: () => this.seeded.getHistory({ ...full, days }),
      windowMs: req.kind === 'wholesale' ? () => FRESHNESS_WINDOW_MS.wholesale : req.kind === 'retail' ? () => FRESHNESS_WINDOW_MS.monthlySeries : seriesWindow,
    });
    if (result.via === 'seeded') return result; // already generated for exactly `days`
    return { ...result, point: { ...result.point, value: lastDays(result.point.value, days) } };
  }

  // -------------------------------------------------------------------------------------------

  /** Concurrent identical requests share one run (a snapshot fans out to dozens of lookups). */
  private resolve<T>(req: Request<T>): Promise<ChainResult<T>> {
    const running = this.inflight.get(req.key);
    if (running) return running as Promise<ChainResult<T>>;
    const run = this.run(req).finally(() => this.inflight.delete(req.key));
    this.inflight.set(req.key, run);
    return run;
  }

  private async run<T>(req: Request<T>): Promise<ChainResult<T>> {
    const cached = this.cache.get<DataPoint<T>>(req.key);
    if (cached?.fresh) return { point: this.withFreshness(cached.value, req), via: 'cache', degraded: false };

    const outcome = await this.tryLive(req);
    if (!Array.isArray(outcome)) return { point: this.withFreshness(outcome, req), via: 'live', degraded: false };
    const failures = outcome;

    const degraded = failures.some((f) => f.transient);
    // "Not applicable" is not worth reporting; "no key" and real failures are.
    const why = failures.filter((f) => !f.unsupported).map((f) => f.text).join('; ');
    if (cached) {
      const fetched = new Date(cached.storedAt).toISOString();
      const note = joinNotes(cached.value.note, `stale: last fetched ${fetched}, refresh failed (${why || 'no live source answered'})`);
      return { point: { ...cached.value, isStale: true, note }, via: 'stale-cache', degraded: true };
    }
    const seeded = await req.fromSeed();
    const point = why ? { ...seeded, note: joinNotes(seeded.note, `live source unavailable (${why})`) } : seeded;
    return { point, via: 'seeded', degraded };
  }

  /** The first live reading (already cached), or the list of failures. */
  private async tryLive<T>(req: Request<T>): Promise<DataPoint<T> | Failure[]> {
    const startedAt = this.now();
    const recent = this.recentFailures.get(req.key);
    if (recent && startedAt - recent.at < this.retryAfterMs) return recent.failures;

    const failures: Failure[] = [];
    for (const provider of this.live) {
      try {
        const point = await this.withTimeout(provider.id, req.fromLive(provider));
        this.recentFailures.delete(req.key);
        this.cache.set(req.key, point, TTL_SECONDS[req.kind] * 1000);
        return point;
      } catch (err) {
        if (err instanceof ProviderUnavailable) {
          failures.push({ transient: err.transient, text: err.message, unsupported: err.reason === 'unsupported' });
        } else {
          // A bug in a provider. Its message is not trusted to be free of secrets: report the fact only.
          failures.push({ transient: true, text: `${provider.id}: unexpected error`, unsupported: false });
        }
      }
    }
    if (failures.some((f) => f.transient)) this.recentFailures.set(req.key, { at: startedAt, failures });
    else this.recentFailures.delete(req.key);
    return failures;
  }

  private withTimeout<T>(providerId: string, work: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new ProviderUnavailable(providerId, 'timeout', `timed out after ${this.timeoutMs} ms`)),
        this.timeoutMs,
      );
    });
    work.catch(() => undefined); // if the timeout wins, a late rejection must not go unhandled
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }

  /** Flags a live reading that is older than the freshness window for its kind. */
  private withFreshness<T>(point: DataPoint<T>, req: Request<T>): DataPoint<T> {
    if (!point.isLive || point.isStale) return point;
    const end = periodEndMs(point.asOf);
    if (Number.isNaN(end)) return { ...point, isStale: true, note: joinNotes(point.note, 'delayed: the time of the latest reading is unknown') };
    const age = this.now() - end;
    if (age <= req.windowMs(point.asOf)) return point;
    return { ...point, isStale: true, note: joinNotes(point.note, `delayed: the latest reading is ${describeAge(age)} old`) };
  }
}
