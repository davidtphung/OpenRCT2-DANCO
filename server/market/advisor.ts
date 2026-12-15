// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// "Ask the advisor": answers a player's question with an OpenRouter free model, grounded in the
// game's rules primer (src/advisor/rules.ts), the codex and a short summary of the player's game.
// The key (OPENROUTER_API_KEY) lives only in the server's secrets and never reaches the browser.
// The free-model list changes, so the model is picked from OpenRouter's live list (cached), unless
// OPENROUTER_MODEL names one. Best-effort per-IP rate limit protects the free quota.

import codex from '../../data/codex.json';
import { RULES_PRIMER } from '../../src/advisor/rules.js';

export const OPENROUTER = {
  models: 'https://openrouter.ai/api/v1/models',
  chat: 'https://openrouter.ai/api/v1/chat/completions',
  referer: 'https://poweredlandtycoon.com',
  title: 'Powered Land Tycoon',
  modelTtlMs: 6 * 3600 * 1000,
  perIpPerHour: 30,
} as const;

/** Families that answer game questions well, most preferred first (matched against model ids). */
const PREFERRED = ['llama-4', 'llama-3.3-70b', 'deepseek-v3', 'deepseek-chat', 'qwen3', 'gpt-oss', 'qwen-2.5-72b', 'gemma-3', 'mistral-small', 'nemotron', 'glm', 'kimi', 'mistral', 'gemma', 'llama'];
/** Well-known model makers, preferred over unknown ones when no family matches. */
const KNOWN_ORGS = ['meta-llama/', 'deepseek/', 'qwen/', 'openai/', 'google/', 'mistralai/', 'nvidia/', 'z-ai/', 'moonshotai/', 'microsoft/'];
/** Not general chat models (aliases, tool-callers, safety filters, embeddings, media). */
const SKIP = /^~|embed|toolcall|guard|moderat|rerank|whisper|tts|image|vision-only|audio|lyria|music/i;

/** The key as stored, minus anything that cannot be part of a key (stray quotes, invisible characters, line breaks). */
export function cleanKey(raw: string | undefined): string {
  return (raw ?? '').replace(/[^\x21-\x7e]/g, '').replace(/^["']+|["']+$/g, '');
}

/** Orders free models: preferred families first, then well-known makers, then by context length. */
export function rankModels(models: { id: string; context_length?: number }[]): string[] {
  const score = (id: string) => {
    const l = id.toLowerCase();
    const fam = PREFERRED.findIndex((p) => l.includes(p));
    const org = KNOWN_ORGS.some((o) => l.startsWith(o)) ? 0 : 1;
    return (fam < 0 ? 50 : fam) + org * 100 + (l.includes('r1') || l.includes('think') ? 20 : 0);
  };
  return models
    .filter((m) => !SKIP.test(m.id))
    .sort((a, b) => score(a.id) - score(b.id) || (b.context_length ?? 0) - (a.context_length ?? 0))
    .map((m) => m.id);
}

let modelCache: { at: number; ids: string[] } | null = null;
const hits = new Map<string, number[]>();

export class AdvisorError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function codexDigest(): string {
  const list = (Array.isArray(codex) ? codex : []) as { title?: string; summary?: string }[];
  return list
    .filter((e) => e.title && e.summary)
    .map((e) => `- ${e.title}: ${e.summary}`)
    .join('\n');
}

/** The free models the advisor will try, in order (for the "which model" label). Empty when unknown. */
export async function advisorModels(env: Record<string, string | undefined>, fetchFn: typeof fetch, now: number, all = false): Promise<string[]> {
  const preferred = env['OPENROUTER_MODEL']?.trim();
  if (preferred) return [preferred];
  try {
    return (await freeModels(fetchFn, now)).slice(0, all ? 60 : 4);
  } catch {
    return [];
  }
}

async function freeModels(fetchFn: typeof fetch, now: number): Promise<string[]> {
  if (modelCache && now - modelCache.at < OPENROUTER.modelTtlMs) return modelCache.ids;
  const res = await fetchFn(OPENROUTER.models, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new AdvisorError(502, `model list HTTP ${res.status}`);
  const body = (await res.json()) as { data?: { id?: string; pricing?: { prompt?: string; completion?: string }; context_length?: number }[] };
  const free = (body.data ?? []).filter((m) => m.id && (m.id.endsWith(':free') || (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)) && (m.context_length ?? 0) >= 16000);
  const ids = rankModels(free.map((m) => ({ id: m.id!, context_length: m.context_length })));
  modelCache = { at: now, ids };
  return ids;
}

function rateLimit(ip: string, now: number): void {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= OPENROUTER.perIpPerHour) throw new AdvisorError(429, 'The advisor needs a short break: try again in a few minutes.');
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
}

export interface AdvisorAnswer {
  answer: string;
  model: string;
}

export async function askAdvisor(
  input: { question?: unknown; context?: unknown },
  env: Record<string, string | undefined>,
  ip: string,
  fetchFn: typeof fetch,
  now: number,
): Promise<AdvisorAnswer> {
  const key = cleanKey(env['OPENROUTER_API_KEY']);
  if (!key) throw new AdvisorError(503, 'not-configured');
  const question = typeof input.question === 'string' ? input.question.trim().slice(0, 600) : '';
  if (question.length < 2) throw new AdvisorError(400, 'Ask a question.');
  const context = typeof input.context === 'string' ? input.context.slice(0, 9500) : '';
  rateLimit(ip, now);

  const system = `You are the player's Chief of Staff in Powered Land Tycoon, an educational energy and city-building tycoon game: a sharp, numerate operator who runs the numbers on the business, construction timelines, contracts, live markets and the town, and tells the CEO what to do next. Answer about THIS game only.

HOW TO ANSWER
- Lead with the answer or recommendation in one sentence, then the math, then at most 2 next steps.
- Do the math explicitly with the numbers in MY GAME RIGHT NOW (briefing, memos, prices): show each step on its own line, e.g. "Revenue: 12 MW x 85% x 1,000 kW x $195/kW-month x 12 = $23.9M/yr". Round sensibly; use $k/$M/$B.
- Use only numbers given to you or derived from them. If a number is missing, say which window shows it (Land, Power, Finance, Market, Trade, Research, Ops, Town, Goals, Learn) instead of inventing it.
- Game facts: a game year is 360 days and 8,640 hours; a month is 30 days. Payback = all-in cost / yearly net cash. NPV discounts at the game's loan rate. Permits come before construction; public opinion and the region change permit time.
- Timelines: online date = today + permit days + construction days. Contracts: value = (market price - contract price) x volume x time.
- You can act: if the CEO gives an order (build, buy, research, speed, contracts, loans), say what you will do and why, then add the ACTIONS line exactly as described in the ACTION VERBS section of MY GAME RIGHT NOW. The CEO approves before anything runs.
- Keep it under about 180 words. Short lines or bullets. No tables wider than 3 columns. Educational simulation, not financial advice.

${RULES_PRIMER}

LEARN GUIDE (concepts in the game):
${codexDigest()}`;
  const user = `${context ? `MY GAME RIGHT NOW:\n${context}\n\n` : ''}QUESTION: ${question}`;

  const preferred = env['OPENROUTER_MODEL']?.trim();
  const candidates = preferred ? [preferred] : (await freeModels(fetchFn, now)).slice(0, 4);
  if (!candidates.length) throw new AdvisorError(503, 'No free model is available right now.');
  let last = 'no answer';
  const tried: string[] = [];
  for (const model of candidates) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25_000);
    try {
      const res = await fetchFn(OPENROUTER.chat, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          'http-referer': OPENROUTER.referer,
          'x-title': OPENROUTER.title,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 700,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
        tried.push(`${model}: HTTP ${res.status} ${detail}`);
        last = `HTTP ${res.status}`;
        continue; // busy or unavailable free model: try the next one
      }
      const text = await res.text();
      let body: { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
      try {
        // OpenRouter may send keep-alive comment lines (": OPENROUTER PROCESSING") or whitespace before the JSON.
        body = JSON.parse(text.replace(/^(\s*:[^\n]*\n)+/, '').trim()) as typeof body;
      } catch {
        tried.push(`${model}: unreadable reply (${text.slice(0, 80).replace(/\s+/g, ' ')})`);
        last = 'unreadable reply';
        continue;
      }
      const answer = body.choices?.[0]?.message?.content?.trim();
      if (answer) return { answer: answer.slice(0, 3200), model };
      tried.push(`${model}: ${body.error?.message?.slice(0, 160) ?? 'empty answer'}`);
      last = 'empty answer';
    } catch (err) {
      last = err instanceof Error && err.name === 'AbortError' ? 'timeout' : 'network error';
      tried.push(`${model}: ${last}${err instanceof Error && err.name !== 'AbortError' ? ` (${err.name}: ${err.message.slice(0, 120)})` : ''}`);
    } finally {
      clearTimeout(timer);
    }
  }
  // Details go to the server log only (Supabase dashboard > Edge Functions > api > Logs), never to players.
  console.error('[advisor] no answer', JSON.stringify(tried));
  throw new AdvisorError(502, `The AI advisor is busy (${last}). Try again in a moment.`);
}
