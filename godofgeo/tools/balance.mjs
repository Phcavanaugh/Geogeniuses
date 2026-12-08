// Autoplay many runs. node tools/balance.mjs [runs=200]
import { newRun, playCard, chooseHeir, heirCandidates, score, CATA_ORDER, envFor, GENES, avgGenes, MAX_GEN, CATASTROPHES } from '../js/sim.js';
const N = +(process.argv[2] || 200);
const clone = st => JSON.parse(JSON.stringify(st));
const finalEnv = st => CATASTROPHES[st.cata].env(MAX_GEN);
// how well would these people do at the end of the run
function readiness(st) {
  const e = finalEnv(st), a = avgGenes(st.people);
  const ins = (0.6 * a.fur + 0.4 * a.size) / 100, cool = 1 - (0.55 * a.fur + 0.45 * a.size) / 100, def = (0.4 * a.legs + 0.35 * a.horns + 0.25 * a.size) / 100;
  const risk = Math.max(0, e.cold - (st.fire ? 0.22 : 0) - ins * 0.95) + Math.max(0, e.heat - cool * 0.95) + Math.max(0, e.pred - def * 0.85) + Math.max(0, e.flood - a.fins / 100 * 0.95);
  return st.people.length * Math.max(0.05, 1 - 1.3 * risk);
}
function heirFit(st, p) { const e = finalEnv(st); const q = { ...st, people: [p] }; return readiness(q); }
const strategies = {
  random: (st, r) => r() * st.hand.length | 0,
  smart: st => { let best = 0, bv = -1; st.hand.forEach((c, i) => { let v = 0; for (let k = 0; k < 3; k++) { const t = clone(st); t.rngState = (t.rngState + k * 7919) >>> 0; playCard(t, i); v += t.over && !t.won ? 0 : readiness(t); } if (v > bv) { bv = v; best = i; } }); return best; },
};
for (const strat of Object.keys(strategies)) {
  for (const cata of CATA_ORDER) {
    let wins = 0, stars = 0, pts = 0, pop = 0, evo = 0, extinctAt = {}, species = 0;
    let s = 1; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < N; i++) {
      const st = newRun({ seed: `${cata}${i}`, cata });
      while (!st.over) {
        playCard(st, strategies[strat](st, r));
        if (st.phase === 'heir') {
          const hs = heirCandidates(st);
          const h = strat === 'random' ? hs[r() * hs.length | 0] : hs.sort((a, b) => heirFit(st, b) - heirFit(st, a))[0];
          chooseHeir(st, h.id);
        }
      }
      const sc = score(st);
      if (st.won) { wins++; pop += sc.pop; } else extinctAt[st.gen] = (extinctAt[st.gen] ?? 0) + 1;
      stars += sc.stars; pts += sc.pts; evo += sc.evo; species += st.speciesNames.length;
    }
    console.log(`${strat.padEnd(6)} ${cata.padEnd(8)} win ${(100 * wins / N).toFixed(0)}%  stars ${(stars / N).toFixed(2)}  end pop ${(pop / Math.max(1, wins)).toFixed(1)}  evo ${(evo / N).toFixed(0)}  species ${(species / N).toFixed(1)}  lost at gen ${JSON.stringify(extinctAt)}`);
  }
}
