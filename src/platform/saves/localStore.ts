// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The local save store, backed by IndexedDB. Summaries and game states live in two object stores
 * so listing saves never deserialises a game state; the state itself is stored as a JSON string so
 * that what loads locally is byte-for-byte what the cloud and an exported file would give back.
 * Besides the four `LocalSaveStore` operations the IndexedDB store offers two single-transaction
 * primitives (`update`, `setSyncedRev`). The save manager and the sync engine use them so that an
 * autosave landing in the middle of a sync can never be overwritten by a stale copy. Any other
 * `LocalSaveStore` implementation still works through the non-atomic fallbacks at the bottom.
 */
import { isRecord } from '../util';
import { asMigratable } from './migrations';
import { SaveError, newestFirst, parseSummary, splitEnvelope, summarize, type SaveEnvelope, type SaveSummary } from './schema';

export interface LocalSaveStore {
  list(userId: string): Promise<SaveSummary[]>;
  get(id: string): Promise<SaveEnvelope | undefined>;
  put(env: SaveEnvelope): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface AtomicLocalSaveStore extends LocalSaveStore {
  /**
   * Reads the current summary of `id` and writes whatever `decide` returns (null = leave untouched),
   * all inside one transaction. `decide` must be synchronous; if it throws nothing is written.
   */
  update(id: string, decide: (current: SaveSummary | undefined) => SaveEnvelope | null): Promise<SaveEnvelope | null>;
  /** Sets `syncedRev` on the stored save without touching its content. Resolves false if `id` does not exist. */
  setSyncedRev(id: string, syncedRev: number): Promise<boolean>;
}

const DB_VERSION = 1;
const SUMMARIES = 'saves';
const STATES = 'states';
const BY_USER = 'userId';

function toSaveError(err: unknown, fallback: string): SaveError {
  if (err instanceof SaveError) return err;
  const name = isRecord(err) && typeof err.name === 'string' ? err.name : '';
  const detail = isRecord(err) && typeof err.message === 'string' && err.message.length > 0 ? err.message : fallback;
  if (name === 'QuotaExceededError') return new SaveError('quota', 'The browser is out of storage space for saves.');
  return new SaveError('unknown', detail);
}

function decodeState(record: unknown, id: string): unknown {
  if (!isRecord(record) || typeof record.json !== 'string') {
    throw new SaveError('corrupt', `The game state of save "${id}" is missing.`);
  }
  try {
    return JSON.parse(record.json);
  } catch {
    throw new SaveError('corrupt', `The game state of save "${id}" is unreadable.`);
  }
}

export function createIndexedDbStore(dbName = 'powered-land-saves'): AtomicLocalSaveStore {
  let opening: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    if (opening) return opening;
    const attempt = new Promise<IDBDatabase>((resolve, reject) => {
      const factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      if (!factory) {
        reject(new SaveError('unknown', 'IndexedDB is not available in this browser, so saves cannot be stored.'));
        return;
      }
      let request: IDBOpenDBRequest;
      try {
        request = factory.open(dbName, DB_VERSION);
      } catch (err) {
        reject(toSaveError(err, 'Could not open the save database.'));
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SUMMARIES)) {
          db.createObjectStore(SUMMARIES, { keyPath: 'id' }).createIndex(BY_USER, 'userId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STATES)) db.createObjectStore(STATES, { keyPath: 'id' });
      };
      request.onsuccess = () => {
        const db = request.result;
        const forget = (): void => {
          if (opening === attempt) opening = null;
        };
        // Another tab running a newer build wants to upgrade: step aside and reopen on next use.
        db.onversionchange = () => {
          db.close();
          forget();
        };
        db.onclose = forget;
        resolve(db);
      };
      request.onerror = () => reject(toSaveError(request.error, 'Could not open the save database.'));
    });
    opening = attempt;
    attempt.catch(() => {
      if (opening === attempt) opening = null; // let a later call retry
    });
    return attempt;
  }

  /**
   * Runs `body` in one transaction over both object stores. `body` queues its requests and returns a
   * function that computes the result once the transaction has committed.
   */
  async function transact<T>(
    mode: IDBTransactionMode,
    body: (summaries: IDBObjectStore, states: IDBObjectStore, fail: (err: unknown) => void) => () => T,
  ): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      let failure: unknown;
      let tx: IDBTransaction;
      try {
        tx = db.transaction([SUMMARIES, STATES], mode);
      } catch (err) {
        opening = null; // the connection was closed under us; reopen on the next call
        reject(toSaveError(err, 'The save database is not available.'));
        return;
      }
      const rejectWith = (): void => reject(toSaveError(failure ?? tx.error, 'The save database rejected the operation.'));
      const fail = (err: unknown): void => {
        failure ??= err;
        try {
          tx.abort();
        } catch {
          // already finished
        }
      };
      let finish: (() => T) | null = null;
      tx.oncomplete = () => {
        try {
          if (!finish) throw new SaveError('unknown', 'The save transaction produced no result.');
          resolve(finish());
        } catch (err) {
          reject(toSaveError(err, 'Could not read the save.'));
        }
      };
      tx.onerror = rejectWith;
      tx.onabort = rejectWith;
      try {
        finish = body(tx.objectStore(SUMMARIES), tx.objectStore(STATES), fail);
      } catch (err) {
        fail(err);
      }
    });
  }

  function write(summaries: IDBObjectStore, states: IDBObjectStore, summary: SaveSummary, stateJson: string): void {
    summaries.put(summary);
    states.put({ id: summary.id, json: stateJson });
  }

  return {
    list(userId) {
      return transact('readonly', (summaries) => {
        const request = summaries.index(BY_USER).getAll(userId);
        return () => {
          const rows: unknown = request.result;
          const out: SaveSummary[] = [];
          if (Array.isArray(rows)) {
            for (const row of rows) {
              const summary = parseSummary(row);
              if (summary) out.push(summary);
            }
          }
          return out.sort(newestFirst);
        };
      });
    },

    get(id) {
      return transact('readonly', (summaries, states) => {
        const summaryRequest = summaries.get(id);
        const stateRequest = states.get(id);
        return () => {
          const header: unknown = summaryRequest.result;
          if (header === undefined) return undefined;
          if (!isRecord(header)) throw new SaveError('corrupt', `Save "${id}" is unreadable.`);
          const { sizeBytes: _sizeBytes, ...rest } = header;
          // Possibly an older schema version: SaveManager.load() migrates and validates it.
          return asMigratable({ ...rest, state: decodeState(stateRequest.result, id) });
        };
      });
    },

    async put(env) {
      const { summary, stateJson } = splitEnvelope(env); // async so a non-JSON state rejects instead of throwing synchronously
      return transact('readwrite', (summaries, states) => {
        write(summaries, states, summary, stateJson);
        return () => undefined;
      });
    },

    delete(id) {
      return transact('readwrite', (summaries, states) => {
        summaries.delete(id);
        states.delete(id);
        return () => undefined;
      });
    },

    update(id, decide) {
      return transact('readwrite', (summaries, states, fail) => {
        let written: SaveEnvelope | null = null;
        const request = summaries.get(id);
        request.onsuccess = () => {
          try {
            const next = decide(parseSummary(request.result) ?? undefined);
            if (next === null) return;
            if (next.id !== id) throw new SaveError('unknown', 'update() must write the id it was called with.');
            const { summary, stateJson } = splitEnvelope(next);
            write(summaries, states, summary, stateJson);
            written = next;
          } catch (err) {
            fail(err);
          }
        };
        return () => written;
      });
    },

    setSyncedRev(id, syncedRev) {
      return transact('readwrite', (summaries, _states, fail) => {
        let found = false;
        const request = summaries.get(id);
        request.onsuccess = () => {
          try {
            const current: unknown = request.result;
            if (!isRecord(current)) return;
            found = true;
            if (current.syncedRev !== syncedRev) summaries.put({ ...current, syncedRev });
          } catch (err) {
            fail(err);
          }
        };
        return () => found;
      });
    },
  };
}

function isAtomic(store: LocalSaveStore): store is AtomicLocalSaveStore {
  const candidate = store as Partial<AtomicLocalSaveStore>;
  return typeof candidate.update === 'function' && typeof candidate.setSyncedRev === 'function';
}

/** Read-decide-write on one save. Atomic on the IndexedDB store; best-effort (get, then put) elsewhere. */
export async function updateSave(
  store: LocalSaveStore,
  id: string,
  decide: (current: SaveSummary | undefined) => SaveEnvelope | null,
): Promise<SaveEnvelope | null> {
  if (isAtomic(store)) return store.update(id, decide);
  const existing = await store.get(id);
  const next = decide(existing ? summarize(existing) : undefined);
  if (next) await store.put(next);
  return next;
}

/** Records that the cloud now holds revision `syncedRev` of save `id`, without rewriting its content. */
export async function markSynced(store: LocalSaveStore, id: string, syncedRev: number): Promise<boolean> {
  if (isAtomic(store)) return store.setSyncedRev(id, syncedRev);
  const existing = await store.get(id);
  if (!existing) return false;
  if (existing.syncedRev !== syncedRev) await store.put({ ...existing, syncedRev });
  return true;
}
