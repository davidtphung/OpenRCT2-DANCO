// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Per-firm aggregates that are a pure function of the saved state (which
// buildings are running, which techs are researched, which parcels are owned).
// They are cached and rebuilt only when `touch(state)` bumps the revision, so
// the hourly tick stays cheap with 1000+ buildings.

import { BAL, bdef, TECH } from './data';
import { BState, type Building, type Firm, type GameState, type HallClass } from './types';

export interface TechFx {
  solarMult: number;
  windMult: number;
  queueMult: number;
  gridMult: number;
  batteryEff: number;
  batteryCapex: number;
  batteryHours: number;
  drillBonus: number;
  egs: boolean;
  nuclearAvail: number;
  nuclearTrust: number;
  uraniumMult: number;
  wasteMult: number;
  ccs: boolean;
  siteEmissionsMult: number;
  freeCooling: number;
  mineWorkers: number;
  mineOutput: number;
  inputMult: number;
  spreadMult: number;
  futures: boolean;
  demandResponse: boolean;
  unlocked: Set<string>;
}

export interface FirmDerived {
  fx: TechFx;
  gens: Building[];
  storages: Building[];
  halls: Building[];
  coolers: Building[];
  procs: Building[];
  labs: Building[];
  misc: Building[];
  all: Building[];
  gridCap: number;
  waterRights: number;
  /** Fresh water from running desalination plants, acre-feet a day (before any town deal). */
  desalAF: number;
  workers: number;
  opexDay: number;
  rdLabs: number;
  parks: number;
  /** Opinion points from running civic buildings (not parks), town growth they add, and side benefits. */
  civic: number;
  civicGrowth: number;
  fireCut: number;
  pollutionCut: number;
  services: string[];
  wasteCap: number;
  heliumSaving: number;
  hallCap: Record<HallClass, number>;
  /** Operating nameplate MW by fuel. */
  fuelMW: Record<string, number>;
  cleanMW: number;
  fossilMW: number;
  storageMW: number;
  parcels: number[];
  tiles: number;
  bookValue: number;
  hasNuclear: boolean;
}

export function techFx(firm: Firm): TechFx {
  const fx: TechFx = {
    solarMult: 1,
    windMult: 1,
    queueMult: 1,
    gridMult: 1,
    batteryEff: 0,
    batteryCapex: 1,
    batteryHours: 1,
    drillBonus: 0,
    egs: false,
    nuclearAvail: 0,
    nuclearTrust: 0,
    uraniumMult: 1,
    wasteMult: 1,
    ccs: false,
    siteEmissionsMult: 1,
    freeCooling: 0,
    mineWorkers: 1,
    mineOutput: 1,
    inputMult: 1,
    spreadMult: 1,
    futures: false,
    demandResponse: false,
    unlocked: new Set<string>(),
  };
  for (const id of firm.techs) {
    const t = TECH[id];
    if (!t) continue;
    const e = t.fx;
    const num = (k: string) => (typeof e[k] === 'number' ? (e[k] as number) : undefined);
    fx.solarMult *= num('solarMult') ?? 1;
    fx.windMult *= num('windMult') ?? 1;
    fx.queueMult *= num('queueMult') ?? 1;
    fx.gridMult *= num('gridMult') ?? 1;
    fx.batteryEff = Math.max(fx.batteryEff, num('batteryEff') ?? 0);
    fx.batteryCapex *= num('batteryCapex') ?? 1;
    fx.batteryHours *= num('batteryHours') ?? 1;
    fx.drillBonus += num('drillBonus') ?? 0;
    fx.egs = fx.egs || !!num('egs');
    fx.nuclearAvail += num('nuclearAvail') ?? 0;
    fx.nuclearTrust += num('nuclearTrust') ?? 0;
    fx.uraniumMult *= num('uraniumMult') ?? 1;
    fx.wasteMult *= num('wasteMult') ?? 1;
    fx.ccs = fx.ccs || !!num('ccs');
    fx.siteEmissionsMult *= num('siteEmissionsMult') ?? 1;
    fx.freeCooling = Math.max(fx.freeCooling, num('freeCooling') ?? 0);
    fx.mineWorkers *= num('mineWorkers') ?? 1;
    fx.mineOutput *= num('mineOutput') ?? 1;
    fx.inputMult *= num('inputMult') ?? 1;
    fx.spreadMult *= num('spreadMult') ?? 1;
    fx.futures = fx.futures || !!num('futures');
    fx.demandResponse = fx.demandResponse || !!num('demandResponse');
    if (typeof e.unlock === 'string') fx.unlocked.add(e.unlock);
    if (id === 'cryogenics') fx.unlocked.add('heliumrecovery');
  }
  return fx;
}

const cache = new WeakMap<GameState, { rev: number; d: FirmDerived[] }>();

/** Mark the derived cache stale. Call after any change to buildings, parcels or techs. */
export function touch(state: GameState): void {
  state.flags.rev = (state.flags.rev ?? 0) + 1;
}

export function derived(state: GameState): FirmDerived[] {
  const rev = state.flags.rev ?? 0;
  const hit = cache.get(state);
  if (hit && hit.rev === rev) return hit.d;
  const d = build(state);
  cache.set(state, { rev, d });
  return d;
}

function build(state: GameState): FirmDerived[] {
  const out: FirmDerived[] = state.firms.map((firm) => ({
    fx: techFx(firm),
    gens: [],
    storages: [],
    halls: [],
    coolers: [],
    procs: [],
    labs: [],
    misc: [],
    all: [],
    gridCap: 0,
    waterRights: 0,
    desalAF: 0,
    workers: 0,
    opexDay: 0,
    rdLabs: 0,
    parks: 0,
    civic: 0,
    civicGrowth: 0,
    fireCut: 0,
    pollutionCut: 0,
    services: [],
    wasteCap: 0,
    heliumSaving: 0,
    hallCap: { air: 0, liquid: 0, gpu: 0 },
    fuelMW: {},
    cleanMW: 0,
    fossilMW: 0,
    storageMW: 0,
    parcels: [],
    tiles: 0,
    bookValue: 0,
    hasNuclear: false,
  }));
  const substationByParcel = new Map<number, number>();
  for (const b of state.buildings) {
    const d = out[b.firm];
    if (!d) continue;
    const def = bdef(b.type);
    d.all.push(b);
    d.tiles += def.w * def.h;
    // Straight-line book value over a 25-year life.
    const ageYears = Math.max(0, (state.tick / 24 - b.builtDay) / 360);
    d.bookValue += b.paid * Math.max(0.2, 1 - ageYears / 25);
    if (def.gen?.fuel === 'nuclear') d.hasNuclear = true;
    if (b.state !== BState.On) continue;
    const isMine = def.cat === 'mining';
    d.workers += def.workers * (isMine ? d.fx.mineWorkers : 1);
    d.opexDay += def.opexDay;
    if (def.gen) {
      d.gens.push(b);
      d.fuelMW[def.gen.fuel] = (d.fuelMW[def.gen.fuel] ?? 0) + def.gen.mw;
      if (def.clean) d.cleanMW += def.gen.mw;
      else d.fossilMW += def.gen.mw;
      if (def.nuclear) d.wasteCap += def.nuclear.poolCapacity;
    } else if (def.storage) {
      d.storages.push(b);
      d.storageMW += def.storage.mw;
    } else if (def.hall) {
      d.halls.push(b);
      d.hallCap[def.hall.class] += def.hall.itMW;
    } else if (def.cooling) d.coolers.push(b);
    else if (def.quantum) d.labs.push(b);
    else if (def.process) d.procs.push(b);
    else d.misc.push(b);
    if (def.substationMW) substationByParcel.set(b.parcel, (substationByParcel.get(b.parcel) ?? 0) + def.substationMW);
    if (def.researchBonus) d.rdLabs += 1;
    if (def.opinion && !def.service) d.parks += 1;
    if (def.service) {
      d.civic += def.opinion ?? 0;
      d.civicGrowth += def.growth ?? 0;
      d.fireCut = Math.min(0.45, d.fireCut + (def.damageCut ?? 0));
      d.pollutionCut = Math.min(0.4, d.pollutionCut + (def.pollutionCut ?? 0));
      if (!d.services.includes(def.service)) d.services.push(def.service);
    }
    if (def.wasteCapacity) d.wasteCap += def.wasteCapacity;
    if (def.heliumSaving) d.heliumSaving = Math.max(d.heliumSaving, def.heliumSaving);
    if (def.desal) d.desalAF += def.desal;
  }
  for (const p of state.parcels) {
    if (p.owner < 0) continue;
    const d = out[p.owner];
    if (!d) continue;
    d.parcels.push(p.id);
    d.waterRights += p.waterAF;
    d.gridCap += Math.min(p.gridMW * d.fx.gridMult, substationByParcel.get(p.id) ?? 0);
  }
  // Desalinated water covers the firm's own sites; water promised to the town is set aside first.
  for (const d of out) {
    const deal = state.flags[`water:${out.indexOf(d)}:qty`] ?? 0;
    d.waterRights += Math.max(0, d.desalAF - deal);
  }
  return out;
}

const uidCache = new WeakMap<GameState, { rev: number; n: number; map: Map<number, Building> }>();

/** Fast uid -> building lookup (rebuilt when buildings change). */
export function byUid(state: GameState, uid: number): Building | undefined {
  const rev = state.flags.rev ?? 0;
  let hit = uidCache.get(state);
  if (!hit || hit.rev !== rev || hit.n !== state.buildings.length) {
    const map = new Map<number, Building>();
    for (const b of state.buildings) map.set(b.uid, b);
    hit = { rev, n: state.buildings.length, map };
    uidCache.set(state, hit);
  }
  return hit.map.get(uid);
}

/** Loan ceiling grows with the firm's asset base. */
export function loanLimit(state: GameState, firm: Firm): number {
  const d = derived(state)[firm.id];
  const assets = (d?.bookValue ?? 0) + landValueOf(state, firm.id);
  return Math.round(BAL.loanLimitBase + BAL.loanLimitPerNetWorth * assets);
}

export function landValueOf(state: GameState, firmId: number): number {
  let v = 0;
  for (const p of state.parcels) if (p.owner === firmId) v += p.price;
  return v;
}
