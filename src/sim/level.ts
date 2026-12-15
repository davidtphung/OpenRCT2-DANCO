// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Play levels. Pro is the full simulation exactly as designed and balanced.
// Simple keeps every system but softens it: more starting cash, faster permits and
// construction, gentler disasters and protests, calmer prices, cheaper loans, weaker rivals.

import type { GameState, Level } from './types';

export interface LevelMods {
  label: string;
  blurb: string;
  startCash: number;
  rivalCash: number;
  buildSpeed: number;
  permitDays: number;
  damage: number;
  priceVol: number;
  interest: number;
  /** Opinion below which residents may blockade a site. */
  protestBelow: number;
  protestDelay: number;
  /** How fast the town grows. */
  townGrowth: number;
}

export const LEVELS: Record<Level, LevelMods> = {
  simple: {
    label: 'Simple',
    blurb: 'Learn the ropes: 50% more starting cash, faster permits and construction, half the storm damage, fewer protests, calmer prices, cheaper loans and slower rivals.',
    startCash: 1.5,
    rivalCash: 0.6,
    buildSpeed: 1.35,
    permitDays: 0.65,
    damage: 0.5,
    priceVol: 0.55,
    interest: 0.6,
    protestBelow: 20,
    protestDelay: 0.5,
    townGrowth: 1.4,
  },
  pro: {
    label: 'Pro',
    blurb: 'The full simulation: real permitting times, full disaster damage, protests, volatile markets and rivals at full strength.',
    startCash: 1,
    rivalCash: 1,
    buildSpeed: 1,
    permitDays: 1,
    damage: 1,
    priceVol: 1,
    interest: 1,
    protestBelow: 32,
    protestDelay: 1,
    townGrowth: 1,
  },
};

export const LEVEL_IDS: Level[] = ['simple', 'pro'];

/** Older saves have no level: they were played under the full rules. */
export function levelOf(state: Pick<GameState, 'cfg'>): LevelMods {
  return LEVELS[state.cfg.level ?? 'pro'];
}
