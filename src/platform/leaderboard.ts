// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Leaderboard for Fixed Scenario runs. Real-World mode is driven by live market data, so two runs
 * are never comparable; `submit()` rejects it outright (and the database repeats the rule as a
 * CHECK constraint). Entries are always kept in the local KeyValueStore; when Supabase is
 * configured they are also inserted into the world-readable `leaderboard` table, with a retry flag
 * so a run finished offline is uploaded on a later call. Ranking: VP descending, then net worth
 * descending, then fewer days. Scores are reported by the client and are NOT verified server-side;
 * treat the board as friendly competition, not as tamper-proof. Supabase path untested live.
 */
import { readEnv, type PlatformEnv } from './env';
import { browserStore, type KeyValueStore } from './kv';
import { getSupabaseClient, type SupabaseClientFactory } from './supabaseClient';
import { defaultNewId, errorMessage, isGuestId, isRecord, isoFromMs, safeJsonParse } from './util';

export interface LeaderboardEntry {
  id: string;
  scenarioId: string;
  seed: string;
  mode: 'fixed';
  userId: string;
  displayName: string;
  vp: number;
  netWorth: number;
  days: number;
  footprintPeak: number;
  submittedAt: string;
}

export type LeaderboardSubmission = Omit<LeaderboardEntry, 'id' | 'submittedAt' | 'mode'> & { mode: 'real' | 'fixed' };

export type LeaderboardErrorCode = 'real-world-mode-not-eligible' | 'invalid';

export class LeaderboardError extends Error {
  code: LeaderboardErrorCode;

  constructor(code: LeaderboardErrorCode, message: string) {
    super(message);
    this.name = 'LeaderboardError';
    this.code = code;
  }
}

export interface Leaderboard {
  /** Rejects with LeaderboardError('real-world-mode-not-eligible') unless `run.mode` is 'fixed'. */
  submit(run: LeaderboardSubmission): Promise<LeaderboardEntry>;
  /** Best runs for one scenario, best first. `limit` defaults to 10 (max 100). */
  top(scenarioId: string, limit?: number): Promise<LeaderboardEntry[]>;
}

export interface LeaderboardOptions {
  store?: KeyValueStore;
  env?: PlatformEnv;
  now?: () => number;
  newId?: () => string;
  log?: (msg: string) => void;
  /** Test hook: replaces the shared Supabase client. */
  getClient?: SupabaseClientFactory;
}

/** A locally stored entry; `pending` marks one that still has to reach the cloud table. */
type StoredEntry = LeaderboardEntry & { pending: boolean };

const STORE_KEY = 'plt.leaderboard';
const TABLE = 'leaderboard';
const LOCAL_KEEP_PER_SCENARIO = 100;
const MAX_NAME_CHARS = 40;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const UNIQUE_VIOLATION = '23505';

export function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (a.vp !== b.vp) return b.vp - a.vp;
  if (a.netWorth !== b.netWorth) return b.netWorth - a.netWorth;
  if (a.days !== b.days) return a.days - b.days;
  const at = Date.parse(a.submittedAt) - Date.parse(b.submittedAt);
  if (at !== 0 && !Number.isNaN(at)) return at; // earlier claim ranks first
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function parseEntry(value: unknown): LeaderboardEntry | null {
  if (!isRecord(value)) return null;
  const { id, scenarioId, seed, mode, userId, displayName, vp, netWorth, days, footprintPeak, submittedAt } = value;
  if (mode !== 'fixed') return null;
  if (typeof id !== 'string' || typeof scenarioId !== 'string' || typeof seed !== 'string') return null;
  if (typeof userId !== 'string' || typeof displayName !== 'string' || typeof submittedAt !== 'string') return null;
  const numbers = [vp, netWorth, days, footprintPeak];
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return { id, scenarioId, seed, mode, userId, displayName, vp: Number(vp), netWorth: Number(netWorth), days: Number(days), footprintPeak: Number(footprintPeak), submittedAt };
}

function fromRow(row: unknown): LeaderboardEntry | null {
  if (!isRecord(row)) return null;
  return parseEntry({
    id: row.id,
    scenarioId: row.scenario_id,
    seed: row.seed,
    mode: row.mode,
    userId: row.user_id,
    displayName: row.display_name,
    vp: row.vp,
    netWorth: row.net_worth,
    days: row.days,
    footprintPeak: row.footprint_peak,
    // Postgres prints timestamptz as "+00:00"; normalise so cloud and local entries look alike.
    submittedAt: typeof row.submitted_at === 'string' && !Number.isNaN(Date.parse(row.submitted_at)) ? new Date(row.submitted_at).toISOString() : row.submitted_at,
  });
}

function toRow(entry: LeaderboardEntry): Record<string, unknown> {
  return {
    id: entry.id,
    scenario_id: entry.scenarioId,
    seed: entry.seed,
    mode: entry.mode,
    user_id: entry.userId,
    display_name: entry.displayName,
    vp: entry.vp,
    net_worth: entry.netWorth,
    days: entry.days,
    footprint_peak: entry.footprintPeak,
    submitted_at: entry.submittedAt,
  };
}

function validate(run: LeaderboardSubmission): Omit<LeaderboardEntry, 'id' | 'submittedAt'> {
  if (run.mode !== 'fixed') {
    throw new LeaderboardError('real-world-mode-not-eligible', 'Only Fixed Scenario runs can be submitted to the leaderboard.');
  }
  const text = (value: unknown, field: string): string => {
    if (typeof value !== 'string' || value.trim().length === 0) throw new LeaderboardError('invalid', `Leaderboard entry is missing "${field}".`);
    return value.trim();
  };
  const num = (value: unknown, field: string, min?: number): number => {
    if (typeof value !== 'number' || !Number.isFinite(value) || (min !== undefined && value < min)) {
      throw new LeaderboardError('invalid', `Leaderboard entry has an invalid "${field}".`);
    }
    return value;
  };
  return {
    scenarioId: text(run.scenarioId, 'scenarioId'),
    seed: text(run.seed, 'seed'),
    mode: 'fixed',
    userId: text(run.userId, 'userId'),
    displayName: text(run.displayName, 'displayName').slice(0, MAX_NAME_CHARS),
    vp: num(run.vp, 'vp'),
    netWorth: num(run.netWorth, 'netWorth'),
    days: num(run.days, 'days', 0),
    footprintPeak: num(run.footprintPeak, 'footprintPeak', 0),
  };
}

export function createLeaderboard(opts: LeaderboardOptions = {}): Leaderboard {
  const store = opts.store ?? browserStore();
  const now = opts.now ?? (() => Date.now());
  const newId = opts.newId ?? defaultNewId;
  const log = opts.log ?? ((msg: string) => console.warn(msg));
  let env: PlatformEnv | null = opts.env ?? null;
  const getEnv = (): PlatformEnv => (env ??= readEnv());
  const getClient = (): ReturnType<SupabaseClientFactory> => (opts.getClient ? opts.getClient() : getSupabaseClient(getEnv()));
  const online = (): boolean => getEnv().authMode === 'supabase';

  function readLocal(): StoredEntry[] {
    const raw = safeJsonParse(store.getItem(STORE_KEY));
    if (!Array.isArray(raw)) return [];
    const out: StoredEntry[] = [];
    for (const item of raw as unknown[]) {
      const entry = parseEntry(item);
      if (entry) out.push({ ...entry, pending: isRecord(item) && item.pending === true });
    }
    return out;
  }

  /** Keeps the best runs per scenario (plus anything still waiting for upload) so the store cannot grow without bound. */
  function writeLocal(entries: StoredEntry[]): void {
    const kept: StoredEntry[] = [];
    const seen = new Map<string, number>();
    for (const entry of [...entries].sort(compareEntries)) {
      const rank = seen.get(entry.scenarioId) ?? 0;
      seen.set(entry.scenarioId, rank + 1);
      if (rank < LOCAL_KEEP_PER_SCENARIO || entry.pending) kept.push(entry);
    }
    store.setItem(STORE_KEY, JSON.stringify(kept));
  }

  /** Uploads this account's not-yet-uploaded runs. Row Level Security only accepts rows owned by the signed-in user. */
  async function flushPending(): Promise<void> {
    const pending = readLocal().filter((e) => e.pending);
    if (pending.length === 0) return;
    const client = await getClient();
    const { data } = await client.auth.getSession();
    const sessionUserId = data.session?.user.id;
    if (sessionUserId === undefined) return;
    const uploaded = new Set<string>();
    for (const entry of pending) {
      if (entry.userId !== sessionUserId) continue;
      const { pending: _pending, ...plain } = entry;
      const { error } = await client.from(TABLE).insert(toRow(plain));
      if (!error || error.code === UNIQUE_VIOLATION) uploaded.add(entry.id); // already there counts as done
      else throw new Error(error.message);
    }
    if (uploaded.size > 0) writeLocal(readLocal().map((e) => (uploaded.has(e.id) ? { ...e, pending: false } : e)));
  }

  return {
    async submit(run) {
      const checked = validate(run);
      const entry: LeaderboardEntry = { ...checked, id: newId(), submittedAt: isoFromMs(now()) };
      const upload = online() && !isGuestId(entry.userId);
      writeLocal([...readLocal(), { ...entry, pending: upload }]);
      if (upload) {
        try {
          await flushPending();
        } catch (err) {
          log(`[LEADERBOARD] Run saved locally; upload will be retried: ${errorMessage(err)}`);
        }
      }
      return entry;
    },

    async top(scenarioId, limit = DEFAULT_LIMIT) {
      const max = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : DEFAULT_LIMIT)));
      const byId = new Map<string, LeaderboardEntry>();
      if (online()) {
        try {
          await flushPending();
          const client = await getClient();
          const { data, error } = await client
            .from(TABLE)
            .select('*')
            .eq('scenario_id', scenarioId)
            .order('vp', { ascending: false })
            .order('net_worth', { ascending: false })
            .order('days', { ascending: true })
            .limit(max);
          if (error) throw new Error(error.message);
          const rows: unknown = data;
          if (Array.isArray(rows)) {
            for (const row of rows as unknown[]) {
              const entry = fromRow(row);
              if (entry && entry.scenarioId === scenarioId) byId.set(entry.id, entry);
            }
          }
        } catch (err) {
          log(`[LEADERBOARD] Showing local results only: ${errorMessage(err)}`);
        }
      }
      // This device's own runs are always included, so a guest or an offline player still sees where they stand.
      for (const stored of readLocal()) {
        if (stored.scenarioId !== scenarioId || byId.has(stored.id)) continue;
        const { pending: _pending, ...entry } = stored;
        byId.set(entry.id, entry);
      }
      return [...byId.values()].sort(compareEntries).slice(0, max);
    },
  };
}
