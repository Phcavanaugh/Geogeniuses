import { Rng } from '../rng';
import traitsCfg from '../config/traits.json';
import genCfg from '../config/genetics.json';

export interface TraitDef {
  key: string; name: string; category: string;
  defaultMean: number; defaultMin: number; defaultMax: number;
  benefit: string; tradeoff: string; costWeight: number;
}
export const TRAITS: TraitDef[] = (traitsCfg as any).traits;
export const NT = TRAITS.length;
export const TI: Record<string, number> = Object.fromEntries(TRAITS.map((t, i) => [t.key, i]));

export type GenCfg = typeof genCfg;
export const GEN: GenCfg = genCfg;

/** Founding settings for one trait. min/max bound founders only — never descendants. */
export interface TraitSetting { mean: number; min: number; max: number }
export type FounderSpec = TraitSetting[]; // indexed like TRAITS

export function defaultFounderSpec(): FounderSpec {
  return TRAITS.map(t => ({ mean: t.defaultMean, min: t.defaultMin, max: t.defaultMax }));
}

/**
 * Genome: for each trait, L loci with two alleles each (diploid), stored flat:
 *   genome[(trait * L + locus) * 2 + copy]
 * An allele is a signed contribution on the 0–100 phenotype scale; the genetic value of a
 * trait is the SUM of its 2L alleles. Summing (not averaging) means the population's
 * phenotypic variance is preserved once founder loci recombine, and Mendelian segregation
 * gives siblings real differences. See GENETICS.md.
 */
export type Genome = Float32Array;

export function genomeSize(cfg: GenCfg = GEN) { return NT * cfg.lociPerTrait * 2; }

export function clamp100(x: number) { return x < 0 ? 0 : x > 100 ? 100 : x; }

export function founderGenome(spec: FounderSpec, rng: Rng, cfg: GenCfg = GEN): { genome: Genome; pheno: Uint8Array } {
  const L = cfg.lociPerTrait, n = 2 * L;
  const g = new Float32Array(genomeSize(cfg));
  const pheno = new Uint8Array(NT);
  for (let t = 0; t < NT; t++) {
    const s = spec[t];
    const lo = Math.min(s.min, s.max), hi = Math.max(s.min, s.max);
    const sd = (hi - lo) * cfg.variationToSd;
    const p = rng.truncNormal(s.mean, sd, lo, hi);
    // Spread across alleles so that, once loci recombine, population variance stays ≈ sd².
    const sw = sd * Math.sqrt(1 - 1 / n);
    let sum = 0;
    const base = (t * L) * 2;
    for (let k = 0; k < n; k++) { const a = p / n + rng.normal(0, sw / Math.sqrt(n)); g[base + k] = a; sum += a; }
    const adj = (p - sum) / n;
    for (let k = 0; k < n; k++) g[base + k] += adj;
    pheno[t] = Math.round(clamp100(p));
  }
  return { genome: g, pheno };
}

export function genotypicValue(g: Genome, t: number, cfg: GenCfg = GEN): number {
  const L = cfg.lociPerTrait, base = t * L * 2;
  let s = 0;
  for (let k = 0; k < 2 * L; k++) s += g[base + k];
  return s;
}

export function expressPhenotype(g: Genome, rng: Rng, cfg: GenCfg = GEN): Uint8Array {
  const out = new Uint8Array(NT);
  for (let t = 0; t < NT; t++) out[t] = Math.round(clamp100(genotypicValue(g, t, cfg) + (cfg.developmentNoiseSd ? rng.normal(0, cfg.developmentNoiseSd) : 0)));
  return out;
}

/** Child genome from two parents: one random allele per locus from each parent, then mutation. */
export function inheritGenome(a: Genome, b: Genome, phenoA: Uint8Array, phenoB: Uint8Array, rng: Rng, cfg: GenCfg = GEN): Genome {
  const L = cfg.lociPerTrait;
  const child = new Float32Array(a.length);
  const mr = (phenoA[TI.mutationRate] + phenoB[TI.mutationRate]) / 200;
  const mFactor = cfg.mutationRateTraitMin + cfg.mutationRateTraitSpan * mr;
  const pSmall = cfg.smallMutationChancePerAllele * mFactor, pRare = cfg.rareMutationChancePerAllele * mFactor;
  if (cfg.model === 'blend') {
    // The spec's starting formula, per trait: child = A·W + B·(1−W) + noise + rare mutation.
    // Stored as a single "allele" per trait (others zero) so the same genome layout works.
    for (let t = 0; t < NT; t++) {
      const va = genotypicValue(a, t, cfg), vb = genotypicValue(b, t, cfg);
      const w = rng.range(cfg.blend.wMin, cfg.blend.wMax);
      let v = va * w + vb * (1 - w) + rng.normal(0, cfg.blend.variationSd);
      if (rng.chance(cfg.blend.rareChance * mFactor)) v += rng.normal(0, cfg.blend.rareSd);
      const base = t * L * 2;
      child[base] = clamp100(v);
      for (let k = 1; k < 2 * L; k++) child[base + k] = 0;
    }
    return child;
  }
  for (let t = 0; t < NT; t++) {
    for (let l = 0; l < L; l++) {
      const i = (t * L + l) * 2;
      child[i] = a[i + (rng.next() < 0.5 ? 0 : 1)];
      child[i + 1] = b[i + (rng.next() < 0.5 ? 0 : 1)];
      for (let c = 0; c < 2; c++) {
        const r = rng.next();
        if (r < pRare) child[i + c] += rng.normal(0, cfg.rareMutationSd);
        else if (r < pRare + pSmall) child[i + c] += rng.normal(0, cfg.smallMutationSd);
      }
    }
  }
  return child;
}

// ---- Weekly-challenge genetic point budget (nonlinear) ----
import pointCfg from '../config/points.json';
export const POINTS = pointCfg;

/** Cost of one trait's founder setting relative to its default. Raising a mean costs
 *  superlinearly; lowering refunds only linearly (and total refunds are capped in specCost),
 *  so extreme one- or two-trait builds get expensive fast. Narrowing variation costs. */
export function traitCost(t: number, s: TraitSetting): number {
  const d = TRAITS[t];
  const diff = s.mean - d.defaultMean;
  const defW = d.defaultMax - d.defaultMin, w = Math.abs(s.max - s.min);
  let c = diff > 0
    ? pointCfg.meanUnit * Math.pow(diff / 10, pointCfg.meanExponent)
    : -pointCfg.lowerRefundUnit * (-diff / 10);
  c += Math.max(0, defW - w) / 10 * pointCfg.narrowUnit + Math.max(0, w - defW) / 10 * pointCfg.widenUnit;
  return c * d.costWeight;
}
export function specCost(spec: FounderSpec): number {
  let pos = 0, neg = 0;
  for (let t = 0; t < NT; t++) { const c = traitCost(t, spec[t]); if (c > 0) pos += c; else neg += c; }
  return Math.round((pos + Math.max(neg, -pointCfg.maxTotalRefund)) * 10) / 10;
}
