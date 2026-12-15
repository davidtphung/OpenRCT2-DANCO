// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The Chief of Staff: a built-in analyst that does the math on the player's business with the game's
// own formulas: what a project costs at today's material prices, how long permits and construction
// take, what it earns, payback and NPV, what contracts are worth, how the company is doing, and what the
// live markets say. Pure functions of GameState; no network. The same briefing is sent to the AI
// Chief of Staff (OpenRouter) as grounded context, so the AI reasons from real numbers.

import { leagueTable } from '../sim/league';
import { listings } from '../sim/land';
import { parcelName } from '../sim/build';
import { CHIPS, chipEconomics, gpuFleet, gpuRoom } from '../sim/gpus';
import {
  BAL,
  BState,
  BUILDINGS,
  DAYS_PER_MONTH,
  DAYS_PER_YEAR,
  bdef,
  buildCost,
  combineFx,
  dateLabel,
  dayOf,
  fmtTemp,
  goodPrice,
  hasTech,
  leaseRate,
  levelOf,
  makeEnv,
  netWorth,
  permitDaysFor,
  region as regionOf,
  townDemandFactor,
  townLabel,
  townSize,
  TECH,
  waterDealPrice,
  type BuildingDef,
  type GameState,
  type HallClass,
} from '../sim';

const HOURS_YEAR = DAYS_PER_YEAR * 24;

export const money = (v: number): string => {
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(0)}k`;
  return `${sign}$${a.toFixed(0)}`;
};

// ---------------------------------------------------------------- building lookup

const ALIASES: [RegExp, string][] = [
  [/security op|\bsoc\b|cyber ?(security|defen[cs]e)|hack/, 'soc'],
  [/harden|\bemp\b|surge|geomagnetic|solar storm|spare transformer/, 'hardening'],
  [/fire ?(station|dept|department|house)/, 'firestation'],
  [/hospital|clinic|medical|emergency room/, 'hospital'],
  [/water (treatment|cleaning)|wastewater|sewage|clean(ing)? water/, 'watertreatment'],
  [/school|education|classroom/, 'school'],
  [/community cent(er|re)|library/, 'communitycenter'],
  [/\bbus(es)?\b|transit|bus depot/, 'busdepot'],
  [/desal|water plant|fresh water/, 'desal'],
  [/direct air|\bdac\b|carbon (capture|removal) plant|capture plant/, 'dac'],
  [/\bgpu|ai (compute|hall|data)/, 'hall_gpu'],
  [/liquid/, 'hall_liquid'],
  [/data ?(hall|cent(er|re))|datacenter|\bhall\b/, 'hall_air'],
  [/dry cool|cooling|cooler|chiller/, 'cool_dry'],
  [/evap/, 'cool_evap'],
  [/peaker|peaking/, 'gaspeaker'],
  [/combined cycle|\bccgt\b|gas (plant|power|turbine)|\bgas\b/, 'gascc'],
  [/\bsmr\b|small modular/, 'smr'],
  [/nuclear|reactor/, 'nuclear'],
  [/solar|\bpv\b/, 'solar'],
  [/wind|turbine/, 'wind'],
  [/pumped/, 'pumpedhydro'],
  [/batter(y|ies) (plant|factory)|gigafactory/, 'batteryplant'],
  [/batter|storage|\bbess\b/, 'battery'],
  [/geotherm/, 'geothermal'],
  [/hydro|\bdam\b/, 'hydro'],
  [/coal/, 'coal'],
  [/substation/, 'substation'],
  [/steel ?mill/, 'steelmill'],
  [/\bfab\b|chip/, 'fab'],
  [/rack/, 'rackplant'],
  [/quantum/, 'quantumlab'],
  [/r ?& ?d|research lab|\blab\b/, 'rdlab'],
  [/\bmine\b|mining/, 'mine'],
];

/** The building a question is about, by name or common alias. */
export function findBuildingType(text: string): string | null {
  const q = text.toLowerCase();
  for (const d of BUILDINGS) if (q.includes(d.name.toLowerCase())) return d.id;
  for (const [re, id] of ALIASES) if (re.test(q) && BUILDINGS.some((d) => d.id === id)) return id;
  return null;
}

// ---------------------------------------------------------------- timelines

/** Days from now until a new building of this type would be online: permits, then construction. */
export function buildTimeline(s: GameState, type: string): { permitDays: number; buildDays: number; totalDays: number; onlineDate: string } {
  const def = bdef(type);
  const firm = s.firms[0]!;
  const permitDays = permitDaysFor(s, firm, def);
  const speed = Math.max(0.05, combineFx(s).buildSlow * levelOf(s).buildSpeed);
  const buildDays = Math.ceil(def.buildDays / speed);
  const totalDays = permitDays + buildDays;
  return { permitDays, buildDays, totalDays, onlineDate: dateLabel(s.tick + totalDays * 24) };
}

export interface ProjectStatus {
  name: string;
  stage: 'permits' | 'construction' | 'repair' | 'off';
  daysLeft: number;
  onlineDate: string;
  progress: number;
  paid: number;
}

/** The player's buildings that are not yet running, with an expected online date. */
export function projects(s: GameState): ProjectStatus[] {
  const out: ProjectStatus[] = [];
  const speed = Math.max(0.05, combineFx(s).buildSlow * levelOf(s).buildSpeed);
  for (const b of s.buildings) {
    if (b.firm !== 0 || b.state === BState.On) continue;
    const def = bdef(b.type);
    let daysLeft = 0;
    let stage: ProjectStatus['stage'];
    if (b.state === BState.Permit) {
      stage = 'permits';
      daysLeft = Math.ceil(b.days) + Math.ceil(def.buildDays / speed);
    } else if (b.state === BState.Build) {
      stage = 'construction';
      daysLeft = Math.ceil(b.days / speed);
    } else if (b.state === BState.Off) {
      stage = 'off';
    } else {
      stage = 'repair';
      daysLeft = Math.ceil(b.days);
    }
    out.push({ name: def.name, stage, daysLeft, onlineDate: stage === 'off' ? 'switched off' : dateLabel(s.tick + daysLeft * 24), progress: b.daysTotal > 0 ? 1 - b.days / b.daysTotal : 1, paid: b.paid });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

// ---------------------------------------------------------------- investment memo

export interface Memo {
  type: string;
  name: string;
  capex: number;
  cash: number;
  materials: number;
  materialLines: { symbol: string; qty: number; cost: number }[];
  timeline: ReturnType<typeof buildTimeline>;
  revenue: number;
  costs: number;
  net: number;
  paybackYears: number | null;
  roi: number;
  npv10: number;
  rate: number;
  assumptions: string[];
  note?: string;
}

function capacityFactor(s: GameState, def: BuildingDef, mc: number, price: number): number {
  const g = def.gen!;
  const res = regionOf(s.cfg.regionId).resource;
  switch (g.fuel) {
    case 'solar':
      return 0.12 + 0.18 * res.solar;
    case 'wind':
      return 0.15 + 0.3 * res.wind;
    case 'hydro':
      return 0.45 * g.availability;
    default:
      if (def.id === 'gaspeaker') return 0.08;
      return price > mc ? g.availability * (g.fuel === 'gas' ? 0.6 : 0.9) : g.availability * 0.2;
  }
}

function fuelPrice(s: GameState, fuel: string): number {
  const sym = fuel === 'gas' ? 'gas' : fuel === 'coal' ? 'coal' : fuel === 'nuclear' ? 'uranium' : null;
  return sym ? (s.market.prices[sym] ?? 0) : 0;
}

/**
 * An investment memo for building one `type` now: cost at today's material prices, timeline, a
 * steady-state year of cash flow, payback, ROI and a 10-year NPV at the game's loan rate. Estimates,
 * stated with their assumptions.
 */
export function investmentMemo(s: GameState, type: string): Memo {
  const def = bdef(type);
  const firm = s.firms[0]!;
  const cost = buildCost(s, firm, def);
  const timeline = buildTimeline(s, type);
  const price = s.grid.avgPrice || s.grid.price;
  const carbon = s.market.carbonPrice;
  const opex = def.opexDay * DAYS_PER_YEAR;
  const assumptions: string[] = [`average power price $${price.toFixed(0)}/MWh`, `a game year is ${DAYS_PER_YEAR} days`];
  let revenue = 0;
  let costs = opex;
  let note: string | undefined;

  if (def.gen) {
    const g = def.gen;
    const fp = fuelPrice(s, g.fuel);
    const mc = g.fuelPerMWh * fp + g.vom + g.ef * carbon;
    const cf = capacityFactor(s, def, mc, price);
    const mwh = g.mw * cf * HOURS_YEAR;
    const realised = def.id === 'gaspeaker' ? Math.max(price * 2.5, mc * 1.2) : g.fuel === 'solar' || g.fuel === 'wind' ? price * 0.9 : price;
    revenue = mwh * realised;
    costs += mwh * mc;
    assumptions.push(`${(cf * 100).toFixed(0)}% capacity factor (${(mwh / 1000).toFixed(0)} GWh a year)`, `running cost $${mc.toFixed(1)}/MWh (fuel, upkeep${g.ef > 0 ? `, carbon at $${carbon.toFixed(0)}/t` : ''})`);
  } else if (def.hall) {
    const c: HallClass = def.hall.class;
    const rate = leaseRate(s, firm, c, makeEnv(s));
    const occ = 0.85;
    revenue = def.hall.itMW * occ * 1000 * rate * 12;
    const pue = 1.3;
    costs += def.hall.itMW * occ * 0.9 * pue * HOURS_YEAR * price;
    assumptions.push(`${(occ * 100).toFixed(0)}% leased once tenants arrive`, `rent $${rate.toFixed(0)}/kW-month`, `power at PUE ${pue} including cooling`);
    note = 'Needs cooling (a Dry cooler yard is about $8M) and a substation. Tenants sign over months, not days.';
  } else if (def.storage) {
    const st = def.storage;
    const spread = price * 0.55;
    revenue = st.mwh * st.efficiency * spread * DAYS_PER_YEAR;
    assumptions.push(`one full cycle a day`, `buy-low/sell-high spread about $${spread.toFixed(0)}/MWh`);
    note = 'Batteries also keep halls running through outages, which protects lease income and reliability points.';
  } else if (def.quantum) {
    revenue = def.quantum.revenueDay * DAYS_PER_YEAR;
    costs += def.quantum.heliumDay * goodPrice(s, 'helium') * DAYS_PER_YEAR;
    note = 'Needs quiet land: keep heavy industry and transmission away.';
  } else if (def.process) {
    const outs = Object.entries(def.process.outputs).filter(([k]) => !k.startsWith('@'));
    revenue = outs.reduce((a, [k, q]) => a + q * goodPrice(s, k), 0) * DAYS_PER_YEAR;
    costs += Object.entries(def.process.inputs).reduce((a, [k, q]) => a + q * goodPrice(s, k), 0) * DAYS_PER_YEAR;
    if (def.mw) costs += def.mw * 0.8 * HOURS_YEAR * price;
    if (def.capture) {
      revenue += def.capture * (def.removalPremium ?? 0) * DAYS_PER_YEAR;
      assumptions.push(`removal credits earn $${def.removalPremium ?? 0}/t on top of the $${(s.market.prices['carbon'] ?? 0).toFixed(0)}/t carbon price`);
      note = `Removes about ${((def.capture * DAYS_PER_YEAR) / 1000).toFixed(0)} kt of CO2 a year from the Global Footprint. Runs on ${def.mw} MW: on fossil power it emits much of what it captures.`;
    } else if (def.desal) {
      revenue += def.desal * 0.9 * waterDealPrice(s) * DAYS_PER_YEAR;
      assumptions.push(`90% of the water sold to the town at $${waterDealPrice(s).toLocaleString('en-US')}/acre-foot under a supply deal`);
      note = 'Sign the deal in the Town window once the plant runs. Delivering it in full also raises public opinion, which speeds up every permit.';
    } else if (outs.length === 0) note = "Output depends on the resource under the parcel (it triples the parcel's market-roll yield).";
    assumptions.push('goods sold at today’s market prices');
  } else if (def.cyberShield || def.hazardShield) {
    note = def.cyberShield
      ? `Insurance, not income: cyberattacks on your plants and halls do ${Math.round(def.cyberShield * 100)}% less harm (a hit can take half your compute offline for days). Pair it with Zero-trust OT security research.`
      : `Insurance, not income: solar storms and EMPs do ${Math.round((def.hazardShield ?? 0) * 100)}% less damage to your electronics, other disasters 15% less. Pair it with EMP and geomagnetic hardening research.`;
  } else if (def.service) {
    note = `An investment in the town, not an earner: about +${def.opinion ?? 0} public opinion (permits get faster as opinion rises) and ${Math.round((def.growth ?? 0) * 100)}% faster town growth (more demand for your power).${def.damageCut ? ` Cuts storm, fire and flood damage to your sites by ${Math.round(def.damageCut * 100)}%.` : ''}${def.pollutionCut ? ` Cuts pollution complaints by ${Math.round(def.pollutionCut * 100)}%.` : ''}`;
  } else {
    note =
      def.id === 'substation'
        ? `An enabler, not an earner: it connects up to ${def.substationMW ?? 200} MW of your parcel to the grid. Without it nothing on the parcel can import or export.`
        : 'An enabler: it earns nothing directly but unlocks or protects other income.';
  }

  const needs: string[] = [];
  if (def.requires?.tech && !hasTech(s, firm, def.requires.tech)) needs.push(`research ${TECH[def.requires.tech]?.name ?? def.requires.tech} first`);
  if (def.requires?.river) needs.push('a parcel on a river');
  if (def.requires?.heat) needs.push('a parcel with good geothermal heat');
  if (def.requires?.yield) needs.push(`a parcel with ${def.requires.yield.join(' or ')} underground`);
  if (needs.length) note = `Needs ${needs.join(', ')}.${note ? ` ${note}` : ''}`;

  const net = revenue - costs;
  const rate = BAL.interestRate;
  const startYears = timeline.totalDays / DAYS_PER_YEAR;
  let npv10 = -cost.total;
  for (let y = 1; y <= 10; y++) npv10 += net / Math.pow(1 + rate, y + startYears);
  return {
    type,
    name: def.name,
    capex: cost.total,
    cash: cost.cash,
    materials: cost.materials,
    materialLines: cost.lines.filter((l) => l.cost > 0).map((l) => ({ symbol: l.symbol, qty: l.qty - l.inStock, cost: l.cost })),
    timeline,
    revenue,
    costs,
    net,
    paybackYears: net > 0 ? cost.total / net : null,
    roi: cost.total > 0 ? net / cost.total : 0,
    npv10,
    rate,
    assumptions,
    note,
  };
}

export function memoText(m: Memo): string {
  const lines = [
    `${m.name}: ${money(m.capex)} all-in (${money(m.cash)} equipment + ${money(m.materials)} materials${m.materialLines.length ? `: ${m.materialLines.map((l) => `${l.symbol} ${money(l.cost)}`).join(', ')}` : ''}).`,
    `Timeline: ${m.timeline.permitDays} days of permits + ${m.timeline.buildDays} days of construction = online about ${m.timeline.onlineDate} (${m.timeline.totalDays} days).`,
  ];
  if (m.revenue > 0 || m.costs > 0) {
    lines.push(
      `A typical year once running: revenue ${money(m.revenue)} - costs ${money(m.costs)} = ${money(m.net)} a year.`,
      m.paybackYears !== null
        ? `Payback ${m.paybackYears.toFixed(1)} years after it starts (${(m.roi * 100).toFixed(1)}% a year on the money). 10-year NPV at your ${(m.rate * 100).toFixed(0)}% loan rate: ${money(m.npv10)} (${m.npv10 >= 0 ? 'creates value' : 'destroys value at these prices'}).`
        : 'At today’s prices it does not pay for itself on its own.',
      `Assumes ${m.assumptions.join('; ')}.`,
    );
  }
  if (m.note) lines.push(m.note);
  return lines.join('\n');
}

/** Ranks every building the player can build by 10-year NPV. */
export function bestBets(s: GameState, n = 3): Memo[] {
  const firm = s.firms[0]!;
  return BUILDINGS.filter((d) => (d.gen || d.hall || d.storage || d.quantum || d.capture || d.desal) && (!d.requires?.tech || hasTech(s, firm, d.requires.tech)) && !d.requires?.river && !d.requires?.yield)
    .map((d) => investmentMemo(s, d.id))
    .filter((m) => m.paybackYears !== null)
    .sort((a, b) => b.npv10 - a.npv10)
    .slice(0, n);
}

// ---------------------------------------------------------------- the company

export function returnsText(s: GameState): string {
  const f = s.firms[0]!;
  const h = f.history;
  const lines: string[] = [];
  lines.push(`Cash ${money(f.cash)}, loan ${money(f.loan)}, net worth ${money(netWorth(s, f))}.`);
  const last = h[h.length - 1];
  if (last) {
    const net = last.revenue - last.expenses;
    lines.push(`Last month: revenue ${money(last.revenue)} - expenses ${money(last.expenses)} = ${money(net)}${last.capex ? `, plus ${money(last.capex)} invested` : ''}.`);
    const yr = h.slice(-12);
    const rev = yr.reduce((a, r) => a + r.revenue, 0);
    const exp = yr.reduce((a, r) => a + r.expenses, 0);
    if (yr.length > 1) lines.push(`Last ${yr.length} months: revenue ${money(rev)}, expenses ${money(exp)}, operating profit ${money(rev - exp)} (margin ${rev > 0 ? (((rev - exp) / rev) * 100).toFixed(0) : '0'}%).`);
    if (net < 0 && f.cash > 0) lines.push(`Runway: at last month's loss, cash lasts about ${Math.floor(f.cash / -net)} months.`);
  } else {
    lines.push('No full month on the books yet.');
  }
  const plants = Object.entries(f.stats.plants).filter(([, p]) => p.capex > 0);
  for (const [fuel, p] of plants) {
    const margin = p.revenue - p.fuelCost - p.om;
    lines.push(`${fuel} plants: earned ${money(margin)} after fuel and upkeep on ${money(p.capex)} invested (${p.capex > 0 ? ((margin / p.capex) * 100).toFixed(0) : 0}% paid back).`);
  }
  return lines.join('\n');
}

export function assetsText(s: GameState): string {
  const f = s.firms[0]!;
  const lines: string[] = [];
  const mine = s.parcels.filter((p) => p.owner === 0);
  const subs = new Map<number, number>();
  for (const b of s.buildings) if (b.firm === 0 && b.type === 'substation' && b.state === BState.On) subs.set(b.parcel, (subs.get(b.parcel) ?? 0) + (bdef(b.type).substationMW ?? 200));
  lines.push(mine.length ? `Land: ${mine.length} parcel(s): ${mine.slice(0, 6).map((p) => `#${p.id} (${p.gridMW} MW allotment, ${subs.get(p.id) ?? 0} MW of substations online)`).join('; ')}.` : 'Land: none yet.');
  const groups = new Map<string, { n: number; mw: number; on: number }>();
  for (const b of s.buildings) {
    if (b.firm !== 0) continue;
    const d = bdef(b.type);
    const g = groups.get(d.name) ?? { n: 0, mw: 0, on: 0 };
    g.n++;
    if (b.state === BState.On) g.on++;
    g.mw += d.gen?.mw ?? d.hall?.itMW ?? d.storage?.mw ?? 0;
    groups.set(d.name, g);
  }
  lines.push(groups.size ? `Facilities: ${[...groups].map(([k, g]) => `${g.n}x ${k}${g.mw ? ` (${g.mw.toFixed(0)} MW)` : ''}${g.on < g.n ? `, ${g.n - g.on} not yet running` : ''}`).join('; ')}.` : 'Facilities: none yet.');
  lines.push(`Power right now: load ${f.live.loadMW.toFixed(0)} MW, own generation ${f.live.genMW.toFixed(0)} MW, importing ${f.live.importMW.toFixed(0)} MW, exporting ${f.live.exportMW.toFixed(0)} MW.`);
  const inv = Object.entries(f.inv).filter(([, q]) => q >= 0.5);
  if (inv.length) {
    const total = inv.reduce((a, [k, q]) => a + q * goodPrice(s, k), 0);
    lines.push(`Inventory worth ${money(total)}: ${inv.slice(0, 8).map(([k, q]) => `${q >= 100 ? Math.round(q).toLocaleString('en-US') : q.toFixed(1)} ${k}`).join(', ')}.`);
  }
  return lines.join('\n');
}

export function contractsText(s: GameState): string {
  const f = s.firms[0]!;
  const day = dayOf(s.tick);
  const price = s.grid.avgPrice || s.grid.price;
  const lines: string[] = [];
  if (f.ppaMW > 0 && f.ppaUntilDay > day) {
    const months = (f.ppaUntilDay - day) / DAYS_PER_MONTH;
    const covered = Math.min(f.ppaMW, Math.max(f.live.importMW, 0));
    const delta = price - f.ppaPrice;
    lines.push(
      `Power contract: ${f.ppaMW} MW fixed at $${f.ppaPrice.toFixed(2)}/MWh until ${dateLabel(f.ppaUntilDay * 24)} (${months.toFixed(0)} months left). Market average is $${price.toFixed(2)}, so you ${delta >= 0 ? 'save' : 'overpay'} $${Math.abs(delta).toFixed(2)}/MWh: about ${money(Math.abs(delta) * covered * DAYS_PER_MONTH * 24)} a month at today's ${covered.toFixed(0)} MW of covered imports.`,
    );
  } else {
    lines.push(`Power: bought at the hourly index price (no fixed-price contract). A new contract would fix it at about $${(price * 1.08).toFixed(2)}/MWh.`);
  }
  for (const c of f.contracts) {
    if (c.untilDay <= day) continue;
    const mkt = goodPrice(s, c.symbol);
    const mtm = (mkt - c.price) * c.qtyDay * DAYS_PER_MONTH;
    lines.push(`Supply contract: ${c.qtyDay} ${c.symbol}/day at ${money(c.price)} until ${dateLabel(c.untilDay * 24)}; market is ${money(mkt)}, worth ${money(mtm)} a month to you.`);
  }
  for (const fu of f.futures) {
    const mkt = goodPrice(s, fu.symbol);
    lines.push(`Futures: ${fu.qty > 0 ? 'long' : 'short'} ${Math.abs(fu.qty)} ${fu.symbol} from ${money(fu.entry)}, now ${money(mkt)}: ${money((mkt - fu.entry) * fu.qty)} unrealised, expires ${dateLabel(fu.expiresDay * 24)}.`);
  }
  const env = makeEnv(s);
  for (const c of ['air', 'liquid', 'gpu'] as HallClass[]) {
    const mw = f.leasedMW[c];
    if (mw <= 0.05) continue;
    const rate = leaseRate(s, f, c, env);
    lines.push(`Tenant leases (${c}): ${mw.toFixed(1)} MW at $${rate.toFixed(0)}/kW-month = ${money(mw * 1000 * rate)} a month.`);
  }
  if (lines.length === 1 && !f.contracts.length) lines.push('No supply contracts, futures or tenant leases yet.');
  return lines.join('\n');
}

export function projectsText(s: GameState): string {
  const ps = projects(s);
  if (!ps.length) return 'Nothing under construction. Every building you own is running.';
  return ps
    .slice(0, 8)
    .map((p) => (p.stage === 'off' ? `${p.name}: switched off.` : `${p.name}: in ${p.stage}, ${p.daysLeft} days to go, online about ${p.onlineDate} (${money(p.paid)} spent).`))
    .join('\n');
}

export function marketsText(s: GameState): string {
  const p = s.market.prices;
  const prov = s.cfg.baseline.provenance;
  const fixed = s.cfg.baseline.mode === 'fixed';
  const src = (k: string) => (!fixed && prov[k] ? ` [${prov[k]!.badge}: ${prov[k]!.source.split(/[,(]/)[0]!.trim()}]` : '');
  const lines = [
    `Power now $${s.grid.price.toFixed(0)}/MWh (set by ${s.grid.marginalFuel}), average $${(s.grid.avgPrice || s.grid.price).toFixed(0)}/MWh${src('wholesale')}. Carbon $${s.market.carbonPrice.toFixed(0)}/t.`,
    `Fuel: gas $${(p['gas'] ?? 0).toFixed(2)}/MMBtu${src('gas')}, coal ${money(p['coal'] ?? 0)}/t, uranium ${money(p['uranium'] ?? 0)}.`,
    `Materials: steel ${money(p['steel'] ?? 0)}/t${src('steel')}, copper ${money(p['copper'] ?? 0)}/t${src('copper')}, aluminum ${money(p['aluminum'] ?? 0)}/t, silicon ${money(p['silicon'] ?? 0)}.`,
    `Compute: GPU rental $${(p['gpu'] ?? 0).toFixed(2)}/GPU-hour${src('gpu')}.`,
  ];
  const c = s.cfg.baseline.conditions;
  if (c?.tempC !== undefined) lines.push(`Live weather at game start: ${fmtTemp(c.tempC)}${c.tempLabel ? `, ${c.tempLabel}` : ''}.`);
  if (c?.nuclearOutagePct !== undefined) lines.push(`US nuclear capacity offline: ${c.nuclearOutagePct.toFixed(1)}% (EIA).`);
  lines.push(s.cfg.baseline.mode === 'fixed' ? 'Data: Fixed Scenario (repeatable prices, not live).' : `Data: Real-World, fetched ${s.cfg.baseline.fetchedAt.slice(0, 16).replace('T', ' ')} UTC.`);
  return lines.join('\n');
}

export function cityText(s: GameState): string {
  const size = townSize(s);
  return `${regionOf(s.cfg.regionId).town}: ${townLabel(size)} (${Math.round(size * 100)}% grown). Town power demand is ${(townDemandFactor(s) * 100).toFixed(0)}% of a full city's. Public opinion of you: ${s.firms[0]!.opinion.toFixed(0)}/100 (it speeds or slows every permit).`;
}

/** Where you stand against every rival, and the land on offer from land companies. */
export function competitionText(s: GameState): string {
  const rows = leagueTable(s);
  const lines = rows.map((r, i) => `${i + 1}. ${r.name}${r.kind === 'you' ? ' (you)' : r.kind === 'land' ? ' (land company)' : ''}: ${r.vp} VP, net worth ${money(r.netWorth)}, power ${r.powerMW.toFixed(0)} MW, compute ${r.computeMW.toFixed(0)} MW, land ${r.parcels} parcels / ${r.gridMW} MW`);
  const ls = listings(s).filter((p) => p.owner !== 0).slice(0, 4);
  const sale = ls.length
    ? `Listed for resale: ${ls.map((p) => `${parcelName(p)} (${p.gridMW + p.queueMW} MW) ${money(p.listing!.price)} from ${s.firms[p.owner]!.short}${s.buildings.some((b) => b.parcel === p.id) ? ', substation included' : ''}`).join('; ')}.`
    : 'No parcels listed for resale right now.';
  return [...lines, sale].join('\n');
}

// ---------------------------------------------------------------- briefing and routing

/** The compute market and the firm's own chips. */
export function computeText(s: GameState): string {
  const f = s.firms[0]!;
  const room = gpuRoom(s, 0);
  const rows = CHIPS.map((c) => ({ c, e: chipEconomics(s, c.id, f) }));
  const best = rows.reduce((a, b) => (b.e.perMWHour > a.e.perMWHour ? b : a));
  const lines = rows.map(
    ({ c, e }) =>
      `${c.short}: $${e.rent.toFixed(2)}/GPU-hr, ${(e.util * 100).toFixed(0)}% busy, ${money(e.price)} installed, ${c.kw} kW (${e.chipsPerMW} per MW), earns ${money(e.perMWHour * 720)} per MW a month, payback ${Number.isFinite(e.paybackMonths) && e.paybackMonths < 120 ? `${e.paybackMonths.toFixed(0)} months` : 'never'}, delivery ${c.leadDays}+ days`,
  );
  const fleet = gpuFleet(s, 0);
  const own = fleet.length
    ? fleet.map((r) => `${r.chip.short}: ${r.installed.toLocaleString('en-US')} installed${r.onOrder ? `, ${r.onOrder.toLocaleString('en-US')} on order` : ''}${r.underContract ? `, ${r.underContract.toLocaleString('en-US')} on contract at $${(r.contractPrice ?? 0).toFixed(2)}` : ''}, worth ${money(r.value)} used`).join('\n')
    : 'You own no chips. AI compute hall space is leased to tenants who bring their own.';
  const hall = room.cap > 0 ? `AI hall space ${room.cap.toFixed(0)} MW: your chips ${room.own.toFixed(1)} MW, tenants ${room.tenants.toFixed(1)} MW, empty ${room.free.toFixed(1)} MW.` : 'No AI compute hall yet: research AI compute halls, then build one, before buying chips.';
  const tip = room.free >= 1 && f.techs.includes('gpu-halls') ? `Best use of the empty space: ${best.c.short}s (${money(best.e.perMWHour * 720)} per MW a month). Leasing the same space to tenants earns far less but needs no chips.` : `Best chip per megawatt today: ${best.c.short}.`;
  return [...lines, hall, own, `GPU rent this month so far: ${money(f.ledger.gpuRent ?? 0)}.`, tip].join('\n');
}

export function chiefBriefing(s: GameState): string {
  const bets = bestBets(s, 3);
  return [
    `CHIEF OF STAFF BRIEFING, ${dateLabel(s.tick)}`,
    'THE COMPANY',
    returnsText(s),
    'ASSETS',
    assetsText(s),
    'PROJECTS',
    projectsText(s),
    'CONTRACTS',
    contractsText(s),
    'MARKETS',
    marketsText(s),
    'COMPUTE AND CHIPS',
    computeText(s),
    'COMPETITION',
    competitionText(s),
    'THE TOWN',
    cityText(s),
    'BEST NEW INVESTMENTS AT TODAY’S PRICES (10-year NPV)',
    bets.length ? bets.map((m, i) => `${i + 1}. ${m.name}: ${money(m.capex)}, online ${m.timeline.onlineDate}, ${money(m.net)}/yr, payback ${m.paybackYears!.toFixed(1)} yrs, NPV ${money(m.npv10)}`).join('\n') : 'Nothing pays back at today’s prices.',
  ].join('\n');
}

/** A built-in, exact answer when the question is about numbers the game knows. Null otherwise. */
export function chiefAnswer(s: GameState, question: string): string | null {
  const q = question.toLowerCase();
  const type = findBuildingType(q);
  const asksMoney = /payback|roi|return|worth|profit|npv|irr|pay off|pays|earn|make money|invest|should i build|cost|how much|price of|budget/.test(q);
  const asksTime = /how long|when|timeline|online|finish|permit|construction|schedule|eta|days|ready/.test(q);
  if (type && (asksMoney || asksTime || /build|should/.test(q))) return memoText(investmentMemo(s, type));
  if (/best (investment|bet|thing|build)|what should i build|where should i invest|highest return|most profitable/.test(q)) {
    const bets = bestBets(s, 3);
    return bets.length ? `At today's prices, ranked by 10-year NPV:\n${bets.map((m, i) => `${i + 1}. ${m.name}: ${money(m.capex)}, online ${m.timeline.onlineDate}, ${money(m.net)} a year, payback ${m.paybackYears!.toFixed(1)} years`).join('\n')}` : 'Nothing pays back on its own at today’s prices. Look at Trade or wait for prices to move.';
  }
  if (/\b(gpu|chip|a100|h100|h200|b200|b300|accelerator)s?\b|compute market|gpu.?hours?/.test(q)) return computeText(s);
  if (/rival|competitor|competition|league|rank|standings|who is (winning|ahead)|land compan|fenwick|gridstone|listing|resale|shovel.?ready/.test(q)) return competitionText(s);
  if (/contract|ppa|lease|tenant|hedge|future|supply deal/.test(q)) return contractsText(s);
  if (asksTime || /under construction|projects|building now|in progress/.test(q)) return projectsText(s);
  if (/how am i doing|profit|revenue|cash|money|runway|finances|p&l|earnings|returns?|margin|net worth|loan|debt/.test(q)) return returnsText(s);
  if (/market|price|steel|copper|gas|commodit|gpu|carbon|uranium|aluminum|material|weather|temperature/.test(q)) return marketsText(s);
  if (/town|city|population|opinion|grow/.test(q)) return cityText(s);
  if (/asset|facilit|what do i own|my (land|parcels|buildings|plants)|inventory|portfolio/.test(q)) return assetsText(s);
  if (/brief|summary|status|overview|report/.test(q)) return chiefBriefing(s);
  return null;
}
