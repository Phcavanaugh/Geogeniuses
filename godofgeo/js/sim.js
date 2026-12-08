// God of Geo — game engine (no drawing). A run is 8 generations against a coming catastrophe.
// Each generation: draft 1 of 3 cards → the generation plays out (hazards, raids, births) → pick the heir.

export const GENES = ['size', 'fur', 'legs', 'horns', 'brain', 'fins'];
export const GENE_INFO = {
  size:  { emoji: '🦣', name: 'Size',   up: 'Giant',  down: 'Little',     latUp: 'magnus',   latDown: 'minor',      good: 'Warm, strong', bad: 'Eats more' },
  fur:   { emoji: '🧶', name: 'Fur',    up: 'Woolly', down: 'Bare',       latUp: 'lanatus',  latDown: 'glaber',     good: 'Shrugs off cold', bad: 'Suffers in heat' },
  legs:  { emoji: '🦵', name: 'Legs',   up: 'Swift',  down: 'Stubby',     latUp: 'velox',    latDown: 'brevipes',   good: 'Escapes beasts, forages far', bad: 'Nothing much' },
  horns: { emoji: '🦌', name: 'Horns',  up: 'Horned', down: 'Gentle',     latUp: 'cornutus', latDown: 'mitis',      good: 'Fights beasts and rivals', bad: 'Eats more' },
  brain: { emoji: '🧠', name: 'Brains', up: 'Wise',   down: 'Simple',     latUp: 'sapiens',  latDown: 'simplex',    good: 'Finds more food', bad: 'Fewer, slower babies' },
  fins:  { emoji: '🐟', name: 'Fins',   up: 'Finned', down: 'Landbound',  latUp: 'natans',   latDown: 'terrestris', good: 'Swims floods, catches fish', bad: 'Clumsy on land' },
};
/** Plain-language guide to what each trait does (shown in the trait guide). */
export const GENE_GUIDE = {
  size:  { helps: ['Keeps warm in the cold', 'Stands up to beasts and wins battles', 'Shrugs off plague a little'], hurts: ['Eats more food', 'Overheats in a drought'], matters: ['ice', 'beasts'] },
  fur:   { helps: ['The best protection from cold'], hurts: ['Deadly in heat'], matters: ['ice', 'drought'] },
  legs:  { helps: ['Outruns beasts', 'Forages farther, so more food', 'Helps win battles'], hurts: ['No real downside'], matters: ['beasts', 'drought'] },
  horns: { helps: ['Fights off beasts', 'Wins battles against neighbours'], hurts: ['Eats more food'], matters: ['beasts'] },
  brain: { helps: ['Finds much more food'], hurts: ['Eats a little more', 'Fewer babies'], matters: ['drought'] },
  fins:  { helps: ['Survives floods', 'Catches fish, which matters more as the sea rises'], hurts: ['Above-average fins make finding food on land harder'], matters: ['seas'] },
};
export const MAX_GEN = 8;
/** How many rival peoples share the land. */
export const RIVALS = 3;
const TRIBE_NAMES = ['the Other Ones', 'the Hill Folk', 'the Marsh Clan', 'the Stone Eaters', 'the Night Callers', 'the Red Hands'];
const POP_CAP = 64;
/** How many people the land feeds at normal food. */
const LAND = 30;

// ---------- random ----------
export function hashStr(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
export class Rng {
  constructor(seed) { this.s = typeof seed === 'number' ? seed >>> 0 : hashStr(String(seed)); }
  next() { let t = (this.s += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n) { return Math.floor(this.next() * n); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[this.int(a.length)]; }
  normal(m = 0, sd = 1) { const u = 1 - this.next(), v = this.next(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));

// ---------- names ----------
const SYL_A = ['Ka', 'Mo', 'Ri', 'Ta', 'Lu', 'Ne', 'Sa', 'Ob', 'Vi', 'Ar', 'Du', 'Ze', 'Pi', 'Ho', 'Ya', 'Gr', 'Fen', 'Ul', 'Ish', 'Bo'];
const SYL_B = ['ra', 'na', 'lo', 'ka', 'mi', 'th', 'dor', 'sa', 'ven', 'li', 'go', 'ru', 'ek', 'wyn', 'ta', 'mo', 'ria', 'un', 'al', 'is'];
function makeName(rng) { return rng.pick(SYL_A) + rng.pick(SYL_B) + (rng.chance(0.3) ? rng.pick(SYL_B) : ''); }
export function epithet(genes) {
  let best = null, bd = 14;
  for (const g of GENES) { const d = genes[g] - 50; if (Math.abs(d) > bd) { bd = Math.abs(d); best = d > 0 ? GENE_INFO[g].up : GENE_INFO[g].down; } }
  return best ? 'the ' + best : 'the Fair';
}

// ---------- catastrophes: how each generation's world looks ----------
// env keys: cold, heat, pred, flood, food (1 = normal), fish (extra food for fins), raid
const ramp = (g, start, end, from, to) => g < start ? from : g >= end ? to : from + (to - from) * (g - start) / (end - start);
export const CATASTROPHES = {
  ice: {
    name: 'The Ice Age', emoji: '🧊', blurb: 'The glaciers are coming. By the eighth generation the land will be frozen.',
    hint: 'Fur and size keep you warm. Big bodies eat more.',
    env: g => { const cold = ramp(g, 2, 8, 0.12, 1.0); return { cold, heat: 0, pred: 0.2, flood: 0, food: 1.05 - 0.45 * cold, fish: 0.15 }; },
  },
  seas: {
    name: 'The Rising Seas', emoji: '🌊', blurb: 'The ocean is swallowing the coast. By the eighth generation the floods will cover everything.',
    hint: 'Fins let your people swim and fish. Land food will shrink.',
    env: g => { const flood = ramp(g, 2, 8, 0.05, 1.02); return { cold: 0.05, heat: 0.05, pred: 0.2, flood, food: 1.05 - 0.6 * flood, fish: 0.15 + 0.6 * flood }; },
  },
  drought: {
    name: 'The Great Drought', emoji: '🏜️', blurb: 'The rains are failing. By the eighth generation the land will be desert.',
    hint: 'Bare skin and small bodies stay cool. Legs and brains find what food is left.',
    env: g => { const heat = ramp(g, 2, 8, 0.12, 0.98); return { cold: 0, heat, pred: 0.18, flood: 0, food: 1.05 - 0.55 * heat, fish: 0.05 }; },
  },
  beasts: {
    name: 'The Age of Beasts', emoji: '🐺', blurb: 'Great beasts are multiplying. By the eighth generation they will rule the land.',
    hint: 'Legs to run, horns to fight, size to stand your ground.',
    env: g => { const pred = ramp(g, 2, 8, 0.25, 1.05); return { cold: 0.1, heat: 0.05, pred, flood: 0, food: 1.05 - 0.2 * pred, fish: 0.15 }; },
  },
};
export const CATA_ORDER = ['ice', 'seas', 'drought', 'beasts'];

// ---------- cards ----------
// apply(st, m, card) changes this generation's modifiers m (and st for lasting effects). Gene-specific cards carry card.gene.
const geneName = c => GENE_INFO[c.gene].name.toLowerCase();
export const CARDS = {
  winter:   { name: 'Long Winter', emoji: '❄️', good: 'Survivors pass on thicker fur and bigger bodies.', bad: 'A hard freeze this generation.', apply: (st, m) => { m.cold += 0.3; m.push.fur += 7; m.push.size += 5; } },
  manna:    { name: 'Manna', emoji: '🍞', good: 'Food falls from the sky: almost no one starves and many are born.', bad: 'Easy living: your people do not evolve this generation.', apply: (st, m) => { m.food *= 1.9; m.noEvolve = true; } },
  storm:    { name: 'Mutation Storm', emoji: '⚡', good: 'Children are born wildly different from their parents. Some will be remarkable.', bad: '1 in 5 babies does not survive.', apply: (st, m) => { m.variation *= 3; m.stillborn = 0.2; } },
  prophet:  { name: 'Prophet', emoji: '📯', good: 'Every family has an extra child.', bad: 'The strongest neighbour sees you as a threat and raids you.', apply: (st, m) => { m.extraKids += 1; m.raid = Math.max(m.raid, 0.85); m.raidBy = strongestTribe(st); } },
  plague:   { name: 'Plague', emoji: '🦠', good: 'Survivors and all their children are immune forever. The land feeds fewer mouths for 2 generations.', bad: 'A sickness sweeps through this generation.', apply: (st, m) => { m.plague = 0.38; st.immune = true; st.lasting.push({ key: 'emptyLand', gens: 3, food: 1.3 }); } },
  breed:    { name: 'Breed for', gene: true, emoji: '🧬', good: c => `Those with the most ${geneName(c)} have most of the children.`, bad: 'Others resent it: 25% fewer births.', apply: (st, m, c) => { m.breed = c.gene; m.birthMul *= 0.75; } },
  hand:     { name: 'Divine Hand:', gene: true, emoji: '✋', good: c => `Your heir's children are born with far more ${geneName(c)}.`, bad: 'It costs them something else, at random.', apply: (st, m, c) => { m.hand = c.gene; } },
  hunt:     { name: 'Great Hunt', emoji: '🏹', good: 'Beasts are driven off for this generation and the next.', bad: 'Your 3 boldest hunters die in the hunt.', apply: (st, m) => { m.pred -= 0.35; m.huntDeaths = 3; st.lasting.push({ key: 'hunted', gens: 2, pred: -0.2 }); } },
  fire:     { name: 'Gift of Fire', emoji: '🔥', once: true, good: 'Cold is far less deadly, forever.', bad: 'Forests burn: little food this generation.', apply: (st, m) => { st.fire = true; m.food *= 0.7; } },
  exodus:   { name: 'Exodus', emoji: '🧭', good: 'Your people find a sheltered land: the catastrophe hits half as hard this generation.', bad: '1 in 5 is lost on the road.', apply: (st, m) => { m.shelter = 0.5; m.roadDeaths = 0.2; } },
  raidCard: { name: 'Raid the Weakest', emoji: '⚔️', good: 'Attack the weakest neighbour. Win and you take their food and 3 of their people join you.', bad: 'Lose and your warriors die.', apply: (st, m) => { m.attack = true; } },
  wedding:  { name: 'Royal Wedding', emoji: '💍', once: true, good: 'Peace forever with your strongest neighbour, and 3 of them marry into your people.', bad: 'They grow fat on your gifts.', apply: (st, m) => { const t = strongestTribe(st); if (t >= 0) { st.rivals[t].peace = true; st.rivals[t].food *= 1.3; m.wedding = t; } } },
  twins:    { name: 'Twin Moon', emoji: '🌙', good: 'Twins everywhere: half again as many children.', bad: 'Too many mouths: food runs short.', apply: (st, m) => { m.birthMul *= 1.5; m.food *= 0.8; } },
  grove:    { name: 'Sacred Grove', emoji: '🌳', once: true, good: 'Food is plentiful for the rest of the run.', bad: 'The wild returns: more beasts forever.', apply: (st) => { st.lasting.push({ key: 'grove', gens: 99, food: 1.3, pred: 0.15 }); } },
  elders:   { name: 'Wise Elders', emoji: '🦉', good: 'Children are born wiser, and next time you see 4 cards.', bad: 'Fewer children this generation.', apply: (st, m) => { m.push.brain += 9; m.birthMul *= 0.8; st.bigHand = true; } },
  fishCard: { name: 'Shoals of Fish', emoji: '🐠', good: 'Rich fishing, and children are born with more fins.', bad: 'The sea rises a little this generation.', apply: (st, m) => { m.fish += 0.5; m.push.fins += 8; m.flood += 0.2; } },
  // unlockable
  volcano:  { name: 'Volcano', emoji: '🌋', unlock: true, good: 'Ash makes the land rich: much more food for 2 generations after.', bad: 'Fire and ash: 1 in 4 dies this generation.', apply: (st, m) => { m.roadDeaths = 0.25; m.cause = 'volcano'; st.lasting.push({ key: 'ash', gens: 3, food: 1.6, skipFirst: true }); } },
  comet:    { name: 'Comet', emoji: '☄️', unlock: true, good: c => `The sky burns: children are born with much more ${geneName(c)} and wilder genes.`, gene: true, bad: '1 in 6 dies in the fire.', apply: (st, m, c) => { m.push[c.gene] += 14; m.variation *= 2; m.roadDeaths = 0.16; m.cause = 'comet'; } },
  cave:     { name: 'Cave Shelter', emoji: '🕳️', unlock: true, good: 'Caves shelter everyone from cold and heat this generation.', bad: 'Little food in the dark.', apply: (st, m) => { m.cold -= 0.4; m.heat -= 0.4; m.food *= 0.7; } },
  strangers:{ name: 'Strangers', emoji: '🚶', unlock: true, good: '5 strangers with unusual gifts join your people.', bad: 'They bring a mild sickness.', apply: (st, m) => { m.strangers = 5; m.plague = Math.max(m.plague, 0.15); } },
  taming:   { name: 'Beast Taming', emoji: '🐕', unlock: true, once: true, good: 'Beasts become helpers: far fewer attacks, forever.', bad: 'Your people grow gentler: fewer horns.', apply: (st, m) => { st.lasting.push({ key: 'tamed', gens: 99, pred: -0.25 }); m.push.horns -= 8; } },
  golden:   { name: 'Golden Age', emoji: '👑', unlock: true, good: 'Nothing goes wrong this generation.', bad: 'Next generation you get only 2 cards to choose from.', apply: (st, m) => { m.golden = true; st.smallHand = true; } },
};
export const BASE_DECK = ['winter', 'manna', 'storm', 'prophet', 'plague', 'breed', 'hand', 'hunt', 'fire', 'exodus', 'raidCard', 'wedding', 'twins', 'grove', 'elders', 'fishCard'];
export const UNLOCK_ORDER = ['volcano', 'comet', 'cave', 'strangers', 'taming', 'golden'];
export function cardText(c) {
  const d = CARDS[c.key];
  return { name: d.gene ? `${d.name} ${GENE_INFO[c.gene].name}` : d.name, emoji: d.gene ? GENE_INFO[c.gene].emoji : d.emoji, icon: d.emoji,
    good: typeof d.good === 'function' ? d.good(c) : d.good, bad: typeof d.bad === 'function' ? d.bad(c) : d.bad };
}

// ---------- people ----------
function newPerson(st, rng, genes, hue, extra = {}) {
  const p = { id: st.nextId++, name: makeName(rng), sex: rng.int(2), genes, hue, mother: -1, father: -1, born: st.gen, ...extra };
  return p;
}
function founderGenes(rng, base = {}) { const g = {}; for (const k of GENES) g[k] = Math.round(clamp(rng.normal(base[k] ?? 50, 11), 5, 95)); return g; }
export function avgGenes(people) {
  const g = {}; for (const k of GENES) g[k] = people.length ? people.reduce((a, p) => a + p.genes[k], 0) / people.length : 50;
  return g;
}
export function geneDist(a, b) { return Math.sqrt(GENES.reduce((s, k) => s + (a[k] - b[k]) ** 2, 0)); }

// ---------- a new run ----------
export function newRun({ seed = String(Date.now()), cata = 'ice', deck = BASE_DECK } = {}) {
  const rng = new Rng(seed);
  const st = {
    seed, cata, gen: 1, phase: 'draft', nextId: 1, rngState: 0,
    deck: [...deck], used: [], hand: [], lasting: [], fire: false, immune: false, peace: false, bigHand: false, smallHand: false,
    people: [], rivals: [],
    ruler: -1, dynasty: [], speciesNames: [], founderAvg: null, history: [], log: [], lastPlay: null, over: false, won: false,
  };
  const hue = rng.int(360);
  for (let i = 0; i < 14; i++) st.people.push(newPerson(st, rng, founderGenes(rng), hue + rng.normal(0, 8), { sex: i % 2 }));
  const names = rng.shuffle([...TRIBE_NAMES]);
  for (let t = 0; t < RIVALS; t++) {
    // each neighbour starts with its own leanings (one may already suit what is coming)
    const tribe = { id: t, name: names[t], hue: (hue + 90 + t * 95 + rng.int(40)) % 360, food: 1, peace: false, people: [], gone: 0 };
    const rbase = {}; for (const k of GENES) rbase[k] = 50 + rng.normal(0, 12);
    for (let i = 0; i < 10; i++) tribe.people.push(newPerson(st, rng, founderGenes(rng, rbase), tribe.hue + rng.normal(0, 8), { sex: i % 2, tribe: t }));
    st.rivals.push(tribe);
  }
  st.founderAvg = avgGenes(st.people);
  // the founding ruler: the most remarkable founder
  const first = [...st.people].sort((a, b) => geneDist(b.genes, st.founderAvg) - geneDist(a.genes, st.founderAvg))[0];
  crown(st, first);
  st.rngState = rng.s;
  dealHand(st);
  return st;
}
const rngOf = st => { const r = new Rng(0); r.s = st.rngState; return r; };
const saveRng = (st, r) => { st.rngState = r.s; };

function crown(st, p) {
  st.ruler = p.id; p.royal = true;
  st.dynasty.push({ id: p.id, name: p.name, epithet: epithet(p.genes), gen: st.gen, genes: { ...p.genes }, hue: p.hue, sex: p.sex, line: p.royalLine ?? true });
}
export function ruler(st) { return st.people.find(p => p.id === st.ruler) ?? null; }
export function envFor(st, gen = st.gen) { return CATASTROPHES[st.cata].env(gen); }

// ---------- draft ----------
export function dealHand(st) {
  const r = rngOf(st);
  const n = st.smallHand ? 2 : st.bigHand ? 4 : 3;
  st.smallHand = false; st.bigHand = false;
  const pool = st.deck.filter(k => !(CARDS[k].once && st.used.includes(k)));
  const keys = r.shuffle([...pool]).slice(0, n);
  st.hand = keys.map(key => {
    const c = { key };
    if (CARDS[key].gene) c.gene = r.pick(GENES);
    return c;
  });
  saveRng(st, r);
}

/** Pick a card from the hand: the generation then plays out. Returns the play record for animation. */
export function playCard(st, idx) {
  if (st.phase !== 'draft' || st.over) return null;
  const card = st.hand[idx]; if (!card) return null;
  st.used.push(card.key);
  const m = baseMods(st);
  CARDS[card.key].apply(st, m, card);
  st.hand = [];
  const play = resolveGeneration(st, m, card);
  st.lastPlay = play;
  return play;
}

function baseMods(st) {
  const e = envFor(st);
  const m = { ...e, push: Object.fromEntries(GENES.map(g => [g, 0])), variation: 1, stillborn: 0, extraKids: 0, birthMul: 1, raid: 0, plague: 0,
    breed: null, hand: null, huntDeaths: 0, shelter: 1, roadDeaths: 0, attack: false, wedding: false, noEvolve: false, strangers: 0, golden: false, cause: 'lost' };
  for (const l of st.lasting) {
    if (l.skipFirst) continue;
    if (l.food) m.food *= l.food;
    if (l.pred) m.pred += l.pred;
  }
  // a neighbour that outnumbers you grows restless
  const big = strongestTribe(st);
  if (big >= 0 && st.rivals[big].people.length > st.people.length * 1.15) { m.raid = 0.45; m.raidBy = big; }
  return m;
}

// ---------- the generation ----------
function risks(p, m, st, pop, own = true) {
  const g = p.genes, R = {};
  const ins = (0.6 * g.fur + 0.4 * g.size) / 100;
  const cold = Math.max(0, m.cold * m.shelter - (own && st.fire ? 0.22 : 0));
  R.cold = Math.max(0, cold - ins * 0.95) * 1.3;
  const cool = 1 - (0.55 * g.fur + 0.45 * g.size) / 100;
  R.heat = Math.max(0, m.heat * m.shelter - cool * 0.95) * 1.3;
  const def = (0.4 * g.legs + 0.35 * g.horns + 0.25 * g.size) / 100;
  R.beasts = Math.max(0, m.pred * m.shelter - def * 0.85) * 1.1 + 0.01;
  R.flood = Math.max(0, m.flood * m.shelter - g.fins / 100 * 0.9) * 1.3 + 0.08 * m.flood * m.shelter;
  R.plague = m.plague * (own && st.immune && m.plague < 0.3 ? 0.15 : 1) * (1.15 - 0.3 * g.size / 100);
  R.age = 0.03;
  return R;
}
function need(p) { const g = p.genes; return 1 + 0.007 * (g.size - 50) + 0.005 * (g.horns - 50) + 0.004 * (g.brain - 50); }
function gather(p, m) { const g = p.genes; return Math.max(0.3, 1 + 0.006 * (g.legs - 50) + 0.009 * (g.brain - 50) - 0.007 * Math.max(0, g.fins - 50)) * m.food + m.fish * g.fins / 100; }

const ADAPT = { cold: { fur: 1, size: 0.6 }, heat: { fur: -1, size: -0.6 }, beasts: { legs: 0.8, horns: 0.8, size: 0.4 }, flood: { fins: 1.2 }, starvation: { size: -0.6, brain: 0.6, legs: 0.5 }, plague: { size: 0.3 } };

/** Hazards then births for one people. Records deaths; returns survivors. */
function cull(st, list, m, r, events, own, protectRuler, foodMul = 1) {
  const pop = list.length;
  // food: if the people gather less than they need, the shortfall falls hardest on the hungriest
  const supply = list.reduce((a, p) => a + gather(p, m), 0) * LAND / Math.max(LAND, pop) * foodMul;
  const demand = list.reduce((a, p) => a + need(p), 0);
  const short = Math.max(0, 1 - supply / demand);
  const dead = new Set(), causes = {};
  for (const p of list) {
    if (m.golden && own) continue;
    const R = risks(p, m, st, pop, own);
    R.starvation = Math.min(0.9, short * 1.5 * need(p) / gather(p, m));
    let live = 1; for (const k in R) live *= 1 - Math.min(0.95, R[k]);
    if (own && protectRuler && p.id === st.ruler) live = 1 - (1 - live) * 0.4;
    if (r.chance(1 - live)) {
      // which hazard got them
      let roll = r.next() * Object.values(R).reduce((a, b) => a + b, 0), cause = 'age';
      for (const k in R) { roll -= R[k]; if (roll <= 0) { cause = k; break; } }
      dead.add(p.id); causes[cause] = (causes[cause] ?? 0) + 1;
      events.push({ t: 0.1 + 0.8 * r.next(), kind: 'death', id: p.id, cause, own });
    }
  }
  // starvation never takes the last couple
  const alive = list.filter(p => !dead.has(p.id));
  for (const sex of [0, 1]) if (!alive.some(p => p.sex === sex)) {
    const save = list.find(p => p.sex === sex && dead.has(p.id) && events.find(e => e.id === p.id)?.cause === 'starvation');
    if (save) { dead.delete(save.id); causes.starvation--; const i = events.findIndex(e => e.id === save.id); events.splice(i, 1); alive.push(save); }
  }
  return { alive, causes };
}

function child(st, mom, dad, m, r, adaptPush, hue) {
  const genes = {};
  for (const k of GENES) {
    let v = (mom.genes[k] + dad.genes[k]) / 2 + r.normal(0, 5.5 * m.variation);
    if (r.chance(0.07 * m.variation)) v += r.normal(0, 18);
    v += adaptPush[k] ?? 0;
    genes[k] = Math.round(clamp(v, 1, 99));
  }
  return newPerson(st, r, genes, (mom.hue + dad.hue) / 2 + r.normal(0, 3), { mother: mom.id, father: dad.id, born: st.gen + 1 });
}

function breed(st, adults, m, r, events, own, adaptPush) {
  const kids = [];
  const men = r.shuffle(adults.filter(p => p.sex === 1)), women = r.shuffle(adults.filter(p => p.sex === 0));
  const rl = own ? adults.find(p => p.id === st.ruler) : null;
  // the ruler marries first (the fittest available partner of the other sex)
  if (rl) {
    const mates = rl.sex === 0 ? men : women;
    if (mates.length) { const best = mates.sort((a, b) => fitScore(b, m) - fitScore(a, m))[0]; mates.splice(mates.indexOf(best), 1); mates.unshift(best); }
    const mine = rl.sex === 0 ? women : men; mine.splice(mine.indexOf(rl), 1); mine.unshift(rl);
  }
  const pairs = Math.min(men.length, women.length);
  // food decides family size; capped so the screen stays readable
  const fed = Math.min(1.6, adults.reduce((a, p) => a + gather(p, m), 0) * LAND / Math.max(LAND, adults.length) / Math.max(1, adults.reduce((a, p) => a + need(p), 0)));
  const room = Math.max(0, POP_CAP - adults.length) / POP_CAP;
  for (let i = 0; i < pairs; i++) {
    const mom = women[i], dad = men[i];
    let mean = (1.8 + 1.3 * fed) * m.birthMul * (1.1 - 0.35 * (mom.genes.brain / 100)) * (0.4 + 0.6 * room) + m.extraKids;
    if (m.breed) { const v = (mom.genes[m.breed] + dad.genes[m.breed]) / 2; mean *= Math.max(0.15, 1 + (v - 50) / 18); }
    const royal = own && (mom.id === st.ruler || dad.id === st.ruler);
    if (royal) mean += 1.8;
    let n = 0; for (let k = 0; k < 10; k++) if (r.chance(Math.min(1, mean / 10))) n++;
    if (own && m.noEvolve) n = Math.max(n, 2);
    for (let k = 0; k < n; k++) {
      const push = { ...adaptPush };
      if (royal && m.hand) { push[m.hand] = (push[m.hand] ?? 0) + 18; const other = r.pick(GENES.filter(g => g !== m.hand)); push[other] = (push[other] ?? 0) - 14; }
      const c = child(st, mom, dad, m, r, push, mom.hue);
      if (royal) c.royalLine = true;
      if (m.stillborn && r.chance(m.stillborn)) { events.push({ t: 0.5 + 0.45 * r.next(), kind: 'stillborn', id: c.id, own }); continue; }
      kids.push(c);
      events.push({ t: 0.35 + 0.6 * r.next(), kind: 'birth', id: c.id, parent: mom.id, own });
    }
  }
  return kids;
}
function fitScore(p, m) {
  const R = risks(p, m, { fire: false, immune: false }, 1, false);
  return -Object.values(R).reduce((a, b) => a + b, 0) + 0.2 * gather(p, m) / need(p);
}
function adaptFrom(causes, total, m) {
  const push = Object.fromEntries(GENES.map(g => [g, 0]));
  if (m.noEvolve) return push;
  const n = Object.values(causes).reduce((a, b) => a + b, 0);
  // "satisfying over realistic": children are born a step further along whatever killed their parents' generation
  if (n) for (const [c, k] of Object.entries(causes)) {
    const dir = ADAPT[c]; if (!dir || k <= 0) continue;
    const w = Math.min(1, k / Math.max(4, total * 0.25));
    for (const [g, d] of Object.entries(dir)) push[g] += 8 * w * d;
  }
  for (const g of GENES) push[g] += m.push[g];
  return push;
}

function resolveGeneration(st, m, card) {
  const r = rngOf(st);
  const events = [];
  const before = { pop: st.people.length, avg: avgGenes(st.people), rivalPop: rivalCount(st) };
  let people = [...st.people];
  const extraDeaths = {};
  const kill = (p, cause, t) => { people = people.filter(q => q !== p); extraDeaths[cause] = (extraDeaths[cause] ?? 0) + 1; events.push({ t, kind: 'death', id: p.id, cause, own: true }); };
  // card-made losses come first
  if (m.roadDeaths) for (const p of [...people]) if (people.length > 2 && r.chance(m.roadDeaths)) kill(p, m.cause, 0.05 + 0.2 * r.next());
  if (m.huntDeaths) for (const p of [...people].sort((a, b) => b.genes.horns - a.genes.horns).slice(0, m.huntDeaths)) if (people.length > 2) kill(p, 'hunt', 0.1 + 0.2 * r.next());
  // raids
  let raidResult = null;
  const foe = m.attack ? weakestTribe(st) : m.raidBy ?? strongestTribe(st);
  if (foe >= 0 && (m.attack || (m.raid && r.chance(m.raid)))) raidResult = fight(st, people, m.attack, foe, r, events);
  people = people.filter(p => !raidResult?.lost?.includes(p.id));
  if (raidResult?.won && m.attack) m.food *= 1.4;
  // newcomers
  const joiners = [];
  const takeRivals = (n, t) => { const tp = st.rivals[t].people; for (let i = 0; i < n && tp.length > 2; i++) { const q = tp.splice(r.int(tp.length), 1)[0]; delete q.tribe; joiners.push(q); events.push({ t: 0.15 + 0.2 * r.next(), kind: 'join', id: q.id, from: t, own: true }); } };
  if (raidResult?.won && m.attack) takeRivals(3, foe);
  if (m.wedding !== false && m.wedding != null) takeRivals(3, m.wedding);
  for (let i = 0; i < m.strangers; i++) { const s = newPerson(st, r, founderGenes(r, Object.fromEntries(GENES.map(g => [g, r.pick([20, 50, 80])]))), r.int(360)); joiners.push(s); events.push({ t: 0.15 + 0.2 * r.next(), kind: 'join', id: s.id, own: true }); }
  people.push(...joiners);
  // hazards
  const { alive, causes } = cull(st, people, m, r, events, true, true);
  for (const [k, v] of Object.entries(extraDeaths)) causes[k] = (causes[k] ?? 0) + v;
  const rivalM = { ...baseMods(st), push: Object.fromEntries(GENES.map(g => [g, 0])), food: envFor(st).food, cold: envFor(st).cold, heat: envFor(st).heat, flood: envFor(st).flood, pred: envFor(st).pred, raid: 0, breed: null, hand: null, extraKids: 0, birthMul: 1, noEvolve: false };
  const rcs = st.rivals.map(t => { const c = cull(st, t.people, rivalM, r, events, false, false, t.food); for (const e of events) if (!e.own && e.tribe == null) e.tribe = t.id; return c; });
  // breeding (selection happens through who survived and, for some cards, who has most children)
  const push = adaptFrom(causes, before.pop, m);
  if (m.breed) push[m.breed] += 4;
  const kids = breed(st, alive, m, r, events, true, push);
  const rKids = st.rivals.map((t, i) => { const k = breed(st, rcs[i].alive, rivalM, r, events, false, adaptFrom(rcs[i].causes, t.people.length, rivalM)); for (const c of k) c.tribe = t.id; for (const e of events) if (!e.own && e.tribe == null) e.tribe = t.id; return k; });
  // the old generation passes on; children become the new generation
  const oldRuler = alive.find(p => p.id === st.ruler) ?? null;
  st.people = kids;
  const lostTribes = [];
  st.rivals.forEach((t, i) => {
    t.people = rKids[i];
    for (const sex of [0, 1]) if (t.people.length && !t.people.some(p => p.sex === sex)) { const e = rcs[i].alive.find(p => p.sex === sex); if (e) t.people.push(e); }
    if (!t.people.length && !t.gone) { t.gone = st.gen; lostTribes.push(t.name); }
  });
  // a people never dies out just because the children were all boys or all girls: a surviving elder stays on
  for (const sex of [0, 1]) if (!st.people.some(p => p.sex === sex)) {
    const elder = alive.find(p => p.sex === sex);
    if (elder) { elder.elder = true; st.people.push(elder); }
  }
  for (const l of st.lasting) { if (l.skipFirst) l.skipFirst = false; l.gens--; }
  st.lasting = st.lasting.filter(l => l.gens > 0);
  const after = avgGenes(st.people.length ? st.people : alive);
  const play = {
    gen: st.gen, card, env: { cold: m.cold, heat: m.heat, pred: m.pred, flood: m.flood, food: m.food, fish: m.fish }, events: events.sort((a, b) => a.t - b.t),
    adults: people.map(p => p.id), rivals: [...rcs.flatMap(c => c.alive.map(p => p.id)), ...[...events].filter(e => !e.own && e.kind === 'death').map(e => e.id)], lostTribes,
    deaths: causes, births: kids.length, survivors: alive.length, popBefore: before.pop, popAfter: st.people.length,
    rivalBefore: before.rivalPop, rivalAfter: rivalCount(st), raid: raidResult ? { won: raidResult.won, attacked: !!m.attack, tribe: st.rivals[foe].name, lostN: raidResult.lost.length, killedN: raidResult.killed } : null,
    joined: joiners.length, avgBefore: before.avg, avgAfter: after, rulerSurvived: !!oldRuler, rulerKids: kids.filter(k => k.mother === st.ruler || k.father === st.ruler).map(k => k.id),
    people: Object.fromEntries([...people, ...kids].map(p => [p.id, p])), rivalPeople: Object.fromEntries([...rcs.flatMap(c => c.alive), ...rKids.flat()].map(p => [p.id, p])),
  };
  saveRng(st, r);
  // species
  const d = geneDist(after, st.founderAvg);
  const level = Math.floor(d / 22);
  if (st.people.length && level > st.speciesNames.length) { const nm = speciesName(after, st.founderAvg); st.speciesNames.push({ gen: st.gen, ...nm }); play.newSpecies = nm; }
  st.history.push({ gen: st.gen, card: cardText(card).name, pop: st.people.length, deaths: causes, births: kids.length, avg: after, rival: rivalCount(st) });
  // what's next
  if (st.people.length === 0 || (st.gen < MAX_GEN && !(st.people.some(p => p.sex === 0) && st.people.some(p => p.sex === 1)))) {
    st.over = true; st.won = false; st.phase = 'end'; play.extinct = true;
  } else if (st.gen >= MAX_GEN) {
    st.over = true; st.won = st.people.length >= 2; st.phase = 'end';
  } else st.phase = 'heir';
  play.heirs = heirCandidates(st).map(p => p.id);
  return play;
}

export const rivalCount = st => st.rivals.reduce((a, t) => a + t.people.length, 0);
const tribePower = t => t.people.reduce((a, p) => a + (0.4 * p.genes.horns + 0.3 * p.genes.size + 0.3 * p.genes.legs) / 100, 0);
/** The biggest neighbour you are not at peace with (-1 if none). */
export function strongestTribe(st) { let b = -1; st.rivals.forEach((t, i) => { if (!t.peace && t.people.length && (b < 0 || t.people.length > st.rivals[b].people.length)) b = i; }); return b; }
function weakestTribe(st) { let b = -1; st.rivals.forEach((t, i) => { if (!t.peace && t.people.length > 2 && (b < 0 || tribePower(t) < tribePower(st.rivals[b]))) b = i; }); return b; }

function fight(st, people, weAttack, ti, r, events) {
  const tribe = st.rivals[ti];
  const pow = list => list.reduce((a, p) => a + (0.4 * p.genes.horns + 0.3 * p.genes.size + 0.3 * p.genes.legs) / 100, 0);
  const us = pow(people) * (0.8 + 0.4 * r.next()), them = pow(tribe.people) * (0.8 + 0.4 * r.next());
  const won = us >= them;
  const lost = [];
  const ourLoss = won ? 0.08 : 0.22, theirLoss = won ? 0.22 : 0.08;
  for (const p of [...people]) if (people.length - lost.length > 2 && r.chance(ourLoss)) { lost.push(p.id); events.push({ t: 0.15 + 0.2 * r.next(), kind: 'death', id: p.id, cause: 'battle', own: true }); }
  let killed = 0;
  for (const p of [...tribe.people]) if (tribe.people.length > 3 && r.chance(theirLoss)) { tribe.people.splice(tribe.people.indexOf(p), 1); killed++; events.push({ t: 0.15 + 0.2 * r.next(), kind: 'death', id: p.id, cause: 'battle', own: false, tribe: ti }); }
  events.push({ t: 0.12, kind: 'raid', won, attacked: weAttack, tribe: ti });
  return { won, lost, killed };
}

/** Who can take the throne: the ruler's children first, then the most remarkable of the rest. */
export function heirCandidates(st) {
  const kids = st.people.filter(p => p.royalLine);
  const pool = kids.length >= 2 ? kids : [...kids, ...st.people.filter(p => !p.royalLine).sort((a, b) => geneDist(b.genes, avgGenes(st.people)) - geneDist(a.genes, avgGenes(st.people)))];
  return pool.slice(0, 4);
}

export function chooseHeir(st, id) {
  if (st.phase !== 'heir') return false;
  const p = st.people.find(q => q.id === id) ?? heirCandidates(st)[0];
  if (!p) return false;
  for (const q of st.people) q.royalLine = false;
  st.gen++;
  crown(st, p);
  st.dynasty[st.dynasty.length - 1].line = !!(p.mother === st.dynasty[st.dynasty.length - 2]?.id || p.father === st.dynasty[st.dynasty.length - 2]?.id);
  st.phase = 'draft';
  dealHand(st);
  return true;
}

export function speciesName(avg, founder) {
  const ch = GENES.map(g => ({ g, d: avg[g] - founder[g] })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2).filter(x => Math.abs(x.d) > 6);
  if (!ch.length) return { common: 'New Folk', latin: 'Geo novus' };
  const word = x => x.d > 0 ? GENE_INFO[x.g].up : GENE_INFO[x.g].down;
  const lat = x => x.d > 0 ? GENE_INFO[x.g].latUp : GENE_INFO[x.g].latDown;
  const common = ch.length > 1 ? `${word(ch[1])} ${word(ch[0])} Ones` : `${word(ch[0])} Ones`;
  return { common, latin: 'Geo ' + ch.map(lat).join(' ') };
}

// ---------- scoring ----------
export function score(st) {
  const pop = st.people.length;
  const evo = geneDist(avgGenes(st.people.length ? st.people : [{ genes: st.founderAvg }]), st.founderAvg);
  const unbroken = st.dynasty.every((d, i) => i === 0 || d.line);
  const stars = !st.won ? 0 : 1 + (pop >= 20 ? 1 : 0) + (st.speciesNames.length >= 2 ? 1 : 0);
  const pts = st.won ? Math.round(pop * 10 + evo * 3 + (unbroken ? 50 : 0) + (pop > biggestRival(st) ? 40 : 0)) : Math.round(st.gen * 10 + evo);
  return { stars, pts, pop, evo: Math.round(evo), unbroken, beatRivals: pop > biggestRival(st) };
}
export function biggestRival(st) { return Math.max(0, ...st.rivals.map(t => t.people.length));
}

/** How ready one person is for a given generation's world (0 = doomed, 1 = safe), ignoring food. */
export function readiness(p, gen, st) {
  const e = envFor(st, gen);
  const R = risks(p, { ...e, shelter: 1, plague: 0 }, st, 1, true);
  delete R.plague; delete R.age;
  return Math.max(0, 1 - Object.values(R).reduce((a, b) => a + b, 0));
}
/** The main danger of a catastrophe in a generation (0..1), for the threat meter. */
export function threat(cata, gen) { const e = CATASTROPHES[cata].env(gen); return Math.min(1, Math.max(e.cold, e.heat, e.pred, e.flood)); }
export const CAUSE = {
  cold: { emoji: '❄️', text: 'froze' }, heat: { emoji: '☀️', text: 'died of heat' }, beasts: { emoji: '🐺', text: 'was taken by beasts' },
  flood: { emoji: '🌊', text: 'drowned' }, starvation: { emoji: '🍂', text: 'starved' }, plague: { emoji: '🦠', text: 'died of plague' },
  age: { emoji: '🕯️', text: 'died young' }, battle: { emoji: '⚔️', text: 'fell in battle' }, hunt: { emoji: '🏹', text: 'died in the hunt' },
  volcano: { emoji: '🌋', text: 'was lost to the volcano' }, comet: { emoji: '☄️', text: 'was lost to the comet' }, lost: { emoji: '🧭', text: 'was lost on the road' },
};
