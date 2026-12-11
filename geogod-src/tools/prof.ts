// Headless timing run: npx tsx tools/prof.ts [years] [seed]
import { Sim } from '../shared/sim/sim';
import { simpleSpec } from '../shared/genetics/buckets';
const years = +(process.argv[2] || 30), seed = process.argv[3] || 'prof';
const s = Sim.create({ seed, size: 96, simple: true, civs: [
  { name: 'A', color: 0xff0000, flag: 0, spec: simpleSpec({}), founders: 40, god: 'none' },
  { name: 'B', color: 0x0000ff, flag: 1, spec: simpleSpec({}), founders: 40, god: 'none' }] });
const t0 = Date.now(); let pyears = 0;
for (let y = 0; y < years; y++) { s.step(1440); pyears += s.people.length; }
const ms = Date.now() - t0;
console.log(`years ${years} pop ${s.people.length} ms ${ms} ms/yr ${(ms / years).toFixed(0)} us per person-day ${(1000 * ms / (pyears * 360)).toFixed(1)}`);
