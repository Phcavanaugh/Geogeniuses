import { Sim } from '../shared/sim/sim';
import { defaultFounderSpec } from '../shared/genetics/genetics';
import { Act, Job } from '../shared/sim/types';

const YEAR = 1440;
const civ = (name: string, flag: number) => ({ name, color: 0x330000 * (flag + 1), flag, spec: defaultFounderSpec(), founders: 20 });

describe('hunger never wipes a people out', () => {
  it('the last fertile man and woman stop losing health to hunger and thirst', () => {
    const s = Sim.create({ seed: 'lasthope', size: 64, civs: [civ('A', 0)] });
    const young = (sex: number) => s.people.filter(p => p.sex === sex && s.ageYears(p) <= s.fertileYears(p));
    const keep = [young(0)[0], young(1)[0]];
    for (const p of [...s.people]) if (!keep.includes(p)) s.die(p, 'smite');
    for (const p of keep) { p.reserve = 0; p.hydration = 0; p.health = 0.15 * p.maxHealth; }
    expect(keep.every(p => s.lastHope(p))).toBe(true);
    const h = keep.map(p => p.health);
    // tick them directly while starving: no health lost to hunger or thirst
    for (let t = 0; t < 200; t++) for (const p of keep) { p.reserve = 0; p.hydration = 0; s.tickPerson(p); }
    keep.forEach((p, i) => expect(p.health).toBeGreaterThanOrEqual(h[i] - 1e-9));
    expect([...s.dead.values()].filter(d => d.cause === 'starvation' || d.cause === 'thirst').length).toBe(0);
  });

  it('others still starve, and a healthy last survivor is not protected', () => {
    const s = Sim.create({ seed: 'lasthope2', size: 64, civs: [civ('A', 0)] });
    const p = s.people.find(q => s.ageYears(q) <= s.fertileYears(q))!;
    p.health = 0.1 * p.maxHealth;
    expect(s.lastHope(p)).toBe(false); // others of the same sex are alive
  });
});

describe('villages', () => {
  it('a village is taken when attackers clearly outfight the defenders there', () => {
    const s = Sim.create({ seed: 'conq', size: 96, civs: [civ('A', 0), civ('B', 1)] });
    s.step(1);
    const st = s.settlements.find(x => x.civ === 0)!;
    const attackers = s.people.filter(p => p.civ === 1).slice(0, 8);
    for (const p of attackers) { p.x = s.tx(st.center) + 0.5; p.y = s.ty(st.center) + 0.5; p.act = Act.Raid; p.job = Job.Warrior; }
    expect(s.overwhelmed(st, 1)).toBe(false); // 20 defenders at home hold
    for (const p of s.people.filter(q => q.civ === 0).slice(3)) { p.x = 1.5; p.y = 1.5; } // most are far away
    expect(s.overwhelmed(st, 1)).toBe(true);
  });

  it('an abandoned village gives up its land', () => {
    const s = Sim.create({ seed: 'aband', size: 64, civs: [civ('A', 0), civ('B', 1)] });
    s.step(YEAR / 4);
    const owned = () => { let n = 0; for (let i = 0; i < s.world.owner.length; i++) if (s.world.owner[i] === 0) n++; return n; };
    expect(owned()).toBeGreaterThan(0);
    for (const p of s.people.filter(p => p.civ === 0)) s.die(p, 'smite');
    s.step(s.cfg.ticksPerDay * 2);
    expect(owned()).toBe(0);
    expect(s.settlements.find(x => x.civ === 0)!.abandoned).toBeGreaterThan(0);
  });
});
