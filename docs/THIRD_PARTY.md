2026-12-15: produced by reading the sources listed below (a local OpenRCT2 checkout and a fresh shallow clone of Micropolis from GitHub); licence wording is quoted from the files named, not from memory.

# Third-party licence record

This file records which third-party works were studied for Powered Land Tycoon, under what licences, and what was (and was not) taken from them. It is a factual record kept by the project, not legal advice.

## 1. Project licence

Powered Land Tycoon is proprietary: Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved. See `LICENSE` at the repository root; `package.json` says `"license": "UNLICENSED"` (npm's marker for software that is not licensed for reuse), and every source file carries the copyright line.

History: until 2026-12-15 the project was published under GPL-3.0-or-later. The owner relicensed it on 2026-12-15. This was possible because the game contains no code copied or adapted from GPL projects (section 3): OpenRCT2 and Micropolis were studied for ideas and algorithms only, which copyright does not protect. Copies obtained while the GPL applied keep the GPL for those copies.

Keep it that way: no GPL or other copyleft code may be copied or adapted into this project, because that would oblige the project to be released under that licence.

## 2. Third-party works studied

| Work | Upstream URL | Licence, as read in its files | Revision studied | Files read | What was taken |
| --- | --- | --- | --- | --- | --- |
| OpenRCT2 | https://github.com/OpenRCT2/OpenRCT2 (project URL printed in its source headers). The checkout studied is a fork whose `origin` remote is https://github.com/davidtphung/openrct2-danco | GNU GPL version 3. `licence.txt` is the text of the GNU General Public License, Version 3, 29 June 2007. `readme.md` section 6 says: "OpenRCT2 is licensed under the GNU General Public License version 3 or (at your option) any later version." Source file headers say: "OpenRCT2 is licensed under the GNU General Public License version 3." | Branch `develop`, commit `09f750515e5d39e9bd87a096917598d9afcebe1b` (dated 2026-12-02), local read-only checkout | See 2.1 | Ideas and algorithms only. No source code, no art, no audio, no text, no names. |
| Micropolis (MicropolisCore engine inside the `micropolis` repository) | https://github.com/SimHacker/micropolis | GNU GPL version 3 or later, with additional terms from Electronic Arts under GPL section 7 (per-file header, quoted in section 4). The repository also carries `MicropolisPublicNameLicense.md`, the "MICROPOLIS" PUBLIC NAME LICENSE, Version 1, October 1st, 2024, Copyright (C) 2024 Micropolis GmbH, which governs use of the name. `micropolis-activity/COPYING` and `micropolis-java/COPYING` begin with the GNU GPL version 3 text. | Branch `master`, commit `c98f6b08519887b450d9be198bfca5237aab6d0c` (dated 2026-02-10), shallow clone made 2026-12-15 | See 2.2 | Ideas and algorithms only. No source code, no art, no audio, no text, no names. |

Precision on "no text, no names": `docs/PATTERNS.md` cites file, function and constant names and a few numeric constants from both works so that readers can locate what was studied, and this file quotes licence wording. Nothing else from either work appears in this repository, and none of it is used in the game.

### 2.1 OpenRCT2 files read

All paths are under `src/openrct2/` unless stated.

- Read in full: `world/tile_element/TileElementBase.h`, `world/tile_element/TileElement.h`, `world/tile_element/TileElementType.h`, `world/tile_element/SurfaceElement.h`, `world/TilePointerIndex.hpp`, `world/MapLimits.h`, `paint/Paint.h`, `paint/Boundbox.h`, `paint/Paint.SessionFlags.h`, `interface/ViewportFlags.h`, `GameState.cpp`, `actions/GameAction.hpp`, `actions/GameActionResult.h`, `actions/CommandFlag.h`, `management/Finance.cpp`, `management/Finance.h`, `management/Research.h`, `entity/EntityTweener.cpp`.
- Read in part: `world/Map.cpp` (element storage, insert, remove, reorganise), `world/tile_element/LargeSceneryElement.h`, `paint/Paint.cpp` (lines 10 to 890), `paint/Painter.cpp` (session pool), `paint/tile_element/Paint.TileElement.cpp` (`PaintTileElementBase`), `interface/Viewport.cpp` (`ViewportPaint` and neighbours, `Translate3DTo2DWithZ`), `Context.cpp` (frame and tick functions), `Game.h`, `Game.cpp` (speed functions), `GameState.h` (the state struct), `actions/GameActionRunner.cpp` (queue, query, execute), `actions/park/ParkSetLoanAction.cpp`, `actions/park/ParkSetResearchFundingAction.cpp`, `management/Research.cpp` (update, stage and selection logic, shuffle), `scenario/Scenario.cpp` (day, week, fortnight, month updates), `world/Park.cpp` (history update), `Date.cpp` and `Date.h` (tick constants), `peep/GuestPathfinding.cpp` (limits, heuristic, the search function's description, `ChooseDirection` setup).
- Licence files: `licence.txt` (opening lines), `readme.md` (licence section).
- `src/openrct2-ui/` was not studied; it was only searched (together with `src/openrct2/`) for the word "undo", which does not occur.

### 2.2 Micropolis files read

All paths are under `MicropolisCore/src/MicropolisEngine/src/` unless stated.

- Read in full: `power.cpp` (including its licence header), `scan.cpp`, `traffic.cpp`, `budget.cpp`, `map_type.h`.
- Read in part: `simulate.cpp` (phase loop, census, tax, map scan, road handling, special zones), `zone.cpp` (zone dispatch, power flag, residential, commercial and industrial evaluation), `evaluate.cpp` (evaluation and score), `position.h` (direction helpers), `micropolis.h` (constants and map member declarations, by search), `micropolis.cpp` and `utilities.cpp` (single lines, by search).
- Repository root: `MicropolisPublicNameLicense.md` (in full), `README.md` (in full), opening lines of `micropolis-activity/COPYING` and `micropolis-java/COPYING`.
- Not read: `generate.cpp` and every other file in the repository, including all art, sound, city files and manuals.

## 3. Code copied or adapted

**None.** As of 2026-12-15 this repository contains no source code copied, translated or adapted from OpenRCT2, Micropolis or any other third-party project. `docs/PATTERNS.md` describes the studied algorithms in our own words, and implementations are to be written from those descriptions.

Rule for the future. If any third-party code is ever copied or adapted (a line-by-line translation into TypeScript counts as adapting), then in the same change:

1. The file that receives it keeps the original copyright notice and GPL header, and for Micropolis code also the complete "ADDITIONAL TERMS per GNU GPL Section 7" notice.
2. The file states that it was modified, by whom and when.
3. This section gains an entry with: our file path, the upstream project, upstream file path and commit, and a short description of what was taken and changed.
4. The licence is checked for compatibility with `GPL-3.0-or-later` before merging. Code taken from Micropolis brings its additional terms with it.

No art, audio, text, map or data file from either project may be added under any circumstances without a separate entry here and the owner's approval.

## 4. Trademark notes

- The names "RollerCoaster Tycoon", "SimCity" and "Catan" are not used in the game, its user interface, its code, its assets or its description. No art, audio or text from those games, or from the OpenRCT2 and Micropolis repositories, is used.
- Check performed on 2026-12-15: before these two documents were added, none of the project's own files (everything outside `node_modules`) contained "rollercoaster", "simcity", "catan", "micropolis" or "openrct". The names now appear only in `docs/PATTERNS.md` and `docs/THIRD_PARTY.md`, to identify the works studied.
- Catan was not studied at all. Who owns the "RollerCoaster Tycoon" and "Catan" marks was not looked up for this record; the rule is simply that we do not use them.

Micropolis, additional terms from Electronic Arts. The header of every engine source file read (quoted here from `power.cpp`, lines 21 to 39, with comment markers and line breaks removed and spelling as in the original) says:

> ADDITIONAL TERMS per GNU GPL Section 7
>
> No trademark or publicity rights are granted. This license does NOT give you any right, title or interest in the trademark SimCity or any other Electronic Arts trademark. You may not distribute any modification of this program using the trademark SimCity or claim any affliation or association with Electronic Arts Inc. or its employees.
>
> Any propagation or conveyance of this program must include this copyright notice and these terms.
>
> If you convey this program (or any modifications of it) and assume contractual liability for the program to recipients of it, you agree to indemnify Electronic Arts for any liability that those contractual assumptions impose on Electronic Arts.
>
> You may not misrepresent the origins of this program; modified versions of the program must be marked as such and not identified as the original program.

The header continues with a warranty disclaimer that "supplements the one included in the General Public License" (the program is provided "AS IS," WITH ALL FAULTS). The same header carries the copyright line "Copyright (C) 1989 - 2007 Electronic Arts Inc."

Micropolis, the name. `MicropolisPublicNameLicense.md` states: "The name/term "MICROPOLIS" is a registered trademark owned by and exclusively licensed to Micropolis GmbH (Micropolis Corporation, the "licensor")." Its terms, in summary: give attribution when using the code under that name, and also "when the trademark is used in works where the Micropolis project is covered, for example in blogs, online texts, scientific works etc."; acknowledge that the name is a commercial registered trademark licensed revocably for non-commercial use with the game; "Do not use "MICROPOLIS" more prominently than your own company, product or service name"; do not use it in marketing, book or magazine covers, domain names or prominent account names without written permission; cease use if the mark is found to be diluted; jurisdiction is the Netherlands.

Our position: the game is not called, and does not mention, Micropolis. Because these two documents discuss the project, we include the attribution that licence prefers:

> Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner.

## 5. npm runtime dependencies

Placeholder table, to be completed when the first build is published. Licences were read from each package's `package.json` and `LICENSE` file in `node_modules` on 2026-12-15.

| Package | Version range (installed) | Licence | Distributed with the game |
| --- | --- | --- | --- |
| `preact` | `^11.3.0` (11.3.0) | MIT | Yes, bundled |
| `@supabase/supabase-js` | `^2.120.0` (2.120.0) | MIT | Yes, bundled |

Notes:

- Dev dependencies (Vite, TypeScript, ESLint, Vitest, Playwright and their plugins and type packages) are build and test tools. They are not distributed with the game and are not listed here.
- `@supabase/supabase-js` pulls in further runtime packages that end up in the bundle (`@supabase/auth-js`, `functions-js`, `postgrest-js`, `realtime-js`, `storage-js` and their own dependencies). The ones spot-checked today declare MIT, and `tslib` declares 0BSD. The full transitive list still needs rows here before release.
- The MIT licence requires its copyright and permission notice to accompany copies, so a published build should ship these notices (for example a generated licences file).

## 6. Limits of this record

- Not verified: whether commit `09f7505` exists in the upstream OpenRCT2 repository, or how the fork studied differs from upstream in the files read.
- Not read: the Micropolis wiki licence page that its `README.md` links to (it is not in the repository). The licence statements above come from the source header, `MicropolisPublicNameLicense.md` and the two `COPYING` files.
- Only the files listed in 2.1 and 2.2 were read. Statements in `docs/PATTERNS.md` are limited to them.
