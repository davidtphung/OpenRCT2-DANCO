// SPDX-License-Identifier: GPL-3.0-or-later
// Converts the game state to and from plain JSON (typed arrays become base64
// strings) for saves, export/import and determinism checks.

import { touch } from './derived';
import { hashString } from './rng';
import type { GameState } from './types';

type Json = Record<string, unknown>;

function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] as number);
  return btoa(s);
}

function unb64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const bytesOf = (a: Uint8Array | Int16Array | Int32Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** Plain-JSON form of the state. Safe to JSON.stringify. */
export function saveState(state: GameState): Json {
  const { map, pollution, landValue, ...rest } = state;
  return {
    ...(JSON.parse(JSON.stringify(rest)) as Json),
    map: { w: map.w, h: map.h, tile: b64(map.tile), bld: b64(bytesOf(map.bld)), parcel: b64(bytesOf(map.parcel)) },
    pollution: b64(pollution),
    landValue: b64(landValue),
  };
}

export class StateError extends Error {}

/** Rebuild a live game state from its JSON form. Throws StateError if it is not a valid save. */
export function loadState(json: unknown): GameState {
  if (!json || typeof json !== 'object') throw new StateError('Save data is not an object.');
  const j = json as Json;
  const m = j.map as { w: number; h: number; tile: string; bld: string; parcel: string } | undefined;
  if (!m || typeof m.w !== 'number' || typeof m.tile !== 'string' || !Array.isArray(j.firms) || !Array.isArray(j.parcels) || typeof j.tick !== 'number') {
    throw new StateError('Save data is missing required fields.');
  }
  const copy = JSON.parse(JSON.stringify(j)) as Json;
  const tile = unb64(m.tile);
  const bldBytes = unb64(m.bld);
  const parcelBytes = unb64(m.parcel);
  if (tile.length !== m.w * m.h) throw new StateError('Save data has a corrupt map.');
  const state = copy as unknown as GameState;
  state.map = {
    w: m.w,
    h: m.h,
    tile,
    bld: new Int32Array(bldBytes.buffer.slice(bldBytes.byteOffset, bldBytes.byteOffset + bldBytes.byteLength)),
    parcel: new Int16Array(parcelBytes.buffer.slice(parcelBytes.byteOffset, parcelBytes.byteOffset + parcelBytes.byteLength)),
  };
  state.pollution = unb64(j.pollution as string);
  state.landValue = unb64(j.landValue as string);
  state.flags = state.flags ?? { rev: 1 };
  touch(state);
  return state;
}

/** Stable fingerprint of the whole state, used by the determinism tests. */
export function hashState(state: GameState): string {
  return hashString(JSON.stringify(saveState(state))).toString(16);
}
