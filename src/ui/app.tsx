// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The app shell: sign in -> load profile and latest save -> main menu ->
// new game or load -> play -> report. Also owns autosave and cloud sync.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { AuthUser, PlayerProfile, SaveSummary, SyncConflict } from '../platform';
import { REGION, SCENARIO, dateLabel, newGame, scenario as scenarioOf } from '../sim';
import { Game } from '../game/controller';
import { money } from './fmt';
import { GameScreen } from './gamescreen';
import { AdminScreen } from './AdminScreen';
import { LoginScreen, MenuScreen, NewGameScreen, ReportScreen, type NewGameChoice } from './screens';
import { setTelemetryUser, track } from '../platform/telemetry';
import { auth, baselineFor, emails, loadGame, profiles, refreshLiveData, saveGame, saves, sync } from './session';

type Phase = 'boot' | 'login' | 'menu' | 'setup' | 'game' | 'report';

function linkChoice(): Partial<NewGameChoice> | null {
  const q = new URLSearchParams(location.search);
  const scenarioId = q.get('scenario');
  if (!scenarioId || !SCENARIO[scenarioId]) return null;
  const regionId = q.get('region');
  const seed = Number(q.get('seed'));
  return { scenarioId, regionId: regionId && REGION[regionId] ? regionId : undefined, seed: Number.isFinite(seed) && seed > 0 ? seed : undefined, mode: q.get('mode') === 'real' ? 'real' : 'fixed', level: q.get('level') === 'pro' ? 'pro' : q.get('level') === 'simple' ? 'simple' : undefined };
}

export function App() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [list, setList] = useState<SaveSummary[]>([]);
  const [syncNote, setSyncNote] = useState('');
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [setupKind, setSetupKind] = useState<'standard' | 'scenarios'>('standard');
  const [initial, setInitial] = useState<Partial<NewGameChoice> | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const gameRef = useRef<Game | null>(null);
  const [adminView, setAdminView] = useState(() => typeof location !== 'undefined' && location.hash === '#admin');
  useEffect(() => {
    const on = () => setAdminView(location.hash === '#admin');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const saveIdRef = useRef<string | undefined>(undefined);
  const [, bump] = useState(0);

  const refresh = async (u: AuthUser) => setList(await saves.list(u.id));

  const runSync = async (u: AuthUser) => {
    if (u.isGuest) {
      setSyncNote('Guest: saves stay on this device.');
      return;
    }
    try {
      const r = await sync.sync(u.id);
      setConflicts(r.conflicts);
      setSyncNote(r.errors.length ? 'Cloud sync unavailable; saves are safe on this device.' : `Synced (${r.pushed.length} up, ${r.pulled.length} down${r.conflicts.length ? `, ${r.conflicts.length} to resolve` : ''}).`);
    } catch {
      setSyncNote('Cloud sync unavailable; saves are safe on this device.');
    }
    await refresh(u);
  };

  const enter = async (u: AuthUser) => {
    setUser(u);
    setTelemetryUser(!u.isGuest);
    track('session_start', { w: window.innerWidth, h: window.innerHeight, touch: matchMedia('(pointer: coarse)').matches });
    const p = await profiles.load(u).catch(() => null);
    setProfile(p);
    await refresh(u);
    void runSync(u);
    if (p && p.stats.gamesStarted === 0 && !u.isGuest) void emails.send('welcome', u.email, { name: p.displayName });
    const link = linkChoice();
    if (link) {
      setInitial(link);
      setSetupKind(scenarioOf(link.scenarioId!).kind === 'standard' ? 'standard' : 'scenarios');
      setPhase('setup');
    } else setPhase('menu');
  };

  useEffect(() => {
    void (async () => {
      const viaLink = await auth.completeMagicLink(location.href).catch(() => null);
      const u = viaLink ?? (await auth.currentUser().catch(() => null));
      // Guest play has been removed: an old guest session goes back to the email sign-in.
      if (u && !u.isGuest) await enter(u);
      else setPhase('login');
    })();
  }, []);

  // While the sign-in screen is up, notice a sign-in finished elsewhere: the emailed link opens the
  // game in a new tab, and the session it creates is shared through this browser's storage.
  useEffect(() => {
    if (phase !== 'login') return;
    let done = false;
    const check = async () => {
      if (done) return;
      const u = await auth.currentUser().catch(() => null);
      if (u && !u.isGuest && !done) {
        done = true;
        await enter(u);
      }
    };
    const unsub = auth.onAuthChange((u) => {
      if (u && !u.isGuest) void check();
    });
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(onFocus, 3000);
    return () => {
      done = true;
      unsub();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
    };
  }, [phase]);

  // Real-World games keep their market data fresh: retry soon if the first fetch was slow (cold
  // backend), then refresh every 5 minutes, so prices and the badge follow the real market.
  useEffect(() => {
    if (phase !== 'game') return;
    let stop = false;
    const tick = async () => {
      const g = gameRef.current;
      if (stop || !g || g.state.cfg.baseline.mode !== 'real') return;
      const ok = await refreshLiveData(g.state).catch(() => false);
      if (ok && !stop) g.notify();
    };
    const first = window.setTimeout(() => {
      const badge = gameRef.current?.state.cfg.baseline.provenance.overall?.badge;
      if (badge !== 'LIVE') void tick();
    }, 20_000);
    const every = window.setInterval(() => void tick(), 5 * 60_000);
    return () => {
      stop = true;
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [phase, gameRef.current]);

  // Playtime heartbeat (only while the tab is visible) and a checkpoint every 30 game days.
  useEffect(() => {
    if (phase !== 'game') return;
    let lastCheckpoint = -1;
    const id = window.setInterval(() => {
      const g = gameRef.current;
      if (!g || document.visibilityState !== 'visible') return;
      const st = g.state;
      const day = Math.floor(st.tick / 24);
      track('play', { sec: 60, day, speed: g.speed });
      const cp = Math.floor(day / 30);
      if (cp !== lastCheckpoint) {
        lastCheckpoint = cp;
        const f = st.firms[0]!;
        track('checkpoint', {
          day,
          cash: Math.round(f.cash),
          vp: f.vp.total,
          opinion: Math.round(f.opinion),
          footprint: Math.round(st.footprint.value),
          town: Math.round((st.town?.size ?? 1) * 100),
          load: Math.round(f.live.loadMW),
          gen: Math.round(f.live.genMW),
          buildings: st.buildings.filter((b) => b.firm === 0).length,
          region: st.cfg.regionId,
          level: st.cfg.level ?? 'pro',
        });
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [phase]);

  const persist = async (kind: 'auto' | 'manual') => {
    const g = gameRef.current;
    if (!g || !user) return;
    try {
      const env = await saveGame(user, g.state, kind, undefined, kind === 'manual' ? saveIdRef.current : undefined);
      if (kind === 'manual') {
        saveIdRef.current = env.id;
        g.toast('info', `Game saved (${dateLabel(g.state.tick)}).${user.isGuest ? '' : ' It syncs to your account.'}`);
      }
      if (profile) {
        const next = { ...profile, lastSaveId: env.id, stats: { ...profile.stats, bestVp: Math.max(profile.stats.bestVp, g.state.firms[0]?.vp.total ?? 0) } };
        setProfile(next);
        void profiles.save(next);
      }
    } catch (e) {
      g.toast('warn', `Could not save: ${e instanceof Error ? e.message : 'storage error'}`);
    }
  };

  const play = (g: Game) => {
    gameRef.current?.stop();
    gameRef.current = g;
    g.onAutosave = () => void persist('auto');
    g.onGameOver = () => bump((n) => n + 1);
    setPhase('game');
  };

  const start = async (c: NewGameChoice) => {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const { baseline } = await baselineFor(c.regionId, c.mode);
      const state = newGame({ seed: c.seed, regionId: c.regionId, scenarioId: c.scenarioId, companyName: c.companyName, baseline, level: c.level, landCompanies: true });
      track('game_start', { scenario: c.scenarioId, region: c.regionId, mode: c.mode, level: c.level, live: baseline.provenance.overall?.badge ?? 'OFFLINE' });
      saveIdRef.current = undefined;
      if (profile) {
        const next = { ...profile, companyName: c.companyName, stats: { ...profile.stats, gamesStarted: profile.stats.gamesStarted + 1 } };
        setProfile(next);
        void profiles.save(next);
      }
      history.replaceState(null, '', location.pathname);
      play(new Game(state));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game.');
    }
    setBusy(false);
  };

  const load = async (id: string) => {
    try {
      const state = await loadGame(id);
      track('game_load', { scenario: state.cfg.scenarioId, region: state.cfg.regionId, day: Math.floor(state.tick / 24) });
      saveIdRef.current = list.find((s) => s.id === id)?.kind === 'manual' ? id : undefined;
      play(new Game(state));
      // A Real-World game picks up today's live prices when it is continued.
      void refreshLiveData(state).catch(() => undefined);
    } catch (e) {
      setError(`Could not load that save: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  };

  const toMenu = async () => {
    await persist('auto');
    gameRef.current?.stop();
    gameRef.current = null;
    if (user) {
      await refresh(user);
      void runSync(user);
    }
    setPhase('menu');
  };

  // Save when the tab is hidden or closed.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void persist('auto');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [user, profile]);

  if (phase === 'boot') return <main class="page"><div class="card">Loading…</div></main>;
  if (phase === 'login' || !user) return <LoginScreen onSignedIn={(u) => void enter(u)} />;
  // Private metrics dashboard: poweredlandtycoon.com/#admin (data readable only by admin accounts).
  if (adminView) return <AdminScreen onExit={() => { history.replaceState(null, '', location.pathname); setAdminView(false); }} />;
  const game = gameRef.current;
  return (
    <>
      {phase === 'menu' && (
        <MenuScreen
          user={user}
          profile={profile}
          latest={list[0]}
          saves={list}
          syncNote={syncNote}
          onContinue={() => list[0] && void load(list[0].id)}
          onNew={(kind) => {
            setInitial(undefined);
            setSetupKind(kind);
            setPhase('setup');
          }}
          onTutorial={() => {
            const sc = scenarioOf('first-light');
            void start({ scenarioId: sc.id, regionId: sc.regionId ?? 'ohio', mode: 'fixed', seed: sc.seed ?? 1017, companyName: profile?.companyName || 'Firstlight Power', level: 'simple' });
          }}
          onLoad={(id) => void load(id)}
          onDelete={async (id) => {
            await saves.remove(id);
            await refresh(user);
          }}
          onImport={async (text) => {
            try {
              await saves.importJson(text, user.id);
              await refresh(user);
            } catch (e) {
              setError(`Import failed: ${e instanceof Error ? e.message : 'not a valid save file'}`);
            }
          }}
          onSignOut={async () => {
            await auth.signOut();
            setUser(null);
            setPhase('login');
          }}
        />
      )}
      {phase === 'setup' && <NewGameScreen kind={setupKind} initial={initial} defaultCompany={profile?.companyName || 'Brightline Power'} busy={busy} onStart={(c) => void start(c)} onBack={() => setPhase('menu')} />}
      {phase === 'game' && game && <GameScreen key={game.state.cfg.seed + ':' + game.state.cfg.scenarioId} game={game} onMenu={() => void toMenu()} onReport={() => {
            const st = game.state;
            track('game_end', { outcome: st.outcome.status, day: Math.floor(st.tick / 24), vp: st.firms[0]?.vp.total ?? 0, scenario: st.cfg.scenarioId, region: st.cfg.regionId });
            setPhase('report');
          }} onSave={persist} userLabel={user.isGuest ? 'a guest' : user.email} />}
      {phase === 'report' && game && (
        <ReportScreen
          state={game.state}
          user={user}
          displayName={profile?.displayName || (user.isGuest ? 'Guest' : user.email.split('@')[0] || 'Player')}
          onMenu={() => void toMenu()}
          onKeepPlaying={() => {
            if (game.state.outcome.status !== 'playing') game.state.flags.freePlay = 1;
            setPhase('game');
          }}
        />
      )}
      {error && (
        <div class="modal-back" role="alertdialog" aria-label="Error" onClick={() => setError('')}>
          <div class="card">
            <p class="err">{error}</p>
            <button class="btn" onClick={() => setError('')}>
              OK
            </button>
          </div>
        </div>
      )}
      {phase === 'menu' && conflicts.length > 0 && (
        <div class="modal-back" role="alertdialog" aria-label="Save conflict">
          <div class="card" data-testid="conflict">
            <h2>This save changed in two places</h2>
            {(() => {
              const c = conflicts[0]!;
              const row = (label: string, sv: SaveSummary) => (
                <tr>
                  <td>
                    <b>{label}</b>
                    {c.newer === (label === 'This device' ? 'local' : 'cloud') ? ' (newer)' : ''}
                  </td>
                  <td>{sv.meta.dateLabel}</td>
                  <td class="num">{money(sv.meta.cash)}</td>
                  <td class="dim">{new Date(sv.updatedAt).toLocaleString()}</td>
                </tr>
              );
              const pick = async (choice: 'local' | 'cloud' | 'both') => {
                try {
                  await sync.resolve(c, choice);
                } catch {
                  setError('Could not reach the cloud to resolve this. Nothing was changed.');
                }
                setConflicts(conflicts.slice(1));
                await refresh(user);
              };
              return (
                <>
                  <p>
                    <b>{c.local.name}</b> was saved on this device and in the cloud since they last matched. Which do you want to keep?
                  </p>
                  <table>
                    <tbody>
                      {row('This device', c.local)}
                      {row('Cloud', c.cloud)}
                    </tbody>
                  </table>
                  <div class="row" style={{ marginTop: '10px' }}>
                    <button class="btn primary" onClick={() => void pick('local')}>
                      Keep this device's
                    </button>
                    <button class="btn" onClick={() => void pick('cloud')}>
                      Keep the cloud's
                    </button>
                    <button class="btn" onClick={() => void pick('both')}>
                      Keep both
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
      <div class={`credit ${phase === 'game' ? 'in-game' : ''}`} data-testid="credit">
        <span class="nlt143">NLT143 RESEARCH</span>
        <span aria-hidden="true"> · </span>
        <a href="https://x.com/davidtphung" target="_blank" rel="noopener noreferrer">
          @davidtphung
        </a>
      </div>
    </>
  );
}
