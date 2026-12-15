// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Pure time-series helpers shared by browser and server: period parsing, trend and
// seasonality maths. No I/O and no wall clock: every function is a pure function of its inputs.

import type { HistoryPoint } from './types.js';

export const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

const MONTH_RE = /^(\d{4})-(\d{2})$/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HOUR_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})$/;

export type PeriodKind = 'month' | 'day' | 'hour' | 'instant';

/** Classifies a period label: '2026-09' (month), '2026-09-30' (day), '2026-09-30T14' (UTC hour) or a full ISO instant. */
export function periodKind(t: string): PeriodKind {
  if (MONTH_RE.test(t)) return 'month';
  if (DAY_RE.test(t)) return 'day';
  if (HOUR_RE.test(t)) return 'hour';
  return 'instant';
}

/** Start of the period in epoch ms (UTC). NaN if the label cannot be parsed. */
export function periodStartMs(t: string): number {
  let m = MONTH_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, 1);
  m = DAY_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = HOUR_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]));
  return Date.parse(t);
}

/**
 * End of the period in epoch ms (UTC): the first instant after it. A reading's age is measured
 * from here, so a monthly value for September is "0 days old" on 1 October. NaN if unparseable.
 */
export function periodEndMs(t: string): number {
  const start = periodStartMs(t);
  if (Number.isNaN(start)) return start;
  switch (periodKind(t)) {
    case 'month': {
      const d = new Date(start);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
    case 'day':
      return start + DAY_MS;
    case 'hour':
      return start + HOUR_MS;
    case 'instant':
      return start;
  }
}

/** Points with a parseable time, sorted oldest first. */
function timed(history: HistoryPoint[]): { ms: number; value: number }[] {
  const out: { ms: number; value: number }[] = [];
  for (const p of history) {
    const ms = periodStartMs(p.t);
    if (Number.isFinite(ms) && Number.isFinite(p.value)) out.push({ ms, value: p.value });
  }
  return out.sort((a, b) => a.ms - b.ms);
}

/**
 * Fractional change between the latest point and the point closest to `days` days before it
 * (0.05 = +5%). The reference point must lie within max(2 days, 10% of the window) of the target
 * date, so a 7-day trend is null for a monthly series and a 365-day trend is null for 30 days of data.
 */
export function trendPct(history: HistoryPoint[], days: number): number | null {
  if (!(days > 0)) return null;
  const pts = timed(history);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1]!;
  const target = last.ms - days * DAY_MS;
  const tolerance = Math.max(2, days * 0.1) * DAY_MS;
  let best: { ms: number; value: number } | null = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i]!;
    if (!best || Math.abs(p.ms - target) < Math.abs(best.ms - target)) best = p;
  }
  if (!best || Math.abs(best.ms - target) > tolerance || best.value === 0) return null;
  const change = (last.value - best.value) / best.value;
  return Number.isFinite(change) ? change : null;
}

/** The three trend windows the UI shows. */
export function trendsOf(history: HistoryPoint[]): { d7: number | null; d30: number | null; d365: number | null } {
  return { d7: trendPct(history, 7), d30: trendPct(history, 30), d365: trendPct(history, 365) };
}

/**
 * 12 month-of-year multipliers (index 0 = January, mean exactly 1 up to rounding) from up to
 * 365 days of history ending at the latest point: each month's mean divided by the mean of the
 * monthly means. All 1s when the window does not cover all 12 calendar months.
 */
export function seasonalFactors(history: HistoryPoint[]): number[] {
  const flat = Array.from({ length: 12 }, () => 1);
  const pts = timed(history);
  if (pts.length === 0) return flat;
  const cutoff = pts[pts.length - 1]!.ms - 365 * DAY_MS;
  const sum = new Array<number>(12).fill(0);
  const count = new Array<number>(12).fill(0);
  for (const p of pts) {
    if (p.ms <= cutoff) continue;
    const month = new Date(p.ms).getUTCMonth();
    sum[month] = sum[month]! + p.value;
    count[month] = count[month]! + 1;
  }
  if (count.some((c) => c === 0)) return flat;
  const means = sum.map((s, i) => s / count[i]!);
  const overall = means.reduce((a, b) => a + b, 0) / 12;
  if (!Number.isFinite(overall) || overall <= 0) return flat;
  const factors = means.map((m) => m / overall);
  return factors.every((f) => Number.isFinite(f) && f >= 0) ? factors : flat;
}

/**
 * The points no more than `days` days older than the latest point (oldest first, unparseable
 * points dropped). The window is inclusive so a monthly series keeps its year-ago point.
 */
export function lastDays(history: HistoryPoint[], days: number): HistoryPoint[] {
  const withMs = history
    .map((p) => ({ p, ms: periodStartMs(p.t) }))
    .filter((x) => Number.isFinite(x.ms))
    .sort((a, b) => a.ms - b.ms);
  if (withMs.length === 0) return [];
  const cutoff = withMs[withMs.length - 1]!.ms - days * DAY_MS;
  return withMs.filter((x) => x.ms >= cutoff).map((x) => x.p);
}
