// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Victory points, scenario objectives, end-of-game detection and the post-game
// report. There are several ways to win (profit, output, reliability, research,
// clean-energy leadership), and one way for everyone to lose: if the Global
// Footprint stays critical too long the game ends in catastrophe and the firm
// that invested most in clean energy takes the win.

import { ownGpuMW } from './gpus';
import { BAL, bdef, scenario as scenarioOf } from './data';
import { derived } from './derived';
import { netWorth } from './economy';
import { logEvent } from './log';
import { DAYS_PER_YEAR, type Firm, type GameState, type ObjectiveDef, type VpDetail } from './types';
import { dayOf } from './weather';

const tiers = (value: number, thresholds: number[]): number => thresholds.reduce((n, t) => n + (value >= t ? 1 : 0), 0);

export function avgReliability(firm: Firm): number {
  const r = firm.stats.reliability;
  if (r.length === 0) return 1;
  return r.reduce((s, v) => s + v, 0) / r.length;
}

export function outputScore(firm: Firm): number {
  return firm.stats.computeMWmonths + firm.stats.goodsValueM;
}

export function firmMW(state: GameState, firmId: number): number {
  const d = derived(state)[firmId]!;
  let firmCap = d.storageMW;
  for (const b of d.gens) if (bdef(b.type).gen!.dispatchable || bdef(b.type).gen!.fuel === 'nuclear' || bdef(b.type).gen!.fuel === 'geothermal') firmCap += bdef(b.type).gen!.mw;
  return firmCap;
}

/** Recompute every firm's victory points. */
export function computeVp(state: GameState): void {
  const D = derived(state);
  const V = BAL.vp;
  let cleanLeader = -1;
  let cleanBest = V.cleanLeaderMin;
  let guardian = -1;
  let guardBest = 100;
  for (const f of state.firms) {
    if (!f.alive) continue;
    if (f.stats.cleanInvest > cleanBest) {
      cleanBest = f.stats.cleanInvest;
      cleanLeader = f.id;
    }
    const fm = firmMW(state, f.id);
    if (fm > guardBest) {
      guardBest = fm;
      guardian = f.id;
    }
  }
  for (const f of state.firms) {
    const d = D[f.id]!;
    const rel = avgReliability(f);
    const months = f.stats.reliability.length;
    const load = d.hallCap.air + d.hallCap.liquid + d.hallCap.gpu + d.procs.reduce((s, b) => s + (bdef(b.type).mw ?? 0), 0);
    const total = d.cleanMW + d.fossilMW;
    const cleanShare = total > 0 ? d.cleanMW / total : 0;
    const vp: VpDetail = {
      profit: tiers(netWorth(state, f), V.netWorth),
      output: tiers(outputScore(f), V.output),
      reliability: months >= 6 ? (rel >= 0.9995 && load >= V.reliabilityLoadMW[1]! ? 2 : rel >= 0.999 && load >= V.reliabilityLoadMW[0]! ? 1 : 0) : 0,
      research: tiers(f.techs.length, V.research),
      clean: cleanShare >= 0.6 ? tiers(d.cleanMW, V.cleanMW) : 0,
      bonus: (cleanLeader === f.id ? 2 : 0) + (guardian === f.id ? 1 : 0),
      total: 0,
    };
    vp.total = f.alive ? vp.profit + vp.output + vp.reliability + vp.research + vp.clean + vp.bonus : 0;
    f.vp = vp;
  }
  state.flags.cleanLeader = cleanLeader;
  state.flags.guardian = guardian;
}

export interface ObjectiveStatus {
  text: string;
  done: boolean;
  progress: number;
  detail: string;
}

export function objectiveStatus(state: GameState, o: ObjectiveDef, firmId = 0): ObjectiveStatus {
  const firm = state.firms[firmId]!;
  const d = derived(state)[firmId]!;
  const pct = (v: number, t: number) => Math.max(0, Math.min(1, t > 0 ? v / t : 1));
  switch (o.type) {
    case 'vp':
      return { text: `Reach ${o.target} victory points`, done: firm.vp.total >= o.target, progress: pct(firm.vp.total, o.target), detail: `${firm.vp.total} / ${o.target}` };
    case 'netWorth': {
      const nw = netWorth(state, firm);
      return { text: `Net worth of $${(o.target / 1e6).toFixed(0)}M`, done: nw >= o.target, progress: pct(nw, o.target), detail: `$${(nw / 1e6).toFixed(0)}M` };
    }
    case 'computeMW': {
      const mw = firm.leasedMW.air + firm.leasedMW.liquid + firm.leasedMW.gpu + ownGpuMW(firm, true);
      return { text: `Lease ${o.target} MW of compute`, done: mw >= o.target, progress: pct(mw, o.target), detail: `${mw.toFixed(0)} MW` };
    }
    case 'reliability': {
      const rel = avgReliability(firm);
      const enough = firm.stats.reliability.length >= 6;
      return { text: `Keep ${(o.target * 100).toFixed(1)}% reliability over the last year`, done: enough && rel >= o.target, progress: enough ? pct(rel - 0.95, o.target - 0.95) : 0, detail: enough ? `${(rel * 100).toFixed(2)}%` : 'needs 6 months of data' };
    }
    case 'fuelMW': {
      const mw = d.fuelMW[o.fuel] ?? 0;
      return { text: `Operate ${o.target} MW of ${o.fuel}`, done: mw >= o.target, progress: pct(mw, o.target), detail: `${mw} MW` };
    }
    case 'storageMW':
      return { text: `Operate ${o.target} MW of storage`, done: d.storageMW >= o.target, progress: pct(d.storageMW, o.target), detail: `${d.storageMW} MW` };
    case 'opinion':
      return { text: `Keep public opinion at ${o.target} or better`, done: firm.opinion >= o.target, progress: pct(firm.opinion, o.target), detail: `${firm.opinion.toFixed(0)}` };
    case 'footprintBelow':
      return { text: `Bring the Global Footprint below ${o.target}`, done: state.footprint.value < o.target, progress: pct(100 - state.footprint.value, 100 - o.target), detail: `${state.footprint.value.toFixed(0)}` };
  }
}

/** Check for a winner, a catastrophe, or the end of the calendar. */
export function checkOutcome(state: GameState): void {
  if (state.outcome.status !== 'playing') return;
  const scen = scenarioOf(state.cfg.scenarioId);
  const day = dayOf(state.tick);
  const end = (status: GameState['outcome']['status'], winner: number, reason: string) => {
    state.outcome = { status, winner, reason, day };
    logEvent(state, status === 'won' ? 'good' : 'bad', reason);
  };
  // Shared-risk rule
  if (state.footprint.criticalDays >= BAL.footprint.catastropheDays) {
    let best = state.firms[0]!;
    for (const f of state.firms) if (f.alive && f.stats.cleanInvest > best.stats.cleanInvest) best = f;
    end('catastrophe', best.id, `Catastrophe: the Global Footprint stayed critical for too long. ${best.name} invested the most in clean energy ($${(best.stats.cleanInvest / 1e6).toFixed(0)}M) and takes a hollow victory.`);
    return;
  }
  const player = state.firms[0]!;
  const objs = scen.objectives.map((o) => objectiveStatus(state, o));
  if (scen.kind !== 'sandbox' && objs.length > 0 && objs.every((o) => o.done)) {
    end('won', 0, `${player.name} met every objective of "${scen.name}".`);
    return;
  }
  if (scen.objectives.some((o) => o.type === 'vp')) {
    const rival = state.firms.find((f) => !f.isPlayer && f.alive && f.vp.total >= scen.vpTarget);
    if (rival) {
      end('lost', rival.id, `${rival.name} reached ${scen.vpTarget} victory points first.`);
      return;
    }
  }
  if (day >= scen.years * DAYS_PER_YEAR) {
    if (scen.kind === 'sandbox' || scen.kind === 'teacher') {
      end('timeup', 0, 'The scenario calendar has ended.');
      return;
    }
    let best = player;
    for (const f of state.firms) if (f.alive && (f.vp.total > best.vp.total || (f.vp.total === best.vp.total && netWorth(state, f) > netWorth(state, best)))) best = f;
    if (scen.objectives.some((o) => o.type === 'vp') && best.id === 0) end('won', 0, `Time is up and ${player.name} leads with ${player.vp.total} victory points.`);
    else end('lost', best.id, scen.objectives.some((o) => o.type === 'vp') ? `Time is up. ${best.name} finished ahead with ${best.vp.total} victory points.` : 'Time ran out before the objectives were met.');
  }
}

// ------------------------------------------------------------------ post-game report

export interface PlantReport {
  fuel: string;
  mw: number;
  mwh: number;
  capacityFactor: number;
  costPerMWh: number;
  emissionsPerMWh: number;
  waterPerMWh: number;
  tiles: number;
  tilesPerMW: number;
}

export interface Report {
  days: number;
  netWorth: number;
  vp: VpDetail;
  emissionsT: number;
  emissionShare: number;
  reliability: number;
  blackoutHours: number;
  slaBreaches: number;
  cleanInvest: number;
  totalInvest: number;
  footprintPeak: number;
  footprintNow: number;
  plants: PlantReport[];
  blendedCostPerMWh: number;
  landTiles: number;
  advice: string[];
}

/**
 * LCOE-style cost per MWh: capital spread over a 25-year life (charged for the
 * years elapsed), plus fuel, carbon and O&M, divided by the energy produced so
 * far. A simplification of real levelised cost (no discounting or financing).
 */
export function buildReport(state: GameState, firmId = 0): Report {
  const firm = state.firms[firmId]!;
  const d = derived(state)[firmId]!;
  const days = Math.max(1, dayOf(state.tick));
  const years = days / DAYS_PER_YEAR;
  const plants: PlantReport[] = [];
  let totalCost = 0;
  let totalMWh = 0;
  for (const [fuel, ps] of Object.entries(firm.stats.plants)) {
    if (ps.capex <= 0 && ps.mwh <= 0) continue;
    const mw = d.fuelMW[fuel] ?? 0;
    const capital = (ps.capex / 25) * Math.max(0.5, years);
    const cost = capital + ps.fuelCost + ps.om;
    totalCost += cost;
    totalMWh += ps.mwh;
    plants.push({
      fuel,
      mw,
      mwh: ps.mwh,
      capacityFactor: mw > 0 ? Math.min(1, ps.mwh / (mw * days * 24)) : 0,
      costPerMWh: ps.mwh > 0 ? cost / ps.mwh : 0,
      emissionsPerMWh: ps.mwh > 0 ? ps.emissions / ps.mwh : 0,
      waterPerMWh: ps.mwh > 0 ? ps.water / ps.mwh : 0,
      tiles: ps.tiles,
      tilesPerMW: mw > 0 ? ps.tiles / mw : 0,
    });
  }
  plants.sort((a, b) => b.mwh - a.mwh);
  const allEmissions = state.firms.reduce((s, f) => s + f.stats.emissionsT, 0);
  const rel = avgReliability(firm);
  const advice: string[] = [];
  const fossilMWh = (firm.stats.plants.coal?.mwh ?? 0) + (firm.stats.plants.gas?.mwh ?? 0);
  if (totalMWh > 0 && fossilMWh / totalMWh > 0.6) advice.push('Most of your energy came from fossil fuels. They were quick and dependable, but they drove your carbon costs and the shared footprint. Mixing in wind, solar or geothermal earlier would have cut both.');
  if (d.cleanMW > 0 && d.storageMW < d.cleanMW * 0.15 && ((firm.stats.plants.solar?.mwh ?? 0) + (firm.stats.plants.wind?.mwh ?? 0)) / Math.max(1, totalMWh) > 0.5) advice.push('You leaned on wind and solar with little storage or firm backup. Their output follows the weather, so evening peaks and calm days were bought from the grid at the highest prices.');
  if (firm.stats.blackoutHours > 24) advice.push(`Your sites lost power for ${firm.stats.blackoutHours} hours. More interconnection capacity, on-site dispatchable plants or batteries sized for your critical load would have ridden through those shortfalls.`);
  if (firm.stats.slaBreaches > 0) advice.push(`You missed tenant uptime promises ${firm.stats.slaBreaches} time(s). Cooling plants and data halls share a failure chain: when power sags, cooling stops first, halls overheat and trip. Spare cooling and batteries break that chain.`);
  if (state.footprint.peak >= BAL.footprint.critical) advice.push('The Global Footprint reached critical. Nobody can fix that alone: a footprint pact with the rival firms, signed early, is the cheapest lever in the game.');
  if (firm.stats.peakImportMW > 0 && firm.ppaMW === 0 && firm.ledger.power > 0) advice.push('You bought all your power at the hourly index. That is cheapest on average but exposes you to price spikes; a fixed-price contract trades a premium for stability.');
  if (firm.techs.length < 4) advice.push('You researched very little. Research unlocks denser data halls, cheaper storage, safer drilling and small reactors, and it is its own path to victory points.');
  if (advice.length === 0) advice.push('A balanced run: reliable, solvent and not too hard on the shared footprint. Try a harder region or a challenge scenario.');
  return {
    days,
    netWorth: netWorth(state, firm),
    vp: firm.vp,
    emissionsT: firm.stats.emissionsT,
    emissionShare: allEmissions > 0 ? firm.stats.emissionsT / allEmissions : 0,
    reliability: rel,
    blackoutHours: firm.stats.blackoutHours,
    slaBreaches: firm.stats.slaBreaches,
    cleanInvest: firm.stats.cleanInvest,
    totalInvest: firm.stats.totalInvest,
    footprintPeak: state.footprint.peak,
    footprintNow: state.footprint.value,
    plants,
    blendedCostPerMWh: totalMWh > 0 ? totalCost / totalMWh : 0,
    landTiles: d.tiles,
    advice,
  };
}
