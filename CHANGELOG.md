# Changelog

All notable changes to Powered Land Tycoon. Newest first. Each entry says what
works, what is reduced or stubbed, and how to run it.

## 2026-12-15: Land companies and the league table

- Works: two land companies join new games (not tutorials or labs). **Fenwick Acreage**, a speculator, buys powered parcels early (often outbidding you), holds at most six, and lists them for resale at a markup. **Gridstone Sites**, a developer, builds a substation and pays for a +100 MW grid upgrade, then sells shovel-ready sites at a premium. Listings show in the Land office and on the map (gold dashed border); buy from the parcel panel. Buildings and queued grid upgrades transfer with the parcel; prices come down slowly if unsold; energy rivals buy listings too. The energy rivals drawn for a seed are unchanged.
- Works: **league table** in Goals (power capacity, compute, land, net worth, VP; leaders starred) and month-end news when a company overtakes you or you overtake one.
- Works: **rivals push back** once you lead them by 2+ victory points: aggressive energy companies lobby against your permits or poach your tenants; Magpie may try a cyberattack (a security operations center stops most of it; it can be fined if traced).
- Works: landing page **soundtrack player**: album art, now playing, scrubber, a round control dial (drag the ring to move through a track; previous, next, play/pause), volume, and the track list with a live indicator. "Music by David T Phung, powered by NLT143 RESEARCH" credit. The main button now reads "Play in your Browser". Fixed track times that could show ":60".
- Chief of Staff: competition brief and routing ("who is winning", "land companies", "shovel-ready"); orders can buy a listed parcel. Unit and Playwright tests.

## 2026-12-15: Compute market and competitive moves

- Works: **Compute market** window (X, or Buy chips on an AI compute hall). Own A100, H100, H200, B200 and B300 chips in your AI compute halls and rent them by the GPU-hour: price board ranked by earnings per MW, buy screen (cost, power, arrival date, payback), fleet with 6/12/24-month contracts and used resale, plain-language guide. Chips arrive after a lead time, suppliers cap each order, prices fall yearly as newer chips arrive, and tenants are bought out when you need their space. Real-World Mode starts each chip from the live Vast.ai median. Chief of Staff: Chips brief, "buy 2000 b300s", contract orders; Autopilot fills empty AI hall space with the best chip per MW. Unit and Playwright tests.
- Works: **competitive moves** in Trade, per rival, unlocked by victory points: lobby against permits and poach tenants (2 VP), cyber intrusion (4 VP), EMP strike (5 VP). Covert moves can be stopped by the target's defenses and may be traced: fines, opinion and reputation loss, slower permits, embargoes and a revenge cyberattack. Unit and Playwright tests.
- Works: private play dashboard at `#admin` (admins only) and opt-in play stats; exported videos show compute, chips, factory output, local GDP and jobs, with the NLT143 RESEARCH credit.
- Backend (built, not yet deployed): B300 added to the live GPU board.

## 2026-12-15: All rights reserved

- Relicensed from GPL-3.0-or-later to proprietary: Copyright (c) 2026 David T
  Phung (NLT143 RESEARCH). All rights reserved. `LICENSE` replaced, source
  headers and `package.json` updated, in-game footer updated. No third-party
  GPL code is in the game, so the owner can do this; third-party libraries and
  fonts keep their own (permissive) licences.

## [0.1.2] - 2026-12-15

### Levels, music, more live data
- Works: Simple and Pro levels on the new-game screen. Pro is the full rules (identical to older saves); Simple gives 50% more starting cash, faster permits and construction, half disaster damage, fewer protests, calmer prices, cheaper loans and weaker rivals. Only Pro runs count for leaderboards. Covered by unit and Playwright tests.
- Works: music starts with the game (on the first click where the browser requires one); turning it off is remembered. The desktop app may autoplay.
- Works: eight-track original soundtrack, now with progressive beat rock and synth ambient pieces (no saxophone), mastered to -16 LUFS.
- New backend routes: `/api/market/conditions` (real temperature from the National Weather Service, share of US nuclear capacity offline from EIA) and `/api/market/gpus` (live GPU rental board from the Vast.ai marketplace: B200, H200, H100, A100, L40S, RTX 5090/4090/3090). Real-World Mode starts with today's weather anomaly and nuclear outage level. The market window has a GPU cloud tab.
- Deployed 2026-12-15 to the hosted backend (Supabase Edge Function `api`) and verified live: NWS temperature, EIA US nuclear outages (5.8% offline that day), and the Vast.ai board for 8 GPU models. The first call after idle can be slow while EIA responds; the game waits up to 15-20 s for these extras and starts without them if needed.

## [0.1.0] - 2026-12-15

### Deployment, installable app, desktop shell, soundtrack
- Live on GitHub Pages at https://sere.davidtphung.com/OpenRCT2-DANCO/ (static build from the `gh-pages` branch; verified that the page, script and stylesheet are served).
- Works: web app manifest, icons and a service worker; after one visit the game installs and plays offline (covered by a Playwright test). Fixed during testing: cached scripts were not matched offline because of a `Vary` header.
- Works: optional generative soundtrack synthesised in the browser.
- Works on Linux only: Electron desktop shell (`desktop/`), smoke-tested under a virtual display.
- Built in CI: the macOS `.dmg` (`.github/workflows/mac-app.yml`) builds on GitHub's macOS runner and is published as release v0.1.0. Unverified: launching it on a Mac. The app is unsigned and not notarized.
- CI (`.github/workflows/ci.yml`) passes on GitHub: type-check, lint, unit tests and the Playwright tests.
- Blocked: Vercel project creation (403 from the connector), so the `/api/market` backend is not deployed. `poweredlandtycoon.com` still shows a registrar parking page; DNS has to be changed by the domain owner.
- Docs: `docs/ARCHITECTURE.md` scores the engine against ten RCT-derived principles and lists the next milestone (peep entities with needs and thoughts).

First playable release. How to run: `npm install && npm run dev`. How to check:
`npm run check` (435 unit tests) and `npm run e2e` (browser smoke test).

### M10: polish, performance, tests
- Works: 1000+ building performance test; Playwright smoke test (sign in, buy land, build, simulate, save, reload, continue; market API); README screenshots; CI workflow.
- Reduced: tutorial covers seven steps; no music; agents are trucks only.

### M9: mining, factories, quantum labs
- Works: mines and gas wells tied to parcel resources, five factories (steel, components, batteries, racks, cryogenics), quantum labs with site quality and coherence loss on any power dip, helium recovery.
- Reduced: little balancing; no freight network.

### M8: education
- Works: 60-entry Learn codex with glossary tooltips across the UI, every claim sourced or flagged simplified; post-game report with LCOE-style cost, emissions, land use and advice; three teacher labs; shareable seed links; print stylesheet.
- Not verified: source URLs were written from memory and not link-checked.

### M7: login and saves
- Works in demo mode: passwordless code and magic link, autosave on a timer and at game over and tab hide, manual slots, schema migrations, JSON export/import, cloud sync with a keep-local / keep-cloud / keep-both prompt, fixed-scenario leaderboard.
- Fixed: loading a save changed its state hash (a cache counter was bumped on load), which broke save-and-continue determinism. Found by `tests/sim/core.test.ts`.
- Not verified: Supabase auth, tables, row-level security and the email function.

### M6: USA regions
- Works: eleven regions with illustrative seed data, region picker with a stylised map, rate card and "why is power priced this way here" notes.

### M5: market roll, events, trading, rivals
- Works: daily two-dice roll with parcel yields; 24 event cards (weather, hazards, price shocks, policy, supply chain); offers with counter-offers, embargo, alliance, footprint pact; four rival personalities that buy land, build, research and trade with the player.
- Added from later briefs: site hazard exposure (river parcels flood, forests burn), protests that blockade unpopular firms' sites, policy cards (permitting reform, large-load tariff), supply-chain snarls that slow construction.
- Fixed during probing: rivals built halls far ahead of power and blacked out the region; a rival with no free land never bought more; a rival spammed substations on one parcel; offer valuation ignored cash the rival was asked to pay.
- Gap: rivals do not trade with each other.

### M4: economy and finance
- Works: monthly ledger that reconciles to the cent, loans against assets, property tax, bankruptcy after 60 days without cash or credit, decommissioning fund.

### M3a to M3d: live energy and commodities layer
- Works: `MarketDataProvider` interface; seeded, EIA, FRED, CAISO, ERCOT and PJM providers; TTL cache; live -> cache -> seeded chain; source, as-of and LIVE / DELAYED / OFFLINE on every value; Real-World and Fixed Scenario modes; commodity prices coupled to build cost, fuel cost and the wholesale price; contracts, futures-style positions, margin calls, supplier default.
- Not verified: every live request and response format. No key was available and the sandbox could not reach the providers. Test fixtures are hand-written and labelled synthetic.

### M3: energy mix and footprint
- Works: eleven generation and storage types with visible trade-offs; drilling risk; nuclear licensing by regional climate and public opinion, used-fuel storage, decommissioning; shared Global Footprint with smog alerts, a rising carbon price and the catastrophe rule.

### M2: grid simulation and dispatch chart
- Works: hourly merit-order dispatch calibrated to the regional wholesale baseline, storage arbitrage, scarcity pricing, industry-first shedding, utility capacity planning with rate cases, 72-hour dispatch chart with a plain-language price explanation.
- Tuned during probing: hall cooling shortfalls now throttle servers instead of tripping halls outright, halls carry a two-hour UPS, and the utility plans for interconnected load, which removed chronic region-wide blackouts.

### M1: grid, build tools, camera
- Works: deterministic map generation, isometric renderer with cached ground and depth-sorted sprites, pan and zoom on mouse, touch and keyboard, build palette with live costs, drag roads, bulldoze, undo/redo, materials trucks that gate construction.
- Fixed after the first browser run: region-map labels blocked their neighbours' pins and click targets were too small.

### M0: audit, decision and scaffold
- Audited the fork (`docs/AUDIT.md`): an unmodified OpenRCT2 snapshot with no
  energy or industry code. Decision B: a new TypeScript web game on the orphan
  branch `powered-land`, licensed GPL-3.0-or-later.
- Studied OpenRCT2 and Micropolis for patterns only (`docs/PATTERNS.md`,
  `docs/THIRD_PARTY.md`). No code or assets copied.
- Scaffold: Vite, strict TypeScript, ESLint (with a determinism rule set for
  `src/sim`), Vitest, Playwright.
- Illustrative seed data for 11 USA regions, 15 commodities, 30 buildings,
  24 technologies, 20 event cards and 10 scenarios (`/data`).
