// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The save system without the cloud: IndexedDB round trips (fake-indexeddb), the SaveManager
 * (slots, rev/timestamp bookkeeping, autosave rotation, latest), schema migrations and the
 * 'too-new' guard, and JSON export / import including corrupt input and id collisions.
 */
import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  SaveError,
  createIndexedDbStore,
  createSaveManager,
  migrateEnvelope,
  registerMigration,
  type Migration,
  type SaveEnvelope,
  type SaveManager,
} from '../../src/platform';
import { markSynced, updateSave, type LocalSaveStore } from '../../src/platform/saves/localStore';
import { fakeClock, sampleMeta, sampleState, sequenceIds, uniqueDbName, type FakeClock } from './helpers';

const USER = 'dev-user-a';
const OTHER_USER = 'dev-user-b';

function envelope(overrides: Partial<SaveEnvelope> = {}): SaveEnvelope {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'save-1',
    userId: USER,
    kind: 'manual',
    name: 'My first grid',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:30:00.000Z',
    rev: 3,
    syncedRev: 2,
    deviceId: 'device-test',
    meta: sampleMeta(),
    state: sampleState(),
    ...overrides,
  };
}

function setup(clock: FakeClock = fakeClock()): { local: LocalSaveStore; saves: SaveManager; clock: FakeClock } {
  const local = createIndexedDbStore(uniqueDbName());
  const saves = createSaveManager({ local, now: clock.now, newId: sequenceIds('save'), deviceId: 'device-test' });
  return { local, saves, clock };
}

async function saveErrorCode(rejection: Promise<unknown>): Promise<string> {
  const err = await rejection.then(
    () => {
      throw new Error('expected the call to reject');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(SaveError);
  return (err as SaveError).code;
}

describe('IndexedDB store', () => {
  it('round-trips an envelope: put, get, list, delete', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    const original = envelope();

    await store.put(original);
    const loaded = await store.get(original.id);
    expect(loaded).toEqual(original);
    expect(loaded).not.toBe(original);
    // Spot-check the deep parts explicitly: nested arrays and numbers survive exactly.
    const state = loaded?.state as ReturnType<typeof sampleState>;
    expect(state.grid).toEqual([
      [0, 1, 2, 3],
      [4, 5.5, -6, 7e-3],
      [[1, [2, [3, [4]]]], [], [null]],
    ]);
    expect(state.rngState).toEqual([123456789, 362436069, 521288629, 88675123]);
    expect(state.cash).toBe(1_250_000.5);

    const listed = await store.list(USER);
    expect(listed).toHaveLength(1);
    const { state: _state, ...header } = original;
    expect(listed[0]).toMatchObject(header);
    expect(listed[0]).not.toHaveProperty('state');
    expect(listed[0]?.sizeBytes).toBeGreaterThan(JSON.stringify(original.state).length - 1);

    await store.delete(original.id);
    expect(await store.get(original.id)).toBeUndefined();
    expect(await store.list(USER)).toEqual([]);
  });

  it('persists across store instances on the same database', async () => {
    const name = uniqueDbName();
    await createIndexedDbStore(name).put(envelope());
    expect(await createIndexedDbStore(name).get('save-1')).toEqual(envelope());
  });

  it('lists only the requested user, newest first, and overwrites by id', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    await store.put(envelope({ id: 'old', updatedAt: '2026-01-01T00:00:00.000Z' }));
    await store.put(envelope({ id: 'new', updatedAt: '2026-01-03T00:00:00.000Z' }));
    await store.put(envelope({ id: 'mid', updatedAt: '2026-01-02T00:00:00.000Z' }));
    await store.put(envelope({ id: 'theirs', userId: OTHER_USER }));
    expect((await store.list(USER)).map((s) => s.id)).toEqual(['new', 'mid', 'old']);
    expect((await store.list(OTHER_USER)).map((s) => s.id)).toEqual(['theirs']);
    expect(await store.list('nobody')).toEqual([]);

    await store.put(envelope({ id: 'old', rev: 9, state: { replaced: true } }));
    const replaced = await store.get('old');
    expect(replaced?.rev).toBe(9);
    expect(replaced?.state).toEqual({ replaced: true });
    expect(await store.list(USER)).toHaveLength(3);
  });

  it('delete of an unknown id is a no-op and get of an unknown id is undefined', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    await expect(store.delete('missing')).resolves.toBeUndefined();
    expect(await store.get('missing')).toBeUndefined();
  });

  it('refuses a state that is not plain JSON instead of storing something unloadable', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(await saveErrorCode(store.put(envelope({ state: circular })))).toBe('unknown');
    expect(await saveErrorCode(store.put(envelope({ state: undefined })))).toBe('unknown');
    expect(await store.list(USER)).toEqual([]);
  });

  it('update() reads and writes in one step, and writes nothing when the decision is null or throws', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    await store.put(envelope({ rev: 1, syncedRev: null }));

    const seen: Array<number | undefined> = [];
    const written = await updateSave(store, 'save-1', (current) => {
      seen.push(current?.rev);
      return envelope({ rev: 2, syncedRev: null, state: { v: 2 } });
    });
    expect(seen).toEqual([1]);
    expect(written?.rev).toBe(2);
    expect((await store.get('save-1'))?.state).toEqual({ v: 2 });

    expect(await updateSave(store, 'save-1', () => null)).toBeNull();
    await expect(
      updateSave(store, 'save-1', () => {
        throw new SaveError('not-found', 'nope');
      }),
    ).rejects.toMatchObject({ code: 'not-found' });
    expect((await store.get('save-1'))?.rev).toBe(2);

    expect(await updateSave(store, 'brand-new', (current) => (current ? null : envelope({ id: 'brand-new' })))).toMatchObject({ id: 'brand-new' });
  });

  it('markSynced() changes only syncedRev', async () => {
    const store = createIndexedDbStore(uniqueDbName());
    const original = envelope({ rev: 4, syncedRev: 1 });
    await store.put(original);
    expect(await markSynced(store, original.id, 4)).toBe(true);
    expect(await store.get(original.id)).toEqual({ ...original, syncedRev: 4 });
    expect(await markSynced(store, 'missing', 1)).toBe(false);
  });

  it('the non-atomic fallbacks behave the same on a plain LocalSaveStore', async () => {
    const idb = createIndexedDbStore(uniqueDbName());
    const plain: LocalSaveStore = { list: (u) => idb.list(u), get: (id) => idb.get(id), put: (e) => idb.put(e), delete: (id) => idb.delete(id) };
    await plain.put(envelope({ rev: 1, syncedRev: null }));
    expect(await markSynced(plain, 'save-1', 1)).toBe(true);
    expect((await plain.get('save-1'))?.syncedRev).toBe(1);
    expect(await markSynced(plain, 'missing', 1)).toBe(false);
    const written = await updateSave(plain, 'save-1', (current) => envelope({ rev: (current?.rev ?? 0) + 1 }));
    expect(written?.rev).toBe(2);
    expect(await updateSave(plain, 'save-1', () => null)).toBeNull();
    expect((await plain.get('save-1'))?.rev).toBe(2);
  });
});

describe('SaveManager', () => {
  it('saves and loads a game, deep-equal on state and meta', async () => {
    const { saves, clock } = setup();
    const saved = await saves.save({ userId: USER, kind: 'manual', name: 'Slot A', meta: sampleMeta(), state: sampleState(7) });

    expect(saved).toMatchObject({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'save-1',
      userId: USER,
      kind: 'manual',
      name: 'Slot A',
      rev: 1,
      syncedRev: null,
      deviceId: 'device-test',
      createdAt: new Date(clock.now()).toISOString(),
      updatedAt: new Date(clock.now()).toISOString(),
    });

    const loaded = await saves.load(saved.id);
    expect(loaded).toEqual(saved);
    expect(loaded.state).toEqual(sampleState(7));
    expect(loaded.meta).toEqual(sampleMeta());
  });

  it('bumps rev and updatedAt on every save of the same id and keeps createdAt', async () => {
    const { saves, clock } = setup();
    const first = await saves.save({ userId: USER, kind: 'manual', name: 'Slot A', meta: sampleMeta(), state: sampleState(1) });
    clock.advance(90_000);
    const second = await saves.save({ userId: USER, id: first.id, kind: 'manual', name: 'Slot A (later)', meta: sampleMeta({ gameDay: 50 }), state: sampleState(2) });

    expect(second.id).toBe(first.id);
    expect(second.rev).toBe(2);
    expect(second.createdAt).toBe(first.createdAt);
    expect(Date.parse(second.updatedAt) - Date.parse(first.updatedAt)).toBe(90_000);
    expect(second.name).toBe('Slot A (later)');

    // Even if the clock stands still (or runs backwards) the timestamp still moves forward.
    const third = await saves.save({ userId: USER, id: first.id, kind: 'manual', name: 'Slot A', meta: sampleMeta(), state: sampleState(3) });
    clock.advance(-3_600_000);
    const fourth = await saves.save({ userId: USER, id: first.id, kind: 'manual', name: 'Slot A', meta: sampleMeta(), state: sampleState(4) });
    expect([third.rev, fourth.rev]).toEqual([3, 4]);
    expect(Date.parse(third.updatedAt)).toBeGreaterThan(Date.parse(second.updatedAt));
    expect(Date.parse(fourth.updatedAt)).toBeGreaterThan(Date.parse(third.updatedAt));

    expect((await saves.load(first.id)).state).toEqual(sampleState(4));
    expect(await saves.list(USER)).toHaveLength(1);
  });

  it('keeps syncedRev across saves so sync can tell what changed', async () => {
    const { saves, local } = setup();
    const first = await saves.save({ userId: USER, kind: 'manual', name: 'A', meta: sampleMeta(), state: sampleState() });
    await markSynced(local, first.id, 1);
    const second = await saves.save({ userId: USER, id: first.id, kind: 'manual', name: 'A', meta: sampleMeta(), state: sampleState() });
    expect(second).toMatchObject({ rev: 2, syncedRev: 1 });
  });

  it('concurrent saves to one id each get their own rev', async () => {
    const { saves } = setup();
    const input = { userId: USER, id: 'slot', kind: 'manual' as const, name: 'A', meta: sampleMeta() };
    const results = await Promise.all([1, 2, 3, 4].map((n) => saves.save({ ...input, state: sampleState(n) })));
    expect(results.map((r) => r.rev)).toEqual([1, 2, 3, 4]);
    expect((await saves.load('slot')).state).toEqual(sampleState(4));
  });

  it('creates a save under a caller-chosen id and refuses to overwrite another player\'s save', async () => {
    const { saves } = setup();
    const mine = await saves.save({ userId: USER, id: 'quick-slot', kind: 'manual', name: 'Quick', meta: sampleMeta(), state: sampleState() });
    expect(mine).toMatchObject({ id: 'quick-slot', rev: 1 });
    expect(await saveErrorCode(saves.save({ userId: OTHER_USER, id: 'quick-slot', kind: 'manual', name: 'Hijack', meta: sampleMeta(), state: {} }))).toBe('not-found');
    expect((await saves.load('quick-slot')).userId).toBe(USER);
  });

  it('load of an unknown id throws SaveError("not-found")', async () => {
    const { saves } = setup();
    expect(await saveErrorCode(saves.load('missing'))).toBe('not-found');
  });

  it('sanitises non-finite numbers in meta so the save stays loadable', async () => {
    const { saves } = setup();
    const saved = await saves.save({ userId: USER, kind: 'manual', name: 'NaN', meta: sampleMeta({ cash: Number.NaN, vp: Number.POSITIVE_INFINITY }), state: {} });
    const loaded = await saves.load(saved.id);
    expect(loaded.meta).toMatchObject({ cash: 0, vp: 0 });
  });

  it('autosave rotation keeps exactly 3 autosaves and never touches manual saves', async () => {
    const { saves, clock } = setup();
    const manual = await saves.save({ userId: USER, kind: 'manual', name: 'Keep me', meta: sampleMeta(), state: sampleState(100) });

    const written: SaveEnvelope[] = [];
    for (let n = 1; n <= 7; n++) {
      clock.advance(60_000);
      written.push(await saves.autosave({ userId: USER, meta: sampleMeta({ gameDay: n }), state: sampleState(n) }));
      const autos = (await saves.list(USER)).filter((s) => s.kind === 'auto');
      expect(autos).toHaveLength(Math.min(n, 3));
    }

    const autos = (await saves.list(USER)).filter((s) => s.kind === 'auto');
    expect(autos).toHaveLength(3);
    // The three newest snapshots survive, newest first.
    expect(autos.map((s) => s.meta.gameDay)).toEqual([7, 6, 5]);
    for (const s of autos) expect((await saves.load(s.id)).state).toEqual(sampleState(s.meta.gameDay));
    // Slots are recycled, not deleted and re-created: three distinct ids were ever used.
    expect(new Set(written.map((w) => w.id)).size).toBe(3);
    expect(written[6]?.rev).toBe(3);

    expect((await saves.load(manual.id)).state).toEqual(sampleState(100));
    expect(await saves.list(USER)).toHaveLength(4);
  });

  it('autosaves are per user and honour a custom slot count', async () => {
    const clock = fakeClock();
    const local = createIndexedDbStore(uniqueDbName());
    const saves = createSaveManager({ local, now: clock.now, deviceId: 'device-test', autosaveSlots: 2 });
    for (let n = 1; n <= 4; n++) {
      clock.advance(1000);
      await saves.autosave({ userId: USER, meta: sampleMeta({ gameDay: n }), state: { n } });
      await saves.autosave({ userId: OTHER_USER, meta: sampleMeta({ gameDay: n * 10 }), state: { n } });
    }
    expect((await saves.list(USER)).map((s) => s.meta.gameDay)).toEqual([4, 3]);
    expect((await saves.list(OTHER_USER)).map((s) => s.meta.gameDay)).toEqual([40, 30]);
  });

  it('autosave never overwrites a manual save that happens to occupy a slot id', async () => {
    const { saves, clock } = setup();
    const first = await saves.autosave({ userId: USER, meta: sampleMeta(), state: { n: 1 } });
    // The player promotes that autosave to a manual save in place.
    await saves.save({ userId: USER, id: first.id, kind: 'manual', name: 'Promoted', meta: sampleMeta(), state: { promoted: true } });
    for (let n = 2; n <= 6; n++) {
      clock.advance(1000);
      await saves.autosave({ userId: USER, meta: sampleMeta(), state: { n } });
    }
    expect((await saves.load(first.id)).state).toEqual({ promoted: true });
    expect((await saves.list(USER)).filter((s) => s.kind === 'auto')).toHaveLength(3);
  });

  it('trims surplus autosaves created outside autosave()', async () => {
    const { saves, clock } = setup();
    for (let n = 1; n <= 5; n++) {
      clock.advance(1000);
      await saves.save({ userId: USER, kind: 'auto', name: 'Stray', meta: sampleMeta({ gameDay: n }), state: { n } });
    }
    clock.advance(1000);
    await saves.autosave({ userId: USER, meta: sampleMeta({ gameDay: 6 }), state: { n: 6 } });
    expect((await saves.list(USER)).map((s) => s.meta.gameDay)).toEqual([6, 5, 4]);
  });

  it('latest() returns the most recently written save of any kind', async () => {
    const { saves, clock } = setup();
    expect(await saves.latest(USER)).toBeUndefined();
    const a = await saves.save({ userId: USER, kind: 'manual', name: 'A', meta: sampleMeta(), state: {} });
    clock.advance(1000);
    const auto = await saves.autosave({ userId: USER, meta: sampleMeta(), state: {} });
    expect((await saves.latest(USER))?.id).toBe(auto.id);
    clock.advance(1000);
    await saves.save({ userId: USER, id: a.id, kind: 'manual', name: 'A', meta: sampleMeta(), state: {} });
    const latest = await saves.latest(USER);
    expect(latest?.id).toBe(a.id);
    expect(latest).not.toHaveProperty('state');
    expect(await saves.latest(OTHER_USER)).toBeUndefined();
  });

  it('list() is newest first and remove() deletes', async () => {
    const { saves, clock } = setup();
    const ids: string[] = [];
    for (const name of ['one', 'two', 'three']) {
      clock.advance(1000);
      ids.push((await saves.save({ userId: USER, kind: 'manual', name, meta: sampleMeta(), state: {} })).id);
    }
    expect((await saves.list(USER)).map((s) => s.name)).toEqual(['three', 'two', 'one']);
    await saves.remove(ids[1] ?? '');
    expect((await saves.list(USER)).map((s) => s.name)).toEqual(['three', 'one']);
    expect(await saveErrorCode(saves.load(ids[1] ?? ''))).toBe('not-found');
    await expect(saves.remove('missing')).resolves.toBeUndefined();
  });
});

describe('migrations', () => {
  function chain(order: string[]): Migration[] {
    return [
      // Deliberately listed out of order: the chain is driven by `from`, not by array position.
      {
        from: 2,
        describe: 'rename state.cash to state.money',
        migrate(env) {
          order.push('2->3');
          const state = env.state as { cash: number; sites: unknown[]; schemaNote: string };
          const { cash, ...rest } = state;
          return { ...env, state: { ...rest, money: cash } };
        },
      },
      {
        from: 1,
        describe: 'add state.sites and a note',
        migrate(env) {
          order.push('1->2');
          const state = env.state as { cash: number };
          return { ...env, state: { ...state, sites: [], schemaNote: 'added in v2' } };
        },
      },
    ];
  }

  it('runs a 1 -> 2 -> 3 chain in order and stamps the new version', () => {
    const order: string[] = [];
    const v1 = envelope({ schemaVersion: 1, state: { cash: 500 } });
    const migrated = migrateEnvelope(v1, chain(order), 3);

    expect(order).toEqual(['1->2', '2->3']);
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.state).toEqual({ money: 500, sites: [], schemaNote: 'added in v2' });
    // Everything else is carried over, and the input is not mutated.
    expect({ ...migrated, schemaVersion: 1, state: null }).toEqual({ ...v1, state: null });
    expect(v1).toEqual(envelope({ schemaVersion: 1, state: { cash: 500 } }));
  });

  it('starts from the envelope\'s own version and is a no-op at the target', () => {
    const order: string[] = [];
    const v2 = envelope({ schemaVersion: 2, state: { cash: 5, sites: [1], schemaNote: 'x' } });
    expect(migrateEnvelope(v2, chain(order), 3).state).toEqual({ money: 5, sites: [1], schemaNote: 'x' });
    expect(order).toEqual(['2->3']);

    const v3 = envelope({ schemaVersion: 3 });
    expect(migrateEnvelope(v3, chain(order), 3)).toBe(v3);
    expect(order).toEqual(['2->3']);
  });

  it('rejects envelopes from a newer build with SaveError("too-new")', () => {
    const fromTheFuture = envelope({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    expect(() => migrateEnvelope(fromTheFuture)).toThrowError(SaveError);
    try {
      migrateEnvelope(fromTheFuture);
      expect.unreachable();
    } catch (err) {
      expect((err as SaveError).code).toBe('too-new');
    }
    expect(() => migrateEnvelope(envelope({ schemaVersion: 4 }), chain([]), 3)).toThrowError(/newer version/);
  });

  it('fails loudly when a step is missing, a migration throws, or the version is nonsense', () => {
    const order: string[] = [];
    const onlyFirst = chain(order).filter((m) => m.from === 1);
    expect(() => migrateEnvelope(envelope({ schemaVersion: 1, state: { cash: 1 } }), onlyFirst, 3)).toThrowError(/No migration is registered from save schema v2/);

    const broken: Migration[] = [
      {
        from: 1,
        describe: 'always fails',
        migrate() {
          throw new Error('boom');
        },
      },
    ];
    try {
      migrateEnvelope(envelope({ schemaVersion: 1 }), broken, 2);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(SaveError);
      expect((err as SaveError).code).toBe('corrupt');
      expect((err as SaveError).message).toContain('boom');
    }

    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => migrateEnvelope(envelope({ schemaVersion: bad }), [], 3)).toThrowError(SaveError);
    }
  });

  it('registerMigration feeds the default chain and rejects duplicates', () => {
    const far = 900; // far above CURRENT_SCHEMA_VERSION so the real chain is unaffected
    registerMigration({ from: far, describe: 'test-only', migrate: (env) => ({ ...env, name: `${env.name}!` }) });
    expect(() => registerMigration({ from: far, describe: 'duplicate', migrate: (env) => env })).toThrowError(/already registered/);
    expect(() => registerMigration({ from: 0, describe: 'bad', migrate: (env) => env })).toThrowError();
    const migrated = migrateEnvelope(envelope({ schemaVersion: far, name: 'Old' }), undefined, far + 1);
    expect(migrated).toMatchObject({ schemaVersion: far + 1, name: 'Old!' });
  });

  it('SaveManager.load migrates an old save and rejects a too-new one', async () => {
    const order: string[] = [];
    const local = createIndexedDbStore(uniqueDbName());
    const saves = createSaveManager({ local, deviceId: 'device-test', migrations: chain(order), schemaVersion: 3 });

    await local.put(envelope({ id: 'old', schemaVersion: 1, state: { cash: 77 } }));
    const loaded = await saves.load('old');
    expect(order).toEqual(['1->2', '2->3']);
    expect(loaded.schemaVersion).toBe(3);
    expect(loaded.state).toEqual({ money: 77, sites: [], schemaNote: 'added in v2' });

    await local.put(envelope({ id: 'future', schemaVersion: 4 }));
    expect(await saveErrorCode(saves.load('future'))).toBe('too-new');

    // A new save written by this "v3 build" is stamped v3.
    expect((await saves.save({ userId: USER, kind: 'manual', name: 'New', meta: sampleMeta(), state: {} })).schemaVersion).toBe(3);
  });
});

describe('export / import', () => {
  it('round-trips through JSON with deep-equal state and meta', async () => {
    const source = setup();
    const meta = sampleMeta({ title: 'Exported Co.', mode: 'real', cash: -4200.75 });
    const saved = await source.saves.save({ userId: USER, kind: 'manual', name: 'Export me', meta, state: sampleState(9) });

    const text = await source.saves.exportJson(saved.id);
    const parsed = JSON.parse(text) as { format: string; exportedAt: string; save: SaveEnvelope };
    expect(parsed.format).toBe('powered-land-save');
    expect(text).toContain('\n  "format": "powered-land-save"'); // pretty-printed
    expect(parsed.save).toEqual(saved);

    // Import on another device, for another player.
    const target = setup();
    const imported = await target.saves.importJson(text, OTHER_USER);
    expect(imported.state).toEqual(sampleState(9));
    expect(imported.meta).toEqual(meta);
    expect(imported).toMatchObject({ id: saved.id, userId: OTHER_USER, name: 'Export me', kind: 'manual', syncedRev: null, rev: saved.rev });

    const reloaded = await target.saves.load(imported.id);
    expect(reloaded.state).toEqual(sampleState(9));
    expect(reloaded.meta).toEqual(meta);
    expect((await target.saves.list(OTHER_USER)).map((s) => s.id)).toEqual([saved.id]);

    // And the re-export of the import carries the same game.
    const again = JSON.parse(await target.saves.exportJson(imported.id)) as { save: SaveEnvelope };
    expect(again.save.state).toEqual(parsed.save.state);
    expect(again.save.meta).toEqual(parsed.save.meta);
  });

  it('gives the import a new id when that id already exists locally', async () => {
    const { saves } = setup();
    const saved = await saves.save({ userId: USER, kind: 'manual', name: 'Original', meta: sampleMeta(), state: sampleState(1) });
    const text = await saves.exportJson(saved.id);
    await saves.save({ userId: USER, id: saved.id, kind: 'manual', name: 'Original', meta: sampleMeta(), state: sampleState(2) });

    const imported = await saves.importJson(text, USER);
    expect(imported.id).not.toBe(saved.id);
    expect(imported.state).toEqual(sampleState(1));
    // The existing save is untouched and both are listed.
    expect((await saves.load(saved.id)).state).toEqual(sampleState(2));
    expect((await saves.list(USER)).map((s) => s.id).sort()).toEqual([saved.id, imported.id].sort());

    // Importing the same file again collides with neither.
    const third = await saves.importJson(text, USER);
    expect(new Set([saved.id, imported.id, third.id]).size).toBe(3);
  });

  it('an imported autosave becomes a manual save and is not rotated away', async () => {
    const source = setup();
    const auto = await source.saves.autosave({ userId: USER, meta: sampleMeta(), state: { from: 'autosave' } });
    const text = await source.saves.exportJson(auto.id);

    const target = setup();
    const imported = await target.saves.importJson(text, USER);
    expect(imported.kind).toBe('manual');
    for (let n = 0; n < 5; n++) {
      target.clock.advance(1000);
      await target.saves.autosave({ userId: USER, meta: sampleMeta(), state: { n } });
    }
    expect((await target.saves.load(imported.id)).state).toEqual({ from: 'autosave' });
  });

  it('rejects corrupt or foreign input with SaveError("corrupt")', async () => {
    const { saves } = setup();
    const good = await saves.exportJson((await saves.save({ userId: USER, kind: 'manual', name: 'A', meta: sampleMeta(), state: {} })).id);
    const wrapper = JSON.parse(good) as { format: string; save: Record<string, unknown> };
    const variants: string[] = [
      '',
      '{"format": "powered-land-save", "save": {', // truncated file
      'not json at all',
      'null',
      '[]',
      JSON.stringify({ some: 'other json' }),
      JSON.stringify({ ...wrapper, format: 'something-else' }),
      JSON.stringify({ format: wrapper.format }),
      JSON.stringify({ format: wrapper.format, save: 'nope' }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, schemaVersion: 'one' } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, rev: 0 } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, id: '' } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, kind: 'cheat' } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, updatedAt: 'yesterday' } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, meta: { title: 'only a title' } } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, meta: { ...(wrapper.save.meta as object), mode: 'sandbox' } } }),
      JSON.stringify({ format: wrapper.format, save: { ...wrapper.save, state: undefined } }),
    ];
    for (const text of variants) {
      expect(await saveErrorCode(saves.importJson(text, USER)), text.slice(0, 60)).toBe('corrupt');
    }
    expect(await saves.list(USER)).toHaveLength(1); // nothing was imported
  });

  it('rejects an export from a newer build with SaveError("too-new")', async () => {
    const { saves } = setup();
    const good = JSON.parse(await saves.exportJson((await saves.save({ userId: USER, kind: 'manual', name: 'A', meta: sampleMeta(), state: {} })).id)) as {
      format: string;
      save: SaveEnvelope;
    };
    const future = JSON.stringify({ ...good, save: { ...good.save, schemaVersion: CURRENT_SCHEMA_VERSION + 1 } });
    expect(await saveErrorCode(saves.importJson(future, USER))).toBe('too-new');
  });

  it('drops unknown fields from an imported envelope', async () => {
    const { saves } = setup();
    const good = JSON.parse(await saves.exportJson((await saves.save({ userId: USER, kind: 'manual', name: 'A', meta: sampleMeta(), state: { ok: true } })).id)) as {
      format: string;
      save: SaveEnvelope;
    };
    const padded = JSON.stringify({ format: good.format, save: { ...good.save, id: 'padded', isAdmin: true, meta: { ...good.save.meta, extra: 'x' } } });
    const imported = await saves.importJson(padded, USER);
    expect(imported).not.toHaveProperty('isAdmin');
    expect(imported.meta).not.toHaveProperty('extra');
    expect(imported.state).toEqual({ ok: true });
  });
});
