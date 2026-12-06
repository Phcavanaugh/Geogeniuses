# Balancing

All numbers are configurable defaults that need playtesting; nothing here is a validated target.
Tuning lives in `shared/config/sim.json` (needs, ageing, reproduction, disease, accidents, exposure, food,
farming, settlement), `world.json` (terrain yields and regrowth), `genetics.json` and `points.json`.

## The harness
`npm run harness -- [years] [seeds] [size] [outfile]` runs every founder strategy below on every seed,
headless, and writes a Markdown report (`docs/harness-results.md`). Strategies: balanced defaults;
high fertility + drive; low fertility + high parental care; intelligence + curiosity; strength + aggression;
cooperation + industriousness; low metabolism + high food efficiency; environmental tolerance; narrow
diversity (every trait ±2); broad diversity (every trait ±35).

## Latest results (60 years × 4 seeds × 96×96, 20 founders) — see harness-results.md for every run
| Strategy | Median final | Median peak | Extinct | Mean births |
|---|---|---|---|---|
| Balanced | 49 | 60 | 1/4 | 111 |
| High fertility + drive | 42 | 63 | 1/4 | 175 |
| Low fertility + parental care | 38 | 46 | 1/4 | 69 |
| Intelligence + curiosity | 40 | 49 | 1/4 | 105 |
| Strength + aggression | 21 | 39 | 1/4 | 88 |
| Cooperation + industriousness | 33 | 63 | 1/4 | 112 |
| Low metabolism + high efficiency | 72 | 102 | 0/4 | 227 |
| Environmental tolerance | 42 | 66 | 1/4 | 109 |
| Narrow diversity | 29 | 62 | 1/4 | 100 |
| Broad diversity | 38 | 75 | 1/4 | 147 |

## What the results say
- **No scripted growth, real boom and bust.** Populations grow from 20 to 40–150, crash in drought or cold
  years (one run lost 85% in a single famine) and recover. Crashes come from the weather stream, identical
  for every strategy on a seed.
- **One seed (h2) is lethal for almost every strategy**: the founding site cannot carry the band. World
  start-site selection needs work (Phase 2: carrying-capacity check, migration).
- **Diversity is preserved.** Average gene SD after 60 years is 0.96–1.03× the founders' (narrow-diversity
  founders gain variance through mutation and recombination: 1.74×).
- **High fertility + drive** produces the most births but not the largest population: more famine years
  (2.8 vs 1.5) — the intended "boom then starve" dynamic.
- **Low fertility + parental care** has fewer births but steadier survival.
- **Strength + aggression** does worst: strength and size raise food demand and aggression adds quarrels.
- ⚠ **Low metabolism + high food efficiency currently dominates** (no extinctions, highest population).
  Its intended cost — "limits peak physical output" — is too weak (work speed only ±15% from metabolism).
  To fix next: stronger metabolism→work-speed link and cold-exposure cost for low metabolism, then re-run.
- Selection shifts after 60 years are modest (±5–8 points on unselected-looking traits, which is mostly drift
  in populations of 20–100). Clear directional selection needs longer runs and harsher scenarios.

## Performance
Single-thread throughput is about 750,000 person-ticks per second in Node 22 (harness tick rates per run are
in the report). In the browser the worker reports the speed actually achieved; on a 2020-era laptop 32× is
reachable for a few hundred people.
