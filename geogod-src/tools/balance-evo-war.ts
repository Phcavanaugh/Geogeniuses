// Measures war frequency and how far gifts evolve. Usage: npx tsx tools/balance-evo-war.ts [years=40] [seeds=3]
import { Sim } from '../shared/sim/sim';
import { simpleSpec, bucketStats, BUCKETS } from '../shared/genetics/buckets';

const years = +(process.argv[2] || 40), nSeeds = +(process.argv[3] || 3), seed0 = +(process.argv[4] || 0);
let big = 0, wars = 0, pairYears = 0, warYears = 0, evo = 0, evoSel = 0, sdEnd = 0, n = 0;
const t0 = Date.now();
for (let s = 0; s < nSeeds; s++) {
  const civs = [0, 1, 2].map(i => ({ name: 'C' + i, color: 0x100000 * (i + 3), flag: i, spec: simpleSpec({}), founders: 20, god: 'none' as const }));
  const sim = Sim.create({ seed: 'bal' + (seed0 + s), size: 96, simple: true, civs });
  const start = sim.civs.map(c => bucketStats(sim.people.filter(p => p.civ === c.id)).map(b => b.mean));
  const sd0 = sim.civs.map(c => bucketStats(sim.people.filter(p => p.civ === c.id)).map(b => b.sd));
  let prev = start.map(a => [...a]);
  const popAt: Record<number, number[]> = {};
  for (let y = 0; y < years; y++) {
    const selNow = sim.civs.map(c => sim.selection[c.id]);
    sim.step(sim.cfg.ticksPerDay * sim.cfg.daysPerYear);
    if ((y + 1) % 20 === 0) popAt[y + 1] = sim.civs.map(c => sim.people.filter(p => p.civ === c.id).length);
    for (const c of sim.civs) {
      const pop = sim.people.filter(p => p.civ === c.id); if (pop.length < 5 || !selNow[c.id]) continue;
      const cur = bucketStats(pop).map(b => b.mean);
      cur.forEach((m, i) => { evoSel += (m - prev[c.id][i]) * Math.sign(selNow[c.id]!.w[i] - 1 / BUCKETS.length); });
      prev[c.id] = cur;
    }
    const rels = Object.values(sim.relations);
    pairYears += rels.filter(r => r.contact || r.state === 'war').length;
    warYears += rels.filter(r => r.state === 'war').length;
  }
  wars += sim.events.filter(e => e.kind === 'war').length;
  for (const c of sim.civs) {
    const pop = sim.people.filter(p => p.civ === c.id);
    if (pop.length < 5) continue;
    const st = bucketStats(pop);
    // total distance moved, and movement in the direction nature favoured last
    st.forEach((b, i) => { evo += Math.abs(b.mean - start[c.id][i]); });
    big += Math.max(...st.map((b, i) => Math.abs(b.mean - start[c.id][i])));
    sdEnd += st.reduce((a, b, i) => a + b.sd / Math.max(0.5, sd0[c.id][i]), 0) / st.length;
    n++;
  }
  process.stdout.write(`seed ${seed0 + s} people: ${Object.entries(popAt).map(([y, a]) => y + 'y ' + a.join('/')).join(', ')}\n`);
  process.stdout.write(`seed ${seed0 + s}: conquests ${sim.events.filter(e => e.kind === 'conquest').length}, abandoned ${sim.events.filter(e => e.kind === 'abandoned').length}, starvation deaths ${[...sim.dead.values()].filter((d: any) => d.cause === 'starvation').length}\n`);
  process.stdout.write(`seed ${seed0 + s}: pop ${sim.people.length}, wars ${sim.events.filter(e => e.kind === 'war').length}\n`);
}
console.log(`${years}y × ${nSeeds} seeds (${Math.round((Date.now() - t0) / 1000)}s)`);
console.log(`wars declared: ${wars} (${(wars / nSeeds / years * 100).toFixed(1)} per world-century); share of contact-pair-years at war: ${(100 * warYears / Math.max(1, pairYears)).toFixed(0)}%`);
console.log(`avg gift movement per civ (sum over 7 gifts): ${(evo / n).toFixed(1)} pts; toward favoured (year by year): ${(evoSel / n).toFixed(1)}; biggest single gift: ${(big / n).toFixed(1)}; variety kept: ${(100 * sdEnd / n).toFixed(0)}%`);
