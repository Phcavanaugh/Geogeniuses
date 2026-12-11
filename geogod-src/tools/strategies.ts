// Plays whole checkpoint-mode games headlessly with different god strategies and prints one JSON line per game.
// Usage: npx tsx tools/strategies.ts <strategy[,strategy…]> <seed[,seed…]> [years=60] [size=96]
import { Sim } from '../shared/sim/sim';
import { BUCKETS, bucketStats, simpleSpec } from '../shared/genetics/buckets';
import { generationOver, endGeneration, startGeneration, setEpochLength, setDecree, decreeScores, genNudge, genReports } from '../shared/sim/generations';
import { TI } from '../shared/genetics/genetics';
import { applyPower, powerAvailability } from '../shared/sim/powers';

type Strat = { len: number; plan: (s: Sim) => void };
const bi = (k: string) => BUCKETS.findIndex(b => b.key === k);

/** Spend all gift points. */
function spend(s: Sim, f: (s: Sim) => { action: 'widen' | 'trade'; bucket: string; from?: string } | null) {
  for (let i = 0; i < 10 && (s.gen!.nudges[0] ?? 0) > 0; i++) { const a = f(s); if (!a || !genNudge(s, 0, a.action, a.bucket, a.from).ok) break; }
}
const omen = (s: Sim) => genReports(s)[0]?.omens[0]?.bucket ?? 'mind';
const favoured = (s: Sim) => s.selection[0]?.top[0]?.key ?? omen(s);
/** Trade into `to` from whichever other gift is currently highest. */
const tradeInto = (to: string) => (s: Sim) => {
  const st = bucketStats(s.people.filter(p => p.civ === 0));
  const from = BUCKETS.filter(b => b.key !== to).sort((a, b) => st[bi(b.key)].mean - st[bi(a.key)].mean)[0].key;
  return { action: 'trade' as const, bucket: to, from };
};
/** Decree on `target` with the line at this share of the people. */
function decree(s: Sim, target: string, share: number) {
  const { scores } = decreeScores(s, 0, target);
  if (scores.length < 12) return; // never with a tiny people
  setDecree(s, 0, target, scores[Math.floor(scores.length * share)]);
}
function powers(s: Sim) {
  for (const k of ['bless_harvest', 'feast', 'fertility', 'inspire']) if (powerAvailability(s, k).ok) applyPower(s, { key: k, civ: 0 } as any);
}

const STRATS: Record<string, Strat> = {
  hands_off: { len: 20, plan: () => {} },
  hands_off_10: { len: 10, plan: () => {} },
  gifts_omen: { len: 10, plan: s => spend(s, s => ({ action: 'widen', bucket: omen(s) })) },
  gifts_trade_mind: { len: 10, plan: s => spend(s, tradeInto('mind')) },
  gifts_trade_family: { len: 10, plan: s => spend(s, tradeInto('family')) },
  gifts_trade_hardy: { len: 10, plan: s => spend(s, tradeInto('hardy')) },
  eug_light: { len: 10, plan: s => decree(s, 'g:mind', 0.15) },
  eug_medium: { len: 10, plan: s => decree(s, 'g:mind', 0.35) },
  eug_heavy: { len: 10, plan: s => decree(s, 'g:mind', 0.6) },
  eug_medium_favoured: { len: 10, plan: s => decree(s, 'g:' + favoured(s), 0.35) },
  eug_medium_iq: { len: 10, plan: s => decree(s, 't:intelligence', 0.35) },
  powers_only: { len: 10, plan: powers },
  mind_plus_eug: { len: 10, plan: s => { spend(s, tradeInto('mind')); decree(s, 'g:mind', 0.35); } },
  full_god: { len: 10, plan: s => { spend(s, s => ({ action: 'widen', bucket: omen(s) })); decree(s, 'g:' + favoured(s), 0.25); powers(s); } },
  short_1yr_mind: { len: 1, plan: s => spend(s, tradeInto('mind')) },
  widen_mind_eug: { len: 10, plan: s => { spend(s, () => ({ action: 'widen', bucket: 'mind' })); decree(s, 'g:mind', 0.35); } },
  widen_mind_only: { len: 10, plan: s => spend(s, () => ({ action: 'widen', bucket: 'mind' })) },
  eug_medium_20yr: { len: 20, plan: s => decree(s, 'g:mind', 0.35) },
  eug_iq_light: { len: 10, plan: s => decree(s, 't:intelligence', 0.15) },
  long_20yr_mind: { len: 20, plan: s => spend(s, tradeInto('mind')) },
};

const [stratArg, seedArg, yearsArg, sizeArg] = process.argv.slice(2);
const YEARS = +(yearsArg || 60), SIZE = +(sizeArg || 96);
for (const name of stratArg.split(',')) for (const seed of seedArg.split(',')) {
  const st = STRATS[name];
  const t0 = Date.now();
  const s = Sim.create({ seed, size: SIZE, simple: true, epochs: true, generations: st.len,
    civs: [{ name: 'Players', color: 0xe04040, flag: 0, spec: simpleSpec({}), founders: 20, god: 'player' }] });
  const g0 = bucketStats(s.people).map(b => b.mean);
  const iq = (ps: any[]) => ps.length ? ps.reduce((a, p) => a + p.p[TI.intelligence], 0) / ps.length : 0;
  const iq0 = iq(s.people);
  let blocked = 0, barred = 0;
  while (s.year < YEARS && s.people.length) {
    setEpochLength(s, Math.min(st.len, YEARS - s.year >= st.len ? st.len : 1));
    st.plan(s);
    startGeneration(s);
    while (!generationOver(s) && s.people.length) s.step(1);
    endGeneration(s);
    const d = s.gen!.last[0]?.decree; if (d) { blocked += d.blocked; barred += d.affected; }
  }
  const ys = s.years.filter(y => y.civ === 0);
  const pop = s.people.filter(p => p.civ === 0);
  const g1 = pop.length ? bucketStats(pop).map(b => b.mean) : g0.map(() => 0);
  const causes: Record<string, number> = {};
  for (const y of ys) for (const [k, n] of Object.entries(y.causes)) causes[k] = (causes[k] ?? 0) + n;
  console.log(JSON.stringify({
    strat: name, seed, years: s.year, alive: pop.length > 0, pop: pop.length,
    peak: Math.max(0, ...ys.map(y => y.pop)), low: Math.min(...ys.map(y => y.pop)),
    births: ys.reduce((a, y) => a + y.births, 0), deaths: ys.reduce((a, y) => a + y.deaths, 0),
    starve: (causes.starvation ?? 0) + (causes.thirst ?? 0), causes,
    happy: +(ys.reduce((a, y) => a + y.avgHappiness, 0) / Math.max(1, ys.length)).toFixed(2),
    fed: +(ys.reduce((a, y) => a + y.avgFed, 0) / Math.max(1, ys.length)).toFixed(2),
    gifts: Object.fromEntries(BUCKETS.map((b, i) => [b.key, +(g1[i] - g0[i]).toFixed(1)])),
    iq: +(pop.length ? iq(pop) - iq0 : 0).toFixed(1), mindSd: pop.length ? bucketStats(pop)[bi('mind')].sd : 0,
    techs: s.civs[0].techs.length, villages: s.settlements.filter(x => x.civ === 0 && x.members.length).length,
    blocked, barred, mana: Math.round(s.god.mana), secs: Math.round((Date.now() - t0) / 1000),
  }));
}
