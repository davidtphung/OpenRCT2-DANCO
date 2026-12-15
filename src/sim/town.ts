// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The town starts as a village and grows into a city over the years, the way city-builders do.
// Growth needs reliable power, jobs (operating plants, halls and factories) and goodwill; blackouts
// shrink it and a critical footprint slows it. Its electricity demand grows with it, so the market
// tightens as the city grows. Saves from before towns grew have no `town` and stay full size.

import { BState, Tile, type GameState } from './types';
import { bdef, BAL } from './data';
import { derived, touch } from './derived';
import { levelOf } from './level';
import { logEvent } from './log';
import { hash2 } from './rng';

export const TOWN_START = 0.35;
export const TOWN_MAX = 1.6;

const MILESTONES: [number, string][] = [
  [0.5, 'a growing town'],
  [0.8, 'a small city'],
  [1.1, 'a city'],
  [1.4, 'a metropolis'],
];

/** Town size: 1 is the full town the map was drawn with; older saves count as full size. */
export function townSize(state: Pick<GameState, 'town'>): number {
  return state.town?.size ?? 1;
}

/** Multiplier on the town's electricity demand for its current size (1 at full size). */
export function townDemandFactor(state: Pick<GameState, 'town'>): number {
  const s = townSize(state);
  return 0.45 + 0.55 * Math.min(s, 1) + 0.25 * Math.max(0, s - 1);
}

export function townLabel(size: number): string {
  if (size < 0.5) return 'Village';
  if (size < 0.8) return 'Town';
  if (size < 1.1) return 'Small city';
  if (size < 1.4) return 'City';
  return 'Metropolis';
}

export function stepTownDaily(state: GameState): void {
  const t = state.town;
  if (!t) return;
  const outage = state.grid.townOutageHours > t.outageSeen;
  t.outageSeen = state.grid.townOutageHours;
  if (outage) {
    t.size = Math.max(TOWN_START * 0.8, t.size - 0.004);
    return;
  }
  let jobs = 0;
  for (const b of state.buildings) if (b.state === BState.On && bdef(b.type).cat !== 'community') jobs++;
  const alive = state.firms.filter((f) => f.alive);
  const opinion = alive.length ? alive.reduce((s, f) => s + f.opinion, 0) / alive.length : 50;
  const jobsF = Math.min(1.6, 0.35 + jobs * 0.05);
  const opF = Math.max(0.3, Math.min(1.4, opinion / 55));
  const footF = state.footprint.value >= BAL.footprint.elevated ? 0.4 : 1;
  const civicF = 1 + Math.min(0.5, derived(state).reduce((a, d) => a + d.civicGrowth, 0));
  const rate = 0.0016 * jobsF * opF * footF * civicF * levelOf(state).townGrowth;
  t.size = Math.min(TOWN_MAX, t.size + rate * (1 - t.size / (TOWN_MAX + 0.1)));
  annexIfGrown(state);
  const next = MILESTONES[t.milestone];
  if (next && t.size >= next[0]) {
    t.milestone++;
    logEvent(state, 'good', `The town has grown into ${next[1]}. More homes and businesses mean more electricity demand: plan capacity ahead of the evening peak.`, { learn: 'merit-order' });
  }
}

// ---------------------------------------------------------------- the city takes land
// As the town grows past a small city it spreads onto the land around it: every step of growth it
// annexes the unowned parcel nearest its centre (homes, shops, schools), and the remaining land next
// to town gets dearer. Firms compete with the city for the best-connected land.

export const ANNEX_FROM = 0.62;
export const ANNEX_STEP = 0.11;

function townCentre(state: GameState): { x: number; y: number } {
  const town = state.parcels.filter((p) => p.owner === -2);
  if (!town.length) return { x: state.map.w / 2, y: state.map.h / 2 };
  return { x: town.reduce((a, p) => a + p.x0 + p.size / 2, 0) / town.length, y: town.reduce((a, p) => a + p.y0 + p.size / 2, 0) / town.length };
}

function nextToTown(state: GameState, px: number, py: number): boolean {
  return state.parcels.some((q) => q.owner === -2 && Math.abs(q.px - px) + Math.abs(q.py - py) === 1);
}

export function annexIfGrown(state: GameState): void {
  const t = state.town;
  if (!t) return;
  const want = Math.max(0, Math.floor((t.size - ANNEX_FROM) / ANNEX_STEP) + (t.size >= ANNEX_FROM ? 1 : 0));
  const have = state.flags['town:annexed'] ?? 0;
  if (want <= have) return;
  const c = townCentre(state);
  const options = state.parcels.filter((p) => p.owner === -1 && !p.auction && p.type !== 'river' && nextToTown(state, p.px, p.py));
  state.flags['town:annexed'] = have + 1;
  if (!options.length) return;
  options.sort((a, b) => Math.hypot(a.x0 - c.x, a.y0 - c.y) + hash2(a.px, a.py, 5) * 3 - (Math.hypot(b.x0 - c.x, b.y0 - c.y) + hash2(b.px, b.py, 5) * 3));
  const p = options[0]!;
  p.owner = -2;
  state.flags[`town:annex:${p.id}`] = Math.round(t.size * 1000);
  const m = state.map;
  for (let dy = 0; dy < p.size; dy++)
    for (let dx = 0; dx < p.size; dx++) {
      const i = (p.y0 + dy) * m.w + p.x0 + dx;
      if (m.tile[i] === Tile.Land || m.tile[i] === Tile.Rocks) m.tile[i] = Tile.Town;
      else if (m.tile[i] === Tile.Trees && hash2(p.x0 + dx, p.y0 + dy, 9) < 0.6) m.tile[i] = Tile.Town;
    }
  // Land next to the growing city gets dearer.
  for (const q of state.parcels) if (q.owner === -1 && nextToTown(state, q.px, q.py)) q.price = Math.round(q.price * 1.12);
  state.flags['rev'] = (state.flags['rev'] ?? 0) + 1;
  touch(state);
  logEvent(state, 'event', `The city is spreading: it has zoned parcel ${String.fromCharCode(65 + p.px)}${p.py + 1} for new homes and shops. Land next to town is scarcer and dearer now.`, { x: p.x0 + 3, y: p.y0 + 3 });
}
