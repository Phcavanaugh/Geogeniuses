// Headless balancing harness: many seeds × founder strategies, no rendering.
// Usage: npx tsx tools/harness.ts [years=60] [seeds=4] [size=96] [out=docs/harness-results.md]
import { Sim } from '../shared/sim/sim';
import { defaultFounderSpec, TI, TRAITS, NT, FounderSpec } from '../shared/genetics/genetics';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const years = +(process.argv[2] || 60), nSeeds = +(process.argv[3] || 4), size = +(process.argv[4] || 96);
const out = process.argv[5] || 'docs/harness-results.md';

type Mod = Record<string, [number, number]>; // trait -> [mean, halfRange]
const STRATEGIES: Record<string, Mod> = {
  'Balanced (defaults)': {},
  'High fertility + drive': { fertility: [85, 10], reproductiveDrive: [85, 10] },
  'Low fertility + high parental care': { fertility: [25, 10], parentalInstinct: [85, 10] },
  'Intelligence + curiosity': { intelligence: [80, 10], curiosity: [80, 10], learning: [75, 10] },
  'Strength + aggression': { strength: [80, 10], aggression: [80, 10], bodySize: [70, 10] },
  'Cooperation + industriousness': { cooperation: [80, 10], industriousness: [80, 10] },
  'Low metabolism + high efficiency': { metabolism: [25, 10], foodEfficiency: [75, 10] },
  'Environmental tolerance': { coldTolerance: [75, 10], heatTolerance: [75, 10], droughtTolerance: [75, 10] },
  'Narrow diversity (all ±2)': { _narrow: [0, 2] },
  'Broad diversity (all ±35)': { _broad: [0, 35] },
};

function makeSpec(mod: Mod): FounderSpec {
  const s = defaultFounderSpec();
  for (const [k, [m, w]] of Object.entries(mod)) {
    if (k === '_narrow' || k === '_broad') { for (let t = 0; t < NT; t++) s[t] = { mean: s[t].mean, min: Math.max(0, s[t].mean - w), max: Math.min(100, s[t].mean + w) }; continue; }
    s[TI[k]] = { mean: m, min: Math.max(0, m - w), max: Math.min(100, m + w) };
  }
  return s;
}

interface Row { strategy: string; seed: string; final: number; peak: number; extinctYear: number; births: number; deaths: number; sdRatio: number; topShift: string; tps: number; famineYears: number }
const rows: Row[] = [];
const seeds = Array.from({ length: nSeeds }, (_, i) => 'h' + (i + 1));
const t0 = Date.now();
for (const [name, mod] of Object.entries(STRATEGIES)) {
  for (const seed of seeds) {
    const sim = Sim.create({ seed, size, civs: [{ name, color: 0xff0000, flag: 0, spec: makeSpec(mod), founders: 20 }] });
    let peak = 0, extinct = -1, famine = 0;
    for (let y = 0; y < years; y++) {
      sim.step(sim.cfg.ticksPerDay * sim.cfg.daysPerYear);
      peak = Math.max(peak, sim.people.length);
      const ys = sim.years[sim.years.length - 1];
      if (ys && ys.avgFed < 0.6) famine++;
      if (!sim.people.length) { extinct = y; break; }
    }
    const f = sim.civs[0].founderStats, cur = sim.traitStats(sim.people);
    let sdr = 0, n = 0; const shifts: [string, number][] = [];
    for (let t = 0; t < NT; t++) { if (f[t].sd > 0.5 && sim.people.length > 5) { sdr += cur[t].sd / f[t].sd; n++; } if (sim.people.length > 5) shifts.push([TRAITS[t].name, cur[t].mean - f[t].mean]); }
    shifts.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    rows.push({ strategy: name, seed, final: sim.people.length, peak, extinctYear: extinct, births: sim.civs[0].births, deaths: sim.civs[0].deaths,
      sdRatio: n ? sdr / n : 0, topShift: shifts.slice(0, 2).map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${v.toFixed(1)}`).join(', '),
      tps: Math.round(sim.perf.ticks / (sim.perf.ms / 1000)), famineYears: famine });
    process.stdout.write(`${name} ${seed}: final ${sim.people.length} peak ${peak} ${extinct >= 0 ? 'EXTINCT y' + extinct : ''}\n`);
  }
}
const lines: string[] = [];
lines.push(`# Harness results`, '', `Generated ${new Date().toISOString()} · ${years} simulated years · ${nSeeds} seeds (${seeds.join(', ')}) · ${size}×${size} worlds · 20 founders · run time ${Math.round((Date.now() - t0) / 1000)} s`, '');
lines.push('| Strategy | Median final pop | Median peak | Extinct | Births (mean) | Famine years (mean) | Gene SD vs founders | Largest trait shifts (one seed) |', '|---|---|---|---|---|---|---|---|');
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
for (const name of Object.keys(STRATEGIES)) {
  const r = rows.filter(x => x.strategy === name);
  const alive = r.filter(x => x.final > 5);
  lines.push(`| ${name} | ${med(r.map(x => x.final))} | ${med(r.map(x => x.peak))} | ${r.filter(x => x.extinctYear >= 0).length}/${r.length} | ${Math.round(r.reduce((a, x) => a + x.births, 0) / r.length)} | ${(r.reduce((a, x) => a + x.famineYears, 0) / r.length).toFixed(1)} | ${alive.length ? (alive.reduce((a, x) => a + x.sdRatio, 0) / alive.length).toFixed(2) : '—'} | ${alive[0]?.topShift ?? '—'} |`);
}
lines.push('', '## Every run', '', '| Strategy | Seed | Final | Peak | Extinct year | Births | Deaths | Famine years | Ticks/s |', '|---|---|---|---|---|---|---|---|---|');
for (const x of rows) lines.push(`| ${x.strategy} | ${x.seed} | ${x.final} | ${x.peak} | ${x.extinctYear >= 0 ? x.extinctYear : '—'} | ${x.births} | ${x.deaths} | ${x.famineYears} | ${x.tps} |`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, lines.join('\n') + '\n');
console.log('wrote', out);
