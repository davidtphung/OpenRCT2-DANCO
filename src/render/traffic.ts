// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Cosmetic road traffic for a living city: cars drive both lanes of the main roads, keeping right,
// keep their distance, and stop at the traffic signals that guard every crossing of two main roads.
// Purely visual (never touches the simulation); it steps on real time between frames. Density follows
// the town's size and the hour (morning and evening peaks).

import { Tile, hash2, hourOf, townSize, type GameState } from '../sim';

export interface Car {
  x: number;
  y: number;
  /** Travel axis: true along x (tile columns), false along y. */
  alongX: boolean;
  sign: 1 | -1;
  color: string;
  braking: boolean;
}

export interface Crossing {
  x: number;
  y: number;
  /** Phase offset so neighbouring signals are not all in step (a "green wave" along the roads). */
  offset: number;
}

export type Light = 'G' | 'A' | 'R';

const COLORS = ['#d23b3b', '#f4f4f4', '#2f6fd6', '#f2c230', '#2b2b2b', '#3aa05a', '#9aa1a8', '#f08a24', '#7a4bd6', '#e8e2d4', '#1f3b70', '#c9c9c9'];
export const STREET_NAMES = ['Main St', 'Grid Ave', 'Volt St', 'Ampere Rd', 'Turbine Way', 'Solar Blvd', 'Kilowatt Ave', 'Hub St', 'Dynamo Dr', 'Transformer Ln', 'Market St', 'Harbor Rd', 'Ridge Rd', 'Mesa Blvd', 'Canal St', 'Union Ave'];

interface Line {
  alongX: boolean;
  at: number;
  len: number;
  stops: number[];
}

interface SimCar {
  s: number;
  v: number;
  vmax: number;
  color: string;
  braking: boolean;
}

let key = '';
let lines: Line[] = [];
let crossings: Crossing[] = [];
let lanes: SimCar[][] = [];
let lastMs = 0;

/** Signal cycle (seconds): along-x green, amber, all-red, along-y green, amber, all-red. */
const CYCLE = 11;
const GX = 4.4;
const AMBER = 0.9;
const CLEAR = 0.3;

export function lightFor(c: Crossing, alongX: boolean, nowMs: number): Light {
  const t = ((nowMs / 1000 + c.offset) % CYCLE + CYCLE) % CYCLE;
  const xStart = 0;
  const yStart = GX + AMBER + CLEAR;
  const half = (start: number): Light => {
    const d = t - start;
    if (d >= 0 && d < GX) return 'G';
    if (d >= GX && d < GX + AMBER) return 'A';
    return 'R';
  };
  return alongX ? half(xStart) : half(yStart);
}

function isRoad(state: GameState, x: number, y: number): boolean {
  const m = state.map;
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
  const t = m.tile[y * m.w + x];
  return t === Tile.Road || t === Tile.Bridge;
}

function rebuild(state: GameState): void {
  const m = state.map;
  lines = [];
  for (let y = 0; y < m.h; y++) {
    let n = 0;
    for (let x = 0; x < m.w; x++) if (isRoad(state, x, y)) n++;
    if (n > m.w * 0.6) lines.push({ alongX: true, at: y, len: m.w, stops: [] });
  }
  for (let x = 0; x < m.w; x++) {
    let n = 0;
    for (let y = 0; y < m.h; y++) if (isRoad(state, x, y)) n++;
    if (n > m.h * 0.6) lines.push({ alongX: false, at: x, len: m.h, stops: [] });
  }
  crossings = [];
  for (const a of lines)
    if (a.alongX)
      for (const b of lines)
        if (!b.alongX && isRoad(state, b.at, a.at)) {
          crossings.push({ x: b.at, y: a.at, offset: ((b.at + a.at) * 0.37) % CYCLE });
          a.stops.push(b.at);
          b.stops.push(a.at);
        }
  for (const l of lines) l.stops.sort((p, q) => p - q);
  lanes = lines.flatMap(() => [[], []]);
}

/** Every crossing of two main roads (each has traffic signals). */
export function crossingsNow(state: GameState): Crossing[] {
  const k = `${state.cfg.seed}|${state.cfg.regionId}|${state.flags['rev'] ?? 0}`;
  if (k !== key) {
    key = k;
    rebuild(state);
  }
  return crossings;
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

function crossingAt(line: Line, at: number): Crossing | undefined {
  return line.alongX ? crossings.find((c) => c.x === at && c.y === line.at) : crossings.find((c) => c.y === at && c.x === line.at);
}

/** Steps every car on real time since the last frame and lists them for drawing. */
export function carsNow(state: GameState, nowMs: number, out: Car[]): Car[] {
  crossingsNow(state);
  out.length = 0;
  const dt = lastMs ? Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000)) : 0;
  lastMs = nowMs;
  const density = Math.min(1.3, 0.3 + 0.7 * townSize(state)) * hourFactor(hourOf(state.tick));
  lines.forEach((l, li) => {
    for (let dir = 0; dir < 2; dir++) {
      const sign: 1 | -1 = dir === 0 ? 1 : -1;
      const lane = lanes[li * 2 + dir]!;
      const want = Math.floor((l.len / 10) * density);
      // Spawn at the entry end when there is room; cars that leave the map are removed.
      if (lane.length < want && dt > 0) {
        // Far below demand (morning rush): cars pull out of driveways along the road; otherwise they
        // drive in from the edge of the map.
        const deficit = want - lane.length;
        const r = hash2(li * 2 + dir, Math.floor(nowMs / 61), 83);
        const entry = deficit > 2 ? r * l.len : sign > 0 ? -0.5 : l.len + 0.5;
        const clear = lane.every((o) => Math.abs(o.s - entry) > 2.2) && !l.stops.some((st) => entry > st - 0.6 && entry < st + 1.6);
        if (clear) {
          const h = hash2(li * 2 + dir, Math.floor(nowMs / 97), 81);
          lane.push({ s: entry, v: deficit > 2 ? 0.3 : 1.4, vmax: 1.2 + h * 0.9, color: COLORS[Math.floor(hash2(li, Math.floor(nowMs / 53), 80) * COLORS.length)]!, braking: false });
          // keep lane order: furthest ahead first
          lane.sort((a, b) => (sign > 0 ? b.s - a.s : a.s - b.s));
        }
      }
      // Seed a fresh road with cars already spread along it.
      if (lane.length === 0 && dt === 0) {
        for (let k = 0; k < want; k++) lane.push({ s: hash2(li, k + dir * 100, 79) * l.len, v: 1.4, vmax: 1.2 + hash2(li, k, 78) * 0.9, color: COLORS[Math.floor(hash2(li, k, 80) * COLORS.length)]!, braking: false });
        lane.sort((a, b) => (sign > 0 ? b.s - a.s : a.s - b.s));
      }
      // Lane order: lane[0] is the car furthest ahead.
      for (let i = 0; i < lane.length; i++) {
        const c = lane[i]!;
        let limit = c.vmax;
        const ahead = lane[i - 1];
        if (ahead) limit = Math.min(limit, Math.max(0, (Math.abs(ahead.s - c.s) - 0.75) * 2.2));
        // Next signal ahead on this road.
        for (const stopAt of sign > 0 ? l.stops : [...l.stops].reverse()) {
          const line = sign > 0 ? stopAt - 0.2 : stopAt + 1.2;
          const dist = (line - c.s) * sign;
          if (dist < -0.05) continue;
          if (dist > 3) break;
          const cr = crossingAt(l, stopAt);
          const light = cr ? lightFor(cr, l.alongX, nowMs) : 'G';
          if (light === 'R' || (light === 'A' && dist > 0.6)) limit = Math.min(limit, Math.max(0, dist * 2.4));
          break;
        }
        const target = Math.min(c.vmax, limit);
        c.braking = target < c.v - 0.05;
        c.v += Math.max(-4 * dt, Math.min(1.2 * dt, target - c.v));
        c.s += sign * c.v * dt;
      }
      for (let i = lane.length - 1; i >= 0; i--) {
        const c = lane[i]!;
        if (c.s < -1 || c.s > l.len + 1 || lane.length > want + 3) lane.splice(i, 1);
      }
      const laneOff = sign * 0.2;
      for (const c of lane) {
        const x = l.alongX ? c.s : l.at + 0.5 - laneOff;
        const y = l.alongX ? l.at + 0.5 + laneOff : c.s;
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (!isRoad(state, tx, ty)) continue;
        out.push({ x, y, alongX: l.alongX, sign, color: c.color, braking: c.braking });
      }
    }
  });
  return out;
}

/** A street name for a main road, stable per map. */
export function streetName(alongX: boolean, at: number): string {
  return STREET_NAMES[Math.floor(hash2(alongX ? 1 : 2, at, 7) * STREET_NAMES.length)]!;
}
