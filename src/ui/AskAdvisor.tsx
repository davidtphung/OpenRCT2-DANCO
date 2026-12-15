// SPDX-License-Identifier: GPL-3.0-or-later
// "Ask the advisor" box under the advisor tips. Common questions get an instant built-in answer
// written from the game's rules; anything else goes to the AI advisor (OpenRouter free model via
// the market backend) when it is set up. The game's own windows stay the source of truth.

import { useEffect, useState } from 'preact/hooks';
import { FAQ, faqAnswer } from '../advisor/rules';
import { gameSummary } from '../advisor/summary';
import { advisorAvailable, askAdvisorApi } from '../market/advisorClient';
import type { GameState } from '../sim';

interface Turn {
  q: string;
  quick?: string;
  ai?: string;
  model?: string;
  error?: string;
  pending?: boolean;
}

let availability: Promise<boolean> | null = null;

export function AskAdvisor(props: { state: GameState }) {
  const [q, setQ] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => {
    availability ??= advisorAvailable();
    let live = true;
    void availability.then((v) => live && setAi(v));
    return () => {
      live = false;
    };
  }, []);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text) return;
    setQ('');
    const quick = faqAnswer(text)?.a;
    const turn: Turn = { q: text, quick, pending: !!ai };
    setTurns((t) => [turn, ...t].slice(0, 4));
    if (!ai) return;
    const r = await askAdvisorApi(text, gameSummary(props.state));
    setTurns((t) => t.map((x) => (x === turn ? { ...x, pending: false, ai: r.answer, model: r.model, error: r.answer ? undefined : r.error } : x)));
  };

  return (
    <div class="ask-advisor" data-testid="ask-advisor">
      <form
        class="row"
        style={{ gap: '6px', flexWrap: 'nowrap', marginTop: '8px' }}
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input type="text" class="grow" placeholder="Ask the advisor anything…" value={q} maxLength={300} aria-label="Ask the advisor" data-testid="ask-input" onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        <button class="btn primary small" type="submit" disabled={!q.trim()} data-testid="ask-send">
          Ask
        </button>
      </form>
      {turns.length === 0 && (
        <div class="row ask-chips" style={{ gap: '4px', marginTop: '6px' }}>
          {FAQ.slice(0, 4).map((f) => (
            <button key={f.q} class="btn small" type="button" onClick={() => void ask(f.q)}>
              {f.q}
            </button>
          ))}
        </div>
      )}
      {turns.map((t, i) => (
        <div key={i} class="ask-turn">
          <div class="ask-q">{t.q}</div>
          {t.quick && (
            <p class="ask-a" data-testid="ask-quick">
              <span class="tag LIVE">RULES</span> {t.quick}
            </p>
          )}
          {t.pending && <p class="dim">The advisor is thinking…</p>}
          {t.ai && (
            <div class="ask-a" data-testid="ask-ai">
              <span class="tag DELAYED">AI</span>{' '}
              {t.ai.split(/\n+/).map((line, k) => (
                <p key={k} style={{ margin: '4px 0' }}>
                  {line.replace(/^\s*[-*]\s+/, '• ').replace(/\*\*/g, '')}
                </p>
              ))}
              <div class="dim" style={{ fontSize: '0.8em' }}>
                AI answers can be wrong; the game's windows show the real numbers.{t.model ? ` (${t.model.replace(/:free$/, '')})` : ''}
              </div>
            </div>
          )}
          {t.error && !t.quick && <p class="dim">{t.error}</p>}
          {!t.quick && !t.ai && !t.pending && !t.error && ai === false && (
            <p class="dim">That one needs the AI advisor, which is not set up yet. Try a common question above, or open Learn for the guide.</p>
          )}
        </div>
      ))}
    </div>
  );
}
