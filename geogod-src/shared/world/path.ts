import { World, isWalkable } from './world';
import { TERRAIN } from './terrain';

/** Who may pass closed gates during the next path searches (set by the simulation per traveller). */
let gateOpen: (wallCiv: number) => boolean = () => true;
export function setGateRule(f: (wallCiv: number) => boolean) { gateOpen = f; }
/** Walkable and not blocked by a wall: walls stop everyone, gates only those they're closed to. */
export function passable(w: World, i: number): boolean {
  if (!isWalkable(w, i)) return false;
  const k = w.wall ? w.wall[i] : 0;
  return !k || k === 3 || (k === 2 && gateOpen(w.wallCiv[i]));
}

/** True if a straight walk between tile centres crosses only walkable tiles. */
export function lineClear(w: World, a: number, b: number): boolean {
  const ax = (a % w.w) + 0.5, ay = Math.floor(a / w.w) + 0.5, bx = (b % w.w) + 0.5, by = Math.floor(b / w.w) + 0.5;
  const d = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  const steps = Math.ceil(d * 4);
  let px = Math.floor(ax), py = Math.floor(ay);
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
    if (!passable(w, y * w.w + x)) return false;
    // stepping diagonally through a corner: both side cells must be open (no squeezing between wall pieces)
    if (x !== px && y !== py && (!passable(w, py * w.w + x) || !passable(w, y * w.w + px))) return false;
    px = x; py = y;
  }
  return true;
}

// Reused buffers (one world at a time per thread)
let gBuf: Float32Array | null = null, cameBuf: Int32Array | null = null, stampBuf: Uint32Array | null = null, stamp = 0;

// Per-terrain lookups as plain arrays (the same values as TERRAIN, without the object hops in the inner loop)
const PASS = new Uint8Array(TERRAIN.map(t => t.passable ? 1 : 0));
const COST = new Float64Array(TERRAIN.map(t => t.moveCost));
// heap storage reused between searches (grown as needed)
let heapF = new Float64Array(1024), heapN = new Int32Array(1024);

/** A* over 8-connected walkable tiles weighted by terrain move cost. Returns waypoint list (excluding start) or null.
 * Kept step-for-step equal to the original version (same order, same arithmetic) so worlds play out identically. */
export function findPath(w: World, start: number, goal: number, maxExpand = 6000): number[] | null {
  const W = w.w, H = w.h, n = W * H;
  if (!gBuf || gBuf.length !== n) { gBuf = new Float32Array(n); cameBuf = new Int32Array(n); stampBuf = new Uint32Array(n); stamp = 0; }
  const g = gBuf, came = cameBuf!, seen = stampBuf!;
  stamp++;
  if (stamp === 0xffffffff) { seen.fill(0); stamp = 1; }
  const terrain = w.terrain, wall = w.wall, wallCiv = w.wallCiv;
  const pass = (i: number): boolean => {
    if (!PASS[terrain[i]]) return false;
    const k = wall ? wall[i] : 0;
    return !k || k === 3 || (k === 2 && gateOpen(wallCiv[i]));
  };
  const gx = goal % W, gy = Math.floor(goal / W);
  let len = 0;
  const push = (f: number, node: number) => {
    if (len === heapF.length) { const nf = new Float64Array(len * 2); nf.set(heapF); heapF = nf; const nn = new Int32Array(len * 2); nn.set(heapN); heapN = nn; }
    let i = len++;
    while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapN[i] = heapN[p]; i = p; }
    heapF[i] = f; heapN[i] = node;
  };
  const hOf = (i: number) => { const dx = Math.abs((i % W) - gx), dy = Math.abs(Math.floor(i / W) - gy); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
  seen[start] = stamp; g[start] = 0; came[start] = -1; push(hOf(start), start);
  let expanded = 0;
  while (len) {
    // pop the smallest
    const cur = heapN[0]; len--;
    if (len) {
      const lf = heapF[len], ln = heapN[len];
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= lf) break; heapF[i] = heapF[c]; heapN[i] = heapN[c]; i = c; }
      heapF[i] = lf; heapN[i] = ln;
    }
    if (cur === goal) {
      const out: number[] = [];
      for (let c = goal; c !== start && c >= 0; c = came[c]) out.push(c);
      return out.reverse();
    }
    if (++expanded > maxExpand) return null;
    const cx = cur % W, cy = Math.floor(cur / W), gc = g[cur];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (!pass(ni)) continue;
      if (dx && dy && (!pass(cy * W + nx) || !pass(ny * W + cx))) continue; // no corner cutting
      const cost = (dx && dy ? 1.41 : 1) * COST[terrain[ni]];
      const ng = gc + cost;
      if (seen[ni] === stamp && ng >= g[ni]) continue;
      seen[ni] = stamp; g[ni] = ng; came[ni] = cur;
      push(ng + hOf(ni), ni);
    }
  }
  return null;
}
