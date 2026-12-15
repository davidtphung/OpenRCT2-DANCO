// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Contract tests for ErcotProvider against SYNTHETIC fixtures shaped like the documented sign-in
// and NP6-905-CD responses (see fixtures/README.md). Not a test of the live API.

import { describe, expect, it } from 'vitest';
import { ErcotProvider } from '../../server/market/providers/ercot.js';
import type { ErcotCredentials } from '../../server/market/providers/ercot.js';
import sppFixture from './fixtures/ercot-spp.HB_NORTH.json';
import tokenFixture from './fixtures/ercot-token.json';
import { HOUR, NOW, fakeFetch, hangingFetch, jsonResponse, providerDeps, testRegion } from './helpers.js';
import type { FetchCall } from './helpers.js';

const SUBSCRIPTION_KEY = 'SECRET_ERCOT_SUBSCRIPTION_789';
const USERNAME = 'player.one@example.org';
const PASSWORD = 'SECRET_ERCOT_PASSWORD_!@#';
const CREDENTIALS = { subscriptionKey: SUBSCRIPTION_KEY, username: USERNAME, password: PASSWORD };
const TOKEN_HOST = 'ercotb2c.b2clogin.com';
const texas = testRegion('texas');

const isSignIn = (call: FetchCall): boolean => call.url.host === TOKEN_HOST;
const happy = (call: FetchCall): Response => jsonResponse(isSignIn(call) ? tokenFixture : sppFixture);

function provider(respond: Parameters<typeof fakeFetch>[0] = happy, credentials: ErcotCredentials = CREDENTIALS, clock: () => number = () => NOW) {
  const fake = fakeFetch(respond);
  return { ercot: new ErcotProvider(providerDeps(fake.fetch, { now: clock }), credentials), calls: fake.calls };
}

describe('ErcotProvider', () => {
  it('signs in with the documented ROPC form, then sends the ID token and subscription key', async () => {
    const { ercot, calls } = provider();
    await ercot.getWholesalePrice(texas);
    expect(calls).toHaveLength(2);

    const signIn = calls[0]!;
    expect(signIn.method).toBe('POST');
    expect(signIn.url.toString()).toBe('https://ercotb2c.b2clogin.com/ercotb2c.onmicrosoft.com/B2C_1_PUBAPI-ROPC-FLOW/oauth2/v2.0/token');
    expect(signIn.headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    expect(Object.fromEntries(new URLSearchParams(signIn.body))).toEqual({
      username: USERNAME,
      password: PASSWORD,
      grant_type: 'password',
      scope: 'openid fec253ea-0d06-4272-a5e6-b478baeecd70 offline_access',
      client_id: 'fec253ea-0d06-4272-a5e6-b478baeecd70',
      response_type: 'id_token',
    });
    expect(signIn.headers.has('ocp-apim-subscription-key')).toBe(false); // the key is not sent to the identity provider

    const data = calls[1]!;
    expect(data.method).toBe('GET');
    expect(data.url.origin + data.url.pathname).toBe('https://api.ercot.com/api/public-reports/np6-905-cd/spp_node_zone_hub');
    // "Now" is 12:00 Central on 2026-12-15: yesterday and today in Central time.
    expect(Object.fromEntries(data.url.searchParams)).toEqual({ settlementPoint: 'HB_NORTH', deliveryDateFrom: '2026-12-14', deliveryDateTo: '2026-12-15' });
    expect(data.headers.get('ocp-apim-subscription-key')).toBe(SUBSCRIPTION_KEY);
    expect(data.headers.get('authorization')).toBe('Bearer SYNTHETIC_ID_TOKEN');
    // Credentials never travel in a URL, and the password never goes to the data API.
    for (const call of calls) expect(call.url.toString()).not.toMatch(/SECRET|example\.org/);
    expect(data.body).toBe('');
  });

  it('uses Central dates for the query window (evening UTC is still the same Central day)', async () => {
    const { ercot, calls } = provider(happy, CREDENTIALS, () => Date.parse('2026-12-16T03:00:00Z')); // 21:00 Central on the 15th
    await ercot.getWholesalePrice(texas);
    expect(Object.fromEntries(calls[1]!.url.searchParams)).toMatchObject({ deliveryDateFrom: '2026-12-14', deliveryDateTo: '2026-12-15' });
  });

  it('finds the price column by field name and returns the latest date/hour/interval', async () => {
    const { ercot } = provider();
    const point = await ercot.getWholesalePrice(texas);
    // Latest usable row: 2026-12-15, hour ending 12, interval 2 (11:15-11:30 CST = 17:15Z), price "31.25".
    // The interval-3 row is null and the HB_HOUSTON row belongs to another settlement point.
    expect(point).toMatchObject({ value: 31.25, unit: '$/MWh', asOf: '2026-12-15T17:15:00.000Z', isLive: true, isStale: false });
    expect(point.source).toBe('ERCOT Public API NP6-905-CD settlement point prices (HB_NORTH)');
    const serialised = JSON.stringify(point);
    for (const secret of [SUBSCRIPTION_KEY, USERNAME, PASSWORD, 'SYNTHETIC_ID_TOKEN']) expect(serialised).not.toContain(secret);
  });

  it('copes with columns in a different order', async () => {
    const reordered = {
      fields: [{ name: 'settlementPointPrice' }, { name: 'deliveryInterval' }, { name: 'deliveryHour' }, { name: 'deliveryDate' }],
      data: [[12.5, 4, 24, '2026-12-14'], [99, 1, 1, '2026-12-14']],
    };
    const { ercot } = provider((call) => jsonResponse(isSignIn(call) ? tokenFixture : reordered));
    // Hour ending 24, interval 4 = 23:45 CST on the 14th = 05:45Z on the 15th.
    expect(await ercot.getWholesalePrice(texas)).toMatchObject({ value: 12.5, asOf: '2026-12-15T05:45:00.000Z' });
  });

  it('converts Central daylight time correctly in summer', async () => {
    const summer = { fields: sppFixture.fields, data: [['2026-07-15', 15, 1, 'HB_NORTH', 'HU', 88, false]] };
    const { ercot } = provider((call) => jsonResponse(isSignIn(call) ? tokenFixture : summer), CREDENTIALS, () => Date.parse('2026-07-15T20:00:00Z'));
    expect((await ercot.getWholesalePrice(texas)).asOf).toBe('2026-07-15T19:00:00.000Z'); // 14:00 CDT
  });

  it('serves the intervals as history, oldest first, from the same download', async () => {
    const { ercot, calls } = provider();
    const history = await ercot.getHistory({ kind: 'wholesale', id: 'texas', days: 365 });
    expect(history.value).toEqual([
      { t: '2026-12-14T23:30:00.000Z', value: 64 },
      { t: '2026-12-15T05:45:00.000Z', value: 21.4 },
      { t: '2026-12-15T06:00:00.000Z', value: 19.8 },
      { t: '2026-12-15T16:45:00.000Z', value: 26.1 },
      { t: '2026-12-15T17:00:00.000Z', value: 27.5 },
      { t: '2026-12-15T17:15:00.000Z', value: 31.25 },
    ]);
    expect(history).toMatchObject({ unit: '$/MWh', asOf: '2026-12-15T17:15:00.000Z', isLive: true });
    await ercot.getWholesalePrice(texas);
    expect(calls).toHaveLength(2); // one sign-in, one download
  });

  it('caches the token until shortly before it expires', async () => {
    let now = NOW;
    const { ercot, calls } = provider(happy, CREDENTIALS, () => now);
    const signIns = (): number => calls.filter(isSignIn).length;
    await ercot.getWholesalePrice(texas);
    now += 2 * 60_000; // past the 60 s request memo, well within the token lifetime
    await ercot.getWholesalePrice(texas);
    expect(signIns()).toBe(1);
    expect(calls).toHaveLength(3);
    now += 52 * 60_000; // 54 min after sign-in: still inside "expires_in 3600 s minus 5 min"
    await ercot.getWholesalePrice(texas);
    expect(signIns()).toBe(1);
    now += 2 * 60_000; // 56 min: inside the refresh margin
    await ercot.getWholesalePrice(texas);
    expect(signIns()).toBe(2);
  });

  it('signs in again after the data API rejects the token', async () => {
    let now = NOW;
    let reject = true;
    const { ercot, calls } = provider((call) => {
      if (isSignIn(call)) return jsonResponse(tokenFixture);
      if (reject) {
        reject = false;
        return jsonResponse({ statusCode: 401, message: 'Unauthorized' }, 401);
      }
      return jsonResponse(sppFixture);
    }, CREDENTIALS, () => now);
    await expect(ercot.getWholesalePrice(texas)).rejects.toMatchObject({ reason: 'http', message: 'ercot: HTTP 401' });
    now += 1000;
    expect((await ercot.getWholesalePrice(texas)).value).toBe(31.25);
    expect(calls.filter(isSignIn)).toHaveLength(2);
  });

  it('missing any of the three credentials -> ProviderUnavailable without calling fetch', async () => {
    const partial = [
      [{ ...CREDENTIALS, subscriptionKey: undefined }, 'ercot: missing ERCOT_SUBSCRIPTION_KEY'],
      [{ ...CREDENTIALS, username: undefined }, 'ercot: missing ERCOT_USERNAME'],
      [{ ...CREDENTIALS, password: '' }, 'ercot: missing ERCOT_PASSWORD'],
      [{ subscriptionKey: undefined, username: undefined, password: undefined }, 'ercot: missing ERCOT_SUBSCRIPTION_KEY'],
    ] as const;
    for (const [credentials, message] of partial) {
      const { ercot, calls } = provider(happy, credentials);
      await expect(ercot.getWholesalePrice(texas)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'missing-key', message });
      await expect(ercot.getHistory({ kind: 'wholesale', id: 'texas', days: 1 })).rejects.toMatchObject({ reason: 'missing-key' });
      expect(calls).toHaveLength(0);
    }
  });

  it('declines regions outside ERCOT and non-wholesale requests, without calling fetch', async () => {
    const { ercot, calls } = provider();
    for (const id of ['nova', 'california', 'arizona']) {
      await expect(ercot.getWholesalePrice(testRegion(id))).rejects.toMatchObject({ reason: 'unsupported' });
    }
    await expect(ercot.getRetailRate(texas, 'industrial')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(ercot.getCommodity('gas')).rejects.toMatchObject({ reason: 'unsupported' });
    await expect(ercot.getHistory({ kind: 'retail', id: 'texas', days: 1 })).rejects.toMatchObject({ reason: 'unsupported' });
    expect(calls).toHaveLength(0);
  });

  it('a rejected sign-in -> ProviderUnavailable that leaks neither password nor user name', async () => {
    const { ercot, calls } = provider((call) =>
      isSignIn(call) ? jsonResponse({ error: 'access_denied', error_description: `AADB2C90225: bad credentials for ${USERNAME} / ${PASSWORD}` }, 400) : jsonResponse(sppFixture),
    );
    const err: unknown = await ercot.getWholesalePrice(texas).catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'ProviderUnavailable', reason: 'http', message: 'ercot: sign-in was rejected (HTTP 400)' });
    expect(String(err)).not.toMatch(/SECRET|example\.org/);
    expect(calls).toHaveLength(1); // the data API is not called without a token
  });

  it('a sign-in answer without an id_token -> ProviderUnavailable', async () => {
    const { ercot } = provider((call) => jsonResponse(isSignIn(call) ? { access_token: 'x', expires_in: '3600' } : sppFixture));
    await expect(ercot.getWholesalePrice(texas)).rejects.toMatchObject({ reason: 'malformed', message: 'ercot: sign-in response had no id_token' });
  });

  it.each([429, 500])('HTTP %i from the data API -> ProviderUnavailable', async (status) => {
    const { ercot } = provider((call) => (isSignIn(call) ? jsonResponse(tokenFixture) : jsonResponse({ message: `quota exceeded for ${SUBSCRIPTION_KEY}` }, status)));
    const err: unknown = await ercot.getWholesalePrice(texas).catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'ProviderUnavailable', reason: 'http', message: `ercot: HTTP ${status}` });
    expect(String(err)).not.toContain('SECRET');
  });

  it.each([
    ['an empty object', {}],
    ['fields without the price column', { fields: [{ name: 'deliveryDate' }, { name: 'deliveryHour' }, { name: 'deliveryInterval' }], data: [['2026-12-15', 1, 1]] }],
    ['data that is not an array', { fields: sppFixture.fields, data: 'none' }],
    ['no rows', { fields: sppFixture.fields, data: [] }],
    ['only unusable rows', { fields: sppFixture.fields, data: [['2026-12-15', 12, 1, 'HB_NORTH', 'HU', null, false], ['soon', 12, 1, 'HB_NORTH', 'HU', 5, false], ['2026-12-15', 25, 1, 'HB_NORTH', 'HU', 5, false], 'row', ['2026-12-15', 1, 1, 'HB_WEST', 'HU', 5, false]] }],
  ])('malformed payload (%s) -> ProviderUnavailable', async (_label, payload) => {
    const { ercot } = provider((call) => jsonResponse(isSignIn(call) ? tokenFixture : payload));
    await expect(ercot.getWholesalePrice(texas)).rejects.toMatchObject({ name: 'ProviderUnavailable', reason: 'malformed' });
  });

  it('a hang times out', async () => {
    const ercot = new ErcotProvider(providerDeps(hangingFetch, { timeoutMs: 20, now: () => NOW + HOUR }), CREDENTIALS);
    await expect(ercot.getWholesalePrice(texas)).rejects.toMatchObject({ reason: 'timeout' });
  });
});
