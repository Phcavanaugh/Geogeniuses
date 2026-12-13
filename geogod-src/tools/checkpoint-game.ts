// Plays a whole Checkpoints game headless, with a scripted player, and prints the game report.
// Usage: npx tsx tools/checkpoint-game.ts [seed=fjord-6596] [years=180] [size=128] [stretch=10]
// The scripted player behaves like a typical human: grants a tech or a fertility blessing when it can,
// and keeps a sterilization decree on Mind at about the bottom tenth of adults.
import { Sim } from '../shared/sim/sim';
import { simpleSpec } from '../shared/genetics/buckets';
import { generationOver, endGeneration, startGeneration, setDecree, decreeScores, setEpochLength, genNudge, setStance } from '../shared/sim/generations';
import { applyPower, powerAvailability } from '../shared/sim/powers';
import { gameReport } from '../shared/sim/report';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { existsSync, readFileSync, writeFileSync } from 'fs';

const seed = process.argv[2] || 'fjord-6596', years = +(process.argv[3] || 180), size = +(process.argv[4] || 128), stretch = +(process.argv[5] || 10);
const civs = [
  { name: 'Emberfolk', color: 0xe05030, flag: 0, spec: simpleSpec({}), founders: 20, god: 'player' as const },
  { name: 'Tidewalkers', color: 0x3070e0, flag: 1, spec: simpleSpec({}), founders: 20, god: 'rival' as const, temper: 'sensible' as const },
  { name: 'Sunhollow', color: 0xe0c030, flag: 2, spec: simpleSpec({}), founders: 20, god: 'rival' as const, temper: 'nurturing' as const },
  { name: 'Mossborn', color: 0x30a050, flag: 3, spec: simpleSpec({}), founders: 20, god: 'none' as const },
];
// TEMPERS=player,scholarly,warlike,sensible sets who guides each civ (player, none, or a rival temperament)
if (process.env.TEMPERS) process.env.TEMPERS.split(',').forEach((t, i) => {
  const c = civs[i] as any; if (!c) return;
  if (t === 'player' || t === 'none') { c.god = t; delete c.temper; } else { c.god = 'rival'; c.temper = t; }
});
// SNAP=<file>: resume from it if it exists, and save after every stretch (long games survive restarts)
const snap = process.env.SNAP;
const sim = snap && existsSync(snap) ? loadSim(readFileSync(snap, 'utf8')) : Sim.create({ seed, size, simple: true, generations: stretch, epochs: true, civs, disasters: true });
const stopAt = Date.now() + (+(process.env.BUDGET_S || 1e9)) * 1000;
const t0 = Date.now();
const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
while (sim.year < years) {
  // the player's turn
  const g = sim.gen!;
  setEpochLength(sim, stretch);
  if (g.round === 1) { genNudge(sim, 0, 'trade', 'family', 'mind'); }
  for (const key of ['grant_tech', 'fertility', 'bless_harvest']) if (sim.civs[0].alive && powerAvailability(sim, key).ok) applyPower(sim, { key, civ: 0 });
  if (g.round > 5 && sim.civs[0].alive) {
    const { adults } = decreeScores(sim, 0, 'b:mind');
    if (adults.length > 20) setDecree(sim, 0, 'b:mind', adults[Math.floor(adults.length * 0.1)]);
  }
  // STANCE=peaceful|aggressive sets the scripted player's war stance
  if (process.env.STANCE && sim.civs[0].alive) setStance(sim, 0, process.env.STANCE as any);
  startGeneration(sim);
  while (!generationOver(sim)) {
    const y0 = sim.year;
    sim.step(sim.cfg.ticksPerDay * 30);
    if (process.env.DEBUG_FROM && sim.year !== y0 && sim.year >= +process.env.DEBUG_FROM) {
      const ys = sim.years.filter(y => y.year === sim.year - 1 && y.civ === 0)[0];
      const sts = sim.settlements.filter(s => s.civ === 0 && s.members.length);
      process.stderr.write(`  y${sim.year} pop ${sim.people.filter(p => p.civ === 0).length} fed ${ys?.avgFed?.toFixed(2)} causes ${JSON.stringify(ys?.causes)}\n`);
      for (const s of sts) {
        const farms = s.buildings.filter(id => sim.buildings[id].type === 'farm').length;
        const ms = s.members.map(id => sim.byId.get(id)!).filter(Boolean);
        const jobs: Record<string, number> = {}; for (const m of ms) jobs[m.job] = (jobs[m.job] ?? 0) + 1;
        process.stderr.write(`    ${s.name} n${s.members.length} r${s.radius} farms ${farms} store ${Math.round(s.store.food)} fed ${(ms.reduce((a, p) => a + p.fed, 0) / ms.length).toFixed(2)} jobs ${JSON.stringify(jobs)}\n`);
      }
    }
  }
  endGeneration(sim);
  const pops = sim.civs.map(c => sim.people.filter(p => p.civ === c.id).length);
  process.stderr.write(`y${sim.year} pops ${pops.join('/')} (${Math.round((Date.now() - t0) / 1000)}s)\n`);
  if (snap) writeFileSync(snap, saveSim(sim));
  if (!sim.people.length || Date.now() > stopAt) break;
}
void tpy;
console.log(gameReport(sim, 'harness'));
