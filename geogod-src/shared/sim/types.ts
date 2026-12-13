import type { Genome, FounderSpec } from '../genetics/genetics';

export const enum Act {
  Idle = 0, Eat, Drink, Sleep, Forage, Deposit, Chop, Build, Farm, Socialize, SeekPartner,
  Family, CareChild, Pray, Explore, Rest, Play, Fight, Wander, Quarry, Raid, Flee, Hunt,
  Study, Craft, Heal, Trade, Patrol, Train,
}
export const ACT_NAMES = ['Idle', 'Eating', 'Drinking', 'Sleeping', 'Gathering food', 'Storing goods', 'Chopping wood',
  'Building', 'Farming', 'Socializing', 'Looking for a mate', 'Mating', 'Caring for a child', 'Praying',
  'Exploring', 'Resting', 'Playing', 'Quarrelling', 'Wandering', 'Quarrying stone', 'Raiding', 'Fleeing', 'Hunting',
  'Studying', 'Crafting', 'Healing the sick', 'Trading', 'Patrolling', 'Training'];

export const enum Job { None = 0, Gatherer, Farmer, Woodcutter, Builder, Child, Warrior, Scholar, Crafter, Healer, Merchant, Soldier }
export const JOB_NAMES = ['Unassigned', 'Gatherer', 'Farmer', 'Woodcutter', 'Builder', 'Child', 'Warrior', 'Scholar', 'Crafter', 'Healer', 'Merchant', 'Soldier'];

export const SKILLS = ['foraging', 'farming', 'woodcutting', 'building'] as const;
export const NSKILL = SKILLS.length;

export interface LifeEvent { t: number; k: string; o?: number } // tick, kind, other person id

export interface Person {
  id: number; name: string; sex: 0 | 1; // 0 = female, 1 = male (biological; reproduction is abstract)
  born: number; civ: number; settlement: number;
  mother: number; father: number; children: number[]; partner: number;
  genome: Genome; p: Uint8Array;
  skills: Float32Array;
  job: Job; home: number;
  health: number; maxHealth: number;
  reserve: number;      // stored food energy (food units)
  hydration: number;    // 0..1
  energy: number;       // 0..1
  happiness: number;    // 0..1
  urge: number;         // 0..1 reproductive urge
  social: number;       // 0..1 recent social contact
  invFood: number; invWood: number; invStone?: number;
  x: number; y: number;
  act: Act; actTicks: number; target: number; stand: number; stuck: number; workSite: number;
  sick: number;
  /** Days left of a god-sent plague (worse than ordinary illness, no healing meanwhile; medicine softens it). */
  plague?: number;
  /** Left by a partner because of a decree: looks for a new (unbarred) partner first thing until this tick. */
  reboundUntil?: number;
  expecting: number;    // tick of birth, 0 = none (abstract)
  expectingWith: number;
  lastBirth: number;
  fed: number;          // rolling nourishment 0..1 (for fertility/immunity)
  friends: number[];
  life: LifeEvent[];
  generation: number;
  carer: number;        // tick last cared for (infants)
  path: number[]; pathFor: number; // cached route to `stand`
  mut: Uint8Array; mx: number;     // rare-mutation alleles and expressed mask
  trail?: number[];                // transient: points walked this tick (watch mode only)
  raidCd?: number;                 // tick before which this warrior won't raid again
  /** Military training, 0..1 (soldiers drill and patrol; fighting teaches too). */
  combat?: number;
  /** Gate tile this raider is battering. */
  siege?: number;
  /** A sea crossing in progress: walk to `launch`, sail to `land`, then walk on to `to`. */
  voyage?: { launch: number; land: number; phase: 0 | 1 | 2; to: number };
  mutBoost: number;                // tick until which this person's children mutate ten times as often
}

export interface DeadRecord {
  id: number; name: string; sex: 0 | 1; born: number; died: number; cause: string;
  civ: number; mother: number; father: number; children: number[]; p: Uint8Array; generation: number;
  life: LifeEvent[]; genome?: Genome; mut?: Uint8Array; mx?: number;
}

export interface Building {
  id: number; type: string; tile: number; civ: number; settlement: number;
  progress: number;     // labour done (ticks); complete when >= work
  complete: boolean;
  delivered: Record<string, number>;
  residents: number[];
  // farm plot state
  stage?: number;       // 0 empty, 1 growing, 2 ripe
  growth?: number;      // days grown
  upgrade?: string;     // type this building is being upgraded to
}

export interface Settlement {
  /** Day until which nobody looks for room for a new field (none was found). */
  noFarmSiteUntil?: number;
  id: number; civ: number; name: string; center: number; founded: number;
  store: { food: number; wood: number; stone: number };
  buildings: number[];
  members: number[];    // rebuilt daily
  /** Population at each year's end: [year, people], the last 120 years (village cards). */
  hist?: [number, number][];
  radius: number;
  alarmUntil?: number;  // tick until which raiders have been seen here
  craftBoost?: number;
  /** The village wall: ring tiles and each gate's strength (hp; 0 = broken). */
  wall?: { level: 1 | 2; tiles: number[]; gates: Record<number, number> };  // crafters' parts and tools: speeds up construction, fades daily
  protectedUntil?: number; // recently conquered: can't change hands again yet
  /** Tick when the last resident left; its land was given up. Cleared if people move back. */
  abandoned?: number;
  /** Food logistics (updated monthly): store at the last check, smoothed monthly change, and the birth outlook (0.25-1). */
  lastFood?: number; foodTrend?: number; outlook?: number; warnedUntil?: number;
  /** Since the last checkpoint: person-days lived here, of them hungry, and deaths from starvation and thirst. */
  vs?: { d: number; h: number; starve: number; thirst: number; peak?: number };
  /** Months in a row this village has been running out of food (for emigration). */
  shortRun?: number;
  /** Tick until which nobody else moves out of this village to a sister village. */
  movedUntil?: number;
}

export interface Civ {
  id: number; name: string; color: number; flag: number; spec: FounderSpec;
  founded: number; alive: boolean; extinctAt: number;
  births: number; deaths: number;
  founderStats: TraitStat[];
  knowledge: number; techs: string[]; research: string | null;
  buffs: Record<string, number>; // buff key -> tick it expires
  /** Simple mode: who nudges this civ each year. Missing = the player. */
  god?: CivGod;
  temper?: GodTemper;
  /** A whisper of peace bought at a checkpoint: becomes a truce with everyone when the stretch starts. */
  peacePact?: boolean;
  /** A war party sent by a god: raid this settlement even if it's far away (until the tick). */
  forcedRaid?: { target: number; until: number; announced?: boolean };
  /** Tick when one of this people's settlements was last raided (keeps them arming for a while). */
  lastAttacked?: number;
  /** Landmasses this civilization's people have set foot on. */
  discovered?: number[];
  /** Rival gods only: their own mana, and the year each of their powers is ready again. */
  godMana?: number;
  godReady?: Record<string, number>;
  /** Rival gods only: the gift they are building up. */
  godFocus?: string;
  /** Rival gods only: mana before income, mana earned and mana spent at the latest checkpoint (for the game report). */
  godManaFlow?: { open: number; earned: number; spent: number };
  /** Nobody may declare war on this people until this tick (a breather after losing a war). */
  protectedUntil?: number;
  /** Research multiplier from Mind and population size, refreshed daily (used by scholars, traders, explorers). */
  rMul?: number;
  /** Average Work ethic, Heart and Brawn of the adults (50 = average founder), refreshed daily: a people's work culture. */
  culture?: { work: number; heart: number; brawn: number };
}

export interface TraitStat { mean: number; sd: number; min: number; max: number; median: number }

export interface SimEvent { t: number; civ: number; kind: string; text: string; important: boolean; who?: number }

export interface YearStat {
  year: number; civ: number; pop: number; births: number; deaths: number; adults: number; children: number;
  food: number; wood: number; housing: number; homeless: number; avgHappiness: number; avgHealth: number;
  avgFed: number; farms: number; lifeExp: number; traits: TraitStat[]; causes: Record<string, number>;
  /** Share of person-days spent hungry this year. */
  hungry?: number;
  /** Average of each of the seven gifts (50 = an average founder) at the year's end. */
  gifts?: number[];
}

/** Food/wood conservation ledger — tested so nothing is created from nothing. */
export interface Ledger {
  foodHarvested: number; foodDivine?: number; /** Food the founders brought with them. */ foodProvisions?: number; foodEaten: number; foodSpoiled: number; foodLost: number; foodBirth: number;
  woodChopped: number; woodUsed: number; woodLost: number;
}

export type CivGod = 'player' | 'rival' | 'none';
/** A rival god's character: which gifts it stirs and what else it does at blessing time. */
export type GodTemper = 'sensible' | 'nurturing' | 'warlike' | 'scholarly' | 'trickster';
export interface CivSetup { name: string; color: number; flag: number; spec: FounderSpec; founders: number; god?: CivGod; temper?: GodTemper }

export type RelationState = 'none' | 'peace' | 'ally' | 'war';
export interface Relation { a: number; b: number; opinion: number; state: RelationState; contact: boolean; since: number; weariness: number; truceUntil: number; deaths: [number, number]; traded: number;
  /** Set once the two peoples have ever met (so meeting again after drifting apart isn't news). */
  met?: boolean;
  /** War only: each side's population when the war began, and how many each has lost since (killed or captured). */
  pop0?: [number, number]; lost?: [number, number] }
