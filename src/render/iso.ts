// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Isometric projection maths and colour helpers shared by the renderer and the
// sprite painter. Classic 2:1 diamond tiles; the viewer looks from the south.

export const TW = 64;
export const TH = 32;
export const HW = TW / 2;
export const HH = TH / 2;

export interface Camera {
  /** World-space point at the centre of the screen. */
  x: number;
  y: number;
  zoom: number;
}

/** World position of a tile's top (back) vertex. */
export function tileToWorld(tx: number, ty: number): [number, number] {
  return [(tx - ty) * HW, (tx + ty) * HH];
}

/** Fractional tile coordinates under a world point. */
export function worldToTile(wx: number, wy: number): [number, number] {
  const a = wx / HW;
  const b = wy / HH;
  return [(a + b) / 2, (b - a) / 2];
}

export function screenToWorld(cam: Camera, sx: number, sy: number, width: number, height: number): [number, number] {
  return [(sx - width / 2) / cam.zoom + cam.x, (sy - height / 2) / cam.zoom + cam.y];
}

export function worldToScreen(cam: Camera, wx: number, wy: number, width: number, height: number): [number, number] {
  return [(wx - cam.x) * cam.zoom + width / 2, (wy - cam.y) * cam.zoom + height / 2];
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Lighten (f > 1) or darken (f < 1) a hex colour. */
export function shade(hex: string, f: number): string {
  const [r, g, b] = parseHex(hex);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1))));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Mix two hex colours. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
}

/** Okabe-Ito colourblind-safe colours for energy sources, used by the dispatch chart and the map. */
export const FUEL_COLOR: Record<string, string> = {
  nuclear: '#CC79A7',
  geothermal: '#D55E00',
  hydro: '#0072B2',
  coal: '#3d3d3d',
  other: '#8a7355',
  gas: '#E69F00',
  import: '#9aa4ad',
  wind: '#56B4E9',
  solar: '#F0E442',
  storage: '#009E73',
};

export const FUEL_LABEL: Record<string, string> = {
  nuclear: 'Nuclear',
  geothermal: 'Geothermal',
  hydro: 'Hydro',
  coal: 'Coal',
  other: 'Other',
  gas: 'Gas',
  import: 'Imports',
  wind: 'Wind',
  solar: 'Solar',
  storage: 'Storage',
};

/** Viridis-like ramp (perceptually ordered, colourblind-safe) for heat-map overlays. t in 0..1. */
export function ramp(t: number): string {
  const stops: [number, number, number][] = [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ];
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}
