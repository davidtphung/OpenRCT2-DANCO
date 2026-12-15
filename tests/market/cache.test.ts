// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// TTL cache with an injected clock: fresh until the TTL passes, then kept for stale fallback.

import { describe, expect, it } from 'vitest';
import { TTL_SECONDS, TtlCache } from '../../server/market/cache.js';

function clock(start = 1_000_000): { now: () => number; advance: (ms: number) => void } {
  let t = start;
  return { now: () => t, advance: (ms) => void (t += ms) };
}

describe('TtlCache', () => {
  it('uses the TTLs from the brief', () => {
    expect(TTL_SECONDS).toEqual({ retail: 24 * 3600, wholesale: 600, commodity: 900, gridmix: 900, history: 6 * 3600 });
  });

  it('returns undefined for a key that was never stored', () => {
    expect(new TtlCache(clock().now).get('nope')).toBeUndefined();
  });

  it('is fresh until the TTL passes, then stale but still there', () => {
    const c = clock();
    const cache = new TtlCache(c.now);
    cache.set('k', { v: 1 }, 1000);
    expect(cache.get('k')).toEqual({ value: { v: 1 }, fresh: true, storedAt: 1_000_000 });
    c.advance(999);
    expect(cache.get('k')?.fresh).toBe(true);
    c.advance(1);
    expect(cache.get('k')).toEqual({ value: { v: 1 }, fresh: false, storedAt: 1_000_000 });
    c.advance(365 * 24 * 3600 * 1000);
    expect(cache.get<{ v: number }>('k')?.value.v).toBe(1); // expired entries are kept for stale fallback
    expect(cache.size).toBe(1);
  });

  it('a new set refreshes the value, the TTL and storedAt', () => {
    const c = clock();
    const cache = new TtlCache(c.now);
    cache.set('k', 'old', 100);
    c.advance(500);
    cache.set('k', 'new', 100);
    expect(cache.get('k')).toEqual({ value: 'new', fresh: true, storedAt: 1_000_500 });
    expect(cache.size).toBe(1);
  });

  it('keeps keys independent and can be cleared', () => {
    const c = clock();
    const cache = new TtlCache(c.now);
    cache.set('a', 1, 10);
    cache.set('b', 2, 1000);
    c.advance(10);
    expect(cache.get('a')?.fresh).toBe(false);
    expect(cache.get('b')?.fresh).toBe(true);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get('b')).toBeUndefined();
  });

  it('evicts the oldest writes beyond maxEntries', () => {
    const cache = new TtlCache(clock().now, 2);
    cache.set('a', 1, 1000);
    cache.set('b', 2, 1000);
    cache.set('a', 3, 1000); // rewriting makes `a` the newest
    cache.set('c', 4, 1000);
    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')?.value).toBe(3);
    expect(cache.get('c')?.value).toBe(4);
  });

  it('defaults to the wall clock', () => {
    const cache = new TtlCache();
    cache.set('k', 1, 60_000);
    expect(cache.get('k')?.fresh).toBe(true);
  });
});
