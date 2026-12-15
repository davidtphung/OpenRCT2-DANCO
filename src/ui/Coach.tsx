// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The guided first build for the "Begin here" tutorial. One card at a time: what to do and why, the
// control to press glows, the camera points at the spot. "Show me" re-points, "Do it for me" performs
// the step through normal game commands, "Skip tutorial" ends it. Progress is saved with the game
// (state.tutorialStep), so a reload resumes where the player left off.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/controller';
import type { GameState } from '../sim';
import { COACH, type CoachCtx } from './coachSteps';
import { DEMOS, type Beat } from './coachDemo';

export const COACH_DONE = 99;

function visible(el: Element | null): el is HTMLElement {
  return !!el && el instanceof HTMLElement && el.offsetParent !== null && el.getClientRects().length > 0;
}

/** The first of `selectors` that is on screen. */
function findTarget(selectors: string[] | undefined): HTMLElement | null {
  for (const sel of selectors ?? []) {
    const el = document.querySelector(sel);
    if (visible(el)) return el;
  }
  return null;
}

export function Coach(props: { game: Game; state: GameState; openWins: string[]; openWin: (id: string) => void; centerOn: (x: number, y: number) => void; onFinish: () => void }) {
  const { game, state: s } = props;
  const idx = s.tutorialStep;
  const step = COACH[idx];
  const ctx: CoachCtx = { game, openWins: props.openWins, openWin: props.openWin };
  const [note, setNote] = useState('');
  const [, force] = useState(0);
  // Live walkthroughs: "Show me" plays a step's tour (panels, numbers, highlights) and leaves the panel
  // open; "Do it for me" plays it and does the step; "Watch it play" runs the whole tutorial.
  const [say, setSay] = useState('');
  const [watching, setWatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const runId = useRef(0);
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const pulse = (sel?: string) => {
    if (!sel) return;
    const el = document.querySelector(sel);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      el.classList.remove('coach-pulse');
      void el.offsetWidth;
      el.classList.add('coach-pulse');
    }
  };
  const playStep = async (i: number, mode: 'show' | 'do'): Promise<void> => {
    const id = ++runId.current;
    setBusy(true);
    const beats: Beat[] = DEMOS[i]?.(game.state, { game, openWins: props.openWins, openWin: props.openWin }) ?? [];
    for (const b of beats) {
      if (runId.current !== id) return;
      if (mode === 'show' && (b.run || b.close)) continue;
      if (b.say) setSay(b.say);
      if (b.center) props.centerOn(b.center[0], b.center[1]);
      if (b.click) {
        const el = document.querySelector(b.click);
        if (el instanceof HTMLElement) {
          el.click();
          pulse(b.click);
        }
      }
      if (b.highlight) {
        await sleep(250);
        pulse(b.highlight);
      }
      if (b.run) b.run();
      await sleep(b.wait);
    }
    if (runId.current !== id) return;
    const st = COACH[i];
    if (mode === 'do' && st) {
      if (st.manual) game.exec({ t: 'tutorial', step: i + 1 }, true);
      else if (!st.done(game.state, { game, openWins: props.openWins, openWin: props.openWin })) {
        const msg = st.auto?.(game.state, { game, openWins: props.openWins, openWin: props.openWin });
        if (typeof msg === 'string') setNote(msg);
      }
    }
    setBusy(false);
  };
  const stop = () => {
    runId.current++;
    setWatching(false);
    setBusy(false);
    setSay('');
  };
  // Watching: every time a step starts, play it and do it.
  useEffect(() => {
    if (!watching || idx >= COACH.length) return;
    const t = setTimeout(() => void playStep(idx, 'do'), 600);
    return () => clearTimeout(t);
  }, [watching, idx]);
  useEffect(() => {
    if (watching && idx >= COACH.length) setWatching(false);
  }, [idx]);

  // Advance when the step's goal is met.
  const done = step && !step.manual ? step.done(s, ctx) : false;
  useEffect(() => {
    if (done) {
      game.exec({ t: 'tutorial', step: idx + 1 }, true);
      setNote('');
    }
  }, [done, idx]);

  // Point the camera at the step's spot when the step starts.
  useEffect(() => {
    const f = step?.focus?.(s);
    if (f) props.centerOn(f[0], f[1]);
  }, [idx]);

  // Glow on the control to press. Re-checked as the UI changes (menus opening, windows).
  useEffect(() => {
    const el = findTarget(step?.targets);
    el?.classList.add('coach-target');
    const t = window.setTimeout(() => force((n) => n + 1), 700);
    return () => {
      el?.classList.remove('coach-target');
      window.clearTimeout(t);
    };
  });

  if (idx >= COACH_DONE) return null;
  if (!step) {
    return (
      <div class="coach done" role="dialog" aria-label="Tutorial complete" data-testid="coach">
        <div class="coach-k">Tutorial complete</div>
        <h3>You built your first powered site!</h3>
        <p>Land with a grid connection, a substation, a cooled data hall and paying tenants: that is the whole business in miniature. From here, add your own power, research, and trade. Your Chief of Staff (left panel) can run the numbers on anything.</p>
        <div class="row" style={{ gap: '6px', justifyContent: 'flex-end' }}>
          <button class="btn" onClick={() => game.exec({ t: 'tutorial', step: COACH_DONE }, true)} data-testid="coach-keep">
            Keep playing
          </button>
          <button class="btn primary" onClick={props.onFinish} data-testid="coach-real">
            Start a real game
          </button>
        </div>
      </div>
    );
  }

  const showMe = () => {
    const f = step.focus?.(s);
    if (f) props.centerOn(f[0], f[1]);
    void playStep(idx, 'show');
  };

  const doIt = () => {
    void playStep(idx, 'do');
  };

  return (
    <div class="coach" role="dialog" aria-label={`Tutorial: ${step.title}`} data-testid="coach">
      <div class="coach-k">
        Begin here · step {idx + 1} of {COACH.length}
        <span class="coach-dots" aria-hidden="true">
          {COACH.map((_, i) => (
            <i key={i} class={i < idx ? 'on' : i === idx ? 'cur' : ''} />
          ))}
        </span>
      </div>
      <h3>{step.title}</h3>
      <p>{step.text(s)}</p>
      {say && (
        <div class="coach-say" data-testid="coach-say" aria-live="polite">
          <b>Chief of Staff:</b> {say}
        </div>
      )}
      {note && <p class="neg" style={{ margin: '4px 0' }}>{note}</p>}
      <div class="row" style={{ gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button class="btn small ghost" onClick={() => { stop(); game.exec({ t: 'tutorial', step: COACH_DONE }, true); }} data-testid="coach-skip">
          Skip tutorial
        </button>
        {watching ? (
          <button class="btn small" onClick={stop} data-testid="coach-stop">
            Stop watching
          </button>
        ) : (
          <button class="btn small" onClick={() => setWatching(true)} disabled={busy} data-testid="coach-watch" title="The Chief of Staff plays the whole tutorial live, explaining each step">
            ▶ Watch it play
          </button>
        )}
        {step.manual ? (
          <button class="btn primary" onClick={() => game.exec({ t: 'tutorial', step: idx + 1 }, true)} data-testid="coach-next">
            Let's go
          </button>
        ) : (
          <>
            {(step.targets || step.focus) && (
              <button class="btn small" onClick={showMe} disabled={busy || watching} data-testid="coach-show">
                Show me
              </button>
            )}
            {step.auto && (
              <button class="btn small primary" onClick={doIt} disabled={busy || watching} data-testid="coach-do">
                Do it for me
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
