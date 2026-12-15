// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Land companies: rivals that compete for land, not for megawatts.
//
// A speculator buys powered parcels early, holds them while land around them gets dearer, and
// lists them for resale at a markup. A powered-site developer buys land, adds a substation and an
// interconnection upgrade, then sells the parcel as a shovel-ready, energized site at a premium.
// Anyone can buy a listed parcel, the player and the energy rivals alike: the parcel, its
// buildings and any pending grid upgrade change hands together.

import { BAL, bdef } from './data';
import { touch } from './derived';
import { canBuild, doBid, doBuild, doInterconnect, minBid, ownedParcels, parcelName } from './build';
import { logEvent } from './log';
import { chance } from './rng';
import { BState, type CmdResult, type Firm, type GameState, type Parcel, type RivalDef } from './types';
import { dayOf } from './weather';

const fail = (msg: string): CmdResult => ({ ok: false, msg });
const fmtM = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : `${(v / 1e6).toFixed(1)}M`);
const round = (v: number) => Math.round(v / 10000) * 10000;

/** What a parcel is worth today: its own price, or its unsold neighbours' if land around it has risen. */
export function parcelValue(state: GameState, p: Parcel): number {
  let sum = 0;
  let n = 0;
  for (const q of state.parcels) {
    if (q === p || q.owner !== -1) continue;
    if (Math.abs(q.px - p.px) <= 1 && Math.abs(q.py - p.py) <= 1) {
      sum += q.price;
      n++;
    }
  }
  // Neighbours show how far land around here has risen, capped so a weak parcel is not priced like a strong one.
  const near = n ? Math.min(sum / n, p.price * 1.5) : p.price;
  return Math.max(p.price, 0.5 * p.price + 0.5 * near);
}

export const isLandCompany = (firm: Firm | undefined): boolean => firm?.personality === 'land';

/** Parcels listed for sale by other firms, cheapest first. */
export function listings(state: GameState): Parcel[] {
  return state.parcels.filter((p) => p.listing && p.owner >= 0).sort((a, b) => a.listing!.price - b.listing!.price);
}

export function doBuyListing(state: GameState, firmId: number, parcelId: number): CmdResult {
  const buyer = state.firms[firmId];
  const p = state.parcels[parcelId];
  if (!buyer || !p) return fail('Unknown parcel.');
  if (!p.listing || p.owner < 0) return fail('That parcel is not listed for sale.');
  const seller = state.firms[p.owner];
  if (!seller || seller === buyer) return fail('You already own that parcel.');
  if (seller.embargo[firmId] || buyer.embargo[seller.id]) return fail(`${seller.name} will not sell to you while there is an embargo.`);
  const price = p.listing.price;
  if (buyer.cash < price) return fail(`${seller.name} wants $${fmtM(price)} and you have $${fmtM(Math.max(0, buyer.cash))}.`);
  buyer.cash -= price;
  buyer.ledger.land += price;
  seller.cash += price;
  seller.ledger.trading += price;
  p.owner = firmId;
  p.listing = null;
  state.flags[`landbuy:${p.id}`] = 0;
  state.flags[`landdev:${p.id}`] = 0;
  p.price = Math.max(p.price, round(price * 0.85));
  let moved = 0;
  for (const b of state.buildings)
    if (b.parcel === p.id) {
      b.firm = firmId;
      moved++;
    }
  touch(state);
  const extras = [moved ? `${moved} building${moved > 1 ? 's' : ''}` : '', p.queueMW > 0 ? `a +${p.queueMW} MW grid upgrade in the queue` : ''].filter(Boolean).join(' and ');
  logEvent(state, buyer.isPlayer ? 'good' : 'trade', `${buyer.name} bought parcel ${parcelName(p)} (${p.gridMW} MW) from ${seller.name} for $${fmtM(price)}${extras ? `, with ${extras}` : ''}.`, { firm: firmId, x: p.x0 + 3, y: p.y0 + 3, learn: 'powered-land' });
  return { ok: true, msg: `You bought parcel ${parcelName(p)} from ${seller.name} for $${fmtM(price)}${extras ? `, including ${extras}` : ''}.`, cost: price };
}

// ------------------------------------------------------------------ land company AI

function landScore(def: RivalDef, p: Parcel): number {
  const pr = def.landPrefs;
  // Grid allotment is what makes land valuable to energy and data center buyers.
  const s = (p.gridMW / 120) * (pr.grid ?? 2) + (p.river ? (pr.river ?? 0) : 0) + p.solar * (pr.solar ?? 0) + p.heat * (pr.heat ?? 0);
  return s / Math.sqrt(Math.max(1, p.price / 8e6));
}

function bestBuy(state: GameState, firm: Firm, def: RivalDef): Parcel | undefined {
  let best: Parcel | undefined;
  let score = -1;
  for (const p of state.parcels) {
    if (p.owner !== -1 || (p.auction && p.auction.highFirm === firm.id)) continue;
    const sc = landScore(def, p);
    if (sc > score) {
      score = sc;
      best = p;
    }
  }
  return best;
}

function spotFor(state: GameState, firm: Firm, type: string, p: Parcel): { x: number; y: number } | null {
  const def = bdef(type);
  for (let dy = 0; dy + def.h <= p.size; dy++)
    for (let dx = 0; dx + def.w <= p.size; dx++) if (canBuild(state, firm.id, type, p.x0 + dx, p.y0 + dy).ok) return { x: p.x0 + dx, y: p.y0 + dy };
  return null;
}

/** One planning round for a land company (speculator or powered-site developer). */
export function thinkLand(state: GameState, firm: Firm, def: RivalDef): void {
  const day = dayOf(state.tick);
  const mine = ownedParcels(state, firm.id);
  const developer = def.landStyle === 'developer';
  const maxHold = developer ? 4 : 6;
  const bidding = state.parcels.some((p) => p.auction?.highFirm === firm.id);

  // --- buy: the first claim is uncontested; after that, open auctions and contest good ones.
  if (mine.length < maxHold && !bidding) {
    const p = bestBuy(state, firm, def);
    if (p && !p.auction && firm.cash > minBid(p) * (developer ? 2.6 : 1.8)) doBid(state, firm.id, p.id, minBid(p));
  }
  for (const p of state.parcels) {
    if (!p.auction || p.auction.highFirm === firm.id || firm.allied[p.auction.highFirm]) continue;
    const bid = minBid(p);
    if (mine.length < maxHold && landScore(def, p) > 1.3 && bid <= p.price * (1 + 0.6 * def.aggression) && firm.cash > bid * 2 && chance(state.rng, 0.35 * def.aggression)) doBid(state, firm.id, p.id, bid);
  }

  // --- develop (developer): a substation, then a grid upgrade, before the parcel is listed.
  if (developer) {
    for (const p of mine) {
      if (p.listing) continue;
      const sub = state.buildings.find((b) => b.parcel === p.id && b.type === 'substation');
      if (!sub) {
        const at = spotFor(state, firm, 'substation', p);
        if (at && firm.cash > bdef('substation').capex * 2) doBuild(state, firm.id, 'substation', at.x, at.y);
        continue;
      }
      if (sub.state === BState.On && p.queueMW === 0 && !state.flags[`landdev:${p.id}`] && firm.cash > 100 * BAL.interconnectUsdPerMW * 2) {
        if (doInterconnect(state, firm.id, p.id, 100).ok) state.flags[`landdev:${p.id}`] = 1;
      }
    }
  }

  // --- list: speculators after holding a while; developers once the site is energized.
  for (const p of mine) {
    if (p.listing) continue;
    // Remember when the company got the parcel (stored as day + 1 so day 0 counts).
    if (!state.flags[`landbuy:${p.id}`]) state.flags[`landbuy:${p.id}`] = day + 1;
    const held = day + 1 - (state.flags[`landbuy:${p.id}`] ?? day + 1);
    const value = parcelValue(state, p);
    if (!developer) {
      if (held >= 40) p.listing = { price: round(value * 1.4), since: day, basis: p.price };
      continue;
    }
    const sub = state.buildings.find((b) => b.parcel === p.id && b.type === 'substation');
    // Listed once the substation runs and the grid upgrade is paid for; the buyer inherits any wait left in the queue.
    if (!sub || sub.state !== BState.On || !state.flags[`landdev:${p.id}`]) continue;
    const spent = sub.paid + 100 * BAL.interconnectUsdPerMW;
    p.listing = { price: round(value * 1.2 + spent * 1.35), since: day, basis: p.price + spent };
    logEvent(state, 'trade', `${firm.name} listed parcel ${parcelName(p)} as a shovel-ready site: ${p.gridMW + p.queueMW} MW${p.queueMW > 0 ? ` (${p.queueMW} MW still in the queue)` : ''}, substation built, for $${fmtM(p.listing.price)}. Buy it in the Land office.`, { firm: firm.id, x: p.x0 + 3, y: p.y0 + 3, learn: 'powered-land' });
  }

  // --- reprice: unsold listings come down slowly, never below cost.
  for (const p of mine) {
    const l = p.listing;
    if (!l || day - l.since < 60) continue;
    l.price = round(Math.max(l.basis * 1.05, l.price * 0.92));
    l.since = day;
  }
}

/** Energy rivals shop the listings when they need land: a listed site can beat an auction. */
export function aiConsiderListing(state: GameState, firm: Firm, score: (p: Parcel) => number): boolean {
  const ls = listings(state).filter((p) => p.owner !== firm.id && !firm.embargo[p.owner] && !state.firms[p.owner]?.embargo[firm.id]);
  if (!ls.length) return false;
  let best: Parcel | undefined;
  let v = 0;
  for (const p of ls) {
    const s = score(p) / Math.sqrt(Math.max(1, p.listing!.price / 8e6));
    if (s > v) {
      v = s;
      best = p;
    }
  }
  if (!best || firm.cash < best.listing!.price * 1.4 || v < 0.3 || !chance(state.rng, 0.6)) return false;
  return doBuyListing(state, firm.id, best.id).ok;
}
