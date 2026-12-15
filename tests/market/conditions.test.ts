// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { describe, expect, it } from 'vitest';
import { getConditions } from '../../server/market/conditions';

const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });

describe('conditions (NWS temperature + EIA nuclear outages)', () => {
  it('converts °F to °C and reads the newest outage share', async () => {
    const seen: string[] = [];
    const f = (async (input: RequestInfo | URL) => {
      const u = String(input);
      seen.push(u);
      if (u.includes('/points/')) return json({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/FWD/80,108/forecast/hourly' } });
      if (u.includes('/forecast/hourly')) return json({ properties: { periods: [{ temperature: 50, temperatureUnit: 'F', shortForecast: 'Cloudy' }] } });
      if (u.includes('nuclear-outages')) return json({ response: { data: [{ period: '2026-12-14', capacity: '97000', outage: '9700', percentOutage: '10.0' }] } });
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const c = await getConditions(32.9, -96.81, 'k', f, () => 1_000);
    expect(c.tempC).toBe(10);
    expect(c.tempLabel).toBe('Cloudy');
    expect(c.nuclearOutagePct).toBe(10);
    expect(c.isLive).toBe(true);
    expect(c.sources).toHaveLength(2);
  });

  it('keeps going when one source fails and never echoes the key', async () => {
    const f = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('/points/')) return json({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/X/1,1/forecast/hourly' } });
      if (u.includes('/forecast/hourly')) return json({ properties: { periods: [{ temperature: 5, temperatureUnit: 'C' }] } });
      throw new Error(`boom ${u}`);
    }) as typeof fetch;
    const c = await getConditions(40.1, -75.2, 'SECRETKEY', f, () => 2_000);
    expect(c.tempC).toBe(5);
    expect(c.nuclearOutagePct).toBeUndefined();
    expect(JSON.stringify(c)).not.toContain('SECRETKEY');
  });
});

describe('GPU board', () => {
  it('reports median and range per model and skips models without enough offers', async () => {
    const { getGpuBoard } = await import('../../server/market/gpuBoard');
    const f = (async (input: RequestInfo | URL) => {
      const q = JSON.parse(decodeURIComponent(String(input).split('?q=')[1]!)) as { gpu_name: { eq: string } };
      if (q.gpu_name.eq !== 'H100 SXM') return json({ offers: [] });
      return json({ offers: [1, 2, 3, 4, 5].map((p) => ({ dph_total: p * 2, num_gpus: 2 })) });
    }) as typeof fetch;
    const b = await getGpuBoard(f, () => 5_000);
    expect(b.isLive).toBe(true);
    expect(b.quotes).toHaveLength(1);
    expect(b.quotes[0]).toMatchObject({ id: 'H100 SXM', usdPerGpuHour: 3, offers: 5 });
    expect(b.quotes[0]!.low).toBeLessThan(3);
    expect(b.quotes[0]!.high).toBeGreaterThan(3);
  });
});
