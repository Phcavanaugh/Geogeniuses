import { Sim } from '../shared/sim/sim';
import { overlayCodes } from '../shared/sim/view';
import { defaultFounderSpec } from '../shared/genetics/genetics';
const s = Sim.create({ seed: 'flick', size: 96, civs: [{ name: 'A', color: 0xff0000, flag: 0, spec: defaultFounderSpec(), founders: 60 }] });
s.step(1440 * 50);
for (const k of ['railways', 'stone_roads']) if (!s.civs[0].techs.includes(k)) s.civs[0].techs.push(k);
const n = s.world.w * s.world.h, prev = new Uint8Array(n); let a = new Uint8Array(n);
overlayCodes(s, a); prev.set(a);
let flips = 0, roadFlips = 0, railShown = 0;
for (let f = 0; f < 360; f++) { // one frame per game day for a year
  s.step(4); a = new Uint8Array(n); overlayCodes(s, a);
  for (let i = 0; i < n; i++) {
    const isRail = (x: number) => x >= 180 && x < 196, isRoad = (x: number) => x >= 60 && x < 76 || x >= 140 && x < 196;
    if (isRail(a[i]) !== isRail(prev[i]) && isRoad(a[i]) && isRoad(prev[i])) flips++;
    if (isRoad(a[i]) !== isRoad(prev[i]) && s.world.building[i] < 0) roadFlips++;
    if (isRail(a[i])) railShown++;
  }
  prev.set(a);
}
console.log('pop', s.people.length, 'road tiles', s.road.reduce((x, y) => x + (y ? 1 : 0), 0), 'rail<->road flips/yr', flips, 'road appear/vanish/yr', roadFlips, 'rail tile-days', railShown);
