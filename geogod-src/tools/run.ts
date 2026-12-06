import { Sim } from '../shared/sim/sim';
import { defaultFounderSpec } from '../shared/genetics/genetics';
const seed = process.argv[2] || 'alpha', years = +(process.argv[3] || 50), size = +(process.argv[4] || 128);
const sim = Sim.create({ seed, size, civs: [{ name: 'Testers', color: 0xe04040, flag: 0, spec: defaultFounderSpec(), founders: 20 }] });
let prevH = 0, prevE = 0;
for (let y = 0; y < years; y++) {
  sim.dmg = {};
  sim.step(1440);
  const ys = sim.years[sim.years.length - 1];
  const harv = sim.ledger.foodHarvested - prevH, eat = sim.ledger.foodEaten - prevE; prevH = sim.ledger.foodHarvested; prevE = sim.ledger.foodEaten;
  if (ys) console.log(`y${ys.year} pop ${ys.pop} b${ys.births} d${ys.deaths} store ${Math.round(ys.food)} harv ${Math.round(harv)} eat ${Math.round(eat)} wood ${Math.round(ys.wood)} housing ${ys.housing} fed ${ys.avgFed} farms ${ys.farms} rain ${sim.weather.rain.toFixed(2)}`, JSON.stringify(ys.causes), 'dmg', JSON.stringify(Object.fromEntries(Object.entries(sim.dmg).map(([k, v]) => [k, Math.round(v)]))));
  if (!sim.people.length) break;
}
console.log('ms', sim.perf.ms, 'ticks/s', Math.round(sim.perf.ticks / (sim.perf.ms / 1000)));
console.log('techs', sim.civs[0].techs.join(','), 'knowledge', sim.civs[0].knowledge.toFixed(0));
console.log('buildings', JSON.stringify(sim.buildings.filter(b => !(b as any).destroyed).reduce((a: any, b) => (a[b.type] = (a[b.type] || 0) + 1, a), {})), 'roads', sim.road.reduce((a, b) => a + b, 0));
for (const e of sim.events.filter(e => e.important && /discovers|era|first|wildfire|rare/.test(e.text)).slice(0, 40)) console.log(Math.floor(e.t / 1440), e.text.slice(0, 110));
