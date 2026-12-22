/* Power Chess, a game by William Cavanaugh. Screens, turns, saving and share links. */
'use strict';
{
const E = PowerChess, Board = PowerChessBoard, { Sound, wait } = PowerChessEffects;
const $ = id => document.getElementById(id);
const SITE = 'https://geogeniuses.win/powerchess/';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('powerchess:' + k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('powerchess:' + k, JSON.stringify(v)); } catch (e) { /* private browsing */ } },
};
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const artName = () => { const a = store.get('art', ''); return POWER_CHESS_ART[a] ? a : Object.keys(POWER_CHESS_ART)[0]; };
const COLOR = ['White', 'Black'], TITLE = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];
const POWER = {
  rock: ['Throw a rock', 'red'], fire: ['Burn it', 'orange'], spit: ['Spit at it', 'green'], freeze: ['Freeze it', 'blue'], shatter: ['Shatter it', 'red'],
};

/* ---------- worker for the computer player ---------- */
let worker, jobs = 0;
function think(state, level, seen) {
  return new Promise((ok, no) => {
    try { worker = worker || new Worker('js/worker.js?v=5'); } catch (e) { return no(e); }
    const id = ++jobs;
    worker.onmessage = e => { if (e.data.id === id) ok(e.data.move); };
    worker.onerror = e => { worker = null; no(e); };
    worker.postMessage({ id, state, level, seen });
  });
}

/* ---------- the current game ---------- */
let G = null, board = null, sel = -1, mode = '', legal = [], busy = false, danger = false, run = 0, result = null, hint = null;
/* G = {mode:'cpu'|'pass'|'link', level, me, id, names:[w,b], moves:'packed', sent:n}; G.states rebuilt from moves */
const now = () => G.states[G.states.length - 1];
const turn = () => now()[E.TURN];
const plies = () => G.moves.length / 3;
const mine = () => G.mode === 'pass' || (G.mode === 'cpu' ? turn() === G.me : turn() === G.me && plies() === G.sent);

function replay(text) {
  const states = [E.start()];
  for (const m of E.unpack(text)) {
    const s = states[states.length - 1];
    if (!E.legal(s).some(x => E.same(x, m)) && !E.oldRock(s, m)) throw new Error('bad move');
    states.push(E.apply(s, m));
  }
  return states;
}
function save() {
  const { states, ...g } = G;
  if (G.mode === 'link') { const all = store.get('links', {}); all[G.id] = { ...g, when: Date.now(), over: !!(result && result.over) }; store.set('links', all); }
  else store.set('game', result && result.over ? null : g);
}
function seenCount() { const k = E.key(now()); return G.states.filter(s => E.key(s) === k).length; }

async function open(g, opts = {}) {
  G = g; G.states = G.states || replay(G.moves); run++; sel = -1; mode = ''; busy = false; danger = false; result = null;
  $('home').hidden = true; $('game').hidden = false; scrollTo(0, 0);
  if (!board) board = new Board($('boardHost'), { onTap: tap, art: artName() });
  board.setFlip(G.mode !== 'pass' && G.me === 1);
  if (opts.showLast && G.states.length > 1) {
    const n = G.states.length, before = G.states[n - 2], m = E.unpack(G.moves.slice(-3))[0], ev = [], r = run;
    board.set(before); busy = true; render(); await wait(600); if (r !== run) return;
    E.apply(before, m, ev); await board.play(ev, now()); if (r !== run) return; busy = false;
  } else board.set(now());
  settle();
}
/* after every move: is it over, whose go is it */
function settle() {
  result = E.status(now(), seenCount()); legal = result.over ? [] : E.legal(now());
  sel = -1; mode = ''; hint = null; save(); render();
  if (result.over) { const k = run; shout(result.winner < 0 ? 'Draw' : 'Checkmate'); setTimeout(() => k === run && ending(), 1200); return; }
  if (G.mode === 'cpu' && turn() !== G.me) computer();
}
async function computer() {
  const r = run; busy = true; render();
  const s = now(), seen = G.states.slice(-12).map(E.key), t0 = Date.now(); let m;
  try { m = await think(s, G.level, seen); } catch (e) { await loadAI(); m = PowerChessAI.choose(s, G.level, seen); }
  await wait(Math.max(0, 500 - (Date.now() - t0)));
  if (r !== run) return;
  busy = false; doMove(m);
}
function shout(text) { const n = $('shout'); n.textContent = text; n.style.fontSize = text.length > 7 ? 'clamp(54px,16vw,110px)' : ''; n.classList.remove('go-now'); void n.offsetWidth; n.classList.add('go-now'); }
function loadAI() { return new Promise((ok, no) => { if (window.PowerChessAI) return ok(); const s = el('script', { src: 'js/ai.js?v=5', onload: ok, onerror: no }); document.head.append(s); }); }

async function doMove(m) {
  if (busy) return;
  const r = run, ev = [], next = E.apply(now(), m, ev);
  busy = true; sel = -1; mode = ''; G.moves += E.pack(m); G.states.push(next); board.mark([]); render(true);
  await board.play(ev, next);
  if (r !== run) return;
  busy = false; settle();
}

/* ---------- tapping ---------- */
function tap(q) {
  hint = null;
  if (busy || !G || result.over || !mine()) return;
  const s = now(), c = turn();
  if (sel >= 0) {
    const hits = legal.filter(m => m.from === sel && m.to === q && (mode === 'mine' ? m.kind === 'mine' : m.kind !== 'mine'));
    if (hits.length) {
      const boom = hits[0].kind === 'move' && s[E.MN + q] === 2 - c && E.type(s[sel]) !== E.K;
      if (hits.length === 1 && !boom) return doMove(hits[0]);
      return choose(hits, q, boom);
    }
  }
  sel = s[q] && E.side(s[q]) === c && q !== sel ? q : -1; mode = ''; render();
}
function choose(hits, q, boom) {
  const s = now(), what = s[q] ? TITLE[E.type(s[q])] : '', row = el('div', { className: 'row' });
  for (const m of hits) {
    let label = m.kind === 'move' ? (s[q] ? 'Move and capture' : 'Move here') : POWER[m.kind][0];
    const b = el('button', { onclick: () => doMove(m) });
    if (m.promo) { const i = el('img', { src: board.pieceSrc(m.promo + 8 * turn()), alt: '' }); b.append(i); label = TITLE[m.promo]; }
    else if (boom && m.kind === 'move') label = 'Do it anyway';
    b.append(label); row.append(b);
  }
  row.append(el('button', { textContent: 'Cancel', onclick: () => render() }));
  const promo = hits[0].promo;
  tray(boom && hits.length === 1 ? 'That square is mined' : promo ? 'Promote to' : `${what} on ${E.name(q)}`,
    boom ? `Your ${TITLE[E.type(s[sel])]} will be destroyed if it moves there.` : promo ? '' : 'Which would you like to do?', row);
  $('tray').scrollIntoView({ block: 'nearest' });
}

/* ---------- drawing the screen around the board ---------- */
function tray(title, text, ...more) {
  const p = sel >= 0 && now()[sel], body = el('div', {}, ...(title ? [el('strong', { textContent: title })] : []), ...(text ? [el('p', { textContent: text })] : []), ...more.filter(Boolean));
  $('tray').replaceChildren(...(p ? [el('img', { src: board.pieceSrc(p), alt: '' })] : []), body);
}
/* the five powers as tokens: lit when one can be used now; tapping shows which pieces have it */
const TOKENS = [['rock', 'Rock', 'red', 'battle/rock'], ['fire', 'Fire', 'orange', 'battle/fire'], ['spit', 'Spit', 'green', 'ui/spit'], ['mine', 'Mine', 'green', 'battle/mine-w'], ['freeze', 'Freeze', 'blue', 'battle/freeze']];
function powers() {
  const box = el('div', { className: 'powers' });
  for (let [kind, label, color, pic] of TOKENS) {
    if (kind === 'freeze' && legal.some(m => m.kind === 'shatter')) [kind, label, color, pic] = ['shatter', 'Shatter', 'red', 'battle/shatter'];
    const from = [...new Set(legal.filter(m => m.kind === kind).map(m => m.from))];
    const b = el('button', { className: 'token-btn' + (kind === 'shatter' ? ' now' : ''), disabled: !from.length, onclick: () => {
      if (from.length === 1) { sel = from[0]; mode = kind === 'mine' ? 'mine' : ''; hint = null; } else hint = hint && hint.kind === kind ? null : { kind, label, from };
      render(); } }, el('i', {}, el('img', { src: `art/${pic}.webp`, alt: '' })), label);
    b.style.setProperty('--c', `var(--${color})`); box.append(b);
  }
  return box;
}
const who = c => G.mode === 'cpu' ? (c === G.me ? 'You' : 'Computer') : (G.names && G.names[c]) || (G.mode === 'link' && c === G.me ? 'You' : COLOR[c]);

function render(quiet) {
  const s = now(), c = turn(), over = result && result.over, marks = [];
  if (plies() && !quiet) { const m = E.unpack(G.moves.slice(-3))[0]; if (m.kind !== 'mine') marks.push({ q: m.from, kind: 'last' }); marks.push({ q: m.to, kind: 'last' }); }
  if (!quiet && !busy) for (const k of [0, 1]) if (E.inCheck(s, k)) marks.push({ q: s[E.KING + k], kind: 'check' });
  if (!busy && hint) for (const q of hint.from) marks.push({ q, kind: 'can' });
  if (!busy && sel >= 0) {
    marks.push({ q: sel, kind: 'spot' });
    for (const m of legal) if (m.from === sel) {
      if (m.kind === 'mine') { if (mode === 'mine') marks.push({ q: m.to, kind: 'lay' }); }
      else if (mode !== 'mine' && !(m.promo && m.promo !== E.Q)) marks.push({ q: m.to, kind: m.kind === 'move' ? (s[m.to] || (E.type(s[sel]) === E.P && (m.to & 7) !== (sel & 7)) ? 'take' : 'step') : m.kind });
    }
  }
  if (danger && !busy && !over) {
    const side = G.mode === 'pass' ? c : G.me, x = s.slice(); x[E.TURN] = 1 - side; if (s[E.TURN] !== x[E.TURN]) x[E.EP] = -1;
    const hit = new Set(E.pseudo(x, 'none').filter(m => s[m.to] && m.kind !== 'freeze').map(m => m.to));
    for (const q of hit) marks.push({ q, kind: 'danger' });
  }
  board.mark(marks); board.lift(busy ? -1 : sel);

  const flip = board.flip; bar($('topBar'), flip ? 0 : 1); bar($('bottomBar'), flip ? 1 : 0);
  $('undo').disabled = busy || !canUndo(); $('danger').setAttribute('aria-pressed', danger);
  $('sound').setAttribute('aria-pressed', Sound.on);
  log(); if (!quiet) message();
}
function bar(n, c) {
  const s = now(), have = {}, lost = el('span', { className: 'lost' });
  for (let q = 0; q < 64; q++) if (s[q] && E.side(s[q]) === c) have[E.type(s[q])] = (have[E.type(s[q])] || 0) + 1;
  for (const [t, n0] of [[E.Q, 1], [E.R, 2], [E.B, 2], [E.N, 2], [E.P, 8]]) for (let i = have[t] || 0; i < n0; i++) lost.append(el('img', { src: board.pieceSrc(t + 8 * c), alt: '' }));
  lost.title = 'Pieces lost';
  n.className = 'player' + (c ? '' : ' white') + (turn() === c && !(result && result.over) ? ' on' : '');
  const name = who(c), left = s[E.LEFT + c];
  n.replaceChildren(el('img', { className: 'king', src: board.pieceSrc(E.K + 8 * c), alt: '' }), el('b', { textContent: name }), lost,
    el('span', { className: 'mines', title: 'Mines left to lay' }, el('img', { src: c ? board.art.mineB : board.art.mineW, alt: 'Mines left' }), String(left)));
}
function message() {
  const s = now(), c = turn();
  if (result && result.over) return tray(headline(), '', el('div', { className: 'row' }, el('button', { className: 'hot', textContent: 'New game', onclick: () => home() })));
  if (G.mode === 'link' && plies() !== G.sent) return sendPanel();
  if (G.mode === 'cpu' && c !== G.me) return tray('Computer is thinking', '');
  if (busy) return tray('Watch the board', '');
  if (!mine()) return waitPanel();
  if (sel < 0) {
    const check = result.check;
    if (G.mode === 'link' && !plies()) return hint ? tray(`${hint.label}: pick a piece`, '', powers()) : tray('You go first', 'Make a move, then send the link.', powers());
    const title = check ? `${who(c) === 'You' ? 'You are' : who(c) + ' is'} in check` : who(c) === 'You' ? 'Your turn' : `${who(c)} to move`;
    if (hint) return tray(`${hint.label}: pick a piece`, 'The glowing ones can use it now.', powers());
    return tray(title, check ? 'Move your King, block, or stop the attacker.' : '', powers());
  }
  const t = E.type(s[sel]), ms = legal.filter(m => m.from === sel), has = k => ms.some(m => m.kind === k), n = TITLE[t];
  if (s[E.FZ + sel]) return tray(`Frozen ${n}`, 'It can\'t do anything until your team makes a normal capture.');
  if (t === E.K) {
    const left = s[E.LEFT + c], b = el('button', { textContent: mode === 'mine' ? 'Tap an empty square' : `Lay a mine (${left} left)`, disabled: !has('mine') });
    b.setAttribute('aria-pressed', mode === 'mine'); b.onclick = () => { mode = mode ? '' : 'mine'; render(); };
    return tray('King', mode === 'mine' ? 'Enemies that land on it or pass through are destroyed.' : left ? '' : 'All five mines are used.', el('div', { className: 'row' }, b));
  }
  let text;
  if (t === E.R) text = has('rock') ? 'Rock Throw: tap a red target to smash it.' : 'Rock Throw: no clear shot right now.';
  if (t === E.B) text = has('fire') ? 'Fire Attack: tap an orange target to burn it.' : 'Fire Attack: burns an enemy on any touching square.';
  if (t === E.N) {
    const am = s[E.AM + sel], cool = s[E.RD + sel] - s[E.COUNT + c];
    text = !am ? 'Swallow & Spit: capture something to load up.' : cool > 0 ? `Loaded with a ${TITLE[E.type(am)]}. It can spit again in ${cool} turn${cool > 1 ? 's' : ''}.`
      : has('spit') ? `Loaded with a ${TITLE[E.type(am)]}. Tap a green target to spit it.` : `Loaded with a ${TITLE[E.type(am)]}, but no enemy in line.`;
  }
  if (t === E.P) text = has('shatter') ? 'Shatter: tap the red target now. This chance lasts one turn.' : has('freeze') ? 'Freeze: tap the blue target to freeze it.' : 'Freeze: hits an enemy up to five squares straight ahead.';
  if (t === E.Q) text = 'The Queen has no power, just her normal moves.';
  if (!ms.length) text = result.check ? 'This piece can\'t stop the check.' : 'This piece has nothing it can do right now.';
  tray(n, text);
}
/* Move list: one row per turn, newest on top, with a picture of the piece and plain words */
function moveCell(i, m) {
  if (!m) return el('span', { className: 'mv' });
  const s = G.states[i], p = s[m.from], t = E.type(p), at = E.name(m.to);
  let word = '', kind = m.kind, text = at;
  if (kind === 'move') {
    const took = s[m.to] || (t === E.P && (m.from & 7) !== (m.to & 7)), mined = s[E.MN + m.to] === 2 - s[E.TURN];
    if (t === E.K && Math.abs(m.from - m.to) === 2) { word = 'Castles'; text = ''; } else word = took ? 'Takes' : 'To';
    if (m.promo) text += ', ' + TITLE[m.promo]; if (mined) text += t === E.K ? ', disarms' : ', boom'; kind = took ? 'took' : 'move';
  } else word = kind[0].toUpperCase() + kind.slice(1);
  return el('span', { className: 'mv ' + kind + (i === plies() - 1 ? ' new' : '') }, el('img', { src: board.pieceSrc(p), alt: TITLE[t] }), el('span', {}, el('b', { textContent: word }), ' ' + text));
}
function log() {
  const ol = $('log'), ms = E.unpack(G.moves), rows = [];
  for (let i = 0; i < ms.length; i += 2) rows.unshift(el('li', {}, el('i', { textContent: i / 2 + 1 }), moveCell(i, ms[i]), moveCell(i + 1, ms[i + 1])));
  ol.replaceChildren(...rows); ol.hidden = !rows.length; ol.scrollTop = 0;
}
function headline() {
  if (result.winner < 0) return 'It\'s a draw';
  const w = who(result.winner); return `Checkmate. ${w} ${w === 'You' ? 'win' : 'wins'}`;
}
function ending() {
  Sound.play('end');
  const body = $('endingBody'), d = $('ending');
  const again = el('button', { className: 'go main ember', textContent: 'New game', onclick: () => { d.close(); home(); } });
  const look = el('button', { className: 'go main dark', textContent: G.mode === 'link' && plies() !== G.sent ? 'Send the final move' : 'Look at the board', onclick: () => d.close() });
  const face = (c, cls) => el('img', { src: board.pieceSrc(E.K + 8 * c), alt: '', className: cls || '' }), w = result.winner;
  const scene = el('div', { className: 'victory' + (w < 0 ? ' tie' : '') }, ...(w < 0 ? [face(0), face(1)] : [face(1 - w, 'fell'), face(w)]));
  body.replaceChildren(scene, el('h2', { textContent: headline() }), el('p', { textContent: result.winner < 0 ? `Reason: ${result.why}.` : `Finished on turn ${Math.ceil(plies() / 2)}.` }), ...(G.mode === 'link' && plies() !== G.sent ? [look, again] : [again, look]), el('p', { className: 'fine', textContent: 'Power Chess, a game by William Cavanaugh' }));
  if (G.mode === 'link' && plies() !== G.sent) sendPanel();
  d.showModal();
}

/* ---------- undo and tools ---------- */
function canUndo() {
  if (!plies()) return false;
  if (G.mode === 'link') return plies() > G.sent;
  if (G.mode === 'cpu') return plies() > (G.me ? 1 : 0);
  return true;
}
$('undo').onclick = () => {
  if (busy || !canUndo()) return;
  const n = G.mode === 'cpu' && turn() === G.me ? 2 : 1;
  G.moves = G.moves.slice(0, -3 * n); G.states.length -= n; run++; result = null; board.set(now()); settle();
};
$('danger').onclick = () => { danger = !danger; render(); };
$('flip').onclick = () => { board.setFlip(!board.flip); render(busy); };
$('sound').onclick = () => { Sound.on = !Sound.on; store.set('sound', Sound.on); render(busy); };
Sound.on = store.get('sound', true);
$('back').onclick = () => home();
{
  const sets = Object.entries(POWER_CHESS_ART);
  $('artPick').hidden = sets.length < 2; $('art').append(...sets.map(([k, s]) => el('option', { value: k, textContent: s.label })));
  $('art').value = artName(); $('art').onchange = e => { store.set('art', e.target.value); board.setArt(e.target.value); render(busy); };
}

/* ---------- playing a friend by link: the whole game travels in the link ---------- */
const siteUrl = () => /geogeniuses\.win$|^localhost$|^127\./.test(location.hostname) ? location.origin + location.pathname : SITE;
const linkFor = g => `${siteUrl()}#g=${g.id}.${g.moves}.${g.names.map(encodeURIComponent).map(n => n.replace(/\./g, '%2E')).join('.')}.0`;
function sendPanel() {
  const url = linkFor(G), over = result && result.over, friend = G.names[1 - G.me] || 'your friend';
  const done = () => { G.sent = plies(); save(); render(); };
  const row = el('div', { className: 'row' });
  if (navigator.share) row.append(el('button', { className: 'hot', textContent: 'Send move', onclick: async () => {
    try { await navigator.share({ title: 'Power Chess by William Cavanaugh', text: over ? 'Power Chess: game over. See the last move:' : 'Power Chess: your turn!', url }); done(); } catch (e) { if (e.name !== 'AbortError') copy(); } } }));
  const copyBtn = el('button', { textContent: 'Copy link', onclick: () => copy() }); row.append(copyBtn);
  row.append(el('button', { textContent: 'Take it back', onclick: () => $('undo').click() }));
  async function copy() {
    try { await navigator.clipboard.writeText(url); done(); $('tray').lastChild.prepend(el('strong', { textContent: 'Link copied' })); }
    catch (e) { const i = el('input', { value: url, readOnly: true }); i.setAttribute('aria-label', 'Game link'); row.replaceWith(i, el('div', { className: 'row' }, el('button', { className: 'hot', textContent: 'I sent it', onclick: done }))); i.select(); }
  }
  tray(`Now send it to ${friend}`, 'Text or email the link. It opens the game with your move played.', row);
}
function waitPanel() {
  tray(`Waiting for ${G.names[1 - G.me] || 'your friend'}`, 'When they send a link back, open it to see their move.',
    el('div', { className: 'row' }, el('button', { textContent: 'Send my link again', onclick: () => { const n = G.sent; G.sent = -1; sendPanel(); G.sent = n; } })));
}
function fromLink() {
  const m = /^#g=([a-z0-9]{4,12})\.([\w-]*)\.([^.]*)\.([^.]*)\.0$/i.exec(location.hash); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let states, names;
  try { if (m[2].length % 3) throw 0; states = replay(m[2]); names = [m[3], m[4]].map(n => decodeURIComponent(n).slice(0, 20)); }
  catch (e) { home(); alertBox('That link is incomplete', 'Part of it may have been cut off. Ask your friend to send it again.'); return true; }
  const had = store.get('links', {})[m[1]];
  if (had && had.moves.startsWith(m[2]) && had.moves.length >= m[2].length) { open(had); return true; } // already seen, or older than what is here
  const n = states.length - 1, me = had ? had.me : n % 2, g = { mode: 'link', id: m[1], me, names, moves: m[2], sent: n, states };
  const start = () => open(g, { showLast: true });
  if (!had && !names[me]) askName(names[1 - me], name => { names[me] = name; start(); }); else start();
  return true;
}
function askName(friend, then) {
  const f = $('setupForm'); f.onsubmit = null;
  const i = el('input', { id: 'nm', maxLength: 20, autocomplete: 'given-name', value: store.get('name', '') });
  f.replaceChildren(el('h2', { textContent: 'Power Chess' }), el('p', { className: 'by', textContent: 'A game by William Cavanaugh' }),
    el('p', { textContent: `${friend || 'A friend'} wants to play you. Chess rules, plus a power for almost every piece.` }),
    el('label', {}, 'Your name', i), el('button', { className: 'go main ember', textContent: 'Play' }));
  f.onsubmit = () => { const n = i.value.trim(); store.set('name', n); then(n || 'Friend'); }; $('setup').oncancel = e => e.preventDefault(); $('setup').showModal();
}
function alertBox(title, text) {
  $('endingBody').replaceChildren(el('h2', { textContent: title }), el('p', { textContent: text }), el('button', { className: 'go main ember', textContent: 'OK', onclick: () => $('ending').close() })); $('ending').showModal();
}

/* ---------- title screen ---------- */
function home() {
  run++; busy = false; G = null; $('game').hidden = true; $('home').hidden = false; scrollTo(0, 0);
  const g = store.get('game', null), r = $('resume'); r.hidden = !(g && g.moves);
  if (!r.hidden) { $('mainPlay').className = 'go ' + (r.hidden ? 'ember' : 'light'); r.replaceChildren(el('img', { src: `art/battle/${g.me ? 'b' : 'w'}R.webp`, alt: '' }), el('span', {}, 'Continue your game', el('small', { textContent: g.mode === 'cpu' ? `Against the computer, turn ${Math.floor(g.moves.length / 6) + 1}` : `Two players, turn ${Math.floor(g.moves.length / 6) + 1}` }))); r.onclick = () => resume(g); }
  else $('mainPlay').className = 'go ember';
  embers();
  const links = Object.values(store.get('links', {})).filter(x => !x.over && x.moves).sort((a, b) => b.when - a.when).slice(0, 4);
  $('links').replaceChildren(...links.map(x => { const n = x.moves.length / 3, mineNow = n !== x.sent || n % 2 === x.me;
    const b = el('button', { className: 'go ' + (mineNow ? 'ember' : 'dark'), onclick: () => resume(x) }, el('img', { src: `art/battle/${x.me ? 'b' : 'w'}N.webp`, alt: '' }),
      el('span', {}, `Game with ${x.names[1 - x.me] || 'your friend'}`, el('small', { textContent: n !== x.sent ? 'Your move is ready to send' : mineNow ? 'Your turn' : 'Waiting for their move' })));
    return b; }));
}
function resume(g) { try { open(g); } catch (e) { store.set('game', null); home(); } }

function seg(name, title, options, value) {
  return el('fieldset', {}, el('legend', { textContent: title }), el('div', { className: 'seg' }, ...options.map(([v, label, faces]) => el('label', {}, el('input', { type: 'radio', name, value: v, checked: v === value }), el('span', { className: 'faces' }, ...faces.map(f => el('img', { src: `art/battle/${f}.webp`, alt: '' }))), label))));
}
function setup(kind) {
  const f = $('setupForm'), d = $('setup'); d.oncancel = null; const last = store.get('last', { level: 'easy', color: 'w' });
  const cancel = el('button', { className: 'plain', type: 'button', textContent: 'Cancel', onclick: () => d.close() });
  if (kind === 'cpu') {
    f.replaceChildren(el('h2', { textContent: 'Play the computer' }), seg('level', 'How hard?', [['easy', 'Easy', ['bP']], ['medium', 'Medium', ['bN']], ['hard', 'Hard', ['bK']]], last.level),
      seg('color', 'Your army', [['w', 'White', ['wK']], ['b', 'Black', ['bK']], ['r', 'Random', ['wK', 'bK']]], last.color), el('button', { className: 'go main ember', textContent: 'Start' }), cancel);
    f.onsubmit = () => { const x = new FormData(f), level = x.get('level'), color = x.get('color'); store.set('last', { level, color });
      open({ mode: 'cpu', level, me: color === 'r' ? Math.random() * 2 | 0 : color === 'b' ? 1 : 0, moves: '' }); };
  } else {
    const a = el('input', { id: 'n1', maxLength: 20, value: store.get('name', '') }), b = el('input', { id: 'n2', maxLength: 20 });
    f.replaceChildren(el('h2', { textContent: 'Play a friend by link' }), el('p', { textContent: 'Make a move and text the link. Your friend opens it, plays, and sends one back. No accounts, and you can take as long as you like.' }),
      el('label', {}, 'Your name', a), el('label', {}, 'Friend\'s name', b), el('button', { className: 'go main ember', textContent: 'Start' }), cancel);
    f.onsubmit = () => { store.set('name', a.value.trim()); open({ mode: 'link', id: Math.random().toString(36).slice(2, 10).padEnd(4, 'x'), me: 0, names: [a.value.trim() || 'White', b.value.trim()], moves: '', sent: 0 }); };
  }
  d.showModal();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => b.dataset.mode === 'pass' ? open({ mode: 'pass', me: 0, moves: '' }) : setup(b.dataset.mode));

/* ---------- rules, using the examples in William's rulebook ---------- */
const RULES = [
  ['Rook: Rock Throw', ['Destroy an enemy anywhere along the Rook\'s row or column without moving.', 'It needs a clear line. Any piece in the way blocks the shot, even your own.', 'Use it as often as you like.'],
    [['The Rook has a clear shot at the Knight. Its own Pawn blocks the shot at the black Pawn.', { pieces: { a4: 'wR', a6: 'wP', a7: 'bP', g4: 'bN' } }, ['rock a4 g4']]]],
  ['Bishop: Fire Attack', ['Burn an enemy on any of the eight squares touching the Bishop.', 'The Bishop stays put and burns one enemy per turn.', 'Use it as often as you like.'],
    [['The Bishop burns the Rook next to it. The Queen is too far away.', { pieces: { d4: 'wB', c5: 'bP', e4: 'bR', g6: 'bQ' } }, ['fire d4 e4']]]],
  ['Knight: Swallow & Spit', ['When a Knight captures, it swallows the piece. It holds one at a time.', 'On a later turn it can spit that piece in any straight or diagonal line, destroying the first enemy hit.', 'After spitting, that Knight waits two of your turns before it can spit again.'],
    [['Swallow the Pawn, then spit it at the Rook.', { pieces: { b1: 'wN', c3: 'bP', g7: 'bR', h8: 'bP' } }, ['move b1 c3', 'move h8 h7', 'spit c3 g7']]]],
  ['King: Landmines', ['Lay a mine on any empty square. Each King has five for the whole game.', 'Both players can see mines. Your own pieces are safe.', 'An enemy that lands on or passes through a mine is destroyed. Knights can jump over.', 'The enemy King removes a mine safely by stepping on it.'],
    [['The Rook runs into the mine.', { pieces: { d8: 'bR', e1: 'wK' }, mines: { d5: 'w' }, turn: 'b' }, ['move d8 d5']],
     ['The King steps on it and removes it.', { pieces: { c5: 'bK', e1: 'wK' }, mines: { d5: 'w' }, turn: 'b' }, ['move c5 d5']]]],
  ['Pawn: Freeze & Shatter', ['Freeze an enemy up to five squares straight ahead, if nothing is in the way.', 'A frozen piece can\'t move, capture or use its power. It thaws when its team makes a capture.', 'On your very next turn, the same Pawn can shatter it. Miss that turn and the chance is gone, but the piece stays frozen.'],
    [['Freeze the Queen, then shatter her.', { pieces: { e2: 'wP', e7: 'bQ', a8: 'bP' } }, ['freeze e2 e7', 'move a8 a7', 'shatter e2 e7']]]],
];
const toMove = t => { const [kind, a, b] = t.split(' '); return { kind, from: E.square(a), to: E.square(b), promo: 0 }; };
async function perform(b, setupPos, steps, alive) {
  let s = E.position(setupPos); b.set(s); await wait(500);
  for (const t of steps) { if (!alive()) return; const ev = [], n = E.apply(s, toMove(t), ev); await b.play(ev, n); s = n; await wait(450); }
}
const loadPiece = k => `art/battle/${k}.webp`;
let rulesDrawn = false;
function showRules() {
  if (!rulesDrawn) {
    rulesDrawn = true;
    for (const [title, points, demos] of RULES) {
      const box = el('div', { className: demos.length > 1 ? 'demos' : '' });
      for (const [text, pos, steps] of demos) {
        const host = el('div', { className: 'demo' }), b = new Board(host, { art: artName() }); b.set(E.position(pos));
        const btn = el('button', { textContent: 'Play example', onclick: async () => { btn.disabled = true; await perform(b, pos, steps, () => $('rules').open); btn.disabled = false; btn.textContent = 'Play again'; } });
        host.append(el('p', { textContent: text }), btn); box.append(host);
      }
      const face = { R: 'R', B: 'B', K: title[1] === 'n' ? 'N' : 'K', P: 'P' }[title[0]];
      $('ruleList').append(el('section', {}, el('div', { className: 'power-head' }, el('img', { src: loadPiece('w' + face), alt: '' }), el('h3', { textContent: title })), el('ul', {}, ...points.map(p => el('li', { textContent: p }))), box));
    }
  }
  $('rules').showModal(); $('rulesBody').scrollTop = 0;
}
document.querySelectorAll('[data-rules]').forEach(b => b.onclick = showRules);
$('closeRules').onclick = () => $('rules').close();

/* ---------- embers drifting over the title screen ---------- */
let emberLoop = 0;
function embers() {
  if (emberLoop || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('embers'), c = cv.getContext('2d'), bits = []; let last = 0;
  const step = t => {
    if ($('home').hidden) { emberLoop = 0; return; }
    emberLoop = requestAnimationFrame(step); if (document.hidden || t - last < 30) return;
    const dt = Math.min(.06, (t - last) / 1000); last = t;
    const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (bits.length < 34) bits.push({ x: Math.random() * w, y: h * (.55 + Math.random() * .45), v: 18 + Math.random() * 46, r: .8 + Math.random() * 2, p: Math.random() * 6, a: 0, l: 3 + Math.random() * 5 });
    c.clearRect(0, 0, w, h); c.globalCompositeOperation = 'lighter';
    for (let i = bits.length; i--;) {
      const b = bits[i]; b.a += dt; b.y -= b.v * dt; b.x += Math.sin(b.a * 1.7 + b.p) * 14 * dt; if (b.a > b.l) { bits.splice(i, 1); continue; }
      const k = Math.sin(b.a / b.l * Math.PI) * (.65 + .35 * Math.sin(b.a * 9 + b.p));
      c.fillStyle = `rgba(255,120,30,${k * .28})`; c.beginPath(); c.arc(b.x, b.y, b.r * 3.4, 0, 7); c.fill();
      c.fillStyle = `rgba(255,220,140,${k})`; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill();
    }
  };
  emberLoop = requestAnimationFrame(step);
}

window.__pc = { get G() { return G; }, open, doMove, get busy() { return busy; }, get result() { return result; }, get board() { return board; }, linkFor };
addEventListener('hashchange', fromLink);
if (!fromLink()) home();
}
