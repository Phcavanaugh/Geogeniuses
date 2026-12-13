// Game report: a plain-text summary of a whole game (settings, what the gods did at each checkpoint,
// and what happened) meant to be pasted into a chat to discuss balance and tuning.
import { ERAS, type Sim } from './sim';
import { BUCKETS, bucketFromMeans, bucketStats, decreeName } from '../genetics/buckets';
import { godOf } from './simple';
import type { Stretch } from './generations';

const pct = (x: number) => Math.round(x * 100) + '%';
const sign = (x: number) => (x > 0 ? '+' : '') + (Math.round(x * 10) / 10);
const SHORT: Record<string, string> = { brawn: 'Brawn', health: 'Health', mind: 'Mind', work: 'Work', heart: 'Heart', family: 'Family', hardy: 'Hardy' };

export function gameReport(sim: Sim, version = ''): string {
  const out: string[] = [];
  const g = sim.gen;
  const mode = g?.epochs ? 'Checkpoints' : g ? `Generations (${g.years}-year rounds)` : sim.options.simple ? 'Simple, year by year' : 'Detailed';
  out.push(`GEOGOD GAME REPORT${version ? ' (v' + version + ')' : ''}`);
  out.push(`Seed ${sim.seed} · map ${sim.world.w}x${sim.world.h} · scenario ${sim.options.scenario ?? 'standard'} · difficulty ${sim.options.difficulty ?? 'normal'} · mode ${mode}`);
  out.push(`Rules: powers ${sim.god.unlimited ? 'unlimited' : 'use mana'} · natural wildfires ${sim.options.disasters ? 'on' : 'off'} · now year ${sim.year} · ${sim.people.length} people alive`);
  out.push('');

  out.push('CIVILIZATIONS AT THE START');
  for (const c of sim.civs) {
    const means = c.founderStats?.map(t => t.mean) ?? [];
    const gifts = means.length ? BUCKETS.map((b, i) => `${SHORT[b.key]} ${Math.round(bucketFromMeans(means, i))}`).join(', ') : '';
    const god = godOf(c);
    out.push(`- ${c.name}: guided by ${god === 'player' ? 'the player' : god === 'rival' ? `a rival god (${c.temper ?? 'sensible'})` : 'no god'}. Founding gifts: ${gifts}`);
  }
  out.push('');

  const hist: Stretch[] = g?.history ?? [];
  if (hist.length) {
    out.push(`CHECKPOINTS (${hist.length} stretch${hist.length === 1 ? '' : 'es'} played)`);
    out.push('Gift order: ' + BUCKETS.map(b => SHORT[b.key]).join(' / ') + '. Numbers are averages (50 = an average founder). In brackets: how nature moved it over the stretch, then what the god\'s gifts did at the checkpoint ("gifts").');
    for (const s of hist) {
      out.push('');
      const spent = s.manaOpen != null ? Math.max(0, s.manaOpen - s.manaBefore) : null;
      const lost = s.civs.find(c => c.god === 'player' && c.manaLost)?.manaLost;
      out.push(`== Years ${s.fromYear}-${s.toYear} (${s.years} yr) · mana ${spent != null ? `${s.manaOpen} at checkpoint, ${spent} spent, ` : ''}${s.manaBefore} at start, +${s.manaGained} earned${lost ? `, -${lost} lost (attacking a weaker people)` : ''}, ${s.manaAfter} after ==`);
      if (s.plan.length) for (const p of s.plan) out.push(`  Actions for ${sim.civs[p.civ]?.name ?? '?'}: ${p.actions.join('; ')}`);
      else out.push('  Actions: none');
      for (const c of s.civs) {
        const d = c.pop - c.popStart;
        out.push(`  ${c.name}: pop ${c.popStart} -> ${c.pop} (${d >= 0 ? '+' : ''}${d}), ${c.births} born, ${c.deaths} died${c.causes.length ? ' [' + c.causes.slice(0, 6).map(([k, n]) => `${k} ${n}`).join(', ') + ']' : ''}`);
        if (c.pop === 0) { out.push(`    DIED OUT during this stretch`); continue; }
        const range = c.low && c.high && (c.high.pop > Math.max(c.pop, c.popStart) || c.low.pop < Math.min(c.pop, c.popStart))
          ? ` · low ${c.low.pop} (y${c.low.year}), high ${c.high.pop} (y${c.high.year})` : '';
        if (range) out.push(`    population during the stretch:${range.slice(2)}`);
        const hungry = c.hungry != null && c.hungryWorst ? ` · hungry ${pct(c.hungry)} of days${c.hungryWorst.share > c.hungry + 0.02 ? ` (worst y${c.hungryWorst.year}: ${pct(c.hungryWorst.share)})` : ''}` : '';
        out.push(`    fed ${pct(c.fed)}${c.worstFed && c.worstFed.fed < c.fed - 0.03 ? ` (worst year ${pct(c.worstFed.fed)}, y${c.worstFed.year})` : ''}${hungry} · health ${pct(c.health)} · happy ${pct(c.happiness)} · ${c.settlements} village${c.settlements === 1 ? '' : 's'} · era ${c.era}${c.techs != null ? ` · ${c.techs} techs` : ''}`);
        if (c.godFlow) out.push(`    rival god's mana: ${c.godFlow.open} +${c.godFlow.earned} earned, ${c.godFlow.spent} spent, ${c.godMana ?? c.godFlow.open + c.godFlow.earned - c.godFlow.spent} left${c.manaLost ? `, then -${c.manaLost} lost during the stretch (attacking a weaker people)` : ''}`);
        else if (c.godMana != null) out.push(`    rival god's mana: ${c.godMana} left`);
        out.push(`    gifts: ${c.gifts.map(x => `${Math.round(x.mean)} (${sign(x.change)}${x.god && Math.abs(x.god) >= 0.5 ? `; gifts ${sign(x.god)}` : ''})`).join(' / ')}`);
        if (c.worstVillage) {
          const v = c.worstVillage, d = [v.starve ? `${v.starve} starved` : '', v.thirst ? `${v.thirst} died of thirst` : ''].filter(Boolean).join(', ');
          out.push(`    hungriest village: ${v.name} (${v.pop} people now${v.peak && v.peak > v.pop * 1.2 ? `, ${v.peak} at most` : ''}) · hungry ${pct(v.hungry)} of days${d ? ' · ' + d : ''}`);
        }
        if (c.rare?.length) out.push(`    rare traits (showing / hidden carriers): ${c.rare.slice(0, 8).map(r => `${r.name} ${r.shown}/${r.hidden}`).join(', ')}`);
        if (c.favoured.length) out.push(`    nature favoured: ${c.favoured.join(', ')}`);
        if (c.techsGained.length) out.push(`    new tech: ${c.techsGained.join(', ')}`);
        if (c.decree) out.push(`    decree result: below ${c.decree.threshold} ${decreeName(c.decree.target)} -> ${c.decree.affected} barred, ~${c.decree.blocked} births prevented${c.decree.split ? `, ${c.decree.split} couples split` : ''}`);
      }
      if (s.food?.length) { out.push('  Food trouble:'); for (const f of s.food) out.push('    ' + f); }
      if (s.events.length) { out.push('  Events:'); for (const e of s.events) out.push('    ' + e); }
    }
    out.push('');
  } else {
    // year-by-year or detailed games: a sampled population history instead of checkpoints
    out.push('POPULATION HISTORY');
    const step = Math.max(1, Math.ceil(sim.year / 25));
    for (const c of sim.civs) {
      const ys = sim.years.filter(y => y.civ === c.id && (y.year % step === 0 || y.year === sim.year - 1));
      out.push(`- ${c.name}: ` + ys.map(y => `y${y.year} ${y.pop}`).join(', '));
    }
    if (sim.blessings.length) {
      out.push('');
      out.push('GOD ACTIONS');
      for (const b of sim.blessings.slice(-60)) out.push(`- y${b.year} ${sim.civs[b.civ]?.name}: ${b.action} ${b.bucket}`);
    }
    const tpy = sim.cfg.ticksPerDay * sim.cfg.daysPerYear;
    out.push('');
    out.push('MAJOR EVENTS (latest 40)');
    for (const e of sim.events.filter(e => e.important && !['firstbirth', 'firsthut', 'oldest', 'affair', 'hunt', 'mutation'].includes(e.kind)).slice(-40)) out.push(`- y${Math.floor(e.t / tpy)}: ${e.text}`);
    out.push('');
  }

  out.push('NOW');
  for (const c of sim.civs) {
    const pop = sim.people.filter(p => p.civ === c.id);
    if (!pop.length) { out.push(`- ${c.name}: died out`); continue; }
    const st = bucketStats(pop);
    const ys = sim.years.filter(y => y.civ === c.id);
    const tot = ys.reduce((a, y) => ({ b: a.b + y.births, d: a.d + y.deaths }), { b: 0, d: 0 });
    const causes: Record<string, number> = {};
    for (const y of ys) for (const [k, n] of Object.entries(y.causes)) causes[k] = (causes[k] ?? 0) + n;
    const top = Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} ${n}`).join(', ');
    out.push(`- ${c.name}: ${pop.length} people, ${sim.settlements.filter(s => s.civ === c.id && s.members.length).length} villages, era ${ERAS[sim.era(c)]}, ${c.techs.length} techs`);
    out.push(`  gifts (avg, spread): ${st.map((x, i) => `${SHORT[BUCKETS[i].key]} ${Math.round(x.mean)}±${Math.round(x.sd)}`).join(', ')}`);
    out.push(`  all-time: ${tot.b} born, ${tot.d} died${top ? ' — ' + top : ''}`);
  }
  const ys = sim.years;
  if (ys.length) {
    const peak = ys.reduce((a, y) => (y.pop > a.pop ? y : a), ys[0]);
    out.push(`Peak year-end population of any one civilization: ${peak.pop} (${sim.civs[peak.civ]?.name}, year ${peak.year}).`);
  }
  return out.join('\n');
}
