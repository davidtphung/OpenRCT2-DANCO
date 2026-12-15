// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The Supabase-backed adapters, exercised against the hand-written fake client in helpers.ts.
 * These tests pin down OUR side of the contract: which SDK methods are called with which
 * arguments, how SDK errors map to AuthError codes, which columns are written, and how failures
 * are surfaced. They cannot prove that a live Supabase project answers the way the fake does.
 */
import { describe, expect, it } from 'vitest';
import {
  AuthError,
  createIndexedDbStore,
  createSaveManager,
  createSupabaseCloudStore,
  createSyncEngine,
  memoryStore,
  type AuthAdapter,
  type AuthUser,
  type KeyValueStore,
  type SaveEnvelope,
} from '../../src/platform';
import { createSupabaseAuth, mapSupabaseAuthError } from '../../src/platform/auth/supabaseAuth';
import { SUPABASE_ENV, fakeClock, fakeSupabase, sampleMeta, sampleState, sequenceDigits, sequenceIds, uniqueDbName, type FakeSupabase } from './helpers';

const BASE_URL = 'https://play.example.test/';
const EMAIL = 'player@example.com';

function setupAuth(store: KeyValueStore = memoryStore(), fake: FakeSupabase = fakeSupabase()) {
  const clock = fakeClock();
  const logs: string[] = [];
  const auth: AuthAdapter = createSupabaseAuth({
    store,
    now: clock.now,
    randomDigits: sequenceDigits(),
    log: (m) => logs.push(m),
    baseUrl: () => BASE_URL,
    getClient: () => Promise.resolve(fake.client),
  });
  const expectedUser: AuthUser = { id: fake.nextUser.id, email: EMAIL, createdAt: fake.nextUser.created_at, isGuest: false };
  return { auth, fake, store, clock, logs, expectedUser };
}

async function authCode(rejection: Promise<unknown>): Promise<string> {
  const err = await rejection.then(
    () => {
      throw new Error('expected the call to reject');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AuthError);
  return (err as AuthError).code;
}

describe('Supabase auth adapter (fake client)', () => {
  it('requestCode calls signInWithOtp with the email and the redirect URL', async () => {
    const { auth, fake, clock } = setupAuth();
    expect(auth.mode).toBe('supabase');
    const result = await auth.requestCode('  Player@Example.com ');
    expect(result).toEqual({ delivered: 'email', expiresAt: new Date(clock.now() + 600_000).toISOString() });
    expect(result).not.toHaveProperty('devCode');
    expect(fake.calls).toEqual([{ method: 'signInWithOtp', args: { email: EMAIL, options: { emailRedirectTo: BASE_URL, shouldCreateUser: true } } }]);
  });

  it('verifyCode calls verifyOtp with type "email" and returns the mapped user', async () => {
    const { auth, fake, expectedUser } = setupAuth();
    const seen: Array<AuthUser | null> = [];
    auth.onAuthChange((u) => seen.push(u));
    const user = await auth.verifyCode(EMAIL, ' 123 456 ');
    expect(user).toEqual(expectedUser);
    expect(fake.calls.filter((c) => c.method === 'verifyOtp')).toEqual([{ method: 'verifyOtp', args: { email: EMAIL, token: '123456', type: 'email' } }]);
    expect(await auth.currentUser()).toEqual(expectedUser);
    expect(seen).toEqual([expectedUser]); // SDK event + our own notification are de-duplicated
  });

  it('validates input before calling Supabase', async () => {
    const { auth, fake } = setupAuth();
    expect(await authCode(auth.requestCode('nope'))).toBe('invalid-email');
    expect(await authCode(auth.verifyCode('nope', '123456'))).toBe('invalid-email');
    expect(await authCode(auth.verifyCode(EMAIL, '12'))).toBe('invalid-code');
    expect(await authCode(auth.verifyCode(EMAIL, 'abcdef'))).toBe('invalid-code');
    expect(fake.calls).toEqual([]);
  });

  it('maps Supabase errors to stable AuthError codes', async () => {
    const { auth, fake } = setupAuth();
    fake.errors.verifyOtp = { message: 'Token has expired or is invalid', code: 'otp_expired', status: 403 };
    expect(await authCode(auth.verifyCode(EMAIL, '123456'))).toBe('invalid-code');
    fake.errors.signInWithOtp = { message: 'email rate limit exceeded', code: 'over_email_send_rate_limit', status: 429 };
    expect(await authCode(auth.requestCode(EMAIL))).toBe('rate-limited');
    fake.errors.signInWithOtp = { message: 'fetch failed', name: 'AuthRetryableFetchError', status: 0 };
    expect(await authCode(auth.requestCode(EMAIL))).toBe('network');
    fake.errors.signInWithOtp = { message: 'Email address "x" is invalid', code: 'email_address_invalid', status: 400 };
    expect(await authCode(auth.requestCode(EMAIL))).toBe('invalid-email');
    fake.errors.signInWithOtp = { message: 'Signups not allowed for otp', code: 'otp_disabled', status: 422 };
    expect(await authCode(auth.requestCode(EMAIL))).toBe('unknown');
    expect(await auth.currentUser()).toBeNull();

    expect(mapSupabaseAuthError({ status: 429, message: 'Too many requests' }, 'verify').code).toBe('rate-limited');
    expect(mapSupabaseAuthError(new TypeError('Failed to fetch'), 'request').code).toBe('network');
    expect(mapSupabaseAuthError(new Error('Failed to fetch dynamically imported module: /assets/x.js'), 'request').code).toBe('network');
    expect(mapSupabaseAuthError({ code: 'validation_failed', message: 'bad token' }, 'verify').code).toBe('invalid-code');
    expect(mapSupabaseAuthError('weird', 'verify')).toMatchObject({ code: 'unknown', message: 'weird' });
    const original = new AuthError('expired');
    expect(mapSupabaseAuthError(original, 'verify')).toBe(original);
  });

  it('reports a missing client (offline chunk load) as a network error', async () => {
    const auth = createSupabaseAuth({
      store: memoryStore(),
      now: Date.now,
      randomDigits: sequenceDigits(),
      log: () => undefined,
      baseUrl: () => BASE_URL,
      getClient: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
    });
    expect(await authCode(auth.requestCode(EMAIL))).toBe('network');
    expect(await auth.currentUser()).toBeNull();
    await expect(auth.signOut()).resolves.toBeUndefined();
    expect((await auth.signInAsGuest()).isGuest).toBe(true); // guest play still works offline
  });

  it('completeMagicLink adopts implicit-flow tokens from the URL fragment', async () => {
    const { auth, fake, expectedUser } = setupAuth();
    const url = `${BASE_URL}#access_token=AAA.BBB.CCC&expires_in=3600&refresh_token=RRR&token_type=bearer&type=magiclink`;
    expect(await auth.completeMagicLink(url)).toEqual(expectedUser);
    expect(fake.calls.filter((c) => c.method === 'setSession')).toEqual([{ method: 'setSession', args: { access_token: 'AAA.BBB.CCC', refresh_token: 'RRR' } }]);
    expect(await auth.currentUser()).toEqual(expectedUser);
  });

  it('completeMagicLink verifies a token_hash link (query string or hash route)', async () => {
    const a = setupAuth();
    expect(await a.auth.completeMagicLink(`${BASE_URL}?token_hash=HASH1&type=email`)).toEqual(a.expectedUser);
    expect(a.fake.calls.filter((c) => c.method === 'verifyOtp')).toEqual([{ method: 'verifyOtp', args: { token_hash: 'HASH1', type: 'email' } }]);

    const b = setupAuth();
    expect(await b.auth.completeMagicLink(`${BASE_URL}#/auth/verify?token_hash=HASH2&type=magiclink`)).toEqual(b.expectedUser);
    expect(b.fake.calls.filter((c) => c.method === 'verifyOtp')).toEqual([{ method: 'verifyOtp', args: { token_hash: 'HASH2', type: 'magiclink' } }]);

    const c = setupAuth();
    await c.auth.completeMagicLink(`${BASE_URL}?token_hash=HASH3&type=recovery`);
    expect(c.fake.calls.filter((x) => x.method === 'verifyOtp')).toEqual([{ method: 'verifyOtp', args: { token_hash: 'HASH3', type: 'email' } }]);
  });

  it('completeMagicLink resolves null for ordinary URLs, error redirects and rejected tokens', async () => {
    const { auth, fake, logs } = setupAuth();
    expect(await auth.completeMagicLink(BASE_URL)).toBeNull();
    expect(await auth.completeMagicLink(`${BASE_URL}#/play?tab=map`)).toBeNull();
    expect(await auth.completeMagicLink(`${BASE_URL}#access_token=only-half`)).toBeNull();
    expect(fake.calls).toEqual([]); // ordinary page loads do not even touch the client

    const expired = `${BASE_URL}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`;
    expect(await auth.completeMagicLink(expired)).toBeNull();
    expect(logs.at(-1)).toContain('Email link is invalid or has expired');
    expect(fake.calls).toEqual([]);

    fake.errors.verifyOtp = { message: 'Token has expired or is invalid', code: 'otp_expired' };
    expect(await auth.completeMagicLink(`${BASE_URL}?token_hash=STALE&type=email`)).toBeNull();
    fake.errors.setSession = { message: 'Invalid Refresh Token' };
    expect(await auth.completeMagicLink(`${BASE_URL}#access_token=A&refresh_token=R`)).toBeNull();
    expect(await auth.currentUser()).toBeNull();
  });

  it('currentUser restores the SDK session, and survives a refresh that failed for lack of network', async () => {
    const store = memoryStore();
    const first = setupAuth(store);
    first.fake.session = { user: first.fake.nextUser, access_token: 't' };
    expect(await first.auth.currentUser()).toEqual(first.expectedUser);

    // Next start-up, offline: the SDK cannot refresh the token. The player keeps their identity.
    const offline = setupAuth(store);
    offline.fake.errors.getSession = { message: 'fetch failed', name: 'AuthRetryableFetchError', status: 0 };
    expect(await offline.auth.currentUser()).toEqual(first.expectedUser);

    // A definite "no session" (e.g. revoked) signs them out and forgets the cached identity.
    const revoked = setupAuth(store);
    expect(await revoked.auth.currentUser()).toBeNull();
    const offlineAgain = setupAuth(store);
    offlineAgain.fake.errors.getSession = { message: 'fetch failed', name: 'AuthRetryableFetchError', status: 0 };
    expect(await offlineAgain.auth.currentUser()).toBeNull();
  });

  it('signOut ends the session on this device only and notifies listeners', async () => {
    const { auth, fake, expectedUser } = setupAuth();
    const seen: Array<AuthUser | null> = [];
    auth.onAuthChange((u) => seen.push(u));
    await auth.verifyCode(EMAIL, '123456');
    await auth.signOut();
    expect(fake.calls.filter((c) => c.method === 'signOut')).toEqual([{ method: 'signOut', args: { scope: 'local' } }]);
    expect(await auth.currentUser()).toBeNull();
    expect(seen).toEqual([expectedUser, null]);
  });

  it('propagates SDK auth events (another tab, token expiry) but not the initial session', async () => {
    const { auth, fake, expectedUser } = setupAuth();
    const seen: Array<AuthUser | null> = [];
    auth.onAuthChange((u) => seen.push(u));
    await auth.currentUser(); // makes sure the SDK subscription exists

    fake.emit('INITIAL_SESSION', { user: fake.nextUser });
    expect(seen).toEqual([]);
    fake.emit('SIGNED_IN', { user: fake.nextUser });
    fake.emit('TOKEN_REFRESHED', { user: fake.nextUser });
    expect(seen).toEqual([expectedUser]);
    fake.emit('SIGNED_OUT', null);
    expect(seen).toEqual([expectedUser, null]);
  });

  it('keeps guests entirely local', async () => {
    const store = memoryStore();
    const { auth, fake } = setupAuth(store);
    const guest = await auth.signInAsGuest();
    expect(guest.id.startsWith('guest-')).toBe(true);
    expect(guest).toMatchObject({ isGuest: true, email: '' });
    expect(fake.calls.map((c) => c.method)).toEqual(['getSession']); // only checked for a session to end; nothing sent
    expect(await auth.currentUser()).toEqual(guest);
    expect(await setupAuth(store).auth.currentUser()).toEqual(guest);

    await auth.signOut();
    expect(await auth.currentUser()).toBeNull();
    expect((await auth.signInAsGuest()).id).toBe(guest.id);
  });

  it('switching to guest ends the Supabase session, and an email sign-in ends the guest session', async () => {
    const { auth, fake, expectedUser } = setupAuth();
    await auth.verifyCode(EMAIL, '123456');
    const guest = await auth.signInAsGuest();
    expect(fake.session).toBeNull();
    expect(await auth.currentUser()).toEqual(guest);

    await auth.verifyCode(EMAIL, '123456');
    expect(await auth.currentUser()).toEqual(expectedUser);
    fake.session = null; // the Supabase session ends some other way...
    expect(await auth.currentUser()).toBeNull(); // ...and the old guest session does not silently come back
  });
});

describe('Supabase cloud save store (fake client)', () => {
  const USER = '11111111-1111-4111-8111-111111111111';

  function envelope(overrides: Partial<SaveEnvelope> = {}): SaveEnvelope {
    return {
      schemaVersion: 1,
      id: 'save-1',
      userId: USER,
      kind: 'manual',
      name: 'Cloud game',
      createdAt: '2026-01-10T08:00:00.000Z',
      updatedAt: '2026-01-10T09:30:00.000Z',
      rev: 3,
      syncedRev: 1,
      deviceId: 'device-a',
      meta: sampleMeta(),
      state: sampleState(4),
      ...overrides,
    };
  }

  function setup() {
    const fake = fakeSupabase();
    const cloud = createSupabaseCloudStore(SUPABASE_ENV, () => Promise.resolve(fake.client));
    return { fake, cloud };
  }

  it('upserts one row per (user_id, id) with summary and state split', async () => {
    const { fake, cloud } = setup();
    expect(cloud.kind).toBe('supabase');
    await cloud.put(envelope());
    await cloud.put(envelope({ rev: 4, updatedAt: '2026-01-11T00:00:00.000Z', state: sampleState(5) }));

    const rows = fake.db.rows('saves');
    expect(rows).toHaveLength(1);
    const row = rows[0] ?? {};
    expect(Object.keys(row).sort()).toEqual(['id', 'rev', 'state', 'summary', 'updated_at', 'user_id']);
    expect(row).toMatchObject({ user_id: USER, id: 'save-1', rev: 4, updated_at: '2026-01-11T00:00:00.000Z', state: sampleState(5) });
    expect(row.summary).toMatchObject({ id: 'save-1', userId: USER, rev: 4, syncedRev: 4, name: 'Cloud game', meta: sampleMeta() });
    expect(row.summary).not.toHaveProperty('state');
    expect(fake.db.log.at(-1)).toMatchObject({ table: 'saves', op: 'upsert' });
  });

  it('round-trips an envelope and lists summaries without states', async () => {
    const { fake, cloud } = setup();
    await cloud.put(envelope());
    await cloud.put(envelope({ id: 'save-2', updatedAt: '2026-02-01T00:00:00.000Z', name: 'Newer' }));
    await cloud.put(envelope({ id: 'theirs', userId: 'someone-else' }));

    expect(await cloud.get(USER, 'save-1')).toEqual(envelope({ syncedRev: 3 }));
    expect(await cloud.get(USER, 'missing')).toBeUndefined();
    expect(await cloud.get('someone-else', 'save-1')).toBeUndefined();

    const listed = await cloud.list(USER);
    expect(listed.map((s) => s.id)).toEqual(['save-2', 'save-1']);
    expect(listed[0]).not.toHaveProperty('state');
    expect(listed[0]?.sizeBytes).toBeGreaterThan(100);
    // Every statement is filtered by the owner (RLS enforces it server-side; we also ask for it).
    expect(fake.db.log.filter((s) => s.op === 'select').every((s) => s.filters.some(([column]) => column === 'user_id'))).toBe(true);

    await cloud.delete(USER, 'save-1');
    expect((await cloud.list(USER)).map((s) => s.id)).toEqual(['save-2']);
    expect(fake.db.rows('saves').map((r) => r.id).sort()).toEqual(['save-2', 'theirs']);
  });

  it('surfaces database errors as rejections and flags unreadable rows', async () => {
    const { fake, cloud } = setup();
    fake.db.failAlways = { message: 'permission denied for table saves' };
    await expect(cloud.list(USER)).rejects.toThrow(/permission denied/);
    await expect(cloud.get(USER, 'save-1')).rejects.toThrow(/permission denied/);
    await expect(cloud.put(envelope())).rejects.toThrow(/permission denied/);
    await expect(cloud.delete(USER, 'save-1')).rejects.toThrow(/permission denied/);

    fake.db.failAlways = null;
    fake.db.rows('saves').push({ user_id: USER, id: 'broken', rev: 1, updated_at: 'x', summary: 'not an object', state: {} });
    expect(await cloud.list(USER)).toEqual([]);
    await expect(cloud.get(USER, 'broken')).rejects.toMatchObject({ code: 'corrupt' });
  });

  it('works end to end with the sync engine', async () => {
    const { fake, cloud } = setup();
    const makeDevice = (name: string) => {
      const local = createIndexedDbStore(uniqueDbName(name));
      return { local, saves: createSaveManager({ local, deviceId: name, newId: sequenceIds(name) }), sync: createSyncEngine({ local, cloud }) };
    };
    const a = makeDevice('a');
    const b = makeDevice('b');

    const saved = await a.saves.save({ userId: USER, kind: 'manual', name: 'Game', meta: sampleMeta(), state: sampleState(1) });
    expect(await a.sync.sync(USER)).toEqual({ pushed: [saved.id], pulled: [], conflicts: [], errors: [] });
    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [saved.id], conflicts: [], errors: [] });
    expect((await b.saves.load(saved.id)).state).toEqual(sampleState(1));

    fake.db.failAlways = { message: 'JWT expired' };
    const failed = await a.sync.sync(USER);
    expect(failed.errors).toHaveLength(1);
    expect(failed.errors[0]).toContain('JWT expired');
    expect((await a.saves.load(saved.id)).state).toEqual(sampleState(1));
  });
});
