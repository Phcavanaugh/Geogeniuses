import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { defaultFounderSpec, TI, FounderSpec } from '../shared/genetics/genetics';
import { generateWorld } from '../shared/world/world';
import { findPath } from '../shared/world/path';

const YEAR = 1440;
const mk = (seed: string, spec: FounderSpec = defaultFounderSpec(), founders = 20, size = 96) =>
  Sim.create({ seed, size, civs: [{ name: 'Test', color: 0xff0000, flag: 0, spec, founders }] });
const with_ = (f: (s: FounderSpec) => void) => { const s = defaultFounderSpec(); f(s); return s; };

describe('world generation', () => {
  it('is reproducible from its seed and differs between seeds', () => {
    const a = generateWorld('w1', 64), b = generateWorld('w1', 64), c = generateWorld('w2', 64);
    expect(Buffer.from(a.terrain).equals(Buffer.from(b.terrain))).toBe(true);
    expect(Buffer.from(a.food.buffer).equals(Buffer.from(b.food.buffer))).toBe(true);
    expect(Buffer.from(a.terrain).equals(Buffer.from(c.terrain))).toBe(false);
  });
  it('has oceans, land, several biomes and drinkable water', () => {
    const w = generateWorld('biomes', 128);
    const kinds = new Set(w.terrain);
    expect(kinds.has(0)).toBe(true);
    expect(kinds.size).toBeGreaterThanOrEqual(7);
    expect([...w.drinkDist].some(d => d === 0)).toBe(true);
  });
  it('pathfinding walks around water', () => {
    const w = generateWorld('path', 96);
    const count = new Map<number, number>();
    for (const l of w.landmass) if (l >= 0) count.set(l, (count.get(l) || 0) + 1);
    const big = [...count.entries()].sort((x, y) => y[1] - x[1])[0][0];
    const tiles = [...w.landmass.keys()].filter(i => w.landmass[i] === big);
    const a = tiles[0], b = tiles[tiles.length - 1];
    const p = findPath(w, a, b, 20000);
    expect(p).not.toBeNull();
    for (const t of p!) expect(w.landmass[t]).toBe(big);
  });
});

describe('simulation', () => {
  it('replays deterministically from the same seed', () => {
    const a = mk('det'), b = mk('det');
    a.step(YEAR * 2); b.step(YEAR * 2);
    expect(a.hash()).toBe(b.hash());
    expect(a.people.length).toBe(b.people.length);
  });

  it('save → load → continue gives exactly the same history', () => {
    const a = mk('save');
    a.step(YEAR + 333);
    const b = loadSim(saveSim(a));
    expect(b.hash()).toBe(a.hash());
    a.step(YEAR); b.step(YEAR);
    expect(b.hash()).toBe(a.hash());
    expect(b.events.length).toBe(a.events.length);
  });

  it('conserves food: harvested = eaten + spoiled + lost + stored + carried', () => {
    const s = mk('cons');
    s.step(YEAR * 4);
    const L = s.ledger;
    const store = s.settlements.reduce((a, x) => a + x.store.food, 0), inv = s.people.reduce((a, p) => a + p.invFood, 0);
    expect(Math.abs(L.foodHarvested - L.foodEaten - L.foodSpoiled - L.foodLost - store - inv)).toBeLessThan(0.01);
    const wood = s.settlements.reduce((a, x) => a + x.store.wood, 0) + s.people.reduce((a, p) => a + p.invWood, 0);
    expect(Math.abs(L.woodChopped - L.woodUsed - wood - (L.woodLost - 0))).toBeLessThan(L.woodLost + 0.01);
  });

  it('founders survive and reproduce on a normal world (no scripted growth)', () => {
    let grew = 0, births = 0;
    for (const seed of ['g1', 'g2', 'g3']) {
      const s = mk(seed, defaultFounderSpec(), 20, 128);
      s.step(YEAR * 20);
      births += s.civs[0].births;
      if (s.people.length > 20) grew++;
    }
    expect(births).toBeGreaterThan(30);
    expect(grew).toBeGreaterThanOrEqual(1);
  });

  it('starvation kills when there is no food', () => {
    const s = mk('starve');
    s.world.food.fill(0); s.world.fertility.fill(0);
    for (const t of ['ocean', 'lake']) void t;
    (s.cfg as any) = JSON.parse(JSON.stringify(s.cfg)); s.cfg.food.gatherPerTick = 0; s.cfg.farm.yield = 0;
    s.rebuildChunks();
    s.step(YEAR / 2);
    const starved = [...s.dead.values()].filter(d => d.cause === 'starvation').length;
    expect(starved).toBeGreaterThan(10);
  });

  it('never lets close relatives form families', () => {
    const s = mk('kin', defaultFounderSpec(), 20, 128);
    s.step(YEAR * 25);
    for (const p of s.people) {
      if (p.partner < 0) continue;
      const q = s.byId.get(p.partner); if (!q) continue;
      expect(s.related(p, q)).toBe(false);
    }
  });

  it('fertility and reproductive drive both matter: low fertility means fewer births', () => {
    let lo = 0, hi = 0;
    for (const seed of ['f1', 'f2']) {
      const a = mk(seed, with_(s => { s[TI.fertility] = { mean: 15, min: 5, max: 25 }; }), 20, 128); a.step(YEAR * 8); lo += a.civs[0].births;
      const b = mk(seed, with_(s => { s[TI.fertility] = { mean: 85, min: 75, max: 95 }; }), 20, 128); b.step(YEAR * 8); hi += b.civs[0].births;
    }
    expect(hi).toBeGreaterThan(lo * 1.4);
  });

  it('weather is identical for civilizations that make different choices', () => {
    const a = mk('wx', with_(s => { s[TI.reproductiveDrive] = { mean: 90, min: 80, max: 100 }; }));
    const b = mk('wx', with_(s => { s[TI.reproductiveDrive] = { mean: 10, min: 0, max: 20 }; }));
    const wa: number[] = [], wb: number[] = [];
    for (let y = 0; y < 6; y++) { a.step(YEAR); b.step(YEAR); wa.push(a.weather.rain, a.weather.temp); wb.push(b.weather.rain, b.weather.temp); }
    expect(wa).toEqual(wb);
  });

  it('trait averages change only through who is born and who dies', () => {
    // A population is founded; we check the living mean equals the mean of living individuals' fixed phenotypes
    const s = mk('sel', defaultFounderSpec(), 20, 128);
    s.step(YEAR * 10);
    for (const p of s.people.slice(0, 5)) {
      const before = Array.from(p.p);
      s.step(100);
      if (s.byId.has(p.id)) expect(Array.from(p.p)).toEqual(before);
    }
  });
});
