// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The cloud side of the save system. `CloudSaveStore` is the small per-user contract the sync
 * engine needs. `createDevCloudStore` is a simulated remote kept in a KeyValueStore namespace
 * (`plt.cloud/...`), so sync, fast-forwards and conflicts can be exercised with no backend and no
 * keys; because it normally sits in localStorage it shares that ~5 MB quota, and a failed write
 * simply surfaces as a sync error. The real backend lives in supabaseCloudStore.ts.
 */
import { browserStore, type KeyValueStore } from '../kv';
import { isRecord, safeJsonParse, utf8Length } from '../util';
import { asMigratable } from './migrations';
import { SaveError, newestFirst, parseSummary, splitEnvelope, type SaveEnvelope, type SaveSummary } from './schema';

export interface CloudSaveStore {
  readonly kind: 'dev' | 'supabase';
  list(userId: string): Promise<SaveSummary[]>;
  get(userId: string, id: string): Promise<SaveEnvelope | undefined>;
  /** Stores `env` under (env.userId, env.id), replacing any previous revision. */
  put(env: SaveEnvelope): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}

const PREFIX = 'plt.cloud/';
const userPrefix = (userId: string): string => `${PREFIX}${encodeURIComponent(userId)}/`;
const saveKey = (userId: string, id: string): string => `${userPrefix(userId)}${encodeURIComponent(id)}`;

export function createDevCloudStore(store: KeyValueStore = browserStore()): CloudSaveStore {
  return {
    kind: 'dev',

    async list(userId) {
      const prefix = userPrefix(userId);
      const out: SaveSummary[] = [];
      for (const key of store.keys()) {
        if (!key.startsWith(prefix)) continue;
        const text = store.getItem(key);
        if (text === null) continue;
        const raw = safeJsonParse(text);
        const summary = parseSummary(isRecord(raw) ? { ...raw, sizeBytes: utf8Length(text) } : raw);
        if (summary && summary.userId === userId) out.push(summary);
      }
      return out.sort(newestFirst);
    },

    async get(userId, id) {
      const text = store.getItem(saveKey(userId, id));
      if (text === null) return undefined;
      const raw = safeJsonParse(text);
      if (raw === undefined) throw new SaveError('corrupt', `The cloud copy of save "${id}" is unreadable.`);
      return asMigratable(raw);
    },

    async put(env) {
      // In the cloud a save is by definition in sync with itself.
      const remote: SaveEnvelope = { ...env, syncedRev: env.rev };
      splitEnvelope(remote); // fails early, with a clear SaveError, if the state is not plain JSON
      store.setItem(saveKey(env.userId, env.id), JSON.stringify(remote));
    },

    async delete(userId, id) {
      store.removeItem(saveKey(userId, id));
    },
  };
}
