# Development roadmap

Status key: ✅ done · 🟡 partial · ⬜ not started

## Phase 1 — Core simulation ✅ (playable vertical slice)
✅ procedural terrain, seeds, biomes, rivers, deposits · ✅ programmatic pixel art + manifest ·
✅ individuals with needs, utility AI, pathfinding · ✅ diploid genetics, inheritance, mutation ·
✅ hunger/appetite/metabolism/efficiency · ✅ drive vs fertility, kin avoidance · ✅ births and deaths ·
✅ foraging, fishing, wood, huts, farm plots · ✅ inspection, family tree · ✅ speeds, step, save/load ·
✅ tests and headless harness

## Phase 2 — Civilization development 🟡
✅ jobs, settlement planning, conservation ledger, event history, genetic dashboards, multiple civilizations ·
✅ technology tree with knowledge, 52 techs across all 8 eras (Medieval→Futuristic effects are multipliers only; their buildings are not built yet) · ✅ 8 building types incl. house tiers, granary, well, school ·
✅ roads · ✅ stone quarrying · ✅ 20 building types incl. 7 home tiers and 11 civic buildings · ⬜ 60+ buildings ·
✅ migration and new villages · ✅ trade, alliances, migrants, war, conquest · ⬜ iron/clay/gold economy · ⬜ government and culture

## Phase 3 — God gameplay 🟡
✅ mana, cooldowns, 24 data-driven powers in 5 groups with targeting and confirmation · ✅ 10 rare mutations ·
✅ wildfire spread, meteor craters, quakes, plague, blizzard, drought · ✅ terrain edits (spring, raise land, forest) ·
⬜ 50+ powers · ✅ scenarios with eruptions, plagues and rising seas · ✅ difficulty levels · ✅ deer, wolves and bears · ⬜ tsunamis · ⬜ freehand terrain painting · ⬜ richer animation

## Phase 4 — Weekly Challenge ⬜
Cloudflare Worker + Durable Objects (SQLite) server; private profiles with secret tokens; weekly seed and
scenario data; point-buy enforced server-side; one committed turn per America/Chicago calendar day with
transactional, idempotent processing; missed days auto-advance in order; turns run in chunks across alarms;
scoring with published benchmarks; weekly and lifetime leaderboards; awards.

## Phase 5 — Real-time multiplayer ⬜
Shared Free Play worlds on Durable Objects, invitation codes, host permissions, server-authoritative ticks
with delta sync over WebSockets, reconnection, diplomacy and war.

## Phase 6 — Expansion and polish ⬜
More technologies, buildings, animals, powers, biomes, culture, audio, tutorial, optimisation.

## Known issues
- Some seeds start the founders in poor land and the population dwindles (harness: see BALANCING.md).
- Famines can kill most of a population within a year; no migration yet to soften them.
- Child sprites use the adult sheet scaled down.
- Web fonts load from Google Fonts; without network the UI falls back to system fonts.
