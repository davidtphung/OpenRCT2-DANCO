// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Firm-to-firm dealing: offers and counter-offers of goods, cash and power,
// embargoes, alliances and the footprint pact. Rival firms judge every offer
// with the same deterministic valuation, coloured by personality and by how
// they feel about you.

import { BAL, bdef, COMMODITY, RIVAL } from './data';
import { derived } from './derived';
import { logEvent } from './log';
import { chance, pick, rand } from './rng';
import type { CmdResult, Firm, GameState, TradeOffer } from './types';
import { dayOf } from './weather';
import { fmtQty } from './market';

const fail = (msg: string): CmdResult => ({ ok: false, msg });

/** `power` in an offer means MW of energy credit for 30 days, settled at the daily average price. */
export function goodPrice(state: GameState, symbol: string): number {
  if (symbol === 'power') return state.grid.avgPrice * 24 * 30;
  return state.market.prices[symbol] ?? 0;
}

export function goodsValue(state: GameState, goods: Record<string, number>): number {
  let v = 0;
  for (const [sym, qty] of Object.entries(goods)) v += qty * goodPrice(state, sym);
  return v;
}

/** How much a firm wants a good, relative to its market price. */
function need(state: GameState, firm: Firm, symbol: string): number {
  const d = derived(state)[firm.id]!;
  if (symbol === 'gas') return (d.fuelMW.gas ?? 0) > 0 ? 1.25 : 0.9;
  if (symbol === 'coal') return (d.fuelMW.coal ?? 0) > 0 ? 1.25 : 0.85;
  if (symbol === 'uranium') return (d.fuelMW.nuclear ?? 0) > 0 || d.hasNuclear ? 1.3 : 0.85;
  if (symbol === 'carbon') return d.fossilMW > 0 ? 1.2 : 0.9;
  if (symbol === 'power') return firm.live.importMW > 5 ? 1.15 : 0.8;
  if (symbol === 'racks') return 1.15;
  if (symbol === 'steel' || symbol === 'copper') return 1.1;
  return 0.92;
}

function has(firm: Firm, goods: Record<string, number>, state: GameState): boolean {
  for (const [sym, qty] of Object.entries(goods)) {
    if (sym === 'power') {
      if (firm.live.exportMW + 1 < qty && (derived(state)[firm.id]?.cleanMW ?? 0) + (derived(state)[firm.id]?.fossilMW ?? 0) < qty) return false;
    } else if ((firm.inv[sym] ?? 0) + 1e-9 < qty) return false;
  }
  return true;
}

export interface Verdict {
  accept: boolean;
  reason: string;
  /** Extra cash the proposer would need to add for the rival to accept. */
  counterCash?: number;
}

/** Would `ai` accept receiving `give` (+cash) from `from` in exchange for `take`? */
export function evaluateOffer(state: GameState, ai: Firm, from: Firm, give: Record<string, number>, take: Record<string, number>, cash: number): Verdict {
  const def = RIVAL[ai.defId];
  if (ai.embargo[from.id] || from.embargo[ai.id]) return { accept: false, reason: 'We are not trading with you while the embargo stands.' };
  if (!has(ai, take, state)) return { accept: false, reason: 'We do not have that much to give.' };
  if (cash < 0 && ai.cash < -cash) return { accept: false, reason: 'We cannot afford that right now.' };
  if (def?.personality === 'renewables' && state.footprint.value >= BAL.footprint.elevated) {
    const total = state.firms.reduce((s, f) => s + f.stats.emissionsT, 0);
    if (total > 0 && from.stats.emissionsT / total > 0.4) return { accept: false, reason: 'Not while the footprint is this high and you are the biggest emitter. Clean up and call us.' };
  }
  // What the rival gets and what it gives up, each valued by how much it needs the goods.
  let received = Math.max(0, cash);
  for (const [sym, qty] of Object.entries(give)) received += qty * goodPrice(state, sym) * need(state, ai, sym);
  let given = Math.max(0, -cash);
  for (const [sym, qty] of Object.entries(take)) given += qty * goodPrice(state, sym) * Math.max(1, need(state, ai, sym));
  if (given <= 0 && received <= 0) return { accept: false, reason: 'There is nothing in that for either of us.' };
  const rel = ai.relations[from.id] ?? 0;
  let margin = (def?.tradeMargin ?? 0.1) * Math.max(given, received * 0.5);
  if (ai.allied[from.id]) margin *= 0.3;
  if (rel < 0) margin *= 1.5;
  else margin *= 1 - Math.min(0.4, rel / 200);
  const net = received - given;
  if (net >= margin) return { accept: true, reason: rel > 30 ? 'Always a pleasure. Deal.' : 'That works for us. Deal.' };
  const counterCash = Math.ceil((margin - net) / 10000) * 10000;
  return { accept: false, reason: `Not quite. Add $${fmtMoney(counterCash)} and we have a deal.`, counterCash };
}

function fmtMoney(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1000)}k`;
}

function transfer(state: GameState, from: Firm, to: Firm, goods: Record<string, number>): void {
  const day = dayOf(state.tick);
  for (const [sym, qty] of Object.entries(goods)) {
    if (sym === 'power') {
      // A 30-day energy credit: the seller pays the buyer the day's average price on this many MW.
      state.flags[`swap:${from.id}:${to.id}:mw`] = (state.flags[`swap:${from.id}:${to.id}:mw`] ?? 0) + qty;
      state.flags[`swap:${from.id}:${to.id}:until`] = day + 30;
      continue;
    }
    from.inv[sym] = Math.max(0, (from.inv[sym] ?? 0) - qty);
    to.inv[sym] = (to.inv[sym] ?? 0) + qty;
  }
}

function execute(state: GameState, from: Firm, to: Firm, give: Record<string, number>, take: Record<string, number>, cash: number): void {
  transfer(state, from, to, give);
  transfer(state, to, from, take);
  from.cash -= cash;
  to.cash += cash;
  if (cash > 0) {
    from.ledger.materials += cash;
    to.ledger.trading += cash;
  } else if (cash < 0) {
    to.ledger.materials -= cash;
    from.ledger.trading -= cash;
  }
  from.relations[to.id] = Math.min(100, (from.relations[to.id] ?? 0) + 4);
  to.relations[from.id] = Math.min(100, (to.relations[from.id] ?? 0) + 4);
  logEvent(state, 'trade', `Trade: ${from.name} gave ${describe(give, cash)} to ${to.name} for ${describe(take, -cash)}.`, { firm: from.id });
}

export function describe(goods: Record<string, number>, cash: number): string {
  const parts: string[] = [];
  for (const [sym, qty] of Object.entries(goods)) {
    if (qty <= 0) continue;
    parts.push(sym === 'power' ? `${fmtQty(qty)} MW of power for 30 days` : `${fmtQty(qty)} ${COMMODITY[sym]?.tradeUnit ?? ''} ${COMMODITY[sym]?.name ?? sym}`.replace('  ', ' '));
  }
  if (cash > 0) parts.push(`$${fmtMoney(cash)}`);
  return parts.length ? parts.join(' + ') : 'nothing';
}

/** The player proposes a deal to a rival. It is judged at once; a near miss comes back as a counter-offer. */
export function doOffer(state: GameState, firmId: number, toId: number, give: Record<string, number>, take: Record<string, number>, cash: number): CmdResult {
  const from = state.firms[firmId];
  const to = state.firms[toId];
  if (!from || !to || from === to || !to.alive) return fail('No such trading partner.');
  if (!has(from, give, state)) return fail('You do not have that much to give.');
  if (cash > 0 && from.cash < cash) return fail('You do not have that much cash.');
  const verdict = evaluateOffer(state, to, from, give, take, cash);
  if (verdict.accept) {
    execute(state, from, to, give, take, cash);
    return { ok: true, msg: `${to.name}: "${verdict.reason}"` };
  }
  if (verdict.counterCash !== undefined) {
    // Counter-offer: the rival proposes the same swap with the cash adjusted. Stored from the rival's point of view.
    addOffer(state, { from: toId, to: firmId, give: take, take: give, cash: -(cash + verdict.counterCash), note: 'Counter-offer' });
    to.relations[firmId] = Math.max(-100, (to.relations[firmId] ?? 0) - 0.5);
  }
  return { ok: false, msg: `${to.name}: "${verdict.reason}"` };
}

function addOffer(state: GameState, o: Omit<TradeOffer, 'id' | 'expiresDay'>): void {
  const pending = state.offers.filter((x) => x.to === o.to);
  if (pending.length >= 4) state.offers.splice(state.offers.indexOf(pending[0]!), 1);
  state.offers.push({ ...o, id: state.nextId++, expiresDay: dayOf(state.tick) + 6 });
}

/** The player answers an offer a rival sent them. */
export function doAnswerOffer(state: GameState, firmId: number, id: number, accept: boolean): CmdResult {
  const idx = state.offers.findIndex((o) => o.id === id && o.to === firmId);
  if (idx < 0) return fail('That offer has expired.');
  const o = state.offers[idx]!;
  const from = state.firms[o.from]!;
  const me = state.firms[firmId]!;
  state.offers.splice(idx, 1);
  if (!accept) {
    from.relations[firmId] = Math.max(-100, (from.relations[firmId] ?? 0) - 1);
    return { ok: true, msg: 'Offer declined.' };
  }
  if (o.note === 'PACT') {
    joinPact(state, me);
    joinPact(state, from);
    from.relations[firmId] = Math.min(100, (from.relations[firmId] ?? 0) + 12);
    return { ok: true, msg: `You joined the footprint pact with ${from.name}.` };
  }
  if (!has(me, o.take, state)) return fail('You no longer have the goods they asked for.');
  if (!has(from, o.give, state)) return fail('They no longer have the goods on offer.');
  if (o.cash < 0 && me.cash < -o.cash) return fail('You cannot afford that.');
  execute(state, from, me, o.give, o.take, o.cash);
  return { ok: true, msg: 'Deal done.' };
}

export function doEmbargo(state: GameState, firmId: number, target: number, on: boolean): CmdResult {
  const me = state.firms[firmId];
  const them = state.firms[target];
  if (!me || !them || me === them) return fail('No such firm.');
  me.embargo[target] = on;
  if (on) {
    me.allied[target] = false;
    them.allied[firmId] = false;
    them.embargo[firmId] = true;
    them.relations[firmId] = Math.max(-100, (them.relations[firmId] ?? 0) - 30);
    logEvent(state, 'trade', `${me.name} declared a trade embargo on ${them.name}. They answered in kind.`, { firm: firmId });
    return { ok: true, msg: `Embargo on ${them.name}: no trades in either direction.` };
  }
  them.embargo[firmId] = (them.relations[firmId] ?? 0) < -40;
  return { ok: true, msg: them.embargo[firmId] ? `You lifted your embargo, but ${them.name} is still refusing to trade.` : `Embargo on ${them.name} lifted.` };
}

export function doAlliance(state: GameState, firmId: number, target: number): CmdResult {
  const me = state.firms[firmId];
  const them = state.firms[target];
  if (!me || !them || me === them || !them.alive) return fail('No such firm.');
  if (me.allied[target]) return fail('You are already allied.');
  if (them.embargo[firmId] || me.embargo[target]) return fail('Lift the embargo first.');
  const rel = them.relations[firmId] ?? 0;
  if (rel < 35) return fail(`${them.name}: "We barely know you. Trade with us first." (relations ${Math.round(rel)}, need 35)`);
  me.allied[target] = true;
  them.allied[firmId] = true;
  logEvent(state, 'trade', `${me.name} and ${them.name} formed an alliance: better trade terms and no bidding against each other for land.`, { firm: firmId });
  return { ok: true, msg: `Alliance formed with ${them.name}.` };
}

const PACT_DAYS = 720;

function joinPact(state: GameState, firm: Firm): void {
  firm.pactUntilDay = dayOf(state.tick) + PACT_DAYS;
}

/** Propose a footprint pact: signatories cut their plants' emissions by 30% (at a cost of $6/MWh) for two years. */
export function doPact(state: GameState, firmId: number): CmdResult {
  const me = state.firms[firmId];
  if (!me) return fail('Unknown firm.');
  const day = dayOf(state.tick);
  if ((state.flags.pactAskedDay ?? -999) > day - 60) return fail('You proposed a pact recently. Give it a couple of months.');
  state.flags.pactAskedDay = day;
  const signed: string[] = [];
  const refused: string[] = [];
  for (const f of state.firms) {
    if (f === me || !f.alive) continue;
    const def = RIVAL[f.defId];
    const p = (def?.pactWillingness ?? 0.3) + (state.footprint.value - 45) / 60 + (f.relations[firmId] ?? 0) / 200;
    if (chance(state.rng, Math.max(0.02, Math.min(0.98, p)))) {
      joinPact(state, f);
      f.relations[firmId] = Math.min(100, (f.relations[firmId] ?? 0) + 10);
      signed.push(f.name);
    } else refused.push(f.name);
  }
  joinPact(state, me);
  me.opinion = Math.min(100, me.opinion + 4);
  logEvent(state, 'trade', `Footprint pact proposed by ${me.name}. Signed: ${signed.length ? signed.join(', ') : 'no one else'}.${refused.length ? ` Refused: ${refused.join(', ')}.` : ''}`, { firm: firmId, learn: 'global-footprint' });
  return { ok: true, msg: signed.length ? `Pact signed with ${signed.join(', ')}.` : 'Nobody else signed. You are bound by it alone for two years.' };
}

/** Daily: expire stale offers, settle power credits, and let rivals come to the player with deals. */
export function stepTradeDaily(state: GameState): void {
  const day = dayOf(state.tick);
  state.offers = state.offers.filter((o) => o.expiresDay > day);
  // power credits
  const avg = state.grid.avgPrice;
  for (const a of state.firms) {
    for (const b of state.firms) {
      if (a === b) continue;
      const mw = state.flags[`swap:${a.id}:${b.id}:mw`] ?? 0;
      if (mw <= 0) continue;
      if ((state.flags[`swap:${a.id}:${b.id}:until`] ?? 0) <= day) {
        state.flags[`swap:${a.id}:${b.id}:mw`] = 0;
        continue;
      }
      const pay = mw * 24 * avg;
      a.cash -= pay;
      b.cash += pay;
      a.ledger.power += pay;
      b.ledger.energySales += pay;
    }
  }
  const player = state.firms[0];
  if (!player?.alive) return;
  for (const ai of state.firms) {
    if (ai.isPlayer || !ai.alive || ai.embargo[0] || player.embargo[ai.id]) continue;
    const def = RIVAL[ai.defId];
    // Footprint diplomacy
    if (state.footprint.value >= 52 && ai.pactUntilDay <= day && player.pactUntilDay <= day && chance(state.rng, 0.03 * (def?.pactWillingness ?? 0.3))) {
      if (!state.offers.some((o) => o.note === 'PACT')) addOffer(state, { from: ai.id, to: 0, give: {}, take: {}, cash: 0, note: 'PACT' });
      logEvent(state, 'trade', `${ai.name} proposes a footprint pact: both of you cut plant emissions 30% for two years, at $6/MWh. Answer in the Trade window.`, { firm: ai.id, learn: 'global-footprint' });
      continue;
    }
    if (!chance(state.rng, 0.05)) continue;
    const sellable = Object.entries(ai.inv).filter(([sym, qty]) => qty > 0 && need(state, ai, sym) < 1 && COMMODITY[sym] && goodPrice(state, sym) * qty > 50000);
    const wanted = Object.entries(player.inv).filter(([sym, qty]) => qty > 0 && need(state, ai, sym) > 1 && goodPrice(state, sym) * qty > 50000);
    if (wanted.length && rand(state.rng) < 0.5) {
      const [sym, qty] = pick(state.rng, wanted);
      const q = roundQty(qty * 0.5);
      if (q <= 0) continue;
      const pay = Math.round((q * goodPrice(state, sym) * 0.98) / 1000) * 1000;
      if (ai.cash > pay) addOffer(state, { from: ai.id, to: 0, give: {}, take: { [sym]: q }, cash: pay, note: 'We need this for our plants.' });
    } else if (sellable.length) {
      const [sym, qty] = pick(state.rng, sellable);
      const q = roundQty(qty * 0.6);
      if (q <= 0) continue;
      const ask = Math.round((q * goodPrice(state, sym) * 0.96) / 1000) * 1000;
      addOffer(state, { from: ai.id, to: 0, give: { [sym]: q }, take: {}, cash: -ask, note: 'Surplus stock, below market.' });
    }
  }
}

function roundQty(q: number): number {
  if (q >= 100) return Math.floor(q / 10) * 10;
  if (q >= 10) return Math.floor(q);
  return Math.floor(q * 10) / 10;
}

/** Does this building belong to a category that makes the firm a "generator" for power trades? (helper for the UI) */
export function canSellPower(state: GameState, firmId: number): number {
  const d = derived(state)[firmId];
  if (!d) return 0;
  let mw = 0;
  for (const b of d.gens) mw += bdef(b.type).gen?.mw ?? 0;
  return mw;
}
