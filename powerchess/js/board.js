/* Power Chess board: draws a position and plays back what happened. Used for the game, the cover and the rule examples. */
(function () {
'use strict';
const E = window.PowerChess, { Effects, POWERS, wait } = window.PowerChessEffects;

function loadArt(name) {
  const sets = window.POWER_CHESS_ART, base = sets.classic, mine = sets[name] || base;
  const path = (set, f) => f && (/^(data:|https?:|\/)/.test(f) ? f : set.folder + f);
  const art = { light: mine.light || base.light, dark: mine.dark || base.dark, board: path(mine, mine.board), pieces: {}, effects: {} };
  for (const k in base.pieces) art.pieces[k] = mine.pieces && mine.pieces[k] ? path(mine, mine.pieces[k]) : path(base, base.pieces[k]);
  for (const k of ['mineW', 'mineB', 'ice']) art[k] = mine[k] ? path(mine, mine[k]) : path(base, base[k]);
  for (const set of [base, mine]) for (const k in set.effects || {}) {
    const e = set.effects[k]; art.effects[k] = { ...art.effects[k] };
    if (e.projectile) { art.effects[k].projectile = path(set, e.projectile); art.effects[k].heading = e.heading; }
    if (e.impact) art.effects[k].impact = { ...e.impact, sheet: path(set, e.impact.sheet) };
  }
  return art;
}
const make = (tag, cls, parent) => { const n = document.createElement(tag); n.className = cls; if (parent) parent.append(n); return n; };
const TITLE = ['', 'Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];

class Board {
  constructor(host, o = {}) {
    this.el = make('div', 'board', host); this.onTap = o.onTap; this.flip = !!o.flip; this.nodes = {}; this.squares = [];
    this.art = loadArt(o.art);
    this.grid = make('div', 'grid', this.el); this.tokens = make('div', 'layer', this.el); this.marks = make('div', 'layer', this.el); this.men = make('div', 'layer', this.el);
    this.over = make('div', 'layer', this.el);
    for (let i = 0; i < 64; i++) {
      const b = make(o.onTap ? 'button' : 'div', 'sq', this.grid);
      if (o.onTap) { b.type = 'button'; b.onclick = () => this.onTap(this.fromView(i)); }
      this.squares.push(b);
    }
    this.fx = new Effects(this); this.fx.mute = !!o.mute; this.dress(); this.preload();
  }
  /* load everything up front so the first explosion isn't blank */
  preload() { for (const k in this.art.effects) { const e = this.art.effects[k]; this.fx.pic(e.projectile); if (e.impact) this.fx.pic(e.impact.sheet); } }
  setArt(name) { this.art = loadArt(name); this.dress(); this.preload(); this.nodes = {}; this.men.textContent = ''; if (this.state) this.set(this.state); }
  dress() {
    const a = this.art; this.el.style.setProperty('--light', a.light); this.el.style.setProperty('--dark', a.dark);
    this.grid.style.backgroundImage = a.board ? `url("${a.board}")` : ''; this.grid.classList.toggle('picture', !!a.board);
    this.grid.style.transform = '';
    for (let i = 0; i < 64; i++) {
      const q = this.fromView(i), f = q & 7, r = q >> 3, b = this.squares[i];
      b.classList.toggle('dark', (f + r) % 2 === 0);
      b.dataset.file = i > 55 ? 'abcdefgh'[f] : ''; b.dataset.rank = i % 8 === 0 ? r + 1 : '';
    }
  }
  setFlip(f) { if (f !== this.flip) { this.flip = f; this.dress(); if (this.state) this.set(this.state); } }
  fromView(i) { const r = i >> 3, f = i & 7; return this.flip ? r * 8 + 7 - f : (7 - r) * 8 + f; }
  xy(q) { const f = q & 7, r = q >> 3; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  place(n, q) { const [x, y] = this.xy(q); n.style.transform = `translate(${x * 100}%,${y * 100}%)`; return n; }
  pieceSrc(p) { return this.art.pieces['wb'[E.side(p)] + E.LETTER[E.type(p)]]; }

  man(q, p) {
    const n = make('div', 'man', this.men); n.piece = p; n.img = make('img', '', n); n.img.src = this.pieceSrc(p); n.img.alt = ''; n.img.draggable = false;
    this.nodes[q] = n; return this.place(n, q);
  }
  /* draw a position straight away */
  set(s) {
    this.state = s;
    for (let q = 0; q < 64; q++) {
      let n = this.nodes[q];
      if (n && n.piece !== s[q]) { n.remove(); delete this.nodes[q]; n = null; }
      if (s[q]) { n = n || this.man(q, s[q]); this.place(n, q); this.extras(n, s, q); }
      const b = this.squares[this.flip ? (q >> 3) * 8 + 7 - (q & 7) : (7 - (q >> 3)) * 8 + (q & 7)];
      if (this.onTap) b.setAttribute('aria-label', E.name(q) + (s[q] ? ` ${E.side(s[q]) ? 'Black' : 'White'} ${TITLE[E.type(s[q])]}${s[E.FZ + q] ? ', frozen' : ''}` : '') + (s[E.MN + q] ? `, ${s[E.MN + q] === 2 ? 'Black' : 'White'} mine` : ''));
    }
    this.tokens.textContent = '';
    for (let q = 0; q < 64; q++) if (s[E.MN + q]) this.mine(q, s[E.MN + q] - 1);
  }
  mine(q, c) { const n = make('img', 'token', this.tokens); n.src = c ? this.art.mineB : this.art.mineW; n.alt = ''; n.dataset.q = q; return this.place(n, q); }
  extras(n, s, q) {
    n.querySelectorAll('.ice,.ammo,.cool').forEach(x => x.remove());
    if (s[E.FZ + q]) { const i = make('img', 'ice', n); i.src = this.art.ice; i.alt = ''; }
    if (E.type(s[q]) === E.N) {
      const left = s[E.RD + q] - s[E.COUNT + E.side(s[q])];
      if (s[E.AM + q]) { const a = make('span', 'ammo', n); const i = make('img', '', a); i.src = this.pieceSrc(s[E.AM + q]); i.alt = ''; }
      if (left > 0) make('span', 'cool', n).textContent = left;
    }
  }
  /* marks: [{q, kind}] ; kinds are CSS classes */
  mark(list) { this.marks.textContent = ''; this.over.textContent = ''; for (const m of list) this.place(make('span', 'mark ' + m.kind, /spot|last|check/.test(m.kind) ? this.marks : this.over), m.q); }

  /* raise the piece that is picked up */
  lift(q) { for (const k in this.nodes) this.nodes[k].classList.toggle('up', +k === q); }

  kill(q, how) {
    const n = this.nodes[q]; if (!n) return; delete this.nodes[q]; n.classList.add('gone', how);
    setTimeout(() => n.remove(), 480);
  }
  /* animate the events from engine.apply, then settle on the new position */
  async play(events, next) {
    for (let i = 0; i < events.length; i++) {
      const e = events[i], later = events.slice(i + 1);
      if (e.what === 'move') {
        const n = this.nodes[e.from]; if (!n) continue;
        const cap = later.find(x => x.what === 'capture'); n.classList.add('moving'); this.place(n, e.to); delete this.nodes[e.from];
        await wait(matchMedia('(prefers-reduced-motion: reduce)').matches ? 30 : 230);
        if (cap) { this.kill(cap.at, 'taken'); POWERS.capture(this.fx, cap); } else this.fx.say('move');
        n.classList.remove('moving'); this.nodes[e.to] = n;
      } else if (e.what === 'destroy') { this.kill(e.at, e.by); await wait(330); }
      else if (e.what === 'detonate') { this.tokens.querySelectorAll('.token').forEach(t => +t.dataset.q === e.at && t.remove()); POWERS.detonate(this.fx, e); this.kill(e.at, 'blown'); await wait(520); }
      else if (e.what === 'mine') { this.mine(e.at, e.side).classList.add('drop'); await wait(180); await POWERS.mine(this.fx, e); await wait(150); }
      else if (POWERS[e.what] && e.what !== 'capture') { await POWERS[e.what](this.fx, e); if (e.what === 'freeze' || e.what === 'thaw' || e.what === 'disarm') await wait(120); }
    }
    this.set(next);
  }
}
window.PowerChessBoard = Board;
})();
