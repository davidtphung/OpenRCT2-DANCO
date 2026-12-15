// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Autopilot: the Chief of Staff runs the company. Every week of game time it looks at the business
// and takes the most useful next step, through the same rule-checked commands a player uses. The
// built-in strategy needs no network; when the AI Chief of Staff is connected it can plan instead
// (see AskAdvisor), with this strategy as the fallback.

import { CHIP, chipEconomics, gpuRoom } from '../sim/gpus';
import { BState, BUILDINGS, TECHS, bdef, derived, type GameState } from '../sim';
import type { Game } from '../game/controller';
import { bestChip, bestParcel, findSpot, runActions, type AgentAction } from './actions';
import { bestBets, money } from './chief';
import { rushCost } from '../ui/diagnose';

export interface AutoStep {
  day: number;
  text: string;
  ok: boolean;
}

/** Cash kept back for running costs and emergencies. */
export function reserve(s: GameState): number {
  return Math.max(40e6, s.firms[0]!.cash * 0.12);
}

const CIVIC_ORDER = ['communitycenter', 'firestation', 'school', 'watertreatment', 'busdepot', 'hospital'];

/** The next sensible moves, most urgent first (at most two per turn). */
export function planNext(s: GameState): { why: string; action: AgentAction | { do: 'rush'; uid: number } | { do: 'community'; amount: number } }[] {
  const f = s.firms[0]!;
  const d = derived(s)[0]!;
  const cash = f.cash;
  const spare = cash - reserve(s);
  const out: ReturnType<typeof planNext> = [];
  const mine = s.buildings.filter((b) => b.firm === 0);
  const can = (type: string) => findSpot(s, type) !== null;

  // 1. Damage: get earning assets back quickly when it is cheap relative to cash.
  for (const b of mine) if (b.state === BState.Broken && rushCost(b) < spare * 0.25) out.push({ why: `${bdef(b.type).name} is damaged`, action: { do: 'rush', uid: b.uid } });
  // 2. Land and a connection.
  const parcels = s.parcels.filter((p) => p.owner === 0);
  if (!parcels.length) {
    if (bestParcel(s)) out.push({ why: 'we need land with a grid connection', action: { do: 'buy_land' } });
    return out.slice(0, 2);
  }
  const unconnected = parcels.find((p) => !mine.some((b) => b.parcel === p.id && b.type === 'substation'));
  if (unconnected && findSpot(s, 'substation', unconnected.id) && spare > 6e6) out.push({ why: `parcel #${unconnected.id} has no substation`, action: { do: 'build', type: 'substation', count: 1, parcel: unconnected.id } });
  // 3. Keep the halls cool and powered.
  if (f.dcTripped || f.live.coolShort > 0.01) {
    if (can('cool_dry') && spare > 9e6) out.push({ why: 'the halls need more cooling', action: { do: 'build', type: 'cool_dry', count: 1 } });
  }
  const halls = mine.filter((b) => bdef(b.type).hall);
  const coolers = mine.filter((b) => bdef(b.type).cooling);
  if (halls.length > coolers.length && can('cool_dry') && spare > 9e6) out.push({ why: 'every hall needs a cooling plant', action: { do: 'build', type: 'cool_dry', count: 1 } });
  if (halls.length >= 2 && !mine.some((b) => b.type === 'battery') && can('battery') && spare > 60e6) out.push({ why: 'batteries keep the halls up through grid dips', action: { do: 'build', type: 'battery', count: 1 } });
  // 3b. Security: a security operations center once the halls are earning.
  if (halls.length >= 2 && !mine.some((b) => b.type === 'soc') && can('soc') && spare > 50e6) out.push({ why: 'our halls need protection from cyberattacks', action: { do: 'build', type: 'soc', count: 1 } });
  // 4. Goodwill: low opinion slows every permit.
  if (f.opinion < 40) {
    const next = CIVIC_ORDER.find((t) => !d.services.includes(bdef(t).service!) && bdef(t).capex < spare * 0.3 && can(t));
    if (next) out.push({ why: `public opinion is ${f.opinion.toFixed(0)}; the town wants a ${bdef(next).name.toLowerCase()}`, action: { do: 'build', type: next, count: 1 } });
    else if (spare > 30e6) out.push({ why: `public opinion is ${f.opinion.toFixed(0)}`, action: { do: 'community', amount: 5e6 } });
  }
  // 5. Contracts.
  if (f.ppaMW <= 0 && f.live.importMW > 25) out.push({ why: `we import ${f.live.importMW.toFixed(0)} MW at the hourly price`, action: { do: 'ppa', mw: Math.round(f.live.importMW * 0.8), months: 24 } });
  if (d.desalAF > 0 && !(s.flags['water:0:qty'] ?? 0)) out.push({ why: 'our desalination water can be sold to the town', action: { do: 'water_deal', qty: Math.floor(d.desalAF * 0.8), years: 10 } });
  // 6. Research when idle.
  if (!f.researching) {
    const t = TECHS.find((x) => !f.techs.includes(x.id) && (x.requires ?? []).every((r: string) => f.techs.includes(r)));
    if (t) out.push({ why: 'the lab is idle', action: { do: 'research', tech: t.id } });
  }
  // 6b. Fill empty AI hall space with the chip that earns the most per megawatt, if it pays back.
  const room = gpuRoom(s, 0);
  if (room.free >= 1 && (f.techs.includes('gpu-halls'))) {
    const chip = bestChip(s);
    const e = chipEconomics(s, chip, f);
    const n = Math.min(Math.floor((room.free * 1000) / CHIP[chip]!.kw), CHIP[chip]!.maxOrder, Math.floor((spare * 0.5) / e.price));
    if (n >= 200 && e.paybackMonths < 36) out.push({ why: `${room.free.toFixed(0)} MW of AI hall is empty and ${CHIP[chip]!.short}s pay back in ${e.paybackMonths.toFixed(0)} months`, action: { do: 'buy_gpus', chip, count: n } });
  }
  // 7. Grow: the best project at today's prices that fits the budget and the land.
  const bet = bestBets(s, 6).find((m) => m.npv10 > 0 && m.capex < spare * 0.7 && can(m.type) && (!bdef(m.type).hall || coolers.length >= halls.length));
  if (bet) out.push({ why: `${bet.name}: ${money(bet.net)} a year, payback ${bet.paybackYears!.toFixed(1)} years`, action: { do: 'build', type: bet.type, count: 1 } });
  else if (spare > 120e6 && parcels.length < 6 && bestParcel(s)) out.push({ why: 'our land is full; buy more', action: { do: 'buy_land' } });
  return out.slice(0, 2);
}

/** Runs one autopilot turn and reports what was done. */
export function autopilotTurn(game: Game): AutoStep[] {
  const s = game.state;
  const day = Math.floor(s.tick / 24);
  const steps: AutoStep[] = [];
  for (const p of planNext(s)) {
    const a = p.action;
    let ok: boolean;
    let msg: string;
    if (a.do === 'rush') {
      const r = game.exec({ t: 'rush', firm: 0, uid: a.uid }, true);
      ok = r.ok;
      msg = r.msg;
    } else if (a.do === 'community') {
      const r = game.exec({ t: 'community', firm: 0, amount: a.amount }, true);
      ok = r.ok;
      msg = r.msg || `Funded ${money(a.amount)} of town projects.`;
    } else {
      const r = runActions(game, [a], undefined, { live: true })[0];
      ok = r?.ok ?? false;
      msg = r?.msg ?? '';
    }
    steps.push({ day, ok, text: `${ok ? '' : 'Tried: '}${msg || 'done'} (because ${p.why})` });
    if (ok) game.toast('info', `Chief of Staff: ${p.why.charAt(0).toUpperCase()}${p.why.slice(1)}.`);
  }
  return steps;
}

/** Building ids the autopilot knows how to use, for the AI prompt. */
export const AUTOPILOT_TYPES = BUILDINGS.map((b) => b.id);
