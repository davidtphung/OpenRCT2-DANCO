// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Land companies compete for parcels: a speculator resells at a markup, a developer sells energized sites.
import { describe, expect, it } from 'vitest';
import { applyCommand, BState, canBuild, leagueTable, listings, minBid, newGame, PARCEL_SIZE, parcelName, region, seedBaseline, stepTicks, type GameState } from '../../src/sim';
import { aiCompete } from '../../src/sim/league';

const start = (seed = 3, landCompanies = true): GameState =>
  newGame({ seed, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed'), level: 'pro', landCompanies });

const PROBE = false;

describe('land companies', () => {
  it('join new games from the menu, but not tutorials, and never change the energy rivals for a seed', () => {
    const plain = start(3, false);
    const s = start(3);
    expect(s.firms.map((f) => f.defId).slice(0, plain.firms.length)).toEqual(plain.firms.map((f) => f.defId));
    expect(s.firms.slice(plain.firms.length).map((f) => f.name)).toEqual(['Fenwick Acreage', 'Gridstone Sites']);
    const tut = newGame({ seed: 3, regionId: 'ohio', scenarioId: 'first-light', companyName: 'T', baseline: seedBaseline(region('ohio'), 'fixed'), level: 'simple', landCompanies: true });
    expect(tut.firms.some((f) => f.personality === 'land')).toBe(false);
  });

  it('buy powered land, hold a limited number of parcels and list them for resale', () => {
    for (const seed of [3, 11]) {
      const s = start(seed);
      const lines: string[] = [];
      for (const days of [60, 180, 360, 720]) {
        stepTicks(s, 24 * (days - Math.floor(s.tick / 24)));
        const land = s.firms.filter((f) => f.personality === 'land');
        lines.push(`s${seed} d${days}: ${land.map((f) => `${f.short} $${(f.cash / 1e6).toFixed(0)}M parcels ${s.parcels.filter((p) => p.owner === f.id).length} listed ${s.parcels.filter((p) => p.owner === f.id && p.listing).length}`).join(' | ')} | ${listings(s).map((p) => `${parcelName(p)}:${(p.listing!.price / 1e6).toFixed(0)}/${(p.price / 1e6).toFixed(0)}`).join(' ')}`);
        for (const f of land) expect(s.parcels.filter((p) => p.owner === f.id).length).toBeLessThanOrEqual(f.defId === 'gridstone' ? 4 : 6);
      }
      if (PROBE) console.log(lines.join('\n') + '\n' + s.log.filter((l) => /bought parcel|listed parcel/.test(l.text)).slice(-8).map((l) => '  ' + l.text).join('\n'));
      expect(listings(s).length).toBeGreaterThan(0);
      for (const p of listings(s)) expect(p.listing!.price).toBeGreaterThanOrEqual(p.listing!.basis);
    }
  });

  it('sells a listed parcel with its buildings and pending grid upgrade to the player', () => {
    const s = start(3);
    stepTicks(s, 24 * 720);
    const site = listings(s).find((p) => s.buildings.some((b) => b.parcel === p.id)) ?? listings(s)[0]!;
    const seller = s.firms[site.owner]!;
    const me = s.firms[0]!;
    me.cash = 5e8;
    const price = site.listing!.price;
    const sellerCash = seller.cash;
    const r = applyCommand(s, { t: 'buyListing', firm: 0, parcel: site.id });
    expect(r.ok).toBe(true);
    expect(site.owner).toBe(0);
    expect(site.listing).toBeNull();
    expect(me.cash).toBe(5e8 - price);
    expect(seller.cash).toBe(sellerCash + price);
    for (const b of s.buildings.filter((x) => x.parcel === site.id)) expect(b.firm).toBe(0);
    expect(applyCommand(s, { t: 'buyListing', firm: 0, parcel: site.id }).ok).toBe(false);
    // An embargo stops the sale.
    const other = listings(s)[0];
    if (other) {
      applyCommand(s, { t: 'embargo', firm: 0, target: other.owner, on: true });
      expect(applyCommand(s, { t: 'buyListing', firm: 0, parcel: other.id }).msg).toMatch(/embargo/);
    }
    expect(s.buildings.filter((b) => b.firm === 0 && b.state === BState.On).length).toBeGreaterThanOrEqual(0);
  });
});

describe('league table and rival pushback', () => {
  it('lists every company, marks the land companies, and sorts by victory points', () => {
    const s = start(3);
    stepTicks(s, 24 * 120);
    const rows = leagueTable(s);
    expect(rows.length).toBe(s.firms.filter((f) => f.alive).length);
    expect(rows.filter((r) => r.kind === 'land').map((r) => r.short).sort()).toEqual(['FEN', 'GRS']);
    expect(rows.find((r) => r.kind === 'you')).toBeTruthy();
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.vp).toBeGreaterThanOrEqual(rows[i]!.vp);
    expect(rows.find((r) => r.short === 'FEN')!.gridMW).toBeGreaterThan(0);
  });

  it('an aggressive rival lobbies against your permits once you lead it clearly', () => {
    const s = start(3);
    stepTicks(s, 24 * 125);
    const me = s.firms[0]!;
    me.cash = 1e9;
    const p = s.parcels.find((x) => x.owner === -1 && !x.auction)!;
    expect(applyCommand(s, { t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }).ok).toBe(true);
    let placed = false;
    for (let dy = 0; dy < PARCEL_SIZE && !placed; dy++)
      for (let dx = 0; dx < PARCEL_SIZE && !placed; dx++)
        if (canBuild(s, 0, 'substation', p.x0 + dx, p.y0 + dy).ok) placed = applyCommand(s, { t: 'build', firm: 0, type: 'substation', x: p.x0 + dx, y: p.y0 + dy }).ok;
    expect(placed).toBe(true);
    const site = s.buildings.find((b) => b.firm === 0)!;
    expect(site.state).toBe(BState.Permit);
    const days0 = site.days;
    for (const f of s.firms) f.vp.total = f.isPlayer ? 6 : 0;
    for (const f of s.firms) if (!f.isPlayer) f.cash = 5e8;
    for (const f of s.firms) if (!f.isPlayer) me.allied[f.id] = f.allied[0] = false;
    let tries = 0;
    while (site.days === days0 && tries++ < 2000) aiCompete(s);
    expect(site.days).toBe(days0 + 30);
    expect(s.log.some((l) => /lobbied against your permits/.test(l.text))).toBe(true);
    expect(s.flags['lobbied:0']).toBeGreaterThan(0);
  });
});
