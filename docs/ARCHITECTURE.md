# Architecture

How Powered Land Tycoon is put together, measured against ten principles taken
from studying RollerCoaster Tycoon's open-source reimplementation (OpenRCT2).
The study notes are in `docs/PATTERNS.md`; no code was copied
(`docs/THIRD_PARTY.md`). Each principle is marked **done**, **partial** or
**not started**, so this file doubles as the engineering backlog.

## Diagram

```
                 player input (mouse, touch, keys)          rival AI (src/sim/ai.ts)
                              |                                      |
                              v                                      v
   +----------------------------------------------------------------------------------+
   |  COMMANDS  src/sim/commands.ts   build, road, demolish, bid, trade, research ... |
   |  validated, serialisable, undoable; the only way state changes                   |
   +----------------------------------------------------------------------------------+
                              |
                              v
   +----------------------------------------------------------------------------------+
   |  MODEL: deterministic simulation  src/sim/   (no DOM, no clock, seeded RNG)      |
   |                                                                                  |
   |  tick.ts  one tick = one game hour                                               |
   |    hourly : weather -> firm demand -> grid dispatch -> industry -> trucks        |
   |    daily  : events, market prices and roll, construction, auctions, AI,          |
   |             contracts, trade, footprint, overlays, opinion, finance              |
   |    monthly: SLAs, demand charges, ledger close, utility planning                 |
   |                                                                                  |
   |  state (plain data): map tiles (typed arrays), parcels, buildings, firms, grid,  |
   |  market, events, trucks, footprint, overlays                                     |
   |  derived.ts: per-firm aggregates cached by revision                              |
   |  data/*.json: buildings, plants, commodities, research, events, scenarios        |
   +----------------------------------------------------------------------------------+
            | read only                         | saveState / loadState (JSON)
            v                                   v
   +---------------------------+     +----------------------------------------------+
   |  VIEW  src/render/        |     |  PLATFORM  src/platform/                     |
   |  cached ground layer,     |     |  login, IndexedDB saves, migrations, sync,   |
   |  depth-sorted sprites,    |     |  profile, leaderboard, email                 |
   |  overlays, particles      |     +----------------------------------------------+
   +---------------------------+
            ^                                   +----------------------------------+
            |                                   |  MARKET  src/market + server/    |
   +---------------------------+                |  /api/market/* -> providers ->   |
   |  CONTROLLER  src/game/    |<---------------|  cache -> fallback; snapshot is  |
   |  fixed-step loop, speed,  |   baseline     |  frozen into the game config     |
   |  feedback, autosave       |   at start     +----------------------------------+
   +---------------------------+
            ^
            |
   +---------------------------+
   |  UI  src/ui/ (Preact)     |
   +---------------------------+
```

Engine decision: **B, a new TypeScript web game** (see `docs/AUDIT.md`). The
renderer is a hand-written Canvas 2D pipeline rather than PixiJS or Three.js.

## The ten principles

| # | Principle | Status | Where, and what is missing |
|---|---|---|---|
| 1 | Deterministic fixed-timestep sim separated from rendering | **Done** | `src/sim` has no DOM or clock access (lint-enforced). Tests prove same seed + same commands = same hash, and that save, load, continue matches an uninterrupted run. The renderer only reads |
| 2 | Data-oriented layout; integer maths; 5,000+ agents at 60 fps | **Partial** | Map layers are typed arrays. Buildings, firms and trucks are plain objects and the sim uses floating point. 1,300 buildings step in under 1 ms a tick. There is no 5,000-agent benchmark because there is no peep system yet |
| 3 | Tile-element map: a stack of elements per tile with height and clearance | **Not started** | The map is flat: one tile kind, one building id and one parcel id per tile. No terrain height, wires, pipes or stacked elements |
| 4 | Entity pool with peeps (workers, tenants, trucks, inspectors), shared pathfinding, needs, thoughts | **Partial** | Trucks are entities that path over the road graph (breadth-first search) and gate construction. There are no workers, tenants or inspectors, no needs or thought bubbles, and no pooled struct-of-arrays storage |
| 5 | Object and data-driven content | **Done for data, not for art** | Buildings, plants, commodities, research, events, scenarios, regions and the codex are JSON. A new building still needs a painter function in `src/render/sprites.ts` |
| 6 | Isometric paint pipeline: depth sort, dirty rectangles, atlases, chunked culling, rotation, zoom | **Partial** | Depth sort by front corner, viewport culling, cached ground layer, cached sprites, continuous zoom. No dirty-rectangle invalidation (the frame is redrawn), no sprite atlas, no 4-way rotation |
| 7 | Command pattern for every player action | **Done** | 26 command types; rivals use the same path. Undo and redo cover build, road and demolish only. Commands are not yet recorded into a replay log |
| 8 | Scenarios, objectives, failure conditions, research tree | **Done** | Ten scenarios with data-defined objectives, bankruptcy and catastrophe as failures, a 24-technology tree |
| 9 | Plugin or script API for mods | **Not started** | Content can be modded by editing JSON; there is no runtime script API |
| 10 | Performance budget and a headless benchmark | **Partial** | `tests/sim/perf.test.ts` budgets the tick with 1,000+ buildings; `scripts/probe.ts` runs whole games headless and prints ticks per second (about 20,000). No per-milestone profiling history, no render benchmark beyond the frame-time check in the browser test |

## Systems asked for that do not exist yet

- **Peep needs and satisfaction loops**, thought bubbles, and a campus rating (the analogue of a park rating).
- **Facility ratings** (efficiency, reliability, safety, environmental impact) as the analogue of ride ratings. The numbers exist per firm (PUE, uptime, emissions, opinion) but are not rolled into per-facility ratings.
- **Rotation**, terrain height, wires and pipes as map elements.
- **Replays** and multiplayer. The command log and determinism make both possible; neither is built.

## Milestone map (RCT-lessons ordering)

| Milestone | State |
|---|---|
| M1 deterministic core loop, tile map, isometric renderer | Done (flat map, no rotation) |
| M2 entities and peeps, pathfinding, needs and thoughts | Trucks only. **Next up** |
| M3 command system, undo/redo, save/load | Done |
| M4 power, cooling, energy sim, overlays | Done |
| M5 economy, finance, scenarios, research | Done |
| M6 live data layer and commodities | Built; live paths unverified (no keys) |
| M7 market layer and rivals | Done; rivals do not trade with each other |
| M8 login, cloud sync, education mode | Done in demo mode; Supabase unverified |
| M9 industries expansion, content pipeline, plugin API | Industries built and thin; no plugin API |
| M10 polish, accessibility, performance, deploy | Live on GitHub Pages; installable and offline; Mac build workflow added, unbuilt |

## M2 task list (the next real piece of engineering)

1. Entity pool in struct-of-arrays form (`Int16Array` positions, `Uint8Array` state, type and owner), saved with the game.
2. Shared flow-field pathfinding per destination over roads and site tiles, so thousands of agents share one search.
3. Worker agents with a shift state machine (commute, work, break, leave) and needs (pay, comfort, safety) that feed building efficiency.
4. Tenant and inspector agents: visits that set facility ratings; thoughts ("Too hot in hall 3") shown on hover and in a feed.
5. Campus rating from facility ratings and thoughts; feed it into lease demand and opinion.
6. Benchmark: 5,000 agents stepping and drawing inside the 16.6 ms frame budget, in CI.
