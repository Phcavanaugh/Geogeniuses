import { Rng } from '../shared/rng';
import { founderGenome, inheritGenome, expressPhenotype, defaultFounderSpec, TI, NT, GEN, specCost, Genome } from '../shared/genetics/genetics';

type Ind = { g: Genome; p: Uint8Array };
function stats(pop: Ind[], t: number) {
  const v = pop.map(i => i.p[t]); const m = v.reduce((a, b) => a + b, 0) / v.length;
  return { mean: m, sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) };
}
function founders(n: number, rng: Rng, mod?: (s: ReturnType<typeof defaultFounderSpec>) => void, cfg = GEN) {
  const spec = defaultFounderSpec(); mod?.(spec);
  return Array.from({ length: n }, () => { const f = founderGenome(spec, rng, cfg); return { g: f.genome, p: f.pheno }; });
}
function nextGen(pop: Ind[], n: number, rng: Rng, pickParent: (pop: Ind[]) => Ind, cfg = GEN): Ind[] {
  const out: Ind[] = [];
  while (out.length < n) {
    const a = pickParent(pop), b = pickParent(pop); if (a === b) continue;
    const g = inheritGenome(a.g, b.g, a.p, b.p, rng, cfg); out.push({ g, p: expressPhenotype(g, rng, cfg) });
  }
  return out;
}
const randomParent = (rng: Rng) => (pop: Ind[]) => pop[rng.int(pop.length)];

describe('genetic inheritance', () => {
  it('founders follow the configured mean and stay inside the starting range', () => {
    const rng = new Rng('f');
    const pop = founders(2000, rng, s => { s[TI.strength] = { mean: 70, min: 55, max: 85 }; });
    const st = stats(pop, TI.strength);
    expect(st.mean).toBeGreaterThan(68); expect(st.mean).toBeLessThan(72);
    expect(Math.min(...pop.map(i => i.p[TI.strength]))).toBeGreaterThanOrEqual(55);
    expect(Math.max(...pop.map(i => i.p[TI.strength]))).toBeLessThanOrEqual(85);
    expect(st.sd).toBeGreaterThan(4);
  });

  it('keeps means stable and diversity alive over 300 neutral generations (no drift to 50, no collapse, no inflation)', () => {
    const rng = new Rng('neutral');
    let pop = founders(400, rng, s => { s[TI.strength] = { mean: 75, min: 60, max: 90 }; s[TI.hungerRate] = { mean: 30, min: 15, max: 45 }; });
    const s0 = stats(pop, TI.strength), h0 = stats(pop, TI.hungerRate);
    for (let gen = 0; gen < 300; gen++) pop = nextGen(pop, 400, rng, randomParent(rng));
    const s1 = stats(pop, TI.strength), h1 = stats(pop, TI.hungerRate);
    // Drift in a finite population moves means a little; it must not pull them toward 50.
    expect(Math.abs(s1.mean - s0.mean)).toBeLessThan(8);
    expect(Math.abs(h1.mean - h0.mean)).toBeLessThan(8);
    expect(s1.sd).toBeGreaterThan(s0.sd * 0.45);
    expect(h1.sd).toBeGreaterThan(h0.sd * 0.45);
    // average over all traits: no systematic increase
    let avgDelta = 0; for (let t = 0; t < NT; t++) avgDelta += stats(pop, t).mean - 50; avgDelta /= NT;
    expect(Math.abs(avgDelta)).toBeLessThan(4);
  });

  it('the plain averaging formula collapses diversity (why the locus model is the default)', () => {
    const rng = new Rng('blend'); const cfg = { ...GEN, model: 'blend' } as typeof GEN;
    let pop = founders(400, rng, undefined, cfg);
    const sd0 = stats(pop, TI.strength).sd;
    for (let gen = 0; gen < 60; gen++) pop = nextGen(pop, 400, rng, randomParent(rng), cfg);
    expect(stats(pop, TI.strength).sd).toBeLessThan(sd0 * 0.5);
  });

  it('siblings resemble parents and each other but are distinct', () => {
    const rng = new Rng('sib');
    const [a, b] = founders(2, rng, s => { s[TI.strength] = { mean: 50, min: 20, max: 80 }; });
    const kids = nextGen([a, b], 200, rng, pop => pop[rng.int(2)]);
    const mid = (a.p[TI.strength] + b.p[TI.strength]) / 2;
    const st = stats(kids, TI.strength);
    expect(Math.abs(st.mean - mid)).toBeLessThan(3);
    expect(st.sd).toBeGreaterThan(1);
    expect(st.sd).toBeLessThan(12);
    const distinct = new Set(kids.map(k => Array.from(k.p).join(','))).size;
    expect(distinct).toBe(200);
  });

  it('rare outliers appear', () => {
    const rng = new Rng('out');
    let pop = founders(400, rng);
    let maxDev = 0;
    for (let gen = 0; gen < 40; gen++) { pop = nextGen(pop, 400, rng, randomParent(rng)); for (const i of pop) maxDev = Math.max(maxDev, Math.abs(i.p[TI.agility] - 50)); }
    expect(maxDev).toBeGreaterThan(22); // beyond the founders' ±15 range
  });

  it('selection changes the population only through who reproduces', () => {
    const rng = new Rng('sel');
    let pop = founders(400, rng);
    const m0 = stats(pop, TI.coldTolerance).mean;
    // survivors: those with above-median cold tolerance reproduce
    for (let gen = 0; gen < 20; gen++) {
      const sorted = [...pop].sort((x, y) => y.p[TI.coldTolerance] - x.p[TI.coldTolerance]);
      const parents = sorted.slice(0, 200);
      pop = nextGen(parents, 400, rng, p => p[rng.int(p.length)]);
    }
    expect(stats(pop, TI.coldTolerance).mean).toBeGreaterThan(m0 + 15);
    // traits under no selection stay put
    expect(Math.abs(stats(pop, TI.creativity).mean - 50)).toBeLessThan(6);
  });

  it('mixing two different populations produces intermediate children', () => {
    const rng = new Rng('mix');
    const tall = founders(50, rng, s => { s[TI.bodySize] = { mean: 80, min: 70, max: 90 }; });
    const small = founders(50, rng, s => { s[TI.bodySize] = { mean: 20, min: 10, max: 30 }; });
    const kids: Ind[] = [];
    for (let i = 0; i < 100; i++) { const a = tall[i % 50], b = small[i % 50]; const g = inheritGenome(a.g, b.g, a.p, b.p, rng); kids.push({ g, p: expressPhenotype(g, rng) }); }
    const m = stats(kids, TI.bodySize).mean;
    expect(m).toBeGreaterThan(42); expect(m).toBeLessThan(58);
  });

  it('point-buy: default costs 0, extremes cost superlinearly, dump stats are capped', () => {
    const d = defaultFounderSpec();
    expect(specCost(d)).toBe(0);
    const one = defaultFounderSpec(); one[TI.strength] = { mean: 70, min: 55, max: 85 };
    const two = defaultFounderSpec(); two[TI.strength] = { mean: 90, min: 75, max: 100 };
    expect(specCost(two)).toBeGreaterThan(specCost(one) * 2.5);
    const dump = defaultFounderSpec();
    for (const k of ['creativity', 'spirituality', 'sociability', 'patience', 'courage']) dump[TI[k]] = { mean: 10, min: 0, max: 25 };
    expect(specCost(dump)).toBeGreaterThanOrEqual(-12);
  });
});
