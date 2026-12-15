// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Minimal time-zone helpers (Intl only, no dependency). ERCOT publishes Central Prevailing Time
// and PJM Eastern Prevailing Time; freshness checks need real UTC instants.

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export interface WallClock {
  year: number;
  month: number; // 1..12
  day: number;
  hour: number; // 0..23
  minute: number;
}

/** Wall-clock date and time in `timeZone` at the UTC instant `utcMs`. */
export function wallClockAt(timeZone: string, utcMs: number): WallClock {
  const parts: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts['year'] ?? NaN,
    month: parts['month'] ?? NaN,
    day: parts['day'] ?? NaN,
    hour: parts['hour'] ?? NaN,
    minute: parts['minute'] ?? NaN,
  };
}

/** Zone offset (local minus UTC) in ms at the UTC instant `utcMs`. */
function offsetMs(timeZone: string, utcMs: number): number {
  const w = wallClockAt(timeZone, utcMs);
  const asIfUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  return asIfUtc - Math.floor(utcMs / 60_000) * 60_000;
}

/**
 * UTC instant of a wall-clock time in `timeZone`. `hour` may be 24 and `minute` may overflow
 * (Date.UTC normalises). In the repeated hour at the end of daylight saving time the earlier
 * (daylight) instant is returned; a time inside the skipped spring hour lands within an hour of it.
 */
export function zonedTimeToUtcMs(timeZone: string, year: number, month: number, day: number, hour = 0, minute = 0): number {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const first = naive - offsetMs(timeZone, naive);
  return naive - offsetMs(timeZone, first);
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' for a wall clock. */
export function isoDate(w: Pick<WallClock, 'year' | 'month' | 'day'>): string {
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}
