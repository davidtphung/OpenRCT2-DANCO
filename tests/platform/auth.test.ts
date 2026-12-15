// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * DEV MODE passwordless auth: the full request -> verify flow, every failure branch (wrong code,
 * expiry, attempt limit, rate limit, superseded code), magic links, identity stability, session
 * persistence and guests. Clock, randomness, storage and logging are all injected.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthError, createAuth, memoryStore, readEnv, type AuthAdapter, type AuthUser, type KeyValueStore } from '../../src/platform';
import { scrubAddressBar, type AddressBar } from '../../src/platform/auth/shared';
import { DEV_ENV, fakeClock, sequenceDigits, type FakeClock } from './helpers';

const BASE_URL = 'https://play.example.test/';
const EMAIL = 'player@example.com';
const SECOND = 1000;
const MINUTE = 60 * SECOND;

interface Harness {
  auth: AuthAdapter;
  store: KeyValueStore;
  clock: FakeClock;
  logs: string[];
}

function setup(store: KeyValueStore = memoryStore(), clock: FakeClock = fakeClock()): Harness {
  const logs: string[] = [];
  const auth = createAuth({
    env: DEV_ENV,
    store,
    now: clock.now,
    randomDigits: sequenceDigits(),
    log: (msg) => logs.push(msg),
    baseUrl: BASE_URL,
  });
  return { auth, store, clock, logs };
}

async function codeOf(rejection: Promise<unknown>): Promise<string> {
  const err = await rejection.then(
    () => {
      throw new Error('expected the call to reject');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AuthError);
  return (err as AuthError).code;
}

/** A wrong but well-formed code. */
function wrong(code: string): string {
  return code === '000000' ? '111111' : '000000';
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createAuth in dev mode', () => {
  it('selects the dev adapter when Supabase variables are missing', () => {
    expect(readEnv({}).authMode).toBe('dev');
    expect(createAuth({ env: readEnv({}), store: memoryStore() }).mode).toBe('dev');
  });

  it('request -> verify signs the user in', async () => {
    const { auth, clock, logs } = setup();
    const req = await auth.requestCode(EMAIL);

    expect(req.delivered).toBe('dev-console');
    expect(req.devCode).toMatch(/^\d{6}$/);
    expect(req.devLink?.startsWith(`${BASE_URL}#/auth/verify?email=${encodeURIComponent(EMAIL)}&token=`)).toBe(true);
    expect(req.expiresAt).toBe(new Date(clock.now() + 10 * MINUTE).toISOString());

    const user = await auth.verifyCode(EMAIL, req.devCode ?? '');
    expect(user).toMatchObject({ email: EMAIL, isGuest: false });
    expect(user.id.length).toBeGreaterThan(4);
    expect(user.id.startsWith('guest-')).toBe(false);
    expect(await auth.currentUser()).toEqual(user);

    // Nothing is emailed; the code and link are logged with the documented prefix.
    expect(logs).toHaveLength(2);
    expect(logs.every((line) => line.startsWith('[DEV AUTH]'))).toBe(true);
    expect(logs[0]).toContain(req.devCode);
    expect(logs[1]).toContain(req.devLink);
  });

  it('logs to the console with the [DEV AUTH] prefix by default', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const auth = createAuth({ env: DEV_ENV, store: memoryStore(), baseUrl: BASE_URL });
    const req = await auth.requestCode(EMAIL);
    const lines = spy.mock.calls.map((args) => String(args[0]));
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.every((line) => line.startsWith('[DEV AUTH]'))).toBe(true);
    expect(lines.join('\n')).toContain(req.devCode);
    expect(req.devCode).toMatch(/^\d{6}$/); // the default generator also yields six digits
  });

  it('stores only a hash of the pending code, never the code or token itself', async () => {
    const { auth, store } = setup();
    const req = await auth.requestCode(EMAIL);
    const token = new URLSearchParams((req.devLink ?? '').split('?')[1]).get('token') ?? '';
    expect(token).toMatch(/^\d{32}$/);
    const stored = store.keys().map((k) => store.getItem(k) ?? '').join('\n');
    expect(stored.length).toBeGreaterThan(0);
    expect(stored).not.toContain(req.devCode);
    expect(stored).not.toContain(token);
  });

  it('accepts a code typed with spaces and an email in a different case', async () => {
    const { auth } = setup();
    const req = await auth.requestCode('  Player@Example.COM ');
    const code = req.devCode ?? '';
    const user = await auth.verifyCode('PLAYER@example.com', `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(user.email).toBe(EMAIL);
  });

  it('rejects malformed email addresses', async () => {
    const { auth } = setup();
    for (const bad of ['', 'nope', 'a@b', 'two words@example.com', '@example.com']) {
      expect(await codeOf(auth.requestCode(bad))).toBe('invalid-email');
    }
    expect(await codeOf(auth.verifyCode('nope', '123456'))).toBe('invalid-email');
  });

  it('rejects a wrong code and still accepts the right one afterwards', async () => {
    const { auth } = setup();
    const req = await auth.requestCode(EMAIL);
    const code = req.devCode ?? '';
    expect(await codeOf(auth.verifyCode(EMAIL, wrong(code)))).toBe('invalid-code');
    expect(await auth.currentUser()).toBeNull();
    expect((await auth.verifyCode(EMAIL, code)).email).toBe(EMAIL);
  });

  it('rejects verification when no code was requested', async () => {
    const { auth } = setup();
    expect(await codeOf(auth.verifyCode(EMAIL, '123456'))).toBe('invalid-code');
  });

  it('a code can only be used once', async () => {
    const { auth } = setup();
    const req = await auth.requestCode(EMAIL);
    await auth.verifyCode(EMAIL, req.devCode ?? '');
    expect(await codeOf(auth.verifyCode(EMAIL, req.devCode ?? ''))).toBe('invalid-code');
  });

  it('expires the code after 10 minutes (injected clock)', async () => {
    const { auth, clock } = setup();
    const req = await auth.requestCode(EMAIL);
    clock.advance(10 * MINUTE - 1);
    // Still valid one millisecond before the deadline: a wrong guess is "invalid", not "expired".
    expect(await codeOf(auth.verifyCode(EMAIL, wrong(req.devCode ?? '')))).toBe('invalid-code');
    clock.advance(1);
    expect(await codeOf(auth.verifyCode(EMAIL, req.devCode ?? ''))).toBe('expired');
    expect(await auth.currentUser()).toBeNull();
    // The expired challenge is gone; the same code is now simply unknown.
    expect(await codeOf(auth.verifyCode(EMAIL, req.devCode ?? ''))).toBe('invalid-code');
  });

  it('locks the code after 5 wrong attempts', async () => {
    const { auth } = setup();
    const req = await auth.requestCode(EMAIL);
    const code = req.devCode ?? '';
    for (let i = 0; i < 5; i++) {
      expect(await codeOf(auth.verifyCode(EMAIL, wrong(code)))).toBe('invalid-code');
    }
    // Even the correct code is refused now.
    expect(await codeOf(auth.verifyCode(EMAIL, code))).toBe('too-many-attempts');
    expect(await auth.currentUser()).toBeNull();
  });

  it('does not spend an attempt on input that is not six digits', async () => {
    const { auth } = setup();
    const req = await auth.requestCode(EMAIL);
    for (const junk of ['', '12345', '1234567', 'abcdef', '12 34']) {
      expect(await codeOf(auth.verifyCode(EMAIL, junk))).toBe('invalid-code');
    }
    expect((await auth.verifyCode(EMAIL, req.devCode ?? '')).email).toBe(EMAIL);
  });

  it('a fresh code after the lock works again', async () => {
    const { auth, clock } = setup();
    const first = await auth.requestCode(EMAIL);
    for (let i = 0; i < 5; i++) await codeOf(auth.verifyCode(EMAIL, wrong(first.devCode ?? '')));
    clock.advance(21 * SECOND);
    const second = await auth.requestCode(EMAIL);
    expect((await auth.verifyCode(EMAIL, second.devCode ?? '')).email).toBe(EMAIL);
  });

  it('rate-limits requests to one per 20 seconds per email', async () => {
    const { auth, clock } = setup();
    await auth.requestCode(EMAIL);
    clock.advance(19 * SECOND + 999);
    expect(await codeOf(auth.requestCode(EMAIL))).toBe('rate-limited');
    // The limit is per address.
    expect((await auth.requestCode('someone-else@example.com')).delivered).toBe('dev-console');
    clock.advance(1);
    expect((await auth.requestCode(EMAIL)).delivered).toBe('dev-console');
  });

  it('a rate-limited request leaves the pending code usable', async () => {
    const { auth } = setup();
    const req = await auth.requestCode(EMAIL);
    expect(await codeOf(auth.requestCode(EMAIL))).toBe('rate-limited');
    expect((await auth.verifyCode(EMAIL, req.devCode ?? '')).email).toBe(EMAIL);
  });

  it('a new request invalidates the previous code and link', async () => {
    const { auth, clock } = setup();
    const first = await auth.requestCode(EMAIL);
    clock.advance(21 * SECOND);
    const second = await auth.requestCode(EMAIL);
    expect(second.devCode).not.toBe(first.devCode);

    expect(await codeOf(auth.verifyCode(EMAIL, first.devCode ?? ''))).toBe('invalid-code');
    expect(await auth.completeMagicLink(first.devLink ?? '')).toBeNull();
    expect((await auth.verifyCode(EMAIL, second.devCode ?? '')).email).toBe(EMAIL);
  });

  it('completes sign-in from the magic link, exactly once', async () => {
    const { auth, logs } = setup();
    const req = await auth.requestCode(EMAIL);
    const user = await auth.completeMagicLink(req.devLink ?? '');
    expect(user).toMatchObject({ email: EMAIL, isGuest: false });
    expect(await auth.currentUser()).toEqual(user);

    // The link is one-time and consuming it also consumed the code.
    expect(await auth.completeMagicLink(req.devLink ?? '')).toBeNull();
    expect(await codeOf(auth.verifyCode(EMAIL, req.devCode ?? ''))).toBe('invalid-code');
    expect(logs.some((line) => line.startsWith('[DEV AUTH] Magic link rejected'))).toBe(true);
  });

  it('resolves null (never rejects) for URLs that are not a valid magic link', async () => {
    const { auth, clock } = setup();
    const req = await auth.requestCode(EMAIL);
    const link = req.devLink ?? '';

    expect(await auth.completeMagicLink(BASE_URL)).toBeNull();
    expect(await auth.completeMagicLink(`${BASE_URL}#/play`)).toBeNull();
    expect(await auth.completeMagicLink('not a url at all')).toBeNull();
    expect(await auth.completeMagicLink(`${BASE_URL}#/auth/verify?email=${encodeURIComponent(EMAIL)}`)).toBeNull();
    expect(await auth.completeMagicLink(link.replace(/token=\d/, 'token=x'))).toBeNull();
    expect(await auth.completeMagicLink(link.replace(encodeURIComponent(EMAIL), encodeURIComponent('other@example.com')))).toBeNull();
    expect(await auth.currentUser()).toBeNull();

    // A tampered link does not burn the real one...
    const user = await auth.completeMagicLink(link);
    expect(user?.email).toBe(EMAIL);

    // ...and an expired link is refused.
    await auth.signOut();
    clock.advance(21 * SECOND);
    const later = await auth.requestCode(EMAIL);
    clock.advance(10 * MINUTE);
    expect(await auth.completeMagicLink(later.devLink ?? '')).toBeNull();
    expect(await auth.currentUser()).toBeNull();
  });

  it('maps the same email to the same stable user id, on any device', async () => {
    const a = setup();
    const first = await a.auth.verifyCode(EMAIL, (await a.auth.requestCode(EMAIL)).devCode ?? '');
    await a.auth.signOut();
    a.clock.advance(MINUTE);
    const again = await a.auth.verifyCode(EMAIL, (await a.auth.requestCode(' PLAYER@EXAMPLE.COM')).devCode ?? '');
    expect(again.id).toBe(first.id);
    expect(again.createdAt).toBe(first.createdAt);

    const otherDevice = setup();
    const elsewhere = await otherDevice.auth.verifyCode(EMAIL, (await otherDevice.auth.requestCode(EMAIL)).devCode ?? '');
    expect(elsewhere.id).toBe(first.id);

    const someoneElse = await otherDevice.auth.verifyCode('rival@example.com', (await otherDevice.auth.requestCode('rival@example.com')).devCode ?? '');
    expect(someoneElse.id).not.toBe(first.id);
  });

  it('restores the session from the store in a new adapter instance', async () => {
    const first = setup();
    const user = await first.auth.verifyCode(EMAIL, (await first.auth.requestCode(EMAIL)).devCode ?? '');

    const reloaded = setup(first.store, first.clock);
    expect(await reloaded.auth.currentUser()).toEqual(user);
  });

  it('ignores a corrupted stored session', async () => {
    const { auth, store } = setup();
    store.setItem('plt.auth.session', '{"id": 42, "email": ');
    expect(await auth.currentUser()).toBeNull();
    store.setItem('plt.auth.session', JSON.stringify({ id: 42, email: EMAIL }));
    expect(await auth.currentUser()).toBeNull();
  });

  it('signOut clears the session for this and future instances', async () => {
    const h = setup();
    await h.auth.verifyCode(EMAIL, (await h.auth.requestCode(EMAIL)).devCode ?? '');
    await h.auth.signOut();
    expect(await h.auth.currentUser()).toBeNull();
    expect(await setup(h.store, h.clock).auth.currentUser()).toBeNull();
  });

  it('notifies onAuthChange listeners on sign-in and sign-out until unsubscribed', async () => {
    const { auth, clock } = setup();
    const seen: Array<AuthUser | null> = [];
    const off = auth.onAuthChange((user) => seen.push(user));

    const user = await auth.verifyCode(EMAIL, (await auth.requestCode(EMAIL)).devCode ?? '');
    await auth.signOut();
    await auth.signOut(); // no change, no event
    expect(seen).toEqual([user, null]);

    off();
    clock.advance(MINUTE);
    await auth.verifyCode(EMAIL, (await auth.requestCode(EMAIL)).devCode ?? '');
    expect(seen).toHaveLength(2);
  });

  it('a throwing listener does not break sign-in', async () => {
    const { auth, logs } = setup();
    auth.onAuthChange(() => {
      throw new Error('listener bug');
    });
    const user = await auth.verifyCode(EMAIL, (await auth.requestCode(EMAIL)).devCode ?? '');
    expect(user.email).toBe(EMAIL);
    expect(logs.some((line) => line.includes('listener bug'))).toBe(true);
  });

  it('signs in a guest with a local-only identity that survives sign-out', async () => {
    const h = setup();
    const seen: Array<AuthUser | null> = [];
    h.auth.onAuthChange((user) => seen.push(user));

    const guest = await h.auth.signInAsGuest();
    expect(guest.id.startsWith('guest-')).toBe(true);
    expect(guest).toMatchObject({ isGuest: true, email: '' });
    expect(await h.auth.currentUser()).toEqual(guest);
    expect(await setup(h.store, h.clock).auth.currentUser()).toEqual(guest);
    expect(seen).toEqual([guest]);

    // Same guest after signing out and back in, so guest saves stay reachable.
    await h.auth.signOut();
    expect(await h.auth.currentUser()).toBeNull();
    expect((await h.auth.signInAsGuest()).id).toBe(guest.id);

    // A different device (its own store and randomness) gets its own guest identity.
    const other = createAuth({ env: DEV_ENV, store: memoryStore(), randomDigits: () => '999999999999', log: () => undefined });
    expect((await other.signInAsGuest()).id).toBe('guest-999999999999');
    const realRandom = createAuth({ env: DEV_ENV, store: memoryStore(), log: () => undefined });
    expect((await realRandom.signInAsGuest()).id).toMatch(/^guest-\d{12}$/);
  });

  it('an email sign-in replaces a guest session', async () => {
    const { auth } = setup();
    await auth.signInAsGuest();
    const user = await auth.verifyCode(EMAIL, (await auth.requestCode(EMAIL)).devCode ?? '');
    expect(await auth.currentUser()).toEqual(user);
    expect(user.isGuest).toBe(false);
  });
});

describe('scrubAddressBar', () => {
  function bar(href: string): AddressBar & { replaced: string[] } {
    const replaced: string[] = [];
    return {
      location: { href },
      history: {
        state: { keep: true },
        replaceState(_data, _unused, url) {
          replaced.push(url ?? '');
        },
      },
      replaced,
    };
  }

  it('removes the sign-in hash and listed query parameters from the current address', () => {
    const href = 'https://play.example.test/game?token_hash=abc&type=email&lang=en#/auth/verify?email=a%40b.co&token=123';
    const b = bar(href);
    scrubAddressBar(href, ['token_hash', 'type'], b);
    expect(b.replaced).toEqual(['https://play.example.test/game?lang=en']);
  });

  it('does nothing when the URL is not the page address, or outside a browser', () => {
    const b = bar('https://play.example.test/');
    scrubAddressBar('https://play.example.test/#/auth/verify?email=a%40b.co&token=1', [], b);
    expect(b.replaced).toEqual([]);
    expect(() => scrubAddressBar('https://play.example.test/', [], null)).not.toThrow();
    expect(() => scrubAddressBar('https://play.example.test/#x', [])).not.toThrow(); // Node: no location/history
  });
});
