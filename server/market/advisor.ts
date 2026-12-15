// SPDX-License-Identifier: GPL-3.0-or-later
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
const PREFERRED = ['llama-3.3-70b', 'deepseek-chat', 'deepseek-v3', 'qwen3', 'qwen-2.5-72b', 'gemma-3', 'mistral-small', 'llama-4', 'gpt-oss'];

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

async function freeModels(fetchFn: typeof fetch, now: number): Promise<string[]> {
  if (modelCache && now - modelCache.at < OPENROUTER.modelTtlMs) return modelCache.ids;
  const res = await fetchFn(OPENROUTER.models, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new AdvisorError(502, `model list HTTP ${res.status}`);
  const body = (await res.json()) as { data?: { id?: string; pricing?: { prompt?: string; completion?: string }; context_length?: number }[] };
  const free = (body.data ?? []).filter((m) => m.id && (m.id.endsWith(':free') || (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)) && (m.context_length ?? 0) >= 16000);
  const rank = (id: string) => {
    const i = PREFERRED.findIndex((p) => id.toLowerCase().includes(p));
    return i < 0 ? 99 : i;
  };
  const ids = free.map((m) => m.id!).sort((a, b) => rank(a) - rank(b));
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
  const key = env['OPENROUTER_API_KEY']?.trim();
  if (!key) throw new AdvisorError(503, 'not-configured');
  const question = typeof input.question === 'string' ? input.question.trim().slice(0, 600) : '';
  if (question.length < 2) throw new AdvisorError(400, 'Ask a question.');
  const context = typeof input.context === 'string' ? input.context.slice(0, 6000) : '';
  rateLimit(ip, now);

  const system = `You are the in-game advisor for Powered Land Tycoon, an educational energy and city-building tycoon game. Answer the player's question about THIS game: be concrete, friendly and brief (at most about 120 words, short paragraphs or 2-5 bullet points). Use the rules below as the source of truth; if they do not cover something, say you are not sure and point to the in-game window that shows it (Land, Power, Finance, Market, Trade, Research, Ops, Town, Goals, Learn). Use the player's game summary to tailor advice. Never invent game features. This is an educational simulation, not financial advice.\n\n${RULES_PRIMER}\n\nLEARN GUIDE (concepts in the game):\n${codexDigest()}`;
  const user = `${context ? `MY GAME RIGHT NOW:\n${context}\n\n` : ''}QUESTION: ${question}`;

  const preferred = env['OPENROUTER_MODEL']?.trim();
  const candidates = preferred ? [preferred] : (await freeModels(fetchFn, now)).slice(0, 4);
  if (!candidates.length) throw new AdvisorError(503, 'No free model is available right now.');
  let last = 'no answer';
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
          max_tokens: 500,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        continue; // busy or unavailable free model: try the next one
      }
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const answer = body.choices?.[0]?.message?.content?.trim();
      if (answer) return { answer: answer.slice(0, 2400), model };
      last = 'empty answer';
    } catch (err) {
      last = err instanceof Error && err.name === 'AbortError' ? 'timeout' : 'network error';
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AdvisorError(502, `The AI advisor is busy (${last}). Try again in a moment.`);
}
