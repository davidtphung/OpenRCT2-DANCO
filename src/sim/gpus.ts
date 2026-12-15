// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// GPU fleet: a firm can buy AI accelerators (A100 to B300), install them in its AI compute halls
// and rent them out by the GPU-hour, instead of (or as well as) leasing hall space to tenants who
// bring their own chips. Owning chips earns several times more per megawatt than leasing space,
// but costs far more up front and loses value as newer chips arrive.
//
// Prices: the in-game GPU index (the live H100 marketplace median in Real-World Mode) times each
// chip's ratio to the H100 (live when the GPU board answered, seeded otherwise), falling a little
// every year. Nothing here draws on the seeded RNG, so it never shifts the rest of the simulation.

import chipsJson from '@data/chips.json';
import { BAL, REGION, scenario as scenarioOf } from './data';
import { derived } from './derived';
import { logEvent } from './log';
import type { CmdResult, Firm, GameState, GpuLot } from './types';
import { dayOf } from './weather';

export interface ChipDef {
  id: string;
  name: string;
  short: string;
  family: string;
  year: number;
  memGB: number;
  /** Facility IT kW per GPU, all-in. */
  kw: number;
  /** Installed cost per GPU, all-in, at the seed date. */
  price: number;
  /** Seeded rental price, $ per GPU-hour. */
  rent: number;
  leadDays: number;
  maxOrder: number;
  declineYr: number;
  vast: string;
  blurb: string;
}

export const CHIPS = chipsJson.chips as ChipDef[];
export const CHIP: Record<string, ChipDef> = Object.fromEntries(CHIPS.map((c) => [c.id, c]));

/** Second-hand value as a share of today's installed price. */
export const RESALE = 0.6;
/** Running cost per GPU-hour, busy or not: staff, spares, network, software. */
export const OPEX_HOUR = 0.12;
/** Share of rental revenue lost to marketplace fees and support. */
export const OPEX_SHARE = 0.06;
/** Power an idle chip still draws, as a share of a busy one. */
const IDLE_DRAW = 0.3;
/** Contract terms on offer: months -> price as a share of today's spot price. */
export const CONTRACT_TERMS: Record<number, number> = { 6: 0.95, 12: 0.9, 24: 0.85 };

const fail = (msg: string): CmdResult => ({ ok: false, msg });
const clamp = (lo: number, hi: number, v: number) => Math.max(lo, Math.min(hi, v));
const usd = (v: number) => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1000)}k`);
const count = (n: number) => Math.round(n).toLocaleString('en-US');

export const lotsOf = (firm: Firm): GpuLot[] => firm.gpus ?? [];
const gameYears = (state: GameState) => dayOf(state.tick) / 360;
const gpuIndex = (state: GameState) => {
  const base = state.market.base['gpu'] || CHIP['h100']!.rent;
  return { base, now: state.market.prices['gpu'] ?? base };
};

/** Each chip's rental price relative to the H100 (live board when available). */
export function chipRatio(state: GameState, id: string): number {
  const live = state.cfg.baseline.chips;
  const lv = live?.[id];
  const lh = live?.['h100'];
  if (lv && lh) return lv / lh;
  return (CHIP[id]?.rent ?? 0) / CHIP['h100']!.rent;
}

/** Today's spot rental price for one chip, $ per GPU-hour. */
export function chipRent(state: GameState, id: string): number {
  const def = CHIP[id];
  if (!def) return 0;
  return gpuIndex(state).now * chipRatio(state, id) * Math.pow(1 - def.declineYr, gameYears(state));
}

/** The same price `daysAgo` days back, from the GPU index history (for sparklines). */
export function chipRentHistory(state: GameState, id: string, days = 90): number[] {
  const def = CHIP[id];
  const hist = state.market.hist['gpu'] ?? [];
  if (!def) return [];
  const today = dayOf(state.tick);
  const tail = hist.slice(-days);
  return tail.map((v, i) => v * chipRatio(state, id) * Math.pow(1 - def.declineYr, Math.max(0, today - (tail.length - 1 - i)) / 360));
}

/** Installed cost of one new chip today (all-in), following the rental market. */
export function chipPrice(state: GameState, id: string): number {
  const def = CHIP[id];
  if (!def) return 0;
  const { base, now } = gpuIndex(state);
  const rel = (now / base) * Math.pow(1 - def.declineYr, gameYears(state));
  return def.price * (0.65 + 0.35 * rel);
}

export const resalePrice = (state: GameState, id: string) => chipPrice(state, id) * RESALE;

/** Share of spot-rented chips that find a renter. Newer chips and good reputations stay busier. */
export function spotUtil(state: GameState, id: string, firm?: Firm, demandFx = 1): number {
  const def = CHIP[id];
  if (!def) return 0;
  const { base, now } = gpuIndex(state);
  const region = state.cfg.regionId ? REGION[state.cfg.regionId] : undefined;
  const demand = (0.85 + 0.15 * (region?.computeDemand ?? 1)) * Math.sqrt(now / base) * demandFx;
  const gen = 0.62 + 0.045 * (def.year - 2020) - 0.04 * gameYears(state);
  const rep = firm ? Math.min(1.08, 0.85 + firm.reputation / 400) : 1;
  return clamp(0.2, 0.97, gen * demand * rep);
}

/** MW of AI hall space taken by the firm's own chips (installed and on order). */
export function ownGpuMW(firm: Firm, installedOnly = false): number {
  let mw = 0;
  for (const l of lotsOf(firm)) if (!installedOnly || l.on) mw += (l.n * (CHIP[l.chip]?.kw ?? 0)) / 1000;
  return mw;
}

export interface GpuRoom {
  /** AI compute hall IT capacity, MW. */
  cap: number;
  /** Taken by your own chips (installed and on order). */
  own: number;
  /** Leased to tenants. */
  tenants: number;
  /** Empty. */
  free: number;
}

export function gpuRoom(state: GameState, firmId: number): GpuRoom {
  const firm = state.firms[firmId]!;
  const cap = derived(state)[firmId]?.hallCap.gpu ?? 0;
  const own = ownGpuMW(firm);
  const tenants = firm.leasedMW.gpu;
  return { cap, own, tenants, free: Math.max(0, cap - own - tenants) };
}

const canOwn = (state: GameState, firm: Firm) => firm.techs.includes('gpu-halls') || !!scenarioOf(state.cfg.scenarioId).allTech;

/** Rough monthly figures for one chip type, for the buy screen and the Chief of Staff. */
export function chipEconomics(state: GameState, id: string, firm?: Firm) {
  const def = CHIP[id]!;
  const rent = chipRent(state, id);
  const util = spotUtil(state, id, firm);
  const price = chipPrice(state, id);
  const powerPrice = state.grid.avgPrice || state.grid.price || 50;
  const hourNet = rent * util * (1 - OPEX_SHARE) - OPEX_HOUR - (def.kw / 1000) * powerPrice * (IDLE_DRAW + (1 - IDLE_DRAW) * util);
  const monthNet = hourNet * 720;
  return {
    rent,
    util,
    price,
    /** Net earnings per chip per month after running costs and power. */
    monthNet,
    /** Months to earn back the purchase at today's prices (Infinity if it never does). */
    paybackMonths: monthNet > 0 ? price / monthNet : Infinity,
    /** Rental revenue per MW of hall per hour at today's prices and utilization. */
    perMWHour: (1000 / def.kw) * rent * util,
    chipsPerMW: Math.floor(1000 / def.kw),
  };
}

export function doBuyGpus(state: GameState, firmId: number, chip: string, qty: number): CmdResult {
  const firm = state.firms[firmId];
  const def = CHIP[chip];
  if (!firm || !def) return fail('Unknown chip.');
  if (!canOwn(state, firm)) return fail('Research AI compute halls first, then build one: chips need its power, cooling and racks.');
  const n = Math.floor(qty);
  if (!(n >= 1)) return fail('Order at least one chip.');
  if (n > def.maxOrder) return fail(`${def.short} supply is allocated: at most ${count(def.maxOrder)} chips per order.`);
  const room = gpuRoom(state, firmId);
  if (room.cap <= 0) return fail('Build an AI compute hall first: chips need its power, cooling and racks.');
  const mw = (n * def.kw) / 1000;
  const left = room.cap - room.own;
  if (mw > left + 1e-9) return fail(`Not enough AI hall space: ${count(n)} ${def.short}s need ${mw.toFixed(1)} MW and your AI halls have ${Math.max(0, left).toFixed(1)} MW left (${count(Math.floor((Math.max(0, left) * 1000) / def.kw))} chips).`);
  const each = chipPrice(state, chip);
  const bump = Math.max(0, mw - room.free);
  const buyout = bump * 1000 * BAL.leaseUsdKwMonth.gpu * firm.leaseMult;
  const cost = n * each + buyout;
  if (firm.cash < cost) return fail(`That costs ${usd(cost)} and you have ${usd(firm.cash)}. Borrow in Finance or order fewer chips.`);
  firm.cash -= cost;
  firm.ledger.capex += cost;
  firm.stats.totalInvest += cost;
  if (bump > 0) firm.leasedMW.gpu = Math.max(0, firm.leasedMW.gpu - bump);
  const day = dayOf(state.tick);
  const wait = def.leadDays + Math.floor(n / 2000) * 5;
  const lots = (firm.gpus ??= []);
  const id = lots.reduce((m, l) => Math.max(m, l.id), 0) + 1;
  lots.push({ id, chip, n, cost: each, day, ready: day + wait });
  return {
    ok: true,
    msg: `Ordered ${count(n)} ${def.short}s for ${usd(n * each)}. They arrive in ${wait} days.${bump > 0 ? ` ${bump.toFixed(1)} MW of tenants were bought out of their leases for ${usd(buyout)}.` : ''}`,
  };
}

export function doSellGpus(state: GameState, firmId: number, chip: string, qty: number): CmdResult {
  const firm = state.firms[firmId];
  const def = CHIP[chip];
  if (!firm || !def) return fail('Unknown chip.');
  let left = Math.floor(qty);
  if (!(left >= 1)) return fail('Sell at least one chip.');
  const lots = lotsOf(firm).filter((l) => l.chip === chip && l.on && !l.contract);
  if (!lots.length) return fail(`No ${def.short}s free to sell: chips on order or under contract cannot be sold.`);
  const each = resalePrice(state, chip);
  let sold = 0;
  for (const l of lots.sort((a, b) => a.day - b.day)) {
    const k = Math.min(left, l.n);
    l.n -= k;
    sold += k;
    left -= k;
    if (left <= 0) break;
  }
  firm.gpus = lotsOf(firm).filter((l) => l.n > 0);
  firm.cash += sold * each;
  return { ok: true, msg: `Sold ${count(sold)} used ${def.short}s for ${usd(sold * each)} (${usd(each)} each).` };
}

export function doGpuContract(state: GameState, firmId: number, chip: string, months: number): CmdResult {
  const firm = state.firms[firmId];
  const def = CHIP[chip];
  if (!firm || !def) return fail('Unknown chip.');
  const share = CONTRACT_TERMS[months];
  if (!share) return fail('Contracts run 6, 12 or 24 months.');
  const lots = lotsOf(firm).filter((l) => l.chip === chip && l.on && !l.contract);
  if (!lots.length) return fail(`No installed ${def.short}s are free to put under contract.`);
  const price = chipRent(state, chip) * share;
  const until = dayOf(state.tick) + months * 30;
  let n = 0;
  for (const l of lots) {
    l.contract = { price, until };
    n += l.n;
  }
  return { ok: true, msg: `Signed a ${months}-month contract: ${count(n)} ${def.short}s rented at $${price.toFixed(2)} per GPU-hour, always busy.` };
}

export interface GpuHour {
  /** IT MW drawn by the firm's own chips. */
  itMW: number;
  /** Rental revenue this hour if the halls are fully available. */
  revenue: number;
  /** Fixed running cost this hour. */
  opex: number;
  /** Busy MW (for compute output and victory points). */
  busyMW: number;
}

/** One hour of the firm's own fleet. `capMW` is the AI hall capacity actually running. */
export function gpuHour(state: GameState, firm: Firm, capMW: number, demandFx: number): GpuHour {
  const out: GpuHour = { itMW: 0, revenue: 0, opex: 0, busyMW: 0 };
  const lots = lotsOf(firm);
  if (!lots.length) return out;
  const installed = ownGpuMW(firm, true);
  if (installed <= 0) return out;
  const fit = Math.min(1, capMW / installed);
  const util: Record<string, number> = {};
  for (const l of lots) {
    if (!l.on) continue;
    const def = CHIP[l.chip];
    if (!def) continue;
    const u = l.contract ? 1 : (util[l.chip] ??= spotUtil(state, l.chip, firm, demandFx));
    const mw = (l.n * def.kw) / 1000;
    const price = l.contract ? l.contract.price : chipRent(state, l.chip);
    out.itMW += mw * (IDLE_DRAW + (1 - IDLE_DRAW) * u) * fit;
    out.revenue += l.n * price * u * fit;
    out.busyMW += mw * u * fit;
    out.opex += l.n * OPEX_HOUR;
  }
  return out;
}

/** End of day: deliveries arrive, contracts end. */
export function dailyGpus(state: GameState): void {
  const day = dayOf(state.tick);
  for (const firm of state.firms) {
    for (const l of lotsOf(firm)) {
      const def = CHIP[l.chip];
      if (!def) continue;
      if (!l.on && l.ready <= day) {
        l.on = true;
        if (firm.id === 0) logEvent(state, 'good', `${count(l.n)} ${def.short}s installed in your AI compute halls and renting at $${chipRent(state, l.chip).toFixed(2)} per GPU-hour.`, { firm: firm.id, learn: 'gpu-market' });
      }
      if (l.contract && l.contract.until <= day) {
        l.contract = undefined;
        if (firm.id === 0) logEvent(state, 'info', `Contract ended: ${count(l.n)} ${def.short}s are back on the spot market at $${chipRent(state, l.chip).toFixed(2)} per GPU-hour.`, { firm: firm.id, learn: 'gpu-market' });
      }
    }
  }
}

/** What the fleet would fetch today: used value for installed chips, 90% of cost for chips on order. */
export function gpuFleetValue(state: GameState, firm: Firm): number {
  let v = 0;
  for (const l of lotsOf(firm)) v += l.on ? l.n * resalePrice(state, l.chip) : l.n * l.cost * 0.9;
  return v;
}

export interface FleetRow {
  chip: ChipDef;
  installed: number;
  onOrder: number;
  nextArrivalDay: number | null;
  underContract: number;
  contractPrice: number | null;
  contractUntil: number | null;
  value: number;
}

/** Per-chip summary of a firm's fleet, for the UI and the Chief of Staff. */
export function gpuFleet(state: GameState, firmId: number): FleetRow[] {
  const firm = state.firms[firmId]!;
  const rows: FleetRow[] = [];
  for (const def of CHIPS) {
    const lots = lotsOf(firm).filter((l) => l.chip === def.id);
    if (!lots.length) continue;
    const on = lots.filter((l) => l.on);
    const pend = lots.filter((l) => !l.on);
    const con = on.filter((l) => l.contract);
    rows.push({
      chip: def,
      installed: on.reduce((s, l) => s + l.n, 0),
      onOrder: pend.reduce((s, l) => s + l.n, 0),
      nextArrivalDay: pend.length ? Math.min(...pend.map((l) => l.ready)) : null,
      underContract: con.reduce((s, l) => s + l.n, 0),
      contractPrice: con[0]?.contract?.price ?? null,
      contractUntil: con.length ? Math.min(...con.map((l) => l.contract!.until)) : null,
      value: lots.reduce((s, l) => s + (l.on ? l.n * resalePrice(state, l.chip) : l.n * l.cost * 0.9), 0),
    });
  }
  return rows;
}

/** Installed chip count for a firm. */
export const ownedChips = (firm: Firm): number => lotsOf(firm).reduce((s, l) => s + (l.on ? l.n : 0), 0);
