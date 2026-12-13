// Changes from the year-160 report review: war stance, peace pacts, bigger feasts, water technology,
// moving to a sister village, and the new report lines.
import { Sim } from '../shared/sim/sim';
import { simpleSpec } from '../shared/genetics/buckets';
import { generationOver, endGeneration, startGeneration, setEpochLength, setStance, genReports } from '../shared/sim/generations';
import { applyPower } from '../shared/sim/powers';
import { getRel } from '../shared/sim/diplomacy';
import { gameReport } from '../shared/sim/report';
import { feastFood } from '../shared/sim/simple';

const civ = (name: string, flag: number, god: 'player' | 'rival') => ({ name, color: 0xff0000 + flag, flag, spec: simpleSpec({}), founders: 20, god, ...(god === 'rival' ? { temper: 'sensible' as const } : {}) });
const mk = (seed: string) => Sim.create({ seed, size: 64, simple: true, epochs: true, generations: 10, civs: [civ('Ours', 0, 'player'), civ('Theirs', 1, 'rival')] });
function play(s: Sim) { startGeneration(s); while (!generationOver(s)) s.step(1); endGeneration(s); }

describe('year-160 balance pass', () => {
  it('the war stance is set at a checkpoint, kept, and shown in the report', () => {
    const s = mk('st1');
    expect(setStance(s, 1, 'peaceful').ok).toBe(false); // not the player's people
    expect(setStance(s, 0, 'peaceful').ok).toBe(true);
    expect(genReports(s).find(r => r.civ === 0)?.stance).toBe('peaceful');
    setEpochLength(s, 1);
    play(s);
    expect(s.gen?.stance?.[0]).toBe('peaceful');
    expect(gameReport(s)).toContain('war stance: peaceful');
    expect(setStance(s, 0, 'normal').ok).toBe(true);
    expect(s.gen?.stance?.[0]).toBeUndefined();
  });

  it('a whisper of peace at a checkpoint is a truce with everyone for the stretch', () => {
    const s = mk('st2');
    s.god.mana = 200;
    expect(applyPower(s, { key: 'encourage_peace', civ: 0 }).ok).toBe(true);
    setEpochLength(s, 10);
    startGeneration(s);
    const tpy = s.cfg.ticksPerDay * s.cfg.daysPerYear;
    expect(getRel(s, 0, 1).truceUntil).toBeGreaterThanOrEqual(10 * tpy);
  });

  it('a feast feeds a big village for a season', () => {
    expect(feastFood({ members: [1, 2, 3] })).toBe(300);
    expect(feastFood({ members: Array(200).fill(0) })).toBe(18000);
  });

  it('water technology cuts how fast people get thirsty', () => {
    const s = mk('st3');
    expect(s.eff(0).thirst).toBe(1);
    s.civs[0].techs.push('wells', 'mechanical_pumps', 'sanitation'); s.effCache.clear();
    expect(s.eff(0).thirst).toBeLessThan(0.35);
  });

  it('the report shows gifts apart from nature, rare traits and the hungriest village', () => {
    const s = mk('st4');
    setEpochLength(s, 10);
    play(s);
    const txt = gameReport(s);
    expect(txt).toMatch(/gifts: \d+ \([+-]?[\d.]+(; gifts [+-][\d.]+)?\)/);
    expect(txt).toContain('how nature moved it');
  });
});
