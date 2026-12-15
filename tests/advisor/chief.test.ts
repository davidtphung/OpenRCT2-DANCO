// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The Chief of Staff's numbers must come from the game's own formulas.
import { describe, expect, it } from 'vitest';
import { bestBets, buildTimeline, chiefAnswer, chiefBriefing, findBuildingType, investmentMemo, memoText, projects } from '../../src/advisor/chief';
import { applyCommand, bdef, buildCost, canBuild, fmtTemp, minBid, newGame, permitDaysFor, PARCEL_SIZE, region, seedBaseline, stepTicks, type GameState } from '../../src/sim';

const start = (): GameState => newGame({ seed: 7, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed'), level: 'simple' });

function buyAndBuild(s: GameState, type: string): void {
  const p = s.parcels.find((x) => x.owner === -1 && x.gridMW >= 60 && minBid(x) < s.firms[0]!.cash * 0.3)!;
  expect(applyCommand(s, { t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }).ok).toBe(true);
  stepTicks(s, 24 * 3);
  const mine = s.parcels.find((x) => x.owner === 0)!;
  for (let dy = 0; dy < PARCEL_SIZE; dy++)
    for (let dx = 0; dx < PARCEL_SIZE; dx++)
      if (canBuild(s, 0, type, mine.x0 + dx, mine.y0 + dy).ok) {
        expect(applyCommand(s, { t: 'build', firm: 0, type, x: mine.x0 + dx, y: mine.y0 + dy }).ok).toBe(true);
        return;
      }
  throw new Error('no spot');
}

describe('Chief of Staff', () => {
  it('finds buildings by name and common words', () => {
    expect(findBuildingType('should I build a data center?')).toBe('hall_air');
    expect(findBuildingType('payback on a GPU hall')).toBe('hall_gpu');
    expect(findBuildingType('what about solar')).toBe('solar');
    expect(findBuildingType('gas peaker economics')).toBe('gaspeaker');
    expect(findBuildingType('do I need a substation')).toBe('substation');
    expect(findBuildingType('hello')).toBeNull();
    expect(findBuildingType('fund a fire department')).toBe('firestation');
    expect(findBuildingType('build a water cleaning plant')).toBe('watertreatment');
    expect(findBuildingType('how is my business doing')).toBeNull();
  });

  it('prices a project with the same cost and permit formulas the game charges', () => {
    const s = start();
    const m = investmentMemo(s, 'hall_air');
    const cost = buildCost(s, s.firms[0]!, bdef('hall_air'));
    expect(m.capex).toBeCloseTo(cost.total);
    expect(m.timeline.permitDays).toBe(permitDaysFor(s, s.firms[0]!, bdef('hall_air')));
    expect(m.timeline.totalDays).toBe(m.timeline.permitDays + m.timeline.buildDays);
    expect(m.revenue).toBeGreaterThan(0);
    expect(m.paybackYears).not.toBeNull();
    expect(m.paybackYears!).toBeCloseTo(m.capex / m.net);
    expect(memoText(m)).toMatch(/Payback .* years/);
  });

  it('a substation is an enabler, not an earner', () => {
    const m = investmentMemo(start(), 'substation');
    expect(m.revenue).toBe(0);
    expect(m.note).toMatch(/connects up to/);
  });

  it('tracks projects under permits with an online date', () => {
    const s = start();
    buyAndBuild(s, 'substation');
    const ps = projects(s);
    expect(ps.length).toBe(1);
    expect(ps[0]!.stage).toBe('permits');
    expect(ps[0]!.daysLeft).toBeGreaterThanOrEqual(buildTimeline(s, 'substation').buildDays);
    expect(chiefAnswer(s, 'when will my projects be online?')).toMatch(/Substation: in permits/);
  });

  it('answers money questions with numbers and ranks best bets', () => {
    const s = start();
    expect(chiefAnswer(s, 'what is the payback on a battery?')).toMatch(/Battery/);
    expect(chiefAnswer(s, 'how is my cash?')).toMatch(/Cash/);
    expect(chiefAnswer(s, 'what are my contracts worth')).toMatch(/hourly index price/);
    const bets = bestBets(s, 3);
    expect(bets.length).toBeGreaterThan(0);
    for (let i = 1; i < bets.length; i++) expect(bets[i - 1]!.npv10).toBeGreaterThanOrEqual(bets[i]!.npv10);
  });

  it('keeps the briefing small enough to send to the AI', () => {
    const s = start();
    stepTicks(s, 24 * 40);
    const b = chiefBriefing(s);
    expect(b).toMatch(/THE COMPANY/);
    expect(b.length).toBeLessThan(6000);
  });

  it('shows temperatures in Fahrenheit with Celsius alongside', () => {
    expect(fmtTemp(0)).toBe('32 °F (0 °C)');
    expect(fmtTemp(30)).toBe('86 °F (30 °C)');
    expect(fmtTemp(-6)).toBe('21 °F (-6 °C)');
  });
});
