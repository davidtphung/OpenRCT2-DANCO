// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * `createAuth()` picks the auth backend once, from the environment: Supabase Auth when both
 * Supabase variables are set, otherwise the local DEV MODE adapter that logs codes to the console.
 * Storage, clock, randomness, logging and the link base URL are all injectable; their browser
 * defaults are resolved lazily on first use so importing this module has no side effects.
 */
import { readEnv, type PlatformEnv } from '../env';
import { browserStore, type KeyValueStore } from '../kv';
import { getSupabaseClient } from '../supabaseClient';
import { defaultRandomDigits } from '../util';
import { createDevAuth } from './devAuth';
import { defaultBaseUrl, type AuthDeps } from './shared';
import { createSupabaseAuth } from './supabaseAuth';
import type { AuthAdapter } from './types';

export interface CreateAuthOptions {
  env?: PlatformEnv;
  store?: KeyValueStore;
  now?: () => number;
  randomDigits?: (n: number) => string;
  log?: (msg: string) => void;
  /** Page URL without a hash, used to build magic links / the Supabase `emailRedirectTo`. Defaults to the current page. */
  baseUrl?: string;
}

export function createAuth(opts: CreateAuthOptions = {}): AuthAdapter {
  const env = opts.env ?? readEnv();
  const deps: AuthDeps = {
    store: opts.store ?? browserStore(),
    now: opts.now ?? (() => Date.now()),
    randomDigits: opts.randomDigits ?? defaultRandomDigits,
    log: opts.log ?? ((msg) => console.log(msg)),
    baseUrl: () => opts.baseUrl ?? defaultBaseUrl(),
  };
  if (env.authMode === 'supabase') return createSupabaseAuth({ ...deps, getClient: () => getSupabaseClient(env) });
  return createDevAuth(deps);
}

export { AuthError } from './types';
export type { AuthAdapter, AuthErrorCode, AuthUser, CodeRequestResult } from './types';
