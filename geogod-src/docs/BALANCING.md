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

## Latest results (after technology, buildings and powers; 60 years × 4 seeds × 96×96, 20 founders)
Full per-run table: `harness-results.md`.

| Strategy | Median final | Extinct | Mean births | Famine years |
|---|---|---|---|---|
| Balanced | 109 | 0/4 | 218 | 0.0 |
| High fertility + drive | 84 (peak 151) | 0/4 | 377 | 0.0 |
| Low fertility + parental care | 109 | 0/4 | 149 | 0.0 |
| Intelligence + curiosity | 82 | 0/4 | 160 | 0.0 |
| Strength + aggression | 103 | 0/4 | 173 | 0.3 |
| Cooperation + industriousness | 116 | 0/4 | 228 | 0.0 |
| Low metabolism + high efficiency | 147 | 0/4 | 259 | 0.0 |
| Environmental tolerance | 97 | 0/4 | 224 | 0.0 |
| Narrow diversity | 105 | 0/4 | 204 | 0.0 |
| Broad diversity | 146 | 0/4 | 223 | 0.0 |

## What the results say
- **Start sites fixed.** The previous lethal seed now survives: start-site scoring prefers longer growing seasons and
  winter still yields a little wild food and fish.
- **Farming changes everything.** With agriculture discovered around year 4 and granaries cutting spoilage,
  famines nearly disappear on ordinary worlds. Default play is now on the easy side; harder weekly scenarios
  (cold, drought, plague) and natural disasters are where strategies will separate.
- **Evolution is visible.** Every strategy shows healing rate and constitution rising (+5 to +18 points in 60 years),
  driven by illness deaths — no code nudges those traits.
- **High fertility + drive** booms (peak 151, the most births) then falls back (final 84): more mouths, more illness
  in crowded huts.
- **Broad diversity** gives selection the most to work with (healing rate +18) and ends among the largest.
- ⚠ **Low metabolism + high efficiency is still the strongest single build.** Its costs (slower work, colder) were
  increased but abundance hides them. Next steps: cost more points in the weekly budget, or make metabolism matter for
  cold survival and work output in harder scenarios.
- **Diversity holds**: gene SD stays at 0.99–1.06× the founders' (narrow founders gain variance: 1.84×).

## Performance
Single-thread throughput is about 750,000 person-ticks per second in Node 22 (harness tick rates per run are
in the report). In the browser the worker reports the speed actually achieved; on a 2020-era laptop 32× is
reachable for a few hundred people.
