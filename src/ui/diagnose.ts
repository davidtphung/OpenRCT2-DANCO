// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Click-to-fix for alert badges: what is wrong with a building, why, and one-click fixes that go through
// normal game commands (so every rule, price and permit still applies).

import { findSpot } from '../advisor/actions';
import { money } from '../advisor/chief';
import { BState, bdef, combineFx, cyberShield, derived, hazardShield, interconnectQuote, type Building, type GameState } from '../sim';
import type { Game } from '../game/controller';

export interface Fix {
  label: string;
  run: (game: Game) => string;
  testid?: string;
}

export interface Diagnosis {
  title: string;
  detail: string;
  fixes: Fix[];
}

function buildNear(type: string): (game: Game) => string {
  return (game) => {
    const spot = findSpot(game.state, type);
    if (!spot) return `No free spot for a ${bdef(type).name} on your land.`;
    return game.exec({ t: 'build', firm: 0, type, x: spot.x, y: spot.y }).msg;
  };
}

/** The cost to rush a damaged building's repairs: crews on overtime, about 1.5% of its price per day saved. */
export function rushCost(b: Building): number {
  return Math.round(Math.max(250_000, bdef(b.type).capex * 0.015 * Math.ceil(b.days)) / 10_000) * 10_000;
}

export function diagnose(s: GameState, b: Building): Diagnosis | null {
  if (b.firm !== 0) return null;
  const def = bdef(b.type);
  const firm = s.firms[0]!;
  const d = derived(s)[0]!;
  if (b.state === BState.Broken) {
    const cost = rushCost(b);
    return {
      title: 'Damaged: under repair',
      detail: `A storm, flood, fire, tornado, hail, a solar storm, an electromagnetic pulse or a reactor trip knocked this ${def.name} out. Repair crews finish in ${Math.ceil(b.days)} days; until then it earns and supplies nothing. Where a site sits matters: river parcels flood, forest parcels burn, plains take tornadoes.`,
      fixes: [
        { label: `Rush the repairs now (${money(cost)})`, testid: 'fix-rush', run: (game) => game.exec({ t: 'rush', firm: 0, uid: b.uid }).msg },
        ...(hazardShield(s, 0) < 0.3 ? [{ label: 'Build a Grid hardening yard (spare transformers, surge and GIC blockers)', run: buildNear('hardening') }] : []),
        ...(!firm.techs.includes('emp-shielding') && firm.researching !== 'emp-shielding' ? [{ label: 'Research EMP and geomagnetic hardening', run: (game: Game) => game.exec({ t: 'research', firm: 0, tech: 'emp-shielding' }).msg }] : []),
        ...(d.fireCut <= 0 ? [{ label: 'Build a Fire station (30% less storm and fire damage)', run: buildNear('firestation') }] : []),
      ],
    };
  }
  if (b.state === BState.Off) {
    return { title: 'Switched off', detail: `This ${def.name} is switched off: it earns and consumes nothing.`, fixes: [{ label: 'Switch it back on', testid: 'fix-on', run: (game) => game.exec({ t: 'toggle', firm: 0, uid: b.uid }).msg }] };
  }
  if (b.state !== BState.On) return null;
  if (def.hall && firm.dcTripped) {
    return {
      title: 'Halls tripped on over-temperature',
      detail: 'The cooling lost power or capacity, the halls overheated and shut down to protect the servers. They restart once they cool below 86 °F (30 °C). Spare cooling and batteries break this failure chain.',
      fixes: [
        { label: 'Add a Dry cooler yard', testid: 'fix-cool', run: buildNear('cool_dry') },
        { label: 'Add battery storage (rides through dips)', run: buildNear('battery') },
      ],
    };
  }
  const eff = Math.abs(b.eff);
  const cyber = combineFx(s).cyber[0] ?? 1;
  if ((def.hall || def.quantum) && cyber < 0.999) {
    const fixes: Fix[] = [];
    if (cyberShield(s, 0) < 0.5) fixes.push({ label: 'Build a Security operations center (60% less harm)', testid: 'fix-soc', run: buildNear('soc') });
    if (!firm.techs.includes('cyber-defense') && firm.researching !== 'cyber-defense') fixes.push({ label: 'Research Zero-trust OT security', run: (game) => game.exec({ t: 'research', firm: 0, tech: 'cyber-defense' }).msg });
    return {
      title: `Cyberattack: ${Math.round((1 - cyber) * 100)}% of your compute is offline`,
      detail: 'Attackers got into control systems. Recovery takes a day or two; tenants notice every hour of downtime.',
      fixes,
    };
  }
  if (def.hall && firm.live.coolShort > 0.01) {
    return { title: `Cooling short by ${Math.round(firm.live.coolShort * 100)}%`, detail: 'Your halls make more heat than your cooling plants can remove, so the servers are throttled.', fixes: [{ label: 'Add a Dry cooler yard', testid: 'fix-cool', run: buildNear('cool_dry') }] };
  }
  if (def.quantum && (b.cooldown ?? 0) > 0) {
    return {
      title: `Cooling down: ${Math.ceil(b.cooldown ?? 0)} days`,
      detail: 'A power dip ruined the qubits’ coherence and the refrigerators must cool back down. Any dip in critical power does this.',
      fixes: [{ label: 'Add battery storage so it never happens again', run: buildNear('battery') }],
    };
  }
  if (eff >= 0.5) return null;
  const why = b.why ?? '';
  if (why === 'power shortage') {
    const parcel = s.parcels[b.parcel]!;
    const subMW = s.buildings.filter((x) => x.firm === 0 && x.parcel === parcel.id && x.type === 'substation' && x.state === BState.On).length * 200;
    const fixes: Fix[] = [];
    if (subMW < parcel.gridMW) fixes.push({ label: 'Build another substation on this parcel', testid: 'fix-sub', run: buildNear('substation') });
    const q = interconnectQuote(s, firm, 100);
    fixes.push({ label: `Request a 100 MW bigger grid connection (${money(q.cost)}, ${q.days} days)`, run: (game) => game.exec({ t: 'interconnect', firm: 0, parcel: parcel.id, mw: 100 }).msg });
    fixes.push({ label: 'Build a gas peaker for on-site power', run: buildNear('gaspeaker') });
    return {
      title: `Running at ${Math.round(eff * 100)}%: not enough power`,
      detail: `Your sites want more power than your grid connection and plants can deliver (load ${firm.live.loadMW.toFixed(0)} MW, connection ${firm.live.gridCapMW.toFixed(0)} MW, own generation ${firm.live.genMW.toFixed(0)} MW).`,
      fixes,
    };
  }
  if (why === 'water shortage') {
    return {
      title: `Running at ${Math.round(eff * 100)}%: water shortage`,
      detail: `Your operations use more water than your rights cover (${d.waterRights.toFixed(0)} acre-feet a day).`,
      fixes: [
        { label: 'Buy 200 acre-feet of water rights', testid: 'fix-water', run: (game) => game.exec({ t: 'trade', firm: 0, symbol: 'water', qty: 200 }).msg },
        { label: 'Build a Desalination plant', run: buildNear('desal') },
      ],
    };
  }
  if (why === 'strike') {
    return { title: 'Workers on strike', detail: 'Labour unrest has stopped the site. Investment in the town eases tensions.', fixes: [{ label: 'Fund $5M of housing, parks and schools', run: (game) => game.exec({ t: 'community', firm: 0, amount: 5e6 }).msg }] };
  }
  if (why) return { title: `Running at ${Math.round(eff * 100)}%`, detail: why.charAt(0).toUpperCase() + why.slice(1) + '.', fixes: [] };
  return { title: `Running at ${Math.round(eff * 100)}%`, detail: 'Output is low. Check Ops for power, cooling and water.', fixes: [] };
}
