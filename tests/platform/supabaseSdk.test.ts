// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Runs the Supabase adapters through the REAL @supabase/supabase-js client (loaded by the same
 * lazy import the app uses) against a tiny local HTTP server that imitates the Supabase Auth
 * (GoTrue), PostgREST and Functions endpoints the platform layer touches. This catches mistakes
 * in how we drive the SDK (method names, argument shapes, session hand-over, the requests it
 * produces) that the hand-written fake cannot. The server's responses are still OUR reading of the
 * Supabase API: this is not a substitute for testing against a live project.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AuthError,
  createAuth,
  createEmailService,
  createIndexedDbStore,
  createLeaderboard,
  createProfileStore,
  createSaveManager,
  createSupabaseCloudStore,
  createSyncEngine,
  memoryStore,
  type AuthUser,
  type PlatformEnv,
} from '../../src/platform';
import { sampleMeta, sampleState, uniqueDbName } from './helpers';

const USER_ID = '22222222-2222-4222-8222-222222222222';
const EMAIL = 'player@example.com';
const GOOD_CODE = '424242';
const BASE_URL = 'https://play.example.test/';

type Row = Record<string, unknown>;

interface Recorded {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: IncomingMessage['headers'];
  body: unknown;
}

const b64url = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An unsigned but well-formed JWT; the SDK only decodes it, the fake server only compares it. */
function accessTokenFor(sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub, role: 'authenticated', email: EMAIL, iat: now, exp: now + 3600 })}.c2lnbmF0dXJl`;
}

const USER_JSON = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: EMAIL,
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00.000Z',
};

class FakeSupabaseServer {
  requests: Recorded[] = [];
  tables = new Map<string, Row[]>();
  accessToken = accessTokenFor(USER_ID);
  private server: Server | null = null;
  url = '';

  rows(table: string): Row[] {
    let rows = this.tables.get(table);
    if (!rows) {
      rows = [];
      this.tables.set(table, rows);
    }
    return rows;
  }

  private session(): Row {
    return {
      access_token: this.accessToken,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'refresh-token-1',
      user: USER_JSON,
    };
  }

  private handle(req: Recorded): { status: number; body?: unknown } {
    const authed = req.headers.authorization === `Bearer ${this.accessToken}`;
    const authError = (status: number, error_code: string, msg: string) => ({ status, body: { code: status, error_code, msg } });

    if (req.path === '/auth/v1/otp' && req.method === 'POST') {
      const email = (req.body as Row).email;
      if (email === 'limited@example.com') return authError(429, 'over_email_send_rate_limit', 'email rate limit exceeded');
      return { status: 200, body: {} };
    }
    if (req.path === '/auth/v1/verify' && req.method === 'POST') {
      const body = req.body as Row;
      const ok = (body.email === EMAIL && body.token === GOOD_CODE && body.type === 'email') || (body.token_hash === 'good-hash' && body.type === 'email');
      return ok ? { status: 200, body: this.session() } : authError(403, 'otp_expired', 'Token has expired or is invalid');
    }
    if (req.path === '/auth/v1/user' && req.method === 'GET') {
      return authed ? { status: 200, body: USER_JSON } : authError(401, 'bad_jwt', 'invalid JWT');
    }
    if (req.path === '/auth/v1/logout' && req.method === 'POST') return { status: 204 };

    if (req.path === '/functions/v1/send-email' && req.method === 'POST') {
      return authed ? { status: 200, body: { sent: true, id: 'email_1' } } : { status: 401, body: { error: 'not-signed-in' } };
    }

    const rest = /^\/rest\/v1\/([a-z_]+)$/.exec(req.path);
    if (rest) {
      // Row Level Security stand-in: private tables need the signed-in user's token.
      const table = rest[1] ?? '';
      if (table !== 'leaderboard' && !authed) return { status: 401, body: { message: 'JWT required', code: 'PGRST301' } };
      const rows = this.rows(table);
      const filters = Object.entries(req.query).filter(([, v]) => v.startsWith('eq.'));
      const matches = (row: Row): boolean => filters.every(([column, v]) => String(row[column]) === v.slice(3));

      if (req.method === 'GET') {
        let found = rows.filter(matches);
        const order = req.query.order;
        if (order) {
          for (const term of order.split(',').reverse()) {
            const [column = '', direction] = term.split('.');
            found = [...found].sort((a, b) => (Number(a[column]) - Number(b[column])) * (direction === 'desc' ? -1 : 1));
          }
        }
        if (req.query.limit) found = found.slice(0, Number(req.query.limit));
        return { status: 200, body: found };
      }
      if (req.method === 'POST') {
        const incoming = req.body as Row;
        const keys = (req.query.on_conflict ?? 'id').split(',');
        const at = rows.findIndex((row) => keys.every((k) => row[k] === incoming[k]));
        const merge = String(req.headers.prefer ?? '').includes('resolution=merge-duplicates');
        if (at >= 0 && !merge) return { status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint', details: null, hint: null } };
        if (at >= 0) rows[at] = { ...rows[at], ...incoming };
        else rows.push(incoming);
        return { status: 201 };
      }
      if (req.method === 'DELETE') {
        this.tables.set(table, rows.filter((row) => !matches(row)));
        return { status: 204 };
      }
    }
    return { status: 404, body: { message: `no route for ${req.method} ${req.path}` } };
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const text = Buffer.concat(chunks).toString('utf8');
        let body: unknown;
        try {
          body = text.length > 0 ? JSON.parse(text) : null;
        } catch {
          body = text;
        }
        const recorded: Recorded = { method: req.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), headers: req.headers, body };
        this.requests.push(recorded);
        const { status, body: out } = this.handle(recorded);
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(out === undefined ? undefined : JSON.stringify(out));
      });
    });
    await new Promise<void>((resolve) => this.server?.listen(0, '127.0.0.1', resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => {
      if (!this.server) return resolve();
      this.server.closeAllConnections();
      this.server.close(() => resolve());
    });
  }

  find(method: string, path: string): Recorded[] {
    return this.requests.filter((r) => r.method === method && r.path === path);
  }
}

const backend = new FakeSupabaseServer();
let keyCounter = 0;

/** A fresh anon key gives each test its own cached SDK client, and with it its own session. */
function freshEnv(overrides: Partial<PlatformEnv> = {}): PlatformEnv {
  keyCounter += 1;
  return { supabaseUrl: backend.url, supabaseAnonKey: `anon-key-${keyCounter}`, emailsEnabled: false, authMode: 'supabase', ...overrides };
}

async function signedIn(env: PlatformEnv): Promise<AuthUser> {
  const auth = createAuth({ env, store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
  await auth.requestCode(EMAIL);
  return auth.verifyCode(EMAIL, GOOD_CODE);
}

beforeAll(async () => {
  await backend.start();
});

afterAll(async () => {
  await backend.stop();
});

describe('real supabase-js client against a local fake backend', () => {
  it('request -> verify -> session restore -> sign out', async () => {
    const env = freshEnv();
    const store = memoryStore();
    const logs: string[] = [];
    const auth = createAuth({ env, store, log: (m) => logs.push(m), baseUrl: BASE_URL });
    expect(auth.mode).toBe('supabase');
    const seen: Array<AuthUser | null> = [];
    auth.onAuthChange((u) => seen.push(u));

    expect(await auth.currentUser()).toBeNull();

    const before = backend.find('POST', '/auth/v1/otp').length;
    const requested = await auth.requestCode(EMAIL);
    expect(requested.delivered).toBe('email');
    expect(requested.devCode).toBeUndefined();
    const otp = backend.find('POST', '/auth/v1/otp').slice(before);
    expect(otp).toHaveLength(1);
    expect(otp[0]?.body).toMatchObject({ email: EMAIL, create_user: true });
    expect(otp[0]?.query.redirect_to).toBe(BASE_URL);
    expect(otp[0]?.headers.apikey).toBe(env.supabaseAnonKey);

    await expect(auth.verifyCode(EMAIL, '000000')).rejects.toMatchObject({ code: 'invalid-code' });
    expect(await auth.currentUser()).toBeNull();

    const user = await auth.verifyCode(EMAIL, GOOD_CODE);
    expect(user).toEqual({ id: USER_ID, email: EMAIL, createdAt: '2026-01-01T00:00:00.000Z', isGuest: false });
    expect(await auth.currentUser()).toEqual(user);

    // A second adapter over the same SDK client (think: another module calling createAuth) sees the session.
    expect(await createAuth({ env, store, log: () => undefined }).currentUser()).toEqual(user);

    await auth.signOut();
    expect(await auth.currentUser()).toBeNull();
    expect(backend.find('POST', '/auth/v1/logout').at(-1)?.query.scope).toBe('local');
    expect(seen).toEqual([user, null]);
    expect(logs).toEqual([]);
  });

  it('maps a real SDK rate-limit error and a refused connection', async () => {
    const auth = createAuth({ env: freshEnv(), store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
    await expect(auth.requestCode('limited@example.com')).rejects.toMatchObject({ code: 'rate-limited' });

    // Nothing listens on port 9: the SDK reports a retryable fetch error, which we call 'network'.
    const offline = createAuth({ env: freshEnv({ supabaseUrl: 'http://127.0.0.1:9' }), store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
    const err = await offline.requestCode(EMAIL).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).code).toBe('network');
    expect(await offline.currentUser()).toBeNull();
  });

  it('completes a magic link: implicit-flow tokens and token_hash', async () => {
    const implicit = createAuth({ env: freshEnv(), store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
    const url = `${BASE_URL}#access_token=${backend.accessToken}&expires_in=3600&refresh_token=refresh-token-1&token_type=bearer&type=magiclink`;
    const user = await implicit.completeMagicLink(url);
    expect(user).toMatchObject({ id: USER_ID, email: EMAIL, isGuest: false });
    expect(await implicit.currentUser()).toEqual(user);

    const hashed = createAuth({ env: freshEnv(), store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
    expect(await hashed.completeMagicLink(`${BASE_URL}?token_hash=good-hash&type=email`)).toMatchObject({ id: USER_ID });
    expect(backend.find('POST', '/auth/v1/verify').at(-1)?.body).toMatchObject({ token_hash: 'good-hash', type: 'email' });

    const logs: string[] = [];
    const stale = createAuth({ env: freshEnv(), store: memoryStore(), log: (m) => logs.push(m), baseUrl: BASE_URL });
    expect(await stale.completeMagicLink(`${BASE_URL}?token_hash=stale-hash&type=email`)).toBeNull();
    expect(await stale.currentUser()).toBeNull();
    expect(logs).toHaveLength(1);
    expect(await stale.completeMagicLink(`${BASE_URL}#/some/page`)).toBeNull();
  });

  it('guest sign-in makes no network request', async () => {
    const auth = createAuth({ env: freshEnv(), store: memoryStore(), log: () => undefined, baseUrl: BASE_URL });
    const before = backend.requests.length;
    const guest = await auth.signInAsGuest();
    expect(guest.id).toMatch(/^guest-\d{12}$/);
    expect(await auth.currentUser()).toEqual(guest);
    expect(backend.requests.length).toBe(before);
  });

  it('syncs saves through PostgREST with the signed-in user\'s token', async () => {
    const env = freshEnv();
    const user = await signedIn(env);
    const cloud = createSupabaseCloudStore(env);
    const local = createIndexedDbStore(uniqueDbName('sdk'));
    const saves = createSaveManager({ local, deviceId: 'device-sdk' });
    const sync = createSyncEngine({ local, cloud });

    const saved = await saves.save({ userId: user.id, kind: 'manual', name: 'Over the wire', meta: sampleMeta(), state: sampleState(11) });
    expect(await sync.sync(user.id)).toEqual({ pushed: [saved.id], pulled: [], conflicts: [], errors: [] });

    const upsert = backend.find('POST', '/rest/v1/saves').at(-1);
    expect(upsert?.query.on_conflict).toBe('user_id,id');
    expect(String(upsert?.headers.prefer)).toContain('resolution=merge-duplicates');
    expect(upsert?.headers.authorization).toBe(`Bearer ${backend.accessToken}`); // the user's JWT, not the anon key
    expect(upsert?.body).toMatchObject({ user_id: user.id, id: saved.id, rev: 1, updated_at: saved.updatedAt, state: sampleState(11) });
    expect((upsert?.body as Row).summary).toMatchObject({ id: saved.id, name: 'Over the wire', syncedRev: 1 });

    const list = backend.find('GET', '/rest/v1/saves').at(-1);
    expect(list?.query).toMatchObject({ select: 'summary', user_id: `eq.${user.id}` });

    // A second device downloads it.
    const otherLocal = createIndexedDbStore(uniqueDbName('sdk-b'));
    expect(await createSyncEngine({ local: otherLocal, cloud }).sync(user.id)).toEqual({ pushed: [], pulled: [saved.id], conflicts: [], errors: [] });
    const pulled = await createSaveManager({ local: otherLocal }).load(saved.id);
    expect(pulled.state).toEqual(sampleState(11));
    expect(pulled.meta).toEqual(sampleMeta());
    const get = backend.find('GET', '/rest/v1/saves').at(-1);
    expect(get?.query).toMatchObject({ user_id: `eq.${user.id}`, id: `eq.${saved.id}` });

    await cloud.delete(user.id, saved.id);
    expect(backend.find('DELETE', '/rest/v1/saves').at(-1)?.query).toMatchObject({ user_id: `eq.${user.id}`, id: `eq.${saved.id}` });
    expect(await cloud.list(user.id)).toEqual([]);
  });

  it('reports a cloud error (signed out) through sync errors and keeps the local save', async () => {
    const env = freshEnv(); // nobody signs in on this client
    const local = createIndexedDbStore(uniqueDbName('sdk-anon'));
    const saves = createSaveManager({ local });
    const saved = await saves.save({ userId: USER_ID, kind: 'manual', name: 'Stay put', meta: sampleMeta(), state: { ok: true } });
    const result = await createSyncEngine({ local, cloud: createSupabaseCloudStore(env) }).sync(USER_ID);
    expect(result.pushed).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('JWT required');
    expect((await saves.load(saved.id)).state).toEqual({ ok: true });
  });

  it('mirrors the profile and submits / reads the leaderboard', async () => {
    const env = freshEnv();
    const user = await signedIn(env);

    const profiles = createProfileStore({ store: memoryStore(), env, log: () => undefined });
    const profile = await profiles.load(user);
    await profiles.save({ ...profile, displayName: 'Ada' });
    const stored = backend.rows('profiles').find((r) => r.user_id === user.id);
    expect(stored).toMatchObject({ display_name: 'Ada', email: EMAIL });
    expect(backend.find('POST', '/rest/v1/profiles').at(-1)?.query.on_conflict).toBe('user_id');
    expect((await createProfileStore({ store: memoryStore(), env, log: () => undefined }).load(user)).displayName).toBe('Ada');

    const board = createLeaderboard({ store: memoryStore(), env, log: () => undefined });
    const scenario = `scenario-${keyCounter}`;
    const low = await board.submit({ scenarioId: scenario, seed: 's', mode: 'fixed', userId: user.id, displayName: 'Ada', vp: 10, netWorth: 5, days: 100, footprintPeak: 1 });
    const high = await board.submit({ scenarioId: scenario, seed: 's', mode: 'fixed', userId: user.id, displayName: 'Ada', vp: 30, netWorth: 5, days: 100, footprintPeak: 1 });
    await expect(board.submit({ scenarioId: scenario, seed: 's', mode: 'real', userId: user.id, displayName: 'Ada', vp: 99, netWorth: 5, days: 1, footprintPeak: 1 })).rejects.toMatchObject({
      code: 'real-world-mode-not-eligible',
    });
    expect(backend.rows('leaderboard').filter((r) => r.scenario_id === scenario).map((r) => r.id)).toEqual([low.id, high.id]);

    // Another browser (empty local board) reads the global ranking, best first.
    const elsewhere = createLeaderboard({ store: memoryStore(), env, log: () => undefined });
    expect((await elsewhere.top(scenario)).map((e) => e.id)).toEqual([high.id, low.id]);
    expect(backend.find('GET', '/rest/v1/leaderboard').at(-1)?.query).toMatchObject({
      scenario_id: `eq.${scenario}`,
      order: 'vp.desc,net_worth.desc,days.asc',
      limit: '10',
    });
  });

  it('invokes the send-email function as the signed-in user', async () => {
    const env = freshEnv({ emailsEnabled: true });
    await signedIn(env);
    const service = createEmailService({ env, store: memoryStore(), log: () => undefined });
    expect(await service.send('welcome', EMAIL, { displayName: 'Ada' })).toEqual({ sent: true });
    const call = backend.find('POST', '/functions/v1/send-email').at(-1);
    expect(call?.body).toEqual({ kind: 'welcome', to: EMAIL, data: { displayName: 'Ada' } });
    expect(call?.headers.authorization).toBe(`Bearer ${backend.accessToken}`);

    const signedOut = createEmailService({ env: freshEnv({ emailsEnabled: true }), store: memoryStore(), log: () => undefined });
    expect(await signedOut.send('welcome', EMAIL, {})).toEqual({ sent: false, reason: 'not-signed-in' });
  });
});
