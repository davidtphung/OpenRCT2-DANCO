// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Glue between the simulation, the renderer and the UI. Runs the fixed-timestep
// loop (the sim advances in whole ticks; the renderer draws every frame), sends
// player commands into the sim, and turns sim events into feedback (sound,
// particles, toasts). It never changes game state except through commands.

import { track } from '../platform/telemetry';
import { applyCommand, bdef, stepTick, type CmdResult, type Command, type GameState, type LogEntry } from '../sim';
import type { Renderer } from '../render/renderer';
import { sfx } from './audio';

export type Speed = 0 | 1 | 2 | 3;
/** Game hours simulated per real second at each speed. */
export const TICKS_PER_SECOND: Record<Speed, number> = { 0: 0, 1: 4, 2: 16, 3: 64 };
export const SPEED_LABEL: Record<Speed, string> = { 0: 'Paused', 1: 'Normal', 2: 'Fast', 3: 'Very fast' };

export type Tool = { kind: 'inspect' } | { kind: 'build'; type: string } | { kind: 'road' } | { kind: 'bulldoze' };

export interface Toast {
  id: number;
  kind: LogEntry['kind'];
  text: string;
  learn?: string;
  x?: number;
  y?: number;
}

export class Game {
  speed: Speed = 0;
  tool: Tool = { kind: 'inspect' };
  renderer: Renderer | null = null;
  toasts: Toast[] = [];
  /** Called a few times a second so the UI can re-read the state. */
  private listeners = new Set<() => void>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private uiAcc = 0;
  private seenLog: number;
  private toastId = 1;
  private running = false;
  private lastRollDay = -1;
  /** Hooks for the app shell. */
  onAutosave: ((reason: string) => void) | null = null;
  onGameOver: (() => void) | null = null;
  private autosaveAcc = 0;
  autosaveSeconds = 60;
  private overSignalled = false;
  /** Sim ticks per second actually achieved (for the perf HUD). */
  tps = 0;
  private tickCount = 0;
  private tpsAcc = 0;

  constructor(public state: GameState) {
    this.seenLog = state.log.length;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(): void {
    for (const fn of this.listeners) fn();
  }

  setSpeed(s: Speed): void {
    this.speed = s;
    this.notify();
  }

  togglePause(): void {
    this.setSpeed(this.speed === 0 ? 1 : 0);
  }

  setTool(tool: Tool): void {
    this.tool = tool;
    if (this.renderer) {
      this.renderer.ghost = null;
      this.renderer.roadPreview = [];
    }
    this.notify();
  }

  /** Send a player command into the simulation and give feedback. */
  exec(cmd: Command, quiet = false): CmdResult {
    const res = applyCommand(this.state, cmd);
    if (res.ok && cmd.t !== 'tutorial') track(cmd.t === 'build' ? 'build' : 'cmd', cmd.t === 'build' ? { type: cmd.type, day: Math.floor(this.state.tick / 24) } : { t: cmd.t });
    if (!quiet) {
      if (!res.ok) {
        sfx('error');
        if (res.msg) this.toast('warn', res.msg);
      } else {
        const r = this.renderer;
        switch (cmd.t) {
          case 'build': {
            sfx('place');
            const def = bdef(cmd.type);
            r?.burst(cmd.x + def.w / 2 - 0.5, cmd.y + def.h / 2 - 0.5, '#e8d9b0', 18);
            if (res.uid) r?.pop(res.uid);
            if (res.cost) r?.floatText(cmd.x + def.w / 2 - 0.5, cmd.y + def.h / 2 - 0.5, `-$${fmtShort(res.cost)}`, '#ffb3a1');
            break;
          }
          case 'road':
            sfx('place');
            break;
          case 'demolish':
            sfx('demolish');
            r?.burst(cmd.x, cmd.y, '#9a8f80', 22);
            r?.nudge(4);
            break;
          case 'bid':
          case 'loan':
          case 'trade':
          case 'offer':
          case 'answerOffer':
            sfx('cash');
            break;
          default:
            sfx('click');
        }
        if (res.msg && cmd.t !== 'road') this.toast('info', res.msg);
      }
    }
    this.notify();
    return res;
  }

  toast(kind: Toast['kind'], text: string, extra: Partial<Toast> = {}): void {
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ id: this.toastId++, kind, text, ...extra });
    if (this.toasts.length > 3) this.toasts.shift();
    const id = this.toastId - 1;
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.notify();
    }, kind === 'bad' || kind === 'event' ? 9000 : 5200);
  }

  private drainLog(): void {
    const log = this.state.log;
    if (this.seenLog > log.length) this.seenLog = 0;
    for (let i = this.seenLog; i < log.length; i++) {
      const e = log[i]!;
      // Only surface what concerns the player or the whole region.
      const mine = e.firm === undefined || e.firm === 0 || e.kind === 'event' || e.kind === 'trade';
      if (!mine) continue;
      this.toast(e.kind, e.text, { learn: e.learn, x: e.x, y: e.y });
      if (e.kind === 'bad' || e.kind === 'event') {
        sfx('alert');
        this.renderer?.nudge(e.kind === 'event' ? 7 : 4);
      } else if (e.kind === 'good') sfx(e.text.includes('complete') ? 'complete' : 'good');
      else if (e.kind === 'roll') sfx('cash');
    }
    this.seenLog = log.length;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      const tps = TICKS_PER_SECOND[this.speed];
      if (tps > 0 && this.state.outcome.status === 'playing') {
        this.acc += dt * tps;
        // Clamp so a slow frame never causes a spiral of catch-up ticks.
        let steps = Math.min(Math.floor(this.acc), 16);
        this.acc -= steps;
        if (this.acc > 4) this.acc = 0;
        while (steps-- > 0) {
          stepTick(this.state);
          this.tickCount++;
        }
        const day = Math.floor(this.state.tick / 24);
        if (this.state.tick % 24 === 7 && day !== this.lastRollDay) {
          this.lastRollDay = day;
          if (this.speed < 3) sfx('roll');
        }
        this.autosaveAcc += dt;
        if (this.autosaveAcc >= this.autosaveSeconds) {
          this.autosaveAcc = 0;
          this.onAutosave?.('timer');
        }
      }
      this.tpsAcc += dt;
      if (this.tpsAcc >= 1) {
        this.tps = this.tickCount / this.tpsAcc;
        this.tickCount = 0;
        this.tpsAcc = 0;
      }
      this.drainLog();
      if (this.state.outcome.status !== 'playing' && !this.overSignalled) {
        this.overSignalled = true;
        this.speed = 0;
        this.onAutosave?.('game-over');
        this.onGameOver?.();
      }
      this.renderer?.draw(now);
      this.uiAcc += dt;
      if (this.uiAcc >= 0.2) {
        this.uiAcc = 0;
        this.notify();
      }
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Advance the sim synchronously (used by tests and the "skip a day" helper). */
  fastForward(ticks: number): void {
    for (let i = 0; i < ticks; i++) stepTick(this.state);
    this.drainLog();
    this.notify();
  }
}

export function fmtShort(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e3) return `${Math.round(v / 1e3)}k`;
  return `${Math.round(v)}`;
}
