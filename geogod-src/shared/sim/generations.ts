// Generations mode: instead of time stopping every year, the game is played in rounds.
// Each round the god plans (trait management with a few gift points, then spends mana on powers),
// then a whole generation (10-30 years) plays out with no divine help, then the next round.
import type { Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, applyBlessing } from '../genetics/buckets';
import { Rng } from '../rng';
import { CAUSE_TO_BUCKET } from './selection';
import { yearReport, rivalGods, godOf, type YearReport } from './simple';

export const GEN_CFG = {
  /** Gift points the god gets to spend at the start of each generation. */
  nudges: 3,
  /** A trade moves this many points from one gift into another. */
  tradeStep: 3,
  /** Mana at the end of a generation = this × the people's daily faith (≈100 at average devotion). */
  manaPerFaith: 200,
  /** Unspent mana carries over, up to this. */
  manaMax: 300,
  /** Choices offered when making a world. */
  lengths: [10, 20, 30],
};

export interface GenLast {
  round: number; years: number; popStart: number; pop: number; births: number; deaths: number;
  causes: [string, number][]; fed: number; health: number; happiness: number;
  /** How each gift's average moved during the generation (evolution, not the god). */
  change: number[]; mana: number;
}
export interface GenState {
  /** The generation being planned or played (1 = the founders' generation). */
  round: number;
  years: number;
  planning: boolean;
  startYear: number; startTick: number;
  /** Gift points left this round, per civilization the player guides. */
  nudges: Record<number, number>;
  /** Gift averages when the generation started (after the god's changes). */
  snap: Record<number, number[]>;
  popStart: Record<number, number>;
  /** What happened in the last finished generation, per civilization. */
  last: Record<number, GenLast>;
  /** Every change a god made between generations. */
  log: { round: number; civ: number; action: 'widen' | 'trade'; bucket: string; from?: string }[];
  manaGained: number;
}

const playerCivs = (sim: Sim) => sim.civs.filter(c => c.alive && godOf(c) === 'player');

export function initGenerations(sim: Sim, years: number) {
  sim.options.generations = years;
  sim.gen = { round: 1, years, planning: true, startYear: sim.year, startTick: sim.tick, nudges: {}, snap: {}, popStart: {}, last: {}, log: [], manaGained: 0 };
  beginPlanning(sim);
}

function beginPlanning(sim: Sim) {
  const g = sim.gen!;
  g.planning = true;
  g.nudges = Object.fromEntries(playerCivs(sim).map(c => [c.id, GEN_CFG.nudges]));
  // rival gods make their changes now, exactly when the player does
  rivalGods(sim, GEN_CFG.nudges);
}

/** True once the current generation has run its full length. */
export function generationOver(sim: Sim): boolean {
  const g = sim.gen;
  return !!g && !g.planning && sim.year - g.startYear >= g.years;
}

/** The tick at which the current generation ends. */
export function generationEndTick(sim: Sim): number {
  const g = sim.gen!;
  return (g.startYear + g.years) * sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
}

/** Start playing the planned generation: no more changes or powers until it ends. */
export function startGeneration(sim: Sim) {
  const g = sim.gen;
  if (!g || !g.planning) return false;
  g.planning = false;
  g.startYear = sim.year; g.startTick = sim.tick;
  for (const c of sim.civs) {
    const pop = sim.people.filter(p => p.civ === c.id);
    g.snap[c.id] = bucketStats(pop).map(b => b.mean);
    g.popStart[c.id] = pop.length;
  }
  sim.logEvent(0, 'generation', `Generation ${g.round} begins.`, true);
  return true;
}

/** The generation has ended: sum up what happened, pay out mana and open the next round's planning. */
export function endGeneration(sim: Sim) {
  const g = sim.gen;
  if (!g || g.planning) return;
  const years = sim.years.filter(y => y.year >= g.startYear);
  const gained = sim.god.unlimited ? 0 : Math.round(GEN_CFG.manaPerFaith * sim.god.regen);
  for (const c of sim.civs) {
    const mine = years.filter(y => y.civ === c.id);
    const pop = sim.people.filter(p => p.civ === c.id);
    const causes: Record<string, number> = {};
    let births = 0, deaths = 0, fed = 0, health = 0, happy = 0;
    for (const y of mine) {
      births += y.births; deaths += y.deaths; fed += y.avgFed; health += y.avgHealth; happy += y.avgHappiness;
      for (const [k, n] of Object.entries(y.causes)) causes[k] = (causes[k] ?? 0) + n;
    }
    const n = Math.max(1, mine.length);
    const now = bucketStats(pop).map(b => b.mean);
    const snap = g.snap[c.id] ?? now;
    g.last[c.id] = {
      round: g.round, years: g.years, popStart: g.popStart[c.id] ?? pop.length, pop: pop.length, births, deaths,
      causes: Object.entries(causes).sort((a, b) => b[1] - a[1]),
      fed: mine.length ? fed / n : 1, health: mine.length ? health / n : 1, happiness: mine.length ? happy / n : 0.5,
      change: now.map((v, i) => Math.round((v - snap[i]) * 10) / 10), mana: gained,
    };
  }
  sim.god.mana = Math.min(GEN_CFG.manaMax, sim.god.mana + gained);
  g.manaGained = gained;
  sim.logEvent(0, 'generation', `Generation ${g.round} has ended.`, true);
  g.round++;
  beginPlanning(sim);
}

export type NudgeAction = 'widen' | 'trade';
/**
 * The player's trait management between generations. Each costs one gift point.
 * widen: more variety in one gift (nature then chooses).
 * trade: strengthen one gift by taking the same amount from another, so every gain has a price.
 */
export function genNudge(sim: Sim, civ: number, action: NudgeAction, bucket: string, from?: string): { ok: boolean; message: string } {
  const g = sim.gen, c = sim.civs[civ];
  if (!g || !g.planning) return { ok: false, message: 'Gifts can only be changed between generations.' };
  if (!c || !c.alive || godOf(c) !== 'player') return { ok: false, message: 'You do not guide these people.' };
  if ((g.nudges[civ] ?? 0) <= 0) return { ok: false, message: 'No gift points left this generation.' };
  const b = BUCKET_BY[bucket];
  if (!b) return { ok: false, message: 'Unknown gift.' };
  if (action === 'widen') {
    if (!sim.bless(civ, bucket, 'widen')) return { ok: false, message: 'Nothing happened.' };
  } else {
    const f = from ? BUCKET_BY[from] : null;
    if (!f || from === bucket) return { ok: false, message: 'Choose a different gift to take from.' };
    const pop = sim.people.filter(p => p.civ === civ);
    const rng = new Rng(sim.seed, `trade:${sim.tick}:${civ}:${g.nudges[civ]}`);
    applyBlessing(pop, bucket, 'raise', rng, p => sim.maxHealthFor(p.p), GEN_CFG.tradeStep);
    applyBlessing(pop, from!, 'lower', rng, p => sim.maxHealthFor(p.p), GEN_CFG.tradeStep);
    sim.logEvent(civ, 'blessing', `The gods gave ${c.name} more ${b.name.toLowerCase()} at the cost of their ${f.name.toLowerCase()}.`, true);
  }
  g.nudges[civ]--;
  g.log.push({ round: g.round, civ, action, bucket, from });
  return { ok: true, message: action === 'widen' ? `${b.name} stirred up.` : `${b.name} strengthened.` };
}

export interface GenReport extends YearReport {
  round: number; years: number; planning: boolean; nudges: number; first: boolean;
  /** Changes made this round (by the player or a rival god). */
  madeThisRound: { action: string; bucket: string; from?: string }[];
  manaGained: number;
}

export function genReports(sim: Sim): GenReport[] {
  const g = sim.gen!;
  return sim.civs.filter(c => c.alive || sim.people.some(p => p.civ === c.id)).map(c => {
    const r = yearReport(sim, c.id) as GenReport;
    const last = g.last[c.id];
    if (last) {
      r.popBefore = last.popStart; r.pop = sim.people.filter(p => p.civ === c.id).length;
      r.births = last.births; r.deaths = last.deaths; r.causes = last.causes;
      r.fed = last.fed; r.health = last.health; r.happiness = last.happiness;
      r.buckets.forEach((b, i) => { b.change = last.change[i] ?? 0; });
      r.omens = omensFor(last);
    } else {
      r.popBefore = r.pop; r.births = 0; r.deaths = 0; r.causes = [];
      r.buckets.forEach(b => { b.change = 0; });
      r.omens = [{ bucket: 'mind', text: 'Your people are just beginning. Shape their gifts before the first generation is born.' }];
    }
    r.round = g.round; r.years = g.years; r.planning = g.planning; r.first = !last;
    r.nudges = g.nudges[c.id] ?? 0;
    r.madeThisRound = g.log.filter(l => l.civ === c.id && l.round === g.round).map(l => ({ action: l.action, bucket: l.bucket, from: l.from }));
    r.manaGained = g.manaGained;
    return r;
  });
}

function omensFor(l: GenLast) {
  const out: { bucket: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const [k, n] of l.causes) {
    const m = CAUSE_TO_BUCKET[k];
    if (!m || n < 1 || seen.has(m[0])) continue;
    seen.add(m[0]); out.push({ bucket: m[0], text: `${n} died of ${k} this generation. ${m[1]}` });
    if (out.length >= 2) break;
  }
  if (l.fed < 0.6 && !seen.has('hardy')) { seen.add('hardy'); out.push({ bucket: 'hardy', text: 'People went hungry. Hardier bodies need less food.' }); }
  if (l.pop < l.popStart && l.fed > 0.7 && !seen.has('family')) out.push({ bucket: 'family', text: 'There was food to spare but the village shrank. More Family would grow it.' });
  if (!out.length) out.push({ bucket: 'mind', text: 'A good generation. Mind speeds up new technology.' });
  return out.slice(0, 3);
}

export { BUCKETS };
