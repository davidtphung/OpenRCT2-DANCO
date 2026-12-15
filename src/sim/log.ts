// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The in-game news log. Entries are part of the saved state so the feed
// survives a reload; the UI turns new entries into toasts and sounds.

import type { GameState, LogEntry } from './types';

const MAX_LOG = 240;

export function logEvent(
  state: GameState,
  kind: LogEntry['kind'],
  text: string,
  extra: { firm?: number; x?: number; y?: number; learn?: string } = {},
): void {
  state.log.push({ t: state.tick, kind, text, ...extra });
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}
