// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Player profiles: display name, company name, settings and lifetime stats. The profile is always
 * kept in the local KeyValueStore so the game works offline and for guests; when Supabase is
 * configured and the player has an email account it is also mirrored to the `profiles` table,
 * newest copy wins (by a write timestamp kept next to the profile). The mirror is best-effort: a
 * cloud failure is logged and never blocks loading or saving. The Supabase path is NOT verified
 * against a live project.
 */
import type { AuthUser } from './auth/types';
import { readEnv, type PlatformEnv } from './env';
import { browserStore, type KeyValueStore } from './kv';
import { getSupabaseClient, type SupabaseClientFactory } from './supabaseClient';
import { errorMessage, isGuestId, isRecord, safeJsonParse } from './util';

export interface PlayerProfile {
  userId: string;
  email: string;
  displayName: string;
  companyName: string;
  createdAt: string;
  lastSaveId: string | null;
  settings: Record<string, unknown>;
  stats: { gamesStarted: number; gamesFinished: number; bestVp: number };
}

export interface ProfileStore {
  /** Returns the stored profile, creating and persisting a default one on first load. */
  load(user: AuthUser): Promise<PlayerProfile>;
  save(profile: PlayerProfile): Promise<void>;
}

export interface ProfileStoreOptions {
  store?: KeyValueStore;
  env?: PlatformEnv;
  now?: () => number;
  log?: (msg: string) => void;
  /** Test hook: replaces the shared Supabase client. */
  getClient?: SupabaseClientFactory;
}

interface ProfileRecord {
  profile: PlayerProfile;
  /** Milliseconds since the epoch of the last write, used to pick the newer of local and cloud. */
  updatedAt: number;
}

const TABLE = 'profiles';
const keyFor = (userId: string): string => `plt.profile/${userId}`;

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

function parseProfile(value: unknown): PlayerProfile | null {
  if (!isRecord(value)) return null;
  const { userId, email, displayName, companyName, createdAt, lastSaveId, settings, stats } = value;
  if (typeof userId !== 'string' || userId.length === 0) return null;
  if (typeof email !== 'string' || typeof displayName !== 'string' || typeof companyName !== 'string' || typeof createdAt !== 'string') return null;
  const s = isRecord(stats) ? stats : {};
  return {
    userId,
    email,
    displayName,
    companyName,
    createdAt,
    lastSaveId: typeof lastSaveId === 'string' ? lastSaveId : null,
    settings: isRecord(settings) ? settings : {},
    stats: { gamesStarted: count(s.gamesStarted), gamesFinished: count(s.gamesFinished), bestVp: count(s.bestVp) },
  };
}

function defaultProfile(user: AuthUser): PlayerProfile {
  const localPart = user.email.split('@')[0] ?? '';
  const displayName = user.isGuest || localPart.length === 0 ? 'Guest' : localPart.slice(0, 24);
  return {
    userId: user.id,
    email: user.email,
    displayName,
    companyName: `${displayName} Land & Power`,
    createdAt: user.createdAt,
    lastSaveId: null,
    settings: {},
    stats: { gamesStarted: 0, gamesFinished: 0, bestVp: 0 },
  };
}

function toRow(record: ProfileRecord): Record<string, unknown> {
  const p = record.profile;
  return {
    user_id: p.userId,
    email: p.email,
    display_name: p.displayName,
    company_name: p.companyName,
    created_at: p.createdAt,
    last_save_id: p.lastSaveId,
    settings: p.settings,
    stats: p.stats,
    updated_at: new Date(record.updatedAt).toISOString(),
  };
}

function fromRow(row: unknown): ProfileRecord | null {
  if (!isRecord(row)) return null;
  const profile = parseProfile({
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    companyName: row.company_name,
    createdAt: row.created_at,
    lastSaveId: row.last_save_id,
    settings: row.settings,
    stats: row.stats,
  });
  const updatedAt = typeof row.updated_at === 'string' ? Date.parse(row.updated_at) : Number.NaN;
  return profile && !Number.isNaN(updatedAt) ? { profile, updatedAt } : null;
}

export function createProfileStore(opts: ProfileStoreOptions = {}): ProfileStore {
  const store = opts.store ?? browserStore();
  const now = opts.now ?? (() => Date.now());
  const log = opts.log ?? ((msg: string) => console.warn(msg));
  let env: PlatformEnv | null = opts.env ?? null;
  const getEnv = (): PlatformEnv => (env ??= readEnv());
  const getClient = (): ReturnType<SupabaseClientFactory> => (opts.getClient ? opts.getClient() : getSupabaseClient(getEnv()));
  const mirrored = (userId: string): boolean => getEnv().authMode === 'supabase' && !isGuestId(userId);

  function readLocal(userId: string): ProfileRecord | null {
    const raw = safeJsonParse(store.getItem(keyFor(userId)));
    if (!isRecord(raw)) return null;
    const profile = parseProfile(raw.profile);
    return profile ? { profile, updatedAt: count(raw.updatedAt) } : null;
  }

  function writeLocal(record: ProfileRecord): void {
    store.setItem(keyFor(record.profile.userId), JSON.stringify(record));
  }

  async function fetchRemote(userId: string): Promise<ProfileRecord | null> {
    const client = await getClient();
    const { data, error } = await client.from(TABLE).select('*').eq('user_id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    return fromRow(data);
  }

  async function pushRemote(record: ProfileRecord): Promise<void> {
    const client = await getClient();
    const { error } = await client.from(TABLE).upsert(toRow(record), { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
  }

  return {
    async load(user) {
      let record = readLocal(user.id);
      let pushNeeded = false;
      if (mirrored(user.id)) {
        try {
          const remote = await fetchRemote(user.id);
          if (remote && (!record || remote.updatedAt > record.updatedAt)) {
            record = remote; // another device wrote more recently
            writeLocal(record);
          } else if (!remote || (record !== null && record.updatedAt > remote.updatedAt)) {
            pushNeeded = true; // nothing in the cloud yet, or this device holds the newer copy
          }
        } catch (err) {
          log(`[PROFILE] Cloud profile unavailable, using the local copy: ${errorMessage(err)}`);
        }
      }
      if (!record) {
        record = { profile: defaultProfile(user), updatedAt: now() };
        writeLocal(record);
      }
      // Identity always comes from the auth session, never from stored data.
      const profile: PlayerProfile = { ...record.profile, userId: user.id, email: user.email };
      if (pushNeeded) {
        try {
          await pushRemote({ profile, updatedAt: record.updatedAt });
        } catch (err) {
          log(`[PROFILE] Could not mirror the profile to the cloud: ${errorMessage(err)}`);
        }
      }
      return profile;
    },

    async save(profile) {
      const record: ProfileRecord = { profile, updatedAt: now() };
      writeLocal(record);
      if (!mirrored(profile.userId)) return;
      try {
        await pushRemote(record);
      } catch (err) {
        // The local copy is saved; the next load() pushes it because it is the newer one.
        log(`[PROFILE] Could not mirror the profile to the cloud: ${errorMessage(err)}`);
      }
    },
  };
}
