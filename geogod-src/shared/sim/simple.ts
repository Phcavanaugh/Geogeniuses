// Simple mode: the end-of-year report the god reads before choosing a nudge.
import { ERAS, type Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, bucketFromMeans, BlessAction } from '../genetics/buckets';
import type { CivGod, GodTemper } from './types';
import { Rng } from '../rng';
import { getRel } from './diplomacy';
import { CAUSE_TO_BUCKET } from './selection';

export const godOf = (c: { god?: CivGod }): CivGod => c.god ?? 'player';

/** What each rival god is like (shown when choosing one). */
export const TEMPERS: Record<GodTemper, { name: string; blurb: string; buckets: string[] }> = {
  sensible: { name: 'Sensible', blurb: 'Answers its people\'s loudest prayer.', buckets: [] },
  nurturing: { name: 'Nurturing', blurb: 'Stirs health, heart and family, and sometimes sends a feast.', buckets: ['health', 'heart', 'family'] },
  warlike: { name: 'Warlike', blurb: 'Stirs brawn and hardiness, and stokes grudges against the neighbours.', buckets: ['brawn', 'hardy'] },
  scholarly: { name: 'Scholarly', blurb: 'Stirs mind and work ethic, and sometimes grants a flash of insight.', buckets: ['mind', 'work'] },
  trickster: { name: 'Trickster', blurb: 'Stirs whatever it likes, and plays tricks on other peoples.', buckets: [] },
};
export const TEMPER_KEYS = Object.keys(TEMPERS) as GodTemper[];

/**
 * The computer gods. They act only at the moments the player is offered a blessing (so skipping ahead
 * or blessing every few years gives them no extra turns), and like the player they can only add variety
 * to a gift: nature then chooses. Their temperament decides which gift, plus a small deed of their own.
 * Deterministic (uses only the report and a seeded stream), so replays and saves stay identical.
 */
export function rivalGods(sim: Sim, times = 1) {
  for (const c of sim.civs) {
    if (!c.alive || godOf(c) !== 'rival') continue;
    if (!sim.gen && sim.blessings.some(b => b.civ === c.id && b.year === sim.year)) continue;
    const r = yearReport(sim, c.id);
    if (!r.alive) continue;
    const temper: GodTemper = c.temper ?? 'sensible';
    const rng = new Rng(sim.seed, `rival:${sim.year}:${c.id}`);
    const prefer = TEMPERS[temper].buckets;
    const used = new Set<string>();
    for (let k = 0; k < times; k++) {
      const left = r.buckets.filter(b => !used.has(b.key));
      if (!left.length) break;
      let bucket: string;
      const fav = left.filter(b => prefer.includes(b.key));
      const omen = r.omens.find(o => !used.has(o.bucket))?.bucket;
      if (temper === 'trickster') bucket = left[rng.int(left.length)].key;
      else if (fav.length) bucket = [...fav].sort((a, b) => a.sd - b.sd)[0].key; // the favourite gift with least variety left
      else bucket = omen ?? [...left].sort((a, b) => a.sd - b.sd)[0].key;
      used.add(bucket);
      sim.bless(c.id, bucket, 'widen');
      if (sim.gen) sim.gen.log.push({ round: sim.gen.round, civ: c.id, action: 'widen', bucket });
    }
    // a deed in character, now and then
    if (!rng.chance(0.35)) continue;
    const others = sim.civs.filter(o => o.alive && o.id !== c.id);
    if (temper === 'nurturing') { const st = sim.settlements.filter(s => s.civ === c.id && s.members.length)[0]; if (st) { st.store.food += 40 * st.members.length; sim.logEvent(c.id, 'deed', `Their god sends ${c.name} a great feast.`, true); } }
    else if (temper === 'scholarly') { c.knowledge += 60; sim.logEvent(c.id, 'deed', `Their god grants ${c.name} a flash of insight.`, true); }
    else if (temper === 'warlike' && others.length) {
      const o = others[rng.int(others.length)], rel = getRel(sim, c.id, o.id); rel.opinion = Math.max(-100, rel.opinion - 35);
      sim.logEvent(c.id, 'deed', `Their god fills ${c.name} with anger towards ${o.name}.`, true);
    } else if (temper === 'trickster' && others.length) {
      const o = others[rng.int(others.length)], sts = sim.settlements.filter(s => s.civ === o.id && s.members.length);
      for (const st of sts) st.store.food *= 0.8;
      sim.logEvent(o.id, 'deed', `A trickster god spoils some of ${o.name}'s food stores.`, true);
    }
  }
}


export interface YearReport {
  civ: number; name: string; color: number; flag: number; alive: boolean; god: CivGod;
  year: number;               // the year that just ended
  popBefore: number; pop: number; births: number; deaths: number;
  causes: [string, number][];
  fed: number; health: number; happiness: number; food: number; knowledge: number; era: string;
  buckets: { key: string; name: string; emoji: string; blurb: string; cost: string; mean: number; sd: number; min: number; max: number; change: number; start: number }[];
  omens: { bucket: string; text: string }[];
  /** Gifts nature is favouring right now (natural selection), with the reason. */
  favoured: { key: string; name: string; emoji: string; why: string }[];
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
    favoured: (sim.selection[civ]?.top ?? []).map(t => ({ key: t.key, name: BUCKET_BY[t.key].name, emoji: BUCKET_BY[t.key].emoji, why: t.why })),
    last: lastB ? { year: lastB.year, bucket: BUCKET_BY[lastB.bucket].name, action: lastB.action, popThen } : null,
    usedThisYear: sim.blessings.some(b => b.civ === civ && b.year === sim.year),
  };
}
