// Compact views of the simulation for renderers and UIs (browser worker, future server deltas).
import { Sim, BUILDINGS, ERAS, TECH_BY, isHome } from './sim';
import { mutNames, NM, MUTS } from '../genetics/mutations';
import { enemiesOf } from './diplomacy';
import { T, TERRAIN } from '../world/terrain';
import { Act, ACT_NAMES, JOB_NAMES, SKILLS, Person } from './types';
import { TRAITS, NT } from '../genetics/genetics';

/** Overlay codes (one byte per tile). */
export const OC = { NONE: 0, TREE: 1 /* +kind 0..4 */, BUSH: 11, BUSH_BARE: 12, FARM: 20 /* +stage 0..4 */, HUT_SITE: 30, HUT: 31, CAMPFIRE: 32,
  HOUSE: 33, STONE_HOUSE: 34, GRANARY: 35, WELL: 36, SCHOOL: 37, SITE: 38, FIRE: 50, ROAD: 60 /* +mask 0..15 */,
  PASTURE: 26, MFARM: 100 /* +stage 0..4 */, ROAD_COBBLE: 140 /* +mask */, ROAD_PAVED: 160 /* +mask */, RAIL: 180 /* +mask */ };
const BCODE: Record<string, number> = { hut: OC.HUT, house: OC.HOUSE, stone_house: OC.STONE_HOUSE, granary: OC.GRANARY, well: OC.WELL, school: OC.SCHOOL, campfire: OC.CAMPFIRE,
  townhouse: 80, apartment: 81, tower: 82, skyscraper: 83, market: 84, keep: 85, library: 86, hospital: 87, power_plant: 88, spaceport: 89, windmill: 90, factory: 91,
  palisade: 92, walls: 93, watchtower: 94, barracks: 95, armory: 96, fort: 97 };
export const TREE_KIND = { temperate: 0, jungle: 1, pine: 2, acacia: 3, reeds: 4 };

// Forests are drawn as clumps with grass between them (purely visual: the wood is still there).
// A smooth low-frequency noise picks the clumps; a per-tile hash breaks up their edges.
const TREE_DENSITY: Record<number, number> = { [T.TropicalForest]: 0.7, [T.TemperateForest]: 0.58, [T.Swamp]: 0.5, [T.Savanna]: 0.3, [T.Tundra]: 0.45, [T.Mountain]: 0.4, [T.Grassland]: 0.4 };
function hash2(x: number, y: number, s: number) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function smooth(x: number, y: number, s: number, scale: number) {
  const fx = x / scale, fy = y / scale, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
let lastSeed = '', lastSeedNum = 0;
function seedNum(seed: string) { if (seed !== lastSeed) { lastSeed = seed; let h = 2166136261; for (let k = 0; k < seed.length; k++) h = Math.imul(h ^ seed.charCodeAt(k), 16777619); lastSeedNum = (h >>> 8) & 0xffff; } return lastSeedNum; }
export function treeShown(x: number, y: number, t: number, seed: number) {
  const dens = TREE_DENSITY[t] ?? 0.5;
  const n = 0.62 * (0.65 * smooth(x, y, seed, 5) + 0.35 * smooth(x, y, seed + 7, 2.2)) + 0.38 * hash2(x, y, seed + 13);
  return n < dens;
}

export function overlayCodes(sim: Sim, out: Uint8Array) {
  const w = sim.world, n = w.w * w.h;
  for (let i = 0; i < n; i++) {
    if (w.fire[i]) { out[i] = OC.FIRE; continue; }
    const b = w.building[i];
    if (b >= 0) {
      const bd = sim.buildings[b];
      if (bd.type === 'farm') {
        const techs = sim.civs[bd.civ]?.techs ?? [];
        const stage = bd.complete ? (bd.stage === 2 ? 3 : bd.stage === 1 ? ((bd.growth ?? 0) > sim.cfg.farm.growDays * 0.45 ? 2 : 1) : 0) : 0;
        // domesticated animals graze some of the resting fields; machines farm neater, bigger fields
        if (bd.complete && stage === 0 && techs.includes('domestication') && hash2(i % w.w, (i / w.w) | 0, 99) < 0.4) out[i] = OC.PASTURE;
        else out[i] = (techs.includes('mechanized_farming') ? OC.MFARM : OC.FARM) + stage;
      }
      else if (!bd.complete) out[i] = bd.type === 'hut' ? OC.HUT_SITE : OC.SITE;
      else out[i] = BCODE[bd.type] ?? OC.HUT;
      continue;
    }
    if (sim.road[i]) {
      const W = w.w; let m = 0;
      const isR = (j: number) => sim.road[j] || (w.building[j] >= 0 && sim.buildings[w.building[j]].type !== 'farm');
      if (i >= W && isR(i - W)) m |= 1; if (i % W < W - 1 && isR(i + 1)) m |= 2; if (i < n - W && isR(i + W)) m |= 4; if (i % W > 0 && isR(i - 1)) m |= 8;
      const techs = w.owner[i] >= 0 ? sim.civs[w.owner[i]]?.techs ?? [] : [];
      const base = sim.road[i] === 2 ? OC.RAIL
        : techs.includes('modern_transport') ? OC.ROAD_PAVED : techs.includes('stone_roads') ? OC.ROAD_COBBLE : OC.ROAD;
      out[i] = base + m; continue;
    }
    const t = w.terrain[i], def = TERRAIN[t];
    if (def.water) { out[i] = 0; continue; }
    const wood = w.wood[i];
    if (def.woodMax > 0 && wood >= Math.max(2.5, def.woodMax * 0.45) && treeShown(i % w.w, (i / w.w) | 0, t, seedNum(sim.seed))) {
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

/** Per-person render record: id, x, y, flags, civ. flags = act | sex<<5 | child<<6 | carrying<<7 | sick<<8 | infant<<9 | elder<<10 | sailing<<11 */
export const PSTRIDE = 5;
export function peopleFrame(sim: Sim): Float32Array {
  const out = new Float32Array(sim.people.length * PSTRIDE);
  let k = 0;
  for (const p of sim.people) {
    if (p.health <= 0) continue;
    const flags = p.act | (p.sex << 5) | ((sim.isAdult(p) ? 0 : 1) << 6) | ((p.invFood + p.invWood > 1 ? 1 : 0) << 7) | ((p.sick > 0 ? 1 : 0) << 8) | ((sim.isInfant(p) ? 1 : 0) << 9) | ((sim.ageYears(p) > Math.min(60, sim.lifespan(p) - 8) ? 1 : 0) << 10) | ((p.voyage?.phase === 1 ? 1 : 0) << 11);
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
  if (d) { out.mutations = mutNames(d.mx ?? 0); }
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
    out.mutations = mutNames(p.mx);
    out.carrier = MUTS.filter((m, i) => !(p.mx & (1 << i)) && (p.mut[i * 2] || p.mut[i * 2 + 1])).map(m => m.name);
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
      huts: sim.buildings.filter(b => b.civ === c.id && isHome(b) && b.complete && !(b as any).destroyed).length,
      housing: sim.buildings.filter(b => b.civ === c.id && b.complete && !(b as any).destroyed).reduce((a, b) => a + (BUILDINGS[b.type].housing || 0), 0),
      stone: sts.reduce((a, s) => a + s.store.stone, 0),
      knowledge: c.knowledge, techs: c.techs, research: c.research, era: ERAS[sim.era(c)],
      researchCost: c.research ? TECH_BY[c.research].cost : 0,
      buffs: Object.fromEntries(Object.entries(c.buffs).filter(([, v]) => v > sim.tick).map(([k, v]) => [k, Math.ceil((v - sim.tick) / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear) * 10) / 10])),
      mutants: pop.filter(p => p.mx).length,
      atWar: enemiesOf(sim, c.id), warriors: pop.filter(p => p.job === 6).length, soldiers: pop.filter(p => p.job === 11).length,
      defenses: [...new Set(sim.buildings.filter(b => b.civ === c.id && b.complete && (BUILDINGS[b.type] as any)?.military && sim.settlements[b.settlement]?.members.length).map(b => BUILDINGS[b.type].name))],
      farms: sim.buildings.filter(b => b.civ === c.id && b.type === 'farm' && b.complete).length,
      center: sts[0]?.center ?? 0, settlement: sts[0]?.name,
      settlements: sts.map(x => ({ name: x.name, pop: x.members.length, center: x.center, walls: x.wall ? x.wall.level : 0, wall: x.wall ? x.wall.tiles.map(i => [i, sim.world.wall[i]]).flat() : undefined, founded: Math.floor(x.founded / (sim.cfg.ticksPerDay * sim.cfg.daysPerYear)) })).filter(x => x.pop > 0),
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

export function mutationCounts(sim: Sim, civ: number) {
  const out = MUTS.map(m => ({ key: m.key, name: m.name, desc: m.desc, inheritance: m.inheritance, expressed: 0, carriers: 0 }));
  for (const p of sim.people) {
    if (p.civ !== civ) continue;
    for (let m = 0; m < NM; m++) {
      if (p.mx & (1 << m)) out[m].expressed++;
      else if (p.mut[m * 2] || p.mut[m * 2 + 1]) out[m].carriers++;
    }
  }
  return out;
}

/** Animal render record: id, x, y, kind, flags (1 = chasing/attacking). */
export const ASTRIDE = 5;
export function animalsFrame(sim: Sim): Float32Array {
  const out = new Float32Array(sim.animals.length * ASTRIDE); let k = 0;
  for (const a of sim.animals) { if (a.hp <= 0) continue; out[k++] = a.id; out[k++] = a.x; out[k++] = a.y; out[k++] = a.kind; out[k++] = a.prey >= 0 || a.cd > 0 ? 1 : 0; }
  return out.subarray(0, k);
}

/** Watch mode: flat list per person [id, nPoints, x0, y0, x1, y1, ...] of the route walked during the last tick. */
export function trailsFrame(sim: Sim): Float32Array {
  // the route each person walked since the last call; collecting it clears it
  const out: number[] = [];
  for (const p of sim.people) {
    const tr = p.trail; p.trail = undefined;
    if (p.health <= 0 || !tr || tr.length < 4) continue;
    out.push(p.id, tr.length / 2, ...tr);
  }
  return new Float32Array(out);
}

/** One plain sentence about what a person is doing and why (for the follow caption). */
export function describe(sim: Sim, id: number): string {
  const p = sim.byId.get(id);
  if (!p) { const d = sim.dead.get(id); return d ? `${d.name} has died (${d.cause}).` : ''; }
  const n = p.name, st = sim.settlements[p.settlement];
  const carrying = p.invFood > 0.5 ? `${Math.round(p.invFood)} food` : p.invWood > 0.5 ? `${Math.round(p.invWood)} wood` : (p.invStone ?? 0) > 0.5 ? `${Math.round(p.invStone!)} stone` : '';
  const kidsNeed = p.children.map(c => sim.byId.get(c)).filter(c => c && !sim.isAdult(c)).length;
  const other = (id2: number) => sim.byId.get(id2)?.name ?? 'someone';
  if (p.voyage?.phase === 1) {
    const kind = ['raft', 'raft', 'sailboat', 'steamship'][sim.boatLevel(p.civ)];
    const why = p.act === Act.Explore ? 'to see what lies beyond the horizon' : p.act === Act.Raid ? 'to raid an enemy across the water' : st && sim.world.landmass[st.center] === sim.world.landmass[p.voyage.land] ? `to ${st.name}` : 'across the sea';
    return `${n} is sailing a ${kind} ${why}.`;
  }
  const hungry = p.reserve < sim.maxReserve(p) * 0.3, thirsty = p.hydration < 0.35, tired = p.energy < 0.25;
  switch (p.act) {
    case Act.Eat: return `${n} is ${hungry ? 'hungry and ' : ''}going to eat${p.invFood > 0.2 ? ' from what they carry' : ` at the ${st?.name ?? 'village'} store`}.`;
    case Act.Drink: return `${n} is ${thirsty ? 'thirsty and ' : ''}heading for fresh water.`;
    case Act.Sleep: return `${n} is ${tired ? 'exhausted and ' : ''}sleeping${p.home >= 0 ? ' at home' : ' by the fire (no home yet)'}.`;
    case Act.Forage: return `${n} is gathering wild food${carrying ? ` (carrying ${carrying})` : ''}.`;
    case Act.Chop: return `${n} is chopping wood${carrying ? ` (carrying ${carrying})` : ''}.`;
    case Act.Quarry: return `${n} is quarrying stone${carrying ? ` (carrying ${carrying})` : ''}.`;
    case Act.Deposit: return `${n} is carrying ${carrying || 'their load'} home to the store${kidsNeed ? `, where their ${kidsNeed === 1 ? 'child eats' : kidsNeed + ' children eat'}` : ''}.`;
    case Act.Build: { const b = sim.buildings[p.workSite]; return `${n} is building ${b ? 'a ' + (BUILDINGS[b.upgrade ?? b.type]?.name ?? 'something').toLowerCase() : 'something'}.`; }
    case Act.Farm: { const b = sim.buildings[p.workSite]; return `${n} is ${b?.stage === 2 ? 'harvesting a ripe field' : b?.stage === 0 && b?.complete ? 'sowing a field' : 'preparing a new field'}.`; }
    case Act.Socialize: return `${n} is spending time with ${other(p.target)}.`;
    case Act.SeekPartner: return `${n} is looking for a mate.`;
    case Act.Family: return `${n} is mating with ${other(p.partner)}, trying for a baby.`;
    case Act.CareChild: return `${n} is bringing food to ${other(p.target)}.`;
    case Act.Pray: return `${n} is praying.`;
    case Act.Explore: return `${n} is exploring the wilds out of curiosity.`;
    case Act.Play: return `${n} is playing${sim.ageYears(p) < 6 ? ' near home' : ' and learning'}.`;
    case Act.Raid: return `${n} is raiding ${sim.settlements[p.target]?.name ?? 'the enemy'}.`;
    case Act.Fight: return `${n} is fighting ${other(p.target)}!`;
    case Act.Flee: return `${n} is running for safety!`;
    case Act.Hunt: return `${n} is hunting a deer.`;
    case Act.Patrol: return `${n} is a soldier of ${sim.civs[p.civ].name}, patrolling the edge of ${st?.name ?? 'their land'}.`;
    case Act.Train: return `${n} is drilling with the other soldiers (training ${Math.round(100 * (p.combat ?? 0))}%).`;
    case Act.Study: return `${n} is studying, adding to what ${sim.civs[p.civ].name} knows.`;
    case Act.Craft: return `${n} is crafting tools and parts that speed up building.`;
    case Act.Heal: return `${n} is tending to ${other(p.target)}.`;
    case Act.Trade: return `${n} is trading at the market.`;
    case Act.Wander: return `${n} is wandering, looking for something to do.`;
    default: return `${n} is resting${p.sick ? ' (ill)' : ''}.`;
  }
}

/**
 * A village card: who lives there, how its food is doing, what it has built, notable residents and recent news.
 * Pass a settlement id, or a tile position to find the nearest village within r tiles.
 */
export function villageAt(sim: Sim, x: number, y: number, r: number): number {
  let best = -1, bd = r * r;
  for (const st of sim.settlements) {
    if (!st.members.length) continue;
    const cx = st.center % sim.world.w + 0.5, cy = Math.floor(st.center / sim.world.w) + 0.5, d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = st.id; }
  }
  return best;
}
export function villageDetail(sim: Sim, id: number) {
  const st = sim.settlements[id];
  if (!st) return null;
  const c = sim.civs[st.civ];
  const ppl = st.members.map(m => sim.byId.get(m)).filter((p): p is Person => !!p);
  const adults = ppl.filter(p => sim.isAdult(p));
  const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
  const counts: Record<string, number> = {};
  let fields = 0;
  for (const bi of st.buildings) {
    const b = sim.buildings[bi]; if (!b || (b as any).destroyed) continue;
    if (b.type === 'farm') { if (b.complete) fields++; continue; }
    const name = BUILDINGS[b.type]?.name ?? b.type;
    counts[b.complete ? name : name + ' (building)'] = (counts[b.complete ? name : name + ' (building)'] ?? 0) + 1;
  }
  const kids = (p: Person) => sim.people.filter(q => q.mother === p.id || q.father === p.id).length;
  const ref = (p: Person, why: string) => ({ id: p.id, name: p.name, age: Math.floor(sim.ageYears(p)), why });
  const notable: any[] = [];
  const oldest = [...ppl].sort((a, b) => sim.ageYears(b) - sim.ageYears(a))[0];
  if (oldest) notable.push(ref(oldest, 'oldest'));
  const parent = [...adults].sort((a, b) => kids(b) - kids(a))[0];
  if (parent && kids(parent) >= 3 && parent !== oldest) notable.push(ref(parent, `${kids(parent)} children`));
  for (const p of ppl.filter(p => p.mx).slice(0, 3)) notable.push(ref(p, mutNames(p.mx).join(', ') || 'rare trait'));
  const skilled = [...adults].sort((a, b) => Math.max(...(b.skills ?? [0])) - Math.max(...(a.skills ?? [0])))[0];
  if (skilled && !notable.some(n => n.id === skilled.id)) notable.push(ref(skilled, 'most skilled'));
  const days = st.store.food / Math.max(1, ppl.length);
  const trend = st.foodTrend ?? 0;
  const news = sim.events.filter(e => e.important && e.text.includes(st.name)).slice(-6).reverse().map(e => ({ year: Math.floor(e.t / tpy), text: e.text }));
  return {
    id: st.id, name: st.name, civ: st.civ, civName: c?.name ?? '', color: c?.color ?? 0, flag: c?.flag ?? 0, center: st.center,
    founded: Math.floor(st.founded / tpy), pop: ppl.length, adults: adults.length, children: ppl.length - adults.length,
    food: Math.round(st.store.food), wood: Math.round(st.store.wood), stone: Math.round(st.store.stone), foodDays: Math.round(days),
    foodTrend: trend > 0.5 ? 'growing' : trend < -0.5 ? 'shrinking' : 'steady',
    fed: ppl.length ? ppl.reduce((a, p) => a + p.fed, 0) / ppl.length : 0,
    fields, buildings: Object.entries(counts).sort((a, b) => b[1] - a[1]), walls: st.wall ? st.wall.level : 0,
    hist: st.hist ?? [], notable, news,
  };
}
