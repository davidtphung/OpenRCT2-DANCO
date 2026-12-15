// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Lazily creates the one shared Supabase client. `@supabase/supabase-js` is loaded with a dynamic
 * import so it lands in its own chunk and is never downloaded in dev mode. Auth, cloud saves,
 * profiles, email and the leaderboard must all share this single instance because the signed-in
 * session (and therefore the JWT that Row Level Security checks) lives inside it. URL detection is
 * switched off on purpose: the auth adapter handles magic-link URLs explicitly in
 * `completeMagicLink()`. UNTESTED AGAINST A LIVE SUPABASE PROJECT (see docs/AUTH_AND_SAVES.md).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PlatformEnv } from './env';

export type SupabaseClientFactory = () => Promise<SupabaseClient>;

const clients = new Map<string, Promise<SupabaseClient>>();

export function getSupabaseClient(env: PlatformEnv): Promise<SupabaseClient> {
  const url = env.supabaseUrl;
  const key = env.supabaseAnonKey;
  if (url === null || key === null) {
    return Promise.reject(new Error('Supabase is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'));
  }
  const cacheKey = `${url}|${key}`;
  const cached = clients.get(cacheKey);
  if (cached) return cached;
  const created = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit' },
    }),
  );
  clients.set(cacheKey, created);
  // A failed chunk load (offline) must not poison the cache: let the next call retry.
  created.catch(() => {
    if (clients.get(cacheKey) === created) clients.delete(cacheKey);
  });
  return created;
}
