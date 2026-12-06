import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { defaultFounderSpec, TI } from '../shared/genetics/genetics';
import { ANIMALS } from '../shared/sim/animals';
import { getRel, declareWar } from '../shared/sim/diplomacy';
import { T } from '../shared/world/terrain';

const YEAR = 1440;
const spec = (aggr: number) => { const s = defaultFounderSpec(); s[TI.aggression] = { mean: aggr, min: aggr - 10, max: aggr + 10 }; return s; };
const two = (seed: string, size = 96) => Sim.create({ seed, size, civs: [
  { name: 'Reds', color: 0xd94a3a, flag: 0, spec: spec(80), founders: 20 }, { name: 'Blues', color: 0x3a7fd9, flag: 1, spec: spec(30), founders: 20 }] });

describe('diplomacy and war', () => {
  it('neighbours make contact and form opinions', () => {
    const s = two('dip1', 96); s.step(YEAR * 6);
    const r = getRel(s, 0, 1);
    expect(r.contact).toBe(true);
    expect(r.opinion).not.toBe(0);
  });
  it('a war produces warriors and raids, and eventually ends or decides something', () => {
    const s = two('dip2', 96); s.step(YEAR * 2);
    declareWar(s, getRel(s, 0, 1), s.civs[0], s.civs[1]);
    expect(s.people.some(p => p.job === 6)).toBe(true);
    s.step(YEAR * 8);
    const r = getRel(s, 0, 1);
    const decided = r.state !== 'war' || !s.civs[1].alive || !s.civs[0].alive || s.events.some(e => e.kind === 'conquest');
    expect(s.events.some(e => /battle/.test(JSON.stringify(e)) || e.kind === 'conquest' || e.kind === 'peace') || [...s.dead.values()].some(d => d.cause === 'battle')).toBe(true);
    expect(decided || r.weariness > 0).toBe(true);
  });
  it('save/load during a war stays deterministic', () => {
    const a = two('dip3', 96); a.step(YEAR);
    declareWar(a, getRel(a, 0, 1), a.civs[0], a.civs[1]);
    a.step(YEAR);
    const b = loadSim(saveSim(a));
    a.step(YEAR); b.step(YEAR);
    expect(b.hash()).toBe(a.hash());
  });
});

describe('scenarios and difficulty', () => {
  const mk = (scenario: string, difficulty = 'normal') => Sim.create({ seed: 'scn', size: 96, scenario, difficulty, civs: [{ name: 'T', color: 0, flag: 0, spec: defaultFounderSpec(), founders: 20 }] });
  it('archipelago has much less land; ice age is much colder', () => {
    const land = (s: Sim) => { let n = 0; for (const t of s.world.terrain) if (t > 2) n++; return n; };
    const temp = (s: Sim) => s.world.temperature.reduce((a, b) => a + b, 0) / s.world.temperature.length;
    const std = mk('standard'), arch = mk('archipelago'), ice = mk('ice_age');
    expect(land(arch)).toBeLessThan(land(std) * 0.75);
    expect(temp(ice)).toBeLessThan(temp(std) - 8);
  });
  it('the great flood swallows coastline over time', () => {
    const s = mk('flood'); let before = 0; for (const t of s.world.terrain) if (t === T.Ocean) before++;
    s.step(YEAR * 21);
    let after = 0; for (const t of s.world.terrain) if (t === T.Ocean) after++;
    expect(after).toBeGreaterThan(before);
  });
  it('harsh worlds are harder than easy ones', () => {
    let easy = 0, harsh = 0;
    for (const seed of ['d1', 'd2']) {
      const e = Sim.create({ seed, size: 96, difficulty: 'easy', civs: [{ name: 'T', color: 0, flag: 0, spec: defaultFounderSpec(), founders: 20 }] }); e.step(YEAR * 15); easy += e.people.length;
      const h = Sim.create({ seed, size: 96, difficulty: 'harsh', civs: [{ name: 'T', color: 0, flag: 0, spec: defaultFounderSpec(), founders: 20 }] }); h.step(YEAR * 15); harsh += h.people.length;
    }
    expect(easy).toBeGreaterThan(harsh);
  });
});

describe('animals', () => {
  it('populations persist, people hunt deer, and save/load stays deterministic', () => {
    const s = Sim.create({ seed: 'zoo', size: 96, civs: [{ name: 'T', color: 0, flag: 0, spec: defaultFounderSpec(), founders: 20 }] });
    expect(s.animals.length).toBeGreaterThan(20);
    s.step(YEAR * 10);
    for (let k = 0; k < ANIMALS.length; k++) if (ANIMALS[k].prey) expect(s.animals.filter(a => a.kind === k).length).toBeGreaterThan(5);
    expect(s.events.some(e => e.kind === 'hunt')).toBe(true);
    const b = loadSim(saveSim(s));
    s.step(YEAR); b.step(YEAR);
    expect(b.hash()).toBe(s.hash());
    expect(b.animals.length).toBe(s.animals.length);
  });
});
