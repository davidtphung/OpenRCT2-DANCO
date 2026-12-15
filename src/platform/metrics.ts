// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Turns raw gameplay events into the numbers on the private dashboard: players, sessions, playtime,
// retention, the tutorial funnel, where games stop, what features are used, outcomes, balance
// checkpoints and errors. Pure functions, so the dashboard and the tests compute the same thing.

export interface EventRow {
  created_at: string;
  user_id: string;
  session_id: string;
  event: string;
  props: Record<string, unknown>;
}

export interface Count {
  key: string;
  n: number;
}

export interface Metrics {
  players: number;
  sessions: number;
  playMinutes: number;
  medianSessionMin: number;
  avgSessionMin: number;
  returningPlayers: number;
  gamesStarted: number;
  gamesEnded: number;
  dailyPlayers: Count[];
  tutorialFunnel: Count[];
  stopDay: Count[];
  features: Count[];
  windows: Count[];
  builds: Count[];
  outcomes: Count[];
  regions: Count[];
  modes: Count[];
  chiefModes: Count[];
  balance: { day: number; cash: number; vp: number; town: number; opinion: number; n: number }[];
  errors: Count[];
  touchShare: number;
  weeklyFeatures: { week: string; chief: number; autopilot: number; timelapse: number; builds: number }[];
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : String(v ?? ''));

function tally(values: string[]): Count[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function weekOf(iso: string): string {
  const d = new Date(iso);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export function computeMetrics(rows: EventRow[]): Metrics {
  const players = new Set(rows.map((r) => r.user_id));
  const sessions = new Set(rows.map((r) => r.session_id));
  // Playtime: one 'play' heartbeat per visible minute.
  const perSession = new Map<string, number>();
  const daysByUser = new Map<string, Set<string>>();
  const maxDay = new Map<string, number>();
  const tutorialMax = new Map<string, number>();
  for (const r of rows) {
    const day = r.created_at.slice(0, 10);
    (daysByUser.get(r.user_id) ?? daysByUser.set(r.user_id, new Set()).get(r.user_id)!).add(day);
    if (r.event === 'play') perSession.set(r.session_id, (perSession.get(r.session_id) ?? 0) + num(r.props['sec']) / 60);
    if (r.event === 'play' || r.event === 'checkpoint') maxDay.set(r.session_id, Math.max(maxDay.get(r.session_id) ?? 0, num(r.props['day'])));
    if (r.event === 'tutorial') tutorialMax.set(r.user_id, Math.max(tutorialMax.get(r.user_id) ?? -1, num(r.props['step'])));
  }
  const minutes = [...perSession.values()];
  const dailyMap = new Map<string, Set<string>>();
  for (const r of rows) {
    const d = r.created_at.slice(0, 10);
    (dailyMap.get(d) ?? dailyMap.set(d, new Set()).get(d)!).add(r.user_id);
  }
  const stepNames = ['Welcome', 'Buy land', 'Substation', 'Data hall', 'Cooling', 'Start clock', 'Online', 'Power market', 'Tenants', 'Complete'];
  const funnel = stepNames.map((key, i) => ({ key, n: [...tutorialMax.values()].filter((s) => s >= i).length }));
  const buckets: [string, number, number][] = [
    ['0-30 days', 0, 30],
    ['30-90', 30, 90],
    ['90-180', 90, 180],
    ['180-360', 180, 360],
    ['1-2 years', 360, 720],
    ['2+ years', 720, Infinity],
  ];
  const stops = [...maxDay.values()];
  const stopDay = buckets.map(([key, lo, hi]) => ({ key, n: stops.filter((d) => d >= lo && d < hi).length }));
  const of = (e: string) => rows.filter((r) => r.event === e);
  // Balance: average company state at checkpoint days (nearest 30-day mark).
  const cps = of('checkpoint');
  const balance = [30, 90, 180, 360, 720].map((day) => {
    const at = cps.filter((r) => Math.abs(num(r.props['day']) - day) < 15);
    const avg = (k: string) => (at.length ? at.reduce((a, r) => a + num(r.props[k]), 0) / at.length : 0);
    return { day, cash: avg('cash'), vp: avg('vp'), town: avg('town'), opinion: avg('opinion'), n: at.length };
  });
  const weeks = new Map<string, { chief: number; autopilot: number; timelapse: number; builds: number }>();
  for (const r of rows) {
    const w = weekOf(r.created_at);
    const e = weeks.get(w) ?? { chief: 0, autopilot: 0, timelapse: 0, builds: 0 };
    if (r.event === 'chief') e.chief++;
    if (r.event === 'chief_mode' && r.props['mode'] === 'autopilot') e.autopilot++;
    if (r.event === 'timelapse') e.timelapse++;
    if (r.event === 'build') e.builds++;
    weeks.set(w, e);
  }
  const starts = of('session_start');
  return {
    players: players.size,
    sessions: sessions.size,
    playMinutes: Math.round(minutes.reduce((a, b) => a + b, 0)),
    medianSessionMin: Math.round(median(minutes)),
    avgSessionMin: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : 0,
    returningPlayers: [...daysByUser.values()].filter((d) => d.size > 1).length,
    gamesStarted: of('game_start').length,
    gamesEnded: of('game_end').length,
    dailyPlayers: [...dailyMap].map(([key, s]) => ({ key, n: s.size })).sort((a, b) => a.key.localeCompare(b.key)),
    tutorialFunnel: funnel,
    stopDay,
    features: tally(rows.filter((r) => ['chief', 'chief_mode', 'timelapse', 'window', 'cmd', 'build'].includes(r.event)).map((r) => (r.event === 'cmd' ? `cmd:${str(r.props['t'])}` : r.event))).slice(0, 14),
    windows: tally(of('window').map((r) => str(r.props['id']))).slice(0, 12),
    builds: tally(of('build').map((r) => str(r.props['type']))).slice(0, 15),
    outcomes: tally(of('game_end').map((r) => str(r.props['outcome']))),
    regions: tally(of('game_start').map((r) => str(r.props['region']))),
    modes: tally(of('game_start').map((r) => `${str(r.props['mode'])} · ${str(r.props['level'])}`)),
    chiefModes: tally(of('chief_mode').map((r) => str(r.props['mode']))),
    balance,
    errors: tally(of('error').map((r) => str(r.props['msg']).slice(0, 120))).slice(0, 10),
    touchShare: starts.length ? starts.filter((r) => r.props['touch'] === true).length / starts.length : 0,
    weeklyFeatures: [...weeks].map(([week, v]) => ({ week, ...v })).sort((a, b) => a.week.localeCompare(b.week)),
  };
}
