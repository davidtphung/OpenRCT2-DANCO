// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Industry: everything that uses power to make money. Data halls (IT load,
// cooling, thermal trips, tenants and SLAs), process plants (mines and
// factories that turn inputs into goods) and quantum labs (tiny load, huge
// value, fragile). The grid module decides how much of each load class is
// served; this module turns that into heat, uptime, output and revenue.

import { BAL, bdef, COMMODITY, TECH } from './data';
import { derived, touch } from './derived';
import { classIndex, consume, newFirmTick, type Env, type FirmTick } from './grid';
import { logEvent } from './log';
import { gpuHour, OPEX_SHARE, ownGpuMW } from './gpus';
import type { Firm, GameState, HallClass } from './types';

const HALL_CLASSES: HallClass[] = ['air', 'liquid', 'gpu'];
const COOL_FACTOR: Record<HallClass, number> = { air: 1, liquid: 0.6, gpu: 0.5 };
/** Regional new-lease demand, MW of IT per day, by hall class. */
const LEASE_RATE: Record<HallClass, number> = { air: 0.35, liquid: 0.7, gpu: 1.6 };

export function leaseRate(state: GameState, firm: Firm, c: HallClass, env: Env): number {
  // AI compute halls are priced off the GPU rental market (live from Vast.ai when available), damped by half.
  const gpu = c === 'gpu' ? Math.max(0.5, Math.min(2, 1 + 0.5 * ((state.market.prices.gpu ?? 2.2) / (state.market.base.gpu ?? 2.2) - 1))) : 1;
  return BAL.leaseUsdKwMonth[c] * firm.leaseMult * (0.85 + 0.15 * env.region.computeDemand) * gpu;
}

/** Work out what each firm's sites want to draw this hour. */
export function firmDemand(state: GameState, f: number, env: Env): FirmTick {
  const firm = state.firms[f]!;
  const d = derived(state)[f]!;
  const ft = newFirmTick();
  if (!firm.alive) return ft;

  // --- data halls
  let it = 0;
  let heat = 0;
  const ownMW = ownGpuMW(firm);
  for (const c of HALL_CLASSES) {
    // AI hall space taken by the firm's own chips is not available to tenants.
    const cap = c === 'gpu' ? Math.max(0, d.hallCap.gpu - ownMW) : d.hallCap[c];
    if (firm.leasedMW[c] > cap) firm.leasedMW[c] = cap;
    const load = firm.dcTripped ? 0 : firm.leasedMW[c] * 0.9 + (cap - firm.leasedMW[c]) * 0.06;
    it += load;
    heat += load * COOL_FACTOR[c];
  }
  if (ownMW > 0 && !firm.dcTripped) {
    const g = gpuHour(state, firm, Math.max(0, d.hallCap.gpu - firm.leasedMW.gpu), env.fx.computeDemand);
    it += g.itMW;
    heat += g.itMW * COOL_FACTOR.gpu;
    ft.gpuRev = g.revenue;
    ft.gpuOpex = g.opex;
    ft.gpuBusyMW = g.busyMW;
  } else if (ownMW > 0) ft.gpuOpex = gpuHour(state, firm, 0, 1).opex;
  ft.itMW = it;
  ft.heatMW = heat;

  // --- water budget (cooling + process water); beyond twice the firm's rights, operations are throttled
  const rightsHour = (d.waterRights * env.fx.waterMult) / 24;
  let procWater = 0;
  for (const b of d.procs) procWater += (bdef(b.type).process?.waterDay ?? 0) / 24;

  // --- cooling plants: most efficient first
  const coolers = d.coolers.map((b) => bdef(b.type).cooling!).sort((a, b) => a.overhead - b.overhead);
  let remaining = heat;
  let coolWater = 0;
  let coolPower = 0;
  let coolCap = 0;
  let evapCap = 0;
  const free = env.tempC < 18 ? 1 - d.fx.freeCooling : 1;
  for (const c of coolers) {
    const derate = c.waterPerMWh > 0 ? 1 : Math.max(0.5, 1 - 0.015 * Math.max(0, env.tempC - 32));
    const cap = c.mwt * derate;
    coolCap += cap;
    if (c.waterPerMWh > 0) evapCap += cap;
    const h = Math.min(cap, remaining);
    remaining -= h;
    coolPower += h * (c.overhead + c.hotPenalty * Math.max(0, env.tempC - 25)) * free;
    coolWater += h * c.waterPerMWh;
  }
  const need = procWater + coolWater;
  ft.waterUse = need;
  ft.waterFrac = need > 2 * rightsHour && need > 0 ? (2 * rightsHour) / need : 1;
  ft.coolCapMW = coolCap - evapCap * (1 - ft.waterFrac);
  ft.coolPowerMW = coolPower;
  ft.req[classIndex('critical')]! += it * 1.06;
  ft.req[classIndex('cooling')]! += coolPower;

  // --- everything else with a plain MW draw
  for (const b of d.labs) ft.req[classIndex('critical')]! += bdef(b.type).mw ?? 0;
  for (const b of d.procs) ft.req[classIndex(bdef(b.type).load)]! += bdef(b.type).mw ?? 0;
  for (const b of d.misc) ft.req[classIndex(bdef(b.type).load)]! += bdef(b.type).mw ?? 0;
  return ft;
}

/** Apply the hour's power allocation: hall temperature, uptime, production and revenue. */
export function applyIndustry(state: GameState, f: number, ft: FirmTick, env: Env): void {
  const firm = state.firms[f]!;
  if (!firm.alive) return;
  const d = derived(state)[f]!;
  const gridCrit = ft.served[classIndex('critical')] ?? 1;
  const fCool = ft.served[classIndex('cooling')] ?? 1;
  // Halls carry about two hours of battery (UPS) for their IT load. It rides through short
  // dips but not long shortages, and it does not run the cooling plants.
  const upsCap = (d.hallCap.air + d.hallCap.liquid + d.hallCap.gpu) * 2;
  let fCrit = gridCrit;
  if (gridCrit < 0.999 && ft.itMW > 0) {
    const need = ft.itMW * 1.06 * (1 - gridCrit);
    const use = Math.min(need, firm.ups);
    firm.ups -= use;
    fCrit = gridCrit + (need > 0 ? (use / need) * (1 - gridCrit) : 0);
  } else firm.ups = Math.min(upsCap, firm.ups + upsCap * 0.25);
  if (firm.ups > upsCap) firm.ups = upsCap;
  const cyber = env.fx.cyber[f] ?? 1;
  const live = firm.live;

  // --- hall thermal state (the failure cascade: power shortfall -> cooling loss -> heat -> trip -> SLA breach)
  // Chronic shortage of cooling capacity makes servers throttle (partial outage). An acute loss of
  // cooling power makes the halls heat up fast; past 40 C they trip offline until they cool below 30 C.
  const hallsExist = d.halls.length > 0;
  let thermalAvail = 1;
  if (hallsExist) {
    const heatNow = ft.heatMW * fCrit;
    const capNow = ft.coolCapMW;
    if (heatNow > capNow + 1e-6) thermalAvail = capNow / heatNow;
    const coolingLost = heatNow > 0.01 && fCool < 0.6;
    if (coolingLost) firm.dcTemp += 8 * (1 - fCool);
    else firm.dcTemp += (24 + 8 * (1 - thermalAvail) - firm.dcTemp) * 0.35;
    firm.dcTemp = Math.min(60, firm.dcTemp);
    if (!firm.dcTripped && firm.dcTemp > 40) {
      firm.dcTripped = true;
      logEvent(state, 'bad', `${firm.name}: data halls tripped on over-temperature because the cooling plants lost power. Tenants are offline until the halls cool below 30 C.`, { firm: f, learn: 'sla' });
    } else if (firm.dcTripped && firm.dcTemp < 30) {
      firm.dcTripped = false;
      logEvent(state, 'good', `${firm.name}: data halls are back online.`, { firm: f });
    }
  } else {
    firm.dcTemp = 24;
    firm.dcTripped = false;
  }
  const avail = firm.dcTripped ? 0 : fCrit * cyber * thermalAvail;
  if (hallsExist) firm.live.coolShort = thermalAvail < 0.999 ? 1 - thermalAvail : 0;

  // --- leases and spot compute
  let leased = 0;
  let revenue = 0;
  for (const c of HALL_CLASSES) {
    const mw = firm.leasedMW[c];
    if (mw <= 0 && d.hallCap[c] <= 0) continue;
    const rate = leaseRate(state, firm, c, env);
    leased += mw;
    revenue += (mw * 1000 * rate * avail) / 720;
    // Spare capacity produces tradeable compute credits (MW-days) instead of sitting idle.
    const spare = (d.hallCap[c] - mw) * avail;
    if (spare > 0) firm.inv.compute = (firm.inv.compute ?? 0) + spare / 24;
  }
  if (revenue > 0) {
    firm.cash += revenue;
    firm.ledger.leases += revenue;
  }
  if (leased > 0) {
    firm.stats.itServed += leased * avail;
    firm.stats.itDemand += leased;
    firm.stats.computeMWmonths += (leased * avail) / 720;
  }
  if (ft.gpuRev > 0 || ft.gpuOpex > 0) {
    const rent = ft.gpuRev * avail;
    const cost = ft.gpuOpex + rent * OPEX_SHARE;
    firm.cash += rent - cost;
    firm.ledger.gpuRent = (firm.ledger.gpuRent ?? 0) + rent;
    firm.ledger.maintenance += cost;
    firm.stats.computeMWmonths += (ft.gpuBusyMW * avail) / 720;
  }
  for (const b of d.halls) b.eff = avail;
  for (const b of d.coolers) b.eff = fCool;

  // --- process plants (mines and factories)
  const strike = env.fx.strike[f] ?? 1;
  let materials = 0;
  for (const b of d.procs) {
    const def = bdef(b.type);
    const proc = def.process!;
    const eff = (ft.served[classIndex(def.load)] ?? 1) * ft.waterFrac * env.fx.industryMult * strike;
    b.eff = eff;
    b.why = eff < 0.5 ? (strike < 1 ? 'strike' : ft.waterFrac < 1 ? 'water shortage' : 'power shortage') : undefined;
    if (eff <= 0) continue;
    for (const [sym, qty] of Object.entries(proc.inputs)) materials += consume(state, firm, sym, (qty / 24) * eff * d.fx.inputMult, 1.03);
    const boost = def.cat === 'mining' ? d.fx.mineOutput : 1;
    for (const [symRaw, qty] of Object.entries(proc.outputs)) {
      let sym = symRaw;
      let amount = (qty / 24) * eff * boost;
      if (symRaw === '@yield') {
        const p = state.parcels[b.parcel];
        if (!p?.yield) continue;
        sym = p.yield;
        amount = ((p.yieldQty * 3) / 24) * eff * boost;
      }
      firm.inv[sym] = (firm.inv[sym] ?? 0) + amount;
      firm.stats.goodsValueM += (amount * (state.market.prices[sym] ?? 0)) / 1e6;
    }
  }
  if (materials > 0) firm.ledger.materials += materials;

  // --- quantum labs: any dip in critical power ruins coherence and starts a long cool-down
  for (const b of d.labs) {
    const q = bdef(b.type).quantum!;
    if (gridCrit < 0.999) {
      if ((b.cooldown ?? 0) <= 0) logEvent(state, 'bad', `${firm.name}: a quantum lab lost power. Its refrigerators need ${q.cooldownDays} days to cool back down.`, { firm: f, x: b.x, y: b.y, learn: 'quantum-lab' });
      b.cooldown = q.cooldownDays;
    }
    if ((b.cooldown ?? 0) > 0) {
      b.cooldown = (b.cooldown ?? 0) - 1 / 24;
      b.eff = 0;
      b.why = 'cooling down after a power loss';
      continue;
    }
    const eff = (b.quality ?? 1) * cyber;
    b.eff = eff;
    b.why = (b.quality ?? 1) < 0.7 ? 'vibration or electromagnetic noise nearby' : undefined;
    const rev = (q.revenueDay / 24) * eff;
    firm.cash += rev;
    firm.ledger.quantum += rev;
  }
  for (const b of d.misc) b.eff = ft.served[classIndex(bdef(b.type).load)] ?? 1;

  // --- water: use beyond the firm's rights is bought at the market price
  const rightsHour = (d.waterRights * env.fx.waterMult) / 24;
  const use = ft.waterUse * ft.waterFrac;
  if (use > rightsHour) {
    const cost = (use - rightsHour) * (state.market.prices.water ?? 0);
    firm.cash -= cost;
    firm.ledger.water += cost;
  }
  live.itMW = ft.itMW * avail;
  live.heatMW = ft.heatMW;
  live.coolMW = ft.coolCapMW;
  live.pue = ft.itMW > 0.01 ? (ft.itMW * 1.06 + ft.coolPowerMW) / ft.itMW : 0;
  live.waterUse = use * 24;
  live.waterRights = rightsHour * 24;
  live.workers = d.workers;
}

/** Once per game day: payroll, upkeep, research, helium, site emissions, auto-selling and new leases. */
export function dailyIndustry(state: GameState, env: Env): void {
  const D = derived(state);
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    const d = D[firm.id]!;
    const wages = d.workers * BAL.wageDay;
    firm.cash -= wages + d.opexDay;
    firm.ledger.wages += wages;
    firm.ledger.maintenance += d.opexDay;

    // research
    if (firm.researching) {
      const tech = TECH[firm.researching];
      if (!tech) firm.researching = null;
      else {
        const spend = Math.max(0, Math.min(firm.rdBudgetDay, Math.max(0, firm.cash)));
        firm.cash -= spend;
        firm.ledger.research += spend;
        firm.researchPts += (spend / 1000) * (1 + 0.3 * Math.min(3, d.rdLabs));
        if (firm.researchPts >= tech.cost) {
          firm.researchPts -= tech.cost;
          firm.techs.push(tech.id);
          firm.researching = null;
          touch(state);
          logEvent(state, 'good', `${firm.name} completed research: ${tech.name}. ${firm.isPlayer ? tech.effect : ''}`, { firm: firm.id, learn: tech.codex });
        }
      }
    }

    // helium for quantum labs
    let helium = 0;
    for (const b of d.labs) helium += bdef(b.type).quantum!.heliumDay * (1 - d.heliumSaving);
    if (helium > 0) firm.ledger.materials += consume(state, firm, 'helium', helium, 1.03);

    // direct site emissions from mines, wells and factories
    let tons = 0;
    for (const b of d.procs) tons += (bdef(b.type).emissionsDay ?? 0) * b.eff * (bdef(b.type).cat === 'mining' ? d.fx.siteEmissionsMult : 1);
    if (tons > 0) {
      state.footprint.stock += tons;
      firm.stats.emissionsT += tons;
      firm.ledger.carbon += consume(state, firm, 'carbon', tons, 1);
    }

    // direct air capture: CO2 pulled out of the air and stored, sold as removal credits
    let captured = 0;
    let premium = 0;
    for (const b of d.procs) {
      const def = bdef(b.type);
      if (!def.capture) continue;
      captured += def.capture * Math.max(0, b.eff);
      premium += def.capture * Math.max(0, b.eff) * (def.removalPremium ?? 0);
    }
    if (captured > 0) {
      state.footprint.stock = Math.max(0, state.footprint.stock - captured);
      firm.stats.emissionsT = Math.max(0, firm.stats.emissionsT - captured);
      firm.cash += premium;
      firm.ledger.goods += premium;
    }

    // sell produced goods above the keep level
    const produced = new Set<string>();
    for (const b of d.procs) {
      for (const sym of Object.keys(bdef(b.type).process!.outputs)) {
        if (sym === '@yield') {
          const y = state.parcels[b.parcel]?.yield;
          if (y) produced.add(y);
        } else produced.add(sym);
      }
    }
    if (d.halls.length > 0) produced.add('compute');
    for (const sym of produced) {
      const surplus = (firm.inv[sym] ?? 0) - (firm.keep[sym] ?? 0);
      if (surplus <= 1e-6 || !COMMODITY[sym]) continue;
      const proceeds = surplus * (state.market.prices[sym] ?? 0) * (1 - 0.03 * d.fx.spreadMult);
      firm.inv[sym] = (firm.inv[sym] ?? 0) - surplus;
      firm.cash += proceeds;
      firm.ledger.goods += proceeds;
    }
    firm.communitySpend *= 0.997;
  }

  // --- new tenants choose between firms with spare capacity
  const years = env.day / 360;
  for (const c of HALL_CLASSES) {
    const rate = LEASE_RATE[c] * env.region.computeDemand * env.fx.computeDemand * (1 + 0.06 * years);
    const attract: number[] = [];
    let total = 0;
    for (const firm of state.firms) {
      const d = D[firm.id]!;
      const spare = d.hallCap[c] - (c === 'gpu' ? ownGpuMW(firm) : 0) - firm.leasedMW[c];
      let a = 0;
      if (firm.alive && spare > 0.01 && !firm.dcTripped) {
        const cleanShare = d.cleanMW + d.fossilMW > 0 ? d.cleanMW / (d.cleanMW + d.fossilMW) : 0;
        a = Math.pow(Math.max(0.1, firm.reputation / 60), 1.5) * Math.exp(-4 * (firm.leaseMult - 1)) * (1 + 0.3 * cleanShare);
      }
      attract.push(a);
      total += a;
    }
    for (const firm of state.firms) {
      const a = attract[firm.id] ?? 0;
      if (a <= 0) continue;
      const d = D[firm.id]!;
      const spare = d.hallCap[c] - (c === 'gpu' ? ownGpuMW(firm) : 0) - firm.leasedMW[c];
      firm.leasedMW[c] += Math.max(0, Math.min(spare, (rate * a) / Math.max(1, total)));
      if (firm.leaseMult > 1.3) firm.leasedMW[c] *= 0.99;
    }
  }
}

/** Month end: settle SLAs and the demand charge, and roll the reliability history. */
export function monthlyIndustry(state: GameState, env: Env): void {
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    const st = firm.stats;
    if (st.itDemand > 0) {
      const uptime = st.itServed / st.itDemand;
      if (uptime < 0.999) {
        const share = uptime < 0.95 ? 0.5 : uptime < 0.99 ? 0.25 : 0.1;
        const churn = uptime < 0.95 ? 0.4 : uptime < 0.99 ? 0.2 : 0.05;
        const credit = Math.max(0, firm.ledger.leases) * share;
        firm.cash -= credit;
        firm.ledger.leases -= credit;
        for (const c of HALL_CLASSES) firm.leasedMW[c] *= 1 - churn;
        st.slaBreaches += 1;
        firm.reputation = Math.max(5, firm.reputation - (uptime < 0.99 ? 10 : uptime < 0.995 ? 4 : 2));
        logEvent(
          state,
          'bad',
          `${firm.name} missed its uptime promise (${(uptime * 100).toFixed(2)}% this month). Tenants were credited $${Math.round(credit / 1000)}k and ${Math.round(churn * 100)}% of leases walked.`,
          { firm: firm.id, learn: 'sla' },
        );
      } else firm.reputation = Math.min(95, firm.reputation + 2);
    }
    const rel = st.demandMWh > 0 ? st.servedMWh / st.demandMWh : 1;
    st.reliability.push(rel);
    if (st.reliability.length > 12) st.reliability.shift();
    st.itServed = 0;
    st.itDemand = 0;
    st.servedMWh = 0;
    st.demandMWh = 0;
    const demandCharge = st.peakImportMW * 1000 * env.region.market.demandChargeUsdKwMonth;
    if (demandCharge > 0) {
      firm.cash -= demandCharge;
      firm.ledger.power += demandCharge;
    }
    st.peakImportMW = 0;
  }
}
