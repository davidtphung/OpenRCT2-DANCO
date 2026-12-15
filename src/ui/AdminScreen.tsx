// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Private metrics dashboard (#admin). Readable only by accounts in public.admins: Row Level Security
// returns no rows to anyone else, so the page shows "not authorized" for them.

import { useEffect, useState } from 'preact/hooks';
import { readEnv } from '../platform/env';
import { computeMetrics, type Count, type EventRow, type Metrics } from '../platform/metrics';
import { getSupabaseClient } from '../platform/supabaseClient';

const fmtMoney = (v: number) => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${(v / 1e6).toFixed(0)}M`);

function Bars(props: { title: string; data: Count[]; note?: string }) {
  const max = Math.max(1, ...props.data.map((d) => d.n));
  return (
    <div class="card adm-card">
      <h3>{props.title}</h3>
      {props.note && <div class="dim" style={{ fontSize: '0.8em', marginBottom: '6px' }}>{props.note}</div>}
      {props.data.length === 0 && <div class="dim">No data yet.</div>}
      {props.data.map((d) => (
        <div key={d.key} class="adm-bar">
          <span class="adm-k" title={d.key}>
            {d.key}
          </span>
          <span class="adm-track">
            <i style={{ width: `${(d.n / max) * 100}%` }} />
          </span>
          <span class="adm-n num">{d.n}</span>
        </div>
      ))}
    </div>
  );
}

function Line(props: { title: string; data: Count[] }) {
  const W = 520;
  const H = 120;
  const max = Math.max(1, ...props.data.map((d) => d.n));
  const pts = props.data.map((d, i) => `${(i / Math.max(1, props.data.length - 1)) * (W - 20) + 10},${H - 12 - (d.n / max) * (H - 30)}`);
  return (
    <div class="card adm-card wide">
      <h3>{props.title}</h3>
      {props.data.length < 2 ? (
        <div class="dim">Needs two or more days of data.</div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={props.title}>
          <polyline points={pts.join(' ')} fill="none" stroke="#2a49b8" stroke-width="2.5" />
          <text x="10" y="14" font-size="11" fill="#667">
            max {max}
          </text>
          <text x="10" y={H - 1} font-size="10" fill="#667">
            {props.data[0]!.key}
          </text>
          <text x={W - 70} y={H - 1} font-size="10" fill="#667">
            {props.data[props.data.length - 1]!.key}
          </text>
        </svg>
      )}
    </div>
  );
}

export function AdminScreen(props: { onExit: () => void }) {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<EventRow[] | null>(null);
  const [error, setError] = useState('');
  // Two factors: an admin email (signed in with its emailed code) and that admin's own passphrase.
  const [gate, setGate] = useState<'checking' | 'denied' | 'nopass' | 'locked' | 'open'>('checking');
  const [phrase, setPhrase] = useState('');
  const [gateMsg, setGateMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const checkGate = async () => {
    try {
      const client = await getSupabaseClient(readEnv());
      const { data, error: e } = await client.rpc('admin_status');
      if (e) throw e;
      const st = (data ?? {}) as { admin?: boolean; unlocked?: boolean; hasPassphrase?: boolean };
      setGate(!st.admin ? 'denied' : st.unlocked ? 'open' : st.hasPassphrase ? 'locked' : 'nopass');
    } catch {
      setGate('denied');
    }
  };
  useEffect(() => {
    void checkGate();
  }, []);
  const unlock = async () => {
    if (!phrase) return;
    setBusy(true);
    setGateMsg('');
    try {
      const client = await getSupabaseClient(readEnv());
      const { data, error: e } = await client.rpc('admin_unlock', { passphrase: phrase });
      if (e) throw e;
      if (data === true) {
        setPhrase('');
        setGate('open');
      } else setGateMsg('That passphrase is not right.');
    } catch (e) {
      setGateMsg(e instanceof Error ? e.message : 'Could not check the passphrase.');
    }
    setBusy(false);
  };
  const lock = async () => {
    try {
      const client = await getSupabaseClient(readEnv());
      await client.rpc('admin_lock');
    } catch {
      // already locked
    }
    setRows(null);
    setGate('locked');
  };
  useEffect(() => {
    if (gate !== 'open') return;
    let live = true;
    setRows(null);
    setError('');
    void (async () => {
      try {
        const client = await getSupabaseClient(readEnv());
        const since = new Date(Date.now() - days * 86_400_000).toISOString();
        const all: EventRow[] = [];
        for (let page = 0; page < 10; page++) {
          const { data, error: e } = await client
            .from('game_events')
            .select('created_at,user_id,session_id,event,props')
            .gte('created_at', since)
            .order('created_at', { ascending: true })
            .range(page * 5000, page * 5000 + 4999);
          if (e) throw e;
          all.push(...((data ?? []) as EventRow[]));
          if (!data || data.length < 5000) break;
        }
        if (live) setRows(all);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Could not load events.');
      }
    })();
    return () => {
      live = false;
    };
  }, [days, gate]);

  if (gate !== 'open')
    return (
      <main class="page admin" data-testid="admin">
        <div class="card admin-gate" data-testid="admin-gate">
          <h1 style={{ margin: '0 0 6px' }}>Game metrics</h1>
          {gate === 'checking' && <p class="dim">Checking your account…</p>}
          {gate === 'denied' && <p>Not authorized: this page is for admin accounts. Sign in with an admin email first.</p>}
          {gate === 'nopass' && <p>This admin account has no passphrase yet. Ask the owner to set one in the database.</p>}
          {gate === 'locked' && (
            <form
              class="col"
              onSubmit={(e) => {
                e.preventDefault();
                void unlock();
              }}
            >
              <label for="admin-pass">
                <b>Admin passphrase</b>
                <div class="dim">Your own passphrase, on top of the email code. It unlocks the dashboard for 8 hours.</div>
              </label>
              <input id="admin-pass" type="password" autoComplete="current-password" value={phrase} onInput={(e) => setPhrase((e.target as HTMLInputElement).value)} data-testid="admin-pass" />
              <button class="btn primary" type="submit" disabled={busy || !phrase} data-testid="admin-unlock">
                {busy ? 'Checking…' : 'Unlock'}
              </button>
              {gateMsg && <div class="neg">{gateMsg}</div>}
            </form>
          )}
          <button class="btn small" style={{ marginTop: '10px' }} onClick={props.onExit}>
            Back to the game
          </button>
        </div>
      </main>
    );

  const m: Metrics | null = rows ? computeMetrics(rows) : null;
  const csv = () => {
    if (!rows) return;
    const lines = ['created_at,user,session,event,props', ...rows.map((r) => `${r.created_at},${r.user_id.slice(0, 8)},${r.session_id},${r.event},"${JSON.stringify(r.props).replace(/"/g, '""')}"`)];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `powered-land-events-${days}d.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  return (
    <main class="page admin" data-testid="admin">
      <div class="row" style={{ justifyContent: 'space-between', width: '100%', maxWidth: '1180px', gap: '8px', flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0 }}>Game metrics</h1>
        <div class="row" style={{ gap: '6px' }}>
          {[7, 30, 90].map((d) => (
            <button key={d} class={`btn small ${days === d ? 'on' : ''}`} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
          <button class="btn small" onClick={csv} disabled={!rows?.length}>
            Export CSV
          </button>
          <button class="btn small" onClick={() => void lock()} data-testid="admin-lock">
            Lock
          </button>
          <button class="btn small" onClick={props.onExit}>
            Back to the game
          </button>
        </div>
      </div>
      {error && <div class="card neg">{error.includes('permission') || error.includes('JWT') ? 'Not authorized: this page is for admin accounts.' : error}</div>}
      {!rows && !error && <div class="card">Loading…</div>}
      {m && rows && (
        <>
          {rows.length === 0 && <div class="card dim">No events in this period yet (or this account is not an admin). Events appear after signed-in players play on the live site.</div>}
          <div class="adm-kpis">
            {(
              [
                ['Players', m.players],
                ['Returning players', m.returningPlayers],
                ['Sessions', m.sessions],
                ['Hours played', (m.playMinutes / 60).toFixed(1)],
                ['Median session', `${m.medianSessionMin} min`],
                ['Average session', `${m.avgSessionMin} min`],
                ['Games started', m.gamesStarted],
                ['Games finished', m.gamesEnded],
                ['On phones/tablets', `${Math.round(m.touchShare * 100)}%`],
              ] as [string, string | number][]
            ).map(([k, v]) => (
              <div key={k} class="card adm-kpi">
                <div class="dim">{k}</div>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <div class="adm-grid">
            <Line title="Players per day" data={m.dailyPlayers} />
            <Bars title="Tutorial funnel (players reaching each step)" data={m.tutorialFunnel} note="Big drops show where new players get stuck." />
            <Bars title="Where games stop (last game day reached)" data={m.stopDay} note="Drop-off by game time." />
            <Bars title="Features used" data={m.features} />
            <Bars title="Windows opened" data={m.windows} />
            <Bars title="What players build" data={m.builds} />
            <Bars title="Outcomes" data={m.outcomes} />
            <Bars title="Regions chosen" data={m.regions} />
            <Bars title="Mode and level" data={m.modes} />
            <Bars title="Chief of Staff mode switches" data={m.chiefModes} />
            <div class="card adm-card wide">
              <h3>Balance: average company at game checkpoints</h3>
              <table>
                <thead>
                  <tr>
                    <th>Game day</th>
                    <th class="right">Cash</th>
                    <th class="right">VP</th>
                    <th class="right">Town size</th>
                    <th class="right">Opinion</th>
                    <th class="right">Games</th>
                  </tr>
                </thead>
                <tbody>
                  {m.balance.map((b) => (
                    <tr key={b.day}>
                      <td>{b.day}</td>
                      <td class="right num">{b.n ? fmtMoney(b.cash) : '–'}</td>
                      <td class="right num">{b.n ? b.vp.toFixed(1) : '–'}</td>
                      <td class="right num">{b.n ? `${b.town.toFixed(0)}%` : '–'}</td>
                      <td class="right num">{b.n ? b.opinion.toFixed(0) : '–'}</td>
                      <td class="right num">{b.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div class="dim" style={{ fontSize: '0.8em' }}>Use this before a release: if cash runs away or VP stalls at a checkpoint, tune costs, prices or events in data/*.json and re-run the tests.</div>
            </div>
            <div class="card adm-card wide">
              <h3>Feature use by week</h3>
              <table>
                <thead>
                  <tr>
                    <th>Week of</th>
                    <th class="right">Chief of Staff</th>
                    <th class="right">Autopilot on</th>
                    <th class="right">Timelapses</th>
                    <th class="right">Builds</th>
                  </tr>
                </thead>
                <tbody>
                  {m.weeklyFeatures.map((w) => (
                    <tr key={w.week}>
                      <td>{w.week}</td>
                      <td class="right num">{w.chief}</td>
                      <td class="right num">{w.autopilot}</td>
                      <td class="right num">{w.timelapse}</td>
                      <td class="right num">{w.builds}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Bars title="Errors players hit" data={m.errors} note="What does not work: browser errors reported by the game." />
          </div>
        </>
      )}
    </main>
  );
}
