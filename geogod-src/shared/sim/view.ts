// Compact views of the simulation for renderers and UIs (browser worker, future server deltas).
import { Sim, BUILDINGS } from './sim';
import { T, TERRAIN } from '../world/terrain';
import { Act, ACT_NAMES, JOB_NAMES, SKILLS, Person } from './types';
import { TRAITS, NT } from '../genetics/genetics';

/** Overlay codes (one byte per tile). */
export const OC = { NONE: 0, TREE: 1 /* +kind 0..4 */, BUSH: 11, BUSH_BARE: 12, FARM: 20 /* +stage 0..4 */, HUT_SITE: 30, HUT: 31, CAMPFIRE: 32 };
export const TREE_KIND = { temperate: 0, jungle: 1, pine: 2, acacia: 3, reeds: 4 };

export function overlayCodes(sim: Sim, out: Uint8Array) {
  const w = sim.world, n = w.w * w.h;
  for (let i = 0; i < n; i++) {
    const b = w.building[i];
    if (b >= 0) {
      const bd = sim.buildings[b];
      if (bd.type === 'farm') out[i] = bd.complete ? OC.FARM + (bd.stage === 2 ? 3 : bd.stage === 1 ? ((bd.growth ?? 0) > sim.cfg.farm.growDays * 0.45 ? 2 : 1) : 0) : OC.FARM;
      else if (bd.type === 'hut') out[i] = bd.complete ? OC.HUT : OC.HUT_SITE;
      else out[i] = OC.CAMPFIRE;
      continue;
    }
    const t = w.terrain[i], def = TERRAIN[t];
    if (def.water) { out[i] = 0; continue; }
    const wood = w.wood[i];
    if (def.woodMax > 0 && wood >= Math.max(2.5, def.woodMax * 0.45)) {
      let k = TREE_KIND.temperate;
      if (t === T.TropicalForest) k = TREE_KIND.jungle;
      else if (t === T.Savanna) k = TREE_KIND.acacia;
      else if (t === T.Swamp) k = TREE_KIND.reeds;
      else if (t === T.Tundra || t === T.Mountain || w.temperature[i] < 6) k = TREE_KIND.pine;
      out[i] = OC.TREE + k; continue;
    }
    if ((t === T.Grassland || t === T.TemperateForest || t === T.Savanna) && ((i * 2654435761) >>> 28) < 3) {
      out[i] = w.food[i] > def.forageMax * 0.6 ? OC.BUSH : OC.BUSH_BARE; continue;
    }
    out[i] = 0;
  }
}

/** Per-person render record: id, x, y, flags, civ. flags = act | sex<<5 | child<<6 | carrying<<7 | sick<<8 | infant<<9 */
export const PSTRIDE = 5;
export function peopleFrame(sim: Sim): Float32Array {
  const out = new Float32Array(sim.people.length * PSTRIDE);
  let k = 0;
  for (const p of sim.people) {
    if (p.health <= 0) continue;
    const flags = p.act | (p.sex << 5) | ((sim.isAdult(p) ? 0 : 1) << 6) | ((p.invFood + p.invWood > 1 ? 1 : 0) << 7) | ((p.sick > 0 ? 1 : 0) << 8) | ((sim.isInfant(p) ? 1 : 0) << 9);
    out[k++] = p.id; out[k++] = p.x; out[k++] = p.y; out[k++] = flags; out[k++] = p.civ;
  }
  return out.subarray(0, k);
}

export function personRef(sim: Sim, id: number) {
  const p = sim.byId.get(id), d = sim.dead.get(id);
  if (p) return { id, name: p.name, alive: true, sex: p.sex, age: Math.floor(sim.ageYears(p)) };
  if (d) return { id, name: d.name, alive: false, sex: d.sex, age: Math.floor((d.died - d.born) / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear)) };
  return null;
}

export function personDetail(sim: Sim, id: number) {
  const p = sim.byId.get(id), d = sim.dead.get(id);
  const rec: any = p ?? d;
  if (!rec) return null;
  const civ = sim.civs[rec.civ];
  const out: any = {
    id, name: rec.name, alive: !!p, sex: rec.sex, civ: rec.civ, civName: civ?.name, generation: rec.generation,
    age: p ? sim.ageYears(p) : (d!.died - d!.born) / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear),
    bornYear: Math.floor(rec.born / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear)),
    traits: Array.from(rec.p as Uint8Array),
    mother: personRef(sim, rec.mother), father: personRef(sim, rec.father),
    children: (rec.children as number[]).map(c => personRef(sim, c)).filter(Boolean),
    life: (rec.life as any[]).map(e => ({ year: Math.floor(e.t / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear)), k: e.k, o: e.o != null ? personRef(sim, e.o) : null })),
  };
  if (d) { out.cause = d.cause; out.diedYear = Math.floor(d.died / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear)); }
  if (p) {
    out.x = p.x; out.y = p.y;
    out.activity = ACT_NAMES[p.act]; out.job = JOB_NAMES[p.job];
    out.adult = sim.isAdult(p);
    out.needs = {
      food: p.reserve / sim.maxReserve(p), water: p.hydration, energy: p.energy, health: p.health / p.maxHealth,
      happiness: p.happiness, urge: p.urge, social: p.social, nourishment: p.fed,
    };
    out.dailyFood = sim.dailyNeed(p);
    out.skills = SKILLS.map((s, i) => ({ name: s, value: p.skills[i] }));
    out.partner = personRef(sim, p.partner);
    out.home = p.home >= 0;
    out.sick = p.sick > 0; out.expecting = !!p.expecting;
    out.carrying = { food: p.invFood, wood: p.invWood };
    out.lifespan = sim.lifespan(p); out.maturity = sim.maturityYears(p);
    // genetic differences vs. civ average
    const pop = sim.people.filter(q => q.civ === p.civ);
    const avg = new Array(NT).fill(0);
    for (const q of pop) for (let t = 0; t < NT; t++) avg[t] += q.p[t];
    out.civAvg = avg.map(v => v / Math.max(1, pop.length));
  }
  return out;
}

/** Family tree: ancestors up to `up` generations and descendants up to `down`. */
export function familyTree(sim: Sim, id: number, up = 3, down = 3) {
  const node = (pid: number, depthUp: number, depthDown: number): any => {
    const r = personRef(sim, pid); if (!r) return null;
    const rec: any = sim.byId.get(pid) ?? sim.dead.get(pid);
    const n: any = { ...r };
    if (depthUp > 0) n.parents = [rec.mother, rec.father].map((q: number) => node(q, depthUp - 1, 0)).filter(Boolean);
    if (depthDown > 0) n.kids = (rec.children as number[]).map(c => node(c, 0, depthDown - 1)).filter(Boolean);
    return n;
  };
  return node(id, up, down);
}

export function civSummary(sim: Sim) {
  return sim.civs.map(c => {
    const pop = sim.people.filter(p => p.civ === c.id);
    const sts = sim.settlements.filter(s => s.civ === c.id);
    return {
      id: c.id, name: c.name, color: c.color, flag: c.flag, alive: c.alive, pop: pop.length,
      adults: pop.filter(p => sim.isAdult(p)).length, births: c.births, deaths: c.deaths,
      food: sts.reduce((a, s) => a + s.store.food, 0), wood: sts.reduce((a, s) => a + s.store.wood, 0),
      huts: sim.buildings.filter(b => b.civ === c.id && b.type === 'hut' && b.complete).length,
      farms: sim.buildings.filter(b => b.civ === c.id && b.type === 'farm' && b.complete).length,
      center: sts[0]?.center ?? 0, settlement: sts[0]?.name,
      fed: pop.length ? pop.reduce((a, p) => a + p.fed, 0) / pop.length : 0,
      happiness: pop.length ? pop.reduce((a, p) => a + p.happiness, 0) / pop.length : 0,
      health: pop.length ? pop.reduce((a, p) => a + p.health / p.maxHealth, 0) / pop.length : 0,
      jobs: countBy(pop.map(p => JOB_NAMES[p.job])), acts: countBy(pop.map(p => ACT_NAMES[p.act])),
      maxGen: pop.reduce((a, p) => Math.max(a, p.generation), 0),
    };
  });
}
function countBy(a: string[]) { const o: Record<string, number> = {}; for (const k of a) o[k] = (o[k] || 0) + 1; return o; }

export function traitDistribution(sim: Sim, civ: number, t: number) {
  const bins = new Array(20).fill(0);
  for (const p of sim.people) if (p.civ === civ) bins[Math.min(19, Math.floor(p.p[t] / 5))]++;
  return bins;
}

export { BUILDINGS, Act, TRAITS };
export type { Person };
