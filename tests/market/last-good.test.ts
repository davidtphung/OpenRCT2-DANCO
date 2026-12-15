// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMarketSnapshot, seededSnapshot, snapshotBadge } from '../../src/market/client';

const mem = new Map<string, string>();
const fakeStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('getMarketSnapshot', () => {
  it('remembers a live snapshot and serves it as DELAYED when the backend is unreachable', async () => {
    vi.stubGlobal('localStorage', fakeStorage);
    const live = seededSnapshot('texas');
    live.wholesale = { ...live.wholesale, value: 41, isLive: true, isStale: false, source: 'ERCOT' };
    live.fetchedAt = new Date().toISOString();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(live), { status: 200 }));
    const first = await getMarketSnapshot('texas');
    expect(snapshotBadge(first)).toBe('LIVE');

    // A different region has nothing remembered: seeded, OFFLINE.
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline');
    });
    expect(snapshotBadge(await getMarketSnapshot('arizona'))).toBe('OFFLINE');

    // Same region after the share window: falls back to the remembered live data, flagged stale.
    vi.useFakeTimers({ now: Date.now() + 6 * 60_000, toFake: ['Date'] });
    const second = await getMarketSnapshot('texas');
    expect(second.wholesale.value).toBe(41);
    expect(second.wholesale.isStale).toBe(true);
    expect(snapshotBadge(second)).toBe('DELAYED');
    expect(second.wholesale.note).toContain('last live snapshot');
  });
});
