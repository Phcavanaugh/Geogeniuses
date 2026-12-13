/// <reference lib="webworker" />
// Runs the simulation off the main thread so rendering stays smooth at any speed.
import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { animalsFrame, trailsFrame, describe } from '../shared/sim/view';
let followId = -1;
import { overlayCodes, peopleFrame, personDetail, familyTree, civSummary, traitDistribution, mutationCounts, villageAt, villageDetail } from '../shared/sim/view';
import { applyPower, POWERS, MANA_MAX, powerAvailability } from '../shared/sim/powers';
import { TECHS, ERAS } from '../shared/sim/sim';
import { strength, warlike } from '../shared/sim/diplomacy';
import techCfgJson from '../shared/config/techs.json';
import { seasonOf } from '../shared/world/world';
import type { CivSetup } from '../shared/sim/types';
import { yearReports, rivalGods } from '../shared/sim/simple';
import { gameReport } from '../shared/sim/report';
import { generationOver, generationEndTick, endGeneration, startGeneration, genNudge, genReports, GEN_CFG, setEpochLength, setDecree, decreeScores, setStance } from '../shared/sim/generations';

// Generations mode: when a generation has run its course, stop for the next round's planning.
function genCheck() {
  if (!sim || !sim.gen || !generationOver(sim)) return false;
  endGeneration(sim);
  speed = 0; carry = 0;
  if (!sim.gen.epochs && !sim.civs.some(c => c.alive && (c.god ?? 'player') === 'player')) { startGeneration(sim); return false; } // nobody to ask: carry straight on (checkpoint mode always stops)
  awaitingBlessing = true;
  post({ type: 'genReport', reports: genReports(sim) });
  return true;
}

// Simple mode: time stops at the end of each year (or every N years) so the god can nudge one bucket of traits.
let awaitingBlessing = false;
let blessEvery = 1;
function yearCrossed(y0: number) {
  if (!sim || !sim.options.simple || sim.gen || sim.year === y0 || awaitingBlessing || !sim.civs.some(c => c.alive && (c.god ?? 'player') === 'player')) return false;
  if (sim.year % blessEvery !== 0 && sim.people.length) return false;
  awaitingBlessing = true; speed = 0; carry = 0;
  rivalGods(sim); // rival gods get a turn exactly when the player does
  post({ type: 'yearReport', reports: yearReports(sim), year: sim.year });
  return true;
}

let sim: Sim | null = null;
let speed = 0;               // multiplier; 0 = paused
const BASE_TPS = 2;          // ticks per second at 1x (half a game day per second)
let carry = 0, last = 0;
let measured = { tps: 0, window: [] as { t: number; ticks: number }[] };
let lastTiles = 0;
let overlay: Uint8Array | null = null;

const post = (m: any, transfer: Transferable[] = []) => (self as any).postMessage(m, transfer);

function sendStatic() {
  if (!sim) return;
  const w = sim.world;
  post({ type: 'world', simple: !!sim.options.simple, gens: sim.gen ? sim.gen.years : 0, epochs: !!sim.gen?.epochs, w: w.w, h: w.h, seed: sim.seed, terrain: w.terrain.slice(), waterDepth: w.waterDepth.slice(), temperature: w.temperature.slice(),
    civs: sim.civs.map(c => ({ id: c.id, name: c.name, color: c.color, flag: c.flag })) });
  sendTiles(true);
  sendFrame();
}

function sendTiles(force = false) {
  if (!sim) return;
  const n = sim.world.w * sim.world.h;
  if (!overlay || overlay.length !== n) overlay = new Uint8Array(n);
  overlayCodes(sim, overlay);
  const snow = new Uint8Array(n);
  for (let i = 0; i < n; i++) snow[i] = sim.world.snow[i] > 50 ? 1 : 0;
  const ov = overlay.slice();
  const owner = Int8Array.from(sim.world.owner);
  const terrain = sim.world.terrain.slice();
  post({ type: 'tiles', overlay: ov, snow, owner, terrain, force }, [ov.buffer, snow.buffer, owner.buffer, terrain.buffer]);
}

// up to this speed people's real routes are sent and replayed smoothly; faster than this they move too far per frame to follow
const TRAIL_MAX_SPEED = 16;
function sendFrame() {
  if (!sim) return;
  // checkpoint mode never shows anyone moving: the map shows land, borders and buildings only
  const hide = !!sim.gen?.epochs;
  const people = hide ? new Float32Array(0) : peopleFrame(sim);
  const animals = hide ? new Float32Array(0) : animalsFrame(sim);
  let trails: Float32Array | null = null;
  if (sim.recordTrails && !hide) { trails = trailsFrame(sim); if (!trails.length) trails = null; }
  post({
    trails, caption: followId >= 0 ? describe(sim, followId) : '',
    type: 'frame', simple: !!sim.options.simple, tick: sim.tick, day: sim.day, year: sim.year, dayOfYear: sim.dayOfYear, season: seasonOf(sim.dayOfYear),
    weather: { ...sim.weather, rain: sim.rain, temp: sim.tempAnom }, people, scenario: sim.scenario().name, difficulty: sim.options.difficulty, speed, tps: measured.tps, wantTps: speed * BASE_TPS,
    civs: civSummary(sim), eventsCount: sim.events.length,
    gen: sim.gen ? { round: sim.gen.round, years: sim.gen.years, planning: sim.gen.planning, into: sim.year - sim.gen.startYear, nudges: sim.gen.nudges, epochs: !!sim.gen.epochs, startYear: sim.gen.startYear } : null,
    god: { mana: sim.god.mana, max: sim.gen ? GEN_CFG.manaMax : MANA_MAX, unlimited: sim.god.unlimited, regen: sim.god.regen, piety: sim.god.piety,
      powers: Object.fromEntries(POWERS.map(p => { const a = powerAvailability(sim!, p.key); return [p.key, { ok: a.ok, why: a.why ?? '', days: a.readyInDays ?? 0, cost: a.cost ?? p.mana }]; })) },
    animals,
  }, trails ? [people.buffer, animals.buffer, trails.buffer] : [people.buffer, animals.buffer]);
}

// ---------- skip ahead: run years as fast as possible, then report what happened ----------
const BIG = new Set(['war', 'conquest', 'extinction', 'plague', 'eruption', 'famine', 'flood']);
let skip: { start: number; end: number; ev0: number; pop0: number[]; stopOnBig: boolean; cancel: boolean; lastUi: number; stoppedBy: string;
  paused?: boolean; rate?: number; budget?: number; lastT?: number; evSent?: number; lastTiles?: number } | null = null;
// a checkpoint run can be paused and paced: years of game time per real second (0 = as fast as possible)
let runRate = 0;
const HEADLINE = new Set(['war', 'conquest', 'extinction', 'plague', 'eruption', 'famine', 'flood', 'tech', 'era', 'founding', 'migration', 'raremutation', 'peace', 'milestone', 'abandoned', 'alliance', 'breach', 'destroyed', 'wildfire', 'drought', 'deed', 'contact']);
/** Where on the map an event happened: the village it names, or else its people's home. */
function eventTile(e: { civ: number; text: string }): number {
  for (const st of sim!.settlements) if (st.name && e.text.includes(st.name)) return st.center;
  return sim!.settlements.find(st => st.civ === e.civ && st.members.length)?.center ?? -1;
}
function startSkip(years: number, stopOnBig: boolean) {
  if (!sim || skip) return;
  speed = 0; sim.recordTrails = false;
  const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
  let end = sim.tick + Math.round(years * tpy);
  if (sim.gen) { if (sim.gen.planning) return; end = Math.min(end, generationEndTick(sim) + 1); }
  skip = { start: sim.tick, end, ev0: sim.events.length, pop0: popByCiv(), stopOnBig, cancel: false, lastUi: 0, stoppedBy: '', rate: sim.gen?.epochs ? runRate : 0, budget: 0, lastT: performance.now(), evSent: sim.events.length, lastTiles: 0 };
  skipSlice();
}
function popByCiv() { const a = sim!.civs.map(() => 0); for (const p of sim!.people) a[p.civ]++; return a; }
function skipSlice() {
  if (!sim || !skip) return;
  const s = skip, t0 = performance.now();
  let evIdx = sim.events.length;
  // paced runs get a budget of ticks per real millisecond; paused runs step nothing but keep the screen alive
  const tpyR = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
  s.budget = (s.budget ?? 0) + (s.paused || !s.rate ? 0 : (t0 - (s.lastT ?? t0)) * s.rate * tpyR / 1000);
  if (s.rate) s.budget = Math.min(s.budget, s.rate * tpyR); // never more than a second's worth at once
  s.lastT = t0;
  while (sim.tick < s.end && !s.cancel && !s.paused && performance.now() - t0 < 120 && (!s.rate || s.budget >= 1)) {
    sim.step(1); if (s.rate) s.budget--;
    if (s.stopOnBig && sim.events.length > evIdx) {
      for (let k = evIdx; k < sim.events.length; k++) { const e = sim.events[k]; if (BIG.has(e.kind)) { s.stoppedBy = e.text; break; } }
      evIdx = sim.events.length;
      if (s.stoppedBy) break;
    }
  }
  const now = performance.now();
  if (now - s.lastUi > 400) {
    s.lastUi = now;
    // headlines since the last update, with where they happened (the map can jump there)
    const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear, news: any[] = [];
    const from = Math.min(s.evSent ?? sim.events.length, sim.events.length);
    for (let k = from; k < sim.events.length; k++) { const e = sim.events[k]; if (e.important && HEADLINE.has(e.kind)) news.push({ year: Math.floor(e.t / tpy), text: e.text, kind: e.kind, civ: e.civ, tile: eventTile(e) }); }
    s.evSent = sim.events.length;
    post({ type: 'skipProgress', done: sim.tick - s.start, total: s.end - s.start, year: sim.year, paused: !!s.paused, rate: s.rate ?? 0, news: news.slice(-8) });
    sendFrame();
    if (now - (s.lastTiles ?? 0) > 1500) { s.lastTiles = now; sendTiles(); } // borders, fields and new villages as they change
  }
  if (sim.tick < s.end && !s.cancel && !s.stoppedBy) { setTimeout(skipSlice, s.paused || s.rate ? 16 : 0); return; }
  // done: summarise
  const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
  const firstYear = Math.floor(s.start / tpy), stats = sim.years.filter(y => y.year >= firstYear);
  let births = 0, deaths = 0; for (const y of stats) { births += y.births; deaths += y.deaths; }
  const evs = (s.ev0 <= sim.events.length ? sim.events.slice(s.ev0) : sim.events.filter(e => e.t >= s.start)).filter(e => e.important);
  const pop1 = popByCiv();
  post({ type: 'skipDone', years: (sim.tick - s.start) / tpy, year: sim.year, births, deaths, stoppedBy: s.stoppedBy, cancelled: s.cancel,
    civs: sim.civs.map((c, i) => ({ name: c.name, color: c.color, before: s.pop0[i] ?? 0, after: pop1[i], alive: pop1[i] > 0 })),
    events: evs.slice(-14).map(e => ({ year: Math.floor(e.t / tpy), text: e.text, kind: e.kind })) });
  skip = null;
  sendFrame(); sendTiles(true);
  genCheck();
}

function loop() {
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (sim && speed > 0 && !skip && !awaitingBlessing) {
    carry += dt * speed * BASE_TPS;
    const budgetEnd = now + 44; // ms of simulation per slice; the renderer runs on another thread
    let done = 0;
    const y0 = sim.year;
    while (carry >= 1 && performance.now() < budgetEnd) { sim.step(1); carry -= 1; done++; if (yearCrossed(y0) || genCheck()) break; }
    if (carry > Math.max(1.5, speed * BASE_TPS)) carry = Math.max(1.5, speed * BASE_TPS); // can't keep up: drop backlog rather than spiral (never below one tick, or slow speeds stall)
    measured.window.push({ t: now, ticks: done });
    while (measured.window.length && now - measured.window[0].t > 2000) measured.window.shift();
    const span = Math.max(0.5, (now - (measured.window[0]?.t ?? now)) / 1000);
    measured.tps = measured.window.reduce((a, w) => a + w.ticks, 0) / span;
    if (sim.people.length === 0 && sim.civs.every(c => !c.alive)) { speed = 0; }
  }
  if (sim) {
    sendFrame();
    if (now - lastTiles > (speed >= 8 ? 600 : 1000)) { lastTiles = now; sendTiles(); }
  }
  setTimeout(loop, 50);
}

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  try {
    switch (m.type) {
      case 'new': {
        sim = Sim.create({ seed: m.seed, size: m.size, civs: m.civs as CivSetup[], unlimitedPowers: m.unlimited, disasters: m.disasters, scenario: m.scenario, difficulty: m.difficulty, simple: m.simple, generations: m.generations, epochs: m.epochs });
        awaitingBlessing = !!sim.gen?.planning; speed = 0; carry = 0; sendStatic(); post({ type: 'ready' }); break;
      }
      case 'load': { sim = loadSim(m.json); awaitingBlessing = !!sim.gen?.planning; speed = 0; carry = 0; sendStatic(); post({ type: 'ready' }); break; }
      case 'speed': if (awaitingBlessing && m.speed > 0) break; speed = m.speed; carry = 0; if (sim) sim.recordTrails = speed > 0 && speed <= TRAIL_MAX_SPEED; break;
      case 'follow': followId = m.id; break;
      case 'stepDay': if (sim && !awaitingBlessing) { const y0 = sim.year; sim.step(sim.cfg.ticksPerDay); yearCrossed(y0) || genCheck(); sendFrame(); sendTiles(); } else if (sim) { sendFrame(); sendTiles(); } break;
      case 'genReport': if (sim?.gen) post({ type: 'genReport', req: m.req, reports: genReports(sim) }); break;
      case 'genNudge': {
        if (!sim) break;
        const res = genNudge(sim, m.civ, m.action, m.bucket, m.from);
        post({ type: 'genNudged', req: m.req, ...res, reports: sim.gen ? genReports(sim) : [] });
        sendFrame(); break;
      }
      case 'genLength': {
        const ok = !!sim && setEpochLength(sim, m.years);
        post({ type: 'genLengthSet', req: m.req, ok, reports: sim?.gen ? genReports(sim) : [] });
        if (sim) sendFrame();
        break;
      }
      case 'decree': {
        if (!sim) break;
        const res = setDecree(sim, m.civ, m.target ?? null, m.threshold ?? null);
        post({ type: 'decreeSet', req: m.req, ...res, reports: sim.gen ? genReports(sim) : [] });
        break;
      }
      case 'stance': {
        if (!sim) break;
        const res = setStance(sim, m.civ, m.stance);
        post({ type: 'stanceSet', req: m.req, ...res, reports: sim.gen ? genReports(sim) : [] });
        break;
      }
      case 'decreeScores': if (sim) post({ type: 'decreeScores', req: m.req, ...decreeScores(sim, m.civ, m.target) }); break;
      case 'gameReport': if (sim) post({ type: 'gameReport', req: m.req, text: gameReport(sim, m.version) }); break;
      case 'genStart': if (sim && startGeneration(sim)) { awaitingBlessing = false; carry = 0; } sendFrame(); post({ type: 'genStarted', req: m.req }); break;
      case 'report': if (sim) post({ type: 'report', req: m.req, reports: yearReports(sim), year: sim.year }); break;
      case 'bless': {
        if (!sim) break;
        const ok = sim.bless(m.civ, m.bucket, m.action);
        post({ type: 'blessed', req: m.req, ok, reports: yearReports(sim) });
        sendFrame(); break;
      }
      case 'blessDone': awaitingBlessing = false; break;
      case 'blessEvery': blessEvery = Math.max(1, m.years | 0); break;
      case 'skip': if (sim) startSkip(m.years, !!m.stopOnBig); break;
      case 'skipCancel': if (skip) skip.cancel = true; break;
      case 'skipPause': if (skip) skip.paused = !!m.paused; break;
      case 'skipRate': runRate = Math.max(0, +m.rate || 0); if (skip) { skip.rate = runRate; skip.budget = 0; skip.lastT = performance.now(); } break;
      case 'village': {
        if (!sim) break;
        const id = m.id != null ? m.id : villageAt(sim, m.x, m.y, m.r ?? 3);
        post({ type: 'village', req: m.req, id, data: id >= 0 ? villageDetail(sim, id) : null }); break;
      }
      case 'stepYear': if (sim) { sim.step(sim.cfg.ticksPerDay * sim.cfg.daysPerYear); sendFrame(); sendTiles(); } break;
      case 'save': if (sim) post({ type: 'saved', req: m.req, json: saveSim(sim), meta: meta() }); break;
      case 'inspect': if (sim) post({ type: 'person', req: m.req, data: personDetail(sim, m.id) }); break;
      case 'tree': if (sim) post({ type: 'tree', req: m.req, data: familyTree(sim, m.id) }); break;
      case 'pick': {
        if (!sim) break;
        let best = -1, bd = m.r * m.r;
        for (const p of sim.people) { const dx = p.x - m.x, dy = p.y - m.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p.id; } }
        post({ type: 'picked', req: m.req, id: best, x: m.x, y: m.y }); break;
      }
      case 'stats': {
        if (!sim) break;
        post({ type: 'stats', req: m.req, years: sim.years, civs: sim.civs.map(c => ({ id: c.id, name: c.name, founderStats: c.founderStats, spec: c.spec, alive: c.alive })),
          current: sim.civs.map(c => sim!.traitStats(sim!.people.filter(p => p.civ === c.id))),
          hist: m.trait != null ? sim.civs.map(c => traitDistribution(sim!, c.id, m.trait)) : null,
          ledger: sim.ledger, records: sim.records });
        break;
      }
      case 'power': {
        if (!sim) break;
        const res = applyPower(sim, m.cmd);
        post({ type: 'powerResult', req: m.req, ...res });
        sendTiles(); sendFrame();
        break;
      }
      case 'techs': if (sim) post({ type: 'techs', req: m.req, techs: TECHS, eras: ERAS, eraPop: (techCfgJson as any).eraMinPopulation, pop: sim.people.length, civs: sim.civs.map(c => ({ id: c.id, techs: c.techs, research: c.research, knowledge: c.knowledge, era: sim!.era(c) })) }); break;
      case 'relations': {
        if (!sim) break;
        const rels = Object.values(sim.relations).map(r => ({ ...r, aName: sim!.civs[r.a].name, bName: sim!.civs[r.b].name, aColor: sim!.civs[r.a].color, bColor: sim!.civs[r.b].color, aAlive: sim!.civs[r.a].alive, bAlive: sim!.civs[r.b].alive }));
        post({ type: 'relations', req: m.req, rels, civs: sim.civs.map(c => ({ id: c.id, name: c.name, color: c.color, flag: c.flag, alive: c.alive, strength: Math.round(strength(sim!, c.id)), warlike: Math.round(warlike(sim!, c.id) * 100) })) });
        break;
      }
      case 'mutations': if (sim) post({ type: 'mutations', req: m.req, list: mutationCounts(sim, m.civ) }); break;
      case 'events': if (sim) post({ type: 'events', req: m.req, events: sim.events.slice(-400) }); break;
      case 'tile': {
        if (!sim) break;
        const w = sim.world, i = m.i;
        post({ type: 'tileinfo', req: m.req, i, terrain: w.terrain[i], temp: w.temperature[i], moisture: w.moisture[i], fertility: w.fertility[i], food: w.food[i], wood: w.wood[i], deposit: w.deposit[i], owner: w.owner[i], building: w.building[i] >= 0 ? sim.buildings[w.building[i]] : null });
        break;
      }
      case 'field': {
        if (!sim) break;
        const w = sim.world, n = w.w * w.h, out = new Float32Array(n);
        const arr = m.field === 'food' ? w.food : m.field === 'fertility' ? w.fertility : m.field === 'temperature' ? w.temperature : w.moisture;
        for (let i = 0; i < n; i++) out[i] = arr[i];
        post({ type: 'field', field: m.field, data: out }, [out.buffer]);
        break;
      }
    }
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err), stack: String(err?.stack ?? '') });
  }
};

function meta() {
  if (!sim) return null;
  return { seed: sim.seed, size: sim.world.w, year: sim.year, tick: sim.tick, civs: sim.civs.map(c => ({ name: c.name, color: c.color, flag: c.flag, alive: c.alive })), pop: sim.people.length };
}

last = performance.now();
loop();
