// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Live natural-hazard signals for a map region, from two free US government feeds (no keys,
// public domain): National Weather Service active alerts at the region's coordinates, and USGS
// earthquakes nearby in the last week. Each is mapped to one of the game's event cards.
// Verified live 2026-12-15.

export const HAZARD_SOURCES = {
  nws: 'https://api.weather.gov/alerts/active',
  usgs: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
  userAgent: 'PoweredLandTycoon/0.1 (educational game; https://poweredlandtycoon.com)',
  quakeMinMagnitude: 5,
  quakeRadiusKm: 300,
  ttlMs: 15 * 60 * 1000,
} as const;

/** NWS alert names that correspond to the game's event cards. */
const NWS_TO_EVENT: [RegExp, string][] = [
  [/^(excessive|extreme) heat|^heat advisory/i, 'heat-wave'],
  [/^(winter storm|blizzard|ice storm|extreme cold)/i, 'winter-storm'],
  [/^(hurricane|tropical storm)/i, 'hurricane'],
  [/^(red flag|fire weather|fire warning)/i, 'wildfire'],
  [/^(flash flood|flood) warning/i, 'flood'],
];

export interface HazardSignal {
  /** Game event card id. */
  event: string;
  /** What the official source called it. */
  label: string;
  source: 'NWS' | 'USGS';
  until: string | null;
}

export interface HazardReport {
  signals: HazardSignal[];
  asOf: string;
  sources: string[];
  isLive: boolean;
  note?: string;
}

const cache = new Map<string, { at: number; report: HazardReport }>();

function str(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export async function getHazards(lat: number, lon: number, fetchFn: typeof fetch, now: () => number): Promise<HazardReport> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && now() - hit.at < HAZARD_SOURCES.ttlMs) return hit.report;
  const signals: HazardSignal[] = [];
  const failures: string[] = [];
  const headers = { 'user-agent': HAZARD_SOURCES.userAgent, accept: 'application/geo+json' };
  await Promise.all([
    (async () => {
      try {
        const res = await fetchFn(`${HAZARD_SOURCES.nws}?point=${lat.toFixed(4)},${lon.toFixed(4)}`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { features?: { properties?: Record<string, unknown> }[] };
        for (const f of body.features ?? []) {
          const label = str(f.properties?.['event']);
          if (!label) continue;
          const match = NWS_TO_EVENT.find(([re]) => re.test(label));
          if (match && !signals.some((s) => s.event === match[1])) signals.push({ event: match[1], label, source: 'NWS', until: str(f.properties?.['ends']) ?? str(f.properties?.['expires']) });
        }
      } catch (err) {
        failures.push(`NWS: ${err instanceof Error ? err.message : 'failed'}`);
      }
    })(),
    (async () => {
      try {
        const start = new Date(now() - 7 * 86_400_000).toISOString().slice(0, 10);
        const q = `format=geojson&starttime=${start}&minmagnitude=${HAZARD_SOURCES.quakeMinMagnitude}&latitude=${lat}&longitude=${lon}&maxradiuskm=${HAZARD_SOURCES.quakeRadiusKm}`;
        const res = await fetchFn(`${HAZARD_SOURCES.usgs}?${q}`, { headers: { 'user-agent': HAZARD_SOURCES.userAgent } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { features?: { properties?: Record<string, unknown> }[] };
        const quake = (body.features ?? [])[0]?.properties;
        if (quake) signals.push({ event: 'earthquake', label: `M${String(quake['mag'])} earthquake, ${String(quake['place'] ?? 'nearby')}`, source: 'USGS', until: null });
      } catch (err) {
        failures.push(`USGS: ${err instanceof Error ? err.message : 'failed'}`);
      }
    })(),
  ]);
  const report: HazardReport = {
    signals,
    asOf: new Date(now()).toISOString(),
    sources: ['National Weather Service active alerts', 'USGS earthquakes (M5+, 300 km, 7 days)'],
    isLive: failures.length < 2,
  };
  if (failures.length) report.note = failures.join('; ');
  if (report.isLive) cache.set(key, { at: now(), report });
  return report;
}
