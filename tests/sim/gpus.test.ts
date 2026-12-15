// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Owning GPUs: buy chips for the AI compute halls, wait for delivery, rent them out (spot or contract), sell them.
import { describe, expect, it } from 'vitest';
import { applyCommand, BState, canBuild, chipEconomics, chipPrice, chipRent, CHIP, CHIPS, dayOf, gpuFleet, gpuRoom, minBid, netWorth, newGame, ownGpuMW, PARCEL_SIZE, region, resalePrice, seedBaseline, stepTicks, type GameState } from '../../src/sim';

const start = (baselineChips?: Record<string, number>): GameState => {
  const baseline = seedBaseline(region('texas'), 'fixed');
  if (baselineChips) baseline.chips = baselineChips;
  const s = newGame({ seed: 21, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline, level: 'simple' });
  s.firms[0]!.cash = 3e9;
  return s;
};

function own(s: GameState): void {
  const p = s.parcels.find((x) => x.owner === -1 && x.gridMW >= 100)!;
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
  for (const b of s.buildings)
    if (b.firm === 0) {
      b.state = BState.On;
      b.days = 0;
      b.trucks = 0;
    }
}

/** A firm with one finished AI compute hall, cooling and a substation. */
function withHall(chips?: Record<string, number>): GameState {
  const s = start(chips);
  s.firms[0]!.techs.push('liquid-cooling', 'gpu-halls');
  own(s);
  place(s, 'substation');
  place(s, 'hall_gpu');
  place(s, 'cool_evap');
  finish(s);
  stepTicks(s, 24);
  return s;
}

describe('chip prices', () => {
  it('ranks newer chips higher per GPU-hour and per megawatt, and falls with age', () => {
    const s = start();
    const rents = CHIPS.map((c) => chipRent(s, c.id));
    for (let i = 1; i < rents.length; i++) expect(rents[i]!).toBeGreaterThan(rents[i - 1]!);
    expect(chipRent(s, 'h100')).toBeCloseTo(s.market.prices['gpu']!, 5);
    expect(chipEconomics(s, 'b300').perMWHour).toBeGreaterThan(chipEconomics(s, 'h100').perMWHour);
    const a100 = chipRent(s, 'a100');
    s.tick += 24 * 360;
    expect(chipRent(s, 'a100') / a100).toBeLessThan(0.85);
    expect(chipPrice(s, 'a100')).toBeLessThan(CHIP['a100']!.price);
  });

  it('uses live ratios to the H100 when the GPU board answered', () => {
    const s = start({ h100: 3, b300: 9, a100: 0.9 });
    const idx = s.market.prices['gpu']!;
    expect(chipRent(s, 'b300')).toBeCloseTo(idx * 3, 5);
    expect(chipRent(s, 'a100')).toBeCloseTo(idx * 0.3, 5);
    // A chip missing from the board falls back to its seeded ratio.
    expect(chipRent(s, 'h200')).toBeCloseTo((idx * CHIP['h200']!.rent) / CHIP['h100']!.rent, 5);
  });
});

describe('buying GPUs', () => {
  it('needs the research and a finished AI compute hall', () => {
    const s = start();
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'h100', qty: 100 }).msg).toMatch(/Research AI compute halls/);
    s.firms[0]!.techs.push('liquid-cooling', 'gpu-halls');
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'h100', qty: 100 }).msg).toMatch(/Build an AI compute hall/);
  });

  it('respects supplier allocation, hall space and cash', () => {
    const s = withHall();
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'b300', qty: 5000 }).msg).toMatch(/at most 4,000/);
    const room = gpuRoom(s, 0);
    expect(room.cap).toBe(90);
    s.firms[0]!.cash = 1e6;
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'h100', qty: 1000 }).msg).toMatch(/costs/);
    s.firms[0]!.cash = 3e9;
    for (let i = 0; i < 4; i++) expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'a100', qty: 20000 }).ok).toBe(true);
    // 80,000 A100s at 0.8 kW = 64 MW; then 12,000 B300s at 2.1 kW = 25.2 MW; 0.8 MW left.
    expect(ownGpuMW(s.firms[0]!)).toBeCloseTo(64, 5);
    for (let i = 0; i < 3; i++) expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'b300', qty: 4000 }).ok).toBe(true);
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'b300', qty: 4000 }).msg).toMatch(/Not enough AI hall space: .* 0\.8 MW left \(380 chips\)/);
  });

  it('arrives after the lead time, rents out, and counts toward net worth', () => {
    const s = withHall();
    const f = s.firms[0]!;
    const nw0 = netWorth(s, f);
    const cash0 = f.cash;
    const r = applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'h100', qty: 4000 });
    expect(r.ok).toBe(true);
    expect(f.cash).toBeLessThan(cash0 - 4000 * 25000);
    // Buying chips swaps cash for chips: net worth barely moves (orders count at 90% of cost).
    expect(netWorth(s, f)).toBeGreaterThan(nw0 - 4000 * chipPrice(s, 'h100') * 0.15);
    let row = gpuFleet(s, 0)[0]!;
    expect(row.onOrder).toBe(4000);
    expect(row.installed).toBe(0);
    const wait = row.nextArrivalDay! - dayOf(s.tick);
    expect(wait).toBe(CHIP['h100']!.leadDays + 10);
    stepTicks(s, 24 * (wait + 1));
    row = gpuFleet(s, 0)[0]!;
    expect(row.installed).toBe(4000);
    expect(s.log.some((l) => /4,000 H100s installed/.test(l.text))).toBe(true);
    const rent0 = f.ledger.gpuRent ?? 0;
    stepTicks(s, 24 * 3);
    expect((f.ledger.gpuRent ?? 0) - rent0).toBeGreaterThan(0);
    // Tenants can never take the space your chips use.
    f.leasedMW.gpu = 500;
    stepTicks(s, 1);
    expect(f.leasedMW.gpu).toBeLessThanOrEqual(90 - ownGpuMW(f) + 1e-9);
  });

  it('buys tenants out of their leases when it needs their space', () => {
    const s = withHall();
    const f = s.firms[0]!;
    f.leasedMW.gpu = 88;
    const r = applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'b300', qty: 4000 });
    expect(r.ok).toBe(true);
    expect(r.msg).toMatch(/bought out/);
    expect(f.leasedMW.gpu + ownGpuMW(f)).toBeLessThanOrEqual(90 + 1e-9);
  });
});

describe('contracts and selling', () => {
  it('locks a contract price below spot, then lets uncontracted chips be sold used', () => {
    const s = withHall();
    const f = s.firms[0]!;
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'h200', qty: 3000 }).ok).toBe(true);
    expect(applyCommand(s, { t: 'gpuContract', firm: 0, chip: 'h200', months: 12 }).ok).toBe(false); // not installed yet
    expect(applyCommand(s, { t: 'sellGpus', firm: 0, chip: 'h200', qty: 10 }).ok).toBe(false);
    stepTicks(s, 24 * 60);
    const spot = chipRent(s, 'h200');
    expect(applyCommand(s, { t: 'gpuContract', firm: 0, chip: 'h200', months: 7 }).ok).toBe(false);
    expect(applyCommand(s, { t: 'gpuContract', firm: 0, chip: 'h200', months: 12 }).ok).toBe(true);
    const row = gpuFleet(s, 0)[0]!;
    expect(row.underContract).toBe(3000);
    expect(row.contractPrice).toBeCloseTo(spot * 0.9, 5);
    expect(applyCommand(s, { t: 'sellGpus', firm: 0, chip: 'h200', qty: 10 }).ok).toBe(false); // all under contract
    expect(applyCommand(s, { t: 'buyGpus', firm: 0, chip: 'a100', qty: 1000 }).ok).toBe(true);
    stepTicks(s, 24 * 12);
    const cash = f.cash;
    const each = resalePrice(s, 'a100');
    const sold = applyCommand(s, { t: 'sellGpus', firm: 0, chip: 'a100', qty: 400 });
    expect(sold.ok).toBe(true);
    expect(f.cash - cash).toBeCloseTo(400 * each, 0);
    expect(gpuFleet(s, 0).find((r) => r.chip.id === 'a100')!.installed).toBe(600);
  });
});
