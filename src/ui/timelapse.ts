// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Timelapse recorder. While recording, the map is captured every few game hours (game time, so the
// play speed does not matter), keeping at most MAX_FRAMES by thinning older frames evenly. A clip of
// 30 seconds to 4 minutes is then rendered to video with a soundtrack song, cutting from frame to
// frame exactly on the song's beats (measured tempo and first-beat offset), with a soft zoom pulse on
// each bar, a title card and an end card. Rendering uses MediaRecorder, so it runs in real time.

import { TRACKS } from '../game/audio';

export const CLIP_LENGTHS = [30, 60, 90, 120, 180, 240] as const;
const MAX_FRAMES = 600;
const MIN_WALL_MS = 120;

/** The numbers shown on the video's status strip and charts, captured with each frame. */
export interface FrameStats {
  cash: number;
  price: number;
  fuel: string;
  loadMW: number;
  genMW: number;
  town: string;
  townPct: number;
  vp: number;
  vpTarget: number;
  opinion: number;
  footprint: number;
  gas: number;
  gpu: number;
  data: string;
  /** Data-center IT capacity running, MW, and an estimate of the chips in it. */
  computeMW?: number;
  chips?: string;
  /** What the company's factories and mines turn out, per day (short text). */
  goods?: string;
  /** Local economy, annualized dollars (estimate), and jobs. */
  gdp?: number;
  jobs?: number;
}

export interface TimelapseFrame {
  blob: Blob;
  date: string;
  caption: string;
  stats?: FrameStats;
}

export class TimelapseRecorder {
  frames: TimelapseFrame[] = [];
  recording = false;
  /** Game hours between captures; doubles each time the buffer is thinned. */
  every = 3;
  portrait = false;
  /** Called after every captured frame (to refresh the counter). */
  onChange: (() => void) | null = null;
  private lastTick = -Infinity;
  private lastWall = 0;
  private busy = false;
  private busySince = 0;
  private scratch: HTMLCanvasElement | null = null;

  start(source: HTMLCanvasElement): void {
    this.frames = [];
    this.every = 3;
    this.lastTick = -Infinity;
    this.portrait = source.height > source.width;
    this.recording = true;
  }

  stop(): void {
    this.recording = false;
  }

  /** Call on every game tick. Captures when enough game time has passed. */
  onTick(source: HTMLCanvasElement | null, tick: number, date: string, caption: string, stats?: FrameStats): void {
    if (!this.recording || !source) return;
    const now = performance.now();
    // A capture that never finished (a browser hiccup) must not stop the recording.
    if (this.busy && now - this.busySince < 2000) return;
    // Game time drives the timelapse; while the clock is paused or slow, a frame a second still
    // records what is on screen (panning, building).
    const gameDue = tick - this.lastTick >= this.every;
    const wallDue = now - this.lastWall >= 1000;
    if (!gameDue && !wallDue) return;
    if (now - this.lastWall < MIN_WALL_MS) return;
    this.lastTick = tick;
    this.lastWall = now;
    this.busy = true;
    this.busySince = now;
    const [w, h] = this.portrait ? [720, 1280] : [1280, 720];
    const c = (this.scratch ??= document.createElement('canvas'));
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) {
      this.busy = false;
      return;
    }
    try {
      drawCover(g, source, w, h);
      c.toBlob(
        (blob) => {
          this.busy = false;
          if (!blob || !this.recording) return;
          this.frames.push({ blob, date, caption, stats });
          if (this.frames.length >= MAX_FRAMES) {
            this.frames = this.frames.filter((_, i) => i % 2 === 0);
            this.every *= 2;
          }
          this.onChange?.();
        },
        'image/jpeg',
        0.8,
      );
    } catch {
      this.busy = false;
    }
  }
}

function drawCover(g: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number, zoom = 1): void {
  const s = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * s;
  const dh = img.height * s;
  g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export interface CutPlan {
  /** Seconds per cut. */
  cut: number;
  /** Beats per cut. */
  beatsPerCut: number;
  cuts: number;
}

/**
 * How to cut `frames` frames into `seconds` of video on a song's beat grid: the shortest cut (half a
 * beat up to two bars) that does not need more frames than were captured and is not a strobe.
 */
export function planCuts(frames: number, seconds: number, bpm: number, offset: number): CutPlan {
  const beat = 60 / bpm;
  const usable = Math.max(1, seconds - offset);
  for (const beatsPerCut of [0.5, 1, 2, 4, 8]) {
    const cut = beat * beatsPerCut;
    const cuts = Math.floor(usable / cut);
    if (cut >= 0.16 && cuts <= frames) return { cut, beatsPerCut, cuts: Math.max(1, cuts) };
  }
  const cut = beat * 8;
  return { cut, beatsPerCut: 8, cuts: Math.max(1, Math.floor(usable / cut)) };
}

/** The frame on screen at time t, so frame changes land exactly on beat subdivisions. */
export function frameAt(t: number, frames: number, plan: CutPlan, offset: number): number {
  if (t < offset) return 0;
  const k = Math.floor((t - offset) / plan.cut);
  return Math.min(frames - 1, Math.floor((k * frames) / Math.max(1, plan.cuts)));
}

export function videoType(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [mime, ext] of [
    ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'],
    ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9,opus', 'webm'],
    ['video/webm;codecs=vp8,opus', 'webm'],
    ['video/webm', 'webm'],
  ] as const) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return null;
}

export interface RenderOptions {
  frames: TimelapseFrame[];
  seconds: number;
  track: number;
  title: string;
  subtitle: string;
  portrait: boolean;
  monitor: boolean;
  /** The preview canvas, looked up each frame (it appears after rendering starts). */
  preview?: () => HTMLCanvasElement | null;
  onProgress?: (t: number) => void;
  signal?: AbortSignal;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Renders the clip in real time and returns the video file. */
export async function renderTimelapse(o: RenderOptions): Promise<{ blob: Blob; ext: string }> {
  const type = videoType();
  if (!type) throw new Error('This browser cannot record video. Try Chrome, Edge, Firefox or Safari.');
  if (o.frames.length < 2) throw new Error('Record a little longer first: let a few game days pass.');
  const song = TRACKS[o.track] ?? TRACKS[0]!;
  const [W, H] = o.portrait ? [720, 1280] : [1280, 720];
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!;
  const logo = await loadImage('./art/logotype.png');

  // Audio: the song, faded in and out, into the recording (and the speakers if not muted).
  const ac = new AudioContext();
  const data = await (await fetch(`./music/${song.file}`)).arrayBuffer();
  const buf = await ac.decodeAudioData(data);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = buf.duration < o.seconds;
  const gain = ac.createGain();
  const dest = ac.createMediaStreamDestination();
  src.connect(gain);
  gain.connect(dest);
  if (o.monitor) gain.connect(ac.destination);

  const plan = planCuts(o.frames.length, o.seconds, song.bpm, song.beat);
  const beat = 60 / song.bpm;
  const cache = new Map<number, ImageBitmap>();
  const want = (i: number) => {
    if (i < 0 || i >= o.frames.length || cache.has(i)) return;
    cache.set(i, null as unknown as ImageBitmap);
    void createImageBitmap(o.frames[i]!.blob).then((b) => cache.set(i, b));
  };
  for (let i = 0; i < 4; i++) want(i);
  await new Promise((r) => setTimeout(r, 300));

  const stream = new MediaStream([...out.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: o.portrait ? 5_000_000 : 6_000_000, audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));

  const fade = 2.5;
  const t0 = ac.currentTime + 0.15;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(1, t0 + 0.4);
  gain.gain.setValueAtTime(1, t0 + o.seconds - fade);
  gain.gain.linearRampToValueAtTime(0.0001, t0 + o.seconds);
  src.start(t0);
  rec.start(1000);

  let shown = 0;
  let lastBitmap: ImageBitmap | null = null;
  const draw = (t: number) => {
    const i = frameAt(t, o.frames.length, plan, song.beat);
    for (let k = 1; k <= 3; k++) want(i + k);
    for (const key of [...cache.keys()]) if (key < i - 1) {
      cache.get(key)?.close?.();
      cache.delete(key);
    }
    const bmp = cache.get(i) ?? lastBitmap;
    if (bmp) lastBitmap = bmp;
    shown = i;
    // A gentle push on every bar's downbeat.
    const sinceBeat = t < song.beat ? 99 : (t - song.beat) % (beat * 4);
    const zoom = 1 + 0.035 * Math.exp(-sinceBeat / 0.22);
    g.fillStyle = '#e9eef3';
    g.fillRect(0, 0, W, H);
    if (bmp) drawCover(g, bmp, W, H, zoom);
    drawStats(g, o.frames, shown, W, H, o.portrait);
    // Lower third: game date and caption.
    const f = o.frames[shown]!;
    const pad = Math.round(W * 0.03);
    g.fillStyle = 'rgba(255,255,255,0.82)';
    const boxH = Math.round(H * (o.portrait ? 0.07 : 0.1));
    g.fillRect(pad, H - pad - boxH, Math.min(W - pad * 2, Math.round(W * (o.portrait ? 0.94 : 0.5))), boxH);
    g.fillStyle = '#0d1a2b';
    g.font = `700 ${Math.round(boxH * 0.36)}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
    g.fillText(f.date, pad * 1.6, H - pad - boxH * 0.52);
    g.font = `500 ${Math.round(boxH * 0.26)}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
    g.fillStyle = '#334';
    g.fillText(f.caption, pad * 1.6, H - pad - boxH * 0.18);
    // Title card, then end card.
    const card = (alpha: number, line1: string, line2: string) => {
      if (alpha <= 0) return;
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = 'rgba(238,242,246,0.9)';
      g.fillRect(0, 0, W, H);
      if (logo) {
        const lw = W * (o.portrait ? 0.8 : 0.5);
        const lh = (logo.height / logo.width) * lw;
        g.drawImage(logo, (W - lw) / 2, H * 0.42 - lh / 2, lw, lh);
      }
      g.fillStyle = '#0d1a2b';
      g.textAlign = 'center';
      g.font = `700 ${Math.round(W * (o.portrait ? 0.05 : 0.03))}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
      g.fillText(line1, W / 2, H * 0.62);
      g.font = `500 ${Math.round(W * (o.portrait ? 0.035 : 0.019))}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
      g.fillStyle = '#2a49b8';
      g.fillText(line2, W / 2, H * 0.68);
      g.restore();
    };
    const intro = Math.max(beat * 4, 2);
    card(t < intro ? 1 : 1 - (t - intro) / 0.5, o.title, o.subtitle);
    const endStart = o.seconds - 3;
    const endA = t > endStart ? Math.min(1, (t - endStart) / 0.6) : 0;
    card(endA, 'POWERED LAND TYCOON', `poweredlandtycoon.com  ·  ♪ ${song.title}`);
    if (endA > 0) {
      g.save();
      g.globalAlpha = endA;
      drawCredit(g, W, H, o.portrait, true);
      g.restore();
    } else if (t > intro) drawCredit(g, W, H, o.portrait);
  };

  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const t = ac.currentTime - t0;
      if (o.signal?.aborted || t >= o.seconds) {
        window.clearInterval(timer);
        resolve();
        return;
      }
      draw(Math.max(0, t));
      o.onProgress?.(Math.max(0, t));
      const pv = o.preview?.();
      if (pv) {
        const pg = pv.getContext('2d');
        if (pg) {
          const pw = Math.round(pv.clientWidth * (window.devicePixelRatio || 1)) || 480;
          if (pv.width !== pw) {
            pv.width = pw;
            pv.height = Math.round((pw * H) / W);
          }
          pg.drawImage(out, 0, 0, pv.width, pv.height);
        }
      }
    }, 1000 / 30);
  });
  rec.stop();
  try {
    src.stop();
  } catch {
    // already stopped
  }
  await done;
  void ac.close();
  for (const b of cache.values()) b?.close?.();
  if (o.signal?.aborted) throw new Error('Cancelled.');
  return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext };
}

export async function shareOrDownload(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (matchMedia('(pointer: coarse)').matches && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Powered Land Tycoon timelapse' });
      return;
    } catch {
      // fall back to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const money = (v: number): string => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${(v / 1e6).toFixed(0)}M`);

/** Status strip across the top and two live charts (power price, cash) up to the current frame. */
function drawStats(g: CanvasRenderingContext2D, frames: TimelapseFrame[], i: number, W: number, H: number, portrait: boolean): void {
  const st = frames[i]?.stats;
  if (!st) return;
  const font = '"Plus Jakarta Sans Variable", system-ui, sans-serif';
  const stripH = Math.round(H * (portrait ? 0.1 : 0.165));
  g.save();
  g.fillStyle = 'rgba(8,18,40,0.78)';
  g.fillRect(0, 0, W, stripH);
  const chips: [string, string][] = [
    ['Cash', money(st.cash)],
    ['Power', `$${st.price.toFixed(0)}/MWh ${st.fuel}`],
    ['Load / gen', `${st.loadMW.toFixed(0)} / ${st.genMW.toFixed(0)} MW`],
    ['Town', `${st.town} ${st.townPct}%`],
    ['Victory', `${st.vp}/${st.vpTarget} VP`],
    ['Opinion', `${st.opinion.toFixed(0)}`],
    ['Footprint', `${st.footprint.toFixed(0)}`],
    ['Gas', `$${st.gas.toFixed(2)}`],
    ['GPU rent', `$${st.gpu.toFixed(2)}/hr`],
    ['Data', st.data],
    ['Compute', `${(st.computeMW ?? 0).toFixed(0)} MW IT`],
    ['Chips (est.)', st.chips ?? '–'],
    ['Factory output', st.goods ?? '–'],
    ['Local GDP (est.)', st.gdp ? `${money(st.gdp)}/yr${gdpGrowth(frames, i)}` : '–'],
    ['Jobs', st.jobs ? Math.round(st.jobs).toLocaleString('en-US') : '–'],
  ];
  const cols = 5;
  const rows = Math.ceil(chips.length / cols);
  const cw = W / cols;
  const rh = stripH / rows;
  chips.forEach(([k, v], n) => {
    const x = (n % cols) * cw + cw * 0.08;
    const y = Math.floor(n / cols) * rh;
    g.fillStyle = 'rgba(180,200,235,0.85)';
    g.font = `600 ${Math.round(rh * 0.26)}px ${font}`;
    g.fillText(k.toUpperCase(), x, y + rh * 0.38);
    g.fillStyle = k === 'Data' && v === 'LIVE' ? '#5fe0a0' : '#ffffff';
    g.font = `700 ${Math.round(rh * 0.36)}px ${font}`;
    g.fillText(v, x, y + rh * 0.8);
  });
  // Charts: power price and cash, history up to this frame.
  const cwid = Math.round(W * (portrait ? 0.42 : 0.2));
  const chh = Math.round(H * (portrait ? 0.07 : 0.11));
  const x0 = W - cwid - Math.round(W * 0.02);
  let y0 = stripH + Math.round(H * 0.02);
  const series: [string, (f: FrameStats) => number, string, (v: number) => string][] = [
    ['Power price', (f) => f.price, '#ffd166', (v) => `$${v.toFixed(0)}`],
    ['Cash', (f) => f.cash, '#7ee0b0', money],
    ['Local GDP (est.)', (f) => f.gdp ?? NaN, '#9fb8ff', money],
  ];
  for (const [label, pickV, color, fmt] of series) {
    const vals = frames.slice(0, i + 1).map((f) => (f.stats ? pickV(f.stats) : NaN)).filter((v) => Number.isFinite(v));
    g.fillStyle = 'rgba(8,18,40,0.72)';
    g.fillRect(x0, y0, cwid, chh);
    g.fillStyle = 'rgba(200,215,240,0.9)';
    g.font = `600 ${Math.round(chh * 0.16)}px ${font}`;
    g.fillText(`${label}  ${vals.length ? fmt(vals[vals.length - 1]!) : ''}`, x0 + 10, y0 + chh * 0.2);
    if (vals.length > 1) {
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      const span = hi - lo || 1;
      g.strokeStyle = color;
      g.lineWidth = Math.max(2, chh * 0.025);
      g.beginPath();
      vals.forEach((v, k) => {
        const px = x0 + 10 + ((cwid - 20) * k) / Math.max(1, frames.length - 1);
        const py = y0 + chh - 8 - ((chh * 0.62) * (v - lo)) / span;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.stroke();
    }
    y0 += chh + Math.round(H * 0.012);
  }
  g.restore();
}

function gdpGrowth(frames: TimelapseFrame[], i: number): string {
  const first = frames.find((f) => (f.stats?.gdp ?? 0) > 0)?.stats?.gdp ?? 0;
  const now = frames[i]?.stats?.gdp ?? 0;
  if (!first || !now || i === 0) return '';
  const g = (now / first - 1) * 100;
  return ` (${g >= 0 ? '+' : ''}${g.toFixed(0)}%)`;
}

const IKB = '#002FA7';

/** The publisher mark: NLT143 RESEARCH in International Klein Blue, the author line and the copyright. */
export function drawCredit(g: CanvasRenderingContext2D, W: number, H: number, portrait: boolean, big = false): void {
  const font = '"Plus Jakarta Sans Variable", system-ui, sans-serif';
  const s = big ? (portrait ? W * 0.05 : H * 0.05) : portrait ? W * 0.026 : H * 0.024;
  g.save();
  g.font = `800 ${Math.round(s)}px ${font}`;
  const brand = 'NLT143 RESEARCH';
  // letter-spaced brand
  const spacing = s * 0.12;
  let bw = 0;
  for (const ch of brand) bw += g.measureText(ch).width + spacing;
  g.font = `500 ${Math.round(s * 0.62)}px ${font}`;
  const line2 = 'by David T Phung  ·  © 2026 All rights reserved';
  const lw = g.measureText(line2).width;
  const w = Math.max(bw, lw) + s * 1.4;
  const h = s * 2.55;
  const x = big ? (W - w) / 2 : W - w - Math.round(W * 0.02);
  const y = big ? H * (portrait ? 0.84 : 0.8) : H - h - Math.round(H * 0.03);
  if (!big) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.roundRect(x, y, w, h, s * 0.5);
    g.fill();
    g.strokeStyle = 'rgba(0,47,167,0.25)';
    g.lineWidth = Math.max(1, s * 0.06);
    g.stroke();
  }
  g.fillStyle = IKB;
  g.font = `800 ${Math.round(s)}px ${font}`;
  let cx = x + (w - bw) / 2;
  for (const ch of brand) {
    g.fillText(ch, cx, y + s * 1.25);
    cx += g.measureText(ch).width + spacing;
  }
  g.fillStyle = big ? '#33384a' : '#4a5063';
  g.font = `500 ${Math.round(s * 0.62)}px ${font}`;
  g.fillText(line2, x + (w - lw) / 2, y + s * 2.1);
  g.restore();
}
