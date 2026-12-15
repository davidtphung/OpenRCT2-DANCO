// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// M1 / M7 acceptance: deterministic map and simulation, placement rules, undo/redo, save round trip.
import { describe, expect, it } from 'vitest';
import { BAL, BState, MAP_SIZE, REGIONS, Tile, applyCommand, bdef, canBuild, hashState, loadState, newGame, region, saveState, seedBaseline, stepTick } from '../../src/sim';
import { claim, cmd, game, run } from './helpers';

describe('map generation', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = game('ohio', 'open-charter', 11);
    const b = game('ohio', 'open-charter', 11);
    const c = game('ohio', 'open-charter', 12);
    expect(hashState(a)).toBe(hashState(b));
    expect(hashState(a)).not.toBe(hashState(c));
  });

  it('lays out a road grid, a town and 64 powered parcels', () => {
    const s = game();
    expect(s.map.w).toBe(MAP_SIZE);
    expect(s.parcels).toHaveLength(64);
    expect(s.map.tile[0]).toBe(Tile.Road);
    const town = s.parcels.filter((p) => p.owner === -2);
    expect(town.length).toBeGreaterThanOrEqual(4);
    for (const p of s.parcels.filter((x) => x.owner === -1)) {
      expect(p.gridMW).toBeGreaterThan(0);
      expect(p.price).toBeGreaterThan(0);
      expect(p.token === 0 || (p.token >= 2 && p.token <= 12 && p.token !== 7)).toBe(true);
      expect(!!p.yield).toBe(p.token > 0);
    }
  });

  it('generates a playable map for every region', () => {
    for (const r of REGIONS) {
      const s = game(r.id);
      expect(s.parcels.filter((p) => p.owner === -1).length).toBeGreaterThan(40);
      expect(s.grid.priceScale).toBeGreaterThan(0.2);
      expect(s.grid.priceScale).toBeLessThan(6);
      expect(s.footprint.value).toBeGreaterThan(10);
      expect(s.footprint.value).toBeLessThan(60);
    }
  });
});

describe('placement rules', () => {
  it('refuses land you do not own, water, missing access and missing research', () => {
    const s = game();
    const other = s.parcels.find((p) => p.owner === -1)!;
    expect(canBuild(s, 0, 'substation', other.x0, other.y0).ok).toBe(false);
    const p = claim(s, (x) => x.type === 'plains');
    expect(canBuild(s, 0, 'substation', p.x0, p.y0).ok).toBe(true);
    // interior tile with nothing next to it has no road access
    expect(canBuild(s, 0, 'park', p.x0 + 3, p.y0 + 3).msg).toMatch(/touch a road/);
    expect(canBuild(s, 0, 'hall_gpu', p.x0, p.y0).msg).toMatch(/Research required/);
    expect(canBuild(s, 0, 'hydro', p.x0, p.y0).msg).toMatch(/river/);
    // straddling the parcel edge
    expect(canBuild(s, 0, 'substation', p.x0 + 6, p.y0).ok).toBe(false);
  });

  it('charges cash plus materials at market price, and raises cost when copper spikes', () => {
    const s = game();
    const p = claim(s, (x) => x.type === 'plains');
    const before = canBuild(s, 0, 'substation', p.x0, p.y0).cost!;
    s.market.prices.copper = (s.market.prices.copper ?? 0) * 2;
    const after = canBuild(s, 0, 'substation', p.x0, p.y0).cost!;
    expect(after).toBeGreaterThan(before);
    const cash = s.firms[0]!.cash;
    const r = cmd(s, { t: 'build', firm: 0, type: 'substation', x: p.x0, y: p.y0 });
    expect(r.ok).toBe(true);
    expect(s.firms[0]!.cash).toBeCloseTo(cash - after, 2);
  });

  it('undo refunds in full and redo rebuilds', () => {
    const s = game();
    const p = claim(s, (x) => x.type === 'plains');
    const cash = s.firms[0]!.cash;
    cmd(s, { t: 'build', firm: 0, type: 'substation', x: p.x0, y: p.y0 });
    expect(s.buildings).toHaveLength(1);
    expect(cmd(s, { t: 'undo', firm: 0 }).ok).toBe(true);
    expect(s.buildings).toHaveLength(0);
    expect(s.firms[0]!.cash).toBeCloseTo(cash, 2);
    expect(s.map.bld[p.y0 * s.map.w + p.x0]).toBe(0);
    expect(cmd(s, { t: 'redo', firm: 0 }).ok).toBe(true);
    expect(s.buildings).toHaveLength(1);
  });

  it('builds and removes private roads', () => {
    const s = game();
    const p = claim(s, (x) => x.type === 'plains');
    const tiles = [0, 1, 2].map((d) => (p.y0 + d) * s.map.w + p.x0);
    const r = cmd(s, { t: 'road', firm: 0, tiles });
    expect(r.ok).toBe(true);
    expect(r.cost).toBe(3 * BAL.roadCost);
    expect(s.map.tile[tiles[2]!]).toBe(Tile.PrivateRoad);
    expect(cmd(s, { t: 'demolish', firm: 0, x: p.x0, y: p.y0 + 2 }).ok).toBe(true);
    expect(s.map.tile[tiles[2]!]).toBe(Tile.Land);
  });
});

describe('construction', () => {
  it('goes through permit, trucks and build before operating', () => {
    const s = game();
    const p = claim(s, (x) => x.type === 'plains');
    cmd(s, { t: 'build', firm: 0, type: 'substation', x: p.x0, y: p.y0 });
    const b = s.buildings[0]!;
    expect(b.state).toBe(BState.Permit);
    run(s, 24 * (b.daysTotal + 2));
    expect(b.state).toBe(BState.Build);
    expect(s.trucks.length + (b.trucks ?? 0)).toBeGreaterThanOrEqual(0);
    run(s, 24 * (bdef('substation').buildDays + 6));
    expect(b.state).toBe(BState.On);
    expect(b.trucks ?? 0).toBe(0);
  });
});

describe('determinism and saves', () => {
  const script = (s: ReturnType<typeof game>) => {
    const p = claim(s, (x) => x.type !== 'river');
    cmd(s, { t: 'build', firm: 0, type: 'substation', x: p.x0, y: p.y0 });
    cmd(s, { t: 'build', firm: 0, type: 'hall_air', x: p.x0 + 2, y: p.y0 });
    cmd(s, { t: 'build', firm: 0, type: 'cool_dry', x: p.x0 + 5, y: p.y0 });
    cmd(s, { t: 'research', firm: 0, tech: 'tracking' });
  };

  it('same seed and same commands give the same state hash', () => {
    const a = game('texas', 'open-charter', 99);
    const b = game('texas', 'open-charter', 99);
    script(a);
    script(b);
    run(a, 24 * 200);
    run(b, 24 * 200);
    expect(hashState(a)).toBe(hashState(b));
  });

  it('save, load and continue matches an uninterrupted run exactly', () => {
    const a = game('nevada', 'open-charter', 5);
    script(a);
    run(a, 24 * 90);
    const json = JSON.parse(JSON.stringify(saveState(a)));
    const b = loadState(json);
    expect(hashState(b)).toBe(hashState(a));
    run(a, 24 * 120);
    run(b, 24 * 120);
    expect(hashState(b)).toBe(hashState(a));
  });

  it('rejects corrupt save data', () => {
    expect(() => loadState({ nope: true })).toThrow();
    expect(() => loadState(null)).toThrow();
  });

  it('commands on a finished game are refused', () => {
    const s = newGame({ seed: 3, regionId: 'ohio', scenarioId: 'open-charter', companyName: 'X', baseline: seedBaseline(region('ohio')) });
    s.outcome = { status: 'lost', winner: 1, reason: 'test', day: 0 };
    expect(applyCommand(s, { t: 'loan', firm: 0, amount: 1e6 }).ok).toBe(false);
    const tick = s.tick;
    stepTick(s);
    expect(s.tick).toBe(tick);
  });
});
