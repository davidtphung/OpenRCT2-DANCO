# Market data: live energy and commodity prices

The game can show real, current electricity and commodity prices, and stays fully playable
without them. The browser never calls a data API: it calls our own backend at `/api/market/*`,
which fetches, normalises, caches and serves JSON. API keys live only in server env vars.

> **Not verified against live APIs.** This layer was built in a sandbox that cannot reach
> api.eia.gov, api.stlouisfed.org, ERCOT, PJM or CAISO, and had no API keys. Every live provider
> is written from public documentation and tested only against **synthetic, hand-written
> fixtures** (`tests/market/fixtures/`, values made up). Nothing here has been run against a real
> upstream. Expect to correct request parameters on the first live run (checklist below).

## Architecture

```
browser                       our backend (Vercel Function / vite dev middleware)        upstream
-------                       ---------------------------------------------------        --------
src/market/client.ts          api/market.ts -> server/market/handler.ts
  fetchSnapshot() --GET-->      routes, validation, Cache-Control, secret redaction
  (any failure -> seeded)       server/market/chain.ts   fresh cache -> live -> stale -> seeded
                                server/market/cache.ts   in-memory TTL cache (per instance)
                                server/market/providers/
                                  eia.ts   ----------------------------------------->  api.eia.gov
                                  fred.ts  ----------------------------------------->  api.stlouisfed.org
                                  caiso.ts (+ zip.ts) ------------------------------>  oasis.caiso.com
                                  ercot.ts ----------------------------------------->  api.ercot.com
                                  pjm.ts   ----------------------------------------->  api.pjm.com
                                  seeded.ts  (always available, data/*.json)
shared, pure (browser + server): src/market/{types,seeded,series,snapshot,narrow}.ts
```

- `src/market/seeded.ts` holds the seeded baseline and the deterministic simulated history. The
  server imports it, so the client's offline snapshot and the server's seeded fallback are the
  same numbers. It uses only exact arithmetic (no `Math.exp/sin/random`), so every JS engine
  produces identical series.
- Server files use relative imports with `.js` extensions and read `data/*.json` with
  `fs.readFileSync(process.cwd()/data/...)`: they run unbundled on Vercel.
- The cache is in memory, per process. On serverless that is per warm instance and is lost on a
  cold start; the CDN `Cache-Control: s-maxage` header does the real work.

## Providers

| Provider | Serves | Env vars (key) | Cache TTL | Terms / redistribution (check before launch) | Verified against live API? |
| --- | --- | --- | --- | --- | --- |
| EIA API v2 (`eia.ts`) | State retail price by sector (monthly); balancing-authority generation mix (hourly); gas (`RNGWHHD`) and oil (`RWTC`) daily | `EIA_API_KEY` | retail 24 h, grid mix 15 min, commodity 15 min, history 6 h | U.S. government data, public domain; attribution to EIA requested | **no** |
| FRED (`fred.ts`) | Commodities marked `live.provider: "fred"` in `data/commodities.json` (coal proxy, uranium, copper, nickel, aluminum; monthly) | `FRED_API_KEY` | commodity 15 min, history 6 h | FRED API terms require attribution; some series are third-party copyrighted (IMF): check each series before redistributing | **no** |
| CAISO OASIS (`caiso.ts`) | Day-ahead hourly LMP for the region's hub (California) | none | wholesale 10 min | Public; ISO terms vary, check CAISO's | **no** |
| ERCOT Public API (`ercot.ts`) | Real-time 15-minute settlement point price for the hub (Texas) | `ERCOT_SUBSCRIPTION_KEY`, `ERCOT_USERNAME`, `ERCOT_PASSWORD` | wholesale 10 min | ISO terms vary, check ERCOT's | **no** |
| PJM Data Miner 2 (`pjm.ts`) | Real-time hourly zonal LMP (Virginia, Illinois, Ohio, Pennsylvania) | `PJM_API_KEY` | wholesale 10 min | PJM's API portal says redistribution of Data Miner 2 data is prohibited without a PJM redistribution licence. **Leave the key unset unless you hold one.** | **no** |
| Seeded (`seeded.ts`) | Everything, from `data/regions.json` and `data/commodities.json` | none | not cached | Ours; ILLUSTRATIVE, simulated | n/a |

No key means simulated: a provider without its key is skipped and the seeded baseline is served
with a note naming the missing variable. Regions with `iso: "NONE"` (Arizona, Georgia, Oregon,
Nevada, Washington) have no organised hourly market: their wholesale price is always the seeded
proxy, noted `no ISO in this region: simulated hub proxy`. Lithium, cobalt, steel, polysilicon,
rare earths, helium, water and carbon have no live source at all.

In `vite dev` the keys must be exported in the shell: Vite does not copy `.env` into
`process.env` for server middleware.

## Fallback chain

For every request, in order (`server/market/chain.ts`):

1. **Fresh cache hit** of live data.
2. **Live providers** in priority order (EIA, FRED, CAISO, ERCOT, PJM). Each declines what it
   does not serve; the first success wins and is cached. A provider call that takes longer than
   6 s (AbortController) counts as a failure.
3. **Expired cached live value**: returned with `isLive: true, isStale: true` and a note saying
   when it was fetched and why the refresh failed.
4. **Seeded baseline**: `isLive: false`, with the reason live data is missing in the note.

The chain never throws for a known region or symbol and never invents a number. After a failed
refresh it does not call that upstream again for 60 s (per cache key).

A successfully fetched reading can still be flagged `isStale` when it is old: wholesale older
than 2 h, a daily series older than 4 days, a monthly series older than 100 days (age measured
from the end of the period the reading covers), grid mix older than 24 h.

## Badges

`badgeOf(dataPoint)` in `src/market/types.ts`:

| Badge | Condition | Meaning |
| --- | --- | --- |
| LIVE | `isLive && !isStale` | Real upstream reading inside its freshness window |
| DELAYED | `isLive && isStale` | Real reading, but old or served from an expired cache |
| OFFLINE (simulated) | `!isLive` | Seeded baseline |

`snapshotBadge(snapshot)`: OFFLINE if nothing is live; LIVE if the wholesale price or the
industrial retail rate is LIVE; otherwise DELAYED.

## HTTP API

GET only. `health`, `retail?region&sector`, `wholesale?region`, `commodity?symbol`,
`gridmix?region`, `history?kind&id&sector&days`, `snapshot?region`, `ratecard?region`, under
`/api/market/` (or `/api/market?route=<name>`). Unknown region or symbol: 400. Unknown route:
404. Other methods: 405.

Data answers carry `cache-control: public, s-maxage=<ttl>, stale-while-revalidate=<2x ttl>`
(snapshot and ratecard use the wholesale TTL). Three deliberate exceptions: errors and `health`
are `no-store`; and an answer standing in for a source that just failed uses `s-maxage=60`, so
a blip is not pinned at the CDN for the full TTL.

## Secrets

Keys are read in `server/market/context.ts` only. EIA and FRED take the key in the query string,
so request URLs and upstream bodies are never copied into errors, notes or logs. As a last line
of defence the handler blanks any configured secret found in a response body.

## Adding a provider

1. Create `server/market/providers/<name>.ts` extending `BaseProvider`; override only what the
   source serves. Keep every URL and parameter in one constant block with a link to the docs.
2. Return real data (`isLive: true`) or throw `ProviderUnavailable`. Never return a made-up value.
3. Narrow the upstream payload from `unknown`; never put a URL, key or upstream body in an error.
4. Register it in `server/market/context.ts` (priority order, key from env, `/health` status).
5. Add a labelled synthetic fixture and contract tests, then a row in the table above.

## First live verification checklist

- [ ] EIA: `data[0]=`, `facets[...][]=`, `sort[0][...]=` accepted as sent (brackets are
      percent-encoded); rows carry `stateid`, `sectorid`, `price`, `price-units`.
- [ ] EIA: series ids `RNGWHHD` and `RWTC` and their routes; how late the daily series runs
      (a lag over 4 days shows as DELAYED).
- [ ] EIA: respondent codes `PJM`, `ERCO`, `CISO`; fuel codes; how late hourly data runs.
- [ ] FRED: each series id in `data/commodities.json`. The coal proxy is $/metric ton while the
      game's unit is $/short ton: set `live.scale` (about 0.907) or change the unit.
- [ ] CAISO: `version=12`, the CSV column names (`MW` as the price), node `TH_NP15_GEN-APND`;
      whether `https://oasis.caiso.com` works (the documented URL is plain http); rate limit.
- [ ] ERCOT: sign-in accepts a form body; `fields`/`data` layout; field names; page size.
- [ ] PJM: the `datetime_beginning_ept` range format (`M-D-YYYY HH:mm to M-D-YYYY HH:mm`);
      whether `row_is_current=TRUE` is needed; zone aggregate naming; how late the feed runs.
- [ ] Vercel: `data/*.json` ship with the function; the rewrite reaches the handler.
- [ ] Replace each synthetic fixture with a recorded response (key removed) and set the
      "verified" column to yes, with the date.

Educational simulation. Not financial advice.
