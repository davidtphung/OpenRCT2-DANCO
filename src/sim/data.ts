// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Typed access to the editable JSON data in /data. Everything in those files is
// ILLUSTRATIVE seed data (see docs/DATA_SOURCES.md).

import regionsJson from '@data/regions.json';
import commoditiesJson from '@data/commodities.json';
import buildingsJson from '@data/buildings.json';
import researchJson from '@data/research.json';
import firmsJson from '@data/firms.json';
import worldJson from '@data/world.json';
import eventsJson from '@data/events.json';
import scenariosJson from '@data/scenarios.json';
import type { BuildingDef, CommodityDef, EventDef, RegionDef, RivalDef, ScenarioDef, TechDef } from './types';

export interface ParcelTypeDef {
  name: string;
  yield: string | null;
  qty: number;
  wind: number;
  solar: number;
  heat: number;
  water: number;
  price: number;
  river?: boolean;
  blurb: string;
}

export interface Balance {
  startCash: number;
  loanLimitBase: number;
  loanLimitPerNetWorth: number;
  interestRate: number;
  wageDay: number;
  leaseUsdKwMonth: { air: number; liquid: number; gpu: number };
  computeSpotShare: number;
  roadCost: number;
  demolishRefund: number;
  interconnectUsdPerMW: number;
  footprint: { halfLifeDays: number; elevated: number; critical: number; catastropheDays: number };
  carbonFloor: number;
  priceCapUsdMWh: number;
  vp: {
    target: number;
    netWorth: number[];
    output: number[];
    research: number[];
    cleanMW: number[];
    cleanLeaderMin: number;
    reliabilityLoadMW: number[];
  };
}

export const REGIONS = regionsJson.regions as unknown as RegionDef[];
export const BUILDINGS = buildingsJson.buildings as unknown as BuildingDef[];
export const TECHS = researchJson.techs as unknown as TechDef[];
export const RIVALS = firmsJson.rivals as unknown as RivalDef[];
/** Land companies: kept apart from RIVALS so the energy-rival draw for a seed never changes. */
export const LAND_COMPANIES = firmsJson.landCompanies as unknown as RivalDef[];
export const PLAYER_COLOR = firmsJson.playerColor;
export const EVENTS = eventsJson.events as unknown as EventDef[];
export const SCENARIOS = scenariosJson.scenarios as unknown as ScenarioDef[];
export const PARCEL_TYPES = worldJson.parcelTypes as unknown as Record<string, ParcelTypeDef>;
export const TOKENS = worldJson.tokens as number[];
export const YIELD_QTY = worldJson.yieldQtyByCommodity as Record<string, number>;
export const BAL = worldJson.balance as unknown as Balance;

const rawCommodities = commoditiesJson.commodities as unknown as CommodityDef[];
const rawDerived = (commoditiesJson.derived as unknown as CommodityDef[]).map((d) => ({ ...d, derived: true }));
/** Market commodities followed by derived in-game goods. */
export const COMMODITIES: CommodityDef[] = [...rawCommodities, ...rawDerived];
export const SEED_DATE: string = commoditiesJson._meta.seedDate;

function index<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const it of items) out[it.id] = it;
  return out;
}

export const REGION: Record<string, RegionDef> = index(REGIONS);
export const BDEF: Record<string, BuildingDef> = index(BUILDINGS);
export const TECH: Record<string, TechDef> = index(TECHS);
export const RIVAL: Record<string, RivalDef> = index([...RIVALS, ...LAND_COMPANIES]);
export const EVENT: Record<string, EventDef> = index(EVENTS);
export const SCENARIO: Record<string, ScenarioDef> = index(SCENARIOS);
export const COMMODITY: Record<string, CommodityDef> = {};
for (const c of COMMODITIES) COMMODITY[c.symbol] = c;

export function bdef(type: string): BuildingDef {
  const d = BDEF[type];
  if (!d) throw new Error(`Unknown building type: ${type}`);
  return d;
}

export function region(id: string): RegionDef {
  const r = REGION[id];
  if (!r) throw new Error(`Unknown region: ${id}`);
  return r;
}

export function scenario(id: string): ScenarioDef {
  const s = SCENARIO[id];
  if (!s) throw new Error(`Unknown scenario: ${id}`);
  return s;
}
