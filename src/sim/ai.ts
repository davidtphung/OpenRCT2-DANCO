// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Rival firms. Each has a personality (fossil-heavy, nuclear-first,
// renewables-first, opportunist) that shapes which land it wants, which plants
// it builds, what it researches and how it deals. Rivals use the same commands
// and pay the same prices as the player, and all their choices come from the
// seeded RNG, so a given seed always plays out the same way.

import { bdef, BDEF, RIVAL, scenario as scenarioOf, TECH } from './data';
import { derived, loanLimit, type FirmDerived } from './derived';
import { canBuild, doBid, doBuild, doInterconnect, minBid, ownedParcels } from './build';
import { doCommunity } from './community';
import { doLoan, netWorth } from './economy';
import { doTrade } from './market';
import { TOKEN_PIPS } from './mapgen';
import { chance } from './rng';
import { BState, Tile, type Firm, type GameState, type Parcel, type RivalDef } from './types';
import { dayOf } from './weather';
import { aiConsiderListing, thinkLand } from './land';

const COOL_FACTOR: Record<string, number> = { air: 1, liquid: 0.6, gpu: 0.5 };

function parcelScore(def: RivalDef, p: Parcel): number {
  const pr = def.landPrefs;
  let s = (p.gridMW / 150) * (pr.grid ?? 1) + p.wind * (pr.wind ?? 0) + p.solar * (pr.solar ?? 0) + p.heat * 1.5 * (pr.heat ?? 0) + (p.river ? (pr.river ?? 0) : 0);
  if (p.yield === 'gas') s += pr.gas ?? 0;
  if (p.yield === 'coal') s += pr.coal ?? 0;
  if (p.yield === 'uranium') s += pr.uranium ?? 0;
  s += (TOKEN_PIPS[p.token] ?? 0) * 0.08 * (pr.token ?? 1);
  return s / Math.sqrt(Math.max(1, p.price / 8e6));
}

function bestOpenParcel(state: GameState, firm: Firm, def: RivalDef): Parcel | undefined {
  const mine = ownedParcels(state, firm.id);
  let best: Parcel | undefined;
  let bestScore = -1;
  for (const p of state.parcels) {
    if (p.owner !== -1) continue;
    if (p.auction && (p.auction.highFirm === firm.id || firm.allied[p.auction.highFirm])) continue;
    let score = parcelScore(def, p);
    if (mine.some((m) => Math.abs(m.px - p.px) + Math.abs(m.py - p.py) === 1)) score *= 1.3;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function findSpot(state: GameState, firm: Firm, type: string, only?: (p: Parcel) => boolean): { x: number; y: number } | undefined {
  const def = bdef(type);
  const fuel = def.gen?.fuel;
  const parcels = ownedParcels(state, firm.id).filter((p) => !only || only(p)).sort((a, b) => {
    const key = (p: Parcel) => (fuel === 'solar' ? p.solar : fuel === 'wind' ? p.wind : fuel === 'geothermal' ? p.heat : fuel === 'hydro' ? (p.river ? 1 : 0) : p.gridMW / 300);
    return key(b) - key(a);
  });
  for (const p of parcels) {
    for (let dy = 0; dy + def.h <= p.size; dy++) {
      for (let dx = 0; dx + def.w <= p.size; dx++) {
        const x = p.x0 + dx;
        const y = p.y0 + dy;
        const r = canBuild(state, firm.id, type, x, y);
        if (r.ok) return { x, y };
        // Affordability or tech problems will not change with position: stop early.
        if (r.breakdown && !r.ok) return undefined;
      }
    }
  }
  return undefined;
}

type TryResult = 'built' | 'no-space' | 'no';

function tryBuild(state: GameState, firm: Firm, type: string, only?: (p: Parcel) => boolean): TryResult {
  const def = BDEF[type];
  if (!def) return 'no';
  const scen = scenarioOf(state.cfg.scenarioId);
  if (scen.banned?.includes(type)) return 'no';
  if (def.requires?.tech && !firm.techs.includes(def.requires.tech) && !scen.allTech) return 'no';
  const rough = def.capex * 1.35;
  const reserve = 12e6;
  if (firm.cash - reserve < rough) {
    // Borrow prudently: rivals do not lever past 60% of their credit line (nuclear-first firms go to 85%).
    const limit = loanLimit(state, firm) * (firm.personality === 'nuclear' ? 0.85 : 0.6);
    const room = Math.max(0, limit - firm.loan);
    if (firm.cash - reserve + room < rough) return 'no';
    doLoan(state, firm.id, rough - (firm.cash - reserve));
  }
  const spot = findSpot(state, firm, type, only);
  if (!spot) return 'no-space';
  return doBuild(state, firm.id, type, spot.x, spot.y).ok ? 'built' : 'no';
}

interface Plans {
  genMW: number;
  loadMW: number;
  hallHeat: number;
  coolCap: number;
  halls: number;
  substations: Set<number>;
  freeTiles: number;
}

function plans(state: GameState, firm: Firm, d: FirmDerived): Plans {
  const pl: Plans = { genMW: 0, loadMW: 0, hallHeat: 0, coolCap: 0, halls: 0, substations: new Set<number>(), freeTiles: 0 };
  for (const b of d.all) {
    const def = bdef(b.type);
    if (def.gen) pl.genMW += def.gen.mw * (def.gen.dispatchable || def.gen.fuel === 'nuclear' || def.gen.fuel === 'geothermal' ? 0.9 : 0.3);
    if (def.hall) {
      pl.halls += 1;
      pl.loadMW += def.hall.itMW * 1.25;
      pl.hallHeat += def.hall.itMW * (COOL_FACTOR[def.hall.class] ?? 1);
    }
    if (def.cooling) pl.coolCap += def.cooling.mwt;
    if (def.mw) pl.loadMW += def.mw;
    if (def.substationMW) pl.substations.add(b.parcel);
  }
  const m = state.map;
  for (const p of ownedParcels(state, firm.id)) {
    for (let dy = 0; dy < p.size; dy++) {
      for (let dx = 0; dx < p.size; dx++) {
        const i = (p.y0 + dy) * m.w + p.x0 + dx;
        const t = m.tile[i] as number;
        if (!m.bld[i] && (t === Tile.Land || t === Tile.Trees || t === Tile.Rocks)) pl.freeTiles += 1;
      }
    }
  }
  return pl;
}

function buyLand(state: GameState, firm: Firm, def: RivalDef): void {
  const p = bestOpenParcel(state, firm, def);
  if (p && firm.cash > minBid(p) * 1.5) doBid(state, firm.id, p.id, minBid(p));
}

function think(state: GameState, firm: Firm, def: RivalDef): void {
  const d = derived(state)[firm.id]!;
  const mine = ownedParcels(state, firm.id);
  const scen = scenarioOf(state.cfg.scenarioId);

  // --- land
  if (mine.length === 0) {
    const p = bestOpenParcel(state, firm, def);
    if (p && !p.auction && firm.cash >= p.price) doBid(state, firm.id, p.id, p.price);
    return;
  }
  for (const p of state.parcels) {
    if (!p.auction || p.auction.highFirm === firm.id || firm.allied[p.auction.highFirm]) continue;
    const want = parcelScore(def, p) > 1.1;
    const bid = minBid(p);
    const ceiling = p.price * (1 + 0.7 * def.aggression);
    if (want && bid <= ceiling && firm.cash > bid * 1.6 && chance(state.rng, 0.45 * def.aggression)) doBid(state, firm.id, p.id, bid);
  }
  const pl = plans(state, firm, d);
  const bidding = state.parcels.some((p) => p.auction?.highFirm === firm.id);
  if ((pl.freeTiles < 16 || firm.ai!.wantParcel > 0) && mine.length < 7 && !bidding) {
    // A listed, ready site from a land company can beat waiting on an auction.
    if (!aiConsiderListing(state, firm, (p) => parcelScore(def, p) * Math.sqrt(Math.max(1, p.price / 8e6)))) buyLand(state, firm, def);
    firm.ai!.wantParcel = 0;
  }

  // --- research
  if (!firm.researching) {
    const next = def.techOrder.find((t) => !firm.techs.includes(t) && (TECH[t]?.requires ?? []).every((r) => firm.techs.includes(r)));
    if (next) firm.researching = next;
  }
  firm.rdBudgetDay = firm.cash > 6e6 ? Math.max(12000, Math.min(110000, (netWorth(state, firm) * def.rdShare) / 360)) : 0;

  // --- pricing and policy
  const cap = d.hallCap.air + d.hallCap.liquid + d.hallCap.gpu;
  const leased = firm.leasedMW.air + firm.leasedMW.liquid + firm.leasedMW.gpu;
  const leasedShare = cap > 0 ? leased / cap : 1;
  firm.leaseMult = cap > 0 && leasedShare < 0.6 ? 0.92 : 1.0;
  if (d.fx.ccs) firm.ccsOn = state.market.carbonPrice > 45;
  if (firm.opinion < 35 && firm.cash > 60e6) doCommunity(state, firm.id, 2e6);

  // --- sell stock the firm has no use for
  for (const [sym, qty] of Object.entries(firm.inv)) {
    if (qty <= 0) continue;
    const fuelFor = sym === 'gas' ? d.fuelMW.gas : sym === 'coal' ? d.fuelMW.coal : sym === 'uranium' ? d.fuelMW.nuclear : sym === 'carbon' ? d.fossilMW : 0;
    const building = sym === 'steel' || sym === 'copper' || sym === 'racks';
    if (!fuelFor && !building && qty * (state.market.prices[sym] ?? 0) > 150000) doTrade(state, firm.id, sym, -qty);
  }

  // --- one construction decision per think
  const note = (r: TryResult): boolean => {
    if (r === 'no-space') firm.ai!.wantParcel = 1;
    return r === 'built';
  };
  if (pl.substations.size === 0) {
    note(tryBuild(state, firm, 'substation'));
    return;
  }
  // A new parcel needs its own substation before its interconnection can be used.
  if (mine.length > pl.substations.size && pl.freeTiles > 30 && d.gridCap < pl.loadMW + 60) {
    if (tryBuild(state, firm, 'substation', (p) => !pl.substations.has(p.id)) === 'built') return;
  }
  // Grid capacity: ask for more when sites are being curtailed or shed.
  const firstParcel = mine[0]!;
  if ((firm.live.shedMW > 1 || firm.live.curtailedMW > 15) && firstParcel.queueMW === 0 && firm.cash > 20e6) doInterconnect(state, firm.id, firstParcel.id, 100);

  // Keep a cooling margin (and do not lean on water in a drought).
  if (pl.hallHeat * 1.25 > pl.coolCap || firm.live.coolShort > 0.02) {
    const water = d.waterRights > 4 && state.events.every((e) => e.id !== 'drought');
    const first = firm.techs.includes('geo-direct-use') ? 'cool_geo' : water ? 'cool_evap' : 'cool_dry';
    if (!note(tryBuild(state, firm, first)) && first !== 'cool_dry') note(tryBuild(state, firm, 'cool_dry'));
    return;
  }
  const hallType = firm.techs.includes('gpu-halls') && firm.cash > 260e6 ? 'hall_gpu' : firm.techs.includes('liquid-cooling') && firm.cash > 110e6 ? 'hall_liquid' : 'hall_air';
  if (pl.halls === 0) {
    if (note(tryBuild(state, firm, hallType))) firm.ai!.hallsBuilt += 1;
    return;
  }
  const deficit = pl.loadMW - pl.genMW;
  const exportRoom = d.gridCap * 0.8 - (pl.genMW - pl.loadMW);
  const buildPlant = (): boolean => {
    // Walk the personality's plant list, skipping what cannot be built here.
    for (let i = 0; i < def.plantOrder.length; i++) {
      const idx = (firm.ai!.plantIdx + i) % def.plantOrder.length;
      let type = def.plantOrder[idx]!;
      const fossil = type === 'coal' || type === 'gascc' || type === 'gaspeaker';
      // Responding to the shared footprint: when it is high, even fossil-minded firms think twice.
      if (fossil && state.footprint.value >= 66 && chance(state.rng, def.pactWillingness)) type = def.personality === 'nuclear' && firm.techs.includes('smr') ? 'smr' : 'solar';
      if (scen.banned?.includes(type)) continue;
      if (note(tryBuild(state, firm, type))) {
        firm.ai!.plantIdx = idx + 1;
        return true;
      }
    }
    return false;
  };
  if (deficit > 0 && exportRoom > 0) {
    if (buildPlant()) return;
  }
  if (leasedShare >= 0.7 && deficit <= 25) {
    if (note(tryBuild(state, firm, hallType))) {
      firm.ai!.hallsBuilt += 1;
      return;
    }
  }
  // Spare cash and spare interconnection: generation is a business in its own right.
  if (exportRoom > 30 && firm.cash > 60e6) buildPlant();
}

export function stepAiDaily(state: GameState): void {
  const day = dayOf(state.tick);
  const handicap = scenarioOf(state.cfg.scenarioId).rivalHandicap ?? 1;
  for (const firm of state.firms) {
    if (firm.isPlayer || !firm.alive || !firm.ai) continue;
    if (day < firm.ai.nextThinkDay) continue;
    const def = RIVAL[firm.defId];
    if (!def) continue;
    if (def.personality === 'land') thinkLand(state, firm, def);
    else think(state, firm, def);
    firm.ai.nextThinkDay = day + Math.round((3 + (firm.id % 3)) / handicap);
  }
  // Keep rival sites running: nothing is switched off or left broken by choice.
  for (const b of state.buildings) if (b.state === BState.Off && !state.firms[b.firm]?.isPlayer) b.state = BState.On;
}
