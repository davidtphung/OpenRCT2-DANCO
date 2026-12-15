// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The regional power grid. Every game hour all generators (the region's
// existing fleet plus every firm's plants) offer their available output at
// marginal cost, the cheapest offers are dispatched until demand is met, and
// the last offer needed sets the price for everyone (merit order). Storage
// charges when power is cheap and discharges when it is dear. If supply falls
// short, industry is curtailed first and then the town is blacked out.
//
// This is a single-zone teaching model: no network constraints, unit
// commitment, ramp limits or ancillary services (see codex: merit-order, lmp).

import { BAL, bdef, region as regionOf } from './data';
import { townDemandFactor } from './town';
import { derived, type FirmDerived } from './derived';
import { logEvent } from './log';
import {
  FUELS,
  HIST_HOURS,
  type Building,
  type Firm,
  type FleetUnit,
  type Fuel,
  type GameState,
  type LoadClass,
  type MarketBaseline,
  type RegionDef,
} from './types';
import { combineFx, dayOf, hourOf, hydroFactor, outdoorTemp, solarFactor, townLoadFactor, windFactor, type Fx } from './weather';

/** Load classes in the order they are served. Shedding starts from the end. */
export const CLASS_ORDER: LoadClass[] = ['critical', 'cooling', 'support', 'process', 'bulk'];
export const classIndex = (c: LoadClass | undefined): number => Math.max(0, CLASS_ORDER.indexOf(c ?? 'support'));

export interface Env {
  tick: number;
  hour: number;
  day: number;
  region: RegionDef;
  tempC: number;
  fx: Fx;
}

/** Per-firm scratch data for one tick, shared between industry.ts and grid.ts. */
export interface FirmTick {
  /** MW requested by load class (index = CLASS_ORDER). */
  req: number[];
  /** Fraction served by load class. */
  served: number[];
  itMW: number;
  heatMW: number;
  coolCapMW: number;
  coolPowerMW: number;
  waterUse: number;
  waterFrac: number;
  /** The firm's own GPUs this hour (revenue before availability, fixed running cost, busy MW). */
  gpuRev: number;
  gpuOpex: number;
  gpuBusyMW: number;
}

export function newFirmTick(): FirmTick {
  return { req: [0, 0, 0, 0, 0], served: [1, 1, 1, 1, 1], itMW: 0, heatMW: 0, coolCapMW: 0, coolPowerMW: 0, waterUse: 0, waterFrac: 1, gpuRev: 0, gpuOpex: 0, gpuBusyMW: 0 };
}

export function makeEnv(state: GameState): Env {
  const region = regionOf(state.cfg.regionId);
  const fx = combineFx(state);
  return {
    tick: state.tick,
    hour: hourOf(state.tick),
    day: dayOf(state.tick),
    region,
    tempC: outdoorTemp(region, state.tick, state.weather.tempNoise, fx.tempOffset),
    fx,
  };
}

// ------------------------------------------------------------------ fleet

const FLEET_CF: Record<string, number> = { nuclear: 0.92, coal: 0.55, gas: 0.5, solar: 0.22, wind: 0.34, hydro: 0.45, geothermal: 0.85, other: 0.6 };

/** Build the region's existing generation fleet from its (illustrative) grid mix. */
export function buildFleet(region: RegionDef): { fleet: FleetUnit[]; importCapMW: number } {
  const peak = region.townPeakMW;
  const avg = peak * 0.62;
  const cap = (fuel: string) => ((region.gridMix[fuel] ?? 0) * avg) / (FLEET_CF[fuel] ?? 0.5);
  const fleet: FleetUnit[] = [];
  const add = (fuel: Fuel, mw: number, fuelPerMWh: number, vom: number, ef: number, label: string) => {
    if (mw > 0.5) fleet.push({ fuel, mw: Math.round(mw), fuelPerMWh, vom, ef, label });
  };
  add('nuclear', cap('nuclear'), 0.06, 2.5, 0, 'Existing nuclear');
  add('geothermal', cap('geothermal'), 0, 2, 0.03, 'Existing geothermal');
  add('hydro', cap('hydro') , 0, 1, 0, 'Existing hydro');
  add('wind', cap('wind'), 0, 0, 0, 'Existing wind');
  add('solar', cap('solar'), 0, 0, 0, 'Existing solar');
  add('coal', cap('coal'), 0.52, 5, 1.0, 'Existing coal');
  add('other', cap('other'), 0, 22, 0.15, 'Other (biomass, oil)');
  const gasCC = cap('gas');
  add('gas', gasCC * 0.6, 6.9, 3, 0.37, 'Efficient gas (combined cycle)');
  add('gas', gasCC * 0.4, 7.7, 3.5, 0.41, 'Older gas (combined cycle)');
  const importCapMW = Math.round(peak * (region.iso === 'ERCOT' ? 0.03 : 0.12));
  // Peakers fill the gap so the fleet can meet peak demand with a ~13% margin.
  const firm =
    cap('nuclear') * 0.93 + cap('coal') * 0.85 + gasCC * 0.9 + cap('hydro') * 0.45 + cap('geothermal') * 0.9 + cap('other') * 0.8 + cap('wind') * 0.12 + cap('solar') * 0.1;
  const peakers = Math.max(peak * 0.08, peak * 1.13 - importCapMW - firm);
  add('gas', peakers, 10.5, 6, 0.58, 'Gas peakers');
  return { fleet, importCapMW };
}

function fuelSymbol(fuel: Fuel): string | null {
  return fuel === 'gas' ? 'gas' : fuel === 'coal' ? 'coal' : fuel === 'nuclear' ? 'uranium' : null;
}

function fuelPrice(state: GameState, fuel: Fuel): number {
  const sym = fuelSymbol(fuel);
  return sym ? (state.market.prices[sym] ?? 0) : 0;
}

// ------------------------------------------------------------------ offers

interface Offer {
  mw: number;
  mc: number;
  fuel: Fuel;
  firm: number;
  b: Building | null;
  ef: number;
  fuelPerMWh: number;
  vom: number;
  waterPerMWh: number;
  used: number;
}

function baselineOffers(state: GameState, env: Env, weather: { cloud: number; wind: number; hydro: number }): Offer[] {
  const out: Offer[] = [];
  const res = env.region.resource;
  const carbon = state.market.carbonPrice;
  for (const u of state.grid.fleet) {
    let avail = u.mw;
    if (u.fuel === 'solar') avail *= solarFactor(res.solar, env.tick, weather.cloud) * env.fx.solarMult;
    else if (u.fuel === 'wind') avail *= windFactor(res.wind, env.tick, weather.wind) * env.fx.windMult;
    else if (u.fuel === 'hydro') avail *= hydroFactor(env.tick, weather.hydro, env.fx.hydroMult) * 0.9;
    else if (u.fuel === 'nuclear' || u.fuel === 'geothermal') avail *= 0.93;
    else avail *= 0.92 * (1 - env.fx.thermalDerate);
    avail *= 1 - (env.fx.fleetOutage[u.fuel] ?? 0);
    if (u.fuel === 'coal') avail *= env.fx.fossilCap;
    if (avail <= 0.01) continue;
    const mc = u.fuelPerMWh * fuelPrice(state, u.fuel) + u.vom + u.ef * carbon;
    out.push({ mw: avail, mc, fuel: u.fuel, firm: -1, b: null, ef: u.ef, fuelPerMWh: u.fuelPerMWh, vom: u.vom, waterPerMWh: 0, used: 0 });
  }
  const gasMc = 7.7 * fuelPrice(state, 'gas') + 3.5 + 0.41 * carbon;
  out.push({
    mw: state.grid.importCapMW * env.fx.importMult,
    mc: gasMc * 1.25 + 8,
    fuel: 'import',
    firm: -1,
    b: null,
    ef: 0.35,
    fuelPerMWh: 0,
    vom: 0,
    waterPerMWh: 0,
    used: 0,
  });
  return out;
}

function clear(offers: Offer[], demand: number): { raw: number; supply: number; short: number; marginal: Fuel } {
  offers.sort((a, b) => a.mc - b.mc);
  let rem = demand;
  let raw = 0;
  let supply = 0;
  let marginal: Fuel = 'other';
  for (const o of offers) {
    supply += o.mw;
    if (rem > 1e-9) {
      const u = Math.min(o.mw, rem);
      o.used = u;
      rem -= u;
      if (u > 0) {
        raw = o.mc;
        marginal = o.fuel;
      }
    } else o.used = 0;
  }
  return { raw, supply, short: Math.max(0, rem), marginal };
}

function scarcityPrice(base: number, supply: number, demand: number, short: number): number {
  const cap = BAL.priceCapUsdMWh;
  if (short > 0.01) return cap;
  const rm = demand > 0 ? (supply - demand) / demand : 1;
  if (rm >= 0.08) return base;
  const x = (0.08 - rm) / 0.08;
  return base + (cap - base) * x * x * x;
}

/**
 * Set the price scale so the simulated fleet's average clearing price matches the
 * wholesale baseline (live or seeded), and record the baseline emission rate
 * used to normalise the Global Footprint. Runs four representative days.
 */
export function calibrateGrid(state: GameState, baseline: MarketBaseline): void {
  const region = regionOf(state.cfg.regionId);
  const g = state.grid;
  const savedTick = state.tick;
  let sumRaw = 0;
  let sumEm = 0;
  let n = 0;
  const weather = { cloud: 0.82, wind: 0.53, hydro: 1 };
  const fx = combineFx({ ...state, events: [] });
  for (const doy of [15, 105, 195, 285]) {
    for (let h = 0; h < 24; h++) {
      const tick = doy * 24 + h;
      const env: Env = { tick, hour: h, day: doy, region, tempC: outdoorTemp(region, tick, 0, 0), fx };
      const offers = baselineOffers(state, env, weather);
      const demand = region.townPeakMW * townDemandFactor(state) * townLoadFactor(tick, env.tempC);
      const res = clear(offers, demand);
      sumRaw += res.raw;
      for (const o of offers) sumEm += o.used * o.ef;
      n++;
    }
  }
  state.tick = savedTick;
  const avgRaw = Math.max(1, sumRaw / n);
  g.priceScale = baseline.wholesaleUsdMWh / avgRaw;
  g.deliveryAdder = Math.max(8, baseline.retailIndustrialCents * 10 - baseline.wholesaleUsdMWh);
  g.price = baseline.wholesaleUsdMWh;
  g.avgPrice = baseline.wholesaleUsdMWh;
  state.footprint.baselineHour = Math.max(1, sumEm / n);
}

// ------------------------------------------------------------------ dispatch

function genAvail(state: GameState, b: Building, env: Env, d: FirmDerived, firm: Firm): number {
  const def = bdef(b.type);
  const gen = def.gen!;
  const p = state.parcels[b.parcel];
  let mw = gen.mw * gen.availability;
  switch (gen.fuel) {
    case 'solar':
      mw = gen.mw * solarFactor(p?.solar ?? 0.5, env.tick, state.weather.cloud) * env.fx.solarMult * d.fx.solarMult;
      break;
    case 'wind':
      mw = gen.mw * windFactor(p?.wind ?? 0.3, env.tick, state.weather.wind) * env.fx.windMult * d.fx.windMult;
      break;
    case 'hydro':
      mw = Math.min(gen.mw, gen.mw * hydroFactor(env.tick, state.weather.hydro, env.fx.hydroMult) * (0.6 + 0.6 * env.region.resource.hydro));
      break;
    case 'nuclear':
      mw = gen.mw * Math.min(0.98, gen.availability + d.fx.nuclearAvail);
      if (firm.waste >= d.wasteCap) mw = 0;
      break;
    case 'coal':
    case 'gas':
      mw *= (1 - env.fx.thermalDerate) * env.fx.fossilCap * (firm.ccsOn && d.fx.ccs ? 0.88 : 1);
      break;
    default:
      break;
  }
  return Math.max(0, mw);
}

/** Take `qty` units of a commodity for a firm: stock first, then spot purchase. Returns the cash cost. */
export function consume(state: GameState, firm: Firm, symbol: string, qty: number, premium = 1.02): number {
  if (qty <= 0) return 0;
  const have = firm.inv[symbol] ?? 0;
  const fromStock = Math.min(have, qty);
  if (fromStock > 0) firm.inv[symbol] = have - fromStock;
  const buy = qty - fromStock;
  if (buy <= 0) return 0;
  const cost = buy * (state.market.prices[symbol] ?? 0) * premium;
  firm.cash -= cost;
  return cost;
}

const TOU = (hour: number) => (hour >= 14 && hour < 20 ? 1.3 : hour < 6 ? 0.7 : 1);

export function stepGrid(state: GameState, env: Env, fts: FirmTick[]): void {
  const g = state.grid;
  const D = derived(state);
  const k = g.priceScale;
  const adderRaw = g.deliveryAdder / k;
  const carbon = state.market.carbonPrice;
  const nFirms = state.firms.length;

  const offers = baselineOffers(state, env, state.weather);
  const townDemand = env.region.townPeakMW * g.growth * townDemandFactor(state) * townLoadFactor(env.tick, env.tempC) * env.fx.demandMult;

  const load = new Array<number>(nFirms).fill(0);
  const internalShed = new Array<number>(nFirms).fill(0);
  const curtailed = new Array<number>(nFirms).fill(0);
  const charge = new Array<number>(nFirms).fill(0);
  const busyStorage = new Set<number>();

  // --- each firm's offers, respecting its interconnection capacity
  for (let f = 0; f < nFirms; f++) {
    const firm = state.firms[f]!;
    const d = D[f]!;
    const ft = fts[f]!;
    if (!firm.alive) continue;
    const L = ft.req.reduce((s, v) => s + v, 0);
    const cap = d.gridCap;
    // Footprint pact: signatories run cleaner (30% lower plant emissions) at a cost of $6/MWh.
    const pact = firm.pactUntilDay > env.day;
    const ccs = firm.ccsOn && d.fx.ccs;
    const must: Offer[] = [];
    const disp: Offer[] = [];
    let mustMW = 0;
    let dispMW = 0;
    for (const b of d.gens) {
      const gen = bdef(b.type).gen!;
      const avail = genAvail(state, b, env, d, firm);
      b.eff = 0;
      if (avail <= 0.001) continue;
      const fossil = gen.fuel === 'coal' || gen.fuel === 'gas';
      const ef = gen.ef * (fossil && ccs ? 0.15 : 1) * (fossil && pact ? 0.7 : 1);
      const fuelUse = gen.fuelPerMWh * (gen.fuel === 'nuclear' ? d.fx.uraniumMult : 1);
      const m = fuelUse * fuelPrice(state, gen.fuel) + gen.vom + ef * carbon + (fossil ? (pact ? 6 : 0) + (ccs ? 9 : 0) : 0); // real $/MWh
      const vom = gen.vom + (fossil ? (pact ? 6 : 0) + (ccs ? 9 : 0) : 0);
      const o: Offer = { mw: avail, mc: m, fuel: gen.fuel, firm: f, b, ef, fuelPerMWh: fuelUse, vom, waterPerMWh: gen.waterPerMWh, used: 0 };
      if (gen.dispatchable) {
        disp.push(o);
        dispMW += avail;
      } else {
        must.push(o);
        mustMW += avail;
      }
    }
    // Load that cannot be met even with every plant running and the tie at its limit is shed up front,
    // unless the firm's own storage can cover it behind the meter.
    let shed = Math.max(0, L - (cap + mustMW + dispMW));
    if (shed > 0) {
      for (const sb of d.storages) {
        if (shed <= 0) break;
        const st = bdef(sb.type).storage!;
        const x = Math.min(st.mw, sb.soc ?? 0, shed);
        if (x > 0) {
          sb.soc = (sb.soc ?? 0) - x;
          shed -= x;
          sb.eff = x / st.mw;
          busyStorage.add(sb.uid);
        }
      }
    }
    internalShed[f] = shed;
    const Lm = L - shed;
    load[f] = Lm;
    let room = Lm + cap;
    let mustUsed = 0;
    for (const o of must) {
      const mw = Math.min(o.mw, room);
      curtailed[f] = (curtailed[f] as number) + (o.mw - mw);
      room -= mw;
      mustUsed += mw;
      if (mw > 0) offers.push({ ...o, mw, mc: Math.min(o.mc, 3) / k });
    }
    const residual = Math.max(0, Lm - mustUsed);
    let constrained = Math.max(0, residual - cap);
    let selfLeft = residual - constrained;
    disp.sort((a, b) => a.mc - b.mc);
    for (const o of disp) {
      let a = Math.min(o.mw, room);
      room -= a;
      if (a <= 0) continue;
      const c = Math.min(a, constrained);
      if (c > 0) {
        constrained -= c;
        a -= c;
        offers.push({ ...o, mw: c, mc: 0 });
      }
      const s = Math.min(a, selfLeft);
      if (s > 0) {
        selfLeft -= s;
        a -= s;
        offers.push({ ...o, mw: s, mc: Math.max(0, o.mc / k - adderRaw) });
      }
      if (a > 0) offers.push({ ...o, mw: a, mc: o.mc / k });
    }
  }

  // --- pass A: clear without storage to see where the price lands
  let demand = townDemand;
  for (let f = 0; f < nFirms; f++) demand += load[f] as number;
  const a = clear(offers, demand);
  const priceA = scarcityPrice(Math.max(2, a.raw * k), a.supply, demand, a.short);

  // --- storage decisions
  let anyStorage = false;
  for (let f = 0; f < nFirms; f++) {
    const d = D[f]!;
    for (const sb of d.storages) {
      if (busyStorage.has(sb.uid)) continue;
      const st = bdef(sb.type).storage!;
      const hours = sb.type === 'battery' ? d.fx.batteryHours : 1;
      const capMWh = st.mwh * hours;
      const eff = sb.type === 'battery' && d.fx.batteryEff > 0 ? d.fx.batteryEff : st.efficiency;
      const soc = sb.soc ?? 0;
      sb.eff = 0;
      if ((a.short > 0 || priceA > g.avgPrice * 1.22) && soc > 0.01) {
        const mw = Math.min(st.mw, soc);
        offers.push({ mw, mc: 0, fuel: 'storage', firm: f, b: sb, ef: 0, fuelPerMWh: 0, vom: 0, waterPerMWh: 0, used: 0 });
        anyStorage = true;
      } else if ((priceA < g.avgPrice * 0.82 || (curtailed[f] as number) > 0.5) && soc < capMWh - 0.01) {
        const mw = Math.min(st.mw, (capMWh - soc) / eff);
        sb.soc = soc + mw * eff;
        sb.eff = -mw / st.mw;
        charge[f] = (charge[f] as number) + mw;
        demand += mw;
        anyStorage = true;
      }
    }
  }

  // --- pass B: final clearing
  const res = anyStorage ? clear(offers, demand) : a;
  const price = scarcityPrice(Math.max(2, res.raw * k), res.supply, demand, res.short);

  // --- tally generation
  const gen = new Array<number>(nFirms).fill(0);
  const byFuel = new Array<number>(FUELS.length).fill(0);
  let emissions = 0;
  for (const o of offers) {
    if (o.used <= 0) continue;
    const fi = FUELS.indexOf(o.fuel);
    if (fi >= 0) byFuel[fi] = (byFuel[fi] as number) + o.used;
    emissions += o.used * o.ef;
    if (o.firm < 0) continue;
    const firm = state.firms[o.firm]!;
    gen[o.firm] = (gen[o.firm] as number) + o.used;
    if (o.fuel === 'storage') {
      const st = bdef(o.b!.type).storage!;
      o.b!.soc = Math.max(0, (o.b!.soc ?? 0) - o.used);
      o.b!.eff = o.used / st.mw;
      continue;
    }
    const b = o.b!;
    const def = bdef(b.type);
    b.eff = Math.min(1, b.eff + o.used / def.gen!.mw);
    const sym = fuelSymbol(o.fuel);
    const units = o.used * o.fuelPerMWh;
    const fuelValue = sym ? units * (state.market.prices[sym] ?? 0) : 0;
    const fuelCost = sym ? consume(state, firm, sym, units) : 0;
    const tons = o.used * o.ef;
    const carbonCost = consume(state, firm, 'carbon', tons, 1);
    const vom = o.used * o.vom;
    firm.cash -= vom;
    firm.ledger.fuel += fuelCost;
    firm.ledger.carbon += carbonCost;
    firm.ledger.maintenance += vom;
    firm.stats.emissionsT += tons;
    fts[o.firm]!.waterUse += o.used * o.waterPerMWh;
    firm.live.emissionsHour += tons;
    const ps = (firm.stats.plants[o.fuel] ??= { mwh: 0, fuelCost: 0, om: 0, capex: 0, emissions: 0, water: 0, tiles: 0, revenue: 0 });
    ps.mwh += o.used;
    ps.fuelCost += fuelValue + tons * carbon;
    ps.om += vom;
    ps.emissions += tons;
    ps.water += o.used * o.waterPerMWh;
    ps.revenue += o.used * price;
    if (def.nuclear) firm.waste += o.used * def.nuclear.wastePerMWh * D[o.firm]!.fx.wasteMult;
  }

  // --- shortage: curtail industry's net imports first, then the town
  const cut = new Array<number>(nFirms).fill(0);
  let shedIndustry = 0;
  let shedTown = 0;
  if (res.short > 0.01) {
    let totalNI = 0;
    const ni = new Array<number>(nFirms).fill(0);
    for (let f = 0; f < nFirms; f++) {
      ni[f] = Math.max(0, (load[f] as number) + (charge[f] as number) - (gen[f] as number));
      totalNI += ni[f] as number;
    }
    shedIndustry = Math.min(res.short, totalNI);
    shedTown = res.short - shedIndustry;
    if (totalNI > 0) for (let f = 0; f < nFirms; f++) cut[f] = (shedIndustry * (ni[f] as number)) / totalNI;
  }

  // --- settle each firm
  const tou = TOU(env.hour);
  for (let f = 0; f < nFirms; f++) {
    const firm = state.firms[f]!;
    const ft = fts[f]!;
    const d = D[f]!;
    const L = ft.req.reduce((s, v) => s + v, 0);
    const served = Math.max(0, (load[f] as number) - (cut[f] as number));
    let remaining = served;
    for (let c = 0; c < CLASS_ORDER.length; c++) {
      const r = ft.req[c] as number;
      const s = Math.min(r, remaining);
      ft.served[c] = r > 1e-9 ? s / r : 1;
      remaining -= s;
    }
    const use = served + (charge[f] as number);
    const imp = Math.max(0, use - (gen[f] as number));
    const exp = Math.max(0, (gen[f] as number) - use);
    const ppaCover = firm.ppaUntilDay > env.day ? Math.min(imp, firm.ppaMW) : 0;
    const energy = ppaCover * firm.ppaPrice + (imp - ppaCover) * price;
    const delivery = imp * (g.deliveryAdder * tou + (imp > 50 ? env.fx.largeLoadAdder : 0));
    let sales = exp * price;
    if (d.fx.demandResponse && (cut[f] as number) > 0) sales += (cut[f] as number) * price * 0.5;
    firm.cash += sales - energy - delivery;
    firm.ledger.power += energy + delivery;
    firm.ledger.energySales += sales;
    if (imp > firm.stats.peakImportMW) firm.stats.peakImportMW = imp;
    firm.stats.servedMWh += served;
    firm.stats.demandMWh += L;
    if (L - served > 0.01 && L > 0.5) firm.stats.blackoutHours += 1;
    const live = firm.live;
    live.loadMW = L;
    live.genMW = gen[f] as number;
    live.importMW = imp;
    live.exportMW = exp;
    live.shedMW = L - served;
    live.curtailedMW = curtailed[f] as number;
    live.gridCapMW = d.gridCap;
  }

  // --- regional bookkeeping
  g.price = price;
  g.avgPrice += (price - g.avgPrice) / 48;
  g.demandMW = demand;
  if (demand > g.peakMW) g.peakMW = demand;
  g.supplyMW = res.supply;
  g.reserve = demand > 0 ? (res.supply - demand) / demand : 1;
  g.shedTownMW = shedTown;
  g.shedIndustryMW = shedIndustry + internalShed.reduce((s, v) => s + v, 0);
  g.marginalFuel = res.marginal;
  g.relServed += townDemand - shedTown;
  g.relDemand += townDemand;
  if (shedTown > 1) g.townOutageHours += 1;
  g.hDemand.push(demand);
  g.hPrice.push(price);
  g.hShed.push(res.short);
  g.hFuel.push(byFuel);
  if (g.hDemand.length > HIST_HOURS) {
    g.hDemand.shift();
    g.hPrice.shift();
    g.hShed.shift();
    g.hFuel.shift();
  }
  state.footprint.stock += emissions;
}

const FIRM_SHARE: Record<string, number> = { nuclear: 0.93, coal: 0.85, gas: 0.92, hydro: 0.45, geothermal: 0.9, other: 0.8, wind: 0.12, solar: 0.1 };

/**
 * Month end: the utility plans for adequacy. If dependable capacity (the fleet,
 * imports and the firms' own plants and storage) cannot cover the month's peak
 * with a 10% margin, the utility builds gas peakers to close most of the gap
 * and recovers the cost from every customer through higher delivery charges.
 * This is the "heavy load raises everyone's rates" mechanic (a simplified rate case).
 */
export function utilityPlanning(state: GameState): void {
  const g = state.grid;
  const D = derived(state);
  let firmCap = g.importCapMW;
  for (const u of g.fleet) firmCap += u.mw * (FIRM_SHARE[u.fuel] ?? 0.5);
  for (const d of D) {
    for (const b of d.gens) {
      const gen = bdef(b.type).gen!;
      firmCap += gen.mw * (FIRM_SHARE[gen.fuel] ?? 0.5);
    }
    firmCap += d.storageMW * 0.5;
  }
  // Plan for load that is interconnected but not yet drawing (halls still leasing up), as utilities do.
  let pending = 0;
  for (const firm of state.firms) {
    const d = D[firm.id]!;
    let capLoad = (d.hallCap.air + d.hallCap.liquid + d.hallCap.gpu) * 1.2;
    for (const b of d.procs) capLoad += bdef(b.type).mw ?? 0;
    pending += Math.max(0, Math.min(capLoad, d.gridCap) - firm.live.loadMW);
  }
  const gap = (g.peakMW + pending) * 1.15 - firmCap;
  g.peakMW = 0;
  if (gap < 8) return;
  const add = Math.round(gap);
  let unit = g.fleet.find((u) => u.label === 'Utility-built gas peakers');
  if (!unit) {
    unit = { fuel: 'gas', mw: 0, fuelPerMWh: 10.5, vom: 6, ef: 0.58, label: 'Utility-built gas peakers' };
    g.fleet.push(unit);
  }
  unit.mw += add;
  g.utilityAddedMW += add;
  const bump = Math.round(add * 0.015 * 100) / 100;
  g.deliveryAdder += bump;
  logEvent(
    state,
    'warn',
    `Rate case: demand is outgrowing supply, so the utility added ${add} MW of gas peakers. Delivery charges rise $${bump.toFixed(2)}/MWh for every customer, and the extra gas burn pushes on the footprint.`,
    { learn: 'reserve-margin' },
  );
}
