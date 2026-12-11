import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { BUCKETS, bucketStats, simpleSpec } from '../shared/genetics/buckets';
import { GEN_CFG, generationOver, endGeneration, startGeneration, setEpochLength, setDecree, decreeScores, genReports } from '../shared/sim/generations';

const mk = (seed: string) => Sim.create({ seed, size: 64, simple: true, epochs: true, generations: 10, civs: [{ name: 'Test', color: 0xff0000, flag: 0, spec: simpleSpec({ family: 62 }, 20), founders: 30 }] });
const bi = (k: string) => BUCKETS.findIndex(b => b.key === k);
function play(s: Sim) {
  startGeneration(s);
  while (!generationOver(s)) s.step(1);
  endGeneration(s);
}

describe('checkpoint mode', () => {
  it('starts at a checkpoint and the god picks the length', () => {
    const s = mk('ep1');
    expect(s.gen?.epochs).toBe(true);
    expect(s.gen?.planning).toBe(true);
    expect(s.gen?.nudges[0]).toBe(GEN_CFG.epochFirst);
    expect(setEpochLength(s, 7)).toBe(false);
    expect(setEpochLength(s, 1)).toBe(true);
    play(s);
    expect(s.year).toBe(1);
    expect(s.gen?.planning).toBe(true);
    expect(s.gen?.nudges[0]).toBe(GEN_CFG.epochPoints[1]); // one point after a one-year stretch
    expect(setEpochLength(s, 5)).toBe(true);
    play(s);
    expect(s.year).toBe(6);
    expect(s.gen?.nudges[0]).toBe(GEN_CFG.epochPoints[5]);
  });

  it('a sterilization decree stops births below the line and shifts the trait', () => {
    const run = (decree: boolean, seed = 'ep2') => {
      const s = mk(seed);
      setEpochLength(s, 20);
      if (decree) {
        const { scores } = decreeScores(s, 0, 'g:mind');
        const median = scores[Math.floor(scores.length / 2)];
        expect(setDecree(s, 0, 'g:mind', median).ok).toBe(true);
      }
      const m0 = bucketStats(s.people)[bi('mind')].mean;
      play(s);
      return { s, gain: bucketStats(s.people)[bi('mind')].mean - m0 };
    };
    const ctl = run(false), dec = run(true);
    const last = dec.s.gen!.last[0];
    expect(last.decree).toBeTruthy();
    expect(last.decree!.affected).toBeGreaterThan(5);
    expect(last.decree!.blocked).toBeGreaterThan(0);
    // the decree is over at the next checkpoint
    expect(dec.s.gen!.decrees?.[0]).toBeUndefined();
    expect(genReports(dec.s)[0].lastDecree?.target).toBe('g:mind');
    // one small village is noisy: judge the shift over a few worlds
    const seeds = ['x0', 'x1', 'x2', 'x3', 'x4', 'x5'];
    let effect = 0;
    for (const seed of seeds) effect += run(true, seed).gain - run(false, seed).gain;
    console.log('mind gain from the decree, averaged over', seeds.length, 'worlds:', (effect / seeds.length).toFixed(2));
    expect(effect / seeds.length).toBeGreaterThan(0.5);
  });

  it('decrees survive save/load and can be lifted', () => {
    const s = mk('ep3');
    expect(setDecree(s, 0, 't:intelligence', 55).ok).toBe(true);
    const t = loadSim(saveSim(s));
    expect(t.gen?.decrees?.[0]).toEqual({ target: 't:intelligence', threshold: 55 });
    expect(setDecree(t, 0, null, null).ok).toBe(true);
    expect(t.gen?.decrees?.[0]).toBeUndefined();
    startGeneration(t);
    expect(setDecree(t, 0, 'g:mind', 50).ok).toBe(false); // only at a checkpoint
  });
});

describe('game report', () => {
  it('lists each checkpoint with actions and outcomes', async () => {
    const { gameReport } = await import('../shared/sim/report');
    const { genNudge } = await import('../shared/sim/generations');
    const s = Sim.create({ seed: 'rep1', size: 64, simple: true, epochs: true, generations: 10, civs: [
      { name: 'Emberfolk', color: 0xff0000, flag: 0, spec: simpleSpec({ family: 60 }), founders: 24, god: 'player' },
      { name: 'Tidewalkers', color: 0x0000ff, flag: 1, spec: simpleSpec({}), founders: 24, god: 'rival', temper: 'warlike' }] });
    genNudge(s, 0, 'trade', 'mind', 'brawn');
    setEpochLength(s, 5);
    setDecree(s, 0, 'g:mind', 50);
    play(s);
    genNudge(s, 0, 'widen', 'health');
    setEpochLength(s, 10);
    play(s);
    play(s);
    const txt = gameReport(s, 'test');
    console.log(txt);
    expect(txt).toContain('Years 0-5');
    expect(txt).toContain('decree: no children below 50 Mind');
    expect(txt).toContain('gift: +Mind from Brawn');
    expect(s.gen!.history!.length).toBe(3);
    expect(loadSim(saveSim(s)).gen!.history!.length).toBe(3);
  });
});
