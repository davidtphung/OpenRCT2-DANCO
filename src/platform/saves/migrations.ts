// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Save-format migrations. Each `Migration` upgrades an envelope exactly one schema version
 * (N -> N+1) and may rewrite both the envelope fields and the simulation `state` inside it.
 * `migrateEnvelope` walks the chain from the envelope's version up to the target and refuses
 * envelopes written by a NEWER build ('too-new') rather than guessing. To change the format: bump
 * CURRENT_SCHEMA_VERSION in schema.ts and call `registerMigration({ from: <old version>, ... })`
 * once at start-up. Migrations must be pure: return a new envelope, never mutate the input.
 */
import { errorMessage, isRecord } from '../util';
import { CURRENT_SCHEMA_VERSION, SaveError, type SaveEnvelope } from './schema';

export interface Migration {
  /** The schema version this migration reads; it produces version `from + 1`. */
  from: number;
  describe: string;
  migrate(envelope: SaveEnvelope): SaveEnvelope;
}

const registry: Migration[] = [];

export function registerMigration(m: Migration): void {
  if (!Number.isInteger(m.from) || m.from < 1) throw new Error(`Invalid migration source version: ${String(m.from)}`);
  if (registry.some((existing) => existing.from === m.from)) {
    throw new Error(`A migration from save schema v${m.from} is already registered.`);
  }
  registry.push(m);
}

export function migrateEnvelope(
  env: SaveEnvelope,
  migrations: Migration[] = registry,
  target: number = CURRENT_SCHEMA_VERSION,
): SaveEnvelope {
  let version = env.schemaVersion;
  if (!Number.isInteger(version) || version < 1) {
    throw new SaveError('corrupt', 'The save has no valid schema version.');
  }
  if (version > target) {
    throw new SaveError('too-new', `This save was written by a newer version of the game (save schema v${version}, this build reads up to v${target}).`);
  }
  let current = env;
  while (version < target) {
    const from = version;
    const step = migrations.find((m) => m.from === from);
    if (!step) throw new SaveError('unknown', `No migration is registered from save schema v${from} to v${from + 1}.`);
    let next: SaveEnvelope;
    try {
      next = step.migrate(current);
    } catch (err) {
      if (err instanceof SaveError) throw err;
      throw new SaveError('corrupt', `Migrating the save from schema v${from} to v${from + 1} (${step.describe}) failed: ${errorMessage(err)}`);
    }
    version = from + 1;
    current = { ...next, schemaVersion: version }; // the chain, not the migration, owns the version stamp
  }
  return current;
}

/**
 * The single trust boundary for envelopes of unknown age: checks only what `migrateEnvelope` needs
 * (an object with an integer `schemaVersion`). An old-schema envelope is not structurally a current
 * `SaveEnvelope` until it has been migrated, so callers must run `parseEnvelope` on the result.
 */
export function asMigratable(value: unknown): SaveEnvelope {
  if (!isRecord(value) || typeof value.schemaVersion !== 'number' || !Number.isInteger(value.schemaVersion)) {
    throw new SaveError('corrupt', 'The save data is not a Powered Land Tycoon save.');
  }
  return value as unknown as SaveEnvelope;
}
