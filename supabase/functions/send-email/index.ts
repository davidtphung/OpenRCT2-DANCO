// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Supabase Edge Function `send-email` (Deno). Sends one of the game's three transactional emails
 * through the Resend HTTP API. Security model: (1) the caller must present a valid Supabase user
 * JWT, which is verified by asking Supabase Auth who it belongs to; (2) the email is only ever sent
 * to that user's own address, never to an address supplied in the request; (3) the content is
 * rendered HERE from a fixed template plus short, escaped data fields, so the endpoint cannot be
 * used to send arbitrary content from your domain. The Resend key is read from the RESEND_API_KEY
 * secret and never reaches the browser.
 *
 * Self-contained on purpose (no imports): it is excluded from the app's tsconfig and deployed with
 * `supabase functions deploy send-email`. Required secrets: RESEND_API_KEY, optional EMAIL_FROM.
 * SUPABASE_URL and SUPABASE_ANON_KEY are provided by the Edge runtime. There is no rate limiting
 * here: add one (or rely on Resend's quota) before opening this to the public.
 * NOT DEPLOYED OR RUN AGAINST REAL SUPABASE / RESEND from this repository; the request handling is
 * unit-tested with a fake `fetch` in tests/platform/sendEmailFunction.test.ts.
 */

declare const Deno:
  | {
      env: { get(name: string): string | undefined };
      serve(handler: (req: Request) => Response | Promise<Response>): unknown;
    }
  | undefined;

// <email-templates> keep identical to src/platform/emailTemplates.ts
export type EmailKind = 'welcome' | 'incident' | 'weekly-report';

export interface RenderedEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const EMAIL_KINDS: readonly EmailKind[] = ['welcome', 'incident', 'weekly-report'];

type EmailData = Record<string, string | number>;

interface EmailContent {
  subject: string;
  heading: string;
  paragraphs: string[];
  facts: Array<[label: string, value: string]>;
  closing: string[];
  action: { label: string; url: string } | null;
}

const PRODUCT_NAME = 'Powered Land Tycoon';
const MAX_FIELD_CHARS = 300;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Collapses control characters (including line breaks) to spaces so a value cannot break out of its line. */
function singleLine(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    out += code < 32 || code === 127 ? ' ' : ch;
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

function grouped(value: number): string {
  const rounded = Math.round(value);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rounded < 0 ? `-${digits}` : digits;
}

function field(data: EmailData, key: string, fallback: string, format: (n: number) => string = grouped): string {
  const raw = data[key];
  let text = fallback;
  if (typeof raw === 'number' && Number.isFinite(raw)) text = format(raw);
  else if (typeof raw === 'string') text = singleLine(raw);
  if (text.length === 0) return fallback;
  return text.length > MAX_FIELD_CHARS ? `${text.slice(0, MAX_FIELD_CHARS - 3)}...` : text;
}

const dollars = (value: number): string => (value < 0 ? `-$${grouped(-value)}` : `$${grouped(value)}`);

function httpUrl(data: EmailData, key: string): string | null {
  const raw = data[key];
  if (typeof raw !== 'string') return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function action(data: EmailData, label: string): EmailContent['action'] {
  const url = httpUrl(data, 'playUrl');
  return url === null ? null : { label, url };
}

function contentFor(kind: EmailKind, data: EmailData): EmailContent {
  const company = field(data, 'companyName', 'Your company');
  if (kind === 'welcome') {
    const name = field(data, 'displayName', 'there');
    return {
      subject: `Welcome to ${PRODUCT_NAME}`,
      heading: `Welcome, ${name}`,
      paragraphs: [
        `${company} is open for business. Secure land, bring power to it, and turn it into sites that industry wants to move into.`,
        'Your progress is saved on this device and synced to your account whenever you are online.',
      ],
      facts: [],
      closing: [],
      action: action(data, 'Start playing'),
    };
  }
  if (kind === 'incident') {
    const site = field(data, 'siteName', 'one of your sites');
    const incident = field(data, 'incident', 'An incident was reported');
    const detail = field(data, 'detail', '');
    return {
      subject: `Incident at ${site}: ${incident}`,
      heading: `Incident at ${site}`,
      paragraphs: [`${company} has an incident that needs your attention.`],
      facts: [
        ['Site', site],
        ['What happened', incident],
        ['Game date', field(data, 'gameDate', 'not recorded')],
      ],
      closing: detail.length > 0 ? [detail, 'Open the game to review the site and decide how to respond.'] : ['Open the game to review the site and decide how to respond.'],
      action: action(data, 'Review the site'),
    };
  }
  const week = field(data, 'weekLabel', 'this week');
  return {
    subject: `Weekly report for ${company} (${week})`,
    heading: `Weekly report: ${week}`,
    paragraphs: [`Here is how ${company} is doing.`],
    facts: [
      ['Cash', field(data, 'cash', 'n/a', dollars)],
      ['Net worth', field(data, 'netWorth', 'n/a', dollars)],
      ['Victory points', field(data, 'vp', 'n/a')],
      ['Active sites', field(data, 'sites', 'n/a')],
      ['Incidents this week', field(data, 'incidents', 'n/a')],
    ],
    closing: [],
    action: action(data, 'Open the game'),
  };
}

export function renderEmail(kind: EmailKind, to: string, data: Record<string, string | number>): RenderedEmail {
  const content = contentFor(kind, data);
  const footer = `You are receiving this because email notifications are switched on in ${PRODUCT_NAME}. You can switch them off in the game settings.`;

  const textParts = [content.heading, ...content.paragraphs];
  if (content.facts.length > 0) textParts.push(content.facts.map(([label, value]) => `${label}: ${value}`).join('\n'));
  textParts.push(...content.closing);
  if (content.action) textParts.push(`${content.action.label}: ${content.action.url}`);
  textParts.push(footer);

  const p = (line: string): string => `<p style="margin:0 0 14px">${escapeHtml(line)}</p>`;
  const rows = content.facts
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#555555">${escapeHtml(label)}</td><td style="padding:4px 0"><strong>${escapeHtml(value)}</strong></td></tr>`,
    )
    .join('');
  const htmlParts = [
    '<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1c1c1c;font-size:15px;line-height:1.5">',
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px">',
    `<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(content.heading)}</h1>`,
    ...content.paragraphs.map(p),
    rows.length > 0 ? `<table role="presentation" style="border-collapse:collapse;margin:0 0 14px">${rows}</table>` : '',
    ...content.closing.map(p),
    content.action
      ? `<p style="margin:20px 0"><a href="${escapeHtml(content.action.url)}" style="background:#1f6f43;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;display:inline-block">${escapeHtml(content.action.label)}</a></p>`
      : '',
    `<p style="margin:24px 0 0;color:#777777;font-size:12px">${escapeHtml(footer)}</p>`,
    '</div></body></html>',
  ];

  return { to: to.trim(), subject: singleLine(content.subject), text: textParts.join('\n\n'), html: htmlParts.join('') };
}
// </email-templates>

export interface SendEmailDeps {
  env(name: string): string | undefined;
  fetch(input: string, init?: RequestInit): Promise<Response>;
}

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Powered Land Tycoon <onboarding@resend.dev>';
const MAX_BODY_CHARS = 10_000;
const MAX_DATA_FIELDS = 20;
const MAX_DATA_VALUE_CHARS = 500;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readKind(value: unknown): EmailKind | null {
  return EMAIL_KINDS.find((kind) => kind === value) ?? null;
}

/** Accepts only a small flat object of short strings and finite numbers. */
function readData(value: unknown): EmailData | null {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > MAX_DATA_FIELDS) return null;
  const out: EmailData = {};
  for (const [key, item] of entries) {
    if (typeof item === 'number' && Number.isFinite(item)) out[key] = item;
    else if (typeof item === 'string' && item.length <= MAX_DATA_VALUE_CHARS) out[key] = item;
    else return null;
  }
  return out;
}

/** Asks Supabase Auth who the bearer token belongs to. Returns the verified email, or null. */
async function callerEmail(authorization: string, supabaseUrl: string, anonKey: string, deps: SendEmailDeps): Promise<string | null> {
  const response = await deps.fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: { Authorization: authorization, apikey: anonKey },
  });
  if (!response.ok) return null;
  const user: unknown = await response.json();
  if (!isRecord(user) || user.is_anonymous === true) return null;
  return typeof user.email === 'string' && user.email.includes('@') ? user.email.trim().toLowerCase() : null;
}

export async function handleRequest(req: Request, deps: SendEmailDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json(405, { error: 'method-not-allowed' });

  const supabaseUrl = deps.env('SUPABASE_URL');
  const anonKey = deps.env('SUPABASE_ANON_KEY');
  const resendKey = deps.env('RESEND_API_KEY');
  if (!supabaseUrl || !anonKey || !resendKey) return json(500, { error: 'not-configured' });

  const authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json(401, { error: 'not-signed-in' });

  let email: string | null;
  try {
    email = await callerEmail(authorization, supabaseUrl, anonKey, deps);
  } catch {
    return json(502, { error: 'auth-unavailable' });
  }
  if (email === null) return json(401, { error: 'not-signed-in' });

  let body: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_CHARS) return json(413, { error: 'body-too-large' });
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid-json' });
  }
  if (!isRecord(body)) return json(400, { error: 'invalid-body' });

  const kind = readKind(body.kind);
  const data = readData(body.data);
  if (kind === null) return json(400, { error: 'unknown-kind' });
  if (data === null) return json(400, { error: 'invalid-data' });
  // `to` is optional and only ever a cross-check: the recipient is always the caller.
  if (body.to !== undefined && (typeof body.to !== 'string' || body.to.trim().toLowerCase() !== email)) {
    return json(403, { error: 'recipient-is-not-the-signed-in-user' });
  }

  const rendered = renderEmail(kind, email, data);
  let provider: Response;
  try {
    provider = await deps.fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: deps.env('EMAIL_FROM') ?? DEFAULT_FROM,
        to: [rendered.to],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }),
    });
  } catch {
    return json(502, { error: 'email-provider-unreachable' });
  }
  if (!provider.ok) {
    console.error(`send-email: Resend answered ${provider.status}`);
    return json(502, { error: 'email-provider-error', status: provider.status });
  }
  const receipt: unknown = await provider.json().catch(() => null);
  return json(200, { sent: true, id: isRecord(receipt) && typeof receipt.id === 'string' ? receipt.id : null });
}

if (typeof Deno !== 'undefined') {
  const runtime = Deno;
  runtime.serve((req) => handleRequest(req, { env: (name) => runtime.env.get(name), fetch: (input, init) => fetch(input, init) }));
}
