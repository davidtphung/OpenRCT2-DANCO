// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Contract tests for CaisoProvider against a SYNTHETIC CSV shaped like an OASIS PRC_LMP (DAM)
// download (see fixtures/README.md), zipped in the test. Not a test of the live API.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CaisoProvider, oasisDateTime, parseCsv } from '../../server/market/providers/caiso.js';
import { DAY, HOUR, NOW, buildZip, fakeFetch, hangingFetch, providerDeps, testRegion } from './helpers.js';

const CSV = readFileSync(path.join(process.cwd(), 'tests', 'market', 'fixtures', 'caiso-prc-lmp-dam.synthetic.csv'), 'utf8');
const california = testRegion('california');
const zipResponse = (csv = CSV, name = '20261215_20261216_PRC_LMP_DAM_20261215_10_00_00_v12.csv', options?: Parameters<typeof buildZip>[2]): Response =>
  new Response(buildZip(name, csv, options), { status: 200, headers: { 'content-type': 'application/x-zip-compressed' } });

function provider(respond: Parameters<typeof fakeFetch>[0], now = NOW) {
  const fake = fakeFetch(respond);
  return { caiso: new CaisoProvider(providerDeps(fake.fetch, { now: () => now })), calls: fake.calls };
}

describe('CaisoProvider', () => {
  it('builds the documented OASIS SingleZip query (no key, no auth header)', async () => {
    const { caiso, calls } = provider(() => zipResponse());
    await caiso.getWholesalePrice(california);
    expect(calls).toHaveLength(1);
    const { url, method, headers } = calls[0]!;
    expect(method).toBe('GET');
    expect(url.protocol).toBe('https:');
    expect(url.host).toBe('oasis.caiso.com');
    expect(url.pathname).toBe('/oasisapi/SingleZip');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      queryname: 'PRC_LMP',
      market_run_id: 'DAM',
      node: 'TH_NP15_GEN-APND',
      startdatetime: '20261215T07:00-0000',
      enddatetime: '20261216T07:00-0000',
      version: '12',
      resultformat: '6',
    });
    expect(headers.has('authorization')).toBe(false);
  });

  it('requests the previous trading day before 07:00 UTC', async () => {
    const { caiso, calls } = provider(() => zipResponse(), Date.parse('2026-12-15T05:30:00Z'));
    await caiso.getWholesalePrice(california);
    expect(calls[0]!.url.searchParams.get('startdatetime')).toBe('20261214T07:00-0000');
    expect(calls[0]!.url.searchParams.get('enddatetime')).toBe('20261215T07:00-0000');
    expect(oasisDateTime(Date.parse('2026-03-01T07:00:00Z'))).toBe('20260301T07:00-0000');
  });

  it('uses the total LMP of the hour that contains "now", in $/MWh', async () => {
    const { caiso } = provider(() => zipResponse());
    const point = await caiso.getWholesalePrice(california);
    // Rows are unsorted and mixed with MCC/MCE/MCL components. At 18:00Z the 18:00 interval is current.
    expect(point).toMatchObject({ value: 41.83, unit: '$/MWh', asOf: '2026-12-15T18:00:00.000Z', isLive: true, isStale: false });
    expect(point.source).toBe('CAISO OASIS PRC_LMP DAM (TH_NP15_GEN-APND)');
    expect(point.note).toContain('day-ahead');
  });

  it('never reports an hour that has not started; before the first interval it uses the first', async () => {
    expect((await provider(() => zipResponse(), NOW - 30 * 60_000).caiso.getWholesalePrice(california)).value).toBe(44.1); // 17:30Z -> 17:00 interval
    expect((await provider(() => zipResponse(), NOW + 5 * HOUR).caiso.getWholesalePrice(california)).value).toBe(38.6); // 23:00Z -> last (19:00) interval
    expect((await provider(() => zipResponse(), Date.parse('2026-12-15T08:00:00Z')).caiso.getWholesalePrice(california)).value).toBe(47.25); // nothing started yet
  });

  it("serves the day's LMP intervals as history, oldest first, from the same download", async () => {
    const { caiso, calls } = provider(() => zipResponse());
    const history = await caiso.getHistory({ kind: 'wholesale', id: 'california', days: 365 });
    expect(history.value).toEqual([
      { t: '2026-12-15T16:00:00.000Z', value: 47.25 },
      { t: '2026-12-15T17:00:00.000Z', value: 44.1 },
      { t: '2026-12-15T18:00:00.000Z', value: 41.83 },
      { t: '2026-12-15T19:00:00.000Z', value: 38.6 },
    ]);
    expect(history).toMatchObject({ unit: '$/MWh', asOf: '2026-12-15T19:00:00.000Z', isLive: true });
    await caiso.getWholesalePrice(california);
    expect(calls).toHaveLength(1); // OASIS throttles: one download serves both
  });

  it('reads a streamed (data-descriptor) zip and a stored one', async () => {
    expect((await provider(() => zipResponse(CSV, 'a.csv', { streamed: true })).caiso.getWholesalePrice(california)).value).toBe(41.83);
    expect((await provider(() => zipResponse(CSV, 'a.csv', { method: 'stored' })).caiso.getWholesalePrice(california)).value).toBe(41.83);
  });

  it('accepts VALUE as the price column and quoted fields', async () => {
    const csv = 'INTERVALSTARTTIME_GMT,NODE,LMP_TYPE,VALUE\r\n"2026-12-15T18:00:00-00:00","TH_NP15_GEN-APND","LMP","55.5"\r\n';
    expect((await provider(() => zipResponse(csv)).caiso.getWholesalePrice(california)).value).toBe(55.5);
    expect(parseCsv('a,"b,1","say ""hi"""\n\n1, 2 ,3\n')).toEqual([['a', 'b,1', 'say "hi"'], ['1', '2', '3']]);
  });

  it('declines regions outside CAISO and non-wholesale requests, without calling fetch', async () => {
    const { caiso, calls } = provider(() => zipResponse());
    for (const id of ['texas', 'nova']) await expect(caiso.getWholesalePrice(testRegion(id))).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'unsupported' });
    for (const id of ['texas', 'nova', 'arizona']) await expect(caiso.getHistory({ kind: 'wholesale', id, days: 1 })).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(caiso.getRetailRate(california, 'industrial')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(caiso.getCommodity('gas')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(caiso.getHistory({ kind: 'commodity', id: 'gas', days: 1 })).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(caiso.getHistory({ kind: 'wholesale', id: 'atlantis', days: 1 })).rejects.toMatchObject({ reason: 'unsupported' });
    expect(calls).toHaveLength(0);
  });

  it.each([429, 500, 503])('HTTP %i -> ProviderUnavailable', async (status) => {
    const { caiso } = provider(() => new Response('throttled', { status }));
    await expect(caiso.getWholesalePrice(california)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'http', message: `caiso: HTTP ${status}` });
  });

  it('malformed payloads -> ProviderUnavailable', async () => {
    const cases: [string, Response][] = [
      ['not a zip', new Response('<html>Service unavailable</html>')],
      ['an XML error report inside the zip', zipResponse('<m:OASISReport><m:ERR_CODE>1004</m:ERR_CODE></m:OASISReport>', 'INVALID_REQUEST.xml')],
      ['a CSV without the expected columns', zipResponse('A,B,C\n1,2,3\n')],
      ['a CSV with a header only', zipResponse(`${CSV.split('\n')[0]}\n`)],
      ['only component rows', zipResponse('INTERVALSTARTTIME_GMT,NODE,LMP_TYPE,MW\n2026-12-15T18:00:00-00:00,TH_NP15_GEN-APND,MCC,-1\n')],
      ['rows for another node', zipResponse('INTERVALSTARTTIME_GMT,NODE,LMP_TYPE,MW\n2026-12-15T18:00:00-00:00,TH_SP15_GEN-APND,LMP,40\n')],
      ['unparseable time or price', zipResponse('INTERVALSTARTTIME_GMT,NODE,LMP_TYPE,MW\nyesterday,TH_NP15_GEN-APND,LMP,40\n2026-12-15T18:00:00-00:00,TH_NP15_GEN-APND,LMP,n/a\n')],
    ];
    for (const [label, response] of cases) {
      const { caiso } = provider(() => response);
      await expect(caiso.getWholesalePrice(california), label).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
    }
  });

  it('a hang times out; a new trading day triggers a new download', async () => {
    const hanging = new CaisoProvider(providerDeps(hangingFetch, { timeoutMs: 20 }));
    await expect(hanging.getWholesalePrice(california)).rejects.toMatchObject({ reason: 'timeout' });

    let now = NOW;
    const fake = fakeFetch(() => zipResponse());
    const caiso = new CaisoProvider(providerDeps(fake.fetch, { now: () => now }));
    await caiso.getWholesalePrice(california);
    now += DAY;
    await caiso.getWholesalePrice(california);
    expect(fake.calls.map((c) => c.url.searchParams.get('startdatetime'))).toEqual(['20261215T07:00-0000', '20261216T07:00-0000']);
  });
});

describe('CaisoProvider: Western EIM real-time prices', () => {
  // Real OASIS PRC_RTPD_LMP download for the Arizona Public Service load point, 2026-12-15.
  const RT = readFileSync(path.join(process.cwd(), 'tests', 'market', 'fixtures', 'caiso-prc-rtpd-lmp.ELAP_AZPS.csv'), 'utf8');
  const arizona = testRegion('arizona');

  it('reads the latest 15-minute price for a region outside CAISO', async () => {
    expect(arizona.rtNode).toBe('ELAP_AZPS-APND');
    const now = Date.parse('2026-12-15T12:05:00Z');
    const { caiso, calls } = provider(() => zipResponse(RT, '20261214_20261215_PRC_RTPD_LMP_RTPD_20261215_10_48_25_v3.csv'), now);
    const p = await caiso.getWholesalePrice(arizona);
    const q = Object.fromEntries(calls[0]!.url.searchParams);
    expect(q.queryname).toBe('PRC_RTPD_LMP');
    expect(q.market_run_id).toBe('RTPD');
    expect(q.node).toBe('ELAP_AZPS-APND');
    expect(p.isLive).toBe(true);
    expect(p.value).toBeGreaterThan(-200);
    expect(p.value).toBeLessThan(2000);
    expect(Date.parse(p.asOf)).toBeLessThanOrEqual(now);
    expect(p.source).toMatch(/Western EIM/);
  });

  it('declines regions with neither CAISO nor a real-time node', async () => {
    const { caiso } = provider(() => zipResponse());
    await expect(caiso.getWholesalePrice(testRegion('nova'))).rejects.toThrow();
  });
});
