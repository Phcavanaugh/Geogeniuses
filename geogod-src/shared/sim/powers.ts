// Divine powers. Every power validates its cost/cooldown/target and changes real simulation state.
import powerCfg from '../config/powers.json';
import { Sim, BUILDINGS, TECH_BY } from './sim';
import { T, TERRAIN } from '../world/terrain';
import { isWalkable } from '../world/world';
import { founderGenome, NT, TRAITS, GEN } from '../genetics/genetics';
import { MUTS, NM, expressedMask, applyMutTraits } from '../genetics/mutations';
import { Rng } from '../rng';
import { getRel, sendWarParty } from './diplomacy';
import { spawnAnimals } from './animals';
import { decreeFertilityWarning } from './generations';
import { feastFood } from './simple';

export interface PowerDef { key: string; name: string; cat: string; mana: number; cooldown: number; radius: number; target: 'tile' | 'person' | 'civ'; weekly: boolean; confirm?: boolean; desc: string }
export const POWERS: PowerDef[] = (powerCfg as any).powers;
export const POWER_BY: Record<string, PowerDef> = Object.fromEntries(POWERS.map(p => [p.key, p]));
export const MANA_MAX: number = (powerCfg as any).manaMax;

export interface PowerCmd { key: string; tile?: number; civ?: number; person?: number }
export interface PowerResult { ok: boolean; message: string; changedTerrain?: boolean }

/**
 * What a power costs right now. At a checkpoint (or between generations) a power can be used more than once,
 * but every extra use in the same checkpoint costs twice as much as the last one.
 */
export function powerCost(sim: Sim, key: string): number {
  const def = POWER_BY[key];
  if (!def) return 0;
  const uses = sim.gen?.planning ? (sim.gen.powerUses?.[key] ?? 0) : 0;
  return def.mana * Math.pow(2, uses);
}

export function powerAvailability(sim: Sim, key: string): { ok: boolean; why?: string; readyInDays?: number; cost?: number } {
  const def = POWER_BY[key];
  if (!def) return { ok: false, why: 'Unknown power' };
  if (sim.gen && !sim.gen.planning) return { ok: false, why: 'Between generations' };
  const cost = powerCost(sim, key);
  // checkpoints and generations use rising prices instead of recharge times
  const ready = sim.gen ? 0 : sim.god.cooldowns[key] ?? 0;
  if (ready > sim.day) return { ok: false, why: 'Recharging', readyInDays: ready - sim.day, cost };
  if (!sim.god.unlimited && sim.god.mana < cost) return { ok: false, why: 'Not enough mana', cost };
  return { ok: true, cost };
}

function tilesIn(sim: Sim, center: number, r: number): number[] {
  const w = sim.world, cx = center % w.w, cy = Math.floor(center / w.w), out: number[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + 0.5) continue;
    const x = cx + dx, y = cy + dy;
    if (x >= 0 && y >= 0 && x < w.w && y < w.h) out.push(y * w.w + x);
  }
  return out;
}
function peopleNear(sim: Sim, center: number, r: number) {
  const cx = (center % sim.world.w) + 0.5, cy = Math.floor(center / sim.world.w) + 0.5;
  return sim.people.filter(p => p.health > 0 && (p.x - cx) ** 2 + (p.y - cy) ** 2 <= (r + 0.5) ** 2);
}

export function applyPower(sim: Sim, cmd: PowerCmd): PowerResult {
  const def = POWER_BY[cmd.key];
  const avail = powerAvailability(sim, cmd.key);
  if (!def || !avail.ok) return { ok: false, message: avail.why ?? 'Unavailable' };
  const w = sim.world, n = w.w * w.h;
  if (def.target === 'tile' && (cmd.tile == null || cmd.tile < 0 || cmd.tile >= n)) return { ok: false, message: 'Pick a place on the map' };
  if (def.target === 'person' && !sim.byId.has(cmd.person ?? -1)) return { ok: false, message: 'Pick a living person' };
  const civ = cmd.civ != null ? sim.civs[cmd.civ] : null;
  if (def.target === 'civ' && !['rain', 'drought', 'blizzard'].includes(def.key) && (!civ || !civ.alive)) return { ok: false, message: 'Pick a living civilization' };
  const r = sim.rng.events, tile = cmd.tile ?? 0, tiles = def.target === 'tile' ? tilesIn(sim, tile, def.radius) : [];
  let msg = '', terrain = false;
  const owner = def.target === 'tile' ? w.owner[tile] : civ?.id ?? -1;
  const log = (text: string, important = true) => sim.logEvent(owner >= 0 ? owner : 0, 'power', text, important);

  switch (def.key) {
    case 'bless_wilds': for (const i of tiles) w.food[i] = TERRAIN[w.terrain[i]].forageMax; msg = 'The wilds are full of food.'; break;
    case 'grow_forest': {
      for (const i of tiles) {
        const t = w.terrain[i];
        if (w.building[i] >= 0 || TERRAIN[t].water || t === T.Mountain || t === T.Volcanic || t === T.Beach) continue;
        if (t === T.Grassland || t === T.Savanna || t === T.Desert || t === T.Tundra) { w.terrain[i] = w.temperature[i] > 21 ? T.TropicalForest : T.TemperateForest; sim.terrainDirty.add(i); terrain = true; }
        w.wood[i] = TERRAIN[w.terrain[i]].woodMax * 0.9; sim.dirty.add(i);
      }
      msg = 'A forest springs up.'; break;
    }
    case 'fertile_soil': for (const i of tiles) if (!TERRAIN[w.terrain[i]].water) w.fertility[i] = Math.min(100, w.fertility[i] + 40); msg = 'The soil grows rich.'; break;
    case 'spring': {
      if (w.building[tile] >= 0 || !isWalkable(w, tile)) return { ok: false, message: 'Choose open land' };
      w.terrain[tile] = T.Lake; w.food[tile] = TERRAIN[T.Lake].forageMax; w.wood[tile] = 0;
      sim.terrainDirty.add(tile); terrain = true; msg = 'Fresh water bubbles up from the ground.'; break;
    }
    case 'raise_land': {
      let k = 0;
      for (const i of tiles) if ((w.terrain[i] === T.Ocean && w.waterDepth[i] < 60) || w.terrain[i] === T.Lake) { w.terrain[i] = T.Grassland; w.food[i] = 2; w.fertility[i] = 50; w.waterDepth[i] = 0; sim.terrainDirty.add(i); k++; }
      if (!k) return { ok: false, message: 'Choose shallow water' };
      terrain = true; msg = 'New land rises from the water.'; break;
    }
    case 'settlers': {
      const st = nearestSettlement(sim, tile);
      if (!st) return { ok: false, message: 'No people live on this land' };
      const c = sim.civs[st.civ];
      const g = new Rng(sim.seed, 'settlers:' + sim.tick);
      for (const sex of [0, 1] as const) {
        const { genome, pheno } = founderGenome(c.spec, g);
        const p = sim.newPerson(genome, pheno, sex, sim.tick - Math.round(20 * sim.cfg.ticksPerDay * sim.cfg.daysPerYear), c.id, st.id, -1, -1, 0, isWalkable(w, tile) ? tile : st.center);
        p.reserve = sim.maxReserve(p); sim.lifeEvent(p, 'settler');
      }
      msg = `Two newcomers join ${c.name}.`; break;
    }
    case 'release_herds': if (!isWalkable(w, tile)) return { ok: false, message: 'Choose land' }; spawnAnimals(sim, 'deer', tile, 6); msg = 'A herd of deer wanders in.'; break;
    case 'unleash_wolves': { if (!isWalkable(w, tile)) return { ok: false, message: 'Choose land' }; const before = sim.animals.length; spawnAnimals(sim, 'wolf', tile, 4); for (const a of sim.animals.slice(before)) a.hunger = 0.8; msg = 'Howls fill the night: a hungry wolf pack appears.'; break; }
    case 'heal': for (const p of peopleNear(sim, tile, def.radius)) { p.health = p.maxHealth; p.sick = 0; p.plague = 0; } msg = 'A warm light heals the sick and wounded.'; break;
    case 'feast': {
      // the hungriest living village of this people
      const st = sim.settlements.filter(s => s.civ === civ!.id && s.members.length).sort((a, b) => a.store.food / a.members.length - b.store.food / b.members.length)[0] ?? sim.settlements.find(s => s.civ === civ!.id); if (!st) return { ok: false, message: 'No settlement' };
      // enough for the village to eat for a season (at least 300)
      const amt = feastFood(st);
      st.store.food += amt; sim.ledger.foodDivine = (sim.ledger.foodDivine ?? 0) + amt; msg = `A feast appears in ${st.name} (${Math.round(amt)} food, about ${Math.round(amt / Math.max(1, st.members.length))} days for everyone there).`; break;
    }
    case 'rain': sim.weatherOverride.rainYear = sim.year; sim.weatherOverride.rain = 1.5; msg = 'Gentle rains fall for the rest of the year.'; break;
    case 'drought': sim.weatherOverride.rainYear = sim.year; sim.weatherOverride.rain = 0.25; msg = 'The rains fail. A drought begins.'; break;
    case 'blizzard': sim.weatherOverride.coldUntil = sim.tick + 30 * sim.cfg.ticksPerDay; sim.weatherOverride.cold = -16; msg = 'A howling blizzard sweeps the land.'; break;
    case 'bless_harvest': {
      let k = 0;
      for (const b of sim.buildings) if (b.civ === civ!.id && b.type === 'farm' && b.complete && b.stage === 1) { b.growth = sim.cfg.farm.growDays; b.stage = 2; sim.dirty.add(b.tile); k++; }
      if (!k) return { ok: false, message: 'No growing crops to bless' };
      msg = `${k} fields ripen overnight.`; break;
    }
    case 'fertility': {
      // each blessing lasts two years; blessing again while one is running adds two more years on the end
      const yr = sim.cfg.daysPerYear * sim.cfg.ticksPerDay, end = Math.max(sim.tick, civ!.buffs.fertility ?? 0) + 2 * yr;
      civ!.buffs.fertility = end;
      const yrs = Math.round((end - sim.tick) / yr);
      msg = `${civ!.name} is blessed with children${yrs > 2 ? ` (for the next ${yrs} years)` : ''}.`;
      const warn = decreeFertilityWarning(sim, civ!.id);
      if (warn) msg += ' ' + warn;
      break;
    }
    case 'calm': civ!.buffs.calm = sim.tick + 2 * sim.cfg.daysPerYear * sim.cfg.ticksPerDay; msg = `A deep calm settles over ${civ!.name}.`; break;
    case 'encourage_peace': {
      for (const o of sim.civs) if (o.id !== civ!.id && o.alive) { const rel = getRel(sim, civ!.id, o.id); rel.opinion = Math.min(100, rel.opinion + 40); if (rel.state === 'war') rel.weariness = 1e6; }
      if (sim.gen?.planning) { civ!.peacePact = true; msg = `${civ!.name} long for peace. Nobody will declare war on them, or they on anyone, until the next checkpoint.`; break; }
      msg = `${civ!.name} long for peace.`; break;
    }
    case 'encourage_war': {
      const others = sim.civs.filter(o => o.id !== civ!.id && o.alive);
      if (!others.length) return { ok: false, message: 'There is no one else to fight' };
      const home = sim.settlements.find(x => x.civ === civ!.id && x.members.length);
      others.sort((x, y) => { const cx = sim.settlements.find(z => z.civ === x.id && z.members.length), cy = sim.settlements.find(z => z.civ === y.id && z.members.length); return (cx && home ? sim.dist(cx.center, home.center) : 1e9) - (cy && home ? sim.dist(cy.center, home.center) : 1e9); });
      msg = sendWarParty(sim, civ!, others[0]); break;
    }
    case 'inspire': civ!.knowledge += 120; msg = `${civ!.name} is struck by inspiration.`; break;
    case 'grant_tech': {
      const key = civ!.research ?? sim.chooseResearch(civ!);
      if (!key) return { ok: false, message: 'Nothing left to discover yet' };
      civ!.knowledge += TECH_BY[key].cost; sim.learnTech(civ!, key); msg = `${civ!.name} is granted ${TECH_BY[key].name}.`; break;
    }
    case 'meteor': {
      for (const p of peopleNear(sim, tile, 1.5)) sim.die(p, 'meteor');
      for (const p of peopleNear(sim, tile, 4)) { sim.hurt(p, 30, 'meteor'); if (p.health <= 0) sim.die(p, 'meteor'); }
      for (const i of tiles) {
        const b = w.building[i]; if (b >= 0 && sim.buildings[b].type !== 'campfire') sim.destroyBuilding(sim.buildings[b], 'was destroyed by a meteor');
        if (!TERRAIN[w.terrain[i]].water && sim.dist(i, tile) <= 1.2) { w.terrain[i] = T.Volcanic; w.wood[i] = 0; w.food[i] = 0; sim.terrainDirty.add(i); terrain = true; }
      }
      for (const i of tilesIn(sim, tile, def.radius + 1)) sim.ignite(i);
      msg = 'A meteor strikes!'; break;
    }
    case 'lightning': {
      const near = peopleNear(sim, tile, 1).sort((a, b) => a.id - b.id)[0];
      if (near) { sim.hurt(near, 70, 'lightning'); if (near.health <= 0) sim.die(near, 'lightning'); }
      if (r.chance(0.6)) sim.ignite(tile);
      msg = 'Lightning strikes.'; break;
    }
    case 'wildfire': { let k = 0; for (const i of tiles) if (sim.ignite(i, true)) k++; if (!k) return { ok: false, message: 'Nothing here will burn' }; msg = 'Flames leap up.'; break; }
    case 'plague': {
      const pop = sim.people.filter(p => p.civ === civ!.id);
      for (const p of pop) if (r.chance(0.33)) { p.plague = Math.round(r.range(25, 45)); sim.lifeEvent(p, 'sick'); }
      msg = `A plague spreads among ${civ!.name}.`; break;
    }
    case 'quake': {
      for (const i of tiles) { const b = w.building[i]; if (b >= 0 && sim.buildings[b].type !== 'campfire' && sim.buildings[b].type !== 'farm' && r.chance(0.5)) sim.destroyBuilding(sim.buildings[b], 'collapsed in an earthquake'); }
      for (const p of peopleNear(sim, tile, def.radius)) { sim.hurt(p, r.range(5, 45), 'earthquake'); if (p.health <= 0) sim.die(p, 'earthquake'); }
      msg = 'The earth shakes.'; break;
    }
    case 'mutate': for (const p of peopleNear(sim, tile, def.radius)) p.mutBoost = sim.tick + sim.cfg.daysPerYear * sim.cfg.ticksPerDay; msg = 'Strange energies swirl: the next generation will be unusual.'; break;
    case 'gift_mutation': {
      const p = sim.byId.get(cmd.person!)!;
      const choices = Array.from({ length: NM }, (_, m) => m).filter(m => !(p.mx & (1 << m)));
      if (!choices.length) return { ok: false, message: 'They already carry every gift' };
      const m = choices[r.int(choices.length)];
      p.mut[m * 2] = 1; p.mut[m * 2 + 1] = 1;
      const before = p.mx; p.mx = expressedMask(p.mut);
      applyMutTraits(p.p, p.mx & ~before);
      sim.lifeEvent(p, 'gift');
      msg = `${p.name} is gifted: ${MUTS[m].name}. ${MUTS[m].desc}`; break;
    }
    case 'bless_trait': {
      // variety, not strength: four random traits are shaken up or down in the genes
      const p = sim.byId.get(cmd.person!)!;
      const r = new Rng(sim.seed, `stir:${sim.tick}:${p.id}`), L = GEN.lociPerTrait * 2, changed: string[] = [];
      for (let k = 0; k < 4; k++) {
        const t = r.int(NT), d = Math.round(r.normal(0, 12));
        const base = t * L; for (let a = 0; a < L; a++) p.genome[base + a] += d / L;
        p.p[t] = Math.max(0, Math.min(100, p.p[t] + d));
        changed.push(`${TRAITS[t].name.toLowerCase()} ${d >= 0 ? '+' : ''}${d}`);
      }
      p.maxHealth = sim.maxHealthFor(p.p);
      sim.lifeEvent(p, 'gift');
      msg = `${p.name}'s blood is stirred: ${changed.join(', ')}.`; break;
    }
    default: return { ok: false, message: 'Not implemented' };
  }
  const cost = powerCost(sim, def.key);
  if (!sim.god.unlimited) sim.god.mana -= cost;
  sim.god.cooldowns[def.key] = sim.day + def.cooldown;
  if (sim.gen?.planning) { sim.gen.powerUses ??= {}; sim.gen.powerUses[def.key] = (sim.gen.powerUses[def.key] ?? 0) + 1; }
  if (sim.terrainDirty.size) sim.refreshTerrain();
  log(`Divine power — ${def.name}${sim.god.unlimited ? '' : ` (${cost} mana)`}: ${msg}`);
  void BUILDINGS;
  return { ok: true, message: msg, changedTerrain: terrain };
}

function nearestSettlement(sim: Sim, tile: number) {
  let best = null, bd = Infinity;
  for (const s of sim.settlements) {
    if (!sim.civs[s.civ].alive || sim.world.landmass[s.center] !== sim.world.landmass[tile]) continue;
    const d = sim.dist(s.center, tile); if (d < bd) { bd = d; best = s; }
  }
  return best;
}
