// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Feature-flagged transactional email: the flag-off no-op, the dev-mode outbox, guest and
 * recipient rules, HTML escaping in the templates, the Supabase path against a fake client, and a
 * guard that the template block duplicated in the Edge Function has not drifted from the app copy.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEmailService, memoryStore, renderEmail, type EmailKind, type PlatformEnv } from '../../src/platform';
import { renderEmail as renderEmailOnServer } from '../../supabase/functions/send-email/index';
import { DEV_ENV, SUPABASE_ENV, fakeSupabase } from './helpers';

const EMAILS_ON_DEV: PlatformEnv = { ...DEV_ENV, emailsEnabled: true };
const EMAILS_ON_SUPABASE: PlatformEnv = { ...SUPABASE_ENV, emailsEnabled: true };
const TO = 'player@example.com';
const KINDS: EmailKind[] = ['welcome', 'incident', 'weekly-report'];

const SAMPLE_DATA: Record<EmailKind, Record<string, string | number>> = {
  welcome: { displayName: 'Ada', companyName: 'Lovelace Land & Power', playUrl: 'https://play.example.test/' },
  incident: {
    companyName: 'Lovelace Land & Power',
    siteName: 'Odessa North',
    incident: 'Transformer fire',
    detail: 'The 138 kV step-down transformer tripped and the tenant is on backup power.',
    gameDate: 'Mar 3, 2027',
    playUrl: 'https://play.example.test/#/sites/odessa-north',
  },
  'weekly-report': { companyName: 'Lovelace Land & Power', weekLabel: 'Week 12', cash: 1234567.4, netWorth: -98765, vp: 23, sites: 4, incidents: 0, playUrl: 'https://play.example.test/' },
};

describe('email service', () => {
  it('does nothing when the feature flag is off', async () => {
    const store = memoryStore();
    const logs: string[] = [];
    const service = createEmailService({ env: DEV_ENV, store, log: (m) => logs.push(m) });

    expect(service.enabled).toBe(false);
    for (const kind of KINDS) {
      expect(await service.send(kind, TO, SAMPLE_DATA[kind])).toEqual({ sent: false, reason: 'feature-flag-off' });
    }
    expect(service.outbox()).toEqual([]);
    expect(logs).toEqual([]);
    expect(store.keys()).toEqual([]);
  });

  it('does nothing with the flag off in Supabase mode either (the client is never loaded)', async () => {
    let clientRequested = false;
    const service = createEmailService({
      env: SUPABASE_ENV,
      store: memoryStore(),
      getClient: () => {
        clientRequested = true;
        return Promise.reject(new Error('must not be called'));
      },
    });
    expect(await service.send('welcome', TO, {})).toEqual({ sent: false, reason: 'feature-flag-off' });
    expect(clientRequested).toBe(false);
  });

  it('with the flag on in dev mode, logs [DEV EMAIL] and fills the outbox', async () => {
    const store = memoryStore();
    const logs: string[] = [];
    const service = createEmailService({ env: EMAILS_ON_DEV, store, log: (m) => logs.push(m) });
    expect(service.enabled).toBe(true);

    expect(await service.send('welcome', ` ${TO.toUpperCase()} `, SAMPLE_DATA.welcome)).toEqual({ sent: true });
    expect(await service.send('incident', TO, SAMPLE_DATA.incident)).toEqual({ sent: true });

    const outbox = service.outbox();
    expect(outbox).toHaveLength(2);
    expect(outbox[0]).toEqual(renderEmail('welcome', TO, SAMPLE_DATA.welcome));
    expect(outbox[1]?.subject).toBe('Incident at Odessa North: Transformer fire');
    expect(outbox.every((email) => email.to === TO)).toBe(true);

    expect(logs).toHaveLength(2);
    expect(logs.every((line) => line.startsWith('[DEV EMAIL]'))).toBe(true);
    expect(logs[1]).toContain('Transformer fire');

    // The outbox lives in the KeyValueStore, so another instance (a page reload) sees it too.
    expect(createEmailService({ env: EMAILS_ON_DEV, store }).outbox()).toEqual(outbox);
  });

  it('caps the outbox at the 20 most recent emails', async () => {
    const service = createEmailService({ env: EMAILS_ON_DEV, store: memoryStore(), log: () => undefined });
    for (let n = 1; n <= 25; n++) {
      await service.send('weekly-report', TO, { ...SAMPLE_DATA['weekly-report'], weekLabel: `Week ${n}` });
    }
    const outbox = service.outbox();
    expect(outbox).toHaveLength(20);
    expect(outbox[0]?.subject).toContain('Week 6)');
    expect(outbox[19]?.subject).toContain('Week 25)');
  });

  it('never emails guests or malformed recipients', async () => {
    const logs: string[] = [];
    const service = createEmailService({ env: EMAILS_ON_DEV, store: memoryStore(), log: (m) => logs.push(m) });
    expect(await service.send('welcome', '', {})).toEqual({ sent: false, reason: 'guest' }); // a guest's email is ''
    expect(await service.send('welcome', '   ', {})).toEqual({ sent: false, reason: 'guest' });
    expect(await service.send('welcome', 'guest-123456789012', {})).toEqual({ sent: false, reason: 'invalid-recipient' });
    expect(await service.send('welcome', 'a@b', {})).toEqual({ sent: false, reason: 'invalid-recipient' });
    expect(await service.send('not-a-kind' as EmailKind, TO, {})).toEqual({ sent: false, reason: 'unknown-kind' });
    expect(service.outbox()).toEqual([]);
    expect(logs).toEqual([]);
  });

  it('tolerates a corrupted outbox', async () => {
    const store = memoryStore();
    store.setItem('plt.email.outbox', '{"oops":');
    const service = createEmailService({ env: EMAILS_ON_DEV, store, log: () => undefined });
    expect(service.outbox()).toEqual([]);
    await service.send('welcome', TO, {});
    expect(service.outbox()).toHaveLength(1);
  });

  it('in Supabase mode invokes the send-email function for the signed-in user only', async () => {
    const fake = fakeSupabase();
    const logs: string[] = [];
    const store = memoryStore();
    const service = createEmailService({ env: EMAILS_ON_SUPABASE, store, log: (m) => logs.push(m), getClient: () => Promise.resolve(fake.client) });

    // Nobody signed in: nothing is invoked.
    expect(await service.send('welcome', TO, SAMPLE_DATA.welcome)).toEqual({ sent: false, reason: 'not-signed-in' });

    fake.session = { user: fake.nextUser, access_token: 't' };
    expect(await service.send('welcome', 'someone-else@example.com', {})).toEqual({ sent: false, reason: 'recipient-is-not-the-signed-in-user' });
    expect(fake.calls.filter((c) => c.method === 'invoke')).toEqual([]);

    expect(await service.send('incident', TO, SAMPLE_DATA.incident)).toEqual({ sent: true });
    expect(fake.calls.filter((c) => c.method === 'invoke')).toEqual([
      { method: 'invoke', args: { name: 'send-email', options: { body: { kind: 'incident', to: TO, data: SAMPLE_DATA.incident } } } },
    ]);

    // A function failure is reported, not thrown; the dev outbox is not used in this mode.
    fake.errors.invoke = { message: 'Edge Function returned a non-2xx status code' };
    expect(await service.send('incident', TO, SAMPLE_DATA.incident)).toEqual({
      sent: false,
      reason: 'send-failed: Edge Function returned a non-2xx status code',
    });
    expect(service.outbox()).toEqual([]);
    expect(logs).toEqual([]);
  });

  it('reports (does not throw) when the Supabase client cannot be loaded', async () => {
    const service = createEmailService({ env: EMAILS_ON_SUPABASE, store: memoryStore(), getClient: () => Promise.reject(new Error('chunk failed to load')) });
    expect(await service.send('welcome', TO, {})).toEqual({ sent: false, reason: 'send-failed: chunk failed to load' });
  });
});

describe('renderEmail', () => {
  it('renders subject, text and html for every kind', () => {
    for (const kind of KINDS) {
      const email = renderEmail(kind, TO, SAMPLE_DATA[kind]);
      expect(email.to).toBe(TO);
      expect(email.subject.length).toBeGreaterThan(5);
      expect(email.subject).not.toMatch(/[\r\n]/);
      expect(email.text).toContain('Lovelace Land & Power');
      expect(email.html.startsWith('<!doctype html>')).toBe(true);
      expect(email.html).toContain('Lovelace Land &amp; Power');
      expect(email.html).toContain('href="https://play.example.test/');
    }
    const report = renderEmail('weekly-report', TO, SAMPLE_DATA['weekly-report']);
    expect(report.text).toContain('Cash: $1,234,567');
    expect(report.text).toContain('Net worth: -$98,765');
    expect(report.text).toContain('Victory points: 23');
    expect(report.subject).toBe('Weekly report for Lovelace Land & Power (Week 12)');
  });

  it('escapes every interpolated value in the HTML', () => {
    const hostile = '<script>alert("x")</script> & <img src=x onerror=\'steal()\'>';
    for (const kind of KINDS) {
      const data: Record<string, string | number> = {};
      for (const key of ['displayName', 'companyName', 'siteName', 'incident', 'detail', 'gameDate', 'weekLabel', 'cash', 'netWorth', 'vp', 'sites', 'incidents']) {
        data[key] = hostile;
      }
      const { html, text } = renderEmail(kind, TO, data);
      expect(html, kind).not.toContain('<script');
      expect(html, kind).not.toContain('<img');
      expect(html, kind).not.toContain('onerror=\'');
      expect(html, kind).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;img src=x onerror=&#39;steal()&#39;&gt;');
      // The plain-text part carries the raw value; it is never interpreted as markup.
      expect(text, kind).toContain(hostile);
      // Apart from the fixed template tags, no tag made it through.
      const tags = new Set([...html.matchAll(/<\/?([a-z0-9!]+)/gi)].map((m) => (m[1] ?? '').toLowerCase()));
      for (const tag of tags) expect(['!doctype', 'html', 'body', 'div', 'h1', 'p', 'table', 'tr', 'td', 'strong', 'a']).toContain(tag);
    }
  });

  it('only links to http(s) URLs and escapes the URL inside the attribute', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'not a url', '']) {
      const { html, text } = renderEmail('welcome', TO, { displayName: 'Ada', playUrl: bad });
      expect(html).not.toContain('<a ');
      expect(html).not.toContain('javascript:');
      expect(text).not.toContain('Start playing');
    }
    const { html } = renderEmail('welcome', TO, { playUrl: 'https://play.example.test/?a=1&b="><script>x</script>' });
    expect(html).not.toContain('<script');
    expect(html).toMatch(/href="https:\/\/play\.example\.test\/\?a=1&amp;b=[^"<>]*"/);
  });

  it('keeps line breaks and control characters out of the subject and caps long values', () => {
    const email = renderEmail('incident', TO, { siteName: 'Line one\r\nBcc: victim@example.com', incident: `Fire\u0000\u0007 ${'x'.repeat(1000)}` });
    expect([...email.subject].every((ch) => (ch.codePointAt(0) ?? 0) >= 32)).toBe(true); // no CR, LF, NUL, BEL...
    expect(email.subject).toContain('Line one Bcc: victim@example.com');
    expect(email.subject.length).toBeLessThan(700);
  });

  it('falls back to neutral wording when data is missing', () => {
    const welcome = renderEmail('welcome', TO, {});
    expect(welcome.text).toContain('Welcome, there');
    const report = renderEmail('weekly-report', TO, { cash: Number.NaN });
    expect(report.text).toContain('Cash: n/a');
    expect(report.html).not.toContain('NaN');
    expect(report.html).not.toContain('undefined');
  });
});

describe('template copy in the Edge Function', () => {
  const block = (path: string): string => {
    const source = readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
    const start = source.indexOf('// <email-templates>');
    const end = source.indexOf('// </email-templates>');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    // Skip the marker line itself: each file's marker names the other file.
    return source.slice(source.indexOf('\n', start) + 1, end);
  };

  it('is textually identical to src/platform/emailTemplates.ts', () => {
    expect(block('../../supabase/functions/send-email/index.ts')).toBe(block('../../src/platform/emailTemplates.ts'));
  });

  it('renders the same output as the app', () => {
    for (const kind of KINDS) {
      expect(renderEmailOnServer(kind, TO, SAMPLE_DATA[kind])).toEqual(renderEmail(kind, TO, SAMPLE_DATA[kind]));
    }
  });
});
