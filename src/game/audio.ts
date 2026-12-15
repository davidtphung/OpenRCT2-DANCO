// SPDX-License-Identifier: GPL-3.0-or-later
// Synthesised sound effects (Web Audio). No audio files: every sound is a few
// oscillators and an envelope, so all audio in the game is original.

export type Sfx = 'place' | 'error' | 'cash' | 'alert' | 'roll' | 'click' | 'complete' | 'demolish' | 'good';

let ctx: AudioContext | null = null;
let muted = false;
let volume = 0.5;

export function setMuted(m: boolean): void {
  muted = m;
}

export function isMuted(): boolean {
  return muted;
}

export function setVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, slideTo?: number): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  const t0 = ac.currentTime + start;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * volume, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function sfx(name: Sfx): void {
  switch (name) {
    case 'place':
      tone(180, 0, 0.09, 'square', 0.12, 120);
      tone(520, 0.05, 0.12, 'triangle', 0.16);
      break;
    case 'error':
      tone(160, 0, 0.16, 'sawtooth', 0.12, 110);
      break;
    case 'cash':
      tone(880, 0, 0.08, 'triangle', 0.14);
      tone(1320, 0.07, 0.14, 'triangle', 0.14);
      break;
    case 'alert':
      tone(660, 0, 0.14, 'square', 0.1);
      tone(495, 0.16, 0.2, 'square', 0.1);
      break;
    case 'roll':
      for (let i = 0; i < 4; i++) tone(300 + i * 90, i * 0.045, 0.04, 'square', 0.07);
      break;
    case 'click':
      tone(700, 0, 0.03, 'triangle', 0.08);
      break;
    case 'complete':
      tone(523, 0, 0.1, 'triangle', 0.15);
      tone(659, 0.09, 0.1, 'triangle', 0.15);
      tone(784, 0.18, 0.2, 'triangle', 0.15);
      break;
    case 'demolish':
      tone(140, 0, 0.22, 'sawtooth', 0.14, 50);
      break;
    case 'good':
      tone(587, 0, 0.09, 'sine', 0.14);
      tone(880, 0.08, 0.16, 'sine', 0.14);
      break;
  }
}
