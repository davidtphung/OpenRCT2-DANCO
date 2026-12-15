// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The fixed-timestep simulation loop. One tick is one game hour. Everything
// here is deterministic: the same saved state stepped the same number of times
// always produces the same result.

import { spawnDailyTraffic, stepTrucks } from './agents';
import { stepTownDaily } from './town';
import { stepAiDaily } from './ai';
import { resolveAuctions, stepConstruction } from './build';
import { stepFootprintDaily, stepOpinionDaily, stepOverlaysDaily, stepWaterDealsDaily } from './community';
import { dailyFinance, monthlyFinance } from './economy';
import { stepEventsDaily } from './events';
import { makeEnv, stepGrid, utilityPlanning } from './grid';
import { applyIndustry, dailyIndustry, firmDemand, monthlyIndustry } from './industry';
import { dailyGpus } from './gpus';
import { stepRivalryDaily } from './rivalry';
import { aiCompete, monthlyLeague } from './league';
import { marketRoll, stepContractsDaily, stepMarketDaily } from './market';
import { stepTradeDaily } from './trade';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, type GameState } from './types';
import { checkOutcome, computeVp } from './victory';
import { combineFx, dayOf, hourOf, stepWeatherDaily } from './weather';

/** Hour of the daily market roll. */
export const ROLL_HOUR = 6;

export function stepTick(state: GameState): void {
  if (state.outcome.status !== 'playing' && !state.flags.freePlay) return;
  const hour = hourOf(state.tick);

  if (hour === 0) {
    stepWeatherDaily(state);
    stepEventsDaily(state);
    stepMarketDaily(state, combineFx(state));
    stepConstruction(state);
    resolveAuctions(state);
    stepAiDaily(state);
  }
  if (hour === ROLL_HOUR) marketRoll(state);

  const env = makeEnv(state);
  for (const f of state.firms) f.live.emissionsHour = 0;
  const fts = state.firms.map((f) => firmDemand(state, f.id, env));
  stepGrid(state, env, fts);
  for (const f of state.firms) applyIndustry(state, f.id, fts[f.id]!, env);
  stepTrucks(state);
  spawnDailyTraffic(state, hour);

  if (hour === 23) {
    const day = dayOf(state.tick);
    dailyIndustry(state, env);
    dailyGpus(state);
    stepContractsDaily(state);
    stepTradeDaily(state);
    stepRivalryDaily(state);
    aiCompete(state);
    stepFootprintDaily(state);
    stepOverlaysDaily(state);
    stepWaterDealsDaily(state);
    stepOpinionDaily(state);
    stepTownDaily(state);
    dailyFinance(state);
    state.grid.relServed *= 0.97;
    state.grid.relDemand *= 0.97;
    if ((day + 1) % DAYS_PER_MONTH === 0) {
      monthlyIndustry(state, env);
      monthlyFinance(state);
      monthlyLeague(state);
      utilityPlanning(state);
    }
    if ((day + 1) % DAYS_PER_YEAR === 0) state.grid.growth *= 1.015;
    computeVp(state);
    checkOutcome(state);
  }
  state.tick += 1;
}

export function stepTicks(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) stepTick(state);
}
