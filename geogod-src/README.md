# GeoGod

A browser civilization-and-evolution simulator for friends and family. You design the founding
population's inheritable genes; every inhabitant is a real simulated individual who forages, drinks,
sleeps, builds, farms, forms a family and dies. Over generations the population evolves through
who survives and who has children.

Live: **https://geogeniuses.win/GeoGod/** (the path is case-sensitive)

## What works today (Phases 1–3 playable; see the roadmap for gaps)

- **Simple mode (the default):** the 46 traits are grouped into seven gifts — Brawn, Health, Mind, Work ethic,
  Heart, Family, Hardiness (`shared/genetics/buckets.ts`). Time stops at the end of each year (or every 5/10 years)
  and shows what happened, what killed people, hints, and how each gift drifted. The god may nudge one gift per
  year: strengthen or weaken it (about 4 points on every trait in the bucket, written into everyone's genes so
  children inherit it) or add variety (spreads people out around the average). Each civilization is guided by
  you, a rival computer god (answers its people's top prayer each year), or no god (evolution only). Detailed mode is unchanged.

- **Checkpoint mode** (simple mode, the default under "Time"): people and animals are drawn strolling at a calm pace (the People button hides them). At each checkpoint the god spends
  gift points, uses powers, may issue a **sterilization decree** (pick a gift or a single trait and a line; until the next
  checkpoint nobody below it can have children, and those barred are unhappier), and picks when the next checkpoint comes:
  1, 5, 10 or 20 years later. Longer stretches earn more gift points (1/2/3/4) and mana. A **war stance** (peaceful, as they please, aggressive) decides whether the player's people start wars; Whisper of peace at a checkpoint is a truce with everyone until the next one. The years are then simulated
  straight through and the next checkpoint shows what changed. See `shared/sim/generations.ts` and `client/generations.ts`.

- **Generations mode** (simple mode, chosen under "Time"): play in rounds. Before each generation you spend 3 gift points
  (more variety in a gift, or strengthen one gift by taking from another) and your mana; then 10/20/30 years play out on
  their own and you get a generation report. See `shared/sim/generations.ts`.

- Seeded procedural worlds (64–256 tiles square): oceans, lakes, rivers, 12 biomes, deposits, climate, seasons.
- 46 inheritable traits on a multi-locus diploid genome with recombination and mutation.
- Individuals with needs (food reserve, water, energy, health, happiness, family urge), utility-based AI,
  A* pathfinding, skills that are learned and forgotten, families, kin-avoidance, births and deaths.
- Hunger split into hunger rate, appetite, metabolism and food efficiency; fertility separate from drive.
- Foraging, fishing, wood-cutting, huts, farm plots with sowing/growth/harvest and soil depletion.
- Weather drawn from an independent stream (droughts, cold years), illness and contagion, accidents,
  poison, exposure, quarrels, famine.
- Multiple civilizations in one world (up to 4), civilization designer with presets and optional point budget.
- Technology: 52 discoveries from the Primitive to the Futuristic era, driven by a knowledge resource that
  people produce (intelligence, creativity, curiosity, learning, explorers, schools). Agriculture must be discovered
  before anyone farms. Each technology has real effects (tools, fishing, pottery and granaries cut spoilage,
  medicine, weaving, wells, writing, bronze, the wheel, masonry, irrigation…).
- Buildings that respond to need: huts, timber houses and stone houses (upgrades), granary, well, school, farm plots;
  stone quarrying; roads that wear in where people walk.
- 24 divine powers in five groups (create, bless, guide, destroy, genes) with mana, cooldowns, targeting preview and
  confirmation for destructive ones. Meteors leave craters, wildfires spread through forests and buildings,
  springs create drinkable water, raised land joins the map.
- 20 rare inherited mutations (giant, miniature, twins, regeneration, long-lived, cat's eyes, fireproof, green skin,
  exceptional memory, magical affinity, fleetfoot, frostheart, ironhide and more) with dominant/recessive inheritance and hidden carriers.
- Natural wildfires from dry-weather lightning (optional).
- Pixel-art world generated in code: animated water, swaying trees, seasons, snow, day/night, campfire glow,
  rain/snow particles, territory borders, data overlays (fertility, wild food, temperature).
- Inspect anyone: needs vs. genes vs. learned skills, parents, children, life story, family tree, follow, favourite.
- Population, births/deaths, food, wellbeing charts; per-trait mean/median/SD/min/max, histogram, history vs. founders.
- Event history; speeds pause–32× with the actually-achieved speed shown; save, load, duplicate, delete (IndexedDB);
  autosave every 2 minutes and when the tab is hidden.

Not built yet: buildings for eras after Ancient, government, trade, war, migration/new settlements, the Weekly Challenge and multiplayer. See `docs/DEVELOPMENT_ROADMAP.md`.

## Run it locally

```bash
cd geogod-src
npm install
npm run dev        # http://localhost:5173
npm test           # unit + integration tests (about 2 minutes)
npm run harness    # headless balancing runs -> docs/harness-results.md
npm run build      # type-check and build into ../GeoGod (what GitHub Pages serves)
```

## Layout

```
geogod-src/
  shared/            engine shared by browser, tests and (later) the server
    config/*.json    every tunable number: traits, genetics, sim, world, buildings, point-buy
    rng.ts           seeded generator + named independent streams
    world/           noise, world generation, terrain, A* pathfinding
    genetics/        genome, founders, inheritance, mutation, point costs
    sim/             individuals, behaviour, settlements, save/load, render views
  client/            Vite + Phaser 3 front end; the simulation runs in a Web Worker
  tests/             vitest suites
  tools/harness.ts   balancing harness
  docs/              design, architecture, genetics, balancing, assets, roadmap, deployment
../GeoGod/           build output served at geogeniuses.win/GeoGod
```

Documentation: [GAME_DESIGN](docs/GAME_DESIGN.md) · [SIMULATION_ARCHITECTURE](docs/SIMULATION_ARCHITECTURE.md) ·
[GENETICS](docs/GENETICS.md) · [BALANCING](docs/BALANCING.md) · [ASSET_MANIFEST](docs/ASSET_MANIFEST.md) ·
[DEVELOPMENT_ROADMAP](docs/DEVELOPMENT_ROADMAP.md) · [DEPLOYMENT](docs/DEPLOYMENT.md)
