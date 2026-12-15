// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Trucks: simple agents that path along the road network (breadth-first search
// over road tiles) between the edge of the map and a site. Materials trucks
// gate construction: a site cannot finish until its deliveries arrive, so a
// site cut off from the road network never completes.

import { bdef } from './data';
import { byUid } from './derived';
import { BState, Tile, type Building, type GameState, type MapState, type Truck } from './types';

const MAX_TRUCKS = 500;

export function isRoadTile(t: number): boolean {
  return t === Tile.Road || t === Tile.Bridge || t === Tile.PrivateRoad;
}

/** Road tile next to (or nearest to) a building's footprint. */
export function accessTile(map: MapState, b: Building): number {
  const def = bdef(b.type);
  let best = -1;
  let bestD = 1e9;
  const cx = b.x + def.w / 2;
  const cy = b.y + def.h / 2;
  const r = 9;
  for (let y = Math.max(0, b.y - r); y < Math.min(map.h, b.y + def.h + r); y++) {
    for (let x = Math.max(0, b.x - r); x < Math.min(map.w, b.x + def.w + r); x++) {
      const i = y * map.w + x;
      if (!isRoadTile(map.tile[i] as number)) continue;
      const dx = x < b.x ? b.x - x : x >= b.x + def.w ? x - (b.x + def.w - 1) : 0;
      const dy = y < b.y ? b.y - y : y >= b.y + def.h ? y - (b.y + def.h - 1) : 0;
      const dist = dx + dy + 0.001 * (Math.abs(x - cx) + Math.abs(y - cy));
      if (dist < bestD) {
        bestD = dist;
        best = i;
      }
    }
  }
  return best;
}

/** Shortest road path between two road tiles (inclusive), or [] if unreachable. */
export function roadPath(map: MapState, from: number, to: number): number[] {
  if (from < 0 || to < 0) return [];
  const prev = new Int32Array(map.w * map.h).fill(-2);
  const queue = new Int32Array(map.w * map.h);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  prev[from] = -1;
  const w = map.w;
  while (head < tail) {
    const cur = queue[head++] as number;
    if (cur === to) break;
    const x = cur % w;
    const y = (cur - x) / w;
    const nb = [x > 0 ? cur - 1 : -1, x < w - 1 ? cur + 1 : -1, y > 0 ? cur - w : -1, y < map.h - 1 ? cur + w : -1];
    for (const n of nb) {
      if (n < 0 || prev[n] !== -2 || !isRoadTile(map.tile[n] as number)) continue;
      prev[n] = cur;
      queue[tail++] = n;
    }
  }
  if (prev[to] === -2) return [];
  const path: number[] = [];
  for (let cur = to; cur !== -1; cur = prev[cur] as number) path.push(cur);
  return path.reverse();
}

/** The map-edge road tile closest to a target tile: where trucks enter and leave. */
export function depotFor(map: MapState, target: number): number {
  const x = target % map.w;
  const y = Math.floor(target / map.w);
  const snap = (v: number) => Math.round(v / 8) * 8;
  const candidates = [snap(x), (map.h - 1) * map.w + snap(x), snap(y) * map.w, snap(y) * map.w + map.w - 1];
  let best = candidates[0] as number;
  let bestD = 1e9;
  for (const c of candidates) {
    const cx = c % map.w;
    const cy = Math.floor(c / map.w);
    const d = Math.abs(cx - x) + Math.abs(cy - y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export function spawnTruck(state: GameState, b: Building, kind: Truck['kind'], outbound = false): boolean {
  if (state.trucks.length >= MAX_TRUCKS) return false;
  const site = accessTile(state.map, b);
  if (site < 0) return false;
  const depot = depotFor(state.map, site);
  const path = outbound ? roadPath(state.map, site, depot) : roadPath(state.map, depot, site);
  if (path.length < 2) return false;
  state.trucks.push({ id: state.nextId++, firm: b.firm, kind, path, pos: 0, speed: kind === 'crew' ? 2.6 : 2, bld: outbound ? 0 : b.uid });
  return true;
}

/** Move every truck one hour along its path; deliver and turn around at the end. */
export function stepTrucks(state: GameState): void {
  if (state.trucks.length === 0) return;
  const keep: Truck[] = [];
  for (const t of state.trucks) {
    t.pos += t.speed;
    if (t.pos < t.path.length - 1) {
      keep.push(t);
      continue;
    }
    if (t.bld !== 0) {
      if (t.kind === 'materials') {
        const b = byUid(state, t.bld);
        if (b && (b.trucks ?? 0) > 0) b.trucks = (b.trucks ?? 0) - 1;
      }
      // Drive back out the way it came.
      t.path = [...t.path].reverse();
      t.pos = 0;
      t.bld = 0;
      keep.push(t);
    }
  }
  state.trucks = keep;
}

/** Ambient traffic that follows real activity: fuel in, goods out, crews at shift change. */
export function spawnDailyTraffic(state: GameState, hour: number): void {
  if (hour !== 6 && hour !== 12 && hour !== 18) return;
  const seenParcel = new Set<number>();
  for (const b of state.buildings) {
    if (b.state !== BState.On) continue;
    const def = bdef(b.type);
    if (hour === 12) {
      if (def.gen?.fuel === 'coal' && b.eff > 0.05) spawnTruck(state, b, 'fuel');
      if (def.process && b.eff > 0.05) spawnTruck(state, b, 'goods', true);
    } else if (def.workers >= 20 && !seenParcel.has(b.parcel)) {
      seenParcel.add(b.parcel);
      spawnTruck(state, b, 'crew', hour === 18);
    }
  }
}
