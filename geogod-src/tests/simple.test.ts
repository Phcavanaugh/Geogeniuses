import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { BUCKETS, bucketStats, simpleSpec, levelsFromSpec } from '../shared/genetics/buckets';
import { yearReport, rivalGods } from '../shared/sim/simple';
import { TRAITS, TI } from '../shared/genetics/genetics';

const YEAR = 1440;
const mk = (seed: string, levels: Record<string, number> = {}) =>
  Sim.create({ seed, size: 64, simple: true, civs: [{ name: 'Test', color: 0xff0000, flag: 0, spec: simpleSpec(levels), founders: 24 }] });
const mean = (s: Sim, b: number) => bucketStats(s.people)[b].mean;

describe('simple mode buckets', () => {
  it('every trait but hunger rate and mutation rate is in exactly one bucket', () => {
    const seen = BUCKETS.flatMap(b => b.traits.map(t => t[0]));
    expect(new Set(seen).size).toBe(seen.length);
    const missing = TRAITS.map(t => t.key).filter(k => !seen.includes(k));
    expect(missing.sort()).toEqual(['hungerRate', 'mutationRate']);
  });
  it('simple designer levels round-trip through a founder spec', () => {
    const lv = { brawn: 62, mind: 40, hardy: 70 };
    const back = levelsFromSpec(simpleSpec(lv));
    expect(back.brawn).toBe(62); expect(back.mind).toBe(40); expect(back.hardy).toBe(70); expect(back.heart).toBe(50);
  });
  it('founders follow the chosen gifts', () => {
    const s = mk('gifts', { mind: 70, brawn: 30 });
    expect(mean(s, 2)).toBeGreaterThan(62);
    expect(mean(s, 0)).toBeLessThan(38);
  });
});

describe('yearly blessing', () => {
  it('gods can only add variety: raising or lowering a gift is refused', () => {
    const s = mk('bless1');
    const mi = BUCKETS.findIndex(b => b.key === 'mind');
    const before = bucketStats(s.people)[mi];
    expect(s.bless(0, 'mind', 'raise')).toBe(false);
    expect(s.bless(0, 'mind', 'lower')).toBe(false);
    expect(bucketStats(s.people)[mi].mean).toBe(before.mean);
    expect(s.bless(0, 'mind', 'widen')).toBe(true);
    // the extra variety is in the genes, so children born afterwards are more varied too
    const oldIds = new Set(s.people.map(p => p.id));
    s.step(YEAR * 4);
    const kids = s.people.filter(p => !oldIds.has(p.id));
    expect(kids.length).toBeGreaterThan(3);
  });
  it('widening raises spread without moving the average much', () => {
    const s = mk('bless2');
    const b = BUCKETS.findIndex(x => x.key === 'brawn');
    const st0 = bucketStats(s.people)[b];
    s.bless(0, 'brawn', 'widen');
    const st1 = bucketStats(s.people)[b];
    expect(st1.sd).toBeGreaterThan(st0.sd * 1.25);
    expect(Math.abs(st1.mean - st0.mean)).toBeLessThan(2);
  });
  it('reports the year, the change since the last gift, and survives save/load', () => {
    const s = mk('bless3');
    s.step(YEAR + 2);
    const r = yearReport(s, 0);
    expect(r.year).toBe(0);
    expect(r.buckets).toHaveLength(7);
    expect(r.omens.length).toBeGreaterThan(0);
    expect(r.usedThisYear).toBe(false);
    s.bless(0, 'family', 'widen');
    expect(yearReport(s, 0).usedThisYear).toBe(true);
    expect(yearReport(s, 0).buckets.every(b => b.change === 0)).toBe(true);
    const t = loadSim(saveSim(s));
    expect(t.options.simple).toBe(true);
    expect(t.blessings).toHaveLength(1);
    s.step(YEAR); t.step(YEAR);
    expect(t.hash()).toBe(s.hash());
  });
});

describe('rival and godless civilizations', () => {
  const civ = (name: string, god: 'player' | 'rival' | 'none', color: number) => ({ name, color, flag: 0, spec: simpleSpec({}), founders: 20, god });
  it('a rival god acts only when the player is offered a blessing; godless and player civs are left alone', () => {
    const s = Sim.create({ seed: 'rivals', size: 96, simple: true, civs: [civ('Me', 'player', 1), { ...civ('Bot', 'rival', 2), temper: 'scholarly' as const }, civ('Wild', 'none', 3)] });
    s.step(YEAR * 3 + 2);
    const by = (c: number) => s.blessings.filter(b => b.civ === c);
    expect(by(1).length).toBe(0); // no blessing moments offered yet (e.g. a skip): no rival turns
    rivalGods(s); // the worker calls this when the player's blessing screen opens
    expect(by(1).length).toBe(1);
    expect(by(1)[0].action).toBe('widen');
    expect(['mind', 'work']).toContain(by(1)[0].bucket); // a scholarly god stirs mind or work ethic
    rivalGods(s); // only once per year
    expect(by(1).length).toBe(1);
    expect(by(0).length).toBe(0);
    expect(by(2).length).toBe(0);
    expect(yearReport(s, 1).god).toBe('rival');
    const t = loadSim(saveSim(s));
    s.step(YEAR); t.step(YEAR);
    expect(t.hash()).toBe(s.hash());
    expect(t.blessings.length).toBe(s.blessings.length);
  });
});
