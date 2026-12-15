// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Tiny defensive narrowing helpers for untrusted JSON (upstream API payloads, seed files,
// /api/market responses). Pure: shared by browser and server code.

export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/**
 * Finite number from a JSON number or a numeric string ('8.61').
 * Returns null for null/undefined/''/'.'/'NA' and anything non-finite: callers skip such rows.
 */
export function asNumber(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  if (typeof x !== 'string') return null;
  const s = x.trim();
  if (s === '' || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function asString(x: unknown): string | null {
  return typeof x === 'string' && x.length > 0 ? x : null;
}
