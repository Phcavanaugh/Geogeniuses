// Save/load: the complete simulation state as JSON (typed arrays as base64).
// Loading a save and continuing produces exactly the same history as never having saved.
import { Sim } from './sim';
import { World } from '../world/world';
import { STREAMS, Rng } from '../rng';
import type { Person, DeadRecord } from './types';
import { emptyMutAlleles } from '../genetics/mutations';

export const SAVE_VERSION = 1;

function b64(a: ArrayBufferView): string {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000) as any);
  return typeof btoa !== 'undefined' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
}
function unb64<T>(s: string, Ctor: { new(buf: ArrayBuffer): T }): T {
  const bin = typeof atob !== 'undefined' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Ctor(u8.buffer);
}

const WORLD_FIELDS: [keyof World, any][] = [
  ['terrain', Uint8Array], ['elevation', Uint8Array], ['temperature', Int8Array], ['moisture', Uint8Array], ['fertility', Float32Array],
  ['food', Float32Array], ['wood', Float32Array], ['deposit', Uint8Array], ['depositAmt', Float32Array], ['waterDepth', Uint8Array],
  ['building', Int32Array], ['owner', Int16Array], ['fire', Uint8Array], ['pollution', Uint8Array], ['snow', Uint8Array],
  ['landmass', Int32Array], ['drinkAt', Int32Array], ['drinkDist', Uint16Array], ['wall', Uint8Array], ['wallCiv', Int16Array],
];

function packPerson(p: Person) {
  return { ...p, trail: undefined, genome: b64(p.genome), p: b64(p.p), skills: Array.from(p.skills), mut: b64(p.mut) };
}
function unpackPerson(o: any): Person {
  return { ...o, genome: unb64(o.genome, Float32Array), p: unb64(o.p, Uint8Array), skills: Float32Array.from(o.skills), mut: o.mut ? unb64(o.mut, Uint8Array) : emptyMutAlleles(), mx: o.mx ?? 0, mutBoost: o.mutBoost ?? 0 };
}

export function saveSim(sim: Sim): string {
  const w = sim.world;
  const world: any = { w: w.w, h: w.h, seed: w.seed };
  for (const [k] of WORLD_FIELDS) world[k] = b64(w[k] as any);
  const dead = [...sim.dead.values()].map(d => ({ ...d, p: b64(d.p), genome: d.genome ? b64(d.genome) : undefined, mut: d.mut ? b64(d.mut) : undefined }));
  return JSON.stringify({
    v: SAVE_VERSION, seed: sim.seed, cfg: sim.cfg, tick: sim.tick, nextId: sim.nextId, world,
    rng: Object.fromEntries(STREAMS.map(s => [s, sim.rng[s].getState()])),
    people: sim.people.map(packPerson), dead,
    buildings: sim.buildings, settlements: sim.settlements, civs: sim.civs, events: sim.events, years: sim.years,
    ledger: sim.ledger, weather: sim.weather, yr: sim.yr, yrByCiv: sim.yrByCiv, milestones: sim.milestones, records: sim.records,
    claim: b64(sim.claim), traffic: b64(sim.traffic), road: b64(sim.road), burning: sim.burning, god: sim.god, weatherOverride: sim.weatherOverride, relations: sim.relations, animals: sim.animals, nextAnimalId: sim.nextAnimalId, animalCaps: sim.animalCaps, options: sim.options, blessings: sim.blessings, bucketSnap: sim.bucketSnap, gen: sim.gen, selection: sim.selection, pathFail: [...sim.pathFail], stoneCache: sim.stoneCache, ch: [b64(sim.chFood), b64(sim.chFoodBest), b64(sim.chWood), b64(sim.chWoodBest)],
  });
}

export function loadSim(json: string): Sim {
  const o = JSON.parse(json);
  if (o.v !== SAVE_VERSION) throw new Error('Unsupported save version ' + o.v);
  const sim = new Sim(o.seed, o.cfg);
  const world: any = { w: o.world.w, h: o.world.h, seed: o.world.seed };
  for (const [k, C] of WORLD_FIELDS) world[k] = o.world[k] !== undefined ? unb64(o.world[k], C) : (k === 'wallCiv' ? new C(o.world.w * o.world.h).fill(-1) : new C(o.world.w * o.world.h));
  sim.world = world;
  sim.rng = {} as any;
  for (const s of STREAMS) { const r = new Rng(o.seed, s); if (o.rng[s]) r.setState(o.rng[s]); (sim.rng as any)[s] = r; }
  sim.tick = o.tick; sim.nextId = o.nextId;
  sim.initIndexes();
  sim.claim = unb64(o.claim, Int32Array);
  if (o.traffic) { sim.traffic = unb64(o.traffic, Uint16Array); sim.road = unb64(o.road, Uint8Array); }
  sim.burning = o.burning ?? []; if (o.god) sim.god = o.god; sim.weatherOverride = o.weatherOverride ?? {}; sim.relations = o.relations ?? {}; sim.animals = o.animals ?? []; sim.nextAnimalId = o.nextAnimalId ?? 1; sim.animalCaps = o.animalCaps ?? {}; if (o.options) sim.options = { ...sim.options, ...o.options }; sim.stoneCache = o.stoneCache ?? {}; sim.blessings = o.blessings ?? []; sim.bucketSnap = o.bucketSnap ?? {}; sim.gen = o.gen ?? null; sim.selection = o.selection ?? {}; sim.pathFail = new Map(o.pathFail ?? []);
  sim.people = o.people.map(unpackPerson);
  for (const p of sim.people) sim.byId.set(p.id, p);
  for (const d of o.dead) sim.dead.set(d.id, { ...d, p: unb64(d.p, Uint8Array), genome: d.genome ? unb64(d.genome, Float32Array) : undefined, mut: d.mut ? unb64(d.mut, Uint8Array) : undefined } as DeadRecord);
  sim.buildings = o.buildings; sim.settlements = o.settlements; sim.civs = o.civs; sim.events = o.events; sim.years = o.years;
  for (const c of o.civs) { c.knowledge ??= 0; c.techs ??= []; c.research ??= null; c.buffs ??= {}; }
  sim.ledger = o.ledger; sim.weather = o.weather; sim.yr = o.yr; sim.yrByCiv = o.yrByCiv; sim.milestones = o.milestones; sim.records = o.records;
  sim.chFood = unb64(o.ch[0], Float32Array); sim.chFoodBest = unb64(o.ch[1], Int32Array);
  sim.chWood = unb64(o.ch[2], Float32Array); sim.chWoodBest = unb64(o.ch[3], Int32Array);
  return sim;
}
