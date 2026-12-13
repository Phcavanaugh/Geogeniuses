// GeoGod core simulation. Deterministic: same seed + same commands => same history.
// Runs headless (tests, harness, server) or inside a Web Worker for the browser.
import { Rng, makeStreams, StreamName } from '../rng';
import powerCfg from '../config/powers.json';
import { GEN } from '../genetics/genetics';
const POWER_CFG = powerCfg as any;
const GEN_BOOST = { ...GEN, smallMutationChancePerAllele: GEN.smallMutationChancePerAllele * 10, rareMutationChancePerAllele: GEN.rareMutationChancePerAllele * 10 };
import { World, generateWorld, nbrs4, nbrs8, seasonalOffset, isWalkable, agriSuitability } from '../world/world';
import { T, TERRAIN } from '../world/terrain';
import { lineClear, findPath, setGateRule, passable } from '../world/path';
import { BUCKET_BY, applyBlessing, bucketStats, BlessAction, adaptGenome, decreeScore, bucketScore, BUCKETS } from '../genetics/buckets';
import { initGenerations, type GenState } from './generations';
import { computeSelection, fitMul, Selection } from './selection';
import { NT, TI, founderGenome, inheritGenome, expressPhenotype, FounderSpec } from '../genetics/genetics';
import simCfg from '../config/sim.json';
import buildingCfg from '../config/buildings.json';
import techCfg from '../config/techs.json';
import scenarioCfg from '../config/scenarios.json';
export const SCENARIOS: any[] = (scenarioCfg as any).scenarios;
export const DIFFICULTY: Record<string, any> = (scenarioCfg as any).difficulty;
import { NM, MUTS, emptyMutAlleles, expressedMask, inheritMuts, applyMutTraits, mutEffect } from '../genetics/mutations';
import { computeDrinkField, computeLandmass } from '../world/world';
import { animalsTick, animalsDaily, spawnInitialAnimals, findGame, huntAttempt, ANIMALS, Animal } from './animals';
import { diplomacyMonthly, enemiesOf, atWar, combatPower, conquer, getRel, strength, recordWarLoss } from './diplomacy';
import { makeName, makePlaceName } from './names';
import {
  Act, Job, Person, DeadRecord, Building, Settlement, Civ, SimEvent, YearStat, Ledger, CivSetup, TraitStat, NSKILL, LifeEvent, Relation,
} from './types';

export type SimCfg = typeof simCfg;
export const BUILDINGS: Record<string, any> = Object.fromEntries((buildingCfg as any).buildings.map((b: any) => [b.key, b]));
export interface TechDef { key: string; name: string; era: number; cost: number; requires: string[]; effects: Record<string, number>; unlocks: string[]; desc: string }
export const TECHS: TechDef[] = (techCfg as any).techs;
/** Deaths the god causes on purpose: these can kill anyone, even a people's last couple. */
const DIVINE_DEATHS = new Set(['meteor', 'lightning', 'earthquake', 'eruption', 'smite', 'plague']);
export const TECH_BY: Record<string, TechDef> = Object.fromEntries(TECHS.map(t => [t.key, t]));
export const ERAS: string[] = (techCfg as any).eras;
const MIND_BUCKET = BUCKETS.findIndex(b => b.key === 'mind');
const WORK_BUCKET = BUCKETS.findIndex(b => b.key === 'work'), HEART_BUCKET = BUCKETS.findIndex(b => b.key === 'heart'), BRAWN_BUCKET = BUCKETS.findIndex(b => b.key === 'brawn');
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ADD_EFFECTS = new Set(['fireWarmth', 'coldComfort', 'quarry', 'farmDrought']);
export const isHome = (b: Building) => (BUILDINGS[b.type]?.housing || 0) > 0;

// trait indices (hot path)
const DEV_FERTILITY = [1, 1, 0.85, 0.7, 0.6, 0.5, 0.42, 0.38];
/** Road levels: traffic (footsteps over the last ~10 days, decaying) needed to wear a road in, and to keep it. */
const ROAD_BUILD = 45, ROAD_KEEP = 6;
/** Days between updates of each map tile's plants, snow and soil (tiles take turns, so the work is spread out). */
const ENV_STRIDE = 3;
/** Days a village waits before looking again for room for a new field after finding none. */
const FARM_SITE_RETRY_DAYS = 5;
/** Railways (once discovered): traffic to lay track on a road, and below which it is torn up again. */
const RAIL_BUILD = 140, RAIL_KEEP = 50;
/** How much less happy a sterilized adult becomes (they resent the decree). */
const DECREE_UNHAPPY = 0.12;
const tStr = TI.strength, tAgi = TI.agility, tSpd = TI.speed, tEnd = TI.endurance, tDex = TI.dexterity, tCon = TI.constitution,
  tMaxH = TI.maxHealth, tHeal = TI.healingRate, tSize = TI.bodySize, tLong = TI.longevity, tDis = TI.diseaseResistance,
  tInt = TI.intelligence, tLearn = TI.learning, tCre = TI.creativity, tCur = TI.curiosity, tMem = TI.memory, tAdapt = TI.adaptability,
  tPlan = TI.planning, tAggr = TI.aggression, tCour = TI.courage, tCoop = TI.cooperation, tSoc = TI.sociability, tEmp = TI.empathy,
  tLoy = TI.loyalty, tAmb = TI.ambition, tInd = TI.industriousness, tPat = TI.patience, tRisk = TI.riskTolerance, tPar = TI.parentalInstinct,
  tDrive = TI.reproductiveDrive, tSpi = TI.spirituality, tFert = TI.fertility, tHung = TI.hungerRate, tApp = TI.appetite, tMet = TI.metabolism,
  tEff = TI.foodEfficiency, tThirst = TI.thirstRate, tSleep = TI.sleepNeed, tMat = TI.maturation, tHeat = TI.heatTolerance,
  tCold = TI.coldTolerance, tDrought = TI.droughtTolerance, tPoison = TI.poisonResistance, tNight = TI.nightVision;

const CH = 8; // chunk size for resource indexing

export interface SimOptions {
  seed: string; size: number; civs: CivSetup[];
  cfg?: SimCfg; unlimitedPowers?: boolean; disasters?: boolean; scenario?: string; difficulty?: string;
  /** Simple mode: 7 trait buckets and a yearly divine nudge. */
  simple?: boolean;
  /** Generations mode (simple mode only): years per round; 0 or missing = year by year. */
  generations?: number;
  /** Checkpoint mode: no watching; the god sets things at each checkpoint, then 1-20 years are simulated. */
  epochs?: boolean;
}

export class Sim {
  cfg: SimCfg;
  world!: World;
  seed: string;
  rng!: Record<StreamName, Rng>;
  tick = 0;
  nextId = 1;
  people: Person[] = [];
  byId = new Map<number, Person>();
  dead = new Map<number, DeadRecord>();
  buildings: Building[] = [];
  settlements: Settlement[] = [];
  civs: Civ[] = [];
  events: SimEvent[] = [];
  years: YearStat[] = [];
  ledger: Ledger = { foodHarvested: 0, foodEaten: 0, foodSpoiled: 0, foodLost: 0, foodBirth: 0, woodChopped: 0, woodUsed: 0, woodLost: 0 };
  weather = { year: -1, rain: 1, temp: 0 };
  dirty = new Set<number>();
  // per-year counters
  yr = { births: 0, deaths: 0, causes: {} as Record<string, number>, deathAges: [] as number[] };
  yrByCiv: Record<number, { births: number; deaths: number; causes: Record<string, number>; ages: number[]; hungry?: number; days?: number }> = {};
  milestones: Record<string, boolean> = {};
  records = { oldest: 0 };
  // chunk index
  cw = 0; chFood!: Float32Array; chFoodBest!: Int32Array; chWood!: Float32Array; chWoodBest!: Int32Array;
  claim!: Int32Array;   // tile -> tick until which a worker has claimed it (spreads foragers out)
  shoreOf!: Int32Array; // for water tiles: an adjacent walkable tile (where to stand to fish), else -1
  perf = { ticks: 0, ms: 0 };
  traffic!: Uint16Array;  // footsteps per tile (roads emerge where people walk)
  road!: Uint8Array;
  burning: number[] = [];
  terrainDirty = new Set<number>();
  /** Where each civilization starts (chosen together, for fairness). */
  startPlan?: number[];
  god = { mana: 100, unlimited: false, cooldowns: {} as Record<string, number>, regen: 0 as number, piety: 0 as number };
  weatherOverride: { rainYear?: number; rain?: number; coldUntil?: number; cold?: number } = {};
  options: { disasters: boolean; scenario?: string; difficulty?: string; simple?: boolean; generations?: number; epochs?: boolean } = { disasters: true };
  /** Generations mode state (null when playing year by year). */
  gen: GenState | null = null;
  /** Simple mode: the yearly nudges the player has made, and each civ's bucket averages right after the last one. */
  blessings: { year: number; civ: number; bucket: string; action: BlessAction }[] = [];
  bucketSnap: Record<number, number[]> = {};
  /** Natural selection per civ, reset each year from how people died (see selection.ts). */
  selection: Record<number, Selection> = {};
  scenario(): any { return SCENARIOS.find(x => x.key === this.options.scenario) ?? SCENARIOS[0]; }
  /** Combined scenario × difficulty multipliers. */
  // the multipliers are read constantly (every tile, every person); worked out again only when scenario or difficulty change
  private modsMemo: { sc: string | undefined; df: string | undefined; v: ReturnType<Sim['computeMods']> } | null = null;
  get mods() {
    const m = this.modsMemo, sc = this.options.scenario, df = this.options.difficulty;
    if (m && m.sc === sc && m.df === df) return m.v;
    const v = this.computeMods();
    this.modsMemo = { sc, df, v };
    return v;
  }
  private computeMods() {
    const sc = this.scenario().sim ?? {}, df = DIFFICULTY[this.options.difficulty ?? 'normal'] ?? DIFFICULTY.normal;
    return {
      forageMul: (sc.forageMul ?? 1) * (df.forageMul ?? 1), farmYieldMul: (sc.farmYieldMul ?? 1) * (df.farmYieldMul ?? 1),
      illnessMul: (sc.illnessMul ?? 1) * (df.illnessMul ?? 1), starveMul: df.starveMul ?? 1, fishMul: sc.fishMul ?? 1,
      rainMean: sc.rainMean ?? 1, rainSdMul: (sc.rainSdMul ?? 1) * (df.rainSdMul ?? 1), tempSdMul: sc.tempSdMul ?? 1,
      seasonAmp: sc.seasonAmp ?? 1, predatorMul: sc.predatorMul ?? 1,
    };
  }
  private seasonMemo = { day: -1, v: 0 };
  seasonOff() {
    const d = this.dayOfYear, m = this.seasonMemo;
    if (m.day !== d) { m.day = d; m.v = seasonalOffset(d); }
    return m.v * this.mods.seasonAmp;
  }
  stoneCache: Record<number, { day: number; tiles: number[] }> = {};
  effCache = new Map<number, Record<string, number>>();
  relations: Record<string, Relation> = {};
  animals: Animal[] = [];
  /** When true (watch mode), each person records the points they walked through this tick, for smooth honest animation. */
  recordTrails = false;
  /** Goal tiles that A* recently failed to reach, with the tick until which they are treated as unreachable (saved with the game so a reload continues identically). */
  pathFail = new Map<number, number>();
  nextAnimalId = 1;
  animalCaps: Record<number, number> = {};
  /** Health damage by source this year (balancing diagnostics). */
  dmg: Record<string, number> = {};
  hurt(p: Person, amt: number, src: string) { p.health -= amt; this.dmg[src] = (this.dmg[src] || 0) + amt; }

  constructor(seed: string, cfg: SimCfg = simCfg) { this.cfg = cfg; this.seed = seed; }

  static create(opts: SimOptions): Sim {
    const s = new Sim(opts.seed, opts.cfg ?? simCfg);
    s.options.scenario = opts.scenario ?? 'standard'; s.options.difficulty = opts.difficulty ?? 'normal';
    const sc = s.scenario(), df = DIFFICULTY[s.options.difficulty] ?? DIFFICULTY.normal;
    s.world = generateWorld(opts.seed, opts.size, { ...sc.world, tempOffset: (sc.world.tempOffset ?? 0) + (df.tempOffset ?? 0), fertilityMul: sc.sim.fertilityMul });
    if (s.mods.forageMul !== 1) for (let i = 0; i < s.world.food.length; i++) s.world.food[i] *= Math.min(1.6, s.mods.forageMul);
    s.rng = makeStreams(opts.seed);
    s.initIndexes();
    s.god.unlimited = !!opts.unlimitedPowers;
    s.options.disasters = opts.disasters !== false;
    s.options.simple = !!opts.simple;
    const used: number[] = [];
    s.startPlan = s.pickStarts(opts.civs.length);
    opts.civs.forEach((c, i) => s.foundCiv(c, i, used));
    s.rebuildChunks();
    spawnInitialAnimals(s);
    s.rollWeather();
    for (const c of s.civs) s.bucketSnap[c.id] = bucketStats(s.people.filter(p => p.civ === c.id)).map(b => b.mean);
    if (s.options.simple && opts.epochs) initGenerations(s, opts.generations || 10, true);
    else if (s.options.simple && opts.generations) initGenerations(s, opts.generations);
    return s;
  }

  // ---------- helpers ----------
  get day() { return Math.floor(this.tick / this.cfg.ticksPerDay); }
  get year() { return Math.floor(this.day / this.cfg.daysPerYear); }
  get dayOfYear() { return this.day % this.cfg.daysPerYear; }
  ageYears(p: { born: number }) { return (this.tick - p.born) / (this.cfg.ticksPerDay * this.cfg.daysPerYear); }
  tileOf(p: Person) { return Math.floor(p.y) * this.world.w + Math.floor(p.x); }
  tx(i: number) { return i % this.world.w; }
  ty(i: number) { return Math.floor(i / this.world.w); }
  dist(a: number, b: number) { const dx = this.tx(a) - this.tx(b), dy = this.ty(a) - this.ty(b); return Math.sqrt(dx * dx + dy * dy); }
  tr(p: Person, t: number) { return p.p[t] / 100; }
  maturityYears(p: Person) { return this.cfg.aging.maturityBaseYears - (this.tr(p, tMat) - 0.5) * 2 * this.cfg.aging.maturitySpan; }
  isAdult(p: Person) { return this.ageYears(p) >= this.maturityYears(p); }
  isInfant(p: Person) { return this.ageYears(p) < this.cfg.aging.infantYears; }
  canWork(p: Person) { return this.ageYears(p) >= Math.min(this.cfg.aging.workAgeYears, this.maturityYears(p)); }
  effTemp(i: number) { return this.world.temperature[i] + this.seasonOff() + this.tempAnom; }

  dailyNeed(p: Person): number {
    const n = this.cfg.needs;
    let need = n.baseDailyFood * (0.55 + 0.9 * this.tr(p, tMet)) * (0.7 + 0.6 * this.tr(p, tSize)) * (0.85 + 0.3 * this.tr(p, tStr))
      * (0.96 + 0.08 * this.tr(p, tAgi)) * (0.96 + 0.08 * this.tr(p, tSpd)) * (0.97 + 0.06 * this.tr(p, tInt)) * (0.97 + 0.06 * this.tr(p, tMaxH));
    const age = this.ageYears(p), mat = this.maturityYears(p);
    if (age < mat) need *= n.childFoodFraction + (1 - n.childFoodFraction) * (age / mat);
    return need;
  }
  maxReserve(p: Person) { return this.cfg.needs.reserveDays * this.dailyNeed(p); }
  workMul(p: Person) {
    return (0.7 + 0.6 * this.tr(p, tMet)) * (1.06 - 0.12 * this.tr(p, tEff)) * (0.5 + 0.5 * Math.min(1, p.health / 60)) * (p.reserve > 0 ? 1 : 0.6)
      * this.cultureMul(p.civ);
  }
  /**
   * A people's work culture: Work ethic drives how much gets done (and grown), Brawn helps heavy labour, and a
   * people low on Heart loses effort to squabbling. 50 in each = 1. See population.culture in sim.json.
   */
  cultureMul(civ: number): number {
    const k = this.civs[civ]?.culture; if (!k) return 1;
    const cc = (this.cfg as any).culture ?? {};
    return clamp(1 + (cc.work ?? 0.5) * (k.work / 50 - 1), 0.55, 1.4)
      * clamp(1 + (cc.brawn ?? 0.15) * (k.brawn / 50 - 1), 0.8, 1.15)
      * clamp(1 + (cc.heart ?? 0.15) * (k.heart / 50 - 1), 0.8, 1.1);
  }

  logEvent(civ: number, kind: string, text: string, important: boolean, who?: number) {
    this.events.push({ t: this.tick, civ, kind, text, important, who });
    if (this.events.length > 4000) this.events.splice(0, this.events.length - 3000);
  }
  lifeEvent(p: Person, k: string, o?: number) {
    p.life.push({ t: this.tick, k, o });
    if (p.life.length > 24) p.life.splice(1, 1); // keep birth record
  }

  // ---------- setup ----------
  initIndexes() {
    const w = this.world, n = w.w * w.h;
    this.cw = Math.ceil(w.w / CH);
    const nc = this.cw * this.cw;
    this.chFood = new Float32Array(nc); this.chFoodBest = new Int32Array(nc);
    this.chWood = new Float32Array(nc); this.chWoodBest = new Int32Array(nc);
    this.shoreOf = new Int32Array(n).fill(-1);
    this.claim = new Int32Array(n);
    if (!this.traffic || this.traffic.length !== n) { this.traffic = new Uint16Array(n); this.road = new Uint8Array(n); }
    for (let i = 0; i < n; i++) {
      if (!TERRAIN[w.terrain[i]].water || TERRAIN[w.terrain[i]].passable) continue;
      for (const j of nbrs4(w.w, i % w.w, (i / w.w) | 0)) if (isWalkable(w, j)) { this.shoreOf[i] = j; break; }
    }
  }

  standFor(i: number) { return isWalkable(this.world, i) ? i : this.shoreOf[i]; }

  rebuildChunks() {
    const w = this.world, cw = this.cw;
    this.chFood.fill(0); this.chWood.fill(0); this.chFoodBest.fill(-1); this.chWoodBest.fill(-1);
    const bestF = new Float32Array(cw * cw), bestW = new Float32Array(cw * cw);
    for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
      const i = y * w.w + x;
      const c = ((y / CH) | 0) * cw + ((x / CH) | 0);
      if (w.building[i] >= 0) continue;
      const f = w.food[i];
      if (f > 0.3 && this.standFor(i) >= 0) { this.chFood[c] += f; if (f > bestF[c]) { bestF[c] = f; this.chFoodBest[c] = i; } }
      const wd = w.wood[i];
      if (wd > 1) { this.chWood[c] += wd; if (wd > bestW[c]) { bestW[c] = wd; this.chWoodBest[c] = i; } }
    }
  }

  /** How good a place is to start a people: wild food, wood, room to grow, farmland, and a long growing season. */
  startScore(i: number): number {
    const w = this.world, n = w.w * w.h, x = i % w.w, y = (i / w.w) | 0;
    let food = 0, wood = 0, land = 0;
    for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) {
      const j = (y + dy) * w.w + (x + dx);
      if (j < 0 || j >= n) continue;
      // only food the founders can walk to counts (not food across the water)
      const here = isWalkable(w, j) && w.landmass[j] === w.landmass[i];
      if (here) { food += w.food[j]; wood += Math.min(w.wood[j], 20); land++; }
    }
    // prefer long growing seasons: cold sites get much shorter wild-food years
    const warm = Math.max(0.3, Math.min(1, (w.temperature[i] + 2) / 16));
    // water close to where people will live and work: with water at only one edge, people spend their days walking to drink
    let wet = 0;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { const j = (y + dy) * w.w + (x + dx); if (j >= 0 && j < n && w.drinkDist[j] <= 2) wet++; }
    const water = Math.max(0.2, Math.min(1, wet / 140));
    return (food + wood * 0.2 + land * 0.5 + agriSuitability(w, i) * 0.3) * warm * water;
  }

  /**
   * Starting places for every civilization at once, chosen to be fair: the weakest start is made as good as
   * it can be (instead of the first people taking the best spot and the last getting what is left).
   */
  pickStarts(count: number): number[] {
    const w = this.world, n = w.w * w.h, r = this.rng.world;
    const cands: { i: number; s: number }[] = [];
    for (let k = 0; k < 4000; k++) {
      const i = r.int(n);
      if (!isWalkable(w, i) || w.terrain[i] === T.River || w.terrain[i] === T.Mountain || w.terrain[i] === T.Volcanic || w.terrain[i] === T.Beach) continue;
      if (w.drinkDist[i] > 3) continue;
      const x = i % w.w, y = (i / w.w) | 0;
      if (x < 8 || y < 8 || x > w.w - 9 || y > w.h - 9) continue;
      cands.push({ i, s: this.startScore(i) });
    }
    cands.sort((a, b) => b.s - a.s || a.i - b.i);
    if (!cands.length) { let f = 0; while (f < n && !isWalkable(w, f)) f++; return Array(count).fill(f); }
    if (count === 1) return [cands[0].i];
    // the highest bar every people can clear, for a given spacing (binary search over the sorted list)
    const fits = (bar: number, cap: number, spacing: number, fromTop: boolean): number[] | null => {
      const ok = cands.filter(c => c.s >= bar && c.s <= cap);
      const out: number[] = [];
      for (const c of fromTop ? ok : [...ok].reverse()) {
        if (out.some(u => this.dist(u, c.i) < spacing)) continue;
        out.push(c.i);
        if (out.length === count) return out;
      }
      return null;
    };
    const barFor = (spacing: number) => {
      let lo = 0, hi = cands.length - 1, best = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (fits(cands[mid].s, Infinity, spacing, false)) { best = mid; hi = mid - 1; } else lo = mid + 1; }
      return best < 0 ? -1 : cands[best].s;
    };
    // keep peoples far apart if the land allows good starts for all; move them closer if it doesn't
    let pick: { spacing: number; bar: number } | null = null;
    for (const spacing of [w.w / 3.2, w.w / 4, w.w / 5]) {
      const bar = barFor(spacing);
      if (bar < 0) continue;
      if (!pick || bar > pick.bar) pick = { spacing, bar };
      if (bar >= 0.6 * cands[0].s) break;
    }
    if (pick) {
      // nobody gets a start much better than the weakest one: good sites first, but no more than 35% above the bar
      const got = fits(pick.bar, pick.bar * 1.35, pick.spacing, true) ?? fits(pick.bar, Infinity, pick.spacing, false);
      if (got) return got;
    }
    // tiny worlds: just spread them out
    const out: number[] = [];
    for (const c of cands) { if (out.length === count) break; if (!out.some(u => this.dist(u, c.i) < 8)) out.push(c.i); }
    while (out.length < count) out.push(cands[0].i);
    return out;
  }

  foundCiv(setup: CivSetup, civId: number, used: number[]) {
    const start = this.startPlan?.[civId] ?? this.pickStarts(1)[0]; used.push(start);
    const civ: Civ = { id: civId, name: setup.name, color: setup.color, flag: setup.flag, spec: setup.spec, founded: this.tick,
      alive: true, extinctAt: -1, births: 0, deaths: 0, founderStats: [], knowledge: 0, techs: [], research: null, buffs: {}, god: setup.god ?? 'player', temper: setup.temper };
    this.civs.push(civ);
    const st = this.newSettlement(civId, start);
    const ageTicks = this.cfg.ticksPerDay * this.cfg.daysPerYear;
    for (let k = 0; k < setup.founders; k++) {
      const { genome, pheno } = founderGenome(setup.spec, this.rng.genetics);
      const sex = (k % 2) as 0 | 1;
      const age = this.rng.genetics.range(this.cfg.foundingAgeMin, this.cfg.foundingAgeMax);
      const p = this.newPerson(genome, pheno, sex, -Math.round(age * ageTicks), civId, st.id, -1, -1, 0, start);
      p.reserve = this.maxReserve(p) * 0.8;
      this.lifeEvent(p, 'founder');
    }
    civ.founderStats = this.traitStats(this.people.filter(p => p.civ === civId));
    // founders arrive with a year and a half of food (foundingProvisionDays), so the first winters are survivable
    const prov = setup.founders * (this.cfg.foundingProvisionDays ?? 120);
    st.store.food += prov; this.ledger.foodProvisions = (this.ledger.foodProvisions ?? 0) + prov;
    this.logEvent(civId, 'founding', `${setup.name} founded ${st.name} with ${setup.founders} settlers.`, true);
    this.updateOwnership(st);
  }

  newSettlement(civ: number, center: number): Settlement {
    let name = makePlaceName(this.rng.names);
    for (let k = 0; k < 8 && this.settlements.some(x => x.name === name); k++) name = makePlaceName(this.rng.names);
    if (this.settlements.some(x => x.name === name)) name += ' ' + ['II', 'III', 'IV', 'V', 'VI'][Math.min(4, this.settlements.filter(x => x.name.startsWith(name)).length - 1)];
    const st: Settlement = { id: this.settlements.length, civ, name, center, founded: this.tick,
      store: { food: 0, wood: 0, stone: 0 }, buildings: [], members: [], radius: 7 };
    this.settlements.push(st);
    const fire = this.placeBuilding('campfire', center, civ, st.id);
    fire.complete = true;
    return st;
  }

  /** Daily mana: a little from the god's own presence, most from how devout its people are. */
  manaRegen(): number {
    let sum = 0, n = 0;
    for (const p of this.people) { const g = this.civs[p.civ]?.god ?? 'player'; if (g !== 'player' || !this.isAdult(p)) continue; sum += this.tr(p, tSpi); n++; }
    const piety = n ? sum / n : 0; this.god.piety = piety;
    const pc = POWER_CFG as any;
    return n ? pc.manaRegenBase + pc.manaRegenFaith * Math.pow(piety, 1.5) : pc.manaRegenBase;
  }

  maxHealthFor(pheno: Uint8Array) { return this.cfg.health.base * (0.6 + 0.8 * pheno[tMaxH] / 100); }

  /** Simple mode: the god's once-a-year nudge to one bucket of traits for a whole civilization. */
  bless(civ: number, bucket: string, action: BlessAction) {
    const c = this.civs[civ];
    if (!c || !c.alive || !BUCKET_BY[bucket] || action !== 'widen') return false; // gods can only add variety; nature does the choosing
    const pop = this.people.filter(p => p.civ === civ);
    applyBlessing(pop, bucket, action, new Rng(this.seed, `bless:${this.tick}:${civ}`), p => this.maxHealthFor(p.p));
    this.blessings.push({ year: this.year, civ, bucket, action });
    const b = BUCKET_BY[bucket];
    this.logEvent(civ, 'blessing', `The gods ${action === 'widen' ? 'stirred up' : action === 'raise' ? 'strengthened' : 'weakened'} the ${b.name.toLowerCase()} of ${c.name}${action === 'widen' ? ', making them more varied' : ''}.`, true);
    this.bucketSnap[civ] = bucketStats(pop).map(x => x.mean);
    return true;
  }

  newPerson(genome: Float32Array, pheno: Uint8Array, sex: 0 | 1, born: number, civ: number, settlement: number,
    mother: number, father: number, generation: number, tile: number): Person {
    const w = this.world;
    const maxH = this.maxHealthFor(pheno);
    const p: Person = {
      id: this.nextId++, name: makeName(this.rng.names), sex, born, civ, settlement, mother, father, children: [], partner: -1,
      genome, p: pheno, skills: new Float32Array(NSKILL), job: Job.None, home: -1,
      health: maxH, maxHealth: maxH, reserve: 0, hydration: 1, energy: 1, happiness: 0.6, urge: 0, social: 0.5,
      invFood: 0, invWood: 0, x: (tile % w.w) + 0.3 + this.rng.behavior.next() * 0.4, y: ((tile / w.w) | 0) + 0.3 + this.rng.behavior.next() * 0.4,
      act: Act.Idle, actTicks: 0, target: -1, stand: -1, stuck: 0, workSite: -1, sick: 0, expecting: 0, expectingWith: -1, lastBirth: -99999,
      fed: 1, friends: [], life: [], generation, carer: this.tick, path: [], pathFor: -1,
      mut: emptyMutAlleles(), mx: 0, mutBoost: 0,
    };
    this.people.push(p); this.byId.set(p.id, p);
    return p;
  }

  placeBuilding(type: string, tile: number, civ: number, settlement: number): Building {
    const b: Building = { id: this.buildings.length, type, tile, civ, settlement, progress: 0, complete: false, delivered: {}, residents: [] };
    if (type === 'farm') { b.stage = 0; b.growth = 0; }
    this.buildings.push(b);
    this.world.building[tile] = b.id;
    this.settlements[settlement].buildings.push(b.id);
    this.dirty.add(tile);
    return b;
  }

  updateOwnership(st: Settlement) {
    const w = this.world, cx = this.tx(st.center), cy = this.ty(st.center), r = st.radius;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const i = y * w.w + x;
      if (w.owner[i] < 0) { w.owner[i] = st.civ; this.dirty.add(i); }
    }
  }

  // ---------- weather (independent stream per year, never affected by player actions) ----------
  /** Effective weather today: the shared yearly roll plus any divine override on this world. */
  get rain() { return this.weatherOverride.rainYear === this.year && this.weatherOverride.rain != null ? this.weatherOverride.rain : this.weather.rain; }
  get tempAnom() { return this.weather.temp + ((this.weatherOverride.coldUntil ?? 0) > this.tick ? (this.weatherOverride.cold ?? 0) : 0); }
  rollWeather() {
    const y = this.year;
    if (this.weather.year === y) return;
    const r = new Rng(this.seed, 'weather:' + y);
    const mo = this.mods;
    this.weather = { year: y, rain: Math.max(0.2, Math.min(1.8, r.normal(mo.rainMean, this.cfg.weather.rainSd * mo.rainSdMul))), temp: r.normal(0, this.cfg.weather.tempSd * mo.tempSdMul) };
    if (y > 0) this.scenarioEvents(y);
    if (y > 0) {
      // the weather is the same for everyone: noted once
      const first = this.civs.find(c => c.alive)?.id ?? 0;
      if (this.weather.rain < 0.6) this.logEvent(first, 'drought', `A dry year begins (rainfall ${Math.round(this.weather.rain * 100)}% of normal).`, true);
      if (this.weather.temp < -2.5) this.logEvent(first, 'cold', 'A bitterly cold year sets in.', true);
    }
  }

  // ---------- main loop ----------
  step(ticks = 1) {
    const t0 = Date.now();
    for (let k = 0; k < ticks; k++) {
      if (this.tick % this.cfg.ticksPerDay === 0) this.daily();
      if (this.burning.length) this.fireTick();
      animalsTick(this);
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (p.health > 0) this.tickPerson(p);
      }
      this.tick++;
    }
    this.perf.ticks += ticks; this.perf.ms += Date.now() - t0;
  }

  daily() {
    const d = this.day;
    if (this.dayOfYear === 0) { if (d > 0) this.yearEnd(); this.rollWeather(); }
    this.environmentDaily();
    // remove the dead (stable order keeps determinism)
    if (this.people.some(p => p.health <= 0)) this.people = this.people.filter(p => p.health > 0);
    for (const st of this.settlements) st.members.length = 0;
    for (const p of this.people) this.settlements[p.settlement]?.members.push(p.id);
    for (const p of this.people) this.personDaily(p);
    // how many person-days were spent with the body's food store nearly empty (averages of the survivors hide famines)
    for (const p of this.people) {
      const yc = this.civYr(p.civ), hungry = p.reserve < 0.1 * this.maxReserve(p);
      yc.days = (yc.days ?? 0) + 1; if (hungry) yc.hungry = (yc.hungry ?? 0) + 1;
      // the same per village, for the report's hungriest-village line (reset at each checkpoint)
      const vs = this.settlements[p.settlement]; if (vs) { const v = vs.vs ??= { d: 0, h: 0, starve: 0, thirst: 0 }; v.d++; if (hungry) v.h++; if (vs.members.length > (v.peak ?? 0)) v.peak = vs.members.length; }
    }
    if (this.people.some(p => p.health <= 0)) this.people = this.people.filter(p => p.health > 0);
    for (const st of this.settlements) this.settlementDaily(st);
    if (d % 3 === 0) this.rebuildChunks();
    for (const c of this.civs) if (c.alive) this.researchDaily(c);
    animalsDaily(this);
    if (d % 10 === 0) this.roadsUpdate();
    if (d % this.cfg.diplomacy.checkEveryDays === 0 && this.civs.length > 1) diplomacyMonthly(this);
    if (d % 30 === 15) this.foodMonthly();
    // mana is the worship of the god's own people: the more devout they are, the faster it refills
    this.god.regen = this.manaRegen();
    // in generations mode mana is paid out once per generation instead (see generations.ts)
    if (!this.god.unlimited && !this.gen) this.god.mana = Math.min(POWER_CFG.manaMax, this.god.mana + this.god.regen);
    if (this.options.disasters) this.naturalDisasters();
    if (this.terrainDirty.size) this.refreshTerrain();
    this.checkCivs();
  }

  environmentDaily() {
    const w = this.world, n = w.w * w.h, so = this.seasonOff() + this.tempAnom, rain = this.rain, fm = this.mods.forageMul;
    const fc = this.cfg.food;
    // each tile is updated every ENV_STRIDE days with ENV_STRIDE days' worth of change (a third of the work, the same result)
    const K = ENV_STRIDE, winterKeep = Math.pow(1 - fc.winterTileDecayPerDay, K);
    const winterFloor = (fc as any).winterFloor ?? 0, floorK = 1 - Math.pow(1 - ((fc as any).winterFloorRegrow ?? 0.05), K);
    // (locals for the arrays and constants: the same arithmetic in the same order, without repeated lookups)
    const terrain = w.terrain, temperature = w.temperature, building = w.building, food = w.food, wood = w.wood, snow = w.snow, fertility = w.fertility;
    const fishMul = this.mods.fishMul, woodK = K * this.cfg.wood.regrowPerDay, fertK = K * this.cfg.farm.fertilityRecoverPerDay, dirty = this.dirty;
    for (let i = this.day % K; i < n; i += K) {
      const def = TERRAIN[terrain[i]];
      const temp = temperature[i] + so;
      const free = building[i] < 0;
      if (def.forageMax > 0 && free) {
        // winter never leaves the land bare: game, roots and fish under the ice keep coming back up to winterFloor of
        // the summer maximum, at winterFloorRegrow of the gap a day (see food in sim.json)
        const floor = def.forageMax * (def.water ? fishMul : fm) * winterFloor;
        if (temp < -6 && !def.water) {
          if (food[i] > floor) food[i] = Math.max(floor, food[i] * winterKeep);
          else food[i] += floorK * (floor - food[i]);
        } else {
          // winter still offers a little (roots, game, fish under ice); warmth and rain drive real growth
          const warmth = def.water ? Math.max(0.35, Math.min(1, (temp + 2) / 12)) : Math.max(0.12, Math.min(1, (temp - 3) / 10));
          const g = def.forageRegrow * (def.water ? 1 : rain) * warmth * (temp > 38 ? 0.5 : 1);
          const q = 1 - Math.min(1, g); // K days of regrowth: 1 - q^K (K = 3)
          food[i] += (1 - q * q * q) * (def.forageMax * (def.water ? fishMul : fm) - food[i]);
          if (food[i] < floor) food[i] += floorK * (floor - food[i]);
        }
      }
      const woodMax = def.woodMax;
      if (woodMax > 0 && wood[i] < woodMax && free && temp > 3) {
        const before = wood[i] > woodMax * 0.5;
        wood[i] = Math.min(woodMax, wood[i] + woodK * woodMax * 20 * (0.05 + wood[i] / woodMax));
        if (before !== wood[i] > woodMax * 0.5) dirty.add(i);
      }
      if (!def.water) {
        const sn = snow[i], snowy = sn > 50;
        if (temp < -1) snow[i] = Math.min(100, sn + 8 * K); else if (sn > 0) snow[i] = Math.max(0, sn - 10 * K);
        if (snowy !== snow[i] > 50) dirty.add(i);
        if (fertility[i] < def.fertility && free) fertility[i] += fertK;
      }
    }
    // farm growth
    for (const b of this.buildings) {
      if (b.type !== 'farm' || !b.complete) continue;
      const temp = w.temperature[b.tile] + so;
      if (b.stage === 1) {
        if (temp >= 6) b.growth! += Math.min(1.2, 0.4 + (this.eff(b.civ).farmDrought ? Math.max(1, rain) : rain) * 0.6) * Math.min(1, (temp - 4) / 10);
        else if (temp < -2) { b.stage = 0; b.growth = 0; this.dirty.add(b.tile); }
        if (b.growth! >= this.cfg.farm.growDays) { b.stage = 2; this.dirty.add(b.tile); }
      } else if (b.stage === 2 && temp < -3) { b.stage = 0; b.growth = 0; this.dirty.add(b.tile); }
      if (b.stage === 0 && w.fertility[b.tile] < 100) w.fertility[b.tile] += this.cfg.farm.fertilityRecoverPerDay * 2;
    }
    // stores spoil
    for (const st of this.settlements) {
      const granary = st.buildings.some(id => this.buildings[id].type === 'granary' && this.buildings[id].complete);
      // stores beyond about half a year's food rot, get eaten by pests or go to waste faster. A new people's founding
      // provisions are dried and packed for the journey: for its first foundingKeepYears they rot at half the usual
      // rate and only start rotting faster beyond a year and a half's worth.
      const days = st.store.food / Math.max(1, st.members.length);
      const civ = this.civs[st.civ];
      const fresh = civ && this.tick - civ.founded < ((this.cfg as any).foundingKeepYears ?? 2) * this.cfg.daysPerYear * this.cfg.ticksPerDay;
      const over = Math.max(0, days - (fresh ? (this.cfg.foundingProvisionDays ?? 180) : 180));
      const sp = Math.min(st.store.food, st.store.food * fc.spoilPerDay * (fresh ? 0.5 : 1) * this.sEff(st.id).spoil * (granary ? BUILDINGS.granary.spoil : 1) * (1 + over / 90));
      st.store.food -= sp; this.ledger.foodSpoiled += sp;
    }
  }

  // ---------- per-person daily: aging, illness, exposure, mortality, reproduction ----------
  personDaily(p: Person) {
    const c = this.cfg, r = this.rng.behavior, age = this.ageYears(p);
    if (p.health <= 0) return;
    const st = this.settlements[p.settlement];
    // nourishment rolling average
    const frac = p.reserve / Math.max(0.01, this.maxReserve(p));
    p.fed = p.fed * 0.9 + Math.min(1, frac * 1.6) * 0.1;
    // births
    if (p.expecting && this.tick >= p.expecting) this.giveBirth(p);
    // exposure
    const tile = this.tileOf(p);
    const temp = this.effTemp(tile);
    let shelter = 0;
    if (p.home >= 0 && this.buildings[p.home]?.complete) shelter += c.exposure.hutShelter;
    if (p.home >= 0 && this.buildings[p.home]?.complete) shelter += (BUILDINGS[this.buildings[p.home].type].shelter || c.exposure.hutShelter) - c.exposure.hutShelter;
    if (this.dist(tile, st.center) < 4) shelter += c.exposure.fireWarmth + this.eff(p.civ).fireWarmth;
    shelter += this.eff(p.civ).coldComfort * 0.5;
    const adapt = (this.tr(p, tAdapt) - 0.5) * 4;
    const lo = c.exposure.comfortLow - this.eff(p.civ).coldComfort * 0.5 + (0.5 - this.tr(p, tMet)) * 8 - (this.tr(p, tCold) - 0.5) * 30 + (this.tr(p, tHeat) - 0.5) * 4 - (this.tr(p, tSize) - 0.5) * 6 - adapt - shelter;
    const hi = c.exposure.comfortHigh + (this.tr(p, tHeat) - 0.5) * 30 - (this.tr(p, tCold) - 0.5) * 4 - (this.tr(p, tSize) - 0.5) * 6 + adapt + shelter * 0.3;
    const off = temp < lo ? lo - temp : temp > hi ? temp - hi : 0;
    if (off > 0) {
      const vuln = (age < 5 || age > this.lifespan(p) - 5 ? 1.5 : 1) * (1.3 - 0.6 * this.tr(p, tCon));
      this.hurt(p, off * c.exposure.healthPerDegreeDay * vuln, temp < lo ? 'cold' : 'heat');
      if (p.health <= 0) return this.die(p, temp < lo ? 'cold' : 'heat');
      p.happiness -= 0.01;
    }
    // a god-sent plague: much harsher than ordinary illness and it stops healing; good health and medicine soften it
    // but never make a people immune
    if ((p.plague ?? 0) > 0) {
      p.plague!--;
      const pc = (c as any).plague ?? {};
      const med = Math.max(pc.medicineFloor ?? 0.5, Math.sqrt(this.pEff(p, 'illness')));
      this.hurt(p, c.disease.healthPerDay * (pc.damageMul ?? 6) * (1.3 - 0.6 * this.tr(p, tCon)) * med * (age < 5 ? 1.4 : 1), 'plague');
      if (p.plague! > 0 && p.home >= 0) for (const oid of this.buildings[p.home].residents) {
        const o = this.byId.get(oid);
        if (o && o !== p && !(o.plague ?? 0) && r.chance((pc.contagion ?? 0.03) * (1.6 - 1.2 * this.tr(o, tDis)))) { o.plague = Math.round(r.range(15, 30)); }
      }
      if (p.health <= 0) return this.die(p, 'plague');
    }
    // illness
    const dis = c.disease;
    const care = this.childCare(p);
    if (p.sick > 0) {
      p.sick--;
      this.hurt(p, dis.healthPerDay * (1.3 - 0.6 * this.tr(p, tCon)) * (age < 5 ? 1.4 : 1), 'illness');
      if (p.sick > 0 && p.home >= 0) for (const oid of this.buildings[p.home].residents) {
        const o = this.byId.get(oid);
        if (o && o !== p && o.sick === 0 && r.chance(dis.contagion * (1.6 - 1.2 * this.tr(o, tDis)))) { o.sick = Math.round(r.range(dis.durationMin, dis.durationMax)); }
      }
      if (p.health <= 0) return this.die(p, 'illness');
    } else {
      const crowd = Math.max(1, st.members.length / dis.crowdRef);
      const pr = this.mods.illnessMul * dis.dailyBase * crowd * (1.5 - p.fed) * (1.6 - 1.2 * this.tr(p, tDis)) * care * this.pEff(p, 'illness');
      if (r.chance(pr)) { p.sick = Math.round(r.range(dis.durationMin, dis.durationMax) * (1.3 - 0.6 * this.tr(p, tHeal))); this.lifeEvent(p, 'sick'); }
    }
    // healing
    if (p.reserve > 0 && p.hydration > 0.2 && p.health < p.maxHealth && !(p.plague ?? 0)) {
      p.health = Math.min(p.maxHealth, p.health + c.health.healPerDay * (0.3 + 1.4 * this.tr(p, tHeal)) * p.fed * (p.sick ? 0.4 : 1) * (1 + mutEffect(p.mx, 'heal')));
      if (p.sick > 1 && mutEffect(p.mx, 'heal')) p.sick--;
    }
    // accidents (only while away doing risky things)
    if (p.act === Act.Forage || p.act === Act.Chop || p.act === Act.Quarry || p.act === Act.Explore || p.act === Act.Build || p.act === Act.Raid) {
      const night = this.dayOfYear > 270 || this.dayOfYear < 30; // long winter nights
      const terrainRisk = this.world.terrain[tile] === T.Mountain || this.world.terrain[tile] === T.Volcanic ? 3 : this.world.terrain[tile] === T.Swamp ? 1.6 : 1;
      const pr = c.accidents.dailyBase * (0.4 + this.tr(p, tRisk) + this.tr(p, tCur) * 0.6 + this.tr(p, tCour) * 0.3) * (1.6 - this.tr(p, tAgi))
        * (night ? 1.6 - this.tr(p, tNight) : 1) * terrainRisk * (1.4 - p.energy * 0.6) * (p.act === Act.Explore ? 4 : 1);
      if (r.chance(pr)) {
        this.hurt(p, r.range(c.accidents.injuryMin, c.accidents.injuryMax), 'accident');
        this.lifeEvent(p, 'injured');
        if (p.health <= 0) return this.die(p, 'accident');
      }
    }
    // poison from foraging in risky biomes
    if (p.act === Act.Forage && p.target >= 0) {
      const pz = TERRAIN[this.world.terrain[p.target]].poison * (1.4 - 1.2 * this.tr(p, tPoison)) * this.eff(p.civ).poison;
      if (pz > 0 && r.chance(pz)) { this.hurt(p, 15, 'poison'); this.lifeEvent(p, 'poisoned'); if (p.health <= 0) return this.die(p, 'poison'); }
    }
    // quarrels: aggression, ambition, scarcity; patience and empathy calm things
    if (this.isAdult(p) && st.members.length > 3 && !((this.civs[p.civ].buffs.calm ?? 0) > this.tick) && r.next() > this.sEff(st.id).calm) {
      const scarcity = st.store.food < st.members.length ? 1.8 : 1;
      const pr = c.conflict.dailyChanceAggressive * Math.pow(this.tr(p, tAggr) * 2, 2) * scarcity
        * (1.3 - 0.6 * this.tr(p, tPat)) * (1.2 - 0.4 * this.tr(p, tEmp)) * (0.8 + 0.4 * this.tr(p, tAmb))
        // a people low on Heart fights far more (and a high-Heart people hardly at all)
        * clamp(Math.pow(50 / Math.max(5, this.civs[p.civ].culture?.heart ?? 50), 2), 0.4, 6);
      if (r.chance(pr)) {
        const oid = st.members[r.int(st.members.length)];
        const o = this.byId.get(oid);
        if (o && o !== p && this.isAdult(o)) {
          const myPow = this.tr(p, tStr) + this.tr(p, tSize) * 0.5 + this.tr(p, tAgi) * 0.5 + r.next();
          const thPow = this.tr(o, tStr) + this.tr(o, tSize) * 0.5 + this.tr(o, tAgi) * 0.5 + r.next();
          const loser = myPow >= thPow ? o : p;
          this.hurt(loser, c.conflict.injury * r.range(0.5, 1.5), 'quarrel');
          p.happiness -= 0.05; o.happiness -= 0.08;
          this.lifeEvent(p, 'quarrel', o.id); this.lifeEvent(o, 'quarrel', p.id);
          if (loser.health <= 0) { this.die(loser, 'quarrel'); if (loser === p) return; }
        }
      }
    }
    // aging mortality (Gompertz)
    const L = this.lifespan(p);
    const ann = c.aging.hazardAtLifespan * Math.exp(c.aging.gompertzB * (age - L));
    const childRisk = age < 5 ? 0.012 * care * (1.4 - 0.8 * p.fed) * this.pEff(p, 'childRisk') / fitMul(p, this.selection[p.civ], this.cfg.selection?.strength ?? 0) : 0;
    if (r.chance((ann + childRisk) / c.daysPerYear)) return this.die(p, age < 5 ? 'childhood illness' : 'old age');
    const sun = mutEffect(p.mx, 'sunFood');
    if (sun && this.effTemp(tile) > 12) p.reserve = Math.min(this.maxReserve(p), p.reserve + this.dailyNeed(p) * sun);
    // urge grows with drive, dampened by hunger
    if (this.isAdult(p)) {
      const rc = c.reproduction;
      p.urge = Math.min(1, p.urge + (rc.urgeBasePerDay + rc.urgeDrivePerDay * this.tr(p, tDrive)) * (0.3 + 0.7 * p.fed));
      // affairs: restless, disloyal people with a partner sometimes stray
      if (p.partner >= 0 && p.urge > rc.urgeThreshold && st.members.length > 3) {
        const partner = this.byId.get(p.partner);
        const unhappy = 1.5 - p.happiness;
        const away = partner && partner.settlement !== p.settlement ? 2 : 1;
        const pr = rc.affairPerDay * (0.3 + 1.4 * this.tr(p, tDrive)) * Math.pow(1.6 - 1.2 * this.tr(p, tLoy), 2)
          * (1.2 - 0.5 * this.tr(p, tSpi)) * unhappy * away;
        if (r.chance(pr)) this.haveAffair(p, st);
      }
    }
    // skills fade without memory
    for (let s = 0; s < NSKILL; s++) p.skills[s] = Math.max(0, p.skills[s] - c.skills.decayPerDay * (1.4 - this.tr(p, tMem)));
    // happiness drifts toward conditions
    const target = 0.25 + 0.25 * p.fed + (p.home >= 0 ? 0.12 : 0) + (p.partner >= 0 ? 0.08 : 0) + 0.15 * p.social
      + (p.sick ? -0.15 : 0) + 0.1 * (p.health / p.maxHealth) + 0.05 * this.tr(p, tSpi) + this.sEff(p.settlement).happy
      - (this.isAdult(p) && this.barred(p) ? DECREE_UNHAPPY : 0);
    p.happiness += (Math.max(0, Math.min(1, target)) - p.happiness) * 0.05;
    p.social = Math.max(0, p.social - 0.02 * (0.5 + this.tr(p, tSoc)));
    if (age > this.records.oldest) this.records.oldest = age;
  }

  lifespan(p: Person) {
    return mutEffect(p.mx, 'lifespan') + this.cfg.aging.lifespanBase + this.cfg.aging.lifespanLongevitySpan * this.tr(p, tLong) - (this.tr(p, tMat) - 0.5) * 6
      + (this.tr(p, tCon) - 0.5) * 4;
  }

  /** Multiplier on child risk: >1 if neglected, <1 with attentive parents. 1 for adults. */
  childCare(p: Person): number {
    if (this.isAdult(p)) return 1;
    let best = 0;
    for (const id of [p.mother, p.father]) { const q = this.byId.get(id); if (q && q.health > 0) best = Math.max(best, this.tr(q, tPar)); }
    return best === 0 ? 1.8 : 1.5 - 0.9 * best;
  }

  die(p: Person, cause: string) {
    if ((p as any)._dead) return;
    // the last couple who can have children survives anything but old age and the god's own hand
    if (!DIVINE_DEATHS.has(cause) && cause !== 'old age' && this.lastOfPair(p)) { p.health = Math.max(p.health, 0.3 * p.maxHealth); return; }
    if (p.health > 0) p.health = 0;
    (p as any)._dead = true;
    p.health = Math.min(p.health, 0);
    const st = this.settlements[p.settlement];
    this.ledger.foodLost += p.invFood; this.ledger.woodLost += p.invWood; p.invFood = 0; p.invWood = 0; p.invStone = 0;
    if (p.home >= 0) { const b = this.buildings[p.home]; b.residents = b.residents.filter(x => x !== p.id); }
    const partner = this.byId.get(p.partner);
    if (partner) { partner.partner = -1; this.lifeEvent(partner, 'widowed', p.id); }
    this.lifeEvent(p, 'died:' + cause);
    this.byId.delete(p.id);
    const age = this.ageYears(p);
    this.dead.set(p.id, { id: p.id, name: p.name, sex: p.sex, born: p.born, died: this.tick, cause, civ: p.civ, mother: p.mother, father: p.father,
      children: p.children, p: p.p, generation: p.generation, life: p.life, genome: p.genome, mut: p.mut, mx: p.mx });
    this.yr.deaths++; this.yr.causes[cause] = (this.yr.causes[cause] || 0) + 1; this.yr.deathAges.push(age);
    const yc = this.civYr(p.civ); yc.deaths++; yc.causes[cause] = (yc.causes[cause] || 0) + 1; yc.ages.push(age);
    if (st && (cause === 'starvation' || cause === 'thirst')) { const v = st.vs ??= { d: 0, h: 0, starve: 0, thirst: 0 }; if (cause === 'starvation') v.starve++; else v.thirst++; }
    this.civs[p.civ].deaths++;
    if (age >= this.records.oldest - 0.01 && age > 70) this.logEvent(p.civ, 'oldest', `${p.name}, the oldest person alive, died aged ${Math.floor(age)}.`, true, p.id);
    void st;
  }
  civYr(c: number) { return this.yrByCiv[c] ??= { births: 0, deaths: 0, causes: {}, ages: [] }; }

  // ---------- reproduction ----------
  ancestors(id: number, depth: number, out: Set<number>) {
    if (depth === 0 || id < 0) return;
    const q = this.byId.get(id) ?? this.dead.get(id);
    if (!q) return;
    for (const par of [q.mother, q.father]) if (par >= 0) { out.add(par); this.ancestors(par, depth - 1, out); }
  }
  /** How attractive o is as a partner for p, before personal chemistry. Large age gaps and mismatched fertility count against. */
  matchScore(p: Person, o: Person, smallVillage: boolean): number {
    const rc = this.cfg.reproduction;
    // no kinship rules: anyone single of the other sex is a possible partner (kept simple on purpose)
    let pen = 0;
    const man = p.sex === 1 ? p : o, woman = p.sex === 1 ? o : p;
    const gap = Math.abs(this.ageYears(man) - this.ageYears(woman) - rc.preferredAgeGap);
    pen += Math.max(0, gap - rc.ageGapFreeYears) * rc.ageGapPenaltyPerYear;
    // people who can still have children prefer partners who can too
    const pFert = this.ageYears(p) <= this.fertileYears(p), oFert = this.ageYears(o) <= this.fertileYears(o);
    if (pFert && !oFert) pen += rc.infertilePartnerPenalty;
    return o.urge + this.tr(o, tSoc) * 0.3 + (p.friends.includes(o.id) ? 0.5 : 0) - pen;
  }

  /** p strays with someone else in the settlement. Children are the lover's; the partner may find out. */
  haveAffair(p: Person, st: Settlement) {
    const r = this.rng.behavior, rc = this.cfg.reproduction;
    const small = false;
    let best: Person | null = null, bs = -Infinity;
    for (let k = 0; k < 8 && st.members.length; k++) {
      const o = this.byId.get(st.members[r.int(st.members.length)]);
      if (!o || o === p || o.sex === p.sex || o.id === p.partner || o.health <= 0 || !this.isAdult(o)) continue;
      const s = this.matchScore(p, o, small) + (1 - this.tr(o, tLoy)) * 0.4 + r.next() * 0.3;
      if (s > bs) { bs = s; best = o; }
    }
    if (!best || bs === -Infinity) return;
    // the lover has to be willing: more likely if unattached, restless or not very loyal
    const willing = (best.partner < 0 ? 0.5 : 0.15) + 0.4 * best.urge + 0.3 * (1 - this.tr(best, tLoy));
    if (!r.chance(Math.min(0.9, willing))) return;
    this.lifeEvent(p, 'affair', best.id); this.lifeEvent(best, 'affair', p.id);
    this.tryConceive(p, best);
    p.urge = 0; best.urge = Math.max(0, best.urge - 0.5);
    // betrayed partners may find out
    for (const [cheat, other] of [[p, best], [best, p]] as [Person, Person][]) {
      const wronged = this.byId.get(cheat.partner);
      if (!wronged || wronged === other) continue;
      if (!r.chance(rc.affairDiscoverChance * (0.6 + 0.8 * this.tr(wronged, TI.intelligence)))) continue;
      this.lifeEvent(wronged, 'betrayed', cheat.id);
      wronged.happiness = Math.max(0, wronged.happiness - 0.3);
      const forgive = 0.2 + 0.4 * this.tr(wronged, tEmp) + 0.2 * this.tr(wronged, tPat) + 0.2 * this.tr(wronged, tLoy);
      if (r.chance(forgive)) continue;
      this.separate(cheat, wronged);
      this.logEvent(cheat.civ, 'affair', `${wronged.name} left ${cheat.name} after discovering an affair with ${other.name}.`, false, wronged.id);
    }
  }

  /**
   * A decree comes into force: everyone it bars is left by their partner, and the partner (if not barred) goes looking
   * for a new, unbarred partner straight away. Returns how many couples split.
   */
  decreeSplits(civ: number): number {
    let n = 0;
    const soon = this.tick + this.cfg.daysPerYear * this.cfg.ticksPerDay; // keeps trying for up to a year
    for (const p of this.people) {
      if (p.civ !== civ || p.partner < 0 || !this.barred(p)) continue;
      const o = this.byId.get(p.partner);
      if (!o) { p.partner = -1; continue; }
      this.separate(p, o); n++;
      this.lifeEvent(p, 'decree_split', o.id); this.lifeEvent(o, 'decree_split', p.id);
      if (!this.barred(o)) o.reboundUntil = soon;
    }
    return n;
  }

  /** End a partnership. The one who caused it moves out if there is a free home. */
  separate(leaver: Person, other: Person) {
    leaver.partner = -1; other.partner = -1;
    this.lifeEvent(leaver, 'separated', other.id); this.lifeEvent(other, 'separated', leaver.id);
    leaver.happiness = Math.max(0, leaver.happiness - 0.15);
    if (leaver.home >= 0 && leaver.home === other.home) {
      const st = this.settlements[leaver.settlement];
      const free = st.buildings.map(id => this.buildings[id]).find(b => b.complete && isHome(b) && b.residents.length === 0);
      if (free) this.moveHome(leaver, free.id);
    }
  }

  fertileYears(p: Person) {
    const rc = this.cfg.reproduction;
    return p.sex === 0 ? rc.femaleFertileEndBase + rc.femaleFertileEndSpan * this.tr(p, tFert) : rc.maleFertileEnd;
  }

  /**
   * Hunger and thirst can't wipe a people out. Once someone is weak (below 20% health), they stop losing
   * health to hunger or thirst if they are one half of their people's last couple who can have children.
   */
  lastHope(p: Person): boolean {
    if (p.health > 0.2 * p.maxHealth) return false;
    return this.lastOfPair(p);
  }

  /**
   * True if p is the last person of their sex in their civilization who can still have children (now or when
   * grown) and someone of the other sex can too. Such a person survives anything but old age and the god's
   * own destruction, so at worst a couple who can start again is always left.
   */
  lastOfPair(p: Person): boolean {
    if (this.ageYears(p) > this.fertileYears(p)) return false;
    let other = false;
    for (const o of this.people) {
      if (o === p || o.civ !== p.civ || o.health <= 0 || (o as any)._dead || this.ageYears(o) > this.fertileYears(o)) continue;
      if (o.sex === p.sex) return false;
      other = true;
    }
    return other;
  }

  /** True if civilization `civ` has at most n living people (stops counting early). */
  /** Head counts per people, recounted at most once a tick. */
  civCounts(): number[] {
    const self = this as any;
    if (self._cntTick === this.tick && self._cnt) return self._cnt;
    const c = new Array(this.civs.length).fill(0);
    for (const o of this.people) c[o.civ]++;
    self._cntTick = this.tick; self._cnt = c;
    return c;
  }
  /**
   * The world's population limit (for speed) is shared fairly: once the world is full, only peoples above an even
   * share of it stop having children, so one huge people can't stop everyone else's births.
   */
  worldFull(civ: number): boolean {
    const cap = this.cfg.population.hardCapPerWorld;
    if (this.people.length < cap) return false;
    if (this.people.length >= cap * 1.25) return true; // hard stop well past the limit, for speed
    const alive = this.civs.filter(c => c.alive).length || 1;
    return this.civCounts()[civ] >= cap / alive;
  }
  civPopAtMost(civ: number, n: number): boolean {
    let k = 0;
    for (const o of this.people) if (o.civ === civ && ++k > n) return false;
    return true;
  }

  /** True if a sterilization decree is in force for this person's people and they fall below its line. */
  barred(p: Person): boolean {
    const g = this.gen;
    if (!g || g.planning || !g.decrees) return false;
    const d = g.decrees[p.civ];
    return !!d && decreeScore(p.p, d.target) < d.threshold;
  }

  tryConceive(a: Person, b: Person) {
    const rc = this.cfg.reproduction, r = this.rng.genetics;
    const f = a.sex === 0 ? a : b, m = a.sex === 0 ? b : a;
    if (f.sex !== 0 || m.sex !== 1 || f.expecting) return;
    const fa = this.ageYears(f), ma = this.ageYears(m);
    if (fa > this.fertileYears(f) || ma > this.fertileYears(m)) return;
    // natural selection: fitter mothers can have children closer together (more children in a lifetime)
    const sel = this.selection[f.civ], ss = this.cfg.selection?.strength ?? 0;
    const spacing = (rc.minSpacingDays + rc.spacingFertilityDays * (1 - this.tr(f, tFert))) / fitMul(f, sel, ss);
    if (this.tick - f.lastBirth < spacing * this.cfg.ticksPerDay) return;
    const fert = (0.15 + 0.85 * Math.pow(this.tr(f, tFert), 1.2)) * (0.5 + 0.5 * this.tr(m, tFert));
    const ageF = Math.max(0, 1 - Math.pow(Math.max(0, fa - 18) / (this.fertileYears(f) - 18), 3));
    const health = Math.min(f.health / f.maxHealth, 1) * (f.sick ? 0.4 : 1);
    // the last few survivors of a people can still start families when hungry
    const nourish = Math.max(this.civPopAtMost(f.civ, 6) ? 0.6 : 0, Math.pow(Math.min(1, f.fed / 0.8), 2));
    const housing = f.home >= 0 ? 1 : 0.6;
    let deps = 0;
    for (const cid of f.children) { const ch = this.byId.get(cid); if (ch && this.isInfant(ch)) deps++; }
    const depF = Math.max(0.2, 1 - rc.dependentPenalty * deps * (1.2 - 0.6 * this.tr(f, tDrive)));
    const blessed = (this.civs[f.civ].buffs.fertility ?? 0) > this.tick ? 1.6 : 1;
    // lean times ahead: when a village is eating through its stores, fewer babies are conceived
    const outlook = this.settlements[f.settlement]?.outlook ?? 1;
    const full = this.worldFull(f.civ) ? 0 : 1; // performance cap per world, shared fairly
    // demographic transition: families get smaller as a civilization develops
    const devF = DEV_FERTILITY[Math.min(DEV_FERTILITY.length - 1, this.era(this.civs[f.civ]))];
    const fit = fitMul(f, sel, ss) * fitMul(m, sel, ss);
    const pr = rc.conceptionBase * fert * ageF * health * nourish * housing * depF * blessed * full * devF * fit * outlook;
    if (r.chance(pr)) {
      // a sterilization decree: anyone below the line cannot have children until the next checkpoint
      const bf = this.barred(f), bm = !bf && this.barred(m);
      if (bf || bm) {
        const st = this.gen!.decreeStats![bf ? f.civ : m.civ]; if (st) st.blocked++;
        // count it once: treat the time a pregnancy would have taken as spent, so a barred couple isn't counted every day
        f.lastBirth = this.tick + rc.gestationDays * this.cfg.ticksPerDay;
        return;
      }
      f.expecting = this.tick + rc.gestationDays * this.cfg.ticksPerDay;
      f.expectingWith = m.id;
      this.lifeEvent(f, 'expecting', m.id); this.lifeEvent(m, 'expecting', f.id);
    }
  }

  giveBirth(mother: Person) {
    const father = this.byId.get(mother.expectingWith) ?? this.dead.get(mother.expectingWith) as any;
    mother.expecting = 0;
    if (!father) return;
    const r = this.rng.genetics;
    const pg: Float32Array | undefined = father.genome;
    void 0; // dead records keep their genome for ~a year
    if (!pg) return;
    const twins = mutEffect(mother.mx, 'twins') > 0 && r.chance(mutEffect(mother.mx, 'twins')) ? 2 : 1;
    for (let k = 0; k < twins; k++) this.bear(mother, father, pg, r, k === 1);
  }

  bear(mother: Person, father: any, pg: Float32Array, r: Rng, twin: boolean) {
    const boost = (mother.mutBoost > this.tick || (father.mutBoost ?? 0) > this.tick) ? 10 : 1;
    const g0 = boost > 1 ? { ...GEN_BOOST } : undefined;
    const genome = inheritGenome(mother.genome, pg, mother.p, father.p, r, g0 as any);
    const sel = this.selection[mother.civ];
    if (sel) adaptGenome(genome, sel.w, this.cfg.selection?.adaptStep ?? 0);
    const pheno = expressPhenotype(genome, r);
    const mut = inheritMuts(mother.mut, father.mut ?? emptyMutAlleles(), r, boost);
    const mx = expressedMask(mut);
    applyMutTraits(pheno, mx);
    const child = this.newPerson(genome, pheno, r.chance(0.5) ? 0 : 1, this.tick, mother.civ, mother.settlement, mother.id, father.id,
      Math.max(mother.generation, father.generation) + 1, this.tileOf(mother));
    child.mut = mut; child.mx = mx;
    if (twin) this.lifeEvent(child, 'twin');
    for (let m = 0; m < NM; m++) if (mx & (1 << m)) {
      const k = `mut${child.civ}_${m}`;
      if (!this.milestones[k]) { this.milestones[k] = true; this.logEvent(child.civ, 'raremutation', `${child.name} is born with a rare trait never before seen among ${this.civs[child.civ].name}: ${MUTS[m].name}.`, true, child.id); }
    }
    child.reserve = this.maxReserve(child) * 0.5;
    child.home = mother.home;
    if (child.home >= 0) this.buildings[child.home].residents.push(child.id);
    mother.children.push(child.id); father.children.push(child.id);
    mother.lastBirth = this.tick;
    mother.reserve = Math.max(0, mother.reserve - this.cfg.reproduction.birthFoodCost);
    this.lifeEvent(child, 'born'); this.lifeEvent(mother, 'child', child.id); if (father.life) this.lifeEvent(father, 'child', child.id);
    this.yr.births++; this.civYr(child.civ).births++; this.civs[child.civ].births++;
    if (!this.milestones['birth' + child.civ]) { this.milestones['birth' + child.civ] = true; this.logEvent(child.civ, 'firstbirth', `The first child of ${this.civs[child.civ].name}, ${child.name}, is born.`, true, child.id); }
    // notable outlier
    if (!mx) for (let t = 0; t < NT; t++) {
      const mid = (mother.p[t] + father.p[t]) / 2;
      if (Math.abs(pheno[t] - mid) > 25) { this.logEvent(child.civ, 'mutation', `${child.name} is born with remarkable ${traitName(t)} (${pheno[t]}), far from both parents.`, true, child.id); break; }
    }
  }

  // ---------- settlement planning ----------
  settlementDaily(st: Settlement) {
    const c = this.cfg.settlement, d = this.day;
    if (st.members.length === 0) { if (!st.abandoned) { st.abandoned = this.tick; this.abandonLand(st); } return; }
    if (st.abandoned) { st.abandoned = undefined; this.updateOwnership(st); }
    const members = st.members.map(id => this.byId.get(id)!).filter(Boolean);
    // homes
    this.assignHomes(st, members);
    st.radius = Math.min(c.maxRadius + 6, 6 + Math.floor(Math.sqrt(members.length)));
    if ((d + st.id) % c.planEveryDays === 0) { this.planBuildings(st, members); this.updateOwnership(st); }
    if ((d + st.id) % c.jobsEveryDays === 0) this.assignJobs(st, members);
    if (st.craftBoost) st.craftBoost *= 0.5;
    this.wallDaily(st);
    // population milestones
    const pop = this.people.filter(p => p.civ === st.civ).length;
    for (const m of [50, 100, 200, 500, 1000, 2000]) {
      const key = `pop${st.civ}_${m}`;
      if (pop >= m && !this.milestones[key]) { this.milestones[key] = true; this.logEvent(st.civ, 'milestone', `${this.civs[st.civ].name} reaches a population of ${m}.`, true); }
    }
    // famine detection
    const fed = members.reduce((a, p) => a + p.fed, 0) / members.length;
    const fk = 'famine' + st.id;
    if (fed < 0.45 && !this.milestones[fk]) { this.milestones[fk] = true; this.logEvent(st.civ, 'famine', `Famine grips ${st.name}: food stores are empty and people are going hungry.`, true); }
    if (fed > 0.7 && this.milestones[fk]) { this.milestones[fk] = false; this.logEvent(st.civ, 'famine_end', `The famine in ${st.name} eases.`, true); }
  }

  housingOf(b: Building) { return b.complete ? (BUILDINGS[b.type].housing || 0) : 0; }

  assignHomes(st: Settlement, members: Person[]) {
    const huts = st.buildings.map(id => this.buildings[id]).filter(b => b.complete && isHome(b));
    for (const p of members) {
      // children live with a parent
      if (!this.isAdult(p)) {
        const mom = this.byId.get(p.mother) ?? this.byId.get(p.father);
        if (mom && mom.home >= 0 && p.home !== mom.home) this.moveHome(p, mom.home);
        continue;
      }
      if (p.home >= 0) {
        // grown, unpartnered children leave an overcrowded family hut when there is room elsewhere
        const h = this.buildings[p.home];
        if (p.partner < 0 && h.residents.length > this.housingOf(h) && (h.residents.includes(p.mother) || h.residents.includes(p.father))) {
          const free = huts.find(b => b.residents.length === 0);
          if (free) this.moveHome(p, free.id);
        }
        continue;
      }
      const partner = this.byId.get(p.partner);
      if (partner && partner.home >= 0 && this.buildings[partner.home].residents.length < this.housingOf(this.buildings[partner.home])) { this.moveHome(p, partner.home); continue; }
      const free = huts.find(b => b.residents.length === 0) ?? huts.find(b => b.residents.length < this.housingOf(b) - 1);
      if (free) this.moveHome(p, free.id);
    }
  }
  moveHome(p: Person, b: number) {
    if (p.home >= 0) { const old = this.buildings[p.home]; old.residents = old.residents.filter(x => x !== p.id); }
    p.home = b; this.buildings[b].residents.push(p.id);
  }

  findSite(st: Settlement, kind: 'hut' | 'farm'): number {
    const w = this.world, cx = this.tx(st.center), cy = this.ty(st.center), R = st.radius;
    let best = -1, bestS = -Infinity;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue;
      const i = y * w.w + x, t = w.terrain[i];
      if (!isWalkable(w, i) || t === T.River || t === T.Mountain || t === T.Volcanic || w.building[i] >= 0 || w.wall[i]) continue;
      if (w.landmass[i] !== w.landmass[st.center]) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1.5) continue;
      let s: number;
      if (kind === 'hut') {
        // cluster near center, away from farms; keep a ring free for paths
        let adjFarm = 0; for (const j of nbrs8(w.w, x, y)) if (w.building[j] >= 0 && this.buildings[w.building[j]].type === 'farm') adjFarm++;
        s = -d * 2 - adjFarm * 3 - w.wood[i] * 0.05 + (((x + y) & 1) ? 0 : 0.5);
      } else {
        const suit = agriSuitability(w, i);
        if (suit < 15 || w.wood[i] > 12) continue;
        let adjHut = 0; for (const j of nbrs8(w.w, x, y)) if (w.building[j] >= 0 && this.buildings[w.building[j]].type === 'hut') adjHut++;
        s = suit * 0.4 - d * 2.5 - adjHut * 4;
      }
      if (s > bestS) { bestS = s; best = i; }
    }
    return best;
  }

  planBuildings(st: Settlement, members: Person[]) {
    const huts = st.buildings.map(id => this.buildings[id]).filter(b => isHome(b));
    const pending = huts.filter(b => !b.complete).length;
    let homeless = members.filter(p => p.home < 0 && this.isAdult(p)).length;
    const anyEmpty = huts.some(b => b.complete && b.residents.length === 0);
    if (!anyEmpty) for (const b of huts) if (b.complete) homeless += Math.max(0, b.residents.length - this.housingOf(b) - 1);
    const freeBeds = huts.filter(b => b.complete).reduce((a, b) => a + Math.max(0, this.housingOf(b) - b.residents.length), 0);
    if (homeless >= 2 && freeBeds < homeless && pending < 1 + Math.floor(homeless / 8)) {
      const site = this.findSite(st, 'hut');
      if (site >= 0) {
        const b = this.placeBuilding('hut', site, st.civ, st.id);
        if (!huts.length) this.logEvent(st.civ, 'firsthut', `${this.civs[st.civ].name} begins building its first hut in ${st.name}.`, true);
        void b;
      }
    }
    // civic buildings once their technology is known
    const civ = this.civs[st.civ];
    const has = (type: string) => st.buildings.some(id => this.buildings[id].type === type);
    const want = (type: string, cond: boolean) => {
      if (!cond || has(type) || !this.knows(civ, BUILDINGS[type].tech)) return;
      const site = this.findSite(st, 'hut');
      if (site >= 0) { this.placeBuilding(type, site, st.civ, st.id); this.logEvent(st.civ, 'build_' + type, `${civ.name} starts building a ${BUILDINGS[type].name.toLowerCase()} in ${st.name}.`, false); }
    };
    const armed = this.militaryShare(st, members) > 0 || enemiesOf(this, st.civ).length > 0;
    for (const def of Object.values(BUILDINGS) as any[]) if (def.civic) {
      if (def.military && (!armed || st.store.wood < (def.cost.wood ?? 0) + 30 || st.store.stone < (def.cost.stone ?? 0) || st.buildings.some(id => !this.buildings[id].complete))) continue; // defenses only from spare materials
      if (def.key === 'palisade' && (this.knows(civ, 'masonry') || has('walls'))) continue;
      want(def.key, members.length >= (def.minPop ?? 0) && (def.key !== 'well' || this.world.drinkDist[st.center] >= 2 || members.length >= 30));
    }
    // upgrade homes when materials allow (visible progress): follow each building's upgradeOf chain
    if (!huts.some(b => b.upgrade)) {
      for (const to of Object.values(BUILDINGS).filter((d: any) => d.upgradeOf)) {
        if (!this.knows(civ, to.tech)) continue;
        const cost = to.cost;
        if (st.store.wood < (cost.wood || 0) + 15 || st.store.stone < (cost.stone || 0)) continue;
        const b = huts.find(x => x.type === to.upgradeOf && x.complete);
        if (b) { b.upgrade = to.key; b.progress = 0; b.delivered = {}; break; }
      }
    }
    if ((this.day + st.id) % this.cfg.migration.checkEveryDays === 0) this.migrationCheck(st, members);
  }

  knows(civ: Civ, tech?: string) { return !tech || civ.techs.includes(tech); }

  /** Technology effects × the settlement's own civic buildings (windmill, market, hospital…). */
  sEff(stId: number): Record<string, number> {
    const key = -1 - stId;
    let e = this.effCache.get(key);
    if (e) return e;
    const st = this.settlements[stId];
    e = { ...this.eff(st.civ), calm: 0, happy: 0 };
    for (const id of st.buildings) {
      const b = this.buildings[id];
      if (!b.complete || (b as any).destroyed) continue;
      const def = BUILDINGS[b.type];
      for (const [k, v] of Object.entries(def.effects ?? {}) as [string, number][]) e[k] = (e[k] ?? 1) * v;
      if (def.calm) e.calm += def.calm;
      if (def.happy) e.happy += def.happy;
    }
    this.effCache.set(key, e);
    return e;
  }
  pEff(p: Person, k: string) { return this.sEff(p.settlement)[k]; }

  /** Aggregated technology effects for a civilization (multipliers default 1, additive effects default 0). */
  eff(civId: number): Record<string, number> {
    let e = this.effCache.get(civId);
    if (e) return e;
    const base: Record<string, number> = { thirst: 1, gather: 1, chop: 1, fish: 1, build: 1, farmYield: 1, spoil: 1, illness: 1, childRisk: 1, poison: 1, move: 1, carry: 1, knowledge: 1, fireWarmth: 0, coldComfort: 0, quarry: 0, farmDrought: 0 };
    for (const k of this.civs[civId]?.techs ?? []) for (const [ek, v] of Object.entries(TECH_BY[k]?.effects ?? {})) base[ek] = ADD_EFFECTS.has(ek) ? (base[ek] ?? 0) + v : (base[ek] ?? 1) * v;
    this.effCache.set(civId, base);
    return base;
  }

  /**
   * Research is driven by Mind and by population: each year a people earns about
   * researchScale × √adults × (average Mind ÷ 50)² (times food, faith and buildings), so a big people
   * still out-thinks a small one, but far less than in proportion, and a clever people learns much faster.
   */
  researchDaily(c: Civ) {
    const tc = techCfg as any;
    let n = 0, mind = 0, f = 0, work = 0, heart = 0, brawn = 0;
    for (const p of this.people) {
      if (p.civ !== c.id || !this.isAdult(p)) continue;
      n++;
      mind += bucketScore(p.p, MIND_BUCKET);
      work += bucketScore(p.p, WORK_BUCKET); heart += bucketScore(p.p, HEART_BUCKET); brawn += bucketScore(p.p, BRAWN_BUCKET);
      f += this.sEff(p.settlement).knowledge / this.eff(c.id).knowledge * (0.4 + 0.6 * p.fed) * (1.2 - 0.5 * this.tr(p, tSpi)) /* the devout question less */ * (1 + mutEffect(p.mx, 'knowledge'));
    }
    if (!n) { c.rMul = 0; return; }
    c.culture = { work: work / n, heart: heart / n, brawn: brawn / n };
    const mf = Math.max(tc.mindFactorMin ?? 0.1, Math.pow(Math.max(0, mind / n) / 50, 2));
    // scholars, traders and explorers add ideas person by person; scale them the same way (Mind, and √ of numbers)
    c.rMul = mf * Math.min(1, Math.sqrt(tc.rMulPop ?? 25) / Math.sqrt(n));
    c.knowledge += (tc.researchScale ?? 3.9) * Math.sqrt(n) * (f / n) * mf * tc.knowledgePerAdultPerDay * this.eff(c.id).knowledge;
    if (!c.research || c.techs.includes(c.research)) c.research = this.chooseResearch(c);
    const t = c.research ? TECH_BY[c.research] : null;
    if (t && c.knowledge >= t.cost) this.learnTech(c, t.key);
  }
  /** Average Mind (50 = an average founder) of a people's adults. */
  civMind(civ: number): number {
    let s = 0, n = 0;
    for (const p of this.people) if (p.civ === civ && this.isAdult(p)) { s += bucketScore(p.p, MIND_BUCKET); n++; }
    return n ? s / n : 50;
  }
  /**
   * People who move from one people to another may bring knowledge with them. Returns the tech learned, if any.
   * how: 'trade' | 'migrant' | 'conquest' (wording of the event).
   */
  carryTech(from: Civ, to: Civ, chance: number, how: 'trade' | 'migrant' | 'conquest', place = ''): string | null {
    if (from.id === to.id) return null;
    const can = from.techs.filter(t => !to.techs.includes(t) && this.techReady(to, t));
    if (!can.length || !this.rng.events.chance(Math.min(1, chance))) return null;
    // the oldest, simplest idea they lack spreads first
    can.sort((a, b) => (TECH_BY[a].cost - TECH_BY[b].cost));
    const key = can[0], name = TECH_BY[key].name;
    this.learnTech(to, key, true, false);
    const text = how === 'trade' ? `Traders from ${from.name} teach ${to.name} ${name}.`
      : how === 'conquest' ? `The people of ${place || 'a captured village'} teach their ${to.name} conquerors ${name}.`
      : `Newcomers from ${from.name} teach ${to.name} ${name}.`;
    this.logEvent(to.id, 'tech', text, true);
    return key;
  }

  chooseResearch(c: Civ): string | null {
    const st = this.settlements.find(s => s.civ === c.id);
    const pop = this.people.filter(p => p.civ === c.id);
    const foodDays = st ? st.store.food / Math.max(1, pop.length) : 0;
    const causes: Record<string, number> = {};
    for (const y of this.years.slice(-5)) if (y.civ === c.id) for (const [k, v] of Object.entries(y.causes)) causes[k] = (causes[k] || 0) + v;
    let best: string | null = null, bs = -1;
    for (const t of TECHS) {
      if (c.techs.includes(t.key) || !t.requires.every(r => c.techs.includes(r))) continue;
      if (pop.length < ((techCfg as any).eraMinPopulation?.[t.era] ?? 0)) continue;
      let need = 1;
      if (t.key === 'agriculture') need += 2;
      if (t.effects.farmYield || t.effects.gather) need += foodDays < 60 ? 1 : 0.3;
      if (t.effects.illness && (causes.illness || 0) + (causes['childhood illness'] || 0) > 2) need += 1;
      if (t.effects.coldComfort && (causes.cold || 0) > 0) need += 1.5;
      if (t.key === 'wells' && st && this.world.drinkDist[st.center] >= 2) need += 1;
      if (t.effects.thirst && (causes.thirst || 0) > 2) need += 1.2;
      if (t.effects.spoil && st && st.store.food > pop.length * 60) need += 0.8;
      const s = need / t.cost;
      if (s > bs) { bs = s; best = t.key; }
    }
    return best;
  }

  techReady(c: Civ, key: string) {
    const t = TECH_BY[key];
    return !!t && t.requires.every(r => c.techs.includes(r)) && this.people.filter(p => p.civ === c.id).length >= ((techCfg as any).eraMinPopulation?.[t.era] ?? 0);
  }
  learnTech(c: Civ, key: string, free = false, announce = true) {
    const t = TECH_BY[key];
    if (c.techs.includes(key)) return;
    if (!free) c.knowledge = Math.max(0, c.knowledge - t.cost);
    const before = this.era(c);
    c.techs.push(key); if (c.research === key || !free) c.research = null; this.effCache.clear();
    if (announce) this.logEvent(c.id, 'tech', `${c.name} discovers ${t.name}. ${t.desc}`, true);
    const after = this.era(c);
    if (after > before) this.logEvent(c.id, 'era', `${c.name} enters the ${ERAS[after]} era.`, true);
  }
  era(c: Civ) { return c.techs.reduce((a, k) => Math.max(a, TECH_BY[k]?.era ?? 0), 0); }

  // ---------- migration: groups leave to found new villages ----------
  siteScore(i: number): number {
    const w = this.world, x = i % w.w, y = (i / w.w) | 0;
    let food = 0, wood = 0, land = 0;
    for (let dy = -8; dy <= 8; dy += 2) for (let dx = -8; dx <= 8; dx += 2) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w.w || yy >= w.h) continue;
      const j = yy * w.w + xx;
      food += w.food[j]; wood += Math.min(w.wood[j], 20); if (isWalkable(w, j) && w.landmass[j] === w.landmass[i] && w.owner[j] < 0) land++;
    }
    const warm = Math.max(0.3, Math.min(1, (w.temperature[i] + 2) / 16));
    return (food + wood * 0.2 + land * 0.6 + agriSuitability(w, i) * 0.3) * warm;
  }

  migrationCheck(st: Settlement, members: Person[]) {
    const mc = this.cfg.migration, r = this.rng.behavior;
    // only real villages count toward the limit (not a few stragglers), and advanced peoples can run more of them
    const realVillages = this.settlements.filter(x => x.civ === st.civ && x.members.length >= mc.minGroup).length;
    // a village eating through its stores splits up so the newcomers can farm fresh land (allowed a few villages past the usual limit)
    const monthsLeft = (st.foodTrend ?? 0) < 0 ? st.store.food / -(st.foodTrend as number) : Infinity;
    const short = monthsLeft < (mc.shortMonths ?? 12) && members.length >= (mc.shortMinPop ?? 30);
    const limit = mc.maxSettlementsPerCiv + (mc.extraSettlementsPerEra ?? 0) * Math.max(0, this.era(this.civs[st.civ]) - 3);
    const atLimit = realVillages >= limit + (short ? (mc.shortExtraVillages ?? 4) : 0);
    const adults = members.filter(p => this.isAdult(p));
    // a village short of food for years on end sends people to a sister village that has food to spare
    const chronic = (st.shortRun ?? 0) >= (mc.chronicMonths ?? 24) && members.length >= (mc.shortMinPop ?? 30);
    if (atLimit) { if (chronic) this.moveToSister(st, members, adults); return; }
    const loyalty = adults.reduce((a, p) => a + this.tr(p, tLoy), 0) / Math.max(1, adults.length);
    const crowded = members.length > mc.crowdedPop + (loyalty - 0.5) * 2 * mc.crowdedPopLoyaltySpan;
    const fed = members.reduce((a, p) => a + p.fed, 0) / Math.max(1, members.length);
    const hungry = (fed < mc.famineFed && adults.length >= mc.minGroup * 2) || short;
    // curious, ambitious peoples who know of empty land across the sea sometimes set out to settle it
    const civ = this.civs[st.civ], w = this.world, homeLm = w.landmass[st.center];
    const overseas = (civ.discovered ?? []).filter(l => l !== homeLm && !this.settlements.some(o => o.members.length && w.landmass[o.center] === l));
    const curious = adults.reduce((a, p) => a + this.tr(p, tCur) + this.tr(p, tAmb), 0) / Math.max(1, 2 * adults.length);
    const colony = !crowded && !hungry && overseas.length > 0 && this.boatLevel(st.civ) > 0 && adults.length >= mc.minGroup * 3 && r.chance(0.15 + 0.5 * curious);
    if (!crowded && !hungry && !colony) { if (chronic) this.moveToSister(st, members, adults); return; }
    // find a site
    let best = -1, bs = 0;
    // a big village's own fields and houses fill the ring around it, so its settlers look further out
    const minD = Math.max(mc.minDistance, st.radius + 4), maxD = Math.max(mc.maxDistance, st.radius * 2 + 12);
    for (let k = 0; k < 300; k++) {
      const ang = r.next() * Math.PI * 2, d = minD + r.next() * (maxD - minD);
      const x = Math.round(this.tx(st.center) + Math.cos(ang) * d), y = Math.round(this.ty(st.center) + Math.sin(ang) * d);
      if (x < 6 || y < 6 || x >= w.w - 6 || y >= w.h - 6) continue;
      const i = y * w.w + x, t = w.terrain[i];
      if (!isWalkable(w, i) || t === T.River || t === T.Mountain || t === T.Volcanic || t === T.Beach) continue;
      if (w.landmass[i] !== w.landmass[st.center] || w.drinkDist[i] > 3 || (w.owner[i] >= 0 && w.owner[i] !== st.civ) || w.building[i] >= 0) continue;
      if (this.settlements.some(o => o.members.length > 0 && this.dist(o.center, i) < mc.spacing)) continue;
      const sc = this.siteScore(i);
      if (sc > bs) { bs = sc; best = i; }
    }
    // land across the water this people has found: settle it if a boat can get there
    if (this.boatLevel(st.civ) > 0) for (const lm of (civ.discovered ?? [])) {
      if (lm === homeLm) continue;
      const coast = this.coastOf(lm); if (coast.length < 6) continue;
      for (let k = 0; k < 40; k++) {
        const i = this.randomNear(coast[r.int(coast.length)], 4), t = w.terrain[i];
        if (w.landmass[i] !== lm || !isWalkable(w, i) || t === T.River || t === T.Mountain || t === T.Volcanic || t === T.Beach) continue;
        if (w.drinkDist[i] > 3 || w.owner[i] >= 0 || w.building[i] >= 0) continue;
        if (this.settlements.some(o => o.members.length > 0 && this.dist(o.center, i) < mc.spacing)) continue;
        const sc = this.siteScore(i) * (colony ? 1.5 : 0.9);
        if (sc > bs && this.canSail(st.civ, st.center, i)) { bs = sc; best = i; }
      }
    }
    if (best < 0) { if (chronic || hungry || members.length >= 3 * mc.crowdedPop) this.moveToSister(st, members, adults); return; }
    const bySea = w.landmass[best] !== homeLm;
    // pick the restless: low loyalty, high ambition and curiosity; families move together
    const ranked = [...adults].sort((a, b) => (this.wander(b) - this.wander(a)) || a.id - b.id);
    // big villages short of food send bigger groups
    const want = Math.min(short ? Math.max(mc.maxGroup, Math.round(members.length * 0.25)) : mc.maxGroup, Math.max(mc.minGroup, Math.round(members.length * (hungry ? 0.35 : 0.3))));
    const group = new Set<Person>();
    for (const p of ranked) {
      if (group.size >= want) break;
      if (group.has(p)) continue;
      group.add(p);
      const partner = this.byId.get(p.partner); if (partner) group.add(partner);
      for (const cid of p.children) { const ch = this.byId.get(cid); if (ch && !this.isAdult(ch) && ch.settlement === st.id) group.add(ch); }
    }
    if (group.size < mc.minGroup || group.size > members.length - mc.minGroup) return;
    const ns = this.newSettlement(st.civ, best);
    const share = group.size / members.length;
    const food = st.store.food * share, wood = st.store.wood * share * 0.5;
    st.store.food -= food; ns.store.food += food; st.store.wood -= wood; ns.store.wood += wood;
    // settlers who sail away load their boats with years of food (fish, dried stores), so a colony can get its first farms going
    if (bySea) { const need = group.size * (mc.shipFoodYears ?? 4) * this.cfg.daysPerYear; if (ns.store.food < need) { this.ledger.foodProvisions = (this.ledger.foodProvisions ?? 0) + need - ns.store.food; ns.store.food = need; } }
    for (const p of group) {
      if (p.home >= 0) { const h = this.buildings[p.home]; h.residents = h.residents.filter(x => x !== p.id); p.home = -1; }
      p.settlement = ns.id; p.act = Act.Idle; p.actTicks = 0; p.job = Job.None; p.pathFor = -1;
      this.lifeEvent(p, 'migrated');
    }
    ns.members = [...group].map(p => p.id);
    this.assignJobs(ns, [...group]);
    this.updateOwnership(ns);
    this.logEvent(st.civ, 'migration', bySea ? `${group.size} settlers sail from ${st.name} across the sea and found ${ns.name}.` : `${group.size} people leave ${st.name}${hungry ? ' in search of food' : ' to escape the crowds'} and found ${ns.name}.`, true);
  }
  /**
   * No room for a new village (or it is chronically short of food): some families move to a sister village of the
   * same people that has food to spare and room to grow. At most once a year per village.
   */
  moveToSister(st: Settlement, members: Person[], adults: Person[]): boolean {
    const mc = this.cfg.migration, tpy = this.cfg.daysPerYear * this.cfg.ticksPerDay, w = this.world;
    if ((st.movedUntil ?? 0) > this.tick) return false;
    st.movedUntil = this.tick + tpy;
    const daysOf = (s: Settlement) => s.store.food / Math.max(1, s.members.length);
    const homeDays = daysOf(st);
    let to: Settlement | null = null, bd = 0, room = 0;
    for (const o of this.settlements) {
      if (o === st || o.civ !== st.civ || o.members.length < mc.minGroup || (o.shortRun ?? 0) > 0 || (o.foodTrend ?? 0) < 0) continue;
      if (w.landmass[o.center] !== w.landmass[st.center]) continue; // they walk there
      // only to a sister with food to spare: after the move everyone there must still have a season's food
      const dd = daysOf(o), fits = Math.floor(o.store.food / 120 - o.members.length);
      if (dd < Math.max(150, homeDays * 2) || fits < mc.minGroup) continue;
      const score = dd / (1 + o.members.length / 100);
      if (score > bd) { bd = score; to = o; room = fits; }
    }
    if (!to) return false;
    const want = Math.max(mc.minGroup, Math.min(Math.round(members.length * 0.15), mc.maxGroup * 2, room));
    const ranked = [...adults].sort((a, b) => (this.wander(b) - this.wander(a)) || a.id - b.id);
    const group = new Set<Person>();
    for (const p of ranked) {
      if (group.size >= want) break;
      if (group.has(p)) continue;
      group.add(p);
      const partner = this.byId.get(p.partner); if (partner && partner.settlement === st.id) group.add(partner);
      for (const cid of p.children) { const ch = this.byId.get(cid); if (ch && !this.isAdult(ch) && ch.settlement === st.id) group.add(ch); }
    }
    if (group.size < mc.minGroup || group.size > members.length - mc.minGroup) return false;
    for (const p of group) {
      if (p.home >= 0) { const h = this.buildings[p.home]; h.residents = h.residents.filter(x => x !== p.id); p.home = -1; }
      p.settlement = to.id; p.act = Act.Idle; p.actTicks = 0; p.job = Job.None; p.pathFor = -1;
      this.lifeEvent(p, 'migrated');
    }
    st.members = st.members.filter(id => !group.has(this.byId.get(id)!));
    to.members.push(...[...group].map(p => p.id));
    this.assignJobs(to, to.members.map(id => this.byId.get(id)!).filter(Boolean));
    this.logEvent(st.civ, 'migration', `${group.size} people leave ${st.name}${(st.shortRun ?? 0) > 0 ? ', where food has been short for years,' : ', which is too crowded,'} and move to ${to.name}.`, true);
    return true;
  }
  wander(p: Person) { return (1 - this.tr(p, tLoy)) + 0.5 * this.tr(p, tAmb) + 0.3 * this.tr(p, tCur) + 0.2 * this.tr(p, tRisk); }

  // ---------- war ----------
  raidTarget(p: Person): number {
    const enemies = enemiesOf(this, p.civ);
    if (!enemies.length) return -1;
    const home = this.settlements[p.settlement];
    const fr = this.civs[p.civ].forcedRaid;
    if (fr && fr.until > this.tick) {
      const t = this.settlements[fr.target];
      if (t && t.members.length && enemies.includes(t.civ) && (this.world.landmass[t.center] === this.world.landmass[this.tileOf(p)] || this.canSail(p.civ, this.tileOf(p), t.center))) return t.id;
    }
    let best = -1, bd = this.cfg.diplomacy.raidRange;
    for (const s of this.settlements) {
      if (!enemies.includes(s.civ) || !s.members.length) continue;
      if (this.world.landmass[s.center] !== this.world.landmass[home.center] && !this.canSail(p.civ, home.center, s.center)) continue;
      const d = this.dist(s.center, home.center);
      if (d < bd) { bd = d; best = s.id; }
    }
    return best;
  }
  nearestEnemy(p: Person, r: number): Person | null {
    let best: Person | null = null, bd = r * r;
    for (const o of this.people) {
      if (o.health <= 0 || o.civ === p.civ || !this.isAdult(o) || !atWar(this, p.civ, o.civ)) continue;
      const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  duel(a: Person, b: Person) {
    const r = this.rng.behavior;
    // defenders fighting at home get an edge
    // defenders fighting at home get an edge, much more behind palisades, walls and forts
    const home = (q: Person) => this.dist(this.tileOf(q), this.settlements[q.settlement].center) < 8 ? 1.3 * (this.sEff(q.settlement).defense ?? 1) : 1;
    for (const q of [a, b]) q.combat = Math.min(1, (q.combat ?? 0) + 0.02);
    const pa = combatPower(this, a) * home(a) * (0.6 + r.next() * 0.8), pb = combatPower(this, b) * home(b) * (0.6 + r.next() * 0.8);
    const [win, lose] = pa >= pb ? [a, b] : [b, a];
    this.hurt(lose, r.range(8, 30), 'battle'); this.hurt(win, r.range(0, 8), 'battle');
    a.raidCd = Math.max(a.raidCd ?? 0, this.tick + 4); b.raidCd = Math.max(b.raidCd ?? 0, this.tick + 4);
    this.lifeEvent(a, 'battle', b.id); this.lifeEvent(b, 'battle', a.id);
    for (const q of [lose, win]) if (q.health <= 0) {
      const other = q === a ? b : a;
      const rel = getRel(this, q.civ, other.civ); rel.deaths[q.civ === rel.a ? 0 : 1]++;
      this.die(q, 'battle');
      recordWarLoss(this, q.civ, other.civ);
    }
  }
  /**
   * A village falls when the attackers in it clearly outfight the defenders who are there: at least
   * 3 attackers, and half again the defenders' fighting strength (soldiers count extra, walls help).
   */
  overwhelmed(st: Settlement, by: number): boolean {
    const near = st.radius + 2;
    let atk = 0, nAtk = 0, def = 0;
    for (const q of this.people) {
      if (q.health <= 0 || this.dist(this.tileOf(q), st.center) > near) continue;
      if (q.civ === by && (q.act === Act.Raid || q.job === Job.Warrior)) { atk += combatPower(this, q); nAtk++; }
      else if (q.civ === st.civ && this.isAdult(q)) def += combatPower(this, q) * (q.job === Job.Soldier ? 1.8 : 1);
    }
    const walls = st.wall ? 1 + 0.25 * st.wall.level : 1;
    return nAtk >= 3 && atk >= 1.5 * def * walls;
  }

  /** Nobody lives here any more: the land goes back to being nobody's (if it was ever settled again it's reclaimed). */
  abandonLand(st: Settlement) {
    const w = this.world, near = st.radius + 2;
    const others = this.settlements.filter(o => o !== st && o.civ === st.civ && o.members.length > 0);
    for (let i = 0; i < w.owner.length; i++) {
      if (w.owner[i] !== st.civ || this.dist(i, st.center) > near) continue;
      // land that is closer to (and within reach of) another living village of the same people stays theirs
      const d = this.dist(i, st.center);
      if (others.some(o => this.dist(i, o.center) <= o.radius + 1 && this.dist(i, o.center) <= d)) continue;
      w.owner[i] = -1; this.dirty.add(i);
    }
    this.logEvent(st.civ, 'abandoned', `${st.name} has been abandoned.`, true);
  }

  raidArrive(p: Person) {
    const st = this.settlements[p.target];
    if (!st || !atWar(this, p.civ, st.civ)) { p.actTicks = 0; return; }
    if (p.siege !== undefined && st.wall && st.wall.gates[p.siege] !== undefined) {
      st.alarmUntil = Math.max(st.alarmUntil ?? 0, this.tick + 16); this.civs[st.civ].lastAttacked = this.tick;
      const foe = this.nearestEnemy(p, 2.5);
      if (foe) { this.duel(p, foe); p.actTicks = Math.max(p.actTicks, 4); return; }
      const g = p.siege, hp = st.wall.gates[g];
      if (hp > 0) {
        st.wall.gates[g] = hp - (2 + 6 * combatPower(this, p));
        if (st.wall.gates[g] <= 0) {
          st.wall.gates[g] = 0; this.world.wall[g] = 3; this.pathCache.clear();
          this.logEvent(p.civ, 'breach', `Raiders of ${this.civs[p.civ].name} break down the gate of ${st.name}!`, true, p.id);
        } else { p.actTicks = Math.max(p.actTicks, 3); return; } // keep battering
      }
      // through the gate: on into the village
      p.siege = undefined; p.stand = this.randomNear(st.center, 2); p.pathFor = -1; p.actTicks = 30; return;
    }
    st.alarmUntil = Math.max(st.alarmUntil ?? 0, this.tick + 16); this.civs[st.civ].lastAttacked = this.tick;
    const fr = this.civs[p.civ].forcedRaid;
    if (fr && fr.target === st.id && !fr.announced) { fr.announced = true; this.logEvent(p.civ, 'battle', `Warriors of ${this.civs[p.civ].name} storm ${st.name}!`, true, p.id); }
    const foe = this.nearestEnemy(p, 2.5);
    if (foe) { this.duel(p, foe); p.raidCd = this.tick + 25 * this.cfg.ticksPerDay; this.start(p, Act.Deposit); return; }
    // a people's last settlement holds out (refugees, hidden stores): war alone never wipes a civilization out
    const lastHome = this.settlements.filter(s => s.civ === st.civ && s.members.length > 0).length <= 1;
    if (!lastHome && (st.protectedUntil ?? 0) < this.tick && this.overwhelmed(st, p.civ)) { conquer(this, st, p.civ); st.protectedUntil = this.tick + this.cfg.daysPerYear * this.cfg.ticksPerDay; this.start(p, Act.Deposit); return; }
    const cap = (this.cfg.food.carryBase + this.cfg.food.carryStrength * this.tr(p, tStr)) * this.eff(p.civ).carry;
    const take = Math.min(st.store.food, cap - p.invFood);
    st.store.food -= take; p.invFood += take;
    p.raidCd = this.tick + 25 * this.cfg.ticksPerDay;
    const burn = st.buildings.reduce((m, id) => { const b = this.buildings[id]; return b.complete && (BUILDINGS[b.type] as any).burn ? Math.min(m, (BUILDINGS[b.type] as any).burn) : m; }, 1);
    if (this.rng.behavior.chance(0.12 * this.tr(p, tAggr) * burn)) {
      const homes = st.buildings.filter(id => isHome(this.buildings[id]) && this.buildings[id].complete);
      if (homes.length) this.ignite(this.buildings[homes[this.rng.behavior.int(homes.length)]].tile, true);
    }
    this.start(p, Act.Deposit);
  }

  // ---------- scenario events (shared per-year stream) ----------
  scenarioEvents(year: number) {
    const ev = this.scenario().events ?? {};
    const r = new Rng(this.seed, 'scenario:' + year);
    const w = this.world;
    if (ev.plagueEveryYears && year % ev.plagueEveryYears === 0) {
      for (const p of this.people) if (r.chance(0.3)) { p.sick = Math.round(r.range(15, 35)); }
      for (const c of this.civs) if (c.alive) this.logEvent(c.id, 'plague', 'A great plague sweeps the land.', true);
    }
    if (ev.eruptionEveryYears && year % ev.eruptionEveryYears === 0) {
      const volc: number[] = []; for (let i = 0; i < w.terrain.length; i++) if (w.terrain[i] === T.Volcanic) volc.push(i);
      if (volc.length) {
        const c = volc[r.int(volc.length)];
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          const x = this.tx(c) + dx, y = this.ty(c) + dy; if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
          const i = y * w.w + x, d = Math.sqrt(dx * dx + dy * dy);
          if (d <= 1.5 && !TERRAIN[w.terrain[i]].water) { w.terrain[i] = T.Volcanic; this.terrainDirty.add(i); }
          else if (d <= 4) { this.ignite(i); w.fertility[i] = Math.min(100, w.fertility[i] + 20); }
        }
        for (const p of this.people) { const d = this.dist(this.tileOf(p), c); if (d < 5) { this.hurt(p, 60 - d * 10, 'eruption'); if (p.health <= 0) this.die(p, 'eruption'); } }
        const owner = this.settlements.filter(s => s.members.length).sort((a, b) => this.dist(a.center, c) - this.dist(b.center, c))[0];
        this.logEvent(owner?.civ ?? 0, 'eruption', `A volcano erupts${owner && this.dist(owner.center, c) < 30 ? ' near ' + owner.name : ''}!`, true);
      }
    }
    if (ev.seaRiseEveryYears && year % ev.seaRiseEveryYears === 0) {
      // the lowest land beside the sea floods
      const coast: number[] = [];
      for (let i = 0; i < w.terrain.length; i++) {
        if (TERRAIN[w.terrain[i]].water || w.elevation[i] > 75) continue;
        if (nbrs4(w.w, i % w.w, (i / w.w) | 0).some(j => w.terrain[j] === T.Ocean)) coast.push(i);
      }
      let n = 0;
      for (const i of coast) {
        if (w.elevation[i] > 70 + year / 10) continue;
        const b = w.building[i]; if (b >= 0) this.destroyBuilding(this.buildings[b], 'was swallowed by the sea');
        w.terrain[i] = T.Ocean; w.waterDepth[i] = 5; w.food[i] = 1; w.wood[i] = 0; this.terrainDirty.add(i); n++;
        for (const p of this.people) if (this.tileOf(p) === i) { p.stand = -1; const j = nbrs8(w.w, i % w.w, (i / w.w) | 0).find(k => isWalkable(w, k)); if (j != null) { p.x = (j % w.w) + 0.5; p.y = Math.floor(j / w.w) + 0.5; } }
      }
      if (n) for (const c of this.civs) if (c.alive) this.logEvent(c.id, 'flood', `The seas rise again: ${n} coastal tiles are lost to the waves.`, true);
    }
  }

  // ---------- roads: worn where people walk ----------
  roadsUpdate() {
    const w = this.world, n = w.w * w.h;
    for (let i = 0; i < n; i++) {
      const t = this.traffic[i];
      if (!t && !this.road[i]) continue;
      const wasRoad = this.road[i];
      // wide gaps between the "build" and "abandon" levels so a road (or railway) doesn't flicker on and off as traffic rises and falls
      const isRoad = w.owner[i] >= 0 && w.building[i] < 0 && !TERRAIN[w.terrain[i]].water && w.terrain[i] !== T.Mountain && (wasRoad ? t > ROAD_KEEP : t > ROAD_BUILD);
      let v = 0;
      if (isRoad) {
        const rails = this.civs[w.owner[i]]?.techs.includes('railways');
        v = rails && (wasRoad === 2 ? t > RAIL_KEEP : t > RAIL_BUILD) ? 2 : 1;
      }
      if (v !== wasRoad) {
        this.road[i] = v; this.dirty.add(i);
        if (v && !wasRoad && w.wood[i] > 0) { this.ledger.woodLost += w.wood[i]; w.wood[i] = 0; }
      }
      this.traffic[i] = Math.floor(t * 0.8);
    }
  }

  // ---------- fire ----------
  ignite(i: number, force = false): boolean {
    const w = this.world;
    if (TERRAIN[w.terrain[i]].water || w.fire[i]) return false;
    const fuel = w.wood[i] + w.food[i] * 0.5 + (w.building[i] >= 0 && this.buildings[w.building[i]].type !== 'campfire' ? 10 : 0);
    if (!force && fuel < 2) return false;
    w.fire[i] = 8 + Math.min(16, Math.floor(fuel / 4)); this.burning.push(i); this.dirty.add(i);
    return true;
  }

  fireTick() {
    const w = this.world, r = this.rng.events, rain = this.rain;
    const next: number[] = [];
    for (const i of this.burning) {
      if (!w.fire[i]) continue;
      w.fire[i]--;
      const burntWood = Math.min(w.wood[i], 4); w.wood[i] -= burntWood; this.ledger.woodLost += burntWood;
      w.food[i] *= 0.7;
      const b = w.building[i];
      if (b >= 0 && this.buildings[b].type !== 'campfire' && r.chance(0.35)) this.destroyBuilding(this.buildings[b], 'burned down');
      if (w.fire[i] && r.chance(0.04 * rain)) w.fire[i] = 0; // rain puts it out
      if (w.fire[i]) {
        next.push(i);
        for (const j of nbrs8(w.w, i % w.w, (i / w.w) | 0)) {
          if (w.fire[j] || TERRAIN[w.terrain[j]].water) continue;
          const fuel = Math.min(1, w.wood[j] / 25 + w.food[j] / 30 + (w.building[j] >= 0 ? 0.25 : 0));
          if (fuel > 0.15 && r.chance(0.035 * fuel * (1.4 - rain * 0.5))) { if (this.ignite(j)) next.push(j); }
        }
      } else this.dirty.add(i);
    }
    // people caught in flames
    if (next.length) for (const p of this.people) {
      const t = this.tileOf(p);
      if (!w.fire[t] || p.health <= 0) continue;
      if (!mutEffect(p.mx, 'fireproof')) { this.hurt(p, 6, 'fire'); if (p.health <= 0) { this.die(p, 'fire'); continue; } }
      if (p.act !== Act.Wander) { this.start(p, Act.Wander); p.stand = this.randomNear(t, 7); p.pathFor = -1; }
    }
    this.burning = [...new Set(next)];
  }

  destroyBuilding(b: Building, why: string) {
    const w = this.world;
    if ((b.type === 'palisade' && this.settlements[b.settlement].wall?.level === 1) || b.type === 'walls') this.clearWall(this.settlements[b.settlement]);
    if (w.building[b.tile] === b.id) w.building[b.tile] = -1;
    for (const id of b.residents) { const q = this.byId.get(id); if (q && q.home === b.id) q.home = -1; }
    b.residents = [];
    const st = this.settlements[b.settlement];
    st.buildings = st.buildings.filter(x => x !== b.id);
    b.complete = false; (b as any).destroyed = true; this.effCache.clear();
    this.dirty.add(b.tile);
    if (b.type !== 'farm') this.logEvent(b.civ, 'destroyed', `A ${BUILDINGS[b.type].name.toLowerCase()} in ${st.name} ${why}.`, false);
    if (b.type === 'well') this.terrainDirty.add(b.tile);
    if (b.type === 'palisade' || b.type === 'walls') this.buildWall(this.settlements[b.settlement], b.type === 'walls' ? 2 : 1);
  }

  naturalDisasters() {
    // lightning-started wildfires in dry, warm weather; drawn from a per-day stream so all players share them
    const doy = this.dayOfYear;
    if (doy < 100 || doy > 250 || this.rain > 0.85) return;
    const r = new Rng(this.seed, 'events:' + this.day);
    if (!r.chance(0.004 * (1.3 - this.rain))) return;
    const w = this.world;
    for (let k = 0; k < 30; k++) {
      const i = r.int(w.w * w.h);
      if (w.wood[i] > 10 && this.ignite(i)) { const owner = w.owner[i]; if (owner >= 0) this.logEvent(owner, 'wildfire', 'Lightning starts a wildfire near ' + (this.settlements.find(s => s.civ === owner)?.name ?? 'the village') + '.', true); break; }
    }
  }

  /** After terrain edits: rebuild landmasses, water access, shorelines. */
  refreshTerrain() {
    this.coastCache.clear(); this.seaReach.clear(); this.voyageCache.clear(); this.pathCache.clear();
    const wells = this.buildings.filter(b => b.type === 'well' && b.complete && !(b as any).destroyed).map(b => b.tile);
    computeLandmass(this.world); computeDrinkField(this.world, wells);
    this.initIndexes(); this.rebuildChunks();
    for (const p of this.people) p.pathFor = -1;
    this.terrainDirty.clear();
  }

  /** Where specialists work, by job: the first building type found in the settlement wins. */
  static WORKPLACE: Record<number, string[]> = { [Job.Soldier]: ['fort', 'barracks'], [Job.Scholar]: ['library', 'school'], [Job.Crafter]: ['factory', 'windmill'], [Job.Healer]: ['hospital'], [Job.Merchant]: ['market'] };
  workplace(st: Settlement, job: Job, from: number): number {
    const types = Sim.WORKPLACE[job]; if (!types) return -1;
    let best = -1, bd = Infinity;
    for (const id of st.buildings) { const b = this.buildings[id]; if (!b.complete || (b as any).destroyed || !types.includes(b.type)) continue; const d = this.dist(b.tile, from); if (d < bd) { bd = d; best = b.tile; } }
    return best;
  }
  /** Jobs follow need: food work shrinks when the stores are full, builders appear when there's building
   *  to do, and specialist jobs open up as the settlement gets schools, workshops, hospitals and markets. */
  assignJobs(st: Settlement, members: Person[]) {
    const adults = members.filter(p => this.canWork(p));
    for (const p of members) if (!this.canWork(p)) p.job = Job.Child;
    if (!adults.length) return;
    const sites = st.buildings.map(id => this.buildings[id]).filter(b => (!b.complete || b.upgrade) && b.type !== 'farm');
    const woodNeed = st.buildings.map(id => this.buildings[id]).filter(b => !b.complete || b.upgrade).reduce((a, b) => a + Math.max(0, (BUILDINGS[this.workType(b)].cost.wood || 0) - (b.delivered.wood || 0)), 0);
    const n = adults.length, civ = this.civs[st.civ];
    const foodDays = st.store.food / Math.max(1, members.length);
    const foodShare = foodDays < ((this.cfg as any).rationing?.allHandsDays ?? 10) ? ((this.cfg as any).rationing?.allHandsShare ?? 0.85) : foodDays < 20 ? 0.6 : foodDays < 60 ? 0.45 : foodDays < 150 ? 0.32 : foodDays < 300 ? 0.2 : 0.1;
    const allHands = foodDays < ((this.cfg as any).rationing?.allHandsDays ?? 10); // nearly out of food: building and wood can wait
    const builders = allHands ? (sites.length ? 1 : 0) /* one keeps building (farms are food too) */ : sites.length ? Math.max(1, Math.round(n * Math.min(0.2, 0.06 + 0.03 * sites.length))) : 0;
    const wood = !allHands && (woodNeed > st.store.wood || st.store.wood < 10 || (this.eff(st.civ).quarry && this.stoneNeed(st) > 0)) ? Math.max(1, Math.round(n * 0.12)) : 0;
    const farming = this.knows(civ, 'agriculture') && members.length >= this.cfg.settlement.farmMinPopulation;
    const food = Math.max(1, Math.round(n * foodShare));
    const farmers = farming ? Math.round(food * 0.75) : 0;
    const has = (t: string) => st.buildings.some(id => this.buildings[id].type === t && this.buildings[id].complete);
    const spec: [Job, number][] = [];
    if (has('school') || has('library')) spec.push([Job.Scholar, has('library') ? 0.12 : 0.07]);
    if (has('factory') || has('windmill')) spec.push([Job.Crafter, has('factory') ? 0.14 : 0.06]);
    if (has('hospital')) spec.push([Job.Healer, 0.05]); else if (this.knows(civ, 'herbalism') && members.length >= 30) spec.push([Job.Healer, 0.02]);
    if (has('market')) spec.push([Job.Merchant, 0.06]);
    const apt = {
      [Job.Builder]: (p: Person) => this.tr(p, tStr) + this.tr(p, tDex) + this.tr(p, tInd) + p.skills[3] * 2,
      [Job.Woodcutter]: (p: Person) => this.tr(p, tStr) * 1.5 + this.tr(p, tEnd) + p.skills[2] * 2,
      [Job.Farmer]: (p: Person) => this.tr(p, tPat) + this.tr(p, tDex) + this.tr(p, tInt) * 0.5 + this.tr(p, tPlan) * 0.5 + p.skills[1] * 2,
      [Job.Gatherer]: (p: Person) => this.tr(p, tAgi) + this.tr(p, tEnd) + this.tr(p, tCur) * 0.5 + p.skills[0] * 2,
      [Job.Scholar]: (p: Person) => this.tr(p, tInt) * 1.5 + this.tr(p, tLearn) + this.tr(p, tCur) * 0.5 + this.tr(p, tCre) * 0.5,
      [Job.Crafter]: (p: Person) => this.tr(p, tDex) * 1.5 + this.tr(p, tCre) + this.tr(p, tPat) * 0.5 + p.skills[3],
      [Job.Healer]: (p: Person) => this.tr(p, tEmp) * 1.2 + this.tr(p, tInt) + this.tr(p, tPat) * 0.5,
      [Job.Merchant]: (p: Person) => this.tr(p, tSoc) * 1.2 + this.tr(p, tInt) * 0.6 + this.tr(p, tRisk) * 0.4 + this.tr(p, tAmb) * 0.5,
    } as Record<number, (p: Person) => number>;
    const pool = new Set(adults);
    const take = (job: Job, k: number) => {
      if (k <= 0) return;
      const ranked = [...pool].sort((a, b) => apt[job](b) - apt[job](a) || a.id - b.id);
      for (const p of ranked.slice(0, k)) { p.job = job; pool.delete(p); }
    };
    const enemies = enemiesOf(this, st.civ);
    if (enemies.length) {
      const aggr = adults.reduce((a, p) => a + this.tr(p, tAggr), 0) / adults.length;
      const k = Math.round(n * this.cfg.diplomacy.warriorShare * (0.6 + aggr));
      const ranked = [...pool].sort((a, b) => combatPower(this, b) - combatPower(this, a) || a.id - b.id);
      for (const p of ranked.slice(0, k)) { p.job = Job.Warrior; pool.delete(p); }
    }
    // the standing army: a few full-time soldiers, picked for fighting ability
    const soldiers = Math.round(n * this.militaryShare(st, members));
    if (soldiers > 0) {
      const ranked = [...pool].sort((a, b) => combatPower(this, b) * (1 + (b.combat ?? 0)) - combatPower(this, a) * (1 + (a.combat ?? 0)) || a.id - b.id);
      for (const p of ranked.slice(0, soldiers)) { p.job = Job.Soldier; pool.delete(p); }
    }
    take(Job.Builder, builders); take(Job.Woodcutter, wood); take(Job.Farmer, farmers); take(Job.Gatherer, food - farmers);
    for (const [j, share] of spec) take(j, Math.max(1, Math.round(n * share)));
    // anyone left over: more scholars and crafters if there's somewhere for them, otherwise living off the land
    const extra = spec.filter(([j]) => j === Job.Scholar || j === Job.Crafter || j === Job.Merchant);
    let room = extra.length ? Math.max(0, Math.round(n * 0.5) - adults.filter(p => p.job >= Job.Scholar && !pool.has(p)).length) : 0, k = 0;
    for (const p of [...pool]) {
      if (room > 0) { p.job = extra[k++ % extra.length][0]; room--; } else p.job = farming && foodDays < 150 ? Job.Farmer : Job.Gatherer;
      pool.delete(p);
    }
  }


  // ---------- per-tick behaviour ----------
  tickPerson(p: Person) {
    // routes accumulate until the renderer collects them (see trailsFrame); capped so they never grow large
    if (!this.recordTrails) p.trail = undefined;
    else { if (!p.trail) p.trail = [p.x, p.y]; else if (p.trail.length > 96) p.trail.splice(2, p.trail.length - 50); }
    const n = this.cfg.needs;
    const sleeping = p.act === Act.Sleep && p.stand < 0;
    // metabolism
    const need = this.dailyNeed(p) / this.cfg.ticksPerDay * (sleeping ? 0.75 : 1.05);
    p.reserve -= need;
    if (p.reserve < 0) {
      p.reserve = 0;
      if (!this.lastHope(p)) this.hurt(p, this.mods.starveMul * n.starveHealthPerDay / this.cfg.ticksPerDay * (1.4 - 0.8 * this.tr(p, tCon)), 'starvation');
      if (p.health <= 0) return this.die(p, 'starvation');
    }
    const heat = Math.max(0, this.effTemp(this.tileOf(p)) - 22) / 20;
    // water technology (wells, irrigation, pumps, sanitation, closed-loop systems) brings water to people: they need to go for it less often
    const water = this.settlements[p.settlement] ? this.pEff(p, 'thirst') ?? 1 : 1;
    p.hydration -= n.thirstPerDay / this.cfg.ticksPerDay * (0.6 + 0.8 * this.tr(p, tThirst)) * (1 + heat) * (1.2 - 0.4 * this.tr(p, tDrought)) * water;
    if (this.world.drinkDist[this.tileOf(p)] === 0 && p.hydration < 0.8) p.hydration = 1; // drink in passing at any stream or lake
    if (p.hydration < 0) {
      p.hydration = 0;
      if (!this.lastHope(p)) this.hurt(p, n.dehydrateHealthPerDay / this.cfg.ticksPerDay * (1.3 - 0.6 * this.tr(p, tDrought)) * Math.sqrt(water), 'thirst');
      if (p.health <= 0) return this.die(p, 'thirst');
    }
    if (!sleeping) p.energy = Math.max(0, p.energy - n.energyPerAwakeTick * (0.6 + 0.8 * this.tr(p, tSleep)) * (1.3 - 0.6 * this.tr(p, tEnd))
      * (p.act === Act.Forage || p.act === Act.Chop || p.act === Act.Quarry || p.act === Act.Build || p.act === Act.Farm ? 1 + 0.2 * this.tr(p, tInd) : 0.7));

    // at sea nothing interrupts the crossing
    if (p.voyage?.phase === 1) { this.perform(p); return; }
    // emergencies interrupt anything (a starving farmer stops farming)
    if (p.act !== Act.Eat && p.act !== Act.Drink) {
      const far = this.world.drinkDist[this.tileOf(p)] / 25;
      // on a raid or siege only real distress turns them back
      if (p.act === Act.Raid ? (p.hydration < 0.08 || p.health < p.maxHealth * 0.3) : (p.hydration < 0.22 + far || (p.reserve <= 0 && p.act !== Act.Forage && p.act !== Act.CareChild))) p.actTicks = 0;
    }
    if (p.actTicks <= 0 || p.act === Act.Idle) {
      // a finished gathering trip always brings its load home
      if ((p.act === Act.Forage || p.act === Act.Chop || p.act === Act.Quarry) && (p.invFood > 1 || p.invWood > 1 || (p.invStone ?? 0) > 1) && p.hydration > 0.2 && p.reserve > 0) this.start(p, Act.Deposit);
      else this.decide(p);
    }
    this.perform(p);
  }

  /** Utility-based choice among actions. */
  decide(p: Person) {
    const r = this.rng.behavior, st = this.settlements[p.settlement];
    const age = this.ageYears(p), adult = this.isAdult(p), worker = this.canWork(p);
    const tod = this.tick % this.cfg.ticksPerDay; // 3 = night
    const night = tod === 3;
    const maxR = this.maxReserve(p), frac = p.reserve / maxR;
    const seekAt = 0.25 + 0.5 * this.tr(p, tHung);
    const noise = () => r.next() * this.cfg.decision.noise;
    const options: [Act, number][] = [];
    // drink
    const waterFar = this.world.drinkDist[this.tileOf(p)] / 20;
    if (p.hydration < 0.55 + waterFar) options.push([Act.Drink, (1.1 - p.hydration + waterFar) * 2]);
    // eat
    if (frac < seekAt) {
      const urgency = 0.6 + (seekAt - frac) * 3 + (p.reserve <= 0 ? 1 : 0);
      const fedByParent = this.isInfant(p) && [p.mother, p.father].some(id => { const q = this.byId.get(id); return !!q && this.dist(this.tileOf(q), this.tileOf(p)) < 4; });
      if (p.invFood > 0.2 || (st.store.food > 0.5 && (!this.isInfant(p) || fedByParent))) options.push([Act.Eat, urgency]);
      else if (worker || age > 5) options.push([Act.Forage, urgency]);
    }
    // sleep
    const sleepy = 1 - p.energy;
    options.push([Act.Sleep, night ? 0.6 + sleepy - this.tr(p, tNight) * 0.25 : sleepy * sleepy * 1.6]);
    if (worker) {
      const ind = 0.45 + 0.5 * this.tr(p, tInd) + 0.15 * this.tr(p, tAmb);
      const foodDays = st.store.food / Math.max(1, st.members.length);
      // planners stock up for winter: the store they aim for grows with planning aptitude
      const winterSoon = this.dayOfYear > 120 && this.dayOfYear < 300;
      const wantDays = 40 + 120 * this.tr(p, tPlan);
      const planBoost = winterSoon && foodDays < wantDays ? 0.2 + this.tr(p, tPlan) * 0.5 : 0;
      const shortage = foodDays < 5 ? 0.5 : foodDays < 15 ? 0.25 : 0;
      const nightPen = night ? 0.6 - this.tr(p, tNight) * 0.4 : 0;
      let job = p.job;
      if (job === Job.Warrior || job === Job.Soldier) {
        if ((p.raidCd ?? 0) < this.tick && p.health > p.maxHealth * 0.6 && this.raidTarget(p) >= 0) options.push([Act.Raid, 0.75 + 0.4 * this.tr(p, tAggr) - nightPen * 0.5]);
      }
      if (job === Job.Warrior) job = Job.Gatherer;
      if (job === Job.Farmer && !this.farmWork(p, st, true)) job = Job.Gatherer;
      if (job === Job.Builder && !this.buildWork(st)) job = Job.Woodcutter;
      if (job === Job.Woodcutter && st.store.wood > 60) job = Job.Gatherer;
      if (job === Job.Healer && !this.patient(p, st)) job = this.workplace(st, Job.Scholar, this.tileOf(p)) >= 0 ? Job.Scholar : Job.Gatherer;
      if ((job === Job.Scholar || job === Job.Crafter || job === Job.Merchant) && this.workplace(st, job, this.tileOf(p)) < 0) job = Job.Gatherer;
      // soldiers drill at the barracks or fort if there is one, otherwise walk the borders
      if (job === Job.Soldier) { const drill = this.workplace(st, Job.Soldier, this.tileOf(p)); job = drill >= 0 && this.rng.behavior.chance(0.5) ? Job.Soldier : (-1 as any); }
      const workAct = job === (-1 as any) ? Act.Patrol : job === Job.Soldier ? Act.Train : job === Job.Farmer ? Act.Farm : job === Job.Builder ? Act.Build : job === Job.Woodcutter ? Act.Chop
        : job === Job.Scholar ? Act.Study : job === Job.Crafter ? Act.Craft : job === Job.Healer ? Act.Heal : job === Job.Merchant ? Act.Trade : Act.Forage;
      // a full granary means less urgency to gather (industrious people keep at it anyway)
      const glut = workAct === Act.Forage ? (foodDays > 240 ? 0.2 : foodDays > 140 ? 0.5 : 1) : 1;
      options.push([workAct, ind * 0.7 * (glut + (1 - glut) * this.tr(p, tInd) * 0.6) + planBoost + (workAct === Act.Forage ? shortage : shortage * 0.3) - nightPen]);
      if (workAct !== Act.Forage) options.push([Act.Forage, shortage + planBoost * 0.5 - nightPen]);
      if ((job === Job.Gatherer || shortage > 0) && this.civs[p.civ].techs.includes('stone_tools') && findGame(this, p, 14))
        options.push([Act.Hunt, ind * 0.7 * glut + shortage + 0.15 * this.tr(p, tCour) + 0.1 * this.tr(p, tAgi) - nightPen]);
      if (p.invFood > 0.5 || p.invWood > 0.5) options.push([Act.Deposit, 0.5 + Math.min(0.6, (p.invFood + p.invWood) / 12)]);
      if (r.chance(0.1)) options.push([Act.Explore, this.tr(p, tCur) * 0.45 + this.tr(p, tRisk) * 0.1 - nightPen]);
    } else {
      options.push([Act.Play, 0.35]);
    }
    // family & social
    if (adult) {
      // dumped because of a decree: finding a new partner comes first
      if (p.partner < 0 && (p.reboundUntil ?? 0) > this.tick && !this.barred(p)) options.push([Act.SeekPartner, 2]);
      else if (p.partner < 0 && p.urge > this.cfg.reproduction.urgeThreshold && !this.barred(p)) options.push([Act.SeekPartner, p.urge * (0.3 + 0.7 * this.tr(p, tDrive)) + 0.1 * this.tr(p, tSoc)]);
      if (p.partner >= 0 && p.urge > this.cfg.reproduction.urgeThreshold) options.push([Act.Family, p.urge * (0.35 + 0.75 * this.tr(p, tDrive))]);
      const kid = this.needyChild(p);
      if (kid) options.push([Act.CareChild, 0.5 + 1.1 * this.tr(p, tPar) + (1 - kid.reserve / Math.max(0.01, this.maxReserve(kid))) * 0.5]);
      else if (this.tr(p, tEmp) > 0.55) {
        const orphan = this.needyOrphan(p, st);
        if (orphan) options.push([Act.CareChild, 0.2 + 0.9 * (this.tr(p, tEmp) - 0.4)]);
      }
      options.push([Act.Socialize, (0.1 + 0.4 * this.tr(p, tSoc)) * (1 - p.social) - (night ? 0.2 : 0)]);
      options.push([Act.Pray, 0.25 * this.tr(p, tSpi) * (1.2 - p.happiness)]);
    }
    // raiders nearby: the brave defend, the rest run
    if ((st.alarmUntil ?? 0) > this.tick) {
      if (adult && p.health > p.maxHealth * 0.4 && this.nearestEnemy(p, p.job === Job.Soldier ? 16 : 10)) options.push([Act.Fight, 0.5 + 1.2 * this.tr(p, tCour) + 0.4 * this.tr(p, tAggr) + (p.job === Job.Soldier ? 1.5 : 0)]);
      options.push([Act.Flee, 0.4 + (1 - this.tr(p, tCour)) * 1.0 + (adult ? 0 : 0.6)]);
    }
    options.push([Act.Rest, 0.12 + (1 - this.tr(p, tInd)) * 0.15]);
    let best = Act.Rest, bestS = -Infinity;
    for (const [a, s] of options) { const v = s + noise(); if (v > bestS) { bestS = v; best = a; } }
    this.start(p, best);
  }

  needyChild(p: Person): Person | null {
    let best: Person | null = null, bf = 0.5;
    for (const cid of p.children) {
      const ch = this.byId.get(cid);
      if (!ch || !this.isInfant(ch)) continue;
      const f = ch.reserve / Math.max(0.01, this.maxReserve(ch));
      if (f < bf) { bf = f; best = ch; }
    }
    return best;
  }
  needyOrphan(p: Person, st: Settlement): Person | null {
    for (let k = 0; k < 3; k++) {
      const id = st.members[this.rng.behavior.int(st.members.length)];
      const ch = this.byId.get(id);
      if (!ch || !this.isInfant(ch)) continue;
      if (this.byId.has(ch.mother) || this.byId.has(ch.father)) continue;
      if (ch.reserve / this.maxReserve(ch) < 0.4) return ch;
    }
    return null;
  }

  start(p: Person, a: Act) {
    const st = this.settlements[p.settlement], w = this.world;
    p.act = a; p.stuck = 0; p.stand = -1; p.target = -1; p.workSite = -1;
    switch (a) {
      case Act.Drink: { const d = w.drinkAt[this.tileOf(p)]; p.stand = d >= 0 ? d : this.randomNear(st.center, 3); p.actTicks = 6; break; }
      case Act.Eat: p.stand = p.invFood > 0.2 ? -1 : this.mealSpot(p, st); p.actTicks = 6; break;
      case Act.Sleep: { const bed = p.home >= 0 ? this.buildings[p.home].tile : this.randomNear(st.center, 3); p.stand = this.dist(bed, this.tileOf(p)) > 8 ? -1 : bed; } p.actTicks = 2 + Math.round(this.tr(p, tSleep) * 1.5); break;
      case Act.Forage: {
        const t = this.findResource(p, 'food');
        if (t < 0) { p.act = Act.Wander; p.stand = this.randomNear(st.center, 12); p.actTicks = 3; break; }
        p.target = t; p.stand = this.standFor(t); p.actTicks = 14; break;
      }
      case Act.Chop: {
        if (this.eff(p.civ).quarry && this.stoneNeed(st) > 0 && (st.store.wood > 40 || this.rng.behavior.chance(0.4))) {
          const q = this.findStone(p);
          if (q >= 0) { p.act = Act.Quarry; p.target = q; p.stand = q; p.actTicks = 14; break; }
        }
        const t = this.findResource(p, 'wood');
        if (t < 0) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = t; p.stand = t; p.actTicks = 14; break;
      }
      case Act.Deposit: p.stand = this.storeSpot(p, st); p.actTicks = 10; break;
      case Act.Build: {
        const b = this.buildWork(st);
        if (!b) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.workSite = b.id; p.stand = b.tile; p.actTicks = 10; break;
      }
      case Act.Farm: {
        const b = this.farmWork(p, st, false);
        if (!b) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.workSite = b.id; p.stand = b.tile; p.actTicks = 8; break;
      }
      case Act.Study: case Act.Craft: case Act.Trade: {
        const job = a === Act.Study ? Job.Scholar : a === Act.Craft ? Job.Crafter : Job.Merchant;
        const t = this.workplace(st, job, this.tileOf(p));
        if (t < 0) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.stand = this.randomNear(t, 1); p.actTicks = 8; break;
      }
      case Act.Patrol: p.stand = this.patrolSpot(p, st); p.actTicks = 6; break;
      case Act.Train: {
        const t = this.workplace(st, Job.Soldier, this.tileOf(p));
        if (t < 0) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.stand = this.randomNear(t, 1); p.actTicks = 8; break;
      }
      case Act.Heal: {
        const q = this.patient(p, st);
        if (!q) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = q.id; p.stand = this.tileOf(q); p.actTicks = 6; break;
      }
      case Act.CareChild: {
        const kid = this.needyChild(p) ?? this.needyOrphan(p, st);
        if (!kid) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = kid.id; p.stand = (p.invFood > 0.3) ? this.tileOf(kid) : this.mealSpot(p, st); p.actTicks = 8; break;
      }
      case Act.Family: p.stand = p.home >= 0 ? this.buildings[p.home].tile : this.randomNear(st.center, 4); p.actTicks = 4; break;
      case Act.SeekPartner: p.stand = this.randomNear(st.center, 6); p.actTicks = 4; break;
      case Act.Socialize: {
        const fid = p.friends.length && this.rng.behavior.chance(0.6) ? p.friends[this.rng.behavior.int(p.friends.length)] : st.members[this.rng.behavior.int(st.members.length)];
        const f = this.byId.get(fid);
        p.target = f && f !== p ? f.id : -1; p.stand = f ? this.tileOf(f) : this.randomNear(st.center, 5); p.actTicks = 3; break;
      }
      case Act.Explore: {
        // the curious, once their people can build boats, may sail off to see what lies across the water
        const lvl = this.boatLevel(p.civ);
        if (lvl && this.isAdult(p) && this.rng.behavior.chance(0.08 + 0.35 * this.tr(p, tCur) * this.tr(p, tCur) + 0.1 * this.tr(p, tRisk))) {
          const t = this.voyageTarget(p);
          if (t >= 0) { p.stand = this.randomNear(t, 3); p.actTicks = 60; break; }
        }
        p.stand = this.randomNear(this.tileOf(p), 18 + Math.round(this.tr(p, tCur) * 14)); p.actTicks = 6; break;
      }
      case Act.Play: p.stand = this.randomNear(p.home >= 0 ? this.buildings[p.home].tile : st.center, 4); p.actTicks = 2; break;
      case Act.Raid: {
        const t = this.raidTarget(p);
        if (t < 0) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = t; p.stand = this.randomNear(this.settlements[t].center, 2); p.actTicks = 30; p.siege = undefined;
        // a walled village with its gates shut: march to the nearest gate and break it down first
        const sp = this.siegePoint(p, this.settlements[t]);
        if (sp) { p.siege = sp[0]; p.stand = sp[1]; p.actTicks = 60; }
        // lookouts in a watchtower see raiders coming
        const tgt = this.settlements[t];
        if (tgt.buildings.some(id => this.buildings[id].type === 'watchtower' && this.buildings[id].complete)) tgt.alarmUntil = Math.max(tgt.alarmUntil ?? 0, this.tick + 24);
        break;
      }
      case Act.Fight: {
        const e = this.nearestEnemy(p, 10);
        if (!e) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = e.id; p.stand = this.tileOf(e); p.actTicks = 6; break;
      }
      case Act.Flee: p.stand = this.randomNear(st.center, 9); p.actTicks = 4; break;
      case Act.Hunt: {
        const a = findGame(this, p, 14);
        if (!a) { p.act = Act.Rest; p.actTicks = 1; break; }
        p.target = a.id; p.stand = Math.floor(a.y) * w.w + Math.floor(a.x); p.actTicks = 10; break;
      }
      case Act.Pray: case Act.Rest: default: p.actTicks = 1; break;
    }
  }

  // ---------- walls and sieges ----------
  static GATE_HP = [0, 60, 160];
  /** Raise a ring of wall around the village with gates at roads, buildings and the four compass points. */
  buildWall(st: Settlement, level: 1 | 2) {
    this.clearWall(st);
    const w = this.world, cx = this.tx(st.center), cy = this.ty(st.center);
    const R = Math.max(5, Math.min(12, Math.round(3 + Math.sqrt(st.members.length) * 0.7)));
    const tiles: number[] = [], gates: Record<number, number> = {};
    for (let y = cy - R - 1; y <= cy + R + 1; y++) for (let x = cx - R - 1; x <= cx + R + 1; x++) {
      if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue;
      if (Math.abs(Math.hypot(x - cx, y - cy) - R) > 0.5) continue;
      const i = y * w.w + x;
      if (!isWalkable(w, i) || w.wall[i]) continue; // water and cliffs need no wall; don't cross another village's
      tiles.push(i);
      if (w.building[i] >= 0 || this.road[i]) gates[i] = Sim.GATE_HP[level];
    }
    // fill diagonal steps so the wall is solid edge to edge (pieces touch side by side, not just at corners)
    const inRing = new Set(tiles);
    for (const i of [...tiles]) for (const [dx, dy] of [[1, -1], [1, 1]]) {
      const j = i + dy * w.w + dx; if (!inRing.has(j)) continue;
      const a = i + dx, b = i + dy * w.w; if (inRing.has(a) || inRing.has(b)) continue;
      const da = Math.abs(Math.hypot(this.tx(a) - cx, this.ty(a) - cy) - R), db = Math.abs(Math.hypot(this.tx(b) - cx, this.ty(b) - cy) - R);
      for (const f of da <= db ? [a, b] : [b, a]) if (isWalkable(w, f) && !w.wall[f]) { tiles.push(f); inRing.add(f); if (w.building[f] >= 0 || this.road[f]) gates[f] = Sim.GATE_HP[level]; break; }
    }
    // make sure there's a way in and out on every side
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      let best = -1, bd = Infinity;
      for (const i of tiles) { const d = Math.hypot(this.tx(i) - (cx + dx * R), this.ty(i) - (cy + dy * R)); if (d < bd) { bd = d; best = i; } }
      if (best >= 0 && bd < 2 && gates[best] === undefined) gates[best] = Sim.GATE_HP[level];
    }
    for (const i of tiles) { w.wall[i] = gates[i] !== undefined ? 2 : 1; w.wallCiv[i] = st.civ; }
    this.pathCache.clear();
    st.wall = { level, tiles, gates };
  }
  clearWall(st: Settlement) {
    if (!st.wall) return;
    for (const i of st.wall.tiles) if (this.world.wallCiv[i] === st.civ || this.world.wallCiv[i] < 0) { this.world.wall[i] = 0; this.world.wallCiv[i] = -1; }
    st.wall = undefined; this.pathCache.clear();
  }
  /** Is this settlement's wall closed all the way round (no broken gate)? */
  wallIntact(st: Settlement): boolean { return !!st.wall && Object.values(st.wall.gates).every(hp => hp > 0); }
  /** Daily: broken and battered gates are mended when no raiders are about; conquered walls change hands. */
  wallDaily(st: Settlement) {
    const wl = st.wall; if (!wl) return;
    const max = Sim.GATE_HP[wl.level];
    if ((st.alarmUntil ?? 0) > this.tick) return;
    for (const k of Object.keys(wl.gates)) {
      const i = +k, hp = wl.gates[i];
      if (hp >= max) continue;
      wl.gates[i] = Math.min(max, hp + max * 0.06);
      if (hp <= 0 && wl.gates[i] >= max * 0.5) { this.world.wall[i] = 2; this.pathCache.clear(); this.logEvent(st.civ, 'gate_mended', `The broken gate of ${st.name} is rebuilt.`, false); }
    }
    for (const i of wl.tiles) if (this.world.wallCiv[i] !== st.civ) { this.world.wallCiv[i] = st.civ; this.pathCache.clear(); }
  }
  /** The nearest gate of a walled enemy settlement still standing, and a tile just outside it to attack from. */
  siegePoint(p: Person, st: Settlement): [number, number] | null {
    const wl = st.wall; if (!wl || this.wallIntact(st) === false) return null;
    const me = this.tileOf(p), cx = this.tx(st.center), cy = this.ty(st.center), w = this.world;
    if (Math.hypot(this.tx(me) - cx, this.ty(me) - cy) < Math.hypot(this.tx(wl.tiles[0]) - cx, this.ty(wl.tiles[0]) - cy) - 0.5) return null; // already inside
    let best: [number, number] | null = null, bd = Infinity;
    for (const k of Object.keys(wl.gates)) {
      const g = +k, gx = this.tx(g), gy = this.ty(g);
      const len = Math.hypot(gx - cx, gy - cy) || 1;
      const ox = Math.round(gx + (gx - cx) / len * 1.5), oy = Math.round(gy + (gy - cy) / len * 1.5), o = oy * w.w + ox;
      if (ox < 0 || oy < 0 || ox >= w.w || oy >= w.h || !isWalkable(w, o) || w.wall[o]) continue;
      const d = this.dist(o, me); if (d < bd) { bd = d; best = [g, o]; }
    }
    return best;
  }

  /** Share of a settlement's adults kept as full-time soldiers in peacetime: none for small or peaceful
   *  peoples, more for aggressive ones, and more after being raided or with a strong, unfriendly neighbour. */
  militaryShare(st: Settlement, members: Person[]): number {
    if (members.length < 20) return 0;
    const adults = members.filter(p => this.isAdult(p)); if (!adults.length) return 0;
    const aggr = adults.reduce((a, p) => a + this.tr(p, tAggr), 0) / adults.length;
    const civ = this.civs[st.civ];
    let share = Math.max(0, aggr - 0.38) * 0.15;
    const year = this.cfg.daysPerYear * this.cfg.ticksPerDay;
    if (civ.lastAttacked !== undefined && this.tick - civ.lastAttacked < 3 * year) share += 0.05;
    if (enemiesOf(this, st.civ).length) share += 0.04;
    const mine = strength(this, st.civ);
    for (const r of Object.values(this.relations) as any[]) {
      if (!r.contact || r.state === 'ally' || (r.a !== st.civ && r.b !== st.civ)) continue;
      const other = r.a === st.civ ? r.b : r.a;
      if (this.civs[other]?.alive && strength(this, other) > mine * 1.3) { share += 0.03; break; }
    }
    return Math.min(0.15, share);
  }
  /** A spot on the edge of this settlement's land for a soldier to walk to. */
  patrolSpot(p: Person, st: Settlement): number {
    const w = this.world, cx = this.tx(st.center), cy = this.ty(st.center), r = this.rng.behavior;
    const ang = r.next() * Math.PI * 2; let last = st.center;
    for (let d = 2; d < 22; d++) {
      const x = Math.round(cx + Math.cos(ang) * d), y = Math.round(cy + Math.sin(ang) * d);
      if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) break;
      const i = y * w.w + x;
      if (w.owner[i] !== st.civ || !isWalkable(w, i)) break;
      last = i;
    }
    return last;
  }

  /** Someone in this settlement who needs a healer: the sickest or most hurt within reach. */
  patient(p: Person, st: Settlement): Person | null {
    let best: Person | null = null, bs = 0; const me = this.tileOf(p);
    for (const id of st.members) {
      const q = this.byId.get(id); if (!q || q === p || q.health <= 0) continue;
      const need = (q.sick > 0 ? 0.5 : 0) + (1 - q.health / q.maxHealth);
      if (need < 0.25) continue;
      const sc = need - this.dist(this.tileOf(q), me) * 0.01;
      if (sc > bs) { bs = sc; best = q; }
    }
    return best;
  }

  /** Where to drop off a load: the nearest finished granary, otherwise a spot around the fire (not on it). */
  storeSpot(p: Person, st: Settlement): number {
    const me = this.tileOf(p); let best = -1, bd = Infinity;
    for (const id of st.buildings) { const b = this.buildings[id]; if (b.type !== 'granary' || !b.complete) continue; const d = this.dist(b.tile, me); if (d < bd) { bd = d; best = b.tile; } }
    return best >= 0 ? best : this.randomNear(st.center, 2);
  }
  /** Where to eat from the stores: at home if it's not far, otherwise by the stores. */
  mealSpot(p: Person, st: Settlement): number {
    if (p.home >= 0) { const h = this.buildings[p.home].tile; if (this.dist(h, this.tileOf(p)) <= 14) return h; }
    return this.storeSpot(p, st);
  }

  randomNear(c: number, r: number): number {
    const w = this.world, rng = this.rng.behavior;
    for (let k = 0; k < 10; k++) {
      const x = this.tx(c) + rng.int(2 * r + 1) - r, y = this.ty(c) + rng.int(2 * r + 1) - r;
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const i = y * w.w + x;
      if (isWalkable(w, i) && w.landmass[i] === w.landmass[c]) return i;
    }
    return c;
  }

  findResource(p: Person, kind: 'food' | 'wood'): number {
    const w = this.world, cw = this.cw, st = this.settlements[p.settlement];
    const home = st.center;
    const famine = kind === 'food' && st.store.food < st.members.length * 2 ? 1.5 : 1;
    const range = famine * (kind === 'food' ? 3.5 : 3) * (0.7 + 0.6 * this.tr(p, tRisk) + 0.3 * this.tr(p, tCur) + 0.2 * this.tr(p, tCour));
    const hx = this.tx(home) / CH, hy = this.ty(home) / CH;
    const val = kind === 'food' ? this.chFood : this.chWood, bestOf = kind === 'food' ? this.chFoodBest : this.chWoodBest;
    let best = -1, bs = 0;
    const R = Math.ceil(range);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const cx = Math.floor(hx) + dx, cy = Math.floor(hy) + dy;
      if (cx < 0 || cy < 0 || cx >= cw || cy >= cw) continue;
      const c = cy * cw + cx, bi = bestOf[c];
      if (bi < 0) continue;
      const stand = this.standFor(bi);
      if (stand < 0 || w.landmass[stand] !== w.landmass[home]) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > range) continue;
      const s = val[c] / (1 + d * 1.2) * (0.85 + this.rng.behavior.next() * 0.3);
      if (s > bs) { bs = s; best = c; }
    }
    if (best < 0) return -1;
    const t = this.bestInChunk(bestOf[best], kind);
    if (t >= 0) this.claim[t] = this.tick + 10;
    return t;
  }

  bestInChunk(i: number, kind: 'food' | 'wood'): number {
    const w = this.world, cx = Math.floor(this.tx(i) / CH) * CH, cy = Math.floor(this.ty(i) / CH) * CH;
    let best = -1, bv = kind === 'food' ? 0.3 : 1;
    for (let y = cy; y < Math.min(w.h, cy + CH); y++) for (let x = cx; x < Math.min(w.w, cx + CH); x++) {
      const j = y * w.w + x;
      if (w.building[j] >= 0 || w.wall[j] === 1) continue; // nothing to gather under a wall
      const v = (kind === 'food' ? w.food[j] : w.wood[j]) * (this.claim[j] > this.tick ? 0.15 : 1);
      if (v > bv && this.standFor(j) >= 0) { bv = v; best = j; }
    }
    return best;
  }

  /** The building type being worked on: its own type for new sites, the target for upgrades. */
  workType(b: Building) { return b.upgrade ?? b.type; }
  buildWork(st: Settlement): Building | null {
    for (const id of st.buildings) {
      const b = this.buildings[id];
      if ((b.complete && !b.upgrade) || b.type === 'farm') continue;
      const cost = BUILDINGS[this.workType(b)].cost;
      const ok = Object.entries(cost).every(([k, v]) => (b.delivered[k] || 0) >= (v as number) || (st.store as any)[k] >= (v as number) - (b.delivered[k] || 0));
      if (ok) return b;
    }
    return null;
  }
  stoneNeed(st: Settlement) {
    let need = 0;
    for (const id of st.buildings) { const b = this.buildings[id]; if (b.upgrade) need += (BUILDINGS[b.upgrade].cost.stone || 0) - (b.delivered.stone || 0); }
    if (this.knows(this.civs[st.civ], 'masonry')) need = Math.max(need, 40);
    return need - st.store.stone;
  }
  findStone(p: Person): number {
    const st = this.settlements[p.settlement], w = this.world;
    let c = this.stoneCache[st.id];
    if (!c || this.day - c.day > 30) {
      const tiles: number[] = [];
      const cx = this.tx(st.center), cy = this.ty(st.center), R = 28;
      for (let y = Math.max(0, cy - R); y < Math.min(w.h, cy + R); y++) for (let x = Math.max(0, cx - R); x < Math.min(w.w, cx + R); x++) {
        const i = y * w.w + x;
        if (w.deposit[i] === 1 && w.depositAmt[i] > 0 && isWalkable(w, i) && w.landmass[i] === w.landmass[st.center]) tiles.push(i);
      }
      tiles.sort((a, b) => this.dist(a, st.center) - this.dist(b, st.center) || a - b);
      c = this.stoneCache[st.id] = { day: this.day, tiles: tiles.slice(0, 40) };
    }
    for (const t of c.tiles) if (w.depositAmt[t] > 0) return t;
    return -1;
  }

  farmWork(p: Person, st: Settlement, check: boolean): Building | null {
    const doy = this.dayOfYear;
    const plots = st.buildings.map(id => this.buildings[id]).filter(b => b.type === 'farm');
    // ripe first
    for (const b of plots) if (b.complete && b.stage === 2) return b;
    const sowSeason = (tile: number) => this.effTemp(tile) >= 7 && (doy < 200 || this.world.temperature[tile] > 20);
    for (const b of plots) if (!b.complete) return b;
    const foodDays = st.store.food / Math.max(1, st.members.length);
    // with the stores full, fields are left fallow rather than sown
    if (foodDays < 300) for (const b of plots) if (b.complete && b.stage === 0 && sowSeason(b.tile)) return b;
    // make a new plot if under target
    const perPlot = this.cfg.farm.yield * this.sEff(st.id).farmYield * 0.75;
    // (a people keeps some fields going until it has most of a year's food put by: one good harvest isn't a safe winter)
    const target = foodDays > 300 ? 0 : Math.min(120, Math.ceil(st.members.length * 250 / perPlot) + 2);
    if (plots.length < target && sowSeason(st.center) && this.knows(this.civs[st.civ], 'agriculture') && st.members.length >= this.cfg.settlement.farmMinPopulation
      && !((st.noFarmSiteUntil ?? 0) > this.day)) {
      if (check) return {} as Building;
      const site = this.findSite(st, 'farm');
      // no room for another field: stop looking for a few days so farmers gather food instead of trying again and again
      if (site < 0) st.noFarmSiteUntil = this.day + FARM_SITE_RETRY_DAYS;
      if (site >= 0) {
        const b = this.placeBuilding('farm', site, st.civ, st.id);
        if (!this.milestones['farm' + st.civ]) { this.milestones['farm' + st.civ] = true; this.logEvent(st.civ, 'agriculture', `${p.name} plants the first farm of ${this.civs[st.civ].name}.`, true, p.id); }
        return b;
      }
    }
    return null;
  }

  /** Move toward p.stand along a cached path (A* only when the straight line is blocked). Returns true on arrival. */
  moveToward(p: Person): boolean {
    if (p.stand < 0) return true;
    const w = this.world;
    // gates open for their own people and anyone not at war with them
    setGateRule(wc => wc === p.civ || !atWar(this, p.civ, wc));
    if (p.pathFor !== p.stand) {
      const here = this.tileOf(p);
      p.pathFor = p.stand;
      if (p.voyage?.phase === 1) p.voyage.to = p.stand; // mid-sea: keep sailing, then head for the new goal
      else if (w.landmass[here] < 0 && w.terrain[here] !== T.River && TERRAIN[w.terrain[here]].water) {
        // somehow standing in the water: wade to the nearest shore and think again
        let best = -1, bd = Infinity;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const i = here + dy * w.w + dx; if (i >= 0 && i < w.landmass.length && w.landmass[i] >= 0 && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = i; } }
        if (best >= 0) { p.x = this.tx(best) + 0.5; p.y = this.ty(best) + 0.5; }
        p.pathFor = -1; p.voyage = undefined; return false;
      } else {
        p.voyage = undefined;
        if (here === p.stand || lineClear(w, here, p.stand)) p.path = [];
        else {
          // a different landmass can't be walked to: skip the (expensive, doomed) search and plan a boat trip
          const otherLand = w.landmass[here] >= 0 && w.landmass[p.stand] >= 0 && w.landmass[here] !== w.landmass[p.stand];
          // a goal on a wall (or behind a gate closed to them), or one that recently proved unreachable, isn't searched for again
          const blocked = !otherLand && (!passable(w, p.stand) || (this.pathFail.get(p.stand) ?? -1) > this.tick);
          if (blocked) { p.path = []; p.stuck = 99; p.actTicks = 0; p.act = Act.Idle; return false; }
          const found = otherLand ? null : this.cachedPath(p.civ, here, p.stand);
          if (!found && !otherLand) { if (this.pathFail.size > 4000) this.pathFail.clear(); this.pathFail.set(p.stand, this.tick + this.cfg.ticksPerDay); }
          if (found) p.path = found;
          else {
            // across the water? take a boat if this people can build one that reaches
            const v = this.planVoyage(p.civ, here, p.stand);
            if (!v) { p.path = []; p.stuck = 99; p.actTicks = 0; p.act = Act.Idle; return false; } // unreachable
            p.voyage = { launch: v.launch, land: v.land, phase: 0, to: p.stand };
            p.path = here === v.launch ? [] : (this.cachedPath(p.civ, here, v.launch) ?? []);
            p.actTicks = Math.max(p.actTicks, 40);
          }
        }
      }
    }
    if (p.voyage) return this.moveVoyage(p);
    const child = !this.canWork(p);
    let budget = this.eff(p.civ).move * this.cfg.move.baseTilesPerTick * (0.6 + 0.8 * this.tr(p, tSpd)) * (0.9 + 0.2 * this.tr(p, tMet)) * (child ? 0.7 : 1) * (p.energy < 0.1 ? 0.6 : 1);
    for (let guard = 0; guard < 64 && budget > 0; guard++) {
      const goal = p.path.length ? p.path[0] : p.stand;
      const tx = this.tx(goal) + 0.5, ty = this.ty(goal) + 0.5;
      const dx = tx - p.x, dy = ty - p.y, d = Math.sqrt(dx * dx + dy * dy);
      const here = this.tileOf(p);
      const cost = this.road[here] ? 0.7 : Math.min(4, TERRAIN[w.terrain[here]].moveCost);
      const reach = budget / cost;
      if (d <= reach) {
        p.x = tx; p.y = ty; budget -= d * cost;
        if (p.trail) p.trail.push(p.x, p.y);
        const at = this.tileOf(p); if (this.traffic[at] < 60000) this.traffic[at] += 1;
        if (p.path.length) p.path.shift(); else return true;
      } else {
        p.x += dx / d * reach; p.y += dy / d * reach; budget = 0;
        if (p.trail) p.trail.push(p.x, p.y);
      }
    }
    return false;
  }

  /** Paths already found, by start, goal and traveller's people. A path depends only on the terrain, the walls and gates,
   * and (for gates) who is at war: every change to those clears this cache, and while terrain edits are still waiting
   * to be applied it isn't used. Callers get their own copy, since they consume it. */
  pathCache = new Map<number, number[] | null>();
  cachedPath(civ: number, from: number, to: number): number[] | null {
    const w = this.world;
    if (this.terrainDirty.size) return findPath(w, from, to);
    const key = (from * w.w * w.h + to) * 64 + civ;
    let r = this.pathCache.get(key);
    if (r === undefined) {
      r = findPath(w, from, to);
      if (this.pathCache.size > 60000) this.pathCache.clear();
      this.pathCache.set(key, r);
    }
    return r ? r.slice() : null;
  }

  // ---------- seafaring ----------
  /** 0 none, 1 rafts (fishing), 2 sailboats (navigation), 3 steamships (steam power). */
  boatLevel(civ: number): number { const t = this.civs[civ].techs; return t.includes('steam_power') ? 3 : t.includes('navigation') ? 2 : t.includes('fishing') ? 1 : 0; }
  static BOAT_RANGE = [0, 13, 48, 400];
  static BOAT_SPEED = [0, 1.0, 1.6, 2.6];
  coastCache = new Map<number, number[]>();
  /** Land tiles of a landmass that touch water (where boats can be launched or beached). */
  coastOf(lm: number): number[] {
    let c = this.coastCache.get(lm); if (c) return c;
    const w = this.world, W = w.w; c = [];
    for (let i = 0; i < w.landmass.length; i++) if (w.landmass[i] === lm) {
      for (const n of [i - 1, i + 1, i - W, i + W]) if (n >= 0 && n < w.landmass.length && TERRAIN[w.terrain[n]].water && w.terrain[n] !== T.River) { c.push(i); break; }
    }
    this.coastCache.set(lm, c); return c;
  }
  /** Is the straight line between two coast tiles open water all the way (no other land in between)? */
  seaLine(a: number, b: number): boolean {
    const w = this.world, ax = this.tx(a) + 0.5, ay = this.ty(a) + 0.5, bx = this.tx(b) + 0.5, by = this.ty(b) + 0.5;
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let k = 1; k < steps; k++) {
      const i = Math.floor(ay + (by - ay) * k / steps) * w.w + Math.floor(ax + (bx - ax) * k / steps);
      if (i === a || i === b) continue;
      if (!TERRAIN[w.terrain[i]].water) return false;
    }
    return true;
  }
  seaReach = new Map<string, boolean>();
  /** Can this people's boats get from one landmass to another at all? (cached; cheap enough for every decision) */
  canSail(civ: number, from: number, to: number): boolean {
    const w = this.world, la = w.landmass[from], lb = w.landmass[to], lvl = this.boatLevel(civ);
    if (la < 0 || lb < 0 || la === lb || !lvl) return false;
    const k = lvl + ':' + la + ':' + lb; let v = this.seaReach.get(k);
    if (v === undefined) {
      // any crossing at all between the two coastlines (never depends on who asked first)
      const range = Sim.BOAT_RANGE[lvl];
      let A = this.coastOf(la), B = this.coastOf(lb);
      if (A.length > B.length) [A, B] = [B, A];
      v = false;
      const step = Math.max(1, Math.floor(A.length / 300)), stepB = Math.max(1, Math.floor(B.length / 600));
      for (let i = 0; i < A.length && !v; i += step) for (let j = 0; j < B.length; j += stepB) {
        if (this.dist(A[i], B[j]) <= range && this.seaLine(A[i], B[j])) { v = true; break; }
      }
      this.seaReach.set(k, v);
    }
    return v;
  }
  /** The best launch and landing points for crossing from one landmass to another, within boat range. */
  /** The k tiles of a list nearest to a tile, nearest first (ties by tile index): the same as sorting the whole list
   * by that order and taking the first k, without copying or sorting the list. */
  nearestTiles(list: number[], to: number, k: number): number[] {
    const W = this.world.w, tx = to % W, ty = Math.floor(to / W);
    const outT: number[] = [], outD: number[] = [];
    for (let j = 0; j < list.length; j++) {
      const t = list[j], dx = (t % W) - tx, dy = Math.floor(t / W) - ty, d = Math.sqrt(dx * dx + dy * dy);
      let i = outT.length;
      if (i === k) { const ld = outD[k - 1]; if (d > ld || (d === ld && t > outT[k - 1])) continue; i--; }
      else { outT.push(t); outD.push(d); }
      while (i > 0 && (outD[i - 1] > d || (outD[i - 1] === d && outT[i - 1] > t))) { outT[i] = outT[i - 1]; outD[i] = outD[i - 1]; i--; }
      outT[i] = t; outD[i] = d;
    }
    return outT;
  }
  voyageCache = new Map<string, { launch: number; land: number } | null>();
  planVoyage(civ: number, from: number, to: number): { launch: number; land: number } | null {
    const w = this.world, la = w.landmass[from], lb = w.landmass[to];
    if (la < 0 || lb < 0 || la === lb) return null;
    const lvl = this.boatLevel(civ), range = Sim.BOAT_RANGE[lvl]; if (!range) return null;
    // the answer depends only on boat range, the two tiles and the coastlines (cleared with them in refreshTerrain)
    const key = lvl + ':' + from + ':' + to;
    const hit = this.voyageCache.get(key);
    if (hit !== undefined) return hit ? { launch: hit.launch, land: hit.land } : null;
    const A = this.nearestTiles(this.coastOf(la), to, 24);
    const Bc = this.coastOf(lb);
    let best: { launch: number; land: number } | null = null, bs = Infinity;
    for (const a of A) {
      const B = this.nearestTiles(Bc, a, 8);
      for (const b of B) {
        const sea = this.dist(a, b); if (sea > range) continue;
        const sc = this.dist(from, a) + sea * 1.5 + this.dist(b, to); if (sc >= bs) continue;
        if (!this.seaLine(a, b)) continue;
        bs = sc; best = { launch: a, land: b };
      }
    }
    if (this.voyageCache.size > 20000) this.voyageCache.clear();
    this.voyageCache.set(key, best ? { launch: best.launch, land: best.land } : null);
    return best;
  }
  /** Walk to the launch point, sail straight across, then walk on. Returns true on reaching the goal. */
  moveVoyage(p: Person): boolean {
    const v = p.voyage!, w = this.world;
    const lvl = Math.max(1, this.boatLevel(p.civ));
    let budget = this.eff(p.civ).move * this.cfg.move.baseTilesPerTick * (0.6 + 0.8 * this.tr(p, tSpd));
    for (let guard = 0; guard < 64 && budget > 0; guard++) {
      const goal = v.phase === 1 ? v.land : p.path.length ? p.path[0] : v.phase === 0 ? v.launch : v.to;
      const tx = this.tx(goal) + 0.5, ty = this.ty(goal) + 0.5;
      const dx = tx - p.x, dy = ty - p.y, d = Math.sqrt(dx * dx + dy * dy);
      const cost = v.phase === 1 ? 1 / Sim.BOAT_SPEED[lvl] : (this.road[this.tileOf(p)] ? 0.7 : Math.min(4, TERRAIN[w.terrain[this.tileOf(p)]].moveCost));
      const reach = budget / cost;
      if (d > reach) { p.x += dx / d * reach; p.y += dy / d * reach; if (p.trail) p.trail.push(p.x, p.y); return false; }
      p.x = tx; p.y = ty; budget -= d * cost; if (p.trail) p.trail.push(p.x, p.y);
      if (v.phase !== 1 && p.path.length) { p.path.shift(); continue; }
      if (v.phase === 0) { v.phase = 1; p.path = []; continue; }
      if (v.phase === 1) {
        v.phase = 2; this.discover(p, w.landmass[v.land]);
        p.path = v.land === v.to ? [] : (this.cachedPath(p.civ, v.land, v.to) ?? []);
        continue;
      }
      p.voyage = undefined; p.pathFor = p.stand; return true;
    }
    return false;
  }
  /** First footfall of a people on a landmass. */
  discover(p: Person, lm: number) {
    if (lm < 0) return;
    const c = this.civs[p.civ];
    if (!c.discovered) c.discovered = [...new Set(this.settlements.filter(s => s.civ === c.id).map(s => this.world.landmass[s.center]))];
    if (c.discovered.includes(lm)) return;
    c.discovered.push(lm);
    const size = this.coastOf(lm).length;
    if (size < 8) return; // a bare rock: noted, not celebrated
    const owners = new Set(this.settlements.filter(s => s.members.length && this.world.landmass[s.center] === lm).map(s => s.civ));
    owners.delete(c.id);
    const who = owners.size ? ` It is home to ${[...owners].map(o => this.civs[o].name).join(' and ')}.` : size < 40 ? ' A small, empty island.' : ' Wide, empty land.';
    c.knowledge += 15 + 25 * this.tr(p, tCur);
    this.lifeEvent(p, 'discovered');
    this.logEvent(c.id, 'discovery', `${p.name} of ${c.name} sails across the sea and discovers new land.${who}`, true, p.id);
  }
  /** A tile on another landmass for a curious explorer to sail to: undiscovered and near first. */
  voyageTarget(p: Person): number {
    const w = this.world, here = this.tileOf(p), lm = w.landmass[here], c = this.civs[p.civ];
    const range = Sim.BOAT_RANGE[this.boatLevel(p.civ)]; if (!range || lm < 0) return -1;
    const known = c.discovered ?? [];
    const cands: [number, number][] = [];
    for (const a of this.coastOf(lm)) if ((a * 7919 + this.tick) % 9 === 0) {
      // look outward from a sample of our own coast
      for (let k = 0; k < 12; k++) {
        const ang = this.rng.behavior.next() * Math.PI * 2, d = 3 + this.rng.behavior.next() * range;
        const x = Math.round(this.tx(a) + Math.cos(ang) * d), y = Math.round(this.ty(a) + Math.sin(ang) * d);
        if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue;
        const i = y * w.w + x, l2 = w.landmass[i];
        if (l2 < 0 || l2 === lm || !isWalkable(w, i) || this.coastOf(l2).length < 8) continue;
        cands.push([i, this.dist(here, i) - (known.includes(l2) ? 0 : 1000)]);
      }
      if (cands.length > 30) break;
    }
    if (!cands.length) return -1;
    cands.sort((x, y) => x[1] - y[1] || x[0] - y[0]);
    return cands[0][0];
  }

  perform(p: Person) {
    const st = this.settlements[p.settlement], w = this.world, r = this.rng.behavior;
    const arrived = this.moveToward(p);
    if (!p.voyage) p.actTicks--;
    if (!arrived) return;
    switch (p.act) {
      case Act.Drink: p.hydration = 1; p.actTicks = 0; break;
      case Act.Eat: this.eat(p, st); p.actTicks = 0; break;
      case Act.Sleep: p.energy = Math.min(1, p.energy + this.cfg.needs.energyPerSleepTick); if (p.energy >= 1) p.actTicks = 0; break;
      case Act.Forage: case Act.Chop: {
        const kind = p.act === Act.Forage ? 'food' : 'wood';
        const cap = (this.cfg.food.carryBase + this.cfg.food.carryStrength * this.tr(p, tStr)) * this.eff(p.civ).carry;
        const skillI = kind === 'food' ? 0 : 2;
        let tile = p.target;
        const avail = kind === 'food' ? w.food[tile] : w.wood[tile];
        if (avail < (kind === 'food' ? 0.2 : 0.5)) {
          const nt = this.bestInChunk(tile, kind);
          if (nt < 0) { p.actTicks = 0; p.act = Act.Deposit; this.start(p, Act.Deposit); return; }
          p.target = nt; p.stand = this.standFor(nt); this.claim[nt] = this.tick + 10; return;
        }
        const rate = (kind === 'food' ? this.cfg.food.gatherPerTick : this.cfg.wood.chopPerTick)
          * (0.55 + 0.45 * this.tr(p, tStr) + 0.2 * this.tr(p, tAgi) + 0.15 * this.tr(p, tDex)) * (0.7 + 0.6 * p.skills[skillI]) * this.workMul(p)
          * (kind === 'wood' ? this.pEff(p, 'chop') : this.pEff(p, 'gather') * (TERRAIN[w.terrain[tile]].water ? this.pEff(p, 'fish') : 1));
        const carried = kind === 'food' ? p.invFood : p.invWood;
        // wild food: each unit taken from the land feeds forageYield units' worth (see food.forageYield)
        const yieldK = kind === 'food' ? (this.cfg.food as any).forageYield ?? 1 : 1;
        const got = Math.min(avail, rate, (cap - carried) / yieldK);
        if (kind === 'food') { w.food[tile] -= got; p.invFood += got * yieldK; this.ledger.foodHarvested += got * yieldK; }
        else {
          const wasDense = w.wood[tile] > TERRAIN[w.terrain[tile]].woodMax * 0.5;
          w.wood[tile] -= got; p.invWood += got; this.ledger.woodChopped += got;
          if (wasDense !== w.wood[tile] > TERRAIN[w.terrain[tile]].woodMax * 0.5) this.dirty.add(tile);
        }
        const c = ((this.ty(tile) / CH) | 0) * this.cw + ((this.tx(tile) / CH) | 0);
        if (kind === 'food') this.chFood[c] = Math.max(0, this.chFood[c] - got); else this.chWood[c] = Math.max(0, this.chWood[c] - got);
        this.learn(p, skillI);
        // eat in the field if hungry
        if (kind === 'food' && p.reserve < this.maxReserve(p) * 0.3) this.eatFrom(p, 'inv', st);
        if ((kind === 'food' ? p.invFood : p.invWood) >= cap - 0.05 || p.actTicks <= 0) this.start(p, Act.Deposit);
        break;
      }
      case Act.Quarry: {
        const cap = (this.cfg.food.carryBase + this.cfg.food.carryStrength * this.tr(p, tStr)) * this.eff(p.civ).carry;
        const t = p.target;
        const got = Math.min(w.depositAmt[t], 1.5 * (0.5 + this.tr(p, tStr)) * this.workMul(p), cap - (p.invStone ?? 0));
        w.depositAmt[t] -= got; p.invStone = (p.invStone ?? 0) + got; this.learn(p, 2);
        if (w.depositAmt[t] <= 0 || (p.invStone ?? 0) >= cap - 0.05 || p.actTicks <= 0) this.start(p, Act.Deposit);
        break;
      }
      case Act.Deposit:
        st.store.food += p.invFood; st.store.wood += p.invWood; st.store.stone += p.invStone ?? 0; p.invFood = 0; p.invWood = 0; p.invStone = 0; p.actTicks = 0;
        if (p.reserve < this.maxReserve(p) * 0.6) this.eatFrom(p, 'store', st);
        break;
      case Act.Build: {
        const b = this.buildings[p.workSite];
        if (!b) { p.actTicks = 0; break; }
        if (b.complete && !b.upgrade) { p.actTicks = 0; break; }
        const def = BUILDINGS[this.workType(b)];
        let short = false;
        for (const [k, v] of Object.entries(def.cost) as [string, number][]) {
          const need = v - (b.delivered[k] || 0);
          if (need <= 0) continue;
          const take = Math.min(need, (st.store as any)[k]);
          (st.store as any)[k] -= take; b.delivered[k] = (b.delivered[k] || 0) + take;
          if (k === 'wood') this.ledger.woodUsed += take;
          if (take < need) short = true;
        }
        if (short) { p.actTicks = 0; break; }
        b.progress += (0.6 + 0.3 * this.tr(p, tStr) + 0.3 * this.tr(p, tDex)) * (0.7 + 0.6 * p.skills[3]) * this.workMul(p) * this.pEff(p, 'build') * (1 + Math.min(0.8, st.craftBoost ?? 0));
        this.learn(p, 3);
        if (b.progress >= def.work) this.completeBuilding(b);
        break;
      }
      case Act.Farm: {
        const b = this.buildings[p.workSite];
        if (!b) { p.actTicks = 0; break; }
        const eff = (0.6 + 0.4 * this.tr(p, tDex) + 0.2 * this.tr(p, tStr)) * (0.7 + 0.6 * p.skills[1]) * this.workMul(p);
        if (!b.complete) {
          b.progress += eff; if (b.progress >= BUILDINGS.farm.work) this.completeBuilding(b);
        } else if (b.stage === 0) {
          b.stage = 1; b.growth = 0; this.dirty.add(b.tile); p.actTicks = 0;
        } else if (b.stage === 2) {
          const suit = agriSuitability(w, b.tile) / 100;
          const yieldF = this.cfg.farm.yield * (0.3 + 0.9 * suit) * (0.6 + 0.4 * eff) * this.pEff(p, 'farmYield') * this.mods.farmYieldMul * this.cultureMul(p.civ);
          st.store.food += yieldF; this.ledger.foodHarvested += yieldF;
          w.fertility[b.tile] = Math.max(5, w.fertility[b.tile] - this.cfg.farm.fertilityUse);
          b.stage = 0; b.growth = 0; this.dirty.add(b.tile); p.actTicks = 0;
        } else p.actTicks = 0;
        this.learn(p, 1);
        break;
      }
      case Act.CareChild: {
        const kid = this.byId.get(p.target);
        if (!kid) { p.actTicks = 0; break; }
        // pick up food first if needed
        if (p.invFood < 0.3) {
          const take = Math.min(st.store.food, this.maxReserve(kid));
          if (take <= 0.05) {
            // share own reserve (parental sacrifice)
            const give = Math.min(p.reserve * 0.3 * this.tr(p, tPar), this.maxReserve(kid) - kid.reserve);
            p.reserve -= give; kid.reserve += give * 0.9; kid.carer = this.tick; p.actTicks = 0; break;
          }
          st.store.food -= take; p.invFood += take;
          p.stand = this.tileOf(kid); p.actTicks = 6; return;
        }
        const want = (this.maxReserve(kid) - kid.reserve) / (0.6 + 0.8 * this.tr(kid, tEff));
        const give = Math.min(p.invFood, want);
        p.invFood -= give; kid.reserve += give * (0.6 + 0.8 * this.tr(kid, tEff)); this.ledger.foodEaten += give;
        kid.carer = this.tick; p.actTicks = 0;
        break;
      }
      case Act.SeekPartner: this.seekPartner(p, st); p.actTicks = 0; break;
      case Act.Family: {
        const partner = this.byId.get(p.partner);
        if (partner && this.dist(this.tileOf(partner), this.tileOf(p)) <= 5) {
          this.tryConceive(p, partner);
          p.urge = 0; partner.urge = Math.max(0, partner.urge - 0.5);
          p.happiness = Math.min(1, p.happiness + 0.03);
          p.actTicks = 0;
        } else if (partner && p.actTicks <= 1) {
          // go find them
          p.stand = this.tileOf(partner);
        }
        break;
      }
      case Act.Socialize: {
        const f = this.byId.get(p.target);
        p.social = Math.min(1, p.social + 0.35); p.happiness = Math.min(1, p.happiness + 0.01);
        if (f) {
          f.social = Math.min(1, f.social + 0.2);
          if (!p.friends.includes(f.id) && r.chance(0.3 + 0.4 * this.tr(p, tSoc))) { p.friends.push(f.id); if (p.friends.length > 5) p.friends.shift(); }
        }
        p.actTicks = 0; break;
      }
      case Act.Pray: p.happiness = Math.min(1, p.happiness + 0.015 * (0.5 + this.tr(p, tSpi))); break;
      case Act.Study: {
        // a scholar adds several ordinary adults' worth of ideas
        const c = this.civs[p.civ];
        c.knowledge += 0.004 * (0.5 + 0.8 * this.tr(p, tInt) + 0.4 * this.tr(p, tLearn) + 0.3 * this.tr(p, tCre)) * this.sEff(p.settlement).knowledge * this.workMul(p) * (c.rMul ?? 1);
        break;
      }
      case Act.Train: p.combat = Math.min(1, (p.combat ?? 0) + 0.004 * (this.sEff(p.settlement).train ?? 1) * (0.6 + 0.8 * this.tr(p, tLearn))); break;
      case Act.Patrol: p.combat = Math.min(1, (p.combat ?? 0) + 0.0008); p.actTicks = 0; break;
      case Act.Craft: st.craftBoost = Math.min(1.2, (st.craftBoost ?? 0) + 0.035 * (0.5 + 0.8 * this.tr(p, tDex) + 0.3 * this.tr(p, tCre)) * this.workMul(p)); break;
      case Act.Heal: {
        const q = this.byId.get(p.target);
        if (!q || q.health <= 0) { p.actTicks = 0; break; }
        const skill = 0.6 + 0.6 * this.tr(p, tInt) + 0.4 * this.tr(p, tEmp);
        q.health = Math.min(q.maxHealth, q.health + 1.2 * skill * (this.sEff(p.settlement).illness < 1 ? 1.5 : 1));
        if (q.sick > 0 && this.rng.behavior.chance(0.15 * skill)) q.sick--;
        break;
      }
      case Act.Trade: {
        // merchants sell surplus food abroad and bring back news and ideas
        const days = st.store.food / Math.max(1, st.members.length);
        if (days > 120) { const sold = Math.min(st.store.food - 120 * st.members.length, 4 + 6 * this.tr(p, tSoc)); st.store.food -= sold; this.ledger.foodLost += sold; } // sold abroad: leaves the economy
        this.civs[p.civ].knowledge += 0.004 * (0.5 + this.tr(p, tInt)) * (this.civs[p.civ].rMul ?? 1);
        p.happiness = Math.min(1, p.happiness + 0.005);
        break;
      }
      case Act.Fight: {
        const e = this.byId.get(p.target);
        if (e && e.health > 0 && this.dist(this.tileOf(e), this.tileOf(p)) <= 2) this.duel(p, e);
        else if (e && e.health > 0 && p.actTicks > 0) { p.stand = this.tileOf(e); p.pathFor = -1; break; }
        p.actTicks = 0; break;
      }
      case Act.Raid: this.raidArrive(p); break;
      case Act.Flee: p.actTicks = 0; break;
      case Act.Hunt: {
        const a = this.animals.find(x => x.id === p.target && x.hp > 0);
        if (!a) { p.actTicks = 0; break; }
        if (Math.hypot(a.x - p.x, a.y - p.y) > 1.6) { if (p.actTicks > 0) { p.stand = Math.floor(a.y) * w.w + Math.floor(a.x); p.pathFor = -1; } break; }
        if (huntAttempt(this, p, a)) {
          const meat = ANIMALS[a.kind].meat;
          p.invFood += meat; this.ledger.foodHarvested += meat; this.learn(p, 0);
          if (!this.milestones['hunt' + p.civ]) { this.milestones['hunt' + p.civ] = true; this.logEvent(p.civ, 'hunt', `${p.name} brings home the first ${ANIMALS[a.kind].name.toLowerCase()} hunted by ${this.civs[p.civ].name}.`, true, p.id); }
          this.start(p, Act.Deposit);
        }
        break;
      }
      case Act.Explore: case Act.Wander: case Act.Play:
        if (p.act === Act.Explore) this.civs[p.civ].knowledge += (0.4 * this.tr(p, tCur) + 0.2 * this.tr(p, tCre)) * (this.civs[p.civ].rMul ?? 1);
        if (p.act === Act.Play) { const s = r.int(NSKILL); p.skills[s] = Math.min(1, p.skills[s] + this.cfg.skills.gain * 0.4 * (0.4 + this.tr(p, tLearn))); p.social = Math.min(1, p.social + 0.1); }
        p.actTicks = 0; break;
      default: break;
    }
  }

  learn(p: Person, s: number) {
    const child = this.ageYears(p) < this.maturityYears(p) + 4;
    p.skills[s] = Math.min(1, p.skills[s] + this.cfg.skills.gain * (0.3 + 0.8 * this.tr(p, tLearn)) * (0.6 + 0.6 * this.tr(p, tInt)) * (child ? 1.5 : 1) * (1 - p.skills[s]));
  }

  eat(p: Person, st: Settlement) {
    if (p.invFood > 0.2) this.eatFrom(p, 'inv', st);
    if (p.reserve < this.maxReserve(p) * 0.6) this.eatFrom(p, 'store', st);
  }

  eatFrom(p: Person, src: 'inv' | 'store', st: Settlement) {
    const maxR = this.maxReserve(p);
    const effic = 0.6 + 0.8 * this.tr(p, tEff);
    const gap = Math.max(0, maxR - p.reserve);
    let want = gap / effic * (0.55 + 0.9 * this.tr(p, tApp));
    if (src === 'store') {
      const share = st.store.food / Math.max(1, st.members.length);
      const rc = (this.cfg as any).rationing ?? {};
      if (share < (rc.startDays ?? 10)) {
        // rationing: when the store runs low everyone takes small portions (about a day's food), so the food is spread
        // across the village instead of a few filling up while the rest go without. Cooperative people take even
        // less; aggressive people still grab a bit more, but no full meal.
        const ration = this.dailyNeed(p) * (rc.portionDays ?? 1) / effic;
        const coop = this.tr(p, tCoop) - this.tr(p, tAggr) * 0.5;
        want = Math.min(want, ration * Math.max(0.6, Math.min(rc.grabMax ?? 2, 1.1 - coop)));
      }
    }
    const avail = src === 'inv' ? p.invFood : st.store.food;
    const take = Math.max(0, Math.min(avail, want));
    if (src === 'inv') p.invFood -= take; else st.store.food -= take;
    p.reserve = Math.min(maxR, p.reserve + take * effic); // overeating beyond the body's store is wasted
    this.ledger.foodEaten += take;
  }

  seekPartner(p: Person, st: Settlement) {
    const r = this.rng.behavior;
    const tries = 6 + Math.round(this.tr(p, tSoc) * 10);
    const pool: Person[] = [];
    if (this.barred(p)) return; // barred by decree: nobody will partner with them this stretch
    for (const id of st.members) { const o = this.byId.get(id); if (o && o !== p && o.sex !== p.sex && o.partner < 0 && o.health > 0 && this.isAdult(o) && !this.barred(o)) pool.push(o); }
    let best: Person | null = null, bs = -Infinity;
    const small = false;
    for (let k = 0; k < tries && pool.length; k++) {
      const o = pool[r.int(pool.length)];
      const s = this.matchScore(p, o, small) + r.next() * 0.3;
      if (s > bs) { bs = s; best = o; }
    }
    // someone dumped because of a decree takes the first free, unbarred match, and that person says yes
    const rebound = (p.reboundUntil ?? 0) > this.tick;
    // nobody free here: look in the people's other villages too
    if (rebound && !pool.length) for (const o of this.people) if (o.civ === p.civ && o !== p && o.sex !== p.sex && o.partner < 0 && o.health > 0 && this.isAdult(o) && !this.barred(o)) pool.push(o);
    if (rebound && !best && pool.length) best = pool[r.int(pool.length)];
    if (best && (rebound || (bs > -0.5 && (best.urge > 0.25 || r.chance(0.3 + 0.4 * this.tr(best, tSoc)))))) {
      p.reboundUntil = undefined;
      p.partner = best.id; best.partner = p.id;
      this.lifeEvent(p, 'partner', best.id); this.lifeEvent(best, 'partner', p.id);
      if (p.home >= 0 && best.home < 0) this.moveHome(best, p.home); else if (best.home >= 0 && p.home < 0) this.moveHome(p, best.home);
    }
  }

  completeBuilding(b: Building) {
    const w = this.world;
    if (b.upgrade) {
      b.type = b.upgrade; b.upgrade = undefined; b.progress = BUILDINGS[b.type].work; this.dirty.add(b.tile);
      const k = 'first_' + b.type + b.civ;
      if (!this.milestones[k]) { this.milestones[k] = true; this.logEvent(b.civ, k, `The first ${BUILDINGS[b.type].name.toLowerCase()} of ${this.civs[b.civ].name} is finished.`, true); }
      return;
    }
    b.complete = true; this.dirty.add(b.tile); this.effCache.clear();
    if (b.type !== 'farm') { this.ledger.woodLost += w.wood[b.tile]; w.wood[b.tile] = 0; }
    w.food[b.tile] = 0;
    const k = 'first_' + b.type + b.civ;
    if (b.type !== 'farm' && !this.milestones[k]) { this.milestones[k] = true; this.logEvent(b.civ, k, `The first ${BUILDINGS[b.type].name.toLowerCase()} of ${this.civs[b.civ].name} is finished.`, true); }
    if (b.type === 'well') this.terrainDirty.add(b.tile);
  }

  /**
   * Monthly food logistics. Each village's food trend is tracked so that (1) the god is warned when a village is
   * eating through its stores, (2) fewer babies are conceived where food is running out, and (3) peoples with carts
   * move food from villages with plenty to villages that are short (by boat to overseas villages once they can sail).
   */
  foodMonthly() {
    const lc = this.cfg.logistics ?? {}, tpy = this.cfg.daysPerYear * this.cfg.ticksPerDay;
    for (const c of this.civs) {
      if (!c.alive) continue;
      const sts = this.settlements.filter(s => s.civ === c.id && s.members.length > 0);
      for (const st of sts) {
        const delta = st.store.food - (st.lastFood ?? st.store.food);
        // smoothed over about a year, so ordinary winters don't count as shortages
        st.foodTrend = st.foodTrend == null ? delta : 0.88 * st.foodTrend + 0.12 * delta;
        const monthsLeft = st.foodTrend < 0 ? st.store.food / -st.foodTrend : Infinity;
        // months in a row this village has been running out of food (a chronic shortage sends people elsewhere)
        st.shortRun = monthsLeft < (lc.warnMonths ?? 12) ? (st.shortRun ?? 0) + 1 : 0;
        // only big villages hold back on babies: small ones live off the land and their stores swing a lot
        st.outlook = st.members.length < (lc.outlookMinPop ?? 40) ? 1 : Math.max(lc.minOutlook ?? 0.25, Math.min(1, monthsLeft / (lc.outlookMonths ?? 18)));
        if (monthsLeft < (lc.warnMonths ?? 12) && st.members.length >= (lc.warnMinPop ?? 30) && (st.warnedUntil ?? 0) < this.tick) {
          st.warnedUntil = this.tick + tpy;
          const m = Math.max(1, Math.round(monthsLeft));
          this.logEvent(c.id, 'shortage', `${st.name} (${st.members.length} people) is eating more than it grows: at this rate its food runs out in about ${m} month${m === 1 ? '' : 's'}.`, true);
        }
      }
      // carts, roads, railways and modern transport move more food further
      const moves = ['wheel', 'stone_roads', 'railways', 'modern_transport', 'robotics'].filter(t => c.techs.includes(t)).length;
      if (moves > 0 && sts.length > 1) {
        const share = Math.min(0.5, (lc.sharePerTech ?? 0.08) * moves);
        const daysOf = (s: Settlement) => s.store.food / Math.max(1, s.members.length);
        const needy = sts.filter(s => daysOf(s) < (lc.needDays ?? 90) || (s.outlook ?? 1) < 0.7).sort((a, b) => daysOf(a) - daysOf(b));
        const rich = sts.filter(s => daysOf(s) > (lc.spareDays ?? 240) && (s.outlook ?? 1) >= 1);
        for (const to of needy) for (const from of rich) {
          const w = this.world;
          if (w.landmass[from.center] !== w.landmass[to.center] && this.boatLevel(c.id) < 2) continue;
          const spare = from.store.food - (lc.spareDays ?? 240) * from.members.length;
          const want = (lc.targetDays ?? 180) * to.members.length - to.store.food;
          if (spare <= 0 || want <= 0) continue;
          const amt = Math.min(spare * share, want);
          from.store.food -= amt; to.store.food += amt;
        }
      }
      for (const st of sts) st.lastFood = st.store.food;
    }
  }

  checkCivs() {
    for (const c of this.civs) {
      if (!c.alive) continue;
      // a people down to its last few gathers in one village, so the survivors can find each other
      if (this.civPopAtMost(c.id, 8)) {
        const sts = this.settlements.filter(s => s.civ === c.id && s.members.length > 0);
        if (sts.length > 1) {
          const main = sts.reduce((a, b) => (b.members.length > a.members.length ? b : a));
          for (const p of this.people) if (p.civ === c.id && p.settlement !== main.id) {
            if (p.home >= 0) { const h = this.buildings[p.home]; h.residents = h.residents.filter(x => x !== p.id); p.home = -1; }
            const t = this.randomNear(main.center, 2);
            p.x = this.tx(t) + 0.5; p.y = this.ty(t) + 0.5; p.settlement = main.id;
            p.job = 0 as any; p.act = 0 as any; p.actTicks = 0; p.pathFor = -1;
          }
        }
      }
      if (!this.people.some(p => p.civ === c.id)) {
        c.alive = false; c.extinctAt = this.tick;
        for (const r of Object.values(this.relations)) if ((r.a === c.id || r.b === c.id) && r.state === 'war') { r.state = 'none'; this.pathCache.clear(); }
        this.logEvent(c.id, 'extinction', `${c.name} has died out after ${Math.floor((this.tick - c.founded) / (this.cfg.ticksPerDay * this.cfg.daysPerYear))} years.`, true);
      }
    }
  }

  // ---------- statistics ----------
  traitStats(pop: { p: Uint8Array }[]): TraitStat[] {
    const out: TraitStat[] = [];
    for (let t = 0; t < NT; t++) {
      if (!pop.length) { out.push({ mean: 0, sd: 0, min: 0, max: 0, median: 0 }); continue; }
      const v = pop.map(x => x.p[t]).sort((a, b) => a - b);
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
      out.push({ mean: round1(m), sd: round1(sd), min: v[0], max: v[v.length - 1], median: v[v.length >> 1] });
    }
    return out;
  }

  yearEnd() {
    const y = this.year - 1;
    for (const c of this.civs) {
      const pop = this.people.filter(p => p.civ === c.id);
      if (!pop.length && !c.alive && c.extinctAt < this.tick - 400 * this.cfg.ticksPerDay) continue;
      const sts = this.settlements.filter(s => s.civ === c.id);
      const yc = this.civYr(c.id);
      const adults = pop.filter(p => this.isAdult(p)).length;
      const housing = this.buildings.filter(b => b.civ === c.id).reduce((a, b) => a + this.housingOf(b), 0);
      this.years.push({
        year: y, civ: c.id, pop: pop.length, births: yc.births, deaths: yc.deaths, adults, children: pop.length - adults,
        food: round1(sts.reduce((a, s) => a + s.store.food, 0)), wood: round1(sts.reduce((a, s) => a + s.store.wood, 0)),
        housing, homeless: pop.filter(p => p.home < 0 && this.isAdult(p)).length,
        avgHappiness: round2(avg(pop.map(p => p.happiness))), avgHealth: round2(avg(pop.map(p => p.health / p.maxHealth))),
        avgFed: round2(avg(pop.map(p => p.fed))), farms: this.buildings.filter(b => b.civ === c.id && b.type === 'farm' && b.complete).length,
        lifeExp: round1(avg(yc.ages)), traits: this.traitStats(pop), causes: { ...yc.causes }, hungry: round2((yc.hungry ?? 0) / Math.max(1, yc.days ?? 0)),
        gifts: pop.length ? bucketStats(pop).map(b => round1(b.mean)) : undefined,
      });
    }
    for (const c of this.civs) {
      const pop = this.people.filter(p => p.civ === c.id);
      if (!pop.length) { delete this.selection[c.id]; continue; }
      this.selection[c.id] = computeSelection(y, pop, this.years.filter(x => x.civ === c.id).slice(-5), this.era(c), this.selection[c.id]);
    }
    for (const st of this.settlements) {
      if (!st.members.length && !st.hist) continue;
      (st.hist ??= []).push([y, st.members.length]);
      if (st.hist.length > 120) st.hist.splice(0, st.hist.length - 120);
    }
    this.wanderers();
    this.yrByCiv = {};
    this.yr = { births: 0, deaths: 0, causes: {}, deathAges: [] };
    // rival gods act only when the player gets the chance to bless (see the worker), not every year
    // genomes of the dead are only needed for a pending birth; drop older ones to bound memory
    const cutoff = this.tick - 400 * this.cfg.ticksPerDay;
    for (const d of this.dead.values()) if (d.genome && d.died < cutoff) d.genome = undefined;
  }

  /** True if a people still has someone of each sex who can have children (now or once grown). */
  hasCouple(civ: number): boolean {
    let m = false, f = false;
    for (const p of this.people) {
      if (p.civ !== civ || this.ageYears(p) > this.fertileYears(p)) continue;
      if (p.sex === 0) m = true; else f = true;
      if (m && f) return true;
    }
    return false;
  }

  /**
   * A people left without anyone who can start a family (say a lone survivor) isn't left as a ghost: once in a while a
   * young couple of wanderers from a neighbouring people joins them, bringing that people's genes. Never more often than
   * every wandererYears.
   */
  wanderers() {
    const every = (this.cfg.population.wandererYears ?? 10) * this.cfg.daysPerYear * this.cfg.ticksPerDay;
    for (const c of this.civs) {
      if (!c.alive || this.hasCouple(c.id)) continue;
      const cc = c as any;
      if (cc.wanderersAt && this.tick - cc.wanderersAt < every) continue;
      const st = this.settlements.filter(s => s.civ === c.id && s.members.length).sort((a, b) => b.members.length - a.members.length)[0];
      if (!st) continue;
      const r = new Rng(this.seed, 'wanderers:' + c.id + ':' + this.tick);
      // neighbours: the nearest other people with young adults to spare
      const others = this.civs.filter(o => o.alive && o.id !== c.id);
      let donor: Civ | null = null, best = Infinity;
      for (const o of others) {
        const os = this.settlements.filter(s => s.civ === o.id && s.members.length);
        for (const x of os) { const d = this.dist(x.center, st.center); if (d < best) { best = d; donor = o; } }
      }
      const youth = donor ? this.people.filter(p => p.civ === donor!.id && this.isAdult(p) && this.ageYears(p) < 30) : [];
      for (const sex of [0, 1] as const) {
        const pool = youth.filter(p => p.sex === sex);
        const src = pool.length ? pool[r.int(pool.length)] : null;
        const { genome, pheno } = src ? { genome: Float32Array.from(src.genome), pheno: Uint8Array.from(src.p) } : founderGenome(c.spec, r);
        const born = this.tick - Math.round((18 + r.int(6)) * this.cfg.ticksPerDay * this.cfg.daysPerYear);
        const p = this.newPerson(genome, pheno, sex, born, c.id, st.id, -1, -1, 0, this.randomNear(st.center, 2));
        p.reserve = this.maxReserve(p); this.lifeEvent(p, 'settler');
      }
      cc.wanderersAt = this.tick;
      this.logEvent(c.id, 'migration', `A young couple of wanderers${donor ? ` from ${donor.name}` : ''} joins ${c.name} in ${st.name}, so the people can carry on.`, true);
    }
  }

  /** Deterministic fingerprint used by replay and save/load tests. */
  hash(): string {
    let h = 2166136261;
    const mix = (v: number) => { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 16777619); };
    mix(this.tick); mix(this.people.length);
    for (const p of this.people) { mix(p.id); mix(p.x); mix(p.y); mix(p.reserve); mix(p.health); mix(p.act); }
    for (const s of this.settlements) { mix(s.store.food); mix(s.store.wood); }
    let f = 0; for (let i = 0; i < this.world.food.length; i += 7) f += this.world.food[i];
    mix(f);
    return (h >>> 0).toString(16);
  }
}

export function traitName(t: number) { return (TRAITS_LOOKUP[t] ?? 'trait').toLowerCase(); }
import { TRAITS } from '../genetics/genetics';
const TRAITS_LOOKUP = TRAITS.map(t => t.name);
function avg(a: number[]) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
function round1(x: number) { return Math.round(x * 10) / 10; }
function round2(x: number) { return Math.round(x * 100) / 100; }
export type { LifeEvent };
export { tSpd };
