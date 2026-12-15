// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Orders to the Chief of Staff become ordinary, rule-checked game commands.
import { describe, expect, it } from 'vitest';
import { parseOrders, runActions, sanitizeActions, splitAiActions } from '../../src/advisor/actions';
import type { Game } from '../../src/game/controller';
import { applyCommand, newGame, region, seedBaseline, stepTicks, type Command, type GameState } from '../../src/sim';

const start = (): GameState => newGame({ seed: 7, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed'), level: 'simple' });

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

describe('Chief of Staff orders', () => {
  it('parses plain-language orders and ignores questions', () => {
    const s = start();
    expect(parseOrders(s, 'what should I build?')).toBeNull();
    expect(parseOrders(s, 'buy the best parcel and build a substation then speed up')).toEqual([{ do: 'buy_land' }, { do: 'build', type: 'substation', count: 1 }, { do: 'speed', speed: 3 }]);
    expect(parseOrders(s, 'set up a GPU data center')).toEqual([{ do: 'data_center', size: 'gpu' }]);
    expect(parseOrders(s, 'build two solar farms')).toEqual([{ do: 'build', type: 'solar', count: 2 }]);
    expect(parseOrders(s, 'fast forward 3 months')).toEqual([{ do: 'run', days: 90 }]);
    expect(parseOrders(s, 'borrow $50M')).toEqual([{ do: 'loan', amount: 50e6 }]);
    expect(parseOrders(s, 'research liquid cooling')).toEqual([{ do: 'research', tech: 'liquid-cooling' }]);
    expect(parseOrders(s, 'buy 2000 b300s')).toEqual([{ do: 'buy_gpus', chip: 'b300', count: 2000 }]);
    expect(parseOrders(s, 'buy 4k H100s')).toEqual([{ do: 'buy_gpus', chip: 'h100', count: 4000 }]);
    expect(parseOrders(s, 'fill the hall with gpus')).toEqual([{ do: 'buy_gpus', chip: 'b300' }]);
    expect(parseOrders(s, 'put my h200s on a 2 year contract')).toEqual([{ do: 'gpu_contract', chip: 'h200', months: 24 }]);
  });

  it('buys chips through the game rules and explains what is missing', () => {
    const s = start();
    const g = fakeGame(s);
    expect(runActions(g, [{ do: 'buy_gpus', chip: 'h100' }])[0]!.msg).toMatch(/AI compute hall first/);
    expect(sanitizeActions([{ do: 'buy_gpus', chip: 'b300', count: 999999 }, { do: 'buy_gpus', chip: 'z900' }])).toEqual([{ do: 'buy_gpus', chip: 'b300', count: 20000 }]);
  });

  it('runs a data center order end to end through game commands', () => {
    const s = start();
    const g = fakeGame(s);
    const r1 = runActions(g, [{ do: 'buy_land' }]);
    expect(r1[0]!.ok).toBe(true);
    stepTicks(s, 24 * 3);
    expect(s.parcels.some((p) => p.owner === 0)).toBe(true);
    const r2 = runActions(g, [{ do: 'data_center', size: 'air' }]);
    expect(r2.every((r) => r.ok)).toBe(true);
    const mine = s.buildings.filter((b) => b.firm === 0).map((b) => b.type).sort();
    expect(mine).toEqual(['cool_dry', 'hall_air', 'substation']);
  });

  it('only accepts known verbs from the AI', () => {
    expect(sanitizeActions([{ do: 'build', type: 'solar' }, { do: 'hack', x: 1 }, { do: 'build', type: 'deathstar' }, { do: 'speed', speed: 9 }])).toEqual([{ do: 'build', type: 'solar', count: 1 }]);
    const split = splitAiActions('Building a hall now.\nACTIONS: [{"do":"build","type":"hall_air"}]');
    expect(split.text).toBe('Building a hall now.');
    expect(split.actions).toEqual([{ do: 'build', type: 'hall_air', count: 1 }]);
    expect(splitAiActions('ACTIONS: [not json]').actions).toEqual([]);
  });
});
