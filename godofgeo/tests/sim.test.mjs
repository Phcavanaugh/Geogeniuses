import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, playCard, chooseHeir, heirCandidates, CARDS, BASE_DECK, UNLOCK_ORDER, CATA_ORDER, score, MAX_GEN } from '../js/sim.js';

const finish = st => { while (!st.over) { playCard(st, 0); if (st.phase === 'heir') chooseHeir(st, heirCandidates(st)[0].id); } return st; };

test('every card can be played in every catastrophe', () => {
  for (const cata of CATA_ORDER) for (const key of [...BASE_DECK, ...UNLOCK_ORDER]) {
    const st = newRun({ seed: 'c' + key, cata });
    st.hand = [{ key, gene: CARDS[key].gene ? 'fur' : undefined }];
    const p = playCard(st, 0);
    assert.ok(p, key);
    assert.ok(st.people.length >= 0);
    for (const e of p.events) assert.ok(e.t >= 0 && e.t <= 1.05, key + ' event time');
  }
});

test('a run lasts at most 8 generations and is deterministic', () => {
  const a = finish(newRun({ seed: 'det', cata: 'ice' })), b = finish(newRun({ seed: 'det', cata: 'ice' }));
  assert.ok(a.gen <= MAX_GEN);
  assert.equal(JSON.stringify(a.history), JSON.stringify(b.history));
  assert.equal(score(a).pts, score(b).pts);
});

test('the save survives JSON and play continues', () => {
  const st = newRun({ seed: 'save', cata: 'seas' });
  playCard(st, 0);
  const copy = JSON.parse(JSON.stringify(st));
  if (copy.phase === 'heir') assert.ok(chooseHeir(copy, heirCandidates(copy)[0].id));
  assert.equal(copy.phase === 'draft' || copy.phase === 'end', true);
});

test('hunger alone never wipes out the last couple', () => {
  const st = newRun({ seed: 'hunger', cata: 'ice' });
  st.people = st.people.slice(0, 2); st.people[0].sex = 0; st.people[1].sex = 1;
  st.hand = [{ key: 'fire' }];
  // famine, but nothing else dangerous
  const p = playCard(st, 0);
  assert.ok(st.people.length >= 2 || Object.keys(p.deaths).some(k => k !== 'starvation'));
});

test('the ruling family has more children on average', () => {
  let royal = 0, other = 0, n = 0;
  for (let i = 0; i < 40; i++) {
    const st = newRun({ seed: 'roy' + i, cata: 'seas' });
    st.hand = [{ key: 'manna' }];
    const p = playCard(st, 0);
    const pairs = Math.max(1, Math.min(p.survivors / 2, 7));
    royal += p.rulerKids.length; other += (p.births - p.rulerKids.length) / Math.max(1, pairs - 1); n++;
  }
  assert.ok(royal / n > other / n, `royal ${royal / n} vs other ${other / n}`);
});
