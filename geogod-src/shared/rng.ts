// Seeded pseudorandom numbers. Every world has independent named streams
// (world, weather, events, genetics, behavior) so that a player's choices,
// which change how many behaviour/genetics numbers get drawn, never shift the
// weather or disaster schedule that every player shares.

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** sfc32: small, fast, good-quality 128-bit-state generator. */
export class Rng {
  a: number; b: number; c: number; d: number;
  constructor(seed: number | string, stream = '') {
    const base = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    this.a = hashString(stream + ':a') ^ base;
    this.b = hashString(stream + ':b') ^ Math.imul(base, 0x9e3779b1);
    this.c = hashString(stream + ':c') ^ (base + 0x6d2b79f5);
    this.d = 1;
    for (let i = 0; i < 15; i++) this.u32();
  }
  u32(): number {
    let t = (this.a + this.b) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.d = (this.d + 1) | 0;
    t = (t + this.d) | 0;
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }
  /** Uniform in [0,1). */
  next(): number { return this.u32() / 4294967296; }
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(arr: T[]): T { return arr[this.int(arr.length)]; }
  normal(mean = 0, sd = 1): number {
    let u = 0, v = 0;
    while (u === 0) u = this.next();
    v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  /** Normal truncated to [lo,hi] by rejection (falls back to clamping). */
  truncNormal(mean: number, sd: number, lo: number, hi: number): number {
    if (sd <= 0) return Math.min(hi, Math.max(lo, mean));
    for (let i = 0; i < 64; i++) {
      const x = this.normal(mean, sd);
      if (x >= lo && x <= hi) return x;
    }
    return Math.min(hi, Math.max(lo, mean));
  }
  getState(): number[] { return [this.a, this.b, this.c, this.d]; }
  setState(s: number[]) { [this.a, this.b, this.c, this.d] = s; }
}

export type StreamName = 'world' | 'weather' | 'events' | 'genetics' | 'behavior' | 'names' | 'animals';
export const STREAMS: StreamName[] = ['world', 'weather', 'events', 'genetics', 'behavior', 'names', 'animals'];

export function makeStreams(seed: string): Record<StreamName, Rng> {
  const out = {} as Record<StreamName, Rng>;
  for (const s of STREAMS) out[s] = new Rng(seed, s);
  return out;
}
