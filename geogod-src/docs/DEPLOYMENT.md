# Deployment

## Phase 1 (current): static, GitHub Pages
The game is a static site. `npm run build` (in `geogod-src/`) type-checks and writes the bundle to
`../GeoGod/`, which GitHub Pages serves at https://geogeniuses.win/GeoGod/ from the `Phcavanaugh/Geogeniuses`
repository (branch `main`, root). Free Play saves live in each browser's IndexedDB.

```bash
cd geogod-src && npm ci && npm test && npm run build
git add -A ../GeoGod . && git commit -m "GeoGod: …" && git push   # via a PR to main
```

## Phase 4/5 (planned): Cloudflare Workers + Durable Objects
- One Worker (`geogod-api`) on the free plan, routed at a workers.dev URL or a subdomain such as
  `api.geogeniuses.win`; the static game stays on GitHub Pages and calls it over HTTPS/WebSockets.
- Durable Object classes with SQLite storage: `Competition` (one per week: players, turns, scores),
  `PlayerWorld` (one per player-week: the saved `Sim`), `Room` (one per multiplayer world).
- Turn processing: a commit is a single SQLite transaction keyed by (player, Chicago calendar date); the DO
  then simulates in chunks, one alarm invocation per chunk (30 s CPU each), checkpointing `saveSim` after each,
  so a crash resumes without double-advancing.
- What Pete will need to do once: create a Cloudflare API token with *Workers Scripts: Edit* and
  *Workers Routes: Edit* (or use `wrangler login`) and share it privately so deploys can be automated.
