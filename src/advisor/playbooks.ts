// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Goal playbooks: when the CEO says "fix the global footprint", "raise opinion", "make more money",
// "stop the blackouts" or "grow the town", the Chief of Staff diagnoses the situation with the game's
// own numbers, writes a short game plan, and proposes the orders to carry it out (run after approval).

import { BAL, BUILDINGS, TECHS, bdef, derived, type GameState } from '../sim';
import { bestParcel, findSpot, type AgentAction } from './actions';
import { bestBets, investmentMemo, money } from './chief';

export interface Playbook {
  goal: string;
  plan: string;
  actions: AgentAction[];
}

type Extra = AgentAction;

function techName(id: string): string {
  return TECHS.find((t) => t.id === id)?.name ?? id;
}

function canResearch(s: GameState, id: string): boolean {
  const f = s.firms[0]!;
  const t = TECHS.find((x) => x.id === id);
  return !!t && !f.techs.includes(id) && f.researching !== id && t.requires.every((r) => f.techs.includes(r));
}

function footprint(s: GameState): Playbook {
  const f = s.firms[0]!;
  const d = derived(s)[0]!;
  const fp = s.footprint;
  const total = s.firms.reduce((a, x) => a + x.stats.emissionsT, 0);
  const share = total > 0 ? f.stats.emissionsT / total : 0;
  const spare = f.cash - Math.max(40e6, f.cash * 0.12);
  const lines: string[] = [
    `The Global Footprint is ${fp.value.toFixed(0)} (elevated at ${BAL.footprint.elevated}, critical at ${BAL.footprint.critical}${fp.criticalDays > 0 ? `; critical for ${Math.floor(fp.criticalDays)} of ${BAL.footprint.catastropheDays} days` : ''}). You cause ${(share * 100).toFixed(0)}% of firms' emissions; the region's own fossil plants add the rest. Carbon costs $${s.market.carbonPrice.toFixed(0)}/t.`,
    'Plan:',
  ];
  const actions: Extra[] = [];
  const hasCcsTech = !!d.fx.ccs;
  if (d.fossilMW > 0 && hasCcsTech && !f.ccsOn) {
    lines.push(`1. Switch on carbon capture at your ${d.fossilMW.toFixed(0)} MW of fossil plants (captures most of their CO2 at some cost in output).`);
    actions.push({ do: 'ccs', on: true });
  }
  if (!hasCcsTech && canResearch(s, 'ccs')) {
    lines.push(`${actions.length + 1}. Research ${techName('ccs')}: it unlocks capture on fossil plants and Direct air capture plants.`);
    actions.push({ do: 'research', tech: 'ccs' });
  }
  if (hasCcsTech && bdef('dac').capex < spare && findSpot(s, 'dac')) {
    lines.push(`${actions.length + 1}. Build a Direct air capture plant: removes about 180 kt of CO2 a year (${money(investmentMemo(s, 'dac').capex)}). Run it on clean power or it emits much of what it captures.`);
    actions.push({ do: 'build', type: 'dac', count: 1 });
  }
  const clean = bestBets(s, 8).find((m) => bdef(m.type).clean && m.capex < spare && findSpot(s, m.type));
  if (clean) {
    lines.push(`${actions.length + 1}. Add clean power: ${clean.name} (${money(clean.capex)}, online ${clean.timeline.onlineDate}). Every clean MWh you make displaces a fossil one on the grid.`);
    actions.push({ do: 'build', type: clean.type, count: 1 });
  } else if (spare > 20e6 && findSpot(s, 'solar')) {
    lines.push(`${actions.length + 1}. Add a Solar farm: cheap, fast to permit, zero emissions.`);
    actions.push({ do: 'build', type: 'solar', count: 1 });
  }
  lines.push(`${actions.length + 1}. Propose a footprint pact: every firm cuts plant emissions 30% for two years. Rivals who care about the footprint accept.`);
  actions.push({ do: 'pact' });
  if (d.procs.some((b) => bdef(b.type).id === 'gaswell') && canResearch(s, 'methane-capture')) {
    lines.push(`${actions.length + 1}. Research ${techName('methane-capture')}: your gas wells leak methane.`);
    actions.push({ do: 'research', tech: 'methane-capture' });
  }
  lines.push('Why it matters: above 60, smog alerts slow everyone and the carbon price climbs; 240 days above 80 ends the game, and the biggest clean-energy investor wins.');
  return { goal: 'Lower the Global Footprint', plan: lines.join('\n'), actions };
}

function opinion(s: GameState): Playbook {
  const f = s.firms[0]!;
  const d = derived(s)[0]!;
  const spare = f.cash - Math.max(40e6, f.cash * 0.12);
  const lines = [`Public opinion of you is ${f.opinion.toFixed(0)}/100. Below 30 permits take twice as long; below 15 they freeze. Town services you run: ${d.services.length} of 6.`, 'Plan:'];
  const actions: Extra[] = [];
  const order = ['communitycenter', 'firestation', 'school', 'watertreatment', 'busdepot', 'hospital'];
  for (const t of order) {
    if (actions.length >= 3) break;
    const def = bdef(t);
    if (d.services.includes(def.service!) || def.capex > spare * 0.5 || !findSpot(s, t)) continue;
    lines.push(`${actions.length + 1}. Build a ${def.name} (${money(def.capex)}): about +${def.opinion} opinion and faster town growth.`);
    actions.push({ do: 'build', type: t, count: 1 });
  }
  if (spare > 25e6) {
    lines.push(`${actions.length + 1}. Fund $5M of housing, parks and schools: an immediate boost that fades slowly.`);
    actions.push({ do: 'community', amount: 5e6 });
  }
  lines.push('Also: keep polluting plants away from the town, avoid blackouts, and a cleaner mix helps.');
  return { goal: 'Raise public opinion', plan: lines.join('\n'), actions };
}

function profit(s: GameState): Playbook {
  const f = s.firms[0]!;
  const spare = f.cash - Math.max(40e6, f.cash * 0.12);
  const bets = bestBets(s, 6).filter((m) => m.npv10 > 0);
  const lines = [`Cash ${money(f.cash)}. The best projects at today's prices, by 10-year NPV:`];
  const actions: Extra[] = [];
  if (!s.parcels.some((p) => p.owner === 0) && bestParcel(s)) {
    lines.push('1. Buy land with a big grid allotment first.');
    actions.push({ do: 'buy_land' });
  }
  for (const m of bets.slice(0, 3)) {
    const fits = m.capex < spare && findSpot(s, m.type);
    lines.push(`- ${m.name}: ${money(m.capex)}, ${money(m.net)} a year, payback ${m.paybackYears!.toFixed(1)} years${fits ? '' : ' (needs more cash or land)'}`);
    if (fits && actions.filter((a) => a.do === 'build').length < 2) actions.push(bdef(m.type).hall ? { do: 'data_center', size: bdef(m.type).hall!.class } : { do: 'build', type: m.type, count: 1 });
  }
  if (f.ppaMW <= 0 && f.live.importMW > 25) {
    lines.push(`- Lock in power: you import ${f.live.importMW.toFixed(0)} MW at the hourly price; a fixed-price contract removes price spikes.`);
    actions.push({ do: 'ppa', mw: Math.round(f.live.importMW * 0.8), months: 24 });
  }
  return { goal: 'Make more money', plan: lines.join('\n'), actions };
}

function reliability(s: GameState): Playbook {
  const f = s.firms[0]!;
  const lines = [`Load ${f.live.loadMW.toFixed(0)} MW, grid connection ${f.live.gridCapMW.toFixed(0)} MW, own generation ${f.live.genMW.toFixed(0)} MW${f.live.shedMW > 0.5 ? `, ${f.live.shedMW.toFixed(0)} MW being cut` : ''}.`, 'Plan:'];
  const actions: Extra[] = [];
  const unconnected = s.parcels.filter((p) => p.owner === 0).find((p) => !s.buildings.some((b) => b.firm === 0 && b.parcel === p.id && b.type === 'substation'));
  if (unconnected) {
    lines.push(`1. Connect parcel #${unconnected.id} with a substation.`);
    actions.push({ do: 'build', type: 'substation', count: 1, parcel: unconnected.id });
  }
  if (findSpot(s, 'battery')) {
    lines.push(`${actions.length + 1}. Battery storage rides through dips and evening peaks.`);
    actions.push({ do: 'build', type: 'battery', count: 1 });
  }
  if (findSpot(s, 'gaspeaker')) {
    lines.push(`${actions.length + 1}. A gas peaker covers the rare tight hours on site.`);
    actions.push({ do: 'build', type: 'gaspeaker', count: 1 });
  }
  return { goal: 'Stop blackouts and power shortages', plan: lines.join('\n'), actions };
}

function protect(s: GameState): Playbook {
  const f = s.firms[0]!;
  const lines = ['Threats: cyberattacks (on your halls, or the whole grid), solar storms and electromagnetic pulses, hurricanes, floods, wildfires, tornadoes, hail and earthquakes.', 'Plan:'];
  const actions: Extra[] = [];
  const mine = s.buildings.filter((b) => b.firm === 0);
  if (!mine.some((b) => b.type === 'soc') && findSpot(s, 'soc')) {
    lines.push(`${actions.length + 1}. Security operations center (${money(bdef('soc').capex)}): cyberattacks do 60% less harm.`);
    actions.push({ do: 'build', type: 'soc', count: 1 });
  }
  if (!f.techs.includes('cyber-defense') && canResearch(s, 'cyber-defense')) {
    lines.push(`${actions.length + 1}. Research ${techName('cyber-defense')}: another 25% off cyber harm.`);
    actions.push({ do: 'research', tech: 'cyber-defense' });
  }
  if (!mine.some((b) => b.type === 'hardening') && findSpot(s, 'hardening')) {
    lines.push(`${actions.length + 1}. Grid hardening yard (${money(bdef('hardening').capex)}): spare transformers and surge blockers; solar storms and EMPs do 35% less damage.`);
    actions.push({ do: 'build', type: 'hardening', count: 1 });
  }
  if (!f.techs.includes('emp-shielding') && canResearch(s, 'emp-shielding') && !actions.some((a) => a.do === 'research')) {
    lines.push(`${actions.length + 1}. Research ${techName('emp-shielding')}: 60% less solar-storm and EMP damage.`);
    actions.push({ do: 'research', tech: 'emp-shielding' });
  }
  if (!mine.some((b) => b.type === 'battery') && findSpot(s, 'battery')) {
    lines.push(`${actions.length + 1}. Battery storage keeps critical loads up while the grid recovers.`);
    actions.push({ do: 'build', type: 'battery', count: 1 });
  }
  if (!derived(s)[0]!.services.includes('fire') && findSpot(s, 'firestation')) {
    lines.push(`${actions.length + 1}. A Fire station cuts storm, fire and flood damage by 30% and the town likes it.`);
    actions.push({ do: 'build', type: 'firestation', count: 1 });
  }
  lines.push('Where you build matters too: avoid river parcels (floods) and forest (wildfire) for critical sites.');
  return { goal: 'Protect the grid, data centers and systems', plan: lines.join('\n'), actions };
}

function town(s: GameState): Playbook {
  const p = opinion(s);
  return { goal: 'Grow the town', plan: `The town grows with reliable power, jobs and goodwill; every town service also speeds growth.\n${p.plan}`, actions: p.actions };
}

const GOALS: [RegExp, (s: GameState) => Playbook][] = [
  [/protect|secur|cyber|hack|ransom|emp\b|solar storm|disaster|resilien|harden|defend/, protect],
  [/footprint|emission|carbon|pollut|climate|co2|smog|clean (up|energy)|go green|decarboni/, footprint],
  [/opinion|reputation|goodwill|protest|community|engage|town (likes|hates)|permits? (are )?slow/, opinion],
  [/blackout|outage|shortage|reliab|curtail|power cut|not enough power|trip/, reliability],
  [/grow the (town|city)|town grow|city grow|population/, town],
  [/money|profit|revenue|cash|earn|returns?|rich|income|grow (the )?(business|company)|win/, profit],
];

/** A goal-level request ("fix X", "improve Y", "what's the plan for Z"). Null when it is not one. */
export function playbookFor(s: GameState, text: string): Playbook | null {
  const q = text.toLowerCase();
  if (!/\b(fix|lower|reduce|cut|improve|raise|boost|increase|help|plan|strategy|deal with|solve|stop|handle|grow|make|get|win|address|tackle)\b/.test(q)) return null;
  for (const [re, fn] of GOALS) if (re.test(q)) return fn(s);
  return null;
}

/** Ids the playbooks may build, for tests. */
export const PLAYBOOK_TYPES = BUILDINGS.map((b) => b.id);
