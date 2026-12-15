// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The league table: every company's power, compute, land and worth side by side, plus the
// month-end news when someone overtakes you. Also the rivals' own competitive moves: when you
// pull ahead, aggressive energy companies lobby against your permits or poach your tenants, and
// the opportunist may try a cyberattack. Nothing here touches the RNG unless a rival acts.

import { bdef, RIVAL } from './data';
import { derived } from './derived';
import { netWorth } from './economy';
import { ownGpuMW } from './gpus';
import { logEvent } from './log';
import { chance } from './rng';
import { BState, type GameState, type HallClass } from './types';
import { cyberShield, dayOf } from './weather';

export interface LeagueRow {
  firm: number;
  name: string;
  short: string;
  color: string;
  kind: 'you' | 'energy' | 'land';
  vp: number;
  netWorth: number;
  powerMW: number;
  computeMW: number;
  parcels: number;
  gridMW: number;
}

export const LEAGUE_COLS = [
  { key: 'powerMW', label: 'power capacity' },
  { key: 'computeMW', label: 'compute' },
  { key: 'gridMW', label: 'powered land' },
  { key: 'netWorth', label: 'net worth' },
] as const;

const HALLS: HallClass[] = ['air', 'liquid', 'gpu'];

export function leagueTable(state: GameState): LeagueRow[] {
  const D = derived(state);
  const rows: LeagueRow[] = [];
  for (const f of state.firms) {
    if (!f.alive) continue;
    const d = D[f.id];
    const powerMW = (d?.gens ?? []).reduce((a, b) => a + (bdef(b.type).gen?.mw ?? 0), 0);
    const owned = state.parcels.filter((p) => p.owner === f.id);
    rows.push({
      firm: f.id,
      name: f.name,
      short: f.short,
      color: f.color,
      kind: f.isPlayer ? 'you' : f.personality === 'land' ? 'land' : 'energy',
      vp: f.vp.total,
      netWorth: netWorth(state, f),
      powerMW,
      computeMW: HALLS.reduce((a, c) => a + f.leasedMW[c], 0) + ownGpuMW(f, true),
      parcels: owned.length,
      gridMW: owned.reduce((a, p) => a + p.gridMW, 0),
    });
  }
  return rows.sort((a, b) => b.vp - a.vp || b.netWorth - a.netWorth);
}

/** Month end: tell the player who overtook them, or whom they overtook, in each category. */
export function monthlyLeague(state: GameState): void {
  const rows = leagueTable(state);
  const me = rows.find((r) => r.kind === 'you');
  for (const col of LEAGUE_COLS) {
    const sorted = [...rows].sort((a, b) => b[col.key] - a[col.key]);
    const rank = new Map(sorted.map((r, i) => [r.firm, i + 1]));
    if (me && me[col.key] > 0) {
      const was = state.flags[`rank:${col.key}:${me.firm}`] ?? 0;
      const now = rank.get(me.firm)!;
      if (was > 0 && now !== was) {
        const passed = sorted.filter((r) => r.firm !== me.firm && r[col.key] > 0 && (state.flags[`rank:${col.key}:${r.firm}`] ?? 0) > 0);
        if (now > was) {
          const by = passed.find((r) => rank.get(r.firm)! < now && state.flags[`rank:${col.key}:${r.firm}`]! > was);
          if (by) logEvent(state, 'warn', `${by.name} overtook you in ${col.label}: you are now #${now}.`, { firm: me.firm });
        } else {
          const over = passed.find((r) => rank.get(r.firm)! > now && state.flags[`rank:${col.key}:${r.firm}`]! < was);
          if (over) logEvent(state, 'good', `You overtook ${over.name} in ${col.label}: you are now #${now}.`, { firm: me.firm });
        }
      }
    }
    for (const r of rows) state.flags[`rank:${col.key}:${r.firm}`] = r[col.key] > 0 ? rank.get(r.firm)! : 0;
  }
}

/** Daily: aggressive energy rivals push back once the player leads them clearly. */
export function aiCompete(state: GameState): void {
  const player = state.firms[0];
  const day = dayOf(state.tick);
  if (!player?.alive || day < 120 || player.vp.total < 3) return;
  for (const ai of state.firms) {
    if (ai.isPlayer || !ai.alive || ai.allied[0]) continue;
    const def = RIVAL[ai.defId];
    if (!def || def.personality === 'land' || def.aggression < 0.6) continue;
    if (player.vp.total < ai.vp.total + 2) continue;
    const key = `aiop:${ai.id}`;
    if ((state.flags[key] ?? 0) > day) continue;
    if (!chance(state.rng, 0.02 * def.aggression)) continue;
    state.flags[key] = day + 75;
    const pending = state.buildings.filter((b) => b.firm === 0 && b.state === BState.Permit);
    const pay = (v: number) => {
      ai.cash -= v;
      ai.ledger.competition = (ai.ledger.competition ?? 0) + v;
    };
    player.relations[ai.id] = Math.max(-100, (player.relations[ai.id] ?? 0) - 10);
    if (pending.length && ai.cash > 30e6) {
      for (const b of pending) {
        b.days += 30;
        b.daysTotal += 30;
      }
      state.flags['lobbied:0'] = day + 90;
      pay(8e6);
      logEvent(state, 'bad', `${ai.name} lobbied against your permits: ${pending.length} project${pending.length > 1 ? 's' : ''} delayed 30 days, and new permits take 30% longer for 90 days. Higher public opinion speeds permits back up.`, { firm: 0 });
      continue;
    }
    const D = derived(state);
    const leased = HALLS.reduce((a, c) => a + player.leasedMW[c], 0);
    if (leased > 2 && ai.cash > 20e6) {
      const pull = 0.1 * Math.max(0.4, Math.min(1.6, ai.reputation / Math.max(10, player.reputation)));
      let moved = 0;
      for (const c of HALLS) {
        const room = Math.max(0, (D[ai.id]?.hallCap[c] ?? 0) - (c === 'gpu' ? ownGpuMW(ai) : 0) - ai.leasedMW[c]);
        const mv = Math.min(room, player.leasedMW[c] * pull);
        player.leasedMW[c] -= mv;
        ai.leasedMW[c] += mv;
        moved += mv;
      }
      if (moved >= 0.5) {
        pay(5e6);
        logEvent(state, 'bad', `${ai.name} lured ${moved.toFixed(1)} MW of tenants away from you with a better deal. Reputation and fair lease prices keep tenants loyal.`, { firm: 0, learn: 'sla' });
        continue;
      }
    }
    if (def.personality === 'opportunist' && (ai.relations[0] ?? 0) < 0 && ai.cash > 60e6) {
      pay(15e6);
      if (chance(state.rng, 1 - cyberShield(state, 0))) {
        state.events.push({ id: 'cyberattack', untilDay: day + 5, firm: 0 });
        logEvent(state, 'bad', 'Hackers broke into your control systems: your halls are crippled for days. A security operations center would have stopped most of it.', { firm: 0, learn: 'reliability' });
      } else logEvent(state, 'good', 'Your security center stopped an intrusion into your control systems.', { firm: 0 });
      if (chance(state.rng, 0.3)) {
        pay(50e6);
        ai.opinion = Math.max(0, ai.opinion - 15);
        ai.reputation = Math.max(5, ai.reputation - 10);
        logEvent(state, 'good', `Investigators traced the attack on you to ${ai.name}: it was fined $50M.`, { firm: 0 });
      }
    }
  }
}
