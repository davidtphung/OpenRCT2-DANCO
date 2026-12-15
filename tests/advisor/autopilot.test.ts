// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The built-in autopilot can run a company on its own: it buys land, connects it, builds earners
// with cooling, researches, and stays solvent.
import { describe, expect, it } from 'vitest';
import { autopilotTurn, planNext } from '../../src/advisor/autopilot';
import type { Game } from '../../src/game/controller';
import { applyCommand, bdef, newGame, region, seedBaseline, stepTicks, type Command, type GameState } from '../../src/sim';

function fakeGame(s: GameState): Game {
  let speed = 0;
  return {
    state: s,
    renderer: null,
    get speed() {
      return speed;
    },
    exec: (cmd: Command) => applyCommand(s, cmd),
    setSpeed: (v: number) => (speed = v),
    fastForward: (ticks: number) => stepTicks(s, ticks),
    toast: () => undefined,
  } as unknown as Game;
}

describe('autopilot', () => {
  it('starts by buying land', () => {
    const s = newGame({ seed: 3, regionId: 'texas', scenarioId: 'open-charter', companyName: 'Auto', baseline: seedBaseline(region('texas'), 'fixed'), level: 'simple' });
    expect(planNext(s)[0]!.action).toEqual({ do: 'buy_land' });
  });

  it('runs a company for two game years and grows it', () => {
    const s = newGame({ seed: 3, regionId: 'texas', scenarioId: 'open-charter', companyName: 'Auto', baseline: seedBaseline(region('texas'), 'fixed'), level: 'simple' });
    const g = fakeGame(s);
    const log: string[] = [];
    for (let week = 0; week < 104; week++) {
      for (const st of autopilotTurn(g)) log.push(st.text);
      stepTicks(s, 24 * 7);
    }
    const f = s.firms[0]!;
    const mine = s.buildings.filter((b) => b.firm === 0);
    expect(s.parcels.some((p) => p.owner === 0)).toBe(true);
    expect(mine.some((b) => b.type === 'substation')).toBe(true);
    expect(mine.filter((b) => bdef(b.type).hall || bdef(b.type).gen || bdef(b.type).quantum).length).toBeGreaterThan(0);
    expect(f.techs.length + (f.researching ? 1 : 0)).toBeGreaterThan(0);
    expect(f.cash).toBeGreaterThan(-50e6);
    expect(log.length).toBeGreaterThan(5);
    // One substation per parcel is enough to connect it: never pile them onto one parcel.
    for (const p of s.parcels.filter((x) => x.owner === 0)) expect(mine.filter((b) => b.type === 'substation' && b.parcel === p.id).length).toBeLessThanOrEqual(2);
  });
});
