// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Cosmetic road traffic, Rush Hour style: cars drive both lanes of the main roads, keeping right.
// Purely visual (never touches the simulation): positions come from real time and a per-car hash,
// so nothing is stored. Density follows the town's size and the hour (morning and evening peaks).

import { Tile, hash2, hourOf, townSize, type GameState } from '../sim';

export interface Car {
  x: number;
  y: number;
  /** Travel axis: true along x (tile columns), false along y. */
  alongX: boolean;
  sign: 1 | -1;
  color: string;
}

const COLORS = ['#d23b3b', '#f4f4f4', '#2f6fd6', '#f2c230', '#2b2b2b', '#3aa05a', '#9aa1a8', '#f08a24', '#7a4bd6', '#e8e2d4'];

let linesKey = '';
let lines: { alongX: boolean; at: number; len: number }[] = [];

function roadLines(state: GameState): typeof lines {
  const m = state.map;
  const key = `${state.cfg.seed}|${state.cfg.regionId}|${state.flags['rev'] ?? 0}`;
  if (key === linesKey) return lines;
  lines = [];
  for (let y = 0; y < m.h; y++) {
    let n = 0;
    for (let x = 0; x < m.w; x++) if (m.tile[y * m.w + x] === Tile.Road || m.tile[y * m.w + x] === Tile.Bridge) n++;
    if (n > m.w * 0.6) lines.push({ alongX: true, at: y, len: m.w });
  }
  for (let x = 0; x < m.w; x++) {
    let n = 0;
    for (let y = 0; y < m.h; y++) if (m.tile[y * m.w + x] === Tile.Road || m.tile[y * m.w + x] === Tile.Bridge) n++;
    if (n > m.h * 0.6) lines.push({ alongX: false, at: x, len: m.h });
  }
  linesKey = key;
  return lines;
}

/** Traffic by hour of day: overnight lull, morning and evening rush. */
function hourFactor(h: number): number {
  if (h < 5) return 0.15;
  if (h < 7) return 0.5;
  if (h < 10) return 1.0;
  if (h < 16) return 0.65;
  if (h < 19) return 1.0;
  if (h < 22) return 0.5;
  return 0.25;
}

export function carsNow(state: GameState, nowMs: number, out: Car[]): Car[] {
  out.length = 0;
  const m = state.map;
  const t = nowMs / 1000;
  const density = Math.min(1.3, 0.3 + 0.7 * townSize(state)) * hourFactor(hourOf(state.tick));
  const ls = roadLines(state);
  ls.forEach((l, li) => {
    const n = Math.floor((l.len / 5) * density);
    for (let k = 0; k < n; k++) {
      const h = hash2(li, k, 77);
      const sign: 1 | -1 = h > 0.5 ? 1 : -1;
      const speed = 1.1 + hash2(li, k, 78) * 0.9;
      let s = (hash2(li, k, 79) * l.len + sign * speed * t) % l.len;
      if (s < 0) s += l.len;
      const lane = sign * 0.2;
      const x = l.alongX ? s : l.at + 0.5 - lane;
      const y = l.alongX ? l.at + 0.5 + lane : s;
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) continue;
      const tile = m.tile[ty * m.w + tx];
      if (tile !== Tile.Road && tile !== Tile.Bridge) continue;
      out.push({ x, y, alongX: l.alongX, sign, color: COLORS[Math.floor(hash2(li, k, 80) * COLORS.length)]! });
    }
  });
  return out;
}
