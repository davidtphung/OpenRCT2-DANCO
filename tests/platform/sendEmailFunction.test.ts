// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Request handling of the `send-email` Edge Function, run in Node with a fake `fetch` standing in
 * for Supabase Auth and Resend. Covers the rules that matter for abuse: a valid user JWT is
 * required, the recipient is always the caller, content is rendered server-side, and the Resend
 * key only ever goes to Resend. It does not prove the function works once deployed to Supabase.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleRequest, type SendEmailDeps } from '../../supabase/functions/send-email/index';

const SUPABASE_URL = 'https://example-project.supabase.co';
const ENV: Record<string, string> = {
  SUPABASE_URL,
  SUPABASE_ANON_KEY: 'anon-key',
  RESEND_API_KEY: 're_test_secret',
};
const USER_EMAIL = 'player@example.com';

interface Recorded {
  url: string;
  init: RequestInit | undefined;
}

function harness(options: { env?: Record<string, string>; user?: unknown; userStatus?: number; resendStatus?: number; fetchThrows?: 'auth' | 'resend' } = {}) {
  const requests: Recorded[] = [];
  const env = options.env ?? ENV;
  const deps: SendEmailDeps = {
    env: (name) => env[name],
    async fetch(url, init) {
      requests.push({ url, init });
      if (url === `${SUPABASE_URL}/auth/v1/user`) {
        if (options.fetchThrows === 'auth') throw new TypeError('fetch failed');
        const status = options.userStatus ?? 200;
        const body = status === 200 ? (options.user ?? { id: 'u1', email: USER_EMAIL }) : { msg: 'invalid JWT' };
        return new Response(JSON.stringify(body), { status });
      }
      if (url === 'https://api.resend.com/emails') {
        if (options.fetchThrows === 'resend') throw new TypeError('fetch failed');
        const status = options.resendStatus ?? 200;
        return new Response(JSON.stringify(status === 200 ? { id: 'email_123' } : { message: 'domain not verified' }), { status });
      }
      throw new Error(`unexpected request to ${url}`);
    },
  };
  const resendCalls = (): Recorded[] => requests.filter((r) => r.url === 'https://api.resend.com/emails');
  return { deps, requests, resendCalls };
}

function post(body: unknown, headers: Record<string, string> = { Authorization: 'Bearer user-jwt' }): Request {
  return new Request('https://example-project.supabase.co/functions/v1/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function outcome(res: Response): Promise<{ status: number; body: Record<string, unknown> }> {
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('send-email Edge Function', () => {
  it('sends the rendered email to the caller\'s own address through Resend', async () => {
    const h = harness();
    const res = await handleRequest(post({ kind: 'incident', to: USER_EMAIL, data: { siteName: 'Odessa <North>', incident: 'Transformer fire' } }), h.deps);
    expect(await outcome(res)).toEqual({ status: 200, body: { sent: true, id: 'email_123' } });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');

    // 1) The JWT was checked with Supabase Auth, using the anon key as the API key.
    expect(h.requests[0]?.url).toBe(`${SUPABASE_URL}/auth/v1/user`);
    expect(h.requests[0]?.init?.headers).toEqual({ Authorization: 'Bearer user-jwt', apikey: 'anon-key' });

    // 2) Resend received the secret key, the verified address and server-rendered, escaped content.
    expect(h.resendCalls()).toHaveLength(1);
    const call = h.resendCalls()[0];
    expect(call?.init?.method).toBe('POST');
    expect(call?.init?.headers).toEqual({ Authorization: 'Bearer re_test_secret', 'Content-Type': 'application/json' });
    const sent = JSON.parse(String(call?.init?.body)) as { from: string; to: string[]; subject: string; html: string; text: string };
    expect(sent.to).toEqual([USER_EMAIL]);
    expect(sent.from).toBe('Powered Land Tycoon <onboarding@resend.dev>');
    expect(sent.subject).toBe('Incident at Odessa <North>: Transformer fire');
    expect(sent.html).toContain('Odessa &lt;North&gt;');
    expect(sent.html).not.toContain('Odessa <North>');
    expect(sent.text).toContain('What happened: Transformer fire');
  });

  it('uses EMAIL_FROM when configured and tolerates a missing `to` and `data`', async () => {
    const h = harness({ env: { ...ENV, EMAIL_FROM: 'Game <game@example.org>' } });
    const res = await handleRequest(post({ kind: 'welcome' }), h.deps);
    expect(res.status).toBe(200);
    const sent = JSON.parse(String(h.resendCalls()[0]?.init?.body)) as { from: string; to: string[] };
    expect(sent).toMatchObject({ from: 'Game <game@example.org>', to: [USER_EMAIL] });
  });

  it('answers CORS preflight and rejects other methods', async () => {
    const h = harness();
    const preflight = await handleRequest(new Request('https://x.test/', { method: 'OPTIONS' }), h.deps);
    expect(preflight.status).toBe(200);
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('authorization');
    const get = await handleRequest(new Request('https://x.test/', { method: 'GET' }), h.deps);
    expect(get.status).toBe(405);
    expect(h.requests).toEqual([]);
  });

  it('requires a signed-in user', async () => {
    const noHeader = harness();
    expect((await outcome(await handleRequest(post({ kind: 'welcome' }, {}), noHeader.deps))).status).toBe(401);
    expect(noHeader.requests).toEqual([]);

    const badJwt = harness({ userStatus: 401 });
    expect(await outcome(await handleRequest(post({ kind: 'welcome' }), badJwt.deps))).toEqual({ status: 401, body: { error: 'not-signed-in' } });
    expect(badJwt.resendCalls()).toEqual([]);

    // The anon key and anonymous users are valid JWTs but have no email address to send to.
    for (const user of [{ id: 'anon', is_anonymous: true, email: 'x@example.com' }, { id: 'no-email' }, { id: 'u', email: '' }, 'nonsense']) {
      const h = harness({ user });
      expect((await outcome(await handleRequest(post({ kind: 'welcome' }), h.deps))).status).toBe(401);
      expect(h.resendCalls()).toEqual([]);
    }
  });

  it('refuses to send to anyone but the caller', async () => {
    const h = harness();
    const res = await handleRequest(post({ kind: 'welcome', to: 'victim@example.com', data: {} }), h.deps);
    expect(await outcome(res)).toEqual({ status: 403, body: { error: 'recipient-is-not-the-signed-in-user' } });
    expect(h.resendCalls()).toEqual([]);

    // Extra recipient fields are simply ignored: the address always comes from the JWT.
    const sneaky = harness();
    await handleRequest(post({ kind: 'welcome', to: USER_EMAIL.toUpperCase(), cc: 'victim@example.com', bcc: ['victim@example.com'] }), sneaky.deps);
    const sent = JSON.parse(String(sneaky.resendCalls()[0]?.init?.body)) as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(['from', 'html', 'subject', 'text', 'to']);
    expect(sent.to).toEqual([USER_EMAIL]);
  });

  it('ignores caller-supplied subject/html and validates kind and data', async () => {
    const h = harness();
    await handleRequest(post({ kind: 'welcome', subject: 'You won a prize', html: '<a href="https://evil.test">click</a>', data: { displayName: 'Ada' } }), h.deps);
    const sent = JSON.parse(String(h.resendCalls()[0]?.init?.body)) as { subject: string; html: string };
    expect(sent.subject).toBe('Welcome to Powered Land Tycoon');
    expect(sent.html).not.toContain('evil.test');

    const cases: Array<[unknown, number, string]> = [
      [{ kind: 'newsletter' }, 400, 'unknown-kind'],
      [{ data: {} }, 400, 'unknown-kind'],
      [{ kind: 'welcome', data: 'text' }, 400, 'invalid-data'],
      [{ kind: 'welcome', data: { nested: { a: 1 } } }, 400, 'invalid-data'],
      [{ kind: 'welcome', data: { long: 'x'.repeat(501) } }, 400, 'invalid-data'],
      [{ kind: 'welcome', data: Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`k${i}`, i])) }, 400, 'invalid-data'],
      [['kind', 'welcome'], 400, 'invalid-body'],
      ['{"kind": ', 400, 'invalid-json'],
      [{ kind: 'welcome', data: { filler: 'x'.repeat(400), a: 'x'.repeat(400) }, pad: 'y'.repeat(10_000) }, 413, 'body-too-large'],
    ];
    for (const [body, status, error] of cases) {
      const bad = harness();
      expect(await outcome(await handleRequest(post(body), bad.deps))).toEqual({ status, body: { error } });
      expect(bad.resendCalls()).toEqual([]);
    }
  });

  it('reports misconfiguration and upstream failures without leaking details', async () => {
    for (const missing of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'RESEND_API_KEY']) {
      const env = { ...ENV };
      delete env[missing];
      const h = harness({ env });
      expect(await outcome(await handleRequest(post({ kind: 'welcome' }), h.deps))).toEqual({ status: 500, body: { error: 'not-configured' } });
      expect(h.requests).toEqual([]);
    }

    const authDown = harness({ fetchThrows: 'auth' });
    expect(await outcome(await handleRequest(post({ kind: 'welcome' }), authDown.deps))).toEqual({ status: 502, body: { error: 'auth-unavailable' } });

    const resendDown = harness({ fetchThrows: 'resend' });
    expect(await outcome(await handleRequest(post({ kind: 'welcome' }), resendDown.deps))).toEqual({ status: 502, body: { error: 'email-provider-unreachable' } });

    const serverLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const rejected = harness({ resendStatus: 403 });
    const res = await outcome(await handleRequest(post({ kind: 'welcome' }), rejected.deps));
    expect(res).toEqual({ status: 502, body: { error: 'email-provider-error', status: 403 } });
    expect(JSON.stringify(res.body)).not.toContain('re_test_secret');
    expect(serverLog).toHaveBeenCalledTimes(1);
    expect(String(serverLog.mock.calls[0]?.[0])).not.toContain('re_test_secret');
  });
});
