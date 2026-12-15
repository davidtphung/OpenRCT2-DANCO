// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The shared environment and the neighbours: the Global Footprint meter, the
// local pollution and land-value overlays, and public opinion of each firm.
//
// The Global Footprint is a game abstraction, not a real-world index: a stock
// of emissions from every source on the map that decays slowly. Overlays use a
// simple cellular smoothing pass (inspired by classic city simulators; original
// implementation, see docs/PATTERNS.md).

import { BAL, bdef, region as regionOf } from './data';
import { derived } from './derived';
import { logEvent } from './log';
import { BState, Tile, type CmdResult, type GameState } from './types';

export function initFootprint(state: GameState, startValue?: number): void {
  const reg = regionOf(state.cfg.regionId);
  const fossil = (reg.gridMix.gas ?? 0) * 0.5 + (reg.gridMix.coal ?? 0) + (reg.gridMix.other ?? 0) * 0.3;
  const natural = Math.max(15, Math.min(55, 18 + 45 * fossil));
  const perDay = state.footprint.baselineHour * 24;
  const decay = 1 - Math.pow(0.5, 1 / BAL.footprint.halfLifeDays);
  const equilibrium = perDay / decay;
  state.footprint.crit = (equilibrium * 100) / natural;
  const start = startValue ?? natural;
  state.footprint.stock = (state.footprint.crit * start) / 100;
  state.footprint.value = start;
  state.footprint.peak = start;
  state.footprint.criticalDays = 0;
}

export function stepFootprintDaily(state: GameState): void {
  const fp = state.footprint;
  fp.stock *= Math.pow(0.5, 1 / BAL.footprint.halfLifeDays);
  const prev = fp.value;
  fp.value = Math.max(0, Math.min(100, (fp.stock / fp.crit) * 100));
  fp.peak = Math.max(fp.peak, fp.value);
  const { elevated, critical } = BAL.footprint;
  if (fp.value >= critical) fp.criticalDays += 1;
  else fp.criticalDays = Math.max(0, fp.criticalDays - 0.5);
  if (prev < elevated && fp.value >= elevated) {
    logEvent(state, 'warn', 'The Global Footprint is now ELEVATED. Expect smog alerts that slow everyone down, and a rising carbon price.', { learn: 'global-footprint' });
  }
  if (prev < critical && fp.value >= critical) {
    logEvent(state, 'bad', `The Global Footprint is CRITICAL. If it stays there for ${BAL.footprint.catastropheDays} days the game ends in catastrophe and the largest clean-energy investor wins.`, { learn: 'global-footprint' });
  }
  if (prev >= critical && fp.value < critical) logEvent(state, 'good', 'The Global Footprint has fallen back below critical.', { learn: 'global-footprint' });
}

/** Rebuild the pollution and land-value overlays (once a day). */
export function stepOverlaysDaily(state: GameState): void {
  const m = state.map;
  const n = m.w * m.h;
  const src = new Float32Array(n);
  for (const b of state.buildings) {
    if (b.state !== BState.On) continue;
    const def = bdef(b.type);
    const p = (def.pollution ?? 0) * 24 * Math.max(0.15, Math.abs(b.eff));
    if (p <= 0) continue;
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) src[(b.y + dy) * m.w + b.x + dx] = p;
  }
  const cur = new Float32Array(n);
  for (let i = 0; i < n; i++) cur[i] = state.pollution[i] as number;
  const next = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const i = y * m.w + x;
        const l = x > 0 ? (cur[i - 1] as number) : 0;
        const r = x < m.w - 1 ? (cur[i + 1] as number) : 0;
        const u = y > 0 ? (cur[i - m.w] as number) : 0;
        const d = y < m.h - 1 ? (cur[i + m.w] as number) : 0;
        let v = 0.92 * (((cur[i] as number) * 2 + l + r + u + d) / 6);
        const uid = m.bld[i] as number;
        if (m.tile[i] === Tile.Trees) v *= 0.85;
        if (uid === 0 && m.tile[i] === Tile.Water) v *= 0.9;
        next[i] = Math.max(src[i] as number, v);
      }
    }
    cur.set(next);
  }
  const cx = (m.w - 1) / 2;
  const cy = (m.h - 1) / 2;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      const pol = Math.min(255, cur[i] as number);
      state.pollution[i] = pol;
      const dist = Math.max(Math.abs(x - cx), Math.abs(y - cy));
      let lv = 95 + 80 * Math.max(0, 1 - dist / 30) - pol * 0.9;
      if (m.tile[i] === Tile.Water) lv += 20;
      state.landValue[i] = Math.max(0, Math.min(255, lv));
    }
  }
}

export interface OpinionParts {
  base: number;
  jobs: number;
  community: number;
  clean: number;
  pollution: number;
  blackouts: number;
  nuclear: number;
  footprint: number;
  water: number;
  services: number;
  target: number;
}

/** Why the town feels the way it does about a firm. The same numbers drive the sim and the UI. */
export function opinionParts(state: GameState, firmId: number): OpinionParts {
  const firm = state.firms[firmId]!;
  const d = derived(state)[firmId]!;
  const reg = regionOf(state.cfg.regionId);
  const cx = (state.map.w - 1) / 2;
  const cy = (state.map.h - 1) / 2;
  let exposure = 0;
  let nuclear = 0;
  for (const b of d.all) {
    const def = bdef(b.type);
    if (def.gen?.fuel === 'nuclear') nuclear = 1;
    if (b.state !== BState.On) continue;
    const dirt = (def.pollution ?? 0) + (def.nuisance ?? 0) * 0.3;
    if (dirt <= 0) continue;
    const dist = Math.hypot(b.x - cx, b.y - cy);
    const near = 1 / (1 + (dist / 12) * (dist / 12));
    exposure += dirt * near * Math.max(0.2, Math.abs(b.eff));
  }
  const totalEmissions = state.firms.reduce((s, f) => s + f.stats.emissionsT, 0);
  const share = totalEmissions > 0 ? firm.stats.emissionsT / totalEmissions : 0;
  const totalMW = d.cleanMW + d.fossilMW;
  const parts: OpinionParts = {
    base: 55,
    jobs: Math.min(12, d.workers / 60),
    community: Math.min(22, firm.communitySpend * 1.5 + d.parks * 0.6),
    clean: totalMW > 0 ? 6 * (d.cleanMW / totalMW) : 0,
    pollution: -Math.min(40, exposure * 5) * (1 - d.pollutionCut),
    blackouts: -Math.min(28, state.grid.townOutageHours * 0.8 * Math.min(1, 0.25 + firm.live.importMW / Math.max(50, state.grid.demandMW * 0.25))),
    nuclear: nuclear ? -Math.max(0, 14 * (1 - reg.nuclearClimate) - d.fx.nuclearTrust) : 0,
    footprint: state.footprint.value > BAL.footprint.elevated ? -(state.footprint.value - BAL.footprint.elevated) * 0.5 * (0.3 + share) : 0,
    water: waterDealOpinion(state, firmId),
    // Diminishing returns: the first services matter most; a full set of all six adds a bonus.
    services: Math.min(18, d.civic * 0.9 + (d.services.length >= 6 ? 3 : 0)),
    target: 0,
  };
  parts.target = Math.max(0, Math.min(100, parts.base + parts.jobs + parts.community + parts.clean + parts.pollution + parts.blackouts + parts.nuclear + parts.footprint + parts.water + parts.services));
  return parts;
}

export function stepOpinionDaily(state: GameState): void {
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    const before = firm.opinion;
    const target = opinionParts(state, firm.id).target;
    firm.opinion += (target - firm.opinion) * 0.04;
    if (firm.isPlayer && before >= 15 && firm.opinion < 15) {
      logEvent(state, 'bad', 'Public opinion of your firm has collapsed. The council has frozen your new permits until it recovers above 15.', { firm: firm.id });
    }
  }
  state.grid.townOutageHours *= 0.97;
}

/** Fund local projects (housing, parks, schools). Buys goodwill that fades slowly. */
export function doCommunity(state: GameState, firmId: number, amount: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return { ok: false, msg: 'Unknown firm.' };
  if (amount <= 0 || firm.cash < amount) return { ok: false, msg: 'Not enough cash for that.' };
  firm.cash -= amount;
  firm.ledger.community += amount;
  firm.communitySpend += amount / 1e6;
  return { ok: true, msg: `Funded $${(amount / 1e6).toFixed(1)}M of community projects.` };
}


// ---------------------------------------------------------------- town water deal
// A firm with desalination plants can contract to supply the town with fresh water: a fixed daily
// volume at a fixed price for a term. Delivering it earns revenue and goodwill; falling short costs both.

/** The price the town pays, $/acre-foot: municipal desalinated water sells well above the water-rights index. */
export function waterDealPrice(state: GameState): number {
  return Math.round(Math.max(1500, (state.market.prices['water'] ?? 480) * 3.2));
}

export function waterDeal(state: GameState, firmId: number): { qty: number; price: number; untilDay: number; short: number } | null {
  const qty = state.flags[`water:${firmId}:qty`] ?? 0;
  if (qty <= 0) return null;
  return { qty, price: state.flags[`water:${firmId}:price`] ?? 0, untilDay: state.flags[`water:${firmId}:until`] ?? 0, short: state.flags[`water:${firmId}:short`] ?? 0 };
}

function waterDealOpinion(state: GameState, firmId: number): number {
  const deal = waterDeal(state, firmId);
  if (!deal) return 0;
  return deal.short > 0.1 ? -Math.min(10, deal.short * 12) : Math.min(10, 3 + deal.qty / 12);
}

export function doWaterDeal(state: GameState, firmId: number, qtyDay: number, months: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return { ok: false, msg: 'Unknown firm.' };
  const d = derived(state)[firmId]!;
  const day = Math.floor(state.tick / 24);
  if (qtyDay <= 0) {
    const had = waterDeal(state, firmId);
    if (!had) return { ok: false, msg: 'You have no water deal with the town.' };
    for (const k of ['qty', 'price', 'until', 'short']) delete state.flags[`water:${firmId}:${k}`];
    firm.opinion = Math.max(0, firm.opinion - 8);
    return { ok: true, msg: 'Water deal ended early. The town is not pleased.' };
  }
  if (d.desalAF <= 0) return { ok: false, msg: 'Build a desalination plant first: the deal is for water you make.' };
  if (qtyDay > d.desalAF) return { ok: false, msg: `Your desalination plants make ${d.desalAF} acre-feet a day; offer that or less.` };
  if (months < 12 || months > 240) return { ok: false, msg: 'Choose a term of 1 to 20 years.' };
  state.flags[`water:${firmId}:qty`] = qtyDay;
  state.flags[`water:${firmId}:price`] = waterDealPrice(state);
  state.flags[`water:${firmId}:until`] = day + months * 30;
  state.flags[`water:${firmId}:short`] = 0;
  logEvent(state, 'good', `${firm.name} signed a water supply deal with the town: ${qtyDay} acre-feet a day at $${waterDealPrice(state).toLocaleString('en-US')}/acre-foot for ${Math.round(months / 12)} years.`, { firm: firmId });
  return { ok: true, msg: `Deal signed: ${qtyDay} acre-feet a day to the town at $${waterDealPrice(state).toLocaleString('en-US')}/acre-foot.` };
}

/** Deliver contracted water each day: paid for what arrives, judged on what was promised. */
export function stepWaterDealsDaily(state: GameState): void {
  const day = Math.floor(state.tick / 24);
  const all = derived(state);
  for (const firm of state.firms) {
    const deal = waterDeal(state, firm.id);
    if (!deal) continue;
    if (day >= deal.untilDay) {
      for (const k of ['qty', 'price', 'until', 'short']) delete state.flags[`water:${firm.id}:${k}`];
      logEvent(state, 'event', `${firm.name}'s water deal with the town has ended. Sign a new one in the Town window.`, { firm: firm.id });
      continue;
    }
    const d = all[firm.id]!;
    let made = 0;
    for (const b of d.procs) {
      const def = bdef(b.type);
      if (def.desal) made += def.desal * Math.max(0, Math.min(1, b.eff));
    }
    const delivered = Math.min(deal.qty, made);
    const pay = delivered * deal.price;
    firm.cash += pay;
    firm.ledger.goods += pay;
    const short = deal.qty > 0 ? 1 - delivered / deal.qty : 0;
    const prev = deal.short;
    state.flags[`water:${firm.id}:short`] = prev * 0.8 + short * 0.2;
    if (short > 0.25 && prev <= 0.1 && firm.isPlayer) logEvent(state, 'bad', 'You are falling short on the water you promised the town. Keep your desalination plants powered.', { firm: firm.id });
  }
}
