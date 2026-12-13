// Generations mode: instead of time stopping every year, the game is played in rounds.
// Each round the god plans (trait management with a few gift points, then spends mana on powers),
// then a whole generation (10-30 years) plays out with no divine help, then the next round.
import { TECHS, ERAS, type Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, applyBlessing, decreeScore, decreeName } from '../genetics/buckets';
import { TI } from '../genetics/genetics';
import { MUTS, NM } from '../genetics/mutations';
import { Rng } from '../rng';
import { CAUSE_TO_BUCKET } from './selection';
import { yearReport, rivalGods, godOf, type YearReport } from './simple';
import { getRel } from './diplomacy';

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
/** How the player's people approach war: peaceful never declare one, aggressive are quicker to (and pay for it in happiness). */
export type WarStance = 'peaceful' | 'normal' | 'aggressive';
export const STANCES: Record<WarStance, { name: string; blurb: string }> = {
  peaceful: { name: 'Peaceful', blurb: 'Your people never start a war. They still defend themselves.' },
  normal: { name: 'As they please', blurb: 'Your people decide for themselves, as they always have.' },
  aggressive: { name: 'Aggressive', blurb: 'Your people are quick to pick fights with their neighbours.' },
};
export interface DecreeResult extends Decree { affected: number; blocked: number; split?: number }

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
  decreeStats?: Record<number, { affected: number; blocked: number; split?: number; barF?: number; freeF?: number; births0?: number }>;
  /** What was planned at the checkpoint that started the current stretch (for the game report). */
  pending?: { fromYear: number; plan: { civ: number; actions: string[] }[]; techs: Record<number, string[]>; manaBefore: number; manaOpen?: number; godMana?: Record<number, number>;
    godFlow?: Record<number, { open: number; earned: number; spent: number }> };
  /** Powers used at the current checkpoint (each extra use of the same power costs double). */
  powerUses?: Record<string, number>;
  /** Mana when the current checkpoint opened (before the player spent any). */
  manaOpen?: number;
  /** One entry per finished stretch: what the gods did and what happened (for the game report). */
  history?: Stretch[];
  /** Mana each civilization's god lost during the current stretch (attacking a much weaker people). */
  manaLost?: Record<number, number>;
  /** Gift averages when the checkpoint opened, before any god changed them (to tell gifts apart from nature). */
  preSnap?: Record<number, number[]>;
  /** The player's war stance for the coming stretch, per civilization (missing = normal). */
  stance?: Record<number, WarStance>;
}

export interface StretchCiv {
  civ: number; name: string; god: string; popStart: number; pop: number; births: number; deaths: number;
  causes: [string, number][]; fed: number; health: number; happiness: number;
  /** change = nature over the stretch; god = what gifts did at the checkpoint (both in points). */
  gifts: { key: string; mean: number; change: number; sd: number; god?: number }[];
  favoured: string[]; techsGained: string[]; era: string; settlements: number; decree?: DecreeResult;
  /** Lowest and highest year-end population during the stretch, and when. */
  low?: { pop: number; year: number }; high?: { pop: number; year: number };
  /** The hungriest year: average fed and the year. */
  worstFed?: { fed: number; year: number };
  /** Share of person-days spent hungry over the stretch, and in its worst year. */
  hungry?: number; hungryWorst?: { share: number; year: number };
  /** Rival gods: mana left after this checkpoint's spending. */
  godMana?: number;
  /** Rival gods: mana at the checkpoint before income, earned for the years before it, and spent there. */
  godFlow?: { open: number; earned: number; spent: number };
  /** How many technologies this people knows at the end of the stretch. */
  techs?: number;
  /** Mana this people's god lost during the stretch (attacking a much weaker people). */
  manaLost?: number;
  /** The hungriest village: share of person-days hungry, and deaths from starvation and thirst there. */
  worstVillage?: { name: string; hungry: number; starve: number; thirst: number; pop: number; peak?: number };
  /** Rare traits: how many living people show each one (and how many carry it hidden). */
  rare?: { name: string; shown: number; hidden: number }[];
  /** War stance the player chose for the stretch. */
  stance?: WarStance;
}
export interface Stretch {
  round: number; fromYear: number; toYear: number; years: number;
  plan: { civ: number; actions: string[] }[];
  civs: StretchCiv[];
  events: string[];
  manaBefore: number; manaGained: number; manaAfter: number;
  /** Mana the player had when the checkpoint opened (before spending). */
  manaOpen?: number;
  /** Villages that ran short of food during the stretch (one line each instead of a warning every year). */
  food?: string[];
}
const REPORT_KINDS = new Set(['war', 'peace', 'alliance', 'conquest', 'extinction', 'plague', 'eruption', 'famine', 'flood', 'drought', 'wildfire', 'tech', 'era',
  'migration', 'founding', 'shortage', 'abandoned', 'destroyed', 'raremutation', 'deed', 'milestone', 'agriculture', 'battle', 'breach', 'trade', 'contact']);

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
  g.manaOpen = Math.round(sim.god.mana);
  g.powerUses = {};
  g.nudges = Object.fromEntries(playerCivs(sim).map(c => [c.id, pts]));
  g.preSnap = Object.fromEntries(sim.civs.map(c => [c.id, bucketStats(sim.people.filter(p => p.civ === c.id)).map(b => b.mean)]));
  // rival gods make their changes now, exactly when the player does (and are paid for the years just played)
  rivalGods(sim, pts, g.round === 1 ? 0 : g.years);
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
  const warn = decreeFertilityWarning(sim, civ);
  return { ok: true, message: `Decree issued: nobody below ${g.decrees[civ].threshold} ${decreeName(target)} may have children.${warn ? ' ' + warn : ''}` };
}

/**
 * A decree and a fertility blessing pull in opposite directions: the blessing makes more babies, the decree bars
 * people from having them. Returns a warning when both are set for the coming stretch and the decree bars a big share.
 */
export function decreeFertilityWarning(sim: Sim, civ: number): string {
  const g = sim.gen, d = g?.decrees?.[civ], c = sim.civs[civ];
  if (!g || !d || !c || (c.buffs.fertility ?? 0) <= sim.tick) return '';
  const adults = sim.people.filter(p => p.civ === civ && sim.isAdult(p));
  if (!adults.length) return '';
  const barred = adults.filter(p => decreeScore(p.p, d.target) < d.threshold).length;
  if (barred < Math.max(1, adults.length * 0.15)) return '';
  return `Warning: your decree bars ${barred} of ${adults.length} adults from having children, which works against the fertility blessing.`;
}

/** Set the player's war stance (it stays until changed). */
export function setStance(sim: Sim, civ: number, stance: WarStance): { ok: boolean; message: string } {
  const g = sim.gen, c = sim.civs[civ];
  if (!g || !g.planning) return { ok: false, message: 'The war stance can only be changed at a checkpoint.' };
  if (!c || !c.alive || godOf(c) !== 'player') return { ok: false, message: 'You do not guide these people.' };
  if (!STANCES[stance]) return { ok: false, message: 'Unknown stance.' };
  g.stance ??= {};
  if (stance === 'normal') delete g.stance[civ]; else g.stance[civ] = stance;
  return { ok: true, message: `${c.name}: ${STANCES[stance].name}. ${STANCES[stance].blurb}` };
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
    const stance = godOf(c) === 'player' ? g.stance?.[c.id] : undefined;
    if (stance) actions.push(`war stance: ${STANCES[stance].name.toLowerCase()}`);
    // a whisper of peace at a checkpoint holds for the whole stretch: nobody may declare war on or by this people
    if (c.peacePact) {
      c.peacePact = undefined;
      const until = (sim.year + g.years) * sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
      for (const o of sim.civs) if (o.id !== c.id && o.alive) { const rel = getRel(sim, c.id, o.id); rel.truceUntil = Math.max(rel.truceUntil, until); }
      actions.push(`peace pact with every neighbour until year ${sim.year + g.years}`);
    }
    const warn = godOf(c) === 'player' && decreeFertilityWarning(sim, c.id);
    if (warn) actions.push(`warning: decree works against the fertility blessing`);
    if (actions.length) plan.push({ civ: c.id, actions });
  }
  g.pending = { fromYear: sim.year, plan, techs: Object.fromEntries(sim.civs.map(c => [c.id, [...c.techs]])), manaBefore: Math.round(sim.god.mana), manaOpen: g.manaOpen,
    godMana: Object.fromEntries(sim.civs.filter(c => godOf(c) === 'rival').map(c => [c.id, Math.round(c.godMana ?? 0)])),
    godFlow: Object.fromEntries(sim.civs.filter(c => godOf(c) === 'rival' && c.godManaFlow).map(c => [c.id, { ...c.godManaFlow! }])) };
  g.decreeStats = {};
  g.manaLost = {};
  for (const st of sim.settlements) st.vs = undefined;
  for (const [k, d] of Object.entries(g.decrees ?? {})) {
    const civ = +k, c = sim.civs[civ];
    const affected = sim.people.filter(p => p.civ === civ && decreeScore(p.p, d.target) < d.threshold).length;
    // barred people now never pair up, so births they would have had are estimated: barred adults of child-bearing
    // age x the births per unbarred adult of that age over the stretch (worked out at the next checkpoint)
    const fertile = sim.people.filter(p => p.civ === civ && sim.isAdult(p) && sim.ageYears(p) <= sim.fertileYears(p));
    const barF = fertile.filter(p => decreeScore(p.p, d.target) < d.threshold).length;
    g.decreeStats[civ] = { affected, blocked: 0, barF, freeF: fertile.length - barF, births0: c?.births ?? 0 };
    const split = sim.decreeSplits(civ);
    g.decreeStats[civ].split = split;
    if (c) sim.logEvent(civ, 'decree', `The gods decreed that ${affected} of ${c.name} below ${d.threshold} ${decreeName(d.target)} may not have children for ${g.years} year${g.years === 1 ? '' : 's'}.${split ? ` ${split} couple${split === 1 ? '' : 's'} split up, and the unbarred partners look for someone new.` : ''}`, true);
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
    const ds = g.decreeStats?.[c.id];
    const est = ds && ds.barF ? Math.round((c.births - (ds.births0 ?? c.births)) * ds.barF / Math.max(1, ds.freeF ?? 0)) : 0;
    if (d) g.last[c.id].decree = { ...d, affected: ds?.affected ?? 0, blocked: (ds?.blocked ?? 0) + est, split: ds?.split ?? 0 };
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
    const ys = sim.years.filter(y => y.civ === c.id && y.year >= g.startYear);
    let low: { pop: number; year: number } | undefined, high: { pop: number; year: number } | undefined, worstFed: { fed: number; year: number } | undefined;
    let hd = 0, hn = 0, hungryWorst: { share: number; year: number } | undefined;
    for (const y of ys) {
      if (y.hungry != null) { hd += y.hungry * y.pop; hn += y.pop; if (!hungryWorst || y.hungry > hungryWorst.share) hungryWorst = { share: y.hungry, year: y.year + 1 }; }
      if (!low || y.pop < low.pop) low = { pop: y.pop, year: y.year + 1 };
      if (!high || y.pop > high.pop) high = { pop: y.pop, year: y.year + 1 };
      if (y.pop > 0 && (!worstFed || y.avgFed < worstFed.fed)) worstFed = { fed: r2(y.avgFed), year: y.year + 1 };
    }
    // the hungriest village (a people's average hides a village that is starving)
    let worstVillage: StretchCiv['worstVillage'], worstBad = 0;
    for (const st of sim.settlements) {
      if (st.civ !== c.id || !st.vs || st.vs.d < 30) continue;
      // score: share of days hungry plus 10 x deaths from hunger and thirst per person-year
      const v = st.vs, hungry = v.h / v.d, bad = hungry + 10 * (v.starve + v.thirst) * sim.cfg.daysPerYear / v.d;
      if (bad > worstBad && (v.h > 0 || v.starve + v.thirst > 0)) { worstBad = bad; worstVillage = { name: st.name, hungry: r2(hungry), starve: v.starve, thirst: v.thirst, pop: st.members.length, peak: v.peak }; }
    }
    // rare traits: how many show each one, and how many carry it hidden (recessive, one copy)
    const pop = sim.people.filter(p => p.civ === c.id);
    const rare: { name: string; shown: number; hidden: number }[] = [];
    for (let m = 0; m < NM; m++) {
      let shown = 0, hidden = 0;
      for (const p of pop) { if (p.mx & (1 << m)) shown++; else if (p.mut[m * 2] + p.mut[m * 2 + 1] > 0) hidden++; }
      if (shown + hidden > 0) rare.push({ name: MUTS[m].name, shown, hidden });
    }
    rare.sort((a, b) => b.shown - a.shown || b.hidden - a.hidden);
    const pre = g.preSnap?.[c.id], start = g.snap[c.id];
    civs.push({
      worstVillage, rare, manaLost: g.manaLost?.[c.id] || undefined, stance: godOf(c) === 'player' ? g.stance?.[c.id] : undefined,
      low, high, worstFed, godMana: pend?.godMana?.[c.id], godFlow: pend?.godFlow?.[c.id], techs: c.techs.length, hungry: hn ? r2(hd / hn) : undefined, hungryWorst,
      civ: c.id, name: c.name, god: godOf(c), popStart: l.popStart, pop: l.pop, births: l.births, deaths: l.deaths, causes: l.causes,
      fed: r2(l.fed), health: r2(l.health), happiness: r2(l.happiness),
      gifts: BUCKETS.map((b, i) => ({ key: b.key, mean: stats[i].mean, change: l.change[i] ?? 0, sd: stats[i].sd, god: pre && start ? Math.round((start[i] - pre[i]) * 10) / 10 : undefined })),
      favoured: (sel?.top ?? []).map(t => BUCKET_BY[t.key]?.name ?? t.key),
      techsGained: c.techs.filter(k => !had.has(k)).map(k => TECHS.find(t => t.key === k)?.name ?? k),
      era: ERAS[sim.era(c)] ?? '', settlements: sim.settlements.filter(s => s.civ === c.id && s.members.length).length, decree: l.decree,
    });
  }
  // the same thing in the same year (a dry year felt by every people, a village's famine noted again) is shown once with a count
  const events: string[] = [], at = new Map<string, number>(), times: number[] = [];
  // food warnings and famines are summed up per village rather than listed every year
  const short = new Map<string, { years: Set<number>; famines: number }>();
  const village = (name: string) => { let v = short.get(name); if (!v) short.set(name, v = { years: new Set(), famines: 0 }); return v; };
  for (const e of sim.events) {
    if (e.t < g.startTick || !e.important || !REPORT_KINDS.has(e.kind)) continue;
    if (e.kind === 'shortage') { const m = /^(.+?) \(\d+ people\)/.exec(e.text); if (m) { village(m[1]).years.add(Math.floor(e.t / tpy)); continue; } }
    if (e.kind === 'famine') { const m = /^Famine grips (.+?):/.exec(e.text); if (m) { const v = village(m[1]); v.famines++; v.years.add(Math.floor(e.t / tpy)); continue; } }
    const line = `y${Math.floor(e.t / tpy)}: ${e.text}`;
    const k = at.get(line);
    if (k != null) { times[k]++; continue; }
    at.set(line, events.length); events.push(line); times.push(1);
  }
  const all = events.map((l, i) => (times[i] > 1 ? `${l} (x${times[i]})` : l));
  // only villages where it mattered: a famine, or short of food at least half the stretch
  const food = [...short.entries()].filter(([, v]) => v.famines > 0 || v.years.size >= Math.max(1, g.years / 2)).sort((a, b) => b[1].years.size - a[1].years.size || b[1].famines - a[1].famines)
    .map(([name, v]) => `${name}: food short ${v.years.size} of ${g.years} yr${v.famines ? `, ${v.famines} famine${v.famines === 1 ? '' : 's'}` : ''}`);
  const MAX = 150;
  const ev = all.length > MAX ? [...all.slice(0, MAX / 2), `… ${all.length - MAX} more …`, ...all.slice(-MAX / 2)] : all;
  g.history ??= [];
  g.history.push({ round: g.round, fromYear: pend?.fromYear ?? g.startYear, toYear: sim.year, years: g.years, plan: pend?.plan ?? [], civs, events: ev, food,
    manaBefore, manaGained: gained, manaAfter: Math.round(sim.god.mana), manaOpen: pend?.manaOpen });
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
  /** A decree that works against a fertility blessing set for the same stretch. */
  warning: string;
  /** The player's war stance (missing = as they please). */
  stance?: WarStance;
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
    r.warning = godOf(c) === 'player' ? decreeFertilityWarning(sim, c.id) : '';
    r.stance = godOf(c) === 'player' ? g.stance?.[c.id] : undefined;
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
