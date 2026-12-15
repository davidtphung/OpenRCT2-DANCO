// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { BAL, combineFx, hashState, levelOf, newGame, region, seedBaseline, stepTicks } from '../../src/sim';

const start = (level?: 'simple' | 'pro') => newGame({ seed: 7, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed'), level });

describe('Simple and Pro levels', () => {
  it('Pro is the full game: identical to a game with no level (older saves)', () => {
    const a = start('pro');
    const b = start();
    stepTicks(a, 24 * 40);
    stepTicks(b, 24 * 40);
    b.cfg.level = 'pro'; // the only difference: the saved setting itself
    expect(hashState(a)).toBe(hashState(b));
  });

  it('Simple gives the player more cash and rivals less', () => {
    const s = start('simple');
    const p = start('pro');
    expect(s.firms[0]!.cash).toBeCloseTo(p.firms[0]!.cash * 1.5);
    expect(s.firms[1]!.cash).toBeLessThan(p.firms[1]!.cash);
    expect(levelOf(s).damage).toBeLessThan(levelOf(p).damage);
    expect(BAL.startCash).toBeGreaterThan(0);
  });

  it('Simple runs deterministically too', () => {
    const a = start('simple');
    const b = start('simple');
    stepTicks(a, 24 * 30);
    stepTicks(b, 24 * 30);
    expect(hashState(a)).toBe(hashState(b));
  });
});

describe('live conditions at game start', () => {
  it('uses the real temperature and nuclear outages', () => {
    const baseline = { ...seedBaseline(region('texas'), 'real'), conditions: { tempC: -6, tempLabel: 'Snow', nuclearOutagePct: 20, sources: ['NWS', 'EIA'] } };
    const s = newGame({ seed: 1, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline });
    expect(s.weather.tempNoise).toBeLessThan(-5);
    expect(combineFx(s).fleetOutage['nuclear']).toBeCloseTo(0.12);
    expect(s.log.some((l) => l.text.includes('Live weather'))).toBe(true);
    expect(s.log.some((l) => l.text.includes('20.0% of US nuclear'))).toBe(true);
    stepTicks(s, 24 * 31);
    expect(combineFx(s).fleetOutage['nuclear'] ?? 0).toBeLessThan(0.12);
  });
});
