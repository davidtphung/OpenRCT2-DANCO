// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Seamless procedural ground textures (grass, sand, asphalt), grey around mid-tone so they can be
// overlaid on any base colour. Generated once from a fixed seed, so every visit looks the same.

export type Grain = 'grass' | 'sand' | 'asphalt';

const cache = new Map<Grain, HTMLCanvasElement>();

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function grainTexture(kind: Grain): HTMLCanvasElement {
  const hit = cache.get(kind);
  if (hit) return hit;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, S, S);
  const r = rng(kind === 'grass' ? 11 : kind === 'sand' ? 23 : 37);
  // draw with wrap-around so the tile repeats seamlessly
  const dot = (x: number, y: number, w: number, h: number, v: number) => {
    g.fillStyle = `rgba(${v},${v},${v},0.55)`;
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) g.fillRect(x + ox, y + oy, w, h);
  };
  const n = kind === 'asphalt' ? 2600 : 1800;
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 70 + r() * 40 : 170 + r() * 50;
    const s = kind === 'sand' ? 1 : 1 + Math.floor(r() * 2);
    dot(r() * S, r() * S, s, s, Math.round(v));
  }
  if (kind === 'grass') {
    g.lineWidth = 1;
    for (let i = 0; i < 520; i++) {
      const x = r() * S;
      const y = r() * S;
      const v = r() < 0.5 ? 85 : 185;
      g.strokeStyle = `rgba(${v},${v},${v},0.5)`;
      for (const ox of [0, -S, S]) {
        for (const oy of [0, -S, S]) {
          g.beginPath();
          g.moveTo(x + ox, y + oy);
          g.lineTo(x + ox + (r() - 0.5) * 2, y + oy - 2 - r() * 2.5);
          g.stroke();
        }
      }
    }
    // soft patches of lighter and darker turf
    for (let i = 0; i < 14; i++) {
      const v = r() < 0.5 ? 100 : 160;
      g.fillStyle = `rgba(${v},${v},${v},0.12)`;
      const x = r() * S;
      const y = r() * S;
      const rad = 8 + r() * 18;
      for (const ox of [0, -S, S]) {
        for (const oy of [0, -S, S]) {
          g.beginPath();
          g.ellipse(x + ox, y + oy, rad, rad * 0.5, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }
  if (kind === 'asphalt') {
    g.strokeStyle = 'rgba(60,60,60,0.35)';
    g.lineWidth = 0.6;
    for (let i = 0; i < 6; i++) {
      let x = r() * S;
      let y = r() * S;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (r() - 0.5) * 10;
        y += (r() - 0.5) * 10;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  cache.set(kind, c);
  return c;
}
