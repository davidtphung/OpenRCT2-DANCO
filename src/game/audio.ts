// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Synthesised sound effects (Web Audio). No audio files: every sound is a few
// oscillators and an envelope, so all audio in the game is original.

export type Sfx = 'place' | 'error' | 'cash' | 'alert' | 'roll' | 'click' | 'complete' | 'demolish' | 'good';

let ctx: AudioContext | null = null;
// The speaker button is a master mute: it silences music and sound effects together, and is remembered.
let muted = (() => {
  try {
    return localStorage.getItem('plt.muted') === '1';
  } catch {
    return false;
  }
})();
let volume = 0.5;

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem('plt.muted', m ? '1' : '0');
  } catch {
    // not remembered
  }
  if (player) player.muted = m;
  if (musicGain && ctx) musicGain.gain.setTargetAtTime(synthLevel(), ctx.currentTime, 0.05);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('plt-track'));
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

// ---------------------------------------------------------------- music
// A small generative soundtrack: slow four-chord pads with a sparse pentatonic melody on
// top, all from oscillators. Original, endless and tiny. Off by default (browsers block
// audio until the player interacts); the player switches it on from the top bar.

const CHORDS: number[][] = [
  [220.0, 261.63, 329.63, 392.0], // A minor 7
  [174.61, 220.0, 261.63, 329.63], // F major 7
  [130.81, 196.0, 246.94, 329.63], // C major 7
  [196.0, 246.94, 293.66, 329.63], // G 6
];
const MELODY = [440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const BAR_SECONDS = 4.8;

let musicOn = false;
let musicTimer = 0;
let musicBar = 0;
let musicGain: GainNode | null = null;

export function isMusicOn(): boolean {
  return musicOn;
}

function scheduleBar(ac: AudioContext, out: GainNode, when: number, bar: number): void {
  const chord = CHORDS[bar % CHORDS.length]!;
  for (const f of chord) {
    for (const detune of [-5, 5]) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      osc.detune.value = detune;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.035, when + 1.6);
      g.gain.linearRampToValueAtTime(0.0001, when + BAR_SECONDS + 1.2);
      osc.connect(g).connect(out);
      osc.start(when);
      osc.stop(when + BAR_SECONDS + 1.4);
    }
  }
  // Sparse melody: two or three soft notes a bar, chosen by a tiny deterministic pattern.
  const steps = [0, 3, 5, 6];
  for (const step of steps) {
    const pick = (bar * 7 + step * 3) % 11;
    if (pick > 6) continue;
    const f = MELODY[pick % MELODY.length]!;
    const t = when + (step * BAR_SECONDS) / 8;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 1.5);
  }
}

/**
 * The soundtrack (public/music): original tracks, studio-mastered to -14 LUFS with mono bass:
 * high-energy analog-synth electronica, grand ambient, urban grooves, world fusion, city jazz and beat rock.
 * The synth loop below is the fallback.
 */
/** bpm and beat (first-beat offset, seconds) are measured from the audio; the timelapse cuts on them. */
export const TRACKS: { file: string; title: string; bpm: number; beat: number }[] = [
  // Curated like a late-2000s city-sim soundtrack: a strong opener, then grooves, long grand ambient
  // breathers and high-energy peaks in turn.
  { file: 'powered-land-grid-online.mp3', title: 'Powered Land: Grid Online (Theme)', bpm: 83.35, beat: 0.077 },
  { file: 'megacity-pulse.mp3', title: 'Megacity Pulse', bpm: 129.2, beat: 0.176 },
  { file: 'zoning-commission.mp3', title: 'Zoning Commission', bpm: 103.36, beat: 0.537 },
  { file: 'land-takes-form.mp3', title: 'Land Takes Form', bpm: 136.0, beat: 0.043 },
  { file: 'full-output.mp3', title: 'Full Output', bpm: 83.35, beat: 0.463 },
  { file: 'analog-overdrive.mp3', title: 'Analog Overdrive', bpm: 129.2, beat: 0.38 },
  { file: 'drift-above-the-grid.mp3', title: 'Drift Above the Grid', bpm: 95.7, beat: 0.169 },
  { file: 'city-architect.mp3', title: 'City Architect', bpm: 112.35, beat: 0.221 },
  { file: 'tidewater-dawn.mp3', title: 'Tidewater Dawn', bpm: 117.45, beat: 0.246 },
  { file: 'skyline-at-golden-hour.mp3', title: 'Skyline at Golden Hour', bpm: 103.36, beat: 0.393 },
  { file: 'monsoon-grid.mp3', title: 'Monsoon Grid', bpm: 123.05, beat: 0.448 },
  { file: 'power-up-the-grid.mp3', title: 'Power Up the Grid', bpm: 117.45, beat: 0.367 },
  { file: 'night-shift-at-the-grid.mp3', title: 'Night Shift at the Grid', bpm: 89.1, beat: 0.499 },
  { file: 'gridline-nights.mp3', title: 'Gridline Nights', bpm: 95.7, beat: 0.248 },
  { file: 'gigawatt-sunrise.mp3', title: 'Gigawatt Sunrise', bpm: 129.2, beat: 0.272 },
  { file: 'the-long-horizon.mp3', title: 'The Long Horizon', bpm: 136.0, beat: 0.432 },
  { file: 'downtown-after-dark.mp3', title: 'Downtown After Dark', bpm: 92.29, beat: 0.431 },
  { file: 'data-center-night-run.mp3', title: 'Data Center Night Run', bpm: 123.05, beat: 0.332 },
  { file: 'continent-at-rest.mp3', title: 'Continent at Rest', bpm: 143.55, beat: 0.225 },
  { file: 'steel-and-current.mp3', title: 'Steel and Current', bpm: 117.45, beat: 0.495 },
  { file: 'glass-canyons.mp3', title: 'Glass Canyons', bpm: 143.55, beat: 0.345 },
  { file: 'control-room-overdrive.mp3', title: 'Control Room Overdrive', bpm: 123.05, beat: 0.415 },
  { file: 'before-the-city.mp3', title: 'Before the City', bpm: 161.5, beat: 0.028 },
  { file: 'first-light-on-the-grid.mp3', title: 'First Light on the Grid', bpm: 143.55, beat: 0.283 },
  { file: 'city-lights-substation-glow.mp3', title: 'City Lights, Substation Glow', bpm: 89.1, beat: 0.179 },
];
let player: HTMLAudioElement | null = null;
let trackIdx = 0;
let nowPlaying = '';

export function currentTrack(): string {
  return musicOn ? nowPlaying : '';
}

// Music level (0..1), separate from sound effects and remembered between visits. The default is
// an eighth louder than the original fixed level (0.45 x 0.5 = 0.225 -> 0.253).
const MUSIC_MAX = 0.5;
let musicVol = (() => {
  try {
    const v = Number(localStorage.getItem('plt.musicVol'));
    return Number.isFinite(v) && localStorage.getItem('plt.musicVol') !== null ? Math.max(0, Math.min(1, v)) : 0.506;
  } catch {
    return 0.506;
  }
})();

export function musicVolume(): number {
  return musicVol;
}

export function setMusicVolume(v: number): void {
  musicVol = Math.max(0, Math.min(1, v));
  try {
    localStorage.setItem('plt.musicVol', String(musicVol));
  } catch {
    // not remembered
  }
  if (player) player.volume = MUSIC_MAX * musicVol;
  if (musicGain && ctx) musicGain.gain.setTargetAtTime(synthLevel(), ctx.currentTime, 0.05);
}

function synthLevel(): number {
  return muted ? 0.0001 : 1.8 * musicVol;
}

function playTrack(i: number): void {
  if (!player) return;
  trackIdx = (i + TRACKS.length) % TRACKS.length;
  const t = TRACKS[trackIdx]!;
  player.src = `./music/${t.file}`;
  nowPlaying = t.title;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('plt-track'));
  player.volume = MUSIC_MAX * musicVol;
  player.muted = muted;
  void player.play().catch((err: unknown) => {
    // Browsers refuse sound until the player has clicked or pressed a key:
    // start the moment they do. Any other failure (file missing): synth fallback.
    if (err instanceof DOMException && err.name === 'NotAllowedError') waitForGesture();
    else startSynth();
  });
}

let waiting = false;
function waitForGesture(): void {
  if (waiting) return;
  waiting = true;
  const go = (): void => {
    waiting = false;
    for (const ev of GESTURES) window.removeEventListener(ev, go, true);
    if (musicOn && player?.paused) void player.play().catch(() => startSynth());
  };
  for (const ev of GESTURES) window.addEventListener(ev, go, true);
}
const GESTURES = ['pointerdown', 'keydown', 'touchend'] as const;

/**
 * Music is on by default. Start it as the game loads; if the browser blocks sound
 * until the first click or key press, it starts then. Turning ♪ off is remembered.
 */
export function autoStartMusic(): void {
  let pref: string | null = null;
  try {
    pref = localStorage.getItem('plt.music');
  } catch {
    // storage blocked: default on
  }
  if (pref !== '0') setMusic(true);
}

/** Index of the track playing now (or next to play). */
export function currentTrackIndex(): number {
  return trackIdx;
}

/** Play a given soundtrack track, turning music (and sound) on if needed. */
export function playTrackAt(i: number): void {
  if (muted) setMuted(false);
  if (!musicOn) {
    trackIdx = (i + TRACKS.length) % TRACKS.length;
    setMusic(true);
    return;
  }
  if (player) playTrack(i);
}

/** Skip to the next soundtrack track. */
export function nextTrack(): void {
  if (musicOn && player) playTrack(trackIdx + 1);
}

export function setMusic(on: boolean): void {
  if (on === musicOn) return;
  musicOn = on;
  if (on) {
    try {
      player ??= new Audio();
      player.preload = 'auto';
      player.onended = () => playTrack(trackIdx + 1);
      playTrack(trackIdx);
      return;
    } catch {
      // no HTMLAudioElement: use the synth
    }
    startSynth();
    return;
  }
  player?.pause();
  if (!on) {
    window.clearInterval(musicTimer);
    if (musicGain && ctx) musicGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    musicGain = null;
    return;
  }
}

function startSynth(): void {
  if (musicGain) return;
  nowPlaying = 'Synth loop';
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    return;
  }
  const ac = ctx;
  const out = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  out.gain.value = synthLevel();
  out.connect(filter).connect(ac.destination);
  musicGain = out;
  let next = ac.currentTime + 0.1;
  const pump = () => {
    // Keep two bars scheduled ahead of the clock.
    while (next < ac.currentTime + BAR_SECONDS * 2) {
      scheduleBar(ac, out, next, musicBar++);
      next += BAR_SECONDS;
    }
  };
  pump();
  musicTimer = window.setInterval(pump, 1000);
}
