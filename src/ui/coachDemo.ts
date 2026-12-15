// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// "Watch it play": a narrated live demo of the Begin here walkthrough. For each step the Chief of
// Staff opens the real panels, points at the numbers that matter (land allotment and price, costs,
// permit and build days, payback, the power price) and then does the step through normal commands.

import { investmentMemo, money, projectsText } from '../advisor/chief';
import { BState, bdef, buildCost, dateLabel, minBid, parcelName, permitDaysFor, type GameState } from '../sim';
import { suggestParcel, type CoachCtx } from './coachSteps';

export interface Beat {
  /** Narration shown in the coach card. */
  say?: string;
  /** Click this control, like a player would. */
  click?: string;
  /** Make this control glow. */
  highlight?: string;
  /** Point the camera at a tile. */
  center?: [number, number];
  /** Do something in the game (skipped by "Show me"). */
  run?: () => void;
  /** Closes a panel the beat opened (skipped by "Show me", which leaves it open for you). */
  close?: boolean;
  wait: number;
}

const firstHall = (s: GameState) => s.buildings.find((b) => b.firm === 0 && !!bdef(b.type).hall);

function card(s: GameState, type: string): string {
  const def = bdef(type);
  const f = s.firms[0]!;
  const c = buildCost(s, f, def);
  return `${def.name}: ${money(c.total)} (${money(c.cash)} equipment + ${money(c.materials)} materials at today's prices), ${permitDaysFor(s, f, def)} days of permits, then ${def.buildDays} days to build.`;
}

export const DEMOS: ((s: GameState, ctx: CoachCtx) => Beat[])[] = [
  // 0 welcome
  () => [{ say: 'Watch me play the first build. I will open each panel and show you the numbers I look at.', wait: 2600 }],
  // 1 buy land
  (s, ctx) => {
    const p = suggestParcel(s);
    if (!p) return [{ say: 'No affordable parcel right now.', wait: 1500 }];
    const others = s.parcels.filter((x) => x.owner === -1).length;
    return [
      { say: `First, land. Opening the Land office: ${others} parcels are for sale.`, click: '[data-testid=win-land]', wait: 2200 },
      { say: `I look at the grid allotment first: it is how many MW a site may draw or sell. Parcel ${parcelName(p)} has ${p.gridMW} MW.`, center: [p.x0 + 4, p.y0 + 4], wait: 2800 },
      { say: `Its price: the minimum bid is ${money(minBid(p))}. Land near the town grows dearer as the city spreads, so good land is worth buying early.`, wait: 2800 },
      { say: 'Placing the bid. Auctions close after a few days; rivals can outbid me.', run: () => void ctx.game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) }), wait: 2000 },
      { click: '[data-testid=win-land]', close: true, wait: 700 },
    ];
  },
  // 2 substation
  (s) => [
    { say: 'Now a connection. Opening the Grid tools.', click: '[data-testid=cat-infra]', wait: 1600 },
    { say: `${card(s, 'substation')} One substation connects up to 200 MW of the parcel's allotment.`, highlight: '[data-build=substation]', wait: 3400 },
    { say: 'Placing it on my parcel, touching the road.', wait: 600 },
  ],
  // 3 data hall
  (s) => {
    const m = investmentMemo(s, 'hall_air');
    return [
      { say: 'What should earn the money? Let me run the numbers on an air-cooled data hall.', wait: 2000 },
      { say: `${money(m.capex)} all-in, online about ${m.timeline.onlineDate} (${m.timeline.permitDays} days of permits + ${m.timeline.buildDays} to build). Once leased: ${money(m.net)} a year, payback ${m.paybackYears?.toFixed(1) ?? 'n/a'} years.`, wait: 3800 },
      { say: 'Good enough. Opening Compute.', click: '[data-testid=cat-datacenter]', wait: 1400 },
      { say: card(s, 'hall_air'), highlight: '[data-build=hall_air]', wait: 3000 },
    ];
  },
  // 4 cooling
  (s) => [
    { say: `Servers turn every watt into heat. ${card(s, 'cool_dry')} It removes 40 MW of heat with fans, no water.`, highlight: '[data-build=cool_dry]', wait: 3400 },
  ],
  // 5 start the clock
  () => [
    { click: '[data-testid=cat-datacenter]', close: true, wait: 500 },
    { say: 'Everything is ordered. Starting the clock: one tick is one game hour.', highlight: '[data-testid=speed-2]', wait: 1800 },
  ],
  // 6 watch it come online
  (s) => {
    const h = firstHall(s);
    return [
      { say: `Timelines: ${projectsText(s).split('\n').slice(0, 3).join(' ')}`, wait: 3800 },
      { say: h && h.state !== BState.On ? 'Skipping ahead while permits clear and crews build.' : 'The hall is running.', wait: 1600 },
    ];
  },
  // 7 power market
  (s) => [
    { say: 'Now the power market. Opening Power.', click: '[data-testid=win-power]', wait: 2000 },
    { say: `Power costs $${s.grid.price.toFixed(0)}/MWh right now, set by ${s.grid.marginalFuel}: the most expensive plant still needed sets the price for everyone. My hall pays it for every MWh it imports.`, wait: 4200 },
    { click: '[data-testid=win-power]', close: true, wait: 600 },
  ],
  // 8 tenants
  (s) => [{ say: `Waiting for tenants to sign leases. It is ${dateLabel(s.tick)}.`, wait: 1800 }],
];
