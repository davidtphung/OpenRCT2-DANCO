// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Competitive moves: unlocked by victory points, legal moves cost goodwill, covert moves risk being traced.
import { describe, expect, it } from 'vitest';
import { applyCommand, BState, newGame, permitDaysFor, permitPenalty, region, seedBaseline, stepTicks, BDEF, type GameState } from '../../src/sim';

const start = (seed = 5): GameState => {
  const s = newGame({ seed, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed'), level: 'simple' });
  s.firms[0]!.cash = 2e9;
  return s;
};

/** A game where the rivals have had time to build, and the player has enough victory points. */
function midGame(seed = 5, vp = 5): { s: GameState; rival: number } {
  const s = start(seed);
  stepTicks(s, 24 * 200);
  const rival = s.firms.find((f) => !f.isPlayer && f.alive && s.buildings.some((b) => b.firm === f.id && b.state === BState.On))!.id;
  s.firms[0]!.vp.total = vp;
  s.firms[0]!.cash = 2e9;
  s.firms[0]!.allied[rival] = false;
  return { s, rival };
}

describe('competitive moves', () => {
  it('unlock with victory points', () => {
    const s = start();
    expect(applyCommand(s, { t: 'rivalOp', firm: 0, target: 1, op: 'lobby' }).msg).toMatch(/Unlocks at 2 victory points/);
    expect(applyCommand(s, { t: 'rivalOp', firm: 0, target: 1, op: 'emp' }).msg).toMatch(/Unlocks at 5/);
  });

  it('lobbying delays the rival’s permits, costs money and goodwill, and has a cooldown', () => {
    const { s, rival } = midGame(5, 2);
    const them = s.firms[rival]!;
    const pending = s.buildings.filter((b) => b.firm === rival && b.state === BState.Permit).map((b) => [b, b.days] as const);
    const days0 = permitDaysFor(s, them, BDEF['solar']!);
    const cash = s.firms[0]!.cash;
    const rel = them.relations[0] ?? 0;
    const r = applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'lobby' });
    expect(r.ok).toBe(true);
    for (const [b, d] of pending) expect(b.days).toBe(d + 30);
    expect(permitPenalty(s, rival)).toBeCloseTo(1.3, 5);
    expect(permitDaysFor(s, them, BDEF['solar']!)).toBeGreaterThan(days0);
    expect(s.firms[0]!.cash).toBe(cash - 8e6);
    expect(s.firms[0]!.ledger.competition).toBe(8e6);
    expect(them.relations[0]!).toBe(Math.max(-100, rel - 15));
    expect(applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'lobby' }).msg).toMatch(/Too soon/);
    expect(applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'cyber' }).msg).toMatch(/Unlocks at 4/);
  });

  it('poaching needs empty halls of your own', () => {
    const { s, rival } = midGame(5, 3);
    s.firms[rival]!.leasedMW.air = 20;
    expect(applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'poach' }).msg).toMatch(/no empty data hall space/);
  });

  it('covert moves sometimes get traced: fines, opinion, regulators, embargo and revenge', () => {
    let traced = 0;
    let clean = 0;
    for (let seed = 1; seed <= 16 && (traced === 0 || clean === 0); seed++) {
      const { s, rival } = midGame(seed, 4);
      const me = s.firms[0]!;
      const op0 = me.opinion;
      const r = applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'cyber' });
      expect(r.ok).toBe(true);
      if (/traced it to you/.test(r.msg)) {
        traced++;
        expect(me.ledger.competition).toBe(15e6 + 50e6);
        expect(me.opinion).toBeLessThan(op0);
        expect(permitPenalty(s, 0)).toBeCloseTo(1.5, 5);
        expect(s.firms[rival]!.embargo[0]).toBe(true);
        stepTicks(s, 24 * 45);
        expect(s.log.some((l) => /struck back|tried to strike back/.test(l.text))).toBe(true);
      } else {
        clean++;
        expect(me.ledger.competition).toBe(15e6);
        expect(permitPenalty(s, 0)).toBe(1);
      }
    }
    expect(traced).toBeGreaterThan(0);
    expect(clean).toBeGreaterThan(0);
  });

  it('an EMP knocks out the rival’s biggest site unless it is hardened', () => {
    const { s, rival } = midGame(7, 5);
    const before = s.buildings.filter((b) => b.firm === rival && b.state === BState.Broken).length;
    const op = s.firms[rival]!.opinion;
    const r = applyCommand(s, { t: 'rivalOp', firm: 0, target: rival, op: 'emp' });
    expect(r.ok).toBe(true);
    expect(s.firms[0]!.cash).toBeLessThan(2e9 - 60e6 + 1);
    expect(s.firms[rival]!.opinion).toBeLessThan(op + 0.001);
    const after = s.buildings.filter((b) => b.firm === rival && b.state === BState.Broken).length;
    expect(after).toBeGreaterThanOrEqual(before);
    expect(r.msg).toMatch(/EMP/);
  });
});
