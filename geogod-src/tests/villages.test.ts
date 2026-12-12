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
  it('has no kinship rules: relatives can pair up and have children', () => {
    const s = mk('kin2', 64);
    const P = (id: number, m: number, f: number, sex: number) => { const p = s.people[0]; const q: any = { ...p, id, mother: m, father: f, sex }; s.byId.set(id, q); return q; };
    P(1001, -1, -1, 0); P(1002, -1, -1, 1);
    const sis = P(1010, 1001, 1002, 0), bro = P(1011, 1001, 1002, 1);
    expect(s.matchScore(bro, sis, false)).toBeGreaterThan(-Infinity);
  });
});

describe('later eras', () => {
  it('a small population cannot research Medieval technology', () => {
    const s = mk('era', 64);
    const c = s.civs[0];
    c.techs = ['fire', 'stone_tools', 'forage_lore', 'agriculture', 'fishing', 'pottery', 'herbalism', 'carpentry', 'weaving', 'wells', 'domestication', 'writing', 'bronze', 'wheel', 'masonry', 'irrigation', 'mathematics'];
    s.people = s.people.filter((p, i) => p.civ !== 0 || i < 12); // 12 people < 20 needed for Medieval
    expect(s.chooseResearch(c)).toBeNull();
  });
});
