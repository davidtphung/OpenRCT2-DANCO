// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Event cards: hazards, price shocks, grid faults and the occasional windfall.
// A card is drawn when the daily market roll is 7; footprint thresholds can
// also trigger pollution events for everyone.

import { BAL, bdef, EVENT, EVENTS, region as regionOf } from './data';
import { levelOf } from './level';
import { siteExposure } from './build';
import { derived, touch } from './derived';
import { logEvent } from './log';
import { chance, pick, pickWeighted, randInt } from './rng';
import { BState, type GameState } from './types';
import { dayOf, hazardShield } from './weather';

export function isActive(state: GameState, id: string): boolean {
  return state.events.some((e) => e.id === id);
}

export function drawEvent(state: GameState): void {
  const reg = regionOf(state.cfg.regionId);
  const candidates = EVENTS.filter((e) => e.weight > 0 && !isActive(state, e.id));
  const def = pickWeighted(state.rng, candidates, (e) => e.weight * (e.risk ? 0.15 + 2 * (reg.risk[e.risk] ?? 0) : 1));
  if (def) startEvent(state, def.id);
}

export function startEvent(state: GameState, id: string): void {
  const def = EVENT[id];
  if (!def || isActive(state, id)) return;
  const day = dayOf(state.tick);
  let firm = -1;
  let fuel: string | undefined;
  const fx = def.fx;
  const alive = state.firms.filter((f) => f.alive);
  let detail = '';
  if (fx.strike || fx.cyber) {
    const targets = alive.filter((f) => state.buildings.some((b) => b.firm === f.id && b.state === BState.On && (fx.strike ? !!bdef(b.type).process : !!bdef(b.type).hall)));
    const target = targets.length ? pick(state.rng, targets) : undefined;
    if (!target) return;
    firm = target.id;
    detail = ` Target: ${target.name}.`;
  }
  if (fx.fleetOutageRandom) {
    const fuels = state.grid.fleet.filter((u) => u.mw > 50 && u.fuel !== 'solar' && u.fuel !== 'wind').map((u) => u.fuel);
    fuel = fuels.length ? pick(state.rng, fuels) : 'gas';
    detail = ` A large ${fuel} unit is out.`;
  }
  if (fx.damage) {
    let hit = 0;
    for (const b of state.buildings) {
      if (b.state !== BState.On || bdef(b.type).cat === 'community') continue;
      // Where a site sits matters: river parcels flood, forest parcels burn.
      const exposure = siteExposure(state.parcels[b.parcel]?.type ?? 'plains', id);
      const cut = derived(state)[b.firm]?.fireCut ?? 0;
      const hard = hazardShield(state, b.firm) > 0 ? 0.15 : 0;
      const hail = id === 'hailstorm' && bdef(b.type).gen?.fuel === 'solar' ? 3 : 1;
      if (chance(state.rng, Math.min(0.9, fx.damage * exposure * hail * levelOf(state).damage * (1 - cut) * (1 - hard)))) {
        b.state = BState.Broken;
        b.days = randInt(state.rng, 4, 14);
        b.daysTotal = b.days;
        b.eff = 0;
        hit++;
      }
    }
    if (hit) {
      detail += ` ${hit} site${hit > 1 ? 's' : ''} damaged.`;
      touch(state);
    }
  }
  if (fx.electricalDamage) {
    let hit = 0;
    for (const b of state.buildings) {
      if (b.state !== BState.On) continue;
      const def = bdef(b.type);
      if (!(def.hall || def.quantum || def.substationMW || def.storage || def.cooling)) continue;
      const shield = hazardShield(state, b.firm);
      if (chance(state.rng, Math.min(0.9, fx.electricalDamage * levelOf(state).damage * (1 - shield)))) {
        b.state = BState.Broken;
        b.days = randInt(state.rng, 3, 10);
        b.daysTotal = b.days;
        b.eff = 0;
        hit++;
      }
    }
    if (hit) {
      detail += ` ${hit} site${hit > 1 ? 's' : ''} knocked out.`;
      touch(state);
    }
  }
  if (fx.nuclearTripDays) {
    let tripped = 0;
    for (const b of state.buildings) {
      if (b.state === BState.On && bdef(b.type).gen?.fuel === 'nuclear') {
        b.state = BState.Broken;
        b.days = fx.nuclearTripDays;
        b.daysTotal = b.days;
        b.eff = 0;
        tripped++;
      }
    }
    if (tripped) touch(state);
  }
  if (fx.opinionAll) for (const f of alive) f.opinion = Math.max(0, Math.min(100, f.opinion + fx.opinionAll));
  state.events.push({ id, untilDay: day + def.days, firm, fuel });
  logEvent(state, 'event', `${def.title}. ${def.text}${detail} (${def.days} days)`, { firm: firm >= 0 ? firm : undefined, learn: def.learn });
}

/** Expire finished events and let a high footprint trigger pollution events. */
export function stepEventsDaily(state: GameState): void {
  const day = dayOf(state.tick);
  const before = state.events.length;
  state.events = state.events.filter((e) => e.untilDay > day);
  if (state.events.length !== before) touch(state);
  const f = state.footprint.value;
  if (f >= BAL.footprint.elevated && !isActive(state, 'smog-alert') && chance(state.rng, 0.03 + (f - BAL.footprint.elevated) * 0.004)) startEvent(state, 'smog-alert');
  if (f >= 50 && !isActive(state, 'carbon-shock') && chance(state.rng, 0.006)) startEvent(state, 'carbon-shock');
}
