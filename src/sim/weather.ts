// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Calendar helpers and a small deterministic weather model: outdoor temperature,
// solar, wind and hydro availability by hour and season. These are simplified
// teaching curves (see codex: capacity-factor, duck-curve), not meteorology.

import { EVENT, bdef } from './data';
import { rand, randNorm } from './rng';
import { DAYS_PER_MONTH, DAYS_PER_YEAR, HOURS_PER_DAY, START_YEAR, type EventFx, type GameState, type RegionDef } from './types';

export const dayOf = (tick: number) => Math.floor(tick / HOURS_PER_DAY);
export const hourOf = (tick: number) => tick % HOURS_PER_DAY;
export const doyOf = (tick: number) => dayOf(tick) % DAYS_PER_YEAR;
export const monthOf = (tick: number) => Math.floor(dayOf(tick) / DAYS_PER_MONTH);
export const yearOf = (tick: number) => Math.floor(dayOf(tick) / DAYS_PER_YEAR);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dateLabel(tick: number): string {
  const d = dayOf(tick);
  const y = START_YEAR + Math.floor(d / DAYS_PER_YEAR);
  const m = Math.floor((d % DAYS_PER_YEAR) / DAYS_PER_MONTH);
  const dom = (d % DAYS_PER_MONTH) + 1;
  return `${dom} ${MONTHS[m]} ${y}`;
}

export function clockLabel(tick: number): string {
  const h = hourOf(tick);
  return `${h < 10 ? '0' : ''}${h}:00`;
}

/** +1 at midsummer, -1 at midwinter. */
export function seasonOf(tick: number): number {
  return Math.cos((2 * Math.PI * (doyOf(tick) - 195)) / DAYS_PER_YEAR);
}

/** Combined multipliers from all active events. */
export interface Fx {
  tempOffset: number;
  thermalDerate: number;
  fleetOutage: Record<string, number>;
  windMult: number;
  solarMult: number;
  hydroMult: number;
  waterMult: number;
  importMult: number;
  demandMult: number;
  commodity: Record<string, number>;
  computeDemand: number;
  cleanCreditBonus: number;
  fossilCap: number;
  industryMult: number;
  /** Construction speed multiplier (supply-chain snarls). */
  buildSlow: number;
  /** Permit time multiplier (policy). */
  permitMult: number;
  /** Extra delivery charge, $/MWh, on firms importing more than 50 MW (policy). */
  largeLoadAdder: number;
  /** Per-firm multipliers from strikes and cyberattacks. */
  strike: number[];
  cyber: number[];
}

export function combineFx(state: GameState): Fx {
  const n = state.firms.length;
  const fx: Fx = {
    tempOffset: 0,
    thermalDerate: 0,
    fleetOutage: {},
    windMult: 1,
    solarMult: 1,
    hydroMult: 1,
    waterMult: 1,
    importMult: 1,
    demandMult: 1,
    commodity: {},
    computeDemand: 1,
    cleanCreditBonus: 0,
    fossilCap: 1,
    industryMult: 1,
    buildSlow: 1,
    permitMult: 1,
    largeLoadAdder: 0,
    strike: new Array<number>(n).fill(1),
    cyber: new Array<number>(n).fill(1),
  };
  for (const ev of state.events) {
    const def = EVENT[ev.id];
    if (!def) continue;
    const e: EventFx = def.fx;
    fx.tempOffset += e.tempOffset ?? 0;
    fx.thermalDerate += e.thermalDerate ?? 0;
    if (e.fleetOutage) for (const [k, v] of Object.entries(e.fleetOutage)) fx.fleetOutage[k] = Math.min(0.9, (fx.fleetOutage[k] ?? 0) + v);
    if (e.fleetOutageRandom && ev.fuel) fx.fleetOutage[ev.fuel] = Math.min(0.9, (fx.fleetOutage[ev.fuel] ?? 0) + e.fleetOutageRandom);
    fx.windMult *= e.windMult ?? 1;
    fx.solarMult *= e.solarMult ?? 1;
    fx.hydroMult *= e.hydroMult ?? 1;
    fx.waterMult *= e.waterMult ?? 1;
    fx.importMult *= e.importMult ?? 1;
    fx.demandMult *= e.demandMult ?? 1;
    if (e.commodity) for (const [k, v] of Object.entries(e.commodity)) fx.commodity[k] = (fx.commodity[k] ?? 1) * v;
    fx.computeDemand *= e.computeDemand ?? 1;
    fx.cleanCreditBonus += e.cleanCreditBonus ?? 0;
    fx.fossilCap = Math.min(fx.fossilCap, e.fossilCap ?? 1);
    fx.industryMult *= e.industryMult ?? 1;
    fx.buildSlow *= e.buildSlow ?? 1;
    fx.permitMult *= e.permitMult ?? 1;
    fx.largeLoadAdder += e.largeLoadAdder ?? 0;
    if (e.strike && ev.firm >= 0 && ev.firm < n) fx.strike[ev.firm] = Math.min(fx.strike[ev.firm] as number, 1 - e.strike);
    if (e.cyber && ev.firm >= 0 && ev.firm < n) fx.cyber[ev.firm] = Math.min(fx.cyber[ev.firm] as number, 1 - e.cyber * (1 - cyberShield(state, ev.firm)));
    if (e.cyberAll) for (let f = 0; f < n; f++) fx.cyber[f] = Math.min(fx.cyber[f] as number, 1 - e.cyberAll * (1 - cyberShield(state, f)));
  }
  // Real US nuclear outages at game start (EIA), above the ~8% the fleet model already assumes.
  const liveNuke = state.flags['liveNuclearOutagePct'];
  if (liveNuke && dayOf(state.tick) < 30) fx.fleetOutage['nuclear'] = Math.min(0.9, (fx.fleetOutage['nuclear'] ?? 0) + Math.max(0, liveNuke / 100 - 0.08));
  return fx;
}

/** A temperature for display: Fahrenheit first, Celsius alongside, e.g. "48 °F (9 °C)". */
export function fmtTemp(c: number): string {
  return `${Math.round((c * 9) / 5 + 32)} °F (${Math.round(c)} °C)`;
}

/** A temperature difference for display, e.g. "9 °F (5 °C)". */
export function fmtTempDelta(dc: number): string {
  return `${Math.round((Math.abs(dc) * 9) / 5)} °F (${Math.round(Math.abs(dc))} °C)`;
}

export function outdoorTemp(region: RegionDef, tick: number, tempNoise: number, tempOffset: number): number {
  const c = region.climate;
  const diurnal = Math.cos((2 * Math.PI * (hourOf(tick) - 15)) / 24);
  return c.meanC + c.seasonalAmpC * seasonOf(tick) + c.diurnalAmpC * diurnal + tempNoise + tempOffset;
}

/** Fraction of nameplate a solar farm produces this hour (0..1). */
export function solarFactor(quality: number, tick: number, cloud: number): number {
  const season = seasonOf(tick);
  const sunrise = 6.2 - 1.4 * season;
  const sunset = 17.8 + 1.4 * season;
  const h = hourOf(tick) + 0.5;
  if (h <= sunrise || h >= sunset) return 0;
  const elev = Math.sin((Math.PI * (h - sunrise)) / (sunset - sunrise));
  const f = Math.pow(elev, 1.15) * (0.8 + 0.1 * (season + 1)) * cloud * (0.5 + 0.6 * quality);
  return Math.max(0, Math.min(1, f));
}

/** Fraction of nameplate a wind farm produces this hour (0..1). */
export function windFactor(quality: number, tick: number, wind: number): number {
  const diurnal = 1 + 0.15 * Math.cos((2 * Math.PI * (hourOf(tick) - 2)) / 24);
  const gust = Math.max(0, Math.min(1, wind * 1.5 - 0.25));
  return Math.max(0, Math.min(1, gust * (0.25 + 0.6 * quality) * diurnal));
}

/** Fraction of nameplate run-of-river hydro can produce (seasonal, wet/dry years, drought events). */
export function hydroFactor(tick: number, hydroYear: number, hydroMult: number): number {
  const spring = 0.5 + 0.18 * Math.cos((2 * Math.PI * (doyOf(tick) - 120)) / DAYS_PER_YEAR);
  return Math.max(0.05, Math.min(1, spring * hydroYear * hydroMult));
}

/** Town electricity demand as a fraction of its peak. */
export function townLoadFactor(tick: number, tempC: number): number {
  const h = hourOf(tick);
  // Two-humped daily shape: a morning shoulder and an evening peak.
  const evening = Math.exp(-((h - 18.5) * (h - 18.5)) / 18);
  const morning = 0.55 * Math.exp(-((h - 8.5) * (h - 8.5)) / 10);
  const night = h < 5 || h > 22 ? -0.04 : 0;
  const cooling = 0.021 * Math.max(0, tempC - 20);
  const heating = 0.011 * Math.max(0, 9 - tempC);
  return Math.max(0.36, Math.min(1.18, 0.5 + 0.17 * Math.max(evening, morning) + night + cooling + heating));
}

/** Advance the slow weather state once per game day. */
export function stepWeatherDaily(state: GameState): void {
  const w = state.weather;
  const r = state.rng;
  w.cloud = Math.max(0.45, Math.min(1, 0.6 * w.cloud + 0.4 * (0.62 + 0.42 * rand(r))));
  w.wind = Math.max(0.05, Math.min(1, 0.55 * w.wind + 0.45 * (0.1 + 0.85 * rand(r))));
  w.tempNoise = 0.6 * w.tempNoise + 1.6 * randNorm(r);
  if (dayOf(state.tick) % DAYS_PER_YEAR === 0) w.hydro = Math.max(0.7, Math.min(1.25, 1 + 0.18 * randNorm(r)));
}

/** Share of cyberattack harm a firm's defenses remove: a running security operations center and zero-trust research. */
export function cyberShield(state: Pick<GameState, 'buildings' | 'firms'>, firm: number): number {
  let shield = 0;
  for (const b of state.buildings) if (b.firm === firm && b.state === 2) shield = Math.max(shield, bdef(b.type).cyberShield ?? 0);
  if (state.firms[firm]?.techs.includes('cyber-defense')) shield += 0.25;
  return Math.min(0.85, shield);
}

/** Share of electrical (solar storm, EMP) damage a firm's hardening removes. */
export function hazardShield(state: Pick<GameState, 'buildings' | 'firms'>, firm: number): number {
  let shield = 0;
  for (const b of state.buildings) if (b.firm === firm && b.state === 2) shield = Math.max(shield, bdef(b.type).hazardShield ?? 0);
  if (state.firms[firm]?.techs.includes('emp-shielding')) shield += 0.6;
  return Math.min(0.9, shield);
}
