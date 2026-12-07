import { Rng } from '../rng';
import { Simplex2 } from './noise';
import { T, TERRAIN } from './terrain';
import worldCfg from '../config/world.json';

export const enum Dep { None = 0, Stone = 1, Iron = 2, Clay = 3, Gold = 4, Coal = 5 }

/** All per-tile state lives in flat typed arrays (index = y * w + x). */
export interface World {
  w: number; h: number; seed: string;
  terrain: Uint8Array;
  elevation: Uint8Array;      // 0-255
  temperature: Int8Array;     // annual mean °C
  moisture: Uint8Array;       // 0-100
  fertility: Float32Array;    // 0-100, depleted by farming, recovers slowly
  food: Float32Array;         // edible wild plants / fish (food units)
  wood: Float32Array;         // trees
  deposit: Uint8Array;        // Dep
  depositAmt: Float32Array;
  waterDepth: Uint8Array;
  building: Int32Array;       // building id or -1
  owner: Int16Array;          // civ id or -1
  fire: Uint8Array;
  pollution: Uint8Array;
  snow: Uint8Array;           // 0-100 seasonal
  landmass: Int32Array;       // connected land id, -1 for water
  wall: Uint8Array;           // 0 none, 1 wall, 2 gate, 3 broken gate
  wallCiv: Int16Array;        // whose wall it is (-1 none)
  drinkAt: Int32Array;        // nearest land tile from which fresh water can be drunk, -1 if none
  drinkDist: Uint16Array;
}

export function idx(w: World, x: number, y: number) { return y * w.w + x; }

export function agriSuitability(w: World, i: number): number {
  const t = w.terrain[i];
  const def = TERRAIN[t];
  if (def.water || t === T.Mountain || t === T.Volcanic) return 0;
  const temp = w.temperature[i];
  const tempOk = temp < 2 ? 0 : temp > 30 ? 0.4 : Math.min(1, (temp - 2) / 10);
  const moist = w.moisture[i] / 100;
  const moistOk = moist < 0.15 ? moist * 2 : moist > 0.9 ? 0.6 : 1;
  return Math.round((w.fertility[i] / 100) * tempOk * moistOk * 100);
}

function percentile(arr: Float32Array, p: number): number {
  const s = Float32Array.from(arr).sort();
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

export interface WorldParams { seaLevelPercentile?: number; tempOffset?: number; moistureOffset?: number; islands?: boolean; volcanoShare?: number; fertilityMul?: number; /** offshore islands to add (default by map size) */ isles?: number }
export function generateWorld(seed: string, size: number, params: WorldParams = {}): World {
  const n = size * size;
  const rng = new Rng(seed, 'world');
  const elevN = new Simplex2(rng), moistN = new Simplex2(rng), tempN = new Simplex2(rng);
  const resN = new Simplex2(rng), volcN = new Simplex2(rng);
  const cfg = worldCfg as any;
  const sc = 1 / 64; // feature scale in tiles, independent of map size

  const e = new Float32Array(n), m = new Float32Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const nx = x / size - 0.5, ny = y / size - 0.5;
    const d = Math.sqrt(nx * nx + ny * ny) * 2; // 0 center .. ~1.4 corners
    let el = elevN.fbm(x * sc, y * sc, 6) * 0.9 + elevN.fbm(x * sc * 0.35 + 50, y * sc * 0.35, 3) * 0.6;
    if (params.islands) el += elevN.fbm(x * sc * 2.5 + 300, y * sc * 2.5, 3) * 0.7 - Math.pow(d, 3) * 0.6; // many small islands
    else el -= Math.pow(d, 2) * 1.5 - elevN.fbm(x * sc * 1.6 + 700, y * sc * 1.6, 3) * 0.35 * d; // ocean around the edges, ragged coast
    e[i] = el;
    m[i] = moistN.fbm(x * sc * 1.2 + 100, y * sc * 1.2, 5);
  }
  let sea = percentile(e, params.seaLevelPercentile ?? cfg.seaLevelPercentile);
  // offshore islands: rounded, slightly noisy islands raised out of open sea, worth sailing to. Some are
  // large, and many come with a few smaller islets around them like a little archipelago.
  const nIsles = params.isles ?? Math.max(3, Math.round(n / 2600));
  const ir = new Rng(seed, 'isles'); const isleSprings: number[] = [];
  const raise = (cx: number, cy: number, R: number) => {
    for (let yy = -Math.ceil(R) - 3; yy <= Math.ceil(R) + 3; yy++) for (let xx = -Math.ceil(R) - 3; xx <= Math.ceil(R) + 3; xx++) {
      const x = cx + xx, y = cy + yy; if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) continue;
      const i = y * size + x, dd = Math.sqrt(xx * xx + yy * yy) / (R * (0.8 + 0.4 * (elevN.noise(x * 0.25 + 900, y * 0.25) * 0.5 + 0.5)));
      if (dd < 1) e[i] = Math.max(e[i], sea + 0.02 + (1 - dd * dd) * (0.2 + R * 0.02));
      else if (dd < 1.6) e[i] = Math.max(e[i], sea - 0.04 * (dd - 0.6));
    }
  };
  const openSea = (cx: number, cy: number, clearR: number) => {
    if (cx < 4 || cy < 4 || cx >= size - 4 || cy >= size - 4 || e[cy * size + cx] > sea - 0.08) return false;
    for (let yy = -clearR; yy <= clearR; yy++) for (let xx = -clearR; xx <= clearR; xx++) { const x = cx + xx, y = cy + yy; if (x >= 0 && y >= 0 && x < size && y < size && e[y * size + x] >= sea) return false; }
    return true;
  };
  for (let k = 0, tries = 0; k < nIsles && tries < 800; tries++) {
    const big = ir.chance(0.22);
    const R = big ? ir.range(8, 13) : ir.range(3, 7.5);
    const cx = Math.round(ir.range(size * 0.06, size * 0.94)), cy = Math.round(ir.range(size * 0.06, size * 0.94));
    if (!openSea(cx, cy, Math.ceil(R) + 5)) continue; // a channel of sea between it and other land
    raise(cx, cy, R);
    if (R >= 3.5) isleSprings.push(cy * size + cx); // big enough to have a freshwater pond
    // satellite islets
    const sats = ir.chance(0.55) ? 1 + ir.int(3) : 0;
    for (let j = 0; j < sats; j++) {
      const ang = ir.next() * Math.PI * 2, d = R + ir.range(4, 9), r2 = ir.range(1.6, Math.max(2, R * 0.45));
      const sx = Math.round(cx + Math.cos(ang) * d), sy = Math.round(cy + Math.sin(ang) * d);
      if (!openSea(sx, sy, Math.ceil(r2) + 2)) continue;
      raise(sx, sy, r2);
      if (r2 >= 3.5) isleSprings.push(sy * size + sx);
    }
    k++;
  }
  const mtn = percentile(e, cfg.mountainPercentile);
  const top = percentile(e, 0.999);

  const world: World = {
    w: size, h: size, seed,
    terrain: new Uint8Array(n), elevation: new Uint8Array(n), temperature: new Int8Array(n),
    moisture: new Uint8Array(n), fertility: new Float32Array(n), food: new Float32Array(n),
    wood: new Float32Array(n), deposit: new Uint8Array(n), depositAmt: new Float32Array(n),
    waterDepth: new Uint8Array(n), building: new Int32Array(n).fill(-1), owner: new Int16Array(n).fill(-1),
    fire: new Uint8Array(n), pollution: new Uint8Array(n), snow: new Uint8Array(n),
    landmass: new Int32Array(n).fill(-1), wall: new Uint8Array(n), wallCiv: new Int16Array(n).fill(-1), drinkAt: new Int32Array(n).fill(-1), drinkDist: new Uint16Array(n).fill(65535),
  };

  // Elevation, temperature, moisture
  const mLo = percentile(m, 0.03), mHi = percentile(m, 0.97);
  for (let i = 0; i < n; i++) {
    const y = Math.floor(i / size), x = i % size;
    const land = e[i] >= sea;
    const rel = land ? (e[i] - sea) / Math.max(1e-6, top - sea) : 0;
    world.elevation[i] = land ? Math.min(255, 60 + Math.round(rel * 195)) : Math.max(0, Math.round(59 * (1 - (sea - e[i]) / 0.6)));
    const lat = y / (size - 1); // 0 = north (cold), 1 = south (warm)
    const temp = (params.tempOffset ?? 0) + cfg.minTempC + (cfg.maxTempC - cfg.minTempC) * lat + tempN.fbm(x * sc, y * sc, 3) * 5 - Math.max(0, rel) * 13;
    world.temperature[i] = Math.max(-40, Math.min(45, Math.round(temp)));
    world.moisture[i] = Math.max(0, Math.min(100, Math.round(((m[i] - mLo) / (mHi - mLo)) * 100 + (params.moistureOffset ?? 0))));
    if (!land) {
      world.terrain[i] = T.Ocean;
      world.waterDepth[i] = Math.min(255, Math.round((sea - e[i]) * 400));
    } else world.terrain[i] = T.Grassland; // placeholder
  }

  // Inland basins that sit below sea level but are enclosed become lakes: keep it simple — any
  // ocean component not touching the map edge becomes freshwater.
  const comp = new Int32Array(n).fill(-1);
  let compId = 0;
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (world.terrain[s] !== T.Ocean || comp[s] >= 0) continue;
    let edge = false; const members: number[] = [];
    comp[s] = compId; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!; members.push(i);
      const x = i % size, y = (i / size) | 0;
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) edge = true;
      for (const j of nbrs4(size, x, y)) if (world.terrain[j] === T.Ocean && comp[j] < 0) { comp[j] = compId; stack.push(j); }
    }
    if (!edge) for (const i of members) world.terrain[i] = T.Lake;
    compId++;
  }

  // Coast moisture bonus
  for (let i = 0; i < n; i++) {
    if (world.terrain[i] === T.Ocean || world.terrain[i] === T.Lake) continue;
    const x = i % size, y = (i / size) | 0;
    let water = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      const t = world.terrain[yy * size + xx];
      if (t === T.Ocean || t === T.Lake) water++;
    }
    world.moisture[i] = Math.min(100, world.moisture[i] + water);
  }

  // Rivers: from high, wet springs flow downhill to water; stalled rivers form small lakes.
  const springs = Math.max(2, Math.round((n / 1000) * cfg.riverSpringsPer1000Tiles));
  const candidates: number[] = [];
  for (let i = 0; i < n; i++) if (e[i] > (sea + mtn) / 2 && world.moisture[i] > 40 && world.terrain[i] === T.Grassland) candidates.push(i);
  for (let r = 0; r < springs && candidates.length; r++) {
    let cur = candidates[rng.int(candidates.length)];
    const visited = new Set<number>();
    for (let steps = 0; steps < size * 4; steps++) {
      visited.add(cur);
      const t = world.terrain[cur];
      if (t === T.Ocean || t === T.Lake || (t === T.River && steps > 0)) break;
      world.terrain[cur] = T.River;
      const x = cur % size, y = (cur / size) | 0;
      let best = -1, bestE = e[cur];
      for (const j of nbrs4(size, x, y)) if (!visited.has(j) && e[j] < bestE) { bestE = e[j]; best = j; }
      if (best < 0) {
        // basin: make a small lake and stop
        for (const j of nbrs4(size, x, y)) if (world.terrain[j] !== T.Ocean) world.terrain[j] = T.Lake;
        world.terrain[cur] = T.Lake;
        break;
      }
      e[best] = Math.min(e[best], e[cur] - 1e-5);
      cur = best;
    }
  }
  // Wetter near rivers
  for (let i = 0; i < n; i++) if (world.terrain[i] === T.River || world.terrain[i] === T.Lake) {
    const x = i % size, y = (i / size) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      const j = yy * size + xx; world.moisture[j] = Math.min(100, world.moisture[j] + 6);
    }
  }

  // Biomes
  for (let i = 0; i < n; i++) {
    const t0 = world.terrain[i];
    if (t0 === T.Ocean || t0 === T.Lake || t0 === T.River) continue;
    const x = i % size, y = (i / size) | 0;
    const temp = world.temperature[i], mo = world.moisture[i];
    let t: T;
    const nearOcean = nbrs8(size, x, y).some(j => world.terrain[j] === T.Ocean);
    if (e[i] >= mtn) t = volcN.fbm(x * sc * 2, y * sc * 2, 2) > 0.45 - (params.volcanoShare ?? 0) ? T.Volcanic : T.Mountain;
    else if (nearOcean && e[i] < sea + (mtn - sea) * 0.06) t = T.Beach;
    else if (temp < -1) t = T.Tundra;
    else if (mo > 78 && e[i] < sea + (mtn - sea) * 0.25 && temp > 6) t = T.Swamp;
    else if (temp > 21) t = mo < 25 ? T.Desert : mo < 52 ? T.Savanna : T.TropicalForest;
    else if (temp > 4) t = mo < 18 ? T.Desert : mo < 50 ? T.Grassland : T.TemperateForest;
    else t = mo > 55 ? T.TemperateForest : T.Tundra;
    world.terrain[i] = t;
  }

  // Tile resources
  for (let i = 0; i < n; i++) {
    const def = TERRAIN[world.terrain[i]];
    const x = i % size, y = (i / size) | 0;
    const jitter = 0.75 + rng.next() * 0.5;
    world.fertility[i] = def.water ? 0 : Math.max(0, Math.min(100, def.fertility * (0.6 + world.moisture[i] / 125) * jitter * (params.fertilityMul ?? 1)));
    world.food[i] = def.forageMax * (0.6 + rng.next() * 0.4);
    world.wood[i] = def.woodMax * (0.5 + rng.next() * 0.5);
    if (def.water) continue;
    const r = resN.noise(x * sc * 4, y * sc * 4);
    const t = world.terrain[i];
    const high = e[i] > sea + (mtn - sea) * 0.55;
    if ((t === T.Mountain || t === T.Volcanic || high) && r > 0.55) { world.deposit[i] = rng.chance(0.15) ? Dep.Gold : Dep.Iron; }
    else if ((t === T.Mountain || high) && r < -0.5) world.deposit[i] = Dep.Coal;
    else if (t === T.Mountain || (high && rng.chance(0.3))) world.deposit[i] = Dep.Stone;
    else if (nbrs4(size, x, y).some(j => world.terrain[j] === T.River || world.terrain[j] === T.Lake) && rng.chance(0.35)) world.deposit[i] = Dep.Clay;
    if (world.deposit[i]) world.depositAmt[i] = world.deposit[i] === Dep.Gold ? 40 : 200 + rng.int(200);
  }

  // a small freshwater pond near the middle of each larger island, so settlers can live there
  for (const c of isleSprings) {
    const x = c % size, y = Math.floor(c / size);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]]) {
      const i = (y + dy) * size + (x + dx);
      if (world.terrain[i] !== T.Ocean && world.terrain[i] !== T.Mountain && world.terrain[i] !== T.Volcanic) { world.terrain[i] = T.Lake; world.wood[i] = 0; world.food[i] = 0; world.deposit[i] = 0; break; }
    }
  }
  computeLandmass(world);
  computeDrinkField(world);
  return world;
}

export function nbrs4(size: number, x: number, y: number): number[] {
  const out: number[] = [];
  if (x > 0) out.push(y * size + x - 1);
  if (x < size - 1) out.push(y * size + x + 1);
  if (y > 0) out.push((y - 1) * size + x);
  if (y < size - 1) out.push((y + 1) * size + x);
  return out;
}
export function nbrs8(size: number, x: number, y: number): number[] {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < size && yy < size) out.push(yy * size + xx);
  }
  return out;
}

export function isWalkable(w: World, i: number) { return TERRAIN[w.terrain[i]].passable; }

export function computeLandmass(w: World) {
  const n = w.w * w.h; let id = 0; w.landmass.fill(-1);
  const st: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!isWalkable(w, s) || w.landmass[s] >= 0) continue;
    w.landmass[s] = id; st.push(s);
    while (st.length) {
      const i = st.pop()!;
      for (const j of nbrs4(w.w, i % w.w, (i / w.w) | 0)) if (isWalkable(w, j) && w.landmass[j] < 0) { w.landmass[j] = id; st.push(j); }
    }
    id++;
  }
}

/** Multi-source BFS: for every walkable tile, the nearest tile where fresh water can be drunk. */
export function computeDrinkField(w: World, extraSources: number[] = []) {
  const n = w.w * w.h; w.drinkAt.fill(-1); w.drinkDist.fill(65535);
  const q = new Int32Array(n); let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) {
    if (!isWalkable(w, i)) continue;
    const t = w.terrain[i];
    const src = TERRAIN[t].drinkable || nbrs4(w.w, i % w.w, (i / w.w) | 0).some(j => TERRAIN[w.terrain[j]].drinkable);
    if (src || extraSources.includes(i)) { w.drinkAt[i] = i; w.drinkDist[i] = 0; q[qt++] = i; }
  }
  while (qh < qt) {
    const i = q[qh++];
    for (const j of nbrs4(w.w, i % w.w, (i / w.w) | 0)) {
      if (!isWalkable(w, j) || w.drinkDist[j] !== 65535) continue;
      w.drinkDist[j] = w.drinkDist[i] + 1; w.drinkAt[j] = w.drinkAt[i]; q[qt++] = j;
    }
  }
}

/** Seasonal temperature offset (°C) for day-of-year 0..359. Day 0 = first day of spring. */
export function seasonalOffset(dayOfYear: number): number {
  return -Math.cos(((dayOfYear - 315) / 360) * 2 * Math.PI) * 11;
}
export function seasonOf(dayOfYear: number): 'spring' | 'summer' | 'autumn' | 'winter' {
  return (['spring', 'summer', 'autumn', 'winter'] as const)[Math.floor(dayOfYear / 90) % 4];
}
