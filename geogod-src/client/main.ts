import { h, clear, img, toast, modal, confirmBox, fmt } from './dom';
import { icon, flagURL, CIV_COLORS, powerIcon, POWER_COLORS } from './art';
import { POWERS } from '../shared/sim/powers';
import { createGame, WorldScene, Bridge } from './game';
import { openDesigner, applyPreset } from './designer';
import { openSimpleDesigner, openGodChoice, GOD_NAMES, TEMPERS, TEMPER_KEYS } from './simple';
import { openGenPanel } from './generations';
import { GEN_CFG } from '../shared/sim/generations';
import { techIconURLs } from './techicons';
import techCfgJson from '../shared/config/techs.json';
import { renderPerson, renderTree, renderOverview, renderGenetics, renderHistory, renderTech, renderWorld, renderVillage } from './panels';
import { saves, newId, prefs } from './store';
import { generateWorld } from '../shared/world/world';
import { TERRAIN } from '../shared/world/terrain';
import { defaultFounderSpec } from '../shared/genetics/genetics';
import scenarioCfg from '../shared/config/scenarios.json';
import type { CivSetup } from '../shared/sim/types';

const ui = document.getElementById('ui')!;
const gameEl = document.getElementById('game')!;
const VERSION = '0.4.1';

// ---------------- worker bridge ----------------
let worker: Worker | null = null;
let reqId = 1;
const pending = new Map<number, (m: any) => void>();
let scene: WorldScene | null = null;
let frame: any = null;
let followId = -1;
let current: { saveId: string; setup: any } | null = null;
/** Checkpoint mode: time only passes in simulated stretches between checkpoints; people stroll about at a calm pace. */
let epochMode = false;
const listeners: ((m: any) => void)[] = [];

function startWorker() {
  if (worker) worker.terminate();
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.req && pending.has(m.req)) { pending.get(m.req)!(m); pending.delete(m.req); return; }
    for (const l of listeners) l(m);
  };
  worker.onerror = (e) => { console.error(e); toast('The simulation hit an error: ' + (e.message || 'unknown')); };
}
function req(msg: any): Promise<any> {
  return new Promise(res => { const id = reqId++; pending.set(id, res); worker!.postMessage({ ...msg, req: id }); });
}
function once(type: string): Promise<any> {
  return new Promise(res => { const f = (m: any) => { if (m.type === type) { listeners.splice(listeners.indexOf(f), 1); res(m); } }; listeners.push(f); });
}

// ---------------- menu ----------------
function menuBackground(): HTMLImageElement {
  const w = generateWorld('menu-' + Math.floor(Date.now() / 86400000), 96);
  const c = document.createElement('canvas'); c.width = w.w; c.height = w.h;
  const g = c.getContext('2d')!; const im = g.createImageData(w.w, w.h);
  const cols: Record<number, number[]> = { 0: [47, 102, 168], 1: [63, 134, 198], 2: [74, 144, 207], 3: [227, 210, 154], 4: [88, 168, 70], 5: [52, 120, 54], 6: [40, 110, 50], 7: [226, 194, 124], 8: [201, 182, 90], 9: [167, 185, 160], 10: [139, 134, 128], 11: [85, 122, 67], 12: [74, 61, 58] };
  for (let i = 0; i < w.w * w.h; i++) { const col = cols[w.terrain[i]]; im.data.set([col[0], col[1], col[2], 255], i * 4); }
  g.putImageData(im, 0, 0);
  return h('img', { class: 'menu-bg', src: c.toDataURL() });
}

async function showMenu() {
  stopGame();
  clear(ui);
  const list = await saves.list().catch(() => []);
  const scr = h('div', { class: 'screen' }, menuBackground(),
    h('div', { class: 'menu' },
      h('div', { class: 'logo panel' }, h('h1', {}, 'GEOGOD'), h('p', {}, 'Design a people. Watch them live, evolve and maybe vanish.')),
      h('button', { class: 'btn', onclick: () => showNewWorld() }, img(icon('globe', 3), 'px', 24), 'New world'),
      list.length ? h('button', { class: 'btn alt', onclick: () => showSaves() }, img(icon('save', 3), 'px', 24), `Saved worlds (${list.length})`) : null,
      h('button', { class: 'btn dark', disabled: true }, 'Weekly Challenge'),
      h('div', { class: 'note' }, 'The weekly competition with friends needs the online server, which is the next stage of building.'),
      h('button', { class: 'btn dark', onclick: () => showHelp() }, 'How it works'),
      h('div', { class: 'note' }, `GeoGod ${VERSION} · Free Play saves stay in this browser`)));
  ui.appendChild(scr);
}

function showHelp() {
  modal(h('div', { class: 'modal panel help' },
    h('h2', { class: 'title-font', style: { fontSize: '14px', color: 'var(--gold)' } }, 'HOW IT WORKS'),
    h('p', {}, 'You design the founders of a people: how strong, clever, fertile, hungry, brave or cooperative they tend to be. Each founder is born with genes drawn from your settings.'),
    h('p', {}, 'Every inhabitant is a real simulated person. They gather food, drink, sleep, build huts, farm, form families and have children. Children inherit a mix of both parents\' genes, with occasional surprises.'),
    h('p', {}, 'Nobody tells the population to change. Those who survive and have children pass their genes on — so over generations your people evolve to suit their world, or die out trying.'),
    h('p', {}, 'Tap a person to see their needs, skills, genes and family. Use the charts to watch population and genes change. Drag to move the map, pinch or scroll to zoom.'),
    h('p', { class: 'mute' }, 'Coming next: divine powers, technology, more buildings, the Weekly Challenge and live multiplayer.')));
}

async function showSaves() {
  clear(ui);
  const list = await saves.list();
  const box = h('div', { class: 'list' });
  const draw = async () => {
    clear(box);
    const items = await saves.list();
    if (!items.length) { box.appendChild(h('p', { class: 'mute' }, 'No saved worlds.')); return; }
    for (const s of items) {
      const civs = s.meta?.civs ?? [];
      box.appendChild(h('div', { class: 'panel save-item' },
        civs[0] ? img(flagURL(civs[0].flag, civs[0].color), 'flag') : null,
        h('div', { class: 'meta' }, h('b', {}, s.name), h('span', { class: 'mute' }, `Year ${s.meta?.year ?? 0} · ${s.meta?.pop ?? 0} people · ${new Date(s.updated).toLocaleString()}`)),
        h('button', { class: 'btn small', onclick: () => loadSave(s.id) }, 'Play'),
        h('button', { class: 'btn small dark', title: 'Duplicate', onclick: async () => { const full = await saves.get(s.id); await saves.put({ ...full, id: newId(), name: full.name + ' (copy)', updated: Date.now() }); draw(); } }, 'Copy'),
        h('button', { class: 'btn small red', onclick: async () => { if (await confirmBox('Delete world?', `"${s.name}" will be gone for good.`, 'Delete')) { await saves.del(s.id); draw(); } } }, 'Delete')));
    }
  };
  void list;
  ui.appendChild(h('div', { class: 'screen' }, menuBackground(), h('div', { class: 'menu' },
    h('div', { class: 'row panel', style: { padding: '10px' } }, h('h2', { class: 'grow' }, 'Saved worlds'), h('button', { class: 'btn dark small', onclick: showMenu }, 'Back')), box)));
  draw();
}

// ---------------- new world ----------------
const SIZES: [number, string][] = [[64, 'Small (fast, best on phones)'], [96, 'Medium'], [128, 'Large'], [192, 'Very large'], [256, 'Huge (desktop)']];
function randomSeed() { const w = ['amber', 'basil', 'cobalt', 'dune', 'ember', 'fjord', 'grove', 'harbor', 'iris', 'jade', 'kelp', 'lumen', 'moss', 'nova', 'opal', 'pine', 'quartz', 'reed', 'sage', 'tide']; return w[Math.floor(Math.random() * w.length)] + '-' + Math.floor(Math.random() * 9000 + 1000); }
function defaultCiv(i: number): CivSetup {
  const names = ['Emberfolk', 'Tidewalkers', 'Sunhollow', 'Mossborn'];
  return { name: names[i] ?? 'People ' + (i + 1), color: CIV_COLORS[i], flag: i % 8, spec: defaultFounderSpec(), founders: 20, god: i === 0 ? 'player' : 'none' };
}

function showNewWorld(prev?: { seed: string; size: number; civs: CivSetup[]; unlimited?: boolean; disasters?: boolean; scenario?: string; difficulty?: string; simple?: boolean; gens?: number; epochs?: boolean }) {
  clear(ui);
  const st: any = prev ?? { seed: randomSeed(), size: window.innerWidth < 700 ? 96 : 128, civs: [defaultCiv(0)], unlimited: false, disasters: true };
  st.unlimited ??= false; st.disasters ??= true; st.simple ??= prefs.get('simpleMode', true); st.gens ??= prefs.get('gens', 0); st.epochs ??= prefs.get('epochs', true); st.scenario ??= 'standard'; st.difficulty ??= 'normal';
  const seed = h('input', { type: 'text', value: st.seed, oninput: () => { st.seed = seed.value.trim() || 'seed'; preview(); } });
  const size = h('select', { onchange: () => { st.size = +size.value; preview(); } }, ...SIZES.map(([v, l]) => h('option', { value: v, selected: v === st.size }, `${v}×${v} · ${l}`)));
  const prevImg = h('img', { class: 'px', style: { width: '100%', maxWidth: '320px', aspectRatio: '1', border: '3px solid #0b0e1c', display: 'block', margin: '0 auto', imageRendering: 'pixelated' } });
  let pt: any;
  const preview = () => { clearTimeout(pt); pt = setTimeout(() => {
    const scw = (scenarioCfg as any).scenarios.find((x: any) => x.key === st.scenario)?.world ?? {};
    const w = generateWorld(st.seed, Math.min(st.size, 128), scw);
    const c = document.createElement('canvas'); c.width = w.w; c.height = w.h; const g = c.getContext('2d')!; const im = g.createImageData(w.w, w.h);
    const pal: Record<string, number[]> = { ocean: [47, 102, 168], lake: [63, 134, 198], river: [74, 144, 207], beach: [227, 210, 154], grassland: [88, 168, 70], temperate_forest: [52, 120, 54], tropical_forest: [40, 110, 50], desert: [226, 194, 124], savanna: [201, 182, 90], tundra: [190, 205, 200], mountain: [139, 134, 128], swamp: [85, 122, 67], volcanic: [90, 61, 58] };
    for (let i = 0; i < w.w * w.h; i++) { const col = pal[TERRAIN[w.terrain[i]].key]; im.data.set([col[0], col[1], col[2], 255], i * 4); }
    g.putImageData(im, 0, 0); prevImg.src = c.toDataURL();
  }, 150); };
  const civBox = h('div', { class: 'list' });
  const drawCivs = () => {
    clear(civBox);
    st.civs.forEach((c: CivSetup, i: number) => civBox.appendChild(h('div', { class: 'panel save-item civ-row' }, img(flagURL(c.flag, c.color), 'flag'),
      h('div', { class: 'meta' }, h('b', {}, c.name), h('span', { class: 'mute' }, `${c.founders} founders`), st.simple && c.god === 'rival' ? h('span', { class: 'mute', style: { fontSize: '12px' } }, TEMPERS[c.temper ?? 'sensible'].blurb) : null),
      st.simple ? h('button', { class: 'btn small dark', title: 'Who guides this civilization each year', onclick: () => { const order = ['player', 'rival', 'none'] as const; c.god = order[(order.indexOf(c.god ?? 'player') + 1) % 3]; drawCivs(); } }, GOD_NAMES[c.god ?? 'player']) : null,
      st.simple && c.god === 'rival' ? h('button', { class: 'btn small dark', title: TEMPERS[c.temper ?? 'sensible'].blurb, onclick: () => { c.temper = TEMPER_KEYS[(TEMPER_KEYS.indexOf(c.temper ?? 'sensible') + 1) % TEMPER_KEYS.length]; drawCivs(); } }, TEMPERS[c.temper ?? 'sensible'].name) : null,

      h('button', { class: 'btn small', onclick: async () => { const used = st.civs.map((x: CivSetup) => x.color); const r = st.simple ? await openSimpleDesigner(ui, c, used) : await openDesigner(ui, c, { budget: false, title: 'Design ' + c.name, usedColors: used }); if (r) st.civs[i] = r; showNewWorld(st); } }, st.simple ? 'Choose gifts' : 'Design genes'),
      st.civs.length > 1 ? h('button', { class: 'btn small red', onclick: () => { st.civs.splice(i, 1); drawCivs(); } }, 'Remove') : null)));
    if (st.civs.length < 4) civBox.appendChild(h('button', { class: 'btn dark', onclick: () => { st.civs.push(defaultCiv(st.civs.length)); drawCivs(); } }, '+ Add another civilization'));
  };
  drawCivs();
  ui.appendChild(h('div', { class: 'screen' }, menuBackground(), h('div', { class: 'menu', style: { maxWidth: '640px' } },
    h('div', { class: 'row panel', style: { padding: '10px' } }, img(icon('globe', 3), 'px', 24), h('h2', { class: 'grow' }, 'New world'), h('button', { class: 'btn dark small', onclick: showMenu }, 'Back')),
    h('div', { class: 'panel card col' },
      h('label', { class: 'mute' }, 'World seed — the same seed always makes the same world'),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, seed), h('button', { class: 'btn dark', onclick: () => { st.seed = randomSeed(); seed.value = st.seed; preview(); } }, 'Random')),
      h('label', { class: 'mute' }, 'Size'), size, prevImg),
    h('div', { class: 'panel card col' }, h('b', {}, 'How to play'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small ' + (st.simple ? 'on' : 'dark'), onclick: () => { st.simple = true; prefs.set('simpleMode', true); showNewWorld(st); } }, 'Simple'),
        h('button', { class: 'btn small ' + (!st.simple ? 'on' : 'dark'), onclick: () => { st.simple = false; prefs.set('simpleMode', false); showNewWorld(st); } }, 'Detailed')),
      h('p', { class: 'mute', style: { margin: 0 } }, st.simple
        ? 'Seven gifts (Brawn, Health, Mind, Work ethic, Heart, Family, Hardiness). Time stops at the end of each year so you can nudge one gift — then watch how your people respond.'
        : 'All 46 traits, set one by one. Time runs freely; use divine powers whenever you like.'),
      st.simple ? h('b', {}, 'Time') : null,
      st.simple ? h('div', { class: 'row wrap' },
        h('button', { class: 'btn small ' + (st.epochs ? 'on' : 'dark'), onclick: () => { st.epochs = true; prefs.set('epochs', true); showNewWorld(st); } }, 'Checkpoints'),
        h('button', { class: 'btn small ' + (!st.epochs && !st.gens ? 'on' : 'dark'), onclick: () => { st.epochs = false; prefs.set('epochs', false); st.gens = 0; prefs.set('gens', 0); showNewWorld(st); } }, 'Year by year'),
        h('button', { class: 'btn small ' + (!st.epochs && st.gens ? 'on' : 'dark'), onclick: () => { st.epochs = false; prefs.set('epochs', false); st.gens = prefs.get('gensLen', 20); prefs.set('gens', st.gens); showNewWorld(st); } }, 'Generations')) : null,
      st.simple && st.gens && !st.epochs ? h('div', { class: 'row wrap', style: { alignItems: 'center' } }, h('span', { class: 'mute' }, 'Each generation lasts'),
        ...GEN_CFG.lengths.map(n => h('button', { class: 'btn small ' + (st.gens === n ? 'on' : 'dark'), onclick: () => { st.gens = n; prefs.set('gens', n); prefs.set('gensLen', n); showNewWorld(st); } }, n + ' years'))) : null,
      st.simple ? h('p', { class: 'mute', style: { margin: 0 } }, st.epochs
        ? 'At each checkpoint you shape your people\'s gifts, use your powers, choose whether to issue a sterilization decree, and pick when the next checkpoint comes: 1, 5, 10 or 20 years later. Then the years are simulated and you see the results.'
        : st.gens
        ? `Played in rounds. Before each generation you get ${GEN_CFG.nudges} gift points to shape your people and can spend your mana on divine powers. Then ${st.gens} years play out on their own, and you see what evolution did.`
        : 'Time stops at the end of each year so you can stir one gift. Use divine powers whenever you like.') : null),
    h('div', { class: 'panel card col' }, h('b', {}, 'Scenario'),
      (() => { const desc = h('p', { class: 'mute', style: { margin: 0 } });
        const sel = h('select', { onchange: () => { st.scenario = sel.value; desc.textContent = scen().desc; preview(); } }, ...(scenarioCfg as any).scenarios.map((x: any) => h('option', { value: x.key, selected: x.key === st.scenario }, x.name)));
        const scen = () => (scenarioCfg as any).scenarios.find((x: any) => x.key === st.scenario);
        desc.textContent = scen().desc;
        return h('div', { class: 'col' }, sel, desc); })(),
      h('b', {}, 'Difficulty'),
      (() => { const row = h('div', { class: 'row' }); const desc = h('p', { class: 'mute', style: { margin: 0 } });
        const draw = () => { clear(row); for (const [k, d] of Object.entries((scenarioCfg as any).difficulty) as [string, any][]) row.appendChild(h('button', { class: 'btn small ' + (st.difficulty === k ? 'on' : 'dark'), onclick: () => { st.difficulty = k; draw(); } }, d.name)); desc.textContent = (scenarioCfg as any).difficulty[st.difficulty].desc; };
        draw(); return h('div', { class: 'col' }, row, desc); })()),
    h('div', { class: 'panel card col' }, h('b', {}, 'Rules'),
      toggleRow('Unlimited divine powers (no mana)', () => st.unlimited, v => st.unlimited = v),
      toggleRow('Natural wildfires', () => st.disasters, v => st.disasters = v)),
    h('div', { class: 'panel card col' }, h('b', {}, 'Civilizations'), h('p', { class: 'mute', style: { margin: 0 } }, st.simple ? 'Each one starts in a different spot. Tap the god button to choose who guides it: you, a rival computer god, or no god at all (evolution only). Tap a rival\'s temperament to change its character.' : 'Each one starts in a different spot. Tap "Design genes" to shape its founders.'), civBox),
    h('button', { class: 'btn', style: { fontSize: '20px', padding: '14px' }, onclick: () => startNew(st) }, 'Create world'))));
  preview();
}

// ---------------- game ----------------
function toggleRow(label: string, get: () => boolean, set: (v: boolean) => void) {
  const b = h('button', { class: 'btn small ' + (get() ? 'on' : 'dark') }, get() ? 'On' : 'Off');
  b.onclick = () => { set(!get()); b.className = 'btn small ' + (get() ? 'on' : 'dark'); b.textContent = get() ? 'On' : 'Off'; };
  return h('div', { class: 'row' }, h('span', { class: 'grow' }, label), b);
}

async function startNew(st: { seed: string; size: number; civs: CivSetup[]; unlimited?: boolean; disasters?: boolean; scenario?: string; difficulty?: string; simple?: boolean; gens?: number; epochs?: boolean }) {
  current = { saveId: newId(), setup: JSON.parse(JSON.stringify(st)) };
  await enterGame({ type: 'new', seed: st.seed, size: st.size, civs: st.civs, unlimited: st.unlimited, disasters: st.disasters, scenario: st.scenario, difficulty: st.difficulty, simple: st.simple, generations: st.simple ? (st.epochs ? 10 : st.gens) : 0, epochs: !!(st.simple && st.epochs) });
}
async function loadSave(id: string) {
  const s = await saves.get(id);
  if (!s) { toast('That save is missing.'); return; }
  current = { saveId: id, setup: s.setup };
  await enterGame({ type: 'load', json: s.json });
}

function stopGame() {
  if ((window as any).__game) { (window as any).__game.destroy(true); (window as any).__game = null; }
  scene = null; frame = null; followId = -1; planBar.remove(); planOpen = false; watchState.on = false; watchBar.remove(); side.open = false; targeting = null; targetBar.remove(); powerDrawer.remove(); powersOpen = false; document.body.classList.remove('side-open');
  if (worker) { worker.terminate(); worker = null; }
  listeners.length = 0;
  clearInterval(autosave);
  pending.clear();
  clear(gameEl);
}

async function enterGame(startMsg: any) {
  stopGame();
  clear(ui);
  ui.appendChild(h('div', { class: 'screen', style: { display: 'grid', placeItems: 'center' } }, h('div', { class: 'panel card' }, h('h2', { class: 'title-font', style: { fontSize: '14px' } }, 'Shaping the world…'))));
  startWorker();
  const worldP = once('world');
  worker!.postMessage(startMsg);
  const world = await worldP;
  epochMode = !!world.epochs;
  await once('ready').catch(() => {});
  const overlays = { territory: prefs.get('territory', true), field: null as string | null, night: prefs.get('night', true), people: prefs.get('people', true) };
  const bridge: Bridge = {
    worker: worker!, overlays, watch: watchState, calm: epochMode,
    onPick: async (x, y, sx, sy) => {
      if (targeting) { scene?.drawTarget(sx, sy); useTargetedPower(x, y); return; }
      // checkpoint mode: zoomed in, tap a person to open them; otherwise a tap opens the village
      const vr = Math.max(2, 3 / Math.max(0.5, (scene?.cameras.main.zoom ?? 2) / 2));
      if (epochMode) { const pid = (scene?.cameras.main.zoom ?? 0) >= 2.2 ? scene!.personAt(x, y, 0.7) : -1; if (pid >= 0) { openPerson(pid); return; } const v = await req({ type: 'village', x, y, r: vr }); if (v.id >= 0) openVillage(v.id); return; }
      const r = await req({ type: 'pick', x, y, r: Math.max(0.9, 1.6 / (scene?.cameras.main.zoom ?? 2) * 2) });
      if (r.id >= 0) { openPerson(r.id); return; }
      const v = await req({ type: 'village', x, y, r: 2 });
      if (v.id >= 0) openVillage(v.id); else if (side.open && (side.tab === 'person' || side.tab === 'village')) side.close();
    },
    onFrame: () => {}, getFollow: () => followId,
  };
  (bridge as any).stopFollow = () => { if (followId >= 0) { followId = -1; worker?.postMessage({ type: 'follow', id: -1 }); applySpeed(); if (side.open && side.tab === 'person') side.refresh(); } };
  listeners.push((m) => {
    if (m.type === 'frame') { noteDiscoveries(m); frame = m; scene?.onFrame(m); hud.update(m); }
    else if (m.type === 'tiles') scene?.applyTiles(m);
    else if (m.type === 'field') scene?.showField(m.field, m.data);
    else if (m.type === 'error') { console.error(m.stack); toast('Simulation error: ' + m.message, 6000); }
    else if (m.type === 'yearReport') void showGodChoice(m.reports, true);
    else if (m.type === 'genReport' && !m.req) void showPlanning(m.reports);
  });
  worker!.postMessage({ type: 'blessEvery', years: prefs.get('blessEvery', 1) });
  clear(ui);
  scene = await createGame(gameEl, bridge, world);
  // Phones (iPhone Safari especially) can drop the graphics context under memory pressure, which
  // freezes the picture and input. If that happens, save and quietly rebuild the view from the save.
  (window as any).__game?.canvas?.addEventListener('webglcontextlost', (e: Event) => { e.preventDefault(); void recoverDisplay(); }, { once: true });
  worker!.postMessage({ type: 'speed', speed: 0 });
  // re-request tiles now that the scene exists
  worker!.postMessage({ type: 'stepDay' });
  buildHud(world, bridge);
  const firstFrame = await new Promise<any>(res => { const f = (m: any) => { if (m.type === 'frame') { listeners.splice(listeners.indexOf(f), 1); res(m); } }; listeners.push(f); });
  scene.centerOnTile(firstFrame.civs[0].center);
  if (firstFrame.gen?.planning) { const r = await req({ type: 'genReport' }); void showPlanning(r.reports); }
  else if (epochMode && firstFrame.gen) finishGeneration(); // a checkpoint game saved mid-stretch: carry on to the next checkpoint
  else if (startMsg.type === 'new') { worker!.postMessage({ type: 'speed', speed: 1 }); hud.setSpeed(1); }
}

// ---------------- Discoveries ----------------
// When a civilization learns a technology, a small card with its icon pops up (bundled if several arrive at once).
const TECH_META = new Map<string, { name: string; desc: string }>(((techCfgJson as any).techs as any[]).map(t => [t.key, { name: t.name, desc: t.desc }]));
let skipping = false;
let knownTechs: string[][] | null = null, discQueue: { civ: string; color: number; key: string }[] = [], discTimer: any = 0;
function noteDiscoveries(f: any) {
  if (!f.civs) return;
  const now = f.civs.map((c: any) => (c.techs ?? []) as string[]);
  if (knownTechs && knownTechs.length === now.length && !skipping) {
    f.civs.forEach((c: any, i: number) => { for (const k of now[i]) if (!knownTechs![i].includes(k)) discQueue.push({ civ: c.name, color: c.color, key: k }); });
    if (discQueue.length && !discTimer) discTimer = setTimeout(showDiscoveries, 150);
  }
  knownTechs = now;
}
async function showDiscoveries() {
  discTimer = 0;
  const q = discQueue; discQueue = [];
  if (!q.length) return;
  const icons = await techIconURLs();
  const first = q[0], meta = TECH_META.get(first.key);
  document.querySelectorAll('.discovery').forEach(e => e.remove());
  const card = h('div', { class: 'discovery panel row' },
    img(icons.get(first.key) ?? '', 'px', 48),
    h('div', { class: 'col' },
      h('div', { class: 'mute', style: { fontSize: '12px' } }, h('span', { style: { color: '#' + first.color.toString(16).padStart(6, '0') } }, '■ '), first.civ + ' discovered'),
      h('b', {}, meta?.name ?? first.key),
      h('div', { style: { fontSize: '13px' } }, meta?.desc ?? ''),
      q.length > 1 ? h('div', { class: 'mute', style: { fontSize: '12px' } }, `and ${q.length - 1} more: ${q.slice(1, 4).map(d => TECH_META.get(d.key)?.name ?? d.key).join(', ')}${q.length > 4 ? '…' : ''}`) : null));
  card.onclick = () => card.remove();
  document.body.appendChild(card);
  setTimeout(() => card.remove(), q.length > 1 ? 6000 : 4500);
}

// ---------------- Skip ahead ----------------
const SKIP_YEARS = [1, 5, 10, 25, 50];
function openSkip(prevSpeed: number, setSpeed: (s: number) => void) {
  // "Don't stop for anything" is remembered; unticked, a skip pauses for wars, conquests, plagues, famines and disasters
  let stop = prefs.get('skipStop', true);
  const chk = h('input', { type: 'checkbox', checked: !stop, style: { width: '22px', height: '22px' }, onchange: (e: Event) => { stop = !(e.target as HTMLInputElement).checked; prefs.set('skipStop', stop); note.textContent = noteText(); } }) as HTMLInputElement;
  const noteText = () => stop ? 'It will stop early if a war, conquest, plague, famine, eruption or flood happens.' : 'It will run the whole time without stopping.';
  const note = h('div', { class: 'muted', style: { fontSize: '13px' } }, noteText());
  const close = modal(h('div', { class: 'modal panel col skip-box' },
    h('h2', {}, 'Skip ahead'),
    h('p', { class: 'muted' }, 'Time runs as fast as your device allows, then you get a summary of what happened.'),
    h('label', { style: { display: 'flex', flexDirection: 'row', gap: '10px', alignItems: 'center', padding: '10px 12px', fontWeight: 700, cursor: 'pointer', background: '#0e1226', border: '3px solid #0b0e1c' } }, chk, h('span', {}, "Don't stop for anything: skip the full time")),
    note,
    h('div', { class: 'row wrap', style: { gap: '8px' } }, ...SKIP_YEARS.map(y => h('button', { class: 'btn', onclick: () => { close(); runSkip(y, stop, prevSpeed, setSpeed); } }, y === 1 ? '1 year' : y + ' years'))),
  ));
}
function runSkip(years: number, stopOnBig: boolean, prevSpeed: number, setSpeed: (s: number) => void) {
  setSpeed(0); skipping = true;
  const bar = h('div', { class: 'skip-fill' }), label = h('div', { class: 'muted' }, 'Starting…');
  let finished = false;
  const close = modal(h('div', { class: 'modal panel col skip-box' },
    h('h2', {}, `Skipping ${years} year${years > 1 ? 's' : ''}…`), h('div', { class: 'skip-bar' }, bar), label,
    h('button', { class: 'btn dark', onclick: () => worker?.postMessage({ type: 'skipCancel' }) }, 'Stop here'),
  ), () => { if (!finished) worker?.postMessage({ type: 'skipCancel' }); });
  const onMsg = (m: any) => {
    if (m.type === 'skipProgress') { bar.style.width = Math.round(100 * m.done / Math.max(1, m.total)) + '%'; label.textContent = `Year ${m.year}`; }
    else if (m.type === 'skipDone') { finished = true; setTimeout(() => { skipping = false; }, 300); listeners.splice(listeners.indexOf(onMsg), 1); close(); showSkipSummary(m, prevSpeed, setSpeed); }
  };
  listeners.push(onMsg);
  worker?.postMessage({ type: 'skip', years, stopOnBig });
}
function showSkipSummary(m: any, prevSpeed: number, setSpeed: (s: number) => void) {
  const yrs = Math.round(m.years * 10) / 10;
  const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
  const civRows = m.civs.filter((c: any) => c.before > 0 || c.after > 0).map((c: any) => {
    const d = c.after - c.before;
    return h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } },
      h('span', { class: 'swatch', style: { background: hex(c.color) } }), h('b', {}, c.name),
      h('span', {}, c.alive ? `${c.before} → ${c.after}` : 'died out'),
      c.alive ? h('span', { class: d >= 0 ? 'good' : 'bad' }, (d >= 0 ? '+' : '') + d) : null);
  });
  const evs = m.events.length ? h('div', { class: 'col skip-events' }, ...m.events.map((e: any) => h('div', {}, h('b', {}, `Year ${e.year}: `), e.text))) : h('p', { class: 'muted' }, 'A quiet stretch: nothing major happened.');
  const close = modal(h('div', { class: 'modal panel col skip-box' },
    h('h2', {}, m.stoppedBy ? `Stopped after ${yrs} year${yrs === 1 ? '' : 's'}` : m.cancelled ? `Stopped after ${yrs} years` : `${yrs} year${yrs === 1 ? '' : 's'} later…`),
    m.stoppedBy ? h('p', { class: 'bad' }, '⚠ ' + m.stoppedBy) : null,
    h('p', {}, `It's now year ${m.year}. ${m.births} born, ${m.deaths} died.`),
    ...civRows,
    h('h3', {}, 'What happened'), evs,
    h('div', { class: 'row wrap', style: { gap: '8px' } },
      h('button', { class: 'btn', onclick: async () => { close(); if (frame?.simple && m.civs.some((c: any) => c.alive)) { const r = await req({ type: 'report' }); await showGodChoice(r.reports, true, false); } if (prevSpeed > 0) setSpeed(prevSpeed); } }, prevSpeed > 0 ? 'Keep playing' : 'Close'),
      h('button', { class: 'btn dark', onclick: () => { close(); openSkip(prevSpeed, setSpeed); } }, 'Skip more')),
  ));
}

// ---------------- HUD ----------------
const hud = { update: (_f: any) => {}, setSpeed: (_s: number) => {} };
const side = { open: false, tab: 'overview', close: () => {}, refresh: () => {}, show: (_t: string) => {} };
let personId = -1, panelCiv = 0, panelTrait = 0, villageId = -1;
/** True while a checkpoint stretch is playing out (time moves even though the speed buttons say paused). */
let runActive = false;
const favs = new Set<number>(prefs.get<number[]>('favs', []));

function buildHud(world: any, bridge: Bridge) {
  const speeds = [0, 1, 2, 4, 8, 16, 32, 64, 128];
  let speed = 0;
  const genTxt = h('span', {});
  const genChip = h('button', { class: 'btn small alt skipbtn', title: 'Fast-forward to the end of this generation', onclick: () => { if (!frame?.gen?.planning) finishGeneration(); else void showPlanningNow(); } }, genTxt);
  let maxSeen = 0;
  const clockYr = h('div', { class: 'yr' }), clockSea = h('div', { class: 'sea' });
  const chips = h('div', { class: 'row', style: { gap: '6px' } });
  const meas = h('span', { class: 'meas' });
  const spBtns = speeds.map(s => h('button', { class: 'btn small dark', 'data-sp': s, onclick: () => setSpeed(s) }, s === 0 ? 'II' : s + '×'));
  const setSpeed = (s: number) => {
    if (watchState.on && s > 0) watchSuppressed = true;
    speed = s; userSpeed = s; applySpeed();
    spBtns.forEach((b, i) => b.className = 'btn small ' + (speeds[i] === s ? 'on' : 'dark'));
  };
  hud.setSpeed = setSpeed;
  const top = h('div', { class: 'hud-top' },
    chips,
    h('div', { class: 'clock panel' }, clockYr, clockSea),
    world.epochs ? h('div', { class: 'speed panel' }, genChip) : h('div', { class: 'speed panel' }, ...spBtns, h('button', { class: 'btn small dark', title: 'Advance one day', onclick: () => { setSpeed(0); worker?.postMessage({ type: 'stepDay' }); } }, '+1d'), world.gens ? genChip : h('button', { class: 'btn small dark skipbtn', title: 'Skip ahead by years', onclick: () => openSkip(speed, setSpeed) }, '⏩ Skip'), meas));
  const fieldModes: (string | null)[] = [null, 'fertility', 'food', 'temperature'];
  const fieldNames = ['Map overlay: off', 'Overlay: soil fertility', 'Overlay: wild food', 'Overlay: temperature'];
  let fi = 0;
  const fieldBtn = h('button', { class: 'btn small dark', onclick: () => { fi = (fi + 1) % fieldModes.length; fieldBtn.textContent = fieldNames[fi]; const f = fieldModes[fi]; if (f) worker?.postMessage({ type: 'field', field: f }); else scene?.showField(null); } }, fieldNames[0]);
  const nightBtn = h('button', { class: 'btn small ' + (bridge.overlays.night ? 'on' : 'dark'), title: 'Show day and night (only when time is slow enough to see it)', onclick: () => { bridge.overlays.night = !bridge.overlays.night; prefs.set('night', bridge.overlays.night); nightBtn.className = 'btn small ' + (bridge.overlays.night ? 'on' : 'dark'); } }, 'Night');
  const terrBtn = h('button', { class: 'btn small ' + (bridge.overlays.territory ? 'on' : 'dark'), onclick: () => { bridge.overlays.territory = !bridge.overlays.territory; prefs.set('territory', bridge.overlays.territory); terrBtn.className = 'btn small ' + (bridge.overlays.territory ? 'on' : 'dark'); scene?.drawBorders(); } }, 'Borders');
  const pplBtn = h('button', { class: 'btn small ' + (bridge.overlays.people ? 'on' : 'dark'), title: 'Show people and animals on the map', onclick: () => { bridge.overlays.people = !bridge.overlays.people; prefs.set('people', bridge.overlays.people); pplBtn.className = 'btn small ' + (bridge.overlays.people ? 'on' : 'dark'); } }, 'People');
  const left = h('div', { class: 'hud-left' },
    h('div', { class: 'row', style: { gap: '6px' } },
      h('button', { class: 'btn toolbtn dark', title: 'Zoom in', onclick: () => scene?.zoomBy(1.4) }, '+'),
      h('button', { class: 'btn toolbtn dark', title: 'Zoom out', onclick: () => scene?.zoomBy(1 / 1.4) }, '−'),
      world.epochs ? null : h('button', { class: 'btn toolbtn dark', title: 'Watch closely: zoom in and slow time', onclick: () => { watchAuto = true; watchSuppressed = false; prefs.set('watchAuto', true); const cam = scene?.cameras.main; if (cam && cam.zoom < WATCH_ZOOM) scene!.targetZoom = WATCH_ZOOM + 0.5; setTimeout(applySpeed, 400); } }, img(icon('eye', 3))),
      h('button', { class: 'btn toolbtn dark', title: 'Go home', onclick: () => {
        if (!frame) return;
        const sts = frame.civs[panelCiv]?.settlements ?? [];
        homeIdx = sts.length ? (homeIdx + 1) % sts.length : 0;
        scene?.centerOnTile(sts[homeIdx]?.center ?? frame.civs[panelCiv]?.center ?? frame.civs[0].center);
        if (sts.length > 1) toast(sts[homeIdx].name);
      } }, img(icon('house', 3)))),
    h('div', { class: 'row', style: { gap: '6px' } }, world.epochs ? pplBtn : null, nightBtn, terrBtn, fieldBtn));
  const tool = (ic: string, title: string, f: () => void) => h('button', { class: 'btn toolbtn', title, onclick: f }, img(icon(ic, 3)));
  const manaFill = h('i', {});
  const manaTxt = h('span', { class: 'mute', style: { fontSize: '12px' } });
  const powerBtn = h('button', { class: 'btn toolbtn', title: 'Divine powers', onclick: () => togglePowers() }, img(icon('bolt', 3)));
  const manaBox = h('div', { class: 'panel mana', onclick: () => togglePowers() }, img(icon('mana')), h('div', { class: 'bar', style: { width: '90px' } }, manaFill), manaTxt);
  top.appendChild(manaBox);
  const giftBtn = h('button', { class: 'btn toolbtn', title: 'Gifts: your people\'s seven traits', onclick: async () => {
    if (world.gens) { void showPlanningNow(); return; }
    const r = await req({ type: 'report' }); void showGodChoice(r.reports, false); } }, '✨');
  const right = h('div', { class: 'hud-right' },
    world.simple ? giftBtn : null,
    powerBtn,
    tool('chart', 'People & charts', () => side.show('overview')),
    tool('dna', 'Genetics', () => side.show('genetics')),
    tool('scroll', 'History', () => side.show('history')),
    tool('bulb', 'Technology', () => side.show('tech')),
    tool('save', 'Save', () => saveNow(true)),
    h('button', { class: 'btn toolbtn dark', title: 'Game report: a summary of what you did and what happened, to copy and share', style: { fontSize: '11px' }, onclick: () => void openReport() }, 'Report'),
    h('button', { class: 'btn toolbtn dark', title: 'Menu', onclick: async () => { await saveNow(false); showMenu(); } }, '≡'));
  ui.appendChild(top); ui.appendChild(left); ui.appendChild(right);

  // side panel
  const body = h('div', { class: 'body' });
  const tabs = h('div', { class: 'tabs' });
  const panel = h('div', { class: 'side panel' }, tabs, body, h('button', { class: 'btn small dark close', onclick: () => side.close() }, '×'));
  const tabDefs: [string, string][] = [['overview', 'People'], ['genetics', 'Genes'], ['tech', 'Tech'], ['world', 'World'], ['history', 'History'], ['village', 'Village'], ['person', 'Person'], ['tree', 'Family']];
  let refreshTimer: any = null;
  const render = async () => {
    if (!frame) return;
    clear(tabs);
    for (const [k, l] of tabDefs) {
      if ((k === 'person' || k === 'tree') && personId < 0) continue;
      if (k === 'village' && villageId < 0) continue;
      tabs.appendChild(h('button', { class: 'btn small ' + (side.tab === k ? 'on' : 'dark'), onclick: () => side.show(k) }, l));
    }
    if (frame.civs.length > 1 && (side.tab === 'overview' || side.tab === 'genetics' || side.tab === 'tech')) {
      for (const c of frame.civs) tabs.appendChild(h('button', { class: 'btn small ' + (panelCiv === c.id ? 'alt' : 'dark'), onclick: () => { panelCiv = c.id; render(); } }, img(flagURL(c.flag, c.color, 18, 12))));
    }
    const sy = body.scrollTop;
    if (side.tab === 'overview') await renderOverview(body, req, frame, panelCiv);
    else if (side.tab === 'genetics') await renderGenetics(body, req, panelCiv, panelTrait, (t) => { panelTrait = t; render(); });
    else if (side.tab === 'history') await renderHistory(body, req, frame.civs, openPerson);
    else if (side.tab === 'tech') await renderTech(body, req, frame, panelCiv);
    else if (side.tab === 'world') await renderWorld(body, req);
    else if (side.tab === 'person') { const r = await req({ type: 'inspect', id: personId }); renderPerson(body, r.data, personCtx()); }
    else if (side.tab === 'tree') { const r = await req({ type: 'tree', id: personId }); renderTree(body, r.data, openPerson); }
    else if (side.tab === 'village') { const r = await req({ type: 'village', id: villageId }); renderVillage(body, r.data, { openPerson, centerOn: (t) => scene?.centerOnTile(t) }); }
    body.scrollTop = sy;
  };
  side.show = (t: string) => {
    side.tab = t;
    if (!side.open) { ui.appendChild(panel); side.open = true; document.body.classList.add('side-open'); }
    body.scrollTop = 0;
    render();
    clearInterval(refreshTimer);
    // live panels: while time moves (normal play or a checkpoint run) the open panel redraws itself
    const live = ['person', 'overview', 'village', 'genetics', 'tech'];
    refreshTimer = setInterval(() => { if (side.open && (speed > 0 || (runActive && !runPaused)) && live.includes(side.tab)) render(); }, side.tab === 'person' ? 1000 : side.tab === 'village' ? 1500 : 2500);
  };
  side.refresh = render;
  side.close = () => { panel.remove(); side.open = false; document.body.classList.remove('side-open'); clearInterval(refreshTimer); };

  let lastAlive = true;
  let lastZoomCheck = 0;
  hud.update = (f: any) => {
    const nowMs = performance.now();
    if (nowMs - lastZoomCheck > 250) { lastZoomCheck = nowMs; if (watchShouldBeOn() !== watchState.on) applySpeed(); }
    if (watchState.on && window.innerWidth <= 700) { const hb = document.querySelector('.hud-top')?.getBoundingClientRect(); if (hb) watchBar.style.top = (hb.bottom + 6) + 'px'; }
    if (watchState.on) watchCaption.textContent = f.caption || (followId >= 0 ? '' : 'Tap someone, then Follow, to hear what they are up to.');
    if (f.god) {
      manaFill.style.width = (f.god.unlimited ? 100 : Math.max(0, f.god.mana / f.god.max * 100)) + '%';
      manaFill.style.background = '#5b8de0';
      manaTxt.textContent = f.god.unlimited ? '∞' : String(Math.floor(f.god.mana));
      manaBox.title = `Mana refills from your people's faith: +${(f.god.regen ?? 0).toFixed(2)} a day (devotion ${Math.round(100 * (f.god.piety ?? 0))}%).`;
      if (powersOpen) refreshPowers(f);
    }
    const seasons: Record<string, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
    clockYr.textContent = 'YEAR ' + f.year;
    if (f.gen?.epochs) genTxt.textContent = f.gen.planning ? 'Checkpoint · plan' : `Running · ${Math.min(f.gen.years, f.gen.into)} of ${f.gen.years} yrs`;
    else if (f.gen) genTxt.textContent = f.gen.planning ? `Gen ${f.gen.round} · plan` : `Gen ${f.gen.round} · ${Math.min(f.gen.years, f.gen.into + 1)}/${f.gen.years} ⏩`;
    clockSea.textContent = `${seasons[f.season]} · day ${f.dayOfYear % 90 + 1}`;
    const act = f.tps / 2;
    if (speed > 0) maxSeen = Math.max(maxSeen, act);
    meas.textContent = speed === 0 ? 'paused' : watchState.on ? `watching` : `${act >= 10 ? Math.round(act) : act.toFixed(1)}× actual`;
    meas.style.color = speed > 0 && !watchState.on && act < speed * 0.75 ? '#ffb070' : '';
    if (chips.childElementCount !== f.civs.length) {
      clear(chips);
      for (const c of f.civs) chips.appendChild(h('div', { class: 'civchip panel', onclick: () => { panelCiv = c.id; scene?.centerOnTile(c.center); side.show('overview'); } },
        img(flagURL(c.flag, c.color), 'flag'), h('div', {}, h('b', {}, c.name, h('span', { 'data-k': 'war', style: { color: '#ff9a8a', marginLeft: '6px', fontSize: '12px' } }, '')), h('div', { class: 'row', style: { gap: '8px' } },
          h('span', { class: 'stat', 'data-k': 'pop' }, img(icon('pop')), ''), h('span', { class: 'delta', 'data-k': 'dpop' }, ''),
          h('span', { class: 'stat', 'data-k': 'food' }, img(icon('food')), ''),
          h('span', { class: 'stat', 'data-k': 'tech', title: 'Technologies known' }, img(icon('bulb')), ''), h('span', { class: 'mute era', 'data-k': 'era' }, '')))));
    }
    f.civs.forEach((c: any, i: number) => {
      const chip = chips.children[i] as HTMLElement; if (!chip) return;
      const popEl = chip.querySelector('[data-k=pop]') as HTMLElement;
      const was = +(popEl.dataset.v ?? c.pop);
      (popEl.lastChild as Text).textContent = String(c.pop);
      if (c.pop !== was) { popEl.classList.remove('flash-up', 'flash-down'); void popEl.offsetWidth; popEl.classList.add(c.pop > was ? 'flash-up' : 'flash-down'); }
      popEl.dataset.v = String(c.pop);
      const base = runBase[i] ?? c.pop, dd = c.pop - base, dEl = chip.querySelector('[data-k=dpop]') as HTMLElement;
      dEl.textContent = runActive && dd ? (dd > 0 ? '▲' : '▼') + Math.abs(dd) : '';
      dEl.className = 'delta ' + (dd > 0 ? 'good' : 'bad');
      const tEl = chip.querySelector('[data-k=tech]') as HTMLElement; if (tEl) (tEl.lastChild as Text).textContent = String(c.techs?.length ?? 0);
      const eEl = chip.querySelector('[data-k=era]') as HTMLElement; if (eEl) eEl.textContent = c.era ?? '';
      (chip.querySelector('[data-k=food]')!.lastChild as Text).textContent = fmt(c.food);
      chip.style.opacity = c.alive ? '1' : '0.5';
      const wb = chip.querySelector('[data-k=war]') as HTMLElement | null; if (wb) wb.textContent = c.atWar?.length ? 'AT WAR' : '';
    });
    const anyAlive = f.civs.some((c: any) => c.alive);
    if (lastAlive && !anyAlive) {
      setSpeed(0);
      modal(h('div', { class: 'modal panel col' }, h('h2', { class: 'title-font', style: { fontSize: '14px', color: 'var(--gold)' } }, 'EXTINCT'),
        h('p', {}, `Every civilization in this world has died out by year ${f.year}. The history and genetics charts are still here to explore.`),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { document.querySelector('.modal-back')?.remove(); side.show('history'); } }, 'Read the history'),
          h('button', { class: 'btn dark', onclick: () => { document.querySelector('.modal-back')?.remove(); showNewWorld(current?.setup); } }, 'Try again'))));
    }
    lastAlive = anyAlive;
  };
  void world; void maxSeen;
  clearInterval(autosave);
  autosave = setInterval(() => saveNow(false), 120000);
}
let autosave: any = null;
let homeIdx = -1;

// ---------------- generations mode: plan, then let a generation play out ----------------
let planOpen = false;
const planBar = h('div', { class: 'planbar panel' });
function drawPlanBar(reports: any[]) {
  clear(planBar);
  const mine = reports.filter(r => r.god === 'player' && r.alive);
  const pts = mine.reduce((a, r) => a + r.nudges, 0);
  const round = reports[0]?.round ?? 1;
  if (reports[0]?.epochs) {
    const years = reports[0].years;
    planBar.appendChild(h('div', { class: 'row wrap', style: { gap: '6px', alignItems: 'center' } },
      h('b', { class: 'grow' }, `Checkpoint · year ${reports[0].year + 1}`),
      h('button', { class: 'btn small dark', onclick: () => void showPlanningNow() }, `Gifts & decrees${pts ? ` (${pts})` : ''}`),
      h('button', { class: 'btn small dark', onclick: () => { if (!powersOpen) togglePowers(); } }, 'Powers'),
      h('button', { class: 'btn small dark', onclick: () => void openReport() }, 'Report'),
      h('button', { class: 'btn small', onclick: () => void beginGeneration(true) }, `Run ${years} year${years === 1 ? '' : 's'} ▶`)));
    if (!planBar.isConnected) ui.appendChild(planBar);
    return;
  }
  planBar.appendChild(h('div', { class: 'row wrap', style: { gap: '6px', alignItems: 'center' } },
    h('b', { class: 'grow' }, `🌱 Planning generation ${round}`),
    h('button', { class: 'btn small dark', onclick: () => void showPlanningNow() }, `✨ Gifts${pts ? ` (${pts})` : ''}`),
    h('button', { class: 'btn small dark', onclick: () => { if (!powersOpen) togglePowers(); } }, '⚡ Powers'),
    h('button', { class: 'btn small', onclick: () => void beginGeneration(false) }, '▶ Start'),
    h('button', { class: 'btn small alt', onclick: () => void beginGeneration(true) }, '⏩')));
  if (!planBar.isConnected) ui.appendChild(planBar);
}
async function showPlanningNow() { const r = await req({ type: 'genReport' }); if (r.reports) await showPlanning(r.reports); }
async function showPlanning(reports: any[]) {
  if (planOpen || !reports?.length) return;
  if (reports[0].planning) { hud.setSpeed(0); drawPlanBar(reports); }
  planOpen = true;
  let res: string;
  try {
    res = await openGenPanel(reports, {
      mana: frame?.god?.mana ?? 0, unlimited: !!frame?.god?.unlimited,
      nudge: async (civ, action, bucket, from) => { const r = await req({ type: 'genNudge', civ, action, bucket, from }); if (r.reports?.length) drawPlanBar(r.reports); return r; },
      setLength: async (years) => { const r = await req({ type: 'genLength', years }); if (r.reports?.length) drawPlanBar(r.reports); return r; },
      decree: async (civ, target, threshold) => req({ type: 'decree', civ, target, threshold }),
      decreeScores: async (civ, target) => req({ type: 'decreeScores', civ, target }),
      stance: async (civ, stance) => req({ type: 'stance', civ, stance }),
      report: () => void openReport(),
    });
  } finally { planOpen = false; }
  if (!reports[0].planning) return;
  void saveNow(false);
  if (res === 'start') await beginGeneration(false);
  else if (res === 'fast') await beginGeneration(true);
  else if (res === 'powers') { if (!powersOpen) togglePowers(); }
}
async function beginGeneration(fast: boolean) {
  if (targeting) cancelTargeting();
  if (powersOpen) togglePowers();
  await req({ type: 'genStart' });
  planBar.remove();
  if (fast) finishGeneration();
  else hud.setSpeed(Math.max(32, userSpeed));
}
// ---------------- a checkpoint stretch playing out: a strip with progress, pause and pace, plus headlines ----------------
let runPaused = false;
let runBase: number[] = [];
const RUN_RATES: [string, number][] = [['Slow', 0.25], ['Normal', 1], ['Fast', 0]];
function runStretch() {
  if (!frame?.gen || frame.gen.planning || skipping) return;
  hud.setSpeed(0); skipping = true; runActive = true; runPaused = false;
  runBase = frame.civs.map((c: any) => c.pop);
  const y0 = frame.gen.startYear ?? frame.year, y1 = y0 + frame.gen.years;
  const bar = h('div', { class: 'skip-fill' }), label = h('b', {}, `Year ${frame.year}`);
  let rate = prefs.get('runRate', 0);
  const pauseBtn = h('button', { class: 'btn small dark', onclick: () => { runPaused = !runPaused; worker?.postMessage({ type: 'skipPause', paused: runPaused }); draw(); } }, 'Pause');
  const rateBtns = RUN_RATES.map(([name, r]) => h('button', { class: 'btn small dark', onclick: () => { rate = r; prefs.set('runRate', r); worker?.postMessage({ type: 'skipRate', rate: r }); draw(); } }, name));
  const draw = () => {
    pauseBtn.textContent = runPaused ? 'Resume' : 'Pause'; pauseBtn.className = 'btn small ' + (runPaused ? 'on' : 'dark');
    rateBtns.forEach((b, i) => b.className = 'btn small ' + (RUN_RATES[i][1] === rate ? 'on' : 'dark'));
  };
  const strip = h('div', { class: 'runbar panel' },
    h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('span', { class: 'mute' }, `Years ${y0}–${y1}`), label, h('div', { class: 'grow' }), pauseBtn, ...rateBtns),
    h('div', { class: 'skip-bar' }, bar),
    h('div', { class: 'mute', style: { fontSize: '12px' } }, 'Look around while it runs: tap a village, zoom in and tap a person, open the panels. Gifts and powers wait for the checkpoint.'));
  const ticker = h('div', { class: 'ticker panel' });
  const headlines: any[] = [];
  const drawTicker = () => {
    clear(ticker);
    for (const n of headlines.slice(-3).reverse()) ticker.appendChild(h('div', { class: 'headline' + (n.tile >= 0 ? ' link' : ''), onclick: () => { if (n.tile >= 0) scene?.centerOnTile(n.tile); } },
      h('span', { class: 'y' }, 'Y' + n.year), ' ', n.text));
    ticker.style.display = headlines.length ? '' : 'none';
  };
  draw(); drawTicker();
  ui.appendChild(strip); ui.appendChild(ticker);
  const onMsg = (m: any) => {
    if (m.type === 'skipProgress') {
      bar.style.width = Math.round(100 * m.done / Math.max(1, m.total)) + '%'; label.textContent = `Year ${m.year}`;
      if (m.news?.length) { headlines.push(...m.news); if (headlines.length > 30) headlines.splice(0, headlines.length - 30); drawTicker(); }
    } else if (m.type === 'skipDone') {
      listeners.splice(listeners.indexOf(onMsg), 1); strip.remove(); ticker.remove();
      runActive = false; runPaused = false; setTimeout(() => { skipping = false; }, 300);
    }
  };
  listeners.push(onMsg);
  worker?.postMessage({ type: 'skipRate', rate });
  worker?.postMessage({ type: 'skip', years: 1000, stopOnBig: false });
}
function openVillage(id: number) { villageId = id; side.show('village'); }

function finishGeneration() {
  if (frame?.gen?.epochs) { runStretch(); return; }
  if (!frame?.gen || frame.gen.planning || skipping) return;
  hud.setSpeed(0); skipping = true;
  const bar = h('div', { class: 'skip-fill' }), label = h('div', { class: 'muted' }, 'Starting…');
  let finished = false;
  const ep = !!frame.gen.epochs, y0 = frame.gen.startYear ?? frame.year, y1 = y0 + frame.gen.years;
  const close = modal(h('div', { class: 'modal panel col skip-box' },
    h('h2', {}, ep ? `Simulating years ${y0}–${y1}…` : `Generation ${frame.gen.round} plays out…`), h('div', { class: 'skip-bar' }, bar), label,
    ep ? h('div', { class: 'mute', style: { fontSize: '12px' } }, 'Your people live, farm, build, fight and have children. You will see what changed at the next checkpoint.')
      : h('button', { class: 'btn dark', onclick: () => worker?.postMessage({ type: 'skipCancel' }) }, 'Stop and watch'),
  ), () => { if (!finished && !ep) worker?.postMessage({ type: 'skipCancel' }); });
  const onMsg = (m: any) => {
    if (m.type === 'skipProgress') { bar.style.width = Math.round(100 * m.done / Math.max(1, m.total)) + '%'; label.textContent = `Year ${m.year}`; }
    else if (m.type === 'skipDone') {
      finished = true; setTimeout(() => { skipping = false; }, 300); listeners.splice(listeners.indexOf(onMsg), 1); close();
      if (m.cancelled) hud.setSpeed(Math.max(32, userSpeed));
    }
  };
  listeners.push(onMsg);
  worker?.postMessage({ type: 'skip', years: 1000, stopOnBig: false });
}

// ---------------- game report: copy a summary of the whole game to paste into a chat ----------------
async function openReport() {
  const r = await req({ type: 'gameReport', version: VERSION });
  const text: string = r.text ?? '';
  const ta = h('textarea', { class: 'report-text', readOnly: true, value: text }) as HTMLTextAreaElement;
  const status = h('span', { class: 'mute', style: { fontSize: '12px', alignSelf: 'center' } });
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); status.textContent = 'Copied. Paste it into the chat.'; }
    catch { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); try { document.execCommand('copy'); status.textContent = 'Copied. Paste it into the chat.'; } catch { status.textContent = 'Select the text and copy it.'; } }
  };
  const download = () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `geogod-report-year${frame?.year ?? 0}.txt` });
    document.body.appendChild(a); a.click(); a.remove();
  };
  modal(h('div', { class: 'modal panel col', style: { width: 'min(720px, 94vw)' } },
    h('h2', {}, 'Game report'),
    h('p', { class: 'mute', style: { margin: 0, fontSize: '13px' } }, 'Everything you did at each checkpoint and what happened next. Copy it and paste it into the chat to work on balancing the game.'),
    ta,
    h('div', { class: 'row wrap', style: { gap: '8px' } }, h('button', { class: 'btn', onclick: copy }, 'Copy report'), h('button', { class: 'btn dark', onclick: download }, 'Download .txt'), status)));
}

// ---------------- simple mode: the god's yearly choice ----------------
let choiceOpen = false;
/** yearEnd: time was stopped by the year ending; resume at the player's speed afterwards. */
async function showGodChoice(reports: any[], yearEnd: boolean, resume = yearEnd) {
  if (choiceOpen) return;
  if (!reports.length) { if (yearEnd) worker?.postMessage({ type: 'blessDone' }); return; }
  choiceOpen = true;
  const resumeSpeed = userSpeed;
  try {
    await openGodChoice(reports, {
      yearEnd,
      bless: async (civ, bucket, action) => (await req({ type: 'bless', civ, bucket, action })).reports,
      setEvery: yearEnd ? (n) => worker?.postMessage({ type: 'blessEvery', years: n }) : undefined,
    });
  } finally {
    choiceOpen = false;
    if (yearEnd) { worker?.postMessage({ type: 'blessDone' }); if (resume) { applySpeed(); void resumeSpeed; } }
    void saveNow(false);
  }
}
// ---------------- watch mode: the closer you look, the slower time goes ----------------
const WATCH_ZOOM = 3;
const WATCH_SPEEDS = [1, 2, 4, 8];   // game hours per real second
const watchState = { on: false, tickMs: 6000 };
let watchHours = prefs.get('watchHours', 1);
let watchAuto = prefs.get('watchAuto', true);
let userSpeed = 1;
const watchBar = h('div', { class: 'watchbar panel' });
let watchSuppressed = false; // a main speed button was pressed while watching: stay fast until the player zooms back out
function watchShouldBeOn() {
  if (epochMode) return false;
  if (!scene || !watchAuto || userSpeed === 0) return false;
  const close = scene.cameras.main.zoom >= WATCH_ZOOM - 0.01 || followId >= 0;
  if (!close) watchSuppressed = false;
  return close && !watchSuppressed;
}
function applySpeed() {
  if (!worker) return;
  const on = watchShouldBeOn();
  const changed = on !== watchState.on;
  watchState.on = on;
  // 1 tick = 6 game hours; worker speed 1 = 2 ticks per second
  const speed = on ? watchHours / 6 / 2 : userSpeed;
  watchState.tickMs = 6000 / watchHours;
  worker.postMessage({ type: 'speed', speed });
  if (changed) drawWatchBar();
}
function drawWatchBar() {
  clear(watchBar);
  if (!watchState.on) { watchBar.remove(); return; }
  watchBar.appendChild(h('div', { class: 'row', style: { gap: '6px' } },
    img(icon('eye')), h('b', {}, 'Watching'), h('span', { class: 'mute', style: { fontSize: '13px' } }, 'time slows when you look closely'),
    h('span', { class: 'grow' }),
    ...WATCH_SPEEDS.map(hrs => h('button', { class: 'btn small ' + (hrs === watchHours ? 'on' : 'dark'), onclick: () => { watchHours = hrs; prefs.set('watchHours', hrs); applySpeed(); drawWatchBar(); } }, `${hrs} hr/s`)),
    h('button', { class: 'btn small dark watch-off', title: 'Keep normal speed even when zoomed in', onclick: () => { watchAuto = false; prefs.set('watchAuto', false); applySpeed(); toast('Watch mode off. Turn it back on with the eye button.'); } }, 'Normal speed')));
  watchBar.appendChild(watchCaption);
  ui.appendChild(watchBar);
}
const watchCaption = h('div', { class: 'caption' });
(window as any).__centerOn = (t: number) => scene?.centerOnTile(t);
document.addEventListener('visibilitychange', () => { if (document.hidden && worker) saveNow(false); });

// ---------------- divine powers ----------------
let powersOpen = false;
let powerCat = 'creation';
let targeting: { key: string; target: string } | null = null;
const powerDrawer = h('div', { class: 'powers panel' });
const targetBar = h('div', { class: 'targetbar panel' });
function togglePowers() { powersOpen = !powersOpen; if (powersOpen) { ui.appendChild(powerDrawer); refreshPowers(frame, true); } else powerDrawer.remove(); }
function refreshPowers(f: any, rebuild = false) {
  if (!f?.god) return;
  if (rebuild || !powerDrawer.childElementCount) {
    clear(powerDrawer);
    const cats = ['creation', 'blessing', 'civilization', 'destruction', 'genetic'];
    const names: Record<string, string> = { creation: 'Create', blessing: 'Bless', civilization: 'Guide', destruction: 'Destroy', genetic: 'Genes' };
    powerDrawer.appendChild(h('div', { class: 'row', style: { gap: '4px' } },
      ...cats.map(c => h('button', { class: 'btn small ' + (c === powerCat ? 'on' : 'dark'), style: { borderColor: POWER_COLORS[c] }, onclick: () => { powerCat = c; refreshPowers(frame, true); } }, names[c])),
      h('span', { class: 'grow' }),
      f.civs.length > 1 ? h('span', { class: 'mute', style: { fontSize: '13px' } }, 'People: ', img(flagURL(f.civs[panelCiv].flag, f.civs[panelCiv].color, 18, 12))) : null,
      h('button', { class: 'btn small dark', onclick: () => togglePowers() }, '×')));
    if (!f.god.unlimited) powerDrawer.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } },
      `Mana comes from your people's faith: +${(f.god.regen ?? 0).toFixed(2)} a day at ${Math.round(100 * (f.god.piety ?? 0))}% devotion. Devout peoples give more mana, but they research more slowly and quarrel more with neighbours.`));
    const grid = h('div', { class: 'pgrid' });
    for (const p of POWERS.filter(x => x.cat === powerCat)) {
      grid.appendChild(h('button', { class: 'pbtn', 'data-k': p.key, title: p.desc, onclick: () => choosePower(p.key) },
        img(powerIcon(p.cat, p.key)), h('b', {}, p.name), h('span', { class: 'cost' }, `${p.mana} mana`), h('small', {}, p.desc)));
    }
    powerDrawer.appendChild(grid);
  }
  for (const btn of Array.from(powerDrawer.querySelectorAll('.pbtn')) as HTMLElement[]) {
    const st = f.god.powers[btn.dataset.k!];
    btn.classList.toggle('off', !st.ok);
    (btn.querySelector('.cost') as HTMLElement).textContent = st.ok ? `${st.cost ?? POWERS.find(p => p.key === btn.dataset.k)!.mana} mana` : st.why === 'Recharging' ? `ready in ${st.days} days` : st.why === 'Not enough mana' && st.cost ? `needs ${st.cost} mana` : st.why;
  }
}
async function choosePower(key: string) {
  const p = POWERS.find(x => x.key === key)!;
  const st = frame?.god?.powers[key];
  if (!st?.ok) { toast(st?.why === 'Recharging' ? `${p.name} is recharging (${st.days} days)` : st?.why ?? 'Unavailable'); return; }
  if (p.target === 'civ') {
    if (p.confirm && !(await confirmBox(p.name + '?', p.desc, 'Do it'))) return;
    const r = await req({ type: 'power', cmd: { key, civ: panelCiv } });
    toast(r.ok ? r.message : r.message);
    return;
  }
  targeting = { key, target: p.target };
  powersOpen = false; powerDrawer.remove();
  scene?.setTargeting(p.target === 'tile' ? { radius: Math.max(0, p.radius), color: parseInt(POWER_COLORS[p.cat].slice(1), 16) } : null);
  clear(targetBar);
  targetBar.appendChild(h('div', { class: 'row' }, img(powerIcon(p.cat, p.key, 2)), h('b', { class: 'grow' }, p.target === 'person' ? `Tap a person to use ${p.name}` : `Tap the map to use ${p.name}`),
    h('button', { class: 'btn small dark', onclick: cancelTargeting }, 'Cancel')));
  ui.appendChild(targetBar);
}
function cancelTargeting() { targeting = null; targetBar.remove(); scene?.setTargeting(null); }
async function useTargetedPower(x: number, y: number) {
  if (!targeting || !scene) return;
  const p = POWERS.find(q => q.key === targeting!.key)!;
  const tile = Math.floor(y) * scene.W + Math.floor(x);
  let person: number | undefined;
  if (p.target === 'person') {
    const seen = epochMode ? scene.personAt(x, y, 1.5) : -1;
    const r = seen >= 0 ? { id: seen } : await req({ type: 'pick', x, y, r: 2 });
    if (r.id < 0) { toast('No one there — tap closer to a person'); return; }
    person = r.id;
  }
  if (p.confirm && !(await confirmBox(p.name + '?', p.desc + ' This cannot be undone.', 'Do it'))) return;
  const r = await req({ type: 'power', cmd: { key: p.key, tile, civ: panelCiv, person } });
  toast(r.message);
  if (r.ok) { cancelTargeting(); if (person != null) openPerson(person); }
}

function personCtx() {
  return {
    inspect: openPerson,
    follow: (id: number) => { followId = followId === id ? -1 : id; worker?.postMessage({ type: 'follow', id: followId }); if (followId >= 0 && scene && scene.cameras.main.zoom < WATCH_ZOOM) scene.targetZoom = WATCH_ZOOM + 0.5; applySpeed(); side.refresh(); },
    tree: (id: number) => { personId = id; side.show('tree'); },
    fav: (id: number) => { if (favs.has(id)) favs.delete(id); else favs.add(id); prefs.set('favs', [...favs]); side.refresh(); },
    isFav: (id: number) => favs.has(id),
    following: followId,
  };
}
function openPerson(id: number) { personId = id; side.show('person'); }

let recovering = false;
async function recoverDisplay() {
  if (recovering || !current || !worker) return;
  recovering = true;
  try {
    const sp = userSpeed;
    const cam = scene?.cameras.main; const at = cam ? { x: cam.midPoint.x, y: cam.midPoint.y, z: cam.zoom } : null;
    await saveNow(false);
    await loadSave(current.saveId);
    if (at && scene) { scene.cameras.main.setZoom(at.z); scene.targetZoom = at.z; scene.cameras.main.centerOn(at.x, at.y); }
    if (sp > 0) hud.setSpeed(sp);
    toast('Your device reset the display, so the world was saved and reloaded.', 4000);
  } finally { recovering = false; }
}

async function saveNow(show: boolean) {
  if (!worker || !current) return;
  const r = await req({ type: 'save' });
  const civs = r.meta.civs.map((c: any) => c.name).join(' vs ');
  await saves.put({ id: current.saveId, name: `${civs} · ${r.meta.seed}`, updated: Date.now(), meta: r.meta, setup: current.setup, json: r.json });
  if (show) toast('World saved');
}

window.addEventListener('error', (e) => console.error(e.error));
showMenu();
void applyPreset; void autosave;
