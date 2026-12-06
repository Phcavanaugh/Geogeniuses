// Rare discrete mutations: one locus each, two allele copies (0 = normal, 1 = mutant).
import mutCfg from '../config/mutations.json';
import { Rng } from '../rng';
import { TI } from './genetics';

export interface MutDef {
  key: string; name: string; inheritance: 'dominant' | 'recessive'; chance: number;
  traits?: Record<string, number>; effects?: Record<string, number>; desc: string;
}
export const MUTS: MutDef[] = (mutCfg as any).mutations;
export const NM = MUTS.length;
export const MI: Record<string, number> = Object.fromEntries(MUTS.map((m, i) => [m.key, i]));

export function emptyMutAlleles() { return new Uint8Array(NM * 2); }

/** Bitmask of expressed mutations. */
export function expressedMask(a: Uint8Array): number {
  let mask = 0;
  for (let m = 0; m < NM; m++) {
    const n = a[m * 2] + a[m * 2 + 1];
    if (MUTS[m].inheritance === 'dominant' ? n >= 1 : n >= 2) mask |= 1 << m;
  }
  return mask;
}

/** Mendelian inheritance plus fresh mutations (rate multiplied by `boost`). */
export function inheritMuts(a: Uint8Array, b: Uint8Array, rng: Rng, boost = 1): Uint8Array {
  const c = emptyMutAlleles();
  for (let m = 0; m < NM; m++) {
    c[m * 2] = a[m * 2 + (rng.next() < 0.5 ? 0 : 1)];
    c[m * 2 + 1] = b[m * 2 + (rng.next() < 0.5 ? 0 : 1)];
    for (let k = 0; k < 2; k++) if (rng.next() < MUTS[m].chance * boost) c[m * 2 + k] = 1;
  }
  return c;
}

/** Apply expressed mutations' trait shifts to a phenotype (in place). */
export function applyMutTraits(p: Uint8Array, mask: number) {
  for (let m = 0; m < NM; m++) {
    if (!(mask & (1 << m)) || !MUTS[m].traits) continue;
    for (const [k, d] of Object.entries(MUTS[m].traits!)) p[TI[k]] = Math.max(0, Math.min(100, p[TI[k]] + d));
  }
}

export function mutEffect(mask: number, key: string): number {
  let v = 0;
  if (!mask) return 0;
  for (let m = 0; m < NM; m++) if (mask & (1 << m)) { const e = MUTS[m].effects?.[key]; if (e) v += e; }
  return v;
}

export function mutNames(mask: number): string[] {
  const out: string[] = [];
  for (let m = 0; m < NM; m++) if (mask & (1 << m)) out.push(MUTS[m].name);
  return out;
}
