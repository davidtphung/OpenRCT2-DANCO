// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Public types for passwordless email sign-in. The UI talks only to `AuthAdapter`; whether the
 * adapter behind it is the local dev simulation or Supabase Auth is decided once by `createAuth()`
 * from the environment. Errors a user can act on are always an `AuthError` with a stable `code`
 * the UI can switch on.
 */

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
  isGuest: boolean;
}

export interface CodeRequestResult {
  delivered: 'email' | 'dev-console';
  /** Dev mode only: the 6-digit code, so the UI can render a "dev mailbox". */
  devCode?: string;
  /** Dev mode only: the magic link that `completeMagicLink()` accepts. */
  devLink?: string;
  /** ISO timestamp. Exact in dev mode; in Supabase mode an estimate (see docs/AUTH_AND_SAVES.md). */
  expiresAt: string;
}

export type AuthErrorCode =
  | 'invalid-email'
  | 'invalid-code'
  | 'expired'
  | 'too-many-attempts'
  | 'rate-limited'
  | 'network'
  | 'unknown';

const DEFAULT_MESSAGES: Record<AuthErrorCode, string> = {
  'invalid-email': 'That does not look like a valid email address.',
  'invalid-code': 'That code is not correct.',
  expired: 'That code has expired. Request a new one.',
  'too-many-attempts': 'Too many wrong attempts. Request a new code.',
  'rate-limited': 'Please wait a moment before requesting another code.',
  network: 'Could not reach the sign-in service. Check your connection and try again.',
  unknown: 'Sign-in failed. Please try again.',
};

export class AuthError extends Error {
  code: AuthErrorCode;

  constructor(code: AuthErrorCode, message?: string) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = 'AuthError';
    this.code = code;
  }
}

export interface AuthAdapter {
  readonly mode: 'dev' | 'supabase';
  /** Sends (or, in dev mode, logs) a 6-digit code and a magic link for `email`. */
  requestCode(email: string): Promise<CodeRequestResult>;
  verifyCode(email: string, code: string): Promise<AuthUser>;
  /**
   * Call once on page load with location.href; signs in if the URL carries a valid magic-link
   * token, else resolves null. Never rejects: a bad or expired link is logged and resolves null.
   * When `url` is the page's current address the sign-in parameters are removed from the address
   * bar (history.replaceState) so a reload cannot replay them.
   */
  completeMagicLink(url: string): Promise<AuthUser | null>;
  /** Local-only identity whose id starts with 'guest-'. Guests never sync and never get email. */
  signInAsGuest(): Promise<AuthUser>;
  /** Restores a persisted session, or resolves null when nobody is signed in. */
  currentUser(): Promise<AuthUser | null>;
  signOut(): Promise<void>;
  /** Fires when the signed-in user changes (not on subscribe). Returns an unsubscribe function. */
  onAuthChange(cb: (user: AuthUser | null) => void): () => void;
}
