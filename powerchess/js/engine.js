/*
 * Power Chess, a game by William Cavanaugh.
 * RULES ONLY. Nothing in this file knows about the screen.
 *
 * A position is one Int16Array so the computer player can copy it quickly:
 *   0-63     piece on each square (0 = empty). a1 = 0, h1 = 7, a8 = 56.
 *   64-127   1 if the piece there is frozen
 *   128-191  piece a Knight on that square has swallowed (0 = none)
 *   192-255  first team turn on which that Knight may spit again
 *   256-319  mine on that square (0 none, 1 White's, 2 Black's)
 *   320+     turn, en passant square, castling rights, and so on (see below)
 *
 * apply(state, move, events) returns the next position. If you pass an array
 * as `events`, it is filled with what happened ("rock", "destroy", "thaw"...).
 * The animations are driven entirely by that list.
 */
(function (root) {
'use strict';

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;           // black adds 8
const FZ = 64, AM = 128, RD = 192, MN = 256;
const TURN = 320, EP = 321, CASTLE = 322, LEFT = 323, COUNT = 325, KING = 327,
      SHOT = 329 /* per side: pawn square, target square */, HALF = 333, SIZE = 334;

const MINES_PER_KING = 5, FREEZE_RANGE = 5, SPIT_EVERY = 3;

const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]; // first four are straight
const RAYS = [], JUMPS = [];
for (let s = 0; s < 64; s++) {
  const f = s & 7, r = s >> 3;
  RAYS.push(DIRS.map(([df, dr]) => {
    const out = [];
    for (let x = f + df, y = r + dr; x >= 0 && x < 8 && y >= 0 && y < 8; x += df, y += dr) out.push(y * 8 + x);
    return out;
  }));
  JUMPS.push([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
    .map(([a, b]) => [f + a, r + b]).filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8).map(([x, y]) => y * 8 + x));
}

const type = p => p & 7, side = p => p >> 3;
const name = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
const square = n => 'abcdefgh'.indexOf(n[0]) + (n[1] - 1) * 8;
const LETTER = ' PNBRQK';

function empty() {
  const s = new Int16Array(SIZE);
  s[EP] = s[KING] = s[KING + 1] = -1;
  s[LEFT] = s[LEFT + 1] = MINES_PER_KING;
  for (let i = 0; i < 4; i++) s[SHOT + i] = -1;
  return s;
}
function start() {
  const s = empty();
  [R, N, B, Q, K, B, N, R].forEach((p, f) => { s[f] = p; s[8 + f] = P; s[48 + f] = P + 8; s[56 + f] = p + 8; });
  s[KING] = 4; s[KING + 1] = 60; s[CASTLE] = 15;
  return s;
}
/* position({pieces:{e1:'wK',c3:'wN'}, mines:{d5:'b'}, frozen:['e7'], ammo:{c3:'bP'}, turn:'b'}) for examples and tests */
function position(o) {
  const s = empty();
  for (const n in o.pieces) {
    const q = square(n), c = o.pieces[n][0] === 'b' ? 1 : 0, t = LETTER.indexOf(o.pieces[n][1]);
    s[q] = t + 8 * c; if (t === K) s[KING + c] = q;
  }
  for (const n in o.mines || {}) s[MN + square(n)] = o.mines[n] === 'b' ? 2 : 1;
  for (const n of o.frozen || []) s[FZ + square(n)] = 1;
  for (const n in o.ammo || {}) s[AM + square(n)] = LETTER.indexOf(o.ammo[n][1]) + (o.ammo[n][0] === 'b' ? 8 : 0);
  if (o.turn === 'b') s[TURN] = 1;
  if (o.castle) s[CASTLE] = o.castle;
  if (o.left) { s[LEFT] = o.left[0]; s[LEFT + 1] = o.left[1]; }
  return s;
}

/* Rocks fly over the thrower's own pieces, as in William's rulebook. For 22-25 Dec 2026 they needed a clear
   line instead; clearLineLegal() switches this off briefly so games from those days still open. */
let overFriends = true;

/* Could side `by` destroy a King standing on square q on its next turn?
   Counts normal captures, rocks, fire and a loaded, ready Knight's spit. */
function attacked(s, q, by) {
  const foeMine = 2 - by;                       // mine belonging to the King's side stops an attacker's path
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[q][d];
    let mined = false;
    for (let i = 0; i < ray.length; i++) {
      const x = ray[i], p = s[x];
      if (p) {                                  // the nearest piece in each direction has a clear line
        if (side(p) === by && !s[FZ + x]) {
          const t = type(p);
          if (t === R && d < 4) return true;    // a rock flies over mines, so they don't help here
          if (i === 0 && t === B) return true;  // fire
          if (!mined && (t === Q || (t === B && d > 3))) return true;
          if (t === N && s[AM + x] && s[COUNT + by] >= s[RD + x]) return true;
          if (i === 0 && (t === K || (t === P && d > 3 && (by ? x > q : x < q)))) return true;
        }
        // Behind it, only a Rook still counts: its rock flies over its own side
        if (overFriends && d < 4 && side(p) === by)
          for (let j = i + 1; j < ray.length; j++) {
            const y = ray[j]; if (!s[y]) continue;
            if (side(s[y]) !== by) break;
            if (type(s[y]) === R && !s[FZ + y]) return true;
          }
        break;
      }
      if (s[MN + x] === foeMine) mined = true;
    }
  }
  for (const x of JUMPS[q]) { const p = s[x]; if (p && type(p) === N && side(p) === by && !s[FZ + x]) return true; }
  return false;
}
const inCheck = (s, c) => s[KING + c] >= 0 && attacked(s, s[KING + c], 1 - c);

/* Every move the pieces could make, before asking whether the King is left in check.
   Move kinds: move, rock, fire, spit, mine, freeze, shatter.
   mines: 'all' | 'king' (only squares in line with the King, enough to block a check) | 'none' */
function pseudo(s, mines) {
  const c = s[TURN], out = [], theirMine = 2 - c;
  const add = (kind, from, to, promo) => out.push({ kind, from, to, promo: promo || 0 });
  for (let q = 0; q < 64; q++) {
    const p = s[q];
    if (!p || side(p) !== c || s[FZ + q]) continue;
    const t = type(p), rays = RAYS[q];
    const enemy = x => s[x] && side(s[x]) !== c && type(s[x]) !== K;
    const free = x => !s[x] || enemy(x);

    if (t === N) for (const x of JUMPS[q]) if (free(x)) add('move', q, x);
    if (t === B || t === R || t === Q)
      for (let d = t === B ? 4 : 0; d < (t === R ? 4 : 8); d++)
        for (const x of rays[d]) {
          if (free(x)) add('move', q, x);
          if (s[x] || s[MN + x] === theirMine) break;        // travelling further would set the mine off here anyway
        }
    if (t === K) {
      for (let d = 0; d < 8; d++) { const x = rays[d][0]; if (x !== undefined && free(x)) add('move', q, x); }
      castles(s, c, q, add);
    }
    if (t === P) {
      const up = c ? -8 : 8, last = c ? 0 : 7, home = c ? 6 : 1, one = q + up;
      const go = x => {
        if (x >> 3 === last && s[MN + x] !== theirMine) for (const k of [Q, R, B, N]) add('move', q, x, k);
        else add('move', q, x);
      };
      if (one >= 0 && one < 64) {
        if (!s[one]) {
          go(one);
          if (q >> 3 === home && !s[one + up] && s[MN + one] !== theirMine) add('move', q, one + up);
        }
        for (const df of [-1, 1]) {
          const f = (q & 7) + df; if (f < 0 || f > 7) continue;
          const x = one + df;
          if (enemy(x) || (x === s[EP] && !s[x])) go(x);
        }
        // Freeze: first piece straight ahead, within five squares, and not a King
        const ray = rays[c ? 1 : 0];
        for (let i = 0; i < ray.length && i < FREEZE_RANGE; i++) {
          const x = ray[i];
          if (s[x]) { if (enemy(x) && !s[FZ + x]) add('freeze', q, x); break; }
        }
        // Shatter: the same Pawn, the same target, on the very next turn
        if (s[SHOT + 2 * c] === q) {
          const x = s[SHOT + 2 * c + 1];
          for (const y of ray) if (s[y]) { if (y === x && s[FZ + x] && enemy(x)) add('shatter', q, x); break; }
        }
      }
    }
    if (t === R) for (let d = 0; d < 4; d++) for (const x of rays[d]) {
      if (!s[x] || (overFriends && side(s[x]) === c)) continue; // over empty squares and friends
      if (enemy(x)) add('rock', q, x);
      break;
    }
    if (t === B) for (let d = 0; d < 8; d++) { const x = rays[d][0]; if (x !== undefined && enemy(x)) add('fire', q, x); }
    if (t === N && s[AM + q] && s[COUNT + c] >= s[RD + q])
      for (let d = 0; d < 8; d++) for (const x of rays[d]) if (s[x]) { if (enemy(x)) add('spit', q, x); break; }
  }
  const k = s[KING + c];
  if (k >= 0 && s[LEFT + c] > 0 && mines !== 'none') {
    if (mines === 'king') { for (const ray of RAYS[k]) for (const x of ray) { if (s[x]) break; if (!s[MN + x]) add('mine', k, x); } }
    else for (let x = 0; x < 64; x++) if (!s[x] && !s[MN + x]) add('mine', k, x);
  }
  return out;
}
function castles(s, c, q, add) {
  const home = c ? 60 : 4, rights = s[CASTLE] >> (2 * c) & 3;
  if (q !== home || !rights || attacked(s, q, 1 - c)) return;
  const rook = x => s[x] === R + 8 * c && !s[FZ + x];
  if (rights & 1 && rook(home + 3) && !s[home + 1] && !s[home + 2] && !attacked(s, home + 1, 1 - c)) add('move', q, home + 2);
  if (rights & 2 && rook(home - 4) && !s[home - 1] && !s[home - 2] && !s[home - 3] && !attacked(s, home - 1, 1 - c)) add('move', q, home - 2);
}

function clear(s, q) { s[q] = s[FZ + q] = s[AM + q] = s[RD + q] = 0; }
function shift(s, a, b) { for (const o of [0, FZ, AM, RD]) { s[b + o] = s[a + o]; s[a + o] = 0; } }

function apply(prev, m, ev) {
  const s = prev.slice(), c = s[TURN], { kind, from, to } = m, theirMine = 2 - c;
  const say = ev ? (what, o) => ev.push(Object.assign({ what }, o)) : () => {};
  const lose = q => {                                        // remove a piece, and any castling right that went with it
    if (q === 0) s[CASTLE] &= ~2; else if (q === 7) s[CASTLE] &= ~1;
    else if (q === 56) s[CASTLE] &= ~8; else if (q === 63) s[CASTLE] &= ~4;
    clear(s, q);
  };
  s[EP] = -1; s[HALF]++;
  s[SHOT + 2 * c] = s[SHOT + 2 * c + 1] = -1;                // last turn's shatter chance ends now

  if (kind === 'move') {
    const p = s[from], t = type(p);
    let hit = s[to], hitAt = to;
    if (t === P && to === prev[EP] && !hit && (from & 7) !== (to & 7)) { hitAt = to + (c ? 8 : -8); hit = s[hitAt]; }
    say('move', { from, to, piece: p });
    if (hit) { say('capture', { at: hitAt, piece: hit }); lose(hitAt); }
    if (t === R) s[CASTLE] &= ~({ 0: 2, 7: 1, 56: 8, 63: 4 }[from] || 0);
    shift(s, from, to);
    if (t === K) { s[KING + c] = to; s[CASTLE] &= c ? 3 : 12; }
    if (t === P || hit) s[HALF] = 0;

    if (s[MN + to] === theirMine) {
      s[MN + to] = 0; s[HALF] = 0;
      if (t === K) say('disarm', { at: to });
      else { say('detonate', { at: to, piece: p }); lose(to); }
    }
    if (s[to]) {
      if (hit && t === N) {
        if (!s[AM + to]) { s[AM + to] = hit; say('swallow', { at: to, piece: hit }); }
      }
      if (m.promo) { s[to] = m.promo + 8 * c; say('promote', { at: to, piece: s[to] }); }
      if (t === P && Math.abs(to - from) === 16) s[EP] = (from + to) / 2;
    }
    if (t === K && Math.abs(to - from) === 2) {              // castling: bring the Rook across
      const a = to > from ? from + 3 : from - 4, b = (from + to) / 2, step = a > b ? -1 : 1;
      let stop = a; do stop += step; while (stop !== b && s[MN + stop] !== theirMine);
      say('move', { from: a, to: stop, piece: s[a], castle: true });
      shift(s, a, stop);
      if (s[MN + stop] === theirMine) { say('detonate', { at: stop, piece: s[stop] }); s[MN + stop] = 0; clear(s, stop); }
    }
    if (hit) {                                               // a capture frees every frozen friend
      const free = [];
      for (let q = 0; q < 64; q++) if (s[FZ + q] && side(s[q]) === c) { s[FZ + q] = 0; free.push(q); }
      if (free.length) { say('thaw', { squares: free }); s[SHOT + 2 - 2 * c] = s[SHOT + 3 - 2 * c] = -1; }
    }
  } else if (kind === 'mine') {
    s[MN + to] = c + 1; s[LEFT + c]--; s[HALF] = 0;
    say('mine', { from, at: to, side: c });
  } else if (kind === 'freeze') {
    s[FZ + to] = 1; s[SHOT + 2 * c] = from; s[SHOT + 2 * c + 1] = to;
    say('freeze', { from, to, piece: s[to] });
  } else {                                                   // rock, fire, spit, shatter
    say(kind, { from, to, piece: s[from], ammo: s[AM + from] });
    if (kind === 'spit') { s[AM + from] = 0; s[RD + from] = s[COUNT + c] + SPIT_EVERY; }
    say('destroy', { at: to, piece: s[to], by: kind });
    lose(to); s[HALF] = 0;
  }
  s[COUNT + c]++;
  s[TURN] = 1 - c;
  return s;
}

function legal(s, mines) {
  const c = s[TURN];
  return pseudo(s, mines || 'all').filter(m => !inCheck(apply(s, m), c));
}
function clearLineLegal(s, m) {
  overFriends = false;
  try { return legal(s).some(x => same(x, m)); } finally { overFriends = true; }
}
/* Text that is identical for two positions only if they really are the same position. */
function key(s) {
  let k = Array.prototype.slice.call(s, 0, RD).join();
  for (let q = 0; q < 64; q++) if (type(s[q]) === N) k += '|' + Math.max(0, s[RD + q] - s[COUNT + side(s[q])]);
  return k + '/' + Array.prototype.slice.call(s, MN, COUNT).join() + '/' + Array.prototype.slice.call(s, SHOT, HALF).join();
}
/* seen: how many times this position has now occurred */
function status(s, seen) {
  const c = s[TURN], check = inCheck(s, c);
  // Look for any legal reply; mines last because there are so many
  let any = pseudo(s, 'none').some(m => !inCheck(apply(s, m), c)) || pseudo(s, 'all').some(m => m.kind === 'mine' && !inCheck(apply(s, m), c));
  if (!any) return check ? { over: true, winner: 1 - c, why: 'checkmate', check } : { over: true, winner: -1, why: 'stalemate', check };
  if ((seen || 0) >= 3) return { over: true, winner: -1, why: 'the same position came up three times', check };
  if (s[HALF] >= 100) return { over: true, winner: -1, why: 'fifty turns each with nothing captured or destroyed', check };
  let pieces = 0; for (let q = 0; q < 64; q++) if (s[q]) pieces++;
  if (pieces === 2) return { over: true, winner: -1, why: 'only the Kings are left', check };
  return { over: false, check };
}

/* Moves as text: three characters each, used for saved games and share links. */
const KINDS = ['move', 'rock', 'fire', 'spit', 'mine', 'freeze', 'shatter'];
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function pack(m) { return ABC[KINDS.indexOf(m.kind) * 8 + (m.promo || 0)] + ABC[m.from] + ABC[m.to]; }
function unpack(t) {
  const out = [];
  for (let i = 0; i + 2 < t.length; i += 3) {
    const a = ABC.indexOf(t[i]);
    out.push({ kind: KINDS[a >> 3], promo: a & 7, from: ABC.indexOf(t[i + 1]), to: ABC.indexOf(t[i + 2]) });
  }
  return out;
}
const same = (a, b) => a.kind === b.kind && a.from === b.from && a.to === b.to && (a.promo || 0) === (b.promo || 0);

function describe(s, m) {
  const L = type(s[m.from]) === P ? '' : LETTER[type(s[m.from])], a = name(m.from), b = name(m.to);
  if (m.kind === 'move') {
    if (type(s[m.from]) === K && Math.abs(m.from - m.to) === 2) return m.to > m.from ? 'O-O' : 'O-O-O';
    const hit = s[m.to] || (type(s[m.from]) === P && (m.from & 7) !== (m.to & 7));
    const boom = s[MN + m.to] === 2 - s[TURN] ? (type(s[m.from]) === K ? ' disarm' : ' boom') : '';
    return L + a + (hit ? 'x' : '-') + b + (m.promo ? '=' + LETTER[m.promo] : '') + boom;
  }
  if (m.kind === 'mine') return 'Mine ' + b;
  return { rock: 'Rock', fire: 'Fire', spit: 'Spit', freeze: 'Freeze', shatter: 'Shatter' }[m.kind] + ' ' + a + '>' + b;
}

const api = { P, N, B, R, Q, K, FZ, AM, RD, MN, TURN, EP, CASTLE, LEFT, COUNT, KING, SHOT, HALF, RAYS, JUMPS, LETTER,
  MINES_PER_KING, SPIT_EVERY, type, side, name, square, start, position, attacked, inCheck, clearLineLegal, pseudo, legal, apply, key, status, pack, unpack, same, describe };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PowerChess = api;
})(typeof self !== 'undefined' ? self : this);
