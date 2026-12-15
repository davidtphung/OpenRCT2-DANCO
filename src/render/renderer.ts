// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The map renderer. It only ever reads the game state: it never changes it, so
// the simulation stays deterministic no matter how many frames are drawn.
//
// Frame recipe: cached ground layer (rebuilt only when the map changes), data
// overlay, parcel borders and tokens, then every object (scenery, buildings,
// trucks) sorted back to front, then cursor, particles and floating labels.

import { BState, Tile, bdef, dayOf, hash2, region as regionOf, solarFactor, townSize, windFactor, type Building, type GameState, type Parcel } from '../sim';
import { TOKEN_PIPS } from '../sim';
import { FUEL_COLOR, HH, HW, TH, TW, ramp, rgba, screenToWorld, shade, tileToWorld, worldToTile, type Camera } from './iso';
import { buildingSprite, scenerySprite, WIND_HUB, WIND_TOWERS } from './sprites';
import { carsNow, crossingsNow, lightFor, streetName, type Car, type Crossing } from './traffic';
import { grainTexture, type Grain } from './textures';

export type OverlayId = 'none' | 'power' | 'heat' | 'pollution' | 'landValue' | 'water' | 'solar' | 'wind';

export interface Ghost {
  type: string;
  x: number;
  y: number;
  ok: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  grow: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Pop {
  uid: number;
  t: number;
}

const GROUND: Record<string, string> = {
  plains: '#9bc27a',
  forest: '#7fae6c',
  river: '#a4c98a',
  ridge: '#b3a183',
  mesa: '#c79a6b',
  flats: '#d9c79a',
  playa: '#e3dcc6',
  basin: '#b8b98a',
  seam: '#96a082',
  hotspring: '#c2ad8d',
};
const DESERT_TINT = '#d6bf8f';

const RESOURCE_COLOR: Record<string, string> = {
  carbon: '#2f7d46',
  water: '#0072B2',
  copper: '#b5651d',
  uranium: '#7a9a01',
  silicon: '#8fa3b5',
  lithium: '#b784c9',
  gas: '#E69F00',
  coal: '#3d3d3d',
  helium: '#d06aa0',
  rareEarths: '#8a6fb0',
};

type Light2 = 'G' | 'A' | 'R';

export class Renderer {
  cam: Camera = { x: 0, y: 1040, zoom: 0.8 };
  overlay: OverlayId = 'none';
  hover: { x: number; y: number } | null = null;
  ghost: Ghost | null = null;
  roadPreview: number[] = [];
  selectedParcel = -1;
  showTokens = true;
  reducedMotion = false;
  /** Draw frame time in ms (rolling average), for the performance HUD. */
  frameMs = 0;

  private ctx: CanvasRenderingContext2D;
  private groundCanvas: HTMLCanvasElement | null = null;
  private groundKey = '';
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private pops: Pop[] = [];
  private shake = 0;
  private objs: { depth: number; kind: number; a: number; b: number; ref: Building | null }[] = [];
  private lastYieldKey = '';
  private yieldFlash = 0;
  width = 0;
  height = 0;
  private dpr = 1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private getState: () => GameState,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  /** Tile under a screen position (may be outside the map). */
  pick(sx: number, sy: number): { x: number; y: number } {
    const [wx, wy] = screenToWorld(this.cam, sx, sy, this.width, this.height);
    const [tx, ty] = worldToTile(wx, wy);
    return { x: Math.floor(tx), y: Math.floor(ty) };
  }

  centerOn(tx: number, ty: number): void {
    const [wx, wy] = tileToWorld(tx + 0.5, ty + 0.5);
    this.cam.x = wx;
    this.cam.y = wy;
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const before = screenToWorld(this.cam, sx, sy, this.width, this.height);
    this.cam.zoom = Math.max(0.3, Math.min(2.5, this.cam.zoom * factor));
    const after = screenToWorld(this.cam, sx, sy, this.width, this.height);
    this.cam.x += before[0] - after[0];
    this.cam.y += before[1] - after[1];
  }

  clampCamera(): void {
    const s = this.getState().map.w;
    this.cam.x = Math.max(-s * HW, Math.min(s * HW, this.cam.x));
    this.cam.y = Math.max(-TH, Math.min(s * TH + TH, this.cam.y));
  }

  // ---------------------------------------------------------------- juice

  burst(tx: number, ty: number, color: string, count = 14): void {
    if (this.reducedMotion) return;
    const [wx, wy] = tileToWorld(tx + 0.5, ty + 0.5);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 1.4;
      this.particles.push({ x: wx, y: wy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - 1.2, life: 0, max: 26 + Math.random() * 18, size: 2 + Math.random() * 2.5, color, grow: 0 });
    }
  }

  floatText(tx: number, ty: number, text: string, color = '#ffffff'): void {
    const [wx, wy] = tileToWorld(tx + 0.5, ty + 0.5);
    this.floaters.push({ x: wx, y: wy - 20, text, color, life: 0 });
  }

  pop(uid: number): void {
    this.pops.push({ uid, t: 0 });
  }

  nudge(amount: number): void {
    if (!this.reducedMotion) this.shake = Math.max(this.shake, amount);
  }

  // ---------------------------------------------------------------- ground cache

  private buildGround(state: GameState): void {
    const m = state.map;
    const worldW = (m.w + m.h) * HW;
    const worldH = (m.w + m.h) * HH;
    if (!this.groundCanvas) {
      this.groundCanvas = document.createElement('canvas');
      this.groundCanvas.width = worldW;
      this.groundCanvas.height = worldH + TH;
    }
    const c = this.groundCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.groundCanvas.width, this.groundCanvas.height);
    c.translate(m.h * HW, 0);
    const biome = regionOf(state.cfg.regionId).climate.biome;
    const diamond = (wx: number, wy: number) => {
      c.beginPath();
      c.moveTo(wx, wy);
      c.lineTo(wx + HW, wy + HH);
      c.lineTo(wx, wy + TH);
      c.lineTo(wx - HW, wy + HH);
      c.closePath();
    };
    const patterns: Record<Grain, CanvasPattern | null> = {
      grass: c.createPattern(grainTexture('grass'), 'repeat'),
      sand: c.createPattern(grainTexture('sand'), 'repeat'),
      asphalt: c.createPattern(grainTexture('asphalt'), 'repeat'),
    };
    const isRoad = (xx: number, yy: number) => {
      if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) return true;
      const tt = m.tile[yy * m.w + xx];
      return tt === Tile.Road || tt === Tile.Bridge || tt === Tile.PrivateRoad;
    };
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const i = y * m.w + x;
        const t = m.tile[i] as number;
        const [wx, wy] = tileToWorld(x, y);
        const pid = m.parcel[i] as number;
        const p = pid >= 0 ? state.parcels[pid] : undefined;
        const n = hash2(x, y, 3);
        let color: string;
        if (t === Tile.Water) color = shade('#3f88cf', 0.95 + n * 0.08);
        else if (t === Tile.Road || t === Tile.Bridge) color = t === Tile.Bridge ? '#8f8a80' : '#5b6068';
        else if (t === Tile.PrivateRoad) color = '#8b8f97';
        else if (t === Tile.Town) color = '#b7c7a0';
        else {
          let base = GROUND[p?.type ?? 'plains'] ?? GROUND.plains!;
          if (biome === 'desert' && (p?.type === 'plains' || p?.type === 'ridge')) base = DESERT_TINT;
          color = shade(base, 0.95 + n * 0.1);
        }
        diamond(wx, wy);
        c.fillStyle = color;
        c.fill();
        // hide the hairline seams between tiles
        c.strokeStyle = color;
        c.lineWidth = 0.8;
        c.stroke();
        // water: shimmer, then a sandy bank and a foam line where it meets land
        if (t === Tile.Water) {
          const isWater = (xx: number, yy: number) => xx < 0 || yy < 0 || xx >= m.w || yy >= m.h || m.tile[yy * m.w + xx] === Tile.Water || m.tile[yy * m.w + xx] === Tile.Bridge;
          const top: [number, number] = [wx, wy];
          const right: [number, number] = [wx + HW, wy + HH];
          const bottom: [number, number] = [wx, wy + TH];
          const left: [number, number] = [wx - HW, wy + HH];
          const cx = wx;
          const cy = wy + HH;
          const band = (a: [number, number], b: [number, number], k0: number, k1: number, fill: string) => {
            c.beginPath();
            c.moveTo(a[0] + (cx - a[0]) * k0, a[1] + (cy - a[1]) * k0);
            c.lineTo(b[0] + (cx - b[0]) * k0, b[1] + (cy - b[1]) * k0);
            c.lineTo(b[0] + (cx - b[0]) * k1, b[1] + (cy - b[1]) * k1);
            c.lineTo(a[0] + (cx - a[0]) * k1, a[1] + (cy - a[1]) * k1);
            c.closePath();
            c.fillStyle = fill;
            c.fill();
          };
          const shore: [[number, number], [number, number], boolean][] = [
            [top, right, !isWater(x, y - 1)],
            [right, bottom, !isWater(x + 1, y)],
            [bottom, left, !isWater(x, y + 1)],
            [left, top, !isWater(x - 1, y)],
          ];
          for (const [a, b, on] of shore) {
            if (!on) continue;
            band(a, b, 0, 0.16, '#d9c79a');
            band(a, b, 0.16, 0.24, 'rgba(255,255,255,0.75)');
            band(a, b, 0.24, 0.42, 'rgba(120,190,235,0.45)');
          }
          c.save();
          c.globalCompositeOperation = 'overlay';
          c.globalAlpha = 0.35;
          const pat = patterns.sand;
          if (pat) {
            c.fillStyle = pat;
            diamond(wx, wy);
            c.fill();
          }
          c.restore();
        }
        // seamless surface texture over the base colour
        if (t !== Tile.Water) {
          const road = t === Tile.Road || t === Tile.Bridge || t === Tile.PrivateRoad;
          const dry = biome === 'desert' || p?.type === 'playa' || p?.type === 'mesa' || p?.type === 'ridge' || p?.type === 'basin' || p?.type === 'seam';
          const pat = patterns[road ? 'asphalt' : dry ? 'sand' : 'grass'];
          if (pat) {
            c.save();
            c.globalCompositeOperation = 'overlay';
            c.globalAlpha = road ? 0.5 : 0.55;
            c.fillStyle = pat;
            diamond(wx, wy);
            c.fill();
            c.restore();
          }
          // sidewalks along road edges that do not meet another road
          if (t === Tile.Road) {
            const top: [number, number] = [wx, wy];
            const right: [number, number] = [wx + HW, wy + HH];
            const bottom: [number, number] = [wx, wy + TH];
            const left: [number, number] = [wx - HW, wy + HH];
            const cx = wx;
            const cy = wy + HH;
            const edge = (a: [number, number], b: [number, number]) => {
              const k = 0.2;
              c.beginPath();
              c.moveTo(a[0], a[1]);
              c.lineTo(b[0], b[1]);
              c.lineTo(b[0] + (cx - b[0]) * k, b[1] + (cy - b[1]) * k);
              c.lineTo(a[0] + (cx - a[0]) * k, a[1] + (cy - a[1]) * k);
              c.closePath();
              c.fillStyle = '#cfcac0';
              c.fill();
            };
            if (!isRoad(x, y - 1)) edge(top, right);
            if (!isRoad(x + 1, y)) edge(right, bottom);
            if (!isRoad(x, y + 1)) edge(bottom, left);
            if (!isRoad(x - 1, y)) edge(left, top);
          }
        }
        if (t === Tile.Road || t === Tile.Bridge || t === Tile.PrivateRoad) {
          // centre line along the road's direction
          const horiz = y % 8 === 0 && t !== Tile.PrivateRoad;
          const vert = x % 8 === 0 && t !== Tile.PrivateRoad;
          c.strokeStyle = t === Tile.PrivateRoad ? 'rgba(255,255,255,0.25)' : 'rgba(255,225,130,0.75)';
          c.lineWidth = 1;
          c.setLineDash([4, 4]);
          c.beginPath();
          if (horiz) {
            c.moveTo(wx - HW / 2, wy + HH / 2);
            c.lineTo(wx + HW / 2, wy + HH * 1.5);
          }
          if (vert) {
            c.moveTo(wx + HW / 2, wy + HH / 2);
            c.lineTo(wx - HW / 2, wy + HH * 1.5);
          }
          c.stroke();
          c.setLineDash([]);
        } else if (t === Tile.Water) {
          c.strokeStyle = 'rgba(255,255,255,0.22)';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(wx - 10 + n * 8, wy + HH);
          c.lineTo(wx + 2 + n * 8, wy + HH);
          c.stroke();
        } else if (p && p.type === 'hotspring' && n > 0.9) {
          c.fillStyle = 'rgba(120,200,220,0.7)';
          c.beginPath();
          c.ellipse(wx, wy + HH, 9, 4.5, 0, 0, Math.PI * 2);
          c.fill();
        } else if (p && p.type === 'playa' && n > 0.6) {
          c.strokeStyle = 'rgba(255,255,255,0.5)';
          c.lineWidth = 0.6;
          c.beginPath();
          c.moveTo(wx - 8, wy + HH - 2);
          c.lineTo(wx + 6, wy + HH + 3);
          c.stroke();
        } else if (p && (p.type === 'seam' || p.type === 'basin') && n > 0.93) {
          c.fillStyle = p.type === 'seam' ? 'rgba(40,40,40,0.5)' : 'rgba(200,140,20,0.45)';
          c.beginPath();
          c.ellipse(wx, wy + HH, 6, 3, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  // ---------------------------------------------------------------- frame

  draw(now: number): void {
    this.badgeHits.length = 0;
    const t0 = performance.now();
    const state = this.getState();
    const m = state.map;
    const ctx = this.ctx;
    const roads = state.flags.rev ?? 0;
    const key = `${state.cfg.seed}|${state.cfg.regionId}|${roads}|${state.parcels.length}`;
    if (key !== this.groundKey) {
      this.buildGround(state);
      this.groundKey = key;
    }
    this.clampCamera();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, '#cfe2f2');
    sky.addColorStop(1, '#eef2f6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.width, this.height);

    let shx = 0;
    let shy = 0;
    if (this.shake > 0.05) {
      shx = (Math.random() - 0.5) * this.shake;
      shy = (Math.random() - 0.5) * this.shake;
      this.shake *= 0.86;
    }
    const z = this.cam.zoom;
    ctx.translate(this.width / 2 + shx, this.height / 2 + shy);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);
    ctx.imageSmoothingEnabled = true;
    if (this.groundCanvas) ctx.drawImage(this.groundCanvas, -m.h * HW, 0);

    // visible tile bounds
    const corners = [
      screenToWorld(this.cam, 0, 0, this.width, this.height),
      screenToWorld(this.cam, this.width, 0, this.width, this.height),
      screenToWorld(this.cam, 0, this.height + 160 * z, this.width, this.height),
      screenToWorld(this.cam, this.width, this.height + 160 * z, this.width, this.height),
    ].map(([wx, wy]) => worldToTile(wx, wy));
    const minX = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))) - 1);
    const maxX = Math.min(m.w - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))) + 1);
    const minY = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))) - 1);
    const maxY = Math.min(m.h - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))) + 1);

    if (this.overlay !== 'none') this.drawOverlay(state, minX, maxX, minY, maxY);
    this.drawParcels(state, now);
    this.drawRoadMarkings(state, minX, maxX, minY, maxY);
    this.drawObjects(state, now, minX, maxX, minY, maxY);
    this.drawCursor(state);
    this.drawEffects(state);

    // day/night tint
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const hour = state.tick % 24;
    const night = hour < 5 || hour >= 21 ? 0.26 : hour < 7 ? 0.26 * (1 - (hour - 5) / 2) : hour >= 19 ? 0.26 * ((hour - 19) / 2) : 0;
    if (night > 0.01) {
      ctx.fillStyle = `rgba(14,24,54,${night})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    this.frameMs += (performance.now() - t0 - this.frameMs) * 0.1;
  }

  private diamondPath(x: number, y: number, w = 1, h = 1): void {
    const ctx = this.ctx;
    const [ax, ay] = tileToWorld(x, y);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + w * HW, ay + w * HH);
    ctx.lineTo(ax + (w - h) * HW, ay + (w + h) * HH);
    ctx.lineTo(ax - h * HW, ay + h * HH);
    ctx.closePath();
  }

  private drawOverlay(state: GameState, minX: number, maxX: number, minY: number, maxY: number): void {
    const ctx = this.ctx;
    const m = state.map;
    const ov = this.overlay;
    if (ov === 'pollution' || ov === 'landValue') {
      const src = ov === 'pollution' ? state.pollution : state.landValue;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const v = (src[y * m.w + x] as number) / (ov === 'pollution' ? 160 : 255);
          if (ov === 'pollution' && v < 0.02) continue;
          this.diamondPath(x, y);
          ctx.fillStyle = ov === 'pollution' ? `rgba(90,40,20,${Math.min(0.78, 0.15 + v * 0.7)})` : rgbaRamp(v, 0.55);
          ctx.fill();
        }
      }
      return;
    }
    // parcel-level overlays
    for (const p of state.parcels) {
      if (p.owner === -2) continue;
      let v = 0;
      if (ov === 'heat') v = p.heat;
      else if (ov === 'solar') v = p.solar;
      else if (ov === 'wind') v = p.wind;
      else if (ov === 'water') v = Math.min(1, p.waterAF / 16);
      else if (ov === 'power') v = Math.min(1, p.gridMW / 300);
      this.diamondPath(p.x0, p.y0, p.size, p.size);
      ctx.fillStyle = rgbaRamp(v, 0.6);
      ctx.fill();
      const [cx, cy] = tileToWorld(p.x0 + p.size / 2, p.y0 + p.size / 2);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 3;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = ov === 'power' ? `${p.gridMW} MW` : ov === 'water' ? `${p.waterAF} AF/d` : `${Math.round(v * 100)}`;
      ctx.strokeText(label, cx, cy + 5);
      ctx.fillText(label, cx, cy + 5);
    }
  }

  private drawParcels(state: GameState, now: number): void {
    const ctx = this.ctx;
    const yKey = `${dayOf(state.tick)}|${state.market.lastYieldParcels.join(',')}`;
    if (yKey !== this.lastYieldKey) {
      this.lastYieldKey = yKey;
      this.yieldFlash = state.market.lastYieldParcels.length ? 1 : 0;
      for (const id of state.market.lastYieldParcels) {
        const p = state.parcels[id];
        if (p && p.owner === 0) this.floatText(p.x0 + 3, p.y0 + 3, `+ ${p.yield}`, '#fff3b0');
      }
    }
    this.yieldFlash *= 0.985;
    for (const p of state.parcels) {
      if (p.owner === -2) continue;
      const owner = p.owner >= 0 ? state.firms[p.owner] : undefined;
      const selected = p.id === this.selectedParcel;
      if (owner || selected || p.auction) {
        this.diamondPath(p.x0 - 0.05, p.y0 - 0.05, p.size + 0.1, p.size + 0.1);
        if (owner) {
          ctx.fillStyle = rgba(owner.color, 0.1);
          ctx.fill();
          ctx.strokeStyle = owner.color;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([]);
          ctx.stroke();
        }
        if (p.listing && owner) {
          ctx.strokeStyle = '#f2c14e';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 6]);
          ctx.lineDashOffset = -(now / 90) % 9;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (p.auction) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -(now / 60) % 11;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (selected) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
      if (state.market.lastYieldParcels.includes(p.id) && this.yieldFlash > 0.03) {
        this.diamondPath(p.x0, p.y0, p.size, p.size);
        ctx.fillStyle = `rgba(255,240,150,${this.yieldFlash * 0.5})`;
        ctx.fill();
      }
      // market-roll token
      if (this.showTokens && p.token > 0 && this.cam.zoom > 0.42) {
        const [cx, cy] = tileToWorld(p.x0 + 0.9, p.y0 + 0.9);
        const hot = p.token === 6 || p.token === 8;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(cx + 1.5, cy + 2.5, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6efdd';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = RESOURCE_COLOR[p.yield ?? ''] ?? '#555';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = hot ? '#b3261e' : '#2b2b2b';
        ctx.font = `${hot ? 800 : 700} 11px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(String(p.token), cx, cy + 2);
        const pips = TOKEN_PIPS[p.token] ?? 0;
        for (let i = 0; i < pips; i++) {
          ctx.beginPath();
          ctx.arc(cx - (pips - 1) * 1.6 + i * 3.2, cy + 5.5, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private drawObjects(state: GameState, now: number, minX: number, maxX: number, minY: number, maxY: number): void {
    const ctx = this.ctx;
    const m = state.map;
    const objs = this.objs;
    objs.length = 0;
    const biome = regionOf(state.cfg.regionId).climate.biome;
    // scenery from the tile grid
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = m.tile[y * m.w + x] as number;
        if (t === Tile.Trees || t === Tile.Rocks || t === Tile.Town) objs.push({ depth: x + y + 0.5, kind: t, a: x, b: y, ref: null });
      }
    }
    for (const b of state.buildings) {
      const def = bdef(b.type);
      if (b.x + def.w < minX || b.x > maxX || b.y + def.h < minY || b.y > maxY) continue;
      objs.push({ depth: b.x + def.w - 1 + b.y + def.h - 1 + 0.6, kind: 100, a: b.x, b: b.y, ref: b });
    }
    for (let i = 0; i < state.trucks.length; i++) {
      const t = state.trucks[i]!;
      const idx = Math.min(t.path.length - 1, Math.floor(t.pos));
      const tile = t.path[idx] as number;
      const x = tile % m.w;
      const y = Math.floor(tile / m.w);
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      objs.push({ depth: x + y + 0.8, kind: 200, a: i, b: 0, ref: null });
    }
    // traffic signals: one pole per approach, sorted with everything else
    const xs = crossingsNow(state);
    for (let i = 0; i < xs.length; i++) {
      const c = xs[i]!;
      if (c.x < minX - 1 || c.x > maxX + 1 || c.y < minY - 1 || c.y > maxY + 1) continue;
      for (let k = 0; k < 4; k++) objs.push({ depth: c.x + c.y + (k === 3 ? 2.2 : k === 0 ? 0.9 : k === 1 ? 1.1 : 0) + 0.05, kind: 400, a: i, b: k, ref: null });
    }
    carsNow(state, now, this.cars);
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      if (c.x < minX || c.x > maxX + 1 || c.y < minY || c.y > maxY + 1) continue;
      objs.push({ depth: Math.floor(c.x) + Math.floor(c.y) + 0.7, kind: 300, a: i, b: 0, ref: null });
    }
    objs.sort((p, q) => p.depth - q.depth);

    const season = Math.cos((2 * Math.PI * ((dayOf(state.tick) % 360) - 195)) / 360);
    for (const o of objs) {
      if (o.kind === 100) {
        this.drawBuilding(state, o.ref!, now);
      } else if (o.kind === 200) {
        this.drawTruck(state, o.a);
      } else if (o.kind === 300) {
        this.drawCar(this.cars[o.a]!, state);
      } else if (o.kind === 400) {
        this.drawSignal(state, xs[o.a]!, o.b, now);
      } else {
        const h = hash2(o.a, o.b, 11);
        let kind: string;
        if (o.kind === Tile.Trees) kind = `tree${Math.floor(h * 4)}`;
        else if (o.kind === Tile.Rocks) kind = 'rock';
        else {
          // The town grows outward from its centre: a tile is built once the town's size passes
          // its rank (distance from the centre, with a little jitter); past full size it densifies.
          const tc = this.townCentre(state);
          const dist = Math.hypot(o.a - tc.x, o.b - tc.y) / tc.r;
          const pid = state.map.parcel[o.b * state.map.w + o.a] ?? -1;
          const zoned = pid >= 0 ? state.flags[`town:annex:${pid}`] : undefined;
          // Land the city annexed fills in over the next stretch of growth after it was zoned.
          const rank = zoned !== undefined ? zoned / 1000 + 0.02 + hash2(o.a, o.b, 29) * 0.12 : Math.min(1, dist * 0.85 + hash2(o.a, o.b, 29) * 0.2);
          const size = townSize(state);
          if (rank > size) continue;
          const dense = Math.max(0, size - 1) / 0.6;
          const core = dist < 0.32;
          const h2 = hash2(o.a, o.b, 41);
          if (core && dense > 0.3 && dist < 0.12 + dense * 0.12 && h2 > 0.35) kind = `tower${Math.floor(h2 * 4)}`;
          else if (core && h > 0.55 - dense * 0.35) kind = `block${Math.floor(h2 * 4)}`;
          else if (h > 0.86 - dense * 0.25) kind = `shop${Math.floor(h2 * 3)}`;
          else kind = `house${Math.floor(h * 6)}`;
        }
        const sp = scenerySprite(kind, biome);
        const [wx, wy] = tileToWorld(o.a, o.b);
        ctx.drawImage(sp.canvas, wx + sp.ox, wy + sp.oy, sp.w, sp.h);
        if (o.kind === Tile.Town && (state.tick % 24 >= 19 || state.tick % 24 < 6) && h > 0.3 && state.grid.shedTownMW < 1) {
          ctx.fillStyle = 'rgba(255,214,120,0.9)';
          ctx.fillRect(wx - 3, wy + HH - 5, 2.4, 2.4);
        }
      }
    }
    void season;
  }

  private townCache: { key: string; x: number; y: number; r: number } | null = null;

  /** Centre and radius of the town's tiles (cached per map). */
  private townCentre(state: GameState): { x: number; y: number; r: number } {
    const key = `${state.cfg.seed}|${state.cfg.regionId}`;
    if (this.townCache?.key === key) return this.townCache;
    const m = state.map;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < m.tile.length; i++) {
      if (m.tile[i] !== Tile.Town) continue;
      sx += i % m.w;
      sy += Math.floor(i / m.w);
      n++;
    }
    const x = n ? sx / n : m.w / 2;
    const y = n ? sy / n : m.h / 2;
    let r = 1;
    for (let i = 0; i < m.tile.length; i++) if (m.tile[i] === Tile.Town) r = Math.max(r, Math.hypot((i % m.w) - x, Math.floor(i / m.w) - y));
    this.townCache = { key, x, y, r };
    return this.townCache;
  }

  private drawBuilding(state: GameState, b: Building, now: number): void {
    const ctx = this.ctx;
    const def = bdef(b.type);
    const firm = state.firms[b.firm];
    const color = firm?.color ?? '#999999';
    const variant = b.state === BState.Permit ? 'permit' : b.state === BState.Build ? 'site' : 'on';
    const sp = buildingSprite(b.type, def.w, def.h, color, variant);
    const [wx, wy] = tileToWorld(b.x, b.y);
    let scale = 1;
    const pop = this.pops.find((p) => p.uid === b.uid);
    if (pop) scale = 1 + 0.16 * Math.sin(Math.min(1, pop.t / 16) * Math.PI);
    const off = b.state === BState.Off || b.state === BState.Broken;
    if (off) ctx.globalAlpha = 0.6;
    if (scale !== 1) {
      const cx = wx + (def.w - def.h) * HW * 0.5;
      const cy = wy + (def.w + def.h) * HH;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
      ctx.drawImage(sp.canvas, wx + sp.ox, wy + sp.oy, sp.w, sp.h);
      ctx.restore();
    } else ctx.drawImage(sp.canvas, wx + sp.ox, wy + sp.oy, sp.w, sp.h);
    ctx.globalAlpha = 1;
    const P = (u: number, v: number, zz: number): [number, number] => [wx + (u - v) * HW, wy + (u + v) * HH - zz];

    if (b.state === BState.Permit || b.state === BState.Build) {
      // progress bar
      const frac = b.daysTotal > 0 ? 1 - b.days / b.daysTotal : 0;
      const [bx, by] = P(def.w / 2, def.h / 2, b.state === BState.Build ? 34 : 22);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx - 17, by - 3, 34, 6);
      ctx.fillStyle = b.state === BState.Permit ? '#d9d9d9' : '#ffd34d';
      ctx.fillRect(bx - 16, by - 2, 32 * Math.max(0, Math.min(1, frac)), 4);
      if (this.cam.zoom > 0.6) {
        ctx.font = '600 8px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(b.state === BState.Permit ? 'PERMIT' : 'BUILD', bx, by - 5);
      }
      return;
    }
    if (b.state !== BState.On) {
      const [ix, iy] = P(def.w / 2, def.h / 2, 30);
      this.badge(ix, iy, b.state === BState.Broken ? '!' : 'II', b.state === BState.Broken ? '#D55E00' : '#777', b.uid);
      return;
    }
    const eff = Math.abs(b.eff);
    const motion = !this.reducedMotion;
    // --- live details drawn on top of the cached sprite
    const gen = def.gen;
    if (gen) {
      if (gen.fuel === 'wind') {
        const p = state.parcels[b.parcel];
        const wf = windFactor(p?.wind ?? 0.3, state.tick, state.weather.wind);
        const speed = motion ? 0.002 + wf * 0.012 : 0;
        ctx.strokeStyle = '#f4f6f8';
        ctx.lineWidth = 1.8;
        WIND_TOWERS.forEach(([u, v], i) => {
          const [hx, hy] = P(u, v, WIND_HUB);
          const a0 = now * speed + i * 1.3;
          for (let k = 0; k < 3; k++) {
            const a = a0 + (k * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(a) * 15, hy + Math.sin(a) * 15);
            ctx.stroke();
          }
          ctx.fillStyle = '#c9d0d6';
          ctx.beginPath();
          ctx.arc(hx, hy, 2, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (gen.fuel === 'solar') {
        const p = state.parcels[b.parcel];
        const sf = solarFactor(p?.solar ?? 0.5, state.tick, state.weather.cloud);
        if (sf > 0.3 && motion) {
          const k = (Math.sin(now / 700 + b.uid) + 1) / 2;
          const [gx, gy] = P(0.5 + k * 2, 0.5 + k * 1.5, 8);
          ctx.fillStyle = `rgba(255,255,255,${0.35 * sf})`;
          ctx.beginPath();
          ctx.ellipse(gx, gy, 10, 4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if ((gen.fuel === 'coal' || gen.fuel === 'gas' || gen.fuel === 'geothermal' || gen.fuel === 'nuclear') && eff > 0.05 && motion) {
        const spots: [number, number, number][] =
          b.type === 'coal' ? [[2.35, 2.2, 98], [1.75, 2.4, 80]] : b.type === 'gascc' ? [[2.2, 0.65, 68]] : b.type === 'gaspeaker' ? [[1.55, 0.7, 42]] : b.type === 'nuclear' ? [[3.0, 1.3, 100]] : b.type === 'geothermal' ? [[1.55, 0.55, 24], [1.55, 1.05, 24]] : [];
        const steam = gen.fuel === 'nuclear' || gen.fuel === 'geothermal';
        if (Math.random() < 0.25 * eff + 0.05) {
          for (const [u, v, zz] of spots) {
            const [sx, sy] = P(u, v, zz);
            this.particles.push({ x: sx, y: sy, vx: 0.15 + Math.random() * 0.2, vy: -0.35 - Math.random() * 0.25, life: 0, max: 70, size: steam ? 5 : 3.5, color: steam ? '#ffffff' : gen.fuel === 'coal' ? '#55514b' : '#a9a9a9', grow: 0.09 });
          }
        }
      }
    }
    if (def.hall && this.cam.zoom > 0.7) {
      // blinking status lights along the hall
      const n = def.w * 3;
      for (let i = 0; i < n; i++) {
        const on = eff > 0.05 && (hash2(b.uid, i, Math.floor(now / 400)) > 0.35 || !motion);
        const [lx, ly] = P(0.4 + i * 0.3, def.h - 0.3, 9);
        ctx.fillStyle = eff < 0.05 ? '#c0392b' : on ? '#7CFC9A' : '#1d5c34';
        ctx.fillRect(lx, ly, 1.6, 1.6);
      }
    }
    if (def.storage) {
      const st = def.storage;
      const soc = Math.max(0, Math.min(1, (b.soc ?? 0) / st.mwh));
      const [bx, by] = P(def.w / 2, def.h / 2, 22);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(bx - 11, by - 3, 22, 6);
      ctx.fillStyle = '#009E73';
      ctx.fillRect(bx - 10, by - 2, 20 * soc, 4);
    }
    if (def.cooling && b.type === 'cool_evap' && eff > 0.05 && motion && Math.random() < 0.12) {
      const [sx, sy] = P(0.55 + Math.round(Math.random()) * 0.9, 0.55 + Math.round(Math.random()) * 0.9, 20);
      this.particles.push({ x: sx, y: sy, vx: 0.1, vy: -0.3, life: 0, max: 50, size: 3.5, color: '#ffffff', grow: 0.07 });
    }
    if (def.cat === 'mining' && eff > 0.05 && motion && Math.random() < 0.1) {
      const [sx, sy] = P(1.6, 1.4, 4);
      this.particles.push({ x: sx, y: sy, vx: 0.25, vy: -0.15, life: 0, max: 60, size: 4, color: '#b59f7a', grow: 0.08 });
    }
    // trouble badges (never colour alone: a glyph says what is wrong)
    let glyph = '';
    if (firm && b.firm === 0) {
      if (def.hall && firm.dcTripped) glyph = 'HOT';
      else if ((def.hall || def.process || def.quantum) && eff < 0.5) glyph = def.quantum && (b.cooldown ?? 0) > 0 ? 'COLD' : 'LOW';
    }
    if (glyph) {
      const [ix, iy] = P(def.w / 2, def.h / 2, 40 + (motion ? Math.sin(now / 220) * 2 : 0));
      this.badge(ix, iy, glyph, '#D55E00', b.uid);
    }
  }

  /** Screen rectangles (CSS px) of the alert badges drawn this frame, for click-to-fix. */
  private badgeHits: { uid: number; x0: number; y0: number; x1: number; y1: number }[] = [];

  /** The building whose alert badge is under a point on the canvas (CSS px), if any. */
  alertAt(x: number, y: number): number | null {
    for (let i = this.badgeHits.length - 1; i >= 0; i--) {
      const h = this.badgeHits[i]!;
      if (x >= h.x0 - 6 && x <= h.x1 + 6 && y >= h.y0 - 6 && y <= h.y1 + 6) return h.uid;
    }
    return null;
  }

  private badge(x: number, y: number, text: string, color: string, uid?: number): void {
    const ctx = this.ctx;
    ctx.font = '800 8px system-ui, sans-serif';
    const w = Math.max(14, ctx.measureText(text).width + 8);
    if (uid !== undefined) {
      const m = ctx.getTransform();
      const toCss = (px: number, py: number): [number, number] => [(m.a * px + m.c * py + m.e) / this.dpr, (m.b * px + m.d * py + m.f) / this.dpr];
      const [ax, ay] = toCss(x - w / 2, y - 7);
      const [bx, by] = toCss(x + w / 2, y + 6);
      this.badgeHits.push({ uid, x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) });
    }
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 7, w, 13, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 3);
  }

  private cars: Car[] = [];

  /** A small car: soft shadow, body, glass roof; headlights at night. */
  private drawCar(c: Car, state: GameState): void {
    const ctx = this.ctx;
    const L = 0.17;
    const Wd = 0.085;
    const ax = c.alongX ? L : Wd;
    const ay = c.alongX ? Wd : L;
    const quad = (rx: number, ry: number, lift: number) => {
      const pts = [
        tileToWorld(c.x - rx, c.y - ry),
        tileToWorld(c.x + rx, c.y - ry),
        tileToWorld(c.x + rx, c.y + ry),
        tileToWorld(c.x - rx, c.y + ry),
      ];
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1] - lift);
      for (let k = 1; k < 4; k++) ctx.lineTo(pts[k]![0], pts[k]![1] - lift);
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    quad(ax + 0.03, ay + 0.03, -0.5);
    ctx.fill();
    ctx.fillStyle = shade(c.color, 0.72);
    quad(ax, ay, 0);
    ctx.fill();
    ctx.fillStyle = c.color;
    quad(ax, ay, 2.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,55,75,0.85)';
    quad(ax * (c.alongX ? 0.55 : 0.8), ay * (c.alongX ? 0.8 : 0.55), 3.6);
    ctx.fill();
    const hr = state.tick % 24;
    if (c.braking || hr >= 19 || hr < 6) {
      const bx = c.alongX ? c.x - c.sign * L : c.x;
      const by = c.alongX ? c.y : c.y - c.sign * L;
      const [rx, ry] = tileToWorld(bx, by);
      ctx.fillStyle = c.braking ? 'rgba(255,40,40,0.95)' : 'rgba(200,30,30,0.7)';
      ctx.beginPath();
      ctx.arc(rx, ry - 1.5, c.braking ? 1.3 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hr >= 19 || hr < 6) {
      const fx = c.alongX ? c.x + c.sign * L : c.x;
      const fy = c.alongX ? c.y : c.y + c.sign * L;
      const [hx, hy] = tileToWorld(fx, fy);
      ctx.fillStyle = 'rgba(255,240,180,0.85)';
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Stop lines and zebra crossings on every approach to a signalled crossing. */
  private drawRoadMarkings(state: GameState, minX: number, maxX: number, minY: number, maxY: number): void {
    if (this.cam.zoom < 0.55) return;
    const ctx = this.ctx;
    const quad = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      const [x0, y0] = tileToWorld(pts[0]![0], pts[0]![1]);
      ctx.moveTo(x0, y0);
      for (let k = 1; k < pts.length; k++) {
        const [x, y] = tileToWorld(pts[k]![0], pts[k]![1]);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    const stripe = 'rgba(245,245,240,0.92)';
    for (const c of crossingsNow(state)) {
      if (c.x < minX - 1 || c.x > maxX + 1 || c.y < minY - 1 || c.y > maxY + 1) continue;
      const { x, y } = c;
      // stop lines (right-hand lanes)
      quad([[x - 0.17, y + 0.52], [x - 0.12, y + 0.52], [x - 0.12, y + 0.97], [x - 0.17, y + 0.97]], stripe);
      quad([[x + 1.12, y + 0.03], [x + 1.17, y + 0.03], [x + 1.17, y + 0.48], [x + 1.12, y + 0.48]], stripe);
      quad([[x + 0.03, y - 0.17], [x + 0.48, y - 0.17], [x + 0.48, y - 0.12], [x + 0.03, y - 0.12]], stripe);
      quad([[x + 0.52, y + 1.12], [x + 0.97, y + 1.12], [x + 0.97, y + 1.17], [x + 0.52, y + 1.17]], stripe);
      // zebra crossings just inside each edge of the crossing
      for (let k = 0; k < 5; k++) {
        const a = 0.06 + k * 0.18;
        quad([[x + 0.02, y + a], [x + 0.12, y + a], [x + 0.12, y + a + 0.1], [x + 0.02, y + a + 0.1]], stripe);
        quad([[x + 0.88, y + a], [x + 0.98, y + a], [x + 0.98, y + a + 0.1], [x + 0.88, y + a + 0.1]], stripe);
        quad([[x + a, y + 0.02], [x + a + 0.1, y + 0.02], [x + a + 0.1, y + 0.12], [x + a, y + 0.12]], stripe);
        quad([[x + a, y + 0.88], [x + a + 0.1, y + 0.88], [x + a + 0.1, y + 0.98], [x + a, y + 0.98]], stripe);
      }
    }
  }

  /** A traffic signal on the corner where an approach stops; one pole also carries the street sign. */
  private drawSignal(state: GameState, c: Crossing, corner: number, now: number): void {
    const ctx = this.ctx;
    // corner 0: along-x eastbound approach, 1: westbound, 2: along-y southbound, 3: northbound
    const spots: [number, number, boolean][] = [
      [c.x - 0.22, c.y + 1.12, true],
      [c.x + 1.22, c.y - 0.12, true],
      [c.x - 0.12, c.y - 0.22, false],
      [c.x + 1.12, c.y + 1.22, false],
    ];
    const [tx, ty, alongX] = spots[corner]!;
    const [wx, wy] = tileToWorld(tx, ty);
    const light = lightFor(c, alongX, now);
    const hPole = 15;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(wx + 1.5, wy + 0.5, 2.2, 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3c4148';
    ctx.fillRect(wx - 0.6, wy - hPole, 1.2, hPole);
    // signal head with three lamps
    const hx = wx - 1.8;
    const hy = wy - hPole - 7.5;
    ctx.fillStyle = '#20242a';
    ctx.fillRect(hx, hy, 3.6, 8.4);
    const lamps: [Light2, string, number][] = [
      ['R', '#ff3b30', hy + 1.5],
      ['A', '#ffb020', hy + 4.2],
      ['G', '#2bd66b', hy + 6.9],
    ];
    const night = state.tick % 24 >= 19 || state.tick % 24 < 6;
    for (const [l, col, ly] of lamps) {
      const on = light === l;
      ctx.fillStyle = on ? col : 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(hx + 1.8, ly, 1.05, 0, Math.PI * 2);
      ctx.fill();
      if (on && (night || this.cam.zoom > 1.2)) {
        ctx.fillStyle = col.replace(')', ',0.25)').replace('#', '#');
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(hx + 1.8, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // street name sign on the first pole of each crossing
    if (corner === 0 && this.cam.zoom > 0.9) {
      const name = streetName(true, c.y);
      ctx.font = '600 3.4px system-ui, sans-serif';
      const w = ctx.measureText(name).width + 3;
      ctx.fillStyle = '#1c6b3a';
      ctx.fillRect(wx + 1, wy - hPole + 1, w, 4.4);
      ctx.strokeStyle = '#e8f2ea';
      ctx.lineWidth = 0.4;
      ctx.strokeRect(wx + 1.2, wy - hPole + 1.2, w - 0.4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(name, wx + 2.5, wy - hPole + 4.4);
      const cross = streetName(false, c.x);
      const w2 = ctx.measureText(cross).width + 3;
      ctx.fillStyle = '#1c6b3a';
      ctx.fillRect(wx - w2 - 1, wy - hPole + 6, w2, 4.4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(cross, wx - w2 + 0.5, wy - hPole + 9.4);
    }
  }

  private drawTruck(state: GameState, index: number): void {
    const t = state.trucks[index];
    if (!t) return;
    const ctx = this.ctx;
    const m = state.map;
    const i0 = Math.min(t.path.length - 1, Math.floor(t.pos));
    const i1 = Math.min(t.path.length - 1, i0 + 1);
    const f = t.pos - i0;
    const a = t.path[i0] as number;
    const b = t.path[i1] as number;
    const ax = a % m.w;
    const ay = Math.floor(a / m.w);
    const bx = b % m.w;
    const by = Math.floor(b / m.w);
    const x = ax + (bx - ax) * f;
    const y = ay + (by - ay) * f;
    // keep right: offset perpendicular to travel
    const dx = bx - ax;
    const dy = by - ay;
    const [wx, wy] = tileToWorld(x + 0.5 + dy * 0.18, y + 0.5 - dx * 0.18);
    const color = t.kind === 'crew' ? '#f4f4f4' : (state.firms[t.firm]?.color ?? '#ccc');
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(wx, wy + 2, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(color, 0.7);
    ctx.fillRect(wx - 5, wy - 5, 10, 6);
    ctx.fillStyle = color;
    ctx.fillRect(wx - 5, wy - 7, 10, 5);
    ctx.fillStyle = t.kind === 'fuel' ? '#3d3d3d' : t.kind === 'goods' ? '#8a6f4c' : '#dfe6ee';
    ctx.fillRect(wx - 4, wy - 9, t.kind === 'crew' ? 5 : 8, 3);
  }

  private drawCursor(state: GameState): void {
    const ctx = this.ctx;
    if (this.roadPreview.length) {
      for (const i of this.roadPreview) {
        this.diamondPath(i % state.map.w, Math.floor(i / state.map.w));
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fill();
      }
    }
    if (this.ghost) {
      const def = bdef(this.ghost.type);
      const g = this.ghost;
      const sp = buildingSprite(g.type, def.w, def.h, state.firms[0]?.color ?? '#56B4E9');
      const [wx, wy] = tileToWorld(g.x, g.y);
      this.diamondPath(g.x, g.y, def.w, def.h);
      ctx.fillStyle = g.ok ? 'rgba(60,220,120,0.38)' : 'rgba(213,94,0,0.45)';
      ctx.fill();
      ctx.strokeStyle = g.ok ? '#3cdc78' : '#D55E00';
      ctx.lineWidth = 2;
      if (!g.ok) ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = g.ok ? 0.75 : 0.4;
      ctx.drawImage(sp.canvas, wx + sp.ox, wy + sp.oy, sp.w, sp.h);
      ctx.globalAlpha = 1;
    } else if (this.hover) {
      this.diamondPath(this.hover.x, this.hover.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  private drawEffects(_state: GameState): void {
    const ctx = this.ctx;
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life += 1;
      if (p.life >= p.max) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.size += p.grow;
      if (p.grow === 0) p.vy += 0.06;
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = a * (p.grow > 0 ? 0.55 : 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      keep.push(p);
    }
    ctx.globalAlpha = 1;
    this.particles = keep.length > 900 ? keep.slice(-900) : keep;
    const keepF: Floater[] = [];
    for (const f of this.floaters) {
      f.life += 1;
      if (f.life > 90) continue;
      const a = Math.min(1, (90 - f.life) / 30);
      ctx.globalAlpha = a;
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(f.text, f.x, f.y - f.life * 0.5);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.life * 0.5);
      keepF.push(f);
    }
    ctx.globalAlpha = 1;
    this.floaters = keepF;
    this.pops = this.pops.filter((p) => ++p.t < 16);
  }

  /** Parcel under a tile, for hit-testing from the UI. */
  parcelAt(x: number, y: number): Parcel | undefined {
    const s = this.getState();
    if (x < 0 || y < 0 || x >= s.map.w || y >= s.map.h) return undefined;
    const pid = s.map.parcel[y * s.map.w + x] as number;
    return pid >= 0 ? s.parcels[pid] : undefined;
  }
}

function rgbaRamp(t: number, alpha: number): string {
  return ramp(t).replace('rgb(', 'rgba(').replace(')', `,${alpha})`);
}

export { FUEL_COLOR, TW };
