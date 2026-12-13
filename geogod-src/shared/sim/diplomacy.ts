// Civilizations meeting: contact, opinion, trade, migrants, alliances, war and peace.
// Called monthly from Sim.daily; behaviour hooks (warriors, raids, defence) live in sim.ts.
import type { Sim } from './sim';
import type { Civ, Relation, Person, Settlement } from './types';
import { Act, Job } from './types';
import { TI } from '../genetics/genetics';
import techCfg from '../config/techs.json';
const TC = techCfg as any;

export function relKey(a: number, b: number) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
export function getRel(sim: Sim, a: number, b: number): Relation {
  const k = relKey(a, b);
  let r = sim.relations[k];
  if (!r) r = sim.relations[k] = { a: Math.min(a, b), b: Math.max(a, b), opinion: 0, state: 'none', contact: false, since: sim.tick, weariness: 0, truceUntil: 0, deaths: [0, 0], traded: 0 };
  return r;
}
export function atWar(sim: Sim, a: number, b: number) { return a !== b && sim.relations[relKey(a, b)]?.state === 'war'; }
export function enemiesOf(sim: Sim, civ: number): number[] {
  const out: number[] = [];
  for (const r of Object.values(sim.relations)) if (r.state === 'war') { if (r.a === civ && sim.civs[r.b].alive) out.push(r.b); else if (r.b === civ && sim.civs[r.a].alive) out.push(r.a); }
  return out;
}

function avgTrait(sim: Sim, civ: number, key: string) {
  let s = 0, n = 0;
  for (const p of sim.people) if (p.civ === civ && sim.isAdult(p)) { s += p.p[TI[key]]; n++; }
  return n ? s / n / 100 : 0.5;
}
export function warlike(sim: Sim, civ: number) {
  return avgTrait(sim, civ, 'aggression') + 0.5 * avgTrait(sim, civ, 'ambition') - 0.5 * avgTrait(sim, civ, 'empathy') - 0.3 * avgTrait(sim, civ, 'cooperation');
}
export function weaponMul(sim: Sim, civ: number) {
  const techs = sim.civs[civ].techs;
  return 1 + 0.25 * (sim.cfg.diplomacy.weaponTechs as string[]).filter(t => techs.includes(t)).length;
}
export function combatPower(sim: Sim, p: Person) {
  const t = (k: string) => p.p[TI[k]] / 100;
  return (0.4 * t('strength') + 0.2 * t('agility') + 0.15 * t('endurance') + 0.15 * t('bodySize') + 0.1 * t('dexterity'))
    * (0.6 + 0.8 * t('courage')) * Math.max(0.2, p.health / p.maxHealth) * weaponMul(sim, p.civ) * (sim.isAdult(p) ? 1 : 0.3)
    * (1 + 0.6 * (p.combat ?? 0)) * (sim.settlements[p.settlement] ? (sim.sEff(p.settlement).weapons ?? 1) : 1);
}
export function strength(sim: Sim, civ: number) {
  // trained, ready soldiers count for more: a standing army deters attackers
  let s = 0; for (const p of sim.people) if (p.civ === civ && sim.isAdult(p)) s += combatPower(sim, p) * (p.job === Job.Soldier ? 1.8 : 1); return s;
}

const INCIDENTS = [
  'Hunters from {X} and {Y} clash over a herd of deer.',
  'A {X} scout is chased off {Y} land.',
  '{Y} accuse {X} of stealing from their fields.',
  'A quarrel at the border leaves {X} and {Y} bitter.',
  '{X} woodcutters are caught felling trees in {Y} forests.',
  'An insult at a {Y} feast angers the visiting {X}.',
];

export function diplomacyMonthly(sim: Sim) {
  const d = sim.cfg.diplomacy, r = sim.rng.events;
  const alive = sim.civs.filter(c => c.alive);
  const live = (c: Civ) => sim.settlements.filter(s => s.civ === c.id && s.members.length > 0);
  const foodDays = (s: Settlement) => s.store.food / Math.max(1, s.members.length);
  // how many tiles of each pair's territories touch (competition for the same land)
  const W = sim.world.w, own = sim.world.owner, border = new Map<number, number>();
  for (let t = 0; t < own.length; t++) {
    const a = own[t]; if (a < 0) continue;
    for (const n of [t + 1, t + W]) { const b = own[n]; if (b === undefined || b < 0 || b === a || (n === t + 1 && n % W === 0)) continue; const k = a < b ? a * 64 + b : b * 64 + a; border.set(k, (border.get(k) ?? 0) + 1); }
  }
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const A = alive[i], B = alive[j];
    const rel = getRel(sim, A.id, B.id);
    const sa = live(A), sb = live(B);
    let minD = Infinity, near = 0;
    for (const x of sa) for (const y of sb) { const dd = sim.dist(x.center, y.center); minD = Math.min(minD, dd); if (dd < d.nearDistance) near++; }
    const wasContact = rel.contact;
    rel.contact = minD < d.contactDistance;
    if (!rel.contact && rel.state !== 'war') continue;
    if (!wasContact && rel.contact) {
      // only the very first contact is news; drifting out of reach and back again is not (state stays 'peace' after the first)
      if (rel.state === 'none' && !rel.met) sim.logEvent(A.id, 'contact', `${A.name} meet ${B.name} for the first time.`, true);
      if (rel.state === 'none') rel.state = 'peace';
    }
    if (rel.contact) rel.met = true;
    // opinion drifts with temperament, crowding and trade
    // devout peoples are zealous: they think less of neighbours who don't share their faith
    const temper = (c: number) => 2 * (avgTrait(sim, c, 'cooperation') - 0.5) + 2 * (avgTrait(sim, c, 'empathy') - 0.5) - 3 * (avgTrait(sim, c, 'aggression') - 0.5) - 2 * Math.max(0, avgTrait(sim, c, 'spirituality') - 0.45);
    let delta = temper(A.id) + temper(B.id) - near * d.borderFriction + (r.next() - 0.5) * 4;
    // competition: long shared borders, crowded land and a much stronger neighbour all breed resentment
    const touching = border.get(A.id < B.id ? A.id * 64 + B.id : B.id * 64 + A.id) ?? 0;
    delta -= Math.min(d.borderTileFrictionMax, touching / d.borderTilesPerPoint);
    const crowded = [...sa, ...sb].some(s => s.members.length > sim.cfg.migration.crowdedPop);
    if (crowded && touching > 0) delta -= d.crowdFriction;
    const sA0 = strength(sim, A.id), sB0 = strength(sim, B.id);
    if (Math.max(sA0, sB0) > d.greedRatio * Math.max(0.01, Math.min(sA0, sB0))) delta -= d.greedFriction;
    if (rel.state === 'ally') delta += 1;
    if (rel.state === 'war') delta -= 1;
    // over time grudges fade and warm feelings cool (pull toward neutral)
    // an aggressive player's people sour on their neighbours faster
    for (const C of [A, B]) if ((C.god ?? 'player') === 'player' && sim.gen?.stance?.[C.id] === 'aggressive') delta -= d.aggressiveFriction ?? 1.5;
    rel.opinion += delta - rel.opinion * d.opinionDecay;
    // border incidents: hunters clash, herds are stolen, someone is insulted
    if (rel.state !== 'war' && r.chance(d.incidentChance * (rel.state === 'ally' ? 0.3 : 1) * (touching > 0 ? 1.5 : 1))) {
      const hit = d.incidentMin + r.next() * (d.incidentMax - d.incidentMin);
      rel.opinion -= hit;
      const [X, Y] = r.chance(0.5) ? [A, B] : [B, A];
      const what = INCIDENTS[r.int(INCIDENTS.length)];
      sim.logEvent(X.id, 'incident', what.replace('{X}', X.name).replace('{Y}', Y.name), false);
    }
    rel.opinion = Math.max(-100, Math.min(100, rel.opinion));

    if (rel.state === 'war') {
      const sA = strength(sim, A.id), sB = strength(sim, B.id);
      rel.weariness += 2 + (rel.deaths[0] + rel.deaths[1]) * 1.5;
      rel.deaths = [0, 0];
      const lopsided = Math.min(sA, sB) < 0.35 * Math.max(sA, sB);
      if (rel.weariness >= d.peaceWeariness || (lopsided && r.chance(0.3))) makePeace(sim, rel, lopsided ? (sA < sB ? A : B) : null);
      continue;
    }
    // war?
    if (sim.tick > rel.truceUntil && rel.opinion < d.warThreshold) {
      for (const [X, Y] of [[A, B], [B, A]] as const) {
        const popX = sim.people.filter(p => p.civ === X.id), popY = sim.civPopAtMost(Y.id, d.minTargetPop - 1);
        // a tiny people has no army to send, and a handful of refugees is no one's enemy
        if (popX.length < d.minWarPop || popY) continue;
        // a people that has just lost a war gets a breather: nobody may attack it for a while
        if ((Y.protectedUntil ?? 0) > sim.tick) continue;
        const wl = warlike(sim, X.id), fed = popX.reduce((a, p) => a + p.fed, 0) / Math.max(1, popX.length);
        const ratio = strength(sim, X.id) / Math.max(0.01, strength(sim, Y.id));
        // nobody starts a war they expect to lose
        if (ratio < d.underdogRatio) continue;
        // any people can be pushed to war; warlike and stronger ones get there sooner, peaceful ones rarely.
        // picking on a much weaker people is frowned on, so it happens far less
        const bully = ratio > d.bullyRatio;
        // the player's war stance (checkpoint mode): peaceful peoples never start a war, aggressive ones start them far sooner
        const stance = (X.god ?? 'player') === 'player' ? sim.gen?.stance?.[X.id] : undefined;
        if (stance === 'peaceful') continue;
        const pr = d.warChance * (0.04 + wl * 0.16 + (ratio > 1.2 && !bully ? 0.05 : 0)) * Math.min(1, Math.max(0.15, wl * 2 - 0.2)) * (bully ? d.bullyChanceMul : 1);
        if (fed > 0.45 && r.chance(pr * (stance === 'aggressive' ? (d.aggressiveWarMul ?? 3) : 1))) {
          declareWar(sim, rel, X, Y);
          if (bully) {
            // the other peoples think worse of a bully, and its own people tire of the war sooner
            for (const o of sim.civs) if (o.alive && o.id !== X.id && o.id !== Y.id) { const ro = getRel(sim, X.id, o.id); ro.opinion = Math.max(-100, ro.opinion - d.bullyOpinionCost); }
            rel.weariness = d.peaceWeariness * 0.5;
            // ...and the attackers' god pays for it in mana (the player's or a rival's)
            const cost = d.bullyManaCost ?? 40;
            let paid = 0;
            if ((X.god ?? 'player') === 'player') { paid = Math.min(cost, Math.max(0, sim.god.mana)); sim.god.mana -= paid; }
            else if (X.god === 'rival') { paid = Math.min(cost, Math.max(0, X.godMana ?? 0)); X.godMana = (X.godMana ?? 0) - paid; }
            // remembered for the game report's mana lines
            if (sim.gen && paid > 0) { const L = sim.gen.manaLost ??= {}; L[X.id] = (L[X.id] ?? 0) + Math.round(paid); }
            // and the others draw closer to the victim
            for (const o of sim.civs) if (o.alive && o.id !== X.id && o.id !== Y.id) { const rv = getRel(sim, Y.id, o.id); rv.opinion = Math.min(100, rv.opinion + (d.bullyVictimSympathy ?? 15)); }
            sim.logEvent(X.id, 'war', `The other peoples are dismayed that ${X.name} attack the much weaker ${Y.name}.${paid > 0 ? ` Their god loses ${Math.round(paid)} mana.` : ''}`, true);
          }
          break;
        }
      }
      if ((rel.state as string) === 'war') continue;
    }
    // alliances
    if (rel.state === 'peace' && rel.opinion > d.allyThreshold) { rel.state = 'ally'; rel.since = sim.tick; sim.logEvent(A.id, 'alliance', `${A.name} and ${B.name} form an alliance.`, true); }
    if (rel.state === 'ally' && rel.opinion < d.allyThreshold - 30) { rel.state = 'peace'; sim.logEvent(A.id, 'alliance_end', `The alliance between ${A.name} and ${B.name} ends.`, true); }
    // allies share knowledge
    if (rel.state === 'ally') for (const [X, Y] of [[A, B], [B, A]] as const) {
      const can = Y.techs.filter(t => !X.techs.includes(t) && sim.techReady(X, t));
      if (can.length && r.chance(0.12)) { const t = can[0]; X.knowledge += 0; sim.learnTech(X, t, true); sim.logEvent(X.id, 'shared_tech', `${Y.name} teach ${X.name} ${t.replace(/_/g, ' ')}.`, true); }
    }
    // traders between neighbours at peace carry ideas both ways: the cleverer the learner, the more they pick up,
    // and a people far behind can't make sense of much
    if (rel.state === 'peace' || rel.state === 'ally') {
      let close = false;
      for (const x of sa) { for (const y of sb) if (sim.dist(x.center, y.center) <= (d.tradeTechDistance ?? 40)) { close = true; break; } if (close) break; }
      if (close && rel.opinion > (d.tradeTechMinOpinion ?? -30)) for (const [X, Y] of [[A, B], [B, A]] as const) {
        const gap = Math.max(0, Y.techs.length - X.techs.length - 3);
        const mf = Math.max(TC.mindFactorMin ?? 0.1, Math.pow(sim.civMind(X.id) / 50, 2));
        sim.carryTech(Y, X, (TC.tradeTechChance ?? 0.05) * mf / (1 + (TC.tradeGapDamp ?? 0.25) * gap), 'trade');
      }
    }
    // trade food from plenty to need
    if (rel.opinion >= d.tradeMinOpinion) {
      for (const [X, Y] of [[sa, sb], [sb, sa]] as const) for (const x of X) for (const y of Y) {
        if (sim.dist(x.center, y.center) > 40) continue;
        if (foodDays(x) > 150 && foodDays(y) < 60) {
          const amt = Math.min(x.store.food * 0.1, y.members.length * 30);
          x.store.food -= amt; y.store.food += amt; rel.opinion = Math.min(100, rel.opinion + 3);
          if (!rel.traded) sim.logEvent(x.civ, 'trade', `${sim.civs[x.civ].name} of ${x.name} begin trading food with ${sim.civs[y.civ].name} of ${y.name}.`, true);
          rel.traded++;
        }
      }
    }
    // migrants between friendly peoples mix their genes
    if (rel.opinion >= d.migrantMinOpinion && r.chance(0.35)) {
      const [from, to] = r.chance(0.5) ? [sa, sb] : [sb, sa];
      const src = from[r.int(from.length)], dst = to[r.int(to.length)];
      if (src && dst) {
        const cands = src.members.map(id => sim.byId.get(id)!).filter(p => p && sim.isAdult(p) && p.partner < 0 && !p.children.some(c => sim.byId.has(c)));
        if (cands.length) {
          const p = cands[r.int(cands.length)];
          if (p.home >= 0) { const h = sim.buildings[p.home]; h.residents = h.residents.filter(x => x !== p.id); p.home = -1; }
          p.civ = dst.civ; p.settlement = dst.id; p.job = 0 as any; p.act = 0 as any; p.actTicks = 0; p.pathFor = -1;
          sim.lifeEvent(p, 'emigrated');
          sim.logEvent(dst.civ, 'migrant', `${p.name} leaves ${sim.civs[src.civ].name} to live among ${sim.civs[dst.civ].name} in ${dst.name}.`, false, p.id);
          sim.carryTech(sim.civs[src.civ], sim.civs[dst.civ], TC.migrantTechChance ?? 0.3, 'migrant');
        }
      }
    }
  }
}

export function declareWar(sim: Sim, rel: Relation, X: Civ, Y: Civ) {
  rel.state = 'war'; rel.since = sim.tick; rel.weariness = 0; rel.deaths = [0, 0]; sim.pathCache.clear(); // gates now open to different people
  const popOf = (id: number) => sim.people.filter(p => p.civ === id).length;
  rel.pop0 = [popOf(rel.a), popOf(rel.b)]; rel.lost = [0, 0];
  const text = `${X.name} declare war on ${Y.name}!`;
  sim.logEvent(X.id, 'war', text, true);
  for (const s of sim.settlements) if ((s.civ === X.id || s.civ === Y.id) && s.members.length) sim.assignJobs(s, s.members.map(id => sim.byId.get(id)!).filter(Boolean));
}

/**
 * A war ends once either side has lost a set share of the people it had when the war began (killed in battle or
 * taken with a captured village). The side that lost them sues for peace.
 */
export function recordWarLoss(sim: Sim, loserCiv: number, winnerCiv: number, n = 1) {
  const rel = sim.relations[relKey(loserCiv, winnerCiv)];
  if (!rel || rel.state !== 'war') return;
  if (!rel.pop0) rel.pop0 = [sim.people.filter(p => p.civ === rel.a).length + 1, sim.people.filter(p => p.civ === rel.b).length + 1];
  rel.lost ??= [0, 0];
  const i = loserCiv === rel.a ? 0 : 1;
  rel.lost[i] += n;
  const cap = sim.cfg.diplomacy.maxWarLoss ?? 0.2;
  if (rel.lost[i] >= Math.max(1, Math.ceil(cap * rel.pop0[i]))) makePeace(sim, rel, sim.civs[loserCiv]);
}

export function makePeace(sim: Sim, rel: Relation, loser: Civ | null) {
  rel.state = 'peace'; rel.since = sim.tick; rel.weariness = 0; sim.pathCache.clear();
  rel.truceUntil = sim.tick + sim.cfg.diplomacy.truceYears * sim.cfg.daysPerYear * sim.cfg.ticksPerDay;
  rel.opinion = Math.max(rel.opinion, -10);
  const A = sim.civs[rel.a], B = sim.civs[rel.b];
  // whoever lost (or both, if they simply tired of it) can't be attacked by anyone for a while
  const breather = sim.tick + (sim.cfg.diplomacy.protectYears ?? 10) * sim.cfg.daysPerYear * sim.cfg.ticksPerDay;
  for (const c of loser ? [loser] : [A, B]) c.protectedUntil = Math.max(c.protectedUntil ?? 0, breather);
  rel.pop0 = undefined; rel.lost = undefined;
  const text = loser ? `${loser.name} sue for peace. The war between ${A.name} and ${B.name} is over.` : `${A.name} and ${B.name}, weary of war, make peace.`;
  sim.logEvent(A.id, 'peace', text, true);
  for (const s of sim.settlements) if ((s.civ === A.id || s.civ === B.id) && s.members.length) sim.assignJobs(s, s.members.map(id => sim.byId.get(id)!).filter(Boolean));
}

/** A god-sent war party: war is declared at once and the attackers' fittest adults march on the nearest
 *  enemy settlement they can walk to, however far, so at least one skirmish happens. */
export function sendWarParty(sim: Sim, X: Civ, Y: Civ): string {
  const rel = getRel(sim, X.id, Y.id);
  rel.opinion = Math.max(-100, rel.opinion - 60); rel.truceUntil = 0; rel.contact = true;
  if (rel.state !== 'war') declareWar(sim, rel, X, Y);
  const homes = sim.settlements.filter(s => s.civ === X.id && s.members.length);
  let best: [Settlement, Settlement] | null = null, bd = Infinity;
  for (const h of homes) for (const t of sim.settlements) {
    if (t.civ !== Y.id || !t.members.length) continue;
    if (sim.world.landmass[t.center] !== sim.world.landmass[h.center] && !sim.canSail(X.id, h.center, t.center)) continue;
    const dd = sim.dist(h.center, t.center); if (dd < bd) { bd = dd; best = [h, t]; }
  }
  if (!best) return `${X.name} declare war on ${Y.name}, but the sea keeps their armies apart: they need boats that can reach.`;
  const [from, target] = best;
  X.forcedRaid = { target: target.id, until: sim.tick + 40 * sim.cfg.ticksPerDay };
  const fighters = from.members.map(id => sim.byId.get(id)!).filter(p => p && p.health > p.maxHealth * 0.4 && sim.isAdult(p))
    .sort((a, b) => combatPower(sim, b) - combatPower(sim, a) || a.id - b.id);
  const party = fighters.slice(0, Math.max(2, Math.min(8, Math.round(fighters.length * 0.25))));
  for (const p of party) { p.job = Job.Warrior; p.raidCd = 0; p.pathFor = -1; sim.start(p, Act.Raid); }
  return `A war party of ${party.length} from ${from.name} marches on ${target.name}!`;
}

/** A raided settlement with no adults left to defend it is taken over; its people join the conquerors. */
export function conquer(sim: Sim, st: Settlement, by: number) {
  const old = st.civ;
  const loser = sim.civs[old], winner = sim.civs[by];
  // the loyal flee to another village of their own people if they have one they can reach; the rest join the conquerors
  const refuge = sim.settlements.filter(s => s.civ === old && s !== st && s.members.length > 0 && sim.world.landmass[s.center] === sim.world.landmass[st.center])
    .sort((a, b) => sim.dist(a.center, st.center) - sim.dist(b.center, st.center))[0];
  const r = sim.rng.events;
  let fled = 0;
  for (const id of st.members) {
    const p = sim.byId.get(id); if (!p) continue;
    if (refuge && r.chance(0.25 + 0.4 * p.p[TI.loyalty] / 100)) {
      if (p.home >= 0) { const h = sim.buildings[p.home]; h.residents = h.residents.filter(x => x !== p.id); p.home = -1; }
      p.settlement = refuge.id; p.job = 0 as any; p.act = 0 as any; p.actTicks = 0; p.pathFor = -1;
      sim.lifeEvent(p, 'fled'); fled++;
      continue;
    }
    p.civ = by; sim.lifeEvent(p, 'conquered');
  }
  if (fled) st.members = st.members.filter(id => sim.byId.get(id)?.civ === by);
  st.civ = by;
  for (const id of st.buildings) sim.buildings[id].civ = by;
  const w = sim.world;
  for (let i = 0; i < w.owner.length; i++) if (w.owner[i] === old && sim.dist(i, st.center) <= st.radius + 1) { w.owner[i] = by; sim.dirty.add(i); }
  sim.effCache.clear();
  sim.logEvent(by, 'conquest', `${winner.name} conquer ${st.name}, taking it from ${loser.name}.${fled ? ` ${fled} of its people flee to ${refuge!.name}.` : ''}`, true);
  const taken = st.members.length;
  // the captured may teach their conquerors something
  if (taken) sim.carryTech(loser, winner, 1 - Math.pow(1 - (TC.conquestTechChance ?? 0.06), taken), 'conquest', st.name);
  recordWarLoss(sim, old, by, taken);
}
