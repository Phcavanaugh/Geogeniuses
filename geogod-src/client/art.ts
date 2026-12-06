// Programmatic, original pixel art. Every sheet is described in assets/manifest.json; if a PNG with
// the manifest's filename exists next to the game, it replaces the generated sheet (same frame layout).
import { Rng } from '../shared/rng';

export const TILE = 16;
export const SEASONS = 4;
export const VARIANTS = 4;
export const NTERRAIN = 13;

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false;
  return { c, g };
}
function px(g: CanvasRenderingContext2D, x: number, y: number, col: RGB, a = 1) { g.fillStyle = css(col, a); g.fillRect(x, y, 1, 1); }
function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: RGB, a = 1) { g.fillStyle = css(col, a); g.fillRect(x, y, w, h); }

// season tints for vegetated ground: spring, summer, autumn, winter
const GRASS: RGB[] = [hex('#6cbf4f'), hex('#58a846'), hex('#a3a548'), hex('#8f9e86')];
const FOREST_FLOOR: RGB[] = [hex('#4f9a3f'), hex('#3f8636'), hex('#8a8a3a'), hex('#7d8a76')];
const JUNGLE: RGB[] = [hex('#3c8f3a'), hex('#357f33'), hex('#3d8136'), hex('#3a7a35')];
const SAVANNA: RGB[] = [hex('#c2c060'), hex('#d1b95a'), hex('#c8a24e'), hex('#b8a666')];
const TUNDRA: RGB[] = [hex('#9fb39a'), hex('#a7b98f'), hex('#a99f86'), hex('#dfe8ee')];
const SWAMP: RGB[] = [hex('#5f8048'), hex('#557a43'), hex('#6b7442'), hex('#6c7a68')];

/** Ground tileset: index = ((terrain * 4 + season) * 4 + variant). Water variants are animation frames. */
export function makeTerrainSheet(): HTMLCanvasElement {
  const cols = 16, rows = Math.ceil((NTERRAIN * SEASONS * VARIANTS) / cols);
  const { c, g } = canvas(cols * TILE, rows * TILE);
  const r = new Rng('geogod-art');
  for (let t = 0; t < NTERRAIN; t++) for (let s = 0; s < SEASONS; s++) for (let v = 0; v < VARIANTS; v++) {
    const idx = (t * SEASONS + s) * VARIANTS + v;
    const ox = (idx % cols) * TILE, oy = Math.floor(idx / cols) * TILE;
    drawGround(g, ox, oy, t, s, v, r);
  }
  return c;
}

function speckle(g: CanvasRenderingContext2D, ox: number, oy: number, base: RGB, r: Rng, dark: number, light: number, n = 18) {
  rect(g, ox, oy, TILE, TILE, base);
  for (let k = 0; k < n; k++) px(g, ox + r.int(TILE), oy + r.int(TILE), mix(base, [0, 0, 0], dark));
  for (let k = 0; k < n * 0.7; k++) px(g, ox + r.int(TILE), oy + r.int(TILE), mix(base, [255, 255, 255], light));
}

function water(g: CanvasRenderingContext2D, ox: number, oy: number, base: RGB, frame: number, crest: RGB) {
  rect(g, ox, oy, TILE, TILE, base);
  for (let y = 0; y < TILE; y += 4) for (let x = 0; x < TILE; x++) {
    const wv = Math.sin((x + frame * 4 + y * 1.7) * 0.8);
    if (wv > 0.82) px(g, ox + x, oy + ((y + Math.floor(x / 5) + frame) % TILE), crest, 0.75);
  }
  for (let k = 0; k < 6; k++) px(g, ox + ((k * 5 + frame * 3) % TILE), oy + ((k * 7 + frame) % TILE), mix(base, [0, 0, 0], 0.12));
}

function drawGround(g: CanvasRenderingContext2D, ox: number, oy: number, t: number, s: number, v: number, r: Rng) {
  switch (t) {
    case 0: water(g, ox, oy, s === 3 ? hex('#2d5a8f') : hex('#2f66a8'), v, hex('#7fb4e6')); break; // ocean
    case 1: water(g, ox, oy, s === 3 ? hex('#7fa6c4') : hex('#3f86c6'), v, hex('#a6d2f2')); break; // lake
    case 2: { // river: water with bank tint
      water(g, ox, oy, s === 3 ? hex('#86aac6') : hex('#4a90cf'), v, hex('#b4dcf6'));
      break;
    }
    case 3: speckle(g, ox, oy, hex('#e3d29a'), r, 0.12, 0.25, 14); break;
    case 4: grassTile(g, ox, oy, GRASS[s], r, s); break;
    case 5: grassTile(g, ox, oy, FOREST_FLOOR[s], r, s); break;
    case 6: grassTile(g, ox, oy, JUNGLE[s], r, 1); break;
    case 7: { // desert dunes
      const base = hex('#e2c27c'); rect(g, ox, oy, TILE, TILE, base);
      for (let y = 2 + v; y < TILE; y += 5) for (let x = 0; x < TILE; x++) if (Math.sin((x + v * 3) * 0.5) > 0.3) px(g, ox + x, oy + y, mix(base, [120, 80, 20], 0.18));
      for (let k = 0; k < 8; k++) px(g, ox + r.int(TILE), oy + r.int(TILE), mix(base, [255, 255, 255], 0.3));
      break;
    }
    case 8: grassTile(g, ox, oy, SAVANNA[s], r, s, true); break;
    case 9: speckle(g, ox, oy, TUNDRA[s], r, 0.12, 0.35, 16); break;
    case 10: { // mountains: rock with a peak
      const base = hex('#8b8680'); speckle(g, ox, oy, base, r, 0.15, 0.15, 10);
      const peak = hex('#a9a39b'), shade = hex('#6b665f');
      for (let y = 0; y < 11; y++) for (let x = 0; x <= y; x++) {
        px(g, ox + 7 - x + (v & 1), oy + 3 + y, x < y * 0.5 ? shade : peak);
        px(g, ox + 7 + x + (v & 1), oy + 3 + y, x < y * 0.5 ? peak : shade);
      }
      if (s === 3 || v >= 2) for (let y = 0; y < 4; y++) for (let x = -y; x <= y; x++) px(g, ox + 7 + x + (v & 1), oy + 3 + y, hex('#f2f6fa'));
      break;
    }
    case 11: { // swamp
      grassTile(g, ox, oy, SWAMP[s], r, s);
      const pool = s === 3 ? hex('#b9ced8') : hex('#4d6f6a');
      for (let k = 0; k < 2; k++) { const x = r.int(10), y = r.int(12); rect(g, ox + x, oy + y, 5, 2, pool); rect(g, ox + x + 1, oy + y - 1, 3, 1, pool); }
      break;
    }
    case 12: { // volcanic rock with glowing cracks (variant = glow frame)
      speckle(g, ox, oy, hex('#4a3d3a'), r, 0.2, 0.1, 14);
      const lava = mix(hex('#e8532a'), hex('#ffc84a'), (v % 2) * 0.5);
      let x = r.int(TILE), y = 0;
      while (y < TILE) { px(g, ox + x, oy + y, lava); y++; x = Math.max(0, Math.min(TILE - 1, x + r.int(3) - 1)); }
      break;
    }
  }
}

function grassTile(g: CanvasRenderingContext2D, ox: number, oy: number, base: RGB, r: Rng, season: number, dry = false) {
  rect(g, ox, oy, TILE, TILE, base);
  for (let k = 0; k < 22; k++) {
    const x = r.int(TILE), y = r.int(TILE);
    px(g, ox + x, oy + y, mix(base, [0, 0, 0], 0.16));
    if (y > 0) px(g, ox + x, oy + y - 1, mix(base, [255, 255, 255], dry ? 0.2 : 0.12));
  }
  if (season === 0) for (let k = 0; k < 2; k++) px(g, ox + r.int(TILE), oy + r.int(TILE), r.chance(0.5) ? hex('#f6e46a') : hex('#f2f2f2')); // spring flowers
  if (season === 3) for (let k = 0; k < 10; k++) px(g, ox + r.int(TILE), oy + r.int(TILE), hex('#eef3f6'));
}

// ---------------- overlay sheet (trees, buildings, farms, snow) ----------------
// Each overlay frame is 16x16 with transparency, laid out in a single row-major sheet.
export const OV = {
  // tree kinds × 4 seasons × 2 sway frames
  TREE_TEMPERATE: 0, TREE_JUNGLE: 8, TREE_PINE: 16, TREE_ACACIA: 24, REEDS: 32,
  BUSH: 40,          // 4 seasons × 2 (berries / bare)
  FARM: 48,          // 0 tilled, 1 sprouts, 2 growing, 3 ripe, 4 frozen
  HUT_SITE: 56, HUT: 57, HUT_SNOW: 58, CAMPFIRE: 60, // campfire 4 frames 60-63
  SNOW: 64, SNOW_LIGHT: 65,
  COUNT: 72,
};

export function makeOverlaySheet(): HTMLCanvasElement {
  const cols = 16, rows = Math.ceil(OV.COUNT / cols);
  const { c, g } = canvas(cols * TILE, rows * TILE);
  const at = (i: number) => [(i % cols) * TILE, Math.floor(i / cols) * TILE] as const;
  const leafBySeason: RGB[][] = [
    [hex('#4fae4a'), hex('#79cf5e'), hex('#f2b6d0')], [hex('#2f8a3a'), hex('#4fae4a'), hex('#2f8a3a')],
    [hex('#d27a2a'), hex('#f0b040'), hex('#b4502a')], [hex('#7f6a55'), hex('#9a8670'), hex('#eef3f6')],
  ];
  for (let s = 0; s < 4; s++) for (let f = 0; f < 2; f++) {
    const sway = f ? 1 : 0;
    // temperate round tree
    let [x, y] = at(OV.TREE_TEMPERATE + s * 2 + f);
    rect(g, x + 7, y + 9, 2, 6, hex('#6b4a2e'));
    const [l1, l2, acc] = leafBySeason[s];
    blob(g, x + 8 + sway, y + 6, 5.5, l1, l2);
    if (s === 0) for (let k = 0; k < 3; k++) px(g, x + 5 + k * 3 + sway, y + 4 + (k % 2) * 3, acc);
    if (s === 3) for (let k = 0; k < 5; k++) px(g, x + 4 + k * 2 + sway, y + 2 + (k % 2), acc);
    rect(g, x + 4, y + 15, 9, 1, [0, 0, 0], 0.18);
    // jungle tree (always green, palm-like)
    [x, y] = at(OV.TREE_JUNGLE + s * 2 + f);
    rect(g, x + 7, y + 6, 2, 9, hex('#7a5a36'));
    for (let k = -6; k <= 6; k++) { px(g, x + 8 + k + sway, y + 4 + Math.abs(k) / 2, hex('#2f9a40')); px(g, x + 8 + k + sway, y + 5 + Math.abs(k) / 2, hex('#22782f')); }
    blob(g, x + 8 + sway, y + 4, 3, hex('#3fae4a'), hex('#5fc85a'));
    // pine
    [x, y] = at(OV.TREE_PINE + s * 2 + f);
    rect(g, x + 7, y + 12, 2, 3, hex('#5a3d28'));
    for (let k = 0; k < 11; k++) { const w = Math.floor(k / 2) + 1; rect(g, x + 8 - w + (k < 4 ? sway : 0), y + 2 + k, w * 2, 1, k % 3 === 0 ? hex('#2d6e44') : hex('#22583a')); }
    if (s === 3) for (let k = 0; k < 5; k++) rect(g, x + 7 - k / 2, y + 3 + k * 2, k + 2, 1, hex('#eef3f6'));
    // acacia (flat top)
    [x, y] = at(OV.TREE_ACACIA + s * 2 + f);
    rect(g, x + 7, y + 7, 2, 8, hex('#6e4e30')); px(g, x + 6, y + 8, hex('#6e4e30')); px(g, x + 9, y + 8, hex('#6e4e30'));
    rect(g, x + 2 + sway, y + 5, 12, 3, s === 2 ? hex('#9a8a3a') : hex('#5c8a34')); rect(g, x + 4 + sway, y + 4, 8, 1, hex('#7aa54a'));
    // reeds
    [x, y] = at(OV.REEDS + s * 2 + f);
    for (let k = 0; k < 5; k++) { const h = 6 + (k * 3) % 5; rect(g, x + 3 + k * 2 + (k % 2 ? sway : 0), y + 15 - h, 1, h, s === 3 ? hex('#a59a80') : hex('#6f8f3e')); px(g, x + 3 + k * 2, y + 15 - h, hex('#8a5a2a')); }
  }
  // bushes: 4 seasons x (berries, bare)
  for (let s = 0; s < 4; s++) for (let b = 0; b < 2; b++) {
    const [x, y] = at(OV.BUSH + s * 2 + b);
    blob(g, x + 8, y + 11, 3.5, leafBySeason[s][0], leafBySeason[s][1]);
    if (b === 0 && s < 3) for (let k = 0; k < 4; k++) px(g, x + 6 + (k * 2) % 5, y + 9 + (k * 3) % 4, hex('#d9304a'));
  }
  // farms
  const soil = hex('#7a5232'), soilD = hex('#5f3f26');
  for (let st = 0; st < 5; st++) {
    const [x, y] = at(OV.FARM + st);
    rect(g, x, y, TILE, TILE, soil);
    for (let row = 1; row < TILE; row += 3) rect(g, x, y + row, TILE, 1, soilD);
    rect(g, x, y, TILE, 1, hex('#9a7a4a')); rect(g, x, y, 1, TILE, hex('#9a7a4a'));
    for (let row = 2; row < TILE; row += 3) for (let col = 1; col < TILE; col += 3) {
      if (st === 1) px(g, x + col, y + row, hex('#7fcf5a'));
      if (st === 2) { px(g, x + col, y + row, hex('#4fae3a')); px(g, x + col, y + row - 1, hex('#7fcf5a')); }
      if (st === 3) { px(g, x + col, y + row, hex('#c9a030')); px(g, x + col, y + row - 1, hex('#f0d050')); px(g, x + col + 1, y + row - 1, hex('#e8c040')); }
      if (st === 4) px(g, x + col, y + row, hex('#e8eef2'));
    }
  }
  // hut site (frame + logs)
  { const [x, y] = at(OV.HUT_SITE); const wood = hex('#8a5a30');
    rect(g, x + 3, y + 6, 1, 9, wood); rect(g, x + 12, y + 6, 1, 9, wood); rect(g, x + 3, y + 6, 10, 1, wood);
    rect(g, x + 5, y + 13, 6, 2, hex('#a0703c')); }
  // hut (+ snowy roof variant)
  for (let sn = 0; sn < 2; sn++) {
    const [x, y] = at(OV.HUT + sn);
    rect(g, x + 2, y + 15, 13, 1, [0, 0, 0], 0.25);
    rect(g, x + 3, y + 8, 10, 7, hex('#b0804c')); // walls
    for (let k = 0; k < 7; k += 2) rect(g, x + 3, y + 8 + k, 10, 1, hex('#9a6c3c'));
    rect(g, x + 7, y + 11, 2, 4, hex('#4a3020')); // door
    const roof = sn ? hex('#eef3f6') : hex('#c84a32'), roofD = sn ? hex('#c9d6de') : hex('#9a3424');
    for (let k = 0; k < 6; k++) { rect(g, x + 7 - k - 1, y + 3 + k, 2 * k + 4, 1, k % 2 ? roofD : roof); }
    px(g, x + 8, y + 2, roofD);
  }
  // campfire 4 frames
  for (let f = 0; f < 4; f++) {
    const [x, y] = at(OV.CAMPFIRE + f);
    for (let k = 0; k < 6; k++) px(g, x + 5 + k, y + 13 + (k % 2), hex('#6b4a2e'));
    rect(g, x + 4, y + 14, 8, 1, hex('#8a8680'));
    const fl = [hex('#ffd24a'), hex('#ff9a2a'), hex('#e8532a')];
    const h = [5, 6, 4, 7][f];
    for (let k = 0; k < h; k++) { const w = Math.max(1, 3 - Math.floor(k / 2)); rect(g, x + 8 - w + ((k + f) % 2), y + 12 - k, w * 2 - 1, 1, fl[Math.min(2, Math.floor(k / 2))]); }
    px(g, x + 8 + (f % 2 ? 1 : -1), y + 12 - h - 2, hex('#b0b0b0'));
  }
  // snow overlays
  { const [x, y] = at(OV.SNOW); const r = new Rng('snow');
    for (let k = 0; k < 120; k++) px(g, x + r.int(TILE), y + r.int(TILE), hex('#f4f8fb'), 0.85);
    const [x2, y2] = at(OV.SNOW_LIGHT);
    for (let k = 0; k < 40; k++) px(g, x2 + r.int(TILE), y2 + r.int(TILE), hex('#f4f8fb'), 0.8); }
  return c;
}

function blob(g: CanvasRenderingContext2D, cx: number, cy: number, rad: number, a: RGB, b: RGB) {
  for (let y = -Math.ceil(rad); y <= rad; y++) for (let x = -Math.ceil(rad); x <= rad; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d <= rad) px(g, Math.round(cx + x), Math.round(cy + y), (x + y < -1 && d < rad - 1) ? b : a);
  }
  px(g, Math.round(cx - rad / 2), Math.round(cy - rad / 2), mix(b, [255, 255, 255], 0.3));
}

// ---------------- people ----------------
// Sheet: one row per civ colour; frames: 0 idle, 1 walk A, 2 walk B, 3 sleep, 4 work (arms up), 5 carry
export const PFRAMES = 6;
export const SKIN: RGB[] = [hex('#f1c9a5'), hex('#d9a77c'), hex('#b07a52'), hex('#7a4f33'), hex('#e7b993')];
export function makePeopleSheet(civColors: number[]): HTMLCanvasElement {
  const rows = civColors.length * SKIN.length;
  const { c, g } = canvas(PFRAMES * TILE, rows * TILE);
  civColors.forEach((col, ci) => {
    const shirt: RGB = [(col >> 16) & 255, (col >> 8) & 255, col & 255];
    SKIN.forEach((skin, si) => {
      const oy = (ci * SKIN.length + si) * TILE;
      for (let f = 0; f < PFRAMES; f++) drawPerson(g, f * TILE, oy, f, shirt, skin);
    });
  });
  return c;
}
function drawPerson(g: CanvasRenderingContext2D, ox: number, oy: number, f: number, shirt: RGB, skin: RGB) {
  const pants = hex('#3b3550'), hair = hex('#4a3426'), dark = mix(shirt, [0, 0, 0], 0.3);
  if (f === 3) { // sleeping: lying down
    rect(g, ox + 4, oy + 12, 8, 3, shirt); rect(g, ox + 2, oy + 12, 3, 3, skin); rect(g, ox + 2, oy + 12, 3, 1, hair);
    px(g, ox + 12, oy + 8, hex('#ffffff')); px(g, ox + 13, oy + 7, hex('#ffffff'));
    return;
  }
  rect(g, ox + 5, oy + 15, 6, 1, [0, 0, 0], 0.25);
  // legs
  const legA = f === 1 ? 1 : 0, legB = f === 2 ? 1 : 0;
  rect(g, ox + 6, oy + 12, 1, 3 - legA, pants); rect(g, ox + 9, oy + 12, 1, 3 - legB, pants);
  // body
  rect(g, ox + 5, oy + 8, 6, 4, shirt); rect(g, ox + 5, oy + 11, 6, 1, dark);
  // arms
  if (f === 4) { rect(g, ox + 4, oy + 5, 1, 4, skin); rect(g, ox + 11, oy + 5, 1, 4, skin); }
  else { rect(g, ox + 4, oy + 8, 1, 3, skin); rect(g, ox + 11, oy + 8, 1, 3, skin); }
  // head
  rect(g, ox + 6, oy + 4, 4, 4, skin); rect(g, ox + 6, oy + 3, 4, 2, hair); px(g, ox + 7, oy + 6, hex('#2a2a2a')); px(g, ox + 9, oy + 6, hex('#2a2a2a'));
  if (f === 5) { rect(g, ox + 10, oy + 6, 4, 4, hex('#c08a40')); rect(g, ox + 10, oy + 6, 4, 1, hex('#e0b060')); }
}

// ---------------- UI icons (data URLs) ----------------
export function icon(kind: string, scale = 2): string {
  const { c, g } = canvas(8 * scale, 8 * scale);
  g.scale(scale, scale);
  const P = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  switch (kind) {
    case 'pop': R(2, 1, 4, 3, '#f1c9a5'); R(2, 0, 4, 1, '#4a3426'); R(1, 4, 6, 3, '#5b8de0'); R(2, 7, 1, 1, '#3b3550'); R(5, 7, 1, 1, '#3b3550'); break;
    case 'food': R(1, 3, 6, 4, '#c9a030'); R(2, 2, 4, 1, '#f0d050'); R(3, 1, 2, 1, '#7fcf5a'); P(2, 4, '#f0d050'); break;
    case 'wood': R(0, 3, 8, 2, '#8a5a30'); R(0, 5, 8, 2, '#a0703c'); P(0, 3, '#d8b080'); P(0, 5, '#d8b080'); break;
    case 'birth': R(2, 2, 4, 4, '#f6a6c0'); R(3, 1, 2, 6, '#f6a6c0'); R(1, 3, 6, 2, '#f6a6c0'); P(3, 3, '#ffffff'); break;
    case 'death': R(2, 1, 4, 6, '#9aa0a8'); R(1, 2, 6, 5, '#9aa0a8'); R(3, 3, 2, 1, '#5a5f66'); R(3.5, 2, 1, 3, '#5a5f66'); break;
    case 'heart': R(1, 2, 2, 2, '#e8445a'); R(5, 2, 2, 2, '#e8445a'); R(1, 3, 6, 2, '#e8445a'); R(2, 5, 4, 1, '#e8445a'); R(3, 6, 2, 1, '#e8445a'); P(2, 2, '#ff9aa8'); break;
    case 'dna': for (let y = 0; y < 8; y++) { const a = Math.round(3.5 + Math.sin(y * 0.9) * 3); const b = Math.round(3.5 - Math.sin(y * 0.9) * 3); P(a, y, '#5bd0e0'); P(b, y, '#e05bd0'); if (y % 2) R(Math.min(a, b), y, Math.abs(a - b), 1, '#ffffff55'); } break;
    case 'star': P(3, 0, '#ffd24a'); P(4, 0, '#ffd24a'); R(3, 1, 2, 2, '#ffd24a'); R(0, 3, 8, 1, '#ffd24a'); R(1, 4, 6, 1, '#ffd24a'); R(2, 5, 4, 1, '#ffd24a'); R(1, 6, 2, 1, '#ffd24a'); R(5, 6, 2, 1, '#ffd24a'); break;
    case 'house': R(1, 4, 6, 4, '#b0804c'); R(0, 3, 8, 1, '#c84a32'); R(1, 2, 6, 1, '#c84a32'); R(2, 1, 4, 1, '#c84a32'); R(3, 5, 2, 3, '#4a3020'); break;
    case 'farm': R(0, 0, 8, 8, '#7a5232'); for (let x = 1; x < 8; x += 3) { R(x, 2, 1, 2, '#f0d050'); R(x, 5, 1, 2, '#f0d050'); } break;
    case 'globe': R(1, 1, 6, 6, '#3f86c6'); R(2, 2, 2, 2, '#58a846'); R(4, 4, 2, 2, '#58a846'); R(5, 2, 1, 1, '#58a846'); break;
    case 'scroll': R(1, 1, 6, 6, '#e8d8a8'); R(1, 0, 6, 1, '#b09860'); R(1, 7, 6, 1, '#b09860'); for (let y = 2; y < 6; y++) R(2, y, 4, 1, y % 2 ? '#8a7a5a' : '#e8d8a8'); break;
    case 'chart': R(1, 5, 1, 2, '#58a846'); R(3, 3, 1, 4, '#f0d050'); R(5, 1, 1, 6, '#e8445a'); R(0, 7, 8, 1, '#ffffff'); break;
    case 'save': R(1, 1, 6, 6, '#5b8de0'); R(2, 1, 4, 2, '#ffffff'); R(2, 4, 4, 3, '#2a3a6a'); break;
    case 'eye': R(1, 3, 6, 2, '#ffffff'); R(2, 2, 4, 4, '#ffffff'); R(3, 3, 2, 2, '#2a2a2a'); break;
  }
  return c.toDataURL();
}

// ---------------- flags ----------------
export const FLAG_COUNT = 8;
export function drawFlag(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: number, color: number) {
  const col = '#' + color.toString(16).padStart(6, '0'), light = '#f4efe2', dark = '#2a2438';
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.fillStyle = light;
  switch (kind % FLAG_COUNT) {
    case 0: break;
    case 1: g.fillRect(x, y + h / 3, w, h / 3); break;
    case 2: g.fillRect(x + w / 3, y, w / 3, h); break;
    case 3: g.fillRect(x, y + h * 0.4, w, h * 0.2); g.fillRect(x + w * 0.3, y, w * 0.15, h); break;
    case 4: for (let i = 0; i < Math.min(w, h); i++) { g.fillRect(x + i * w / h, y + i, 2, 1); } break;
    case 5: g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) / 4, 0, Math.PI * 2); g.fill(); break;
    case 6: g.fillStyle = dark; g.fillRect(x, y, w / 2, h / 2); g.fillRect(x + w / 2, y + h / 2, w / 2, h / 2); break;
    case 7: g.beginPath(); g.moveTo(x, y); g.lineTo(x + w / 2, y + h / 2); g.lineTo(x, y + h); g.fill(); break;
  }
  g.strokeStyle = dark; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
export function flagURL(kind: number, color: number, w = 24, h = 16) {
  const { c, g } = canvas(w, h); drawFlag(g, 0, 0, w, h, kind, color); return c.toDataURL();
}

export const CIV_COLORS = [0xd94a3a, 0x3a7fd9, 0xe0b62a, 0x7a4ad9, 0x2ab08a, 0xe0732a, 0xd94a9a, 0x5a6a7a];
