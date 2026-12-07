# Assets

All art is original and drawn in code at startup (`client/art.ts`), so the game needs no image files.
`client/public/assets/manifest.json` (deployed as `GeoGod/assets/manifest.json`) describes every sheet:
frame size, frame order, animation timing and anchor points.

## Sheets
| Key | Frame | Layout | Animation | Anchor |
|---|---|---|---|---|
| terrain | 16×16 | 16 columns; frame = (terrainId × 4 + season) × 4 + variant | water & volcanic: 4 frames, 380 ms | top-left |
| overlay | 16×16 | 16 columns; trees 0–39 (5 kinds × 4 seasons × 2 sway frames), bushes 40–47, farm stages 48–52, hut site 56, hut 57, snowy hut 58, campfire 60–63, snow 64–65, timber house 66 (snowy 67), stone house 68 (snowy 69), granary 70, well 71, school 72, construction site 73, fire 76–79, roads 80–95 (frame = 80 + N1 E2 S4 W8 neighbour mask), townhouse 96 (snowy 97), apartment 98, tower 99, skyscraper 100, market 101, castle keep 102, library 103, hospital 104, power plant 105, spaceport 106, windmill 108–111, factory 112–115 (the sheet is now 256×128) | trees 2 frames / 900 ms; campfire and fire 4 frames / 140 ms | centre |
| animals | 16×16 | 64×48: rows deer, wolf, bear; columns standing, walk A, walk B, alert/attack | walk 2 frames / 170 ms | (0.5, 0.85) |
| acticons | 8×8 | 144×8: 18 activity icons over heads in watch mode (order in manifest.json) | none | (0.5, 1) |
| peopleEras | 16×16 | 192×384: six people templates stacked, one outfit per era (Stone age, Ancient, Medieval, Industrial, Modern, Futuristic) | shirt/skin/hair key colours | (0.5, 1) |
| techtiles | 16×16 | 256×64: cobble, paved and rail road autotiles (rows 0-2, mask 1N 2E 4S 8W), pasture, machine-farmed field stages, raft/sailboat/steamship, street lamp (row 3) | none | (0.5, 0.5) |
| techicons | 16×16 | 208×64: one icon per technology in techs.json order, 13 per row | none | (0.5, 0.5) |
| boats | 32×16 | 256×96: raft, war canoe, sailboat, steamship, motorboat, hover-boat; back layer, front hull, wake | none | (0.5, 13/16) |
| military | 16×16 | 96×16: palisade gate, stone gatehouse, watchtower, barracks, armory, fort (flags in roof key colours) | key colours | (0.5, 0.5) |
| walls | 16×16 | 256×32: palisade and stone-wall autotiles (mask 1N 2E 4S 8W) | none | (0, 0) |
| people (template) | 16×16 | 192×64: rows 0 woman, 1 man, 2 child, 3 elder; columns 0–1 idle, 2–5 walk, 6 asleep, 7–8 work, 9–10 carrying, 11 ill. Drawn in key colours (shirt #ff00ff/#cc00cc/#990099, skin #00ffff/#00cccc/#009999, hair #ffff00/#cccc00/#999900) which `client/people.ts` replaces per civilization × 5 skin tones × 4 hair colours (grey for elders) | walk 4 frames / 110 ms; work and carry 2 / 170 ms; idle 2 / 700 ms | (0.5, 0.85) |

Terrain ids: 0 ocean, 1 freshwater, 2 river, 3 beach, 4 grassland, 5 temperate forest, 6 tropical forest,
7 desert, 8 savanna, 9 tundra, 10 mountains, 11 swamp, 12 volcanic. Seasons: 0 spring, 1 summer, 2 autumn, 3 winter.

## Current art
The terrain sheet, the character template, the animal sheet and the full 256×128 overlay sheet in use (`client/public/assets/terrain.png`, `people.png`, `animals.png`, `overlay.png`) were drawn by ChatGPT to this
layout in December 2026; the code-generated sheets remain as the fallback.

## Replacing art
Draw a PNG with exactly the layout above, put it in `geogod-src/client/public/assets/` with the manifest's file
name (`terrain.png`, `overlay.png`), set `"useFile": true` for that sheet, rebuild. The simulation is unaffected.
A replacement people sheet is a template in the key colours above: save it as `people.png` and set `useFile` to true.

## UI icons and flags
Small icons (population, food, wood, DNA, scroll, chart, save, star, house, globe, eye, bolt, bulb, mana), one 10×10
glyph per divine power (`powerIcon()`, framed in its category colour) and eight flag patterns are drawn in code, never emoji.

Note: the game brightens the water rows (terrain 0-2) and slightly saturates land in code at load (`vividTerrain` in client/game.ts), so a replacement terrain.png will look a little more vivid in game than in an image viewer. Forest trees are drawn in clumps (`treeShown` in shared/sim/view.ts); every forest tile still holds its wood.

Roof key colours: in overlay.png, building roofs are drawn in #ff00ff / #cc00cc / #990099 (light/main/shadow). The game stacks one recoloured copy of the overlay sheet per civilization (plus a neutral one for unowned buildings) and picks the copy by the tile's owner.
