/*
 * Power Chess animations. One function per power in POWERS below: each gets the
 * effects layer (fx) and what happened, and resolves when the hit lands.
 * If the art set supplies images for a power they are used instead of particles.
 */
(function () {
'use strict';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

class Effects {
  constructor(board) {
    this.board = board; this.bits = []; this.live = new Set(); this.pics = {};
    this.canvas = document.createElement('canvas'); this.canvas.className = 'fx';
    board.el.append(this.canvas); this.ctx = this.canvas.getContext('2d');
  }
  size() {
    const w = this.board.el.clientWidth, d = Math.min(devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * d)) this.canvas.width = this.canvas.height = Math.round(w * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0); this.w = w; this.cell = w / 8;
  }
  at(q) { const [x, y] = this.board.xy(q); return [(x + .5) * this.cell, (y + .5) * this.cell]; }
  say(kind) { if (!this.mute) Sound.play(kind); }
  pic(src) { if (!src) return null; return this.pics[src] || (this.pics[src] = Object.assign(new Image(), { src })); }
  run() {
    if (this.raf) return;
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(40, now - last) / 1000; last = now;
      this.size(); const c = this.ctx; c.clearRect(0, 0, this.w, this.w);
      for (const f of this.live) f(now, dt);
      this.bits = this.bits.filter(b => (b.age += dt) < b.life);
      for (const b of this.bits) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.a += b.spin * dt;
        const t = b.age / b.life; c.save(); c.globalAlpha = Math.min(1, 2 - 2 * t) * b.alpha; c.translate(b.x, b.y); c.rotate(b.a); c.fillStyle = b.color;
        const r = b.r * (b.grow ? 1 + t * b.grow : 1 - t * .6);
        if (b.shape === 'shard') { c.beginPath(); c.moveTo(0, -r * 1.6); c.lineTo(r * .7, r); c.lineTo(-r * .8, r * .5); c.fill(); }
        else if (b.shape === 'chip') c.fillRect(-r, -r * .7, r * 2, r * 1.4);
        else { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }
        c.restore();
      }
      this.raf = this.bits.length || this.live.size ? requestAnimationFrame(tick) : 0;
      if (!this.raf) c.clearRect(0, 0, this.w, this.w);
    };
    this.raf = requestAnimationFrame(tick);
  }
  /* throw a handful of particles outward from a square */
  burst(q, o) {
    if (calm()) return; this.size();
    const [x, y] = Array.isArray(q) ? q : this.at(q), u = this.cell;
    for (let i = 0; i < o.n; i++) {
      const a = o.angle === undefined ? rnd(0, 6.28) : o.angle + rnd(-o.spread, o.spread), v = rnd(.2, 1) * o.speed * u;
      this.bits.push({ x: x + rnd(-.2, .2) * u * (o.wide || 1), y: y + rnd(-.2, .2) * u * (o.wide || 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 0) * u, g: (o.gravity || 0) * u,
        r: rnd(.4, 1) * o.size * u, color: o.colors[Math.random() * o.colors.length | 0], life: rnd(.6, 1) * o.life, age: 0, a: rnd(0, 6), spin: rnd(-8, 8), shape: o.shape, grow: o.grow, alpha: o.alpha || 1 });
    }
    this.run();
  }
  /* move something from one square to another, calling draw(ctx, x, y, t) each frame */
  fly(from, to, ms, draw, arc) {
    this.size(); if (calm()) ms = 80;
    const [x1, y1] = this.at(from), [x2, y2] = this.at(to), t0 = performance.now();
    return new Promise(done => {
      let ended = false; const end = () => { if (!ended) { ended = true; this.live.delete(f); done(); } };
      const f = now => {
        const t = Math.max(0, Math.min(1, (now - t0) / ms));
        this.ctx.save(); draw(this.ctx, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * (arc || 0) * this.cell, t); this.ctx.restore();
        if (t >= 1) end();
      };
      this.live.add(f); this.run(); setTimeout(end, ms + 400);   // never hang if the tab is hidden
    });
  }
  image(src, from, to, ms, o = {}) {
    const im = this.pic(src); this.size(); const [ax, ay] = this.at(from), [bx, by] = this.at(to), angle = Math.atan2(by - ay, bx - ax);
    return this.fly(from, to, ms, (c, x, y, t) => {
      const s = this.cell * (o.size || .6) * (1 + Math.sin(t * Math.PI) * (o.swell || 0));
      c.translate(x, y); if (o.heading !== undefined) c.rotate(angle - o.heading * Math.PI / 180); else if (o.spin) c.rotate(t * o.spin);
      if (im.complete && im.naturalWidth) c.drawImage(im, -s / 2, -s / 2, s, s);
    }, o.arc);
  }
  shake(n) { if (!calm()) this.board.el.animate([0, 1, -1, .6, -.5, 0].map(k => ({ transform: `translate(${k * n}px,${-k * n * .6}px)` })), 260); }
  ring(q, color, ms = 420) {
    if (calm()) return; this.size(); const [x, y] = this.at(q);
    this.fly(q, q, ms, (c, _x, _y, t) => { c.globalAlpha = 1 - t; c.strokeStyle = color; c.lineWidth = this.cell * .12 * (1 - t) + 1; c.beginPath(); c.arc(x, y, this.cell * (.25 + t * .8), 0, 7); c.stroke(); });
  }
  /* custom art first; returns true if the set had its own hit animation */
  impact(kind, q) {
    const a = this.board.art.effects[kind], im = a && a.impact; if (!im) return false;
    const pic = this.pic(im.sheet); this.size(); const [x, y] = this.at(q), s = this.cell * (im.size || 1.5);
    this.fly(q, q, im.ms || 500, (c, _x, _y, t) => {
      if (!pic.complete || !pic.naturalWidth) return; const h = pic.naturalHeight, i = Math.min(im.frames - 1, t * im.frames | 0);
      c.drawImage(pic, i * h, 0, h, h, x - s / 2, y - s / 2, s, s);
    });
    return !im.particles;
  }
}

const dist = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
const own = (fx, kind) => (fx.board.art.effects[kind] || {}).projectile;
const FLAME = ['#ffd257', '#ff9c2f', '#ec5a24', '#b5321c'], ICE = ['#e9f8ff', '#a9dcf5', '#5fb0dc'], DUST = ['#8d8878', '#b7b19d', '#5d594c'];

const POWERS = {
  async rock(fx, e) {
    fx.say('throw');
    await fx.image(own(fx, 'rock'), e.from, e.to, 260 + 55 * dist(e.from, e.to), { arc: .5 + .12 * dist(e.from, e.to), spin: 9, swell: .5, size: .6 });
    fx.say('smash'); fx.shake(5);
    if (!fx.impact('rock', e.to)) { fx.burst(e.to, { n: 22, speed: 3.2, size: .1, life: .7, gravity: 6, lift: 1.4, colors: DUST, shape: 'chip' }); fx.burst(e.to, { n: 10, speed: .9, size: .2, life: .6, colors: ['#cfc8b4'], grow: 1.5, alpha: .5 }); }
  },
  async fire(fx, e) {
    fx.say('fire');
    if (own(fx, 'fire')) await fx.image(own(fx, 'fire'), e.from, e.to, 260, { size: .85, heading: fx.board.art.effects.fire.heading });
    else {
      fx.size(); const [x, y] = fx.at(e.from), [a, b] = fx.at(e.to), ang = Math.atan2(b - y, a - x);
      for (let i = 0; i < 7; i++) { fx.burst([x + (a - x) * .25, y + (b - y) * .25], { n: 7, speed: 3.4, angle: ang, spread: .3, size: .13, life: .45, colors: FLAME, grow: .8, wide: .5 }); await wait(38); }
    }
    if (!fx.impact('fire', e.to)) fx.burst(e.to, { n: 34, speed: .8, size: .15, life: .8, lift: 1.3, colors: FLAME, wide: 1.4 });
  },
  async spit(fx, e) {
    fx.say('throw');
    await fx.image(own(fx, 'spit') || fx.board.pieceSrc(e.ammo), e.from, e.to, 180 + 45 * dist(e.from, e.to), { spin: 14, size: .62 });
    fx.say('smash'); fx.shake(4);
    if (!fx.impact('spit', e.to)) { fx.ring(e.to, '#2f7a5a'); fx.burst(e.to, { n: 24, speed: 3, size: .08, life: .6, gravity: 4, colors: ['#3d9168', '#8fd0a8', '#fffdf6'] }); }
  },
  async freeze(fx, e) {
    fx.say('freeze');
    if (own(fx, 'freeze')) await fx.image(own(fx, 'freeze'), e.from, e.to, 320 + 30 * dist(e.from, e.to), { size: .85, heading: fx.board.art.effects.freeze.heading });
    else await beam(fx, e, '#5fb0dc', '#e9f8ff', 300);
    if (!fx.impact('freeze', e.to)) { fx.ring(e.to, '#5fb0dc'); fx.burst(e.to, { n: 18, speed: 1.1, size: .06, life: .8, colors: ICE, shape: 'shard' }); }
  },
  async shatter(fx, e) {
    fx.say('throw');
    if (own(fx, 'shatter')) await fx.image(own(fx, 'shatter'), e.from, e.to, 260 + 30 * dist(e.from, e.to), { size: .85, heading: fx.board.art.effects.shatter.heading });
    else await beam(fx, e, '#c4483d', '#ffe3dd', 220);
    fx.say('glass'); fx.shake(5);
    if (!fx.impact('shatter', e.to)) fx.burst(e.to, { n: 40, speed: 3.6, size: .11, life: .85, gravity: 6, lift: 1, colors: ICE, shape: 'shard' });
  },
  async detonate(fx, e) {
    fx.say('boom'); fx.shake(9);
    if (!fx.impact('detonate', e.at)) {
      fx.ring(e.at, '#ff9c2f', 500); fx.burst(e.at, { n: 38, speed: 4.2, size: .13, life: .6, colors: FLAME });
      fx.burst(e.at, { n: 16, speed: 1.4, size: .24, life: 1, lift: .6, colors: ['#4b4a44', '#7b776a'], grow: 1.4, alpha: .55 });
    }
  },
  async disarm(fx, e) { fx.say('click'); if (!fx.impact('disarm', e.at)) { fx.ring(e.at, '#2f7a5a'); fx.burst(e.at, { n: 12, speed: 1.6, size: .06, life: .6, colors: ['#2f7a5a', '#fffdf6'], shape: 'chip', gravity: 3 }); } },
  async capture(fx, e) { fx.say('take'); fx.impact('capture', e.at); },
  async thaw(fx, e) { fx.say('drip'); for (const q of e.squares) fx.burst(q, { n: 16, speed: .8, size: .06, life: .8, gravity: 4, colors: ICE, wide: 1.6 }); },
  async mine(fx, e) { fx.say('click'); fx.ring(e.at, '#2f7a5a'); },
  async promote(fx, e) { fx.say('drip'); fx.ring(e.at, '#d98a2b', 600); fx.burst(e.at, { n: 20, speed: 1.8, size: .06, life: .8, colors: ['#ffd257', '#fffdf6'], shape: 'shard' }); },
};
function beam(fx, e, outer, inner, ms) {
  const [x, y] = (fx.size(), fx.at(e.from));
  return fx.fly(e.from, e.to, ms, (c, a, b) => {
    c.lineCap = 'round';
    for (const [col, w, al] of [[outer, .3, .35], [outer, .16, .9], [inner, .06, 1]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w * fx.cell; c.beginPath(); c.moveTo(x, y); c.lineTo(a, b); c.stroke(); }
  });
}

/* Small built-in sounds, no audio files needed */
const Sound = {
  on: true, ctx: null,
  play(kind) {
    if (!this.on || !this.allowed) return;
    try {
      const c = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)()); if (c.state === 'suspended') c.resume();
      const noise = (len, f, f2, vol, type = 'lowpass') => {
        const b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; l.type = type; l.frequency.setValueAtTime(f, c.currentTime); l.frequency.exponentialRampToValueAtTime(f2, c.currentTime + len); g.gain.value = vol; s.connect(l).connect(g).connect(c.destination); s.start();
      };
      const tone = (f, f2, len, vol, type = 'sine', at = 0) => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len);
      };
      ({ move: () => { noise(.06, 900, 300, .35); tone(170, 110, .06, .15); },
        take: () => { noise(.1, 1600, 300, .5); tone(150, 70, .12, .25); },
        throw: () => noise(.3, 500, 2200, .15, 'bandpass'),
        smash: () => { noise(.35, 1800, 120, .7); tone(110, 45, .25, .4); },
        fire: () => noise(.6, 500, 1600, .45),
        boom: () => { noise(.8, 1400, 60, .9); tone(90, 30, .6, .6); },
        freeze: () => { tone(900, 2200, .35, .08); tone(1400, 3000, .4, .05, 'triangle', .06); },
        glass: () => { noise(.3, 6000, 2500, .35, 'highpass'); [2100, 2900, 3700].forEach((f, i) => tone(f, f * .8, .3, .06, 'triangle', i * .03)); },
        drip: () => [700, 1050].forEach((f, i) => tone(f, f * 1.3, .15, .1, 'sine', i * .09)),
        click: () => { tone(1200, 700, .05, .12, 'square'); tone(600, 500, .06, .1, 'square', .08); },
        end: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, .45, .12, 'triangle', i * .13)) }[kind] || (() => {}))();
    } catch (e) { /* sound is optional */ }
  },
};
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { Sound.allowed = true; }, { capture: true });

window.PowerChessEffects = { Effects, POWERS, Sound, wait };
})();
