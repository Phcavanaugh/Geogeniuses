/* node powerchess/tests/rules.test.js : checks the engine against William's rulebook, page by page. */
const E = require('../js/engine.js'), A = require('assert');
const sq = E.square;
let n = 0; const test = (t, f) => { f(); n++; console.log('ok  ' + t); };
const can = (s, kind, a, b, promo) => E.legal(s).some(m => m.kind === kind && m.from === sq(a) && m.to === sq(b) && (promo === undefined || m.promo === promo));
const go = (s, kind, a, b, promo) => {
  const m = E.legal(s).find(m => m.kind === kind && m.from === sq(a) && m.to === sq(b) && (!promo || m.promo === promo));
  A(m, `${kind} ${a}-${b} should be legal`); const ev = []; const r = E.apply(s, m, ev); r.ev = ev.map(e => e.what); return r;
};
const pos = (pieces, o = {}) => E.position({ pieces, ...o });
const has = (s, a) => s[sq(a)];

test('p2 standard setup, 20 ordinary first moves plus powers', () => {
  const s = E.start(), l = E.legal(s), k = t => l.filter(m => m.kind === t).length;
  A.equal(k('move'), 20); A.equal(k('mine'), 32); A.equal(k('freeze'), 8); A.equal(k('rock'), 2); A.equal(k('fire') + k('spit') + k('shatter'), 0);
});
test('ordinary chess is intact (move counts match standard chess when powers are off)', () => {
  // Count positions using only "move" actions and ordinary attacks: opening has no power checks for 3 plies
  const perft = (s, d) => d ? E.legal(s, 'none').filter(m => m.kind === 'move').reduce((t, m) => t + perft(E.apply(s, m), d - 1), 0) : 1;
  A.equal(perft(E.start(), 1), 20); A.equal(perft(E.start(), 2), 400); A.equal(perft(E.start(), 3), 8902);
});
test('p3 Rook a4 throws over d4, destroys g4, nobody moves', () => {
  let s = go(pos({ a4: 'wR', d4: 'wP', g4: 'bN', e1: 'wK', h8: 'bK' }), 'rock', 'a4', 'g4');
  A(!has(s, 'g4') && has(s, 'a4') && has(s, 'd4'));
});
test('games from the clear-line days (22-25 Dec 2026) still open', () => {
  const s = pos({ d1: 'wK', h2: 'wP', e8: 'bR', e7: 'bP', h8: 'bK' }), m = { kind: 'move', from: sq('d1'), to: sq('e1') };
  A(!can(s, 'move', 'd1', 'e1')); A(E.clearLineLegal(s, m)); A(!can(s, 'move', 'd1', 'e1'));
});
test('p3 only the first enemy in line, never diagonally', () => {
  const s = pos({ a4: 'wR', d4: 'bP', g4: 'bN', d7: 'bN', e1: 'wK', h8: 'bK' });
  A(can(s, 'rock', 'a4', 'd4') && !can(s, 'rock', 'a4', 'g4') && !can(s, 'rock', 'a4', 'd7'));
});
test('p4 Bishop d4 may burn e4 or c5 but not g6; stays put; one target', () => {
  let s = pos({ d4: 'wB', c5: 'bP', e4: 'bR', g6: 'bQ', a1: 'wK', a8: 'bK' });
  A(can(s, 'fire', 'd4', 'e4') && can(s, 'fire', 'd4', 'c5') && !can(s, 'fire', 'd4', 'g6'));
  s = go(s, 'fire', 'd4', 'e4'); A(has(s, 'd4') && !has(s, 'e4') && has(s, 'c5'));
});
test('p5 Knight swallows c3 then spits at g7', () => {
  let s = pos({ b1: 'wN', c3: 'bP', g7: 'bR', a2: 'wK', a8: 'bK', a7: 'bP' });
  A(!E.legal(s).some(m => m.kind === 'spit'));
  s = go(s, 'move', 'b1', 'c3'); A.equal(s[E.AM + sq('c3')], 9); A(s.ev.includes('swallow'));
  s = go(s, 'move', 'a7', 'a6');
  s = go(s, 'spit', 'c3', 'g7'); A(!has(s, 'g7') && has(s, 'c3') && !s[E.AM + sq('c3')]);
});
test('p5 spits on turns 1 and 4, not 2 or 3, even if reloaded', () => {
  let s = pos({ c3: 'wN', c8: 'bR', e4: 'bP', h4: 'bP', a2: 'wK', h8: 'bK', h7: 'bP' }, { ammo: { c3: 'bP' } });
  s = go(s, 'spit', 'c3', 'c8'); s = go(s, 'move', 'h8', 'g8');      // turn 1
  s = go(s, 'move', 'c3', 'e4'); s = go(s, 'move', 'g8', 'h8');      // turn 2, reloads
  A(s[E.AM + sq('e4')] && !can(s, 'spit', 'e4', 'h4'));              // turn 3: still waiting
  s = go(s, 'move', 'a2', 'a3'); s = go(s, 'move', 'h8', 'g8');
  A(can(s, 'spit', 'e4', 'h4'));                                     // turn 4
});
test('p5 a loaded Knight can still capture but keeps its first swallow', () => {
  let s = go(pos({ b1: 'wN', c3: 'bR', a1: 'wK', h8: 'bK' }, { ammo: { b1: 'bP' } }), 'move', 'b1', 'c3');
  A.equal(s[E.AM + sq('c3')], 9);
});
test('p6 mine destroys a Rook travelling through', () => {
  let s = pos({ d8: 'bR', e1: 'wK', h8: 'bK' }, { mines: { d5: 'w' }, turn: 'b' });
  A(can(s, 'move', 'd8', 'd6') && !can(s, 'move', 'd8', 'd4'));
  s = go(s, 'move', 'd8', 'd5'); A(!has(s, 'd5') && !s[E.MN + sq('d5')] && s.ev.includes('detonate'));
});
test('p6 enemy King disarms; friends are safe; Knights jump over', () => {
  let s = go(pos({ c5: 'bK', e1: 'wK', h7: 'bP' }, { mines: { d5: 'w' }, turn: 'b' }), 'move', 'c5', 'd5');
  A(has(s, 'd5') && !s[E.MN + sq('d5')] && s.ev.includes('disarm'));
  s = pos({ d1: 'wR', e1: 'wK', h8: 'bK' }, { mines: { d5: 'w' } }); A(can(s, 'move', 'd1', 'd8'));
  s = go(pos({ b1: 'wN', e1: 'wK', h8: 'bK' }, { mines: { b2: 'b', b3: 'b', c2: 'b' } }), 'move', 'b1', 'c3'); A(has(s, 'c3'));
  s = go(pos({ b1: 'wN', e1: 'wK', h8: 'bK' }, { mines: { c3: 'b' } }), 'move', 'b1', 'c3'); A(!has(s, 'c3'));
});
test('p6 five mines per King, only on unoccupied squares', () => {
  let s = pos({ e1: 'wK', h8: 'bK', a2: 'wP' }, { left: [1, 5] });
  A(!can(s, 'mine', 'e1', 'a2')); s = go(s, 'mine', 'e1', 'd5'); s = go(s, 'move', 'h8', 'g8');
  A(!E.legal(s).some(m => m.kind === 'mine'));
});
test('p7 Pawn freezes five ahead, not six, not through pieces', () => {
  A(can(pos({ e2: 'wP', e7: 'bQ', a1: 'wK', h8: 'bK' }), 'freeze', 'e2', 'e7'));
  A(!can(pos({ e2: 'wP', e8: 'bQ', a1: 'wK', h7: 'bK', e1: 'wR' }), 'freeze', 'e2', 'e8'));
  A(!can(pos({ e2: 'wP', e4: 'wN', e7: 'bN', a1: 'wK', h8: 'bK' }), 'freeze', 'e2', 'e7'));
});
test('p7 shatter next turn; frozen piece cannot act; chance expires', () => {
  let f = go(pos({ e2: 'wP', e7: 'bQ', a1: 'wK', h8: 'bK' }), 'freeze', 'e2', 'e7');
  A(!E.legal(f).some(m => m.from === sq('e7')));
  let s = go(f, 'move', 'h8', 'h7');
  let x = go(s, 'shatter', 'e2', 'e7'); A(!has(x, 'e7') && has(x, 'e2'));
  s = go(s, 'move', 'a1', 'b1'); s = go(s, 'move', 'h7', 'h8');
  A(!can(s, 'shatter', 'e2', 'e7') && s[E.FZ + sq('e7')]);
});
test('p7 a capture thaws the whole team; a power kill does not', () => {
  const o = { turn: 'b', frozen: ['e7', 'g7'] };
  let s = go(pos({ e7: 'bQ', g7: 'bN', c5: 'bB', d4: 'wP', b6: 'wP', a1: 'wK', h8: 'bK' }, o), 'move', 'c5', 'b6');
  A(!s[E.FZ + sq('e7')] && !s[E.FZ + sq('g7')]);
  s = go(pos({ e7: 'bQ', g7: 'bN', c5: 'bB', d4: 'wP', b6: 'wP', a1: 'wK', h8: 'bK' }, o), 'fire', 'c5', 'b6');
  A(s[E.FZ + sq('e7')]);
});
test('p8 powers give check: rock over a friend but not over an enemy, fire, spit', () => {
  A(E.inCheck(pos({ e1: 'wR', e8: 'bK', a1: 'wK' }), 1)); A(E.inCheck(pos({ e1: 'wR', e3: 'wN', e4: 'wP', e8: 'bK', a1: 'wK' }), 1));
  A(!E.inCheck(pos({ e1: 'wR', e4: 'wP', e8: 'bK', a1: 'wK' }, { frozen: ['e1'] }), 1)); A(!E.inCheck(pos({ e1: 'wR', e3: 'bN', e4: 'wP', e8: 'bK', a1: 'wK' }), 1));
  A(!E.inCheck(pos({ e1: 'wR', e4: 'bP', e8: 'bK', a1: 'wK' }), 1));
  A(E.inCheck(pos({ e7: 'wB', e8: 'bK', a1: 'wK' }), 1));
  A(E.inCheck(pos({ e4: 'wN', e8: 'bK', a1: 'wK' }, { ammo: { e4: 'bP' } }), 1));
  A(!E.inCheck(pos({ e4: 'wN', e8: 'bK', a1: 'wK' }), 1));
});
test('p8 frozen pieces give no check, and freezing the attacker is an escape', () => {
  A(!E.inCheck(pos({ e1: 'wQ', e8: 'bK', a1: 'wK' }, { frozen: ['e1'] }), 1));
  const s = pos({ e2: 'wQ', a7: 'bP', e8: 'bK', e6: 'bN', h5: 'wQ', h7: 'bP', a1: 'wK' }, { turn: 'b' });
  A(E.inCheck(s, 1) && can(s, 'freeze', 'h7', 'h5'));
});
test('p8 a mine in the way blocks a Queen but not a rock', () => {
  A(!E.inCheck(pos({ e1: 'wQ', e8: 'bK', a1: 'wK' }, { mines: { e5: 'b' } }), 1));
  A(E.inCheck(pos({ e1: 'wR', e8: 'bK', a1: 'wK' }, { mines: { e5: 'b' } }), 1));
});
test('p8 Kings cannot be frozen or targeted', () => {
  const s = pos({ e2: 'wP', e5: 'bK', a5: 'wB', a1: 'wK' }); A(!E.legal(s).some(m => m.to === sq('e5')));
});
test('p8 checkmate and stalemate', () => {
  let s = pos({ h8: 'bK', g7: 'bP', h7: 'bP', g8: 'bN', a1: 'wK', h1: 'wR', h2: 'wR', f7: 'wB' }, { turn: 'b', left: [5, 0] });
  A.equal(E.status(s).over, false);
  s = pos({ a8: 'bK', a1: 'wR', b1: 'wR', h1: 'wK' }, { turn: 'b' }); const r = E.status(s); A.equal(r.why, 'checkmate'); A.equal(r.winner, 0);
  s = pos({ a8: 'bK', b6: 'wQ', h1: 'wK' }, { turn: 'b', left: [5, 0] }); A.equal(E.status(s).why, 'stalemate');
  s = pos({ a8: 'bK', b6: 'wQ', h1: 'wK' }, { turn: 'b', left: [5, 1] }); A.equal(E.status(s).over, false); // laying a mine is a move
});
test('castling, blocked by a rock line, and Rook meets a mine', () => {
  let s = pos({ e1: 'wK', h1: 'wR', a8: 'bK' }, { castle: 1 }); let t = go(s, 'move', 'e1', 'g1'); A(has(t, 'f1') === E.R);
  A(!can(pos({ e1: 'wK', h1: 'wR', f8: 'bR', a8: 'bK' }, { castle: 1 }), 'move', 'e1', 'g1'));
  A(!can(pos({ e1: 'wK', h1: 'wR', f8: 'bR', f7: 'bP', a8: 'bK' }, { castle: 1 }), 'move', 'e1', 'g1'));
  t = go(pos({ e1: 'wK', h1: 'wR', a8: 'bK' }, { castle: 1, mines: { f1: 'b' } }), 'move', 'e1', 'g1'); A(!has(t, 'f1') && has(t, 'g1'));
});
test('en passant and promotion', () => {
  let s = pos({ e5: 'wP', d7: 'bP', a1: 'wK', h8: 'bK' }, { turn: 'b' }); s = go(s, 'move', 'd7', 'd5'); s = go(s, 'move', 'e5', 'd6'); A(!has(s, 'd5') && has(s, 'd6'));
  s = go(pos({ b7: 'wP', a1: 'wK', h7: 'bK' }), 'move', 'b7', 'b8', E.N); A.equal(has(s, 'b8'), E.N);
});
test('saved-game text round trip over random games; Kings always survive', () => {
  for (let g = 0; g < 60; g++) {
    let s = E.start(), t = '';
    for (let i = 0; i < 160; i++) {
      let l = E.legal(s); if (!l.length) break; if (Math.random() < .85) { const f = l.filter(m => m.kind !== 'mine'); if (f.length) l = f; }
      const m = l[Math.random() * l.length | 0]; A(E.same(E.unpack(E.pack(m))[0], m)); t += E.pack(m); s = E.apply(s, m);
      for (const c of [0, 1]) A.equal(s[s[E.KING + c]], E.K + 8 * c);
      for (let q = 0; q < 64; q++) A(s[q] || !(s[64 + q] || s[128 + q] || s[192 + q]), 'no ghosts on empty squares');
    }
    let r = E.start(); for (const m of E.unpack(t)) { A(E.legal(r).some(x => E.same(x, m))); r = E.apply(r, m); } A.deepEqual(r, s);
  }
});
console.log(`\n${n} rule checks passed`);
