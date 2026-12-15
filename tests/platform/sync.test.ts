// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Cloud sync between "devices" (separate IndexedDB databases) that share one simulated cloud:
 * push, pull, fast-forward in both directions, conflict detection and the three resolutions,
 * failure handling (errors are reported, never thrown, local data is never lost), the guest rule,
 * and the race where the player saves while a sync is in flight.
 */
import { describe, expect, it } from 'vitest';
import {
  createDevCloudStore,
  createIndexedDbStore,
  createSaveManager,
  createSyncEngine,
  memoryStore,
  type CloudSaveStore,
  type LocalSaveStore,
  type SaveEnvelope,
  type SaveManager,
  type SyncEngine,
} from '../../src/platform';
import { fakeClock, sampleMeta, sampleState, sequenceIds, uniqueDbName, type FakeClock } from './helpers';

const USER = 'dev-3f9a1c2b7d4e5f60';
const GUEST = 'guest-123456789012';

interface Device {
  local: LocalSaveStore;
  saves: SaveManager;
  sync: SyncEngine;
  clock: FakeClock;
}

function device(cloud: CloudSaveStore, name: string, clock: FakeClock = fakeClock()): Device {
  const local = createIndexedDbStore(uniqueDbName(name));
  const saves = createSaveManager({ local, now: clock.now, newId: sequenceIds(`${name}-save`), deviceId: name });
  const sync = createSyncEngine({ local, cloud, newId: sequenceIds(`${name}-copy`) });
  return { local, saves, sync, clock };
}

function manual(d: Device, name: string, marker: number, id?: string): Promise<SaveEnvelope> {
  return d.saves.save({ userId: USER, id, kind: 'manual', name, meta: sampleMeta({ gameDay: marker }), state: sampleState(marker) });
}

/** Wraps a cloud store so individual operations can be made to fail or observed. */
function flaky(inner: CloudSaveStore): CloudSaveStore & { fail: Set<'list' | 'get' | 'put'>; calls: string[]; beforePut: (() => Promise<void>) | null } {
  const fail = new Set<'list' | 'get' | 'put'>();
  const calls: string[] = [];
  const wrapper = {
    kind: inner.kind,
    fail,
    calls,
    beforePut: null as (() => Promise<void>) | null,
    async list(userId: string) {
      calls.push('list');
      if (fail.has('list')) throw new Error('network down');
      return inner.list(userId);
    },
    async get(userId: string, id: string) {
      calls.push('get');
      if (fail.has('get')) throw new Error('network down');
      return inner.get(userId, id);
    },
    async put(env: SaveEnvelope) {
      calls.push('put');
      if (wrapper.beforePut) await wrapper.beforePut();
      if (fail.has('put')) throw new Error('quota exceeded upstream');
      return inner.put(env);
    },
    async delete(userId: string, id: string) {
      calls.push('delete');
      return inner.delete(userId, id);
    },
  };
  return wrapper;
}

/** Two devices in sync on one save, then both edit it without syncing in between. */
async function diverged(laterEdit: 'a' | 'b'): Promise<{ cloud: CloudSaveStore; a: Device; b: Device; id: string }> {
  const cloud = createDevCloudStore(memoryStore());
  const a = device(cloud, 'a');
  const b = device(cloud, 'b');
  const { id } = await manual(a, 'Shared game', 1);
  await a.sync.sync(USER);
  await b.sync.sync(USER);

  a.clock.advance(laterEdit === 'a' ? 120_000 : 60_000);
  b.clock.advance(laterEdit === 'b' ? 120_000 : 60_000);
  await manual(a, 'Shared game', 2, id); // device A plays on
  await manual(b, 'Shared game', 3, id); // device B plays on too
  expect((await a.sync.sync(USER)).pushed).toEqual([id]); // A reaches the cloud first
  return { cloud, a, b, id };
}

describe('sync', () => {
  it('pushes a save that only exists locally', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const saved = await manual(a, 'Local only', 1);

    const result = await a.sync.sync(USER);
    expect(result).toEqual({ pushed: [saved.id], pulled: [], conflicts: [], errors: [] });

    const remote = await cloud.get(USER, saved.id);
    expect(remote?.state).toEqual(sampleState(1));
    expect(remote).toMatchObject({ id: saved.id, rev: 1, syncedRev: 1, userId: USER });
    expect((await a.local.get(saved.id))?.syncedRev).toBe(1);
    expect((await cloud.list(USER)).map((s) => s.id)).toEqual([saved.id]);

    // A second sync has nothing to do.
    expect(await a.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
  });

  it('pulls a save that only exists in the cloud', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const b = device(cloud, 'b');
    const saved = await manual(a, 'From device A', 5);
    await a.sync.sync(USER);

    const result = await b.sync.sync(USER);
    expect(result).toEqual({ pushed: [], pulled: [saved.id], conflicts: [], errors: [] });
    const pulled = await b.saves.load(saved.id);
    expect(pulled.state).toEqual(sampleState(5));
    expect(pulled).toMatchObject({ name: 'From device A', rev: 1, syncedRev: 1, deviceId: 'a' });
    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
  });

  it('fast-forwards the cloud when only this device changed', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const { id } = await manual(a, 'Game', 1);
    await a.sync.sync(USER);

    a.clock.advance(60_000);
    await manual(a, 'Game', 2, id);
    expect(await a.local.get(id)).toMatchObject({ rev: 2, syncedRev: 1 });

    expect(await a.sync.sync(USER)).toEqual({ pushed: [id], pulled: [], conflicts: [], errors: [] });
    expect(await cloud.get(USER, id)).toMatchObject({ rev: 2, state: sampleState(2) });
    expect(await a.local.get(id)).toMatchObject({ rev: 2, syncedRev: 2 });
  });

  it('fast-forwards this device when only the cloud changed', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const b = device(cloud, 'b');
    const { id } = await manual(a, 'Game', 1);
    await a.sync.sync(USER);
    await b.sync.sync(USER);

    a.clock.advance(60_000);
    await manual(a, 'Game', 2, id);
    await a.sync.sync(USER);

    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [id], conflicts: [], errors: [] });
    expect(await b.local.get(id)).toMatchObject({ rev: 2, syncedRev: 2, state: sampleState(2) });
  });

  it('handles several saves in one pass', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const b = device(cloud, 'b');
    const fromA = await manual(a, 'A1', 1);
    const fromB = await manual(b, 'B1', 2);
    await a.sync.sync(USER);
    const result = await b.sync.sync(USER);
    expect(result.pushed).toEqual([fromB.id]);
    expect(result.pulled).toEqual([fromA.id]);
    expect((await b.saves.list(USER)).map((s) => s.name).sort()).toEqual(['A1', 'B1']);
    expect((await cloud.list(USER)).map((s) => s.name).sort()).toEqual(['A1', 'B1']);
  });

  it('detects a conflict when both sides changed, and overwrites nothing', async () => {
    const { cloud, b, id } = await diverged('b');

    const result = await b.sync.sync(USER);
    expect(result.pushed).toEqual([]);
    expect(result.pulled).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
    const conflict = result.conflicts[0];
    expect(conflict).toMatchObject({ id, newer: 'local' }); // device B saved later
    expect(conflict?.local).toMatchObject({ rev: 2, syncedRev: 1, deviceId: 'b' });
    expect(conflict?.cloud).toMatchObject({ rev: 2, deviceId: 'a' });
    expect(conflict?.local.meta.gameDay).toBe(3);
    expect(conflict?.cloud.meta.gameDay).toBe(2);
    expect(conflict?.local).not.toHaveProperty('state');

    // No automatic overwrite on either side; the conflict is reported again until resolved.
    expect((await b.local.get(id))?.state).toEqual(sampleState(3));
    expect((await cloud.get(USER, id))?.state).toEqual(sampleState(2));
    expect((await b.sync.sync(USER)).conflicts).toHaveLength(1);
  });

  it('marks the cloud as newer when the cloud copy has the later timestamp', async () => {
    const { b } = await diverged('a');
    const result = await b.sync.sync(USER);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]?.newer).toBe('cloud');
  });

  it('treats a never-synced local save with a cloud twin of different content as a conflict', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const b = device(cloud, 'b');
    await manual(a, 'Slot', 1, 'shared-slot');
    await a.sync.sync(USER);
    b.clock.advance(5000);
    await manual(b, 'Slot', 2, 'shared-slot'); // same id, created independently
    const result = await b.sync.sync(USER);
    expect(result.conflicts.map((c) => c.id)).toEqual(['shared-slot']);
    expect(result.pushed).toEqual([]);
  });

  it('recognises identical copies that were never marked as synced', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    const saved = await manual(a, 'Game', 1);
    await a.sync.sync(USER);
    // Same save arrives on device B out of band (file import keeps id, rev and timestamp).
    const b = device(cloud, 'b');
    await b.saves.importJson(await a.saves.exportJson(saved.id), USER);
    expect((await b.local.get(saved.id))?.syncedRev).toBeNull();

    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
    expect((await b.local.get(saved.id))?.syncedRev).toBe(1);
  });

  it('resolve("local") pushes the local version over the cloud', async () => {
    const { cloud, a, b, id } = await diverged('b');
    const [conflict] = (await b.sync.sync(USER)).conflicts;
    if (!conflict) throw new Error('expected a conflict');

    await b.sync.resolve(conflict, 'local');
    const remote = await cloud.get(USER, id);
    expect(remote?.state).toEqual(sampleState(3));
    expect(remote?.rev).toBeGreaterThan(Math.max(conflict.local.rev, conflict.cloud.rev));
    expect((await b.local.get(id))?.state).toEqual(sampleState(3));
    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });

    // The other device, which had not changed since its push, now simply receives the winner.
    expect(await a.sync.sync(USER)).toEqual({ pushed: [], pulled: [id], conflicts: [], errors: [] });
    expect((await a.local.get(id))?.state).toEqual(sampleState(3));
  });

  it('resolve("cloud") overwrites the local version with the cloud one', async () => {
    const { cloud, b, id } = await diverged('b');
    const [conflict] = (await b.sync.sync(USER)).conflicts;
    if (!conflict) throw new Error('expected a conflict');

    await b.sync.resolve(conflict, 'cloud');
    const local = await b.local.get(id);
    expect(local?.state).toEqual(sampleState(2));
    expect(local).toMatchObject({ rev: 2, syncedRev: 2, deviceId: 'a' });
    expect((await cloud.get(USER, id))?.state).toEqual(sampleState(2));
    expect(await b.saves.list(USER)).toHaveLength(1);
    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
  });

  it('resolve("both") keeps the cloud version in place and the local version as a pushed copy', async () => {
    const { cloud, a, b, id } = await diverged('b');
    const [conflict] = (await b.sync.sync(USER)).conflicts;
    if (!conflict) throw new Error('expected a conflict');

    await b.sync.resolve(conflict, 'both');

    // Original id: the cloud version.
    expect(await b.local.get(id)).toMatchObject({ name: 'Shared game', state: sampleState(2), syncedRev: 2 });
    // New id: the local version, renamed, and already uploaded.
    const all = await b.saves.list(USER);
    expect(all).toHaveLength(2);
    const copy = all.find((s) => s.id !== id);
    expect(copy).toMatchObject({ id: 'b-copy-1', name: 'Shared game (local copy)', kind: 'manual' });
    expect((await b.local.get('b-copy-1'))?.state).toEqual(sampleState(3));
    expect((await b.local.get('b-copy-1'))?.syncedRev).toBe(copy?.rev);
    expect((await cloud.get(USER, 'b-copy-1'))?.state).toEqual(sampleState(3));
    expect((await cloud.get(USER, id))?.state).toEqual(sampleState(2));
    expect((await cloud.list(USER)).map((s) => s.id).sort()).toEqual([id, 'b-copy-1'].sort());

    expect(await b.sync.sync(USER)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
    // Device A ends up with both as well.
    expect(await a.sync.sync(USER)).toEqual({ pushed: [], pulled: ['b-copy-1'], conflicts: [], errors: [] });
  });

  it('reports a cloud outage in errors, never throws, and leaves local saves intact', async () => {
    const cloud = flaky(createDevCloudStore(memoryStore()));
    const a = device(cloud, 'a');
    const saved = await manual(a, 'Precious', 1);
    const before = await a.local.get(saved.id);

    cloud.fail.add('list');
    const down = await a.sync.sync(USER);
    expect(down.pushed).toEqual([]);
    expect(down.pulled).toEqual([]);
    expect(down.conflicts).toEqual([]);
    expect(down.errors).toHaveLength(1);
    expect(down.errors[0]).toContain('network down');
    expect(await a.local.get(saved.id)).toEqual(before);

    // The listing works but the upload fails: still no throw, still unsynced and untouched locally.
    cloud.fail.clear();
    cloud.fail.add('put');
    const partial = await a.sync.sync(USER);
    expect(partial.pushed).toEqual([]);
    expect(partial.errors).toHaveLength(1);
    expect(partial.errors[0]).toContain(saved.id);
    expect(partial.errors[0]).toContain('quota exceeded upstream');
    expect(await a.local.get(saved.id)).toEqual(before);

    // Once the cloud is back the pending save goes up.
    cloud.fail.clear();
    expect(await a.sync.sync(USER)).toEqual({ pushed: [saved.id], pulled: [], conflicts: [], errors: [] });
  });

  it('a failed download does not damage the local copy and other saves still sync', async () => {
    const shared = createDevCloudStore(memoryStore());
    const a = device(shared, 'a');
    const { id } = await manual(a, 'Game', 1);
    await a.sync.sync(USER);

    const cloud = flaky(shared);
    const b = device(cloud, 'b');
    await b.sync.sync(USER);
    a.clock.advance(1000);
    await manual(a, 'Game', 2, id);
    await a.sync.sync(USER);
    const mine = await manual(b, 'B only', 9);

    cloud.fail.add('get');
    const result = await b.sync.sync(USER);
    expect(result.pulled).toEqual([]);
    expect(result.pushed).toEqual([mine.id]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain(id);
    expect((await b.local.get(id))?.state).toEqual(sampleState(1)); // still the last good copy
  });

  it('a failing local store is reported, not thrown', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const broken: LocalSaveStore = {
      list: () => Promise.reject(new Error('IndexedDB blocked')),
      get: () => Promise.resolve(undefined),
      put: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    };
    const result = await createSyncEngine({ local: broken, cloud }).sync(USER);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('IndexedDB blocked');
  });

  it('resolve() rejects when the cloud is unreachable and changes nothing locally', async () => {
    const shared = createDevCloudStore(memoryStore());
    const a = device(shared, 'a');
    const cloud = flaky(shared);
    const b = device(cloud, 'b');
    const { id } = await manual(a, 'Shared game', 1);
    await a.sync.sync(USER);
    await b.sync.sync(USER);
    a.clock.advance(1000);
    b.clock.advance(2000);
    await manual(a, 'Shared game', 2, id);
    await manual(b, 'Shared game', 3, id);
    await a.sync.sync(USER);
    const [conflict] = (await b.sync.sync(USER)).conflicts;
    if (!conflict) throw new Error('expected a conflict');
    const before = await b.local.get(id);

    cloud.fail.add('get');
    cloud.fail.add('put');
    for (const choice of ['local', 'cloud', 'both'] as const) {
      await expect(b.sync.resolve(conflict, choice)).rejects.toThrow();
      expect(await b.local.get(id)).toEqual(before);
      expect(await b.saves.list(USER)).toHaveLength(1);
    }
    cloud.fail.clear();
    expect((await b.sync.sync(USER)).conflicts).toHaveLength(1); // still there to be resolved
  });

  it('guests never sync', async () => {
    const cloud = flaky(createDevCloudStore(memoryStore()));
    const a = device(cloud, 'a');
    const saved = await a.saves.save({ userId: GUEST, kind: 'manual', name: 'Guest game', meta: sampleMeta(), state: sampleState() });

    expect(await a.sync.sync(GUEST)).toEqual({ pushed: [], pulled: [], conflicts: [], errors: [] });
    expect(cloud.calls).toEqual([]); // the cloud was not even contacted
    expect(await cloud.list(GUEST)).toEqual([]);
    expect((await a.local.get(saved.id))?.syncedRev).toBeNull();
  });

  it('only syncs the requested user', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    await manual(a, 'Mine', 1);
    const theirs = await a.saves.save({ userId: 'dev-someone-else', kind: 'manual', name: 'Theirs', meta: sampleMeta(), state: {} });
    await a.sync.sync(USER);
    expect(await cloud.list('dev-someone-else')).toEqual([]);
    expect((await a.local.get(theirs.id))?.syncedRev).toBeNull();
  });

  it('does not overwrite a save made while the upload was in flight', async () => {
    const cloud = flaky(createDevCloudStore(memoryStore()));
    const a = device(cloud, 'a');
    const { id } = await manual(a, 'Game', 1);

    // The player saves again at the worst possible moment: after sync read rev 1, before it finishes.
    cloud.beforePut = async () => {
      cloud.beforePut = null;
      a.clock.advance(1000);
      await manual(a, 'Game', 2, id);
    };
    expect((await a.sync.sync(USER)).pushed).toEqual([id]);

    const local = await a.local.get(id);
    expect(local).toMatchObject({ rev: 2, syncedRev: 1 }); // the newer save survived
    expect(local?.state).toEqual(sampleState(2));
    expect((await cloud.get(USER, id))?.rev).toBe(1);

    // And the next sync uploads it as an ordinary fast-forward.
    expect(await a.sync.sync(USER)).toEqual({ pushed: [id], pulled: [], conflicts: [], errors: [] });
    expect((await cloud.get(USER, id))?.state).toEqual(sampleState(2));
  });

  it('does not overwrite a save made while a download was in flight', async () => {
    const shared = createDevCloudStore(memoryStore());
    const a = device(shared, 'a');
    const { id } = await manual(a, 'Game', 1);
    await a.sync.sync(USER);

    const b = device(shared, 'b');
    await b.sync.sync(USER);
    a.clock.advance(1000);
    await manual(a, 'Game', 2, id);
    await a.sync.sync(USER);

    // Device B saves between the moment sync decided to pull and the moment it would write.
    const racing: CloudSaveStore = {
      kind: shared.kind,
      list: (u) => shared.list(u),
      put: (e) => shared.put(e),
      delete: (u, i) => shared.delete(u, i),
      async get(u, i) {
        b.clock.advance(5000);
        await manual(b, 'Game', 3, id);
        return shared.get(u, i);
      },
    };
    const engine = createSyncEngine({ local: b.local, cloud: racing });
    const result = await engine.sync(USER);
    expect(result.pulled).toEqual([]);
    expect((await b.local.get(id))?.state).toEqual(sampleState(3)); // B's save was not clobbered

    // The next pass sees it for what it is: both sides changed.
    expect((await b.sync.sync(USER)).conflicts.map((c) => c.id)).toEqual([id]);
  });

  it('runs overlapping sync calls one after another', async () => {
    const cloud = flaky(createDevCloudStore(memoryStore()));
    const a = device(cloud, 'a');
    const { id } = await manual(a, 'Game', 1);
    const [first, second] = await Promise.all([a.sync.sync(USER), a.sync.sync(USER)]);
    expect(first.pushed).toEqual([id]);
    expect(second.pushed).toEqual([]);
    expect(cloud.calls.filter((c) => c === 'put')).toHaveLength(1);
  });

  it('syncs rotating autosaves without resurrecting old ones', async () => {
    const cloud = createDevCloudStore(memoryStore());
    const a = device(cloud, 'a');
    for (let n = 1; n <= 8; n++) {
      a.clock.advance(60_000);
      await a.saves.autosave({ userId: USER, meta: sampleMeta({ gameDay: n }), state: sampleState(n) });
      const result = await a.sync.sync(USER);
      expect(result.pulled).toEqual([]); // nothing ever comes back from the cloud
      expect(result.conflicts).toEqual([]);
      expect(result.errors).toEqual([]);
    }
    expect((await a.saves.list(USER)).map((s) => s.meta.gameDay)).toEqual([8, 7, 6]);
    expect((await cloud.list(USER)).map((s) => s.meta.gameDay)).toEqual([8, 7, 6]);

    // A second device picks up exactly those three and keeps rotating in the same slots.
    const b = device(cloud, 'b', fakeClock(a.clock.now()));
    expect((await b.sync.sync(USER)).pulled).toHaveLength(3);
    b.clock.advance(60_000);
    await b.saves.autosave({ userId: USER, meta: sampleMeta({ gameDay: 9 }), state: sampleState(9) });
    expect((await b.sync.sync(USER)).conflicts).toEqual([]);
    expect((await cloud.list(USER)).map((s) => s.meta.gameDay)).toEqual([9, 8, 7]);
    expect((await a.sync.sync(USER)).pulled).toHaveLength(1);
    expect((await a.saves.list(USER)).map((s) => s.meta.gameDay)).toEqual([9, 8, 7]);
  });
});

describe('dev cloud store', () => {
  it('is isolated per user and survives being re-created over the same KeyValueStore', async () => {
    const kv = memoryStore();
    const cloud = createDevCloudStore(kv);
    expect(cloud.kind).toBe('dev');
    const a = device(cloud, 'a');
    const saved = await manual(a, 'Game', 1);
    await a.sync.sync(USER);

    const again = createDevCloudStore(kv);
    expect((await again.list(USER)).map((s) => s.id)).toEqual([saved.id]);
    expect(await again.list('dev-someone-else')).toEqual([]);
    expect(await again.get('dev-someone-else', saved.id)).toBeUndefined();
    expect(kv.keys().every((k) => k.startsWith('plt.cloud/'))).toBe(true);

    await again.delete(USER, saved.id);
    expect(await cloud.list(USER)).toEqual([]);
    expect(await cloud.get(USER, saved.id)).toBeUndefined();
  });

  it('skips unreadable entries when listing and reports them when fetched', async () => {
    const kv = memoryStore();
    const cloud = createDevCloudStore(kv);
    kv.setItem(`plt.cloud/${encodeURIComponent(USER)}/broken`, '{not json');
    expect(await cloud.list(USER)).toEqual([]);
    await expect(cloud.get(USER, 'broken')).rejects.toMatchObject({ code: 'corrupt' });
  });
});
