// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Anonymous gameplay events for the private metrics dashboard. Events are batched and sent to the
// Supabase table public.game_events only when the hosted backend is configured and the player is
// signed in (Row Level Security ties each row to the player's account id; no names or emails are
// sent). Players can switch it off (System window). In dev/demo builds nothing is sent.

import { readEnv } from './env';
import { getSupabaseClient } from './supabaseClient';

export type TelemetryProps = Record<string, string | number | boolean | null>;

const VERSION = 'web-2026.12';
const queue: { session_id: string; event: string; props: TelemetryProps; app_version: string; created_at: string }[] = [];
const session = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
let timer: ReturnType<typeof setInterval> | 0 = 0;
let signedIn = false;

export function telemetryOn(): boolean {
  try {
    return localStorage.getItem('plt.noTelemetry') !== '1';
  } catch {
    return true;
  }
}

export function setTelemetryOn(on: boolean): void {
  try {
    localStorage.setItem('plt.noTelemetry', on ? '0' : '1');
  } catch {
    // not remembered
  }
  if (!on) queue.length = 0;
}

/** Call when the player signs in or out. */
export function setTelemetryUser(isSignedIn: boolean): void {
  signedIn = isSignedIn;
}

/** Records an event (dropped silently when telemetry is off or unavailable). */
export function track(event: string, props: TelemetryProps = {}): void {
  if (!telemetryOn() || !signedIn) return;
  const env = readEnv();
  if (env.authMode !== 'supabase' || env.supabaseUrl === null) return;
  queue.push({ session_id: session, event: event.slice(0, 40), props, app_version: VERSION, created_at: new Date().toISOString() });
  if (queue.length > 200) queue.splice(0, queue.length - 200);
  if (!timer && typeof window !== 'undefined') {
    timer = setInterval(() => void flush(), 20_000);
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flush();
    });
  }
}

let flushing = false;
export async function flush(): Promise<void> {
  if (flushing || !queue.length) return;
  flushing = true;
  const batch = queue.splice(0, 50);
  try {
    const client = await getSupabaseClient(readEnv());
    const { error } = await client.from('game_events').insert(batch.map(({ created_at: _c, ...row }) => row));
    if (error) throw error;
  } catch {
    // Offline or not allowed: keep the batch for the next try, but never grow without bound.
    if (queue.length < 150) queue.unshift(...batch);
  } finally {
    flushing = false;
  }
}

/** Errors are counted too (message only, trimmed), so broken features show up on the dashboard. */
export function trackErrors(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (e) => track('error', { msg: String(e.message).slice(0, 160) }));
  window.addEventListener('unhandledrejection', (e) => track('error', { msg: String((e.reason as { message?: string })?.message ?? e.reason).slice(0, 160) }));
}
