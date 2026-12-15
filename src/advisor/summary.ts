// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// A compact, plain-text summary of the player's game for the AI advisor (no personal data).

import { BState, bdef, dateLabel, region as regionOf, scenario as scenarioOf, townLabel, townSize, type GameState } from '../sim';

const m = (v: number) => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${(v / 1e6).toFixed(1)}M`);

export function gameSummary(s: GameState): string {
  const f = s.firms[0]!;
  const scen = scenarioOf(s.cfg.scenarioId);
  const lines: string[] = [];
  lines.push(
    `Date ${dateLabel(s.tick)}, hour ${s.tick % 24}. Region ${regionOf(s.cfg.regionId).name}. Scenario ${scen.name} (target ${scen.vpTarget} VP). ${s.cfg.level === 'simple' ? 'Simple' : 'Pro'} Mode, ${s.cfg.baseline.mode === 'fixed' ? 'Fixed Scenario' : 'Real-World'} data.`,
  );
  lines.push(`Cash ${m(f.cash)}, loan ${m(f.loan)}. Victory points ${f.vp.total} (profit ${f.vp.profit}, output ${f.vp.output}, reliability ${f.vp.reliability}, research ${f.vp.research}, clean ${f.vp.clean}).`);
  const live = f.live;
  const extras = [live.shedMW > 0.5 ? `${live.shedMW.toFixed(0)} MW curtailed` : '', live.coolShort > 0.01 ? `cooling short by ${(live.coolShort * 100).toFixed(0)}%` : ''].filter(Boolean).join(', ');
  lines.push(
    `Power price $${s.grid.price.toFixed(0)}/MWh set by ${s.grid.marginalFuel}. My load ${live.loadMW.toFixed(0)} MW, generation ${live.genMW.toFixed(0)} MW, grid connection ${live.gridCapMW.toFixed(0)} MW, importing ${live.importMW.toFixed(0)} MW, exporting ${live.exportMW.toFixed(0)} MW${extras ? `, ${extras}` : ''}.`,
  );
  lines.push(`Public opinion of me ${f.opinion.toFixed(0)}. Global Footprint ${s.footprint.value.toFixed(0)}. Town: ${townLabel(townSize(s))} (${Math.round(townSize(s) * 100)}% size).`);
  const mine = s.parcels.filter((p) => p.owner === 0);
  const subs = new Map<number, number>();
  for (const b of s.buildings) if (b.firm === 0 && b.type === 'substation') subs.set(b.parcel, (subs.get(b.parcel) ?? 0) + 1);
  lines.push(
    mine.length
      ? `My parcels (${mine.length}): ${mine
          .slice(0, 8)
          .map((p) => `#${p.id} ${p.type}, allotment ${p.gridMW} MW, ${subs.get(p.id) ?? 0} substation(s)${p.yield ? `, yields ${p.yield}` : ''}`)
          .join('; ')}.`
      : 'I own no parcels yet.',
  );
  const counts = new Map<string, number>();
  for (const b of s.buildings) {
    if (b.firm !== 0) continue;
    const st = b.state === BState.On ? 'running' : b.state === BState.Build ? 'building' : b.state === BState.Permit ? 'in permits' : 'broken';
    const k = `${bdef(b.type).name} (${st})`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  lines.push(counts.size ? `My buildings: ${[...counts].map(([k, n]) => `${n}x ${k}`).join(', ')}.` : 'I have no buildings yet.');
  if (f.researching) lines.push(`Researching ${f.researching}. Known techs: ${f.techs.join(', ') || 'none'}.`);
  if (s.events.length) lines.push(`Active events: ${s.events.map((e) => e.id).join(', ')}.`);
  const p = s.market.prices;
  lines.push(
    `Prices: gas $${(p['gas'] ?? 0).toFixed(2)}/MMBtu, GPU $${(p['gpu'] ?? 0).toFixed(2)}/GPU-hr, copper $${(p['copper'] ?? 0).toFixed(0)}/t, steel $${(p['steel'] ?? 0).toFixed(0)}/t, carbon $${s.market.carbonPrice.toFixed(0)}/t.`,
  );
  const rivals = s.firms.filter((x) => x.id !== 0 && x.alive).map((x) => `${x.name} ${x.vp.total} VP`);
  if (rivals.length) lines.push(`Rivals: ${rivals.join(', ')}.`);
  return lines.join('\n');
}
