// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// M10 acceptance: the simulation keeps far ahead of real time with 1000+ buildings on the map.
import { describe, expect, it } from 'vitest';
import { BState, bdef, stepTick } from '../../src/sim';
import { game } from './helpers';

describe('performance', () => {
  it('steps 1000+ buildings much faster than the fastest game speed needs', () => {
    const s = game('texas', 'sandbox', 77);
    const firm = s.firms[0]!;
    firm.cash = 1e12;
    // Hand the player every open parcel and carpet it with small buildings.
    const types = ['battery', 'gaspeaker', 'cool_dry', 'substation', 'rdlab'];
    let n = 0;
    for (const p of s.parcels) {
      if (p.owner !== -1) continue;
      p.owner = 0;
      for (let dy = 0; dy + 2 <= p.size; dy += 2) {
        for (let dx = 0; dx + 2 <= p.size; dx += 2) {
          const type = types[n % types.length]!;
          const def = bdef(type);
          const b = { uid: s.nextUid++, type, firm: 0, x: p.x0 + dx, y: p.y0 + dy, parcel: p.id, state: BState.On, days: 0, daysTotal: 0, eff: 0, paid: def.capex, builtDay: 0, soc: 0 };
          s.buildings.push(b);
          for (let yy = 0; yy < def.h; yy++) for (let xx = 0; xx < def.w; xx++) s.map.bld[(b.y + yy) * s.map.w + b.x + xx] = b.uid;
          n++;
        }
      }
    }
    // Fill the leftover edge tiles with one-tile buildings.
    for (const p of s.parcels) {
      if (p.owner !== 0) continue;
      for (let dy = 0; dy < p.size; dy++) {
        for (let dx = 0; dx < p.size; dx++) {
          const i = (p.y0 + dy) * s.map.w + p.x0 + dx;
          if (s.map.bld[i] || s.map.tile[i] === 1) continue;
          const type = n % 2 ? 'park' : 'drycask';
          const b = { uid: s.nextUid++, type, firm: 0, x: p.x0 + dx, y: p.y0 + dy, parcel: p.id, state: BState.On, days: 0, daysTotal: 0, eff: 0, paid: bdef(type).capex, builtDay: 0 };
          s.buildings.push(b);
          s.map.bld[i] = b.uid;
          n++;
        }
      }
    }
    s.flags.rev = (s.flags.rev ?? 0) + 1;
    expect(s.buildings.length).toBeGreaterThan(1000);
    const ticks = 24 * 20;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) stepTick(s);
    const perTick = (performance.now() - t0) / ticks;
    // The fastest speed runs 64 ticks a second: each tick must take well under 15 ms. Budget 6 ms here.
    expect(perTick).toBeLessThan(6);
    expect(Number.isFinite(firm.cash)).toBe(true);
  });
});
