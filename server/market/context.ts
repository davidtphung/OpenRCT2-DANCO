// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Builds the provider list, cache and fallback chain ONCE per environment and reuses them across
// requests, so the in-memory cache survives between requests of a warm process. Keys are read
// from env vars here and nowhere else; they are handed only to the provider that needs them.

import type { SeedData } from '../../src/market/seeded.js';
import type { MarketDataProvider } from '../../src/market/types.js';
import { TtlCache } from './cache.js';
import { MarketChain } from './chain.js';
import { DEFAULT_TIMEOUT_MS } from './http.js';
import type { ProviderDeps } from './providers/base.js';
import { CaisoProvider } from './providers/caiso.js';
import { EIA_API, EIAProvider } from './providers/eia.js';
import { ERCOT_API, ErcotProvider } from './providers/ercot.js';
import { FRED_API, FredProvider } from './providers/fred.js';
import { VastProvider } from './providers/vast.js';
import { ErcotPublicProvider } from './providers/ercotPublic.js';
import { PJM_API, PjmProvider } from './providers/pjm.js';
import { SeededProvider } from './providers/seeded.js';
import { loadSeedData } from './seedData.js';

export type Env = Record<string, string | undefined>;

export interface MarketDeps {
  fetch?: typeof fetch;
  now?: () => number;
  /** Test hooks: not part of the public handler signature. */
  timeoutMs?: number;
  seed?: () => SeedData;
}

/** The env var names this layer reads. */
export const ENV_NAMES = [
  EIA_API.keyEnv,
  FRED_API.keyEnv,
  PJM_API.keyEnv,
  ERCOT_API.subscriptionKeyEnv,
  ERCOT_API.usernameEnv,
  ERCOT_API.passwordEnv,
] as const;

export type ProviderStatus = 'configured' | 'missing-key' | 'no-key-needed';

export interface MarketContext {
  chain: MarketChain;
  seeded: SeededProvider;
  cache: TtlCache;
  seed: () => SeedData;
  now: () => number;
  /** For /health: whether each provider has its key(s). Never the keys themselves. */
  status: Record<'eia' | 'fred' | 'ercot' | 'pjm' | 'caiso' | 'vast', ProviderStatus>;
  /** Last line of defence: blanks any configured secret that somehow reached a response body. */
  redact: (text: string) => string;
}

interface Built {
  context: MarketContext;
  /** Values the context was built from: a change (edited env, different test deps) rebuilds it. */
  fingerprint: (string | undefined)[];
  deps: MarketDeps;
}

const built = new WeakMap<Env, Built>();

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function build(env: Env, deps: MarketDeps): MarketContext {
  const now = deps.now ?? Date.now;
  const seed = deps.seed ?? loadSeedData;
  const providerDeps: ProviderDeps = {
    // Looked up per call so a fetch replaced after start-up (instrumentation, tests) is honoured.
    fetch: deps.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    now,
    timeoutMs: deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    seed,
  };
  const eiaKey = read(env, EIA_API.keyEnv);
  const fredKey = read(env, FRED_API.keyEnv);
  const pjmKey = read(env, PJM_API.keyEnv);
  const ercot = {
    subscriptionKey: read(env, ERCOT_API.subscriptionKeyEnv),
    username: read(env, ERCOT_API.usernameEnv),
    password: read(env, ERCOT_API.passwordEnv),
  };

  // Priority order. Each provider declines what it does not serve, so in practice: EIA answers
  // retail, grid mix and its commodities; FRED its commodities; one ISO the wholesale price.
  const live: MarketDataProvider[] = [
    new EIAProvider(providerDeps, eiaKey),
    new FredProvider(providerDeps, fredKey),
    new CaisoProvider(providerDeps),
    new VastProvider(providerDeps),
    new ErcotProvider(providerDeps, ercot),
    // Keyless fallback for Texas when the ERCOT Public API keys are not set.
    new ErcotPublicProvider(providerDeps),
    new PjmProvider(providerDeps, pjmKey),
  ];
  const seeded = new SeededProvider(seed);
  const cache = new TtlCache(now);
  const chain = new MarketChain({ live, seeded, cache, now, timeoutMs: providerDeps.timeoutMs });

  // The ERCOT user name is an e-mail address: not a key, but it has no business in a response either.
  const secrets = [eiaKey, fredKey, pjmKey, ercot.subscriptionKey, ercot.username, ercot.password]
    .filter((s): s is string => typeof s === 'string' && s.length >= 6)
    .sort((a, b) => b.length - a.length);
  const status = (ok: boolean): ProviderStatus => (ok ? 'configured' : 'missing-key');

  return {
    chain,
    seeded,
    cache,
    seed,
    now,
    status: {
      eia: status(Boolean(eiaKey)),
      fred: status(Boolean(fredKey)),
      ercot: status(Boolean(ercot.subscriptionKey && ercot.username && ercot.password)),
      pjm: status(Boolean(pjmKey)),
      caiso: 'no-key-needed',
      vast: 'no-key-needed',
    },
    redact: (text) => secrets.reduce((out, secret) => out.split(secret).join('[redacted]'), text),
  };
}

/** The context for this env object, built on first use and whenever the keys or deps change. */
export function getContext(env: Env, deps: MarketDeps = {}): MarketContext {
  const fingerprint = ENV_NAMES.map((name) => read(env, name));
  const existing = built.get(env);
  if (
    existing &&
    existing.deps.fetch === deps.fetch &&
    existing.deps.now === deps.now &&
    existing.deps.timeoutMs === deps.timeoutMs &&
    existing.deps.seed === deps.seed &&
    existing.fingerprint.every((value, i) => value === fingerprint[i])
  ) {
    return existing.context;
  }
  const context = build(env, deps);
  built.set(env, { context, fingerprint, deps: { ...deps } });
  return context;
}
