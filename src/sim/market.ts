// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The commodities market and the daily "market roll".
//
// Prices follow a seeded mean-reverting random walk around a baseline. The
// baseline is the live value captured when the game started (Real-World Mode)
// or the frozen seed data (Fixed Scenario Mode); events and the shared Global
// Footprint push prices around from there. Educational simulation, not
// financial advice.

import { BAL, bdef, COMMODITIES, COMMODITY, EVENT, scenario as scenarioOf } from './data';
import { levelOf } from './level';
import { derived } from './derived';
import { drawEvent } from './events';
import { logEvent } from './log';
import { chance, randInt, randNorm } from './rng';
import { BState, DAYS_PER_MONTH, type CmdResult, type Firm, type GameState, type MarketBaseline, type MarketState } from './types';
import { parcelName } from './build';
import { dayOf, type Fx } from './weather';

const fail = (msg: string): CmdResult => ({ ok: false, msg });
const HIST_DAYS = 365;

export function initMarket(baseline: MarketBaseline): MarketState {
  const base: Record<string, number> = {};
  const prices: Record<string, number> = {};
  const dev: Record<string, number> = {};
  const hist: Record<string, number[]> = {};
  for (const c of COMMODITIES) {
    if (c.derived) continue;
    base[c.symbol] = baseline.commodities[c.symbol] ?? c.basePrice;
    dev[c.symbol] = 0;
  }
  const m: MarketState = { prices, base, dev, hist, lastRoll: [0, 0], rolls: [], lastYieldParcels: [], carbonPrice: 0, seasonal: baseline.seasonal ?? {} };
  reprice(m, 0, {}, 0.8);
  for (const c of COMMODITIES) hist[c.symbol] = [m.prices[c.symbol] ?? c.basePrice];
  return m;
}

function reprice(m: MarketState, month: number, eventMult: Record<string, number>, footprintFactor: number): void {
  for (const c of COMMODITIES) {
    if (c.derived) continue;
    const seasonal = m.seasonal[c.symbol]?.[month % 12] ?? 1;
    let p = (m.base[c.symbol] ?? c.basePrice) * Math.exp(m.dev[c.symbol] ?? 0) * seasonal * (eventMult[c.symbol] ?? 1);
    if (c.symbol === 'carbon') p *= footprintFactor;
    m.prices[c.symbol] = p;
  }
  for (const c of COMMODITIES) {
    if (!c.derived || !c.inputs) continue;
    let k = 1;
    for (const [sym, w] of Object.entries(c.inputs)) {
      const baseP = COMMODITY[sym]?.basePrice ?? 1;
      k += w * ((m.prices[sym] ?? baseP) / baseP - 1);
    }
    m.prices[c.symbol] = c.basePrice * Math.max(0.3, k);
  }
  m.carbonPrice = m.prices.carbon ?? 0;
}

/** Recompute today's prices from the current deviations, events and footprint (no random step). */
export function refreshPrices(state: GameState, fx: Fx): void {
  reprice(state.market, Math.floor(dayOf(state.tick) / DAYS_PER_MONTH), fx.commodity, footprintFactor(state.footprint.value));
}

/** Carbon gets dearer as the shared footprint climbs. */
export function footprintFactor(footprint: number): number {
  return Math.max(BAL.carbonFloor, (footprint / 50) * (footprint / 50));
}

export function stepMarketDaily(state: GameState, fx: Fx): void {
  const m = state.market;
  for (const c of COMMODITIES) {
    if (c.derived) continue;
    const vol = (c.volatility ?? 0.015) * levelOf(state).priceVol;
    const rev = c.reversion ?? 0.006;
    m.dev[c.symbol] = Math.max(-1.2, Math.min(1.2, (m.dev[c.symbol] ?? 0) * (1 - rev) + vol * randNorm(state.rng)));
  }
  const month = Math.floor(dayOf(state.tick) / DAYS_PER_MONTH);
  reprice(m, month, fx.commodity, footprintFactor(state.footprint.value));
  for (const c of COMMODITIES) {
    const h = (m.hist[c.symbol] ??= []);
    h.push(m.prices[c.symbol] ?? 0);
    if (h.length > HIST_DAYS) h.shift();
  }
}

// ------------------------------------------------------------------ the daily market roll

/**
 * Roll two dice. Parcels whose token matches the total pay their owner one
 * batch of the parcel's resource, provided the owner has something operating
 * there (a mine or well triples it). A 7 draws an event card instead.
 */
export function marketRoll(state: GameState): void {
  const d1 = randInt(state.rng, 1, 6);
  const d2 = randInt(state.rng, 1, 6);
  const sum = d1 + d2;
  const m = state.market;
  m.lastRoll = [d1, d2];
  m.rolls.push(sum);
  if (m.rolls.length > 40) m.rolls.shift();
  m.lastYieldParcels = [];
  if (sum === 7) {
    drawEvent(state);
    return;
  }
  const working = new Map<number, number>();
  for (const b of state.buildings) {
    if (b.state !== BState.On) continue;
    const boost = bdef(b.type).process?.yieldBoost ?? 1;
    working.set(b.parcel, Math.max(working.get(b.parcel) ?? 0, boost));
  }
  for (const p of state.parcels) {
    if (p.token !== sum || !p.yield || p.owner < 0) continue;
    const boost = working.get(p.id);
    if (!boost) continue;
    const firm = state.firms[p.owner];
    if (!firm?.alive) continue;
    const qty = p.yieldQty * boost;
    firm.inv[p.yield] = (firm.inv[p.yield] ?? 0) + qty;
    m.lastYieldParcels.push(p.id);
    if (firm.isPlayer) {
      const c = COMMODITY[p.yield];
      logEvent(state, 'roll', `Market roll ${sum}: parcel ${parcelName(p)} yielded ${fmtQty(qty)} ${c?.tradeUnit ?? ''} of ${c?.name ?? p.yield}.`, { firm: firm.id, x: p.x0 + 3, y: p.y0 + 3, learn: 'market-roll' });
    }
  }
}

export function fmtQty(q: number): string {
  return q >= 1000 ? Math.round(q).toLocaleString('en-US') : q >= 10 ? q.toFixed(0) : q.toFixed(1);
}

// ------------------------------------------------------------------ spot trading, contracts and futures

export function spreadFor(state: GameState, firm: Firm, symbol: string): number {
  const mult = derived(state)[firm.id]?.fx.spreadMult ?? 1;
  return (COMMODITY[symbol]?.derived ? 0.05 : 0.03) * mult;
}

/** Buy (qty > 0) or sell (qty < 0) on the spot market. */
export function doTrade(state: GameState, firmId: number, symbol: string, qty: number): CmdResult {
  const firm = state.firms[firmId];
  const c = COMMODITY[symbol];
  if (!firm || !c) return fail('Unknown commodity.');
  const price = state.market.prices[symbol] ?? 0;
  const spread = spreadFor(state, firm, symbol);
  if (qty > 0) {
    const cost = qty * price * (1 + spread);
    if (firm.cash < cost) return fail(`Not enough cash: that order costs $${Math.round(cost).toLocaleString('en-US')}.`);
    firm.cash -= cost;
    firm.inv[symbol] = (firm.inv[symbol] ?? 0) + qty;
    firm.ledger.materials += cost;
    nudge(state, symbol, cost);
    return { ok: true, msg: `Bought ${fmtQty(qty)} ${c.tradeUnit} of ${c.name}.`, cost };
  }
  const have = firm.inv[symbol] ?? 0;
  const sell = Math.min(have, -qty);
  if (sell <= 0) return fail(`You have no ${c.name} to sell.`);
  const proceeds = sell * price * (1 - spread);
  firm.inv[symbol] = have - sell;
  firm.cash += proceeds;
  firm.ledger.trading += proceeds;
  nudge(state, symbol, -proceeds);
  return { ok: true, msg: `Sold ${fmtQty(sell)} ${c.tradeUnit} of ${c.name}.`, cost: -proceeds };
}

/** Big orders move the price a little (and push back against cornering the market). */
function nudge(state: GameState, symbol: string, value: number): void {
  if (COMMODITY[symbol]?.derived) return;
  const d = Math.max(-0.04, Math.min(0.04, (value / 5e7) * 0.02));
  state.market.dev[symbol] = (state.market.dev[symbol] ?? 0) + d;
}

/** Fixed-price supply contract: a set amount delivered every day at today's price plus a premium. */
export function doContract(state: GameState, firmId: number, symbol: string, qtyDay: number, months: number): CmdResult {
  const firm = state.firms[firmId];
  const c = COMMODITY[symbol];
  if (!firm || !c || c.derived) return fail('Contracts are offered on market commodities only.');
  if (qtyDay <= 0 || months < 1 || months > 60) return fail('Choose a daily quantity and a term of 1 to 60 months.');
  if (firm.contracts.length >= 12) return fail('You already hold the maximum number of supply contracts.');
  const price = (state.market.prices[symbol] ?? c.basePrice) * 1.06;
  firm.contracts.push({ id: state.nextId++, symbol, qtyDay, price, untilDay: dayOf(state.tick) + months * DAYS_PER_MONTH });
  return { ok: true, msg: `Locked in ${fmtQty(qtyDay)} ${c.tradeUnit}/day of ${c.name} at ${price.toFixed(2)} for ${months} months.` };
}

const MARGIN = 0.15;
const MAINTENANCE = 0.075;

/** Open a futures-style position: long (qty > 0) profits if the price rises, short if it falls. */
export function doFuture(state: GameState, firmId: number, symbol: string, qty: number, months: number): CmdResult {
  const firm = state.firms[firmId];
  const c = COMMODITY[symbol];
  if (!firm || !c || c.derived) return fail('Futures are offered on market commodities only.');
  const can = derived(state)[firmId]?.fx.futures || scenarioOf(state.cfg.scenarioId).allTech;
  if (!can) return fail('Research the Trading desk to use futures.');
  if (qty === 0 || months < 1 || months > 24) return fail('Choose a size and a term of 1 to 24 months.');
  if (firm.futures.length >= 12) return fail('You already hold the maximum number of positions.');
  const entry = state.market.prices[symbol] ?? c.basePrice;
  const margin = Math.abs(qty) * entry * MARGIN;
  if (firm.cash < margin) return fail(`Not enough cash to post the $${Math.round(margin).toLocaleString('en-US')} margin.`);
  firm.cash -= margin;
  firm.futures.push({ id: state.nextId++, symbol, qty, entry, margin, expiresDay: dayOf(state.tick) + months * DAYS_PER_MONTH });
  return { ok: true, msg: `${qty > 0 ? 'Long' : 'Short'} ${fmtQty(Math.abs(qty))} ${c.tradeUnit} of ${c.name} at ${entry.toFixed(2)}. Margin posted.`, cost: margin };
}

function settleFuture(state: GameState, firm: Firm, id: number, why: string): number {
  const idx = firm.futures.findIndex((f) => f.id === id);
  if (idx < 0) return 0;
  const f = firm.futures[idx]!;
  const price = state.market.prices[f.symbol] ?? f.entry;
  const pnl = f.qty * (price - f.entry);
  const back = Math.max(0, f.margin + pnl);
  firm.cash += back;
  firm.ledger.trading += back - f.margin;
  firm.futures.splice(idx, 1);
  if (firm.isPlayer) {
    logEvent(state, pnl >= 0 ? 'good' : 'warn', `${COMMODITY[f.symbol]?.name ?? f.symbol} position ${why}: ${pnl >= 0 ? 'gain' : 'loss'} of $${Math.abs(Math.round(pnl)).toLocaleString('en-US')}.`, { firm: firm.id, learn: 'futures' });
  }
  return pnl;
}

export function doCloseFuture(state: GameState, firmId: number, id: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm || !firm.futures.some((f) => f.id === id)) return fail('No such position.');
  const pnl = settleFuture(state, firm, id, 'closed');
  return { ok: true, msg: `Position closed (${pnl >= 0 ? '+' : '-'}$${Math.abs(Math.round(pnl)).toLocaleString('en-US')}).` };
}

/** Daily: contract deliveries (and the odd supplier default), futures mark-to-market, margin calls and expiries. */
export function stepContractsDaily(state: GameState): void {
  const day = dayOf(state.tick);
  const shocks = new Set<string>();
  for (const ev of state.events) for (const [sym, mult] of Object.entries(EVENT[ev.id]?.fx.commodity ?? {})) if (mult >= 1.5) shocks.add(sym);
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    for (const c of [...firm.contracts]) {
      if (c.untilDay <= day) {
        firm.contracts.splice(firm.contracts.indexOf(c), 1);
        continue;
      }
      // Counterparty risk: in a supply shock, a supplier selling far below market may walk away.
      if (shocks.has(c.symbol) && chance(state.rng, 0.02)) {
        firm.contracts.splice(firm.contracts.indexOf(c), 1);
        if (firm.isPlayer) logEvent(state, 'bad', `Your ${COMMODITY[c.symbol]?.name ?? c.symbol} supplier defaulted on its fixed-price contract during the shortage.`, { firm: firm.id, learn: 'hedging' });
        continue;
      }
      const cost = c.qtyDay * c.price;
      if (firm.cash < cost) continue;
      firm.cash -= cost;
      firm.ledger.materials += cost;
      firm.inv[c.symbol] = (firm.inv[c.symbol] ?? 0) + c.qtyDay;
    }
    for (const f of [...firm.futures]) {
      if (f.expiresDay <= day) {
        settleFuture(state, firm, f.id, 'expired');
        continue;
      }
      const price = state.market.prices[f.symbol] ?? f.entry;
      const equity = f.margin + f.qty * (price - f.entry);
      const notional = Math.abs(f.qty) * price;
      if (equity < notional * MAINTENANCE) {
        const need = notional * MARGIN - equity;
        if (firm.cash >= need) {
          firm.cash -= need;
          f.margin += need;
          if (firm.isPlayer) logEvent(state, 'warn', `Margin call on your ${COMMODITY[f.symbol]?.name ?? f.symbol} position: $${Math.round(need).toLocaleString('en-US')} posted to keep it open.`, { firm: firm.id, learn: 'margin-call' });
        } else settleFuture(state, firm, f.id, 'was liquidated after an unmet margin call');
      }
    }
  }
}

/** Fixed-price power contract (PPA-style): cover up to `mw` of imports at a premium to the recent average. mw = 0 returns to index pricing. */
export function ppaQuote(state: GameState): number {
  return Math.round(state.grid.avgPrice * 1.08 * 100) / 100;
}

export function doPpa(state: GameState, firmId: number, mw: number, months: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return fail('Unknown firm.');
  const day = dayOf(state.tick);
  if (firm.ppaUntilDay > day && firm.ppaMW > 0) {
    const remainingMonths = (firm.ppaUntilDay - day) / DAYS_PER_MONTH;
    const fee = firm.ppaMW * 720 * firm.ppaPrice * 0.05 * Math.min(2, remainingMonths);
    firm.cash -= fee;
    firm.ledger.power += fee;
  }
  if (mw <= 0) {
    firm.ppaMW = 0;
    firm.ppaUntilDay = 0;
    return { ok: true, msg: 'Power is now bought at the hourly index price.' };
  }
  if (months < 6 || months > 120) return fail('Choose a term of 6 to 120 months.');
  firm.ppaMW = mw;
  firm.ppaPrice = ppaQuote(state);
  firm.ppaUntilDay = day + months * DAYS_PER_MONTH;
  return { ok: true, msg: `Fixed-price contract signed: ${mw} MW at $${firm.ppaPrice.toFixed(2)}/MWh for ${months} months.` };
}
