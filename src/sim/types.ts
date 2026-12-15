// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Type definitions for the whole simulation. The game state is plain data
// (numbers, strings, arrays, typed arrays) so it can be saved, hashed and
// replayed. Nothing in here touches the DOM or the clock.

import type { Rng } from './rng';

// ---------------------------------------------------------------- static data

export type Fuel = 'coal' | 'gas' | 'nuclear' | 'solar' | 'wind' | 'hydro' | 'geothermal' | 'other' | 'import' | 'storage';
export const FUELS: Fuel[] = ['nuclear', 'geothermal', 'hydro', 'coal', 'other', 'gas', 'import', 'wind', 'solar', 'storage'];
export const CLEAN_FUELS: Fuel[] = ['nuclear', 'solar', 'wind', 'hydro', 'geothermal'];

export type LoadClass = 'critical' | 'cooling' | 'process' | 'bulk' | 'support';
export type BuildCat = 'infra' | 'power' | 'storage' | 'datacenter' | 'mining' | 'factory' | 'quantum' | 'community';
export type HallClass = 'air' | 'liquid' | 'gpu';

export interface GenDef {
  fuel: Fuel;
  mw: number;
  fuelPerMWh: number;
  vom: number;
  ef: number;
  waterPerMWh: number;
  availability: number;
  dispatchable: boolean;
  ramp: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  cat: BuildCat;
  w: number;
  h: number;
  capex: number;
  bom: Record<string, number>;
  buildDays: number;
  permitDays: number;
  opexDay: number;
  workers: number;
  blurb: string;
  mw?: number;
  load?: LoadClass;
  substationMW?: number;
  researchBonus?: number;
  opinion?: number;
  wasteCapacity?: number;
  em?: number;
  gen?: GenDef;
  storage?: { mw: number; mwh: number; efficiency: number };
  hall?: { itMW: number; class: HallClass; coolFactor: number };
  cooling?: { mwt: number; overhead: number; waterPerMWh: number; hotPenalty: number };
  process?: { inputs: Record<string, number>; outputs: Record<string, number>; waterDay: number; yieldBoost?: number };
  quantum?: { revenueDay: number; heliumDay: number; cooldownDays: number; quietRadius: number; emRadius: number };
  nuclear?: { wastePerMWh: number; decomShare: number; poolCapacity: number };
  drilling?: { baseSuccess: number; perHeat: number; lossShare: number };
  heliumSaving?: number;
  /** Direct air capture: tCO2 removed per day at full output, and the extra $/t paid for removal credits. */
  capture?: number;
  removalPremium?: number;
  /** Cyber defense: share of cyberattack harm removed (security operations center). */
  cyberShield?: number;
  /** Physical hardening: share of solar-storm and EMP damage removed (other disasters: less). */
  hazardShield?: number;
  /** Desalination: fresh water produced per day at full output, acre-feet. */
  desal?: number;
  /** Civic buildings: the town service provided, extra town growth, and side benefits. */
  service?: 'fire' | 'health' | 'water' | 'education' | 'civic' | 'transit';
  growth?: number;
  damageCut?: number;
  pollutionCut?: number;
  requires?: { tech?: string; river?: boolean; heat?: number; heatWithEgs?: number; yield?: string[] };
  pollution?: number;
  nuisance?: number;
  emissionsDay?: number;
  clean?: boolean;
}

export interface RegionDef {
  id: string;
  name: string;
  state: string;
  stateName: string;
  utility: string;
  iso: string;
  isoZone: string;
  hubLabel: string;
  balancingAuthority: string;
  lat: number;
  lon: number;
  town: string;
  tagline: string;
  whyPrice: string[];
  market: { retailIndustrialCents: number; retailCommercialCents: number; wholesaleUsdMWh: number; demandChargeUsdKwMonth: number; capacityMarket: boolean };
  gridMix: Record<string, number>;
  climate: { meanC: number; seasonalAmpC: number; diurnalAmpC: number; biome: string };
  resource: { solar: number; wind: number; geothermal: number; hydro: number };
  water: { stress: number; rivers: number };
  landPricePerTile: number;
  nuclearClimate: number;
  incentives: { cleanCapexCredit: number; equipmentTaxBreak: number; propertyTaxRate: number };
  risk: Record<string, number>;
  permitDays: number;
  queueMonths: number;
  townPeakMW: number;
  computeDemand: number;
  parcelTypes: Record<string, number>;
  yieldOverrides?: Record<string, string>;
}

export interface CommodityDef {
  symbol: string;
  name: string;
  unit: string;
  tradeUnit: string;
  lot?: number;
  basePrice: number;
  volatility?: number;
  reversion?: number;
  inputs?: Record<string, number>;
  feeds?: string;
  note?: string;
  derived?: boolean;
}

export interface TechDef {
  id: string;
  branch: string;
  name: string;
  cost: number;
  requires: string[];
  effect: string;
  fx: Record<string, number | string>;
  codex: string;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  weight: number;
  risk?: string;
  minFootprint?: number;
  days: number;
  kind: 'good' | 'bad';
  fx: EventFx;
  learn: string;
}

export interface EventFx {
  tempOffset?: number;
  thermalDerate?: number;
  fleetOutage?: Record<string, number>;
  fleetOutageRandom?: number;
  windMult?: number;
  solarMult?: number;
  hydroMult?: number;
  waterMult?: number;
  importMult?: number;
  demandMult?: number;
  commodity?: Record<string, number>;
  damage?: number;
  nuclearTripDays?: number;
  strike?: number;
  cyber?: number;
  /** A cyberattack on every firm at once (the utility grid), cut by each firm's defenses. */
  cyberAll?: number;
  /** Damage to electronics (halls, labs, substations, storage) from solar storms and EMPs. */
  electricalDamage?: number;
  computeDemand?: number;
  cleanCreditBonus?: number;
  fossilCap?: number;
  industryMult?: number;
  opinionAll?: number;
  buildSlow?: number;
  permitMult?: number;
  largeLoadAdder?: number;
}

export interface RivalDef {
  id: string;
  name: string;
  short: string;
  color: string;
  personality: 'fossil' | 'nuclear' | 'renewables' | 'opportunist' | 'land';
  /** Land companies only: buy-and-hold speculator or powered-site developer. */
  landStyle?: 'speculator' | 'developer';
  motto: string;
  about: string;
  plantOrder: string[];
  techOrder: string[];
  landPrefs: Record<string, number>;
  aggression: number;
  tradeMargin: number;
  pactWillingness: number;
  rdShare: number;
}

export type ObjectiveDef =
  | { type: 'vp'; target: number }
  | { type: 'netWorth'; target: number }
  | { type: 'computeMW'; target: number }
  | { type: 'reliability'; target: number }
  | { type: 'fuelMW'; fuel: string; target: number }
  | { type: 'storageMW'; target: number }
  | { type: 'opinion'; target: number }
  | { type: 'footprintBelow'; target: number };

export interface ScenarioDef {
  id: string;
  name: string;
  kind: 'tutorial' | 'standard' | 'challenge' | 'teacher' | 'sandbox';
  regionId: string | null;
  years: number;
  summary: string;
  rivals: number | string[];
  rivalHandicap?: number;
  vpTarget: number;
  startCash?: number;
  startFootprint?: number;
  tutorial?: boolean;
  fixed?: boolean;
  seed?: number;
  allTech?: boolean;
  banned?: string[];
  objectives: ObjectiveDef[];
  questions?: string[];
}

// ---------------------------------------------------------------- map

export const enum Tile {
  Land = 0,
  Water = 1,
  Road = 2,
  Bridge = 3,
  Town = 4,
  Trees = 5,
  Rocks = 6,
  PrivateRoad = 7,
}

export interface MapState {
  w: number;
  h: number;
  tile: Uint8Array;
  /** Building uid occupying the tile, or 0. */
  bld: Int32Array;
  /** Parcel index of the tile, or -1 for the public road grid. */
  parcel: Int16Array;
}

export interface Auction {
  endsDay: number;
  highFirm: number;
  highBid: number;
  bids: number;
}

export interface Parcel {
  id: number;
  px: number;
  py: number;
  /** Top-left tile of the buildable interior. */
  x0: number;
  y0: number;
  size: number;
  type: string;
  token: number;
  yield: string | null;
  yieldQty: number;
  gridMW: number;
  /** Pending interconnection upgrade. */
  queueMW: number;
  queueReadyDay: number;
  waterAF: number;
  solar: number;
  wind: number;
  heat: number;
  river: boolean;
  /** -1 unowned and for sale, -2 public (town). Otherwise a firm id. */
  owner: number;
  price: number;
  auction: Auction | null;
  /** Offered for resale by its owner (land companies): asking price, day listed or last repriced, cost basis. */
  listing?: { price: number; since: number; basis: number } | null;
}

// ---------------------------------------------------------------- buildings

export const enum BState {
  Permit = 0,
  Build = 1,
  On = 2,
  Off = 3,
  Broken = 4,
}

export interface Building {
  uid: number;
  type: string;
  firm: number;
  x: number;
  y: number;
  parcel: number;
  state: BState;
  /** Days remaining in the current permit/build/repair stage. */
  days: number;
  /** Total days of the current stage, for progress bars. */
  daysTotal: number;
  /** Output/served fraction on the last tick, 0..1. */
  eff: number;
  /** Cash + materials actually paid, for refunds, book value and LCOE. */
  paid: number;
  builtDay: number;
  /** Storage state of charge, MWh. */
  soc?: number;
  /** Data hall temperature, C. */
  temp?: number;
  /** Quantum lab cooldown days remaining. */
  cooldown?: number;
  /** Site quality multiplier (quantum isolation), 0..1. */
  quality?: number;
  /** Materials trucks still on the road for this site. */
  trucks?: number;
  /** Why the building is underperforming, for tooltips. */
  why?: string;
}

// ---------------------------------------------------------------- firms

/** One purchase of GPUs: on order until `ready`, then installed (`on`) and renting. */
export interface GpuLot {
  id: number;
  chip: string;
  n: number;
  /** Price paid per chip. */
  cost: number;
  day: number;
  ready: number;
  on?: boolean;
  /** Fixed-price rental contract: always busy at this price until the day given. */
  contract?: { price: number; until: number };
}

export interface Ledger {
  energySales: number;
  leases: number;
  /** Rent from the firm's own GPUs. Optional so saves from before GPUs load cleanly. */
  gpuRent?: number;
  /** Lobbying, covert operations and fines against or from rivals. */
  competition?: number;
  goods: number;
  quantum: number;
  trading: number;
  other: number;
  power: number;
  fuel: number;
  materials: number;
  wages: number;
  maintenance: number;
  water: number;
  carbon: number;
  taxes: number;
  interest: number;
  community: number;
  research: number;
  capex: number;
  land: number;
}

export interface MonthRecord {
  month: number;
  cash: number;
  netWorth: number;
  revenue: number;
  expenses: number;
  capex: number;
  ledger: Ledger;
}

export interface FuturesPosition {
  id: number;
  symbol: string;
  /** Positive = long, negative = short, in trade units. */
  qty: number;
  entry: number;
  margin: number;
  expiresDay: number;
}

export interface SupplyContract {
  id: number;
  symbol: string;
  /** Units delivered per day at the fixed price. */
  qtyDay: number;
  price: number;
  untilDay: number;
}

export interface PlantStat {
  mwh: number;
  fuelCost: number;
  om: number;
  capex: number;
  emissions: number;
  water: number;
  tiles: number;
  revenue: number;
}

export interface FirmStats {
  /** Energy generated, by fuel (lifetime). */
  plants: Record<string, PlantStat>;
  emissionsT: number;
  cleanInvest: number;
  totalInvest: number;
  /** Own-load reliability accumulators for the current month. */
  servedMWh: number;
  demandMWh: number;
  /** Data-hall IT uptime accumulators for the current month (SLA). */
  itServed: number;
  itDemand: number;
  /** Trailing 12 monthly reliability values (0..1). */
  reliability: number[];
  /** Lifetime compute delivered, MW-months. */
  computeMWmonths: number;
  /** Lifetime value of goods produced, $M. */
  goodsValueM: number;
  peakImportMW: number;
  slaBreaches: number;
  blackoutHours: number;
}

export interface VpDetail {
  profit: number;
  output: number;
  reliability: number;
  research: number;
  clean: number;
  bonus: number;
  total: number;
}

export interface AiState {
  nextThinkDay: number;
  plantIdx: number;
  wantParcel: number;
  hallsBuilt: number;
}

export interface Firm {
  id: number;
  defId: string;
  name: string;
  short: string;
  color: string;
  personality: string;
  isPlayer: boolean;
  alive: boolean;
  cash: number;
  loan: number;
  inv: Record<string, number>;
  techs: string[];
  researching: string | null;
  researchPts: number;
  rdBudgetDay: number;
  /** Fixed-price power contract: MW covered, $/MWh, expiry day (0 = index-linked). */
  ppaMW: number;
  ppaPrice: number;
  ppaUntilDay: number;
  /** Lease asking price as a multiple of the market rate. */
  leaseMult: number;
  ccsOn: boolean;
  /** Public opinion of this firm, 0..100. */
  opinion: number;
  /** Industry reputation (tenants, lenders), 0..100. */
  reputation: number;
  relations: number[];
  embargo: boolean[];
  allied: boolean[];
  pactUntilDay: number;
  leasedMW: Record<HallClass, number>;
  /** AI accelerators the firm owns and rents out by the GPU-hour (see gpus.ts). */
  gpus?: GpuLot[];
  ledger: Ledger;
  history: MonthRecord[];
  stats: FirmStats;
  vp: VpDetail;
  futures: FuturesPosition[];
  contracts: SupplyContract[];
  communitySpend: number;
  /** Nuclear used-fuel inventory. */
  waste: number;
  decomFund: number;
  negCashDays: number;
  /** Shared data-hall thermal state: temperature (C) and whether halls have tripped on over-temperature. */
  dcTemp: number;
  dcTripped: boolean;
  /** Energy left in the halls' built-in uninterruptible power supplies, MWh. Covers IT load (not cooling) through short power dips. */
  ups: number;
  /** Stock level to keep before auto-selling produced goods. */
  keep: Record<string, number>;
  ai: AiState | null;
  /** Live per-tick power figures for the HUD (not authoritative state). */
  live: FirmLive;
}

export interface FirmLive {
  loadMW: number;
  genMW: number;
  importMW: number;
  exportMW: number;
  shedMW: number;
  curtailedMW: number;
  gridCapMW: number;
  itMW: number;
  heatMW: number;
  coolMW: number;
  pue: number;
  waterUse: number;
  waterRights: number;
  emissionsHour: number;
  workers: number;
  /** Fraction of hall heat the cooling plants cannot remove (servers throttle). */
  coolShort: number;
}

// ---------------------------------------------------------------- grid / market / world

export interface FleetUnit {
  fuel: Fuel;
  mw: number;
  /** Fuel units per MWh. */
  fuelPerMWh: number;
  vom: number;
  ef: number;
  label: string;
}

export interface GridState {
  fleet: FleetUnit[];
  importCapMW: number;
  priceScale: number;
  /** Delivery (wires) adder for imported energy, $/MWh. */
  deliveryAdder: number;
  price: number;
  avgPrice: number;
  demandMW: number;
  supplyMW: number;
  reserve: number;
  shedTownMW: number;
  shedIndustryMW: number;
  marginalFuel: Fuel;
  /** Rolling hourly history for the dispatch chart (HIST hours, oldest first). */
  hDemand: number[];
  hPrice: number[];
  hShed: number[];
  hFuel: number[][];
  /** 30-day rolling regional reliability accumulators. */
  relServed: number;
  relDemand: number;
  townOutageHours: number;
  growth: number;
  /** Highest demand seen this month, for the utility's capacity planning. */
  peakMW: number;
  /** Gas capacity the utility has added to keep up with load growth (paid for through delivery charges). */
  utilityAddedMW: number;
}

export interface FootprintState {
  stock: number;
  crit: number;
  value: number;
  criticalDays: number;
  peak: number;
  baselineHour: number;
}

export interface MarketState {
  prices: Record<string, number>;
  base: Record<string, number>;
  /** Slow log-deviation from base for each commodity (mean reverting). */
  dev: Record<string, number>;
  hist: Record<string, number[]>;
  lastRoll: [number, number];
  rolls: number[];
  /** Parcels that paid out on the last roll, for map feedback. */
  lastYieldParcels: number[];
  carbonPrice: number;
  seasonal: Record<string, number[]>;
}

export interface ActiveEvent {
  id: string;
  untilDay: number;
  firm: number;
  fuel?: string;
}

export interface LogEntry {
  t: number;
  kind: 'info' | 'good' | 'warn' | 'bad' | 'event' | 'trade' | 'roll' | 'learn';
  text: string;
  firm?: number;
  x?: number;
  y?: number;
  learn?: string;
}

export interface TradeOffer {
  id: number;
  from: number;
  to: number;
  give: Record<string, number>;
  take: Record<string, number>;
  /** Cash paid by `from` to `to` (negative = `to` pays `from`). */
  cash: number;
  expiresDay: number;
  note: string;
}

export interface Truck {
  id: number;
  firm: number;
  kind: 'materials' | 'fuel' | 'goods' | 'crew';
  /** Tile indices along the road network. */
  path: number[];
  /** Progress along the path in tiles. */
  pos: number;
  speed: number;
  bld: number;
}

export interface Provenance {
  source: string;
  asOf: string;
  badge: 'LIVE' | 'DELAYED' | 'OFFLINE';
}

/** Market inputs captured once at game start so the sim stays deterministic. */
export interface MarketBaseline {
  mode: 'real' | 'fixed';
  fetchedAt: string;
  wholesaleUsdMWh: number;
  retailIndustrialCents: number;
  retailCommercialCents: number;
  commodities: Record<string, number>;
  /** Live GPU rental prices by chip id ($ per GPU-hour), when the GPU board answered. */
  chips?: Record<string, number>;
  seasonal: Record<string, number[]>;
  provenance: Record<string, Provenance>;
  /** Real hazards in effect at game start (NWS alerts, USGS quakes), Real-World Mode only. */
  liveEvents?: { event: string; label: string; source: string }[];
  /** The latest real-world wholesale price seen while playing (Real-World Mode), $/MWh. */
  liveWholesale?: number;
  /** Real conditions right now: local temperature (NWS) and US nuclear capacity offline (EIA). */
  conditions?: { tempC?: number; tempLabel?: string; nuclearOutagePct?: number; sources: string[] };
}

export interface GameConfig {
  seed: number;
  regionId: string;
  scenarioId: string;
  companyName: string;
  baseline: MarketBaseline;
  /** Simple or Pro. Absent in saves made before levels existed (played as Pro). */
  level?: Level;
  /** Land companies compete for parcels (new games from the menu; off in tutorials and labs). */
  landCompanies?: boolean;
}

export type Level = 'simple' | 'pro';

export interface UndoEntry {
  kind: 'build' | 'demolish' | 'road';
  uid?: number;
  type?: string;
  x: number;
  y: number;
  refund: number;
  tiles?: number[];
  snap?: Building;
}

export interface Outcome {
  status: 'playing' | 'won' | 'lost' | 'catastrophe' | 'timeup';
  winner: number;
  reason: string;
  day: number;
}

export interface GameState {
  version: number;
  cfg: GameConfig;
  rng: Rng;
  tick: number;
  map: MapState;
  parcels: Parcel[];
  buildings: Building[];
  nextUid: number;
  firms: Firm[];
  grid: GridState;
  footprint: FootprintState;
  market: MarketState;
  events: ActiveEvent[];
  log: LogEntry[];
  offers: TradeOffer[];
  trucks: Truck[];
  nextId: number;
  weather: { cloud: number; wind: number; tempNoise: number; hydro: number };
  /** Local pollution and land value overlays, one cell per tile, 0..255. */
  pollution: Uint8Array;
  landValue: Uint8Array;
  undo: UndoEntry[];
  redo: Command[];
  outcome: Outcome;
  tutorialStep: number;
  flags: Record<string, number>;
  /** Town growth (absent in saves from before towns grew: those stay full size). */
  town?: { size: number; milestone: number; outageSeen: number };
}

// ---------------------------------------------------------------- commands

export type Command =
  | { t: 'build'; firm: number; type: string; x: number; y: number }
  | { t: 'road'; firm: number; tiles: number[] }
  | { t: 'demolish'; firm: number; x: number; y: number }
  | { t: 'toggle'; firm: number; uid: number }
  | { t: 'bid'; firm: number; parcel: number; amount: number }
  | { t: 'sellParcel'; firm: number; parcel: number }
  | { t: 'interconnect'; firm: number; parcel: number; mw: number }
  | { t: 'loan'; firm: number; amount: number }
  | { t: 'research'; firm: number; tech: string | null }
  | { t: 'rdBudget'; firm: number; perDay: number }
  | { t: 'leaseMult'; firm: number; mult: number }
  | { t: 'ppa'; firm: number; mw: number; months: number }
  | { t: 'ccs'; firm: number; on: boolean }
  | { t: 'trade'; firm: number; symbol: string; qty: number }
  | { t: 'contract'; firm: number; symbol: string; qtyDay: number; months: number }
  | { t: 'future'; firm: number; symbol: string; qty: number; months: number }
  | { t: 'closeFuture'; firm: number; id: number }
  | { t: 'offer'; firm: number; to: number; give: Record<string, number>; take: Record<string, number>; cash: number }
  | { t: 'answerOffer'; firm: number; id: number; accept: boolean }
  | { t: 'embargo'; firm: number; target: number; on: boolean }
  | { t: 'alliance'; firm: number; target: number }
  | { t: 'pact'; firm: number }
  | { t: 'community'; firm: number; amount: number }
  | { t: 'undo'; firm: number }
  | { t: 'redo'; firm: number }
  | { t: 'tutorial'; step: number }
  | { t: 'waterDeal'; firm: number; qtyDay: number; months: number }
  | { t: 'rush'; firm: number; uid: number }
  | { t: 'buyGpus'; firm: number; chip: string; qty: number }
  | { t: 'sellGpus'; firm: number; chip: string; qty: number }
  | { t: 'gpuContract'; firm: number; chip: string; months: number }
  | { t: 'rivalOp'; firm: number; target: number; op: 'lobby' | 'poach' | 'cyber' | 'emp' }
  | { t: 'buyListing'; firm: number; parcel: number };

export interface CmdResult {
  ok: boolean;
  msg: string;
  cost?: number;
  uid?: number;
}

export const HOURS_PER_DAY = 24;
export const DAYS_PER_MONTH = 30;
export const DAYS_PER_YEAR = 360;
export const HIST_HOURS = 72;
export const START_YEAR = 2027;
