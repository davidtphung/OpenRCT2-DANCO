// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Live conditions that move power prices, for a map region:
//  - temperature now, from the National Weather Service hourly forecast (no key, public domain);
//  - share of US nuclear capacity offline today, from EIA's nuclear outages data (EIA key).
// Each part fails independently; missing parts are simply absent. Verified live 2026-12-15 (NWS).

export const CONDITION_SOURCES = {
  nwsPoints: 'https://api.weather.gov/points/',
  eiaOutages: 'https://api.eia.gov/v2/nuclear-outages/us-nuclear-outages/data/',
  userAgent: 'PoweredLandTycoon/0.1 (educational game; https://poweredlandtycoon.com)',
  ttlMs: 30 * 60 * 1000,
} as const;

export interface Conditions {
  tempC?: number;
  tempLabel?: string;
  nuclearOutagePct?: number;
  nuclearOutageAsOf?: string;
  asOf: string;
  sources: string[];
  isLive: boolean;
  note?: string;
}

const cache = new Map<string, { at: number; value: Conditions }>();

async function getJson(fetchFn: typeof fetch, url: string, headers: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetchFn(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

const rec = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

export async function getConditions(lat: number, lon: number, eiaKey: string | undefined, fetchFn: typeof fetch, now: () => number): Promise<Conditions> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && now() - hit.at < CONDITION_SOURCES.ttlMs) return hit.value;
  const out: Conditions = { asOf: new Date(now()).toISOString(), sources: [], isLive: false };
  const problems: string[] = [];
  await Promise.all([
    (async () => {
      try {
        const headers = { 'user-agent': CONDITION_SOURCES.userAgent, accept: 'application/geo+json' };
        const point = rec(rec(await getJson(fetchFn, `${CONDITION_SOURCES.nwsPoints}${lat.toFixed(4)},${lon.toFixed(4)}`, headers))['properties']);
        const hourly = typeof point['forecastHourly'] === 'string' ? point['forecastHourly'] : null;
        if (!hourly || !hourly.startsWith('https://api.weather.gov/')) throw new Error('no hourly forecast');
        const periods = rec(rec(await getJson(fetchFn, hourly, headers))['properties'])['periods'];
        const first = Array.isArray(periods) ? rec(periods[0]) : {};
        const t = Number(first['temperature']);
        if (!Number.isFinite(t)) throw new Error('no temperature');
        out.tempC = Math.round((first['temperatureUnit'] === 'F' ? ((t - 32) * 5) / 9 : t) * 10) / 10;
        out.tempLabel = typeof first['shortForecast'] === 'string' ? first['shortForecast'] : '';
        out.sources.push('National Weather Service hourly forecast');
      } catch (err) {
        problems.push(`NWS: ${err instanceof Error ? err.message : 'failed'}`);
      }
    })(),
    (async () => {
      if (!eiaKey) {
        problems.push('EIA: missing EIA_API_KEY');
        return;
      }
      try {
        const u = new URL(CONDITION_SOURCES.eiaOutages);
        u.searchParams.set('api_key', eiaKey);
        u.searchParams.set('frequency', 'daily');
        u.searchParams.append('data[]', 'capacity');
        u.searchParams.append('data[]', 'outage');
        u.searchParams.append('data[]', 'percentOutage');
        u.searchParams.set('sort[0][column]', 'period');
        u.searchParams.set('sort[0][direction]', 'desc');
        u.searchParams.set('length', '1');
        const rows = rec(rec(await getJson(fetchFn, u.toString(), { accept: 'application/json' }))['response'])['data'];
        const row = Array.isArray(rows) ? rec(rows[0]) : {};
        let pct = Number(row['percentOutage']);
        if (!Number.isFinite(pct)) pct = (Number(row['outage']) / Number(row['capacity'])) * 100;
        if (!Number.isFinite(pct)) throw new Error('no outage figure');
        out.nuclearOutagePct = Math.round(pct * 10) / 10;
        out.nuclearOutageAsOf = typeof row['period'] === 'string' ? row['period'] : undefined;
        out.sources.push('EIA US nuclear outages (daily)');
      } catch (err) {
        // Never echo the URL: it carries the key.
        problems.push(`EIA nuclear outages: ${err instanceof Error && !err.message.includes('api_key') ? err.message : 'failed'}`);
      }
    })(),
  ]);
  out.isLive = out.sources.length > 0;
  if (problems.length) out.note = problems.join('; ');
  if (out.isLive) cache.set(key, { at: now(), value: out });
  return out;
}
