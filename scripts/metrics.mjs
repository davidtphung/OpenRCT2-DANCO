#!/usr/bin/env node
// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Game metrics from the terminal: the same numbers as the private #admin dashboard, read straight
// from the Supabase database with your personal access token.
//
//   npm run metrics                         # last 30 days, printed in the terminal
//   npm run metrics -- --days 7             # another window
//   npm run metrics -- --html metrics.html  # also write a dashboard page you can open in a browser
//   npm run metrics -- --json               # raw numbers for spreadsheets or scripts
//
// Needs SUPABASE_ACCESS_TOKEN: a personal access token from
// https://supabase.com/dashboard/account/tokens, in your shell or in .env.local (never committed).
// The token is only sent to api.supabase.com and never printed.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { computeMetrics } from '../src/platform/metrics.ts';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def;
};
const days = Math.max(1, Math.min(365, Number(opt('days', 30)) || 30));
const htmlOut = opt('html', null);
const asJson = opt('json', false) === true;

function envFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}
const local = envFile(new URL('../.env.local', import.meta.url).pathname);
const prod = envFile(new URL('../.env.production', import.meta.url).pathname);
const token = process.env.SUPABASE_ACCESS_TOKEN || local.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF || local.SUPABASE_PROJECT_REF || (prod.VITE_SUPABASE_URL || '').match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
if (!token || !ref) {
  console.error('Set SUPABASE_ACCESS_TOKEN (a personal access token from https://supabase.com/dashboard/account/tokens) in your shell or in .env.local.');
  process.exit(1);
}

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Supabase answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const rows = await sql(`select created_at, user_id, session_id, event, props from public.game_events where created_at >= now() - interval '${days} days' order by created_at limit 50000`);
const [totals] = await sql(
  'select (select count(*) from auth.users) as accounts, (select count(*) from public.profiles) as profiles, (select count(*) from public.saves) as saves, (select count(*) from public.leaderboard) as leaderboard',
);
const m = computeMetrics(rows);
const summary = { days, events: rows.length, accounts: Number(totals.accounts), saves: Number(totals.saves), leaderboardEntries: Number(totals.leaderboard), ...m };

if (asJson) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  const W = 28;
  const bar = (n, max) => '█'.repeat(Math.max(n > 0 ? 1 : 0, Math.round((n / Math.max(1, max)) * W)));
  const list = (title, items, limit = 10) => {
    console.log(`\n${title}`);
    if (!items.length) return console.log('  (none yet)');
    const max = Math.max(...items.map((x) => x.n));
    for (const x of items.slice(0, limit)) console.log(`  ${String(x.key).slice(0, 24).padEnd(24)} ${String(x.n).padStart(6)}  ${bar(x.n, max)}`);
  };
  const spark = (xs) => {
    const b = '▁▂▃▄▅▆▇█';
    const max = Math.max(1, ...xs);
    return xs.map((x) => b[Math.min(7, Math.round((x / max) * 7))]).join('');
  };
  console.log(`\nPOWERED LAND TYCOON: game metrics, last ${days} days  (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`);
  console.log('─'.repeat(64));
  const kpi = [
    ['Players', m.players],
    ['Sessions', m.sessions],
    ['Play time (min)', Math.round(m.playMinutes)],
    ['Median session (min)', Math.round(m.medianSessionMin)],
    ['Returning players', m.returningPlayers],
    ['Games started / ended', `${m.gamesStarted} / ${m.gamesEnded}`],
    ['Accounts (all time)', totals.accounts],
    ['Cloud saves (all time)', totals.saves],
    ['Events', rows.length],
  ];
  for (const [k, v] of kpi) console.log(`  ${k.padEnd(24)} ${v}`);
  console.log(`\nPlayers per day  ${spark(m.dailyPlayers.map((d) => d.n))}  (${m.dailyPlayers.length} days with play)`);
  list('Tutorial funnel', m.tutorialFunnel, 12);
  list('Where games stop (game day)', m.stopDay);
  list('Features used', m.features);
  list('Windows opened', m.windows);
  list('Buildings built', m.builds);
  list('Outcomes', m.outcomes);
  list('Regions', m.regions);
  list('Chief of Staff mode', m.chiefModes);
  list('Errors', m.errors);
  if (!rows.length) console.log('\nNo play events yet in this window: they appear after signed-in players play on the live site.');
}

if (htmlOut) {
  writeFileSync(htmlOut === true ? 'metrics.html' : htmlOut, renderHtml(summary));
  if (!asJson) console.log(`\nDashboard written to ${htmlOut === true ? 'metrics.html' : htmlOut}`);
}

// ------------------------------------------------------------------ HTML dashboard

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

/** Players per day as columns: one series, so one hue and no legend; hover shows the value. */
function columns(points) {
  if (!points.length) return '<p class="empty">No play yet in this window.</p>';
  const w = 720;
  const h = 200;
  const pad = { l: 34, r: 8, t: 10, b: 26 };
  const max = Math.max(1, ...points.map((p) => p.n));
  const step = (w - pad.l - pad.r) / points.length;
  const bw = Math.max(4, Math.min(28, step - 4));
  const y = (v) => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.ceil(max / 2), max];
  let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Players per day">`;
  for (const t of ticks) s += `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
  points.forEach((p, i) => {
    const x = pad.l + i * step + (step - bw) / 2;
    const top = y(p.n);
    const bh = h - pad.b - top;
    const r = Math.min(4, bw / 2, bh);
    s += `<g class="col"><title>${esc(p.key)}: ${p.n} player${p.n === 1 ? '' : 's'}</title><rect class="hit" x="${pad.l + i * step}" y="${pad.t}" width="${step}" height="${h - pad.t - pad.b}"/>`;
    s += `<path class="mark" d="M${x},${h - pad.b} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${h - pad.b} Z"/></g>`;
    if (points.length <= 14 || i % Math.ceil(points.length / 10) === 0) s += `<text class="axis" x="${x + bw / 2}" y="${h - 8}" text-anchor="middle">${esc(p.key.slice(5))}</text>`;
  });
  return s + '</svg>';
}

/** Ranked horizontal bars for one list. */
function ranked(title, items, limit = 10) {
  const top = items.slice(0, limit);
  const max = Math.max(1, ...top.map((x) => x.n));
  const body = top.length
    ? top.map((x) => `<div class="rb" title="${esc(x.key)}: ${x.n}"><span class="rk">${esc(x.key)}</span><span class="rt">${x.n > 0 ? `<i style="width:${(x.n / max) * 100}%"></i>` : ""}</span><span class="rn">${x.n}</span></div>`).join('')
    : '<p class="empty">None yet.</p>';
  return `<section class="card"><h2>${esc(title)}</h2>${body}</section>`;
}

function table(title, items) {
  return `<details><summary>${esc(title)} (table)</summary><table><tr><th>Item</th><th>Count</th></tr>${items.map((x) => `<tr><td>${esc(x.key)}</td><td>${x.n}</td></tr>`).join('')}</table></details>`;
}

function renderHtml(d) {
  const tiles = [
    ['Players', d.players],
    ['Sessions', d.sessions],
    ['Play time', `${Math.round(d.playMinutes)} min`],
    ['Median session', `${Math.round(d.medianSessionMin)} min`],
    ['Returning players', d.returningPlayers],
    ['Games started', d.gamesStarted],
    ['Accounts (all time)', d.accounts],
    ['Cloud saves (all time)', d.saves],
  ];
  const lists = [
    ['Tutorial funnel', d.tutorialFunnel],
    ['Where games stop (game day)', d.stopDay],
    ['Features used', d.features],
    ['Windows opened', d.windows],
    ['Buildings built', d.builds],
    ['Outcomes', d.outcomes],
    ['Regions', d.regions],
    ['Chief of Staff mode', d.chiefModes],
    ['Errors', d.errors],
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Powered Land Tycoon: game metrics</title>
<style>
:root{--surface:#ffffff;--bg:#f4f5f7;--ink:#191919;--ink2:#666666;--line:#e6e6e6;--s1:#257de0;--hover:#eef4fc}
@media (prefers-color-scheme:dark){:root{--surface:#191919;--bg:#101010;--ink:#efefef;--ink2:#9c9c9c;--line:#383838;--s1:#338ced;--hover:#1f2a38}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
main{max-width:1180px;margin:0 auto;padding:28px 20px 48px}
h1{font-size:22px;margin:0 0 2px}.sub{color:var(--ink2);margin:0 0 18px}
.brand{color:#002fa7;font-weight:800;letter-spacing:.04em}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin-bottom:14px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.tile b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.tile span{color:var(--ink2);font-size:12px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.card h2{font-size:14px;margin:0 0 10px}.grid2{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:12px;margin-top:12px}
svg{width:100%;height:auto;display:block}svg .grid{stroke:var(--line);stroke-width:1}svg .axis{fill:var(--ink2);font-size:11px}
svg .mark{fill:var(--s1)}svg .hit{fill:transparent}svg .col:hover .hit{fill:var(--hover)}
.rb{display:grid;grid-template-columns:minmax(90px,38%) 1fr 44px;gap:8px;align-items:center;padding:3px 0}
.rk{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rn{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink2)}
.rt{height:10px;background:transparent}.rt i{display:block;height:10px;background:var(--s1);border-radius:0 4px 4px 0;min-width:2px}
.rb:hover{background:var(--hover);border-radius:6px}
.empty{color:var(--ink2);margin:4px 0}details{margin-top:6px}summary{cursor:pointer;color:var(--ink2)}
table{border-collapse:collapse;margin-top:6px}td,th{border-bottom:1px solid var(--line);padding:3px 10px 3px 0;text-align:left}
footer{color:var(--ink2);margin-top:22px;font-size:12px}
</style></head><body><main>
<h1>Game metrics</h1>
<p class="sub">Powered Land Tycoon · last ${d.days} days · ${d.events} events · made ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC</p>
<div class="tiles">${tiles.map(([k, v]) => `<div class="tile"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>
<section class="card"><h2>Players per day</h2>${columns(d.dailyPlayers)}</section>
<div class="grid2">${lists.map(([t, xs]) => ranked(t, xs)).join('')}</div>
<section class="card" style="margin-top:12px"><h2>Tables</h2>${table('Players per day', d.dailyPlayers)}${lists.map(([t, xs]) => table(t, xs)).join('')}</section>
<footer>Private: generated locally from the Supabase database. <span class="brand">NLT143 RESEARCH</span> · © 2026 David T Phung. All rights reserved.</footer>
</main></body></html>`;
}
