// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The Chief of Staff can act on the CEO's orders. A small, safe verb set is turned into ordinary game
// commands (the same ones clicks send), so every rule still applies: cash, permits, placement. Orders
// come from plain-language prompts (parsed here, no network) or from the AI's ACTIONS line, and are
// shown to the player for approval before they run unless "act without asking" is on.

import { CHIP, CHIPS, chipEconomics, chipPrice, gpuFleet, gpuRoom } from '../sim/gpus';
import { BUILDINGS, PARCEL_SIZE, TECHS, bdef, canBuild, derived, minBid, type GameState, type Parcel } from '../sim';
import type { Game } from '../game/controller';
import { findBuildingType, money } from './chief';

export type AgentAction =
  | { do: 'buy_land'; parcel?: number }
  | { do: 'build'; type: string; count?: number; parcel?: number }
  | { do: 'data_center'; size?: 'air' | 'liquid' | 'gpu' }
  | { do: 'research'; tech: string }
  | { do: 'speed'; speed: 0 | 1 | 2 | 3 }
  | { do: 'run'; days: number }
  | { do: 'ppa'; mw: number; months: number }
  | { do: 'loan'; amount: number }
  | { do: 'water_deal'; qty?: number; years?: number }
  | { do: 'ccs'; on: boolean }
  | { do: 'pact' }
  | { do: 'community'; amount: number }
  | { do: 'buy_gpus'; chip: string; count?: number }
  | { do: 'gpu_contract'; chip: string; months: number }
  | { do: 'open'; window: string };

const WINDOWS = ['land', 'power', 'finance', 'market', 'compute', 'trade', 'research', 'ops', 'town', 'goals', 'learn', 'system'];

export function describeAction(a: AgentAction): string {
  switch (a.do) {
    case 'buy_land':
      return a.parcel !== undefined ? `Buy parcel #${a.parcel}` : 'Buy the best affordable parcel with a big grid allotment';
    case 'build':
      return `Build ${a.count && a.count > 1 ? `${a.count}x ` : 'a '}${bdef(a.type).name}`;
    case 'data_center':
      return `Set up a ${a.size === 'gpu' ? 'AI compute' : a.size === 'liquid' ? 'liquid-cooled' : 'air-cooled'} data center (substation if needed, hall, cooling)`;
    case 'research':
      return `Research ${TECHS.find((t) => t.id === a.tech)?.name ?? a.tech}`;
    case 'speed':
      return a.speed === 0 ? 'Pause the clock' : `Set speed to ${'▶'.repeat(a.speed)}`;
    case 'run':
      return `Fast-forward ${a.days} days`;
    case 'ppa':
      return `Sign a fixed-price power contract: ${a.mw} MW for ${a.months} months`;
    case 'loan':
      return `Borrow ${money(a.amount)}`;
    case 'open':
      return `Open the ${a.window} window`;
    case 'water_deal':
      return `Offer the town a water supply deal${a.qty ? ` of ${a.qty} acre-feet a day` : ''} for ${a.years ?? 10} years`;
    case 'ccs':
      return a.on ? 'Switch on carbon capture at your fossil plants' : 'Switch off carbon capture';
    case 'pact':
      return 'Propose a footprint pact to every firm (cut plant emissions 30% for two years)';
    case 'community':
      return `Fund ${money(a.amount)} of housing, parks and schools`;
    case 'buy_gpus':
      return `Buy ${a.count ? a.count.toLocaleString('en-US') : 'as many'} ${CHIP[a.chip]?.short ?? a.chip}s${a.count ? '' : ' as fit the empty AI hall space'} and rent them out`;
    case 'gpu_contract':
      return `Put your ${CHIP[a.chip]?.short ?? a.chip}s on a ${a.months}-month rental contract`;
  }
}

/** The chip that earns the most per megawatt today. */
export function bestChip(s: GameState): string {
  let best = 'h100';
  let v = -1;
  for (const c of CHIPS) {
    const e = chipEconomics(s, c.id, s.firms[0]);
    if (e.perMWHour > v) {
      v = e.perMWHour;
      best = c.id;
    }
  }
  return best;
}

/** Unowned parcels worth buying: plenty of grid allotment, affordable, no river (floods). */
export function bestParcel(s: GameState): Parcel | undefined {
  const cash = s.firms[0]!.cash;
  const ok = s.parcels.filter((p) => p.owner === -1 && p.gridMW >= 40 && minBid(p) <= cash * 0.5 && p.type !== 'river');
  ok.sort((a, b) => b.gridMW - a.gridMW || minBid(a) - minBid(b));
  return ok[0];
}

/** First legal spot for `type` on any of the player's parcels, preferring parcels that already have a substation. */
export function findSpot(s: GameState, type: string, parcelId?: number): { x: number; y: number } | null {
  const mine = s.parcels.filter((p) => p.owner === 0 && (parcelId === undefined || p.id === parcelId));
  const withSub = (p: Parcel) => s.buildings.some((b) => b.firm === 0 && b.parcel === p.id && b.type === 'substation');
  mine.sort((a, b) => Number(withSub(b)) - Number(withSub(a)));
  for (const p of mine)
    for (let dy = 0; dy < PARCEL_SIZE; dy++)
      for (let dx = 0; dx < PARCEL_SIZE; dx++) if (canBuild(s, 0, type, p.x0 + dx, p.y0 + dy).ok) return { x: p.x0 + dx, y: p.y0 + dy };
  return null;
}

const WORD_NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

function amount(text: string): number | null {
  const m = text.match(/\$?\s*([\d.,]+)\s*(b|bn|billion|m|mm|million|k|thousand)?/i);
  if (!m) return null;
  let v = Number(m[1]!.replace(/,/g, ''));
  const u = (m[2] ?? '').toLowerCase();
  if (u.startsWith('b')) v *= 1e9;
  else if (u.startsWith('m')) v *= 1e6;
  else if (u.startsWith('k') || u.startsWith('t')) v *= 1e3;
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Turns an imperative prompt into actions. Several orders can be joined with "and", "then" or commas.
 * Returns null when the prompt is not an order (a question, or nothing recognised).
 */
export function parseOrders(s: GameState, text: string): AgentAction[] | null {
  const q = text.toLowerCase().trim();
  if (/^(what|why|how|when|where|who|which|is|are|do|does|should|can|could|would)\b/.test(q) || q.endsWith('?')) return null;
  const out: AgentAction[] = [];
  for (const part of q.split(/\s*(?:,|;|\band then\b|\bthen\b|\band\b)\s*/)) {
    if (!part) continue;
    if (/\b(pause|stop the clock)\b/.test(part)) out.push({ do: 'speed', speed: 0 });
    else if (/\b(fast.?forward|skip|run|advance)\b.*?(\d+)\s*(day|week|month|year)/.test(part)) {
      const m = part.match(/(\d+)\s*(day|week|month|year)/)!;
      const n = Number(m[1]);
      const mult = m[2] === 'week' ? 7 : m[2] === 'month' ? 30 : m[2] === 'year' ? 360 : 1;
      out.push({ do: 'run', days: Math.min(720, n * mult) });
    } else if (/\b(speed up|go faster|fastest|play|start the clock|unpause|resume)\b/.test(part)) out.push({ do: 'speed', speed: /fastest|speed up|faster/.test(part) ? 3 : 2 });
    else if (/\b(buy|purchase|acquire|get)\b.*\b(land|parcel|site|lot)\b/.test(part)) {
      const id = part.match(/#\s*(\d+)/);
      out.push(id ? { do: 'buy_land', parcel: Number(id[1]) } : { do: 'buy_land' });
    } else if (/\b(a100|h100|h200|b200|b300|gpu|chip|accelerator)s?\b/.test(part) && /\b(buy|purchase|order|get|add|fill)\b/.test(part)) {
      const chip = CHIPS.find((c) => part.includes(c.id))?.id ?? bestChip(s);
      const n = part.match(/(?<![a-z\d])(\d[\d,]*)\s*(k\b|thousand)?/);
      const count = n ? Number(n[1]!.replace(/,/g, '')) * (n[2] ? 1000 : 1) : undefined;
      out.push({ do: 'buy_gpus', chip, ...(count ? { count } : {}) });
    } else if (/\b(a100|h100|h200|b200|b300|gpu|chip)s?\b/.test(part) && /\b(contract|reserve|lock)\b/.test(part)) {
      const chip = CHIPS.find((c) => part.includes(c.id))?.id ?? gpuFleet(s, 0)[0]?.chip.id ?? 'h100';
      const m = Number(part.match(/(\d+)\s*month/)?.[1] ?? 0) || (Number(part.match(/(\d+)\s*year/)?.[1] ?? 0) * 12 || 12);
      out.push({ do: 'gpu_contract', chip, months: m <= 6 ? 6 : m <= 12 ? 12 : 24 });
    } else if (/\b(data ?cent(er|re)|campus)\b/.test(part) && /\b(set up|build|make|create|start|open)\b/.test(part)) {
      out.push({ do: 'data_center', size: /\bgpu|ai\b/.test(part) ? 'gpu' : /liquid/.test(part) ? 'liquid' : 'air' });
    } else if (/\b(build|place|construct|add|put)\b/.test(part)) {
      const type = findBuildingType(part);
      if (!type) continue;
      const n = part.match(/\b(\d+|a|an|one|two|three|four|five|six)\b/);
      const count = n ? (WORD_NUM[n[1]!] ?? Math.min(6, Number(n[1]) || 1)) : 1;
      out.push({ do: 'build', type, count });
    } else if (/\bresearch\b|\bstudy\b|\bunlock\b/.test(part)) {
      const t = TECHS.find((x) => part.includes(x.name.toLowerCase()) || part.includes(x.id.replace(/-/g, ' ')) || part.includes(x.id));
      if (t) out.push({ do: 'research', tech: t.id });
    } else if (/\b(ppa|fixed.?price|power contract|lock in)\b/.test(part)) {
      const mw = Number(part.match(/(\d+)\s*mw/)?.[1] ?? 0) || Math.max(10, Math.round(s.firms[0]!.live.importMW));
      const months = Number(part.match(/(\d+)\s*month/)?.[1] ?? 0) || (Number(part.match(/(\d+)\s*year/)?.[1] ?? 0) * 12 || 24);
      out.push({ do: 'ppa', mw, months: Math.max(6, Math.min(120, months)) });
    } else if (/\bwater\b.*\b(deal|contract|supply|sell)\b|\b(deal|contract|supply|sell)\b.*\bwater\b/.test(part)) {
      const qty = Number(part.match(/(\d+)\s*(acre|af)/)?.[1] ?? 0) || undefined;
      const years = Number(part.match(/(\d+)\s*year/)?.[1] ?? 0) || 10;
      out.push({ do: 'water_deal', qty, years });
    } else if (/\b(borrow|loan|take out)\b/.test(part)) {
      const v = amount(part);
      if (v) out.push({ do: 'loan', amount: v });
    } else if (/\bopen\b/.test(part)) {
      const w = WINDOWS.find((x) => part.includes(x));
      if (w) out.push({ do: 'open', window: w });
    }
  }
  return out.length ? out : null;
}

/** Validates actions from the AI's ACTIONS line (untrusted JSON) into the safe verb set. */
export function sanitizeActions(raw: unknown): AgentAction[] {
  if (!Array.isArray(raw)) return [];
  const out: AgentAction[] = [];
  for (const r of raw.slice(0, 8)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    switch (o['do']) {
      case 'buy_land':
        out.push(typeof o['parcel'] === 'number' ? { do: 'buy_land', parcel: o['parcel'] } : { do: 'buy_land' });
        break;
      case 'build':
        if (typeof o['type'] === 'string' && BUILDINGS.some((b) => b.id === o['type'])) out.push({ do: 'build', type: o['type'], count: Math.max(1, Math.min(6, Number(o['count']) || 1)) });
        break;
      case 'data_center':
        out.push({ do: 'data_center', size: o['size'] === 'gpu' || o['size'] === 'liquid' ? o['size'] : 'air' });
        break;
      case 'research':
        if (typeof o['tech'] === 'string' && TECHS.some((t) => t.id === o['tech'])) out.push({ do: 'research', tech: o['tech'] });
        break;
      case 'speed': {
        const sp = Number(o['speed']);
        if (sp === 0 || sp === 1 || sp === 2 || sp === 3) out.push({ do: 'speed', speed: sp });
        break;
      }
      case 'run':
        out.push({ do: 'run', days: Math.max(1, Math.min(720, Number(o['days']) || 1)) });
        break;
      case 'ppa':
        out.push({ do: 'ppa', mw: Math.max(1, Math.min(2000, Number(o['mw']) || 10)), months: Math.max(6, Math.min(120, Number(o['months']) || 24)) });
        break;
      case 'loan':
        if (Number(o['amount']) > 0) out.push({ do: 'loan', amount: Number(o['amount']) });
        break;
      case 'open':
        if (typeof o['window'] === 'string' && WINDOWS.includes(o['window'])) out.push({ do: 'open', window: o['window'] });
        break;
      case 'water_deal':
        out.push({ do: 'water_deal', qty: Number(o['qty']) > 0 ? Number(o['qty']) : undefined, years: Math.max(1, Math.min(20, Number(o['years']) || 10)) });
        break;
      case 'ccs':
        out.push({ do: 'ccs', on: o['on'] !== false });
        break;
      case 'pact':
        out.push({ do: 'pact' });
        break;
      case 'community':
        if (Number(o['amount']) > 0) out.push({ do: 'community', amount: Math.min(50e6, Number(o['amount'])) });
        break;
      case 'buy_gpus':
        if (typeof o['chip'] === 'string' && CHIP[o['chip']]) out.push({ do: 'buy_gpus', chip: o['chip'], ...(Number(o['count']) > 0 ? { count: Math.min(20000, Math.floor(Number(o['count']))) } : {}) });
        break;
      case 'gpu_contract':
        if (typeof o['chip'] === 'string' && CHIP[o['chip']]) out.push({ do: 'gpu_contract', chip: o['chip'], months: Number(o['months']) <= 6 ? 6 : Number(o['months']) <= 12 ? 12 : 24 });
        break;
    }
  }
  return out;
}

/** Pulls `ACTIONS: [...]` off the end of an AI answer. */
export function splitAiActions(answer: string): { text: string; actions: AgentAction[] } {
  const m = answer.match(/ACTIONS:\s*(\[[\s\S]*\])\s*$/);
  if (!m) return { text: answer, actions: [] };
  let actions: AgentAction[];
  try {
    actions = sanitizeActions(JSON.parse(m[1]!));
  } catch {
    actions = [];
  }
  return { text: answer.slice(0, m.index).trim(), actions };
}

/** When true, orders play out on screen: sounds, effects, toasts and the camera flies to each project. */
let liveMode = false;

function build(game: Game, type: string, parcel?: number): string {
  const spot = findSpot(game.state, type, parcel);
  if (!spot) return game.state.parcels.some((p) => p.owner === 0) ? `No free spot for a ${bdef(type).name} on your land (it must touch a road or your buildings).` : 'Buy land first.';
  if (liveMode) game.renderer?.centerOn(spot.x + bdef(type).w / 2, spot.y + bdef(type).h / 2);
  const r = game.exec({ t: 'build', firm: 0, type, x: spot.x, y: spot.y }, !liveMode);
  return r.msg || (r.ok ? `${bdef(type).name} placed.` : 'Could not build.');
}

/** Runs actions through normal game commands. Returns one line per action. */
export function runActions(game: Game, actions: AgentAction[], openWin?: (id: string) => void, opts?: { live?: boolean }): { ok: boolean; msg: string }[] {
  liveMode = !!opts?.live;
  try {
    return runActionsInner(game, actions, openWin);
  } finally {
    liveMode = false;
  }
}

function runActionsInner(game: Game, actions: AgentAction[], openWin?: (id: string) => void): { ok: boolean; msg: string }[] {
  const res: { ok: boolean; msg: string }[] = [];
  const add = (ok: boolean, msg: string) => res.push({ ok, msg });
  for (const a of actions) {
    const s = game.state;
    switch (a.do) {
      case 'buy_land': {
        const p = a.parcel !== undefined ? s.parcels[a.parcel] : bestParcel(s);
        if (!p) {
          add(false, 'No affordable parcel with a good grid allotment right now.');
          break;
        }
        if (p.listing && p.owner > 0) {
          const r = game.exec({ t: 'buyListing', firm: 0, parcel: p.id }, !liveMode);
          add(r.ok, r.msg);
          break;
        }
        const r = game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }, !liveMode);
        add(r.ok, r.msg || `Bid ${money(minBid(p))} on parcel #${p.id} (${p.gridMW} MW allotment).`);
        if (r.ok && game.renderer) game.renderer.centerOn(p.x0 + PARCEL_SIZE / 2, p.y0 + PARCEL_SIZE / 2);
        break;
      }
      case 'build':
        for (let i = 0; i < (a.count ?? 1); i++) {
          const msg = build(game, a.type, a.parcel);
          add(!/^No |first|Not |cannot|Could not/i.test(msg), msg);
        }
        break;
      case 'data_center': {
        const hall = a.size === 'gpu' ? 'hall_gpu' : a.size === 'liquid' ? 'hall_liquid' : 'hall_air';
        if (!s.parcels.some((p) => p.owner === 0)) {
          const p = bestParcel(s);
          if (p) {
            const r = game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }, true);
            add(r.ok, r.msg || `Bought parcel #${p.id}.`);
          }
        }
        const hasSub = s.buildings.some((b) => b.firm === 0 && b.type === 'substation');
        if (!hasSub) add(true, build(game, 'substation'));
        add(true, build(game, hall));
        add(true, build(game, a.size === 'gpu' ? 'cool_evap' : 'cool_dry'));
        break;
      }
      case 'research': {
        const r = game.exec({ t: 'research', firm: 0, tech: a.tech }, true);
        add(r.ok, r.msg || `Researching ${a.tech}.`);
        break;
      }
      case 'speed':
        game.setSpeed(a.speed);
        add(true, a.speed === 0 ? 'Paused.' : `Speed ${a.speed}.`);
        break;
      case 'run':
        game.fastForward(a.days * 24);
        add(true, `Fast-forwarded ${a.days} days.`);
        break;
      case 'ppa': {
        const r = game.exec({ t: 'ppa', firm: 0, mw: a.mw, months: a.months }, true);
        add(r.ok, r.msg);
        break;
      }
      case 'loan': {
        const r = game.exec({ t: 'loan', firm: 0, amount: a.amount }, true);
        add(r.ok, r.msg || `Borrowed ${money(a.amount)}.`);
        break;
      }
      case 'open':
        openWin?.(a.window);
        add(true, `Opened ${a.window}.`);
        break;
      case 'ccs': {
        const r = game.exec({ t: 'ccs', firm: 0, on: a.on }, true);
        add(r.ok, r.msg || (a.on ? 'Carbon capture is on.' : 'Carbon capture is off.'));
        break;
      }
      case 'pact': {
        const r = game.exec({ t: 'pact', firm: 0 }, true);
        add(r.ok, r.msg || 'Pact proposed.');
        break;
      }
      case 'community': {
        const r = game.exec({ t: 'community', firm: 0, amount: a.amount }, true);
        add(r.ok, r.msg || `Funded ${money(a.amount)} of town projects.`);
        break;
      }
      case 'buy_gpus': {
        const def = CHIP[a.chip]!;
        const room = gpuRoom(s, 0);
        const price = chipPrice(s, a.chip);
        const fit = Math.floor((room.free * 1000) / def.kw);
        const n = a.count ?? Math.min(fit, def.maxOrder, Math.floor(Math.max(0, s.firms[0]!.cash - 40e6) / price));
        if (n <= 0) {
          add(false, room.cap <= 0 ? 'Build an AI compute hall first: chips need its power and cooling.' : room.free <= 0 ? 'The AI halls are full: build another AI compute hall first.' : 'Not enough cash for even one chip after keeping a reserve.');
          break;
        }
        const r = game.exec({ t: 'buyGpus', firm: 0, chip: a.chip, qty: n }, !liveMode);
        add(r.ok, r.msg);
        if (r.ok) openWin?.('compute');
        break;
      }
      case 'gpu_contract': {
        const r = game.exec({ t: 'gpuContract', firm: 0, chip: a.chip, months: a.months }, true);
        add(r.ok, r.msg);
        break;
      }
      case 'water_deal': {
        const made = derived(s)[0]?.desalAF ?? 0;
        const r = game.exec({ t: 'waterDeal', firm: 0, qtyDay: a.qty ?? Math.floor(made * 0.8), months: (a.years ?? 10) * 12 }, true);
        add(r.ok, r.msg);
        break;
      }
    }
  }
  return res;
}

/** The verbs the AI may use, for its system prompt. */
export const ACTION_GUIDE = `If (and only if) the CEO asks you to DO something in the game, end your answer with one line:
ACTIONS: [ ...json objects... ]
using only these verbs (they are shown to the CEO for approval, then run through the game's normal rules):
{"do":"buy_land"} or {"do":"buy_land","parcel":12}
{"do":"build","type":"<building id>","count":1}  building ids: ${BUILDINGS.map((b) => b.id).join(', ')}
{"do":"data_center","size":"air"|"liquid"|"gpu"}  (substation if needed + hall + cooling)
{"do":"research","tech":"<tech id>"}  tech ids: ${TECHS.map((t) => t.id).join(', ')}
{"do":"water_deal","qty":40,"years":10}  (sell desalinated water to the town)
{"do":"ccs","on":true}  (carbon capture on fossil plants, after research)   {"do":"pact"}  (footprint pact)   {"do":"community","amount":5000000}
{"do":"buy_gpus","chip":"a100"|"h100"|"h200"|"b200"|"b300","count":2000}  (own chips in your AI compute halls, rented by the GPU-hour; omit count to fill the empty space)
{"do":"gpu_contract","chip":"h100","months":6|12|24}  (lock a rental contract, 5-15% below spot, always busy)
{"do":"speed","speed":0-3}   {"do":"run","days":30}   {"do":"ppa","mw":50,"months":24}   {"do":"loan","amount":50000000}   {"do":"open","window":"power"}
Never invent other verbs. Leave the ACTIONS line out for questions.`;
