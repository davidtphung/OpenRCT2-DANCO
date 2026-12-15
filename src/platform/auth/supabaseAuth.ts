// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Supabase Auth adapter: a thin mapping from `AuthAdapter` onto supabase-js v2 (`signInWithOtp`,
 * `verifyOtp`, `setSession`, `getSession`, `onAuthStateChange`, `signOut`). Supabase owns code
 * generation, hashing, expiry, attempt limits, rate limits and email delivery; nothing of that is
 * re-implemented here. Guests are a purely local identity and never touch Supabase. The client is
 * injected as a factory so the mapping can be unit-tested against a fake. IMPORTANT: this adapter
 * is written to the documented v2 API and type-checked against the installed SDK, but it has NOT
 * been run against a live Supabase project (see docs/AUTH_AND_SAVES.md, "What is untested").
 */
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { SupabaseClientFactory } from '../supabaseClient';
import { errorMessage, isRecord, isoFromMs } from '../util';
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

/**
 * Supabase does not tell the client when an emailed code expires. This matches the 600 s "Email OTP
 * Expiration" the docs tell you to configure; Supabase's own default is 3600 s.
 */
export const SUPABASE_OTP_TTL_ESTIMATE_MS = 10 * 60 * 1000;

const LINK_QUERY_PARAMS = ['token_hash', 'type', 'error', 'error_code', 'error_description'] as const;

function toAuthUser(user: User): AuthUser {
  return { id: user.id, email: user.email ?? '', createdAt: user.created_at, isGuest: false };
}

function isOfflineError(err: unknown): boolean {
  const info = isRecord(err) ? err : {};
  if (info.name === 'AuthRetryableFetchError' || info.status === 0) return true;
  return /failed to fetch|networkerror|network request failed|load failed|dynamically imported module/i.test(errorMessage(err));
}

/** Translates a supabase-js auth error (or anything thrown on the way) into a stable `AuthError`. */
export function mapSupabaseAuthError(err: unknown, phase: 'request' | 'verify'): AuthError {
  if (err instanceof AuthError) return err;
  const info = isRecord(err) ? err : {};
  const code = typeof info.code === 'string' ? info.code : '';
  if (isOfflineError(err)) return new AuthError('network');
  if (info.status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return new AuthError('rate-limited');
  }
  // Supabase answers "otp_expired" for a wrong code as well as an expired one; it cannot tell them apart.
  if (code === 'otp_expired') return new AuthError('invalid-code', 'That code is wrong or has expired. Request a new one if it keeps failing.');
  if (phase === 'request' && (code === 'email_address_invalid' || code === 'validation_failed')) return new AuthError('invalid-email');
  if (phase === 'verify' && code === 'validation_failed') return new AuthError('invalid-code');
  return new AuthError('unknown', errorMessage(err));
}

function emailLinkType(raw: string | null): 'email' | 'magiclink' | 'signup' {
  return raw === 'magiclink' || raw === 'signup' ? raw : 'email';
}

export function createSupabaseAuth(deps: AuthDeps & { getClient: SupabaseClientFactory }): AuthAdapter {
  const { store, now, randomDigits, log, baseUrl, getClient } = deps;
  const emitter = createAuthEmitter(log);
  let subscribed = false;

  const guestSession = (): AuthUser | null => {
    const user = readStoredUser(store, AUTH_KEYS.session);
    return user && user.isGuest ? user : null;
  };

  /** Caches the last known account so a signed-in player can still open local saves while offline. */
  const remember = (user: AuthUser | null): void => {
    if (user) store.setItem(AUTH_KEYS.lastUser, JSON.stringify(user));
    else store.removeItem(AUTH_KEYS.lastUser);
  };

  function adopt(user: AuthUser): AuthUser {
    store.removeItem(AUTH_KEYS.session); // an email sign-in replaces any guest session
    remember(user);
    emitter.emit(user);
    return user;
  }

  async function client(): Promise<SupabaseClient> {
    const c = await getClient();
    if (!subscribed) {
      subscribed = true;
      // Kept synchronous and free of Supabase calls, as the SDK requires of this callback.
      c.auth.onAuthStateChange((event, session) => {
        if (event === 'INITIAL_SESSION') return; // a restored session is reported by currentUser(), not as a change
        if (session?.user) adopt(toAuthUser(session.user));
        else if (event === 'SIGNED_OUT') {
          remember(null);
          emitter.emit(guestSession());
        }
      });
    }
    return c;
  }

  return {
    mode: 'supabase',

    async requestCode(email: string): Promise<CodeRequestResult> {
      const addr = requireEmail(email);
      try {
        const c = await client();
        const { error } = await c.auth.signInWithOtp({
          email: addr,
          options: { emailRedirectTo: baseUrl(), shouldCreateUser: true },
        });
        if (error) throw error;
      } catch (err) {
        throw mapSupabaseAuthError(err, 'request');
      }
      return { delivered: 'email', expiresAt: isoFromMs(now() + SUPABASE_OTP_TTL_ESTIMATE_MS) };
    },

    async verifyCode(email: string, code: string): Promise<AuthUser> {
      const addr = requireEmail(email);
      const digits = code.replace(/\s+/g, '');
      // Supabase allows OTP lengths of 6-10 digits; the project is expected to use 6.
      if (!/^\d{6,10}$/.test(digits)) throw new AuthError('invalid-code', 'Enter the 6-digit code.');
      try {
        const c = await client();
        const { data, error } = await c.auth.verifyOtp({ email: addr, token: digits, type: 'email' });
        if (error) throw error;
        if (!data.user || !data.session) throw new AuthError('unknown', 'Sign-in did not return a session.');
        return adopt(toAuthUser(data.user));
      } catch (err) {
        throw mapSupabaseAuthError(err, 'verify');
      }
    },

    async completeMagicLink(url: string): Promise<AuthUser | null> {
      const parts = linkParts(url);
      if (!parts) return null;
      const pick = (name: string): string | null => parts.hash.get(name) ?? parts.query.get(name);
      // Implicit flow: Supabase redirects back with the session tokens in the URL fragment.
      const accessToken = parts.hash.get('access_token');
      const refreshToken = parts.hash.get('refresh_token');
      // Custom email template: a link straight to the app carrying {{ .TokenHash }}.
      const tokenHash = pick('token_hash');
      const linkError = pick('error_code') !== null || pick('error_description') !== null ? pick('error_description') ?? pick('error_code') : null;
      const hasTokens = accessToken !== null && refreshToken !== null;
      if (!hasTokens && tokenHash === null && linkError === null) return null;

      let user: AuthUser | null = null;
      try {
        if (linkError !== null) throw new Error(linkError);
        const c = await client();
        const { data, error } = hasTokens
          ? await c.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
          : await c.auth.verifyOtp({ token_hash: tokenHash ?? '', type: emailLinkType(pick('type')) });
        if (error) throw error;
        if (!data.user) throw new Error('The link did not return a user.');
        user = adopt(toAuthUser(data.user));
      } catch (err) {
        log(`[AUTH] Magic link rejected: ${errorMessage(err)}`);
      }
      scrubAddressBar(url, LINK_QUERY_PARAMS);
      return user;
    },

    async signInAsGuest(): Promise<AuthUser> {
      const guest = ensureGuest(store, now, randomDigits);
      store.setItem(AUTH_KEYS.session, JSON.stringify(guest));
      remember(null);
      try {
        const c = await client();
        const { data } = await c.auth.getSession();
        if (data.session) await c.auth.signOut({ scope: 'local' });
      } catch (err) {
        // Guest play must work offline; a Supabase hiccup here is not the player's problem.
        log(`[AUTH] Could not clear the Supabase session while switching to guest: ${errorMessage(err)}`);
      }
      emitter.emit(guest);
      return guest;
    },

    async currentUser(): Promise<AuthUser | null> {
      let user: AuthUser | null = null;
      try {
        const c = await client();
        const { data, error } = await c.auth.getSession();
        if (data.session?.user) {
          user = toAuthUser(data.session.user);
          store.removeItem(AUTH_KEYS.session);
          remember(user);
        } else if (error && isOfflineError(error)) {
          // The token could not be refreshed because the network is down: the session is still valid.
          user = readStoredUser(store, AUTH_KEYS.lastUser);
        } else {
          remember(null);
        }
      } catch (err) {
        log(`[AUTH] Could not restore the Supabase session: ${errorMessage(err)}`);
        user = isOfflineError(err) ? readStoredUser(store, AUTH_KEYS.lastUser) : null;
      }
      user ??= guestSession();
      emitter.prime(user);
      return user;
    },

    async signOut(): Promise<void> {
      store.removeItem(AUTH_KEYS.session);
      remember(null);
      try {
        const c = await client();
        // 'local' ends the session on this device only and, unlike the default 'global', works offline.
        const { error } = await c.auth.signOut({ scope: 'local' });
        if (error) log(`[AUTH] Supabase sign-out reported: ${error.message}`);
      } catch (err) {
        log(`[AUTH] Supabase sign-out failed: ${errorMessage(err)}`);
      }
      emitter.emit(null);
    },

    onAuthChange(cb) {
      const off = emitter.subscribe(cb);
      // Make sure the SDK subscription exists so token expiry and other tabs are reported too.
      client().catch((err: unknown) => log(`[AUTH] Could not start the Supabase auth listener: ${errorMessage(err)}`));
      return off;
    },
  };
}
