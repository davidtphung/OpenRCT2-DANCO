// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Seeded, serialisable random number generator (mulberry32). All simulation
// randomness flows through an `Rng` whose single integer of state lives in the
// saved game, so a save + the same commands always replays identically.

export interface Rng {
  s: number;
}

export function makeRng(seed: number): Rng {
  return { s: seed >>> 0 || 0x9e3779b9 };
}

/** Uniform float in [0, 1). */
export function rand(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(r: Rng, lo: number, hiInclusive: number): number {
  return lo + Math.floor(rand(r) * (hiInclusive - lo + 1));
}

export function randRange(r: Rng, lo: number, hi: number): number {
  return lo + rand(r) * (hi - lo);
}

export function chance(r: Rng, p: number): boolean {
  return rand(r) < p;
}

export function pick<T>(r: Rng, items: readonly T[]): T {
  return items[Math.floor(rand(r) * items.length)] as T;
}

export function pickWeighted<T>(r: Rng, items: readonly T[], weight: (t: T) => number): T | undefined {
  let total = 0;
  for (const it of items) total += Math.max(0, weight(it));
  if (total <= 0) return undefined;
  let x = rand(r) * total;
  for (const it of items) {
    x -= Math.max(0, weight(it));
    if (x <= 0) return it;
  }
  return items[items.length - 1];
}

export function shuffle<T>(r: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand(r) * (i + 1));
    const tmp = items[i] as T;
    items[i] = items[j] as T;
    items[j] = tmp;
  }
  return items;
}

/** Roughly normal(0,1) via the sum of three uniforms (cheap, bounded, deterministic). */
export function randNorm(r: Rng): number {
  return (rand(r) + rand(r) + rand(r) - 1.5) * 2;
}

/** Stateless hash to [0,1) for render-time or per-tile variation that must not consume RNG state. */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
