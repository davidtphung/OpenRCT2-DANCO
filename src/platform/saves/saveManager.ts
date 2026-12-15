// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The save API the game UI uses: manual slots, rotating autosaves, load with migration, and JSON
 * export / import. Every write goes to the local store first (IndexedDB); the cloud is only ever
 * touched by the sync engine. Each save of an existing id bumps `rev` and `updatedAt` and keeps
 * `syncedRev`, which is exactly the information sync needs to tell "changed here" from "changed
 * there". Autosaves live in a fixed set of per-user slot ids and are recycled oldest-first instead
 * of being deleted, so rotation never produces deletions that a later sync would pull back.
 */
import { browserStore } from '../kv';
import { defaultNewId, isRecord, isoFromMs, safeJsonParse } from '../util';
import { updateSave, type LocalSaveStore } from './localStore';
import { asMigratable, migrateEnvelope, type Migration } from './migrations';
import {
  CURRENT_SCHEMA_VERSION,
  SAVE_FILE_FORMAT,
  SaveError,
  newestFirst,
  parseEnvelope,
  type SaveEnvelope,
  type SaveMeta,
  type SaveSummary,
} from './schema';

export interface SaveInput {
  userId: string;
  /** Omit to create a new save; pass an existing id to overwrite that slot. */
  id?: string;
  kind: 'auto' | 'manual';
  name: string;
  meta: SaveMeta;
  /** Plain JSON data only (see schema.ts). */
  state: unknown;
}

export interface SaveManager {
  save(input: SaveInput): Promise<SaveEnvelope>;
  /** Writes into the user's autosave slots, recycling the oldest once `autosaveSlots` exist. */
  autosave(input: { userId: string; meta: SaveMeta; state: unknown }): Promise<SaveEnvelope>;
  /** Loads and migrates to the current schema. Throws SaveError ('not-found' | 'corrupt' | 'too-new'). */
  load(id: string): Promise<SaveEnvelope>;
  latest(userId: string): Promise<SaveSummary | undefined>;
  /** Newest first. */
  list(userId: string): Promise<SaveSummary[]>;
  remove(id: string): Promise<void>;
  exportJson(id: string): Promise<string>;
  /** Validates, migrates and re-owns an exported save. It always arrives as a manual save. */
  importJson(text: string, userId: string): Promise<SaveEnvelope>;
}

export interface SaveManagerOptions {
  local: LocalSaveStore;
  now?: () => number;
  newId?: () => string;
  deviceId?: string;
  autosaveSlots?: number;
  /** Test hooks: override the migration chain and target version (defaults: the registry and CURRENT_SCHEMA_VERSION). */
  migrations?: Migration[];
  schemaVersion?: number;
}

const DEVICE_KEY = 'plt.deviceId';
const AUTOSAVE_NAME = 'Autosave';
const IMPORT_ID_ATTEMPTS = 5;

function persistentDeviceId(): string {
  const store = browserStore();
  const existing = store.getItem(DEVICE_KEY);
  if (existing !== null && existing.length > 0) return existing;
  const created = `device-${defaultNewId()}`;
  store.setItem(DEVICE_KEY, created);
  return created;
}

/** `meta` is display data duplicated from the state; a stray NaN there must not make a save unloadable. */
function cleanMeta(meta: SaveMeta): SaveMeta {
  const num = (value: number): number => (Number.isFinite(value) ? value : 0);
  return {
    title: String(meta.title),
    regionId: String(meta.regionId),
    scenarioId: String(meta.scenarioId),
    mode: meta.mode === 'fixed' ? 'fixed' : 'real',
    gameDay: num(meta.gameDay),
    dateLabel: String(meta.dateLabel),
    cash: num(meta.cash),
    vp: num(meta.vp),
    seed: String(meta.seed),
  };
}

export function createSaveManager(opts: SaveManagerOptions): SaveManager {
  const { local } = opts;
  const now = opts.now ?? (() => Date.now());
  const newId = opts.newId ?? defaultNewId;
  const schemaVersion = opts.schemaVersion ?? CURRENT_SCHEMA_VERSION;
  const slots = Math.max(1, Math.floor(opts.autosaveSlots ?? 3));
  let device: string | null = opts.deviceId ?? null;
  const deviceId = (): string => (device ??= persistentDeviceId());

  // Writes are serialised so two overlapping saves cannot both read the same `rev`.
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  }

  const upgrade = (raw: unknown): SaveEnvelope => parseEnvelope(migrateEnvelope(asMigratable(raw), opts.migrations, schemaVersion));

  async function write(input: SaveInput & { id: string }, recycleSlot: boolean): Promise<SaveEnvelope> {
    const meta = cleanMeta(input.meta);
    const writer = deviceId();
    const written = await updateSave(local, input.id, (current) => {
      if (current && current.userId !== input.userId) {
        throw new SaveError('not-found', `Save "${input.id}" belongs to a different player on this device.`);
      }
      // Never let a save's timestamp go backwards, even if the system clock did.
      const stamp = isoFromMs(current ? Math.max(now(), Date.parse(current.updatedAt) + 1) : now());
      return {
        schemaVersion,
        id: input.id,
        userId: input.userId,
        kind: input.kind,
        name: input.name,
        createdAt: current && !recycleSlot ? current.createdAt : stamp,
        updatedAt: stamp,
        rev: current ? current.rev + 1 : 1,
        syncedRev: current ? current.syncedRev : null,
        deviceId: writer,
        meta,
        state: input.state,
      };
    });
    if (!written) throw new SaveError('unknown', 'The save was not written.');
    return written;
  }

  async function load(id: string): Promise<SaveEnvelope> {
    const raw = await local.get(id);
    if (!raw) throw new SaveError('not-found', `Save "${id}" does not exist on this device.`);
    return upgrade(raw);
  }

  async function list(userId: string): Promise<SaveSummary[]> {
    return [...(await local.list(userId))].sort(newestFirst);
  }

  return {
    save(input) {
      const id = input.id ?? newId();
      return serial(() => write({ ...input, id }, false));
    },

    autosave(input) {
      return serial(async () => {
        const all = await list(input.userId);
        const autos = all.filter((s) => s.kind === 'auto'); // newest first
        let id: string | undefined;
        if (autos.length >= slots) {
          id = autos[autos.length - 1]?.id; // recycle the oldest autosave
        } else {
          const taken = new Set(all.map((s) => s.id));
          for (let n = 1; n <= slots && id === undefined; n++) {
            const candidate = `autosave-${input.userId}-${n}`;
            if (!taken.has(candidate)) id = candidate;
          }
        }
        const target = id ?? newId();
        const env = await write({ ...input, id: target, kind: 'auto', name: AUTOSAVE_NAME }, true);
        // Normally a no-op. Only trims strays (e.g. after `autosaveSlots` was lowered).
        const surplus = autos.filter((s) => s.id !== target).slice(slots - 1);
        for (const stale of surplus) await local.delete(stale.id);
        return env;
      });
    },

    load,

    async latest(userId) {
      return (await list(userId))[0];
    },

    list,

    remove(id) {
      return serial(() => local.delete(id));
    },

    async exportJson(id) {
      const save = await load(id);
      return JSON.stringify({ format: SAVE_FILE_FORMAT, exportedAt: isoFromMs(now()), save }, null, 2);
    },

    importJson(text, userId) {
      const parsed = safeJsonParse(text);
      if (!isRecord(parsed) || parsed.format !== SAVE_FILE_FORMAT) {
        return Promise.reject(new SaveError('corrupt', 'This file is not a Powered Land Tycoon save export.'));
      }
      let imported: SaveEnvelope;
      try {
        imported = upgrade(parsed.save);
      } catch (err) {
        return Promise.reject(err instanceof SaveError ? err : new SaveError('corrupt', 'The save file could not be read.'));
      }
      return serial(async () => {
        for (let attempt = 0; attempt < IMPORT_ID_ATTEMPTS; attempt++) {
          // Re-owned, never-synced and manual: an explicit import must not be rotated away as an autosave.
          const env: SaveEnvelope = {
            ...imported,
            id: attempt === 0 ? imported.id : newId(),
            userId,
            kind: 'manual',
            syncedRev: null,
            deviceId: deviceId(),
          };
          const written = await updateSave(local, env.id, (current) => (current ? null : env));
          if (written) return written;
        }
        throw new SaveError('unknown', 'Could not find a free id for the imported save.');
      });
    },
  };
}
