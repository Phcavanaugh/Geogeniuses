// Simple mode: the end-of-year report the god reads before choosing a nudge.
import { ERAS, type Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, bucketFromMeans, BlessAction } from '../genetics/buckets';
import type { CivGod } from './types';

export const godOf = (c: { god?: CivGod }): CivGod => c.god ?? 'player';

/**
 * The computer god: once a year it answers its people's loudest prayer, the same hints the player sees.
 * If that gift is already very high it moves on to the next hint; if a gift has almost no variety left
 * it stirs it up instead. Deterministic (uses only the report), so replays and saves stay identical.
 */
export function rivalGods(sim: Sim) {
  for (const c of sim.civs) {
    if (!c.alive || godOf(c) !== 'rival') continue;
    if (sim.blessings.some(b => b.civ === c.id && b.year === sim.year)) continue;
    const r = yearReport(sim, c.id);
    if (!r.alive) continue;
    let pick: { bucket: string; action: BlessAction } | null = null;
    for (const o of r.omens) {
      const b = r.buckets.find(x => x.key === o.bucket)!;
      const lower = o.text.startsWith('Lots of babies');
      if (!lower && b.mean > 78) continue;
      pick = { bucket: o.bucket, action: lower ? 'lower' : b.sd < 3 ? 'widen' : 'raise' };
      break;
    }
    if (!pick) { const low = [...r.buckets].sort((a, b) => a.mean - b.mean)[0]; pick = { bucket: low.key, action: 'raise' }; }
    sim.bless(c.id, pick.bucket, pick.action);
  }
}

const CAUSE_TO_BUCKET: Record<string, [string, string]> = {
  starvation: ['hardy', 'Hunger is killing people. Hardier bodies live on less food.'],
  thirst: ['hardy', 'People are dying of thirst. Hardier bodies need less water.'],
  cold: ['hardy', 'The cold is taking lives. Hardier people bear the cold better.'],
  heat: ['hardy', 'The heat is taking lives. Hardier people bear the heat better.'],
  illness: ['health', 'Sickness is spreading. Healthier bodies fight it off.'],
  'childhood illness': ['health', 'Children are dying of illness. Healthier families lose fewer children.'],
  poison: ['health', 'People are eating poisonous plants. Healthier bodies resist poison.'],
  accident: ['brawn', 'Accidents keep happening. Nimbler people get hurt less (but bold people take risks).'],
  wolves: ['brawn', 'Wild animals are killing people. Brawnier people fight back.'],
  'bear attack': ['brawn', 'Bears are killing people. Brawnier people fight back.'],
  battle: ['brawn', 'War is costing lives. Brawnier people win fights.'],
  quarrel: ['heart', 'Neighbours are killing each other in quarrels. More Heart means fewer fights.'],
};

export interface YearReport {
  civ: number; name: string; color: number; flag: number; alive: boolean; god: CivGod;
  year: number;               // the year that just ended
  popBefore: number; pop: number; births: number; deaths: number;
  causes: [string, number][];
  fed: number; health: number; happiness: number; food: number; knowledge: number; era: string;
  buckets: { key: string; name: string; emoji: string; blurb: string; cost: string; mean: number; sd: number; min: number; max: number; change: number; start: number }[];
  omens: { bucket: string; text: string }[];
  last: { year: number; bucket: string; action: string; popThen: number } | null;
  usedThisYear: boolean;
}

export function yearReports(sim: Sim): YearReport[] {
  return sim.civs.filter(c => c.alive || sim.people.some(p => p.civ === c.id)).map(c => yearReport(sim, c.id));
}

export function yearReport(sim: Sim, civ: number): YearReport {
  const c = sim.civs[civ];
  const pop = sim.people.filter(p => p.civ === civ);
  const mine = sim.years.filter(y => y.civ === civ);
  const cur = mine[mine.length - 1], prev = mine[mine.length - 2];
  const stats = bucketStats(pop);
  const snap = sim.bucketSnap[civ] ?? stats.map(s => s.mean);
  const founders = c.founderStats?.length ? c.founderStats.map(t => t.mean) : null;
  const buckets = BUCKETS.map((b, i) => ({ key: b.key, name: b.name, emoji: b.emoji, blurb: b.blurb, cost: b.cost, ...stats[i],
    change: Math.round((stats[i].mean - snap[i]) * 10) / 10, start: founders ? Math.round(bucketFromMeans(founders, i) * 10) / 10 : 50 }));
  const causes = Object.entries(cur?.causes ?? {}).sort((a, b) => b[1] - a[1]);
  const omens: { bucket: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const [k, n] of causes) {
    const m = CAUSE_TO_BUCKET[k];
    if (!m || n < 1 || seen.has(m[0])) continue;
    seen.add(m[0]); omens.push({ bucket: m[0], text: `${n} died of ${k}. ${m[1]}` });
    if (omens.length >= 2) break;
  }
  const fed = cur?.avgFed ?? 1;
  if (fed < 0.55 && !seen.has('hardy')) { seen.add('hardy'); omens.push({ bucket: 'hardy', text: 'People are going hungry. Hardier bodies need less food.' }); }
  if (cur && cur.births < cur.deaths && fed > 0.7 && !seen.has('family')) { seen.add('family'); omens.push({ bucket: 'family', text: 'There is food to spare but too few babies. More Family would grow the village.' }); }
  if (cur && cur.births > Math.max(3, cur.deaths * 2) && fed < 0.6) omens.push({ bucket: 'family', text: 'Lots of babies but not enough food. Less Family (or more Hardiness) may help.' });
  if (!omens.length && pop.length) omens.push({ bucket: 'mind', text: 'A calm year. A good time to invest in Mind, which speeds up new technology.' });
  const lastB = [...sim.blessings].reverse().find(b => b.civ === civ) ?? null;
  const popThen = lastB ? (mine.find(y => y.year === lastB.year - 1)?.pop ?? 0) : 0;
  return {
    civ, name: c.name, color: c.color, flag: c.flag, god: godOf(c), alive: c.alive && pop.length > 0, year: sim.year - 1,
    popBefore: prev ? prev.pop : Math.max(0, pop.length - (cur?.births ?? 0) + (cur?.deaths ?? 0)),
    pop: pop.length, births: cur?.births ?? 0, deaths: cur?.deaths ?? 0, causes,
    fed, health: cur?.avgHealth ?? 1, happiness: cur?.avgHappiness ?? 0.5, food: cur?.food ?? 0,
    knowledge: Math.round(c.knowledge), era: ERAS[sim.era(c)] ?? '',
    buckets, omens: omens.slice(0, 3),
    last: lastB ? { year: lastB.year, bucket: BUCKET_BY[lastB.bucket].name, action: lastB.action, popThen } : null,
    usedThisYear: sim.blessings.some(b => b.civ === civ && b.year === sim.year),
  };
}
