// SPDX-License-Identifier: GPL-3.0-or-later
// Small reusable UI pieces: draggable windows, tabs, glossary tooltips, meters and canvas charts.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import codex from '@data/codex.json';
import { FUELS, HIST_HOURS, type GameState } from '../sim';
import { FUEL_COLOR, FUEL_LABEL } from '../render/iso';
import type { Game } from '../game/controller';

const GLOSSARY = new Map<string, { term: string; short: string }>();
for (const g of codex.glossary as { id: string; term: string; short: string }[]) GLOSSARY.set(g.id, g);

/** Re-render a component whenever the game notifies (about five times a second). */
export function useTick(game: Game): number {
  const [n, setN] = useState(0);
  useEffect(() => game.subscribe(() => setN((x) => x + 1)), [game]);
  return n;
}

/** A word with a plain-language definition on hover or focus. `onLearn` opens the full codex entry. */
export function Term(props: { id: string; children?: ComponentChildren; onLearn?: (id: string) => void }) {
  const g = GLOSSARY.get(props.id);
  if (!g) return <span>{props.children}</span>;
  return (
    <span
      class="term"
      tabIndex={0}
      role="button"
      aria-label={`${g.term}: ${g.short}`}
      onClick={() => props.onLearn?.(props.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') props.onLearn?.(props.id);
      }}
    >
      {props.children ?? g.term}
      <span class="tip" role="tooltip">
        <b>{g.term}.</b> {g.short}
      </span>
    </span>
  );
}

let zTop = 20;

export function Win(props: { title: string; onClose: () => void; width?: number; x?: number; y?: number; children: ComponentChildren; tabs?: string[]; tab?: string; onTab?: (t: string) => void; id?: string }) {
  const [pos, setPos] = useState({ x: props.x ?? 84, y: props.y ?? 116 });
  const [z, setZ] = useState(() => ++zTop);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  return (
    <section
      class="win"
      role="dialog"
      aria-label={props.title}
      data-win={props.id}
      style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${props.width ?? 460}px`, zIndex: z }}
      onPointerDown={() => setZ(++zTop)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          props.onClose();
        }
      }}
    >
      <header
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          setPos({ x: Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.current.dx)), y: Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.current.dy)) });
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <h2>{props.title}</h2>
        <button class="btn small" aria-label={`Close ${props.title}`} onClick={props.onClose}>
          ✕
        </button>
      </header>
      {props.tabs && (
        <div class="tabs" role="tablist">
          {props.tabs.map((t) => (
            <button key={t} role="tab" aria-selected={t === props.tab} class={`tab ${t === props.tab ? 'on' : ''}`} onClick={() => props.onTab?.(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      <div class="body">{props.children}</div>
    </section>
  );
}

export function Meter(props: { value: number; max?: number; color: string; marks?: number[]; label: string; width?: number }) {
  const max = props.max ?? 100;
  const v = Math.max(0, Math.min(1, props.value / max));
  return (
    <div class="meter" role="meter" aria-valuenow={Math.round(props.value)} aria-valuemin={0} aria-valuemax={max} aria-label={props.label} style={{ width: `${props.width ?? 110}px` }}>
      <i style={{ width: `${v * 100}%`, background: props.color }} />
      {props.marks?.map((m) => <b key={m} style={{ left: `${(m / max) * 100}%` }} />)}
    </div>
  );
}

export function Bar(props: { value: number; color?: string }) {
  return (
    <div class="bar">
      <i style={{ width: `${Math.max(0, Math.min(1, props.value)) * 100}%`, background: props.color }} />
    </div>
  );
}

export function BadgeTag(props: { badge: string; title?: string }) {
  const label = props.badge === 'OFFLINE' ? 'OFFLINE (simulated)' : props.badge;
  return (
    <span class={`tag ${props.badge}`} title={props.title}>
      {label}
    </span>
  );
}

function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[], height: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 400;
    c.width = w * dpr;
    c.height = height * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, height);
    draw(ctx, w, height);
  }, deps);
  return ref;
}

/** Chart colours from the UI theme (CSS custom properties), so charts follow light or dark. */
function themeColors(): { muted: string; grid: string; ink: string; ink2: string } {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const v = (n: string, d: string) => cs?.getPropertyValue(n).trim() || d;
  return { muted: v('--ink-3', '#63676a'), grid: v('--line', '#ececed'), ink: v('--ink', '#03080a'), ink2: v('--ink-2', '#45494b') };
}

export function LineChart(props: { series: { data: number[]; color: string; label: string }[]; height?: number; fmt?: (v: number) => string; zero?: boolean }) {
  const h = props.height ?? 130;
  const key = props.series.map((s) => `${s.data.length}:${s.data[s.data.length - 1] ?? 0}`).join('|');
  const ref = useCanvas(
    (ctx, w) => {
      const all = props.series.flatMap((s) => s.data);
      if (all.length < 2) {
        ctx.fillStyle = themeColors().muted;
        ctx.font = '12px system-ui';
        ctx.fillText('Not enough history yet.', 10, 22);
        return;
      }
      let lo = Math.min(...all);
      let hi = Math.max(...all);
      if (props.zero) lo = Math.min(0, lo);
      if (hi - lo < 1e-9) hi = lo + 1;
      const pad = 34;
      ctx.strokeStyle = themeColors().grid;
      ctx.fillStyle = themeColors().muted;
      ctx.font = '10px system-ui';
      for (let i = 0; i <= 3; i++) {
        const y = 8 + ((h - 24) * i) / 3;
        ctx.beginPath();
        ctx.moveTo(pad, y);
        ctx.lineTo(w - 4, y);
        ctx.stroke();
        const v = hi - ((hi - lo) * i) / 3;
        ctx.fillText(props.fmt ? props.fmt(v) : v.toFixed(0), 2, y + 3);
      }
      props.series.forEach((s, si) => {
        if (s.data.length < 2) return;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        if (si % 2 === 1) ctx.setLineDash([5, 3]);
        ctx.beginPath();
        s.data.forEach((v, i) => {
          const x = pad + ((w - pad - 6) * i) / (s.data.length - 1);
          const y = 8 + (h - 24) * (1 - (v - lo) / (hi - lo));
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      });
    },
    [key],
    h,
  );
  return (
    <div>
      <canvas ref={ref} class="chart" style={{ height: `${h}px` }} role="img" aria-label={`Line chart: ${props.series.map((s) => s.label).join(', ')}`} />
      <div class="legend" style={{ marginTop: '4px' }}>
        {props.series.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Spark(props: { data: number[]; color?: string }) {
  const d = props.data.slice(-60);
  if (d.length < 2) return <span class="dim">n/a</span>;
  const lo = Math.min(...d);
  const hi = Math.max(...d);
  const pts = d.map((v, i) => `${(i / (d.length - 1)) * 70},${18 - ((v - lo) / (hi - lo || 1)) * 16}`).join(' ');
  return (
    <svg width="72" height="20" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={props.color ?? '#56B4E9'} stroke-width="1.5" />
    </svg>
  );
}

/** Supply by source (stacked) against demand, with the hourly price on a second axis. The last 72 game hours. */
export function DispatchChart(props: { state: GameState; height?: number }) {
  const h = props.height ?? 190;
  const g = props.state.grid;
  const ref = useCanvas(
    (ctx, w) => {
      const n = g.hDemand.length;
      if (n < 2) {
        ctx.fillStyle = themeColors().muted;
        ctx.font = '12px system-ui';
        ctx.fillText('Unpause the game to start dispatching the grid.', 10, 22);
        return;
      }
      const padL = 40;
      const padR = 40;
      const top = 8;
      const bottom = h - 18;
      const maxMW = Math.max(...g.hDemand) * 1.08;
      const maxP = Math.max(60, ...g.hPrice) * 1.05;
      const X = (i: number) => padL + ((w - padL - padR) * (i + HIST_HOURS - n)) / (HIST_HOURS - 1);
      const Y = (mwv: number) => bottom - ((bottom - top) * mwv) / maxMW;
      // night shading
      for (let i = 0; i < n; i++) {
        const hour = (((props.state.tick - (n - i)) % 24) + 24) % 24;
        if (hour < 6 || hour >= 20) {
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(X(i) - 2, top, (w - padL - padR) / (HIST_HOURS - 1) + 1, bottom - top);
        }
      }
      const base = new Array<number>(n).fill(0);
      FUELS.forEach((fuel, fi) => {
        const topLine = base.map((b, i) => b + (g.hFuel[i]?.[fi] ?? 0));
        if (topLine.every((v, i) => v === base[i])) return;
        ctx.beginPath();
        for (let i = 0; i < n; i++) ctx.lineTo(X(i), Y(topLine[i]!));
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(X(i), Y(base[i]!));
        ctx.closePath();
        ctx.fillStyle = FUEL_COLOR[fuel] ?? '#888';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
        for (let i = 0; i < n; i++) base[i] = topLine[i]!;
      });
      // demand
      ctx.strokeStyle = themeColors().ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      g.hDemand.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.stroke();
      // shortfall markers
      g.hShed.forEach((s, i) => {
        if (s > 0.5) {
          ctx.fillStyle = '#ff2a2a';
          ctx.fillRect(X(i) - 2, top, 4, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(X(i) - 2, top + 3, 4, 2);
        }
      });
      // price (dashed, right axis)
      ctx.strokeStyle = '#c2185b';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      g.hPrice.forEach((p, i) => {
        const y = bottom - ((bottom - top) * Math.min(p, maxP)) / maxP;
        if (i) ctx.lineTo(X(i), y);
        else ctx.moveTo(X(i), y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = themeColors().ink2;
      ctx.font = '10px system-ui';
      ctx.fillText(`${Math.round(maxMW)} MW`, 2, top + 8);
      ctx.fillText('0', 2, bottom);
      ctx.fillStyle = '#c2185b';
      ctx.fillText(`$${Math.round(maxP)}`, w - padR + 4, top + 8);
      ctx.fillText('$/MWh', w - padR + 4, bottom);
      ctx.fillStyle = themeColors().muted;
      ctx.fillText('72 hours ago', padL, h - 4);
      ctx.fillText('now', w - padR - 18, h - 4);
    },
    [props.state.tick],
    h,
  );
  const used = FUELS.filter((_, fi) => g.hFuel.some((row) => (row[fi] ?? 0) > 0.5));
  return (
    <div>
      <canvas ref={ref} class="chart" style={{ height: `${h}px` }} role="img" aria-label="Dispatch chart: supply by source stacked against demand over the last 72 hours, with the hourly price" />
      <div class="legend" style={{ marginTop: '4px' }}>
        {used.map((f) => (
          <span key={f}>
            <i style={{ background: FUEL_COLOR[f] }} />
            {FUEL_LABEL[f]}
          </span>
        ))}
        <span>
          <i style={{ background: 'var(--ink)' }} />
          Demand
        </span>
        <span>
          <i style={{ background: '#c2185b' }} />
          Price (dashed)
        </span>
        <span>
          <i style={{ background: '#ff2a2a' }} />
          Shortfall (striped tick at top)
        </span>
      </div>
    </div>
  );
}

export function MixBar(props: { mix: Record<string, number> }) {
  const entries = Object.entries(props.mix).filter(([, v]) => v > 0.004);
  return (
    <div>
      <div class="mixbar" role="img" aria-label={`Grid mix: ${entries.map(([k, v]) => `${FUEL_LABEL[k] ?? k} ${Math.round(v * 100)}%`).join(', ')}`}>
        {entries.map(([k, v]) => (
          <i key={k} style={{ width: `${v * 100}%`, background: FUEL_COLOR[k] ?? '#888' }} title={`${FUEL_LABEL[k] ?? k} ${Math.round(v * 100)}%`} />
        ))}
      </div>
      <div class="legend" style={{ marginTop: '4px' }}>
        {entries.map(([k, v]) => (
          <span key={k}>
            <i style={{ background: FUEL_COLOR[k] ?? '#888' }} />
            {FUEL_LABEL[k] ?? k} {Math.round(v * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}

export function Logo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="#14212b" />
      <path d="M32 8 56 22v6L32 42 8 28v-6z" fill="#3fa46a" />
      <path d="M8 28l24 14v14L8 42z" fill="#2a7a4c" />
      <path d="M56 28 32 42v14l24-14z" fill="#1f5c39" />
      <path d="M35 12 24 30h7l-3 12 12-19h-7z" fill="#ffd34d" />
    </svg>
  );
}
