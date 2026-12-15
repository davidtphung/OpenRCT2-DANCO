// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The in-game screen: the map canvas with mouse, touch and keyboard input, the
// top bar, build palette, inspector, advisor, toasts and tutorial. All changes
// to the game go through `game.exec(command)`.

import { AskAdvisor, isAutopilotOn } from './AskAdvisor';
import { TimelapseControls } from './TimelapseDialog';
import { Coach, COACH_DONE } from './Coach';
import { track } from '../platform/telemetry';
import { diagnose } from './diagnose';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  BAL,
  BState,
  BUILDINGS,
  COMMODITY,
  PARCEL_TYPES,
  bdef,
  buildCost,
  buildingAt,
  canBuild,
  clockLabel,
  dateLabel,
  derived,
  drillOdds,
  hasTech,
  interconnectQuote,
  ledgerExpenses,
  ledgerRevenue,
  minBid,
  parcelName,
  permitDaysFor,
  scenario as scenarioOf,
  siteHazards,
  TECH,
  type Building,
  type BuildingDef,
  type GameState,
  type Parcel,
  townLabel,
  townSize,
  ownedChips,
  ownGpuMW,
} from '../sim';
import { Renderer, type OverlayId } from '../render/renderer';
import { FUEL_COLOR, FUEL_LABEL } from '../render/iso';
import { buildingIcon } from '../render/sprites';
import { SPEED_LABEL, type Game, type Speed, type Tool } from '../game/controller';
import { TRACKS, trackLength, currentTrack, currentTrackIndex, isMusicOn, isMuted, musicVolume, nextTrack, playTrackAt, setMusic, setMusicVolume, setMuted, sfx } from '../game/audio';
import { money, mw, pct } from './fmt';
import { Meter, Term, useTick } from './widgets';
import { WINDOWS, type WinId, GameWindows } from './windows';

const CATS: { id: string; label: string; cats: string[]; icon: string }[] = [
  { id: 'infra', label: 'Grid', cats: ['infra'], icon: 'M4 20h16M7 20V8l5-4 5 4v12M10 12h4M10 16h4' },
  { id: 'power', label: 'Power', cats: ['power'], icon: 'M13 2 5 14h6l-1 8 8-12h-6z' },
  { id: 'storage', label: 'Storage', cats: ['storage'], icon: 'M6 7h12v13H6zM9 4h6v3H9zM9 11h6M9 15h6' },
  { id: 'datacenter', label: 'Compute', cats: ['datacenter'], icon: 'M4 5h16v5H4zM4 14h16v5H4zM7 7.5h2M7 16.5h2' },
  { id: 'industry', label: 'Industry', cats: ['mining', 'factory', 'quantum'], icon: 'M3 20V10l6 4V10l6 4V5h4v15z' },
  { id: 'community', label: 'Town', cats: ['community'], icon: 'M12 3a5 5 0 0 1 3 9v3H9v-3a5 5 0 0 1 3-9zM9 18h6M10 21h4' },
];

function Icon(props: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={props.d} />
    </svg>
  );
}

type Selection = { kind: 'building'; uid: number } | { kind: 'parcel'; id: number } | null;

/** Phones and short landscape screens get the compact layout. */
export function useSmallScreen(): boolean {
  const q = '(max-width: 720px), (max-height: 500px)';
  const [small, setSmall] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia(q);
    const on = () => setSmall(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return small;
}

export function GameScreen(props: { game: Game; onMenu: () => void; onReport: () => void; onSave: (kind: 'auto' | 'manual') => Promise<void>; userLabel: string; openWindow?: WinId }) {
  const [saving, setSaving] = useState(false);
  const { game } = props;
  useTick(game);
  const s = game.state;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rRef = useRef<Renderer | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [sel, setSel] = useState<Selection>(null);
  const [open, setOpen] = useState<WinId[]>(props.openWindow ? [props.openWindow] : []);
  const [learn, setLearn] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<OverlayId>('none');
  const [showList, setShowList] = useState(false);
  const plRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (showList) plRef.current?.querySelector('.cur')?.scrollIntoView({ block: 'center' });
  }, [showList]);
  useEffect(() => {
    // Re-render when the soundtrack moves on by itself, so the playlist shows the right track.
    const on = () => force((n) => n + 1);
    window.addEventListener('plt-track', on);
    return () => window.removeEventListener('plt-track', on);
  }, []);
  const [hint, setHint] = useState('');
  const [, force] = useState(0);
  const small = useSmallScreen();
  const [more, setMore] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  // On phones a window fills the screen, so show one at a time and fold the HUD away.
  const toggleWin = (id: WinId) => {
    track('window', { id });
    if (small) {
      setMore(false);
      setOpen((o) => (o.includes(id) ? [] : [id]));
    } else setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  };
  const openLearn = (id: string) => {
    setLearn(id);
    setOpen((o) => (o.includes('learn') ? o : [...o, 'learn']));
  };
  const firm = s.firms[0]!;
  const scen = scenarioOf(s.cfg.scenarioId);

  // ---- renderer lifecycle
  useEffect(() => {
    const canvas = canvasRef.current!;
    const r = new Renderer(canvas, () => game.state);
    rRef.current = r;
    game.renderer = r;
    const mine = game.state.parcels.find((p) => p.owner === 0);
    if (mine) r.centerOn(mine.x0 + 3, mine.y0 + 3);
    else r.centerOn(32, 32);
    r.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas);
    game.start();
    // Test and debugging hook: lets automated checks drive the game without pixel hunting.
    (window as unknown as { __plt?: unknown }).__plt = { game, renderer: r };
    return () => {
      ro.disconnect();
      game.stop();
      game.renderer = null;
    };
  }, [game]);
  useEffect(() => {
    if (rRef.current) rRef.current.overlay = overlay;
  }, [overlay]);
  useEffect(() => {
    if (rRef.current) rRef.current.selectedParcel = sel?.kind === 'parcel' ? sel.id : -1;
  }, [sel]);

  // ---- tool actions
  const tileAction = (x: number, y: number) => {
    const tool = game.tool;
    if (tool.kind === 'build') {
      const def = bdef(tool.type);
      const ax = x - Math.floor((def.w - 1) / 2);
      const ay = y - Math.floor((def.h - 1) / 2);
      const res = game.exec({ t: 'build', firm: 0, type: tool.type, x: ax, y: ay });
      if (res.ok && res.uid) setSel({ kind: 'building', uid: res.uid });
    } else if (tool.kind === 'road') {
      game.exec({ t: 'road', firm: 0, tiles: [y * s.map.w + x] });
    } else if (tool.kind === 'bulldoze') {
      game.exec({ t: 'demolish', firm: 0, x, y });
    } else {
      const b = buildingAt(s, x, y);
      if (b) setSel({ kind: 'building', uid: b.uid });
      else {
        const p = rRef.current?.parcelAt(x, y);
        setSel(p && p.owner !== -2 ? { kind: 'parcel', id: p.id } : null);
      }
      sfx('click');
    }
  };
  const updateGhost = (x: number, y: number) => {
    const r = rRef.current;
    if (!r) return;
    r.hover = { x, y };
    const tool = game.tool;
    if (tool.kind === 'build') {
      const def = bdef(tool.type);
      const ax = x - Math.floor((def.w - 1) / 2);
      const ay = y - Math.floor((def.h - 1) / 2);
      const res = canBuild(s, 0, tool.type, ax, ay);
      r.ghost = { type: tool.type, x: ax, y: ay, ok: res.ok };
      setHint(res.ok ? `${def.name}: ${money(res.cost ?? 0)}. Click to build.` : res.msg);
    } else {
      r.ghost = null;
      if (tool.kind === 'road') setHint(`Road: ${money(BAL.roadCost)} a tile. Drag to lay a line.`);
      else if (tool.kind === 'bulldoze') setHint('Bulldoze: click a building or private road.');
      else setHint('');
    }
  };

  // ---- pointer input
  const drag = useRef<{ x: number; y: number; moved: boolean; pan: boolean; tile: { x: number; y: number }; id: number } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const local = (e: PointerEvent | WheelEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const lineTiles = (a: { x: number; y: number }, b: { x: number; y: number }): number[] => {
    const out: number[] = [];
    const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    if (horiz) for (let x = a.x; x !== b.x + Math.sign(b.x - a.x || 1); x += Math.sign(b.x - a.x || 1)) out.push(a.y * s.map.w + x);
    else for (let y = a.y; y !== b.y + Math.sign(b.y - a.y || 1); y += Math.sign(b.y - a.y || 1)) out.push(y * s.map.w + a.x);
    return out.filter((i) => i >= 0 && i < s.map.tile.length);
  };
  const onDown = (e: PointerEvent) => {
    const r = rRef.current;
    if (!r) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    touches.current.set(e.pointerId, { x, y });
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      pinch.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      drag.current = null;
      return;
    }
    // Alert badges ("!", LOW, HOT): click to see the problem and fix it.
    const alert = e.button === 0 ? r.alertAt(x, y) : null;
    if (alert !== null) {
      setSel({ kind: 'building', uid: alert });
      game.setTool({ kind: 'inspect' });
      return;
    }
    const pan = e.button !== 0 || game.tool.kind !== 'road';
    drag.current = { x, y, moved: false, pan, tile: r.pick(x, y), id: e.pointerId };
    if (e.button === 2) game.setTool({ kind: 'inspect' });
  };
  const onMove = (e: PointerEvent) => {
    const r = rRef.current;
    if (!r) return;
    const [x, y] = local(e);
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x, y });
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinch.current > 0) r.zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, d / pinch.current);
      pinch.current = d;
      return;
    }
    const d = drag.current;
    const tile = r.pick(x, y);
    if (d && d.id === e.pointerId) {
      const dx = x - d.x;
      const dy = y - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 6) d.moved = true;
      if (d.moved) {
        if (d.pan) {
          r.cam.x -= dx / r.cam.zoom;
          r.cam.y -= dy / r.cam.zoom;
          d.x = x;
          d.y = y;
        } else r.roadPreview = lineTiles(d.tile, tile);
        return;
      }
    }
    updateGhost(tile.x, tile.y);
  };
  const onUp = (e: PointerEvent) => {
    const r = rRef.current;
    touches.current.delete(e.pointerId);
    pinch.current = 0;
    const d = drag.current;
    drag.current = null;
    if (!r || !d || d.id !== e.pointerId) return;
    if (d.moved) {
      if (!d.pan && r.roadPreview.length) {
        game.exec({ t: 'road', firm: 0, tiles: r.roadPreview });
        r.roadPreview = [];
      }
      return;
    }
    if (e.button === 0) tileAction(d.tile.x, d.tile.y);
  };

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const r = rRef.current;
      if (!r) return;
      const k = e.key.toLowerCase();
      const step = 70 / r.cam.zoom;
      const ctrl = e.ctrlKey || e.metaKey;
      const moveCursor = (dx: number, dy: number) => {
        const h = r.hover ?? { x: 32, y: 32 };
        const nx = Math.max(0, Math.min(s.map.w - 1, h.x + dx));
        const ny = Math.max(0, Math.min(s.map.h - 1, h.y + dy));
        updateGhost(nx, ny);
        r.centerOn(nx, ny);
        force((n) => n + 1);
      };
      let handled = true;
      if (ctrl && k === 'z') game.exec({ t: e.shiftKey ? 'redo' : 'undo', firm: 0 });
      else if (ctrl && k === 'y') game.exec({ t: 'redo', firm: 0 });
      else if (ctrl && k === 's') void props.onSave('manual');
      else if (ctrl) handled = false;
      else if (k === 'arrowleft' || k === 'a') r.cam.x -= step;
      else if (k === 'arrowright' || k === 'd') r.cam.x += step;
      else if (k === 'arrowup' || k === 'w') r.cam.y -= step;
      else if (k === 'arrowdown' || k === 's') r.cam.y += step;
      else if (k === '+' || k === '=') r.zoomAt(r.width / 2, r.height / 2, 1.2);
      else if (k === '-' || k === '_') r.zoomAt(r.width / 2, r.height / 2, 1 / 1.2);
      else if (k === ' ') game.togglePause();
      else if (k === '1' || k === '2' || k === '3') game.setSpeed(Number(k) as Speed);
      else if (k === '0') game.setSpeed(0);
      else if (k === 'escape') {
        if (game.tool.kind !== 'inspect') game.setTool({ kind: 'inspect' });
        else if (cat) setCat(null);
        else setSel(null);
      } else if (k === 'b') game.setTool({ kind: 'bulldoze' });
      else if (k === 'r') game.setTool({ kind: 'road' });
      else if (k === 'q') game.setTool({ kind: 'inspect' });
      else if (k === 'u') game.exec({ t: 'undo', firm: 0 });
      else if (k === 'i') moveCursor(0, -1);
      else if (k === 'k') moveCursor(0, 1);
      else if (k === 'j') moveCursor(-1, 0);
      else if (k === 'l') moveCursor(1, 0);
      else if (k === 'enter' && r.hover) tileAction(r.hover.x, r.hover.y);
      else if (k === 'g') toggleWin('land');
      else if (k === 'p') toggleWin('power');
      else if (k === 'f') toggleWin('finance');
      else if (k === 'm') toggleWin('market');
      else if (k === 'x') toggleWin('compute');
      else if (k === 't') toggleWin('trade');
      else if (k === 'e') toggleWin('research');
      else if (k === 'o') toggleWin('ops');
      else if (k === 'c') toggleWin('town');
      else if (k === 'v') toggleWin('goals');
      else if (k === '?' || k === 'h') toggleWin('learn');
      else handled = false;
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, cat, s]);

  // ---- guided first build ("Begin here")
  const coachOn = !!scen.tutorial && s.tutorialStep < COACH_DONE;
  useEffect(() => {
    if (scen.tutorial) track('tutorial', { step: s.tutorialStep });
  }, [s.tutorialStep]);

  const monthNet = ledgerRevenue(firm.ledger) - ledgerExpenses(firm.ledger);
  const fp = s.footprint.value;
  const net = firm.live.exportMW - firm.live.importMW;
  const roll = s.market.lastRoll;
  const rollKey = s.market.rolls.length;
  const selB = sel?.kind === 'building' ? s.buildings.find((b) => b.uid === sel.uid) : undefined;
  const selP = sel?.kind === 'parcel' ? s.parcels[sel.id] : undefined;
  const pendingOffers = s.offers.filter((o) => o.to === 0).length;
  const overall = s.cfg.baseline.provenance.overall?.badge ?? 'OFFLINE';

  return (
    <div class="game">
      <canvas
        ref={canvasRef}
        class="map"
        tabIndex={0}
        aria-label="Isometric map. Arrow keys or WASD pan, plus and minus zoom, I J K L move the build cursor, Enter builds."
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => {
          if (rRef.current && !drag.current) {
            rRef.current.ghost = null;
            rRef.current.hover = null;
          }
        }}
        onWheel={(e) => {
          e.preventDefault();
          const [x, y] = local(e);
          rRef.current?.zoomAt(x, y, e.deltaY < 0 ? 1.15 : 1 / 1.15);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div class={`topbar ${more ? 'more' : ''}`} role="toolbar" aria-label="Game status">
        <button class="chip" onClick={props.onMenu} aria-label="Save and return to the main menu" data-testid="hud-menu">
          <span class="k">Menu</span>
          <span class="v">☰</span>
        </button>
        <button
          class="chip save-chip"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            void props.onSave('manual').finally(() => setSaving(false));
          }}
          aria-label="Save game (Ctrl+S)"
          title="Save game (Ctrl+S)"
          data-testid="hud-save"
        >
          <span class="k">{saving ? 'Saving' : 'Save'}</span>
          <span class="v">💾</span>
        </button>
        {isAutopilotOn() && (
          <button class="chip pilot-chip" onClick={() => setAdvisorOpen(true)} title="Your Chief of Staff is playing the game. Open the panel to watch or switch it off." data-testid="pilot-badge">
            <span class="k">Chief of Staff</span>
            <span class="v">AUTOPILOT</span>
          </button>
        )}
        <button class="chip show-sm" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-label={more ? 'Hide stats and windows' : 'Show stats and windows'} data-testid="hud-more">
          <span class="k">{more ? 'Less' : 'More'}</span>
          <span class="v">{more ? '▴' : '▾'}</span>
        </button>
        <div class="chip speed" role="group" aria-label="Game speed">
          <div style={{ marginRight: '6px' }}>
            <div class="k">{clockLabel(s.tick)} · {SPEED_LABEL[game.speed]} · {s.cfg.level === 'simple' ? 'Simple' : 'Pro'}</div>
            <div class="v" data-testid="hud-date">
              {dateLabel(s.tick)}
            </div>
          </div>
          {([0, 1, 2, 3] as Speed[]).map((sp) => (
            <button key={sp} class={`btn ${game.speed === sp ? 'on' : ''}`} aria-pressed={game.speed === sp} aria-label={SPEED_LABEL[sp]} title={`${SPEED_LABEL[sp]} (${sp === 0 ? 'Space' : sp})`} onClick={() => game.setSpeed(sp)} data-testid={`speed-${sp}`}>
              {sp === 0 ? '❚❚' : '▶'.repeat(sp)}
            </button>
          ))}
        </div>
        <button class="chip" onClick={() => toggleWin('finance')} title="Finance (F)">
          <span class="k">Cash · this month</span>
          <span class="v" data-testid="hud-cash">
            {money(firm.cash)} <span class={monthNet >= 0 ? 'pos' : 'neg'}>{monthNet >= 0 ? '+' : ''}{money(monthNet)}</span>
          </span>
        </button>
        <button class="chip" onClick={() => toggleWin('power')} title="Power (P)">
          <span class="k">
            Price · set by <i class="swatch" style={{ background: FUEL_COLOR[s.grid.marginalFuel], marginLeft: '3px' }} />
            {FUEL_LABEL[s.grid.marginalFuel]}
          </span>
          <span class="v" data-testid="hud-price">
            ${s.grid.price.toFixed(0)}/MWh · {net >= 0 ? `+${net.toFixed(0)}` : net.toFixed(0)} MW
          </span>
        </button>
        <button class="chip sec" onClick={() => toggleWin('town')} title="Global Footprint: shared by every firm (C)">
          <span class="k">Global Footprint {fp >= BAL.footprint.critical ? '· CRITICAL' : fp >= BAL.footprint.elevated ? '· ELEVATED' : ''}</span>
          <span class="v row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
            {fp.toFixed(0)}
            <Meter value={fp} color={fp >= BAL.footprint.critical ? '#D55E00' : fp >= BAL.footprint.elevated ? '#E69F00' : '#3fbf7f'} marks={[BAL.footprint.elevated, BAL.footprint.critical]} label="Global Footprint" width={84} />
          </span>
        </button>
        <button class="chip sec" onClick={() => toggleWin('town')} title="Public opinion of your firm">
          <span class="k">Opinion</span>
          <span class="v">{firm.opinion.toFixed(0)}</span>
        </button>
        <button class="chip sec" onClick={() => toggleWin('goals')} title="Victory points (V)">
          <span class="k">Victory pts</span>
          <span class="v" data-testid="hud-vp">
            {firm.vp.total}
            {scen.vpTarget < 99 ? ` / ${scen.vpTarget}` : ''}
          </span>
        </button>
        <button class="chip sec" onClick={() => toggleWin('market')} title="Daily market roll: parcels with the matching token pay out. A 7 draws an event.">
          <span class="k">Market roll</span>
          <span class="v">
            {roll[0] ? (
              <span class="dice" key={rollKey}>
                <span class="die roll">{roll[0]}</span>
                <span class="die roll">{roll[1]}</span>
                <span style={{ marginLeft: '4px' }}>= {roll[0] + roll[1]}</span>
              </span>
            ) : (
              'at 06:00'
            )}
          </span>
        </button>
        <button class="chip sec" onClick={() => toggleWin('power')} title="Where this game's starting prices came from">
          <span class="k">Market data</span>
          <span class="v">
            <span class={`tag ${overall}`} data-testid="market-badge">{s.cfg.baseline.mode === 'fixed' ? 'FIXED SCENARIO' : overall === 'OFFLINE' ? 'OFFLINE (simulated)' : overall}</span>
            {s.cfg.baseline.mode === 'real' && s.cfg.baseline.liveWholesale !== undefined && (
              <span class="live-now" title={`${s.cfg.baseline.provenance.wholesale?.source ?? ''}, as of ${s.cfg.baseline.provenance.wholesale?.asOf ?? ''}`}>
                {' '}${s.cfg.baseline.liveWholesale.toFixed(0)} real · {Math.max(0, Math.round((Date.now() - Date.parse(s.cfg.baseline.fetchedAt)) / 60000))}m ago
              </span>
            )}
          </span>
        </button>
        <div class="chip sec winrow" style={{ flexDirection: 'row', gap: '4px', alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%' }} role="group" aria-label="Windows">
          {WINDOWS.map((w) => (
            <button key={w.id} class={`btn small ${open.includes(w.id) ? 'on' : ''}`} onClick={() => toggleWin(w.id)} title={`${w.title} (${w.key})`} data-testid={`win-${w.id}`}>
              {w.short}
              {w.id === 'trade' && pendingOffers > 0 ? ` (${pendingOffers})` : ''}
            </button>
          ))}
          <select aria-label="Map overlay" value={overlay} onChange={(e) => setOverlay((e.target as HTMLSelectElement).value as OverlayId)} style={{ padding: '0.2em 0.4em' }}>
            <option value="none">Overlay: none</option>
            <option value="power">Grid capacity</option>
            <option value="heat">Heat flow</option>
            <option value="pollution">Pollution</option>
            <option value="landValue">Land value</option>
            <option value="water">Water rights</option>
            <option value="solar">Solar quality</option>
            <option value="wind">Wind quality</option>
          </select>
          <TimelapseControls
            canvas={canvasRef}
            tick={s.tick}
            date={dateLabel(s.tick)}
            caption={`${s.firms[0]!.name} · ${money(firm.cash)} · ${firm.live.loadMW.toFixed(0)} MW load · ${townLabel(townSize(s))}`}
            title={s.firms[0]!.name}
            stats={{
              cash: firm.cash,
              price: s.grid.price,
              fuel: FUEL_LABEL[s.grid.marginalFuel] ?? s.grid.marginalFuel,
              loadMW: firm.live.loadMW,
              genMW: firm.live.genMW,
              town: townLabel(townSize(s)),
              townPct: Math.round(townSize(s) * 100),
              vp: firm.vp.total,
              vpTarget: scen.vpTarget,
              opinion: firm.opinion,
              footprint: s.footprint.value,
              gas: s.market.prices['gas'] ?? 0,
              gpu: s.market.prices['gpu'] ?? 0,
              data: s.cfg.baseline.mode === 'fixed' ? 'FIXED' : (s.cfg.baseline.provenance.overall?.badge ?? 'OFFLINE'),
              ...economyStats(s),
            }}
          />
          <button
            class={`btn small ${isMuted() ? 'muted-on' : ''}`}
            aria-pressed={isMuted()}
            onClick={() => { setMuted(!isMuted()); force((n) => n + 1); }}
            aria-label={isMuted() ? 'Unmute all sound' : 'Mute all sound (music and effects)'}
            title={isMuted() ? 'Sound is off. Click to turn music and effects back on' : 'Mute music and effects'}
            data-testid="mute"
          >
            {isMuted() ? '🔇' : '🔊'}
          </button>
          <button
            class={`btn small ${isMusicOn() ? 'on' : ''}`}
            aria-pressed={isMusicOn()}
            onClick={() => {
              const on = !isMusicOn();
              if (on && isMuted()) setMuted(false);
              setMusic(on);
              localStorage.setItem('plt.music', isMusicOn() ? '1' : '0');
              force((n) => n + 1);
            }}
            aria-label={isMusicOn() ? 'Turn music off' : 'Turn music on'}
            data-testid="music"
            title={isMusicOn() ? `Now playing: ${currentTrack()}` : 'Music'}
          >
            ♪
          </button>
          {isMusicOn() && (
            <button class="btn small" aria-label="Next track" title={`Now playing: ${currentTrack()}. Next track`} onClick={() => { nextTrack(); force((n) => n + 1); }}>
              ⏭
            </button>
          )}
          <span style={{ position: 'relative' }}>
            <button class={`btn small ${showList ? 'on' : ''}`} aria-expanded={showList} aria-label="Playlist" title="Playlist" data-testid="playlist-btn" onClick={() => setShowList((v) => !v)}>
              ☰♪
            </button>
            {showList && (
              <div class="panel playlist" role="listbox" aria-label="Soundtrack" data-testid="playlist">
                <h3>
                  Soundtrack <span class="pl-count">{TRACKS.length} tracks</span>
                </h3>
                <label class="row music-vol">
                  <span class="dim">Music volume</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(musicVolume() * 100)}
                    aria-label="Music volume"
                    data-testid="music-volume"
                    onInput={(e) => {
                      if (isMuted()) setMuted(false);
                      setMusicVolume(Number((e.target as HTMLInputElement).value) / 100);
                      force((n) => n + 1);
                    }}
                  />
                  <span class="num">{Math.round(musicVolume() * 100)}%</span>
                </label>
                <ol ref={plRef}>
                  {TRACKS.map((t, i) => {
                    const cur = isMusicOn() && i === currentTrackIndex();
                    return (
                      <li key={t.file}>
                        <button class={`track ${cur ? 'cur' : ''}`} role="option" aria-selected={cur} onClick={() => { playTrackAt(i); force((n) => n + 1); }}>
                          <span class="ix">{cur ? '▶' : i + 1}</span> <span class="grow">{t.title}</span> <span class="len num">{trackLength(t.len)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <p class="dim">Original music for Powered Land Tycoon. Music starts with the game; ♪ turns it off.</p>
              </div>
            )}
          </span>
        </div>
      </div>

      <nav class="toolbar" aria-label="Tools">
        <ToolBtn label="Inspect" on={game.tool.kind === 'inspect' && !cat} d="M4 4l7 16 2-7 7-2z" onClick={() => { game.setTool({ kind: 'inspect' }); setCat(null); }} />
        {CATS.map((c) => (
          <ToolBtn key={c.id} label={c.label} on={cat === c.id} d={c.icon} onClick={() => setCat(cat === c.id ? null : c.id)} testid={`cat-${c.id}`} />
        ))}
        <ToolBtn label="Road" on={game.tool.kind === 'road'} d="M7 21 10 3M17 21 14 3M12 6v3M12 12v3M12 18v2" onClick={() => { setCat(null); game.setTool({ kind: 'road' }); }} />
        <ToolBtn label="Bulldoze" on={game.tool.kind === 'bulldoze'} d="M3 17h12l3-6h3v9H3zM6 17v-5h6v5M5 21h14" onClick={() => { setCat(null); game.setTool({ kind: 'bulldoze' }); }} />
        <ToolBtn label="Undo" on={false} d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" onClick={() => game.exec({ t: 'undo', firm: 0 })} />
        <ToolBtn label="Redo" on={false} d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" onClick={() => game.exec({ t: 'redo', firm: 0 })} />
      </nav>

      {cat && <Palette state={s} cat={cat} tool={game.tool} hint={hint} onPick={(type) => game.setTool({ kind: 'build', type })} onLearn={openLearn} />}

      <aside class="side" aria-label="Details">
        {selB ? (
          <BuildingPanel state={s} b={selB} game={game} onLearn={openLearn} onClose={() => setSel(null)} onCompute={() => !open.includes('compute') && toggleWin('compute')} />
        ) : selP ? (
          <ParcelPanel state={s} p={selP} game={game} onLearn={openLearn} onClose={() => setSel(null)} />
        ) : small && !advisorOpen ? (
          <button class="chip advisor-pill" onClick={() => setAdvisorOpen(true)} data-testid="advisor-pill">
            <span class="k">Advisor</span>
            <span class="v">💡 Tap for advice</span>
          </button>
        ) : (
          <div class="advisor-wrap">
            {small && (
              <button class="btn small advisor-close" onClick={() => setAdvisorOpen(false)} aria-label="Hide advisor">
                ✕
              </button>
            )}
            <Advisor state={s} game={game} onOpen={(id) => { toggleWin(id); if (small) setAdvisorOpen(false); }} />
          </div>
        )}
        {hint && !cat && game.tool.kind !== 'inspect' && <div class="panel">{hint}</div>}
      </aside>

      {coachOn && (
        <Coach
          game={game}
          state={s}
          openWins={open}
          openWin={(id) => {
            if (!open.includes(id as WinId)) toggleWin(id as WinId);
          }}
          centerOn={(x, y) => rRef.current?.centerOn(x, y)}
          onFinish={props.onMenu}
        />
      )}

      <div class="toasts" role="log" aria-live="polite">
        {game.toasts.map((t) => (
          <div key={t.id} class={`toast ${t.kind}`}>
            <span class="ico" aria-hidden="true">
              {t.kind === 'good' ? '✔' : t.kind === 'bad' ? '✖' : t.kind === 'event' ? '⚡' : t.kind === 'warn' ? '!' : t.kind === 'trade' ? '⇄' : t.kind === 'roll' ? '⚄' : 'i'}
            </span>
            <span class="grow">
              {t.text}{' '}
              {t.learn && (
                <button class="btn small" onClick={() => openLearn(t.learn!)}>
                  Learn why
                </button>
              )}{' '}
              {t.x !== undefined && (
                <button class="btn small" onClick={() => rRef.current?.centerOn(t.x!, t.y!)}>
                  Show
                </button>
              )}
            </span>
          </div>
        ))}
      </div>

      <GameWindows game={game} open={open} onClose={(id) => setOpen((o) => o.filter((x) => x !== id))} learn={learn} onLearn={openLearn} onSelectParcel={(id) => { setSel({ kind: 'parcel', id }); const p = s.parcels[id]; if (p) rRef.current?.centerOn(p.x0 + 3, p.y0 + 3); }} onSave={props.onSave} onReport={props.onReport} userLabel={props.userLabel} />

      {s.outcome.status !== 'playing' && !s.flags.freePlay && (
        <div class="modal-back" role="alertdialog" aria-label="Game over">
          <div class="card">
            <h2>{s.outcome.status === 'won' ? 'Victory!' : s.outcome.status === 'catastrophe' ? 'Catastrophe' : s.outcome.status === 'timeup' ? 'Time is up' : 'Defeat'}</h2>
            <p style={{ marginTop: '8px' }}>{s.outcome.reason}</p>
            <button class="btn primary" onClick={props.onReport} data-testid="open-report">
              See the report
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolBtn(props: { label: string; on: boolean; d: string; onClick: () => void; testid?: string }) {
  return (
    <button class={`toolbtn ${props.on ? 'on' : ''}`} aria-pressed={props.on} onClick={props.onClick} data-testid={props.testid}>
      <Icon d={props.d} />
      {props.label}
    </button>
  );
}

// ---------------------------------------------------------------- build palette

function tradeoffs(def: BuildingDef): string[] {
  const out: string[] = [];
  const g = def.gen;
  if (g) {
    out.push(`${g.mw} MW ${g.dispatchable ? 'dispatchable' : g.fuel === 'solar' || g.fuel === 'wind' ? 'variable' : 'baseload'}`);
    if (g.ef > 0) out.push(`${g.ef.toFixed(2)} tCO2/MWh`);
    else out.push('no stack emissions');
    if (g.fuelPerMWh > 0) out.push(`burns ${g.fuel === 'nuclear' ? 'uranium' : g.fuel}`);
    if (g.waterPerMWh > 0.001) out.push('thirsty');
  }
  if (def.storage) out.push(`${def.storage.mw} MW for ${Math.round(def.storage.mwh / def.storage.mw)} h, ${Math.round(def.storage.efficiency * 100)}% round trip`);
  if (def.hall) out.push(`${def.hall.itMW} MW of compute`);
  if (def.cooling) out.push(`cools ${def.cooling.mwt} MW of heat${def.cooling.waterPerMWh > 0 ? ', uses water' : ', no water'}`);
  if (def.substationMW) out.push(`connects up to ${def.substationMW} MW`);
  if (def.mw && !def.hall) out.push(`draws ${def.mw} MW`);
  if (def.capture) out.push(`removes ${def.capture} t CO2/day`);
  else if (def.desal) out.push(`makes ${def.desal} acre-ft/day of fresh water`);
  else if (def.process) {
    const outs = Object.keys(def.process.outputs).map((k) => (k === '@yield' ? "the parcel's resource" : (COMMODITY[k]?.name ?? k)));
    if (outs.length) out.push(`makes ${outs.join(', ')}`);
  }
  if (def.service) out.push(`+${def.opinion} opinion, town grows faster`);
  if (def.quantum) out.push(`earns ${money(def.quantum.revenueDay)}/day, fragile`);
  out.push(`${def.w}×${def.h} tiles`);
  return out;
}

function Palette(props: { state: GameState; cat: string; tool: Tool; hint: string; onPick: (type: string) => void; onLearn: (id: string) => void }) {
  const s = props.state;
  const firm = s.firms[0]!;
  const group = CATS.find((c) => c.id === props.cat)!;
  const scen = scenarioOf(s.cfg.scenarioId);
  const items = BUILDINGS.filter((b) => group.cats.includes(b.cat) && !scen.banned?.includes(b.id));
  return (
    <div class="palette" role="listbox" aria-label={`${group.label} buildings`}>
      <h3>{group.label}</h3>
      {items.map((def) => {
        const locked = !hasTech(s, firm, def.requires?.tech);
        const cost = buildCost(s, firm, def);
        const permit = permitDaysFor(s, firm, def);
        const on = props.tool.kind === 'build' && props.tool.type === def.id;
        const techName = def.requires?.tech ? (TECH[def.requires.tech]?.name ?? def.requires.tech) : '';
        return (
          <button key={def.id} class={`bcard ${on ? 'on' : ''} ${locked ? 'locked' : ''}`} role="option" aria-selected={on} disabled={locked} onClick={() => props.onPick(def.id)} data-build={def.id}>
            <img src={buildingIcon(def.id, def.w, def.h, firm.color)} alt="" />
            <span>
              <b>{def.name}</b>
              <span class="stats">
                <span class="num">{money(cost.total)}</span> · {permit > 0 ? `${permit} d permit + ` : ''}
                {def.buildDays} d build
                <br />
                {tradeoffs(def).join(' · ')}
                {locked && (
                  <>
                    <br />
                    <b>Needs research: {techName}</b>
                  </>
                )}
              </span>
            </span>
          </button>
        );
      })}
      {props.tool.kind === 'build' && (
        <div class="note" role="status" data-testid="build-hint">
          <b>{bdef(props.tool.type).name}.</b> {bdef(props.tool.type).blurb}
          {props.hint && <div style={{ marginTop: '4px' }}>{props.hint}</div>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- inspector panels

const STATE_LABEL: Record<number, string> = { [BState.Permit]: 'Permitting', [BState.Build]: 'Under construction', [BState.On]: 'Operating', [BState.Off]: 'Switched off', [BState.Broken]: 'Damaged, under repair' };

function ProblemBox(props: { state: GameState; b: Building; game: Game }) {
  const [msg, setMsg] = useState('');
  const dx = diagnose(props.state, props.b);
  if (!dx) return msg ? <div class="note">{msg}</div> : null;
  return (
    <div class="note warn problem" data-testid="problem">
      <b>⚠ {dx.title}</b>
      <div style={{ margin: '3px 0 6px' }}>{dx.detail}</div>
      <div class="col" style={{ gap: '4px' }}>
        {dx.fixes.map((f) => (
          <button key={f.label} class="btn small primary" data-testid={f.testid} onClick={() => setMsg(f.run(props.game))}>
            {f.label}
          </button>
        ))}
      </div>
      {msg && <div class="dim" style={{ marginTop: '4px' }}>{msg}</div>}
    </div>
  );
}

function BuildingPanel(props: { state: GameState; b: Building; game: Game; onLearn: (id: string) => void; onClose: () => void; onCompute?: () => void }) {
  const { state: s, b, game } = props;
  const def = bdef(b.type);
  const owner = s.firms[b.firm]!;
  const mine = b.firm === 0;
  const p = s.parcels[b.parcel];
  const learnId = def.gen ? (def.id === 'smr' ? 'smr' : def.id === 'gascc' || def.id === 'gaspeaker' ? 'gas' : def.gen.fuel) : def.storage ? (def.id === 'battery' ? 'batteries' : 'pumped-hydro') : def.hall ? 'data-center' : def.cooling ? 'pue' : def.quantum ? 'quantum-lab' : def.cat === 'mining' ? 'mining' : def.cat === 'factory' ? 'factory' : def.id === 'substation' ? 'substation' : def.id === 'drycask' ? 'nuclear-waste' : '';
  return (
    <div class="panel" data-testid="building-panel">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h3>{def.name}</h3>
        <button class="btn small" aria-label="Close" onClick={props.onClose}>
          ✕
        </button>
      </div>
      <div class="dim">
        <i class="swatch" style={{ background: owner.color }} />
        {owner.name} · parcel {p ? parcelName(p) : '?'}
      </div>
      <ProblemBox state={s} b={b} game={game} />
      <p style={{ margin: '6px 0' }}>{def.blurb}</p>
      <dl class="kv">
        <dt>Status</dt>
        <dd>
          {STATE_LABEL[b.state]}
          {b.state === BState.Permit || b.state === BState.Build || b.state === BState.Broken ? ` (${Math.ceil(b.days)} days left)` : ''}
        </dd>
        {b.state === BState.Build && (b.trucks ?? 0) > 0 && (
          <>
            <dt>Deliveries</dt>
            <dd>{b.trucks} truck(s) still on the road</dd>
          </>
        )}
        {b.state === BState.On && def.gen && (
          <>
            <dt>Output now</dt>
            <dd>
              {mw(def.gen.mw * Math.abs(b.eff))} of {def.gen.mw} MW
            </dd>
          </>
        )}
        {b.state === BState.On && def.storage && (
          <>
            <dt>Charge</dt>
            <dd>
              {(b.soc ?? 0).toFixed(0)} MWh · {b.eff > 0.01 ? 'discharging' : b.eff < -0.01 ? 'charging' : 'idle'}
            </dd>
          </>
        )}
        {b.state === BState.On && (def.hall || def.process || def.quantum || def.cooling) && (
          <>
            <dt>Running at</dt>
            <dd>{pct(Math.abs(b.eff))}</dd>
          </>
        )}
        {b.why && (
          <>
            <dt>Held back by</dt>
            <dd>{b.why}</dd>
          </>
        )}
        {def.quantum && (
          <>
            <dt>Site quality</dt>
            <dd>{pct(b.quality ?? 1)}</dd>
          </>
        )}
        <dt>Upkeep</dt>
        <dd>
          {money(def.opexDay)}/day · {def.workers} staff
        </dd>
        <dt>Invested</dt>
        <dd>{money(b.paid)}</dd>
      </dl>
      <div class="row" style={{ marginTop: '8px' }}>
        {mine && (b.state === BState.On || b.state === BState.Off) && (
          <button class="btn small" onClick={() => game.exec({ t: 'toggle', firm: 0, uid: b.uid })}>
            {b.state === BState.On ? 'Switch off' : 'Switch on'}
          </button>
        )}
        {mine && (
          <button
            class="btn small danger"
            onClick={() => {
              game.exec({ t: 'demolish', firm: 0, x: b.x, y: b.y });
              props.onClose();
            }}
          >
            Demolish
          </button>
        )}
        {mine && def.hall?.class === 'gpu' && (
          <button class="btn small primary" onClick={props.onCompute} data-testid="hall-buy-chips" title="Buy H100s, B300s and more for this hall, and rent them out by the hour">
            Buy chips
          </button>
        )}
        {learnId && (
          <button class="btn small" onClick={() => props.onLearn(learnId)}>
            Learn
          </button>
        )}
      </div>
    </div>
  );
}

function ParcelPanel(props: { state: GameState; p: Parcel; game: Game; onLearn: (id: string) => void; onClose: () => void }) {
  const { state: s, p, game } = props;
  const firm = s.firms[0]!;
  const type = PARCEL_TYPES[p.type];
  const owner = p.owner >= 0 ? s.firms[p.owner] : undefined;
  const min = minBid(p);
  const [bid, setBid] = useState(min);
  useEffect(() => setBid(min), [p.id, min]);
  const c = p.yield ? COMMODITY[p.yield] : undefined;
  const geo = bdef('geothermal');
  const q = interconnectQuote(s, firm, 100);
  const first = !s.parcels.some((x) => x.owner === 0);
  return (
    <div class="panel" data-testid="parcel-panel">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h3>
          Parcel {parcelName(p)}: {type?.name}
        </h3>
        <button class="btn small" aria-label="Close" onClick={props.onClose}>
          ✕
        </button>
      </div>
      <p class="muted" style={{ margin: '4px 0' }}>
        {type?.blurb}
      </p>
      <dl class="kv">
        <dt>Owner</dt>
        <dd>
          {owner ? (
            <>
              <i class="swatch" style={{ background: owner.color }} />
              {owner.name}
            </>
          ) : (
            'For sale'
          )}
        </dd>
        <dt>
          <Term id="powered-land" onLearn={props.onLearn}>
            Grid allotment
          </Term>
        </dt>
        <dd>
          {p.gridMW} MW{p.queueMW > 0 ? ` (+${p.queueMW} MW in the queue)` : ''}
        </dd>
        <dt>Water rights</dt>
        <dd>{p.waterAF} acre-ft/day</dd>
        <dt>Solar / wind quality</dt>
        <dd>
          {Math.round(p.solar * 100)} / {Math.round(p.wind * 100)}
        </dd>
        <dt>
          <Term id="heat-flow" onLearn={props.onLearn}>
            Heat flow
          </Term>
        </dt>
        <dd>
          {p.heat.toFixed(2)}
          {p.heat >= (geo.requires?.heatWithEgs ?? 0.25) ? ` · drilling odds ${pct(drillOdds(s, firm, p, geo))}` : ' · too cool for geothermal'}
        </dd>
        <dt>
          <Term id="market-roll" onLearn={props.onLearn}>
            Market roll
          </Term>
        </dt>
        <dd>{p.token ? `on a ${p.token}: ${p.yieldQty} ${c?.tradeUnit ?? ''} of ${c?.name ?? p.yield}` : 'no yield'}</dd>
        {siteHazards(p.type).length > 0 && (
          <>
            <dt>Site hazards</dt>
            <dd>{siteHazards(p.type).join(', ')}</dd>
          </>
        )}
        {p.river && (
          <>
            <dt>River</dt>
            <dd>Hydro and pumped storage possible</dd>
          </>
        )}
      </dl>
      {p.listing && owner && p.owner !== 0 && (
        <div class="col" style={{ marginTop: '8px' }} data-testid="listing">
          <div class="note">
            <b>{owner.name}</b> is selling this parcel for <b>{money(p.listing.price)}</b>
            {s.buildings.some((b) => b.parcel === p.id) ? ' as a shovel-ready site: the substation comes with it' : ''}
            {p.queueMW > 0 ? `, plus a +${p.queueMW} MW grid upgrade already in the queue` : ''}. Unsold land sits at about {money(p.price)}.
          </div>
          <button class="btn primary" onClick={() => game.exec({ t: 'buyListing', firm: 0, parcel: p.id })} data-testid="buy-listing">
            Buy from {owner.short} for {money(p.listing.price)}
          </button>
        </div>
      )}
      {p.owner === -1 && (
        <div class="col" style={{ marginTop: '8px' }}>
          {p.auction && (
            <div class="note warn">
              Auction open: high bid {money(p.auction.highBid)} by {s.firms[p.auction.highFirm]?.name}. Closes in {Math.max(0, p.auction.endsDay - Math.floor(s.tick / 24))} day(s).
            </div>
          )}
          <div class="row">
            <input type="number" aria-label="Your bid in dollars" value={bid} step={50000} min={min} onInput={(e) => setBid(Number((e.target as HTMLInputElement).value))} style={{ width: '130px' }} />
            <button class="btn primary" onClick={() => game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: bid })} data-testid="bid">
              {first ? 'Buy' : 'Bid'} {money(bid)}
            </button>
          </div>
          <div class="dim">{first ? 'Your first parcel is uncontested. After that, rivals may outbid you during a three-day auction.' : `Minimum ${money(min)}. Rivals may outbid you before the auction closes.`}</div>
        </div>
      )}
      {p.owner === 0 && (
        <div class="row" style={{ marginTop: '8px' }}>
          <button class="btn small" disabled={p.queueMW > 0} onClick={() => game.exec({ t: 'interconnect', firm: 0, parcel: p.id, mw: 100 })} title="Join the interconnection queue for more grid capacity">
            +100 MW grid ({money(q.cost)}, {q.days} d)
          </button>
          <button class="btn small" onClick={() => game.exec({ t: 'sellParcel', firm: 0, parcel: p.id })}>
            Sell
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- advisor

/** Rule-based advice: each tip states what is happening and why. */
export function adviceFor(s: GameState): { who: string; text: string; win?: WinId }[] {
  const firm = s.firms[0]!;
  const d = derived(s)[0]!;
  const out: { who: string; text: string; win?: WinId }[] = [];
  const g = s.grid;
  if (d.parcels.length === 0) out.push({ who: 'Land agent', text: 'You own no land yet. Open the Land office, pick a parcel with a good grid allotment and buy it: your first parcel is uncontested.', win: 'land' });
  else if (d.gridCap === 0) out.push({ who: 'Grid engineer', text: 'Your parcel is not connected. Build a Substation (Grid tools) so it can draw and sell power.' });
  else if (d.halls.length === 0 && d.procs.length === 0 && d.all.every((b) => !bdef(b.type).hall)) out.push({ who: 'CFO', text: 'Nothing is earning yet. A data hall (Compute tools) plus a cooling plant gives you steady lease income.' });
  if (firm.live.coolShort > 0.02) out.push({ who: 'Operations', text: `Your halls make more heat than your cooling plants can remove (${pct(firm.live.coolShort)} short), so servers are throttling and tenants notice. Add cooling.`, win: 'ops' });
  if (firm.dcTripped) out.push({ who: 'Operations', text: 'Your halls tripped on over-temperature after the cooling plants lost power. Batteries or on-site generation would have carried the critical load through.', win: 'ops' });
  if (firm.live.shedMW > 0.5) out.push({ who: 'Grid engineer', text: `You are shedding ${firm.live.shedMW.toFixed(0)} MW. ${firm.live.importMW >= firm.live.gridCapMW - 1 ? 'Your interconnection is at its limit: request more grid capacity on a parcel, or generate on site.' : 'The regional grid is short and industry is curtailed first: own generation or storage protects you.'}`, win: 'power' });
  if (g.reserve < 0.06 && g.demandMW > 0) out.push({ who: 'Grid engineer', text: `The region's reserve margin is only ${pct(Math.max(0, g.reserve))}. Prices spike when supply is this tight; dispatchable plants and storage earn the most in these hours.`, win: 'power' });
  if (firm.live.curtailedMW > 5) out.push({ who: 'Grid engineer', text: `${firm.live.curtailedMW.toFixed(0)} MW of your generation is being wasted because it exceeds your load plus your interconnection limit. Add storage, load, or grid capacity.`, win: 'power' });
  if (s.footprint.value >= BAL.footprint.elevated) out.push({ who: 'Community liaison', text: `The Global Footprint is ${s.footprint.value.toFixed(0)}. It hurts every firm: smog alerts, a higher carbon price and, if it stays critical, catastrophe. Propose a footprint pact and replace fossil output.`, win: 'trade' });
  if (firm.opinion < 35) out.push({ who: 'Community liaison', text: `Public opinion of your firm is ${firm.opinion.toFixed(0)}. Permits slow down as it falls and freeze below 15. See what is driving it.`, win: 'town' });
  if (firm.cash < 5e6 && d.all.length > 0) out.push({ who: 'CFO', text: 'Cash is nearly gone. Borrow against your assets in Finance, or sell stockpiled commodities in the Market.', win: 'finance' });
  if (!firm.researching && firm.techs.length < 24 && d.all.length > 2) out.push({ who: 'Chief scientist', text: 'No research is under way. Research unlocks denser halls, better plants and victory points.', win: 'research' });
  if (firm.waste > d.wasteCap * 0.85 && d.wasteCap > 0) out.push({ who: 'Safety officer', text: 'Used-fuel storage is almost full. Build a dry cask pad or your reactor must stop.' });
  if (s.offers.some((o) => o.to === 0)) out.push({ who: 'Trade desk', text: 'A rival has sent you an offer. It expires in a few days.', win: 'trade' });
  if (out.length === 0) out.push({ who: 'Advisor', text: 'All quiet. Watch the dispatch chart for the evening peak, or plan your next expansion.', win: 'power' });
  return out.slice(0, 3);
}

function Advisor(props: { state: GameState; game: Game; onOpen: (id: WinId) => void }) {
  const tips = useMemo(() => adviceFor(props.state), [Math.floor(props.state.tick / 6)]);
  return (
    <div class="panel" aria-label="Chief of Staff">
      <h3>Chief of Staff</h3>
      {tips.map((t) => (
        <p key={t.text} style={{ margin: '6px 0' }}>
          <b>{t.who}:</b> {t.text}{' '}
          {t.win && (
            <button class="btn small" onClick={() => props.onOpen(t.win!)}>
              Open
            </button>
          )}
        </p>
      ))}
      <AskAdvisor state={props.state} game={props.game} onOpen={(id) => props.onOpen(id as WinId)} />
    </div>
  );
}


/** Compute, chips, factory output, local GDP and jobs for the timelapse status strip. */
function economyStats(s: GameState): { computeMW: number; chips: string; goods: string; gdp: number; jobs: number } {
  const all = derived(s);
  const d = all[0]!;
  const gpuMW = d.halls.filter((b) => bdef(b.type).hall!.class === 'gpu').reduce((a, b) => a + bdef(b.type).hall!.itMW, 0);
  const otherMW = d.hallCap.air + d.hallCap.liquid;
  const computeMW = gpuMW + otherMW;
  // Your own chips are counted exactly; tenants' space is estimated at about 1.4 kW of IT per
  // accelerator (chip, host and network) and 0.6 kW per CPU server.
  const owned = ownedChips(s.firms[0]!);
  const gpus = owned + Math.round((Math.max(0, gpuMW - ownGpuMW(s.firms[0]!)) * 1000) / 1.4);
  const servers = Math.round((otherMW * 1000) / 0.6);
  const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`);
  const chips = gpus > 0 ? `≈ ${k(gpus)} GPUs${servers ? ` + ${k(servers)} servers` : ''}` : servers > 0 ? `≈ ${k(servers)} servers` : 'none yet';
  const perDay = new Map<string, number>();
  for (const b of d.procs) {
    const def = bdef(b.type);
    for (const [sym, q] of Object.entries(def.process!.outputs)) {
      const name = sym === '@yield' ? (s.parcels[b.parcel]?.yield ?? 'ore') : sym;
      perDay.set(name, (perDay.get(name) ?? 0) + q * Math.max(0, b.eff) * (sym === '@yield' ? 3 * (s.parcels[b.parcel]?.yieldQty ?? 0) : 1));
    }
  }
  const goods = [...perDay].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, q]) => `${q >= 100 ? Math.round(q).toLocaleString('en-US') : q.toFixed(1)} ${COMMODITY[n]?.tradeUnit ?? ''} ${COMMODITY[n]?.name ?? n}/day`.replace('  ', ' ')).join(', ') || 'none yet';
  // Local economy (estimate): every firm's revenue over the last month, annualized, plus the town's own
  // economy, which scales with its size.
  const firmsYear = s.firms.reduce((a, f) => a + (f.history[f.history.length - 1]?.revenue ?? 0) * 12, 0);
  const townYear = (s.town?.size ?? 1) * 4e9;
  const jobs = all.reduce((a, x) => a + x.workers, 0) + Math.round((s.town?.size ?? 1) * 18000);
  return { computeMW, chips, goods, gdp: firmsYear + townYear, jobs };
}
