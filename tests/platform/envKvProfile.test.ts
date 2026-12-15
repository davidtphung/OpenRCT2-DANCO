// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The small foundations: environment parsing (dev mode vs Supabase, the email flag), the
 * KeyValueStore implementations (including the localStorage wrapper and its fallback), and the
 * player profile store (defaults, persistence, guests, and the Supabase mirror against a fake).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as platform from '../../src/platform';
import { browserStore, createProfileStore, memoryStore, readEnv, type AuthUser, type KeyValueStore } from '../../src/platform';
import { SUPABASE_ENV, DEV_ENV, fakeClock, fakeSupabase } from './helpers';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readEnv', () => {
  it('runs in dev mode when Supabase variables are missing, blank or placeholders', () => {
    expect(readEnv({})).toEqual({ supabaseUrl: null, supabaseAnonKey: null, emailsEnabled: false, authMode: 'dev' });
    expect(readEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co' }).authMode).toBe('dev');
    expect(readEnv({ VITE_SUPABASE_ANON_KEY: 'key' }).authMode).toBe('dev');
    expect(readEnv({ VITE_SUPABASE_URL: '   ', VITE_SUPABASE_ANON_KEY: '' }).authMode).toBe('dev');
    expect(readEnv({ VITE_SUPABASE_URL: 'your-project-url', VITE_SUPABASE_ANON_KEY: 'key' })).toMatchObject({ supabaseUrl: null, authMode: 'dev' });
    expect(readEnv({ VITE_SUPABASE_URL: 'ftp://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'key' }).authMode).toBe('dev');
  });

  it('selects Supabase when both variables are set', () => {
    expect(readEnv({ VITE_SUPABASE_URL: ' https://abc.supabase.co/ ', VITE_SUPABASE_ANON_KEY: ' anon-key ' })).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      supabaseAnonKey: 'anon-key',
      emailsEnabled: false,
      authMode: 'supabase',
    });
  });

  it('enables emails only for the exact string "true"', () => {
    expect(readEnv({ VITE_FEATURE_EMAILS: 'true' }).emailsEnabled).toBe(true);
    for (const value of ['TRUE', '1', 'yes', 'false', '', ' true']) {
      expect(readEnv({ VITE_FEATURE_EMAILS: value }).emailsEnabled).toBe(false);
    }
  });

  it('reads import.meta.env by default without throwing', () => {
    const env = readEnv();
    expect(['dev', 'supabase']).toContain(env.authMode);
    expect(typeof env.emailsEnabled).toBe('boolean');
  });
});

describe('KeyValueStore', () => {
  function exercise(store: KeyValueStore): void {
    expect(store.getItem('a')).toBeNull();
    store.setItem('a', '1');
    store.setItem('b', '2');
    store.setItem('a', '3');
    expect(store.getItem('a')).toBe('3');
    expect(store.keys().sort()).toEqual(['a', 'b']);
    store.removeItem('a');
    store.removeItem('never-there');
    expect(store.getItem('a')).toBeNull();
    expect(store.keys()).toEqual(['b']);
  }

  it('memoryStore stores, lists and removes; instances are independent', () => {
    const one = memoryStore();
    exercise(one);
    expect(memoryStore().keys()).toEqual([]);
  });

  it('browserStore falls back to memory when localStorage is unavailable (Node)', () => {
    exercise(browserStore());
  });

  it('browserStore wraps localStorage lazily', () => {
    const backing = new Map<string, string>();
    let touched = 0;
    const fakeLocalStorage = {
      get length() {
        return backing.size;
      },
      key: (i: number) => [...backing.keys()][i] ?? null,
      getItem: (k: string) => {
        touched++;
        return backing.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        touched++;
        backing.set(k, v);
      },
      removeItem: (k: string) => {
        touched++;
        backing.delete(k);
      },
    };
    const store = browserStore(); // created before localStorage exists: nothing is resolved yet
    vi.stubGlobal('localStorage', fakeLocalStorage);
    expect(touched).toBe(0);
    exercise(store);
    expect(touched).toBeGreaterThan(0);
    expect([...backing.entries()]).toEqual([['b', '2']]);
  });

  it('browserStore falls back to memory when localStorage throws (blocked storage)', () => {
    vi.stubGlobal('localStorage', {
      setItem() {
        throw new Error('SecurityError');
      },
      getItem: () => null,
      removeItem() {},
      key: () => null,
      length: 0,
    });
    exercise(browserStore());
  });
});

describe('public API', () => {
  it('exports every documented factory and class', () => {
    const names = [
      'readEnv',
      'memoryStore',
      'browserStore',
      'AuthError',
      'createAuth',
      'CURRENT_SCHEMA_VERSION',
      'registerMigration',
      'migrateEnvelope',
      'SaveError',
      'createIndexedDbStore',
      'createDevCloudStore',
      'createSupabaseCloudStore',
      'createSaveManager',
      'createSyncEngine',
      'createProfileStore',
      'renderEmail',
      'createEmailService',
      'LeaderboardError',
      'createLeaderboard',
    ] as const;
    for (const name of names) expect(platform[name], name).toBeDefined();
    expect(platform.CURRENT_SCHEMA_VERSION).toBe(1);
    expect(new platform.AuthError('expired')).toMatchObject({ code: 'expired', name: 'AuthError' });
    expect(new platform.AuthError('expired')).toBeInstanceOf(Error);
    expect(new platform.SaveError('quota', 'full')).toMatchObject({ code: 'quota', message: 'full' });
    expect(platform.createSupabaseCloudStore(SUPABASE_ENV).kind).toBe('supabase');
  });
});

describe('profile store', () => {
  const USER: AuthUser = { id: 'dev-user-a', email: 'ada.lovelace@example.com', createdAt: '2026-01-01T00:00:00.000Z', isGuest: false };
  const GUEST: AuthUser = { id: 'guest-123456789012', email: '', createdAt: '2026-01-02T00:00:00.000Z', isGuest: true };

  it('creates and persists a default profile on first load', async () => {
    const store = memoryStore();
    const profiles = createProfileStore({ store, env: DEV_ENV });
    const profile = await profiles.load(USER);
    expect(profile).toEqual({
      userId: USER.id,
      email: USER.email,
      displayName: 'ada.lovelace',
      companyName: 'ada.lovelace Land & Power',
      createdAt: USER.createdAt,
      lastSaveId: null,
      settings: {},
      stats: { gamesStarted: 0, gamesFinished: 0, bestVp: 0 },
    });
    expect(await createProfileStore({ store, env: DEV_ENV }).load(USER)).toEqual(profile);
    expect((await profiles.load(GUEST)).displayName).toBe('Guest');
  });

  it('saves and reloads changes, per user', async () => {
    const store = memoryStore();
    const profiles = createProfileStore({ store, env: DEV_ENV });
    const profile = await profiles.load(USER);
    await profiles.save({
      ...profile,
      displayName: 'Ada',
      companyName: 'Analytical Energy',
      lastSaveId: 'save-9',
      settings: { sound: false, speed: 2, nested: { a: [1, 2] } },
      stats: { gamesStarted: 3, gamesFinished: 1, bestVp: 42 },
    });
    const reloaded = await createProfileStore({ store, env: DEV_ENV }).load(USER);
    expect(reloaded).toMatchObject({ displayName: 'Ada', companyName: 'Analytical Energy', lastSaveId: 'save-9', stats: { gamesStarted: 3, gamesFinished: 1, bestVp: 42 } });
    expect(reloaded.settings).toEqual({ sound: false, speed: 2, nested: { a: [1, 2] } });
    expect((await profiles.load(GUEST)).displayName).toBe('Guest');
  });

  it('recovers from corrupted stored data and repairs partial records', async () => {
    const store = memoryStore();
    store.setItem(`plt.profile/${USER.id}`, '{"profile": ');
    const profiles = createProfileStore({ store, env: DEV_ENV });
    expect((await profiles.load(USER)).displayName).toBe('ada.lovelace');

    store.setItem(
      `plt.profile/${USER.id}`,
      JSON.stringify({ profile: { userId: 'someone-else', email: 'x@y.zz', displayName: 'Kept', companyName: 'Co', createdAt: USER.createdAt, stats: { bestVp: 'lots' } }, updatedAt: 5 }),
    );
    const repaired = await profiles.load(USER);
    // Identity comes from the auth session; missing pieces get safe defaults.
    expect(repaired).toMatchObject({ userId: USER.id, email: USER.email, displayName: 'Kept', lastSaveId: null, settings: {}, stats: { gamesStarted: 0, gamesFinished: 0, bestVp: 0 } });
  });

  it('mirrors to the Supabase profiles table and prefers the newer copy', async () => {
    const fake = fakeSupabase();
    const clock = fakeClock();
    const logs: string[] = [];
    const supabaseUser: AuthUser = { ...USER, id: fake.nextUser.id };
    const make = (store: KeyValueStore) => createProfileStore({ store, env: SUPABASE_ENV, now: clock.now, log: (m) => logs.push(m), getClient: () => Promise.resolve(fake.client) });

    // First device: default profile is created locally and pushed.
    const deviceA = make(memoryStore());
    const created = await deviceA.load(supabaseUser);
    expect(fake.db.rows('profiles')).toHaveLength(1);
    expect(fake.db.rows('profiles')[0]).toMatchObject({ user_id: supabaseUser.id, display_name: 'ada.lovelace', stats: created.stats });

    clock.advance(60_000);
    await deviceA.save({ ...created, displayName: 'Ada', stats: { gamesStarted: 2, gamesFinished: 1, bestVp: 30 } });
    expect(fake.db.rows('profiles')[0]).toMatchObject({ display_name: 'Ada', stats: { gamesStarted: 2, gamesFinished: 1, bestVp: 30 } });

    // Second device has nothing locally: it adopts the cloud copy.
    const storeB = memoryStore();
    const fromCloud = await make(storeB).load(supabaseUser);
    expect(fromCloud).toMatchObject({ displayName: 'Ada', stats: { gamesStarted: 2, gamesFinished: 1, bestVp: 30 } });

    // A cloud failure on save is logged, not thrown, and the local copy wins on the next load.
    clock.advance(60_000);
    fake.db.failNext.push({ message: 'offline' });
    await expect(make(storeB).save({ ...fromCloud, companyName: 'Offline Edit Co' })).resolves.toBeUndefined();
    expect(logs.some((l) => l.includes('offline'))).toBe(true);
    expect(fake.db.rows('profiles')[0]?.company_name).not.toBe('Offline Edit Co');
    expect((await make(storeB).load(supabaseUser)).companyName).toBe('Offline Edit Co');
    expect(fake.db.rows('profiles')[0]?.company_name).toBe('Offline Edit Co'); // healed on load

    // A cloud failure on load falls back to the local copy.
    fake.db.failAlways = { message: 'still offline' };
    expect((await make(storeB).load(supabaseUser)).companyName).toBe('Offline Edit Co');
  });

  it('never sends guest profiles to Supabase', async () => {
    const fake = fakeSupabase();
    const profiles = createProfileStore({ store: memoryStore(), env: SUPABASE_ENV, getClient: () => Promise.resolve(fake.client) });
    const guest = await profiles.load(GUEST);
    await profiles.save({ ...guest, displayName: 'Still a guest' });
    expect(fake.db.log).toEqual([]);
    expect((await profiles.load(GUEST)).displayName).toBe('Still a guest');
  });
});
