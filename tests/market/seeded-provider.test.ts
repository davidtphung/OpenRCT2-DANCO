// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// SeededProvider: the always-available, clearly labelled baseline at the end of the chain.

import { describe, expect, it } from 'vitest';
import { ProviderUnavailable } from '../../server/market/errors.js';
import { SeededProvider } from '../../server/market/providers/seeded.js';
import { seededHistory } from '../../src/market/seeded.js';
import { badgeOf } from '../../src/market/types.js';
import { TEST_SEED, testRegion } from './helpers.js';

const seeded = new SeededProvider(() => TEST_SEED);
const texas = testRegion('texas');

describe('SeededProvider', () => {
  it('serves retail, wholesale, grid mix and commodities from the seed files, never as live', async () => {
    const points = [
      await seeded.getRetailRate(texas, 'industrial'),
      await seeded.getRetailRate(texas, 'commercial'),
      await seeded.getWholesalePrice(texas),
      await seeded.getCommodity('gas'),
      await seeded.getCommodity('lithium'),
    ];
    expect(points.map((p) => p.value)).toEqual([6.6, 8.9, 33, 3.2, 12500]);
    expect(points.map((p) => p.unit)).toEqual(['cents/kWh', 'cents/kWh', '$/MWh', '$/MMBtu', '$/t']);
    for (const p of points) {
      expect(p).toMatchObject({ isLive: false, isStale: false, asOf: '2026-12-15' });
      expect(p.source).toMatch(/^Seeded baseline \(data\/(regions|commodities)\.json, ILLUSTRATIVE\)$/);
      expect(badgeOf(p)).toBe('OFFLINE');
    }
    const mix = await seeded.getGridMix(texas);
    expect(mix.isLive).toBe(false);
    expect(Object.values(mix.value).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(seeded.demandCharge(texas)).toMatchObject({ value: 6, unit: '$/kW-month', isLive: false });
  });

  it('labels the wholesale price of a region without an ISO as a simulated hub proxy', async () => {
    expect((await seeded.getWholesalePrice(testRegion('arizona'))).note).toBe('no ISO in this region: simulated hub proxy');
  });

  it('returns the shared deterministic simulated history', async () => {
    const req = { kind: 'commodity', id: 'gas', days: 90 } as const;
    const first = await seeded.getHistory(req);
    expect(first).toEqual(await seeded.getHistory(req));
    expect(first).toEqual(seededHistory(TEST_SEED, req));
    expect(first.note).toContain('simulated history');
    expect(first.isLive).toBe(false);
  });

  it('throws ProviderUnavailable for an unknown region or symbol instead of making something up', async () => {
    const atlantis = { ...texas, id: 'atlantis' };
    await expect(seeded.getCommodity('unobtainium')).rejects.toBeInstanceOf(ProviderUnavailable);
    await expect(seeded.getRetailRate(atlantis, 'industrial')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(seeded.getWholesalePrice(atlantis)).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(seeded.getGridMix(atlantis)).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(seeded.getHistory({ kind: 'commodity', id: 'unobtainium', days: 30 })).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(seeded.getHistory({ kind: 'wholesale', id: 'atlantis', days: 30 })).rejects.toBeInstanceOf(ProviderUnavailable);
  });
});
