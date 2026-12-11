// Simple mode: the 46 inherited traits grouped into 7 "gifts" a god can tune.
// Each trait belongs to one bucket with a direction: +1 means a higher trait value is the
// bucket's good side, -1 means lower is (e.g. a smaller appetite is part of Hardiness).
// Only hungerRate and mutationRate stay outside the buckets.
import { Rng } from '../rng';
import { TRAITS, TI, GEN, clamp100, defaultFounderSpec, FounderSpec, genotypicValue } from './genetics';
import type { Person } from '../sim/types';

export interface Bucket {
  key: string; name: string; emoji: string; blurb: string; cost: string;
  traits: [string, 1 | -1][];
}

export const BUCKETS: Bucket[] = [
  { key: 'brawn', name: 'Brawn', emoji: '💪', blurb: 'Strong, fast, nimble workers who are not afraid of danger.',
    cost: 'Big bodies eat more, and bold people have more accidents.',
    traits: [['strength', 1], ['agility', 1], ['speed', 1], ['endurance', 1], ['dexterity', 1], ['bodySize', 1], ['courage', 1], ['riskTolerance', 1]] },
  { key: 'health', name: 'Health', emoji: '❤️', blurb: 'Tough bodies that fight off illness and poison, heal fast and live long.',
    cost: 'Long lives mean slower generations, so evolution slows down.',
    traits: [['constitution', 1], ['maxHealth', 1], ['healingRate', 1], ['diseaseResistance', 1], ['longevity', 1], ['poisonResistance', 1]] },
  { key: 'mind', name: 'Mind', emoji: '🧠', blurb: 'Clever, curious planners who learn skills and invent technology.',
    cost: 'Bigger brains need a little more food; curious people wander into trouble.',
    traits: [['intelligence', 1], ['learning', 1], ['creativity', 1], ['curiosity', 1], ['memory', 1], ['planning', 1]] },
  { key: 'work', name: 'Work ethic', emoji: '⚒️', blurb: 'Hard, patient workers who need little sleep and work after dark.',
    cost: 'Hard workers wear out faster; ambitious people quarrel.',
    traits: [['industriousness', 1], ['ambition', 1], ['patience', 1], ['sleepNeed', -1], ['nightVision', 1]] },
  { key: 'heart', name: 'Heart', emoji: '🤝', blurb: 'Kind, loyal, peaceful neighbours who share food and stay together.',
    cost: 'Generous people give away food they need; gentle people lose fights.',
    traits: [['cooperation', 1], ['sociability', 1], ['empathy', 1], ['loyalty', 1], ['spirituality', 1], ['aggression', -1]] },
  { key: 'family', name: 'Family', emoji: '👶', blurb: 'More babies, devoted parents, children who grow up quickly.',
    cost: 'More mouths to feed — dangerous in a famine.',
    traits: [['fertility', 1], ['reproductiveDrive', 1], ['parentalInstinct', 1], ['maturation', 1]] },
  { key: 'hardy', name: 'Hardiness', emoji: '🌵', blurb: 'Thrifty bodies that need less food and water and shrug off heat, cold and drought.',
    cost: 'Slow metabolisms mean slower, steadier workers.',
    traits: [['foodEfficiency', 1], ['metabolism', -1], ['appetite', -1], ['thirstRate', -1], ['heatTolerance', 1], ['coldTolerance', 1], ['droughtTolerance', 1], ['adaptability', 1], ['radiationResistance', 1]] },
];
export const BUCKET_BY: Record<string, Bucket> = Object.fromEntries(BUCKETS.map(b => [b.key, b]));
const IDX = BUCKETS.map(b => b.traits.map(([k, d]) => ({ t: TI[k], d, base: TRAITS[TI[k]].defaultMean })));

/** Bucket score for one person: 50 = average founder, higher = more of the gift. */
export function bucketScore(p: Uint8Array, b: number): number {
  let s = 0;
  for (const x of IDX[b]) s += x.d * (p[x.t] - x.base);
  return 50 + s / IDX[b].length;
}
/** The same score from trait means (e.g. a stored YearStat). */
export function bucketFromMeans(means: number[], b: number): number {
  let s = 0;
  for (const x of IDX[b]) s += x.d * (means[x.t] - x.base);
  return 50 + s / IDX[b].length;
}

export interface BucketStat { mean: number; sd: number; min: number; max: number }
export function bucketStats(people: Person[]): BucketStat[] {
  return BUCKETS.map((_, b) => {
    if (!people.length) return { mean: 0, sd: 0, min: 0, max: 0 };
    const v = people.map(p => bucketScore(p.p, b));
    const m = v.reduce((a, c) => a + c, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, c) => a + (c - m) * (c - m), 0) / v.length);
    return { mean: r1(m), sd: r1(sd), min: r1(Math.min(...v)), max: r1(Math.max(...v)) };
  });
}

/** Founder spec from 7 bucket levels (50 = average) and one variation setting (half-range on each trait). */
export function simpleSpec(levels: Record<string, number>, spread = 15): FounderSpec {
  const spec = defaultFounderSpec();
  BUCKETS.forEach((bk, b) => {
    const off = (levels[bk.key] ?? 50) - 50;
    for (const x of IDX[b]) {
      const m = Math.round(Math.max(5, Math.min(95, x.base + x.d * off)));
      spec[x.t] = { mean: m, min: Math.max(0, m - spread), max: Math.min(100, m + spread) };
    }
  });
  return spec;
}
/** Read bucket levels back out of a detailed spec (for reopening the simple designer). */
export function levelsFromSpec(spec: FounderSpec): Record<string, number> {
  return Object.fromEntries(BUCKETS.map((bk, b) => [bk.key, Math.round(bucketFromMeans(spec.map(s => s.mean), b))]));
}

export type BlessAction = 'raise' | 'lower' | 'widen';
export const BLESS = { step: 4, widenFactor: 1.5, widenNoise: 2.5 };
export const ACTION_TEXT: Record<BlessAction, string> = { raise: 'strengthened', lower: 'weakened', widen: 'made more varied' };

/**
 * A god's yearly nudge, applied to every living member of a civilization. The change goes into
 * the genome (spread evenly over every allele of the trait), so it is inherited, and into the
 * expressed trait at once. 'widen' pushes everyone further from the population average and adds
 * a little fresh noise, giving natural selection more to work with.
 */
export function applyBlessing(people: Person[], bucket: string, action: BlessAction, rng: Rng, maxHealthOf?: (p: Person) => number, step = BLESS.step) {
  const b = BUCKETS.findIndex(x => x.key === bucket);
  if (b < 0 || !people.length) return;
  const L = GEN.lociPerTrait, n = 2 * L;
  for (const x of IDX[b]) {
    const g = people.map(p => genotypicValue(p.genome, x.t));
    const mean = g.reduce((a, c) => a + c, 0) / g.length;
    people.forEach((p, i) => {
      let delta: number;
      if (action === 'widen') delta = (g[i] - mean) * (BLESS.widenFactor - 1) + rng.normal(0, BLESS.widenNoise);
      else delta = (action === 'raise' ? 1 : -1) * x.d * step;
      // keep the genetic value inside 0..100
      delta = clamp100(g[i] + delta) - g[i];
      const base = x.t * L * 2;
      for (let k = 0; k < n; k++) p.genome[base + k] += delta / n;
      p.p[x.t] = Math.round(clamp100(p.p[x.t] + delta));
    });
  }
  if (maxHealthOf) for (const p of people) { const mh = maxHealthOf(p); if (mh > 0) { p.health = p.health * mh / p.maxHealth; p.maxHealth = mh; } }
}

/**
 * Adaptation (a game-friendly shortcut, not real biology): a newborn's genes are nudged toward the gifts
 * nature is favouring, by step × that gift's weight. Weights sum to 1, so the total push is `step` points.
 * Because it goes into the genes it builds up generation after generation.
 */
export function adaptGenome(genome: Float32Array, w: number[], step: number) {
  if (!step) return;
  const L = GEN.lociPerTrait, n = 2 * L;
  w.forEach((wb, b) => {
    if (wb < 0.05) return;
    for (const x of IDX[b]) {
      const g = genotypicValue(genome, x.t);
      // ease off near the extremes so gifts don't pin at 0 or 100
      const room = x.d > 0 ? (95 - g) / 45 : (g - 5) / 45;
      const delta = x.d * step * wb * Math.max(0, Math.min(1, room));
      const base = x.t * L * 2;
      for (let k = 0; k < n; k++) genome[base + k] += delta / n;
    }
  });
}

/**
 * Score used by a sterilization decree. A target is 'g:<gift key>' (the gift score, 50 = average founder)
 * or 't:<trait key>' (the person's expressed trait, 0-100).
 */
export function decreeScore(p: Uint8Array, target: string): number {
  if (target.startsWith('t:')) { const t = TI[target.slice(2)]; return t == null ? 50 : p[t]; }
  const b = BUCKETS.findIndex(x => x.key === target.slice(2));
  return b < 0 ? 50 : bucketScore(p, b);
}
export function decreeName(target: string): string {
  if (target.startsWith('t:')) return TRAITS[TI[target.slice(2)]]?.name ?? target.slice(2);
  return BUCKET_BY[target.slice(2)]?.name ?? target.slice(2);
}

function r1(x: number) { return Math.round(x * 10) / 10; }
