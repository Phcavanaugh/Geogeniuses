import { Sim } from '../shared/sim/sim';
import { defaultFounderSpec } from '../shared/genetics/genetics';
import { saveSim, loadSim } from '../shared/sim/serialize';

const YEAR = 1440;
const mk = (seed: string, size = 128) => Sim.create({ seed, size, civs: [{ name: 'Test', color: 0xff0000, flag: 0, spec: defaultFounderSpec(), founders: 20 }] });

describe('migration and villages', () => {
  it('a crowded village sends a group off to found a new one', () => {
    const s = mk('mig');
    s.cfg = JSON.parse(JSON.stringify(s.cfg)); s.cfg.migration.crowdedPop = 22; s.cfg.migration.minGroup = 4;
    s.step(YEAR * 30);
    const alive = s.settlements.filter(x => x.members.length > 0);
    expect(alive.length).toBeGreaterThan(1);
    expect(s.events.some(e => e.kind === 'migration')).toBe(true);
    for (const st of alive) for (const id of st.members) expect(s.byId.get(id)!.settlement).toBe(st.id);
  });
  it('save/load after migrations stays deterministic', () => {
    const a = mk('migdet');
    a.cfg = JSON.parse(JSON.stringify(a.cfg)); a.cfg.migration.crowdedPop = 22; a.cfg.migration.minGroup = 4;
    a.step(YEAR * 20);
    const b = loadSim(saveSim(a));
    a.step(YEAR * 3); b.step(YEAR * 3);
    expect(b.hash()).toBe(a.hash());
  });
});

describe('kinship', () => {
  it('blocks siblings, parents and aunts/uncles; allows cousins', () => {
    const s = mk('kin2', 64);
    const P = (id: number, m: number, f: number) => { const p = s.people[0]; const q: any = { ...p, id, mother: m, father: f }; s.byId.set(id, q); return q; };
    P(1001, -1, -1); P(1002, -1, -1); P(1003, -1, -1); P(1004, -1, -1);
    const a = P(1010, 1001, 1002), b = P(1011, 1001, 1002);   // siblings
    const c = P(1012, 1003, 1004);
    const kidA = P(1020, 1010, 1012), kidB = P(1021, 1011, 1003 + 1000); // cousins
    expect(s.related(a, b)).toBe(true);
    expect(s.related(a, kidA)).toBe(true);
    expect(s.related(b, kidA)).toBe(true);   // aunt/uncle
    expect(s.related(kidA, kidB)).toBe(false); // first cousins are not close kin...
    expect(s.cousins(kidA, kidB)).toBe(true);
    const fem = { ...kidB, sex: 0 }, mal = { ...kidA, sex: 1 };
    expect(s.matchScore(mal, fem, false)).toBe(-Infinity);          // ...but only pair up in small villages
    expect(s.matchScore(mal, fem, true)).toBeGreaterThan(-Infinity);
    void c;
  });
});

describe('later eras', () => {
  it('a small population cannot research Medieval technology', () => {
    const s = mk('era', 64);
    const c = s.civs[0];
    c.techs = ['fire', 'stone_tools', 'forage_lore', 'agriculture', 'fishing', 'pottery', 'herbalism', 'carpentry', 'weaving', 'wells', 'domestication', 'writing', 'bronze', 'wheel', 'masonry', 'irrigation', 'mathematics'];
    expect(s.chooseResearch(c)).toBeNull(); // 20 people < 60 needed for Medieval
  });
});
