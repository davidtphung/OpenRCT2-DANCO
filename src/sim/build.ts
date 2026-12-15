// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Building rules: where things may be placed, what they cost (cash plus a bill
// of materials priced at today's commodity market), permitting, construction,
// demolition, private roads, and undo/redo. The player and the rival firms go
// through exactly the same functions.

import { spawnTruck, isRoadTile } from './agents';
import { levelOf } from './level';
import { BAL, bdef, region as regionOf, scenario as scenarioOf } from './data';
import { byUid, derived, touch } from './derived';
import { logEvent } from './log';
import { PARCEL_SIZE } from './mapgen';
import { chance } from './rng';
import { BState, Tile, type Building, type BuildingDef, type CmdResult, type Firm, type GameState, type Parcel, type UndoEntry } from './types';
import { combineFx, dayOf } from './weather';
import { permitPenalty } from './rivalry';

const fail = (msg: string): CmdResult => ({ ok: false, msg });

export function buildingAt(state: GameState, x: number, y: number): Building | undefined {
  if (x < 0 || y < 0 || x >= state.map.w || y >= state.map.h) return undefined;
  const uid = state.map.bld[y * state.map.w + x] as number;
  return uid ? byUid(state, uid) : undefined;
}

export function hasTech(state: GameState, firm: Firm, tech: string | undefined): boolean {
  if (!tech) return true;
  if (scenarioOf(state.cfg.scenarioId).allTech) return true;
  return firm.techs.includes(tech);
}

/** Odds that a geothermal project's wells find a usable resource on this parcel. */
export function drillOdds(state: GameState, firm: Firm, parcel: Parcel, def: BuildingDef): number {
  if (!def.drilling) return 1;
  const bonus = derived(state)[firm.id]?.fx.drillBonus ?? 0;
  return Math.max(0.05, Math.min(0.95, def.drilling.baseSuccess + def.drilling.perHeat * parcel.heat + bonus));
}

export interface CostBreakdown {
  cash: number;
  materials: number;
  fromStock: number;
  total: number;
  lines: { symbol: string; qty: number; cost: number; inStock: number }[];
}

/** What a building costs this firm today: cash capex plus materials at market prices (less the equipment tax break). */
export function buildCost(state: GameState, firm: Firm, def: BuildingDef, parcel?: Parcel): CostBreakdown {
  const d = derived(state)[firm.id];
  const reg = regionOf(state.cfg.regionId);
  let cash = def.capex;
  if (def.id === 'battery') cash *= d?.fx.batteryCapex ?? 1;
  if (def.requires?.heat && parcel && parcel.heat < def.requires.heat) cash *= 1.4;
  const lines: CostBreakdown['lines'] = [];
  let materials = 0;
  let fromStock = 0;
  for (const [symbol, qty] of Object.entries(def.bom)) {
    const have = Math.min(firm.inv[symbol] ?? 0, qty);
    const buy = qty - have;
    const price = state.market.prices[symbol] ?? 0;
    const cost = buy * price * 1.03 * (1 - reg.incentives.equipmentTaxBreak);
    materials += cost;
    fromStock += have * price;
    lines.push({ symbol, qty, cost, inStock: have });
  }
  return { cash, materials, fromStock, total: cash + materials, lines };
}

export function permitDaysFor(state: GameState, firm: Firm, def: BuildingDef): number {
  if (def.permitDays <= 0) return 0;
  const reg = regionOf(state.cfg.regionId);
  let days = def.permitDays * (reg.permitDays / 150) * (1.45 - (0.9 * firm.opinion) / 100);
  if (def.gen?.fuel === 'nuclear') {
    const trust = (derived(state)[firm.id]?.fx.nuclearTrust ?? 0) / 100;
    days *= Math.max(0.6, 1.6 - reg.nuclearClimate - trust);
  }
  days *= combineFx(state).permitMult * levelOf(state).permitDays * permitPenalty(state, firm.id);
  return Math.max(1, Math.round(days));
}

function adjacentToAccess(state: GameState, firmId: number, x: number, y: number, w: number, h: number, extra?: Set<number>): boolean {
  const m = state.map;
  const check = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false;
    const i = ty * m.w + tx;
    if (isRoadTile(m.tile[i] as number)) return true;
    if (extra?.has(i)) return true;
    const uid = m.bld[i] as number;
    if (uid) {
      const b = byUid(state, uid);
      return !!b && b.firm === firmId;
    }
    return false;
  };
  for (let dx = 0; dx < w; dx++) if (check(x + dx, y - 1) || check(x + dx, y + h)) return true;
  for (let dy = 0; dy < h; dy++) if (check(x - 1, y + dy) || check(x + w, y + dy)) return true;
  return false;
}

/** Validate a placement without changing anything. Returns the cost when it is allowed. */
export function canBuild(state: GameState, firmId: number, type: string, x: number, y: number): CmdResult & { parcel?: Parcel; breakdown?: CostBreakdown } {
  const firm = state.firms[firmId];
  if (!firm || !firm.alive) return fail('Unknown firm.');
  const def = bdef(type);
  const scen = scenarioOf(state.cfg.scenarioId);
  if (scen.banned?.includes(type)) return fail(`${def.name} is not allowed in this scenario.`);
  if (!hasTech(state, firm, def.requires?.tech)) return fail(`Research required before you can build a ${def.name}.`);
  const m = state.map;
  if (x < 0 || y < 0 || x + def.w > m.w || y + def.h > m.h) return fail('Outside the map.');
  const pid = m.parcel[y * m.w + x] as number;
  const parcel = pid >= 0 ? state.parcels[pid] : undefined;
  if (!parcel) return fail('Build inside a parcel, not on the public road.');
  if (parcel.owner !== firmId) return fail(parcel.owner === -2 ? 'That is the town.' : parcel.owner === -1 ? 'Buy this parcel first (Land office).' : 'That land belongs to a rival.');
  for (let dy = 0; dy < def.h; dy++) {
    for (let dx = 0; dx < def.w; dx++) {
      const i = (y + dy) * m.w + (x + dx);
      if (m.parcel[i] !== pid) return fail('The building must fit inside one parcel.');
      if (m.bld[i]) return fail('Something is already built there.');
      const t = m.tile[i] as number;
      if (t !== Tile.Land && t !== Tile.Trees && t !== Tile.Rocks) return fail(t === Tile.Water ? 'Cannot build on water.' : 'That tile is not buildable.');
    }
  }
  const req = def.requires;
  if (req?.river && !parcel.river) return fail(`${def.name} needs a river parcel.`);
  if (req?.heat !== undefined) {
    const egs = derived(state)[firmId]?.fx.egs || scen.allTech;
    const need = egs && req.heatWithEgs !== undefined ? req.heatWithEgs : req.heat;
    if (parcel.heat < need) {
      return fail(`Heat flow here is ${parcel.heat.toFixed(2)}; ${def.name} needs ${need.toFixed(2)}${!egs && req.heatWithEgs !== undefined ? ' (or research Enhanced geothermal systems)' : ''}.`);
    }
  }
  if (req?.yield && !(parcel.yield && req.yield.includes(parcel.yield))) return fail(`${def.name} needs a parcel with ${req.yield.join(', ')} underfoot.`);
  if (!adjacentToAccess(state, firmId, x, y, def.w, def.h)) return fail('Must touch a road or one of your buildings so trucks can reach it.');
  if (def.permitDays > 0 && firm.opinion < 15) return fail('The council has frozen your permits: public opinion of your firm is below 15. Win back trust first.');
  const breakdown = buildCost(state, firm, def, parcel);
  if (firm.cash < breakdown.total) return { ok: false, msg: `Not enough cash: needs $${fmtM(breakdown.total)}. Borrow in Finance or wait.`, cost: breakdown.total, parcel, breakdown };
  return { ok: true, msg: 'OK', cost: breakdown.total, parcel, breakdown };
}

function fmtM(v: number): string {
  return v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${Math.round(v / 1000)}k`;
}

function stamp(state: GameState, b: Building, uid: number): void {
  const def = bdef(b.type);
  for (let dy = 0; dy < def.h; dy++) {
    for (let dx = 0; dx < def.w; dx++) {
      const i = (b.y + dy) * state.map.w + (b.x + dx);
      state.map.bld[i] = uid;
      if (uid) state.map.tile[i] = Tile.Land;
    }
  }
}

export function doBuild(state: GameState, firmId: number, type: string, x: number, y: number): CmdResult {
  const check = canBuild(state, firmId, type, x, y);
  if (!check.ok || !check.breakdown || !check.parcel) return check;
  const firm = state.firms[firmId]!;
  const def = bdef(type);
  const cost = check.breakdown;
  for (const line of cost.lines) if (line.inStock > 0) firm.inv[line.symbol] = (firm.inv[line.symbol] ?? 0) - line.inStock;
  firm.cash -= cost.total;
  firm.ledger.capex += cost.cash;
  firm.ledger.materials += cost.materials;
  const paid = cost.total + cost.fromStock;
  firm.stats.totalInvest += paid;
  if (def.clean) firm.stats.cleanInvest += paid;
  if (def.gen) {
    const ps = (firm.stats.plants[def.gen.fuel] ??= { mwh: 0, fuelCost: 0, om: 0, capex: 0, emissions: 0, water: 0, tiles: 0, revenue: 0 });
    ps.capex += paid;
    ps.tiles += def.w * def.h;
  }
  const permit = permitDaysFor(state, firm, def);
  const b: Building = {
    uid: state.nextUid++,
    type,
    firm: firmId,
    x,
    y,
    parcel: check.parcel.id,
    state: permit > 0 ? BState.Permit : BState.Build,
    days: permit > 0 ? permit : def.buildDays,
    daysTotal: permit > 0 ? permit : def.buildDays,
    eff: 0,
    paid,
    builtDay: dayOf(state.tick),
  };
  state.buildings.push(b);
  stamp(state, b, b.uid);
  if (b.state === BState.Build) startConstruction(state, b);
  touch(state);
  if (firm.isPlayer) pushUndo(state, { kind: 'build', uid: b.uid, type, x, y, refund: cost.total });
  return { ok: true, msg: `${def.name} ${permit > 0 ? `submitted for permitting (${permit} days)` : 'under construction'}.`, cost: cost.total, uid: b.uid };
}

function startConstruction(state: GameState, b: Building): void {
  const def = bdef(b.type);
  const n = Math.max(1, Math.min(6, Math.round(def.capex / 25e6)));
  let sent = 0;
  for (let i = 0; i < n; i++) if (spawnTruck(state, b, 'materials')) sent++;
  b.trucks = sent;
}

function removeBuilding(state: GameState, b: Building): void {
  stamp(state, b, 0);
  const idx = state.buildings.indexOf(b);
  if (idx >= 0) state.buildings.splice(idx, 1);
  touch(state);
}

export function doDemolish(state: GameState, firmId: number, x: number, y: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return fail('Unknown firm.');
  const m = state.map;
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return fail('Outside the map.');
  const i = y * m.w + x;
  const b = buildingAt(state, x, y);
  if (!b) {
    if (m.tile[i] === Tile.PrivateRoad) {
      const p = state.parcels[m.parcel[i] as number];
      if (!p || p.owner !== firmId) return fail('That road is not yours.');
      m.tile[i] = Tile.Land;
      touch(state);
      if (firm.isPlayer) pushUndo(state, { kind: 'road', x, y, refund: -BAL.roadCost, tiles: [i] });
      return { ok: true, msg: 'Road removed.' };
    }
    return fail('Nothing to demolish there.');
  }
  if (b.firm !== firmId) return fail('That belongs to another firm.');
  const def = bdef(b.type);
  const early = b.state === BState.Permit || b.state === BState.Build;
  let refund = b.paid * (early ? 0.8 : BAL.demolishRefund);
  let note = '';
  if (def.nuclear && !early) {
    // Decommissioning: the fund built up while running pays first; any shortfall is a cash cost.
    const need = b.paid * def.nuclear.decomShare;
    const fromFund = Math.min(firm.decomFund, need);
    firm.decomFund -= fromFund;
    refund = -(need - fromFund);
    note = ` Decommissioning cost $${fmtM(need)} ($${fmtM(fromFund)} from the fund).`;
  }
  firm.cash += refund;
  firm.ledger.capex -= refund;
  const snap: Building = { ...b };
  removeBuilding(state, b);
  if (firm.isPlayer) pushUndo(state, { kind: 'demolish', uid: b.uid, type: b.type, x: b.x, y: b.y, refund, snap });
  return { ok: true, msg: `${def.name} demolished.${refund >= 0 ? ` Salvage $${fmtM(refund)}.` : ''}${note}` };
}

export function doRoad(state: GameState, firmId: number, tiles: number[]): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return fail('Unknown firm.');
  const m = state.map;
  const placed: number[] = [];
  const placedSet = new Set<number>();
  let lastMsg = '';
  for (const i of tiles) {
    if (i < 0 || i >= m.tile.length) continue;
    const x = i % m.w;
    const y = Math.floor(i / m.w);
    const p = state.parcels[m.parcel[i] as number];
    if (!p || p.owner !== firmId) {
      lastMsg = 'Roads can only be built on your own parcels.';
      continue;
    }
    const t = m.tile[i] as number;
    if (m.bld[i] || (t !== Tile.Land && t !== Tile.Trees && t !== Tile.Rocks)) continue;
    if (!adjacentToAccess(state, firmId, x, y, 1, 1, placedSet)) {
      lastMsg = 'Roads must connect to an existing road or building.';
      continue;
    }
    if (firm.cash < BAL.roadCost) {
      lastMsg = 'Not enough cash for more road.';
      break;
    }
    firm.cash -= BAL.roadCost;
    firm.ledger.capex += BAL.roadCost;
    m.tile[i] = Tile.PrivateRoad;
    placed.push(i);
    placedSet.add(i);
  }
  if (placed.length === 0) return fail(lastMsg || 'No road could be built there.');
  touch(state);
  if (firm.isPlayer) pushUndo(state, { kind: 'road', x: 0, y: 0, refund: placed.length * BAL.roadCost, tiles: placed });
  return { ok: true, msg: `Built ${placed.length} road tile${placed.length > 1 ? 's' : ''}.`, cost: placed.length * BAL.roadCost };
}

export function doToggle(state: GameState, firmId: number, uid: number): CmdResult {
  const b = state.buildings.find((x) => x.uid === uid);
  if (!b || b.firm !== firmId) return fail('Not your building.');
  if (b.state === BState.On) b.state = BState.Off;
  else if (b.state === BState.Off) b.state = BState.On;
  else return fail('It is not operating yet.');
  b.eff = 0;
  touch(state);
  return { ok: true, msg: `${bdef(b.type).name} switched ${b.state === BState.On ? 'on' : 'off'}.` };
}

// ------------------------------------------------------------------ undo / redo

function pushUndo(state: GameState, e: UndoEntry): void {
  state.undo.push(e);
  if (state.undo.length > 40) state.undo.shift();
}

export function doUndo(state: GameState, firmId: number): CmdResult {
  const firm = state.firms[firmId];
  const e = state.undo.pop();
  if (!firm || !e) return fail('Nothing to undo.');
  if (e.kind === 'build') {
    const b = state.buildings.find((x) => x.uid === e.uid);
    if (!b) return fail('That building no longer exists.');
    if (b.state !== BState.Permit && b.state !== BState.Build) {
      state.undo.push(e);
      return fail('It is already operating. Demolish it instead.');
    }
    firm.cash += e.refund;
    firm.ledger.capex -= e.refund;
    firm.stats.totalInvest -= b.paid;
    const def = bdef(b.type);
    if (def.clean) firm.stats.cleanInvest -= b.paid;
    if (def.gen && firm.stats.plants[def.gen.fuel]) {
      firm.stats.plants[def.gen.fuel]!.capex -= b.paid;
      firm.stats.plants[def.gen.fuel]!.tiles -= def.w * def.h;
    }
    removeBuilding(state, b);
    state.redo.push({ t: 'build', firm: firmId, type: e.type!, x: e.x, y: e.y });
    return { ok: true, msg: `Undid ${def.name}. Refunded $${fmtM(e.refund)}.` };
  }
  if (e.kind === 'road') {
    const tiles = e.tiles ?? [];
    if (e.refund >= 0) {
      for (const i of tiles) if (state.map.tile[i] === Tile.PrivateRoad) state.map.tile[i] = Tile.Land;
      touch(state);
      firm.cash += e.refund;
      firm.ledger.capex -= e.refund;
      state.redo.push({ t: 'road', firm: firmId, tiles });
      return { ok: true, msg: 'Undid road.' };
    }
    return doRoad(state, firmId, tiles).ok ? { ok: true, msg: 'Road restored.' } : fail('Could not restore the road.');
  }
  // demolish: put the building back if the land is still free
  const snap = e.snap;
  if (!snap) return fail('Nothing to undo.');
  const def = bdef(snap.type);
  for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) if (state.map.bld[(snap.y + dy) * state.map.w + snap.x + dx]) return fail('The site is no longer free.');
  firm.cash -= e.refund;
  firm.ledger.capex += e.refund;
  state.buildings.push({ ...snap });
  stamp(state, snap, snap.uid);
  touch(state);
  state.redo.push({ t: 'demolish', firm: firmId, x: snap.x, y: snap.y });
  return { ok: true, msg: `Restored ${def.name}.` };
}

// ------------------------------------------------------------------ construction progress

/** Site quality for quantum labs: quiet, low-EM surroundings keep qubits coherent. */
export function siteQuality(state: GameState, b: Building): number {
  const q = bdef(b.type).quantum;
  if (!q) return 1;
  const def = bdef(b.type);
  let quality = 1;
  for (const o of state.buildings) {
    if (o === b || o.state !== BState.On) continue;
    const od = bdef(o.type);
    const dx = Math.max(0, o.x - (b.x + def.w - 1), b.x - (o.x + od.w - 1));
    const dy = Math.max(0, o.y - (b.y + def.h - 1), b.y - (o.y + od.h - 1));
    const dist = Math.max(dx, dy);
    if ((od.nuisance ?? 0) >= 5 && dist <= q.quietRadius) quality -= 0.15;
    if (od.em && dist <= q.emRadius) quality -= 0.12;
  }
  const m = state.map;
  let nearPublicRoad = false;
  for (let dy = -1; dy <= def.h && !nearPublicRoad; dy++) {
    for (let dx = -1; dx <= def.w; dx++) {
      const tx = b.x + dx;
      const ty = b.y + dy;
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) continue;
      if (m.tile[ty * m.w + tx] === Tile.Road) {
        nearPublicRoad = true;
        break;
      }
    }
  }
  if (nearPublicRoad) quality -= 0.1;
  return Math.max(0.3, quality);
}

/** Advance permits, construction and repairs by one day. */
export function stepConstruction(state: GameState): void {
  const fx = combineFx(state);
  const reg = regionOf(state.cfg.regionId);
  let changed = false;
  for (const b of [...state.buildings]) {
    if (b.state === BState.On) {
      if (bdef(b.type).quantum) b.quality = siteQuality(state, b);
      continue;
    }
    if (b.state === BState.Off) continue;
    const firm = state.firms[b.firm]!;
    const def = bdef(b.type);
    if (b.state === BState.Permit) {
      b.days -= 1;
      if (b.days <= 0) {
        // Geothermal drilling risk: the first wells can miss the resource.
        if (def.drilling) {
          const parcel = state.parcels[b.parcel]!;
          if (!chance(state.rng, drillOdds(state, firm, parcel, def))) {
            const back = b.paid * (1 - def.drilling.lossShare);
            firm.cash += back;
            firm.ledger.capex -= back;
            logEvent(state, 'bad', `${firm.name}: the geothermal wells came up dry. ${Math.round(def.drilling.lossShare * 100)}% of the project cost is lost to drilling.`, { firm: b.firm, x: b.x, y: b.y, learn: 'drilling-risk' });
            removeBuilding(state, b);
            changed = true;
            continue;
          }
          if (firm.isPlayer) logEvent(state, 'good', 'The geothermal wells hit a productive reservoir. Construction begins.', { firm: b.firm, x: b.x, y: b.y, learn: 'drilling-risk' });
        }
        b.state = BState.Build;
        b.days = def.buildDays;
        b.daysTotal = def.buildDays;
        startConstruction(state, b);
        changed = true;
      }
    } else if (b.state === BState.Build) {
      if (b.days > 1 || (b.trucks ?? 0) === 0) b.days -= fx.buildSlow * levelOf(state).buildSpeed;
      if (b.days <= 0 && (b.trucks ?? 0) === 0) {
        b.state = BState.On;
        b.days = 0;
        b.builtDay = dayOf(state.tick);
        if (def.storage) b.soc = 0;
        if (def.quantum) {
          b.quality = siteQuality(state, b);
          b.cooldown = 0;
        }
        if (def.clean) {
          const credit = b.paid * (reg.incentives.cleanCapexCredit + fx.cleanCreditBonus);
          firm.cash += credit;
          firm.ledger.other += credit;
        }
        if (firm.isPlayer) {
          logEvent(state, 'good', `${def.name} is complete and operating.${def.clean ? ' Clean-energy investment credit received.' : ''}`, { firm: b.firm, x: b.x, y: b.y });
        }
        changed = true;
      }
    } else if (b.state === BState.Broken) {
      b.days -= 1;
      if (b.days <= 0) {
        b.state = BState.On;
        changed = true;
      }
    }
  }
  if (changed) touch(state);
  stepProtests(state);
}

/**
 * Protests: when the town has turned against a firm, residents blockade its most
 * controversial construction site (reactors, fossil plants, mines and heavy industry
 * first). Work stops until the blockade lifts. Community spending is the way out.
 */
function stepProtests(state: GameState): void {
  for (const firm of state.firms) {
    const lv = levelOf(state);
    if (!firm.alive || firm.opinion >= lv.protestBelow) continue;
    if (!chance(state.rng, 0.012 + (32 - firm.opinion) * 0.0015)) continue;
    let target: Building | undefined;
    let worst = 0;
    for (const b of state.buildings) {
      if (b.firm !== firm.id || (b.state !== BState.Permit && b.state !== BState.Build)) continue;
      const def = bdef(b.type);
      const heat = (def.pollution ?? 0) + (def.nuisance ?? 0) * 0.5 + (def.gen?.fuel === 'nuclear' ? 8 : 0) + 0.5;
      if (heat > worst) {
        worst = heat;
        target = b;
      }
    }
    if (!target) continue;
    const delay = Math.round((12 + (32 - firm.opinion) * 0.8) * lv.protestDelay);
    target.days += delay;
    target.daysTotal += delay;
    logEvent(
      state,
      firm.isPlayer ? 'bad' : 'info',
      `Protest: residents blockaded ${firm.name}'s ${bdef(target.type).name} site. Work stops for ${delay} days. Public opinion of the firm is ${firm.opinion.toFixed(0)}; funding community projects and cutting pollution near town wins it back.`,
      { firm: firm.id, x: target.x, y: target.y },
    );
  }
}

/** How exposed a parcel type is to a hazard, relative to average (1). Flood plains flood, forests burn. */
export function siteExposure(parcelType: string, eventId: string): number {
  if (eventId === 'flood' || eventId === 'hurricane') return parcelType === 'river' ? 2.2 : parcelType === 'plains' || parcelType === 'basin' ? 1 : 0.6;
  if (eventId === 'tornado') return parcelType === 'plains' ? 1.7 : parcelType === 'basin' || parcelType === 'flats' ? 1.2 : 0.7;
  if (eventId === 'hailstorm') return parcelType === 'plains' || parcelType === 'mesa' ? 1.2 : 1;
  if (eventId === 'wildfire') return parcelType === 'forest' ? 2.4 : parcelType === 'ridge' || parcelType === 'mesa' || parcelType === 'seam' ? 1.3 : parcelType === 'flats' || parcelType === 'playa' || parcelType === 'river' ? 0.4 : 1;
  return 1;
}

export function siteHazards(parcelType: string): string[] {
  const out: string[] = [];
  if (siteExposure(parcelType, 'flood') > 1.5) out.push('flood-prone');
  if (siteExposure(parcelType, 'wildfire') > 1.5) out.push('wildfire-prone');
  return out;
}

// ------------------------------------------------------------------ land

export function minBid(parcel: Parcel): number {
  return parcel.auction ? Math.ceil((parcel.auction.highBid * 1.05) / 10000) * 10000 : parcel.price;
}

export function ownedParcels(state: GameState, firmId: number): Parcel[] {
  return state.parcels.filter((p) => p.owner === firmId);
}

function grantParcel(state: GameState, parcel: Parcel, firmId: number, paid: number): void {
  const firm = state.firms[firmId]!;
  parcel.owner = firmId;
  parcel.auction = null;
  firm.ledger.land += paid;
  // Land gets dearer as it sells: everything a little, the neighbours more.
  for (const p of state.parcels) {
    if (p.owner !== -1) continue;
    const near = Math.abs(p.px - parcel.px) <= 1 && Math.abs(p.py - parcel.py) <= 1;
    p.price = Math.round((p.price * (near ? 1.06 : 1.015)) / 10000) * 10000;
  }
  parcel.price = Math.max(parcel.price, paid);
  touch(state);
  logEvent(state, firm.isPlayer ? 'good' : 'info', `${firm.name} acquired parcel ${parcelName(parcel)} for $${fmtM(paid)}.`, { firm: firmId, x: parcel.x0 + 3, y: parcel.y0 + 3 });
}

export function parcelName(p: Parcel): string {
  return `${String.fromCharCode(65 + p.px)}${p.py + 1}`;
}

export function doBid(state: GameState, firmId: number, parcelId: number, amount: number): CmdResult {
  const firm = state.firms[firmId];
  const parcel = state.parcels[parcelId];
  if (!firm || !parcel) return fail('Unknown parcel.');
  if (parcel.owner !== -1) return fail('That parcel is not for sale.');
  const min = minBid(parcel);
  if (amount < min) return fail(`The minimum bid is $${fmtM(min)}.`);
  if (firm.cash < amount) return fail(`Not enough cash to bid $${fmtM(amount)}.`);
  const day = dayOf(state.tick);
  const first = ownedParcels(state, firmId).length === 0 && !parcel.auction;
  if (first) {
    // Homestead rule: a firm's first claim is not contested.
    firm.cash -= amount;
    grantParcel(state, parcel, firmId, amount);
    return { ok: true, msg: `You bought parcel ${parcelName(parcel)}.`, cost: amount };
  }
  if (parcel.auction) {
    if (parcel.auction.highFirm === firmId) return fail('You already hold the high bid.');
    const prev = state.firms[parcel.auction.highFirm];
    if (prev) prev.cash += parcel.auction.highBid;
    if (prev?.isPlayer) logEvent(state, 'warn', `${firm.name} outbid you on parcel ${parcelName(parcel)} ($${fmtM(amount)}). Your bid was refunded.`, { firm: firmId, x: parcel.x0 + 3, y: parcel.y0 + 3 });
    parcel.auction.highFirm = firmId;
    parcel.auction.highBid = amount;
    parcel.auction.bids += 1;
    if (parcel.auction.endsDay - day < 1) parcel.auction.endsDay = day + 1;
  } else {
    parcel.auction = { endsDay: day + 3, highFirm: firmId, highBid: amount, bids: 1 };
    if (!firm.isPlayer) logEvent(state, 'info', `${firm.name} opened bidding on parcel ${parcelName(parcel)} at $${fmtM(amount)}.`, { firm: firmId, x: parcel.x0 + 3, y: parcel.y0 + 3 });
  }
  firm.cash -= amount;
  return { ok: true, msg: `Bid placed on ${parcelName(parcel)}. The auction closes in ${parcel.auction.endsDay - day} day(s).`, cost: amount };
}

export function resolveAuctions(state: GameState): void {
  const day = dayOf(state.tick);
  for (const p of state.parcels) {
    if (p.auction && p.auction.endsDay <= day) grantParcel(state, p, p.auction.highFirm, p.auction.highBid);
    if (p.queueMW > 0 && p.queueReadyDay <= day) {
      p.gridMW += p.queueMW;
      const firm = state.firms[p.owner];
      logEvent(state, 'good', `Interconnection upgrade energised on parcel ${parcelName(p)}: +${p.queueMW} MW.`, { firm: p.owner, x: p.x0 + 3, y: p.y0 + 3, learn: 'interconnection-queue' });
      p.queueMW = 0;
      if (firm) touch(state);
    }
  }
}

export function doSellParcel(state: GameState, firmId: number, parcelId: number): CmdResult {
  const firm = state.firms[firmId];
  const parcel = state.parcels[parcelId];
  if (!firm || !parcel || parcel.owner !== firmId) return fail('Not your parcel.');
  if (state.buildings.some((b) => b.parcel === parcelId)) return fail('Clear the parcel before selling it.');
  const m = state.map;
  for (let dy = 0; dy < PARCEL_SIZE; dy++) for (let dx = 0; dx < PARCEL_SIZE; dx++) {
    const i = (parcel.y0 + dy) * m.w + parcel.x0 + dx;
    if (m.tile[i] === Tile.PrivateRoad) m.tile[i] = Tile.Land;
  }
  const proceeds = Math.round(parcel.price * 0.85);
  firm.cash += proceeds;
  firm.ledger.land -= proceeds;
  parcel.owner = -1;
  touch(state);
  return { ok: true, msg: `Sold parcel ${parcelName(parcel)} for $${fmtM(proceeds)}.` };
}

export function interconnectQuote(state: GameState, firm: Firm, mw: number): { cost: number; days: number } {
  const reg = regionOf(state.cfg.regionId);
  const mult = derived(state)[firm.id]?.fx.queueMult ?? 1;
  return { cost: mw * BAL.interconnectUsdPerMW, days: Math.round(reg.queueMonths * 30 * 0.35 * mult) };
}

export function doInterconnect(state: GameState, firmId: number, parcelId: number, mw: number): CmdResult {
  const firm = state.firms[firmId];
  const parcel = state.parcels[parcelId];
  if (!firm || !parcel || parcel.owner !== firmId) return fail('Not your parcel.');
  if (parcel.queueMW > 0) return fail('An upgrade is already in the interconnection queue for this parcel.');
  if (mw <= 0 || mw > 500) return fail('Request between 1 and 500 MW.');
  const q = interconnectQuote(state, firm, mw);
  if (firm.cash < q.cost) return fail(`Not enough cash: the study and upgrade deposit is $${fmtM(q.cost)}.`);
  firm.cash -= q.cost;
  firm.ledger.capex += q.cost;
  parcel.queueMW = mw;
  parcel.queueReadyDay = dayOf(state.tick) + q.days;
  return { ok: true, msg: `Interconnection request filed: +${mw} MW in about ${q.days} days.`, cost: q.cost };
}

/** Pay crews overtime to finish a damaged building's repairs today: about 1.5% of its price per day saved. */
export function doRush(state: GameState, firmId: number, uid: number): CmdResult {
  const firm = state.firms[firmId];
  const b = state.buildings.find((x) => x.uid === uid);
  if (!firm || !b || b.firm !== firmId) return fail('That is not your building.');
  if (b.state !== BState.Broken) return fail('Nothing to repair.');
  const cost = Math.round(Math.max(250_000, bdef(b.type).capex * 0.015 * Math.ceil(b.days)) / 10_000) * 10_000;
  if (firm.cash < cost) return fail(`Rushing the repairs costs $${(cost / 1e6).toFixed(2)}M; you do not have the cash.`);
  firm.cash -= cost;
  firm.ledger.capex += cost;
  b.state = BState.On;
  b.days = 0;
  touch(state);
  return { ok: true, msg: `${bdef(b.type).name} repaired and back online ($${(cost / 1e6).toFixed(2)}M).` };
}
