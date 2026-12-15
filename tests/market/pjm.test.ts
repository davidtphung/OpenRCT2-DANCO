// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Contract tests for PjmProvider against a SYNTHETIC fixture shaped like the documented
// Data Miner 2 rt_hrl_lmps response (see fixtures/README.md). Not a test of the live API.

import { describe, expect, it } from 'vitest';
import { PjmProvider, pjmDateRange } from '../../server/market/providers/pjm.js';
import lmpFixture from './fixtures/pjm-rt-hrl-lmps.DOM.json';
import { NOW, fakeFetch, hangingFetch, jsonResponse, providerDeps, testRegion } from './helpers.js';

const KEY = 'SECRET_PJM_KEY_321';
const nova = testRegion('nova');

/** `key` omitted = configured with KEY; pass undefined or '' explicitly for "no key". */
function provider(respond: Parameters<typeof fakeFetch>[0], now = NOW, ...key: [string | undefined] | []) {
  const fake = fakeFetch(respond);
  return { pjm: new PjmProvider(providerDeps(fake.fetch, { now: () => now }), key.length > 0 ? key[0] : KEY), calls: fake.calls };
}

describe('PjmProvider', () => {
  it('builds the documented rt_hrl_lmps query with the key in the subscription header only', async () => {
    const { pjm, calls } = provider(() => jsonResponse(lmpFixture));
    await pjm.getWholesalePrice(nova);
    expect(calls).toHaveLength(1);
    const { url, method, headers } = calls[0]!;
    expect(method).toBe('GET');
    expect(url.origin + url.pathname).toBe('https://api.pjm.com/api/v1/rt_hrl_lmps');
    // "Now" is 13:00 Eastern on 2026-12-15: yesterday 00:00 to today 23:59, Eastern time.
    expect(Object.fromEntries(url.searchParams)).toEqual({
      rowCount: '48',
      startRow: '1',
      datetime_beginning_ept: '12-14-2026 00:00 to 12-15-2026 23:59',
      type: 'ZONE',
      zone: 'DOM',
      fields: 'datetime_beginning_ept,pnode_name,total_lmp_rt',
    });
    expect(headers.get('ocp-apim-subscription-key')).toBe(KEY);
    expect(url.toString()).not.toContain(KEY);
  });

  it('uses Eastern dates for the range (early UTC morning is still the previous Eastern day)', async () => {
    const { pjm, calls } = provider(() => jsonResponse(lmpFixture), Date.parse('2026-12-16T03:00:00Z')); // 22:00 Eastern on the 15th
    await pjm.getWholesalePrice(nova);
    expect(calls[0]!.url.searchParams.get('datetime_beginning_ept')).toBe('12-14-2026 00:00 to 12-15-2026 23:59');
    expect(pjmDateRange({ year: 2026, month: 3, day: 1, hour: 0, minute: 0 }, { year: 2026, month: 3, day: 2, hour: 0, minute: 0 })).toBe('3-1-2026 00:00 to 3-2-2026 23:59');
  });

  it('returns the latest hour with a price, converting Eastern time to UTC', async () => {
    const { pjm } = provider(() => jsonResponse(lmpFixture));
    const point = await pjm.getWholesalePrice(nova);
    // The 13:00 row is null, so 12:00 EST (17:00Z) is the latest.
    expect(point).toMatchObject({ value: 44.75, unit: '$/MWh', asOf: '2026-12-15T17:00:00.000Z', isLive: true, isStale: false });
    expect(point.source).toBe('PJM Data Miner 2 rt_hrl_lmps (DOM zone)');
    expect(JSON.stringify(point)).not.toContain(KEY);
  });

  it('serves the hours as history, oldest first; a repeated hour keeps the later (newer) row', async () => {
    const { pjm, calls } = provider(() => jsonResponse(lmpFixture));
    const history = await pjm.getHistory({ kind: 'wholesale', id: 'nova', days: 365 });
    expect(history.value).toEqual([
      { t: '2026-12-14T05:00:00.000Z', value: 28.4 },
      { t: '2026-12-14T22:00:00.000Z', value: 71.9 },
      { t: '2026-12-15T15:00:00.000Z', value: 39.125 },
      { t: '2026-12-15T16:00:00.000Z', value: 41.5 },
      { t: '2026-12-15T17:00:00.000Z', value: 44.75 },
    ]);
    expect(history).toMatchObject({ unit: '$/MWh', asOf: '2026-12-15T17:00:00.000Z', isLive: true });
    await pjm.getWholesalePrice(nova);
    expect(calls).toHaveLength(1);
  });

  it('converts Eastern daylight time in summer and prefers a UTC field when one is present', async () => {
    const summer = { items: [{ datetime_beginning_ept: '2026-07-15T14:00:00', pnode_name: 'DOM', total_lmp_rt: 60 }] };
    expect((await provider(() => jsonResponse(summer), Date.parse('2026-07-15T19:30:00Z')).pjm.getWholesalePrice(nova)).asOf).toBe('2026-07-15T18:00:00.000Z');
    const withUtc = { items: [{ datetime_beginning_utc: '2026-12-15T17:00:00', datetime_beginning_ept: 'garbage', pnode_name: 'DOM', total_lmp_rt: 50 }] };
    expect((await provider(() => jsonResponse(withUtc)).pjm.getWholesalePrice(nova)).asOf).toBe('2026-12-15T17:00:00.000Z');
  });

  it('uses only the zone aggregate when several pricing nodes come back, and refuses an ambiguous answer', async () => {
    const mixed = { items: [
      { datetime_beginning_ept: '2026-12-15T12:00:00', pnode_name: 'DOM', total_lmp_rt: 44.75 },
      { datetime_beginning_ept: '2026-12-15T12:00:00', pnode_name: 'SOME BUS 230 KV', total_lmp_rt: 999 },
    ] };
    expect((await provider(() => jsonResponse(mixed)).pjm.getWholesalePrice(nova)).value).toBe(44.75);
    const ambiguous = { items: [
      { datetime_beginning_ept: '2026-12-15T12:00:00', pnode_name: 'BUS A', total_lmp_rt: 1 },
      { datetime_beginning_ept: '2026-12-15T12:00:00', pnode_name: 'BUS B', total_lmp_rt: 2 },
    ] };
    await expect(provider(() => jsonResponse(ambiguous)).pjm.getWholesalePrice(nova)).rejects.toMatchObject({ reason: 'malformed' });
  });

  it('declines regions outside PJM and non-wholesale requests, without calling fetch', async () => {
    const { pjm, calls } = provider(() => jsonResponse(lmpFixture));
    for (const id of ['texas', 'california', 'arizona']) {
      await expect(pjm.getWholesalePrice(testRegion(id))).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'unsupported' });
    }
    await expect(pjm.getRetailRate(nova, 'industrial')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(pjm.getCommodity('gas')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(pjm.getHistory({ kind: 'commodity', id: 'gas', days: 1 })).rejects.toMatchObject({ reason: 'unsupported' });
    expect(calls).toHaveLength(0);
  });

  it('missing key -> ProviderUnavailable without calling fetch', async () => {
    for (const key of [undefined, '']) {
      const { pjm, calls } = provider(() => jsonResponse(lmpFixture), NOW, key);
      await expect(pjm.getWholesalePrice(nova)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'missing-key', message: 'pjm: missing PJM_API_KEY' });
      await expect(pjm.getHistory({ kind: 'wholesale', id: 'nova', days: 1 })).rejects.toMatchObject({ reason: 'missing-key' });
      expect(calls).toHaveLength(0);
    }
  });

  it.each([429, 500, 401])('HTTP %i -> ProviderUnavailable that does not leak the key', async (status) => {
    const { pjm } = provider(() => jsonResponse({ statusCode: status, message: `Access denied due to invalid subscription key ${KEY}` }, status));
    const err: unknown = await pjm.getWholesalePrice(nova).catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'ProviderUnavailable', reason: 'http', message: `pjm: HTTP ${status}` });
    expect(String(err)).not.toContain(KEY);
  });

  it.each([
    ['an empty object', {}],
    ['items that is not an array', { items: { a: 1 } }],
    ['no items', { items: [] }],
    ['only unusable items', { items: [{ datetime_beginning_ept: '2026-12-15T12:00:00', total_lmp_rt: null }, { datetime_beginning_ept: 'noon', total_lmp_rt: 40 }, { total_lmp_rt: 40 }, 'row', null] }],
  ])('malformed payload (%s) -> ProviderUnavailable', async (_label, payload) => {
    const { pjm } = provider(() => jsonResponse(payload));
    await expect(pjm.getWholesalePrice(nova)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
  });

  it('a hang times out', async () => {
    const pjm = new PjmProvider(providerDeps(hangingFetch, { timeoutMs: 20 }), KEY);
    await expect(pjm.getWholesalePrice(nova)).rejects.toMatchObject({ reason: 'timeout' });
  });
});
