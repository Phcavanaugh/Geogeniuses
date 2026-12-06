# Simulation architecture

## Principles
- **Deterministic.** All randomness comes from `shared/rng.ts` (sfc32). Same seed + same inputs ⇒ same history.
  Tested by replay and by save → load → continue (`tests/sim.test.ts`).
- **Independent streams.** `world`, `weather`, `events`, `genetics`, `behavior`, `names`. Weather is
  further keyed by year (`Rng(seed, 'weather:' + year)`), so no player choice can shift the weather that
  another player on the same seed receives. Tested.
- **Data-driven.** Numbers live in `shared/config/*.json` (traits, genetics, sim, world terrains, buildings,
  point-buy). Code reads them; nothing gameplay-critical is hard-coded.
- **Engine shared by every host.** The same `shared/` code runs in the browser worker, in tests and in the
  harness, and is written to run unchanged inside a Cloudflare Durable Object for the Weekly Challenge.

## State
- `World`: flat typed arrays per tile (terrain, elevation, temperature, moisture, fertility, wild food,
  wood, deposit + amount, water depth, building id, owner, fire, pollution, snow, landmass id,
  nearest-drinking-tile and distance).
- `Person`: id, name, sex, birth tick, civ, settlement, parents, children, partner, genome (Float32Array),
  phenotype (Uint8Array, fixed at birth), skills, job, home, health/max, food reserve, hydration, energy,
  happiness, urge, social, inventory, position, current action/target/path, illness, expecting, life events.
- Dead people move to compact `DeadRecord`s (phenotype, parents, children, cause, life events); their genome is
  kept for about a year (only needed for a pending birth) and then dropped to bound memory.
- `Settlement` (store, buildings, members, radius), `Building` (type, tile, progress, delivered materials,
  residents, farm stage/growth), `Civ`, `SimEvent`, yearly `YearStat`, and a conservation `Ledger`.

## Tick loop (`Sim.step`)
1. Once per day: weather (new year), environment (wild food and wood regrowth by season and rain, winter decay,
   snow, soil recovery, farm growth, store spoilage), remove the dead, rebuild settlement membership,
   per-person daily checks (births, exposure, illness and contagion, healing, accidents, poison, quarrels,
   ageing mortality, urge growth, skill decay, happiness), settlement planning (homes, huts, jobs, milestones,
   famine detection), resource-chunk index rebuild every 3 days, extinction check.
2. Every tick, per person: metabolism, thirst, energy; emergency interrupts (thirst/starvation override any job);
   decide only when the current action has finished (staggered naturally); then perform: move along a cached path,
   then do the action.

## Behaviour (utility AI)
Scores are computed from needs, genes, skills and circumstances, plus small noise; highest wins. Options:
drink, eat, sleep, job work (forage / farm / chop / build), extra foraging in shortages, deposit, explore,
seek partner, family time, care for a child (or an orphan, by empathy), socialize, pray, rest, play (children).
Examples of gene effects: hunger rate sets when people break off work to eat; planning raises the winter
stockpile target; industriousness raises work utility; curiosity adds exploration and accident risk;
parental instinct raises child-care priority; reproductive drive raises urge growth and family-time priority.

## Movement
Straight line when clear (`lineClear`), otherwise A* (8-way, terrain-weighted, no corner cutting, expansion cap).
Paths are cached per person and reused until the destination changes. People drink in passing at any stream.

## Resource search
The map is indexed in 8×8 chunks (total and best tile for wild food and wood). Workers pick a chunk by value
over distance within a range that grows with risk tolerance, curiosity and courage, then the best unclaimed
tile in it. Tile claims spread workers out.

## Technology, buildings, roads, fire
- `Sim.eff(civ)` aggregates technology effects (multipliers such as gather, chop, fish, build, farmYield, spoil,
  illness, childRisk, poison, move, carry, knowledge; additive fireWarmth, coldComfort, quarry, farmDrought) and is
  cached until a technology is learned.
- `researchDaily` adds knowledge and picks research by need ÷ cost; `learnTech` logs discoveries and era changes.
- Buildings carry an optional `upgrade` target; builders deliver every material in the target's cost (wood, stone).
- Footsteps increment a per-tile traffic counter; every 10 days tiles with heavy traffic inside a territory become roads
  (with hysteresis) and traffic decays by 20%.
- Fire: `world.fire` holds remaining burn ticks; burning tiles consume wood and food, can destroy buildings, spread to
  neighbours by fuel and rain, hurt people standing in them (who flee), and are processed every tick only while
  something burns. Natural lightning fires use a per-day stream `Rng(seed, 'events:' + day)`.
- Terrain edits (spring, raise land, meteor, well completion) mark tiles dirty; `refreshTerrain` rebuilds landmasses,
  the drinking-water field (wells count as sources), shorelines and resource chunks.

## Divine powers
`shared/sim/powers.ts`: `powerAvailability` (mana, cooldown) and `applyPower` (validates target, mutates state,
charges mana, sets cooldown, logs an event). Divine weather is a per-world override layered on top of the shared
weather roll, so it never changes the shared stream.

## Conservation
`Ledger` tracks food harvested, divine (Feast), eaten, spoiled, lost on death; wood chopped, used, lost. A test checks
harvested = eaten + spoiled + lost + stored + carried.

## Browser hosting
`client/worker.ts` owns the `Sim`. It runs as many ticks as the requested speed needs within a 40 ms slice
every 50 ms, drops backlog it cannot reach (so the reported speed is honest), and posts:
a frame (~20/s: people as a Float32Array of id/x/y/flags/civ, clock, weather, civ summaries) and every
0.6–1 s a tile update (overlay code per tile, snow, owner) which the renderer diffs.
`client/game.ts` (Phaser 3) draws ground/overlay/snow tilemap layers, pools person sprites with interpolation,
culls off-screen work, and draws lighting, weather and borders.

## Measured throughput (this sandbox, Node 22, single thread)
About 750k person-ticks per second (e.g. 180 people at ~4,000 ticks/s). 25 simulated years for 500 people is
roughly 20–30 s of CPU, which fits a Durable Object turn split across alarm invocations (30 s CPU each).
See BALANCING.md for the harness numbers.
