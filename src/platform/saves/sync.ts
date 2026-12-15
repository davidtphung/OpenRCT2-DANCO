// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Two-way sync between the local store and a cloud store, per user. The rules, per save id:
 * local only -> push; cloud only -> pull; identical (same rev and updatedAt) -> nothing; local
 * unchanged since the last sync (rev === syncedRev) and the cloud differs -> pull; cloud unchanged
 * (cloud.rev === local.syncedRev) and local moved on -> push; anything else means both sides
 * changed and is reported as a `SyncConflict` whose `newer` side is picked by `updatedAt`. Conflicts
 * are NEVER resolved automatically: the UI asks the player and calls `resolve()`. `sync()` never
 * throws; cloud and network failures are collected in `errors` and the local copy is left intact.
 * Guests (ids starting with 'guest-') never sync. Deletions are not propagated (no tombstones).
 */
import { defaultNewId, errorMessage, isGuestId } from '../util';
import type { CloudSaveStore } from './cloudStore';
import { markSynced, updateSave, type LocalSaveStore } from './localStore';
import { SaveError, type SaveEnvelope, type SaveSummary } from './schema';

export interface SyncConflict {
  id: string;
  local: SaveSummary;
  cloud: SaveSummary;
  /** Which side has the later `updatedAt` (ties: the higher rev, then local). A hint for the prompt, not a decision. */
  newer: 'local' | 'cloud';
}

export interface SyncResult {
  pushed: string[];
  pulled: string[];
  conflicts: SyncConflict[];
  errors: string[];
}

export interface SyncEngine {
  sync(userId: string): Promise<SyncResult>;
  /**
   * Applies the player's choice for one conflict. 'local' uploads the local version; 'cloud' replaces
   * the local version; 'both' keeps the cloud version under the original id and keeps the local
   * version as a new manual save named "<name> (local copy)". Rejects if the cloud cannot be reached;
   * local data is only ever replaced after the cloud copy has been downloaded successfully.
   */
  resolve(conflict: SyncConflict, choice: 'local' | 'cloud' | 'both'): Promise<void>;
}

const LOCAL_COPY_SUFFIX = ' (local copy)';

function sameInstant(a: string, b: string): boolean {
  return a === b || Date.parse(a) === Date.parse(b);
}

function newerSide(local: SaveSummary, cloud: SaveSummary): 'local' | 'cloud' {
  const l = Date.parse(local.updatedAt);
  const c = Date.parse(cloud.updatedAt);
  if (l !== c) return l > c ? 'local' : 'cloud';
  return cloud.rev > local.rev ? 'cloud' : 'local';
}

/** True when the stored save is still exactly the version the sync decision was based on. */
function unchangedSince(current: SaveSummary | undefined, seen: SaveSummary | undefined): boolean {
  if (!current || !seen) return current === seen;
  return current.rev === seen.rev && current.syncedRev === seen.syncedRev && current.updatedAt === seen.updatedAt;
}

export function createSyncEngine(opts: { local: LocalSaveStore; cloud: CloudSaveStore; newId?: () => string }): SyncEngine {
  const { local, cloud } = opts;
  const newId = opts.newId ?? defaultNewId;

  // One operation at a time: overlapping syncs would otherwise double-push and race each other.
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  }

  async function push(id: string, result: SyncResult): Promise<void> {
    const env = await local.get(id);
    if (!env) return; // removed while we were syncing
    await cloud.put({ ...env, syncedRev: env.rev });
    // Only the marker is updated, so a save made during the upload is not overwritten.
    await markSynced(local, id, env.rev);
    result.pushed.push(id);
  }

  async function pull(userId: string, seen: SaveSummary | undefined, remote: SaveSummary, result: SyncResult): Promise<void> {
    const env = await cloud.get(userId, remote.id);
    if (!env) return; // deleted from the cloud while we were syncing
    if (env.userId !== userId || env.id !== remote.id) throw new Error('the cloud returned a save that does not match the request');
    const written = await updateSave(local, remote.id, (current) => {
      if (current && current.userId !== userId) throw new Error('a save with this id already belongs to another player on this device');
      // If the player saved during the download, keep their save; the next sync will sort it out.
      return unchangedSince(current, seen) ? { ...env, syncedRev: env.rev } : null;
    });
    if (written) result.pulled.push(remote.id);
  }

  async function syncNow(userId: string): Promise<SyncResult> {
    const result: SyncResult = { pushed: [], pulled: [], conflicts: [], errors: [] };
    if (isGuestId(userId)) return result;

    let localList: SaveSummary[];
    let cloudList: SaveSummary[];
    try {
      localList = await local.list(userId);
    } catch (err) {
      result.errors.push(`Could not read local saves: ${errorMessage(err)}`);
      return result;
    }
    try {
      cloudList = await cloud.list(userId);
    } catch (err) {
      result.errors.push(`Could not reach cloud saves: ${errorMessage(err)}`);
      return result;
    }

    const localById = new Map(localList.map((s) => [s.id, s] as const));
    const cloudById = new Map(cloudList.map((s) => [s.id, s] as const));
    for (const id of new Set([...localById.keys(), ...cloudById.keys()])) {
      const l = localById.get(id);
      const c = cloudById.get(id);
      try {
        if (l && !c) {
          await push(id, result);
        } else if (!l && c) {
          await pull(userId, undefined, c, result);
        } else if (l && c) {
          if (l.rev === c.rev && sameInstant(l.updatedAt, c.updatedAt)) {
            if (l.syncedRev !== l.rev) await markSynced(local, id, l.rev); // same content, just never recorded as synced
          } else if (l.syncedRev !== null && l.rev === l.syncedRev) {
            await pull(userId, l, c, result); // only the cloud changed
          } else if (l.syncedRev !== null && c.rev === l.syncedRev) {
            await push(id, result); // only this device changed
          } else {
            result.conflicts.push({ id, local: l, cloud: c, newer: newerSide(l, c) });
          }
        }
      } catch (err) {
        result.errors.push(`Save "${id}": ${errorMessage(err)}`);
      }
    }
    return result;
  }

  async function requireLocal(id: string): Promise<SaveEnvelope> {
    const env = await local.get(id);
    if (!env) throw new SaveError('not-found', `Save "${id}" no longer exists on this device.`);
    return env;
  }

  async function requireCloud(userId: string, id: string): Promise<SaveEnvelope> {
    const env = await cloud.get(userId, id);
    if (!env) throw new SaveError('not-found', `Save "${id}" no longer exists in the cloud. Sync again.`);
    return env;
  }

  async function resolveNow(conflict: SyncConflict, choice: 'local' | 'cloud' | 'both'): Promise<void> {
    const { id } = conflict;
    const userId = conflict.local.userId;
    if (isGuestId(userId)) return;

    if (choice === 'local') {
      const env = await requireLocal(id);
      // The winning version gets a rev above both sides, so every other device sees the cloud as changed.
      const rev = Math.max(env.rev, conflict.cloud.rev) + 1;
      await cloud.put({ ...env, rev, syncedRev: rev });
      await updateSave(local, id, (current) => (current && current.rev === env.rev ? { ...env, rev, syncedRev: rev } : null));
      return;
    }

    const remote = await requireCloud(userId, id);
    if (choice === 'both') {
      const mine = await requireLocal(id);
      // Manual, so autosave rotation can never recycle the copy the player asked to keep.
      const copy: SaveEnvelope = { ...mine, id: newId(), name: `${mine.name}${LOCAL_COPY_SUFFIX}`, kind: 'manual', syncedRev: null };
      await local.put(copy); // the local version is safe under its new id before anything is replaced
      await local.put({ ...remote, syncedRev: remote.rev });
      await cloud.put({ ...copy, syncedRev: copy.rev }); // if this fails the copy stays local-only and the next sync pushes it
      await markSynced(local, copy.id, copy.rev);
      return;
    }
    await local.put({ ...remote, syncedRev: remote.rev });
  }

  return {
    sync: (userId) => serial(() => syncNow(userId)),
    resolve: (conflict, choice) => serial(() => resolveNow(conflict, choice)),
  };
}
