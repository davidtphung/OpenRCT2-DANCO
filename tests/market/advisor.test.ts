// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { describe, expect, it } from 'vitest';
import { askAdvisor, AdvisorError } from '../../server/market/advisor';
import { handleMarketRequest } from '../../server/market/handler';
import { faqAnswer, RULES_PRIMER } from '../../src/advisor/rules';
import { gameSummary } from '../../src/advisor/summary';
import { newGame, region, seedBaseline } from '../../src/sim';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

function fakeOpenRouter(opts: { busyFirst?: boolean } = {}) {
  const calls: { url: string; body?: { model: string; messages: { role: string; content: string }[] }; auth?: string }[] = [];
  let chats = 0;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as never) : undefined;
    calls.push({ url, body, auth: (init?.headers as Record<string, string> | undefined)?.authorization });
    if (url.endsWith('/models')) {
      return json({
        data: [
          { id: 'paid/model', pricing: { prompt: '0.000001', completion: '0.000002' }, context_length: 128000 },
          { id: 'tiny/model:free', pricing: { prompt: '0', completion: '0' }, context_length: 4000 },
          { id: 'acme/gemma-3-27b-it:free', pricing: { prompt: '0', completion: '0' }, context_length: 96000 },
          { id: 'meta-llama/llama-3.3-70b-instruct:free', pricing: { prompt: '0', completion: '0' }, context_length: 128000 },
        ],
      });
    }
    chats++;
    if (opts.busyFirst && chats === 1) return json({ error: 'rate limited' }, 429);
    return json({ choices: [{ message: { content: 'Build a substation on the new lot when you need its allotment.' } }] });
  }) as typeof fetch;
  return { f, calls };
}

describe('AI advisor (server)', () => {
  it('is not configured without a key', async () => {
    await expect(askAdvisor({ question: 'hi there' }, {}, '1.1.1.1', fakeOpenRouter().f, 0)).rejects.toMatchObject({ status: 503, message: 'not-configured' });
  });

  it('picks a preferred free model, sends the rules and game summary, and keeps the key server-side', async () => {
    const { f, calls } = fakeOpenRouter();
    const r = await askAdvisor({ question: 'Do I need a substation?', context: 'Cash $10M' }, { OPENROUTER_API_KEY: 'sk-or-SECRET' }, '2.2.2.2', f, 1000);
    expect(r.model).toBe('meta-llama/llama-3.3-70b-instruct:free');
    expect(r.answer).toContain('substation');
    const chat = calls.find((c) => c.url.endsWith('/chat/completions'))!;
    expect(chat.auth).toBe('Bearer sk-or-SECRET');
    expect(chat.body!.messages[0]!.content).toContain('GRID CONNECTION AND SUBSTATIONS');
    expect(chat.body!.messages[1]!.content).toContain('Cash $10M');
    expect(JSON.stringify(r)).not.toContain('SECRET');
  });

  it('falls back to the next free model when one is busy', async () => {
    const { f } = fakeOpenRouter({ busyFirst: true });
    const r = await askAdvisor({ question: 'What should I build next?' }, { OPENROUTER_API_KEY: 'k' }, '3.3.3.3', f, 2000);
    expect(r.model).toBe('acme/gemma-3-27b-it:free');
  });

  it('rate-limits a single address', async () => {
    const { f } = fakeOpenRouter();
    let last: unknown = null;
    for (let i = 0; i < 31; i++) {
      try {
        await askAdvisor({ question: `question ${i}` }, { OPENROUTER_API_KEY: 'k' }, '4.4.4.4', f, 3000 + i);
      } catch (e) {
        last = e;
      }
    }
    expect(last).toBeInstanceOf(AdvisorError);
    expect((last as AdvisorError).status).toBe(429);
  });

  it('answers POST /api/market/advisor and reports configuration on GET', async () => {
    const { f } = fakeOpenRouter();
    const get = await handleMarketRequest(new Request('https://x.test/api/market/advisor'), {}, { fetch: f });
    expect(await get.json()).toMatchObject({ configured: false, models: [] });
    const post = await handleMarketRequest(
      new Request('https://x.test/api/market/advisor', { method: 'POST', body: JSON.stringify({ question: 'Why is my price high?' }), headers: { 'content-type': 'application/json' } }),
      { OPENROUTER_API_KEY: 'k' },
      { fetch: f },
    );
    expect(post.status).toBe(200);
    expect(((await post.json()) as { answer: string }).answer.length).toBeGreaterThan(5);
  });
});

describe('built-in advisor answers', () => {
  it('answers the substation question from the real rules', () => {
    const a = faqAnswer('do i need a substation in a new lot if i have one near by?');
    expect(a?.a).toContain('net out across all your parcels');
    expect(RULES_PRIMER).toContain('SUM over your parcels of min(parcel allotment, substation MW on that parcel)');
  });

  it('summarises a game for the AI without crashing on a fresh start', () => {
    const s = newGame({ seed: 3, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('texas'), 'fixed') });
    const text = gameSummary(s);
    expect(text).toContain('I own no parcels yet.');
    expect(text).toContain('Power price');
  });
});

describe('advisor key and model choice', () => {
  it('cleans a pasted key and ranks well-known free chat models first', async () => {
    const { cleanKey, rankModels } = await import('../../server/market/advisor');
    expect(cleanKey('\u201csk-or-v1-abc123\u201d\u200b\n')).toBe('sk-or-v1-abc123');
    expect(cleanKey(' "sk-or-v1-xyz" ')).toBe('sk-or-v1-xyz');
    const ranked = rankModels([
      { id: 'scaledown/toolcall-fast:free', context_length: 32000 },
      { id: '~recursive/flint-latest:free', context_length: 64000 },
      { id: 'meta/muse-ember-1.1:free', context_length: 32000 },
      { id: 'qwen/qwen3-235b-a22b:free', context_length: 40000 },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', context_length: 65000 },
    ]);
    expect(ranked[0]).toBe('meta-llama/llama-3.3-70b-instruct:free');
    expect(ranked[1]).toBe('qwen/qwen3-235b-a22b:free');
    expect(ranked).not.toContain('scaledown/toolcall-fast:free');
    expect(ranked).not.toContain('~recursive/flint-latest:free');
  });
});
