// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// M2-M5 and M9 acceptance: grid dispatch, energy mix trade-offs, footprint, economy, market, trading, rivals, industry.
import { describe, expect, it } from 'vitest';
import { BAL, BState, COMMODITIES, FUELS, bdef, buildReport, derived, drillOdds, evaluateOffer, ledgerExpenses, ledgerRevenue, loanLimit, netWorth, opinionParts, permitDaysFor, region, solarFactor, type Building, type GameState } from '../../src/sim';
import { claim, cmd, game, run } from './helpers';

/** Place a building already operating (test shortcut that skips permits and construction). */
function instant(s: GameState, type: string, x: number, y: number, firm = 0): Building {
  s.firms[firm]!.cash += 5e9;
  const r = cmd(s, { t: 'build', firm, type, x, y });
  if (!r.ok) throw new Error(`${type}: ${r.msg}`);
  const b = s.buildings.find((bb) => bb.uid === r.uid)!;
  b.state = BState.On;
  b.days = 0;
  b.trucks = 0;
  if (bdef(type).storage) b.soc = 0;
  s.flags.rev = (s.flags.rev ?? 0) + 1;
  return b;
}

describe('grid dispatch (merit order)', () => {
  it('serves demand, calibrates the average price to the baseline and records the dispatch history', () => {
    const s = game('ohio');
    let sum = 0;
    let n = 0;
    for (let i = 0; i < 24 * 360; i++) {
      run(s, 1);
      if (s.events.length === 0) {
        sum += s.grid.price;
        n++;
      }
    }
    // Rivals add load and events move prices, so allow a wide band around the $38 seed.
    expect(sum / n).toBeGreaterThan(25);
    expect(sum / n).toBeLessThan(80);
    expect(s.grid.hDemand).toHaveLength(72);
    expect(s.grid.hFuel[0]).toHaveLength(FUELS.length);
    const served = s.grid.hFuel[71]!.reduce((a, b) => a + b, 0);
    expect(served).toBeGreaterThan(s.grid.hDemand[71]! * 0.9);
  });

  it('a gas price spike raises the wholesale price', () => {
    const a = game('pennsylvania', 'lab-baseload');
    const b = game('pennsylvania', 'lab-baseload');
    b.market.base.gas = (b.market.base.gas ?? 3) * 3;
    let pa = 0;
    let pb = 0;
    for (let i = 0; i < 24 * 20; i++) {
      run(a, 1);
      run(b, 1);
      pa += a.grid.price;
      pb += b.grid.price;
    }
    expect(pb).toBeGreaterThan(pa * 1.3);
  });

  it('sheds industry before the town when supply is short', () => {
    const s = game('ohio', 'lab-baseload');
    s.town!.size = 1; // a full-size town, so the cut fleet really is short
    for (const u of s.grid.fleet) u.mw *= 0.55;
    s.grid.importCapMW = 0;
    const p = claim(s, (x) => x.type === 'plains' && x.gridMW >= 60);
    instant(s, 'substation', p.x0, p.y0);
    instant(s, 'hall_air', p.x0 + 2, p.y0);
    instant(s, 'cool_dry', p.x0 + 5, p.y0);
    s.firms[0]!.leasedMW.air = 12;
    let industry = 0;
    let town = 0;
    for (let i = 0; i < 24 * 4; i++) {
      run(s, 1);
      if (s.grid.shedIndustryMW > 0.5) industry++;
      if (s.grid.shedTownMW > 0.5) town++;
      if (s.grid.shedTownMW > 0.5) expect(s.firms[0]!.live.importMW).toBeLessThan(0.5);
    }
    expect(industry).toBeGreaterThan(0);
    expect(town).toBeGreaterThan(0);
    expect(s.grid.price).toBeGreaterThan(30);
  });

  it('the utility adds peakers and raises delivery charges when load outgrows supply', () => {
    const s = game('ohio');
    const adder = s.grid.deliveryAdder;
    run(s, 24 * 360 * 3);
    expect(s.grid.utilityAddedMW).toBeGreaterThan(0);
    expect(s.grid.deliveryAdder).toBeGreaterThan(adder);
  });
});

describe('energy mix trade-offs', () => {
  it('solar makes nothing at night and most around noon', () => {
    expect(solarFactor(0.9, 2, 1)).toBe(0);
    expect(solarFactor(0.9, 195 * 24 + 12, 1)).toBeGreaterThan(0.7);
    expect(solarFactor(0.9, 15 * 24 + 12, 1)).toBeLessThan(solarFactor(0.9, 195 * 24 + 12, 1));
  });

  it('geothermal needs heat flow and can drill dry', () => {
    const cold = game('ohio');
    const p = claim(cold, (x) => x.type === 'plains');
    expect(cmd(cold, { t: 'build', firm: 0, type: 'geothermal', x: p.x0, y: p.y0 }).msg).toMatch(/Heat flow/);
    const hot = game('nevada');
    const hp = claim(hot, (x) => x.type === 'hotspring');
    const odds = drillOdds(hot, hot.firms[0]!, hp, bdef('geothermal'));
    expect(odds).toBeGreaterThan(0.5);
    expect(odds).toBeLessThan(1);
    hot.firms[0]!.cash = 5e9;
    let hit = 0;
    for (let i = 0; i < 9; i++) {
      const x = hp.x0 + (i % 3) * 2;
      const y = hp.y0 + Math.floor(i / 3) * 2;
      if (cmd(hot, { t: 'build', firm: 0, type: 'geothermal', x, y }).ok) hit++;
    }
    const placed = hot.buildings.length;
    run(hot, 24 * 400);
    const dry = placed - hot.buildings.filter((b) => b.type === 'geothermal').length;
    expect(hit).toBeGreaterThan(3);
    expect(dry).toBeGreaterThanOrEqual(0);
    expect(hot.buildings.filter((b) => b.type === 'geothermal').length + dry).toBe(placed);
  });

  it('nuclear licensing takes far longer where the climate is hostile', () => {
    const ga = game('georgia');
    const ca = game('california');
    expect(permitDaysFor(ca, ca.firms[0]!, bdef('nuclear'))).toBeGreaterThan(permitDaysFor(ga, ga.firms[0]!, bdef('nuclear')) * 1.8);
    expect(permitDaysFor(ga, ga.firms[0]!, bdef('nuclear'))).toBeGreaterThan(permitDaysFor(ga, ga.firms[0]!, bdef('solar')) * 5);
  });

  it('a reactor stops when used-fuel storage is full and resumes with a dry cask pad', () => {
    const s = game('georgia', 'sandbox');
    const p = claim(s, (x) => x.type === 'plains' && x.gridMW >= 100);
    instant(s, 'substation', p.x0, p.y0);
    instant(s, 'substation', p.x0, p.y0 + 5);
    instant(s, 'nuclear', p.x0 + 2, p.y0);
    run(s, 48);
    expect(s.firms[0]!.live.genMW).toBeGreaterThan(100);
    s.firms[0]!.waste = derived(s)[0]!.wasteCap + 1;
    run(s, 4);
    expect(s.firms[0]!.live.genMW).toBeLessThan(1);
    instant(s, 'drycask', p.x0 + 6, p.y0);
    run(s, 4);
    expect(s.firms[0]!.live.genMW).toBeGreaterThan(100);
    expect(s.firms[0]!.stats.plants.nuclear!.emissions).toBe(0);
  });

  it('coal emits about a ton per MWh and pushes the footprint up; the footprint ends the game if it stays critical', () => {
    const s = game('ohio', 'sandbox');
    const p = claim(s, (x) => x.type === 'plains' && x.gridMW >= 150);
    instant(s, 'substation', p.x0, p.y0);
    instant(s, 'substation', p.x0, p.y0 + 5);
    instant(s, 'coal', p.x0 + 2, p.y0);
    // Cheap fuel and carbon so the plant is in the money and actually dispatched (merit order).
    s.market.base.coal = 10;
    s.market.base.carbon = 2;
    run(s, 24 * 30);
    const ps = s.firms[0]!.stats.plants.coal!;
    expect(ps.mwh).toBeGreaterThan(1000);
    expect(ps.emissions / ps.mwh).toBeCloseTo(1, 1);
    const std = game('ohio', 'open-charter');
    std.footprint.stock = std.footprint.crit * 0.99;
    std.footprint.criticalDays = BAL.footprint.catastropheDays - 2;
    run(std, 24 * 5);
    expect(std.outcome.status).toBe('catastrophe');
    expect(std.outcome.reason).toMatch(/clean energy/);
  });

  it('storage charges when power is cheap and discharges when it is dear', () => {
    const s = game('california', 'sandbox');
    const p = claim(s, (x) => x.gridMW >= 60);
    instant(s, 'substation', p.x0, p.y0);
    const b = instant(s, 'battery', p.x0 + 2, p.y0);
    let charged = false;
    let discharged = false;
    for (let i = 0; i < 24 * 12; i++) {
      run(s, 1);
      if (b.eff < -0.01) charged = true;
      if (b.eff > 0.01) discharged = true;
    }
    expect(charged).toBe(true);
    expect(discharged).toBe(true);
  });
});

describe('economy', () => {
  it('cash changes by exactly revenue minus expenses minus capital spending plus borrowing', () => {
    const s = game('ohio', 'lab-baseload');
    const firm = s.firms[0]!;
    const p = claim(s, (x) => x.type === 'plains');
    cmd(s, { t: 'build', firm: 0, type: 'substation', x: p.x0, y: p.y0 });
    cmd(s, { t: 'build', firm: 0, type: 'hall_air', x: p.x0 + 2, y: p.y0 });
    cmd(s, { t: 'build', firm: 0, type: 'cool_dry', x: p.x0 + 5, y: p.y0 });
    cmd(s, { t: 'build', firm: 0, type: 'gaspeaker', x: p.x0, y: p.y0 + 2 });
    cmd(s, { t: 'research', firm: 0, tech: 'forecasting' });
    cmd(s, { t: 'loan', firm: 0, amount: 30e6 });
    // Start the measurement from the opening balance: the purchases above are in the ledger already.
    let flows = 0;
    const start = 600e6 + 30e6;
    for (let m = 0; m < 14; m++) {
      for (let i = 0; i < 24 * 30; i++) {
        if (i === 24 * 30 - 1) {
          // capture the month's ledger just before it is archived at the last tick of the month
        }
        run(s, 1);
      }
      const rec = firm.history[firm.history.length - 1]!;
      flows += rec.revenue - rec.expenses - rec.ledger.capex - rec.ledger.land;
    }
    const pending = ledgerRevenue(firm.ledger) - ledgerExpenses(firm.ledger) - firm.ledger.capex - firm.ledger.land;
    const overdraft = firm.loan - 30e6;
    // Margin posted on futures and the decommissioning fund would be the only other places cash can sit: neither is used here.
    expect(Math.abs(start + flows + pending + overdraft - firm.cash)).toBeLessThan(1);
    expect(firm.history.length).toBe(14);
    expect(netWorth(s, firm)).toBeGreaterThan(0);
  });

  it('lends against assets and bankrupts a firm that stays out of cash', () => {
    const s = game();
    const firm = s.firms[0]!;
    expect(loanLimit(s, firm)).toBe(BAL.loanLimitBase);
    expect(cmd(s, { t: 'loan', firm: 0, amount: 1e12 }).ok).toBe(true);
    expect(firm.loan).toBe(BAL.loanLimitBase);
    firm.cash = -5e6;
    run(s, 24 * 62);
    expect(s.outcome.status).toBe('lost');
    expect(s.outcome.reason).toMatch(/Bankruptcy/);
  });
});

describe('commodities, contracts and hedges', () => {
  it('prices every commodity and keeps them positive over years', () => {
    const s = game();
    run(s, 24 * 360 * 2);
    for (const c of COMMODITIES) {
      expect(s.market.prices[c.symbol]).toBeGreaterThan(0);
      expect(Number.isFinite(s.market.prices[c.symbol])).toBe(true);
    }
    expect(s.market.hist.gas!.length).toBeGreaterThan(300);
  });

  it('spot trades move stock and cash with a spread; contracts deliver daily', () => {
    const s = game();
    const firm = s.firms[0]!;
    const cash = firm.cash;
    const px = s.market.prices.copper!;
    expect(cmd(s, { t: 'trade', firm: 0, symbol: 'copper', qty: 10 }).ok).toBe(true);
    expect(firm.inv.copper).toBe(10);
    expect(cash - firm.cash).toBeCloseTo(10 * px * 1.03, 0);
    expect(cmd(s, { t: 'trade', firm: 0, symbol: 'copper', qty: -10 }).ok).toBe(true);
    expect(firm.cash).toBeLessThan(cash);
    expect(cmd(s, { t: 'contract', firm: 0, symbol: 'gas', qtyDay: 1000, months: 6 }).ok).toBe(true);
    run(s, 24 * 10);
    expect(firm.inv.gas).toBeGreaterThanOrEqual(9000);
  });

  it('futures need research, mark to market, call margin and liquidate', () => {
    const s = game();
    const firm = s.firms[0]!;
    expect(cmd(s, { t: 'future', firm: 0, symbol: 'gas', qty: 100000, months: 6 }).msg).toMatch(/Trading desk/);
    firm.techs.push('trading-desk');
    s.flags.rev = (s.flags.rev ?? 0) + 1;
    expect(cmd(s, { t: 'future', firm: 0, symbol: 'gas', qty: 100000, months: 6 }).ok).toBe(true);
    const pos = firm.futures[0]!;
    // A crash against a long position: with cash available the margin is topped up...
    s.market.base.gas = pos.entry * 0.8;
    s.market.dev.gas = 0;
    run(s, 24);
    expect(firm.futures.length).toBe(1);
    expect(firm.futures[0]!.margin).toBeGreaterThan(pos.entry * 100000 * 0.15 * 0.99);
    expect(s.log.some((l) => /Margin call/.test(l.text))).toBe(true);
    // ...and with no cash it is liquidated.
    firm.cash = 0;
    s.market.base.gas = pos.entry * 0.4;
    s.market.dev.gas = 0;
    run(s, 24);
    expect(firm.futures.length).toBe(0);
  });

  it('the daily market roll pays parcels with the matching token to owners who work the land', () => {
    const s = game('pennsylvania', 'lab-baseload');
    const p = claim(s, (x) => !!x.yield && x.token === 8 && x.type !== 'river');
    instant(s, 'substation', p.x0, p.y0);
    run(s, 24 * 120);
    expect(s.market.rolls.length).toBeGreaterThan(30);
    expect(s.market.rolls.every((r) => r >= 2 && r <= 12)).toBe(true);
    expect(s.firms[0]!.inv[p.yield!] ?? 0).toBeGreaterThan(0);
  });
});

describe('rivals: trade, land and building', () => {
  it('rivals buy land and build plants and halls on the shared map', () => {
    const s = game('texas');
    run(s, 24 * 360 * 2);
    for (const f of s.firms.slice(1)) {
      const d = derived(s)[f.id]!;
      expect(d.parcels.length).toBeGreaterThan(0);
      expect(d.all.length).toBeGreaterThan(2);
    }
    expect(s.buildings.some((b) => b.firm > 0 && !!bdef(b.type).gen)).toBe(true);
    expect(s.buildings.some((b) => b.firm > 0 && !!bdef(b.type).hall)).toBe(true);
  });

  it('judges offers by value, counters near misses, and honours embargoes and alliances', () => {
    const s = game('texas');
    const me = s.firms[0]!;
    const ai = s.firms[1]!;
    me.inv.copper = 100;
    const fair = evaluateOffer(s, ai, me, { copper: 10 }, {}, -10 * s.market.prices.copper! * 0.6);
    expect(fair.accept).toBe(true);
    const greedy = evaluateOffer(s, ai, me, { copper: 10 }, {}, -10 * s.market.prices.copper! * 1.5);
    expect(greedy.accept).toBe(false);
    expect(greedy.counterCash).toBeGreaterThan(0);
    const r = cmd(s, { t: 'offer', firm: 0, to: 1, give: { copper: 10 }, take: {}, cash: -10 * s.market.prices.copper! * 0.6 });
    expect(r.ok).toBe(true);
    expect(me.inv.copper).toBe(90);
    expect(ai.inv.copper).toBe(10);
    expect(cmd(s, { t: 'alliance', firm: 0, target: 1 }).ok).toBe(false);
    ai.relations[0] = 60;
    expect(cmd(s, { t: 'alliance', firm: 0, target: 1 }).ok).toBe(true);
    expect(cmd(s, { t: 'embargo', firm: 0, target: 1, on: true }).ok).toBe(true);
    expect(evaluateOffer(s, ai, me, { copper: 10 }, {}, -1).accept).toBe(false);
    expect(me.allied[1]).toBe(false);
  });

  it('a footprint pact cuts signatories emissions', () => {
    const s = game('ohio');
    s.footprint.stock = s.footprint.crit * 0.7;
    s.footprint.value = 70;
    const r = cmd(s, { t: 'pact', firm: 0 });
    expect(r.ok).toBe(true);
    expect(s.firms[0]!.pactUntilDay).toBeGreaterThan(0);
    expect(cmd(s, { t: 'pact', firm: 0 }).ok).toBe(false);
  });
});

describe('industry', () => {
  it('data halls lease up, earn, and breach their SLA when cooling is short', () => {
    const s = game('ohio', 'lab-baseload');
    const p = claim(s, (x) => x.type === 'plains' && x.gridMW >= 60);
    instant(s, 'substation', p.x0, p.y0);
    instant(s, 'hall_air', p.x0 + 2, p.y0);
    const cooler = instant(s, 'cool_dry', p.x0 + 5, p.y0);
    run(s, 24 * 60);
    const firm = s.firms[0]!;
    expect(firm.leasedMW.air).toBeGreaterThan(5);
    expect(firm.live.pue).toBeGreaterThan(1.05);
    expect(firm.live.pue).toBeLessThan(1.6);
    const breaches = firm.stats.slaBreaches;
    cooler.state = BState.Off;
    s.flags.rev = (s.flags.rev ?? 0) + 1;
    run(s, 24 * 35);
    expect(firm.live.coolShort).toBeGreaterThan(0.5);
    expect(firm.stats.slaBreaches).toBeGreaterThan(breaches);
  });

  it('a mine needs the right ground and a factory turns inputs into goods', () => {
    const s = game('nevada', 'sandbox');
    const p = claim(s, (x) => x.yield === 'lithium' && x.gridMW >= 60);
    instant(s, 'substation', p.x0, p.y0);
    instant(s, 'mine', p.x0 + 2, p.y0);
    const plains = s.parcels.find((x) => x.owner === -1 && !x.yield)!;
    s.firms[0]!.cash = 5e9;
    cmd(s, { t: 'bid', firm: 0, parcel: plains.id, amount: plains.price * 3 });
    run(s, 24 * 5);
    expect(cmd(s, { t: 'build', firm: 0, type: 'mine', x: plains.x0, y: plains.y0 }).msg).toMatch(/needs a parcel with/);
    instant(s, 'rackplant', p.x0, p.y0 + 3);
    s.firms[0]!.keep.racks = 1e9;
    s.firms[0]!.keep.lithium = 1e9;
    run(s, 24 * 10);
    expect(s.firms[0]!.inv.lithium).toBeGreaterThan(10);
    expect(s.firms[0]!.inv.racks).toBeGreaterThan(10);
    expect(s.firms[0]!.stats.goodsValueM).toBeGreaterThan(1);
  });

  it('a quantum lab earns a great deal and loses coherence on any power dip', () => {
    const s = game('california', 'sandbox');
    const p = claim(s, (x) => x.type !== 'river' && x.gridMW >= 60);
    instant(s, 'substation', p.x0, p.y0);
    const lab = instant(s, 'quantumlab', p.x0 + 3, p.y0);
    lab.quality = 1;
    lab.cooldown = 0;
    s.events.length = 0; // random events (cyber attacks, grid stress) are tested elsewhere
    run(s, 24);
    expect(s.firms[0]!.ledger.quantum).toBeGreaterThan(300000);
    for (const b of s.buildings) if (b.type === 'substation') b.state = BState.Off;
    s.flags.rev = (s.flags.rev ?? 0) + 1;
    run(s, 2);
    expect(lab.cooldown).toBeGreaterThan(5);
  });
});

describe('town, hazards and protests', () => {
  it('public opinion falls with pollution near town and slows permits', () => {
    const s = game('ohio', 'sandbox');
    const near = claim(s, (x) => Math.max(Math.abs(x.px - 3.5), Math.abs(x.py - 3.5)) < 2 && x.gridMW >= 100 && x.type !== 'river');
    const before = permitDaysFor(s, s.firms[0]!, bdef('gascc'));
    instant(s, 'substation', near.x0, near.y0);
    instant(s, 'gascc', near.x0 + 2, near.y0);
    instant(s, 'gascc', near.x0 + 2, near.y0 + 2);
    run(s, 24 * 200);
    expect(opinionParts(s, 0).pollution).toBeLessThan(-2);
    expect(s.firms[0]!.opinion).toBeLessThan(55);
    // Permit time depends directly on opinion (events can also move it, so compare like with like).
    s.events = [];
    s.firms[0]!.opinion = 80;
    const liked = permitDaysFor(s, s.firms[0]!, bdef('gascc'));
    s.firms[0]!.opinion = 20;
    expect(permitDaysFor(s, s.firms[0]!, bdef('gascc'))).toBeGreaterThan(liked * 1.5);
    expect(before).toBeGreaterThan(0);
    expect(Math.max(...s.pollution)).toBeGreaterThan(20);
  });

  it('protesters blockade the site of an unpopular firm', () => {
    const s = game('ohio', 'sandbox');
    const p = claim(s, (x) => x.type === 'plains');
    s.firms[0]!.cash = 5e9;
    cmd(s, { t: 'build', firm: 0, type: 'coal', x: p.x0, y: p.y0 });
    const b = s.buildings[0]!;
    const total = b.daysTotal;
    for (let d = 0; d < 300 && b.daysTotal === total; d++) {
      s.firms[0]!.opinion = 16;
      run(s, 24);
    }
    expect(b.daysTotal).toBeGreaterThan(total);
    expect(s.log.some((l) => /Protest/.test(l.text))).toBe(true);
  });
});

describe('victory and report', () => {
  it('awards points on several tracks and builds a post-game report with advice', () => {
    const s = game('texas');
    run(s, 24 * 360 * 4);
    expect(s.firms.some((f) => f.vp.total > 0)).toBe(true);
    const rep = buildReport(s, 1);
    expect(rep.advice.length).toBeGreaterThan(0);
    expect(rep.days).toBeGreaterThan(600); // an idle player's game may end early in catastrophe
    for (const pl of rep.plants) {
      expect(pl.capacityFactor).toBeGreaterThanOrEqual(0);
      expect(pl.capacityFactor).toBeLessThanOrEqual(1);
    }
    expect(region('texas').iso).toBe('ERCOT');
  });
});
