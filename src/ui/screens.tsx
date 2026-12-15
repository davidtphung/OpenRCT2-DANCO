// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Full-page screens outside the game map: sign-in, main menu, new-game setup
// (scenario, region, market mode) and the post-game report.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { AuthError, type AuthUser, type CodeRequestResult, type LeaderboardEntry, type PlayerProfile, type SaveSummary } from '../platform';
import { LEVELS, LEVEL_IDS, type Level, REGIONS, REGION, RIVAL, SCENARIOS, buildReport, dateLabel, netWorth, objectiveStatus, region as regionOf, scenario as scenarioOf, type GameState, type RegionDef, type ScenarioDef } from '../sim';
import { getMarketSnapshot, seededSnapshot } from '../market/client';
import { badgeOf, type DataPoint, type MarketSnapshot } from '../market/types';
import { FUEL_COLOR, FUEL_LABEL } from '../render/iso';
import { money, pct, signedPct } from './fmt';
import { auth, env, leaderboard } from './session';
import { TRACKS, playTrackAt, trackLength } from '../game/audio';
import { saveReportImage } from './reportImage';
import { BadgeTag, Logo, MixBar, Term } from './widgets';

/** The Mac download is hidden for now; set to true to show the button on the landing page again. */
const SHOW_MAC_DOWNLOAD = false;
const MAC_DOWNLOAD_URL = 'https://github.com/davidtphung/OpenRCT2-DANCO/releases/latest';

const DISCLAIMER = 'Educational simulation. Not financial advice. Figures marked OFFLINE (simulated) are illustrative seed values, not market data.';

function Brand(props: { small?: boolean }) {
  return (
    <div class="logo">
      <Logo />
      <div>
        <div class="sub">POWERED LAND</div>
        <h1 style={props.small ? { fontSize: '1.3em' } : undefined}>Tycoon</h1>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- sign in

export function LoginScreen(props: { onSignedIn: (user: AuthUser) => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<CodeRequestResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setError(e instanceof AuthError ? e.message : 'Something went wrong. Please try again.');

  const request = async () => {
    setBusy(true);
    setError('');
    try {
      setSent(await auth.requestCode(email.trim()));
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };
  const verify = async (c = code) => {
    setBusy(true);
    setError('');
    try {
      props.onSignedIn(await auth.verifyCode(email.trim(), c.trim()));
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };
  return (
    <main class="landing">
      <section class="hero" aria-label="Powered Land Tycoon">
        <div class="hero-art" role="img" aria-label="A city of towers, data centres and wind turbines on a small planet" />
        <div class="hero-inner">
          <div class="hero-copy">
            <img class="hero-logo" src="./art/logotype.png" alt="Powered Land Tycoon" />
            <p class="tagline">Build the grid. Power the city. Win the market.</p>
            <p class="lede">
              An energy-empire builder on live, real-world market data. Buy powered land across the United States, build the power plants, mines, factories and AI data centres on it, and outplay rival firms while the town grows from a
              village into a metropolis.
            </p>
            <div class="row hero-cta">
              <a class="btn primary big" href="#play">
                Play free in your browser
              </a>
              {SHOW_MAC_DOWNLOAD && (
                <a class="btn big glassbtn" href={MAC_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" data-testid="mac-download">
                  Download for Mac
                </a>
              )}
            </div>
          </div>
      <div class="card signin" id="play">
        <Brand small />
        {!sent ? (
          <form
            class="col"
            onSubmit={(e) => {
              e.preventDefault();
              void request();
            }}
          >
            <label for="email">
              <b>Sign in with your email</b>
              <div class="dim">No password. {env.authMode === 'supabase' ? 'We email you a 6-digit code.' : 'We send a one-time code.'}</div>
              <div class="dim privacy-note">Signed-in players share anonymous gameplay stats (time played, features used, outcomes) to help improve the game. No names or emails; switch it off any time in System.</div>
            </label>
            <input id="email" type="email" required autocomplete="email" placeholder="you@example.com" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
            <button class="btn primary" type="submit" disabled={busy || !email}>
              Send me a code
            </button>
          </form>
        ) : (
          <form
            class="col"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <label for="code">
              <b>Enter the 6-digit code</b>
              <div class="dim" data-testid="sent-note">
                {sent.delivered === 'email'
                  ? `We emailed a 6-digit code to ${email}. It arrives from login@mail.poweredlandtycoon.com and works for 10 minutes (check spam if it has not arrived in a minute).`
                  : 'Demo sign-in: no email was sent.'}
              </div>
            </label>
            <input id="code" type="text" inputMode="numeric" autocomplete="one-time-code" maxLength={6} placeholder="000000" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
            <div class="row">
              <button class="btn primary" type="submit" disabled={busy || code.trim().length < 6}>
                Verify and continue
              </button>
              <button class="btn" type="button" onClick={() => setSent(null)}>
                Use a different email
              </button>
            </div>
            {sent.devCode && (
              <div class="devbox" data-testid="dev-mailbox">
                <b>Dev mailbox</b>
                <div class="dim">No email service is configured, so the message is shown here and in the browser console instead of being sent.</div>
                <div style={{ margin: '6px 0' }}>
                  Your code: <code data-testid="dev-code">{sent.devCode}</code>
                </div>
                <button class="btn small" type="button" onClick={() => void verify(sent.devCode)}>
                  Use this code
                </button>
              </div>
            )}
          </form>
        )}
        {error && (
          <p class="err" role="alert" style={{ marginTop: '8px' }}>
            {error}
          </p>
        )}
        <hr style={{ borderColor: 'var(--line)', margin: '14px 0' }} />
        <p class="dim" style={{ marginTop: '12px' }}>
          {env.authMode === 'dev' ? 'Demo mode: sign-in and cloud sync are simulated in this browser. ' : ''}
          {DISCLAIMER}
        </p>
      </div>
        </div>
      </section>
      <section class="features" aria-label="Features">
        {FEATURES.map((f) => (
          <div class="feature" key={f.t}>
            <div class="fi" aria-hidden="true">
              {f.i}
            </div>
            <h3>{f.t}</h3>
            <p>{f.d}</p>
          </div>
        ))}
      </section>
      <section class="ost" aria-label="Original soundtrack">
        <img class="ost-cover" src="./art/ost-cover.jpg" alt="Powered Land Tycoon original game soundtrack cover" loading="lazy" />
        <div class="ost-list">
          <div class="eyebrow">Original game soundtrack</div>
          <h2>{TRACKS.length} original tracks</h2>
          <p class="dim">Analog-synth electronica, grand ambient, urban grooves, world fusion and one soulful city-jazz classic, studio-mastered for the game.</p>
          <ol>
            {TRACKS.map((t, i) => (
              <li key={t.file}>
                <button class="track" type="button" onClick={() => playTrackAt(i)} aria-label={`Play ${t.title}`}>
                  <span class="ix">{i + 1}</span> <span class="grow">{t.title}</span> <span class="len num">{trackLength(t.len)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <footer class="landing-foot">
        <img src="./icons/logo-256.png" width={44} height={44} alt="" aria-hidden="true" />
        <div>
          Published by <b class="nlt143">NLT143 RESEARCH</b>. Created by{' '}
          <a href="https://x.com/davidtphung" target="_blank" rel="noopener noreferrer">
            David T Phung
          </a>
          . © 2026 David T Phung. All rights reserved. Original art and music.
        </div>
      </footer>
    </main>
  );
}

const FEATURES = [
  { i: '⚡', t: 'Live market data', d: 'Real electricity, fuel and GPU prices from EIA, ERCOT, CAISO and Vast.ai set the market you start in.' },
  { i: '🏙', t: 'Grow a city', d: 'Towns start as villages and grow with reliable power, jobs and goodwill. Blackouts shrink them.' },
  { i: '☢', t: 'Build the energy mix', d: 'Nuclear, gas, wind, solar, storage, hydro and geothermal, each with honest costs and trade-offs.' },
  { i: '🖥', t: 'Feed AI and industry', d: 'Data halls, GPU clusters, chip fabs and steel mills buy your megawatts and pay for reliability.' },
  { i: '🌪', t: 'Weather and markets', d: 'Heat waves, storms, outages and protests, plus a daily market roll that pays the parcels you hold.' },
  { i: '🎚', t: 'Simple or Pro', d: 'Learn the ropes with gentler rules, or play the full simulation and climb the leaderboard.' },
];

// ---------------------------------------------------------------- main menu

export function MenuScreen(props: {
  user: AuthUser;
  profile: PlayerProfile | null;
  latest: SaveSummary | undefined;
  saves: SaveSummary[];
  syncNote: string;
  onContinue: () => void;
  onNew: (kind: 'standard' | 'scenarios') => void;
  onTutorial: () => void;
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
  onImport: (text: string) => void;
  onSignOut: () => void;
}) {
  const [showLoad, setShowLoad] = useState(false);
  const newcomer = (props.profile?.stats.gamesStarted ?? 0) === 0 && props.saves.length === 0;
  return (
    <main class="page">
      <div class="card wide">
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <Brand />
          <div class="right">
            <div>
              <b>{props.user.isGuest ? 'Guest' : props.user.email}</b>
            </div>
            <div class="dim">{props.syncNote}</div>
            <button class="btn small" onClick={props.onSignOut} style={{ marginTop: '4px' }}>
              Sign out
            </button>
          </div>
        </div>
        <button class={`begin-here ${newcomer ? 'first' : ''}`} onClick={props.onTutorial} data-testid="menu-begin">
          <span class="begin-k">{newcomer ? 'New here? Start with this' : 'Tutorial'}</span>
          <b>Begin here: build your first powered site</b>
          <span>A 5-minute guided walkthrough. Buy land with a grid connection, connect it, build a data hall and sign your first tenants, one step at a time, with "Show me" and "Do it for me" when you need them.</span>
          <span class="begin-go">Start the walkthrough →</span>
        </button>
        <div class="menu-grid" style={{ marginTop: '10px' }}>
          <button class="tile-btn" disabled={!props.latest} onClick={props.onContinue} data-testid="menu-continue">
            <b>Continue</b>
            <span>{props.latest ? `${props.latest.meta.title}, ${props.latest.meta.dateLabel}` : 'No saved game yet'}</span>
          </button>
          <button class="tile-btn" onClick={() => props.onNew('standard')} data-testid="menu-new">
            <b>New game</b>
            <span>The full game in the region of your choice. First to 10 victory points.</span>
          </button>
          <button class="tile-btn" onClick={() => props.onNew('scenarios')} data-testid="menu-scenarios">
            <b>Scenarios</b>
            <span>Tutorial, challenges, classroom labs and the sandbox.</span>
          </button>
          <button class="tile-btn" onClick={() => setShowLoad(!showLoad)} data-testid="menu-load">
            <b>Load</b>
            <span>
              {props.saves.length} saved game{props.saves.length === 1 ? '' : 's'}. Import a save file.
            </span>
          </button>
        </div>
        {showLoad && (
          <div style={{ marginTop: '12px' }}>
            <SaveList saves={props.saves} onLoad={props.onLoad} onDelete={props.onDelete} />
            <label class="btn small" style={{ marginTop: '8px', display: 'inline-block' }}>
              Import save file (.json)
              <input
                type="file"
                accept="application/json,.json"
                class="sr"
                onChange={async (e) => {
                  const f = (e.target as HTMLInputElement).files?.[0];
                  if (f) props.onImport(await f.text());
                }}
              />
            </label>
          </div>
        )}
        <p class="dim" style={{ marginTop: '14px' }}>
          Published by <b class="nlt143">NLT143 RESEARCH</b>. Created by{' '}
          <a href="https://x.com/davidtphung" target="_blank" rel="noopener noreferrer" data-testid="author-link">
            David T Phung
          </a>
          , 12/14/2026. {DISCLAIMER} © 2026 David T Phung. All rights reserved. Original art and audio.
        </p>
      </div>
    </main>
  );
}

export function SaveList(props: { saves: SaveSummary[]; onLoad: (id: string) => void; onDelete: (id: string) => void; onExport?: (id: string) => void }) {
  if (props.saves.length === 0) return <p class="muted">No saves yet.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Save</th>
          <th>Game date</th>
          <th class="right">Cash</th>
          <th class="right">VP</th>
          <th>Saved</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {props.saves.map((s) => (
          <tr key={s.id}>
            <td>
              <b>{s.name}</b> <span class="tag">{s.kind === 'auto' ? 'AUTO' : 'MANUAL'}</span>
              <div class="dim">{s.meta.title}</div>
            </td>
            <td>{s.meta.dateLabel}</td>
            <td class="right num">{money(s.meta.cash)}</td>
            <td class="right num">{s.meta.vp}</td>
            <td class="dim">{new Date(s.updatedAt).toLocaleString()}</td>
            <td class="right" style={{ whiteSpace: 'nowrap' }}>
              <button class="btn small primary" onClick={() => props.onLoad(s.id)}>
                Load
              </button>{' '}
              {props.onExport && (
                <button class="btn small" onClick={() => props.onExport?.(s.id)}>
                  Export
                </button>
              )}{' '}
              <button class="btn small danger" aria-label={`Delete ${s.name}`} onClick={() => props.onDelete(s.id)}>
                Delete
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------- rate card and region map

const US_OUTLINE: [number, number][] = [
  [-124.7, 48.4], [-122.8, 49.0], [-95.2, 49.0], [-94.6, 48.7], [-90.0, 47.8], [-84.8, 46.6], [-82.5, 45.3], [-82.4, 43.0], [-83.1, 42.0], [-79.0, 42.8], [-76.3, 43.6], [-75.0, 45.0],
  [-71.5, 45.0], [-69.2, 47.4], [-67.8, 47.1], [-67.0, 44.8], [-70.2, 43.6], [-70.6, 42.0], [-71.9, 41.3], [-74.0, 40.6], [-75.5, 38.5], [-76.0, 36.9], [-75.5, 35.2], [-78.5, 33.9],
  [-81.0, 31.8], [-81.3, 29.8], [-80.1, 26.9], [-80.4, 25.2], [-81.8, 26.1], [-82.8, 28.0], [-84.0, 30.0], [-85.5, 29.7], [-88.0, 30.3], [-89.6, 29.2], [-91.3, 29.5], [-94.0, 29.7],
  [-97.2, 27.8], [-97.4, 25.9], [-99.5, 27.5], [-101.4, 29.8], [-103.2, 29.0], [-104.5, 29.7], [-106.5, 31.8], [-108.2, 31.8], [-108.2, 31.3], [-111.1, 31.3], [-114.8, 32.5], [-117.1, 32.5],
  [-118.4, 34.0], [-120.6, 34.6], [-121.9, 36.6], [-122.5, 37.8], [-123.8, 39.4], [-124.4, 40.4], [-124.2, 42.0], [-124.5, 43.0], [-124.0, 46.3],
];
const MAP_W = 640;
const MAP_H = 380;
const project = (lon: number, lat: number): [number, number] => [((lon + 126) / 60.5) * MAP_W, ((50.2 - lat) / 26) * MAP_H];

export function UsMap(props: { selected: string; onSelect: (id: string) => void }) {
  const path = US_OUTLINE.map(([lon, lat], i) => `${i ? 'L' : 'M'}${project(lon, lat).map((v) => v.toFixed(1)).join(' ')}`).join(' ') + 'Z';
  return (
    <svg class="usmap" viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="group" aria-label="Map of the contiguous United States with playable regions (stylised outline)">
      <path class="land" d={path} />
      {REGIONS.map((r) => {
        const [x, y] = project(r.lon, r.lat);
        const sel = r.id === props.selected;
        const left = r.id === 'ohio' || r.id === 'illinois';
        return (
          <g
            key={r.id}
            class={`pin ${sel ? 'sel' : ''}`}
            role="button"
            tabIndex={0}
            aria-pressed={sel}
            aria-label={`${r.name}. ${r.tagline}`}
            data-region={r.id}
            onClick={() => props.onSelect(r.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') props.onSelect(r.id);
            }}
          >
            <circle class="hit" cx={x} cy={y} r={18} />
            <circle class="dot" cx={x} cy={y} r={sel ? 9 : 7} />
            <text x={x + (left ? -12 : 12)} y={y + 4} text-anchor={left ? 'end' : 'start'}>
              {r.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Point(props: { dp: DataPoint; fmt: (v: number) => string }) {
  const b = badgeOf(props.dp);
  return (
    <span>
      <b class="num">{props.fmt(props.dp.value)}</b> <BadgeTag badge={b} title={props.dp.note} />
      <div class="dim">
        {props.dp.source}, as of {props.dp.asOf.slice(0, 16).replace('T', ' ')}
      </div>
    </span>
  );
}

/** Per-region rate card: retail and wholesale price with source, timestamp and badge; trends; grid mix; why prices are what they are. */
export function RateCard(props: { region: RegionDef; snapshot: MarketSnapshot; onLearn?: (id: string) => void; compact?: boolean; loading?: boolean }) {
  const r = props.region;
  const s = props.snapshot;
  const tr = s.trends.wholesale;
  return (
    <div class="col" data-testid="rate-card">
      <div>
        <h3>
          {r.name} <span class="dim">({r.stateName})</span>
        </h3>
        <div class="dim">
          {r.utility} · {r.iso === 'NONE' ? 'no organised wholesale market' : r.iso} · {r.hubLabel}
        </div>
      </div>
      {props.loading && (
        <div class="note" role="status" data-testid="market-loading">
          Fetching live market data… this can take up to 15 seconds the first time. The numbers below are placeholders until it arrives.
        </div>
      )}
      <dl class="kv" style={props.loading ? { opacity: 0.45 } : undefined}>
        <dt>
          <Term id="wholesale-vs-retail" onLearn={props.onLearn}>
            Retail, industrial
          </Term>
        </dt>
        <dd>
          <Point dp={s.retailIndustrial} fmt={(v) => `${v.toFixed(2)} ¢/kWh`} />
        </dd>
        <dt>Retail, commercial</dt>
        <dd>
          <Point dp={s.retailCommercial} fmt={(v) => `${v.toFixed(2)} ¢/kWh`} />
        </dd>
        <dt>
          <Term id="lmp" onLearn={props.onLearn}>
            Wholesale now
          </Term>
        </dt>
        <dd>
          <Point dp={s.wholesale} fmt={(v) => `$${v.toFixed(2)}/MWh`} />
        </dd>
        <dt>Wholesale trend</dt>
        <dd class="num">
          7d {signedPct(tr?.d7)} · 30d {signedPct(tr?.d30)} · 365d {signedPct(tr?.d365)}
        </dd>
        <dt>
          <Term id="demand-charge" onLearn={props.onLearn}>
            Demand charge
          </Term>
        </dt>
        <dd class="num">
          ${r.market.demandChargeUsdKwMonth}/kW-month <span class="dim">(illustrative)</span>
        </dd>
        <dt>
          <Term id="capacity-market" onLearn={props.onLearn}>
            Capacity market
          </Term>
        </dt>
        <dd>{r.market.capacityMarket ? 'Yes' : 'No'}</dd>
        <dt>
          <Term id="carbon-intensity" onLearn={props.onLearn}>
            Carbon intensity
          </Term>
        </dt>
        <dd class="num">
          {s.carbonIntensity.value.toFixed(2)} tCO2/MWh <span class="dim">(derived, simplified)</span>
        </dd>
      </dl>
      <div>
        <div class="dim" style={{ marginBottom: '3px' }}>
          Grid mix <BadgeTag badge={badgeOf(s.gridMix)} />
        </div>
        <MixBar mix={s.gridMix.value} />
      </div>
      {!props.compact && (
        <div class="note">
          <b>Why is power priced this way here?</b> <span class="dim">(simplified)</span>
          <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
            {r.whyPrice.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {!props.compact && (
        <dl class="kv">
          <dt>Solar / wind / geothermal / hydro</dt>
          <dd class="num">
            {Math.round(r.resource.solar * 100)} / {Math.round(r.resource.wind * 100)} / {Math.round(r.resource.geothermal * 100)} / {Math.round(r.resource.hydro * 100)}{' '}
            <span class="dim">(quality 0-100)</span>
          </dd>
          <dt>Water stress</dt>
          <dd>{r.water.stress > 0.7 ? 'Severe' : r.water.stress > 0.4 ? 'Moderate' : 'Low'}</dd>
          <dt>Nuclear regulatory climate</dt>
          <dd>{r.nuclearClimate > 0.65 ? 'Supportive' : r.nuclearClimate > 0.4 ? 'Mixed' : 'Hostile'}</dd>
          <dt>Land cost</dt>
          <dd class="num">{money(r.landPricePerTile * 49)} a parcel (typical)</dd>
          <dt>Biggest hazards</dt>
          <dd>
            {Object.entries(r.risk)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([k]) => k.replace(/([A-Z])/g, ' $1').toLowerCase())
              .join(', ')}
          </dd>
        </dl>
      )}
      <div class="dim">All region figures are illustrative seed values unless tagged LIVE. {DISCLAIMER}</div>
    </div>
  );
}

// ---------------------------------------------------------------- new game

export interface NewGameChoice {
  scenarioId: string;
  regionId: string;
  mode: 'real' | 'fixed';
  seed: number;
  companyName: string;
  level: Level;
}

export function NewGameScreen(props: { kind: 'standard' | 'scenarios'; initial?: Partial<NewGameChoice>; defaultCompany: string; onStart: (c: NewGameChoice) => void; onBack: () => void; busy: boolean }) {
  const list = props.kind === 'standard' ? SCENARIOS.filter((s) => s.kind === 'standard') : SCENARIOS.filter((s) => s.kind !== 'standard');
  const [scenarioId, setScenarioId] = useState(props.initial?.scenarioId ?? list[0]!.id);
  const [level, setLevel] = useState<Level>(props.initial?.level ?? ((localStorage.getItem('plt.level') as Level | null) === 'pro' ? 'pro' : 'simple'));
  const scen: ScenarioDef = scenarioOf(scenarioId);
  const [regionId, setRegionId] = useState(props.initial?.regionId ?? scen.regionId ?? 'texas');
  const [mode, setMode] = useState<'real' | 'fixed'>(props.initial?.mode ?? 'real');
  const [seed, setSeed] = useState<number>(props.initial?.seed ?? scen.seed ?? Math.floor(Math.random() * 90000) + 10000);
  const [company, setCompany] = useState(props.initial?.companyName ?? props.defaultCompany);
  const [snap, setSnap] = useState<MarketSnapshot>(() => seededSnapshot(regionId));
  const effRegion = scen.regionId ?? regionId;
  const effMode = scen.fixed ? 'fixed' : mode;

  useEffect(() => {
    if (scen.seed) setSeed(scen.seed);
  }, [scenarioId]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true;
    setSnap(seededSnapshot(effRegion));
    setLoading(effMode === 'real');
    if (effMode === 'real')
      void getMarketSnapshot(effRegion)
        .then((s) => live && setSnap(s))
        .catch(() => undefined)
        .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [effRegion, effMode]);

  const rivals = useMemo(() => (Array.isArray(scen.rivals) ? scen.rivals.map((id) => RIVAL[id]?.name ?? id).join(', ') || 'none' : `${scen.rivals} rival firms`), [scen]);
  return (
    <main class="page">
      <div class="card wide">
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <Brand small />
          <button class="btn" onClick={props.onBack}>
            Back
          </button>
        </div>
        <div class="split">
          <div class="col">
            <h3>{props.kind === 'standard' ? '1. Your charter' : '1. Choose a scenario'}</h3>
            <div class="menu-grid">
              {list.map((s) => (
                <button key={s.id} class={`tile-btn ${s.id === scenarioId ? 'sel' : ''}`} onClick={() => setScenarioId(s.id)} aria-pressed={s.id === scenarioId} data-scenario={s.id}>
                  <b>
                    {s.name} <span class="tag">{s.kind.toUpperCase()}</span>
                  </b>
                  <span>{s.summary}</span>
                </button>
              ))}
            </div>
            <h3>2. Choose a region</h3>
            {scen.regionId ? (
              <p class="muted">
                This scenario is set in <b>{REGION[scen.regionId]?.name}</b>.
              </p>
            ) : (
              <UsMap selected={regionId} onSelect={setRegionId} />
            )}
            <p class="muted">{regionOf(effRegion).tagline}</p>
            <h3>3. Level</h3>
            <div class="row" role="radiogroup" aria-label="Level">
              {LEVEL_IDS.map((id) => (
                <button key={id} class={`btn ${level === id ? 'on' : ''}`} role="radio" aria-checked={level === id} data-level={id} onClick={() => { setLevel(id); localStorage.setItem('plt.level', id); }}>
                  {LEVELS[id].label} Mode
                </button>
              ))}
            </div>
            <p class="dim">{LEVELS[level].blurb}</p>
            <h3>4. Market data</h3>
            <div class="row" role="radiogroup" aria-label="Market data mode">
              <button class={`btn ${effMode === 'real' ? 'on' : ''}`} role="radio" aria-checked={effMode === 'real'} disabled={!!scen.fixed} onClick={() => setMode('real')}>
                Real-World Mode
              </button>
              <button class={`btn ${effMode === 'fixed' ? 'on' : ''}`} role="radio" aria-checked={effMode === 'fixed'} onClick={() => setMode('fixed')}>
                Fixed Scenario Mode
              </button>
            </div>
            <p class="dim">
              {effMode === 'real'
                ? 'Starting prices come from live electricity and commodity data when the market backend has it, and from seed data when it does not. Every figure is labelled with its source. Not eligible for the leaderboard.'
                : 'A frozen snapshot of seed data: every player with the same seed faces the same market. Fair for leaderboards and classrooms.'}
            </p>
            <div class="row">
              <label class="col grow" style={{ gap: '2px' }}>
                <span class="dim">Company name</span>
                <input type="text" maxLength={28} value={company} onInput={(e) => setCompany((e.target as HTMLInputElement).value)} />
              </label>
              <label class="col" style={{ gap: '2px', width: '120px' }}>
                <span class="dim">Seed (shareable)</span>
                <input type="number" value={seed} disabled={!!scen.seed} onInput={(e) => setSeed(Number((e.target as HTMLInputElement).value) || 1)} />
              </label>
            </div>
            <div class="dim">
              {scen.years} game years · {rivals} · win at {scen.vpTarget >= 99 ? 'the listed objectives' : `${scen.vpTarget} victory points`}
            </div>
            <button
              class="btn primary"
              style={{ fontSize: '1.15em', padding: '0.6em 1em' }}
              disabled={props.busy}
              data-testid="start-game"
              onClick={() => props.onStart({ scenarioId, regionId: effRegion, mode: effMode, seed, companyName: company.trim() || 'Your Company', level })}
            >
              {props.busy ? 'Fetching market data…' : 'Start'}
            </button>
          </div>
          <div class="panel" style={{ boxShadow: 'none' }}>
            <RateCard region={regionOf(effRegion)} snapshot={snap} loading={loading} />
          </div>
        </div>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- post-game report

export function ReportScreen(props: { state: GameState; user: AuthUser; displayName: string; onMenu: () => void; onKeepPlaying: () => void }) {
  const s = props.state;
  const rep = useMemo(() => buildReport(s, 0), [s.tick]);
  const scen = scenarioOf(s.cfg.scenarioId);
  const firm = s.firms[0]!;
  const [board, setBoard] = useState<LeaderboardEntry[]>([]);
  const [boardNote, setBoardNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  useEffect(() => {
    void (async () => {
      if (s.outcome.status === 'playing') return;
      try {
        if (s.cfg.level === 'simple') setBoardNote('Leaderboards only count Pro Mode runs, so this Simple Mode run was not submitted.');
        else if (s.cfg.baseline.mode === 'fixed' && scen.kind !== 'sandbox') {
          await leaderboard.submit({ scenarioId: scen.id, seed: String(s.cfg.seed), mode: 'fixed', userId: props.user.id, displayName: props.displayName, vp: firm.vp.total, netWorth: Math.round(netWorth(s, firm)), days: rep.days, footprintPeak: Math.round(rep.footprintPeak) });
          setBoardNote('Your run was added to the leaderboard for this scenario.');
        } else setBoardNote('Leaderboards only count Fixed Scenario Mode runs, so this Real-World Mode run was not submitted.');
      } catch {
        setBoardNote('Could not submit to the leaderboard.');
      }
      setBoard(await leaderboard.top(scen.id, 8).catch(() => []));
    })();
  }, []);
  const ranked = [...s.firms].sort((a, b) => b.vp.total - a.vp.total);
  return (
    <main class="page">
      <div class="card wide">
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <Brand small />
          <div class="row noprint">
            <button
              class="btn"
              data-testid="save-report-image"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  const r = await saveReportImage(s);
                  setSaveNote(r === 'downloaded' ? 'Saved the report as an image.' : r === 'shared' ? 'Shared the report image.' : '');
                } catch {
                  setSaveNote('Could not create the image on this device.');
                }
                setSaving(false);
              }}
            >
              {saving ? 'Saving…' : 'Save as image'}
            </button>
            <button class="btn" onClick={() => window.print()}>
              Print
            </button>
            <button class="btn" onClick={props.onKeepPlaying}>
              {s.outcome.status === 'playing' ? 'Back to the game' : 'Keep playing'}
            </button>
            <button class="btn primary" onClick={props.onMenu}>
              Main menu
            </button>
          </div>
        </div>
        {saveNote && (
          <p class="dim" role="status">
            {saveNote}
          </p>
        )}
        <h2 data-testid="report-title">
          {s.outcome.status === 'won' ? 'Victory' : s.outcome.status === 'catastrophe' ? 'Catastrophe' : s.outcome.status === 'lost' ? 'Defeat' : s.outcome.status === 'timeup' ? 'Time is up' : 'Progress report'}: {firm.name}
        </h2>
        <p class="muted">
          {s.outcome.reason || 'The game is still in progress.'} {scen.name}, {regionOf(s.cfg.regionId).name}, {dateLabel(s.tick)}. Seed {s.cfg.seed}, {s.cfg.baseline.mode === 'fixed' ? 'Fixed Scenario Mode' : 'Real-World Mode'}.
        </p>
        <div class="split">
          <div>
            <h3>Scorecard</h3>
            <dl class="kv">
              <dt>Victory points</dt>
              <dd>
                {rep.vp.total} (profit {rep.vp.profit}, output {rep.vp.output}, reliability {rep.vp.reliability}, research {rep.vp.research}, clean {rep.vp.clean}, bonus {rep.vp.bonus})
              </dd>
              <dt>Net worth</dt>
              <dd>{money(rep.netWorth)}</dd>
              <dt>Reliability of your sites</dt>
              <dd>
                {pct(rep.reliability, 2)} ({rep.blackoutHours} hours with load shed, {rep.slaBreaches} missed uptime promises)
              </dd>
              <dt>Your emissions</dt>
              <dd>
                {Math.round(rep.emissionsT).toLocaleString('en-US')} tCO2 ({pct(rep.emissionShare)} of all firms)
              </dd>
              <dt>Global Footprint</dt>
              <dd>
                now {rep.footprintNow.toFixed(0)}, peak {rep.footprintPeak.toFixed(0)}
              </dd>
              <dt>Clean-energy investment</dt>
              <dd>
                {money(rep.cleanInvest)} of {money(rep.totalInvest)}
              </dd>
              <dt>Land used</dt>
              <dd>{rep.landTiles} tiles</dd>
              <dt>
                Blended cost of your generation <span class="dim">(LCOE-style)</span>
              </dt>
              <dd>{rep.blendedCostPerMWh > 0 ? `$${rep.blendedCostPerMWh.toFixed(0)}/MWh` : 'no generation'}</dd>
            </dl>
            <h3 style={{ marginTop: '10px' }}>Standings</h3>
            <table>
              <tbody>
                {ranked.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <i class="swatch" style={{ background: f.color }} />
                      {f.name}
                    </td>
                    <td class="right num">{f.vp.total} VP</td>
                    <td class="right num">{money(netWorth(s, f))}</td>
                    <td class="right num">{money(f.stats.cleanInvest)} clean</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h3>Your plants</h3>
            {rep.plants.length === 0 ? (
              <p class="muted">You built no power plants.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th class="right">MW</th>
                    <th class="right">Capacity factor</th>
                    <th class="right">$/MWh</th>
                    <th class="right">tCO2/MWh</th>
                    <th class="right">Tiles/MW</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.plants.map((p) => (
                    <tr key={p.fuel}>
                      <td>
                        <i class="swatch" style={{ background: FUEL_COLOR[p.fuel] }} />
                        {FUEL_LABEL[p.fuel] ?? p.fuel}
                      </td>
                      <td class="right num">{p.mw}</td>
                      <td class="right num">{pct(p.capacityFactor)}</td>
                      <td class="right num">{p.costPerMWh > 0 ? p.costPerMWh.toFixed(0) : 'n/a'}</td>
                      <td class="right num">{p.emissionsPerMWh.toFixed(2)}</td>
                      <td class="right num">{p.tilesPerMW > 0 ? p.tilesPerMW.toFixed(2) : 'n/a'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p class="dim">Cost per MWh spreads capital over a 25-year life and adds fuel, carbon and upkeep, divided by the energy produced so far. It is a simplification of real levelised cost (no financing or discounting) and it flatters nothing: young plants look expensive until they have run for a while.</p>
            <h3 style={{ marginTop: '10px' }}>What you could have done differently</h3>
            <ul style={{ paddingLeft: '18px', margin: '4px 0' }}>
              {rep.advice.map((a) => (
                <li key={a} style={{ marginBottom: '4px' }}>
                  {a}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {scen.objectives.length > 0 && (
          <div style={{ marginTop: '10px' }}>
            <h3>Objectives</h3>
            <ul style={{ paddingLeft: '18px', margin: '4px 0' }}>
              {scen.objectives.map((o, i) => {
                const st = objectiveStatus(s, o);
                return (
                  <li key={i}>
                    {st.done ? '✔' : '✘'} {st.text} <span class="dim">({st.detail})</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {scen.questions && (
          <div style={{ marginTop: '10px' }}>
            <h3>Discussion questions</h3>
            <ol style={{ paddingLeft: '20px', margin: '4px 0' }}>
              {scen.questions.map((q) => (
                <li key={q} style={{ marginBottom: '4px' }}>
                  {q}
                </li>
              ))}
            </ol>
          </div>
        )}
        <div style={{ marginTop: '10px' }} class="noprint">
          <h3>Leaderboard: {scen.name}</h3>
          <p class="dim">{boardNote}</p>
          {board.length > 0 && (
            <table>
              <tbody>
                {board.map((e, i) => (
                  <tr key={e.id}>
                    <td class="num">{i + 1}</td>
                    <td>{e.displayName}</td>
                    <td class="right num">{e.vp} VP</td>
                    <td class="right num">{money(e.netWorth)}</td>
                    <td class="right dim">seed {e.seed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <p class="dim" style={{ marginTop: '10px' }}>
          {DISCLAIMER}
        </p>
      </div>
    </main>
  );
}
