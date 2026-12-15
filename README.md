# Powered Land Tycoon

Build America's power: buy land with a grid connection, power data centers and factories with a
real energy mix priced by live market data, and grow a city, with a Chief of Staff who runs the
numbers or plays the game for you.

**Mission:** help people learn to navigate compute markets, build real estate and develop energized
land, by playing.

**Play:** https://poweredlandtycoon.com · Published by **NLT143 RESEARCH** · Created by
[David T Phung](https://x.com/davidtphung) · Copyright (c) 2026, all rights reserved.

![A campus with a data hall, geothermal plant, battery, gas peaker, solar and wind](docs/media/03-campus.jpg)

> Educational simulation. Not financial advice. Figures tagged LIVE come from public data; anything
> else is labelled DELAYED, OFFLINE (simulated) or FIXED SCENARIO.

The product requirements, with what is live and what is pending, are in [`docs/PRD.md`](docs/PRD.md).

## What is in the game

- **11 US regions, 64 parcels each.** Grid allotment, water, sun, wind, heat, hazards. Rivals bid on
  land, and the city annexes land as it grows.
- **40 buildings.** Coal, gas, solar, wind, hydro, geothermal, nuclear and SMR plants; batteries and
  pumped hydro; air, liquid and GPU data halls with cooling; mines and factories; quantum labs;
  direct air capture; desalination; fire station, hospital, water treatment, school, community
  center, electric bus depot; security operations center; grid hardening yard.
- **A real power market.** Hourly merit-order dispatch; the last plant needed sets the price.
- **26 technologies, 21 commodities, 29 events.** The events include hurricanes, floods, wildfires,
  tornadoes, hail, earthquakes, solar storms, a rare electromagnetic pulse and cyberattacks.
- **Chief of Staff**, in Advisor or Autopilot mode:
  - Briefings, investment memos (cost, timeline, payback, NPV), and plain-language orders.
  - Goal plans such as "fix the global footprint".
  - AI answers through free OpenRouter models.
- **Begin here** guided first build, with Show me, Do it for me and Watch it play.
- **Timelapse videos** cut on the beat, with the game's status and charts burned in.
- **25-track original soundtrack**, mastered to the Apple Music reference, with smooth handoffs
  between tracks.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also serves /api/market/*)
npm run check      # type check, lint, unit tests (483)
npm run e2e        # browser tests (7)
npm run build      # production build in dist/; npm run verify:dist checks it
```

With no keys the game runs in demo mode: the sign-in code is shown on screen, saves sync to a
simulated cloud, and market data is labelled OFFLINE (simulated).

## How it is hosted

| Piece | Where |
|---|---|
| Game (static) | GitHub Pages, branch `gh-pages`, domain poweredlandtycoon.com |
| Market data, AI Chief of Staff | Supabase Edge Function `api` (bundle: `npm run build:edge`) |
| Sign-in and saves | Supabase Auth and database, email by Resend |

Secrets are kept only in the Supabase project's function secrets, never in the repository or the
browser: `EIA_API_KEY`, `ERCOT_*`, `OPENROUTER_API_KEY` (set). `PJM_API_KEY` and
`FRED_API_KEY` are optional and not yet set. `OPENROUTER_MODEL` pins one model; without it, only
free models are used.

## Live data

| Data | Source | Status |
|---|---|---|
| Wholesale power, Texas | ERCOT real-time | LIVE |
| Wholesale power, California | CAISO day-ahead | LIVE |
| Wholesale power, Arizona, Nevada, Oregon, Washington | CAISO Western EIM, 15-minute | ready, goes live with the next backend deploy |
| Wholesale power, Virginia, Ohio, Illinois, Pennsylvania | PJM | needs a free PJM key |
| Retail rates, grid mix, carbon intensity | EIA | LIVE (monthly / hourly) |
| Gas, oil | EIA | DELAYED (about a week) |
| GPU rents | Vast.ai | LIVE |
| Weather, earthquakes, nuclear outages | NWS, USGS, EIA | LIVE |

Real-World games refresh every 5 minutes. Fixed Scenario games use seed data and are the only ones on
the leaderboard. Details: `docs/MARKET_DATA.md`, `docs/DATA_SOURCES.md`.

## Code map

```
data/            regions, buildings, research, events, scenarios, commodities, codex (JSON)
src/sim/         deterministic simulation (no DOM, no clock, no Math.random)
src/render/      isometric renderer, sprites, traffic and signals
src/advisor/     Chief of Staff: briefings, memos, orders, playbooks, autopilot, rules primer
src/game/        game loop, commands, audio and soundtrack player
src/ui/          screens, windows, coach, timelapse, Chief of Staff panel
src/market/      market types and browser client
server/market/   providers, cache, fallback chain, HTTP handler, AI advisor
art/             Blender scenes, covers, fonts
tests/, e2e/     Vitest and Playwright
```

## Documents

| | |
|---|---|
| `docs/OPERATIONS.md` | **Master handbook**: hosting, releases, every API key and where it lives, data sources, release steps, security, performance |
| `docs/PRD.md` | Product requirements and status |
| `docs/LANGUAGE.md` | The shared vocabulary for game, Chief of Staff, codex and marketing |
| `docs/DESIGN.md`, `docs/ROADMAP.md` | Design thesis, systems, milestones |
| `docs/ARCHITECTURE.md` | Engine structure |
| `docs/MARKET_DATA.md`, `docs/DATA_SOURCES.md`, `docs/SOURCES.md` | Data sources and honesty rules |
| `docs/AUTH_AND_SAVES.md` | Sign-in and saves |
| `docs/ART.md` | Art and audio style |
| `docs/THIRD_PARTY.md`, `docs/AUDIT.md` | Licences of third-party parts; no copyleft code is used |

## Licence

Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved. See `LICENSE`. No
permission is granted to copy, modify or distribute this game or its code, art or music without
written permission. Third-party libraries and fonts keep their own licences (`docs/THIRD_PARTY.md`).
RollerCoaster Tycoon, SimCity and Catan are trademarks of their owners and are not used in this game.
