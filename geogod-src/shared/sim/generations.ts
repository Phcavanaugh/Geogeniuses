// Generations mode: instead of time stopping every year, the game is played in rounds.
// Each round the god plans (trait management with a few gift points, then spends mana on powers),
// then a whole generation (10-30 years) plays out with no divine help, then the next round.
import { TECHS, ERAS, type Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, applyBlessing, decreeScore, decreeName } from '../genetics/buckets';
import { TI } from '../genetics/genetics';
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
  /** Checkpoint mode: how far ahead the god can set the next checkpoint. */
  epochLengths: [1, 5, 10, 20],
  /** Checkpoint mode: gift points earned by the stretch of years just finished (longer waits earn more). */
  epochPoints: { 1: 1, 5: 2, 10: 3, 20: 4 } as Record<number, number>,
  /** Points at the very first checkpoint. */
  epochFirst: 3,
};

/** A sterilization decree: anyone whose score on the target is below the threshold cannot have children. */
export interface Decree { target: string; threshold: number }
export interface DecreeResult extends Decree { affected: number; blocked: number }

export interface GenLast {
  round: number; years: number; popStart: number; pop: number; births: number; deaths: number;
  causes: [string, number][]; fed: number; health: number; happiness: number;
  /** How each gift's average moved during the generation (evolution, not the god). */
  change: number[]; mana: number;
  /** The decree that was in force, and what it did. */
  decree?: DecreeResult;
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
  /** Checkpoint mode (no watching, the god picks the length of each stretch). */
  epochs?: boolean;
  /** Gift points each civilization started this checkpoint with. */
  pointsMax?: number;
  /** Decrees set for the coming stretch, per civilization. */
  decrees?: Record<number, Decree>;
  decreeStats?: Record<number, { affected: number; blocked: number }>;
  /** What was planned at the checkpoint that started the current stretch (for the game report). */
  pending?: { fromYear: number; plan: { civ: number; actions: string[] }[]; techs: Record<number, string[]>; manaBefore: number };
  /** One entry per finished stretch: what the gods did and what happened (for the game report). */
  history?: Stretch[];
}

export interface StretchCiv {
  civ: number; name: string; god: string; popStart: number; pop: number; births: number; deaths: number;
  causes: [string, number][]; fed: number; health: number; happiness: number;
  gifts: { key: string; mean: number; change: number; sd: number }[];
  favoured: string[]; techsGained: string[]; era: string; settlements: number; decree?: DecreeResult;
}
export interface Stretch {
  round: number; fromYear: number; toYear: number; years: number;
  plan: { civ: number; actions: string[] }[];
  civs: StretchCiv[];
  events: string[];
  manaBefore: number; manaGained: number; manaAfter: number;
}
const REPORT_KINDS = new Set(['war', 'peace', 'alliance', 'conquest', 'extinction', 'plague', 'eruption', 'famine', 'flood', 'drought', 'wildfire', 'tech', 'era',
  'migration', 'founding', 'abandoned', 'destroyed', 'raremutation', 'deed', 'milestone', 'agriculture', 'battle', 'breach', 'trade', 'contact']);

const playerCivs = (sim: Sim) => sim.civs.filter(c => c.alive && godOf(c) === 'player');

export function initGenerations(sim: Sim, years: number, epochs = false) {
  sim.options.generations = years;
  if (epochs) { sim.options.epochs = true; if (!GEN_CFG.epochLengths.includes(years)) years = 10; }
  sim.gen = { round: 1, years, planning: true, startYear: sim.year, startTick: sim.tick, nudges: {}, snap: {}, popStart: {}, last: {}, log: [], manaGained: 0,
    epochs, decrees: {}, decreeStats: {} };
  beginPlanning(sim);
}

function beginPlanning(sim: Sim) {
  const g = sim.gen!;
  g.planning = true;
  const pts = g.epochs ? (g.round === 1 ? GEN_CFG.epochFirst : GEN_CFG.epochPoints[g.years] ?? 2) : GEN_CFG.nudges;
  g.pointsMax = pts;
  g.nudges = Object.fromEntries(playerCivs(sim).map(c => [c.id, pts]));
  // rival gods make their changes now, exactly when the player does
  rivalGods(sim, pts);
}

/** Checkpoint mode: choose how many years until the next checkpoint. */
export function setEpochLength(sim: Sim, years: number): boolean {
  const g = sim.gen;
  if (!g || !g.epochs || !g.planning || !GEN_CFG.epochLengths.includes(years)) return false;
  g.years = years; sim.options.generations = years;
  return true;
}

/** Everyone's score on a decree target, lowest first (for the planning screen's preview). */
export function decreeScores(sim: Sim, civ: number, target: string): { scores: number[]; adults: number[] } {
  const pop = sim.people.filter(p => p.civ === civ);
  const scores = pop.map(p => Math.round(decreeScore(p.p, target) * 10) / 10).sort((a, b) => a - b);
  const adults = pop.filter(p => sim.isAdult(p)).map(p => Math.round(decreeScore(p.p, target) * 10) / 10).sort((a, b) => a - b);
  return { scores, adults };
}

/** Issue (or with threshold null, lift) a sterilization decree for the coming stretch. */
export function setDecree(sim: Sim, civ: number, target: string | null, threshold: number | null): { ok: boolean; message: string } {
  const g = sim.gen, c = sim.civs[civ];
  if (!g || !g.planning) return { ok: false, message: 'Decrees can only be made at a checkpoint.' };
  if (!c || !c.alive || godOf(c) !== 'player') return { ok: false, message: 'You do not guide these people.' };
  g.decrees ??= {};
  if (!target || threshold == null) {
    if (!g.decrees[civ]) return { ok: false, message: 'No decree to lift.' };
    delete g.decrees[civ];
    return { ok: true, message: 'Decree lifted.' };
  }
  const known = target.startsWith('t:') ? TI[target.slice(2)] != null : !!BUCKET_BY[target.slice(2)];
  if (!known) return { ok: false, message: 'Unknown gift or trait.' };
  g.decrees[civ] = { target, threshold: Math.max(0, Math.min(100, Math.round(threshold))) };
  return { ok: true, message: `Decree issued: nobody below ${g.decrees[civ].threshold} ${decreeName(target)} may have children.` };
}

/** True once the current generation has run its full length. */
export function generationOver(sim: Sim): boolean {
  const g = sim.gen;
  // one tick past the boundary, so the last year's births, deaths and causes have been recorded
  return !!g && !g.planning && sim.tick > generationEndTick(sim);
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
  // remember what was planned at this checkpoint (everything done while planning happens at this one tick)
  const plan: { civ: number; actions: string[] }[] = [];
  for (const c of sim.civs) {
    const actions = g.log.filter(l => l.civ === c.id && l.round === g.round)
      .map(l => l.action === 'trade' ? `gift: +${BUCKET_BY[l.bucket].name} from ${BUCKET_BY[l.from!].name}` : `gift: more variety in ${BUCKET_BY[l.bucket].name}`);
    for (const e of sim.events) if (e.t === sim.tick && (e.kind === 'power' || e.kind === 'deed') && e.civ === c.id) actions.push(`${e.kind}: ${e.text}`);
    const d = g.decrees?.[c.id];
    if (d) actions.push(`decree: no children below ${d.threshold} ${decreeName(d.target)}`);
    if (actions.length) plan.push({ civ: c.id, actions });
  }
  g.pending = { fromYear: sim.year, plan, techs: Object.fromEntries(sim.civs.map(c => [c.id, [...c.techs]])), manaBefore: Math.round(sim.god.mana) };
  g.decreeStats = {};
  for (const [k, d] of Object.entries(g.decrees ?? {})) {
    const civ = +k, c = sim.civs[civ];
    const affected = sim.people.filter(p => p.civ === civ && decreeScore(p.p, d.target) < d.threshold).length;
    g.decreeStats[civ] = { affected, blocked: 0 };
    if (c) sim.logEvent(civ, 'decree', `The gods decreed that ${affected} of ${c.name} below ${d.threshold} ${decreeName(d.target)} may not have children for ${g.years} year${g.years === 1 ? '' : 's'}.`, true);
  }
  sim.logEvent(0, 'generation', g.epochs ? `${g.years} year${g.years === 1 ? '' : 's'} begin to unfold.` : `Generation ${g.round} begins.`, true);
  return true;
}

/** The generation has ended: sum up what happened, pay out mana and open the next round's planning. */
export function endGeneration(sim: Sim) {
  const g = sim.gen;
  if (!g || g.planning) return;
  const years = sim.years.filter(y => y.year >= g.startYear);
  // in checkpoint mode faith pays out in proportion to the years that passed (a 20-year stretch pays what a generation does)
  const gained = sim.god.unlimited ? 0 : Math.round(GEN_CFG.manaPerFaith * sim.god.regen * (g.epochs ? g.years / 20 : 1));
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
    const d = g.decrees?.[c.id];
    if (d) g.last[c.id].decree = { ...d, affected: g.decreeStats?.[c.id]?.affected ?? 0, blocked: g.decreeStats?.[c.id]?.blocked ?? 0 };
  }
  const manaBefore = g.pending?.manaBefore ?? Math.round(sim.god.mana);
  sim.god.mana = Math.min(GEN_CFG.manaMax, sim.god.mana + gained);
  g.manaGained = gained;
  recordStretch(sim, manaBefore, gained);
  sim.logEvent(0, 'generation', g.epochs ? `Checkpoint: year ${sim.year}.` : `Generation ${g.round} has ended.`, true);
  // a decree lasts only for the stretch it was made for; the planning screen offers to renew it
  g.decrees = {}; g.decreeStats = {};
  g.round++;
  beginPlanning(sim);
}

/** Add the finished stretch to the history used by the game report. */
function recordStretch(sim: Sim, manaBefore: number, gained: number) {
  const g = sim.gen!;
  const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
  const pend = g.pending;
  const civs: StretchCiv[] = [];
  for (const c of sim.civs) {
    const l = g.last[c.id];
    if (!l || (l.popStart === 0 && l.pop === 0)) continue; // long gone
    const stats = bucketStats(sim.people.filter(p => p.civ === c.id));
    const sel = sim.selection[c.id];
    const had = new Set(pend?.techs[c.id] ?? []);
    civs.push({
      civ: c.id, name: c.name, god: godOf(c), popStart: l.popStart, pop: l.pop, births: l.births, deaths: l.deaths, causes: l.causes,
      fed: r2(l.fed), health: r2(l.health), happiness: r2(l.happiness),
      gifts: BUCKETS.map((b, i) => ({ key: b.key, mean: stats[i].mean, change: l.change[i] ?? 0, sd: stats[i].sd })),
      favoured: (sel?.top ?? []).map(t => BUCKET_BY[t.key]?.name ?? t.key),
      techsGained: c.techs.filter(k => !had.has(k)).map(k => TECHS.find(t => t.key === k)?.name ?? k),
      era: ERAS[sim.era(c)] ?? '', settlements: sim.settlements.filter(s => s.civ === c.id && s.members.length).length, decree: l.decree,
    });
  }
  const events = sim.events.filter(e => e.t >= g.startTick && e.important && REPORT_KINDS.has(e.kind))
    .map(e => `y${Math.floor(e.t / tpy)}: ${e.text}`);
  const ev = events.length > 30 ? [...events.slice(0, 15), `… ${events.length - 30} more …`, ...events.slice(-15)] : events;
  g.history ??= [];
  g.history.push({ round: g.round, fromYear: pend?.fromYear ?? g.startYear, toYear: sim.year, years: g.years, plan: pend?.plan ?? [], civs, events: ev,
    manaBefore, manaGained: gained, manaAfter: Math.round(sim.god.mana) });
  if (g.history.length > 300) g.history.splice(0, g.history.length - 300);
  g.pending = undefined;
}
const r2 = (x: number) => Math.round(x * 100) / 100;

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
  epochs: boolean;
  pointsMax: number;
  lengths: number[];
  /** Decree set for the coming stretch, if any. */
  decree: Decree | null;
  /** The last stretch's decree and its effect, if there was one. */
  lastDecree: DecreeResult | null;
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
      r.omens = omensFor(last, g.epochs ? 'since the last checkpoint' : 'this generation');
    } else {
      r.popBefore = r.pop; r.births = 0; r.deaths = 0; r.causes = [];
      r.buckets.forEach(b => { b.change = 0; });
      r.omens = [{ bucket: 'mind', text: 'Your people are just beginning. Shape their gifts before the first generation is born.' }];
    }
    r.round = g.round; r.years = g.years; r.planning = g.planning; r.first = !last;
    r.nudges = g.nudges[c.id] ?? 0;
    r.madeThisRound = g.log.filter(l => l.civ === c.id && l.round === g.round).map(l => ({ action: l.action, bucket: l.bucket, from: l.from }));
    r.manaGained = g.manaGained;
    r.epochs = !!g.epochs; r.pointsMax = g.pointsMax ?? GEN_CFG.nudges; r.lengths = GEN_CFG.epochLengths;
    r.decree = g.decrees?.[c.id] ?? null; r.lastDecree = last?.decree ?? null;
    return r;
  });
}

function omensFor(l: GenLast, when: string) {
  const out: { bucket: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const [k, n] of l.causes) {
    const m = CAUSE_TO_BUCKET[k];
    if (!m || n < 1 || seen.has(m[0])) continue;
    seen.add(m[0]); out.push({ bucket: m[0], text: `${n} died of ${k} ${when}. ${m[1]}` });
    if (out.length >= 2) break;
  }
  if (l.fed < 0.6 && !seen.has('hardy')) { seen.add('hardy'); out.push({ bucket: 'hardy', text: 'People went hungry. Hardier bodies need less food.' }); }
  if (l.pop < l.popStart && l.fed > 0.7 && !seen.has('family')) out.push({ bucket: 'family', text: 'There was food to spare but the village shrank. More Family would grow it.' });
  if (!out.length) out.push({ bucket: 'mind', text: 'Good years. Mind speeds up new technology.' });
  return out.slice(0, 3);
}

export { BUCKETS };
