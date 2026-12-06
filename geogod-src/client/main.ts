import { h, clear, img, toast, modal, confirmBox, fmt } from './dom';
import { icon, flagURL, CIV_COLORS } from './art';
import { createGame, WorldScene, Bridge } from './game';
import { openDesigner, applyPreset } from './designer';
import { renderPerson, renderTree, renderOverview, renderGenetics, renderHistory } from './panels';
import { saves, newId, prefs } from './store';
import { generateWorld } from '../shared/world/world';
import { TERRAIN } from '../shared/world/terrain';
import { defaultFounderSpec } from '../shared/genetics/genetics';
import type { CivSetup } from '../shared/sim/types';

const ui = document.getElementById('ui')!;
const gameEl = document.getElementById('game')!;
const VERSION = '0.1.0';

// ---------------- worker bridge ----------------
let worker: Worker | null = null;
let reqId = 1;
const pending = new Map<number, (m: any) => void>();
let scene: WorldScene | null = null;
let frame: any = null;
let followId = -1;
let current: { saveId: string; setup: any } | null = null;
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
  return { name: names[i] ?? 'People ' + (i + 1), color: CIV_COLORS[i], flag: i % 8, spec: defaultFounderSpec(), founders: 20 };
}

function showNewWorld(prev?: { seed: string; size: number; civs: CivSetup[] }) {
  clear(ui);
  const st = prev ?? { seed: randomSeed(), size: window.innerWidth < 700 ? 96 : 128, civs: [defaultCiv(0)] };
  const seed = h('input', { type: 'text', value: st.seed, oninput: () => { st.seed = seed.value.trim() || 'seed'; preview(); } });
  const size = h('select', { onchange: () => { st.size = +size.value; preview(); } }, ...SIZES.map(([v, l]) => h('option', { value: v, selected: v === st.size }, `${v}×${v} · ${l}`)));
  const prevImg = h('img', { class: 'px', style: { width: '100%', maxWidth: '320px', aspectRatio: '1', border: '3px solid #0b0e1c', display: 'block', margin: '0 auto', imageRendering: 'pixelated' } });
  let pt: any;
  const preview = () => { clearTimeout(pt); pt = setTimeout(() => {
    const w = generateWorld(st.seed, Math.min(st.size, 128));
    const c = document.createElement('canvas'); c.width = w.w; c.height = w.h; const g = c.getContext('2d')!; const im = g.createImageData(w.w, w.h);
    const pal: Record<string, number[]> = { ocean: [47, 102, 168], lake: [63, 134, 198], river: [74, 144, 207], beach: [227, 210, 154], grassland: [88, 168, 70], temperate_forest: [52, 120, 54], tropical_forest: [40, 110, 50], desert: [226, 194, 124], savanna: [201, 182, 90], tundra: [190, 205, 200], mountain: [139, 134, 128], swamp: [85, 122, 67], volcanic: [90, 61, 58] };
    for (let i = 0; i < w.w * w.h; i++) { const col = pal[TERRAIN[w.terrain[i]].key]; im.data.set([col[0], col[1], col[2], 255], i * 4); }
    g.putImageData(im, 0, 0); prevImg.src = c.toDataURL();
  }, 150); };
  const civBox = h('div', { class: 'list' });
  const drawCivs = () => {
    clear(civBox);
    st.civs.forEach((c, i) => civBox.appendChild(h('div', { class: 'panel save-item' }, img(flagURL(c.flag, c.color), 'flag'),
      h('div', { class: 'meta' }, h('b', {}, c.name), h('span', { class: 'mute' }, `${c.founders} founders`)),
      h('button', { class: 'btn small', onclick: async () => { const r = await openDesigner(ui, c, { budget: false, title: 'Design ' + c.name, usedColors: st.civs.map(x => x.color) }); if (r) st.civs[i] = r; showNewWorld(st); } }, 'Design genes'),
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
    h('div', { class: 'panel card col' }, h('b', {}, 'Civilizations'), h('p', { class: 'mute', style: { margin: 0 } }, 'Each one starts in a different spot. Tap "Design genes" to shape its founders.'), civBox),
    h('button', { class: 'btn', style: { fontSize: '20px', padding: '14px' }, onclick: () => startNew(st) }, 'Create world'))));
  preview();
}

// ---------------- game ----------------
async function startNew(st: { seed: string; size: number; civs: CivSetup[] }) {
  current = { saveId: newId(), setup: JSON.parse(JSON.stringify(st)) };
  await enterGame({ type: 'new', seed: st.seed, size: st.size, civs: st.civs });
}
async function loadSave(id: string) {
  const s = await saves.get(id);
  if (!s) { toast('That save is missing.'); return; }
  current = { saveId: id, setup: s.setup };
  await enterGame({ type: 'load', json: s.json });
}

function stopGame() {
  if ((window as any).__game) { (window as any).__game.destroy(true); (window as any).__game = null; }
  scene = null; frame = null; followId = -1; side.open = false; document.body.classList.remove('side-open');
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
  await once('ready').catch(() => {});
  const overlays = { territory: prefs.get('territory', true), field: null as string | null };
  const bridge: Bridge = {
    worker: worker!, overlays,
    onPick: async (x, y) => {
      const r = await req({ type: 'pick', x, y, r: Math.max(0.9, 1.6 / (scene?.cameras.main.zoom ?? 2) * 2) });
      if (r.id >= 0) openPerson(r.id); else if (side.open && side.tab === 'person') side.close();
    },
    onFrame: () => {}, getFollow: () => followId,
  };
  (bridge as any).stopFollow = () => { if (followId >= 0) { followId = -1; if (side.open && side.tab === 'person') side.refresh(); } };
  listeners.push((m) => {
    if (m.type === 'frame') { frame = m; scene?.onFrame(m); hud.update(m); }
    else if (m.type === 'tiles') scene?.applyTiles(m);
    else if (m.type === 'field') scene?.showField(m.field, m.data);
    else if (m.type === 'error') { console.error(m.stack); toast('Simulation error: ' + m.message, 6000); }
  });
  clear(ui);
  scene = await createGame(gameEl, bridge, world);
  worker!.postMessage({ type: 'speed', speed: 0 });
  // re-request tiles now that the scene exists
  worker!.postMessage({ type: 'stepDay' });
  buildHud(world, bridge);
  const firstFrame = await new Promise<any>(res => { const f = (m: any) => { if (m.type === 'frame') { listeners.splice(listeners.indexOf(f), 1); res(m); } }; listeners.push(f); });
  scene.centerOnTile(firstFrame.civs[0].center);
  if (startMsg.type === 'new') { worker!.postMessage({ type: 'speed', speed: 1 }); hud.setSpeed(1); }
}

// ---------------- HUD ----------------
const hud = { update: (_f: any) => {}, setSpeed: (_s: number) => {} };
const side = { open: false, tab: 'overview', close: () => {}, refresh: () => {}, show: (_t: string) => {} };
let personId = -1, panelCiv = 0, panelTrait = 0;
const favs = new Set<number>(prefs.get<number[]>('favs', []));

function buildHud(world: any, bridge: Bridge) {
  const speeds = [0, 1, 2, 4, 8, 16, 32];
  let speed = 0;
  let maxSeen = 0;
  const clockYr = h('div', { class: 'yr' }), clockSea = h('div', { class: 'sea' });
  const chips = h('div', { class: 'row', style: { gap: '6px' } });
  const meas = h('span', { class: 'meas' });
  const spBtns = speeds.map(s => h('button', { class: 'btn small dark', onclick: () => setSpeed(s) }, s === 0 ? 'II' : s + '×'));
  const setSpeed = (s: number) => {
    speed = s; worker?.postMessage({ type: 'speed', speed: s });
    spBtns.forEach((b, i) => b.className = 'btn small ' + (speeds[i] === s ? 'on' : 'dark'));
  };
  hud.setSpeed = setSpeed;
  const top = h('div', { class: 'hud-top' },
    chips,
    h('div', { class: 'clock panel' }, clockYr, clockSea),
    h('div', { class: 'speed panel' }, ...spBtns, h('button', { class: 'btn small dark', title: 'Advance one day', onclick: () => { setSpeed(0); worker?.postMessage({ type: 'stepDay' }); } }, '+1d'), meas));
  const fieldModes: (string | null)[] = [null, 'fertility', 'food', 'temperature'];
  const fieldNames = ['Map overlay: off', 'Overlay: soil fertility', 'Overlay: wild food', 'Overlay: temperature'];
  let fi = 0;
  const fieldBtn = h('button', { class: 'btn small dark', onclick: () => { fi = (fi + 1) % fieldModes.length; fieldBtn.textContent = fieldNames[fi]; const f = fieldModes[fi]; if (f) worker?.postMessage({ type: 'field', field: f }); else scene?.showField(null); } }, fieldNames[0]);
  const terrBtn = h('button', { class: 'btn small ' + (bridge.overlays.territory ? 'on' : 'dark'), onclick: () => { bridge.overlays.territory = !bridge.overlays.territory; prefs.set('territory', bridge.overlays.territory); terrBtn.className = 'btn small ' + (bridge.overlays.territory ? 'on' : 'dark'); scene?.drawBorders(); } }, 'Borders');
  const left = h('div', { class: 'hud-left' },
    h('div', { class: 'row', style: { gap: '6px' } },
      h('button', { class: 'btn toolbtn dark', title: 'Zoom in', onclick: () => scene?.zoomBy(1.4) }, '+'),
      h('button', { class: 'btn toolbtn dark', title: 'Zoom out', onclick: () => scene?.zoomBy(1 / 1.4) }, '−'),
      h('button', { class: 'btn toolbtn dark', title: 'Go home', onclick: () => { if (frame) scene?.centerOnTile(frame.civs[panelCiv]?.center ?? frame.civs[0].center); } }, img(icon('house', 3)))),
    h('div', { class: 'row', style: { gap: '6px' } }, terrBtn, fieldBtn));
  const tool = (ic: string, title: string, f: () => void) => h('button', { class: 'btn toolbtn', title, onclick: f }, img(icon(ic, 3)));
  const right = h('div', { class: 'hud-right' },
    tool('chart', 'People & charts', () => side.show('overview')),
    tool('dna', 'Genetics', () => side.show('genetics')),
    tool('scroll', 'History', () => side.show('history')),
    tool('save', 'Save', () => saveNow(true)),
    h('button', { class: 'btn toolbtn dark', title: 'Menu', onclick: async () => { await saveNow(false); showMenu(); } }, '≡'));
  ui.appendChild(top); ui.appendChild(left); ui.appendChild(right);

  // side panel
  const body = h('div', { class: 'body' });
  const tabs = h('div', { class: 'tabs' });
  const panel = h('div', { class: 'side panel' }, tabs, body, h('button', { class: 'btn small dark close', onclick: () => side.close() }, '×'));
  const tabDefs: [string, string][] = [['overview', 'People'], ['genetics', 'Genes'], ['history', 'History'], ['person', 'Person'], ['tree', 'Family']];
  let refreshTimer: any = null;
  const render = async () => {
    if (!frame) return;
    clear(tabs);
    for (const [k, l] of tabDefs) {
      if ((k === 'person' || k === 'tree') && personId < 0) continue;
      tabs.appendChild(h('button', { class: 'btn small ' + (side.tab === k ? 'on' : 'dark'), onclick: () => side.show(k) }, l));
    }
    if (frame.civs.length > 1 && (side.tab === 'overview' || side.tab === 'genetics')) {
      for (const c of frame.civs) tabs.appendChild(h('button', { class: 'btn small ' + (panelCiv === c.id ? 'alt' : 'dark'), onclick: () => { panelCiv = c.id; render(); } }, img(flagURL(c.flag, c.color, 18, 12))));
    }
    const sy = body.scrollTop;
    if (side.tab === 'overview') await renderOverview(body, req, frame, panelCiv);
    else if (side.tab === 'genetics') await renderGenetics(body, req, panelCiv, panelTrait, (t) => { panelTrait = t; render(); });
    else if (side.tab === 'history') await renderHistory(body, req, frame.civs, openPerson);
    else if (side.tab === 'person') { const r = await req({ type: 'inspect', id: personId }); renderPerson(body, r.data, personCtx()); }
    else if (side.tab === 'tree') { const r = await req({ type: 'tree', id: personId }); renderTree(body, r.data, openPerson); }
    body.scrollTop = sy;
  };
  side.show = (t: string) => {
    side.tab = t;
    if (!side.open) { ui.appendChild(panel); side.open = true; document.body.classList.add('side-open'); }
    body.scrollTop = 0;
    render();
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => { if (side.open && speed > 0 && (side.tab === 'person' || side.tab === 'overview')) render(); }, side.tab === 'person' ? 1000 : 3000);
  };
  side.refresh = render;
  side.close = () => { panel.remove(); side.open = false; document.body.classList.remove('side-open'); clearInterval(refreshTimer); };

  let lastAlive = true;
  hud.update = (f: any) => {
    const seasons: Record<string, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
    clockYr.textContent = 'YEAR ' + f.year;
    clockSea.textContent = `${seasons[f.season]} · day ${f.dayOfYear % 90 + 1}`;
    const act = f.tps / 2;
    if (speed > 0) maxSeen = Math.max(maxSeen, act);
    meas.textContent = speed === 0 ? 'paused' : `${act >= 10 ? Math.round(act) : act.toFixed(1)}× actual`;
    meas.style.color = speed > 0 && act < speed * 0.75 ? '#ffb070' : '';
    if (chips.childElementCount !== f.civs.length) {
      clear(chips);
      for (const c of f.civs) chips.appendChild(h('div', { class: 'civchip panel', onclick: () => { panelCiv = c.id; scene?.centerOnTile(c.center); side.show('overview'); } },
        img(flagURL(c.flag, c.color), 'flag'), h('div', {}, h('b', {}, c.name), h('div', { class: 'row', style: { gap: '8px' } },
          h('span', { class: 'stat', 'data-k': 'pop' }, img(icon('pop')), ''), h('span', { class: 'stat', 'data-k': 'food' }, img(icon('food')), '')))));
    }
    f.civs.forEach((c: any, i: number) => {
      const chip = chips.children[i] as HTMLElement; if (!chip) return;
      (chip.querySelector('[data-k=pop]')!.lastChild as Text).textContent = String(c.pop);
      (chip.querySelector('[data-k=food]')!.lastChild as Text).textContent = fmt(c.food);
      chip.style.opacity = c.alive ? '1' : '0.5';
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
document.addEventListener('visibilitychange', () => { if (document.hidden && worker) saveNow(false); });

function personCtx() {
  return {
    inspect: openPerson,
    follow: (id: number) => { followId = followId === id ? -1 : id; side.refresh(); },
    tree: (id: number) => { personId = id; side.show('tree'); },
    fav: (id: number) => { if (favs.has(id)) favs.delete(id); else favs.add(id); prefs.set('favs', [...favs]); side.refresh(); },
    isFav: (id: number) => favs.has(id),
    following: followId,
  };
}
function openPerson(id: number) { personId = id; side.show('person'); }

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
