// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { applyCommand, newGame, region, seedBaseline, stepTick, type CmdResult, type Command, type GameState } from '../../src/sim';

export function game(regionId = 'ohio', scenarioId = 'open-charter', seed = 42): GameState {
  return newGame({ seed, regionId, scenarioId, companyName: 'Test Co', baseline: seedBaseline(region(regionId)) });
}

export function run(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepTick(state);
}

export function cmd(state: GameState, c: Command): CmdResult {
  return applyCommand(state, c);
}

/** Buy the first open parcel matching a predicate for the player. */
export function claim(state: GameState, pred: (p: GameState['parcels'][number]) => boolean = () => true): GameState['parcels'][number] {
  const p = state.parcels.find((x) => x.owner === -1 && pred(x));
  if (!p) throw new Error('no parcel');
  const r = cmd(state, { t: 'bid', firm: 0, parcel: p.id, amount: p.price });
  if (!r.ok) throw new Error(r.msg);
  return p;
}
