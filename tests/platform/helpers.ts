// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Shared fixtures for the platform tests: a controllable clock, deterministic digit / id
 * generators, sample save data, and an in-memory stand-in for the parts of the supabase-js client
 * the platform layer calls (auth, a PostgREST-style query builder, functions.invoke). The fake only
 * mirrors the documented call shapes; it is not evidence that the real backend behaves the same.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PlatformEnv, SaveMeta } from '../../src/platform';

export const DEV_ENV: PlatformEnv = { supabaseUrl: null, supabaseAnonKey: null, emailsEnabled: false, authMode: 'dev' };
export const SUPABASE_ENV: PlatformEnv = {
  supabaseUrl: 'https://example-project.supabase.co',
  supabaseAnonKey: 'public-anon-key-for-tests',
  emailsEnabled: false,
  authMode: 'supabase',
};

export interface FakeClock {
  now: () => number;
  advance(ms: number): void;
  set(ms: number): void;
}

export function fakeClock(start = Date.UTC(2026, 0, 15, 12, 0, 0)): FakeClock {
  let t = start;
  return {
    now: () => t,
    advance(ms) {
      t += ms;
    },
    set(ms) {
      t = ms;
    },
  };
}

/** Deterministic stand-in for random digits: a different, repeatable string on every call. */
export function sequenceDigits(): (n: number) => string {
  let call = 0;
  return (n) => {
    call += 1;
    let x = (call * 2654435761) % 4294967296;
    let out = '';
    while (out.length < n) {
      x = (x * 1103515245 + 12345) % 2147483648;
      out += String(x % 10);
    }
    return out;
  };
}

export function sequenceIds(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

let dbCounter = 0;
/** fake-indexeddb is shared by the whole test file, so every test opens its own database. */
export function uniqueDbName(label = 'saves'): string {
  dbCounter += 1;
  return `test-${label}-${dbCounter}-${Math.random().toString(36).slice(2)}`;
}

export function sampleMeta(overrides: Partial<SaveMeta> = {}): SaveMeta {
  return {
    title: 'Permian Basin Power Co.',
    regionId: 'ercot-west',
    scenarioId: 'scenario-texas-2026',
    mode: 'fixed',
    gameDay: 42,
    dateLabel: 'Feb 11, 2026',
    cash: 1_250_000.5,
    vp: 17,
    seed: 'seed-abc-123',
    ...overrides,
  };
}

/** A game-state-like object with nested arrays, nested objects, floats, negatives, booleans and nulls. */
export function sampleState(marker = 0): Record<string, unknown> {
  return {
    tick: 1008 + marker,
    cash: 1_250_000.5,
    rngState: [123456789, 362436069, 521288629, 88675123],
    grid: [
      [0, 1, 2, 3],
      [4, 5.5, -6, 7e-3],
      [[1, [2, [3, [4]]]], [], [null]],
    ],
    sites: [
      { id: 'site-1', name: 'Odessa North', parcels: [[10, 12], [11, 12]], mw: 48.25, energized: true, tenant: null },
      { id: 'site-2', name: 'Pecos "Flats" <East>', parcels: [], mw: 0, energized: false, tenant: { name: 'Hyperscale Co', loadMw: 120 } },
    ],
    priceHistory: Array.from({ length: 48 }, (_, i) => Math.round((30 + 20 * Math.sin(i / 3)) * 100) / 100),
    flags: { tutorialDone: true, unicode: 'Zażółć gęślą jaźń ⚡' },
    marker,
  };
}

// ---------------------------------------------------------------------------------------------
// Fake Supabase client
// ---------------------------------------------------------------------------------------------

export interface FakeError {
  message: string;
  code?: string;
  status?: number;
  name?: string;
}

interface QueryResult {
  data: unknown;
  error: FakeError | null;
}

type Row = Record<string, unknown>;

class FakeQuery implements PromiseLike<QueryResult> {
  private op: 'select' | 'insert' | 'upsert' | 'delete' = 'select';
  private filters: Array<[string, unknown]> = [];
  private orders: Array<[string, boolean]> = [];
  private max: number | null = null;
  private single = false;
  private payload: Row | null = null;
  private conflictKeys: string[] = [];

  constructor(
    private readonly db: FakeDatabase,
    private readonly table: string,
  ) {}

  select(_columns?: string): this {
    return this;
  }
  insert(row: Row): this {
    this.op = 'insert';
    this.payload = row;
    return this;
  }
  upsert(row: Row, options: { onConflict: string }): this {
    this.op = 'upsert';
    this.payload = row;
    this.conflictKeys = options.onConflict.split(',').map((k) => k.trim());
    return this;
  }
  delete(): this {
    this.op = 'delete';
    return this;
  }
  eq(column: string, value: unknown): this {
    this.filters.push([column, value]);
    return this;
  }
  order(column: string, options: { ascending: boolean }): this {
    this.orders.push([column, options.ascending]);
    return this;
  }
  limit(n: number): this {
    this.max = n;
    return this;
  }
  maybeSingle(): this {
    this.single = true;
    return this;
  }

  private run(): QueryResult {
    this.db.log.push({ table: this.table, op: this.op, payload: this.payload, filters: this.filters });
    const failure = this.db.failNext.shift() ?? this.db.failAlways;
    if (failure) return { data: null, error: failure };
    const rows = this.db.rows(this.table);
    const matches = (row: Row): boolean => this.filters.every(([column, value]) => row[column] === value);
    const copy = (row: Row): Row => JSON.parse(JSON.stringify(row)) as Row;

    if (this.op === 'insert' || this.op === 'upsert') {
      const incoming = copy(this.payload ?? {});
      const keys = this.op === 'insert' ? this.db.primaryKeys[this.table] ?? ['id'] : this.conflictKeys;
      const at = rows.findIndex((row) => keys.every((k) => row[k] === incoming[k]));
      if (at >= 0 && this.op === 'insert') return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
      if (at >= 0) rows[at] = { ...rows[at], ...incoming };
      else rows.push(incoming);
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      this.db.tables.set(this.table, rows.filter((row) => !matches(row)));
      return { data: null, error: null };
    }
    let found = rows.filter(matches).map(copy);
    for (const [column, ascending] of [...this.orders].reverse()) {
      found = [...found].sort((a, b) => (Number(a[column]) - Number(b[column])) * (ascending ? 1 : -1));
    }
    if (this.max !== null) found = found.slice(0, this.max);
    if (this.single) return { data: found[0] ?? null, error: null };
    return { data: found, error: null };
  }

  then<A = QueryResult, B = never>(
    onfulfilled?: ((value: QueryResult) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

export class FakeDatabase {
  tables = new Map<string, Row[]>();
  primaryKeys: Record<string, string[]> = { leaderboard: ['id'], saves: ['user_id', 'id'], profiles: ['user_id'] };
  /** Every executed statement, for asserting on the exact rows the platform layer sends. */
  log: Array<{ table: string; op: string; payload: Row | null; filters: Array<[string, unknown]> }> = [];
  /** Errors to return for the next statements, in order. */
  failNext: FakeError[] = [];
  /** When set, every statement fails with this error. */
  failAlways: FakeError | null = null;

  rows(table: string): Row[] {
    let rows = this.tables.get(table);
    if (!rows) {
      rows = [];
      this.tables.set(table, rows);
    }
    return rows;
  }
}

export interface FakeSupabaseUser {
  id: string;
  email?: string;
  created_at: string;
}

export interface FakeSupabase {
  client: SupabaseClient;
  db: FakeDatabase;
  /** Every auth / functions call with its arguments. */
  calls: Array<{ method: string; args: unknown }>;
  /** The session `getSession()` reports; set it to simulate an already signed-in browser. */
  session: { user: FakeSupabaseUser; access_token: string } | null;
  /** The user that the next successful verifyOtp / setSession signs in. */
  nextUser: FakeSupabaseUser;
  /** Errors returned by the next call of the named auth / functions method. */
  errors: Partial<Record<'signInWithOtp' | 'verifyOtp' | 'setSession' | 'getSession' | 'signOut' | 'invoke', FakeError>>;
  /** Fires an auth event the way the SDK would (e.g. a sign-out in another tab). */
  emit(event: string, session: { user: FakeSupabaseUser } | null): void;
}

export function fakeSupabase(): FakeSupabase {
  const db = new FakeDatabase();
  const listeners: Array<(event: string, session: unknown) => void> = [];
  const fake: FakeSupabase = {
    client: undefined as unknown as SupabaseClient,
    db,
    calls: [],
    session: null,
    nextUser: { id: '11111111-1111-4111-8111-111111111111', email: 'player@example.com', created_at: '2026-01-01T00:00:00.000Z' },
    errors: {},
    emit(event, session) {
      for (const cb of listeners) cb(event, session);
    },
  };
  const take = (method: keyof FakeSupabase['errors']): FakeError | null => {
    const err = fake.errors[method] ?? null;
    delete fake.errors[method];
    return err;
  };
  const signIn = (): { user: FakeSupabaseUser; session: { user: FakeSupabaseUser; access_token: string } } => {
    fake.session = { user: fake.nextUser, access_token: 'fake-access-token' };
    fake.emit('SIGNED_IN', fake.session);
    return { user: fake.nextUser, session: fake.session };
  };

  const auth = {
    async signInWithOtp(args: unknown) {
      fake.calls.push({ method: 'signInWithOtp', args });
      return { data: { user: null, session: null }, error: take('signInWithOtp') };
    },
    async verifyOtp(args: unknown) {
      fake.calls.push({ method: 'verifyOtp', args });
      const error = take('verifyOtp');
      return error ? { data: { user: null, session: null }, error } : { data: signIn(), error: null };
    },
    async setSession(args: unknown) {
      fake.calls.push({ method: 'setSession', args });
      const error = take('setSession');
      return error ? { data: { user: null, session: null }, error } : { data: signIn(), error: null };
    },
    async getSession() {
      fake.calls.push({ method: 'getSession', args: undefined });
      const error = take('getSession');
      return error ? { data: { session: null }, error } : { data: { session: fake.session }, error: null };
    },
    async signOut(args: unknown) {
      fake.calls.push({ method: 'signOut', args });
      const error = take('signOut');
      if (!error) {
        fake.session = null;
        fake.emit('SIGNED_OUT', null);
      }
      return { error };
    },
    onAuthStateChange(cb: (event: string, session: unknown) => void) {
      listeners.push(cb);
      return { data: { subscription: { unsubscribe() {} } } };
    },
  };

  const functions = {
    async invoke(name: string, options: unknown) {
      fake.calls.push({ method: 'invoke', args: { name, options } });
      const error = take('invoke');
      return error ? { data: null, error } : { data: { sent: true }, error: null };
    },
  };

  fake.client = { auth, functions, from: (table: string) => new FakeQuery(db, table) } as unknown as SupabaseClient;
  return fake;
}
