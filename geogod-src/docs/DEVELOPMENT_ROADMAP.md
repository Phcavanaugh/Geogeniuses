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
⬜ more buildings (granary, well, storage, workshop, roads — data entries exist for 3 of 60+) ·
⬜ technology tree (knowledge resource, eras) · ⬜ settlement splitting / migration / new settlements ·
⬜ trade, stone/iron/clay economy · ⬜ visible growth in sophistication (building tiers)

## Phase 3 — God gameplay ⬜
Mana, cooldowns, 50+ data-driven powers (creation, blessing, destruction, genetic, civilization),
discrete rare mutations, disasters with simulation consequences (wildfire spread, floods, quakes),
terrain editing, better animation.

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
- Huts are sometimes over-built after population crashes (empty huts are reused, not demolished).
- Famines can kill most of a population within a year; no migration yet to soften them.
- Child sprites use the adult sheet scaled down.
- Web fonts load from Google Fonts; without network the UI falls back to system fonts.
