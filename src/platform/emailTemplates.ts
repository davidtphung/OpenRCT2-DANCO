// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * The three transactional emails (welcome, site incident, weekly report) as pure functions from
 * data to subject + plain text + HTML. Templates describe content as plain strings and a single
 * layout function turns them into HTML, so every interpolated value passes through `escapeHtml`
 * in exactly one place; links are only emitted for http(s) URLs. The block between the two marker
 * comments is duplicated VERBATIM in supabase/functions/send-email/index.ts (the Edge Function
 * renders server-side so a caller cannot make the server send arbitrary content);
 * tests/platform/email.test.ts fails if the two copies drift apart.
 */

// <email-templates> keep identical to supabase/functions/send-email/index.ts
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
