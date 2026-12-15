// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// In-memory TTL cache with an injectable clock. Expired entries are KEPT so the fallback chain
// can serve them as stale data when a refresh fails.
//
// Scope: one cache per process. On serverless (Vercel) that means per warm function instance,
// and it is lost on a cold start: the CDN `Cache-Control: s-maxage` set by the handler does the
// real work there. This cache mainly protects upstream APIs from bursts within one instance.

export type CacheKind = 'retail' | 'wholesale' | 'commodity' | 'gridmix' | 'history';

/** How long a successful live fetch is reused before the provider is asked again. */
export const TTL_SECONDS: Record<CacheKind, number> = {
  retail: 24 * 60 * 60, // monthly series: once a day is plenty
  wholesale: 10 * 60,
  commodity: 15 * 60,
  gridmix: 15 * 60,
  history: 6 * 60 * 60,
};

export interface CacheHit<T> {
  value: T;
  /** False once the TTL has passed: usable only as a stale fallback. */
  fresh: boolean;
  /** Epoch ms when the value was stored. */
  storedAt: number;
}

interface Entry {
  value: unknown;
  storedAt: number;
  expiresAt: number;
}

export class TtlCache {
  private readonly entries = new Map<string, Entry>();
  private readonly now: () => number;
  private readonly maxEntries: number;

  /** `maxEntries` is a safety net only (keys are bounded by regions x kinds x symbols): oldest writes go first. */
  constructor(now: () => number = Date.now, maxEntries = 1000) {
    this.now = now;
    this.maxEntries = maxEntries;
  }

  set(key: string, value: unknown, ttlMs: number): void {
    const storedAt = this.now();
    this.entries.delete(key); // re-insert so Map order tracks recency of writes
    this.entries.set(key, { value, storedAt, expiresAt: storedAt + ttlMs });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }

  /** The caller states the type it stored under this key. Returns undefined if never stored. */
  get<T>(key: string): CacheHit<T> | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    return { value: entry.value as T, fresh: this.now() < entry.expiresAt, storedAt: entry.storedAt };
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }
}
