// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Small dependency-free helpers shared by the platform layer: type narrowing for untrusted JSON,
 * a non-cryptographic string hash, id / digit generators and a few formatting utilities. Nothing
 * here touches a browser global at module load; `crypto` is looked up lazily at call time so the
 * module is safe to import in Node tests and during server-side rendering.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (isRecord(err) && typeof err.message === 'string') return err.message;
  return 'Unknown error';
}

/** JSON.parse that yields `undefined` instead of throwing. Callers must narrow the result. */
export function safeJsonParse(text: string | null | undefined): unknown {
  if (typeof text !== 'string') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * 64-bit non-cryptographic string hash (cyrb53 family), returned as 16 hex characters.
 * NOT a security primitive: it only keeps plaintext dev sign-in codes out of storage and derives
 * stable dev user ids. Real credentials are handled by Supabase Auth, never by this function.
 */
export function weakHash(input: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, '0');
  return hex(h2) + hex(h1);
}

function webCrypto(): Crypto | undefined {
  return (globalThis as { crypto?: Crypto }).crypto;
}

/** Random id for saves, devices and leaderboard rows. Uses `crypto.randomUUID` when present. */
export function defaultNewId(): string {
  const c = webCrypto();
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const part = (): string => Math.floor(Math.random() * 0x1_0000_0000).toString(16).padStart(8, '0');
  return `${Date.now().toString(16)}-${part()}-${part()}`;
}

/** `n` uniformly random decimal digits. Uses `crypto.getRandomValues` with rejection sampling when present. */
export function defaultRandomDigits(n: number): string {
  const c = webCrypto();
  let out = '';
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint8Array(Math.max(16, n * 2));
    while (out.length < n) {
      c.getRandomValues(buf);
      for (const byte of buf) {
        if (byte < 250 && out.length < n) out += String(byte % 10); // 250 = largest multiple of 10 that fits a byte
      }
    }
    return out;
  }
  while (out.length < n) out += String(Math.floor(Math.random() * 10));
  return out;
}

export function isoFromMs(ms: number): string {
  return new Date(ms).toISOString();
}

/** Size in bytes of `text` once encoded as UTF-8. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4; // surrogate pair = one 4-byte code point
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** Guest identities are local-only; their ids always carry this prefix. */
export const GUEST_PREFIX = 'guest-';

export function isGuestId(userId: string): boolean {
  return userId.startsWith(GUEST_PREFIX);
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims and lower-cases an address; returns null when it does not look like `local@domain.tld`. */
export function normalizeEmailAddress(email: string): string | null {
  const addr = email.trim().toLowerCase();
  if (addr.length === 0 || addr.length > 254 || !EMAIL_SHAPE.test(addr)) return null;
  return addr;
}
