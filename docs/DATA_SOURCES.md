# Data sources and data honesty

## Status of the numbers in `/data`

**Everything in `/data/*.json` is ILLUSTRATIVE seed data.** The values are
rounded, approximate, written from general knowledge in December 2026, and were
**not** fetched from the sources below (the build sandbox could not reach them).
They exist so the game is playable offline and so Fixed Scenario Mode is the same
for every player. Do not quote them as facts.

| File | What it holds | Status |
|---|---|---|
| `regions.json` | Per region: retail and wholesale price seeds, grid mix shares, climate, resource quality scores (0..1), water stress, land cost, nuclear regulatory climate, incentives, disaster risk weights, permit and queue times | ILLUSTRATIVE. Resource, risk and climate values are relative scores invented for play, not measurements |
| `commodities.json` | Seed prices and volatility for 15 commodities, and which live series could replace each | ILLUSTRATIVE. Series ids need re-verification |
| `buildings.json` | Capex, build time, heat rate, emission factors, water use | Game balance. Costs are roughly half of real-world costs so projects pay back inside one game |
| `research.json`, `events.json`, `scenarios.json`, `firms.json`, `world.json` | Game design | Not real-world data |
| `codex.json` | The Learn codex | Educational text. Each claim is either tied to a source in `docs/SOURCES.md` or flagged `simplified` |

## Where live data comes from (when keys are configured)

The browser never calls these APIs. `/api/market/*` does, caches the result and
labels every value with its source, timestamp and a LIVE / DELAYED / OFFLINE
(simulated) badge. Details, TTLs and terms notes are in `docs/MARKET_DATA.md`.

| Data | Source | Key | Redistribution note |
|---|---|---|---|
| Retail electricity price by state and sector | U.S. EIA Open Data API v2, `electricity/retail-sales` | `EIA_API_KEY` (free) | U.S. government work; public domain, attribution requested |
| Henry Hub natural gas, WTI crude | EIA API v2 | `EIA_API_KEY` | as above |
| Hourly grid mix by balancing authority | EIA API v2, `electricity/rto/fuel-type-data` | `EIA_API_KEY` | as above |
| Wholesale price, Texas | ERCOT Public API | ERCOT account + subscription key | Check ERCOT's terms before redistributing |
| Wholesale price, VA / IL / OH / PA | PJM Data Miner 2 | `PJM_API_KEY` | PJM data has redistribution restrictions for non-members; check before shipping publicly |
| Wholesale price, California | CAISO OASIS | none | Public; cite CAISO |
| Copper, aluminum, nickel, uranium, coal proxy | FRED (St. Louis Fed) | `FRED_API_KEY` (free) | FRED terms require attribution; several series are IMF-sourced and third-party copyrighted |
| Lithium, cobalt, steel, polysilicon, rare earths, helium, water, carbon | none configured | | Always simulated and labelled as such |

Regions with no organised wholesale market (Arizona, Georgia, Oregon, Nevada,
Washington) always show a simulated hub proxy for the wholesale price.

## Region to market mapping

| Region | State | Utility territory | ISO / RTO | Wholesale source |
|---|---|---|---|---|
| Northern Virginia | VA | Dominion Energy Virginia | PJM (DOM zone) | PJM |
| Texas | TX | Oncor (ERCOT North) | ERCOT (North hub) | ERCOT |
| Arizona | AZ | APS / SRP | none | simulated |
| Georgia | GA | Georgia Power | none | simulated |
| Illinois | IL | ComEd | PJM (COMED zone) | PJM |
| California | CA | PG&E | CAISO (NP15) | CAISO |
| Oregon | OR | Portland General Electric | none | simulated |
| Ohio | OH | AEP Ohio | PJM (AEP zone) | PJM |
| Nevada | NV | NV Energy | none | simulated |
| Washington | WA | Grant County PUD / BPA | none | simulated |
| Pennsylvania | PA | PPL Electric | PJM (PPL zone) | PJM |

## TODO: refresh before quoting anything

- [ ] Retail prices: EIA Electric Power Monthly / API v2 `electricity/retail-sales`.
- [ ] Grid mix shares and carbon intensity: EIA state electricity profiles or `electricity/rto`.
- [ ] Solar and wind resource quality: NREL (NSRDB, Wind Toolkit, Annual Technology Baseline).
- [ ] Geothermal heat flow: NREL / USGS geothermal resource maps; DOE Geothermal Technologies Office.
- [ ] Nuclear regulatory climate: state statutes on new reactors and NRC licensing status.
- [ ] Interconnection queue durations: LBNL "Queued Up".
- [ ] Water stress: USGS water use data.
- [ ] Plant cost and performance: NREL ATB, EIA capital cost reports.
- [ ] Verify every live series id in `commodities.json` against EIA and FRED.
- [ ] Record real API fixtures to replace the hand-written ones in `tests/market/fixtures`.
