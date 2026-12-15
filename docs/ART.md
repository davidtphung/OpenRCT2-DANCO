# Art and audio style guide

All art and audio in Powered Land Tycoon is original and generated in code. There
are no image, font or sound files in the repository, and nothing is taken from
RollerCoaster Tycoon, OpenRCT2, SimCity, Micropolis, Catan or any other game.

## Principles

1. **Readable first.** At a glance you can tell what a building is, whose it is, and whether it is working. Charm comes second.
2. **Toy-box isometric.** Chunky shapes, soft daylight, visible machinery. Sites look like models on a table, not photographs.
3. **Never colour alone.** Every status that matters also has a glyph, a word or a pattern: `HOT`, `LOW`, `PERMIT`, dashed outlines for refusals.
4. **Motion means something.** Smoke rises only from plants that are running, blades turn with the wind model, lights blink on served halls. Reduced-motion mode removes all of it without hiding information.

## Projection and grid

- Classic 2:1 diamond tiles, 64×32 pixels at zoom 1. The viewer looks from the south; there is no camera rotation.
- A sprite is drawn from three primitives: boxes (top, left, right faces), vertical cylinders, and gabled roofs.
- Face shading is fixed: top 100%, south-west face 82%, south-east face 64%. Outlines are a 60% tint of the fill, 0.6 px.
- Sprites are painted once at 2× and cached; live details (blades, smoke, lights, progress bars) are drawn over them each frame.
- Tall structures may rise up to 132 px above their footprint.

## Palette

| Use | Colours |
|---|---|
| Firms (Okabe-Ito, colourblind-safe) | Player `#56B4E9`, Ironvale `#D55E00`, Atomwright `#CC79A7`, Sunderly `#009E73`, Magpie `#F0E442` |
| Energy sources (charts and map) | Nuclear `#CC79A7`, geothermal `#D55E00`, hydro `#0072B2`, coal `#3d3d3d`, gas `#E69F00`, wind `#56B4E9`, solar `#F0E442`, storage `#009E73`, imports `#9aa4ad` |
| Heat-map overlays | A five-stop viridis-like ramp (dark purple to yellow), perceptually ordered |
| Interface | Navy panels `#1e303d`, ink `#eef4f7`, accent `#ffd34d`, good `#3fbf7f`, warning `#e69f00`, bad `#d55e00` |
| Ground by parcel type | Plains green, forest deep green, silica flats sand, playa pale cream, ridge and mesa ochre, geothermal field tan with blue pools |

A firm's colour appears as a trim band on its buildings and as the parcel border,
never as the whole building, so source colours and firm colours do not fight.

## Interface

- Rounded panels, thick bottom borders on buttons (they look pressable), one accent colour.
- Numbers use tabular figures. Money is abbreviated ($1.2M); the unit is always shown.
- Every technical term is underlined with a dotted accent line and explains itself on hover or focus.
- Minimum touch target 44 px. The layout collapses to a bottom toolbar below 720 px.
- Text and buttons scale from 85% to 140% in settings.

## Audio

Synthesised with the Web Audio API: two or three oscillators and an envelope per
effect. Placement is a low thud plus a bright tick; errors are a falling
sawtooth; cash is a rising pair of triangles; alerts are a two-tone square.
There is no music yet. Sound can be muted from the top bar.

## Adding a building

1. Add its data to `data/buildings.json`.
2. Add a painter to `PAINTERS` in `src/render/sprites.ts` using `pen.box`, `pen.cyl`, `pen.roof` and `pen.trim(…, firm)`.
3. Keep the silhouette distinct from its neighbours in the same category at 50% zoom.
4. If it has a running state, add its live detail in `Renderer.drawBuilding`.
