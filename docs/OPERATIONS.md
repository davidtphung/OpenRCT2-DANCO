# Powered Land Tycoon: operations handbook (master)

The one document for running the game: what is live, where every piece is hosted, every API key
and connection, every data source, how to release, and what to watch out for. Keep it current with
each release. Last updated 2026-12-15.

Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.

---

## 1. What it is

Powered Land Tycoon is a browser game about buying powered land in the United States and building
the power plants, data centers, compute halls, factories and town services on it, on live
real-world market data. Mission: help people learn to navigate compute markets, build real estate
and develop energized land by playing. Published by NLT143 RESEARCH, created by David T Phung.

- Live game: https://poweredlandtycoon.com
- Admin dashboard (admins only): https://poweredlandtycoon.com/#admin

## 2. Where everything lives

| Piece | Where | Notes |
|---|---|---|
| Source code | GitHub `davidtphung/OpenRCT2-DANCO`, branch `powered-land` | **The repository is public and is a fork of OpenRCT2.** See section 9. The `powered-land` branch has its own history (no OpenRCT2 code). |
| Website (static build) | Same repository, branch `gh-pages`, served by GitHub Pages | Custom domain `poweredlandtycoon.com` (file `CNAME`). |
| Backend (market data, AI Chief of Staff) | Supabase project `hewcrizblatcwozvkdnm` ("powered-land-tycoon"), Edge Function `api` | Public, read-only routes under `/functions/v1/api/market/*`. |
| Sign-in | Supabase Auth, email one-time code (6 digits) | Emails are sent through Resend (SMTP settings in Supabase Auth). |
| Saves, profiles, leaderboard, play stats | Supabase database tables `saves`, `profiles`, `leaderboard`, `game_events`, `admins` | Row-level security on every table. Migrations in `supabase/migrations/`. |
| Admin access | Table `admins` (one row per admin email) | Only admins can read `game_events`; checked in the database by `is_admin()`. |
| Music masters | Not in the repository; delivered as files (WAV, FLAC, MP3) | Game copies are in `public/music/`. |

Dashboards to bookmark:

- Supabase function secrets: https://supabase.com/dashboard/project/hewcrizblatcwozvkdnm/settings/functions
- Supabase functions and logs: https://supabase.com/dashboard/project/hewcrizblatcwozvkdnm/functions
- GitHub Pages settings: https://github.com/davidtphung/OpenRCT2-DANCO/settings/pages

## 3. Releases

The website is released by committing a production build to `gh-pages`; the backend by deploying
the `api` function. `CHANGELOG.md` has the full detail.

| Date | Release | Website | Backend |
|---|---|---|---|
| 2026-12-15 | Compute market (own A100 to B300 GPUs, spot or contract), competitive moves against rivals, private play dashboard, opt-in play stats, video credit and economy stats | live (`gh-pages` c3d2332) | live (B300 on the GPU board) |
| 2026-12-15 | Defenses and disasters (cyberattack, EMP, tornado, hail; security center, hardening), live walkthrough, Advisor/Autopilot modes, timelapse stats, soundtrack at Apple Music levels | live (1721804) | live (Chief of Staff prompt, Western EIM prices) |
| 2026-12-15 | Crossfading 25-track soundtrack, traffic signals, growing and annexing city, live autopilot, timelapse fix | live | |
| 2026-12-15 | All rights reserved licence, goal playbooks, Chief of Staff, Autopilot, Begin here walkthrough, town services | live | live (AI advisor) |
| 2026-12-15 | Simple/Pro levels, music autoplay, live weather and nuclear outages, GPU cloud tab, email-only sign-in, landing page, Blender town | live | live (conditions, GPU board) |
| 2026-12-15 | First public build: custom domain, real email sign-in, live market data, installable offline app | live | live |
| next | Land companies (Fenwick Acreage, Gridstone Sites), league table, rivals that push back, landing-page soundtrack player | built and tested, **not yet published** | no change needed |

## 4. API keys and connections

All secrets live only in **Supabase function secrets** (link above). None are in the repository or
the browser. To add or change one: open the secrets page, Add new secret (or delete and re-add),
exact name as below, paste the value, Save. The function picks it up on the next request.

| Secret name | What it powers | Where to get it | Status |
|---|---|---|---|
| `EIA_API_KEY` | US Energy Information Administration: retail power prices, grid fuel mix, gas and oil prices, nuclear outages | https://www.eia.gov/opendata/ (free) | set |
| `ERCOT_SUBSCRIPTION_KEY`, `ERCOT_USERNAME`, `ERCOT_PASSWORD` | Texas real-time wholesale price (ERCOT Public API) | https://apiexplorer.ercot.com (free account) | set (a keyless public fallback also exists) |
| `OPENROUTER_API_KEY` | AI Chief of Staff (free models only) | https://openrouter.ai/settings/keys (key starts `sk-or-v1-`; use the copy button) | set, verified 2026-12-15 21:26 UTC |
| `OPENROUTER_MODEL` | Optional: pin one model instead of the free-model ranking | any OpenRouter model id | not set (free models only) |
| `FRED_API_KEY` | Uranium, copper, nickel, aluminum, coal prices (now frozen); planned: Fed rate, inflation, jobs, construction material prices | https://fred.stlouisfed.org/docs/api/api_key.html (free) | **not set**: recommended next |
| `PJM_API_KEY` | Real-time prices for Northern Virginia, Ohio, Illinois, Pennsylvania (PJM Data Miner 2) | https://apiportal.pjm.com: sign in, subscribe to Data Miner 2, copy the primary key from your profile. None of the PJM tool accesses (Markets Gateway, Queue Point, eDART, ELCC, System Map, Emergency Procedures) are needed. | **not set**. PJM terms forbid redistributing Data Miner 2 data without a PJM redistribution licence: fine for private testing, get the licence before showing it to paying players. |
| Resend API key | Sign-in emails | https://resend.com | set, as the SMTP password in Supabase Auth settings (not a function secret) |

Public build settings (not secrets, in `.env.production`, shipped in the web app by design):
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the publishable key), `VITE_MARKET_API_BASE`,
`VITE_FEATURE_EMAILS`. Never put a secret or service key in that file.

How to check a connection:

- Backend health: `GET https://hewcrizblatcwozvkdnm.supabase.co/functions/v1/api/market/health`
- AI: `GET .../api/market/advisor` should say `"configured": true` and list free models.
- A region's power price: `GET .../api/market/wholesale?region=arizona` (`"isLive": true` when live).
- GPU prices: `GET .../api/market/gpus`.

## 5. Data sources

| Data | Source | Key | Status |
|---|---|---|---|
| Wholesale power, Texas | ERCOT (Public API, keyless public page as fallback) | ERCOT keys | LIVE |
| Wholesale power, California | CAISO OASIS | none | LIVE |
| Wholesale power, Arizona, Nevada, Oregon, Washington | CAISO Western Energy Imbalance Market, 15-minute | none | LIVE (OASIS throttles about one request per 5 s; misses recover within minutes) |
| Wholesale power, Virginia, Ohio, Illinois, Pennsylvania | PJM Data Miner 2 | `PJM_API_KEY` | built-in prices until a key and licence |
| Wholesale power, Georgia | none (no wholesale market) | | built-in prices |
| Retail power prices, grid fuel mix | EIA API v2 | `EIA_API_KEY` | LIVE (monthly / hourly) |
| Natural gas (Henry Hub), oil (WTI) | EIA | `EIA_API_KEY` | DELAYED (about a week) |
| Uranium, copper, nickel, aluminum, coal | FRED (IMF monthly series) | `FRED_API_KEY` | frozen until the key is set |
| Lithium, cobalt, steel, silicon, rare earths, helium, water, carbon | no free live feed | | built-in prices |
| GPU rental prices (A100, H100, H200, B200, B300 and more) | Vast.ai marketplace, median on-demand offer | none | LIVE |
| Weather and temperature | US National Weather Service | none | LIVE |
| Earthquakes | USGS | none | LIVE |
| Nuclear capacity offline | EIA | `EIA_API_KEY` | LIVE |

Real-World Mode starts from these values and refreshes every 5 minutes; Fixed Scenario Mode uses the
seed snapshot and is the only mode on the leaderboard. Rules for labelling data (LIVE, DELAYED,
OFFLINE) are in `docs/MARKET_DATA.md`; the sources behind the Learn pages are in `docs/SOURCES.md`.

Gaps worth filling next, in order:

1. `FRED_API_KEY` (free): unfreezes five commodities and adds construction material prices (steel, lumber, cement, concrete, transformers, switchgear), the Fed funds rate, inflation, jobs and mortgage rates.
2. Keyless: interconnection queues (MISO JSON, ERCOT monthly report, LBNL "Queued Up"), a policy feed (Federal Register API), carbon allowance prices (California and RGGI auctions), drought and disaster declarations (US Drought Monitor, OpenFEMA).
3. New grid regions: MISO (Midwest), SPP (Plains), NYISO (New York), ISO-NE (New England; free account).
4. Paid only: renewable energy certificate prices, nuclear fuel conversion and enrichment, industrial land listings, data center rents.

## 6. Run, test and release

```bash
npm install
npm run dev          # http://localhost:5173, also serves /api/market/*
npm run check        # type check, lint, unit tests
npm run e2e          # browser tests (Playwright)
npm run build        # production build in dist/
npm run verify:dist  # checks the build has the hosted settings compiled in
```

Without keys the game runs in demo mode: the sign-in code shows on screen, saves go to a simulated
cloud and market data is labelled OFFLINE.

Release the website:

1. `npm run build && npm run verify:dist`
2. Copy `dist/` into a checkout of the `gh-pages` branch, remove files that are no longer in `dist/`, keep `CNAME`, leave out `*.map` files.
3. Commit and push `gh-pages`. GitHub Pages serves it within a minute or two.

Release the backend:

1. `npm run build:edge` (writes `supabase/functions/api/market.js`)
2. `npx supabase functions deploy api --use-api --no-verify-jwt --project-ref hewcrizblatcwozvkdnm` (needs a Supabase access token in the shell)
3. Check `/api/market/health`, `/api/market/advisor` and one region's price.

Database changes: add a migration in `supabase/migrations/` and apply it to the hosted project.

## 7. Admin dashboard and play stats

- Open https://poweredlandtycoon.com/#admin while signed in with an email listed in the `admins` table. Anyone else sees nothing: the database refuses the read.
- Shows players per day, the tutorial funnel, where players stop, features used, buildings built, outcomes, regions, Advisor versus Autopilot, a balance table, errors, and a CSV export (last 7, 30 or 90 days).
- Play stats are recorded only for signed-in players, and players can switch them off in the System window. Each event is small (under 4 KB) and tied to the player's account id, not their email.

### From the terminal

`npm run metrics` prints the same numbers in the terminal; `npm run metrics -- --html metrics.html`
also writes a dashboard page to open in any browser; `--days 7` changes the window; `--json` gives
raw numbers. It needs `SUPABASE_ACCESS_TOKEN`, a personal access token from
https://supabase.com/dashboard/account/tokens, in your shell or in `.env.local` (never committed).
It reads the database directly, so it does not need the admin passphrase: keep that token private.

## 8. Performance

Measured in Chromium on 2026-12-15 (desktop, 1440x900):

| Moment | JavaScript heap | Whole browser, all processes |
|---|---|---|
| Landing page | about 2 MB | about 640 MB (the browser's own baseline) |
| Game started | about 11 MB | about 775 MB |
| After 90 s at top speed with Autopilot and the video recorder on (8 game months) | about 25 MB (7 MB after clean-up) | about 890 to 990 MB |

So the game adds roughly 150 to 350 MB on top of the browser, about the same as a video or map tab.
Most of it is the map's images and canvas, decoded music, and the timelapse recorder (it keeps up to
600 frames while recording). The game's own logic is light. JavaScript download: about 290 KB
compressed. The full site including art and the 25-track soundtrack is about 176 MB, but music and
art load as needed and are cached for offline play.

To keep memory low on phones: stop the video recorder when not making a clip, and mute music if needed.

## 9. Security and weaknesses

What is protected:

- Secrets only in Supabase function secrets; the browser only has the publishable key.
- Row-level security on every table: players read and write only their own saves, profile and events; only admins read play stats.
- The AI endpoint has a per-visitor hourly limit and uses free models only, so it cannot run up a bill.
- No HTML from players or the AI is injected into pages (no `dangerouslySetInnerHTML`).
- Dependency audit: 0 known vulnerabilities in the shipped app; 5 moderate ones in development-only tools (not shipped).
- No secrets found in the repository history scan.

Weaknesses and what to do:

| Issue | Risk | Fix |
|---|---|---|
| **Repository is public** (a fork of OpenRCT2) | Anyone can read and copy the code, art and music despite the all-rights-reserved licence | Move the `powered-land` branch to a new **private** repository (its history is separate, so it moves cleanly). GitHub Pages from a private repository needs a paid GitHub plan, or host the site elsewhere (for example Vercel or Cloudflare Pages) and point the domain there. Then delete the branches from the public fork. |
| Leaderboard scores are computed in the browser | A determined player could submit a fake score | Re-run Fixed Scenario seeds on the server, or require a replay log with each submission |
| Market and AI routes are open to anyone | Heavy traffic could use up upstream rate limits (CAISO, EIA, OpenRouter free quota) | Caching and the AI limit already help; add a per-IP limit to market routes, or require sign-in for the AI |
| Sign-in emails can be requested for any address | Email spam to a victim | Supabase Auth rate limits apply; add a CAPTCHA (Supabase supports Turnstile/hCaptcha) if abused |
| No Content Security Policy header | Weaker protection if a script injection bug ever appears | Add a CSP meta tag, or move hosting to a provider that sets headers |
| Play stats insert | A signed-in player could flood their own events | Size limits exist; add a per-user daily cap if needed |
| PJM data licence | Showing PJM prices to players without a licence breaks PJM terms | Leave `PJM_API_KEY` unset for the public game until licensed |

## 10. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Market badge says OFFLINE or DELAYED | Backend unreachable, or a source is slow (gas and oil are a week behind by nature) | Check `/api/market/health`; the game retries every 5 minutes |
| Chief of Staff says the AI is not configured | `OPENROUTER_API_KEY` missing or pasted with extra characters | Delete and re-add it with OpenRouter's copy button; check `/api/market/advisor` |
| AI answers slowly or from an unexpected model | Free models are busy; it falls through the list | Normal; the panel shows which model answered |
| An Arizona or other Western price misses now and then | CAISO OASIS throttling when several requests arrive together | Self-recovers within minutes |
| No music | The browser blocks sound until the first click | Click anywhere, or press play on the landing page player |
| Old version after a release | The offline cache | Reload twice, or close and reopen the tab |

## 11. Other documents

`README.md` (overview), `CHANGELOG.md` (what changed), `docs/PRD.md` (product requirements),
`docs/LANGUAGE.md` (shared vocabulary), `docs/DESIGN.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`,
`docs/MARKET_DATA.md`, `docs/DATA_SOURCES.md`, `docs/SOURCES.md`, `docs/AUTH_AND_SAVES.md`,
`docs/ART.md`, `docs/THIRD_PARTY.md`, `docs/AUDIT.md`.
