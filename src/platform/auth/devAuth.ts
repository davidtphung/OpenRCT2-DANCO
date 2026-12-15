// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * DEV MODE auth adapter, used whenever the Supabase variables are missing. It simulates the whole
 * passwordless flow inside a KeyValueStore: no email is sent; the 6-digit code and the magic link
 * are logged with a `[DEV AUTH]` prefix and returned to the caller so the UI can show a "dev
 * mailbox". Only a hash of the pending code/token is stored. The hash is a simple NON-CRYPTOGRAPHIC
 * one (see `weakHash`): a 6-digit code has a million possibilities, so no hash could protect it from
 * someone who can already read this browser's storage. This adapter is a local convenience, not a
 * security boundary; real sign-in security comes from Supabase Auth in production.
 */
import { errorMessage, isRecord, isoFromMs, safeJsonParse, weakHash } from '../util';
import {
  AUTH_KEYS,
  createAuthEmitter,
  ensureGuest,
  linkParts,
  readStoredUser,
  requireEmail,
  scrubAddressBar,
  type AuthDeps,
} from './shared';
import { AuthError, type AuthAdapter, type AuthUser, type CodeRequestResult } from './types';

export const DEV_CODE_TTL_MS = 10 * 60 * 1000;
export const DEV_MAX_WRONG_ATTEMPTS = 5;
export const DEV_REQUEST_INTERVAL_MS = 20 * 1000;
const CODE_DIGITS = 6;
const TOKEN_DIGITS = 32;
const VERIFY_ROUTE = '/auth/verify';

interface PendingCode {
  codeHash: string;
  tokenHash: string;
  expiresAt: number;
  attempts: number;
}

/** One record per email address: its pending code (if any), rate-limit clock and first sign-in time. */
interface DevAccount {
  createdAt: string | null;
  lastRequestAt: number | null;
  pending: PendingCode | null;
}

function parsePending(value: unknown): PendingCode | null {
  if (!isRecord(value)) return null;
  const { codeHash, tokenHash, expiresAt, attempts } = value;
  if (typeof codeHash !== 'string' || typeof tokenHash !== 'string') return null;
  if (typeof expiresAt !== 'number' || typeof attempts !== 'number') return null;
  return { codeHash, tokenHash, expiresAt, attempts };
}

function parseAccount(value: unknown): DevAccount {
  if (!isRecord(value)) return { createdAt: null, lastRequestAt: null, pending: null };
  return {
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : null,
    lastRequestAt: typeof value.lastRequestAt === 'number' ? value.lastRequestAt : null,
    pending: parsePending(value.pending),
  };
}

export function createDevAuth(deps: AuthDeps): AuthAdapter {
  const { store, now, randomDigits, log, baseUrl } = deps;
  const emitter = createAuthEmitter(log);

  const readAccount = (addr: string): DevAccount => parseAccount(safeJsonParse(store.getItem(AUTH_KEYS.devAccount(addr))));
  const writeAccount = (addr: string, account: DevAccount): void => {
    store.setItem(AUTH_KEYS.devAccount(addr), JSON.stringify(account));
  };
  const hashFor = (addr: string, secret: string): string => weakHash(`${addr}:${secret}`);

  function startSession(user: AuthUser): AuthUser {
    store.setItem(AUTH_KEYS.session, JSON.stringify(user));
    emitter.emit(user);
    return user;
  }

  /** Validates the pending challenge for `addr`; on success consumes it (one-time use) and signs in. */
  function redeem(addr: string, matches: (pending: PendingCode) => boolean, countFailure: boolean): AuthUser {
    const account = readAccount(addr);
    const pending = account.pending;
    if (!pending) throw new AuthError('invalid-code', 'No sign-in code is pending for this email. Request a new one.');
    if (now() >= pending.expiresAt) {
      writeAccount(addr, { ...account, pending: null });
      throw new AuthError('expired');
    }
    if (pending.attempts >= DEV_MAX_WRONG_ATTEMPTS) throw new AuthError('too-many-attempts');
    if (!matches(pending)) {
      if (countFailure) writeAccount(addr, { ...account, pending: { ...pending, attempts: pending.attempts + 1 } });
      throw new AuthError('invalid-code');
    }
    const createdAt = account.createdAt ?? isoFromMs(now());
    writeAccount(addr, { ...account, createdAt, pending: null });
    // The id is derived from the address, so the same email is the same user on every device.
    return startSession({ id: `dev-${weakHash(addr)}`, email: addr, createdAt, isGuest: false });
  }

  return {
    mode: 'dev',

    async requestCode(email: string): Promise<CodeRequestResult> {
      const addr = requireEmail(email);
      const t = now();
      const account = readAccount(addr);
      if (account.lastRequestAt !== null) {
        const elapsed = t - account.lastRequestAt;
        if (elapsed >= 0 && elapsed < DEV_REQUEST_INTERVAL_MS) {
          const wait = Math.ceil((DEV_REQUEST_INTERVAL_MS - elapsed) / 1000);
          throw new AuthError('rate-limited', `Please wait ${wait}s before requesting another code.`);
        }
      }
      const code = randomDigits(CODE_DIGITS);
      const token = randomDigits(TOKEN_DIGITS);
      const expiresAt = t + DEV_CODE_TTL_MS;
      // Overwriting `pending` is what invalidates any earlier code and link for this address.
      writeAccount(addr, {
        ...account,
        lastRequestAt: t,
        pending: { codeHash: hashFor(addr, code), tokenHash: hashFor(addr, token), expiresAt, attempts: 0 },
      });
      const devLink = `${baseUrl()}#${VERIFY_ROUTE}?email=${encodeURIComponent(addr)}&token=${encodeURIComponent(token)}`;
      log(`[DEV AUTH] No email was sent. Sign-in code for ${addr}: ${code} (valid until ${isoFromMs(expiresAt)})`);
      log(`[DEV AUTH] Magic link for ${addr}: ${devLink}`);
      return { delivered: 'dev-console', devCode: code, devLink, expiresAt: isoFromMs(expiresAt) };
    },

    async verifyCode(email: string, code: string): Promise<AuthUser> {
      const addr = requireEmail(email);
      const digits = code.replace(/\s+/g, '');
      // A malformed entry can never match, so it is rejected without spending one of the attempts.
      if (!new RegExp(`^\\d{${CODE_DIGITS}}$`).test(digits)) throw new AuthError('invalid-code', 'Enter the 6-digit code.');
      return redeem(addr, (pending) => pending.codeHash === hashFor(addr, digits), true);
    },

    async completeMagicLink(url: string): Promise<AuthUser | null> {
      const parts = linkParts(url);
      if (!parts || parts.hashPath !== VERIFY_ROUTE) return null;
      const email = parts.hash.get('email');
      const token = parts.hash.get('token');
      if (email === null || token === null) return null;
      let user: AuthUser | null = null;
      try {
        const addr = requireEmail(email);
        // The token is 32 random digits, so guessing is not a concern and misses are not counted.
        user = redeem(addr, (pending) => pending.tokenHash === hashFor(addr, token), false);
      } catch (err) {
        log(`[DEV AUTH] Magic link rejected: ${errorMessage(err)}`);
      }
      scrubAddressBar(url, []);
      return user;
    },

    async signInAsGuest(): Promise<AuthUser> {
      return startSession(ensureGuest(store, now, randomDigits));
    },

    async currentUser(): Promise<AuthUser | null> {
      const user = readStoredUser(store, AUTH_KEYS.session);
      emitter.prime(user);
      return user;
    },

    async signOut(): Promise<void> {
      store.removeItem(AUTH_KEYS.session);
      emitter.emit(null);
    },

    onAuthChange(cb) {
      return emitter.subscribe(cb);
    },
  };
}
