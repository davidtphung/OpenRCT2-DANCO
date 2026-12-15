# Powered Land Tycoon

An isometric, browser-playable industrial tycoon set in the USA that teaches how
electricity really works. Buy powered land, build an energy mix and the industry
it feeds, trade with rival firms on a shared map, and keep the shared footprint
from tipping into catastrophe.

![A campus with a data hall, geothermal plant, battery, gas peaker, solar and wind](docs/media/03-campus.jpg)

| | |
|---|---|
| ![Dispatch chart: supply by source against demand, with the hourly price](docs/media/04-dispatch.jpg) | ![Commodities market with source badges](docs/media/05-market.jpg) |
| ![New game: region map and rate card](docs/media/02-new-game.jpg) | ![Heat-flow overlay across the county](docs/media/06-heat-flow-overlay.jpg) |

Screenshots are from a sandbox run with extra cash. There are no animated GIFs
yet (the build sandbox had no encoder); `node scripts/capture.mjs` regenerates
the images.

## Play it now

**Live:** https://sere.davidtphung.com/OpenRCT2-DANCO/ (GitHub Pages; `https://davidtphung.github.io/OpenRCT2-DANCO/` redirects there).

- **Install as an app.** In Chrome or Edge use the install icon in the address bar; in Safari on a Mac use File, Add to Dock. After the first visit it launches in its own window and plays with no network.
- **Mac download.** `.dmg` files for Apple Silicon and Intel are on the [Releases page](https://github.com/davidtphung/OpenRCT2-DANCO/releases), built by GitHub Actions on a macOS runner. The app is unsigned and not notarized, so macOS asks for confirmation the first time (right-click, Open), and it has not been launched on a real Mac by its author. See `desktop/README.md`.
- **Sound.** Synthesised effects, plus an optional generative soundtrack (the ♪ button in the top bar).

> Educational simulation. Not financial advice. Every number in `/data` is
> illustrative seed data unless the game tags it LIVE (see `docs/DATA_SOURCES.md`).

## Play

```bash
npm install
npm run dev        # http://localhost:5173 (also serves /api/market/*)
```

No keys are needed. With none configured the game runs in demo mode: sign-in
shows the one-time code on screen instead of emailing it, saves sync to a
simulated cloud in your browser, and all market data is labelled
OFFLINE (simulated).

```bash
npm run check      # type-check, lint, 435 unit tests
npm run e2e        # Playwright smoke test: sign in, build, save, reload, continue
npm run build      # production build in dist/
```

## How it plays

1. **Pick a region and a parcel.** Each of the 64 parcels is powered land: a grid allotment in MW, water rights, sun, wind and heat-flow quality, hazards and a market-roll token. Your first parcel is uncontested; after that rivals can outbid you in three-day auctions.
2. **Connect and build.** A substation ties the parcel to the grid. Data halls earn lease income and need cooling. Power plants sell into the regional market or feed your own load behind the meter.
3. **Watch the grid.** Every game hour the cheapest available plants are dispatched and the last one needed sets the price. The Power window shows the stack and explains the price in a sentence.
4. **Mind the market.** Building costs and fuel follow fifteen commodities. Every morning two dice are rolled: parcels with the matching token pay their resource, and a 7 draws an event.
5. **Deal with rivals.** Four personalities (fossil-heavy, nuclear-first, renewables-first, opportunist) buy land, build and trade on the same map. Offer, counter, embargo, ally, or propose a footprint pact.
6. **Win, or lose together.** First to 10 victory points across profit, output, reliability, research and clean-energy leadership. If the Global Footprint stays critical for 240 days the game ends in catastrophe and the largest clean-energy investor wins.

Controls: drag to pan, wheel or pinch to zoom, click to build. Arrows or WASD
pan, `+`/`-` zoom, Space pauses, `1` `2` `3` set speed, `I` `J` `K` `L` move the
build cursor and Enter builds, `R` road, `B` bulldoze, Ctrl+Z / Ctrl+Y undo and
redo. Window keys are listed under System.

## Honest status

"Works" means implemented, exercised by tests and seen running in a browser.
"Reduced" means the mechanic exists in a simpler form than the brief asked for.

| Milestone | Status | Notes |
|---|---|---|
| M1 grid, build tools, camera | Works | 65×65 map, pan/zoom, mouse, touch and keyboard building, drag roads, undo/redo |
| M2 grid sim and dispatch chart | Works | Single-zone merit order, storage, shortage shedding, utility planning with rate cases. No network constraints, ramping or unit commitment |
| M3 energy mix and footprint | Works | Coal, gas (two kinds), solar, wind, hydro, geothermal with drilling risk and EGS, nuclear and SMR with waste and decommissioning, batteries, pumped hydro. Shared footprint with catastrophe rule |
| M3a market provider, EIA, fallback | Works offline; live path unverified | Fallback chain and labelling are tested. No request has ever been made to a real API: there were no keys and the build sandbox could not reach them. Fixtures are hand-written |
| M3b ISO wholesale and rate card | Reduced | ERCOT, PJM and CAISO providers are written to their documented formats and tested against synthetic fixtures only. The rate card shows source, as-of and badge |
| M3c commodities and cost coupling | Works | Gas moves wholesale prices, metals move build costs, uranium moves reactor fuel, carbon follows the footprint. Eight of fifteen series have no live source and are always simulated |
| M3d contracts, hedging, events | Works | Fixed-price supply, futures-style positions with margin calls and liquidation, supplier default, PPA-style power contract |
| M4 economy and finance | Works | Ledger reconciles to the cent in tests; loans, property tax, bankruptcy |
| M5 market roll, trading, rivals | Works, with gaps | Rivals trade with the player but not with each other. The nuclear-first rival rarely affords a reactor inside a standard game |
| M6 USA regions | Works | Eleven regions with seed data and "why is power priced this way" notes. The US map is a stylised hand-drawn outline, not survey data |
| M7 login and saves | Works in demo mode; Supabase path unverified | Passwordless code and magic link, IndexedDB saves, autosave, slots, migrations, export/import, sync with conflict prompt. Never run against a real Supabase project or email service. Sync does not propagate deletions |
| M8 education | Works | 60-entry codex with every claim sourced or flagged simplified; source URLs were not link-checked. Post-game report, three classroom labs, shareable seed links, print stylesheet |
| M9 mining, factories, quantum | Reduced | Mines, gas wells, five factories and quantum labs run and are tested, but have had far less balancing and no dedicated UI beyond the Operations window. Freight (rail, port, pipeline) is not modelled |
| M10 polish, performance, deploy | Partly | 1000+ buildings step in well under a millisecond per tick; map frame time about 9 ms in headless Chromium. Tutorial covers the first seven steps. Installable and playable offline. A short generative soundtrack, no composed music. Agents are trucks only: workers and tenants are not drawn |

The engine is measured against ten RollerCoaster-Tycoon-derived architecture principles in `docs/ARCHITECTURE.md`; three are not started (stacked tile elements, a peep system with needs and thoughts, a plugin API).

Other known gaps: no camera rotation; rivals' sites cannot be inspected in
detail; transactional email is behind a flag and has never sent a message;
leaderboard is local unless Supabase is configured; balance has been tuned with
a headless probe (`scripts/probe.ts`), not by human playtesting.

## Architecture

```
data/            editable JSON: regions, commodities, buildings, research, events, scenarios, codex
src/sim/         deterministic simulation. No DOM, no clock, no Math.random (lint-enforced)
src/render/      isometric canvas renderer and procedural sprites. Reads state, never writes it
src/game/        fixed-timestep loop, command dispatch, synthesised audio
src/ui/          Preact screens and windows
src/platform/    login, saves, sync, profile, email, leaderboard
src/market/      shared market types and the browser client
server/market/   providers, cache, fallback chain, HTTP handler
api/market.ts    serverless entry point for /api/market/*
tests/, e2e/     Vitest and Playwright
```

One tick is one game hour. State plus the same commands always replays
identically; saves are plain JSON of that state. Rival firms use the same
commands as the player.

## Live market data

The browser only talks to `/api/market/*`. That function fetches from EIA, the
ISOs and FRED when keys are present, caches by source, and falls back to the
last cached value and then to seed data, labelling every figure LIVE, DELAYED or
OFFLINE (simulated). See `docs/MARKET_DATA.md` and `.env.example`. Real-World
Mode freezes a snapshot into the save at game start so the simulation stays
deterministic; Fixed Scenario Mode always uses seed data and is the only mode
the leaderboard accepts.

## Deploying

**Live now:** GitHub Pages serves the static game at https://poweredlandtycoon.com/ (no backend, so market data is simulated).

**Cloudflare Pages (game + live market backend, free, commercial use allowed).** The repository is ready: `wrangler.toml` and `functions/api/market/[[route]].ts` run the same backend on Cloudflare, tested locally with `npx wrangler pages dev dist`. To turn it on:

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `davidtphung/OpenRCT2-DANCO`.
2. Production branch `powered-land`, build command `npm run build`, output directory `dist`. Save and deploy.
3. Settings → Variables and Secrets: add `EIA_API_KEY` (free from eia.gov/opendata) as a secret. Optional: `FRED_API_KEY`, `ERCOT_*`. Redeploy.
4. Check `https://<project>.pages.dev/api/market/health`: providers with keys show `configured`.
5. To serve it at poweredlandtycoon.com: Custom domains → add the domain and follow Cloudflare's DNS instructions (this replaces the GitHub Pages records).

**Vercel** also works (`vercel.json`), but its free plan does not allow commercial use.

**Custom domain on GitHub Pages:** four A records for `@` (185.199.108.153, .109.153, .110.153, .111.153) and a `www` CNAME to `davidtphung.github.io`.

## Documents

| | |
|---|---|
| `docs/AUDIT.md` | What was in the fork and why this is a new web game |
| `docs/ARCHITECTURE.md` | Text diagram and a done / partial / not-started table against ten architecture principles |
| `docs/DESIGN.md` | Thesis, first principles, systems loops, MDA breakdown, life cycle and supply chain |
| `docs/ROADMAP.md` | Milestones and their acceptance tests |
| `docs/ART.md` | Art and audio style guide |
| `docs/DATA_SOURCES.md`, `docs/SOURCES.md` | Data honesty and codex sources |
| `docs/MARKET_DATA.md`, `docs/AUTH_AND_SAVES.md` | Backend details and what is unverified |
| `docs/PATTERNS.md`, `docs/THIRD_PARTY.md` | What was studied in OpenRCT2 and Micropolis; no code was copied |

## Credits

Publisher: NLT143 RESEARCH. Author: [David T Phung](https://x.com/davidtphung). Created 12/14/2026.

## Licence

Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved. See
`LICENSE`. No permission is granted to copy, modify or distribute this game or
its code, art or music without written permission. Third-party libraries and
fonts keep their own licences (`docs/THIRD_PARTY.md`). This repository's `develop`
branch is an unmodified fork of OpenRCT2; the game lives on the `powered-land`
branch and shares no files with it. RollerCoaster Tycoon, SimCity and Catan are
trademarks of their owners and are not used in this game.
