// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Reads the platform configuration from Vite's `import.meta.env` (or an injected source in tests).
 * The app has exactly two backends: when both Supabase variables are present and the URL is a real
 * http(s) URL it talks to Supabase; otherwise it runs in DEV MODE where auth, cloud saves, email and
 * the leaderboard are simulated locally and nothing leaves the browser. Only the public anon key is
 * ever read here; service-role keys and email provider keys must never be given a VITE_ prefix.
 */
import { isRecord } from './util';

export interface PlatformEnv {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  emailsEnabled: boolean;
  authMode: 'dev' | 'supabase';
}

function viteEnv(): Record<string, string | undefined> {
  const raw: unknown = import.meta.env;
  const out: Record<string, string | undefined> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function cleanHttpUrl(value: string | undefined): string | null {
  const text = clean(value);
  if (text === null) return null;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' || url.protocol === 'http:' ? text.replace(/\/+$/, '') : null;
  } catch {
    return null; // placeholder text such as "your-project-url" keeps the app in dev mode
  }
}

export function readEnv(source?: Record<string, string | undefined>): PlatformEnv {
  const src = source ?? viteEnv();
  const supabaseUrl = cleanHttpUrl(src.VITE_SUPABASE_URL);
  const supabaseAnonKey = clean(src.VITE_SUPABASE_ANON_KEY);
  return {
    supabaseUrl,
    supabaseAnonKey,
    emailsEnabled: src.VITE_FEATURE_EMAILS === 'true',
    authMode: supabaseUrl !== null && supabaseAnonKey !== null ? 'supabase' : 'dev',
  };
}
