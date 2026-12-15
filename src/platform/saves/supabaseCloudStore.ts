// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Cloud saves on Supabase Postgres: one row per (user_id, id) in the `saves` table defined in
 * supabase/schema.sql, with the envelope split into a small `summary` jsonb (everything except the
 * state) and the heavy `state` jsonb, so listing never downloads game states. Row Level Security
 * restricts every statement to the signed-in user's own rows; this client relies on that and adds
 * no checks of its own beyond pinning the returned owner/id to what was asked for. The client
 * factory is injectable for unit tests. NOT VERIFIED AGAINST A LIVE SUPABASE PROJECT.
 */
import type { PlatformEnv } from '../env';
import { getSupabaseClient, type SupabaseClientFactory } from '../supabaseClient';
import { isRecord } from '../util';
import type { CloudSaveStore } from './cloudStore';
import { asMigratable } from './migrations';
import { SaveError, newestFirst, parseSummary, splitEnvelope, type SaveSummary } from './schema';

const TABLE = 'saves';

export function createSupabaseCloudStore(env: PlatformEnv, getClient: SupabaseClientFactory = () => getSupabaseClient(env)): CloudSaveStore {
  return {
    kind: 'supabase',

    async list(userId) {
      const client = await getClient();
      const { data, error } = await client.from(TABLE).select('summary').eq('user_id', userId);
      if (error) throw new Error(`Cloud saves could not be listed: ${error.message}`);
      const rows: unknown = data;
      const out: SaveSummary[] = [];
      if (Array.isArray(rows)) {
        for (const row of rows as unknown[]) {
          const summary = isRecord(row) ? parseSummary(row.summary) : null;
          if (summary && summary.userId === userId) out.push(summary);
        }
      }
      return out.sort(newestFirst);
    },

    async get(userId, id) {
      const client = await getClient();
      const { data, error } = await client.from(TABLE).select('summary, state').eq('user_id', userId).eq('id', id).maybeSingle();
      if (error) throw new Error(`Cloud save "${id}" could not be downloaded: ${error.message}`);
      const row: unknown = data;
      if (row === null || row === undefined) return undefined;
      if (!isRecord(row) || !isRecord(row.summary)) throw new SaveError('corrupt', `The cloud copy of save "${id}" is unreadable.`);
      const { sizeBytes: _sizeBytes, ...header } = row.summary;
      return asMigratable({ ...header, id, userId, state: row.state ?? null });
    },

    async put(env) {
      const { summary } = splitEnvelope({ ...env, syncedRev: env.rev });
      const client = await getClient();
      const { error } = await client
        .from(TABLE)
        .upsert(
          { user_id: env.userId, id: env.id, rev: env.rev, updated_at: env.updatedAt, summary, state: env.state },
          { onConflict: 'user_id,id' },
        );
      if (error) throw new Error(`Cloud save "${env.id}" could not be uploaded: ${error.message}`);
    },

    async delete(userId, id) {
      const client = await getClient();
      const { error } = await client.from(TABLE).delete().eq('user_id', userId).eq('id', id);
      if (error) throw new Error(`Cloud save "${id}" could not be deleted: ${error.message}`);
    },
  };
}
