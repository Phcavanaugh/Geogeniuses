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
- **Evolution tuning (Dec 2026)**: evolution is deliberately faster than real life so it shows within a generation.
  Selection is measured in standard deviations of fitness (`selection.strength` 0.9: one SD fitter ≈ 2.5× the
  children), nature's pressure is sharpened toward the top gifts and smoothed year to year, and each newborn's genes are
  pushed `selection.adaptStep` (15) points toward the favoured gifts, split by weight. Result in a 3-civ, 40-year
  headless test: the most-favoured gift moves ~7 points (was ~1–2) and variety grows. Measure with
  `npx tsx tools/balance-evo-war.ts`.
- **Survival, kinship and villages (Dec 2026)**: hunger and thirst can't wipe a people out — once weak, the last
  fertile man and the last fertile woman of a people (counting children) stop losing health to them, and a people of
  6 or fewer can conceive even when hungry. There are no kinship rules: anyone single of the other sex can pair up.
  A village is taken in war when at least 3 attackers there have 1.5× the fighting strength of the defenders present
  (soldiers ×1.8, walls +25%/level); its people join the conquerors. A people's last village still can't be taken.
  A village with nobody left gives up its land (unless it's nearer another living village of the same people).
- **War tuning (Dec 2026)**: wars are ~30–40% rarer — `warThreshold` −45 (was −40), `warChance` 0.7, `truceYears` 15.
- **Generations** (built, simple mode only; chosen under "Time" on the new-world screen): the game is played in rounds
  instead of yearly stops. Each round opens with planning: the god has 3 gift points per civilization it guides — each one
  either adds variety to a gift, or strengthens one gift by 3 points by taking 3 from another (written into the genes, so
  inherited) — and spends mana on divine powers. Then a generation of 10, 20 or 30 years plays out with no gifts or powers
  (watch at 32×, or skip to the end), followed by a report: population change, births, deaths and causes, what nature
  favoured, and how each gift evolved. Mana doesn't trickle in during a generation; at its end the god receives
  200 × the people's daily faith (about 100 at average devotion), carrying over up to 300. Rival gods spend 3 gift points
  (variety only) at the same moment. Code: `shared/sim/generations.ts`, `client/generations.ts`.
- **Weekly Challenge** (Phase 4): one turn per calendar day (America/Chicago), 25 simulated years per turn,
  identical starting world per week, point-buy, leaderboards. Needs the Cloudflare server.
- **Multiplayer Free Play** (Phase 5): shared worlds over WebSockets with invitation codes.

## Time
**Watch mode.** When you zoom in close (or follow someone) time slows to 1 game hour per real second (choose 1, 2, 4
or 8 hours per second, or "Normal speed" to opt out until you zoom back out). In watch mode the simulation records the
exact route each person walked during each 6-hour step, and the renderer replays it at an even pace, so movement on
screen is the real movement, not an approximation. Small icons over heads show what each person is doing, and the
person you follow gets a one-line caption explaining what they are doing and why. Pressing a normal speed button while
zoomed in leaves watch mode until you zoom out.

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

## Technology
Knowledge is produced every day by adults (intelligence, creativity, curiosity and learning, scaled by how well fed
they are), by explorers, by a school, and by the *magical affinity* mutation. The people pick what to study from their
troubles: agriculture first, medicine after illness deaths, weaving after cold deaths, wells when water is far, pottery
when food is rotting. Data lives in `shared/config/techs.json`. Eras: Primitive, Tribal and Ancient are built; later
eras are listed in the panel as not built yet.

## Buildings and visible progress
Homes are built when adults are homeless and no beds are free; once carpentry or masonry is known and materials are
in store, builders upgrade huts to timber houses and then stone houses. A granary (pottery), well (wells) and school
(writing) are built once. Woodcutters quarry stone after masonry. Paths that many people walk become roads, which are
faster to walk on.

## Peoples meeting: diplomacy and war
Each month every pair of civilizations within about 45 tiles is in contact. Opinion drifts with both peoples' average
temperament (aggression lowers it; cooperation and empathy raise it), crowded borders and trade. Friendly peoples trade
food from surplus to need, exchange single migrants (mixing their genes) and, above 60, ally and teach each other
technologies. A warlike people (aggression and ambition over empathy and cooperation) that dislikes a neighbour and
is well fed may declare war, more readily if it is stronger. In war each village names warriors (its strongest
fighters); they raid the nearest enemy village, steal food, sometimes set homes alight, and duel defenders. Brave
villagers defend (with a home advantage); the timid flee. A village with no adults left is conquered and its people
join the victors. Wars end when war weariness (time and deaths) builds up or one side is crushed, followed by a
six-year truce. Combat depends on strength, agility, endurance, size, dexterity, courage, health and weapons
technology. Powers: Whisper of peace and Whisper of war.

## Scenarios and difficulty
`shared/config/scenarios.json`. Difficulty (Easy / Normal / Harsh) scales wild food, harvests, illness, temperature,
starvation and weather swings. Scenarios: Standard, Garden of Eden, Ice Age, Endless Winter, Desert Kingdom,
Archipelago, Volcanic Islands (eruptions every 6 years), Great Plague (epidemics every 12 years), Unstable Climate,
Great Flood (the sea rises every decade) and Hostile Wilderness (three times the predators). Scenario disasters come
from a per-year stream shared by every player on the seed.

## Animals
Deer graze, breed and flee; hunters with stone tools chase them for meat. Wolf packs hunt deer, and when desperate
attack children, the wounded or people alone, but fear village fires. Bears are territorial and strike anyone who comes
too close. Strong, brave, agile villagers sometimes fight them off. Wildlife wanders back in from the wilds when local
numbers fall. Powers: Release herds and Unleash wolves.

## Villages and migration
Every 30 days each village checks whether it is crowded (more than about 55 people, more if its people are loyal) or
starving. If so, the most restless adults (low loyalty, high ambition, curiosity and risk tolerance) leave with their
partners and children, taking a share of the stores, and found a new village 14–40 tiles away on good unclaimed land
near water. Each village has its own store, jobs, homes, civic buildings and borders; research is shared by the whole
civilization. Up to 12 villages per civilization.

## Later eras
Homes keep upgrading: hut → timber house → stone house → townhouse (Guilds) → apartment block (Steam power) →
tower block (Electricity) → skyscraper (Smart materials). Each village builds civic buildings once the technology is
known and it is big enough: granary, well, school, windmill, market, castle keep, library, hospital, factory,
power plant and spaceport, each with effects on that village only. A civilization needs enough people to study an era
(Medieval 60, Renaissance 110, Industrial 180, Modern 280, Futuristic 400).

## Divine powers
Mana refills slowly (0.6 a day, max 100) unless "unlimited" is chosen for the world. Each power has a cost and a
cooldown in game days and is defined in `shared/config/powers.json`. Destructive powers ask for confirmation. Powers
change real state: Bountiful wilds refills wild food, Grow forest converts open land, Fertile soil, Spring of water,
Raise land, Gift of settlers (two newcomers with the civilization's founder genes), Healing light, Feast (+300 food),
Gentle rains / Drought (this world's rain until the year ends), Bless harvest, Fertility blessing (two years),
Inspiration (+120 knowledge), Grant technology, Peace of mind (no quarrels for two years), Meteor, Lightning,
Wildfire, Plague, Earthquake, Blizzard, Mutation storm (ten times the mutation rate for children for a year),
Rare gift (a random rare mutation, heritable), Bless a bloodline (+15 to a person's weakest trait in their genes).

## Rare mutations
Ten discrete inherited traits (`shared/config/mutations.json`), each a single locus with two copies. Dominant ones
show with one copy, recessive ones need two, so they can hide in carriers for generations. They arise by chance at
birth or through divine powers and spread only if their carriers have children.

## Child-appropriate content
Close relatives (parents, grandparents, siblings, half-siblings, aunts and uncles) never pair up; cousins may.
Family formation and births are abstract: a couple's "family time" may lead to an "expecting" state and
later a child. Combat is a short "quarrel" with an injury number. No graphic content.

## Fictional genetics
Traits are invented game mechanics. Nothing in the game connects trait values to real ethnic groups,
races or nations; skin tones on sprites are assigned by ID, never by genes or civilization.

## Jobs (needs-based)
Jobs are reassigned every 15 days per settlement. Food work (farmers + gatherers) is sized by how many days of food the store holds: 60% of adults when under 20 days, falling to 10% above 300 days. Builders scale with open building sites; woodcutters appear when wood is short. Specialist jobs open with buildings: **Scholar** (school/library: studies, adding knowledge), **Crafter** (windmill/factory: makes parts that speed construction up to +80%), **Healer** (herbalism in towns of 30+, more with a hospital: tends the sick and hurt), **Merchant** (market: sells food surplus beyond 120 days and brings back ideas). Leftover adults become scholars, crafters or merchants (up to half of adults), otherwise gatherers who mostly rest when the stores are full.
Fields go fallow above 240 days of stored food and no new fields are planted above 150; stores above ~180 days spoil progressively faster. Conception chance falls with era (demographic transition): ×1 early, down to ×0.38 in the Futuristic era.

## Technology on the map
Roads in a civilization's territory upgrade with its knowledge: dirt → cobblestone (Stone roads) → paved (Modern transport), and the busiest roads become rail lines once it has Railways. Fishing puts rafts on large waters near coastal villages, Navigation sailboats, Steam power steamships (decorative, real-time). Domestication turns some resting fields into pastures with grazing sheep; Mechanized farming draws big machine-farmed fields. With Electricity, homes glow brighter at night and street lights line the roads. Every technology has an icon in the Tech panel, and a "Discovered!" card pops up when one is learned.

## How wars start (tuned Dec 2026)
Each month, neighbours' opinion of each other drifts with temperament, then is pulled toward neutral (6%/month). Friction: settlements within 22 tiles, length of shared border (1 point per 25 touching tiles, max 1.5), crowding on a shared border, and one side being 1.6× stronger. Border incidents (about one every 5 years per neighbouring pair; less for allies) knock opinion down 10–24 and appear in History. Below -40, each side may declare war each month (more likely if warlike or stronger; peaceful peoples rarely). Wars end with weariness (45) or a lopsided balance, followed by a 12-year truce. A civilization's last settlement cannot be conquered. In tests with four average civilizations: 2–8 wars per 80 years.
Encourage war: declares war at once on the nearest other civilization and sends a war party (2–8 of the fittest adults) from the closest settlement to storm the nearest enemy settlement on the same landmass, ignoring the usual raid range.

## Islands and seafaring
Every world gets offshore islands (about one per 2,600 tiles, a channel of at least 5 tiles of sea; about 1 in 5 is large, and many have 1-3 islets around them) around a main continent covering roughly half the map; the larger ones have a freshwater pond so they can be settled. The Island Hopping scenario has 14. People cross water by boat once their civilization can build one: rafts with Fishing (up to 13 tiles of open sea), sailboats with Navigation (48), steamships with Steam power (anywhere). A crossing walks to a launch point on the coast, sails in a straight line over open water and walks on from the landing point; nothing interrupts a person at sea. Curious explorers (curiosity, a little risk tolerance) sometimes sail for land they haven't seen; first footfall on a landmass is a Discovery (History, knowledge bonus). Settlers found villages on discovered land, and curious, ambitious peoples with known empty islands sometimes found colonies even when not crowded. Raids, wars and god-sent war parties can cross the sea when boats reach.
Every world gets a few offshore islands (about one per 4,500 tiles, at least 6 tiles of sea from other land); the larger ones have a freshwater pond so they can be settled. The Island Hopping scenario has 14. People cross water by boat once their civilization can build one: rafts with Fishing (up to 13 tiles of open sea), sailboats with Navigation (48), steamships with Steam power (anywhere). A crossing walks to a launch point on the coast, sails in a straight line over open water and walks on from the landing point; nothing interrupts a person at sea. Curious explorers (curiosity, a little risk tolerance) sometimes sail for land they haven't seen; first footfall on a landmass is a Discovery (History, knowledge bonus). Settlers found villages on discovered land, and curious, ambitious peoples with known empty islands sometimes found colonies even when not crowded. Raids, wars and god-sent war parties can cross the sea when boats reach.
Boats are drawn from boats.png in two layers (back, then the sailor, then the front hull) so people sit inside; the kind follows technology: raft, sailboat, steamship, motorboat (Modern transport), hover-boat (Smart materials), with war canoes for raiders before steam. A wake trails moving boats.

## Standing armies and defenses
Settlements of 20+ keep full-time **Soldiers** in peacetime: none for peaceful peoples, up to 15% of adults for aggressive ones, more after being raided (3 years), while at war, or with a stronger unfriendly neighbour. Soldiers patrol the edge of their land or drill at a barracks/fort (training 0-1 raises combat power up to +60%), answer raids first and raid in war. A standing army counts 1.8× in a civilization's strength, which deters attackers.
Defenses (one per settlement, only with spare wood/stone and an army or a war): Palisade (Carpentry, defenders ×1.25, fewer fires), Stone walls (Masonry, ×1.5, far fewer fires), Watchtower (Carpentry, raiders spotted when they set out), Barracks (Bronze, training ×2), Armory (Ironworking, weapons ×1.15), Fort (Precision tools, ×1.3 defense, training ×1.25). Walls are drawn as a ring around the village with gates at roads and buildings.

Walls are real barriers (Dec 2026): a completed palisade or stone wall raises a solid ring of wall tiles around the village (radius 5-12 by population) with gates at roads, buildings and the four compass points. Wall tiles block everyone; gates open for the village's own people and anyone not at war with them, and are closed to enemies and wild animals. Raiders facing a closed gate march to the nearest one and batter it (palisade gates 60 strength, stone 160; each blow 2 + 6 x fighting power) while defenders, fighting at 1.6-2.5x behind walls, sally out to meet them. A broken gate lets everyone through ("Raiders break down the gate of ...") until it's mended (6% a day once no raiders are about). A walled village can only be conquered after a gate is broken. On a raid, only real distress (thirst, bad wounds) turns attackers back.

## Gods, blessings and faith (Dec 2026)
- Blessings can only add variety ("More variety"): everyone alive moves further from their people's average in one gift, inherited by children; nature then selects. Raising or lowering a gift directly is no longer possible (it was overpowered). The "Stir the blood" power (was Bless trait) shakes four random traits of one person up or down by about 12 instead of raising their weakest.
- Rival gods act only at the moments the player is offered a blessing (end of year, or every N years as the player chose); skipping ahead gives them no turns. Each rival has a temperament: Sensible (answers its people's loudest prayer), Nurturing (stirs health/heart/family; sometimes a feast), Warlike (brawn/hardiness; stokes grudges), Scholarly (mind/work ethic; sometimes +60 knowledge), Trickster (any gift; spoils other peoples' food).
- Mana comes from the player's own people's faith: 0.15 + 1.0 x devotion^1.5 a day (devotion = average spirituality of adults the player guides; about 0.5 a day at average devotion). The downside of devotion: research is multiplied by 1.2 - 0.5 x spirituality per person, and devout peoples sour on their neighbours faster (zeal).

## Natural selection pressure

Each year, nature favours the gifts that would have saved the people who died (see `shared/sim/selection.ts`): starvation, thirst, cold and heat favour Hardiness; illness and poison favour Health; accidents, animals and battle favour Brawn; quarrels favour Heart. Calm years still favour a little of everything, and Mind matters more in later eras. Each person gets a fitness score from those weighted gifts, measured against their own people's average. Fitter mothers can have children closer together, fitter couples conceive more readily, and fitter babies survive childhood more often. Because fitness is relative, this changes who has children rather than how many there are. The strength is `selection.strength` in sim.json (3). The Genes tab shows what nature is favouring and why. The extra variety from blessings is what this pressure acts on.
