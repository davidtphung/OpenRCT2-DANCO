// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Original procedural art. Every building, tree and house is painted from a few
// isometric primitives (boxes, cylinders, pitched roofs, panels) onto an
// off-screen canvas and cached. No image files, nothing copied from any other
// game. See docs/ART.md for the style rules.

import { HH, HW, shade } from './iso';

/** Vertical room above the footprint for tall structures, in sprite pixels. */
export const SPRITE_HEADROOM = 132;
const SCALE = 2;

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Offset from the footprint's top vertex (world px) to the sprite's top-left. */
  ox: number;
  oy: number;
  w: number;
  h: number;
}

type Ctx = CanvasRenderingContext2D;

/** Painter bound to a footprint origin: (u, v) in tiles, z in pixels of height. */
class Pen {
  constructor(
    readonly c: Ctx,
    readonly ox: number,
    readonly oy: number,
  ) {}

  p(u: number, v: number, z = 0): [number, number] {
    return [this.ox + (u - v) * HW, this.oy + (u + v) * HH - z];
  }

  poly(points: [number, number][], fill: string, stroke?: string): void {
    const c = this.c;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 0.6;
      c.stroke();
    }
  }

  /** Flat quad on the ground or at height z. */
  quad(u0: number, v0: number, u1: number, v1: number, z: number, fill: string, stroke?: string): void {
    this.poly([this.p(u0, v0, z), this.p(u1, v0, z), this.p(u1, v1, z), this.p(u0, v1, z)], fill, stroke);
  }

  /** Solid box: top face plus the two faces that point at the viewer. */
  box(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, color: string, top?: string): void {
    this.poly([this.p(u0, v1, z0), this.p(u1, v1, z0), this.p(u1, v1, z1), this.p(u0, v1, z1)], shade(color, 0.82));
    this.poly([this.p(u1, v0, z0), this.p(u1, v1, z0), this.p(u1, v1, z1), this.p(u1, v0, z1)], shade(color, 0.64));
    this.quad(u0, v0, u1, v1, z1, top ?? color, shade(color, 0.6));
  }

  /** Vertical cylinder centred on (u, v) with radius r tiles. */
  cyl(u: number, v: number, r: number, z0: number, z1: number, color: string, top?: string): void {
    const c = this.c;
    const [x, y0] = this.p(u, v, z0);
    const [, y1] = this.p(u, v, z1);
    const rx = r * HW * 1.25;
    const ry = r * HH * 1.25;
    const g = c.createLinearGradient(x - rx, 0, x + rx, 0);
    g.addColorStop(0, shade(color, 0.9));
    g.addColorStop(0.45, shade(color, 1.12));
    g.addColorStop(1, shade(color, 0.6));
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y0, rx, ry, 0, 0, Math.PI);
    c.lineTo(x - rx, y1);
    c.ellipse(x, y1, rx, ry, 0, Math.PI, 0, true);
    c.closePath();
    c.fill();
    c.fillStyle = top ?? shade(color, 1.08);
    c.beginPath();
    c.ellipse(x, y1, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = shade(color, 0.55);
    c.lineWidth = 0.6;
    c.stroke();
  }

  /** Gabled roof over a box footprint, ridge along u. */
  roof(u0: number, v0: number, u1: number, v1: number, z: number, rise: number, color: string): void {
    const vm = (v0 + v1) / 2;
    this.poly([this.p(u1, v0, z), this.p(u1, v1, z), this.p(u1, vm, z + rise)], shade(color, 0.6));
    this.poly([this.p(u0, v1, z), this.p(u1, v1, z), this.p(u1, vm, z + rise), this.p(u0, vm, z + rise)], shade(color, 0.85));
    this.poly([this.p(u0, v0, z), this.p(u1, v0, z), this.p(u1, vm, z + rise), this.p(u0, vm, z + rise)], color);
  }

  line(a: [number, number], b: [number, number], color: string, width = 1): void {
    const c = this.c;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
  }

  dot(u: number, v: number, z: number, r: number, color: string): void {
    const [x, y] = this.p(u, v, z);
    this.c.fillStyle = color;
    this.c.beginPath();
    this.c.arc(x, y, r, 0, Math.PI * 2);
    this.c.fill();
  }

  /** Company colour band along the viewer-facing walls. */
  trim(u0: number, v0: number, u1: number, v1: number, z: number, color: string, thickness = 3): void {
    this.poly([this.p(u0, v1, z), this.p(u1, v1, z), this.p(u1, v1, z + thickness), this.p(u0, v1, z + thickness)], color);
    this.poly([this.p(u1, v0, z), this.p(u1, v1, z), this.p(u1, v1, z + thickness), this.p(u1, v0, z + thickness)], shade(color, 0.75));
  }
}

const CONCRETE = '#b9b4a8';
const GRAVEL = '#9d978a';
const STEEL = '#8d99a6';
const WHITE = '#e9ecef';
const DARK = '#3b4350';
const GLASS = '#7fb8d6';

type Painter = (pen: Pen, w: number, h: number, firm: string) => void;

function pad(pen: Pen, w: number, h: number, color = GRAVEL): void {
  pen.quad(0.04, 0.04, w - 0.04, h - 0.04, 0, color, shade(color, 0.8));
}

function shed(pen: Pen, u0: number, v0: number, u1: number, v1: number, z: number, wall: string, roofColor: string, firm: string): void {
  pen.box(u0, v0, u1, v1, 0, z, wall);
  pen.trim(u0, v0, u1, v1, z - 5, firm);
  pen.roof(u0, v0, u1, v1, z, 7, roofColor);
}

function stack(pen: Pen, u: number, v: number, z: number, color = '#c9c4b8', r = 0.09): void {
  pen.cyl(u, v, r, 0, z, color, DARK);
  const [x, y] = pen.p(u, v, z * 0.78);
  pen.c.fillStyle = '#c0392b';
  pen.c.fillRect(x - r * HW * 1.25, y, r * HW * 2.5, 3);
}

const PAINTERS: Record<string, Painter> = {
  substation: (pen, w, h, firm) => {
    pad(pen, w, h);
    pen.box(0.25, 0.3, 0.85, 0.9, 0, 12, '#6f7d8c');
    pen.box(1.1, 0.3, 1.7, 0.9, 0, 12, '#6f7d8c');
    for (const u of [0.4, 1.0, 1.6]) {
      pen.line(pen.p(u, 1.35, 0), pen.p(u, 1.35, 30), DARK, 1.6);
      pen.dot(u, 1.35, 30, 2, '#d7dde3');
    }
    pen.line(pen.p(0.4, 1.35, 30), pen.p(1.6, 1.35, 30), DARK, 1.2);
    pen.line(pen.p(0.4, 1.35, 24), pen.p(1.6, 1.35, 24), '#55606d', 0.8);
    pen.box(0.3, 1.55, 0.7, 1.85, 0, 9, WHITE);
    pen.trim(0.3, 1.55, 0.7, 1.85, 5, firm, 2);
  },
  rdlab: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    pen.box(0.2, 0.2, 1.8, 1.4, 0, 24, GLASS, '#dfe7ee');
    pen.trim(0.2, 0.2, 1.8, 1.4, 20, firm);
    pen.cyl(1.0, 0.8, 0.28, 24, 30, WHITE);
    pen.dot(1.0, 0.8, 36, 3, firm);
    pen.box(0.3, 1.5, 0.9, 1.8, 0, 8, WHITE);
  },
  park: (pen) => {
    pen.quad(0.03, 0.03, 0.97, 0.97, 0, '#7fc27a', '#5f9f5d');
    pen.cyl(0.35, 0.4, 0.04, 0, 10, '#7a5a3a');
    pen.dot(0.35, 0.4, 16, 9, '#3f8f4b');
    pen.dot(0.3, 0.38, 19, 6, '#58a85f');
    pen.box(0.6, 0.65, 0.85, 0.72, 0, 3, '#a9825a');
  },
  drycask: (pen) => {
    pen.quad(0.05, 0.05, 0.95, 0.95, 0, CONCRETE, shade(CONCRETE, 0.8));
    for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]] as const) pen.cyl(u, v, 0.14, 0, 13, '#d8d2c2');
  },
  coal: (pen, w, h, firm) => {
    pad(pen, w, h, '#7c776d');
    pen.poly([pen.p(0.2, 1.9), pen.p(1.2, 1.9), pen.p(1.2, 2.8), pen.p(0.2, 2.8)], '#2c2c2c');
    pen.poly([pen.p(0.3, 2.0), pen.p(1.1, 2.0), pen.p(0.7, 2.35, 16)], '#1d1d1d');
    pen.poly([pen.p(1.1, 2.0), pen.p(1.1, 2.7), pen.p(0.7, 2.35, 16)], '#333');
    pen.box(0.3, 0.3, 1.9, 1.5, 0, 46, '#8a8f98');
    pen.trim(0.3, 0.3, 1.9, 1.5, 38, firm, 4);
    pen.box(2.0, 0.5, 2.7, 1.3, 0, 22, '#9aa0a8');
    pen.line(pen.p(0.7, 2.3, 12), pen.p(1.1, 1.5, 36), '#555', 2.5);
    stack(pen, 2.35, 2.2, 96, '#d0cbc0', 0.11);
    stack(pen, 1.75, 2.4, 78, '#c5c0b5', 0.09);
  },
  gascc: (pen, w, h, firm) => {
    pad(pen, w, h);
    pen.box(0.25, 0.3, 1.5, 1.1, 0, 24, '#c9d1d9');
    pen.trim(0.25, 0.3, 1.5, 1.1, 18, firm);
    pen.box(1.7, 0.3, 2.7, 1.0, 0, 34, '#a9b4bf');
    stack(pen, 2.2, 0.65, 66, '#dcdcdc', 0.09);
    pen.cyl(0.6, 1.55, 0.2, 0, 14, '#dfe3e6');
    pen.cyl(1.2, 1.55, 0.2, 0, 14, '#dfe3e6');
    pen.box(1.8, 1.3, 2.6, 1.8, 0, 10, '#7f8b97');
  },
  gaspeaker: (pen, w, h, firm) => {
    pad(pen, w, h);
    pen.box(0.3, 0.35, 1.5, 1.0, 0, 16, '#cdd5dc');
    pen.trim(0.3, 0.35, 1.5, 1.0, 11, firm);
    stack(pen, 1.55, 0.7, 40, '#d9d9d9', 0.08);
    pen.cyl(0.55, 1.5, 0.18, 0, 10, '#e2e2e2');
    pen.box(1.0, 1.3, 1.7, 1.75, 0, 8, '#7f8b97');
  },
  solar: (pen, w, h, firm) => {
    pen.quad(0.03, 0.03, w - 0.03, h - 0.03, 0, '#a3a07f', '#8a8767');
    for (let r = 0; r < 5; r++) {
      const v0 = 0.2 + r * 0.54;
      for (let k = 0; k < 4; k++) {
        const u0 = 0.18 + k * 0.67;
        pen.poly([pen.p(u0, v0, 9), pen.p(u0 + 0.58, v0, 9), pen.p(u0 + 0.58, v0 + 0.38, 2), pen.p(u0, v0 + 0.38, 2)], '#24507f', '#9fc3e6');
        pen.line(pen.p(u0 + 0.29, v0, 9), pen.p(u0 + 0.29, v0 + 0.38, 2), '#6f9fd0', 0.5);
      }
    }
    pen.box(2.55, 2.55, 2.85, 2.85, 0, 8, WHITE);
    pen.trim(2.55, 2.55, 2.85, 2.85, 4, firm, 2);
  },
  wind: (pen, w, h, firm) => {
    pen.quad(0.03, 0.03, w - 0.03, h - 0.03, 0, '#8fb776', '#74995f');
    pen.box(2.4, 2.4, 2.8, 2.8, 0, 8, WHITE);
    pen.trim(2.4, 2.4, 2.8, 2.8, 4, firm, 2);
    for (const [u, v] of WIND_TOWERS) {
      const a = pen.p(u, v, 0);
      const b = pen.p(u, v, WIND_HUB);
      pen.c.fillStyle = '#eef1f4';
      pen.c.beginPath();
      pen.c.moveTo(a[0] - 2.2, a[1]);
      pen.c.lineTo(a[0] + 2.2, a[1]);
      pen.c.lineTo(b[0] + 1, b[1]);
      pen.c.lineTo(b[0] - 1, b[1]);
      pen.c.closePath();
      pen.c.fill();
      pen.c.strokeStyle = '#aeb6be';
      pen.c.lineWidth = 0.5;
      pen.c.stroke();
    }
  },
  hydro: (pen, w, h, firm) => {
    pen.quad(0.03, 0.03, w - 0.03, h - 0.03, 0, '#5f93c4');
    pen.box(0.2, 0.7, 2.8, 1.0, 0, 22, '#bdb7aa');
    pen.quad(0.2, 0.05, 2.8, 0.7, 14, '#3f7fbf');
    for (const u of [0.7, 1.4, 2.1]) pen.poly([pen.p(u, 1.0, 14), pen.p(u + 0.3, 1.0, 14), pen.p(u + 0.3, 1.5, 0), pen.p(u, 1.5, 0)], '#d9f0ff');
    pen.box(0.3, 1.3, 1.3, 1.85, 0, 14, WHITE);
    pen.trim(0.3, 1.3, 1.3, 1.85, 9, firm);
  },
  geothermal: (pen, w, h, firm) => {
    pad(pen, w, h, '#a89f8c');
    pen.box(0.3, 0.3, 1.3, 1.0, 0, 18, '#d2c8b4');
    pen.trim(0.3, 0.3, 1.3, 1.0, 13, firm);
    pen.cyl(1.55, 0.55, 0.16, 0, 22, '#c9cdd1');
    pen.cyl(1.55, 1.05, 0.16, 0, 22, '#c9cdd1');
    pen.line(pen.p(0.4, 1.6, 4), pen.p(1.7, 1.6, 4), '#b5651d', 3);
    pen.line(pen.p(1.7, 1.6, 4), pen.p(1.7, 1.1, 4), '#b5651d', 3);
    pen.cyl(0.4, 1.6, 0.08, 0, 9, '#b5651d');
    pen.cyl(0.9, 1.6, 0.08, 0, 9, '#b5651d');
  },
  nuclear: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    pen.box(0.4, 0.4, 1.9, 1.4, 0, 20, '#d9dde1');
    pen.trim(0.4, 0.4, 1.9, 1.4, 15, firm);
    pen.cyl(1.2, 2.3, 0.42, 0, 40, '#e4e6e8');
    const [dx, dy] = pen.p(1.2, 2.3, 40);
    pen.c.fillStyle = '#eef0f2';
    pen.c.beginPath();
    pen.c.ellipse(dx, dy, 0.42 * HW * 1.25, 0.42 * HW * 1.05, 0, Math.PI, 0);
    pen.c.fill();
    pen.c.strokeStyle = '#a8adb3';
    pen.c.lineWidth = 0.6;
    pen.c.stroke();
    // hyperbolic cooling tower
    const [tx, ty] = pen.p(3.0, 1.3, 0);
    const c = pen.c;
    const g = c.createLinearGradient(tx - 30, 0, tx + 30, 0);
    g.addColorStop(0, '#d0d3d6');
    g.addColorStop(0.45, '#f4f5f6');
    g.addColorStop(1, '#a3a8ad');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(tx - 30, ty);
    c.bezierCurveTo(tx - 12, ty - 40, tx - 14, ty - 70, tx - 20, ty - 96);
    c.lineTo(tx + 20, ty - 96);
    c.bezierCurveTo(tx + 14, ty - 70, tx + 12, ty - 40, tx + 30, ty);
    c.ellipse(tx, ty, 30, 13, 0, 0, Math.PI);
    c.closePath();
    c.fill();
    c.fillStyle = '#7c8288';
    c.beginPath();
    c.ellipse(tx, ty - 96, 20, 8, 0, 0, Math.PI * 2);
    c.fill();
    pen.box(2.4, 2.9, 3.5, 3.6, 0, 12, '#c3c9cf');
    pen.box(0.5, 3.0, 1.0, 3.5, 0, 9, WHITE);
  },
  smr: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    pen.box(0.3, 0.3, 1.7, 1.2, 0, 16, '#dfe3e6');
    pen.trim(0.3, 0.3, 1.7, 1.2, 11, firm);
    pen.cyl(0.7, 0.75, 0.2, 16, 24, '#f0f1f2');
    pen.cyl(1.3, 0.75, 0.2, 16, 24, '#f0f1f2');
    pen.box(0.4, 1.4, 1.0, 1.8, 0, 9, '#b9c2ca');
  },
  battery: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    for (let r = 0; r < 3; r++) {
      const v0 = 0.25 + r * 0.55;
      pen.box(0.25, v0, 1.75, v0 + 0.36, 0, 10, '#f3f5f6');
      pen.trim(0.25, v0, 1.75, v0 + 0.36, 6, r === 2 ? firm : '#009E73', 2);
    }
  },
  pumpedhydro: (pen, w, h, firm) => {
    pen.quad(0.03, 0.03, w - 0.03, h - 0.03, 0, '#8a9a72');
    pen.box(0.3, 0.3, 2.4, 1.5, 0, 26, '#9c927e', '#8a8170');
    pen.quad(0.5, 0.5, 2.2, 1.3, 26, '#3f86c9', '#2f6aa3');
    pen.line(pen.p(2.4, 1.0, 22), pen.p(3.2, 2.0, 4), '#5d6670', 5);
    pen.quad(2.5, 1.9, 3.8, 2.8, 0, '#4f95d6', '#2f6aa3');
    pen.box(2.9, 1.5, 3.6, 1.9, 0, 12, WHITE);
    pen.trim(2.9, 1.5, 3.6, 1.9, 8, firm, 2);
  },
  hall_air: (pen, w, h, firm) => hall(pen, w, h, firm, '#e7eaed', 20, '#7f8b97'),
  hall_liquid: (pen, w, h, firm) => {
    hall(pen, w, h, firm, '#e1e9f0', 22, '#2f7fbf');
    pen.line(pen.p(0.4, h - 0.2, 6), pen.p(w - 0.5, h - 0.2, 6), '#2f7fbf', 2.5);
  },
  hall_gpu: (pen, w, h, firm) => {
    hall(pen, w, h, firm, '#2f3742', 28, '#f0c040');
    pen.line(pen.p(0.4, h - 0.2, 6), pen.p(w - 0.5, h - 0.2, 6), '#f0c040', 2.5);
  },
  cool_evap: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    for (const [u, v] of [[0.55, 0.55], [1.45, 0.55], [0.55, 1.45], [1.45, 1.45]] as const) {
      pen.cyl(u, v, 0.3, 0, 18, '#cfd6dc', '#59636e');
    }
    pen.box(0.85, 0.85, 1.15, 1.15, 0, 8, firm);
  },
  cool_dry: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    pen.box(0.2, 0.2, 1.8, 1.8, 6, 12, '#c7ced5');
    for (const u of [0.3, 1.7]) for (const v of [0.3, 1.7]) pen.line(pen.p(u, v, 0), pen.p(u, v, 6), DARK, 1.5);
    for (const [u, v] of [[0.6, 0.6], [1.4, 0.6], [0.6, 1.4], [1.4, 1.4], [1.0, 1.0]] as const) {
      const [x, y] = pen.p(u, v, 12);
      pen.c.fillStyle = '#4b5560';
      pen.c.beginPath();
      pen.c.ellipse(x, y, 9, 4.5, 0, 0, Math.PI * 2);
      pen.c.fill();
    }
    pen.trim(0.2, 0.2, 1.8, 1.8, 7, firm, 2);
  },
  cool_geo: (pen, w, h, firm) => {
    pen.quad(0.04, 0.04, w - 0.04, h - 0.04, 0, '#93b37c', '#789a63');
    pen.box(0.3, 0.3, 1.1, 0.9, 0, 14, '#d7cfbd');
    pen.trim(0.3, 0.3, 1.1, 0.9, 9, firm);
    for (let i = 0; i < 4; i++) pen.line(pen.p(0.3 + i * 0.4, 1.2, 1), pen.p(0.3 + i * 0.4, 1.8, 1), '#b5651d', 2.2);
    pen.line(pen.p(0.3, 1.2, 1), pen.p(1.5, 1.2, 1), '#b5651d', 2.2);
  },
  mine: (pen, w, h, firm) => {
    pen.quad(0.03, 0.03, w - 0.03, h - 0.03, 0, '#8d7a5e', '#6f5f47');
    for (let i = 0; i < 4; i++) {
      const k = i * 0.32;
      pen.quad(0.3 + k, 0.3 + k * 0.7, 2.9 - k, 2.5 - k * 0.7, 0, shade('#8a6f4c', 1 - i * 0.16));
    }
    pen.box(3.1, 0.4, 3.8, 1.1, 0, 16, '#b5aa93');
    pen.trim(3.1, 0.4, 3.8, 1.1, 11, firm);
    pen.line(pen.p(2.2, 1.6, 2), pen.p(3.3, 1.9, 22), '#4d4d4d', 3);
    pen.line(pen.p(3.3, 1.9, 0), pen.p(3.3, 1.9, 24), '#5a5a5a', 2);
    pen.poly([pen.p(3.0, 2.2), pen.p(3.8, 2.2), pen.p(3.4, 2.5, 14)], '#6b5a41');
    pen.poly([pen.p(3.8, 2.2), pen.p(3.8, 2.8), pen.p(3.4, 2.5, 14)], '#55472f');
  },
  gaswell: (pen, w, h, firm) => {
    pad(pen, w, h, '#a39a85');
    pen.cyl(0.55, 0.6, 0.22, 0, 14, '#c9cdd1');
    pen.cyl(1.2, 0.6, 0.22, 0, 14, '#c9cdd1');
    pen.line(pen.p(1.3, 1.4, 0), pen.p(1.3, 1.4, 20), DARK, 2);
    pen.line(pen.p(0.9, 1.4, 20), pen.p(1.7, 1.4, 16), firm, 3);
    pen.line(pen.p(0.9, 1.4, 20), pen.p(0.9, 1.4, 6), DARK, 1.2);
    pen.box(0.4, 1.3, 0.7, 1.6, 0, 6, WHITE);
  },
  steelmill: (pen, w, h, firm) => {
    pad(pen, w, h, '#77726a');
    shed(pen, 0.3, 0.3, 2.8, 1.6, 30, '#7d8791', '#5e6770', firm);
    pen.box(3.0, 0.4, 3.7, 1.2, 0, 40, '#5b636b');
    pen.dot(3.35, 1.2, 14, 4, '#ff8a3c');
    stack(pen, 3.3, 1.9, 72, '#8f8a80', 0.1);
    pen.box(0.5, 2.0, 2.0, 2.6, 0, 8, '#6a5f55');
  },
  fab: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    pen.box(0.3, 0.3, 3.2, 2.6, 0, 30, '#eef1f4', '#e3e8ec');
    pen.trim(0.3, 0.3, 3.2, 2.6, 22, firm, 5);
    for (let i = 0; i < 5; i++) pen.box(0.6 + i * 0.5, 0.7, 0.85 + i * 0.5, 1.0, 30, 35, '#aeb8c2');
    pen.box(3.3, 0.6, 3.8, 2.0, 0, 16, '#c8d0d8');
    pen.box(0.5, 2.9, 2.2, 3.6, 0, 12, '#9fd3e8');
    pen.cyl(3.0, 3.2, 0.2, 0, 16, '#d5dadf');
  },
  batteryplant: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    for (let i = 0; i < 3; i++) shed(pen, 0.3 + i * 1.15, 0.3, 1.3 + i * 1.15, 2.0, 22, '#dfe5ea', '#2a8f6a', firm);
    pen.box(0.4, 2.2, 2.4, 2.7, 0, 9, '#b9c2ca');
  },
  rackplant: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    shed(pen, 0.3, 0.3, 2.7, 1.5, 20, '#d9dee3', '#566270', firm);
    pen.box(0.4, 1.8, 1.2, 2.5, 0, 8, '#2f3742');
    pen.box(1.5, 1.8, 2.3, 2.5, 0, 8, '#2f3742');
  },
  cryoworks: (pen, w, h, firm) => {
    pad(pen, w, h, CONCRETE);
    shed(pen, 0.3, 0.3, 2.0, 1.6, 22, '#dbe4ec', '#3f7fbf', firm);
    pen.cyl(2.4, 0.7, 0.2, 0, 30, '#f2f4f6');
    pen.cyl(2.4, 1.3, 0.2, 0, 30, '#f2f4f6');
    pen.box(0.5, 1.9, 1.6, 2.6, 0, 9, '#b5c3cf');
  },
  quantumlab: (pen, w, h, firm) => {
    pen.quad(0.04, 0.04, w - 0.04, h - 0.04, 0, '#8fb17c', '#74955f');
    pen.box(0.5, 0.5, 2.5, 2.5, 0, 6, CONCRETE);
    pen.box(0.7, 0.7, 2.3, 2.3, 6, 30, '#1f2a36', '#2b3948');
    pen.trim(0.7, 0.7, 2.3, 2.3, 24, firm);
    pen.dot(1.5, 2.3, 14, 5, '#5ee6e6');
    pen.dot(2.3, 1.5, 14, 4, '#3fb8c0');
  },
  heliumrecovery: (pen, _w, _h, firm) => {
    pen.quad(0.05, 0.05, 0.95, 0.95, 0, CONCRETE, shade(CONCRETE, 0.8));
    pen.cyl(0.4, 0.45, 0.2, 0, 16, '#e8ecef');
    pen.box(0.6, 0.6, 0.9, 0.9, 0, 8, firm);
  },
};

/** Tower positions and hub height for wind farms, shared with the blade animation. */
export const WIND_TOWERS: readonly (readonly [number, number])[] = [
  [0.6, 0.6],
  [1.8, 0.5],
  [1.2, 1.5],
  [0.5, 2.3],
  [2.3, 1.9],
];
export const WIND_HUB = 58;

function hall(pen: Pen, w: number, h: number, firm: string, wall: string, z: number, accent: string): void {
  pad(pen, w, h, CONCRETE);
  pen.box(0.25, 0.25, w - 0.45, h - 0.3, 0, z, wall, shade(wall, wall === '#2f3742' ? 1.25 : 0.96));
  pen.trim(0.25, 0.25, w - 0.45, h - 0.3, z - 6, firm, 4);
  pen.trim(0.25, 0.25, w - 0.45, h - 0.3, 3, accent, 2);
  const n = Math.round((w - 0.9) / 0.5);
  for (let i = 0; i < n; i++) pen.box(0.5 + i * 0.5, 0.5, 0.75 + i * 0.5, 0.8, z, z + 4, STEEL);
  pen.box(w - 0.4, 0.5, w - 0.15, h - 0.6, 0, 9, '#aab3bc');
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * SCALE);
  canvas.height = Math.ceil(h * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.lineJoin = 'round';
  return [canvas, ctx];
}

const cache = new Map<string, Sprite>();

// ---------------------------------------------------------------- pre-rendered (Blender) sprites
// art/blender/render_buildings.py renders each building at 2x with a "_mask" image marking its
// company trim. Once loaded, they replace the procedural drawings for operating buildings; the
// trim is tinted per owner by multiplying the mask with the company colour.

interface Rendered {
  img: HTMLImageElement;
  mask: HTMLImageElement;
}

const rendered = new Map<string, Rendered>();
let renderedVersion = 0;

/** Bumped every time a rendered sprite finishes loading (so caches keyed on it refresh). */
export function spriteVersion(): number {
  return renderedVersion;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

/** Start loading the rendered sprites listed in <base>/manifest.json. Missing files are skipped. */
export async function preloadRenderedSprites(base = './sprites/'): Promise<number> {
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) return 0;
    const manifest = (await res.json()) as { sprites?: string[] };
    await Promise.all(
      (manifest.sprites ?? []).map(async (type) => {
        try {
          const [img, mask] = await Promise.all([loadImage(`${base}${type}.png`), loadImage(`${base}${type}_mask.png`)]);
          rendered.set(type, { img, mask });
          renderedVersion++;
        } catch {
          // keep the procedural drawing for this one
        }
      }),
    );
  } catch {
    return 0;
  }
  return rendered.size;
}

function renderedSprite(type: string, w: number, h: number, firm: string): Sprite | null {
  const r = rendered.get(type);
  if (!r) return null;
  const key = `${type}|${firm}|blender`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sw = (w + h) * HW;
  const sh = (w + h) * HH + SPRITE_HEADROOM;
  const canvas = document.createElement('canvas');
  canvas.width = r.img.naturalWidth;
  canvas.height = r.img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(r.img, 0, 0);
  // Tint the trim: colour the mask, then multiply it over the lit building.
  const tint = document.createElement('canvas');
  tint.width = canvas.width;
  tint.height = canvas.height;
  const tc = tint.getContext('2d')!;
  tc.drawImage(r.mask, 0, 0, canvas.width, canvas.height);
  tc.globalCompositeOperation = 'source-in';
  tc.fillStyle = firm;
  tc.fillRect(0, 0, tint.width, tint.height);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(tint, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const sprite: Sprite = { canvas, ox: -h * HW, oy: -SPRITE_HEADROOM, w: sw, h: sh };
  cache.set(key, sprite);
  return sprite;
}

/** Sprite for a building type in a firm's colours. `variant` 'site' draws a construction site. */
export function buildingSprite(type: string, w: number, h: number, firm: string, variant: 'on' | 'site' | 'permit' = 'on'): Sprite {
  if (variant === 'on') {
    const r = renderedSprite(type, w, h, firm);
    if (r) return r;
  }
  const key = `${type}|${firm}|${variant}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sw = (w + h) * HW;
  const sh = (w + h) * HH + SPRITE_HEADROOM;
  const [canvas, ctx] = makeCanvas(sw, sh);
  const pen = new Pen(ctx, h * HW, SPRITE_HEADROOM);
  if (variant === 'on') {
    (PAINTERS[type] ?? PAINTERS.gaspeaker!)(pen, w, h, firm);
  } else if (variant === 'permit') {
    pen.quad(0.05, 0.05, w - 0.05, h - 0.05, 0, 'rgba(255,255,255,0.28)', firm);
    for (const [u, v] of [[0.1, 0.1], [w - 0.1, 0.1], [w - 0.1, h - 0.1], [0.1, h - 0.1]] as const) {
      pen.line(pen.p(u, v, 0), pen.p(u, v, 9), '#7a5a3a', 1.4);
      pen.dot(u, v, 10, 2, '#ff8a3c');
    }
    pen.box(w / 2 - 0.22, h / 2 - 0.03, w / 2 + 0.22, h / 2 + 0.03, 6, 16, WHITE);
    pen.line(pen.p(w / 2, h / 2, 0), pen.p(w / 2, h / 2, 8), '#7a5a3a', 1.5);
  } else {
    pad(pen, w, h, '#b59f7a');
    pen.box(0.2, 0.2, w - 0.2, h - 0.2, 0, 4, '#a08c68');
    // scaffolding
    for (let u = 0.3; u <= w - 0.25; u += 0.6) {
      pen.line(pen.p(u, h - 0.25, 0), pen.p(u, h - 0.25, 20), '#c58b2a', 1.1);
      pen.line(pen.p(w - 0.25, Math.min(h - 0.25, u), 0), pen.p(w - 0.25, Math.min(h - 0.25, u), 20), '#c58b2a', 1.1);
    }
    pen.line(pen.p(0.3, h - 0.25, 10), pen.p(w - 0.25, h - 0.25, 10), '#c58b2a', 1.1);
    pen.line(pen.p(0.3, h - 0.25, 20), pen.p(w - 0.25, h - 0.25, 20), '#c58b2a', 1.1);
    pen.line(pen.p(w - 0.25, 0.3, 20), pen.p(w - 0.25, h - 0.25, 20), '#c58b2a', 1.1);
    // crane
    const base = pen.p(0.5, 0.5, 0);
    const top = pen.p(0.5, 0.5, 54);
    pen.line(base, top, '#d9a520', 2.2);
    pen.line(top, [top[0] + 36, top[1] + 6], '#d9a520', 2);
    pen.line([top[0] + 30, top[1] + 5], [top[0] + 30, top[1] + 24], '#555', 0.8);
    pen.trim(0.2, 0.2, w - 0.2, h - 0.2, 1, firm, 2);
  }
  const sprite: Sprite = { canvas, ox: -h * HW, oy: -SPRITE_HEADROOM, w: sw, h: sh };
  cache.set(key, sprite);
  return sprite;
}

// ---------------------------------------------------------------- rendered scenery
// Town buildings, trees and rocks rendered in Blender (art/blender/render_scenery.py). They replace
// the procedural drawings below once loaded; the drawings remain the fallback.
const renderedScenery = new Map<string, { img: HTMLImageElement; head: number }>();

export async function preloadRenderedScenery(base = './sprites/scenery/'): Promise<number> {
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) return 0;
    const manifest = (await res.json()) as { kinds?: Record<string, { head: number }> };
    await Promise.all(
      Object.entries(manifest.kinds ?? {}).map(async ([name, meta]) => {
        try {
          renderedScenery.set(name, { img: await loadImage(`${base}${name}.png`), head: meta.head });
          renderedVersion++;
        } catch {
          // keep the procedural drawing
        }
      }),
    );
  } catch {
    return 0;
  }
  return renderedScenery.size;
}

/** Which rendered sprite stands in for a scenery kind in a biome. */
function sceneryName(kind: string, biome: string): string {
  const n = Number(kind.replace(/\D/g, '')) || 0;
  const dry = biome === 'desert';
  if (kind.startsWith('tree')) return dry ? ['palm', 'cactus', 'scrub', 'scrub'][n % 4]! : `tree${n % 4}`;
  if (kind === 'rock') return dry ? 'rock1' : 'rock0';
  if (kind.startsWith('house')) return `house${n % 6}`;
  if (kind.startsWith('shop')) return `shop${n % 3}`;
  if (kind.startsWith('block')) return `block${n % 4}`;
  if (kind.startsWith('tower')) return `tower${n % 4}`;
  return kind;
}

function renderedScenerySprite(kind: string, biome: string): Sprite | null {
  const name = sceneryName(kind, biome);
  const r = renderedScenery.get(name);
  if (!r) return null;
  const key = `rscenery|${name}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = r.img.naturalWidth;
  canvas.height = r.img.naturalHeight;
  canvas.getContext('2d')!.drawImage(r.img, 0, 0);
  const sprite: Sprite = { canvas, ox: -HW, oy: -r.head, w: 2 * HW, h: 2 * HH + r.head };
  cache.set(key, sprite);
  return sprite;
}

/** Scenery sprites on a single tile. `kind`: tree0-3, rock, house0-5, shop0-2, block0-3, tower0-3. */
export function scenerySprite(kind: string, biome: string): Sprite {
  const rs = renderedScenerySprite(kind, biome);
  if (rs) return rs;
  const key = `scenery|${kind}|${biome}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sw = 2 * HW;
  const head = 44;
  const sh = 2 * HH + head;
  const [canvas, ctx] = makeCanvas(sw, sh);
  const pen = new Pen(ctx, HW, head);
  const dry = biome === 'desert';
  if (kind.startsWith('tree')) {
    const v = Number(kind.slice(4));
    const leaf = dry ? ['#7d9a52', '#8aa55b', '#6c8a45'][v % 3]! : ['#2f7d46', '#3c8f52', '#2a6e52'][v % 3]!;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(HW + 3, head + HH + 2, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (dry && v === 1) {
      // saguaro-like cactus (original shape)
      pen.line(pen.p(0.5, 0.5, 0), pen.p(0.5, 0.5, 20), '#5f8f4f', 4);
      pen.line(pen.p(0.5, 0.5, 9), [pen.p(0.5, 0.5, 9)[0] - 6, pen.p(0.5, 0.5, 15)[1]], '#5f8f4f', 2.5);
      pen.line(pen.p(0.5, 0.5, 12), [pen.p(0.5, 0.5, 12)[0] + 6, pen.p(0.5, 0.5, 19)[1]], '#5f8f4f', 2.5);
    } else if (v === 2 && !dry) {
      // conifer
      pen.line(pen.p(0.5, 0.5, 0), pen.p(0.5, 0.5, 6), '#6b4a2c', 2.2);
      const [x, y] = pen.p(0.5, 0.5, 5);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = shade(leaf, 0.9 + i * 0.12);
        ctx.beginPath();
        ctx.moveTo(x - 9 + i * 2, y - i * 8);
        ctx.lineTo(x + 9 - i * 2, y - i * 8);
        ctx.lineTo(x, y - 15 - i * 8);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      pen.line(pen.p(0.5, 0.5, 0), pen.p(0.5, 0.5, 9), '#6b4a2c', 2.4);
      pen.dot(0.5, 0.5, 15, 9, shade(leaf, 0.85));
      pen.dot(0.42, 0.5, 19, 6.5, leaf);
      pen.dot(0.56, 0.46, 21, 4.5, shade(leaf, 1.25));
    }
  } else if (kind === 'rock') {
    pen.poly([pen.p(0.3, 0.6), pen.p(0.5, 0.75), pen.p(0.75, 0.55), pen.p(0.62, 0.42, 9), pen.p(0.4, 0.45, 7)], dry ? '#b08a62' : '#8b8f94', '#6f7277');
    pen.poly([pen.p(0.5, 0.75), pen.p(0.75, 0.55), pen.p(0.62, 0.42, 9)], dry ? '#946f4b' : '#72767b');
  } else {
    const v = Number(kind.replace(/\D/g, '')) || 0;
    pen.quad(0.02, 0.02, 0.98, 0.98, 0, '#b7c7a0');
    if (kind.startsWith('house')) {
      const wall = ['#efe3cf', '#e6d2c0', '#dfe6ea', '#f1e7b8'][v % 4]!;
      const roof = ['#b5563e', '#7b5a44', '#566b7c', '#9a4a3a'][v % 4]!;
      pen.box(0.22, 0.25, 0.78, 0.7, 0, 9, wall);
      pen.roof(0.22, 0.25, 0.78, 0.7, 9, 6, roof);
      pen.dot(0.84, 0.86, 5, 4, '#3f8f4b');
    } else if (kind.startsWith('shop')) {
      pen.box(0.15, 0.2, 0.85, 0.8, 0, 12, '#d8dde2', '#c3c9cf');
      pen.trim(0.15, 0.2, 0.85, 0.8, 7, '#c0504d', 3);
    } else {
      pen.box(0.2, 0.2, 0.8, 0.8, 0, 26, '#cfd6dc', '#bfc7ce');
      for (let i = 0; i < 3; i++) pen.trim(0.2, 0.2, 0.8, 0.8, 5 + i * 7, '#86a9c4', 2);
    }
  }
  const sprite: Sprite = { canvas, ox: -HW, oy: -head, w: sw, h: sh };
  cache.set(key, sprite);
  return sprite;
}

/** Small icon of a building for toolbar buttons (returns a data URL). */
const iconCache = new Map<string, string>();
export function buildingIcon(type: string, w: number, h: number, firm: string, size = 56): string {
  const key = `${type}|${firm}|${size}|${rendered.has(type) ? 'r' : 'p'}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const sp = buildingSprite(type, w, h, firm);
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size * 2;
  const ctx = canvas.getContext('2d')!;
  // Crop the empty headroom, then fit.
  const usedTop = type === 'coal' || type === 'nuclear' ? 20 : type === 'wind' || type === 'steelmill' || type === 'gascc' ? 50 : 78;
  const srcH = sp.h - usedTop;
  const k = Math.min((size * 2) / (sp.w * SCALE), (size * 2) / (srcH * SCALE));
  const dw = sp.w * SCALE * k;
  const dh = srcH * SCALE * k;
  ctx.drawImage(sp.canvas, 0, usedTop * SCALE, sp.w * SCALE, srcH * SCALE, (size * 2 - dw) / 2, (size * 2 - dh) / 2, dw, dh);
  const url = canvas.toDataURL();
  iconCache.set(key, url);
  return url;
}
