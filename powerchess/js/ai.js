/* Power Chess computer player. choose(state, level, seenKeys) -> move.  Runs inside worker.js. */
(function (root) {
'use strict';
const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.PowerChess;
const { P, N, B, R, Q, K, FZ, AM, MN, TURN, LEFT, HALF } = E;

const LEVELS = {
  easy:   { depth: 1, ms: 300,  slip: 0.3, noise: 90 },
  medium: { depth: 2, ms: 900,  slip: 0,   noise: 25 },
  hard:   { depth: 6, ms: 2500, slip: 0,   noise: 4 },
};
const VALUE = [0, 100, 330, 350, 600, 900, 0];
const MATE = 100000;
const CENTRE = new Int8Array(64);
for (let q = 0; q < 64; q++) CENTRE[q] = 6 - Math.max(Math.abs((q & 7) * 2 - 7), Math.abs((q >> 3) * 2 - 7));

/* Score from the point of view of the side to move */
function evaluate(s) {
  let v = 0;
  for (let q = 0; q < 64; q++) {
    const p = s[q];
    if (p) {
      const t = p & 7, black = p >> 3, r = black ? 7 - (q >> 3) : q >> 3;
      let x = VALUE[t];
      if (t === P) x += r * r * 2 + CENTRE[q] * 2;
      else if (t === N || t === B) x += CENTRE[q] * 4 + (r ? 12 : 0);
      else if (t === Q) x += CENTRE[q];
      else if (t === K) x -= r * 10;
      if (t === N && s[AM + q]) x += 70;
      if (s[FZ + q]) x = x * 0.6;
      v += black ? -x : x;
    }
    const mine = s[MN + q];
    if (mine) {                                     // a mine is worth more near the enemy's camp
      const r = mine === 1 ? q >> 3 : 7 - (q >> 3);
      const x = 14 + (r > 2 && r < 7 ? 12 : 0) + CENTRE[q] * 2;
      v += mine === 1 ? x : -x;
    }
  }
  v += (s[LEFT] - s[LEFT + 1]) * 16;
  return (s[TURN] ? -v : v) + 25;
}

let stopAt = 0, nodes = 0;
const TIME_UP = {};
const worth = (s, m) => {
  if (m.kind === 'mine') return -20;
  if (m.kind === 'freeze') return VALUE[s[m.to] & 7] * 0.2;
  if (m.kind === 'move') {
    if (s[MN + m.to] === 2 - s[TURN] && (s[m.from] & 7) !== K) return VALUE[s[m.to] & 7] - VALUE[s[m.from] & 7] - 50;
    return (s[m.to] ? VALUE[s[m.to] & 7] * 10 - VALUE[s[m.from] & 7] : 0) + (m.promo ? VALUE[m.promo] : 0) + CENTRE[m.to];
  }
  return VALUE[s[m.to] & 7] * 10 + 200;             // powers destroy for free
};
const order = (s, list) => { for (const m of list) m.w = worth(s, m); return list.sort((a, b) => b.w - a.w); };
const loud = (s, m) => m.kind === 'rock' || m.kind === 'fire' || m.kind === 'spit' || m.kind === 'shatter' || (m.kind === 'move' && (s[m.to] || m.promo === Q));

function search(s, depth, a, b, ply) {
  if ((++nodes & 255) === 0 && Date.now() > stopAt) throw TIME_UP;
  const c = s[TURN], check = E.inCheck(s, c);
  if (check && ply < 12) depth = Math.max(depth, 1);
  if (s[HALF] >= 100) return 0;
  const quiet = depth <= 0;
  if (quiet) {
    const v = evaluate(s);
    if (v >= b || depth <= -4) return v;
    if (v > a) a = v;
  }
  let any = false;
  for (const m of order(s, E.pseudo(s, check ? 'king' : 'none'))) {
    if (quiet && !loud(s, m)) continue;
    const n = E.apply(s, m);
    if (E.inCheck(n, c)) continue;
    any = true;
    const v = -search(n, depth - 1, -b, -a, ply + 1);
    if (v > a) { a = v; if (a >= b) return a; }
  }
  if (!any && !quiet) {
    if (check) return -MATE + ply;
    if (!s[LEFT + c]) return 0;                     // stalemate; with a mine in hand there is nearly always a move
  }
  return a;
}

function choose(s, level, seen) {
  const L = typeof level === 'string' ? LEVELS[level] : level;
  let moves = E.legal(s);
  if (moves.length < 2) return moves[0];
  const c = s[TURN], check = E.inCheck(s, c);
  // Mines: every square when in check, otherwise a random handful so searching stays quick
  if (!check) {
    const mines = moves.filter(m => m.kind === 'mine' && (c ? m.to >> 3 < 6 : m.to >> 3 > 1)).sort(() => Math.random() - 0.5).slice(0, 8);
    moves = moves.filter(m => m.kind !== 'mine').concat(mines);
  }
  if (Math.random() < L.slip) {
    const any = moves.filter(m => m.kind !== 'mine' && s[MN + m.to] !== 2 - c);
    if (any.length) return any[Math.floor(Math.random() * any.length)];
  }
  order(s, moves);
  const jitter = new Map(moves.map(m => [m, Math.random() * L.noise]));
  stopAt = Date.now() + L.ms; nodes = 0;
  let best = moves[0];
  try {
    for (let d = 1; d <= L.depth; d++) {
      let a = -Infinity, pick = null; const scored = new Map();
      for (const m of moves) {
        const n = E.apply(s, m), j = jitter.get(m);
        let v = -search(n, d - 1, -Infinity, a === -Infinity ? Infinity : -(a - j), 1) + j;
        if (seen && seen.includes(E.key(n))) v -= 40; // don't shuffle back and forth
        scored.set(m, v);
        if (v > a) { a = v; pick = m; }
      }
      best = pick;
      moves.sort((x, y) => scored.get(y) - scored.get(x));
      if (a > MATE - 100) break;
    }
  } catch (e) { if (e !== TIME_UP) throw e; }
  return { kind: best.kind, from: best.from, to: best.to, promo: best.promo };
}

const api = { choose, evaluate, LEVELS };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PowerChessAI = api;
})(typeof self !== 'undefined' ? self : this);
