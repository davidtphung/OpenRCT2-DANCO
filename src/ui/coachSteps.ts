// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The guided first build ("Begin here"). Each step says what to do, which control to highlight,
// where to point the camera, when it is done, and how to do it for the player if they are stuck.
// Actions go through the same commands as clicks (game.exec), so nothing here bypasses the rules.

import { BState, bdef, canBuild, minBid, PARCEL_SIZE, type GameState, type Parcel } from '../sim';
import type { Game } from '../game/controller';

export interface CoachCtx {
  game: Game;
  openWins: string[];
  openWin: (id: string) => void;
}

export interface CoachStep {
  title: string;
  text: (s: GameState) => string;
  /** CSS selectors to highlight, first visible wins. */
  targets?: string[];
  /** Tile to centre the camera on. */
  focus?: (s: GameState) => [number, number] | null;
  done: (s: GameState, ctx: CoachCtx) => boolean;
  /** "Do it for me": performs the step through normal commands. Returns a message on failure. */
  auto?: (s: GameState, ctx: CoachCtx) => string | void;
  /** Steps with no game condition advance with a Next button. */
  manual?: boolean;
}

const mine = (s: GameState) => s.buildings.filter((b) => b.firm === 0);
const has = (s: GameState, pred: (type: string) => boolean) => mine(s).some((b) => pred(b.type));
const ownedParcel = (s: GameState): Parcel | undefined => s.parcels.find((p) => p.owner === 0);
const firstHall = (s: GameState) => mine(s).find((b) => !!bdef(b.type).hall);

/** A good first parcel: unowned, plenty of grid allotment, affordable, close to the town. */
export function suggestParcel(s: GameState): Parcel | undefined {
  const cash = s.firms[0]!.cash;
  const town = s.parcels.filter((p) => p.owner === -2);
  const tx = town.length ? town.reduce((a, p) => a + p.x0, 0) / town.length : 32;
  const ty = town.length ? town.reduce((a, p) => a + p.y0, 0) / town.length : 32;
  const ok = s.parcels.filter((p) => p.owner === -1 && p.gridMW >= 60 && minBid(p) <= cash * 0.4 && p.type !== 'river');
  ok.sort((a, b) => b.gridMW - a.gridMW || Math.hypot(a.x0 - tx, a.y0 - ty) - Math.hypot(b.x0 - tx, b.y0 - ty));
  return ok[0];
}

function centre(p: Parcel | undefined): [number, number] | null {
  return p ? [p.x0 + PARCEL_SIZE / 2, p.y0 + PARCEL_SIZE / 2] : null;
}

/** Places a building at the first legal spot on the player's parcel. */
function placeOnParcel(s: GameState, ctx: CoachCtx, type: string): string | void {
  const p = ownedParcel(s);
  if (!p) return 'Buy a parcel first.';
  for (let dy = 0; dy < PARCEL_SIZE; dy++) {
    for (let dx = 0; dx < PARCEL_SIZE; dx++) {
      if (canBuild(s, 0, type, p.x0 + dx, p.y0 + dy).ok) {
        const r = ctx.game.exec({ t: 'build', firm: 0, type, x: p.x0 + dx, y: p.y0 + dy });
        return r.ok ? undefined : r.msg;
      }
    }
  }
  return `No free spot on your parcel for a ${bdef(type).name}.`;
}

export const COACH: CoachStep[] = [
  {
    title: 'Welcome to Powered Land',
    text: () =>
      'You run an energy company. In the next few minutes you will buy land with a grid connection, connect it, build a data centre that earns rent from tenants, and watch it come online. Each step highlights what to press. Stuck? Press "Do it for me".',
    manual: true,
    done: () => false,
  },
  {
    title: '1. Buy powered land',
    text: (s) => {
      const p = suggestParcel(s);
      return `Land is sold in parcels. The number that matters most is the grid allotment: how many MW the site may exchange with the grid. Open the Land office and buy a parcel${p ? ` (a good one is highlighted: ${p.gridMW} MW allotment)` : ''}. Clicking a parcel on the map works too.`;
    },
    targets: ['[data-testid=win-land]', '[data-testid=hud-more]'],
    focus: (s) => centre(ownedParcel(s) ?? suggestParcel(s)),
    done: (s) => !!ownedParcel(s),
    auto: (s, ctx) => {
      const p = suggestParcel(s);
      if (!p) return 'No affordable parcel right now.';
      const r = ctx.game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: minBid(p) });
      return r.ok ? undefined : r.msg;
    },
  },
  {
    title: '2. Connect it with a substation',
    text: () =>
      'Your parcel exchanges power with the grid only through a substation. Open the Grid tools, pick Substation, and place it on your parcel touching the road (one substation carries 200 MW).',
    targets: ['[data-build=substation]', '[data-testid=cat-infra]'],
    focus: (s) => centre(ownedParcel(s)),
    done: (s) => has(s, (t) => t === 'substation'),
    auto: (s, ctx) => placeOnParcel(s, ctx, 'substation'),
  },
  {
    title: '3. Build a data hall',
    text: () =>
      'Data halls are racks of servers that tenants rent by the megawatt: a steady, valuable load. Open Compute, pick the air-cooled Data hall, and place it next to your substation.',
    targets: ['[data-build=hall_air]', '[data-testid=cat-datacenter]'],
    focus: (s) => centre(ownedParcel(s)),
    done: (s) => has(s, (t) => !!bdef(t).hall),
    auto: (s, ctx) => placeOnParcel(s, ctx, 'hall_air'),
  },
  {
    title: '4. Add cooling',
    text: () =>
      'Servers turn every watt into heat. Without cooling they throttle or trip. In Compute, pick the Dry cooler yard (fans, no water) and place it beside the hall.',
    targets: ['[data-build=cool_dry]', '[data-testid=cat-datacenter]'],
    focus: (s) => centre(ownedParcel(s)),
    done: (s) => has(s, (t) => !!bdef(t).cooling),
    auto: (s, ctx) => placeOnParcel(s, ctx, 'cool_dry'),
  },
  {
    title: '5. Start the clock',
    text: () => 'Nothing happens while the game is paused. Press a speed button (or Space). One tick is one game hour.',
    targets: ['[data-testid=speed-2]', '[data-testid=speed-1]'],
    done: (s, ctx) => ctx.game.speed > 0 || s.tick > 24,
    auto: (_s, ctx) => {
      ctx.game.setSpeed(2);
    },
  },
  {
    title: '6. Watch it come online',
    text: (s) => {
      const h = firstHall(s);
      if (!h) return 'Your hall is not on the map yet.';
      const stage = h.state === BState.Permit ? `waiting for its permit (${Math.ceil(h.days)} days left)` : h.state === BState.Build ? `under construction (${Math.ceil(h.days)} days left)` : 'online';
      return `Every building needs a permit, then trucks bring materials and crews build it. Your data hall is ${stage}. Speed up the clock, or press "Do it for me" to skip ahead.`;
    },
    targets: ['[data-testid=speed-3]'],
    focus: (s) => centre(ownedParcel(s)),
    done: (s) => firstHall(s)?.state === BState.On,
    auto: (_s, ctx) => {
      for (let i = 0; i < 60 && firstHall(ctx.game.state)?.state !== BState.On; i++) ctx.game.fastForward(24 * 5);
    },
  },
  {
    title: '7. Read the power market',
    text: () =>
      'Open Power. The chart stacks every source against demand; the most expensive plant needed sets the price for everyone (the merit order). Your hall pays that price for the power it imports.',
    targets: ['[data-testid=win-power]', '[data-testid=hud-more]'],
    done: (_s, ctx) => ctx.openWins.includes('power'),
    auto: (_s, ctx) => ctx.openWin('power'),
  },
  {
    title: '8. Your first tenants',
    text: (s) => {
      const leased = Object.values(s.firms[0]!.leasedMW).reduce((a, v) => a + v, 0);
      return leased > 0.1
        ? `Tenants are leasing ${leased.toFixed(1)} MW of your hall. That is your first income from powered land!`
        : 'Tenants sign leases over the next days once the hall is online and cooled. Let the clock run.';
    },
    targets: ['[data-testid=speed-3]'],
    done: (s) => Object.values(s.firms[0]!.leasedMW).reduce((a, v) => a + v, 0) > 0.1,
    auto: (_s, ctx) => {
      for (let i = 0; i < 20 && Object.values(ctx.game.state.firms[0]!.leasedMW).reduce((a, v) => a + v, 0) <= 0.1; i++) ctx.game.fastForward(24 * 3);
    },
  },
];
