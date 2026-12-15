# Powered Land Tycoon: Product Requirements Document

Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
Version: 15 December 2026. Status of each requirement: **Live** (shipped at poweredlandtycoon.com),
**Built** (in the code, waiting on a deploy or a key), **Planned**.

## 1. Product

**One sentence.** Build America's power: buy land with a grid connection, power data centers and
factories with a real energy mix priced by live market data, and grow a city, with a Chief of Staff
who runs the numbers or plays the game for you.

**Mission.** Help people learn to navigate compute markets, build real estate and develop energized
land: finding powered sites, connecting them, pricing power and compute, and turning them into
businesses, by playing.

**Who it is for.** Players of city builders and tycoon games; students and teachers learning how
electricity markets work; energy, data-center and infrastructure professionals who want a sandbox
that respects real numbers.

**Pillars.**
1. *Real numbers.* Prices, weather and GPU rents come from public data when it is live; every figure
   says where it came from (LIVE, DELAYED, OFFLINE, FIXED SCENARIO).
2. *Play first.* A tycoon game in the tradition of late-2000s city builders: isometric, readable,
   animated, with an original soundtrack.
3. *Learn by doing.* Every system (merit order, interconnection, cooling, permits, opinion,
   footprint) is something you play, explained in a 60-entry Learn codex.
4. *A partner, not a manual.* The Chief of Staff explains, calculates and can act or play.

**Platforms.** Web (desktop and phone, installable, offline after first visit). Mac app built in CI
(unsigned; download hidden until signing).

## 2. Core loop

1. Choose a region (11 US regions) and a mode: Real-World (live data) or Fixed Scenario (repeatable,
   leaderboard), Simple or Pro.
2. Buy powered land: 64 parcels with grid allotment (MW), water rights, sun, wind, heat, hazards and a
   market-roll token. Rivals bid in three-day auctions; the growing city annexes land too.
3. Connect (substations), build earners (data halls, plants, factories, quantum labs), cool them,
   protect them.
4. Run the clock. Every game hour the grid dispatches the cheapest plants; the last one needed sets the
   price. Tenants lease halls; goods are sold; events strike.
5. Grow: research (26 technologies), trade with four rival personalities, contracts and futures, town
   services, water deals. First to the victory-point target wins; a critical Global Footprint for 240
   days ends the game in catastrophe.

## 3. Requirements

### 3.1 Simulation
| Requirement | Status |
|---|---|
| Deterministic hourly simulation, saves replay identically | Live |
| Single-zone merit-order dispatch, storage, shortage shedding, utility planning | Live |
| 40 buildings: power (coal, gas CC, peaker, solar, wind, hydro, geothermal, nuclear, SMR), storage, data halls (air, liquid, GPU) with cooling, mines and factories, quantum labs, carbon capture, desalination, town services, security and hardening | Live |
| 21 commodities driving fuel and build costs; contracts, futures, PPAs | Live |
| 29 events including heat waves, storms, hurricanes, floods, wildfires, tornadoes, hail, earthquakes, geomagnetic storms, a rare EMP, strikes, cyberattacks on a firm or the whole grid | Live |
| Defenses: security operations center (-60% cyber harm), zero-trust research (-25%), grid hardening yard and EMP research, fire stations; rush repairs | Live |
| Town that grows with jobs, reliability and goodwill; annexes nearby land as it grows; services (fire, health, water, schools, community, transit) raise opinion and growth | Live |
| Direct air capture lowers the Global Footprint; desalination water sold to the town under a contract | Live |
| Four rival AIs that buy land, build and trade; rivals start with tradeable stock | Live |

### 3.2 Market data
| Requirement | Status |
|---|---|
| Backend `/api/market/*` with cache and fallback chain (live, last cached, seed), every value labelled | Live |
| Retail rates (EIA, all regions), grid mix and carbon intensity (EIA-930), Henry Hub gas and WTI oil (EIA, about a week delayed), GPU rents (Vast.ai), NWS weather, USGS quakes, EIA nuclear outages | Live |
| Real-time wholesale: Texas (ERCOT), California (CAISO) | Live |
| Real-time wholesale: Arizona, Nevada, Oregon, Washington (CAISO Western EIM) | Built (deployed with the Chief of Staff backend) |
| Real-time wholesale: Virginia, Ohio, Illinois, Pennsylvania (PJM) | Needs a free PJM Data Miner key |
| Same-day gas and oil prices | Planned (keyless futures quotes being evaluated) |
| Real-World games refresh every 5 minutes; the game's power price is nudged toward the live price; the badge shows the real price and its age | Live |

### 3.3 Chief of Staff
| Requirement | Status |
|---|---|
| Briefings: company returns, projects and timelines, assets, contracts, markets, town, best bets by 10-year NPV | Live |
| "Run the numbers" memo for any building: all-in cost at today's material prices, permit and build days, online date, yearly cash, payback, NPV at the loan rate | Live |
| Plain-language orders turned into rule-checked game commands, run after approval (or automatically if chosen) | Live |
| Goal playbooks ("fix the global footprint", "raise opinion", "make more money", "stop blackouts", "grow the town", "protect the grid") with diagnosis, plan and orders | Live |
| Modes: **Advisor** (answers and proposes) and **Autopilot** (plays live, a turn per game week, camera follows each build) | Live |
| AI answers through OpenRouter, free models only, grounded in the same briefing; shows which model answered | Built; the key is set; live once the backend update is deployed |
| Click any alert badge for the problem and one-click fixes | Live |

### 3.4 Onboarding
| Requirement | Status |
|---|---|
| "Begin here" first on the menu for new players | Live |
| Guided first build with Show me (live tour of panels and numbers), Do it for me, Watch it play (the whole tutorial played live), Skip | Live |

### 3.5 Presentation
| Requirement | Status |
|---|---|
| Isometric renderer with Blender-rendered buildings and scenery, growing town, traffic with signals, stop lines, crosswalks and street signs | Live |
| Light glass UI, phone layouts (portrait and landscape), windows that never run off screen | Live |
| Timelapse recorder: game-time capture at any speed (and while paused), 30 s to 4 min clips cut on the song's beat, status strip and live charts burned in | Live |
| Report card saved as an image | Live |
| Launch trailer (1:37) | Delivered |

### 3.6 Audio
| Requirement | Status |
|---|---|
| 25 original tracks, curated order, lengths 1:56 to 6:12 | Live |
| Mastered to Apple Music reference (-16 LUFS integrated, true peak <= -1 dBTP); 24-bit 48 kHz WAV and 16-bit 44.1 kHz FLAC (CD quality) masters | Live / delivered |
| Smooth handoffs: the ending track fades out, the next (preloaded) fades in, never overlapping | Live |
| Master mute, music volume, playlist with lengths | Live |

### 3.7 Accounts and saves
| Requirement | Status |
|---|---|
| Email sign-in with a 6-digit code (Supabase + Resend) | Live |
| Cloud saves and sync, autosave, Save button, export/import | Live |

## 4. Non-functional
- Performance: thousands of buildings step in under a millisecond per tick; map frame ~9 ms.
- Privacy: no personal data sent to model providers; API keys live only in server secrets.
- Honesty: anything not live is labelled; illustrative seed data is marked as such.
- Accessibility: keyboard play, never colour alone for status, readable contrast.
- Quality gates: type check, lint, 483 unit tests, 7 browser tests on every change.

## 5. Business
- Ownership: all rights reserved (relicensed from GPL on 15 Dec 2026; no third-party copyleft code).
- Distribution options under consideration: free web game with paid extras, a paid web or desktop
  edition, or Steam. Mac app signing needs an Apple Developer account.

## 6. Open items
1. Deploy the backend update (AI Chief of Staff diagnostics and model display, Western EIM prices).
2. PJM key for the four PJM regions.
3. Same-day gas and oil quotes.
4. Decide the business model; sign the Mac app.
5. Move the code to a private repository.
