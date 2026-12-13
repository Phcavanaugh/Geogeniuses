// Simple mode: the end-of-year report the god reads before choosing a nudge.
import { ERAS, TECH_BY, type Sim } from './sim';
import { BUCKETS, BUCKET_BY, bucketStats, bucketFromMeans, BlessAction, applyBlessing, decreeScore } from '../genetics/buckets';
import type { Civ, CivGod, GodTemper, Person } from './types';
import { Rng } from '../rng';
import { getRel, enemiesOf, strength } from './diplomacy';
import { TI } from '../genetics/genetics';
import powerCfg from '../config/powers.json';
const POWER_CFG = powerCfg as any;
import { CAUSE_TO_BUCKET } from './selection';

/** A feast feeds the whole village for a season (at least 300 food). */
export function feastFood(st: { members: number[] }) { return Math.max(300, 90 * st.members.length); }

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

/** How a rival god's powers cost and recharge (the same prices the player pays). */
export const RIVAL_POWERS: Record<string, { mana: number; years: number }> = {
  grant_tech: { mana: 60, years: 1 }, fertility: { mana: 30, years: 1 }, feast: { mana: 25, years: 1 }, bless_harvest: { mana: 20, years: 1 }, encourage_peace: { mana: 30, years: 1 },
};
/** Rival decrees: how many adults a people needs before its god bothers, and the share barred (the bottom of the gift). */
const RIVAL_DECREE = { minAdults: 15, share: 0.15 };
/** Rival gods keep this much mana for emergencies and spend the rest on their favourite powers. */
const RIVAL_RESERVE = 60;
/** Rival gods stop strengthening a gift once it reaches this, or this far above the people's average gift. */
const RIVAL_GIFT_CEIL = 80, RIVAL_GIFT_LEAD = 15;
/** Rival gods won't pay for a gift with one that is already this low (50 = an average founder). */
const RIVAL_GIFT_FLOOR = 35;
const RIVAL_SURPLUS: Record<GodTemper, string[]> = {
  sensible: ['grant_tech', 'fertility', 'feast'],
  nurturing: ['fertility', 'feast', 'grant_tech'],
  warlike: ['fertility', 'grant_tech', 'feast'],
  scholarly: ['grant_tech', 'fertility', 'feast'],
  trickster: ['grant_tech', 'fertility', 'feast'],
};

/** Which gift a temperament likes to strengthen, and which it is happy to give up for it. */
const TEMPER_TRADE: Record<GodTemper, { raise: string[]; spend: string[] }> = {
  sensible: { raise: ['mind', 'health', 'family', 'hardy'], spend: ['work', 'brawn', 'heart'] },
  nurturing: { raise: ['health', 'family', 'heart'], spend: ['brawn', 'work'] },
  warlike: { raise: ['brawn', 'hardy'], spend: ['heart', 'mind'] },
  scholarly: { raise: ['mind', 'work'], spend: ['brawn', 'heart'] },
  trickster: { raise: [], spend: [] },
};

/** A rival civilization's mana income for `years` years (from its own people's devotion, like the player's). */
export function rivalManaIncome(sim: Sim, civ: number, years: number) {
  let sum = 0, n = 0;
  for (const p of sim.people) if (p.civ === civ && sim.isAdult(p)) { sum += p.p[TI.spirituality] / 100; n++; }
  const piety = n ? sum / n : 0;
  const regen = POWER_CFG.manaRegenBase + POWER_CFG.manaRegenFaith * Math.pow(piety, 1.5);
  // the same payout the player gets in checkpoint mode (≈50 per 10 years at average devotion)
  return 200 * regen * years / 20;
}

/**
 * The computer gods. They act only at the moments the player is offered a blessing (so skipping ahead
 * or blessing every few years gives them no extra turns). They play by the player's rules: in checkpoint
 * and generations mode they spend gift points (strengthening one gift at the cost of another, or adding
 * variety), spend their own mana on the same powers at the same prices, and may issue a decree.
 * Their temperament decides what they care about. Deterministic (uses only the report and a seeded stream).
 */
export function rivalGods(sim: Sim, times = 1, years = 1) {
  const g = sim.gen;
  for (const c of sim.civs) {
    if (!c.alive || godOf(c) !== 'rival') continue;
    if (!g && sim.blessings.some(b => b.civ === c.id && b.year === sim.year)) continue;
    const r = yearReport(sim, c.id);
    if (!r.alive) continue;
    const temper: GodTemper = c.temper ?? 'sensible';
    const rng = new Rng(sim.seed, `rival:${sim.year}:${c.id}`);
    const pop = sim.people.filter(p => p.civ === c.id);
    const mean = (k: string) => r.buckets.find(b => b.key === k)!.mean;
    // what this people needs most: what killed them, else hunger, else the temperament's favourite, else their weakest gift
    // a god that keeps pouring into one gift ends up lopsided (a people of Hardiness 94 and Mind 53): once a gift is far
    // above the people's other gifts, or very high, it is left alone and the next need gets the points
    const avgGift = r.buckets.reduce((a, b) => a + b.mean, 0) / r.buckets.length;
    const tooHigh = (k: string) => mean(k) >= RIVAL_GIFT_CEIL || mean(k) >= avgGift + RIVAL_GIFT_LEAD;
    if (c.godFocus && tooHigh(c.godFocus)) c.godFocus = undefined;
    const need = (allowOmen = true): string => {
      const omen0 = r.omens.find(o => o.bucket !== 'mind' || r.omens.length === 1)?.bucket;
      const omen = omen0 && !tooHigh(omen0) ? omen0 : undefined;
      const pref0 = TEMPER_TRADE[temper].raise, pref = pref0.filter(k => !tooHigh(k)).length ? pref0.filter(k => !tooHigh(k)) : pref0;
      if (temper === 'trickster') return r.buckets[rng.int(r.buckets.length)].key;
      // a god sticks with its plan for a while instead of chasing every omen; a serious threat changes it
      const serious = allowOmen && omen && pref.includes(omen) && r.deaths > 0 && r.causes.some(([k, n]) => CAUSE_TO_BUCKET[k]?.[0] === omen && n >= Math.max(3, r.deaths * 0.25));
      if (serious) return omen!;
      if (c.godFocus && pref.includes(c.godFocus) && rng.chance(0.75)) return c.godFocus;
      if (pref.length) return [...pref].sort((a, b) => mean(a) - mean(b))[0];
      if (omen) return omen;
      return [...r.buckets].sort((a, b) => a.mean - b.mean)[0].key;
    };
    const used = new Set<string>();
    let raised: string | null = null;
    for (let k = 0; k < times; k++) {
      // checkpoint/generations: most points go into strengthening one gift; the last one adds variety
      if (g && k < Math.max(1, times - 1)) {
        const up: string = raised ?? need();
        // what to pay with: a sensible god takes from whatever its people have most of (keeping them balanced, so it
        // never drains the gift its decree protects); the others from the gifts they care least about, but never
        // below RIVAL_GIFT_FLOOR (then any gift above the floor; if none, add variety instead)
        const above = (x: string) => x !== up && mean(x) >= RIVAL_GIFT_FLOOR;
        const spendPref = temper === 'sensible' ? [] : TEMPER_TRADE[temper].spend.filter(above);
        const pool = spendPref.length ? spendPref : r.buckets.map(b => b.key).filter(x => above(x) && (temper === 'sensible' || (x !== 'family' && x !== 'health')));
        const from = [...pool].sort((a, b) => mean(b) - mean(a))[0];
        if (!from) { used.add(up); sim.bless(c.id, up, 'widen'); g.log.push({ round: g.round, civ: c.id, action: 'widen', bucket: up }); continue; }
        applyBlessing(pop, up, 'raise', new Rng(sim.seed, `rtrade:${sim.tick}:${c.id}:${k}`), p => sim.maxHealthFor(p.p), 3);
        applyBlessing(pop, from, 'lower', new Rng(sim.seed, `rtrade2:${sim.tick}:${c.id}:${k}`), p => sim.maxHealthFor(p.p), 3);
        g.log.push({ round: g.round, civ: c.id, action: 'trade', bucket: up, from });
        raised = up; used.add(up); c.godFocus = up;
        continue;
      }
      const left = r.buckets.filter(b => !used.has(b.key));
      if (!left.length) break;
      const want = raised && !used.has(raised) ? raised : need(!!g);
      const bucket = temper === 'trickster' ? left[rng.int(left.length)].key : (!used.has(want) ? want : [...left].sort((a, b) => a.sd - b.sd)[0].key);
      used.add(bucket);
      sim.bless(c.id, bucket, 'widen');
      if (g) g.log.push({ round: g.round, civ: c.id, action: 'widen', bucket });
    }
    if (pop.length) sim.bucketSnap[c.id] = bucketStats(pop).map(x => x.mean);

    // eugenics: every rival god weeds out the bottom of a gift it cares about with a decree, as the player can.
    // Warlike gods breed for brawn or hardiness, scholarly ones for mind, nurturing ones for health or family
    // (whatever they are building), sensible ones shore up their people's weakest gift, tricksters pick at random.
    if (g) {
      const target = temper === 'sensible' ? [...r.buckets].sort((a, b) => a.mean - b.mean)[0].key
        : temper === 'trickster' ? r.buckets[rng.int(r.buckets.length)].key : raised;
      const adults = target ? pop.filter(p => sim.isAdult(p)).map(p => decreeScore(p.p, 'b:' + target)).sort((a, b) => a - b) : [];
      // ...but never while the people is small or shrinking: a decree then could wipe them out
      if (target && adults.length >= RIVAL_DECREE.minAdults && r.pop >= r.popBefore) {
        g.decrees ??= {};
        g.decrees[c.id] = { target: 'b:' + target, threshold: Math.round(adults[Math.floor(adults.length * RIVAL_DECREE.share)]) };
      }
    }

    // mana and powers
    const open = c.godMana ?? 0;
    c.godMana = Math.min(POWER_CFG.manaMax * (g ? 3 : 1), open + rivalManaIncome(sim, c.id, years));
    const earned = Math.round(c.godMana - open), before = c.godMana;
    rivalPowers(sim, c, r, temper, pop);
    c.godManaFlow = { open: Math.round(open), earned, spent: Math.round(before - (c.godMana ?? 0)) };

    // a deed in character, now and then
    if (!rng.chance(0.35)) continue;
    const others = sim.civs.filter(o => o.alive && o.id !== c.id);
    if (temper === 'scholarly') { c.knowledge += 60; sim.logEvent(c.id, 'deed', `Their god grants ${c.name} a flash of insight.`, true); }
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

/** A rival god spends its mana where its people need it most. */
function rivalPowers(sim: Sim, c: Civ, r: YearReport, temper: GodTemper, pop: Person[]) {
  const ready = c.godReady ??= {};
  const leader = Math.max(...sim.civs.filter(o => o.alive).map(o => o.techs.length));
  const biggest = Math.max(...sim.civs.filter(o => o.alive).map(o => sim.people.filter(p => p.civ === o.id).length));
  const enemies = enemiesOf(sim, c.id);
  const weakerAtWar = enemies.some(e => strength(sim, c.id) < 0.8 * strength(sim, e));
  const sts = sim.settlements.filter(s => s.civ === c.id && s.members.length);
  const wants: Record<string, boolean> = {
    encourage_peace: weakerAtWar,
    feast: r.fed < 0.8 || r.causes.some(([k, n]) => k === 'starvation' && n >= 2),
    bless_harvest: r.fed < 0.85 && sim.buildings.some(b => b.civ === c.id && b.type === 'farm' && b.complete && b.stage === 1),
    // no point blessing a people with nobody left to start a family
    fertility: (r.pop < r.popBefore || r.pop < 0.6 * biggest) && r.pop >= 4 && sim.hasCouple(c.id),
    grant_tech: leader - c.techs.length >= 2 || temper === 'scholarly',
  };
  const order: Record<GodTemper, string[]> = {
    sensible: ['encourage_peace', 'feast', 'fertility', 'grant_tech', 'bless_harvest'],
    nurturing: ['feast', 'fertility', 'encourage_peace', 'bless_harvest', 'grant_tech'],
    warlike: ['fertility', 'feast', 'grant_tech', 'bless_harvest', 'encourage_peace'],
    scholarly: ['grant_tech', 'encourage_peace', 'feast', 'fertility', 'bless_harvest'],
    trickster: ['fertility', 'grant_tech', 'feast', 'encourage_peace', 'bless_harvest'],
  };
  // the same prices the player pays: at a checkpoint each extra use of a power costs twice the last
  const uses: Record<string, number> = {};
  const price = (key: string) => RIVAL_POWERS[key].mana * (sim.gen ? Math.pow(2, uses[key] ?? 0) : 1);
  const use = (key: string): string => {
    if (key === 'grant_tech') {
      const t = c.research && !c.techs.includes(c.research) && sim.techReady(c, c.research) ? c.research : sim.chooseResearch(c);
      if (!t) return '';
      c.knowledge += TECH_BY[t].cost; sim.learnTech(c, t); return `Their god grants ${c.name} ${TECH_BY[t].name}.`;
    }
    if (key === 'fertility') {
      if (pop.length < 4 || !sim.hasCouple(c.id)) return '';
      if ((c.buffs.fertility ?? 0) > sim.tick && !sim.gen) return '';
      const yr = sim.cfg.daysPerYear * sim.cfg.ticksPerDay;
      c.buffs.fertility = Math.max(sim.tick, c.buffs.fertility ?? 0) + 2 * yr; return `Their god blesses ${c.name} with children.`;
    }
    if (key === 'feast') {
      const st = [...sts].sort((a, b) => a.store.food / Math.max(1, a.members.length) - b.store.food / Math.max(1, b.members.length))[0];
      if (!st) return '';
      const amt = feastFood(st); st.store.food += amt; sim.ledger.foodDivine = (sim.ledger.foodDivine ?? 0) + amt; return `Their god sends ${c.name} of ${st.name} a great feast.`;
    }
    if (key === 'bless_harvest') {
      let k = 0;
      for (const b of sim.buildings) if (b.civ === c.id && b.type === 'farm' && b.complete && b.stage === 1) { b.growth = sim.cfg.farm.growDays; b.stage = 2; sim.dirty.add(b.tile); k++; }
      return k ? `Their god ripens ${k} of ${c.name}${c.name.endsWith('s') ? "'" : "'s"} fields overnight.` : '';
    }
    if (key === 'encourage_peace') {
      for (const e of enemies) { const rel = getRel(sim, c.id, e); rel.opinion = Math.min(100, rel.opinion + 40); rel.weariness = 1e6; }
      return `Their god fills ${c.name} with a longing for peace.`;
    }
    return '';
  };
  const pay = (key: string, text: string) => {
    const cost = price(key);
    c.godMana = (c.godMana ?? 0) - cost; ready[key] = sim.year + RIVAL_POWERS[key].years; uses[key] = (uses[key] ?? 0) + 1;
    sim.logEvent(c.id, 'deed', `${text} (${cost} mana)`, true);
  };
  // first what the people need
  for (const key of order[temper]) {
    if (!wants[key] || (c.godMana ?? 0) < price(key) || (ready[key] ?? 0) > sim.year) continue;
    const text = use(key);
    if (text) pay(key, text);
  }
  // then, at a checkpoint, spend what's left above a reserve on what the god likes (no hoarding)
  if (sim.gen) for (let n = 0; n < 6; n++) {
    const key = RIVAL_SURPLUS[temper].find(k => (c.godMana ?? 0) - price(k) >= RIVAL_RESERVE && (k !== 'feast' || r.fed < 0.92));
    if (!key) break;
    const text = use(key);
    if (!text) { uses[key] = 99; continue; } // nothing to buy with it (e.g. no technology ready): try the next
    pay(key, text);
  }
  void pop;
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
