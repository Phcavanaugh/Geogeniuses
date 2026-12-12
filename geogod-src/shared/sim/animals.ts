// Wild animals: deer (hunted for meat), wolves and bears (which hunt deer and sometimes people).
import animalCfg from '../config/animals.json';
import type { Sim } from './sim';
import type { Person } from './types';
import { Act } from './types';
import { TERRAIN } from '../world/terrain';
import { isWalkable } from '../world/world';
import { TI } from '../genetics/genetics';

export interface AnimalDef { key: string; name: string; prey?: boolean; predator?: boolean; territorial?: boolean; speed: number; hp: number; meat: number; attack?: number; biomes: number[];
  capPer1000Land: number; herd: [number, number]; breedPerYear: number; lifespanYears: number; fleeRange?: number; graze?: number; huntRange?: number; hungerPerDay?: number; hungryAt?: number; desperateAt?: number; fearFire?: number; attackRange?: number }
export const ANIMALS: AnimalDef[] = (animalCfg as any).kinds;
export const AK: Record<string, number> = Object.fromEntries(ANIMALS.map((a, i) => [a.key, i]));

export interface Animal { id: number; kind: number; x: number; y: number; hp: number; hunger: number; born: number; tx: number; ty: number; prey: number; cd: number }

const tileOf = (sim: Sim, a: { x: number; y: number }) => Math.floor(a.y) * sim.world.w + Math.floor(a.x);

export function landTiles(sim: Sim) { let n = 0; for (let i = 0; i < sim.world.terrain.length; i++) if (!TERRAIN[sim.world.terrain[i]].water) n++; return n; }
export function capacity(sim: Sim, k: number) {
  const d = ANIMALS[k];
  return Math.round(landTiles(sim) / 1000 * d.capPer1000Land * (d.predator ? sim.mods.predatorMul : 1));
}

function spawnGroup(sim: Sim, k: number, at: number, n: number) {
  const r = sim.rng.animals, w = sim.world;
  for (let j = 0; j < n; j++) {
    const a: Animal = { id: sim.nextAnimalId++, kind: k, x: (at % w.w) + r.next(), y: Math.floor(at / w.w) + r.next(), hp: ANIMALS[k].hp, hunger: 0.2,
      born: sim.tick - Math.floor(r.next() * 3 * sim.cfg.daysPerYear * sim.cfg.ticksPerDay), tx: -1, ty: -1, prey: -1, cd: 0 };
    sim.animals.push(a);
  }
  preyGrid = null;
}

export function spawnInitialAnimals(sim: Sim) {
  const w = sim.world, r = sim.rng.animals;
  for (let k = 0; k < ANIMALS.length; k++) {
    const d = ANIMALS[k];
    let want = Math.round(capacity(sim, k) * 0.7);
    for (let tries = 0; tries < 5000 && want > 0; tries++) {
      const i = r.int(w.w * w.h);
      if (!isWalkable(w, i) || !d.biomes.includes(w.terrain[i])) continue;
      if (sim.settlements.some(s => sim.dist(s.center, i) < 14)) continue;
      const n = Math.min(want, d.herd[0] + r.int(d.herd[1] - d.herd[0] + 1));
      spawnGroup(sim, k, i, n); want -= n;
    }
  }
}

export function spawnAnimals(sim: Sim, key: string, at: number, n: number) { spawnGroup(sim, AK[key], at, n); }

/** Index people by 8×8 chunk once per tick for cheap neighbour queries (an array of chunks, reused between ticks). */
interface PeopleGrid { cw: number; ch: number; cells: Person[][]; used: number[] }
let pg: PeopleGrid | null = null;
function peopleGrid(sim: Sim): PeopleGrid {
  const cw = Math.ceil(sim.world.w / 8) + 1, ch = Math.ceil(sim.world.h / 8) + 1;
  if (!pg || pg.cw !== cw || pg.ch !== ch) pg = { cw, ch, cells: Array.from({ length: cw * ch }, () => []), used: [] };
  for (const k of pg.used) pg.cells[k].length = 0;
  pg.used.length = 0;
  for (const p of sim.people) {
    if (p.health <= 0) continue;
    const cx = (p.x / 8) | 0, cy = (p.y / 8) | 0;
    if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
    const k = cy * cw + cx, a = pg.cells[k];
    if (!a.length) pg.used.push(k);
    a.push(p);
  }
  return pg;
}
function nearestPerson(g: PeopleGrid, x: number, y: number, r: number, filter?: (p: Person) => boolean): Person | null {
  let best: Person | null = null, bd = r * r;
  const cx = (x / 8) | 0, cy = (y / 8) | 0, R = Math.ceil(r / 8);
  for (let dy = -R; dy <= R; dy++) {
    const yy = cy + dy; if (yy < 0 || yy >= g.ch) continue;
    for (let dx = -R; dx <= R; dx++) {
      const xx = cx + dx; if (xx < 0 || xx >= g.cw) continue;
      const a = g.cells[yy * g.cw + xx];
      for (let j = 0; j < a.length; j++) { const p = a[j]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd && (!filter || filter(p))) { bd = d; best = p; } }
    }
  }
  return best;
}

function step(sim: Sim, a: Animal, tx: number, ty: number, speed: number) {
  const w = sim.world;
  let dx = tx - a.x, dy = ty - a.y; const d = Math.hypot(dx, dy);
  if (d < 0.05) return;
  const s = Math.min(d, speed / Math.min(3, TERRAIN[w.terrain[tileOf(sim, a)]].moveCost));
  dx /= d; dy /= d;
  for (const ang of [0, 0.7, -0.7, 1.4, -1.4]) {
    const c = Math.cos(ang), sn = Math.sin(ang);
    const nx = a.x + (dx * c - dy * sn) * s, ny = a.y + (dx * sn + dy * c) * s;
    if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h) continue;
    const ni = Math.floor(ny) * w.w + Math.floor(nx);
    if (!isWalkable(w, ni) || w.wall[ni] === 1 || w.wall[ni] === 2) continue; // walls and gates keep beasts out
    a.x = nx; a.y = ny; return;
  }
  a.tx = -1;
}

function nearFire(sim: Sim, a: { x: number; y: number }, r: number) {
  for (const s of sim.settlements) if (s.members.length && (s.center % sim.world.w + 0.5 - a.x) ** 2 + (Math.floor(s.center / sim.world.w) + 0.5 - a.y) ** 2 < r * r) return s;
  return null;
}

export function animalsTick(sim: Sim) {
  preyGrid = null; // animals are about to move
  if (!sim.animals.length) return;
  const g = peopleGrid(sim), r = sim.rng.animals;
  let byIdMap: Map<number, Animal> | null = null; // built only if a predator is already chasing something
  const byId = { get: (id: number) => (byIdMap ??= new Map(sim.animals.map(a => [a.id, a]))).get(id) };
  const predators = sim.animals.filter(o => ANIMALS[o.kind].predator && o.hp > 0);
  for (const a of sim.animals) {
    if (a.hp <= 0) continue;
    const d = ANIMALS[a.kind];
    if (a.cd > 0) a.cd--;
    if (d.prey) {
      // flee from people and predators
      const threat = nearestPerson(g, a.x, a.y, d.fleeRange!);
      let fx = 0, fy = 0, scared = false;
      if (threat) { fx += a.x - threat.x; fy += a.y - threat.y; scared = true; }
      for (const o of predators) if (Math.abs(o.x - a.x) < d.fleeRange! && Math.abs(o.y - a.y) < d.fleeRange!) { fx += a.x - o.x; fy += a.y - o.y; scared = true; }
      if (scared) { const m = Math.hypot(fx, fy) || 1; step(sim, a, a.x + fx / m * 3, a.y + fy / m * 3, d.speed); continue; }
      wander(sim, a, d.speed * 0.35, 6);
      continue;
    }
    // predators
    const hungry = a.hunger > d.hungryAt!;
    if (d.territorial && a.cd === 0) {
      const p = nearestPerson(g, a.x, a.y, d.attackRange!);
      if (p && r.chance(0.2)) { attack(sim, a, p); continue; }
    }
    if (hungry) {
      let prey = a.prey >= 0 ? byId.get(a.prey) : undefined;
      if (!prey || prey.hp <= 0 || Math.hypot(prey.x - a.x, prey.y - a.y) > d.huntRange! * 1.5) {
        prey = undefined; a.prey = -1; let bd = d.huntRange! ** 2;
        for (const o of sim.animals) if (ANIMALS[o.kind].prey && o.hp > 0) { const dd = (o.x - a.x) ** 2 + (o.y - a.y) ** 2; if (dd < bd) { bd = dd; prey = o; } }
        if (prey) a.prey = prey.id;
      }
      if (prey) {
        step(sim, a, prey.x, prey.y, d.speed);
        if (Math.hypot(prey.x - a.x, prey.y - a.y) < 1.2 && r.chance(0.2)) { prey.hp = 0; a.hunger = 0; for (const o of sim.animals) if (o.kind === a.kind && Math.hypot(o.x - a.x, o.y - a.y) < 6) o.hunger = 0; }
        continue;
      }
      if (a.hunger > d.desperateAt! && a.cd === 0) {
        const fearR = a.hunger > 0.95 ? 0 : d.fearFire!;
        const p = nearestPerson(g, a.x, a.y, d.huntRange!, q => !sim.isAdult(q) || q.health < q.maxHealth * 0.5 || !nearestPerson(g, q.x, q.y, 4, z => z !== q));
        if (p && !(fearR && nearFire(sim, p, fearR))) {
          step(sim, a, p.x, p.y, d.speed);
          if (Math.hypot(p.x - a.x, p.y - a.y) < 1.2) attack(sim, a, p);
          continue;
        }
      }
    }
    const fire = nearFire(sim, a, d.fearFire!);
    if (fire) { step(sim, a, a.x + (a.x - (fire.center % sim.world.w + 0.5)) * 2, a.y + (a.y - (Math.floor(fire.center / sim.world.w) + 0.5)) * 2, d.speed); continue; }
    wander(sim, a, d.speed * 0.4, 8);
  }
}

function wander(sim: Sim, a: Animal, speed: number, range: number) {
  const r = sim.rng.animals, w = sim.world;
  if (a.tx < 0 || Math.hypot(a.tx - a.x, a.ty - a.y) < 0.5 || r.chance(0.02)) {
    for (let k = 0; k < 6; k++) {
      const x = a.x + (r.next() - 0.5) * 2 * range, y = a.y + (r.next() - 0.5) * 2 * range;
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const i = Math.floor(y) * w.w + Math.floor(x);
      if (isWalkable(w, i) && ANIMALS[a.kind].biomes.includes(w.terrain[i])) { a.tx = x; a.ty = y; break; }
    }
    if (a.tx < 0) return;
  }
  step(sim, a, a.tx, a.ty, speed);
}

function attack(sim: Sim, a: Animal, p: Person) {
  const d = ANIMALS[a.kind], r = sim.rng.animals;
  a.cd = 3;
  const dmg = d.attack! * (sim.isAdult(p) ? 1 : 1.5) * (0.6 + r.next() * 0.8);
  sim.hurt(p, dmg, d.key === 'bear' ? 'bear' : 'wolves');
  sim.lifeEvent(p, 'attacked:' + d.key);
  // the brave fight back
  const fight = (p.p[TI.strength] + p.p[TI.courage] + p.p[TI.agility]) / 300 * (sim.isAdult(p) ? 1 : 0.3) * (1 + 0.25 * sim.civs[p.civ].techs.filter(t => ['stone_tools', 'bronze', 'ironworking'].includes(t)).length);
  if (r.chance(fight)) { a.hp -= 15 + fight * 40; if (a.hp <= 0) { sim.lifeEvent(p, 'killed:' + d.key); a.hunger = 0; } }
  if (p.health <= 0) { a.hunger = 0; sim.die(p, d.key === 'bear' ? 'bear attack' : 'wolves'); return; }
  if (p.act !== Act.Flee) { sim.start(p, Act.Flee); }
}

export function animalsDaily(sim: Sim) {
  const r = sim.rng.animals, w = sim.world, yearT = sim.cfg.daysPerYear * sim.cfg.ticksPerDay;
  const counts = ANIMALS.map(() => 0);
  for (const a of sim.animals) if (a.hp > 0) counts[a.kind]++;
  const caps = ANIMALS.map((_, k) => sim.animalCaps[k] ?? (sim.animalCaps[k] = capacity(sim, k)));
  const born: Animal[] = [];
  for (const a of sim.animals) {
    if (a.hp <= 0) continue;
    const d = ANIMALS[a.kind];
    if (d.predator) {
      a.hunger = Math.min(1, a.hunger + d.hungerPerDay!);
      if (a.hunger > d.hungryAt! && r.chance((d as any).smallGame ?? 0)) a.hunger = Math.max(0, a.hunger - 0.35);
      if (a.hunger >= 1) a.hp -= 4;
    }
    else { const t = tileOf(sim, a); if (w.food[t] > d.graze!) { w.food[t] -= d.graze!; a.hp = Math.min(d.hp, a.hp + 1); } else a.hp -= 0.3; }
    if (d.predator && a.hunger < 0.5) a.hp = Math.min(d.hp, a.hp + 1);
    if (sim.tick - a.born > d.lifespanYears * yearT && r.chance(0.01)) a.hp = 0;
    const fed = d.predator ? a.hunger < 0.5 : true;
    if (fed && r.chance(d.breedPerYear / sim.cfg.daysPerYear * Math.max(0, 1 - counts[a.kind] / Math.max(1, caps[a.kind])))) {
      born.push({ id: sim.nextAnimalId++, kind: a.kind, x: a.x, y: a.y, hp: d.hp * 0.6, hunger: a.hunger, born: sim.tick, tx: -1, ty: -1, prey: -1, cd: 0 });
      counts[a.kind]++;
    }
  }
  sim.animals = sim.animals.filter(a => a.hp > 0).concat(born);
  // wildlife wanders in from the wilds when local numbers are low
  for (let k = 0; k < ANIMALS.length; k++) {
    if (counts[k] >= caps[k] * 0.35 || !r.chance(0.025)) continue;
    const d = ANIMALS[k];
    for (let tries = 0; tries < 60; tries++) {
      const i = r.int(w.w * w.h);
      if (!isWalkable(w, i) || !d.biomes.includes(w.terrain[i]) || w.owner[i] >= 0) continue;
      if (sim.settlements.some(s => s.members.length && sim.dist(s.center, i) < 20)) continue;
      spawnGroup(sim, k, i, d.herd[0] + r.int(d.herd[1] - d.herd[0] + 1));
      break;
    }
  }
}

/** Hunters: find a deer near a person; resolve a hunting attempt. */
/** Prey indexed by 8×8 chunk (positions of sim.animals), built on first use after the animals last moved. */
let preyGrid: { list: Animal[]; cw: number; ch: number; cells: number[][] } | null = null;
let preyCells: number[][] = [];
function buildPreyGrid(sim: Sim) {
  const cw = Math.ceil(sim.world.w / 8) + 1, ch = Math.ceil(sim.world.h / 8) + 1;
  if (preyCells.length !== cw * ch) preyCells = Array.from({ length: cw * ch }, () => []);
  else for (const c of preyCells) c.length = 0;
  const cells = preyCells, list = sim.animals;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (!ANIMALS[a.kind].prey) continue;
    const cx = (a.x / 8) | 0, cy = (a.y / 8) | 0;
    if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) { preyGrid = null; return null; } // off the map somehow: fall back to the full scan
    cells[cy * cw + cx].push(i);
  }
  return preyGrid = { list, cw, ch, cells };
}
/** The nearest living prey within range: the same answer as checking every animal in order (ties go to the earlier one). */
export function findGame(sim: Sim, p: Person, range: number): Animal | null {
  let best: Animal | null = null, bd = range * range;
  const g = preyGrid && preyGrid.list === sim.animals ? preyGrid : buildPreyGrid(sim);
  if (!g) {
    for (const a of sim.animals) {
      if (a.hp <= 0 || !ANIMALS[a.kind].prey) continue;
      const d = (a.x - p.x) ** 2 + (a.y - p.y) ** 2;
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  let bi = -1;
  const cx = (p.x / 8) | 0, cy = (p.y / 8) | 0, R = Math.ceil(range / 8);
  for (let dy = -R; dy <= R; dy++) {
    const yy = cy + dy; if (yy < 0 || yy >= g.ch) continue;
    for (let dx = -R; dx <= R; dx++) {
      const xx = cx + dx; if (xx < 0 || xx >= g.cw) continue;
      for (const i of g.cells[yy * g.cw + xx]) {
        const a = g.list[i]; if (a.hp <= 0) continue;
        const d = (a.x - p.x) ** 2 + (a.y - p.y) ** 2;
        if (d < bd || (d === bd && bi >= 0 && i < bi)) { bd = d; best = a; bi = i; }
      }
    }
  }
  return best;
}
export function huntAttempt(sim: Sim, p: Person, a: Animal): boolean {
  const t = (k: string) => p.p[TI[k]] / 100;
  const chance = (0.2 + 0.3 * t('agility') + 0.2 * t('dexterity') + 0.15 * t('speed') + 0.3 * p.skills[0]) * (sim.civs[p.civ].techs.includes('bronze') ? 1.3 : 1);
  if (!sim.rng.behavior.chance(chance)) return false;
  a.hp = 0;
  return true;
}
