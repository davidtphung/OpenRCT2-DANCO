// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The save file format. A `SaveEnvelope` wraps the simulation's opaque `state` with everything the
 * platform needs without understanding the game: ownership, a `schemaVersion` for migrations, and
 * the `rev` / `syncedRev` counters that drive cloud sync. `state` MUST be plain JSON data (objects,
 * arrays, finite numbers, strings, booleans, null) because the same envelope is stored in IndexedDB,
 * uploaded as jsonb and exported as a JSON file; Maps, Sets, typed arrays, NaN and `undefined` do
 * not survive. This module also validates untrusted envelopes (imports, cloud rows) and splits an
 * envelope into a small `SaveSummary` plus the heavy state so lists never have to load game states.
 */
import { isRecord, utf8Length } from '../util';

/** Bump when the envelope or the simulation state changes shape, and register a migration from the old version. */
export const CURRENT_SCHEMA_VERSION: number = 1;

/** Marker written into exported files so an import can reject unrelated JSON early. */
export const SAVE_FILE_FORMAT = 'powered-land-save';

export interface SaveMeta {
  title: string;
  regionId: string;
  scenarioId: string;
  mode: 'real' | 'fixed';
  gameDay: number;
  dateLabel: string;
  cash: number;
  vp: number;
  seed: string;
}

export interface SaveEnvelope {
  schemaVersion: number;
  id: string;
  userId: string;
  kind: 'auto' | 'manual';
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Incremented on every local save of this id. */
  rev: number;
  /** The cloud rev this copy was last in sync with; null = never synced. */
  syncedRev: number | null;
  /** The device that last wrote this envelope. */
  deviceId: string;
  meta: SaveMeta;
  state: unknown;
}

export type SaveSummary = Omit<SaveEnvelope, 'state'> & { sizeBytes: number };

export type SaveErrorCode = 'not-found' | 'corrupt' | 'too-new' | 'quota' | 'unknown';

export class SaveError extends Error {
  code: SaveErrorCode;

  constructor(code: SaveErrorCode, message: string) {
    super(message);
    this.name = 'SaveError';
    this.code = code;
  }
}

function corrupt(field: string): SaveError {
  return new SaveError('corrupt', `The save data is malformed (field "${field}").`);
}

function str(value: unknown, field: string, nonEmpty = false): string {
  if (typeof value !== 'string' || (nonEmpty && value.length === 0)) throw corrupt(field);
  return value;
}

function finite(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw corrupt(field);
  return value;
}

function int(value: unknown, field: string, min: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) throw corrupt(field);
  return value;
}

function timestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw corrupt(field);
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const hit = allowed.find((candidate) => candidate === value);
  if (hit === undefined) throw corrupt(field);
  return hit;
}

function readMeta(value: unknown): SaveMeta {
  if (!isRecord(value)) throw corrupt('meta');
  return {
    title: str(value.title, 'meta.title'),
    regionId: str(value.regionId, 'meta.regionId'),
    scenarioId: str(value.scenarioId, 'meta.scenarioId'),
    mode: oneOf(value.mode, ['real', 'fixed'] as const, 'meta.mode'),
    gameDay: finite(value.gameDay, 'meta.gameDay'),
    dateLabel: str(value.dateLabel, 'meta.dateLabel'),
    cash: finite(value.cash, 'meta.cash'),
    vp: finite(value.vp, 'meta.vp'),
    seed: str(value.seed, 'meta.seed'),
  };
}

/** Reads every envelope field except `state`, copying only known keys. Throws SaveError('corrupt'). */
function readHeader(value: Record<string, unknown>): Omit<SaveEnvelope, 'state'> {
  const rev = int(value.rev, 'rev', 1);
  const syncedRev = value.syncedRev === null || value.syncedRev === undefined ? null : int(value.syncedRev, 'syncedRev', 0);
  return {
    schemaVersion: int(value.schemaVersion, 'schemaVersion', 1),
    id: str(value.id, 'id', true),
    userId: str(value.userId, 'userId', true),
    kind: oneOf(value.kind, ['auto', 'manual'] as const, 'kind'),
    name: str(value.name, 'name'),
    createdAt: timestamp(value.createdAt, 'createdAt'),
    updatedAt: timestamp(value.updatedAt, 'updatedAt'),
    rev,
    syncedRev,
    deviceId: str(value.deviceId, 'deviceId'),
    meta: readMeta(value.meta),
  };
}

/** Validates an untrusted value as a current-schema envelope. Throws SaveError('corrupt'). */
export function parseEnvelope(value: unknown): SaveEnvelope {
  if (!isRecord(value)) throw new SaveError('corrupt', 'The save data is not an object.');
  if (!('state' in value) || value.state === undefined) throw corrupt('state');
  return { ...readHeader(value), state: value.state };
}

/** Validates an untrusted value as a summary; returns null instead of throwing so lists can skip bad rows. */
export function parseSummary(value: unknown): SaveSummary | null {
  if (!isRecord(value)) return null;
  try {
    const sizeBytes = typeof value.sizeBytes === 'number' && Number.isFinite(value.sizeBytes) ? value.sizeBytes : 0;
    return { ...readHeader(value), sizeBytes };
  } catch {
    return null;
  }
}

/** Serialises the state once and derives the summary (including the approximate stored size). */
export function splitEnvelope(env: SaveEnvelope): { summary: SaveSummary; stateJson: string } {
  const { state, ...header } = env;
  let stateJson: string | undefined;
  let headerJson: string;
  try {
    stateJson = JSON.stringify(state);
    headerJson = JSON.stringify(header);
  } catch (err) {
    throw new SaveError('unknown', `The game state cannot be saved because it is not plain JSON data: ${String(err)}`);
  }
  if (stateJson === undefined) throw new SaveError('unknown', 'The game state cannot be saved because it is undefined.');
  return { summary: { ...header, sizeBytes: utf8Length(stateJson) + utf8Length(headerJson) }, stateJson };
}

export function summarize(env: SaveEnvelope): SaveSummary {
  return splitEnvelope(env).summary;
}

export function joinEnvelope(summary: SaveSummary, state: unknown): SaveEnvelope {
  const { sizeBytes: _sizeBytes, ...header } = summary;
  return { ...header, state };
}

/** Sort comparator: most recently updated first, ties broken by higher rev, then id for determinism. */
export function newestFirst(a: Pick<SaveEnvelope, 'updatedAt' | 'rev' | 'id'>, b: Pick<SaveEnvelope, 'updatedAt' | 'rev' | 'id'>): number {
  const byTime = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  if (byTime !== 0) return byTime;
  if (b.rev !== a.rev) return b.rev - a.rev;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
