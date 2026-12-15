# Repository audit (Step 0)

Date: 2026-12-15. Everything below was checked against a fresh clone of
`davidtphung/OpenRCT2-DANCO`; nothing is assumed.

## What exists

| Item | Finding | How it was verified |
|---|---|---|
| Origin | A GitHub fork of `OpenRCT2/OpenRCT2` | `gh api repos/davidtphung/openrct2-danco` returns `fork: true`, `parent: OpenRCT2/OpenRCT2` |
| Branches | One branch, `develop` | `git branch -a` |
| Head commit | `09f7505` "Rework Research window, remove duplicates (#27481)", an upstream OpenRCT2 commit dated 3 Dec 2026 | `git log -1` |
| Local modifications | None found. No data-center, industry or energy code | `git grep -il -E "danco\|data ?cent(er\|re)\|datacenter"` over all 11,954 tracked files returns nothing |
| Language | C++: 714 `.cpp`, 647 `.h`, 159 `.hpp` under `src/` | `git ls-files src` |
| Build system | CMake (`CMakeLists.txt`), MSBuild (`openrct2.sln`), an Emscripten web port (`emscripten/`) | file listing |
| Licence | GNU GPL version 3 (`licence.txt`) | file header |
| Assets | OpenRCT2 needs the original RollerCoaster Tycoon 2 game files to run | `readme.md` line 74. Those files are commercial and not redistributable |
| Scripting | A plugin scripting engine exists (`src/openrct2/scripting`) | directory listing |
| CI | Nine GitHub workflows that build and test the C++ game | `.github/workflows` |

## What is reusable

- **Ideas and patterns only**: tile storage, isometric paint ordering, a fixed-rate
  tick with a speed multiplier, command objects (query then execute), the monthly
  finance ledger and research funding. These were studied and written up in
  `docs/PATTERNS.md`. Micropolis (also GPL) was studied for power-grid flood fill
  and smoothed overlay maps.
- **No code, art, audio, text or names** were taken. See `docs/THIRD_PARTY.md`.

## What is broken or unsuitable for this project

- Nothing in the fork is broken as an OpenRCT2 build (it is an untouched upstream
  snapshot; we did not build it here).
- It is unsuitable as a base for this game: it has no energy, grid or industry
  model, it cannot ship without commercial RCT2 assets the player must own, and its
  web port inherits that requirement, so it cannot produce a freely playable live link.

## Decision: B, a new TypeScript web game

| Option | Verdict |
|---|---|
| A. Extend OpenRCT2 (C++ engine or plugin API) | Rejected. No reusable industry work, commercial asset dependency, slow iteration, no free browser deployment |
| B. New TypeScript web game | **Chosen.** Ships to a URL, deterministic simulation is easy to test, original art, and the serverless market-data backend fits the same deployment |

Consequences of the decision:

- The game lives on an **orphan branch, `powered-land`**, in the same repository.
  It shares no files with `develop`, so `/docs` and `/data` mean the game's own
  folders rather than OpenRCT2's.
- Update 2026-12-15: the owner relicensed the game as proprietary (all rights
  reserved, see `LICENSE`), as the next point anticipated.
- The project was first licensed **GPL-3.0-or-later** because it was designed by studying
  GPL code and lives in a GPL repository. No GPL code was copied (see
  `docs/THIRD_PARTY.md`), so the owner could relicense their own original work
  later if they wished.
- Rendering uses the Canvas 2D API with procedurally drawn original sprites
  rather than PixiJS or Three.js: it has no dependencies, is fast enough for the
  1000+ entity target, and keeps the bundle small. This is revisited in
  `docs/ROADMAP.md` under M10.

## Naming

Working titles changed during design (DANCO, then POWEREDLAND). The shipped title
is **Powered Land Tycoon**. The names RollerCoaster Tycoon, SimCity and Catan are
not used in the title, marketing or in-game text.
