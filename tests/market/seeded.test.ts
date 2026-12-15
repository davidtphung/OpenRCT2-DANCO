// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The seeded baseline and its deterministic simulated history (shared browser/server code).

import { describe, expect, it } from 'vitest';
import {
  NOTE_NO_ISO,
  SEED_SOURCE_COMMODITIES,
  SEED_SOURCE_REGIONS,
  findCommodity,
  parseSeedData,
  seededCommodity,
  seededGridMix,
  seededHistory,
  seededRetail,
  seededWholesale,
  wholesaleSeasonalFactor,
} from '../../src/market/seeded.js';
import { buildSeededSnapshot, carbonIntensityOf } from '../../src/market/snapshot.js';
import { TEST_SEED, testRegion } from './helpers.js';

describe('parseSeedData', () => {
  it('narrows regions and commodities and keeps the live series reference', () => {
    expect(TEST_SEED.regions.map((r) => r.id)).toEqual(['texas', 'nova', 'california', 'arizona']);
    expect(testRegion('texas')).toMatchObject({ state: 'TX', iso: 'ERCOT', isoZone: 'HB_NORTH', balancingAuthority: 'ERCO', retailIndustrialCents: 6.6 });
    expect(findCommodity(TEST_SEED, 'gas')?.live).toEqual({ provider: 'eia', route: 'natural-gas/pri/fut', series: 'RNGWHHD', frequency: 'daily' });
    expect(findCommodity(TEST_SEED, 'coal')?.live?.proxy).toContain('Australian thermal coal');
    expect(findCommodity(TEST_SEED, 'lithium')?.live).toBeNull();
  });

  it('treats an unknown ISO as NONE and fills missing grid-mix keys with 0', () => {
    const seed = parseSeedData(
      { _meta: { seedDate: '2026-01-01' }, regions: [{ id: 'x', state: 'XX', iso: 'MISO', market: { retailIndustrialCents: 1, retailCommercialCents: 2, wholesaleUsdMWh: 3, demandChargeUsdKwMonth: 4 }, gridMix: { gas: 1 } }] },
      { _meta: { seedDate: '2026-01-01' }, commodities: [] },
    );
    expect(seed.regions[0]!.iso).toBe('NONE');
    expect(seed.regions[0]!.gridMix).toEqual({ gas: 1, coal: 0, nuclear: 0, solar: 0, wind: 0, hydro: 0, geothermal: 0, other: 0 });
  });

  it('throws on malformed seed files instead of inventing values', () => {
    const okCommodities = { _meta: { seedDate: '2026-01-01' }, commodities: [] };
    const okRegions = { _meta: { seedDate: '2026-01-01' }, regions: [] };
    expect(() => parseSeedData({}, okCommodities)).toThrow(/regions\.json/);
    expect(() => parseSeedData(okRegions, null)).toThrow(/commodities\.json/);
    expect(() => parseSeedData({ regions: [] }, okCommodities)).toThrow(/seedDate/);
    expect(() => parseSeedData({ ...okRegions, regions: [{ id: 'x', state: 'XX', market: {}, gridMix: {} }] }, okCommodities)).toThrow(/retailIndustrialCents/);
    expect(() => parseSeedData(okRegions, { ...okCommodities, commodities: [{ symbol: 'gas', unit: '$', basePrice: 0 }] })).toThrow(/basePrice/);
  });
});

describe('seeded current values', () => {
  it('are labelled ILLUSTRATIVE, not live, as of the seed date', () => {
    const texas = testRegion('texas');
    expect(seededRetail(TEST_SEED, texas, 'industrial')).toEqual({
      value: 6.6, unit: 'cents/kWh', asOf: '2026-12-15', source: 'Seeded baseline (data/regions.json, ILLUSTRATIVE)', isLive: false, isStale: false, note: expect.stringContaining('simulated'),
    });
    expect(seededRetail(TEST_SEED, texas, 'commercial').value).toBe(8.9);
    expect(seededWholesale(TEST_SEED, texas)).toMatchObject({ value: 33, unit: '$/MWh', isLive: false, source: SEED_SOURCE_REGIONS });
    expect(seededCommodity(TEST_SEED, findCommodity(TEST_SEED, 'gas')!)).toMatchObject({ value: 3.2, unit: '$/MMBtu', asOf: '2026-12-15', isLive: false, source: SEED_SOURCE_COMMODITIES });
    expect(SEED_SOURCE_COMMODITIES).toBe('Seeded baseline (data/commodities.json, ILLUSTRATIVE)');
  });

  it('says so when a region has no ISO', () => {
    expect(seededWholesale(TEST_SEED, testRegion('arizona')).note).toBe('no ISO in this region: simulated hub proxy');
    expect(seededWholesale(TEST_SEED, testRegion('texas')).note).not.toContain('no ISO');
    expect(NOTE_NO_ISO).toBe('no ISO in this region: simulated hub proxy');
  });

  it('grid mix has all eight keys and a derived, simplified carbon intensity', () => {
    const gridMix = seededGridMix(TEST_SEED, testRegion('texas'));
    expect(Object.keys(gridMix.value).sort()).toEqual(['coal', 'gas', 'geothermal', 'hydro', 'nuclear', 'other', 'solar', 'wind']);
    const carbon = carbonIntensityOf(gridMix);
    // 0.5 gas x 0.41 + 0.1 coal x 1.0 + 0.05 other x 0.4, shares sum to 1
    expect(carbon.value).toBeCloseTo(0.325, 4);
    expect(carbon).toMatchObject({ unit: 'tCO2/MWh', isLive: false, isStale: false, asOf: '2026-12-15' });
    expect(carbon.note).toContain('derived, simplified');
  });

  it('carbon intensity renormalises shares that do not sum to 1 and inherits live/stale flags', () => {
    const carbon = carbonIntensityOf({ value: { gas: 2, coal: 2 }, unit: 'share', asOf: '2026-12-15T16:00:00Z', source: 'X', sourceUrl: 'https://example.org', isLive: true, isStale: true });
    expect(carbon.value).toBeCloseTo((0.41 + 1) / 2, 4);
    expect(carbon).toMatchObject({ isLive: true, isStale: true, sourceUrl: 'https://example.org' });
    expect(carbonIntensityOf({ value: {}, unit: 'share', asOf: 'x', source: 'X', isLive: false, isStale: false }).value).toBe(0);
  });
});

describe('seededHistory', () => {
  const gas = { kind: 'commodity', id: 'gas', days: 365 } as const;

  it('is deterministic: the same input always gives the same output', () => {
    expect(seededHistory(TEST_SEED, gas)).toEqual(seededHistory(TEST_SEED, gas));
    expect(seededHistory(TEST_SEED, { kind: 'wholesale', id: 'texas', days: 365 })).toEqual(seededHistory(TEST_SEED, { kind: 'wholesale', id: 'texas', days: 365 }));
    expect(seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', sector: 'commercial', days: 365 })).toEqual(
      seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', sector: 'commercial', days: 365 }),
    );
  });

  it('is pinned: these exact numbers must never change (replays and leaderboards depend on them)', () => {
    const points = seededHistory(TEST_SEED, gas).value;
    expect(points.slice(-4)).toMatchInlineSnapshot(`
      [
        {
          "t": "2026-12-12",
          "value": 3.3083,
        },
        {
          "t": "2026-12-13",
          "value": 3.2927,
        },
        {
          "t": "2026-12-14",
          "value": 3.2404,
        },
        {
          "t": "2026-12-15",
          "value": 3.2,
        },
      ]
    `);
    expect(points[0]).toMatchInlineSnapshot(`
      {
        "t": "2025-12-16",
        "value": 5.1401,
      }
    `);
  });

  it('is clearly labelled as simulated history', () => {
    const h = seededHistory(TEST_SEED, gas);
    expect(h).toMatchObject({ unit: '$/MMBtu', asOf: '2026-12-15', isLive: false, isStale: false, source: SEED_SOURCE_COMMODITIES });
    expect(h.note).toContain('simulated history');
    expect(seededHistory(TEST_SEED, { kind: 'wholesale', id: 'arizona', days: 30 }).note).toContain('no ISO in this region');
  });

  it('gives daily points ending on the seed date at exactly the seeded base price', () => {
    const points = seededHistory(TEST_SEED, gas).value;
    expect(points).toHaveLength(365);
    expect(points[364]).toEqual({ t: '2026-12-15', value: 3.2 });
    expect(points[0]!.t).toBe('2025-12-16');
    expect(points.map((p) => p.t)).toEqual([...points.map((p) => p.t)].sort());
    for (const p of points) {
      expect(p.value).toBeGreaterThan(3.2 / 5);
      expect(p.value).toBeLessThan(3.2 * 5);
    }
    expect(new Set(points.map((p) => p.value)).size).toBeGreaterThan(300); // it does move
  });

  it('a shorter request is exactly the tail of a longer one', () => {
    const long = seededHistory(TEST_SEED, gas).value;
    expect(seededHistory(TEST_SEED, { ...gas, days: 30 }).value).toEqual(long.slice(-30));
    expect(seededHistory(TEST_SEED, { ...gas, days: 1 }).value).toEqual(long.slice(-1));
  });

  it('clamps the window to 1..365 days', () => {
    expect(seededHistory(TEST_SEED, { ...gas, days: 5000 }).value).toHaveLength(365);
    expect(seededHistory(TEST_SEED, { ...gas, days: 0 }).value).toHaveLength(1);
    expect(seededHistory(TEST_SEED, { ...gas, days: Number.NaN }).value).toHaveLength(365);
  });

  it('different series differ', () => {
    const a = seededHistory(TEST_SEED, { kind: 'wholesale', id: 'texas', days: 60 }).value.map((p) => p.value / 33);
    const b = seededHistory(TEST_SEED, { kind: 'wholesale', id: 'nova', days: 60 }).value.map((p) => p.value / 42);
    expect(a).not.toEqual(b);
  });

  it('wholesale history has a summer and a winter bump', () => {
    const at = (d: string): number => wholesaleSeasonalFactor(Date.parse(d));
    expect(at('2026-07-25')).toBeGreaterThan(at('2026-04-15') * 1.15);
    expect(at('2026-01-20')).toBeGreaterThan(at('2026-04-15') * 1.08);
    expect(at('2026-07-25')).toBeGreaterThan(at('2026-01-20'));
    expect(at('2026-12-31')).toBeCloseTo(at('2026-01-01'), 2); // continuous across New Year

    const points = seededHistory(TEST_SEED, { kind: 'wholesale', id: 'texas', days: 365 }).value;
    const mean = (month: string): number => {
      const values = points.filter((p) => p.t.slice(5, 7) === month).map((p) => p.value);
      return values.reduce((a, b) => a + b, 0) / values.length;
    };
    expect(points[364]).toEqual({ t: '2026-12-15', value: 33 });
    expect(mean('07')).toBeGreaterThan(mean('04'));
    expect(mean('07')).toBeGreaterThan(mean('10'));
  });

  it('retail history is monthly and ends in the seed month at the seeded rate', () => {
    const h = seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', sector: 'industrial', days: 365 });
    expect(h.unit).toBe('cents/kWh');
    expect(h.value).toHaveLength(13);
    expect(h.value[0]!.t).toBe('2025-12');
    expect(h.value[12]).toEqual({ t: '2026-12', value: 6.6 });
    expect(seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', days: 365 })).toEqual(h); // sector defaults to industrial
    expect(seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', sector: 'commercial', days: 365 }).value[12]!.value).toBe(8.9);
    expect(seededHistory(TEST_SEED, { kind: 'retail', id: 'texas', days: 90 }).value).toEqual(h.value.slice(-4));
  });

  it('throws RangeError for an unknown region or symbol', () => {
    expect(() => seededHistory(TEST_SEED, { kind: 'commodity', id: 'unobtainium', days: 30 })).toThrow(RangeError);
    expect(() => seededHistory(TEST_SEED, { kind: 'wholesale', id: 'atlantis', days: 30 })).toThrow(RangeError);
  });
});

describe('buildSeededSnapshot', () => {
  it('assembles an all-offline snapshot with trends for every history', () => {
    const s = buildSeededSnapshot(TEST_SEED, 'texas');
    expect(s.regionId).toBe('texas');
    expect(s.fetchedAt).toBe('2026-12-15T00:00:00.000Z');
    expect(Object.keys(s.commodities)).toEqual(['gas', 'coal', 'lithium']);
    expect(Object.keys(s.history).sort()).toEqual(['coal', 'gas', 'lithium', 'retailIndustrial', 'wholesale']);
    expect(Object.keys(s.trends).sort()).toEqual(Object.keys(s.history).sort());
    for (const t of Object.values(s.trends)) {
      expect(t.d30).not.toBeNull();
      expect(t.d365).not.toBeNull();
    }
    expect(s.trends['gas']!.d7).not.toBeNull();
    expect(s.trends['retailIndustrial']!.d7).toBeNull(); // monthly data cannot give a 7-day trend
    expect(() => buildSeededSnapshot(TEST_SEED, 'atlantis')).toThrow(RangeError);
  });
});
