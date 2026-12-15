// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Pieces both auth adapters share: storage keys, the change emitter behind `onAuthChange`, the
 * local guest identity, magic-link URL parsing and the address-bar clean-up that follows a consumed
 * link. Browser globals (`location`, `history`) are only read inside functions, and every such
 * function accepts an injected substitute so it can be unit-tested in Node.
 */
import type { KeyValueStore } from '../kv';
import { GUEST_PREFIX, errorMessage, isGuestId, isRecord, isoFromMs, normalizeEmailAddress, safeJsonParse } from '../util';
import { AuthError, type AuthUser } from './types';

export const AUTH_KEYS = {
  /** Dev mode: the signed-in user (guest or email). Supabase mode: only ever a guest session. */
  session: 'plt.auth.session',
  /** The device's guest identity; kept across sign-outs so guest saves stay reachable. */
  guest: 'plt.auth.guest',
  /** Supabase mode: last known user, used to keep playing when the network is down at start-up. */
  lastUser: 'plt.auth.lastUser',
  devAccount: (email: string): string => `plt.auth.dev/${email}`,
} as const;

export function requireEmail(email: string): string {
  const addr = normalizeEmailAddress(email);
  if (addr === null) throw new AuthError('invalid-email');
  return addr;
}

export function parseAuthUser(value: unknown): AuthUser | null {
  if (!isRecord(value)) return null;
  const { id, email, createdAt, isGuest } = value;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof email !== 'string' || typeof createdAt !== 'string' || typeof isGuest !== 'boolean') return null;
  return { id, email, createdAt, isGuest };
}

export function readStoredUser(store: KeyValueStore, key: string): AuthUser | null {
  return parseAuthUser(safeJsonParse(store.getItem(key)));
}

export function ensureGuest(store: KeyValueStore, now: () => number, randomDigits: (n: number) => string): AuthUser {
  const existing = readStoredUser(store, AUTH_KEYS.guest);
  if (existing && existing.isGuest && isGuestId(existing.id)) return existing;
  const guest: AuthUser = { id: `${GUEST_PREFIX}${randomDigits(12)}`, email: '', createdAt: isoFromMs(now()), isGuest: true };
  store.setItem(AUTH_KEYS.guest, JSON.stringify(guest));
  return guest;
}

export interface AuthEmitter {
  /** Notifies listeners, but only when the user id differs from the last one seen. */
  emit(user: AuthUser | null): void;
  /** Records the current user without notifying (session restore is not a "change"). */
  prime(user: AuthUser | null): void;
  subscribe(cb: (user: AuthUser | null) => void): () => void;
}

export function createAuthEmitter(log: (msg: string) => void): AuthEmitter {
  const listeners = new Set<(user: AuthUser | null) => void>();
  let last: string | null | undefined; // undefined = nothing observed yet
  return {
    prime(user) {
      last = user ? user.id : null;
    },
    emit(user) {
      const key = user ? user.id : null;
      if (key === last) return;
      last = key;
      for (const cb of [...listeners]) {
        try {
          cb(user);
        } catch (err) {
          // A broken UI listener must not make a successful sign-in look like a failure.
          log(`[AUTH] onAuthChange listener threw: ${errorMessage(err)}`);
        }
      }
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}

export interface LinkParts {
  /** Hash route without the leading '#', e.g. '/auth/verify'. Empty when the hash is only parameters. */
  hashPath: string;
  hash: URLSearchParams;
  query: URLSearchParams;
}

/** Splits a URL into query parameters and hash-router style `#/path?params` (or bare `#params`). */
export function linkParts(url: string): LinkParts | null {
  let parsed: URL;
  try {
    parsed = new URL(url, 'http://localhost');
  } catch {
    return null;
  }
  const hash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  const q = hash.indexOf('?');
  if (q >= 0) return { hashPath: hash.slice(0, q), hash: new URLSearchParams(hash.slice(q + 1)), query: parsed.searchParams };
  if (hash.includes('=')) return { hashPath: '', hash: new URLSearchParams(hash.replace(/^\//, '')), query: parsed.searchParams };
  return { hashPath: hash, hash: new URLSearchParams(), query: parsed.searchParams };
}

export interface AddressBar {
  location: { href: string };
  history: { state: unknown; replaceState(data: unknown, unused: string, url?: string): void };
}

function browserAddressBar(): AddressBar | null {
  const g = globalThis as { location?: Location; history?: History };
  if (!g.location || !g.history || typeof g.history.replaceState !== 'function') return null;
  return { location: g.location, history: g.history };
}

/**
 * Removes sign-in parameters from the visible URL after a magic link was handled, so that a reload
 * or a shared screenshot cannot replay them. Only acts when `url` is the page's current address;
 * a no-op outside a browser.
 */
export function scrubAddressBar(url: string, queryNames: readonly string[], bar: AddressBar | null = browserAddressBar()): void {
  if (!bar || bar.location.href !== url) return;
  try {
    const parsed = new URL(url);
    for (const name of queryNames) parsed.searchParams.delete(name);
    parsed.hash = '';
    bar.history.replaceState(bar.history.state, '', parsed.toString());
  } catch {
    // Cosmetic only: never let URL clean-up break a sign-in.
  }
}

export function defaultBaseUrl(): string {
  const loc = (globalThis as { location?: Location }).location;
  if (loc && typeof loc.origin === 'string' && loc.origin.startsWith('http')) return `${loc.origin}${loc.pathname}`;
  return 'http://localhost:5173/';
}

export interface AuthDeps {
  store: KeyValueStore;
  now: () => number;
  randomDigits: (n: number) => string;
  log: (msg: string) => void;
  baseUrl: () => string;
}
