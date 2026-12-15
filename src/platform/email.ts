// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Optional transactional email, behind the VITE_FEATURE_EMAILS flag. With the flag off `send()`
 * does nothing at all. With the flag on in DEV MODE nothing leaves the browser: the rendered email
 * is logged with a `[DEV EMAIL]` prefix and appended to a small outbox the UI can display. With the
 * flag on and Supabase configured, `send()` invokes the `send-email` Edge Function, which re-renders
 * the email server-side and only ever delivers to the signed-in user's own address. Guests have no
 * address and are never emailed. `send()` never throws; it reports why nothing was sent in `reason`.
 * Real delivery (Edge Function + Resend) is NOT verified from this codebase's tests.
 */
import { EMAIL_KINDS, renderEmail, type EmailKind, type RenderedEmail } from './emailTemplates';
import { readEnv, type PlatformEnv } from './env';
import { browserStore, type KeyValueStore } from './kv';
import { getSupabaseClient, type SupabaseClientFactory } from './supabaseClient';
import { errorMessage, isRecord, normalizeEmailAddress, safeJsonParse } from './util';

export interface EmailSendResult {
  sent: boolean;
  /** Why nothing was sent: 'feature-flag-off' | 'guest' | 'invalid-recipient' | 'unknown-kind' | 'not-signed-in' | 'recipient-is-not-the-signed-in-user' | 'send-failed: ...' */
  reason?: string;
}

export interface EmailService {
  readonly enabled: boolean;
  send(kind: EmailKind, to: string, data: Record<string, string | number>): Promise<EmailSendResult>;
  /** Dev mode only: the most recent emails "sent", oldest first, at most 20. */
  outbox(): RenderedEmail[];
}

export interface EmailServiceOptions {
  env?: PlatformEnv;
  store?: KeyValueStore;
  log?: (msg: string) => void;
  /** Test hook: replaces the shared Supabase client. */
  getClient?: SupabaseClientFactory;
}

const OUTBOX_KEY = 'plt.email.outbox';
const OUTBOX_LIMIT = 20;
const FUNCTION_NAME = 'send-email';

function parseRendered(value: unknown): RenderedEmail | null {
  if (!isRecord(value)) return null;
  const { to, subject, text, html } = value;
  if (typeof to !== 'string' || typeof subject !== 'string' || typeof text !== 'string' || typeof html !== 'string') return null;
  return { to, subject, text, html };
}

export function createEmailService(opts: EmailServiceOptions = {}): EmailService {
  const env = opts.env ?? readEnv();
  const store = opts.store ?? browserStore();
  const log = opts.log ?? ((msg: string) => console.log(msg));
  const getClient = opts.getClient ?? (() => getSupabaseClient(env));

  function outbox(): RenderedEmail[] {
    const raw = safeJsonParse(store.getItem(OUTBOX_KEY));
    if (!Array.isArray(raw)) return [];
    const out: RenderedEmail[] = [];
    for (const item of raw as unknown[]) {
      const email = parseRendered(item);
      if (email) out.push(email);
    }
    return out;
  }

  async function sendViaSupabase(kind: EmailKind, addr: string, data: Record<string, string | number>): Promise<EmailSendResult> {
    const client = await getClient();
    const { data: auth } = await client.auth.getSession();
    if (!auth.session) return { sent: false, reason: 'not-signed-in' };
    // The Edge Function enforces this as well; checking here just avoids a pointless round trip.
    if (normalizeEmailAddress(auth.session.user.email ?? '') !== addr) return { sent: false, reason: 'recipient-is-not-the-signed-in-user' };
    const response = await client.functions.invoke(FUNCTION_NAME, { body: { kind, to: addr, data } });
    const failure: unknown = response.error;
    if (failure) return { sent: false, reason: `send-failed: ${errorMessage(failure)}` };
    return { sent: true };
  }

  return {
    enabled: env.emailsEnabled,

    async send(kind, to, data) {
      if (!env.emailsEnabled) return { sent: false, reason: 'feature-flag-off' };
      if (to.trim().length === 0) return { sent: false, reason: 'guest' };
      const addr = normalizeEmailAddress(to);
      if (addr === null) return { sent: false, reason: 'invalid-recipient' };
      if (!EMAIL_KINDS.includes(kind)) return { sent: false, reason: 'unknown-kind' };

      if (env.authMode === 'dev') {
        const email = renderEmail(kind, addr, data);
        try {
          store.setItem(OUTBOX_KEY, JSON.stringify([...outbox(), email].slice(-OUTBOX_LIMIT)));
        } catch (err) {
          return { sent: false, reason: `send-failed: ${errorMessage(err)}` };
        }
        log(`[DEV EMAIL] No email was sent. To: ${addr} | Subject: ${email.subject}\n${email.text}`);
        return { sent: true };
      }

      try {
        return await sendViaSupabase(kind, addr, data);
      } catch (err) {
        return { sent: false, reason: `send-failed: ${errorMessage(err)}` };
      }
    },

    outbox,
  };
}

export { renderEmail };
export type { EmailKind, RenderedEmail };
