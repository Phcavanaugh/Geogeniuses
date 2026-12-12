// Natural selection: each year nature "favours" the gifts that would have saved the people who died.
// Fitter people (by those gifts, compared with their own people's average) conceive more often and
// their babies survive childhood more often. Because fitness is measured against the people's own
// average, this changes WHO has children, not how many children there are overall.
import { BUCKETS, bucketScore } from '../genetics/buckets';
import type { Person, YearStat } from './types';

export const CAUSE_TO_BUCKET: Record<string, [string, string]> = {
  starvation: ['hardy', 'Hunger is killing people. Hardier bodies live on less food.'],
  thirst: ['hardy', 'People are dying of thirst. Hardier bodies need less water.'],
  cold: ['hardy', 'The cold is taking lives. Hardier people bear the cold better.'],
  heat: ['hardy', 'The heat is taking lives. Hardier people bear the heat better.'],
  illness: ['health', 'Sickness is spreading. Healthier bodies fight it off.'],
  plague: ['health', 'A plague is killing people. Healthier bodies survive it more often.'],
  'childhood illness': ['health', 'Children are dying of illness. Healthier families lose fewer children.'],
  poison: ['health', 'People are eating poisonous plants. Healthier bodies resist poison.'],
  accident: ['brawn', 'Accidents keep happening. Nimbler people get hurt less (but bold people take risks).'],
  wolves: ['brawn', 'Wild animals are killing people. Brawnier people fight back.'],
  'bear attack': ['brawn', 'Bears are killing people. Brawnier people fight back.'],
  battle: ['brawn', 'War is costing lives. Brawnier people win fights.'],
  quarrel: ['heart', 'Neighbours are killing each other in quarrels. More Heart means fewer fights.'],
};

/** Everyday pressure that is always there, before counting how people died. */
const BASE: Record<string, number> = { brawn: 0.06, health: 0.08, mind: 0.08, work: 0.08, heart: 0.05, family: 0, hardy: 0.06 };
/** Why a gift helps even in a calm year. */
const BASE_WHY: Record<string, string> = {
  brawn: 'strong workers bring home more', health: 'healthy people live to raise children', mind: 'clever people plan ahead',
  work: 'hard workers feed their families', heart: 'kind neighbours help raise each other\'s children', hardy: 'thrifty bodies get through lean times',
};

export interface Selection {
  year: number;
  /** Weight per bucket (BUCKETS order), summing to 1. */
  w: number[];
  /** The people's average fitness when the weights were set. */
  mean: number;
  /** How spread out fitness is (selection works in units of this, so it stays strong even when gifts are close together). */
  sd?: number;
  /** The gifts nature is favouring most this year, with the reason. */
  top: { key: string; why: string }[];
}

export function fitness(p: Person, w: number[]): number {
  let f = 0;
  for (let b = 0; b < w.length; b++) if (w[b]) f += w[b] * (bucketScore(p.p, b) - 50) / 10;
  return f;
}

/** Weights from the last three years of deaths, the era (Mind matters more as technology grows) and hunger. */
export function computeSelection(year: number, pop: Person[], recent: YearStat[], era: number, prev?: Selection): Selection {
  const w: Record<string, number> = { ...BASE };
  w.mind += 0.05 * era;
  const causes: Record<string, number> = {};
  let total = 0, fed = 0;
  for (const y of recent) { fed += y.avgFed; for (const [k, v] of Object.entries(y.causes)) { causes[k] = (causes[k] || 0) + v; total += v; } }
  const why: Record<string, string> = {};
  const best: Record<string, number> = {};
  for (const [k, n] of Object.entries(causes)) {
    const m = CAUSE_TO_BUCKET[k];
    if (!m || !total) continue;
    const add = 1.6 * n / total;
    w[m[0]] += add;
    if (add > (best[m[0]] ?? 0)) { best[m[0]] = add; why[m[0]] = m[1]; }
  }
  if (recent.length && fed / recent.length < 0.6) { w.hardy += 0.25; w.work += 0.15; why.hardy ??= 'People are going hungry. Hardier bodies need less food.'; }
  // sharpen: nature leans hard on the gifts that matter most right now, so evolution has a clear direction
  const arr = BUCKETS.map(b => Math.pow(w[b.key] ?? 0, SHARPEN));
  const sum = arr.reduce((a, c) => a + c, 0);
  let norm = arr.map(x => x / sum);
  // keep a steady direction: blend with last year's pressure so one odd year doesn't flip everything
  if (prev && prev.w.length === norm.length) norm = norm.map((x, i) => SMOOTH * prev.w[i] + (1 - SMOOTH) * x);
  const fs = pop.map(p => fitness(p, norm));
  const mean = fs.length ? fs.reduce((a, c) => a + c, 0) / fs.length : 0;
  const sd = fs.length ? Math.sqrt(fs.reduce((a, c) => a + (c - mean) * (c - mean), 0) / fs.length) : 0;
  const top = BUCKETS.map((b, i) => ({ key: b.key, v: norm[i] })).sort((a, b) => b.v - a.v).slice(0, 2)
    .map(t => ({ key: t.key, why: why[t.key] ?? `A calm year: ${BASE_WHY[t.key]}.` }));
  return { year, w: norm, mean, sd, top };
}

/** Weights are raised to this power before normalising, so the top one or two gifts dominate. */
const SHARPEN = 1.4;
/** Share of last year's pressure carried into this year's. */
const SMOOTH = 0.5;

/**
 * How much more (or less) likely this person is to have a child (and their children to survive) than an
 * average member of their people. Measured in standard deviations of fitness, so someone one step above
 * the pack does about e^strength times as well. Deliberately stronger than real life: evolution should be
 * visible within a generation or two.
 */
export function fitMul(p: Person, s: Selection | undefined, strength: number): number {
  if (!s || !strength) return 1;
  const z = (fitness(p, s.w) - s.mean) / Math.max(0.05, s.sd ?? 0.3);
  return Math.max(0.15, Math.min(6, Math.exp(strength * z)));
}
