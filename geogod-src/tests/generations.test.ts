import { Sim } from '../shared/sim/sim';
import { saveSim, loadSim } from '../shared/sim/serialize';
import { BUCKETS, bucketStats, simpleSpec } from '../shared/genetics/buckets';
import { GEN_CFG, generationOver, endGeneration, startGeneration, genNudge, genReports, generationEndTick } from '../shared/sim/generations';
import { powerAvailability, applyPower } from '../shared/sim/powers';

const YEAR = 1440;
const mk = (seed: string, years = 10, civs: any[] = [{ name: 'Test', color: 0xff0000, flag: 0, spec: simpleSpec({}), founders: 24 }]) =>
  Sim.create({ seed, size: 64, simple: true, generations: years, civs });
const bi = (k: string) => BUCKETS.findIndex(b => b.key === k);
/** Run the generation the way the worker does: step until it's over, then end it. */
function play(s: Sim) {
  startGeneration(s);
  while (!generationOver(s)) s.step(1);
  endGeneration(s);
}

describe('generations mode', () => {
  it('starts in planning with gift points and powers open', () => {
    const s = mk('gen1');
    expect(s.gen?.planning).toBe(true);
    expect(s.gen?.round).toBe(1);
    expect(s.gen?.nudges[0]).toBe(GEN_CFG.nudges);
    expect(powerAvailability(s, 'feast').ok).toBe(true);
  });

  it('gift points: variety and trades, three per round, none while playing', () => {
    const s = mk('gen2');
    const before = bucketStats(s.people);
    expect(genNudge(s, 0, 'trade', 'mind', 'brawn').ok).toBe(true);
    const after = bucketStats(s.people);
    expect(after[bi('mind')].mean).toBeGreaterThan(before[bi('mind')].mean + GEN_CFG.tradeStep * 0.7);
    expect(after[bi('brawn')].mean).toBeLessThan(before[bi('brawn')].mean - GEN_CFG.tradeStep * 0.7);
    expect(genNudge(s, 0, 'trade', 'mind', 'mind').ok).toBe(false);
    expect(genNudge(s, 0, 'widen', 'health').ok).toBe(true);
    expect(bucketStats(s.people)[bi('health')].sd).toBeGreaterThan(after[bi('health')].sd);
    expect(genNudge(s, 0, 'widen', 'heart').ok).toBe(true);
    expect(genNudge(s, 0, 'widen', 'family').ok).toBe(false); // out of points
    startGeneration(s);
    expect(genNudge(s, 0, 'widen', 'family').ok).toBe(false);
    expect(powerAvailability(s, 'feast').ok).toBe(false);
    expect(applyPower(s, { key: 'feast', civ: 0 }).ok).toBe(false);
  });

  it('a generation plays out, reports, pays mana and opens the next round', () => {
    const s = mk('gen3', 10);
    s.god.mana = 0;
    play(s);
    expect(s.year).toBe(10);
    expect(s.gen!.round).toBe(2);
    expect(s.gen!.planning).toBe(true);
    expect(s.gen!.nudges[0]).toBe(GEN_CFG.nudges);
    expect(s.god.mana).toBeGreaterThan(0);
    expect(s.god.mana).toBeLessThanOrEqual(GEN_CFG.manaMax);
    const r = genReports(s)[0];
    expect(r.first).toBe(false);
    expect(r.births).toBeGreaterThan(0);
    expect(r.popBefore).toBe(24);
    startGeneration(s);
    expect(generationEndTick(s)).toBe(20 * YEAR);
  });

  it('mana does not trickle in during a generation', () => {
    const s = mk('gen4');
    s.god.mana = 5;
    startGeneration(s);
    s.step(YEAR);
    expect(s.god.mana).toBe(5);
  });

  it('rival gods take their turns between generations', () => {
    const s = mk('gen5', 10, [
      { name: 'Me', color: 0xff0000, flag: 0, spec: simpleSpec({}), founders: 20, god: 'player' },
      { name: 'Them', color: 0x00ff00, flag: 1, spec: simpleSpec({}), founders: 20, god: 'rival', temper: 'scholarly' },
    ]);
    expect(s.gen!.log.filter(l => l.civ === 1).length).toBe(GEN_CFG.nudges);
    expect(genNudge(s, 1, 'widen', 'mind').ok).toBe(false); // not the player's people
  });

  it('save and load keep the round', () => {
    const s = mk('gen6');
    genNudge(s, 0, 'widen', 'mind');
    const t = loadSim(saveSim(s));
    expect(t.gen?.planning).toBe(true);
    expect(t.gen?.nudges[0]).toBe(GEN_CFG.nudges - 1);
    startGeneration(t); t.step(10);
    expect(powerAvailability(t, 'feast').ok).toBe(false);
  });
});
