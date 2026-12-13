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

## Checkpoint games (December 2026 balance pass)
`npx tsx tools/checkpoint-game.ts [seed] [years] [size] [stretch]` plays a whole Checkpoints game headless with a scripted
player (tech grants, fertility, a Mind decree on the bottom tenth) against a sensible and a nurturing rival god and a
godless people, then prints the same game report the game makes. Set `DEBUG_FROM=<year>` for per-village food lines.

Changes made after a 180-year report where every rival died out and the player's people starved by the thousand:
- **Rival gods play by the player's rules** (`shared/sim/simple.ts`): at checkpoints they strengthen a gift at the
  cost of another (what killed their people, or their temperament's favourite), add variety with the last point,
  issue a bottom-tenth decree (not the nurturing or trickster gods), and earn and spend their own mana on tech grants,
  fertility, feasts, harvests and peace when behind, shrinking, hungry or losing a war.
- **War** (`diplomacy.ts`, `sim.json > diplomacy`): no war declared by a people under 20, none against a people under 12,
  nobody attacks a stronger people (ratio under 0.8), attacking a much weaker one (2.5x) is a quarter as likely, angers
  everyone else and tires the attacker sooner; truces last 25 years (was 15).
- **The last couple** (`Sim.lastOfPair`): the last person of each sex who can have children survives anything but old
  age and the god's own destruction (meteor, lightning, earthquake, eruption), as long as someone of the other sex can
  too. A people down to 8 gathers in one village so the survivors can pair up.
- **Fair starts** (`Sim.pickStarts`): all starting places are chosen together so the weakest is as good as possible and
  none is more than 35% better; the score now counts only reachable food and how much of the area is near water
  (sites with water at one edge were starving in year one). Founders bring 120 days of food.
- **Food logistics** (`Sim.foodMonthly`, `sim.json > logistics`): each village's food trend is tracked over about a year.
  A warning event fires when stores will run out within 12 months, conception slows as that gets close, and once a
  people has the wheel, carts (more with roads, railways, modern transport, robotics) move food from villages with
  plenty to villages that are short; overseas only once they have navigation. Villages of fewer than 6 no longer count
  toward the village limit, which rises by 2 per era after Medieval.
- **Mana** (`powers.ts`): at a checkpoint a power can be used again, at double the last price each time.
- **Report**: lowest and highest population within a stretch, the worst year's fed level, the share of days spent
  hungry, mana at the checkpoint and how much was spent, each power's price, rival gods' mana, repeated events shown
  once with a count, and up to 150 events per stretch.

## Checkpoint balance pass 2 (v0.3.0, from a 185-year game report)
The report showed a runaway leader (1,219 people, 43 techs, Mind 13) while a Mind-98 people sat in the Ancient era.
- **Tech follows Mind and numbers:** research per day = `researchScale` × √adults × (average Mind ÷ 50)² (techs.json).
  Scholars, traders and explorers are scaled the same way (`Civ.rMul`). `eraMinPopulation` lowered to 20/30/45/60/80.
- **Tech spreads by contact:** neighbours at peace with villages within `tradeTechDistance` trade ideas monthly
  (`tradeTechChance` × learner's Mind factor, damped when far behind); migrants and captured villagers can bring a tech.
- **Wars:** a war ends once either side has lost `maxWarLoss` (20%) of its people at the start (killed or captured);
  the loser can't be attacked by anyone for `protectYears`; pair truce stays at `truceYears` (25). Attacking a much
  weaker people costs the attacker's god `bullyManaCost` mana and makes the others warmer to the victim.
- **Food:** villages eating through their stores split (up to `shortExtraVillages` past the village limit, onto the
  people's own unsettled land); sea colonies get `shipFoodYears` (4) years of food.
- **Rival gods** spend mana above a 60 reserve each checkpoint (same doubling prices as the player) and issue
  eugenics decrees (bottom 15% of a gift) when they have 15+ adults and didn't shrink.
- **Fertility blessings stack:** each extra use adds two more years. A warning shows when a decree works against one.
- **Report:** food warnings and famines summed per village; weather logged once; tech counts; rival mana flow;
  "meet for the first time" only once per pair.

## Balance pass 3 (v0.3.1, from a 159-year report)
- **World population limit shared fairly:** once the world holds `hardCapPerWorld` people, only peoples above an even
  share stop having children (hard stop at 1.25x). Before, one people of 2,900 stopped every birth in the world.
- **Ghost peoples:** a people with no one of each sex who can have children gets a young couple of wanderers from the
  nearest people (genes copied from that people's young adults), at most every `wandererYears`. Rival gods no longer
  bless peoples under 4 or without a couple.
- **Work culture (`culture` in sim.json):** gathering, farming and building scale with the people's average Work ethic
  (strongly), Brawn and Heart (mildly); quarrels scale with (50/Heart)^2.
- **Big peoples are harder to feed:** tried in 0.3.1 and removed in 0.3.2 — food is governed only by production, consumption and storage.
- **Rival gift trades:** a sensible god pays with its people's strongest gift (stays balanced, never drains what its
  decree protects); other gods never pay with a gift below 35.
- **Plague power:** sets a separate plague (6x illness damage, no healing, medicine at most halves it). Counts as the
  god's own hand. Heal clears it.
- **Report:** food trouble lists only villages with a famine or short at least half the stretch.

## Balance pass 4 (v0.3.8, from a 160-year checkpoint report)
- **War stance (checkpoint mode):** peaceful (the player's people never declare war, they still defend), as they please,
  or aggressive (`aggressiveWarMul` 3x war chance, `aggressiveFriction` extra opinion loss per month). Kept until changed.
- **Whisper of peace at a checkpoint** sets a truce with every people until the next checkpoint (both directions).
- **Feast** gives the hungriest village 90 days of food per resident (at least 300), for the player and rival gods.
- **Water technology:** new `thirst` effect multiplies how fast people get thirsty (and, square-rooted, dehydration
  damage): wells 0.8, irrigation 0.9, mechanical pumps 0.6, modern sanitation 0.65, closed-loop food 0.7 (all ≈0.2).
  Research leans toward them when thirst kills.
- **Migration:** a big village's settlers look for sites beyond its own fields (radius + 4 to 2 x radius + 12). A village
  short of food for `chronicMonths` (24), going hungry, or 3x `crowdedPop` with nowhere to found a village sends up to
  15% of its people to a sister village on the same land that has 150+ days of food and room for them (once a year).
- **Rival gods** stop strengthening a gift at 80, or 15 above their people's average gift, and drop it as their focus.
- **Report:** gifts show nature's change and the gods' gifts separately; the hungriest village per people (hungry
  days, deaths from starvation and thirst, peak size); rare-trait counts (showing / hidden carriers); war-penalty mana
  in the mana lines; war stance and peace pacts in the actions.
- Seen in harness runs: big villages can still boom and bust (fertility blessing every stretch, hundreds starve in a
  year or two). A peaceful stance makes this likelier, since the people never gains land by conquest.

## Performance
Single-thread throughput is about 750,000 person-ticks per second in Node 22 (harness tick rates per run are
in the report). In the browser the worker reports the speed actually achieved; on a 2020-era laptop 32× is
reachable for a few hundred people.
