// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Badge rules and the pure time-series maths (period parsing, trends, seasonality).

import { describe, expect, it } from 'vitest';
import { DAY_MS, lastDays, periodEndMs, periodKind, periodStartMs, seasonalFactors, trendPct, trendsOf } from '../../src/market/series.js';
import { badgeLabel, badgeOf } from '../../src/market/types.js';
import type { HistoryPoint } from '../../src/market/types.js';

/** `n` daily points ending on `end`, with value = f(index). */
function daily(n: number, end: string, f: (i: number) => number): HistoryPoint[] {
  const endMs = Date.parse(end);
  return Array.from({ length: n }, (_, i) => ({ t: new Date(endMs - (n - 1 - i) * DAY_MS).toISOString().slice(0, 10), value: f(i) }));
}

describe('badges', () => {
  it('maps isLive/isStale to LIVE, DELAYED and OFFLINE', () => {
    expect(badgeOf({ isLive: true, isStale: false })).toBe('LIVE');
    expect(badgeOf({ isLive: true, isStale: true })).toBe('DELAYED');
    expect(badgeOf({ isLive: false, isStale: false })).toBe('OFFLINE');
    expect(badgeOf({ isLive: false, isStale: true })).toBe('OFFLINE');
  });

  it('labels OFFLINE as simulated', () => {
    expect(badgeLabel('LIVE')).toBe('LIVE');
    expect(badgeLabel('DELAYED')).toBe('DELAYED');
    expect(badgeLabel('OFFLINE')).toBe('OFFLINE (simulated)');
  });
});

describe('period parsing', () => {
  it('recognises month, day, hour and instant labels', () => {
    expect(periodKind('2026-09')).toBe('month');
    expect(periodKind('2026-09-30')).toBe('day');
    expect(periodKind('2026-09-30T14')).toBe('hour');
    expect(periodKind('2026-09-30T14:15:00Z')).toBe('instant');
  });

  it('gives the start and the end of the period in UTC', () => {
    expect(periodStartMs('2026-09')).toBe(Date.UTC(2026, 8, 1));
    expect(periodEndMs('2026-09')).toBe(Date.UTC(2026, 9, 1));
    expect(periodEndMs('2026-12')).toBe(Date.UTC(2027, 0, 1));
    expect(periodStartMs('2026-09-30')).toBe(Date.UTC(2026, 8, 30));
    expect(periodEndMs('2026-09-30')).toBe(Date.UTC(2026, 9, 1));
    expect(periodEndMs('2026-09-30T14')).toBe(Date.UTC(2026, 8, 30, 15));
    expect(periodEndMs('2026-09-30T14:15:00Z')).toBe(Date.UTC(2026, 8, 30, 14, 15));
    expect(periodStartMs('not a date')).toBeNaN();
    expect(periodEndMs('not a date')).toBeNaN();
  });
});

describe('trendPct', () => {
  it('is the fractional change against the point `days` earlier', () => {
    const h = daily(40, '2026-12-15', (i) => 100 + i); // last = 139
    expect(trendPct(h, 7)).toBeCloseTo((139 - 132) / 132, 12);
    expect(trendPct(h, 30)).toBeCloseTo((139 - 109) / 109, 12);
  });

  it('is negative for a falling series and 0 for a flat one', () => {
    expect(trendPct(daily(10, '2026-12-15', (i) => 200 - 10 * i), 7)).toBeCloseTo((110 - 180) / 180, 12);
    expect(trendPct(daily(10, '2026-12-15', () => 5), 7)).toBe(0);
  });

  it('is null when the history does not reach back far enough', () => {
    const h = daily(40, '2026-12-15', (i) => 100 + i);
    expect(trendPct(h, 365)).toBeNull();
    expect(trendPct(h.slice(-1), 7)).toBeNull();
    expect(trendPct([], 7)).toBeNull();
    expect(trendPct(h, 0)).toBeNull();
  });

  it('accepts 365 daily points for a 365-day trend (364 days apart, within tolerance)', () => {
    const h = daily(365, '2026-12-15', (i) => 50 + i * 0.1);
    expect(trendPct(h, 365)).toBeCloseTo((h[364]!.value - h[0]!.value) / h[0]!.value, 12);
  });

  it('skips weekends: uses the closest point within two days of the target', () => {
    const h: HistoryPoint[] = [
      { t: '2026-12-04', value: 10 }, // Friday
      { t: '2026-12-07', value: 11 }, // Monday
      { t: '2026-12-11', value: 12 }, // Friday
      { t: '2026-12-13', value: 13.2 }, // Sunday: target for 7 days is Sunday the 6th, closest is Monday the 7th
    ];
    expect(trendPct(h, 7)).toBeCloseTo((13.2 - 11) / 11, 12);
  });

  it('handles monthly series: 30-day and 365-day trends work, a 7-day trend is null', () => {
    const months = ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
    const h = months.map((t, i) => ({ t, value: 10 + i }));
    expect(trendPct(h, 7)).toBeNull();
    expect(trendPct(h, 30)).toBeCloseTo((22 - 21) / 21, 12);
    expect(trendPct(h, 365)).toBeCloseTo((22 - 10) / 10, 12);
  });

  it('is null instead of dividing by zero, and ignores unparseable points', () => {
    expect(trendPct([{ t: '2026-12-08', value: 0 }, { t: '2026-12-15', value: 5 }], 7)).toBeNull();
    expect(trendPct([{ t: 'garbage', value: 1 }, { t: '2026-12-08', value: 4 }, { t: '2026-12-15', value: 5 }], 7)).toBeCloseTo(0.25, 12);
  });

  it('does not depend on the order of the input', () => {
    const h = daily(20, '2026-12-15', (i) => 100 + i * i);
    expect(trendPct([...h].reverse(), 7)).toBe(trendPct(h, 7));
  });

  it('trendsOf returns the three windows', () => {
    const h = daily(365, '2026-12-15', (i) => 100 + i);
    expect(trendsOf(h)).toEqual({ d7: trendPct(h, 7), d30: trendPct(h, 30), d365: trendPct(h, 365) });
  });
});

describe('seasonalFactors', () => {
  it('returns 12 multipliers with mean 1 that recover a known monthly pattern', () => {
    // July is 50% above every other month.
    const h = daily(365, '2026-12-15', () => 0).map((p) => ({ t: p.t, value: p.t.slice(5, 7) === '07' ? 150 : 100 }));
    const f = seasonalFactors(h);
    expect(f).toHaveLength(12);
    expect(f.reduce((a, b) => a + b, 0) / 12).toBeCloseTo(1, 12);
    const overall = (11 * 100 + 150) / 12;
    expect(f[6]).toBeCloseTo(150 / overall, 12);
    expect(f[0]).toBeCloseTo(100 / overall, 12);
    expect(f[11]).toBeCloseTo(100 / overall, 12);
  });

  it('works on a monthly series covering a year', () => {
    const months = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    const h = months.map((t) => ({ t, value: t.endsWith('-01') ? 20 : 10 }));
    const f = seasonalFactors(h); // the first point (2025-12) is exactly 365 days old and falls outside the window
    expect(f[0]).toBeCloseTo(20 / (130 / 12), 12);
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(12, 12);
  });

  it('is all 1s when there is not enough data', () => {
    const ones = Array.from({ length: 12 }, () => 1);
    expect(seasonalFactors([])).toEqual(ones);
    expect(seasonalFactors(daily(200, '2026-12-15', (i) => i + 1))).toEqual(ones); // only 7 calendar months
    expect(seasonalFactors(daily(365, '2026-12-15', () => 0))).toEqual(ones); // all zero: no meaningful ratio
  });

  it('only looks at the last 365 days', () => {
    const recent = daily(365, '2026-12-15', () => 100);
    const old = daily(365, '2025-12-15', () => 9999);
    expect(seasonalFactors([...old, ...recent])).toEqual(seasonalFactors(recent));
  });
});

describe('lastDays', () => {
  it('keeps the points within the window of the latest point, oldest first', () => {
    const h = daily(100, '2026-12-15', (i) => i);
    const cut = lastDays(h, 30);
    expect(cut[cut.length - 1]).toEqual(h[99]);
    expect(cut[0]!.t).toBe('2026-11-15');
    expect(cut).toHaveLength(31);
    expect(lastDays([...h].reverse(), 30)).toEqual(cut);
    expect(lastDays([], 30)).toEqual([]);
  });
});
