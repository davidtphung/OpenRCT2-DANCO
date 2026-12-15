// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Browser side of "Ask the advisor": talks to /api/market/advisor on the market backend.

import { defaultMarketBase } from './client';

/** Is the AI advisor configured on the market backend? */
/** Free models the backend will try, in order, from the last availability check. */
export let advisorModelList: string[] = [];

export async function advisorAvailable(opts?: { fetch?: typeof fetch; baseUrl?: string }): Promise<boolean> {
  const f = opts?.fetch ?? globalThis.fetch.bind(globalThis);
  try {
    const base = (opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '');
    const res = await f(`${base}/api/market/advisor`);
    if (!res.ok) return false;
    const b = (await res.json()) as { configured?: unknown; models?: unknown };
    advisorModelList = Array.isArray(b.models) ? b.models.filter((m): m is string => typeof m === 'string').slice(0, 4) : [];
    return b.configured === true;
  } catch {
    return false;
  }
}

/** A model id as a short readable name: "meta-llama/llama-3.3-70b-instruct:free" -> "llama-3.3-70b-instruct (free)". */
export function modelName(id: string): string {
  const free = id.endsWith(':free');
  const base = id.replace(/:free$/, '').split('/').pop() ?? id;
  return `${base}${free ? ' (free)' : ''}`;
}

/** Ask the AI advisor. Resolves an answer, or an error message suitable for the player. */
export async function askAdvisorApi(question: string, context: string, opts?: { fetch?: typeof fetch; baseUrl?: string }): Promise<{ answer?: string; model?: string; error?: string }> {
  const f = opts?.fetch ?? globalThis.fetch.bind(globalThis);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const base = (opts?.baseUrl ?? defaultMarketBase()).replace(/\/+$/, '');
    const res = await f(`${base}/api/market/advisor`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, context }),
    });
    const b = (await res.json().catch(() => ({}))) as { answer?: unknown; model?: unknown; error?: unknown };
    if (res.ok && typeof b.answer === 'string') return { answer: b.answer, model: typeof b.model === 'string' ? b.model : undefined };
    return { error: typeof b.error === 'string' ? b.error : `The advisor is unavailable (HTTP ${res.status}).` };
  } catch {
    return { error: 'The advisor could not be reached. Check your connection and try again.' };
  } finally {
    clearTimeout(timer);
  }
}
