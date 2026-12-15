// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Competitive moves against rival firms, unlocked by victory points.
//
// Legal moves (lobbying against a rival's permits, poaching its data hall tenants) cost money and
// goodwill with the target. Covert moves (a cyber intrusion, an EMP strike) are crimes here as in
// life: good defenses blunt them, and if investigators trace them back the firm pays heavy fines,
// the public turns on it, regulators slow its permits, rivals embargo it and the target strikes
// back. Nothing here draws on the RNG unless a move is actually made, so replays stay exact.

import { bdef } from './data';
import { derived, touch } from './derived';
import { logEvent } from './log';
import { ownGpuMW } from './gpus';
import { chance, randInt } from './rng';
import { BState, type CmdResult, type Firm, type GameState, type HallClass } from './types';
import { cyberShield, dayOf, hazardShield } from './weather';

export type RivalOp = 'lobby' | 'poach' | 'cyber' | 'emp';

export interface RivalOpDef {
  id: RivalOp;
  name: string;
  /** Victory points needed to unlock. */
  vp: number;
  cost: number;
  /** Days before the same move can be used on the same rival again. */
  cooldown: number;
  covert: boolean;
  /** Chance investigators trace it back to you (covert moves only). */
  detect: number;
  fine: number;
  blurb: string;
}

export const RIVAL_OPS: RivalOpDef[] = [
  { id: 'lobby', name: 'Lobby against their permits', vp: 2, cost: 8e6, cooldown: 90, covert: false, detect: 0, fine: 0, blurb: 'Fund opposition at planning hearings. Every project they have in permitting waits 30 days longer, and their new permits take 30% longer for 90 days.' },
  { id: 'poach', name: 'Poach their tenants', vp: 2, cost: 5e6, cooldown: 90, covert: false, detect: 0, fine: 0, blurb: 'Offer their data hall tenants a better deal. Up to 15% of their leases move into your empty halls; more if your reputation beats theirs.' },
  { id: 'cyber', name: 'Cyber intrusion', vp: 4, cost: 15e6, cooldown: 120, covert: true, detect: 0.3, fine: 50e6, blurb: 'Hire hackers to break into their control systems. Their halls run at half strength for about a week, unless their security operations center and cyber defenses stop it.' },
  { id: 'emp', name: 'EMP strike', vp: 5, cost: 60e6, cooldown: 360, covert: true, detect: 0.5, fine: 250e6, blurb: 'Fry the electronics at their biggest site: halls, substations, batteries and cooling go dark for weeks. Hardened sites and EMP shielding shrug most of it off.' },
];
export const RIVAL_OP: Record<RivalOp, RivalOpDef> = Object.fromEntries(RIVAL_OPS.map((o) => [o.id, o])) as Record<RivalOp, RivalOpDef>;

const HALL_CLASSES: HallClass[] = ['air', 'liquid', 'gpu'];
const fail = (msg: string): CmdResult => ({ ok: false, msg });
const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(0)}M` : `$${Math.round(v / 1000)}k`);
const today = (state: GameState) => dayOf(state.tick);
const cooldownKey = (op: RivalOp, me: number, them: number) => `op:${op}:${me}:${them}`;

/** Permit delay multiplier for a firm: rivals lobbying against it, and regulators after a firm caught in a crime. */
export function permitPenalty(state: GameState, firmId: number): number {
  const d = today(state);
  let m = 1;
  if ((state.flags[`lobbied:${firmId}`] ?? 0) > d) m *= 1.3;
  if ((state.flags[`regulator:${firmId}`] ?? 0) > d) m *= 1.5;
  return m;
}

/** Why a move cannot be made right now, or null if it can. */
export function rivalOpBlocked(state: GameState, firmId: number, target: number, op: RivalOp): string | null {
  const me = state.firms[firmId];
  const them = state.firms[target];
  const def = RIVAL_OP[op];
  if (!me || !them || me === them || !them.alive || !def) return 'No such rival.';
  if (me.vp.total < def.vp) return `Unlocks at ${def.vp} victory points (you have ${me.vp.total}).`;
  if (me.allied[target]) return `You are allied with ${them.name}.`;
  const wait = (state.flags[cooldownKey(op, firmId, target)] ?? 0) - today(state);
  if (wait > 0) return `Too soon: ${wait} more days before you can do this to ${them.name} again.`;
  if (me.cash < def.cost) return `Costs ${usd(def.cost)}; you have ${usd(Math.max(0, me.cash))}.`;
  if (op === 'poach' && poachRoom(state, me) < 1) return 'You have no empty data hall space to move their tenants into.';
  if (op === 'poach' && HALL_CLASSES.every((c) => them.leasedMW[c] < 1)) return `${them.name} has no tenants to poach.`;
  if (op === 'emp' && !empSite(state, target)) return `${them.name} has no working halls, substations or plants to hit.`;
  return null;
}

function poachRoom(state: GameState, me: Firm): number {
  const d = derived(state)[me.id];
  if (!d) return 0;
  return HALL_CLASSES.reduce((a, c) => a + Math.max(0, d.hallCap[c] - (c === 'gpu' ? ownGpuMW(me) : 0) - me.leasedMW[c]), 0);
}

const electrical = (type: string) => {
  const def = bdef(type);
  return !!(def.hall || def.quantum || def.substationMW || def.storage || def.cooling || def.gen);
};

/** The rival's parcel with the most working electrical equipment. */
function empSite(state: GameState, target: number): number | null {
  const count = new Map<number, number>();
  for (const b of state.buildings) if (b.firm === target && b.state === BState.On && electrical(b.type)) count.set(b.parcel, (count.get(b.parcel) ?? 0) + 1);
  let best: number | null = null;
  let n = 0;
  for (const [p, c] of count)
    if (c > n) {
      n = c;
      best = p;
    }
  return best;
}

function bookCost(me: Firm, v: number): void {
  me.cash -= v;
  me.ledger.competition = (me.ledger.competition ?? 0) + v;
}

export function doRivalOp(state: GameState, firmId: number, target: number, op: RivalOp): CmdResult {
  const blocked = rivalOpBlocked(state, firmId, target, op);
  if (blocked) return fail(blocked);
  const me = state.firms[firmId]!;
  const them = state.firms[target]!;
  const def = RIVAL_OP[op];
  const day = today(state);
  bookCost(me, def.cost);
  state.flags[cooldownKey(op, firmId, target)] = day + def.cooldown;
  const rel = (by: number) => (them.relations[firmId] = Math.max(-100, (them.relations[firmId] ?? 0) - by));
  let msg = '';
  switch (op) {
    case 'lobby': {
      let n = 0;
      for (const b of state.buildings)
        if (b.firm === target && b.state === BState.Permit) {
          b.days += 30;
          b.daysTotal += 30;
          n++;
        }
      state.flags[`lobbied:${target}`] = day + 90;
      rel(15);
      msg = `You funded opposition to ${them.name}'s permits: ${n} project${n === 1 ? '' : 's'} delayed 30 days, and their new permits take 30% longer for 90 days.`;
      break;
    }
    case 'poach': {
      const d = derived(state)[firmId]!;
      const pull = 0.15 * Math.max(0.4, Math.min(1.6, me.reputation / Math.max(10, them.reputation)));
      let moved = 0;
      for (const c of HALL_CLASSES) {
        const room = Math.max(0, d.hallCap[c] - (c === 'gpu' ? ownGpuMW(me) : 0) - me.leasedMW[c]);
        const mv = Math.min(room, them.leasedMW[c] * pull);
        them.leasedMW[c] -= mv;
        me.leasedMW[c] += mv;
        moved += mv;
      }
      rel(20);
      msg = moved >= 0.1 ? `You lured ${moved.toFixed(1)} MW of tenants away from ${them.name}.` : `${them.name}'s tenants stayed put: you need empty halls of the same kind.`;
      break;
    }
    case 'cyber': {
      const shield = cyberShield(state, target);
      if (chance(state.rng, 1 - shield)) {
        state.events.push({ id: 'cyberattack', untilDay: day + 6, firm: target });
        them.reputation = Math.max(5, them.reputation - 5);
        msg = `Hackers you hired got into ${them.name}'s control systems: their halls are crippled for about a week.`;
      } else msg = `${them.name}'s security team caught the intrusion before it spread.`;
      break;
    }
    case 'emp': {
      const site = empSite(state, target)!;
      const shield = hazardShield(state, target);
      let hit = 0;
      for (const b of state.buildings) {
        if (b.firm !== target || b.parcel !== site || b.state !== BState.On || !electrical(b.type)) continue;
        if (chance(state.rng, 0.85 * (1 - shield))) {
          b.state = BState.Broken;
          b.days = randInt(state.rng, 14, 40);
          b.daysTotal = b.days;
          b.eff = 0;
          hit++;
        }
      }
      if (hit) touch(state);
      // An attack like this frightens everyone, whoever is blamed.
      for (const f of state.firms) if (f.alive) f.opinion = Math.max(0, f.opinion - 3);
      msg = hit ? `An EMP blast knocked out ${hit} of ${them.name}'s sites for weeks.` : `${them.name}'s hardened equipment rode out the EMP.`;
      break;
    }
  }
  if (def.covert && chance(state.rng, def.detect)) msg += ' ' + caught(state, me, them, def);
  logEvent(state, def.covert ? 'event' : 'trade', msg, { firm: firmId, learn: def.covert ? 'reliability' : undefined });
  return { ok: true, msg };
}

/** Investigators trace a covert move back to the firm that ordered it. */
function caught(state: GameState, me: Firm, them: Firm, def: RivalOpDef): string {
  const day = today(state);
  const big = def.id === 'emp';
  bookCost(me, def.fine);
  me.opinion = Math.max(0, me.opinion - (big ? 35 : 15));
  me.reputation = Math.max(5, me.reputation - (big ? 25 : 10));
  state.flags[`regulator:${me.id}`] = Math.max(state.flags[`regulator:${me.id}`] ?? 0, day + (big ? 360 : 180));
  them.embargo[me.id] = true;
  them.relations[me.id] = Math.max(-100, (them.relations[me.id] ?? 0) - 60);
  me.allied[them.id] = false;
  them.allied[me.id] = false;
  if (big)
    for (const f of state.firms) {
      if (f === me || !f.alive) continue;
      f.embargo[me.id] = true;
      f.relations[me.id] = Math.max(-100, (f.relations[me.id] ?? 0) - 50);
      f.allied[me.id] = false;
      me.allied[f.id] = false;
    }
  state.flags[`retal:${them.id}:${me.id}`] = day + randInt(state.rng, 10, 40);
  return `Investigators traced it to you: a ${usd(def.fine)} fine, public opinion ${big ? 'collapsed' : 'fell'}, regulators will slow your permits for ${big ? 'a year' : 'six months'}${big ? ', every rival embargoes you' : `, ${them.name} embargoes you`}, and ${them.name} is planning revenge.`;
}

/** End of day: rivals who caught you strike back with a cyberattack (your security center can stop it). */
export function stepRivalryDaily(state: GameState): void {
  const day = today(state);
  for (const key of Object.keys(state.flags)) {
    if (!key.startsWith('retal:')) continue;
    const when = state.flags[key] ?? 0;
    if (when <= 0 || when > day) continue;
    state.flags[key] = 0;
    const [, a, v] = key.split(':');
    const attacker = state.firms[Number(a)];
    const victim = state.firms[Number(v)];
    if (!attacker?.alive || !victim?.alive) continue;
    if (chance(state.rng, 1 - cyberShield(state, victim.id))) {
      state.events.push({ id: 'cyberattack', untilDay: day + 5, firm: victim.id });
      logEvent(state, 'bad', `${attacker.name} struck back: a cyberattack on ${victim.name}'s control systems cripples its halls for days.`, { firm: victim.id, learn: 'reliability' });
    } else logEvent(state, 'good', `${attacker.name} tried to strike back with a cyberattack, but ${victim.name}'s security center stopped it.`, { firm: victim.id });
  }
}
