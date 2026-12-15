// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Direct air capture lowers the Global Footprint; desalination water can be sold to the town.
import { describe, expect, it } from 'vitest';
import { applyCommand, BState, derived, minBid, newGame, opinionParts, PARCEL_SIZE, canBuild, region, seedBaseline, stepTicks, waterDeal, type GameState } from '../../src/sim';

const start = (): GameState => {
  const s = newGame({ seed: 11, regionId: 'arizona', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('arizona'), 'fixed'), level: 'simple' });
  s.firms[0]!.cash = 2e9;
  return s;
};

function own(s: GameState): void {
  const p = s.parcels.find((x) => x.owner === -1 && x.gridMW >= 60)!;
  expect(applyCommand(s, { t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }).ok).toBe(true);
  stepTicks(s, 24 * 3);
}

function place(s: GameState, type: string): void {
  for (const p of s.parcels.filter((x) => x.owner === 0))
    for (let dy = 0; dy < PARCEL_SIZE; dy++)
      for (let dx = 0; dx < PARCEL_SIZE; dx++)
        if (canBuild(s, 0, type, p.x0 + dx, p.y0 + dy).ok) {
          expect(applyCommand(s, { t: 'build', firm: 0, type, x: p.x0 + dx, y: p.y0 + dy }).ok).toBe(true);
          return;
        }
  throw new Error(`no spot for ${type}`);
}

function finish(s: GameState): void {
  for (const b of s.buildings) if (b.firm === 0) {
    b.state = BState.On;
    b.days = 0;
    b.trucks = 0;
  }
}

describe('desalination and the town water deal', () => {
  it('needs a plant, then pays for delivered water and lifts opinion', () => {
    const s = start();
    own(s);
    expect(applyCommand(s, { t: 'waterDeal', firm: 0, qtyDay: 20, months: 120 }).ok).toBe(false);
    place(s, 'substation');
    place(s, 'desal');
    finish(s);
    stepTicks(s, 24);
    expect(derived(s)[0]!.desalAF).toBe(60);
    const r = applyCommand(s, { t: 'waterDeal', firm: 0, qtyDay: 40, months: 120 });
    expect(r.ok).toBe(true);
    const deal = waterDeal(s, 0)!;
    expect(deal.qty).toBe(40);
    const goods0 = s.firms[0]!.ledger.goods;
    stepTicks(s, 24 * 5);
    expect(s.firms[0]!.ledger.goods).toBeGreaterThan(goods0);
    expect(opinionParts(s, 0).water).not.toBe(0);
    expect(applyCommand(s, { t: 'waterDeal', firm: 0, qtyDay: 500, months: 120 }).ok).toBe(false); // cannot promise more than the plants make
  });
});

describe('direct air capture', () => {
  it('needs carbon capture research and pulls CO2 out of the footprint', () => {
    const s = start();
    own(s);
    place(s, 'substation');
    const p = s.parcels.find((x) => x.owner === 0)!;
    let blocked = true;
    for (let dy = 0; dy < PARCEL_SIZE && blocked; dy++) for (let dx = 0; dx < PARCEL_SIZE && blocked; dx++) if (canBuild(s, 0, 'dac', p.x0 + dx, p.y0 + dy).ok) blocked = false;
    expect(blocked).toBe(true);
    s.firms[0]!.techs.push('ccs');
    place(s, 'dac');
    finish(s);
    const a = start();
    stepTicks(s, 24 * 20);
    stepTicks(a, 24 * 20 + 24 * 3);
    expect(s.footprint.stock).toBeLessThan(a.footprint.stock);
  });
});

describe('click-to-fix: rush repairs', () => {
  it('pays to bring a damaged building back today', () => {
    const s = start();
    own(s);
    place(s, 'substation');
    finish(s);
    const b = s.buildings.find((x) => x.firm === 0)!;
    b.state = BState.Broken;
    b.days = 8;
    const cash = s.firms[0]!.cash;
    const r = applyCommand(s, { t: 'rush', firm: 0, uid: b.uid });
    expect(r.ok).toBe(true);
    expect(b.state).toBe(BState.On);
    expect(s.firms[0]!.cash).toBeLessThan(cash);
    expect(applyCommand(s, { t: 'rush', firm: 0, uid: b.uid }).ok).toBe(false);
  });
});

describe('town services', () => {
  it('civic buildings raise opinion, speed town growth and cut damage', () => {
    const s = start();
    own(s);
    place(s, 'substation');
    place(s, 'firestation');
    place(s, 'school');
    finish(s);
    stepTicks(s, 24);
    const d = derived(s)[0]!;
    expect(d.services.sort()).toEqual(['education', 'fire']);
    expect(d.fireCut).toBeCloseTo(0.3);
    expect(opinionParts(s, 0).services).toBeGreaterThan(5);
    const plain = start();
    own(plain);
    const t0 = s.town!.size;
    const p0 = plain.town!.size;
    stepTicks(s, 24 * 60);
    stepTicks(plain, 24 * 61);
    expect(s.town!.size - t0).toBeGreaterThan(plain.town!.size - p0);
  });
});

describe('the city competes for land', () => {
  it('annexes the nearest free parcel as it grows and land next to town gets dearer', () => {
    const s = start();
    const before = s.parcels.filter((p) => p.owner === -2).length;
    const free = s.parcels.filter((p) => p.owner === -1).length;
    s.town!.size = 0.9;
    stepTicks(s, 24 * 2);
    const after = s.parcels.filter((p) => p.owner === -2).length;
    expect(after).toBeGreaterThan(before);
    expect(s.parcels.filter((p) => p.owner === -1).length).toBeLessThan(free);
    expect(s.flags['town:annexed']).toBeGreaterThan(0);
    expect(s.events.length + s.log.length).toBeGreaterThan(0);
  });
});

describe('cyber defense and hardening', () => {
  it('a security operations center and research cut cyberattack harm', async () => {
    const { combineFx, cyberShield } = await import('../../src/sim');
    const s = start();
    own(s);
    place(s, 'substation');
    place(s, 'soc');
    finish(s);
    expect(cyberShield(s, 0)).toBeCloseTo(0.6);
    s.firms[0]!.techs.push('cyber-defense');
    expect(cyberShield(s, 0)).toBeCloseTo(0.85);
    s.events.push({ id: 'grid-cyberattack', untilDay: 9999, firm: -1 });
    const fx = combineFx(s);
    expect(fx.cyber[0]!).toBeGreaterThan(0.9);
    expect(fx.cyber[1]!).toBeCloseTo(0.55);
  });

  it('EMP shielding protects electronics from solar storms and pulses', async () => {
    const { hazardShield } = await import('../../src/sim');
    const s = start();
    expect(hazardShield(s, 0)).toBe(0);
    s.firms[0]!.techs.push('emp-shielding');
    expect(hazardShield(s, 0)).toBeCloseTo(0.6);
  });
});
