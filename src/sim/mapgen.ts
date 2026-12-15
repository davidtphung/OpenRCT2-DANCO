// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Deterministic region map generation. The map is a square county laid out on a
// section-line road grid: every 8th row and column is a public road, and the
// 7x7 blocks between them are parcels. Each parcel is "powered land" with its
// own grid interconnection allotment, water rights, resource quality, terrain
// type and market-roll token.

import { PARCEL_TYPES, TOKENS, YIELD_QTY } from './data';
import { makeRng, rand, randRange, shuffle, type Rng } from './rng';
import { Tile, type MapState, type Parcel, type RegionDef } from './types';

export const PARCELS_PER_SIDE = 8;
export const PARCEL_PITCH = 8;
export const PARCEL_SIZE = 7;
export const MAP_SIZE = PARCELS_PER_SIDE * PARCEL_PITCH + 1;

export const TOKEN_PIPS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function smoothNoise(rng: Rng, n: number, cells: number): number[] {
  // Bilinear interpolation of a coarse random lattice gives gently clustered values.
  const lat: number[] = [];
  for (let i = 0; i < (cells + 1) * (cells + 1); i++) lat.push(rand(rng));
  const out: number[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const fx = (x / (n - 1)) * cells;
      const fy = (y / (n - 1)) * cells;
      const x0 = Math.min(cells - 1, Math.floor(fx));
      const y0 = Math.min(cells - 1, Math.floor(fy));
      const tx = fx - x0;
      const ty = fy - y0;
      const a = lat[y0 * (cells + 1) + x0] as number;
      const b = lat[y0 * (cells + 1) + x0 + 1] as number;
      const c = lat[(y0 + 1) * (cells + 1) + x0] as number;
      const d = lat[(y0 + 1) * (cells + 1) + x0 + 1] as number;
      out.push(a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty);
    }
  }
  return out;
}

export interface GeneratedMap {
  map: MapState;
  parcels: Parcel[];
}

export function generateMap(region: RegionDef, seed: number): GeneratedMap {
  const rng = makeRng(seed ^ 0x5eed1234);
  const n = PARCELS_PER_SIDE;
  const size = MAP_SIZE;
  const tile = new Uint8Array(size * size);
  const bld = new Int32Array(size * size);
  const parcelOf = new Int16Array(size * size).fill(-1);

  // --- public road grid
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x % PARCEL_PITCH === 0 || y % PARCEL_PITCH === 0) tile[y * size + x] = Tile.Road;
    }
  }

  // --- town: the four centre parcels plus up to two seeded suburbs
  const town = new Set<number>([3 * n + 3, 3 * n + 4, 4 * n + 3, 4 * n + 4]);
  const suburbCandidates = shuffle(rng, [2 * n + 3, 2 * n + 4, 5 * n + 3, 5 * n + 4, 3 * n + 2, 4 * n + 2, 3 * n + 5, 4 * n + 5]);
  const suburbs = 1 + Math.floor(rand(rng) * 2);
  for (let i = 0; i < suburbs; i++) town.add(suburbCandidates[i] as number);

  // --- rivers: straight meanders down a parcel column and/or across a row, away from the town core
  const riverParcels = new Set<number>();
  const riverCols: number[] = [];
  const riverRows: number[] = [];
  const hasRiverType = (region.parcelTypes.river ?? 0) > 0;
  if (region.water.rivers >= 1 && hasRiverType) {
    const col = shuffle(rng, [1, 2, 5, 6])[0] as number;
    riverCols.push(col);
    for (let py = 0; py < n; py++) if (!town.has(py * n + col)) riverParcels.add(py * n + col);
  }
  if (region.water.rivers >= 2 && hasRiverType) {
    const row = shuffle(rng, [1, 6])[0] as number;
    riverRows.push(row);
    for (let px = 0; px < n; px++) if (!town.has(row * n + px)) riverParcels.add(row * n + px);
  }

  // --- parcel types: smooth noise, rank-transformed so the region's weights are honoured
  const weights = Object.entries(region.parcelTypes).filter(([k, w]) => k !== 'river' && w > 0);
  const totalW = weights.reduce((s, [, w]) => s + w, 0);
  const noise = smoothNoise(rng, n, 3);
  const open: number[] = [];
  for (let i = 0; i < n * n; i++) if (!town.has(i) && !riverParcels.has(i)) open.push(i);
  const ranked = [...open].sort((a, b) => (noise[a] as number) - (noise[b] as number));
  const typeOf: string[] = new Array<string>(n * n).fill('plains');
  ranked.forEach((p, rank) => {
    const q = ((rank + 0.5) / ranked.length) * totalW;
    let acc = 0;
    let chosen = weights[0]?.[0] ?? 'plains';
    for (const [k, w] of weights) {
      acc += w;
      if (q <= acc) {
        chosen = k;
        break;
      }
    }
    typeOf[p] = chosen;
  });
  for (const p of riverParcels) typeOf[p] = 'river';

  // --- tokens for parcels that have a yield
  const tokenBag = shuffle(rng, [...TOKENS]);
  let tokenIdx = 0;
  const heatNoise = smoothNoise(rng, n, 2);
  const gridNoise = smoothNoise(rng, n, 4);

  const parcels: Parcel[] = [];
  for (let py = 0; py < n; py++) {
    for (let px = 0; px < n; px++) {
      const id = py * n + px;
      const isTown = town.has(id);
      const type = isTown ? 'plains' : (typeOf[id] as string);
      const def = PARCEL_TYPES[type] ?? PARCEL_TYPES.plains!;
      let yieldSym = isTown ? null : def.yield;
      const override = region.yieldOverrides?.[type];
      if (yieldSym && override) yieldSym = override;
      const token = yieldSym ? (tokenBag[tokenIdx++ % tokenBag.length] as number) : 0;
      const yieldQty = yieldSym ? (override ? (YIELD_QTY[override] ?? def.qty) : def.qty) : 0;
      const townDist = Math.max(Math.abs(px - 3.5), Math.abs(py - 3.5));
      const nearTown = townDist < 2;
      const g = gridNoise[id] as number;
      const gridMW = isTown ? 0 : Math.round((40 + 230 * g * g + (nearTown ? 40 : 0)) / 10) * 10;
      const heat = isTown
        ? 0
        : clamp01(region.resource.geothermal * (0.35 + 0.5 * (heatNoise[id] as number)) + def.heat * (0.4 + region.resource.geothermal) + randRange(rng, -0.03, 0.03));
      const solar = clamp01(region.resource.solar + def.solar + randRange(rng, -0.04, 0.04));
      const wind = clamp01(region.resource.wind + def.wind + randRange(rng, -0.05, 0.05));
      const waterAF = isTown ? 0 : Math.round(6 * def.water * (1 - 0.6 * region.water.stress) * randRange(rng, 0.75, 1.3) * 10) / 10;
      const pips = TOKEN_PIPS[token] ?? 0;
      const price = isTown
        ? 0
        : Math.round(
            (region.landPricePerTile * PARCEL_SIZE * PARCEL_SIZE * def.price * (0.65 + gridMW / 260 + pips * 0.04 + heat * 0.25) * (nearTown ? 1.25 : 1)) / 10000,
          ) * 10000;
      parcels.push({
        id,
        px,
        py,
        x0: px * PARCEL_PITCH + 1,
        y0: py * PARCEL_PITCH + 1,
        size: PARCEL_SIZE,
        type,
        token,
        yield: yieldSym,
        yieldQty,
        gridMW,
        queueMW: 0,
        queueReadyDay: 0,
        waterAF,
        solar,
        wind,
        heat,
        river: !isTown && type === 'river',
        owner: isTown ? -2 : -1,
        price,
        auction: null,
      });
    }
  }

  // --- tiles inside parcels
  for (const p of parcels) {
    for (let dy = 0; dy < p.size; dy++) {
      for (let dx = 0; dx < p.size; dx++) {
        const x = p.x0 + dx;
        const y = p.y0 + dy;
        const i = y * size + x;
        parcelOf[i] = p.id;
        if (p.owner === -2) {
          tile[i] = rand(rng) < 0.1 ? Tile.Trees : Tile.Town;
          continue;
        }
        const r = rand(rng);
        if (p.type === 'forest') tile[i] = r < 0.55 ? Tile.Trees : Tile.Land;
        else if (p.type === 'ridge' || p.type === 'mesa') tile[i] = r < 0.16 ? Tile.Rocks : r < 0.2 ? Tile.Trees : Tile.Land;
        else if (p.type === 'plains' || p.type === 'river' || p.type === 'seam' || p.type === 'basin') tile[i] = r < 0.07 ? Tile.Trees : Tile.Land;
        else if (p.type === 'hotspring') tile[i] = r < 0.06 ? Tile.Rocks : Tile.Land;
        else tile[i] = r < 0.03 ? Tile.Rocks : Tile.Land;
      }
    }
  }

  // --- carve the rivers (two tiles wide), bridging the public roads
  const phase = randRange(rng, 0, 6.28);
  for (const col of riverCols) {
    for (let y = 0; y < size; y++) {
      const py = Math.min(n - 1, Math.floor((y - 1) / PARCEL_PITCH));
      if (y % PARCEL_PITCH !== 0 && town.has(py * n + col)) continue;
      const xr = col * PARCEL_PITCH + 3 + Math.round(1.6 * Math.sin(y * 0.33 + phase));
      for (const x of [xr, xr + 1]) {
        const i = y * size + x;
        tile[i] = tile[i] === Tile.Road ? Tile.Bridge : Tile.Water;
      }
    }
  }
  for (const row of riverRows) {
    for (let x = 0; x < size; x++) {
      const px = Math.min(n - 1, Math.floor((x - 1) / PARCEL_PITCH));
      if (x % PARCEL_PITCH !== 0 && town.has(row * n + px)) continue;
      const yr = row * PARCEL_PITCH + 3 + Math.round(1.6 * Math.sin(x * 0.31 + phase * 1.7));
      for (const y of [yr, yr + 1]) {
        const i = y * size + x;
        tile[i] = tile[i] === Tile.Road || tile[i] === Tile.Bridge ? Tile.Bridge : Tile.Water;
      }
    }
  }

  return { map: { w: size, h: size, tile, bld, parcel: parcelOf }, parcels };
}

export function parcelAt(map: MapState, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return -1;
  return map.parcel[y * map.w + x] as number;
}
