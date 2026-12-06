# Assets

All art is original and drawn in code at startup (`client/art.ts`), so the game needs no image files.
`client/public/assets/manifest.json` (deployed as `GeoGod/assets/manifest.json`) describes every sheet:
frame size, frame order, animation timing and anchor points.

## Sheets
| Key | Frame | Layout | Animation | Anchor |
|---|---|---|---|---|
| terrain | 16×16 | 16 columns; frame = (terrainId × 4 + season) × 4 + variant | water & volcanic: 4 frames, 380 ms | top-left |
| overlay | 16×16 | 16 columns; trees 0–39 (5 kinds × 4 seasons × 2 sway frames), bushes 40–47, farm stages 48–52, hut site 56, hut 57, snowy hut 58, campfire 60–63, snow 64–65 | trees 2 frames / 900 ms; campfire 4 frames / 140 ms | centre |
| people | 16×16 | 6 columns (idle, walk A, walk B, sleeping, working, carrying); row = civ slot × 5 + skin tone | walk 160 ms | (0.5, 0.85) |

Terrain ids: 0 ocean, 1 freshwater, 2 river, 3 beach, 4 grassland, 5 temperate forest, 6 tropical forest,
7 desert, 8 savanna, 9 tundra, 10 mountains, 11 swamp, 12 volcanic. Seasons: 0 spring, 1 summer, 2 autumn, 3 winter.

## Replacing art
Draw a PNG with exactly the layout above, put it in `geogod-src/client/public/assets/` with the manifest's file
name (`terrain.png`, `overlay.png`), set `"useFile": true` for that sheet, rebuild. The simulation is unaffected.
People sheets are generated per game because shirts take each civilization's colour; a replacement should be a
greyscale template (planned).

## UI icons and flags
Small icons (population, food, wood, DNA, scroll, chart, save, star, house, globe, eye) and eight flag patterns
are drawn in code (`icon()`, `drawFlag()`), never emoji.
