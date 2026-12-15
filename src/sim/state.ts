// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// New-game setup: generate the map, seat the firms, build the regional fleet,
// calibrate prices to the market baseline and initialise the shared footprint.

import { BAL, LAND_COMPANIES, PLAYER_COLOR, region as regionOf, RIVALS, RIVAL, scenario as scenarioOf, SEED_DATE, COMMODITIES, TECHS } from './data';
import { TOWN_START } from './town';
import { levelOf } from './level';
import { stepOverlaysDaily, initFootprint } from './community';
import { emptyLedger } from './economy';
import { buildFleet, calibrateGrid } from './grid';
import { logEvent } from './log';
import { startEvent } from './events';
import { EVENT } from './data';
import { generateMap } from './mapgen';
import { initMarket, refreshPrices } from './market';
import { makeRng, shuffle } from './rng';
import type { Firm, FirmLive, GameConfig, GameState, MarketBaseline, RegionDef } from './types';
import { computeVp } from './victory';
import { combineFx, fmtTemp, fmtTempDelta, seasonOf } from './weather';

export const STATE_VERSION = 1;

export function emptyLive(): FirmLive {
  return { loadMW: 0, genMW: 0, importMW: 0, exportMW: 0, shedMW: 0, curtailedMW: 0, gridCapMW: 0, itMW: 0, heatMW: 0, coolMW: 0, pue: 0, waterUse: 0, waterRights: 0, emissionsHour: 0, workers: 0, coolShort: 0 };
}

/**
 * What each kind of rival keeps in its warehouse at the start, so there is something to trade from
 * day one (worth roughly $6-12M each at base prices). The player starts with cash only.
 */
const RIVAL_STOCK: Record<string, Record<string, number>> = {
  fossil: { gas: 900000, coal: 30000, oil: 20000, steel: 3000, carbon: 40000 },
  nuclear: { uranium: 60000, steel: 3500, copper: 250, helium: 2000, water: 2000 },
  renewables: { silicon: 300000, aluminum: 900, rareEarths: 30000, copper: 300, carbon: 60000, batteries: 20 },
  opportunist: { copper: 400, lithium: 250, racks: 40, components: 50, steel: 2000, gpu: 400000 },
  // Land companies trade parcels, not commodities.
  land: {},
};

function makeFirm(id: number, n: number, opts: { defId: string; name: string; short: string; color: string; personality: string; isPlayer: boolean; cash: number; techs: string[] }): Firm {
  return {
    id,
    defId: opts.defId,
    name: opts.name,
    short: opts.short,
    color: opts.color,
    personality: opts.personality,
    isPlayer: opts.isPlayer,
    alive: true,
    cash: opts.cash,
    loan: 0,
    inv: opts.isPlayer ? {} : { ...(RIVAL_STOCK[opts.personality] ?? RIVAL_STOCK['opportunist']) },
    techs: [...opts.techs],
    researching: null,
    researchPts: 0,
    rdBudgetDay: opts.personality === 'land' ? 0 : 30000,
    ppaMW: 0,
    ppaPrice: 0,
    ppaUntilDay: 0,
    leaseMult: 1,
    ccsOn: false,
    opinion: 55,
    reputation: 60,
    relations: new Array<number>(n).fill(0),
    embargo: new Array<boolean>(n).fill(false),
    allied: new Array<boolean>(n).fill(false),
    pactUntilDay: 0,
    leasedMW: { air: 0, liquid: 0, gpu: 0 },
    ledger: emptyLedger(),
    history: [],
    stats: { plants: {}, emissionsT: 0, cleanInvest: 0, totalInvest: 0, servedMWh: 0, demandMWh: 0, itServed: 0, itDemand: 0, reliability: [], computeMWmonths: 0, goodsValueM: 0, peakImportMW: 0, slaBreaches: 0, blackoutHours: 0 },
    vp: { profit: 0, output: 0, reliability: 0, research: 0, clean: 0, bonus: 0, total: 0 },
    futures: [],
    contracts: [],
    communitySpend: 0,
    waste: 0,
    decomFund: 0,
    negCashDays: 0,
    dcTemp: 24,
    dcTripped: false,
    ups: 0,
    keep: opts.isPlayer ? {} : { ...(RIVAL_STOCK[opts.personality] ?? RIVAL_STOCK['opportunist']) },
    ai: opts.isPlayer ? null : { nextThinkDay: 0, plantIdx: 0, wantParcel: -1, hallsBuilt: 0 },
    live: emptyLive(),
  };
}

/** The frozen seed-data baseline (Fixed Scenario Mode, and the offline fallback). */
export function seedBaseline(reg: RegionDef, mode: 'real' | 'fixed' = 'fixed'): MarketBaseline {
  const commodities: Record<string, number> = {};
  const provenance: MarketBaseline['provenance'] = {};
  const src = mode === 'fixed' ? `Fixed scenario snapshot (seed data ${SEED_DATE})` : 'Seeded baseline (ILLUSTRATIVE)';
  for (const c of COMMODITIES) {
    if (c.derived) continue;
    commodities[c.symbol] = c.basePrice;
    provenance[c.symbol] = { source: src, asOf: SEED_DATE, badge: 'OFFLINE' };
  }
  provenance.wholesale = { source: src, asOf: SEED_DATE, badge: 'OFFLINE' };
  provenance.retailIndustrial = { source: src, asOf: SEED_DATE, badge: 'OFFLINE' };
  provenance.retailCommercial = { source: src, asOf: SEED_DATE, badge: 'OFFLINE' };
  return {
    mode,
    fetchedAt: SEED_DATE,
    wholesaleUsdMWh: reg.market.wholesaleUsdMWh,
    retailIndustrialCents: reg.market.retailIndustrialCents,
    retailCommercialCents: reg.market.retailCommercialCents,
    commodities,
    seasonal: {},
    provenance,
  };
}

export function newGame(cfg: GameConfig): GameState {
  const scen = scenarioOf(cfg.scenarioId);
  const reg = regionOf(cfg.regionId);
  const rng = makeRng(cfg.seed);
  const { map, parcels } = generateMap(reg, cfg.seed);

  const energyIds = Array.isArray(scen.rivals) ? scen.rivals : shuffle(rng, RIVALS.map((r) => r.id)).slice(0, scen.rivals);
  const landIds = cfg.landCompanies && scen.kind !== 'tutorial' && scen.kind !== 'teacher' ? LAND_COMPANIES.map((r) => r.id) : [];
  const rivalIds = [...energyIds, ...landIds];
  const n = 1 + rivalIds.length;
  const techs = scen.allTech ? TECHS.map((t) => t.id) : [];
  const lv = levelOf({ cfg });
  const startCash = (scen.startCash ?? BAL.startCash) * lv.startCash;
  const firms: Firm[] = [makeFirm(0, n, { defId: 'player', name: cfg.companyName || 'Your Company', short: 'YOU', color: PLAYER_COLOR, personality: 'player', isPlayer: true, cash: startCash, techs })];
  rivalIds.forEach((rid, i) => {
    const def = RIVAL[rid];
    if (!def) return;
    firms.push(makeFirm(i + 1, n, { defId: def.id, name: def.name, short: def.short, color: def.color, personality: def.personality, isPlayer: false, cash: Math.min(startCash / lv.startCash, BAL.startCash) * (scen.rivalHandicap ?? 1) * lv.rivalCash, techs }));
  });

  const { fleet, importCapMW } = buildFleet(reg);
  const state: GameState = {
    version: STATE_VERSION,
    cfg,
    rng,
    tick: 0,
    map,
    parcels,
    buildings: [],
    nextUid: 1,
    firms,
    grid: {
      fleet,
      importCapMW,
      priceScale: 1,
      deliveryAdder: 20,
      price: cfg.baseline.wholesaleUsdMWh,
      avgPrice: cfg.baseline.wholesaleUsdMWh,
      demandMW: 0,
      supplyMW: 0,
      reserve: 0.15,
      shedTownMW: 0,
      shedIndustryMW: 0,
      marginalFuel: 'gas',
      hDemand: [],
      hPrice: [],
      hShed: [],
      hFuel: [],
      relServed: 0,
      relDemand: 0,
      townOutageHours: 0,
      growth: 1,
      peakMW: 0,
      utilityAddedMW: 0,
    },
    footprint: { stock: 0, crit: 1, value: 0, criticalDays: 0, peak: 0, baselineHour: 1 },
    market: initMarket(cfg.baseline),
    events: [],
    log: [],
    offers: [],
    trucks: [],
    nextId: 1,
    weather: { cloud: 0.82, wind: 0.5, tempNoise: 0, hydro: 1 },
    pollution: new Uint8Array(map.w * map.h),
    landValue: new Uint8Array(map.w * map.h),
    undo: [],
    redo: [],
    outcome: { status: 'playing', winner: -1, reason: '', day: 0 },
    tutorialStep: 0,
    flags: { rev: 1 },
    town: { size: TOWN_START, milestone: 0, outageSeen: 0 },
  };
  calibrateGrid(state, cfg.baseline);
  initFootprint(state, scen.startFootprint);
  refreshPrices(state, combineFx(state));
  for (const sym of Object.keys(state.market.hist)) state.market.hist[sym] = [state.market.prices[sym] ?? 0];
  stepOverlaysDaily(state);
  computeVp(state);
  for (const live of cfg.baseline.liveEvents ?? []) {
    if (!EVENT[live.event]) continue;
    logEvent(state, 'event', `Live from the real world: ${live.source} reports "${live.label}" for this region right now, so the game starts with it in effect.`, { learn: EVENT[live.event]!.learn });
    startEvent(state, live.event);
  }
  const cond = cfg.baseline.conditions;
  if (cond?.tempC !== undefined && Number.isFinite(cond.tempC)) {
    // How unusual today is: the real temperature against this region's seasonal normal.
    const normal = reg.climate.meanC + reg.climate.seasonalAmpC * seasonOf(0);
    state.weather.tempNoise = Math.max(-15, Math.min(15, cond.tempC - normal));
    const d = state.weather.tempNoise;
    logEvent(state, 'event', `Live weather: the National Weather Service has ${reg.name} at ${fmtTemp(cond.tempC)} (${cond.tempLabel || 'now'}), ${fmtTempDelta(d)} ${d >= 0 ? 'warmer' : 'colder'} than normal for the season. Demand and plant output start from today's real weather.`, { learn: EVENT[d >= 0 ? 'heat-wave' : 'winter-storm']?.learn });
  }
  if (cond?.nuclearOutagePct !== undefined && Number.isFinite(cond.nuclearOutagePct)) {
    state.flags['liveNuclearOutagePct'] = Math.max(0, Math.min(60, cond.nuclearOutagePct));
    logEvent(state, 'event', `Live from EIA: ${cond.nuclearOutagePct.toFixed(1)}% of US nuclear capacity is offline today (refuelling and repairs). For the first month, nuclear units in this region are out by the same amount above the usual ~8%.`, { learn: 'merit-order' });
  }
  logEvent(state, 'info', `Welcome to ${reg.name}. Open the Land office, bid on a powered parcel, then connect it with a substation.`, { learn: 'powered-land' });
  return state;
}
