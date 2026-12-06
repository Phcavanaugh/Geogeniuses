// Civilizations meeting: contact, opinion, trade, migrants, alliances, war and peace.
// Called monthly from Sim.daily; behaviour hooks (warriors, raids, defence) live in sim.ts.
import type { Sim } from './sim';
import type { Civ, Relation, Person, Settlement } from './types';
import { TI } from '../genetics/genetics';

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
    * (0.6 + 0.8 * t('courage')) * Math.max(0.2, p.health / p.maxHealth) * weaponMul(sim, p.civ) * (sim.isAdult(p) ? 1 : 0.3);
}
export function strength(sim: Sim, civ: number) {
  let s = 0; for (const p of sim.people) if (p.civ === civ && sim.isAdult(p)) s += combatPower(sim, p); return s;
}

export function diplomacyMonthly(sim: Sim) {
  const d = sim.cfg.diplomacy, r = sim.rng.events;
  const alive = sim.civs.filter(c => c.alive);
  const live = (c: Civ) => sim.settlements.filter(s => s.civ === c.id && s.members.length > 0);
  const foodDays = (s: Settlement) => s.store.food / Math.max(1, s.members.length);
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
      if (rel.state === 'none') rel.state = 'peace';
      sim.logEvent(A.id, 'contact', `${A.name} meet ${B.name} for the first time.`, true);
    }
    // opinion drifts with temperament, crowding and trade
    const temper = (c: number) => 2 * (avgTrait(sim, c, 'cooperation') - 0.5) + 2 * (avgTrait(sim, c, 'empathy') - 0.5) - 3 * (avgTrait(sim, c, 'aggression') - 0.5);
    let delta = temper(A.id) + temper(B.id) - near * d.borderFriction + (r.next() - 0.5) * 4;
    if (rel.state === 'ally') delta += 1;
    if (rel.state === 'war') delta -= 1;
    rel.opinion = Math.max(-100, Math.min(100, rel.opinion + delta));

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
        const wl = warlike(sim, X.id), fed = sim.people.filter(p => p.civ === X.id).reduce((a, p) => a + p.fed, 0) / Math.max(1, sim.people.filter(p => p.civ === X.id).length);
        const ratio = strength(sim, X.id) / Math.max(0.01, strength(sim, Y.id));
        if (fed > 0.55 && (wl > 0.55 || (wl > 0.4 && ratio > 1.3)) && r.chance(0.25 + wl * 0.3)) { declareWar(sim, rel, X, Y); break; }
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
        }
      }
    }
  }
}

export function declareWar(sim: Sim, rel: Relation, X: Civ, Y: Civ) {
  rel.state = 'war'; rel.since = sim.tick; rel.weariness = 0; rel.deaths = [0, 0];
  const text = `${X.name} declare war on ${Y.name}!`;
  sim.logEvent(X.id, 'war', text, true);
  for (const s of sim.settlements) if ((s.civ === X.id || s.civ === Y.id) && s.members.length) sim.assignJobs(s, s.members.map(id => sim.byId.get(id)!).filter(Boolean));
}

export function makePeace(sim: Sim, rel: Relation, loser: Civ | null) {
  rel.state = 'peace'; rel.since = sim.tick; rel.weariness = 0;
  rel.truceUntil = sim.tick + sim.cfg.diplomacy.truceYears * sim.cfg.daysPerYear * sim.cfg.ticksPerDay;
  rel.opinion = Math.max(rel.opinion, -10);
  const A = sim.civs[rel.a], B = sim.civs[rel.b];
  const text = loser ? `${loser.name} sue for peace. The war between ${A.name} and ${B.name} is over.` : `${A.name} and ${B.name}, weary of war, make peace.`;
  sim.logEvent(A.id, 'peace', text, true);
  for (const s of sim.settlements) if ((s.civ === A.id || s.civ === B.id) && s.members.length) sim.assignJobs(s, s.members.map(id => sim.byId.get(id)!).filter(Boolean));
}

/** A raided settlement with no adults left to defend it is taken over; its people join the conquerors. */
export function conquer(sim: Sim, st: Settlement, by: number) {
  const old = st.civ;
  const loser = sim.civs[old], winner = sim.civs[by];
  for (const id of st.members) { const p = sim.byId.get(id); if (p) { p.civ = by; sim.lifeEvent(p, 'conquered'); } }
  st.civ = by;
  for (const id of st.buildings) sim.buildings[id].civ = by;
  const w = sim.world;
  for (let i = 0; i < w.owner.length; i++) if (w.owner[i] === old && sim.dist(i, st.center) <= st.radius + 1) { w.owner[i] = by; sim.dirty.add(i); }
  sim.effCache.clear();
  sim.logEvent(by, 'conquest', `${winner.name} conquer ${st.name}, taking it from ${loser.name}.`, true);
}
