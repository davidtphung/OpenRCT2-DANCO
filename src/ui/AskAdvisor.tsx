// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The Chief of Staff. One-tap briefings (company, projects, contracts, markets, best investments) and a
// "Run the numbers" memo for any building, all computed in the browser with the game's own formulas.
// Questions get an exact built-in answer when the game knows the numbers (NUMBERS), a rules answer
// for common how-to questions (RULES), and, when it is set up, an AI answer from an OpenRouter free
// model that is given the same briefing as grounded context (AI).

import { useEffect, useRef, useState } from 'preact/hooks';
import { ACTION_GUIDE, describeAction, parseOrders, runActions, splitAiActions, type AgentAction } from '../advisor/actions';
import { autopilotTurn, reserve, type AutoStep } from '../advisor/autopilot';
import { playbookFor } from '../advisor/playbooks';
import { track } from '../platform/telemetry';
import { assetsText, bestBets, chiefAnswer, chiefBriefing, contractsText, findBuildingType, investmentMemo, marketsText,
  computeText, memoText, money, projectsText, returnsText } from '../advisor/chief';
import type { Game } from '../game/controller';
import { FAQ, faqAnswer } from '../advisor/rules';
import { gameSummary } from '../advisor/summary';
import { advisorAvailable, advisorModelList, askAdvisorApi, modelName } from '../market/advisorClient';
import { BUILDINGS, type GameState } from '../sim';

interface Turn {
  q: string;
  actions?: AgentAction[];
  results?: { ok: boolean; msg: string }[];
  numbers?: string;
  quick?: string;
  ai?: string;
  model?: string;
  error?: string;
  pending?: boolean;
}

let availability: Promise<boolean> | null = null;

const BRIEFS: { id: string; label: string; q: string }[] = [
  { id: 'brief', label: 'Briefing', q: 'Give me the full briefing' },
  { id: 'returns', label: 'Returns', q: 'How is the business doing?' },
  { id: 'projects', label: 'Timelines', q: 'When will my projects be online?' },
  { id: 'assets', label: 'Assets', q: 'What do I own?' },
  { id: 'contracts', label: 'Contracts', q: 'What are my contracts worth?' },
  { id: 'markets', label: 'Markets', q: 'What are the markets doing?' },
  { id: 'compute', label: 'Chips', q: 'How are GPU prices and my chips doing?' },
  { id: 'best', label: 'Best bets', q: 'What should I build next for the best return?' },
];

function briefFor(s: GameState, id: string): string {
  switch (id) {
    case 'returns':
      return returnsText(s);
    case 'projects':
      return projectsText(s);
    case 'assets':
      return assetsText(s);
    case 'contracts':
      return contractsText(s);
    case 'markets':
      return marketsText(s);
    case 'compute':
      return computeText(s);
    case 'best': {
      const b = bestBets(s, 3);
      return b.length ? b.map((m, i) => `${i + 1}. ${m.name}: ${money(m.capex)}, online ${m.timeline.onlineDate}, ${money(m.net)} a year, payback ${m.paybackYears!.toFixed(1)} years, 10-yr NPV ${money(m.npv10)}`).join('\n') : 'Nothing pays back on its own at today’s prices.';
    }
    default:
      return chiefBriefing(s);
  }
}

/** Context for the AI: the briefing, the game summary and, if the question names a building, its memo. */
export function aiContext(s: GameState, question: string): string {
  const type = findBuildingType(question);
  const parts = ['ACTION VERBS', ACTION_GUIDE, chiefBriefing(s), 'GAME STATE', gameSummary(s)];
  if (type) parts.push('MEMO FOR THE BUILDING ASKED ABOUT', memoText(investmentMemo(s, type)));
  return parts.join('\n').slice(0, 9400);
}

const Lines = (p: { text: string }) => (
  <>
    {p.text.split(/\n+/).map((line, k) => (
      <p key={k} style={{ margin: '3px 0' }}>
        {line.replace(/^\s*[-*]\s+/, '• ').replace(/\*\*/g, '')}
      </p>
    ))}
  </>
);

let pilotOn = (() => {
  try {
    return localStorage.getItem('plt.autopilot') === '1';
  } catch {
    return false;
  }
})();
let lastAiPlan = 0;

/** Whether the Chief of Staff is playing the game (for the top-bar badge). */
export function isAutopilotOn(): boolean {
  return pilotOn;
}

const AUTOPILOT_PROMPT = (cash: string) =>
  `AUTOPILOT TURN. You are running the company on autopilot for the CEO. Pick the 1 to 3 actions that most increase victory points over the next year while keeping at least ${cash} in cash. Prefer: land with a big grid allotment, a substation on every parcel, data halls with matching cooling, the best-NPV projects, research when the lab is idle, town services when opinion is low. One short sentence of reasoning, then the ACTIONS line.`;

let autoRun = (() => {
  try {
    return localStorage.getItem('plt.cosAuto') === '1';
  } catch {
    return false;
  }
})();

export function AskAdvisor(props: { state: GameState; game: Game; onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ai, setAi] = useState<boolean | null>(null);
  const [memoType, setMemoType] = useState('');
  useEffect(() => {
    availability ??= advisorAvailable();
    let live = true;
    void availability.then((v) => live && setAi(v));
    return () => {
      live = false;
    };
  }, []);

  const push = (t: Turn) => setTurns((all) => [t, ...all].slice(0, 4));

  const [auto, setAuto] = useState(autoRun);
  const [pilot, setPilot] = useState(pilotOn);
  const [log, setLog] = useState<AutoStep[]>([]);
  const lastTurn = useRef(-1);
  const day = Math.floor(props.state.tick / 24);
  useEffect(() => {
    if (!pilot || props.state.outcome.status !== 'playing') return;
    if (lastTurn.current >= 0 && day - lastTurn.current < 7) return;
    lastTurn.current = day;
    const add = (steps: AutoStep[]) => steps.length && setLog((l) => [...steps.reverse(), ...l].slice(0, 8));
    // The AI plans about once a game month (and at most every 2 minutes) when connected; otherwise the built-in strategy.
    if (ai && Date.now() - lastAiPlan > 120_000) {
      lastAiPlan = Date.now();
      const s = props.state;
      void askAdvisorApi(AUTOPILOT_PROMPT(money(reserve(s))), aiContext(s, 'autopilot')).then((r) => {
        const split = r.answer ? splitAiActions(r.answer) : { text: '', actions: [] as AgentAction[] };
        if (!split.actions.length) {
          add(autopilotTurn(props.game));
          return;
        }
        const res = runActions(props.game, split.actions, props.onOpen, { live: true });
        add(res.map((x, i) => ({ day, ok: x.ok, text: `${x.ok ? '' : 'Tried: '}${x.msg || describeAction(split.actions[i]!)}${i === 0 && split.text ? ` (AI: ${split.text.slice(0, 140)})` : ''}` })));
      });
      return;
    }
    add(autopilotTurn(props.game));
  }, [day, pilot]);
  const run = (turn: Turn) => {
    if (!turn.actions?.length) return;
    const results = runActions(props.game, turn.actions, props.onOpen);
    setTurns((t) => t.map((x) => (x === turn ? { ...x, results } : x)));
  };

  const ask = async (question: string, numbers?: string) => {
    const text = question.trim();
    if (!text) return;
    setQ('');
    track('chief', { kind: numbers ? 'brief' : 'ask', ai: !!ai });
    const s = props.state;
    // Goals ("fix the global footprint") get a diagnosis, a game plan and orders to carry it out.
    const play = numbers ? null : playbookFor(s, text);
    if (play) {
      const turn: Turn = { q: text, numbers: `GAME PLAN: ${play.goal}\n${play.plan}`, actions: play.actions.length ? play.actions : undefined };
      push(turn);
      if (auto && play.actions.length) setTimeout(() => run(turn), 0);
      return;
    }
    // Orders ("build a data center and speed up") become game actions, no AI needed.
    const orders = numbers ? null : parseOrders(s, text);
    if (orders) {
      const turn: Turn = { q: text, actions: orders };
      push(turn);
      if (auto) setTimeout(() => run(turn), 0);
      return;
    }
    const turn: Turn = { q: text, numbers: numbers ?? chiefAnswer(s, text) ?? undefined, quick: numbers ? undefined : faqAnswer(text)?.a, pending: !!ai && !numbers };
    push(turn);
    if (!ai || numbers) return;
    const r = await askAdvisorApi(text, aiContext(s, text));
    const split = r.answer ? splitAiActions(r.answer) : { text: '', actions: [] };
    setTurns((t) => t.map((x) => (x === turn ? { ...x, pending: false, ai: split.text || undefined, actions: split.actions.length ? split.actions : undefined, model: r.model, error: r.answer ? undefined : r.error } : x)));
  };

  const options = BUILDINGS.filter((d) => d.gen || d.hall || d.storage || d.quantum || d.process || d.id === 'substation');

  return (
    <div class="ask-advisor" data-testid="ask-advisor">
      <div class="row ask-chips" style={{ gap: '4px', marginTop: '6px' }} role="group" aria-label="Briefings">
        {BRIEFS.map((b) => (
          <button key={b.id} class="btn small" type="button" data-testid={`brief-${b.id}`} onClick={() => void ask(b.q, briefFor(props.state, b.id))}>
            {b.label}
          </button>
        ))}
      </div>
      <div class="row" style={{ gap: '6px', marginTop: '6px', flexWrap: 'nowrap' }}>
        <select
          class="grow"
          aria-label="Run the numbers on a building"
          value={memoType}
          data-testid="memo-pick"
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            setMemoType('');
            if (v) void ask(`Run the numbers on a ${BUILDINGS.find((d) => d.id === v)?.name ?? v}`, memoText(investmentMemo(props.state, v)));
          }}
        >
          <option value="">Run the numbers on…</option>
          {options.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <form
        class="row"
        style={{ gap: '6px', flexWrap: 'nowrap', marginTop: '6px' }}
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input type="text" class="grow" placeholder="Ask, or give an order: “build a data center”…" value={q} maxLength={300} aria-label="Ask your Chief of Staff" data-testid="ask-input" onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        <button class="btn primary small" type="submit" disabled={!q.trim()} data-testid="ask-send">
          Ask
        </button>
      </form>
      <div class={`autopilot ${pilot ? 'on' : ''}`} data-testid="autopilot">
        <div class="cos-modes" role="radiogroup" aria-label="Chief of Staff mode">
          {(['advisor', 'autopilot'] as const).map((m) => {
            const on = (m === 'autopilot') === pilot;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                class={`cos-mode ${on ? 'on' : ''}`}
                data-testid={m === 'autopilot' ? 'autopilot-toggle' : 'advisor-mode'}
                onClick={() => {
                  pilotOn = m === 'autopilot';
                  track('chief_mode', { mode: m });
                  setPilot(pilotOn);
                  lastTurn.current = -1;
                  if (pilotOn && props.game.speed === 0) props.game.setSpeed(2);
                  window.dispatchEvent(new Event('plt-track'));
                  try {
                    localStorage.setItem('plt.autopilot', pilotOn ? '1' : '0');
                  } catch {
                    // not remembered
                  }
                }}
              >
                <b>{m === 'advisor' ? 'Advisor' : 'Autopilot'}</b>
                <span>{m === 'advisor' ? 'answers and proposes; you decide' : 'plays the game live for you'}</span>
              </button>
            );
          })}
        </div>
        <div class="dim" style={{ fontSize: '0.8em', marginTop: '4px' }}>
          {pilot ? (ai ? 'The AI Chief of Staff is running the company.' : 'Running the company with the built-in strategy.') : ai ? 'AI answers are on. Ask anything, or give an order.' : 'Built-in answers; the AI switches on when it is connected.'}
          {ai && advisorModelList.length > 0 && (
            <div data-testid="ai-model">
              AI model: <b>{modelName(advisorModelList[0]!)}</b>
              {advisorModelList.length > 1 ? `, then ${advisorModelList.slice(1).map(modelName).join(', ')} if busy` : ''}. Free models only.
            </div>
          )}
        </div>
        {pilot && (
          <ul class="autolog" data-testid="autopilot-log">
            {log.length === 0 && <li class="dim">Acts once a game week while the clock runs.</li>}
            {log.map((x, i) => (
              <li key={i} class={x.ok ? '' : 'dim'}>
                <span class="num dim">d{x.day}</span> {x.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      <label class="row dim" style={{ gap: '6px', fontSize: '0.82em', marginTop: '4px' }}>
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => {
            autoRun = (e.target as HTMLInputElement).checked;
            setAuto(autoRun);
            try {
              localStorage.setItem('plt.cosAuto', autoRun ? '1' : '0');
            } catch {
              // not remembered
            }
          }}
          data-testid="ask-auto"
        />
        Act on my orders without asking
      </label>
      {turns.length === 0 && (
        <div class="row ask-chips" style={{ gap: '4px', marginTop: '6px' }}>
          {FAQ.slice(0, 3).map((f) => (
            <button key={f.q} class="btn small" type="button" onClick={() => void ask(f.q)}>
              {f.q}
            </button>
          ))}
        </div>
      )}
      {turns.map((t, i) => (
        <div key={i} class="ask-turn">
          <div class="ask-q">{t.q}</div>
          {t.actions && (
            <div class="ask-a orders" data-testid="ask-orders">
              <span class="tag LIVE">ORDERS</span>
              <ol>
                {t.actions.map((a, k) => (
                  <li key={k}>{describeAction(a)}</li>
                ))}
              </ol>
              {t.results ? (
                <ul class="results" data-testid="ask-results">
                  {t.results.map((r, k) => (
                    <li key={k} class={r.ok ? 'pos' : 'neg'}>
                      {r.ok ? '✓' : '✗'} {r.msg}
                    </li>
                  ))}
                </ul>
              ) : (
                <div class="row" style={{ gap: '6px', justifyContent: 'flex-end' }}>
                  <button class="btn small" onClick={() => setTurns((all) => all.filter((x) => x !== t))}>
                    Cancel
                  </button>
                  <button class="btn small primary" onClick={() => run(t)} data-testid="ask-run">
                    Run {t.actions.length === 1 ? 'it' : `all ${t.actions.length}`}
                  </button>
                </div>
              )}
            </div>
          )}
          {t.numbers && (
            <div class="ask-a" data-testid="ask-numbers">
              <span class="tag LIVE">NUMBERS</span>
              <Lines text={t.numbers} />
            </div>
          )}
          {t.quick && (
            <p class="ask-a" data-testid="ask-quick">
              <span class="tag LIVE">RULES</span> {t.quick}
            </p>
          )}
          {t.pending && <p class="dim">Your Chief of Staff is thinking…</p>}
          {t.ai && (
            <div class="ask-a" data-testid="ask-ai">
              <span class="tag DELAYED">AI</span>
              <Lines text={t.ai} />
              <div class="dim" style={{ fontSize: '0.8em' }}>
                {t.model ? <>Answered by <b>{modelName(t.model)}</b> via OpenRouter. </> : ''}AI answers can be wrong; NUMBERS answers and the game's windows are exact.
              </div>
            </div>
          )}
          {t.error && !t.quick && !t.numbers && <p class="dim">{t.error}</p>}
          {!t.quick && !t.numbers && !t.ai && !t.pending && !t.error && ai === false && (
            <p class="dim">That one needs the AI Chief of Staff, which is not switched on yet. Try a briefing button or "Run the numbers" above, or open Learn.</p>
          )}
        </div>
      ))}
    </div>
  );
}
