// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The town starts as a village and grows into a city over the years, the way city-builders do.
// Growth needs reliable power, jobs (operating plants, halls and factories) and goodwill; blackouts
// shrink it and a critical footprint slows it. Its electricity demand grows with it, so the market
// tightens as the city grows. Saves from before towns grew have no `town` and stay full size.

import { BState, type GameState } from './types';
import { bdef, BAL } from './data';
import { derived } from './derived';
import { levelOf } from './level';
import { logEvent } from './log';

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
  const next = MILESTONES[t.milestone];
  if (next && t.size >= next[0]) {
    t.milestone++;
    logEvent(state, 'good', `The town has grown into ${next[1]}. More homes and businesses mean more electricity demand: plan capacity ahead of the evening peak.`, { learn: 'merit-order' });
  }
}
