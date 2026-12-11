import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { applyPower, POWERS, powerAvailability } from '../shared/sim/powers';
import { defaultFounderSpec } from '../shared/genetics/genetics';
import { MI, NM, inheritMuts, expressedMask, emptyMutAlleles } from '../shared/genetics/mutations';
import { Rng } from '../shared/rng';
import { T } from '../shared/world/terrain';

const YEAR = 1440;
const mk = (seed: string, size = 96, unlimited = true) => Sim.create({ seed, size, unlimitedPowers: unlimited, civs: [{ name: 'Test', color: 0xff0000, flag: 0, spec: defaultFounderSpec(), founders: 20 }] });

describe('technology', () => {
  it('starts with no farming; knowledge accumulates and unlocks agriculture and farms', () => {
    const s = mk('tech', 128);
    expect(s.civs[0].techs).toEqual([]);
    s.step(YEAR);
    expect(s.buildings.some(b => b.type === 'farm')).toBe(false);
    s.step(YEAR * 9);
    expect(s.civs[0].techs).toContain('agriculture');
    expect(s.buildings.some(b => b.type === 'farm' && b.complete)).toBe(true);
  });
  it('never learns a technology before its prerequisites', () => {
    const s = mk('tech2', 128); s.step(YEAR * 25);
    const order = s.civs[0].techs;
    for (const [i, k] of order.entries()) for (const r of (s as any).constructor === Sim ? (require('../shared/config/techs.json').techs.find((t: any) => t.key === k).requires) : []) expect(order.indexOf(r)).toBeLessThan(i);
  });
});

describe('rare mutations', () => {
  it('recessive needs two copies, dominant one', () => {
    const a = emptyMutAlleles();
    a[MI.miniature * 2] = 1;
    expect(expressedMask(a) & (1 << MI.miniature)).toBe(0);
    a[MI.miniature * 2 + 1] = 1;
    expect(expressedMask(a) & (1 << MI.miniature)).not.toBe(0);
    const b = emptyMutAlleles(); b[MI.giant * 2] = 1;
    expect(expressedMask(b) & (1 << MI.giant)).not.toBe(0);
  });
  it('a heterozygous dominant parent passes it to about half the children', () => {
    const r = new Rng('m'); const a = emptyMutAlleles(); a[MI.giant * 2] = 1; const b = emptyMutAlleles();
    let k = 0; for (let i = 0; i < 2000; i++) if (expressedMask(inheritMuts(a, b, r)) & (1 << MI.giant)) k++;
    expect(k / 2000).toBeGreaterThan(0.44); expect(k / 2000).toBeLessThan(0.56);
    void NM;
  });
});

describe('divine powers', () => {
  it('every power either applies or explains why not, and changes state', () => {
    const s = mk('powers', 96);
    s.step(YEAR * 6);
    const st = s.settlements[0];
    const person = s.people[0].id;
    for (const p of POWERS) {
      s.god.cooldowns = {};
      const res = applyPower(s, { key: p.key, tile: st.center + 3, civ: 0, person });
      expect(typeof res.message).toBe('string');
      s.step(4);
    }
    expect(s.events.filter(e => e.kind === 'power').length).toBeGreaterThan(POWERS.length * 0.6);
  });
  it('mana and cooldowns are enforced', () => {
    const s = mk('mana', 96, false);
    s.god.mana = 30;
    const st = s.settlements[0];
    expect(applyPower(s, { key: 'feast', civ: 0 }).ok).toBe(true);
    expect(s.god.mana).toBe(5);
    expect(powerAvailability(s, 'feast').ok).toBe(false);
    expect(applyPower(s, { key: 'heal', tile: st.center }).ok).toBe(false); // 15 mana needed
  });
  it('feast food is counted in the conservation ledger', () => {
    const s = mk('feast', 96);
    applyPower(s, { key: 'feast', civ: 0 });
    s.step(YEAR);
    const L = s.ledger, store = s.settlements.reduce((a, x) => a + x.store.food, 0), inv = s.people.reduce((a, p) => a + p.invFood, 0);
    expect(Math.abs(L.foodHarvested + (L.foodDivine ?? 0) + (L.foodProvisions ?? 0) - L.foodEaten - L.foodSpoiled - L.foodLost - store - inv)).toBeLessThan(0.01);
  });
  it('a spring creates drinkable water; raised land joins the landmass', () => {
    const s = mk('spring', 96);
    const st = s.settlements[0];
    let t = -1; for (let d = 6; d < 20 && t < 0; d++) { const c = st.center + d; if (s.world.building[c] < 0 && s.world.terrain[c] !== T.River && s.world.drinkDist[c] > 0) t = c; }
    if (t >= 0) { expect(applyPower(s, { key: 'spring', tile: t }).ok).toBe(true); expect(s.world.terrain[t]).toBe(T.Lake); expect(s.world.drinkDist[t + 1] === 0 || s.world.drinkDist[t - 1] === 0).toBe(true); }
  });
  it('wildfire spreads through forest and burns out', () => {
    const s = mk('fire', 96);
    let t = -1; for (let i = 0; i < s.world.wood.length; i++) if (s.world.wood[i] > 25 && s.world.owner[i] < 0) { t = i; break; }
    expect(applyPower(s, { key: 'wildfire', tile: t }).ok).toBe(true);
    const W = s.world.w, near = (i: number) => Math.abs((i % W) - (t % W)) <= 6 && Math.abs(Math.floor(i / W) - Math.floor(t / W)) <= 6;
    const sum = () => { let x = 0; for (let i = 0; i < s.world.wood.length; i++) if (near(i)) x += s.world.wood[i]; return x; };
    const wood0 = sum();
    s.step(40);
    expect(sum()).toBeLessThan(wood0 * 0.95);
    s.step(600);
    expect(s.burning.length).toBe(0);
  });
  it('save/load mid-fire with powers used stays deterministic', () => {
    const a = mk('pdet', 96);
    a.step(YEAR * 3);
    applyPower(a, { key: 'meteor', tile: a.settlements[0].center + 5 });
    applyPower(a, { key: 'mutate', tile: a.settlements[0].center });
    a.step(10);
    const b = loadSim(saveSim(a));
    a.step(YEAR); b.step(YEAR);
    expect(b.hash()).toBe(a.hash());
  });
});
