# Market-data test fixtures: SYNTHETIC, not recorded

Every file in this directory is **hand-written** to match the *publicly documented* response
shape of an upstream API. None of them was recorded from a live service: the build sandbox
cannot reach api.eia.gov, api.stlouisfed.org, ERCOT, PJM or CAISO, and no API keys were
available. **All values are made up.** They prove that the parsers handle the documented shape
(numeric strings, nulls, missing months, unsorted rows, extra fields); they do **not** prove
that the live APIs still answer in that shape.

| File | Shaped like | Notes |
| --- | --- | --- |
| `eia-retail-sales.TX.IND.json` | EIA API v2 `/electricity/retail-sales/data/` | latest month is `null`; prices mix numbers and numeric strings |
| `eia-natural-gas-daily.RNGWHHD.json` | EIA API v2 `/natural-gas/pri/fut/data/` | business days only; one `null` |
| `eia-fuel-type.ERCO.json` | EIA API v2 `/electricity/rto/fuel-type-data/data/` | newest hour empty; negative battery row |
| `fred-observations.PCOALAUUSDM.json` | FRED `/fred/series/observations` | missing observations are `"."` |
| `ercot-token.json` | ERCOT Public API sign-in (Azure AD B2C ROPC) | tokens are the literal word SYNTHETIC |
| `ercot-spp.HB_NORTH.json` | ERCOT Public API `np6-905-cd/spp_node_zone_hub` | `fields` + array rows, unsorted |
| `pjm-rt-hrl-lmps.DOM.json` | PJM Data Miner 2 `rt_hrl_lmps` | one hour repeated (newer version), one `null` |
| `caiso-prc-lmp-dam.synthetic.csv` | CSV inside a CAISO OASIS `PRC_LMP` (DAM) `SingleZip` | zipped by the test with `node:zlib`; CSV cannot carry a label field |

JSON fixtures also carry a top-level `_fixture` field saying the same thing. When a provider is
first run against its live API, record a real response next to the synthetic one (with any key
removed), add a test for it, and update the table in `docs/MARKET_DATA.md`.
