# Game design

## Pillars
1. **Genes you design, evolution you don't.** Players set founder trait distributions. After that, trait
   averages change only through births, deaths, mutation and (later) migration — never by decree.
2. **Every inhabitant is real.** Each person has a body, needs, a genome, skills, a home and relatives.
   Population counts are the sum of people, not a number with sprites painted on top.
3. **Trade-offs come from rules, not penalties.** Strength burns food because strong bodies need more
   food; fertility is dangerous in famine because more children eat from the same store.
4. **Simple to play, deep to watch.** Tap to inspect, drag to pan, one speed bar. The depth is in the charts.

## Modes
- **Free Play** (built): any seed, 64–256 tiles, 1–4 civilizations, designer with optional point budget,
  speeds pause/1×/2×/4×/8×/16×/32×, single-day step, save/load/duplicate/delete.
- **Weekly Challenge** (Phase 4): one turn per calendar day (America/Chicago), 25 simulated years per turn,
  identical starting world per week, point-buy, leaderboards. Needs the Cloudflare server.
- **Multiplayer Free Play** (Phase 5): shared worlds over WebSockets with invitation codes.

## Time
1 tick = ¼ day (morning, afternoon, evening, night). 360 days per year, 4 seasons of 90 days.
At 1× the simulation runs 2 ticks per second (a day every 2 seconds); 32× runs 64 ticks per second when the
device can manage it — the HUD shows the speed actually achieved.

## A day in a life
People choose actions by utility (see SIMULATION_ARCHITECTURE). Typical: drink at a stream, gather food
or chop wood or farm (by job), carry it home to the settlement store, eat, sleep at home. Adults with
rising family urge look for an unrelated partner; couples spend family time; children follow after
a pregnancy (an abstract "expecting" state). Infants depend on parents bringing them food; parental
instinct decides how quickly that happens.

## Settlements
A campfire marks each settlement and holds its store. The settlement assigns jobs every 15 days
(builders when sites are open, woodcutters when wood is short, farmers once the population reaches 20,
everyone else gathers) and plans a hut when adults are homeless. Farmers create plots on fertile land
near the campfire; plots are sown in spring/early summer, grow with warmth and rain, ripen, and are harvested
into the store. Harvests deplete soil fertility, which recovers while fallow.

## Death
Starvation, thirst, cold, heat, illness (with household contagion), accidents (risk tolerance, curiosity,
agility, night vision, terrain), poisonous forage, quarrels, childhood illness (worse without attentive
parents) and old age (Gompertz hazard around a lifespan set by longevity).

## Child-appropriate content
Family formation and births are abstract: a couple's "family time" may lead to an "expecting" state and
later a child. Combat is a short "quarrel" with an injury number. No graphic content.

## Fictional genetics
Traits are invented game mechanics. Nothing in the game connects trait values to real ethnic groups,
races or nations; skin tones on sprites are assigned by ID, never by genes or civilization.
