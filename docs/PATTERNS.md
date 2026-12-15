2026-12-15: produced by reading the sources listed in `docs/THIRD_PARTY.md` (OpenRCT2 fork checkout at commit `09f7505`, Micropolis at commit `c98f6b0`); statements about the originals come from the cited files, not from memory.

# Patterns studied and how we port them

Ground rules for this document:

- We port ideas and algorithms, described here in our own words. No source code was copied; only identifiers (file, function, constant names) are cited so a reader can find the original.
- Numbers quoted from the originals describe their behaviour. Powered Land Tycoon picks its own tuning values.
- Path prefixes: **[O]** = `src/openrct2/` in the OpenRCT2 checkout, **[M]** = `MicropolisCore/src/MicropolisEngine/src/` in the Micropolis repository.
- "Port" bullets are our own design recommendations for an original TypeScript implementation. They are proposals, not descriptions of either original.

## 1. Tile grid storage

Original:

- OpenRCT2, `[O]world/tile_element/TileElementBase.h` and `TileElement.h`: every map element is a packed 16-byte record (`kTileElementSize`). Byte 0 packs element type and direction (plus a quadrant for small scenery and walls); byte 1 holds flags (ghost, invisible, "last element of this tile") plus a nibble of occupied quadrants; then base height, clearance height and owner; the remaining 11 bytes are type-specific. Eight types (`TileElementType.h`: surface, path, track, small scenery, entrance, wall, large scenery, banner) reinterpret the same bytes (`as<T>()`).
- `[O]world/Map.cpp`: all elements of all tiles sit in one contiguous vector (`GameState_t::tileElements`). The elements of one tile are consecutive, ordered by base height, and the last one carries the last-for-tile flag. `[O]world/TilePointerIndex.hpp` keeps one pointer per tile at `x + y * mapSize`, so `MapGetFirstElementAt` is O(1) and callers walk until the flag.
- `TileElementInsert` appends a fresh run (old count + 1) at the end of the vector, copies the tile's elements across with the new one slotted in by height, marks the old run dead and repoints the index. `TileElementRemove` shifts the rest of the run down. `ReorganiseTileElements` rewrites the vector in tile order and rebuilds the index when fragmentation or capacity requires it (`MapCheckFreeElementsAndReorganise`).
- A multi-tile object is stored once per covered tile, each element carrying a sequence index (`[O]world/tile_element/LargeSceneryElement.h: getSequenceIndex`). Units: 32 per tile, 8 per height step (`[O]world/MapLimits.h`).
- Micropolis, `[M]micropolis.h` and `[M]map_type.h`: one `unsigned short` per tile on a fixed 120 x 100 world; the low 10 bits are the tile id (`LOMASK`), the high bits are status flags (powered, conductive, burnable, bulldozable, animated, zone centre).

Port:

- We do not need stacked heights, so skip the variable-length list. Use struct-of-arrays typed arrays of length `W * H`, indexed `i = y * W + x`: `terrain: Uint8Array`, `building: Uint16Array` (instance id, 0 = none), `road: Uint8Array` (4-bit connection mask), `flags: Uint8Array` (powered, conductive, owned), `owner: Uint8Array`.
- Multi-tile buildings: one row in a `buildings` table (anchor x, y, w, h, type, rotation); every covered tile stores the instance id. This is the "one element per covered tile" idea without the 16-byte record. Place and remove are O(footprint) from the table row, never a map scan; lookup is O(1).
- Keep per-tile booleans as bits in one byte, Micropolis style, so flood fills and overlay scans touch a single array. A 256 x 256 map costs under 0.5 MB for all layers.
- Pitfalls: choose row-major once and wrap it in `idx(x, y)` (Micropolis maps are column-major, `x * MAP_H + y`); bounds-check before indexing because typed arrays return `undefined` silently; put a layout version in saves; if a variable-length layer is ever added, never keep indices across a compaction.

## 2. Isometric draw order for multi-tile buildings

Original (OpenRCT2):

- Projection, `[O]interface/Viewport.cpp: Translate3DTo2DWithZ`: rotate (x, y) by the view rotation, then screen x = y - x and screen y = (x + y) / 2 - z, using a shift for the halving.
- `[O]interface/Viewport.cpp: ViewportPaint` cuts the area to redraw into vertical columns one tile wide (32 px at 1:1 zoom). Each column gets a pooled `PaintSession` (`[O]paint/Painter.cpp: Painter::CreateSession`), optionally filled on worker threads.
- `[O]paint/Paint.cpp: PaintSessionGenerate` walks the tiles down that column plus the neighbours whose sprites can overlap it. `[O]paint/tile_element/Paint.TileElement.cpp: PaintTileElementBase` skips a tile whose projected extent (using the tallest clearance height on the tile) lies above or below the column, then paints the tile's elements in stored bottom-up order.
- Each sprite becomes a `PaintStruct` (`[O]paint/Paint.h`) with image, screen position and a 3D bounding box in world units (`CreateNormalPaintStruct`). Sprites whose image rectangle misses the column are dropped (`imageWithinRT`). Child and attached sprites are drawn with their parent (`PaintDrawStruct`).
- Coarse order: `PaintSessionAddPSToQuadrant` buckets each struct by a diagonal index computed from the box's minimum corner (x + y for rotation 0, mirrored for the other three) divided by the tile size; `PaintStructsLinkQuadrants` chains the buckets back to front.
- Fine order: `PaintSessionArrange` handles one bucket together with the next one (`PaintArrangeStructsHelperRotation`). For each pending sprite it scans the later sprites in that window and moves ahead of it (so it is drawn earlier) any whose box tests as behind (`CheckBoundingBox<rotation>`: the other box does not start past this box's end on any axis, and ends at or before this box's start on at least one). `PaintStructsSortQuadrantStable` is a variant that keeps moved sprites in their relative order. `PaintDrawStructs` then draws the list. Our reading: a two-bucket window is enough there because big objects are stored and painted tile by tile (see 1).

Port:

- A single sort key does not work for multi-tile boxes with a fixed camera: with either the back corner or the front corner as key, a long building next to small ones can be ordered wrongly against one of them. Fix it the way the original effectively does, by making every drawable one tile deep: slice each building sprite into vertical strips half a tile wide and give each strip the depth `x + y` of the front-most footprint tile under that strip.
- Then "diagonal `d = x + y`, then layer (ground, road, building strip, agent)" is an exact back-to-front order with no per-frame sort for static content. Cost is O(visible tiles).
- Visible range: inverse-project the four camera corners to tile space and pad by the tallest sprite. Cull by sprite rectangle, not tile centre, or tall chimneys pop at the screen edge.
- Trucks: counting-sort them by their current diagonal each frame (`Int32Array` buckets) and draw them after the tiles of that diagonal; a truck straddling two tiles uses the larger `d`.
- Keep our own pairwise box test ("behind on at least one axis, not in front on any") only for sprites that are not tile-bound, such as wires spanning pylons.
- Pitfalls: integer screen coordinates to avoid seams; sprites must not overhang their tile's screen column or the strip rule breaks; cache static ground per chunk in an offscreen canvas and redraw only dirty chunks.

## 3. Fixed-timestep loop, speed multiplier, render interpolation

Original (OpenRCT2):

- `[O]Game.h`: 40 logic ticks per second (`kGameUpdateFPS`); at most four ticks' worth of backlog is kept (`kGameMaxUpdates`, `kGameUpdateMaxThreshold`); a time scale is clamped to 0.1..5 (`kGameMinTimeScale`, `kGameMaxTimeScale`).
- `[O]Context.cpp`: `RunFrame` measures elapsed time; `UpdateTimeAccumulators` adds elapsed x time scale to an accumulator and clamps it; `RunFixedFrame` calls `Tick()` while a full step is available, then draws once, or sleeps briefly when nothing is due.
- `RunVariableFrame` is used when the frame rate is uncapped and speed is at most 4 (`ShouldRunVariableFrame`). Around each tick `[O]entity/EntityTweener.cpp: preTick/postTick` record positions of guests, staff and vehicles visible in unzoomed viewports. Before drawing, `tween(alpha)` with alpha = accumulator / step moves them to the blended position; `restore()` puts them back before the next tick.
- Game speed is a second multiplier inside the tick: `[O]GameState.cpp: gameStateTick` runs `gameStateUpdateLogic` `1 << (speed - 1)` times (1, 2, 4, 8; a debug-only speed yields 128, see `[O]Game.cpp: GameIncreaseGameSpeed`) and zero times when paused. A network client instead runs up to 10 updates to catch up with the server tick.
- `gameStateUpdateLogic` runs subsystems in a fixed order (date, scenario and finance, weather, tiles, peeps, vehicles, rides, park, research, ...), then drains the action queue (`GameActions::ProcessQueue`) and increments `currentTicks`.

Port:

- Driver on `requestAnimationFrame`: `acc += min(dt, 250 ms)`; `while (acc >= STEP && n++ < MAX_STEPS) { simTick(); acc -= STEP; }`. Suggested STEP = 50 ms (20 Hz is enough for a tycoon and kind to phones), MAX_STEPS = 5, and discard the remainder when the cap is hit.
- Speed = number of identical `simStep()` calls per `simTick()` (1, 2, 4, 8), not a scaled dt. Every step is then the same size, which keeps saves, replays and rival AI deterministic. Pause = zero steps, while UI-only commands still run.
- Interpolate without touching sim state: agents store `prevX/prevY` and `x/y` in `Float32Array`s and the renderer draws `prev + (cur - prev) * alpha`. The original moves entities temporarily and restores them; double buffering is simpler and safer for us. Skip interpolation above 2x speed.
- State carries an integer tick counter; periodic work is `tick % PERIOD === PHASE` (see 6 and 10). No `Date.now()` or `Math.random()` inside the sim; use a seeded PRNG stored in state.
- Pitfalls: a background tab returns with a huge dt (clamp it, do not catch up); the sim must never read from the renderer or the DOM; the float accumulator is for scheduling only, never for sim maths.

## 4. Command pattern with query and execute (undo, deterministic rivals)

Original (OpenRCT2):

- `[O]actions/GameAction.hpp`: every state change is a `GameAction` subclass with `Query(gameState, park)`, which validates and prices without mutating, and `Execute(...)`, which mutates. Parameters go through `Serialise(DataSerialiser&)` for network and replay. Flags live in `[O]actions/CommandFlag.h` (apply, replay, allowDuringPaused, noSpend, ghost, networked).
- `[O]actions/GameActionResult.h`: `Result` holds a `Status` code, error title and message, a map position, `cost`, the `ExpenditureType` to book it under, and an optional typed payload.
- `[O]actions/GameActionRunner.cpp: ExecuteInternal` always queries first (`QueryInternal` adds the pause check and `FinanceCheckAffordability`). A top-level action raised from the UI is not applied on the spot: a client sends it to the server, otherwise it is enqueued for the current tick (`Enqueue`); only client-only previews (ghost, no-spend) and single-player actions raised inside the update loop run immediately. `ProcessQueue`, called at the end of `gameStateUpdateLogic`, executes queued actions ordered by (tick, unique id), relays them to clients, books the cost through `FinancePayment`, records them for replay (`ReplayManager::AddGameAction`) and fires the callback. `QueryNested` and `ExecuteNested` let one action use another.
- Example read: `[O]actions/park/ParkSetLoanAction.cpp` (query: loan ceiling, not negative, enough cash to repay; execute: adjust cash and loan).
- State snapshots for desync checks are tagged with the tick and the scenario random state (`[O]GameState.cpp: gameStateCreateStateSnapshot`, `GameState_t::scenarioRand`).
- There is no undo in this codebase: a search for "undo" under `src/openrct2` and `src/openrct2-ui` found nothing. Undo below is our own addition.

Port:

- Commands are plain serialisable objects `{ type, player, ...params }`. A registry maps `type` to `{ query(state, cmd): Result, execute(state, cmd): Result }` with `Result = { ok, error?, cost, category, pos?, undo? }`.
- `dispatch(cmd)`: run `query` immediately for UI feedback, then enqueue `{ tick, seq, cmd }`. The sim drains the queue at one fixed point in the tick, sorted by (tick, seq), and re-runs `query` before `execute` because state may have changed.
- Rival companies call the same `dispatch` from inside the sim with their own player id: same validation, same ledger, and deterministic given the seed. The log of (tick, seq, cmd) plus the seed is a replay and a bug report.
- Undo: `execute` returns an inverse command or a small tile patch (indices, previous values, refund). Keep a bounded per-player stack. Undo is itself a command and goes through `query`, so it fails cleanly if the tiles changed, a truck is on the road, or the refund window has passed.
- Pitfalls: `query` must be side-effect free (deep-freeze state in dev tests); recompute cost in `execute`, never trust the UI's number; keep placement previews in the renderer only, unlike the original's ghost elements in the map.

## 5. Flood-fill power connectivity

Original (Micropolis):

- `[M]simulate.cpp`: `clearCensus` (phase 0 of the cycle) empties the plant stack and plant counters. During the map scan `doSpecialZone` counts each coal or nuclear plant and pushes its position (`pushPowerStack`).
- `[M]power.cpp: doPowerScan` clears `powerGridMap` (one byte per tile, full resolution) and sets a budget of coal plants x 700 + nuclear plants x 2000 tiles (`COAL_POWER_STRENGTH`, `NUCLEAR_POWER_STRENGTH`). It runs in phase 11 every 2 to 5 cycles depending on speed (`[M]simulate.cpp: simulate`).
- It pops a start position and walks: add one to the used count, and if that exceeds the budget send the "not enough power" message and stop the whole scan; mark the tile; test the four orthogonal neighbours (`testForConductive`: conductive bit set and not yet marked); step to one of them; if more than one was found, push the current tile so the walk returns later; repeat until no unmarked conductive neighbour remains.
- In other words, an iterative depth-first fill with an explicit stack of branch points. Whatever is reached before the budget runs out is powered and the rest is not.
- `[M]zone.cpp: setZonePower` copies the grid bit into the tile's powered flag (plants always count as powered); `doZone` tallies powered and unpowered zones; the residential, commercial and industrial handlers force a negative growth score without power.
- Quirks seen in the source: the stack is a fixed array of (W x H) / 4 entries and `pushPowerStack` silently drops when full; a branch tile is counted against the budget again when popped; fill order follows the order plants were met in the map scan.

Port:

- Our grid tracks megawatts, not tile counts, so label connected components. BFS from every generator and substation over conductive tiles with a preallocated `Int32Array(W * H)` queue, writing `netId: Uint16Array(W * H)`; accumulate supply, demand and storage per net. O(W x H) per rebuild, 4-neighbour only.
- Rebuild only when topology changes (a dirty flag set by build, demolish and outage commands). Each tick just compares supply and demand per net.
- Make the shortfall rule explicit and deterministic: shed by priority class, then by BFS distance from the nearest source (store `dist: Uint16Array` during the fill). That keeps the original's "nearest is served first" feel without depending on scan order.
- Later, model line and substation capacity on a coarser graph of nets and links; keep the tile fill for "is it connected at all".
- Pitfalls: count each tile once; size the queue for the whole map so nothing is dropped; use a generation stamp instead of clearing arrays if rebuilds get frequent; diagonals must not conduct.

## 6. Downsampled overlay maps with smoothing (pollution, land value)

Original (Micropolis):

- `[M]map_type.h`: template `Map<DATA, BLKSIZE>` stores one value per BLKSIZE x BLKSIZE block of tiles; `worldGet` and `worldSet` take tile coordinates and divide. On the 120 x 100 world (`[M]micropolis.h`): block 2 (60 x 50 bytes) for population density, traffic, pollution, land value and crime; block 4 (30 x 25) for terrain density; block 8 (15 x 13 shorts) for rate of growth, fire and police coverage and the commercial rate; block 1 for the power grid.
- `[M]scan.cpp: pollutionTerrainLandValueScan`: for each 2 x 2 block, sum `getPollutionValue` over its tiles (a lookup by tile-id range covering traffic levels, fire, radiation, an industrial range and the port, airport and power plant range) and clamp to 255. Non-empty tiles with ids below `RUBBLE` add to a block-4 accumulator instead (the source calls it terrain memory).
- Land value, only for blocks containing developed tiles: (34 - distance / 2) x 4, where distance is the Manhattan distance to the city centre capped at 64 (`getCityCenterDistance`), plus smoothed terrain density, minus the pollution map from the previous scan, minus 20 where crime exceeds 190; clamped to 1..250. The city centre is the centre of mass of zone centres (`populationDensityScan`).
- Smoothing: pollution gets two passes that ping-pong between two scratch maps (`doSmooth1`, `doSmooth2`, both `smoothDitherMap`): new value = (in-bounds orthogonal neighbours + self) / 4, clamped to 255. An alternative branch walks in serpentine order carrying the division remainder; it is off by default (`donDither` is initialised to 0 in `[M]micropolis.cpp`). Terrain is smoothed once (`smoothTerrain`) and station coverage three times (`smoothStationMap`) with (neighbour sum / 4 + self) / 2.
- `crimeScan`: per block that has land value, 128 - land value + population density (capped at 300) - police coverage, clamped to 0..250. Each scan also records the map average and the worst block.
- Consumers read the coarse maps directly, for example `[M]zone.cpp: getLandPollutionValue` and `evalRes`.

Port:

- `class Overlay { data: Uint8Array; shift: 1 | 2 | 3; w; h }` with `at(tx, ty) = data[(ty >> shift) * w + (tx >> shift)]`. Pollution and land value at half resolution, nature and amenity at quarter, service coverage at eighth. Two shared scratch arrays; swap references and never allocate inside a scan.
- Pipeline per scan: accumulate sources per block (`pollutionByBuildingType[]` scaled by current output), clamp, two smoothing passes, publish. A 5-point kernel is O(cells); a 128 x 128 tile map has 4,096 half-resolution cells.
- The original kernel divides five samples by four, so it gains 25% per pass and leans on the 255 clamp. Use a normalised kernel plus an explicit decay factor so spread and persistence can be tuned separately.
- Land value = base from distance to demand centres (town, interconnect, highway) + nature bonus - pollution - noise. Get distances from one multi-source BFS when centres change, not a Manhattan formula to a single point.
- Schedule each overlay on its own tick phase (see 10) and state cross-map inputs explicitly ("land value reads the last published pollution") so results do not depend on call order.
- Pitfalls: `Uint8Array` wraps modulo 256 on overflow (clamp first or use `Uint8ClampedArray`); pick one rule for out-of-bounds neighbours (the original skips them in one branch and edge-clamps in the other); keep averages and maxima as by-products for the UI and advisors.

## 7. Bounded truck pathing on roads

Original:

- Micropolis does not compute routes; `[M]traffic.cpp` tests reachability with a bounded random walk. `makeTraffic` calls `findPerimeterRoad`, which checks the 12 tiles ringing the 3 x 3 zone in a fixed order and starts from the first road (none gives result -1). `tryDrive` allows up to `MAX_TRAFFIC_DISTANCE` (30) steps: `tryGo` picks among orthogonal road neighbours other than the tile just left, at random when several; every second position is pushed on a small stack; `driveDone` succeeds when a tile next to the current one belongs to the wanted zone type; a dead end pops the stack and costs 3 extra steps, or fails if the stack is empty.
- On success `addToTrafficDensityMap` adds 50 (capped at 240) to the half-resolution traffic map at each saved road position. `[M]simulate.cpp: decTrafficMap` runs once per cycle and subtracts 24, or 34 above 200, zeroing small values. `doRoad` turns density into the light or heavy traffic road tile, which in turn pollutes (see 6).
- Callers `[M]zone.cpp: doResidential`, `doCommercial`, `doIndustrial` attempt a trip with a probability tied to zone population; -1 forces decline and the result feeds the growth score.
- OpenRCT2 guests and staff, `[O]peep/GuestPathfinding.cpp`: `ChooseDirection` runs a bounded depth-first search per candidate exit (`PeepPathfindHeuristicSearch`) and returns only the next direction to take. The score is `CalculateHeuristicPathingScore`: horizontal deltas to the goal with the smaller one divided by 16, plus height difference; ties go to fewer steps.
- Its bounds: junction depth 5 to 8 depending on who is walking (`PeepPathfindGetMaxNumberJunctions`), 200 steps per search path, and a tile budget (15,000 for guests, 50,000 for staff) split across the starting edges. Only "thin" junctions count (`PathIsThinJunction`), and a per-peep history of junctions and tried edges prevents loops.

Port:

- Roads change rarely and trucks are many, so do not search per step. Maintain a road graph (junction, dead-end and building-access nodes; edges with length) updated on road commands, with a `roadVersion` counter.
- Route with A* over graph nodes: binary heap in typed arrays, Manhattan heuristic (admissible on a 4-connected grid), a hard expansion cap (for example 2,000 nodes) and a per-tick budget of route requests with a FIFO for the excess. Cache by `(fromNode, toNode, roadVersion)`.
- Treat "no route within the cap" as game state, as Micropolis does: the site is flagged unconnected and stops shipping, instead of a truck wandering.
- Record traffic the Micropolis way: add to a half-resolution `Uint8Array` as trucks traverse and decay it every N ticks; feed it into edge cost (congestion) and the pollution overlay.
- Pitfalls: trucks keep their path until they reach a tile whose version changed (lazy re-route); break ties by node id so replays match; reuse open and closed arrays with a generation stamp, no allocation per search; cap path length.

## 8. Monthly finance ledger

Original:

- OpenRCT2, `[O]management/Finance.h`: 14 `ExpenditureType` categories (ride construction and running costs, land purchase, landscaping, ticket income, shop and food sales and stock, wages, marketing, research, interest); 16 months retained (`kExpenditureTableMonthCount`); 128 samples for graphs (`kFinanceHistorySize`).
- `[O]management/Finance.cpp: FinancePayment(amount, type)` is the single choke point: it subtracts from cash with clamping, books the amount in row 0 (the current month) of `expenditureTable[month][type]`, and for some categories in a running daily figure. Actions do not touch cash themselves; the runner books `Result.cost` under `Result.expenditure`.
- Cadence comes from the date. `[O]Date.cpp`: a month is 0x10000 units advanced by 4 per tick, and week, fortnight and month starts are bit-mask tests. `[O]scenario/Scenario.cpp: ScenarioUpdate` then calls: daily `FinanceUpdateDailyProfit`; weekly `FinancePayWages` and `FinancePayResearch` (a quarter of the monthly figure each) and `FinancePayInterest` (a fixed-point fraction of the loan scaled by the interest rate); fortnightly `FinancePayRideUpkeep`; monthly `FinanceShiftExpenditureTable` (fold the oldest row into `historicalProfit` once the table is full, shift rows, zero row 0).
- Weekly, `[O]world/Park.cpp: UpdateHistories` pushes cash minus loan, the averaged weekly profit and park value into the 128-entry arrays, newest first.
- Loan: `FinanceInit` sets starting cash, loan, maximum loan and interest rate; `ParkSetLoanAction` changes the loan within the ceiling.
- Micropolis, `[M]simulate.cpp: collectTax` and `updateFundEffects`, `[M]budget.cpp: doBudgetNow`: every 48 time units it computes tax income and requested funding per department. If money is short it funds roads, then fire, then police, scaling the first department that cannot be paid in full. The paid / requested ratio becomes an effectiveness factor used by the simulation.

Port:

- Integer cents everywhere. `ledger: Int32Array(MONTHS * CATEGORIES)` as a ring buffer with a `head` index, so month rollover is O(CATEGORIES) with no row copying. Lifetime totals per category in a `Float64Array`.
- One `post(player, amountCents, category)` used by commands and periodic systems alike, with a ledger per player so rivals are comparable.
- Periods derive from the tick counter (for example D ticks per day, 30-day months): weekly wages, interest and research; monthly rollover plus a history sample into ring buffers of 128 entries for cash, net worth and profit.
- Loan changes are commands with query checks (ceiling tied to net worth, cannot repay more than cash). Interest is posted weekly from an annual rate in basis points using integer maths.
- Borrow the Micropolis idea for upkeep: unpaid maintenance lowers an efficiency factor per asset class rather than letting cash go silently negative.
- Pitfalls: fix one sign convention and document it (the original books payments as negative table entries, so income is a negative payment); never derive balances from floats; assign the category at the call site; test that opening cash + sum(ledger) = cash.

## 9. Research funding and progress

Original (OpenRCT2):

- `[O]management/Research.h`: funding levels none, minimum, normal, maximum; stages initial research, designing, completing design, finished all; each `ResearchItem` has a category and flags.
- State in `[O]GameState.h` (`GameState_t`): funding level, priority category flags, 16-bit progress, stage, expected day and month, last and next item, and the uninvented and invented lists.
- `[O]management/Research.cpp: ResearchUpdate` runs every 32 ticks and adds the per-level rate (`_researchRate`: 0, 160, 250, 400) to progress. On passing 0xFFFF the stage advances: initial calls `ResearchNextDesign`, which picks the first uninvented item whose category is among the player's priorities, else the first in the list; designing moves to completing; completing calls `MarkResearchItemInvented` and `ResearchFinishItem` (unlock plus news item) and returns to initial.
- An empty list leads to `ResearchMarkAsFullyCompleted`, which sets funding to zero through `ParkSetResearchFundingAction`. `ResearchCalculateExpectedDate` turns remaining progress and rate into an expected day and month for the UI. `ResearchItemsShuffle` shuffles the uninvented list.
- Cost is separate from progress: `kResearchCosts` in `[O]management/Finance.cpp` (0, 100, 200, 400 per month) is charged weekly by `FinancePayResearch`. Funding level and priorities change only through a game action.

Port:

- State `{ funding: 0..3, priorities: bitmask, progress: uint16, stage, currentId, done: bitset }`. Every N ticks `progress += RATE[funding]`; advance the stage on overflow.
- Replace the shuffled list with a small tech graph: candidates are undone techs whose prerequisites are done; choose by priority mask, then lowest id, which is deterministic. Show an ETA from remaining progress / rate.
- Charge through the ledger weekly. If cash stays negative for M weeks, drop funding one level through a command the player can see, mirroring how the original routes even automatic changes through an action.
- Unlocks are data: a table from tech id to building types and efficiency modifiers; the build command's `query` checks the bitset.
- Pitfalls: keep cost and rate tables apart so balancing never touches logic; rivals run the same system on their own state; save the stage and progress or a reload loses work in flight.

## 10. Also studied

- Micropolis phase scheduler, `[M]simulate.cpp: simFrame` and `simulate`: speed decides how many frames are skipped, and each call runs one of 16 phases. Phase 0: time, demand valves, census reset. Phases 1 to 8: scan one eighth of the map each (`mapScan`: per-tile work, zone evaluation, plant registration). Phase 9: census, and every 48 time units tax plus evaluation. Phase 10: decay traffic and growth maps. Phases 11 to 15: power, pollution/terrain/land value, crime, population density and fire coverage, each only when the cycle counter is a multiple of a per-speed interval (disasters are checked every cycle in phase 15). Port: spread heavy scans with `tick % PERIOD === PHASE` and slice the per-tile scan into strips so no single tick does everything.
- Zone growth, `[M]zone.cpp: doResidential`, `evalRes`, `doResIn`, `doResOut`: score = global demand valve + local score (land value minus pollution, scaled and capped); no road on the zone perimeter triggers decline outright and no power forces a negative score. Growth or decline happens when the score beats a random threshold, so the chance scales with the score; heavy pollution blocks growth. Port: the same shape for customer demand near our sites, a global market term plus local attractiveness compared with a seeded random draw.
- City evaluation, `[M]evaluate.cpp: cityEvaluation`, `doProblems`, `getScore`, `doVotes`: problem severities (crime, pollution, housing cost, taxes, traffic, unemployment, fire) combine into a 0..1000 score, reduced for funding shortfalls, the share of unpowered zones, fires and tax, adjusted for population change, then averaged with the previous score. Port: a company or region rating built as weighted problems plus smoothing, with the problem list driving advisor messages.
- OpenRCT2 view flags, `[O]interface/ViewportFlags.h` and `[O]paint/Paint.cpp: PaintPSColourifyImage`: a per-viewport bit set (hide or see-through per category, gridlines, height markers, clip view) copied into each paint session and consulted only while painting. Port: a `viewFlags` bitmask owned by the renderer; power, pollution and land value overlays are a translucent pass over the typed arrays; nothing view-related lives in sim state.

---

Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner. Licence and trademark details for both studied works are in `docs/THIRD_PARTY.md`.
