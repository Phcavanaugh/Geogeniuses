// God of Geo — screens, map animation and saving.
import * as S from './sim.js';
import { drawCreature, portrait, makeWorld, drawWorld, drawCamp, drawBeast, isWater } from './draw.js';
import { loadArt } from './art.js';

const META_KEY = 'godofgeo:meta:v1', RUN_KEY = 'godofgeo:run:v1';
/** Older saves had a single rival people. */
function migrate(x) {
  if (x && x.rival && !x.rivals) { x.rivals = [{ id: 0, name: x.rival.name, hue: x.rival.hue, food: x.rival.food ?? 1, peace: !!x.peace, people: x.rival.people.map(p => ({ ...p, tribe: 0 })), gone: 0 }]; delete x.rival; }
  return x;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
let meta = Object.assign({ cata: ['ice', 'seas'], cards: [], best: {}, wins: 0, runs: 0 }, store.get(META_KEY, {}));
const saveMeta = () => store.set(META_KEY, meta);
let st = null, world = null;

// ---------- tiny DOM helper ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const app = document.getElementById('app');
const pct = x => Math.round(x * 100) + '%';
/** Cards that have a painting (the rest show their emoji until their art arrives). */
const CARD_ART = new Set(['breed', 'hand', 'exodus', 'fire', 'hunt', 'winter', 'manna', 'storm', 'plague', 'prophet',
  'cave', 'comet', 'raidCard', 'wedding', 'grove', 'fishCard', 'strangers', 'twins', 'volcano', 'elders']);
const cardPic = (key, cls = 'card-pic') => CARD_ART.has(key) ? h('img', { class: cls, src: `art/card_${key}.webp`, alt: '' }) : null;
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const cata = () => S.CATASTROPHES[st.cata];

// ================= title =================
function showTitle() {
  stopLoop();
  const saved = migrate(store.get(RUN_KEY, null));
  app.className = 'screen-title';
  app.replaceChildren(
    h('div', { class: 'title-wrap' },
      h('h1', { class: 'logo' }, 'God of Geo'),
      h('p', { class: 'tag' }, 'Guide a people through 8 generations. Shape how they evolve. Survive what is coming.'),
      saved && !saved.over ? h('button', { class: 'btn big', onclick: () => { st = saved; world = makeWorld(st.seed); enterRun(); } },
        `Continue — ${S.CATASTROPHES[saved.cata].emoji} generation ${saved.gen}`) : null,
      h('h3', {}, 'Choose what is coming'),
      h('div', { class: 'cata-list' }, ...S.CATA_ORDER.map((k, i) => {
        const c = S.CATASTROPHES[k], open = meta.cata.includes(k), b = meta.best[k];
        return h('button', { class: 'cata' + (open ? '' : ' locked'), disabled: !open, onclick: () => startRun(k), style: { backgroundImage: `linear-gradient(90deg, rgba(20,18,31,.92) 30%, rgba(20,18,31,.35)), url(art/cata_${k}.webp)` } },
          h('span', { class: 'cata-emoji' }, open ? c.emoji : '🔒'),
          h('span', { class: 'cata-text' }, h('b', {}, c.name), h('small', {}, open ? c.hint : S.CATA_ORDER.filter(x => !meta.cata.includes(x)).indexOf(k) === 0 ? 'Win a run to unlock' : 'Win another run to unlock')),
          b ? h('span', { class: 'cata-best' }, h('span', { class: 'stars' }, stars(b.stars)), h('small', {}, b.pts + ' pts')) : null);
      })),
      h('details', { class: 'how' }, h('summary', {}, 'How to play'),
        h('ol', {},
          h('li', {}, 'Each generation, pick 1 of the cards you are dealt. Every card has an upside and a cost.'),
          h('li', {}, 'Watch the generation live: who dies, who is born. Children are born a little better suited to whatever killed their parents.'),
          h('li', {}, 'Choose the heir. The ruling family has the most children, so your heir\'s gifts spread.'),
          h('li', {}, 'Survive generation 8 to win. ★ survive · ★★ 20+ people · ★★★ become two new species along the way.'),
          h('li', {}, 'Wins unlock new catastrophes and new cards.'))),
      h('p', { class: 'mute small' }, `${meta.runs} runs · ${meta.wins} wins · ${meta.cards.length} of ${S.UNLOCK_ORDER.length} bonus cards unlocked`),
      h('a', { class: 'mute small', href: '../' }, '← GeoGeniuses')));
}

function startRun(k) {
  st = S.newRun({ seed: String(Date.now() % 1e9), cata: k, deck: [...S.BASE_DECK, ...meta.cards] });
  world = makeWorld(st.seed);
  meta.runs++; saveMeta(); save();
  showIntro();
}
const save = () => store.set(RUN_KEY, st);

function showIntro() {
  stopLoop();
  const c = cata(), r = S.ruler(st);
  app.className = 'screen-intro';
  app.replaceChildren(h('div', { class: 'intro' },
    h('div', { class: 'hero', style: { backgroundImage: `url(art/cata_${st.cata}.webp)` } }, h('h2', {}, `${c.emoji} ${c.name}`)), h('p', {}, c.blurb),
    h('p', { class: 'hint' }, '💡 ', c.hint),
    h('div', { class: 'meter-wrap' }, threatMeter(0)),
    h('div', { class: 'founder' }, portrait(r.genes, r.hue, { w: 110, h: 96, crown: true }),
      h('div', {}, h('b', {}, `${r.name} ${S.epithet(r.genes)}`), h('div', { class: 'mute' }, `leads ${st.people.length} founders. ${st.rivals.length} other peoples share the land: ${st.rivals.map(t => t.name).join(', ')}.`))),
    h('button', { class: 'btn big', onclick: enterRun }, 'Begin')));
}

// ================= the run screen =================
let ui = {}; // persistent run-screen elements
function enterRun() {
  app.className = 'screen-run';
  ui.top = h('div', { class: 'topbar' });
  ui.canvas = h('canvas', { class: 'map' });
  ui.mapWrap = h('div', { class: 'map-wrap' }, ui.canvas, ui.banner = h('div', { class: 'banner', hidden: true }));
  ui.panel = h('div', { class: 'panel' });
  app.replaceChildren(ui.top, ui.mapWrap, ui.panel);
  scene.reset();
  startLoop();
  route();
}
function route() {
  drawTop();
  if (st.phase === 'draft') showDraft();
  else if (st.phase === 'heir') showReport(st.lastPlay);
  else if (st.phase === 'end') showEnd();
}
function threatMeter(cur) {
  return h('div', { class: 'meter' }, ...Array.from({ length: S.MAX_GEN }, (_, i) => {
    const t = S.threat(st.cata, i + 1);
    return h('i', { class: (i + 1 === cur ? 'cur' : '') + (i + 1 < cur ? ' past' : ''), style: { background: `hsl(${(1 - t) * 110},70%,${45 + (1 - t) * 10}%)`, height: (6 + t * 14) + 'px' }, title: `Generation ${i + 1}` });
  }));
}
function drawTop() {
  const c = cata();
  ui.top.replaceChildren(
    h('button', { class: 'icon-btn', title: 'Menu', onclick: () => { if (confirm('Leave this run? It is saved and you can continue later.')) showTitle(); } }, '☰'),
    h('div', { class: 'top-mid' }, h('div', { class: 'top-title' }, `${c.emoji} Generation ${Math.min(st.gen, S.MAX_GEN)} of ${S.MAX_GEN}`), threatMeter(st.gen)),
    h('div', { class: 'top-pop' }, h('div', { class: 'you' }, '👥 ', String(st.people.length)), h('div', { class: 'them' }, `${st.rivals.filter(t => t.people.length).length} rivals · ${S.rivalCount(st)}`)),
    h('button', { class: 'icon-btn', title: 'What traits do', onclick: showGuide }, '📖'),
    h('button', { class: 'icon-btn', title: 'Your dynasty', onclick: showDynasty }, '👑'));
}

// ---------- draft ----------
let picked = -1;
function showDraft() {
  picked = -1;
  scene.setEnv(S.envFor(st));
  const e = S.envFor(st);
  const chips = [];
  if (e.cold > 0.15) chips.push(['❄️', 'Cold', e.cold]);
  if (e.heat > 0.15) chips.push(['☀️', 'Heat', e.heat]);
  if (e.flood > 0.15) chips.push(['🌊', 'Floods', e.flood]);
  if (e.pred > 0.15) chips.push(['🐺', 'Beasts', e.pred]);
  const render = () => {
    ui.panel.replaceChildren(
      h('div', { class: 'forecast' }, h('b', {}, 'This generation: '), ...chips.map(([em, n, v]) => h('span', { class: 'chip ' + (v > 0.6 ? 'bad' : v > 0.35 ? 'warn' : '') }, `${em} ${n} ${pct(v)}`)),
        h('span', { class: 'chip ' + (e.food < 0.7 ? 'bad' : '') }, `🍖 Food ${pct(e.food)}`)),
      h('button', { class: 'link', onclick: showGuide }, '📖 What do traits do?'),
      h('div', { class: 'cards' }, ...st.hand.map((c, i) => {
        const t = S.cardText(c);
        return h('button', { class: 'card' + (picked === i ? ' sel' : '') + (CARD_ART.has(c.key) ? ' has-art' : ''), onclick: () => { picked = i; render(); } },
          cardPic(c.key),
          h('div', { class: 'card-body' },
            h('div', { class: 'card-head' }, h('span', { class: 'card-emoji' }, t.emoji), h('b', {}, t.name)),
            h('div', { class: 'good' }, '✓ ', t.good), h('div', { class: 'cost' }, '✗ ', t.bad)));
      })),
      h('button', { class: 'btn big', disabled: picked < 0, onclick: () => play(picked) }, picked < 0 ? 'Pick a card' : `Play ${S.cardText(st.hand[picked]).name} ▶`));
  };
  render();
}

function play(i) {
  const card = st.hand[i];
  const p = S.playCard(st, i);
  if (!p) return;
  save();
  ui.panel.replaceChildren(
    h('div', { class: 'playing' },
      h('div', { class: 'play-head' }, cardPic(card.key, 'play-pic') ?? h('span', { class: 'card-emoji' }, S.cardText(card).emoji), h('b', {}, S.cardText(card).name)),
      ui.ticker = h('div', { class: 'ticker' }),
      ui.counts = h('div', { class: 'counts' }),
      h('button', { class: 'btn alt', onclick: () => scene.skip() }, 'Skip ⏩')));
  scene.play(p, () => { drawTop(); route(); });
}

// ---------- report + heir ----------
function geneChanges(a, b) {
  return S.GENES.map(g => ({ g, d: b[g] - a[g] })).filter(x => Math.abs(x.d) >= 1.5).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 4);
}
function showReport(p) {
  scene.setEnv(S.envFor(st, Math.min(S.MAX_GEN, st.gen + 1)));
  const deaths = Object.entries(p.deaths).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const changes = geneChanges(p.avgBefore, p.avgAfter);
  let sel = p.heirs[0];
  const nextGen = st.gen + 1;
  const render = () => {
    const cands = p.heirs.map(id => st.people.find(q => q.id === id)).filter(Boolean);
    ui.panel.replaceChildren(
      h('div', { class: 'report' },
        h('div', { class: 'rep-line' }, h('b', {}, `Generation ${p.gen}`), ` · ${p.card ? S.cardText(p.card).name : ''}`),
        h('div', { class: 'rep-line' }, `👶 ${p.births} born · 💀 ${p.popBefore + p.joined - p.survivors} died`,
          deaths.length ? ' — ' + deaths.map(([k, n]) => `${S.CAUSE[k]?.emoji ?? ''}${n}`).join(' ') : ''),
        p.raid ? h('div', { class: 'rep-line ' + (p.raid.won ? 'good' : 'cost') }, p.raid.attacked ? (p.raid.won ? `⚔️ You beat ${p.raid.tribe}.` : `⚔️ Your raid on ${p.raid.tribe} failed.`) : (p.raid.won ? `⚔️ You drove off a raid by ${p.raid.tribe}.` : `⚔️ ${cap(p.raid.tribe)} raided you.`)) : null,
        ...(p.lostTribes ?? []).map(n => h('div', { class: 'rep-line mute' }, `🏚️ ${cap(n)} have died out.`)),
        h('div', { class: 'evo' },
          h('div', { class: 'evo-pics' }, portrait(p.avgBefore, avgHue(Object.values(p.people).filter(q => p.adults.includes(q.id))), { w: 64, h: 58 }), h('span', { class: 'arrow' }, '→'), portrait(p.avgAfter, avgHue(st.people), { w: 64, h: 58 })),
          h('div', { class: 'evo-list' }, changes.length ? changes.map(x => h('div', { class: x.d > 0 ? 'up' : 'down' }, `${S.GENE_INFO[x.g].emoji} ${S.GENE_INFO[x.g].name} ${x.d > 0 ? '▲' : '▼'}${Math.abs(x.d).toFixed(0)}`)) : h('div', { class: 'mute' }, 'Little change this time.')))),
      h('h3', { class: 'heir-title' }, p.rulerKids.length ? `Choose ${st.dynasty[st.dynasty.length - 1].name}'s heir` : 'The royal line has ended — choose a new ruler'),
      h('div', { class: 'mute small' }, `Ready for generation ${nextGen}: `, threatLabel(nextGen), ' · ', h('button', { class: 'link', onclick: showGuide }, '📖 traits')),
      h('div', { class: 'heirs' }, ...cands.map(q => {
        const ready = S.readiness(q, S.MAX_GEN, st);
        return h('button', { class: 'heir' + (sel === q.id ? ' sel' : ''), onclick: () => { sel = q.id; render(); } },
          portrait(q.genes, q.hue, { w: 96, h: 70, crown: sel === q.id }),
          h('div', { class: 'heir-name' }, h('b', {}, q.name), h('div', { class: 'mute small' }, S.epithet(q.genes))),
          geneBars(q.genes),
          h('div', { class: 'ready', title: 'How well they would survive the final generation' }, `${cata().emoji} ${'●'.repeat(Math.round(ready * 4))}${'○'.repeat(4 - Math.round(ready * 4))}`));
      })),
      h('button', { class: 'btn big', onclick: () => crown(sel) }, `Crown ${cands.find(q => q.id === sel)?.name ?? ''} 👑`));
  };
  render();
  if (p.newSpecies && !p.speciesShown) { p.speciesShown = true; save(); speciesPopup(p.newSpecies); }
}
function threatLabel(g) {
  const e = S.envFor(st, g), parts = [];
  if (e.cold > 0.15) parts.push(`❄️ ${pct(e.cold)}`); if (e.heat > 0.15) parts.push(`☀️ ${pct(e.heat)}`);
  if (e.flood > 0.15) parts.push(`🌊 ${pct(e.flood)}`); if (e.pred > 0.15) parts.push(`🐺 ${pct(e.pred)}`);
  return parts.join(' · ') || 'calm';
}
function geneBars(g) {
  return h('div', { class: 'bars' }, ...S.GENES.map(k => h('div', { class: 'bar', title: S.GENE_INFO[k].name },
    h('span', {}, S.GENE_INFO[k].emoji), h('i', {}, h('u', { style: { width: g[k] + '%' } })))));
}
const avgHue = list => list.length ? list.reduce((a, q) => a + q.hue, 0) / list.length : 0;
function crown(id) {
  S.chooseHeir(st, id);
  save(); drawTop(); scene.syncIdle(); route();
}
function speciesPopup(sp) {
  const avg = S.avgGenes(st.people);
  modal(h('div', { class: 'species' },
    h('div', { class: 'mute' }, 'A new species has arisen!'),
    portrait(avg, avgHue(st.people), { w: 150, h: 130 }),
    h('h2', {}, `The ${sp.common}`), h('div', { class: 'latin' }, sp.latin),
    h('p', { class: 'mute' }, `Your people have changed so much since the founders that they are a new kind of creature.`)), 'Wonderful');
}
function modal(content, btn = 'OK', onClose) {
  const m = document.getElementById('modal');
  m.hidden = false;
  m.replaceChildren(h('div', { class: 'modal-box' }, content, h('button', { class: 'btn', onclick: () => { m.hidden = true; m.replaceChildren(); onClose?.(); } }, btn)));
}
function showGuide() {
  const lo = Object.fromEntries(S.GENES.map(g => [g, 50]));
  modal(h('div', { class: 'guide' }, h('h2', {}, '📖 What traits do'),
    h('p', { class: 'mute small' }, 'Every creature carries six traits, and you can see them on its body. Children get a mix of both parents plus a little chance, and are born a step further along whatever killed their parents\' generation. Your ruling family has the most children, so the heir you pick spreads their traits.'),
    ...S.GENES.map(g => {
      const info = S.GENE_INFO[g], gd = S.GENE_GUIDE[g];
      const matters = gd.matters.map(k => S.CATASTROPHES[k]).filter(Boolean);
      return h('div', { class: 'guide-row' + (st && gd.matters.includes(st.cata) ? ' key' : '') },
        h('div', { class: 'guide-pics' }, portrait({ ...lo, [g]: 10 }, 270, { w: 50, h: 46, bg: false }), portrait({ ...lo, [g]: 95 }, 270, { w: 50, h: 46, bg: false })),
        h('div', { class: 'guide-text' },
          h('b', {}, `${info.emoji} ${info.name}`), h('div', { class: 'mute small' }, `Low: ${info.down} · High: ${info.up}`),
          h('div', { class: 'good small' }, '✓ ', gd.helps.join(' · ')),
          h('div', { class: 'cost small' }, '✗ ', gd.hurts.join(' · ')),
          matters.length ? h('div', { class: 'mute small' }, 'Matters most in: ', matters.map(c => `${c.emoji} ${c.name}`).join(', ')) : null));
    }),
    h('p', { class: 'mute small' }, '⚔️ Battles with neighbours are won with horns, size and legs.')), 'Got it');
}
function showDynasty() {
  modal(h('div', { class: 'dynasty' }, h('h2', {}, '👑 Your dynasty'),
    ...st.dynasty.map((d, i) => h('div', { class: 'dyn-row' }, portrait(d.genes, d.hue, { w: 52, h: 46, crown: true }),
      h('div', {}, h('b', {}, `${d.name} ${d.epithet}`), h('div', { class: 'mute small' }, `Generation ${d.gen}${i && !d.line ? ' · new family' : ''}`))))), 'Close');
}

// ---------- end ----------
function showEnd() {
  const sc = S.score(st);
  if (!st.scored) {
    st.scored = true;
    const msgs = [];
    if (st.won) {
      meta.wins++;
      const next = S.CATA_ORDER.find(k => !meta.cata.includes(k));
      if (next) { meta.cata.push(next); msgs.push(`New catastrophe unlocked: ${S.CATASTROPHES[next].emoji} ${S.CATASTROPHES[next].name}`); }
      for (let k = 0; k < (sc.stars >= 3 ? 2 : 1); k++) {
        const c = S.UNLOCK_ORDER.find(x => !meta.cards.includes(x));
        if (c) { meta.cards.push(c); msgs.push(`New card unlocked: ${S.CARDS[c].emoji} ${S.CARDS[c].name}`); }
      }
    }
    const b = meta.best[st.cata];
    if (!b || sc.pts > b.pts) { meta.best[st.cata] = { stars: Math.max(sc.stars, b?.stars ?? 0), pts: sc.pts }; if (b) msgs.push('New best score!'); }
    else if (sc.stars > b.stars) b.stars = sc.stars;
    st.unlockMsgs = msgs;
    saveMeta(); save();
  }
  stopLoop();
  const founders = st.founderAvg;
  const stages = [{ title: 'Founders', genes: founders, hue: st.dynasty[0].hue }, ...st.speciesNames.map(sp => ({ title: `The ${sp.common}`, sub: `${sp.latin} · gen ${sp.gen}`, genes: st.history.find(x => x.gen === sp.gen)?.avg ?? founders, hue: st.dynasty[Math.min(st.dynasty.length - 1, sp.gen)]?.hue ?? st.dynasty[0].hue }))];
  if (st.people.length) stages.push({ title: 'Today', genes: S.avgGenes(st.people), hue: avgHue(st.people) });
  app.className = 'screen-end';
  app.replaceChildren(h('div', { class: 'end' },
    h('div', { class: 'hero' + (st.won ? '' : ' dim'), style: { backgroundImage: `url(art/cata_${st.cata}.webp)` } }, h('div', { class: 'big-emoji' }, st.won ? '🏆' : '💀')),
    h('h2', {}, st.won ? `Your people survived ${cata().name}!` : `Your people were lost in generation ${st.gen}.`),
    st.won ? h('div', { class: 'stars big' }, stars(sc.stars)) : null,
    h('div', { class: 'score' }, h('b', {}, `${sc.pts} points`), h('div', { class: 'mute small' },
      st.won ? `${sc.pop} people ×10 · evolved ${sc.evo} ×3${sc.unbroken ? ' · unbroken dynasty +50' : ''}${sc.beatRivals ? ' · outnumbered every neighbour +40' : ''}` : 'Survive all 8 generations to win.')),
    ...(st.unlockMsgs ?? []).map(m => h('div', { class: 'unlock' }, '🔓 ', m)),
    h('h3', {}, 'How your people changed'),
    h('div', { class: 'journey' }, ...stages.map((x, i) => h('div', { class: 'stage' }, i ? h('span', { class: 'arrow' }, '→') : null,
      h('div', {}, portrait(x.genes, x.hue, { w: 80, h: 72 }), h('b', {}, x.title), x.sub ? h('div', { class: 'latin small' }, x.sub) : null)))),
    h('h3', {}, '👑 The dynasty'),
    h('div', { class: 'dyn-strip' }, ...st.dynasty.map(d => h('div', { class: 'dyn-cell' }, portrait(d.genes, d.hue, { w: 54, h: 48, crown: true }), h('small', {}, d.name), h('small', { class: 'mute' }, d.epithet)))),
    h('div', { class: 'row' },
      h('button', { class: 'btn big', onclick: () => { store.del(RUN_KEY); startRun(st.cata); } }, 'Play again'),
      h('button', { class: 'btn alt', onclick: () => { store.del(RUN_KEY); showTitle(); } }, 'Menu'))));
}

// ================= the living map =================
const DUR = 13; // seconds a generation takes to play out
const scene = (() => {
  let ents = new Map(), beasts = [], parts = [], env = { cold: 0, heat: 0, flood: 0, pred: 0.2 }, bgKey = '', bg = null;
  let W = 0, H = 0, dpr = 1, t = 0, playing = null, done = null, evIdx = 0, rafId = 0, last = 0, clock = 0, tick = [];
  const tile = () => ({ tw: W / world.cols, th: H / world.rows });
  const campPos = tribe => { const { tw, th } = tile(); const c = tribe < 0 ? world.home : (world.rivals ?? [world.rival])[tribe] ?? world.home; return { x: c.x * tw, y: c.y * th }; };
  const tribeOf = e => e.own ? -1 : (e.p.tribe ?? 0);
  function spot(tribe, r = 3.3) {
    if (tribe === true) tribe = -1; else if (tribe === false) tribe = 0;
    const c = campPos(tribe), { tw } = tile();
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = (0.6 + Math.random() * r) * tw;
      const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * 0.75;
      if (x > 8 && y > 14 && x < W - 8 && y < H - 4 && !isWater(world, env, x, y, W, H)) return { x, y };
    }
    return { ...c };
  }
  function ent(p, own, at) {
    const pos = at ?? spot(own ? -1 : (p.tribe ?? 0));
    const e = { id: p.id, p, own, x: pos.x, y: pos.y, tx: pos.x, ty: pos.y, alpha: 1, state: 'alive', walk: Math.random(), face: 1, wait: Math.random() * 2, baby: false, grow: 1 };
    ents.set(p.id, e); return e;
  }
  function syncIdle() {
    const keep = new Set();
    for (const p of st.people) { keep.add(p.id); const e = ents.get(p.id); if (e) { e.p = p; e.state = 'alive'; e.alpha = 1; e.baby = false; } else ent(p, true); }
    for (const p of allRivals()) { keep.add(p.id); const e = ents.get(p.id); if (e) { e.p = p; e.state = 'alive'; e.alpha = 1; e.baby = false; } else ent(p, false); }
    for (const id of [...ents.keys()]) if (!keep.has(id)) ents.delete(id);
  }
  function setEnv(e) {
    env = { ...e };
    const n = Math.round(1 + Math.max(0, e.pred) * 6);
    while (beasts.length < n) { const s = spot(Math.floor(Math.random() * 4) - 1, 9); beasts.push({ x: s.x, y: s.y, tx: s.x, ty: s.y, walk: 0, face: 1, wait: 0, kind: Math.random() < (st.cata === 'beasts' ? 0.4 : 0.2) ? 'mammoth' : 'wolf' }); }
    beasts.length = n;
    bgKey = '';
  }
  function resize() {
    const r = ui.canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const nw = Math.max(200, r.width), nh = Math.max(150, r.height);
    if (nw === W && nh === H) return;
    const sx = W ? nw / W : 1, sy = H ? nh / H : 1;
    for (const e of ents.values()) { e.x *= sx; e.y *= sy; e.tx *= sx; e.ty *= sy; }
    W = nw; H = nh; ui.canvas.width = W * dpr; ui.canvas.height = H * dpr; bgKey = '';
  }
  function reset() { ents = new Map(); beasts = []; parts = []; playing = null; W = 0; H = 0; resize(); setEnv(S.envFor(st)); syncIdle(); }
  function particle(x, y, text, opts = {}) { parts.push({ x, y, text, life: opts.life ?? 1.6, age: 0, big: opts.big, color: opts.color }); }
  function say(text) {
    tick.unshift(text); tick.length = Math.min(tick.length, 3);
    if (ui.ticker) ui.ticker.replaceChildren(...tick.map((x, i) => h('div', { style: { opacity: 1 - i * 0.3 } }, x)));
  }
  function counts() {
    if (!ui.counts || !playing) return;
    let alive = 0, born = 0, died = 0;
    for (const e of ents.values()) if (e.own) { if (e.state !== 'dead' && e.state !== 'dying') alive++; }
    for (let i = 0; i < evIdx; i++) { const ev = playing.events[i]; if (!ev.own) continue; if (ev.kind === 'birth') born++; if (ev.kind === 'death') died++; }
    ui.counts.textContent = `👥 ${alive}   👶 ${born}   💀 ${died}`;
  }
  function play(p, cb) {
    playing = p; done = cb; t = 0; evIdx = 0; tick = [];
    setEnv(p.env);
    // make sure all adults exist (joiners are created when they arrive)
    for (const id of p.adults) if (!ents.has(id) && p.people[id] && !p.events.some(e => e.kind === 'join' && e.id === id)) ent(p.people[id], true);
    for (const id of p.rivals) if (!ents.has(id) && p.rivalPeople[id]) ent(p.rivalPeople[id], false);
    say(p.raid ? '' : 'The generation begins…');
  }
  function apply(ev) {
    const p = playing;
    if (ev.kind === 'death') {
      const e = ents.get(ev.id); if (!e) return;
      e.state = 'dying';
      const c = S.CAUSE[ev.cause] ?? { emoji: '💀', text: 'died' };
      particle(e.x, e.y - 18, c.emoji, { big: true });
      if (ev.own) say(`${c.emoji} ${e.p.name} ${c.text}`);
      if (ev.cause === 'beasts') { const b = beasts[0]; if (b) { b.tx = e.x - 6; b.ty = e.y; } }
    } else if (ev.kind === 'birth') {
      const parent = ents.get(ev.parent), kid = (ev.own ? p.people : p.rivalPeople)[ev.id];
      if (!kid) return;
      const at = parent ? { x: parent.x + (Math.random() - 0.5) * 10, y: parent.y + 3 } : undefined;
      const e = ent(kid, ev.own, at); e.baby = true; e.grow = 0;
      particle(e.x, e.y - 12, '✨');
      if (ev.own && Math.random() < 0.35) say(`👶 ${kid.name} is born${S.epithet(kid.genes) !== 'the Fair' ? ' — ' + S.epithet(kid.genes).replace('the ', '').toLowerCase() : ''}`);
    } else if (ev.kind === 'stillborn') {
      const c = campPos(ev.own ? -1 : (ev.tribe ?? 0)); particle(c.x + (Math.random() - 0.5) * 30, c.y, '🕊️');
    } else if (ev.kind === 'join') {
      const q = p.people[ev.id]; if (!q) return;
      const from = ev.from != null ? campPos(ev.from) : { x: W - 10, y: H * (0.2 + Math.random() * 0.6) }; const e = ent(q, true, from); const s = spot(-1); e.tx = s.x; e.ty = s.y;
      say(`🚶 ${q.name} joins your people`);
    } else if (ev.kind === 'raid') {
      const home = campPos(-1);
      particle(home.x, home.y - 26, '⚔️', { big: true, life: 2.5 });
      const tn = st.rivals[ev.tribe]?.name ?? 'the rivals';
      say(ev.attacked ? (ev.won ? `⚔️ Your warriors beat ${tn}!` : `⚔️ ${cap(tn)} beat back your raid!`) : (ev.won ? `⚔️ A raid by ${tn} is driven off!` : `⚔️ ${cap(tn)} raid your camp!`));
      for (const e of ents.values()) if (!e.own && (e.p.tribe ?? 0) === ev.tribe && e.state === 'alive' && Math.random() < 0.6) { e.tx = home.x + (Math.random() - 0.5) * 40; e.ty = home.y + (Math.random() - 0.5) * 20; e.raiding = 2.5; }
    }
  }
  function finishPlay() {
    const p = playing; playing = null;
    // the old generation passes on; children grow up
    const nowIds = new Set([...st.people.map(q => q.id), ...allRivals().map(q => q.id)]);
    for (const e of ents.values()) {
      if (!nowIds.has(e.id)) { if (e.state === 'alive') e.state = 'dying'; }
      else { e.baby = false; e.grow = 1; e.p = st.people.find(q => q.id === e.id) ?? allRivals().find(q => q.id === e.id) ?? e.p; }
    }
    for (const q of [...st.people, ...allRivals()]) if (!ents.has(q.id)) ent(q, st.people.includes(q));
    void p;
    const cb = done; done = null; cb?.();
  }
  function skip() { if (!playing) return; while (evIdx < playing.events.length) apply(playing.events[evIdx++]); for (const e of ents.values()) { if (e.state === 'dying') e.state = 'dead'; } t = 1; }
  function step(dt) {
    clock += dt;
    if (playing) {
      t += dt / DUR;
      while (evIdx < playing.events.length && playing.events[evIdx].t <= t) apply(playing.events[evIdx++]);
      counts();
      if (t >= 1) finishPlay();
    }
    const { tw } = tile();
    for (const e of [...ents.values()]) {
      if (e.state === 'dying') { e.alpha -= dt * 0.9; if (e.alpha <= 0) { e.state = 'dead'; ents.delete(e.id); } continue; }
      if (e.baby) e.grow = Math.min(1, e.grow + dt * 0.08);
      if (e.raiding) { e.raiding -= dt; if (e.raiding <= 0) { e.raiding = 0; const s = spot(tribeOf(e)); e.tx = s.x; e.ty = s.y; } }
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
      const sp = tw * (0.5 + 1.4 * e.p.genes.legs / 100) * (e.raiding ? 3 : 1) * (e.baby ? 0.7 : 1);
      if (d > 1) { e.x += dx / d * Math.min(d, sp * dt); e.y += dy / d * Math.min(d, sp * dt); e.walk = (e.walk + dt * 2.2) % 1; if (Math.abs(dx) > 0.5) e.face = dx > 0 ? 1 : -1; }
      else if ((e.wait -= dt) <= 0) { const s = spot(tribeOf(e)); e.tx = s.x; e.ty = s.y; e.wait = 1 + Math.random() * 3; }
    }
    for (const b of beasts) {
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
      if (d > 1) { b.x += dx / d * Math.min(d, tw * 1.6 * dt); b.y += dy / d * Math.min(d, tw * 1.6 * dt); b.walk = (b.walk + dt * 3) % 1; b.face = dx > 0 ? 1 : -1; }
      else if ((b.wait -= dt) <= 0) { const s = spot(Math.floor(Math.random() * 4) - 1, 8); b.tx = s.x; b.ty = s.y; b.wait = 1 + Math.random() * 4; }
    }
    for (const q of parts) q.age += dt;
    parts = parts.filter(q => q.age < q.life);
  }
  function render() {
    resize();
    const ctx = ui.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const key = JSON.stringify(env) + W + 'x' + H + Math.floor(clock * 2);
    if (key !== bgKey) {
      bgKey = key;
      if (!bg) bg = document.createElement('canvas');
      bg.width = W * dpr; bg.height = H * dpr;
      const b = bg.getContext('2d'); b.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWorld(b, W, H, world, env, clock);
      const s = tile().tw / 14;
      const hc = campPos(-1);
      drawCamp(b, hc.x, hc.y, s, 30, null);
      st.rivals.forEach((tr, i) => { if (tr.people.length) { const c = campPos(i); drawCamp(b, c.x, c.y, s, tr.hue, null); } });
    }
    ctx.drawImage(bg, 0, 0, W, H);
    const s = Math.max(0.6, tile().tw / 15);
    const list = [...ents.values()].sort((a, b) => a.y - b.y);
    for (const b of [...beasts].sort((a, c) => a.y - c.y)) drawBeast(ctx, b.x, b.y, s * 0.8, b.face, b.walk, b.kind);
    for (const e of list) {
      const g = e.baby ? e.p.genes : e.p.genes;
      if (!e.own) { ctx.fillStyle = 'rgba(0,0,0,.18)'; }
      drawCreature(ctx, e.x, e.y, s * (e.baby ? 0.55 + 0.45 * e.grow : 1) * (e.own ? 1 : 0.92), g, e.p.hue, { walk: e.walk, face: e.face, alpha: e.alpha, crown: e.own && e.id === st.ruler && e.state === 'alive' });
    }
    // snow / heat haze
    if (env.cold > 0.3) { ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 40 * env.cold; i++) { const x = (i * 97 + clock * 20 * (1 + i % 3)) % W, y = (i * 53 + clock * 35 * (1 + i % 2)) % H; ctx.fillRect(x, y, 2, 2); } }
    if (env.heat > 0.5) { ctx.fillStyle = `rgba(255,180,60,${(env.heat - 0.5) * 0.25})`; ctx.fillRect(0, 0, W, H); }
    ctx.textAlign = 'center';
    for (const q of parts) {
      const a = 1 - q.age / q.life;
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `${q.big ? 20 : 14}px system-ui`;
      ctx.fillText(q.text, q.x, q.y - q.age * 14);
    }
    ctx.globalAlpha = 1;
    // labels
    ctx.font = '600 11px system-ui';
    const labels = [[campPos(-1), 'Your people'], ...st.rivals.filter(tr => tr.people.length).map(tr => [campPos(tr.id), cap(tr.name)])];
    for (const [c, txt] of labels) {
      const ly = c.y + tile().th * 3.4, w = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(20,18,31,.62)'; ctx.beginPath(); ctx.roundRect(c.x - w / 2, ly - 11, w, 15, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(txt, c.x, ly);
    }
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (ui.canvas?.isConnected) { step(dt); render(); }
    rafId = requestAnimationFrame(frame);
  }
  return { reset, setEnv, syncIdle, play, skip, start: () => { if (!rafId) { last = 0; rafId = requestAnimationFrame(frame); } }, stop: () => { cancelAnimationFrame(rafId); rafId = 0; } };
})();
const allRivals = () => st.rivals.flatMap(t => t.people);
const startLoop = () => scene.start(), stopLoop = () => scene.stop();

// ---------- boot ----------
document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else if (st && app.className === 'screen-run') startLoop(); });
// load the painted art (up to 4s), then start; if it fails the game falls back to its simple drawings
Promise.race([loadArt(), new Promise(r => setTimeout(r, 4000))]).finally(() => {
  const saved = migrate(store.get(RUN_KEY, null));
  if (saved && saved.over && !saved.scored) { st = saved; world = makeWorld(st.seed); showEnd(); }
  else showTitle();
});
