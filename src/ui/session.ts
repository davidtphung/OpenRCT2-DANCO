// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Wires the platform layer (login, saves, sync, profile, leaderboard) to the
// game. One instance per page load. With no keys configured everything runs in
// dev mode against local storage.

import {
  createAuth,
  createDevCloudStore,
  createEmailService,
  createIndexedDbStore,
  createLeaderboard,
  createProfileStore,
  createSaveManager,
  createSupabaseCloudStore,
  createSyncEngine,
  readEnv,
  type AuthUser,
  type SaveEnvelope,
  type SaveMeta,
} from '../platform';
import { CHIPS, dateLabel, dayOf, loadState, saveState, scenario, type GameState, type MarketBaseline, region } from '../sim';
import { fetchGpuBoard, fetchHazards, fetchConditions, getMarketSnapshot, fixedSnapshot, seededSnapshot, snapshotBadge, seasonalFactors } from '../market/client';
import { badgeOf, type MarketSnapshot } from '../market/types';

export const env = readEnv();
export const auth = createAuth({ env });
const local = createIndexedDbStore();
export const saves = createSaveManager({ local });
const cloud = env.authMode === 'supabase' ? createSupabaseCloudStore(env) : createDevCloudStore();
export const sync = createSyncEngine({ local, cloud });
export const profiles = createProfileStore({ env });
export const emails = createEmailService({ env });
export const leaderboard = createLeaderboard({ env });

export function metaOf(state: GameState): SaveMeta {
  const firm = state.firms[0]!;
  return {
    title: `${firm.name} in ${region(state.cfg.regionId).name}`,
    regionId: state.cfg.regionId,
    scenarioId: state.cfg.scenarioId,
    mode: state.cfg.baseline.mode,
    gameDay: dayOf(state.tick),
    dateLabel: dateLabel(state.tick),
    cash: Math.round(firm.cash),
    vp: firm.vp.total,
    seed: String(state.cfg.seed),
  };
}

export async function saveGame(user: AuthUser, state: GameState, kind: 'auto' | 'manual', name?: string, id?: string): Promise<SaveEnvelope> {
  const meta = metaOf(state);
  const payload = saveState(state);
  if (kind === 'auto') return saves.autosave({ userId: user.id, meta, state: payload });
  return saves.save({ userId: user.id, id, kind, name: name ?? `${scenario(state.cfg.scenarioId).name}, ${meta.dateLabel}`, meta, state: payload });
}

export async function loadGame(id: string): Promise<GameState> {
  const envlp = await saves.load(id);
  return loadState(envlp.state);
}

/** The last live snapshot fetched this session, per region, for the rate card's trends. */
export const snapshots = new Map<string, MarketSnapshot>();

/** Fetch the market snapshot for a region (live if the backend has keys, else seeded) and freeze it into a baseline. */
export async function baselineFor(regionId: string, mode: 'real' | 'fixed'): Promise<{ baseline: MarketBaseline; snapshot: MarketSnapshot }> {
  let snapshot: MarketSnapshot;
  if (mode === 'fixed') snapshot = fixedSnapshot(regionId);
  else {
    try {
      snapshot = await getMarketSnapshot(regionId);
    } catch {
      snapshot = seededSnapshot(regionId);
    }
  }
  snapshots.set(regionId, snapshot);
  const commodities: Record<string, number> = {};
  const seasonal: Record<string, number[]> = {};
  const provenance: MarketBaseline['provenance'] = {};
  for (const [sym, dp] of Object.entries(snapshot.commodities)) {
    commodities[sym] = dp.value;
    provenance[sym] = { source: dp.source, asOf: dp.asOf, badge: badgeOf(dp) };
    const hist = snapshot.history[sym];
    // Real history, where we have it, shapes the seasonal curve replayed on game time.
    if (hist && hist.isLive && hist.value.length >= 300) seasonal[sym] = seasonalFactors(hist.value);
  }
  provenance.wholesale = { source: snapshot.wholesale.source, asOf: snapshot.wholesale.asOf, badge: badgeOf(snapshot.wholesale) };
  provenance.retailIndustrial = { source: snapshot.retailIndustrial.source, asOf: snapshot.retailIndustrial.asOf, badge: badgeOf(snapshot.retailIndustrial) };
  provenance.retailCommercial = { source: snapshot.retailCommercial.source, asOf: snapshot.retailCommercial.asOf, badge: badgeOf(snapshot.retailCommercial) };
  provenance.overall = { source: mode === 'fixed' ? 'Fixed scenario snapshot' : 'Market backend', asOf: snapshot.fetchedAt, badge: snapshotBadge(snapshot) };
  const reg = region(regionId);
  const [liveEvents, conditions, board] = mode === 'real' ? await Promise.all([fetchHazards(reg.lat, reg.lon), fetchConditions(reg.lat, reg.lon), fetchGpuBoard()]) : [[], undefined, null];
  // Live GPU rental prices by chip (median $/GPU-hour on the marketplace), for the chips the board covers.
  let chips: Record<string, number> | undefined;
  for (const c of CHIPS) {
    const q = board?.quotes.find((x) => x.id === c.vast);
    if (q && q.usdPerGpuHour > 0) (chips ??= {})[c.id] = q.usdPerGpuHour;
  }
  return {
    snapshot,
    baseline: {
      mode,
      fetchedAt: snapshot.fetchedAt,
      wholesaleUsdMWh: snapshot.wholesale.value,
      retailIndustrialCents: snapshot.retailIndustrial.value,
      retailCommercialCents: snapshot.retailCommercial.value,
      commodities,
      seasonal,
      provenance,
      liveEvents,
      conditions,
      ...(chips ? { chips } : {}),
    },
  };
}

/**
 * Continuing a Real-World game: fetch today's live data and re-anchor the game to it (the
 * starting-data labels, and the base price of every commodity that has a live reading). A game
 * started while the market backend was unreachable stops showing OFFLINE once data arrives.
 * Fixed Scenario games are never touched. Resolves true when live data was applied.
 */
export async function refreshLiveData(state: GameState): Promise<boolean> {
  const b = state.cfg.baseline;
  if (b.mode !== 'real') return false;
  const { baseline } = await baselineFor(state.cfg.regionId, 'real');
  if ((baseline.provenance.overall?.badge ?? 'OFFLINE') === 'OFFLINE') return false;
  b.provenance = baseline.provenance;
  b.fetchedAt = baseline.fetchedAt;
  // Keep the game's power market anchored to the real one: blend the live wholesale price in
  // gently (a single real-time spike does not whipsaw the game).
  const liveW = baseline.provenance.wholesale?.badge === 'LIVE' ? baseline.wholesaleUsdMWh : NaN;
  if (Number.isFinite(liveW) && liveW > 0 && b.wholesaleUsdMWh > 0) {
    const target = 0.7 * b.wholesaleUsdMWh + 0.3 * liveW;
    state.grid.priceScale *= Math.max(0.85, Math.min(1.18, target / b.wholesaleUsdMWh));
    b.wholesaleUsdMWh = target;
  }
  b.liveWholesale = Number.isFinite(liveW) ? liveW : undefined;
  b.retailIndustrialCents = baseline.retailIndustrialCents;
  b.retailCommercialCents = baseline.retailCommercialCents;
  if (baseline.chips) b.chips = { ...b.chips, ...baseline.chips };
  for (const [sym, v] of Object.entries(baseline.commodities)) {
    if ((baseline.provenance[sym]?.badge ?? 'OFFLINE') !== 'OFFLINE' && Number.isFinite(v) && v > 0) {
      b.commodities[sym] = v;
      state.market.base[sym] = v;
    }
  }
  return true;
}
