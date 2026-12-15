// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Number formatting for the UI.

export function money(v: number, digits?: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(digits ?? 2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(digits ?? (a >= 1e8 ? 0 : 1))}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(digits ?? 0)}k`;
  return `${sign}$${a.toFixed(a < 10 ? 2 : 0)}`;
}

export const mw = (v: number): string => `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} MW`;
export const pct = (v: number, digits = 0): string => `${(v * 100).toFixed(digits)}%`;
export const signedPct = (v: number | null | undefined): string => (v === null || v === undefined ? 'n/a' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`);

export function qty(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(1)}k`;
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

export function price(v: number): string {
  return v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 100 ? v.toFixed(0) : v.toFixed(2);
}
