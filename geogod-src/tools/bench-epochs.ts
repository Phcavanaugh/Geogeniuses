// Checkpoint-mode speed benchmark, same setup as a typical game: npx tsx tools/bench-epochs.ts [seed] [years] [size]
// Prints wall time per 10-year stretch and a fingerprint of the end state (to check that speed-ups don't change results).
import { Sim } from '../shared/sim/sim';
import { simpleSpec } from '../shared/genetics/buckets';
import { setEpochLength, startGeneration, generationOver, endGeneration } from '../shared/sim/generations';

const seed = process.argv[2] || 'moss-8849', years = +(process.argv[3] || 80), size = +(process.argv[4] || 128);
const names = ['Emberfolk', 'Tidewalkers', 'Sunhollow', 'Mossborn'];
const s = Sim.create({ seed, size, simple: true, epochs: true, generations: 10, civs: names.map((name, i) => ({
  name, color: i, flag: i, spec: simpleSpec({}), founders: 20, god: i === 0 ? 'player' : 'rival', temper: (['sensible', 'scholarly', 'trickster'] as any)[i - 1],
})) as any });
const t0 = performance.now(); let total = 0;
for (let y = 0; y < years; y += 10) {
  setEpochLength(s, 10);
  const a = performance.now(); const p0 = s.people.length;
  startGeneration(s); while (!generationOver(s)) s.step(1); endGeneration(s);
  const ms = performance.now() - a; total += ms;
  console.log(`y${y}-${y + 10}  ${(ms / 1000).toFixed(2)} s  pop ${p0} -> ${s.people.length}  ${(ms / 10).toFixed(0)} ms/yr`);
}
const fp = [s.tick, s.people.length, s.nextId, s.events.length, s.buildings.length, s.civs.map(c => c.techs.length + ':' + c.births + ':' + c.deaths).join(','),
  s.people.reduce((a, p) => (a * 31 + Math.round(p.x * 10) + Math.round(p.y * 10)) % 1000000007, 7)].join('|');
console.log(`total ${(total / 1000).toFixed(2)} s   fingerprint ${fp}`);
void t0;
