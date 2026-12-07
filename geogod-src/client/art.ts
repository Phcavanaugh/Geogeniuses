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
  HOUSE: 66, HOUSE_SNOW: 67, STONE_HOUSE: 68, STONE_HOUSE_SNOW: 69, GRANARY: 70, WELL: 71, SCHOOL: 72, SITE: 73,
  FIRE: 76,          // 4 frames 76-79
  ROAD: 80,          // 16 autotile frames 80-95: bit 1 N, 2 E, 4 S, 8 W
  TOWNHOUSE: 96, TOWNHOUSE_SNOW: 97, APARTMENT: 98, TOWER: 99, SKYSCRAPER: 100, MARKET: 101, KEEP: 102, LIBRARY: 103,
  HOSPITAL: 104, POWER_PLANT: 105, SPACEPORT: 106, WINDMILL: 108 /* 4 frames 108-111 */, FACTORY: 112 /* 4 frames 112-115 */,
  COUNT: 128,
};

/** Boats: 32x16 frames, 8 per row, one row per boat type. Columns: 0-1 back layer (bob A/B, drawn behind
 *  the person), 2-3 front layer (hull in front, hides the legs), 4-6 wake behind a moving boat, 7 spare.
 *  All face right; the person stands centred at x 16 with feet on y 13. */
export const BOAT = { W: 32, H: 16, COLS: 8, RAFT: 0, CANOE: 1, SAIL: 2, STEAM: 3, MOTOR: 4, HOVER: 5, ROWS: 6 };
export function makeBoatSheet(): HTMLCanvasElement {
  const { c, g } = canvas(BOAT.W * BOAT.COLS, BOAT.H * BOAT.ROWS);
  const R = (x: number, y: number, w: number, h: number, col: string) => rect(g, x, y, w, h, hex(col));
  for (let row = 0; row < BOAT.ROWS; row++) for (let b = 0; b < 2; b++) {
    const y0 = row * BOAT.H, bk = (BOAT.COLS * 0 + b) * BOAT.W, fr = (2 + b) * BOAT.W, o = b; // bob 1px
    const back = (x: number, y: number, w: number, h: number, col: string) => R(bk + x, y0 + y + o, w, h, col);
    const front = (x: number, y: number, w: number, h: number, col: string) => R(fr + x, y0 + y + o, w, h, col);
    switch (row) {
      case BOAT.RAFT: back(6, 10, 20, 2, '#8a5a2a'); front(6, 12, 20, 2, '#a07040'); for (let k = 7; k < 26; k += 3) front(k, 12, 1, 2, '#6b4422'); front(25, 6, 1, 6, '#6b4a2e'); break;
      case BOAT.CANOE: back(5, 10, 22, 1, '#5a3a1a'); front(4, 11, 24, 3, '#7a4a22'); front(2, 10, 3, 2, '#7a4a22'); front(27, 9, 3, 3, '#7a4a22'); front(8, 12, 16, 1, '#c84a3a'); break;
      case BOAT.SAIL: back(20, 1, 1, 10, '#5a3a1a'); for (let k = 0; k < 8; k++) back(21, 2 + k, 1 + Math.floor(k * 0.8), 1, '#f0ece2'); back(4, 10, 24, 2, '#6b4422'); front(3, 11, 26, 3, '#8a5a2a'); front(5, 14, 22, 1, '#5a3a1a'); break;
      case BOAT.STEAM: back(22, 2, 3, 6, '#b04040'); back(22, 2, 3, 1, '#2a2e36'); back(2, 9, 28, 2, '#e8e8ea'); front(1, 11, 30, 3, '#3a3f4a'); front(1, 13, 30, 1, '#b04040'); front(28, 9, 3, 2, '#3a3f4a'); break;
      case BOAT.MOTOR: back(6, 10, 18, 1, '#d8dde4'); front(4, 11, 24, 3, '#e8ecf0'); front(4, 13, 24, 1, '#3a7ac8'); front(26, 9, 3, 2, '#e8ecf0'); front(2, 11, 2, 2, '#2a2e36'); break;
      case BOAT.HOVER: back(4, 9, 24, 2, '#2ab0b0'); front(3, 11, 26, 2, '#d8f4f4'); front(3, 13, 26, 1, '#a0f0ff'); front(6, 14, 20, 1, '#2a6a8a'); break;
    }
    // wake: frothy lines trailing to the left
    for (let k = 0; k < 3; k++) { const wx = (4 + k) * BOAT.W, wy = y0 + 12; R(wx + 2 + k * 2, wy, 6 - k, 1, '#ffffff'); R(wx + 6 + k, wy + 2, 4, 1, '#d8ecff'); R(wx + 1 + k, wy - 2, 3, 1, '#d8ecff'); }
  }
  return c;
}

/** Wall autotiles: 16x16, row 0 palisade, row 1 stone wall; column = mask of connected sides (1 N, 2 E, 4 S, 8 W). */
export function makeWallSheet(): HTMLCanvasElement {
  const { c, g } = canvas(16 * TILE, 2 * TILE);
  for (let row = 0; row < 2; row++) for (let m = 0; m < 16; m++) {
    const x = m * TILE, y = row * TILE;
    const seg = (sx: number, sy: number, w: number, h: number) => {
      if (row === 0) { // stakes
        if (w >= h) for (let k = sx; k < sx + w; k += 3) { rect(g, x + k, y + sy - 3, 2, h + 3, hex('#8a5a2a')); px(g, x + k, y + sy - 4, hex('#5a3a1a')); }
        else for (let k = sy; k < sy + h; k += 3) { rect(g, x + sx, y + k - 2, w, 2, hex('#8a5a2a')); rect(g, x + sx, y + k, w, 1, hex('#5a3a1a')); }
      } else { // stone
        rect(g, x + sx, y + sy - 2, w, h + 2, hex('#8f8a82')); rect(g, x + sx, y + sy - 3, w, 1, hex('#b3ada4')); rect(g, x + sx, y + sy + h - 1, w, 1, hex('#6e6962'));
      }
    };
    seg(5, 6, 6, 6);
    if (m & 1) seg(5, 0, 6, 7); if (m & 4) seg(5, 10, 6, 6);
    if (m & 2) seg(10, 6, 6, 6); if (m & 8) seg(0, 6, 6, 6);
  }
  return c;
}

/** Map tiles that appear with technology, stacked under the overlay sheet (frame numbers start at 128). */
export const TX = {
  COBBLE: 128,   // 16 road autotiles (stone roads)
  PAVED: 144,    // 16 road autotiles (modern transport)
  RAIL: 160,     // 16 rail autotiles (railways)
  PASTURE: 176,  // 2 frames: grazing animals (domestication)
  MFARM: 178,    // 5 frames: machine-farmed field stages 0 tilled, 1 sprouts, 2 growing, 3 ripe, 4 frozen (mechanized farming)
  RAFT: 184, SAIL: 186, SHIP: 188, // 2 frames each, facing right (fishing / navigation / steam power)
  LAMP: 190,     // street lamp (electricity)
  MIL: 192,      // military: 192 palisade gate, 193 stone gatehouse, 194 watchtower, 195 barracks, 196 armory, 197 fort
  COUNT: 80,
};
export function makeTechTileSheet(): HTMLCanvasElement {
  const cols = 16, { c, g } = canvas(cols * TILE, (TX.COUNT / cols) * TILE);
  const at = (i: number) => [((i - 128) % cols) * TILE, Math.floor((i - 128) / cols) * TILE] as const;
  const road = (base: number, a: RGB, b: RGB, deco: (x: number, y: number, m: number) => void) => {
    for (let m = 0; m < 16; m++) {
      const [x, y] = at(base + m);
      rect(g, x + 4, y + 4, 8, 8, a);
      if (m & 1) rect(g, x + 4, y, 8, 5, a);
      if (m & 2) rect(g, x + 11, y + 4, 5, 8, a);
      if (m & 4) rect(g, x + 4, y + 11, 8, 5, a);
      if (m & 8) rect(g, x, y + 4, 5, 8, a);
      for (let yy = 0; yy < 16; yy += 2) for (let xx = (yy / 2) % 2; xx < 16; xx += 3) {
        const inside = (xx >= 4 && xx < 12 && yy >= 4 && yy < 12) || (m & 1 && xx >= 4 && xx < 12 && yy < 5) || (m & 2 && yy >= 4 && yy < 12 && xx >= 11) || (m & 4 && xx >= 4 && xx < 12 && yy >= 11) || (m & 8 && yy >= 4 && yy < 12 && xx < 5);
        if (inside) px(g, x + xx, y + yy, b);
      }
      deco(x, y, m);
    }
  };
  road(TX.COBBLE, hex('#a8a29a'), hex('#8a847c'), () => {});
  road(TX.PAVED, hex('#4a4d56'), hex('#43464e'), (x, y, m) => {
    const line = hex('#e8d070');
    if ((m & 5) === 5 && !(m & 10)) for (let k = 0; k < 16; k += 4) rect(g, x + 7, y + k, 2, 2, line);
    else if ((m & 10) === 10 && !(m & 5)) for (let k = 0; k < 16; k += 4) rect(g, x + k, y + 7, 2, 2, line);
  });
  // rails: gravel bed, wooden sleepers, two steel rails
  for (let m = 0; m < 16; m++) {
    const [x, y] = at(TX.RAIL + m), bed = hex('#8f8478'), tie = hex('#6b4a2e'), steel = hex('#c8ccd4');
    const ns = (m & 5) !== 0 || m === 0, ew = (m & 10) !== 0;
    if (ns) { rect(g, x + 4, y + ((m & 1) ? 0 : 4), 8, (m & 1 ? 4 : 0) + 8 + (m & 4 ? 4 : 0), bed); }
    if (ew) { rect(g, x + ((m & 8) ? 0 : 4), y + 4, (m & 8 ? 4 : 0) + 8 + (m & 2 ? 4 : 0), 8, bed); }
    if (ns) { for (let k = (m & 1 ? 1 : 5); k < (m & 4 ? 16 : 12); k += 3) rect(g, x + 4, y + k, 8, 1, tie); rect(g, x + 5, y + (m & 1 ? 0 : 4), 1, (m & 1 ? 4 : 0) + 8 + (m & 4 ? 4 : 0), steel); rect(g, x + 10, y + (m & 1 ? 0 : 4), 1, (m & 1 ? 4 : 0) + 8 + (m & 4 ? 4 : 0), steel); }
    if (ew) { for (let k = (m & 8 ? 1 : 5); k < (m & 2 ? 16 : 12); k += 3) rect(g, x + k, y + 4, 1, 8, tie); rect(g, x + (m & 8 ? 0 : 4), y + 5, (m & 8 ? 4 : 0) + 8 + (m & 2 ? 4 : 0), 1, steel); rect(g, x + (m & 8 ? 0 : 4), y + 10, (m & 8 ? 4 : 0) + 8 + (m & 2 ? 4 : 0), 1, steel); }
  }
  // pasture: fenced grass with sheep (2 frames: grazing heads up/down)
  for (let f = 0; f < 2; f++) {
    const [x, y] = at(TX.PASTURE + f), post = hex('#8a6a3a');
    rect(g, x + 1, y + 2, 14, 1, post); rect(g, x + 1, y + 13, 14, 1, post); rect(g, x + 1, y + 2, 1, 12, post); rect(g, x + 14, y + 2, 1, 12, post);
    for (const [sx, sy] of [[4, 5], [9, 8]] as const) { rect(g, x + sx, y + sy, 4, 3, hex('#f0ece2')); rect(g, x + sx + (f ? 3 : 3), y + sy + (f ? 1 : 0), 2, 2, hex('#3a3430')); px(g, x + sx, y + sy + 3, hex('#3a3430')); px(g, x + sx + 3, y + sy + 3, hex('#3a3430')); }
  }
  // machine-farmed fields: long straight rows edge to edge
  const mcol: RGB[] = [hex('#7a5a36'), hex('#8fcf5a'), hex('#5fa83e'), hex('#e8c040'), hex('#dfe8ee')];
  for (let st = 0; st < 5; st++) {
    const [x, y] = at(TX.MFARM + st);
    rect(g, x, y, 16, 16, hex('#6b4e30'));
    for (let r = 1; r < 16; r += 3) rect(g, x, y + r, 16, 2, st === 0 ? hex('#7a5a36') : mcol[st]);
  }
  // boats facing right, 2 bobbing frames each
  for (let f = 0; f < 2; f++) {
    let [x, y] = at(TX.RAFT + f); const b = f;
    rect(g, x + 3, y + 9 + b, 10, 3, hex('#a07040')); for (let k = 3; k < 13; k += 2) px(g, x + k, y + 9 + b, hex('#7a5230')); rect(g, x + 7, y + 4 + b, 1, 5, hex('#6b4a2e'));
    [x, y] = at(TX.SAIL + f);
    rect(g, x + 2, y + 10 + b, 12, 3, hex('#8a5a2a')); rect(g, x + 3, y + 13 + b, 10, 1, hex('#5a3a1a')); rect(g, x + 8, y + 2 + b, 1, 8, hex('#5a3a1a'));
    for (let k = 0; k < 7; k++) rect(g, x + 3 + Math.floor(k / 1.5), y + 3 + k + b, 5 - Math.floor(k / 1.5), 1, hex('#f0ece2'));
    [x, y] = at(TX.SHIP + f);
    rect(g, x + 1, y + 9 + b, 14, 4, hex('#3a3f4a')); rect(g, x + 1, y + 12 + b, 14, 1, hex('#b04040')); rect(g, x + 4, y + 6 + b, 7, 3, hex('#e8e8ea')); rect(g, x + 9, y + 3 + b, 2, 3, hex('#b04040')); px(g, x + 10, y + 1 + b, hex('#c8ccd4'));
  }
  // military buildings (flags and banners in the roof key colours, so they take the civ's colour)
  { const K = hex('#ff00ff'), K2 = hex('#cc00cc'), wood = hex('#8a5a2a'), dark = hex('#5a3a1a'), stone = hex('#a8a29a'), stone2 = hex('#7a756e'), black = hex('#2a2e36');
    let [x, y] = at(TX.MIL); // palisade gate
    for (let k = 1; k < 16; k += 3) { rect(g, x + k, y + 4, 2, 11, wood); px(g, x + k, y + 3, dark); }
    rect(g, x + 5, y + 8, 6, 7, dark); rect(g, x + 7, y + 1, 1, 4, dark); rect(g, x + 8, y + 1, 3, 2, K);
    [x, y] = at(TX.MIL + 1); // stone gatehouse
    rect(g, x + 1, y + 4, 14, 11, stone); for (let k = 1; k < 15; k += 3) rect(g, x + k, y + 2, 2, 2, stone); rect(g, x + 5, y + 8, 6, 7, dark); rect(g, x + 1, y + 9, 14, 1, stone2); rect(g, x + 7, y + 0, 1, 3, black); rect(g, x + 8, y + 0, 3, 2, K);
    [x, y] = at(TX.MIL + 2); // watchtower
    rect(g, x + 4, y + 6, 1, 9, wood); rect(g, x + 11, y + 6, 1, 9, wood); for (let k = 7; k < 15; k += 3) rect(g, x + 4, y + k, 8, 1, dark);
    rect(g, x + 3, y + 3, 10, 3, wood); rect(g, x + 2, y + 1, 12, 2, K2); rect(g, x + 4, y + 0, 8, 1, K);
    [x, y] = at(TX.MIL + 3); // barracks
    rect(g, x + 1, y + 7, 14, 8, wood); rect(g, x + 0, y + 4, 16, 3, K2); rect(g, x + 1, y + 3, 14, 1, K); for (let k = 3; k < 14; k += 4) rect(g, x + k, y + 9, 2, 2, black); rect(g, x + 7, y + 11, 2, 4, dark);
    [x, y] = at(TX.MIL + 4); // armory
    rect(g, x + 1, y + 6, 14, 9, stone2); rect(g, x + 0, y + 4, 16, 2, K2); rect(g, x + 3, y + 8, 1, 6, hex('#c8ccd4')); rect(g, x + 6, y + 8, 1, 6, hex('#c8ccd4')); px(g, x + 3, y + 7, hex('#e8e8ea')); px(g, x + 6, y + 7, hex('#e8e8ea')); rect(g, x + 10, y + 9, 4, 4, hex('#ffb040')); rect(g, x + 11, y + 2, 2, 4, black);
    [x, y] = at(TX.MIL + 5); // fort
    rect(g, x + 0, y + 5, 16, 10, stone); for (let k = 0; k < 16; k += 3) rect(g, x + k, y + 3, 2, 2, stone); rect(g, x + 6, y + 9, 4, 6, dark); rect(g, x + 1, y + 7, 3, 1, black); rect(g, x + 12, y + 7, 3, 1, black); rect(g, x + 8, y + 0, 1, 4, black); rect(g, x + 9, y + 0, 4, 2, K);
  }
  // street lamp
  { const [x, y] = at(TX.LAMP); rect(g, x + 7, y + 4, 2, 11, hex('#3a3f4a')); rect(g, x + 6, y + 3, 4, 2, hex('#ffe08a')); rect(g, x + 6, y + 15, 4, 1, hex('#2a2e36')); }
  return c;
}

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
  // ---- Phase 2 buildings ----
  const shadow = (x: number, y: number, w: number) => rect(g, x + 8 - w / 2, y + 15, w, 1, [0, 0, 0], 0.25);
  for (let sn = 0; sn < 2; sn++) {
    // timber house: wider, plank walls, window, chimney
    let [x, y] = at(OV.HOUSE + sn);
    shadow(x, y, 15);
    rect(g, x + 1, y + 7, 14, 8, hex('#c49058')); for (let k = 0; k < 8; k += 2) rect(g, x + 1, y + 7 + k, 14, 1, hex('#a8763e'));
    rect(g, x + 3, y + 10, 3, 2, hex('#ffe08a')); rect(g, x + 10, y + 10, 3, 2, hex('#ffe08a')); rect(g, x + 7, y + 11, 2, 4, hex('#4a3020'));
    const roof = sn ? hex('#eef3f6') : hex('#8a3a2a'), roofD = sn ? hex('#c9d6de') : hex('#6a2a20');
    for (let k = 0; k < 6; k++) rect(g, x + 1 + Math.max(0, 5 - k) - 0, y + 1 + k, 14 - 2 * Math.max(0, 5 - k), 1, k % 2 ? roofD : roof);
    rect(g, x + 11, y + 1, 2, 3, hex('#6b665f'));
    // stone house: grey blocks, slate roof
    [x, y] = at(OV.STONE_HOUSE + sn);
    shadow(x, y, 15);
    rect(g, x + 1, y + 6, 14, 9, hex('#a8a29a'));
    for (let row = 0; row < 9; row += 2) for (let col = (row / 2) % 2 ? 0 : 2; col < 14; col += 4) rect(g, x + 1 + col, y + 6 + row, 1, 2, hex('#7d776f'));
    for (let row = 1; row < 9; row += 2) rect(g, x + 1, y + 6 + row, 14, 1, hex('#8f8981'));
    rect(g, x + 3, y + 9, 3, 3, hex('#ffe08a')); rect(g, x + 10, y + 9, 3, 3, hex('#ffe08a')); rect(g, x + 7, y + 10, 2, 5, hex('#3a2a1a'));
    const sl = sn ? hex('#eef3f6') : hex('#4a5a7a'), slD = sn ? hex('#c9d6de') : hex('#36445e');
    for (let k = 0; k < 5; k++) rect(g, x + 4 - k + 1, y + 1 + k, 8 + 2 * k - 2, 1, k % 2 ? slD : sl);
  }
  { // granary: round silo with conical roof
    const [x, y] = at(OV.GRANARY); shadow(x, y, 12);
    rect(g, x + 3, y + 6, 10, 9, hex('#d8b878')); for (let k = 0; k < 9; k += 3) rect(g, x + 3, y + 6 + k, 10, 1, hex('#b89858'));
    for (let k = 0; k < 5; k++) rect(g, x + 8 - k - 1, y + 1 + k, 2 * k + 2, 1, hex('#c9a030'));
    rect(g, x + 7, y + 11, 2, 4, hex('#6b4a2e'));
  }
  { // well
    const [x, y] = at(OV.WELL); shadow(x, y, 10);
    rect(g, x + 4, y + 9, 8, 6, hex('#9a948c')); rect(g, x + 5, y + 10, 6, 2, hex('#3a6aa8'));
    rect(g, x + 4, y + 4, 1, 6, hex('#6b4a2e')); rect(g, x + 11, y + 4, 1, 6, hex('#6b4a2e')); rect(g, x + 3, y + 3, 10, 2, hex('#8a3a2a'));
    rect(g, x + 7, y + 5, 2, 3, hex('#8a6a3a'));
  }
  { // school: long building with bell
    const [x, y] = at(OV.SCHOOL); shadow(x, y, 16);
    rect(g, x, y + 7, 16, 8, hex('#e8dcc0')); rect(g, x + 2, y + 9, 2, 2, hex('#5b8de0')); rect(g, x + 6, y + 9, 2, 2, hex('#5b8de0')); rect(g, x + 12, y + 9, 2, 2, hex('#5b8de0'));
    rect(g, x + 9, y + 11, 2, 4, hex('#4a3020'));
    for (let k = 0; k < 4; k++) rect(g, x + 3 - k + 1, y + 3 + k, 12 + 2 * k - 2, 1, hex('#2a6a5a'));
    rect(g, x + 7, y, 2, 3, hex('#f2c14e'));
  }
  { // construction site / upgrade scaffold
    const [x, y] = at(OV.SITE); const wood = hex('#8a5a30');
    for (const cx of [2, 7, 13]) rect(g, x + cx, y + 4, 1, 11, wood);
    rect(g, x + 2, y + 4, 12, 1, wood); rect(g, x + 2, y + 9, 12, 1, wood);
    rect(g, x + 4, y + 13, 4, 2, hex('#a8a29a')); rect(g, x + 9, y + 13, 4, 2, hex('#a0703c'));
  }
  // fire: 4 flickering frames
  for (let f = 0; f < 4; f++) {
    const [x, y] = at(OV.FIRE + f);
    const r = new Rng('fire' + f);
    for (let k = 0; k < 7; k++) {
      const fx = 1 + r.int(13), h = 4 + r.int(9);
      for (let j = 0; j < h; j++) {
        const col = j < h * 0.3 ? hex('#ffe46a') : j < h * 0.7 ? hex('#ff9a2a') : hex('#d8402a');
        rect(g, x + fx + (j % 3 === 0 ? 1 : 0), y + 15 - j, Math.max(1, 3 - Math.floor(j / 3)), 1, col, 0.9);
      }
    }
    for (let k = 0; k < 3; k++) px(g, x + r.int(16), y + r.int(5), hex('#8a8680'), 0.7);
  }
  // ---- later-era buildings ----
  const shadowW = (x: number, y: number, w: number) => rect(g, x + 8 - w / 2, y + 15, w, 1, [0, 0, 0], 0.28);
  const win = (x: number, y: number, lit = true) => rect(g, x, y, 1, 1, lit ? hex('#ffe08a') : hex('#4a5a7a'));
  for (let sn = 0; sn < 2; sn++) { // townhouse: two storeys, brick, steep roof
    const [x, y] = at(OV.TOWNHOUSE + sn); shadowW(x, y, 14);
    rect(g, x + 2, y + 5, 12, 10, hex('#b0563c')); for (let k = 6; k < 15; k += 2) rect(g, x + 2, y + k, 12, 1, hex('#94462f'));
    for (const wx of [4, 7, 10]) { win(x + wx, y + 7); win(x + wx + 1, y + 7); win(x + wx, y + 11); win(x + wx + 1, y + 11); }
    rect(g, x + 7, y + 12, 2, 3, hex('#3a2a1a'));
    const rf = sn ? hex('#eef3f6') : hex('#3e4660');
    for (let k = 0; k < 5; k++) rect(g, x + 2 + Math.max(0, 4 - k) / 1, y + k, 12 - 2 * Math.max(0, 4 - k), 1, rf);
    rect(g, x + 11, y, 1, 3, hex('#6b665f'));
  }
  { const [x, y] = at(OV.APARTMENT); shadowW(x, y, 14); // 3-storey block
    rect(g, x + 2, y + 2, 12, 13, hex('#c8b89a')); rect(g, x + 2, y + 2, 12, 1, hex('#8a7a62'));
    for (let fl = 0; fl < 4; fl++) for (const wx of [3, 6, 9, 12]) win(x + wx, y + 4 + fl * 3, (fl + wx) % 3 !== 0);
    rect(g, x + 7, y + 13, 2, 2, hex('#3a2a1a')); }
  { const [x, y] = at(OV.TOWER); shadowW(x, y, 12); // glassy tower block
    rect(g, x + 3, y, 10, 15, hex('#7f8fa8')); rect(g, x + 3, y, 10, 1, hex('#5a6a82'));
    for (let fl = 0; fl < 7; fl++) for (const wx of [4, 6, 8, 10]) win(x + wx, y + 2 + fl * 2, (fl * 3 + wx) % 4 !== 0); }
  { const [x, y] = at(OV.SKYSCRAPER); shadowW(x, y, 10); // slim glass skyscraper with spire
    rect(g, x + 4, y + 2, 8, 13, hex('#5f86b8')); rect(g, x + 4, y + 2, 2, 13, hex('#86aee0')); rect(g, x + 7, y, 2, 2, hex('#cfd8e2'));
    for (let fl = 0; fl < 6; fl++) rect(g, x + 4, y + 4 + fl * 2, 8, 1, hex('#3f5f8a')); px(g, x + 8, y, hex('#e8445a')); }
  { const [x, y] = at(OV.MARKET); shadowW(x, y, 15); // striped awnings and stalls
    for (let k = 0; k < 3; k++) { const sx = x + 1 + k * 5; rect(g, sx, y + 9, 4, 6, hex('#8a6a3a')); for (let j = 0; j < 4; j++) rect(g, sx + j, y + 6, 1, 3, j % 2 ? hex('#f4efe2') : [hex('#d94a3a'), hex('#3a7fd9'), hex('#e0b62a')][k]); rect(g, sx + 1, y + 10, 2, 1, hex('#f0d050')); } }
  { const [x, y] = at(OV.KEEP); shadowW(x, y, 16); // stone keep with battlements and flag
    rect(g, x + 1, y + 5, 14, 10, hex('#9a948c')); for (let k = 1; k < 15; k += 3) rect(g, x + k, y + 3, 2, 2, hex('#9a948c'));
    for (let row = 6; row < 15; row += 2) rect(g, x + 1, y + row, 14, 1, hex('#847e76'));
    rect(g, x + 6, y + 10, 4, 5, hex('#3a2a1a')); rect(g, x + 3, y + 7, 1, 2, hex('#2a2a2a')); rect(g, x + 12, y + 7, 1, 2, hex('#2a2a2a'));
    rect(g, x + 8, y, 1, 4, hex('#5a4a3a')); rect(g, x + 9, y, 3, 2, hex('#d94a3a')); }
  { const [x, y] = at(OV.LIBRARY); shadowW(x, y, 16); // columns and pediment
    rect(g, x + 1, y + 13, 14, 2, hex('#d8d0c0')); for (const cx of [2, 5, 8, 11, 13]) rect(g, x + cx, y + 7, 1, 6, hex('#ece4d4'));
    rect(g, x + 1, y + 6, 14, 1, hex('#c8c0b0')); for (let k = 0; k < 4; k++) rect(g, x + 4 - k + 1, y + 2 + k, 8 + 2 * k - 2, 1, hex('#b8b0a0')); }
  { const [x, y] = at(OV.HOSPITAL); shadowW(x, y, 16);
    rect(g, x + 1, y + 4, 14, 11, hex('#f0ece4')); rect(g, x + 1, y + 4, 14, 1, hex('#c8c0b0'));
    for (const wx of [3, 11]) for (const wy of [7, 10]) { win(x + wx, y + wy, false); win(x + wx + 1, y + wy, false); }
    rect(g, x + 7, y + 6, 2, 6, hex('#3fae5a')); rect(g, x + 5, y + 8, 6, 2, hex('#3fae5a')); rect(g, x + 7, y + 13, 2, 2, hex('#5a6a82')); }
  { const [x, y] = at(OV.POWER_PLANT); shadowW(x, y, 16); // cooling tower + block
    rect(g, x + 1, y + 9, 8, 6, hex('#8a8f9f')); for (let k = 0; k < 10; k++) { const w = 6 - Math.abs(k - 5) * 0.5; rect(g, x + 12 - w / 2, y + 5 + k, w, 1, hex('#c8ccd4')); }
    rect(g, x + 3, y + 11, 2, 2, hex('#ffe46a')); rect(g, x + 10, y + 2, 4, 2, hex('#e8ecf0'), 0.8); }
  { const [x, y] = at(OV.SPACEPORT); shadowW(x, y, 16); // launch pad and rocket
    rect(g, x + 1, y + 13, 14, 2, hex('#6a6f7f')); rect(g, x + 7, y + 3, 3, 10, hex('#f0f0f4')); rect(g, x + 7, y + 1, 3, 2, hex('#e8445a')); px(g, x + 8, y, hex('#e8445a'));
    rect(g, x + 6, y + 10, 1, 3, hex('#5b8de0')); rect(g, x + 10, y + 10, 1, 3, hex('#5b8de0')); rect(g, x + 2, y + 6, 1, 7, hex('#a0a4b0')); rect(g, x + 2, y + 6, 5, 1, hex('#a0a4b0')); }
  for (let f = 0; f < 4; f++) { // windmill with turning sails
    const [x, y] = at(OV.WINDMILL + f); shadowW(x, y, 8);
    rect(g, x + 5, y + 7, 6, 8, hex('#e0d0b0')); rect(g, x + 5, y + 7, 6, 1, hex('#8a3a2a')); rect(g, x + 7, y + 12, 2, 3, hex('#5a3d28'));
    const cx = x + 8, cy = y + 6;
    const angs = [0, Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8].map(a => a + f * 0);
    const a0 = (f * Math.PI) / 8;
    for (let k = 0; k < 4; k++) { const a = a0 + (k * Math.PI) / 2; for (let r = 1; r <= 5; r++) px(g, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), hex('#7a5a3a')); }
    void angs; px(g, cx, cy, hex('#3a2a1a'));
  }
  for (let f = 0; f < 4; f++) { // factory with drifting smoke
    const [x, y] = at(OV.FACTORY + f); shadowW(x, y, 16);
    rect(g, x + 1, y + 8, 14, 7, hex('#8a5a4a')); for (let k = 0; k < 3; k++) { rect(g, x + 2 + k * 4, y + 6, 4, 2, hex('#8a5a4a')); px(g, x + 2 + k * 4, y + 6, hex('#6a443a')); }
    rect(g, x + 12, y + 2, 2, 6, hex('#5a4a44')); for (const wx of [3, 7, 10]) win(x + wx, y + 11);
    for (let k = 0; k < 3; k++) rect(g, x + 12 + ((k + f) % 3) - 1, y + 1 - k + ((f + k) % 2), 2, 1, hex('#c8ccd4'), 0.8 - k * 0.2);
  }
  // roads: dirt paths that connect to neighbours (bitmask N1 E2 S4 W8)
  const dirt = hex('#b08a5a'), dirtD = hex('#97744a');
  for (let m = 0; m < 16; m++) {
    const [x, y] = at(OV.ROAD + m);
    rect(g, x + 5, y + 5, 6, 6, dirt);
    if (m & 1) rect(g, x + 5, y, 6, 6, dirt);
    if (m & 2) rect(g, x + 10, y + 5, 6, 6, dirt);
    if (m & 4) rect(g, x + 5, y + 10, 6, 6, dirt);
    if (m & 8) rect(g, x, y + 5, 6, 6, dirt);
    for (let k = 0; k < 10; k++) { const px_ = 5 + ((k * 7) % 6), py = 5 + ((k * 5) % 6); px(g, x + px_, y + py, dirtD); }
  }
  return c;
}

function blob(g: CanvasRenderingContext2D, cx: number, cy: number, rad: number, a: RGB, b: RGB) {
  for (let y = -Math.ceil(rad); y <= rad; y++) for (let x = -Math.ceil(rad); x <= rad; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d <= rad) px(g, Math.round(cx + x), Math.round(cy + y), (x + y < -1 && d < rad - 1) ? b : a);
  }
  px(g, Math.round(cx - rad / 2), Math.round(cy - rad / 2), mix(b, [255, 255, 255], 0.3));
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
    case 'bolt': R(4, 0, 3, 1, '#ffe46a'); R(3, 1, 3, 1, '#ffe46a'); R(2, 2, 3, 1, '#ffe46a'); R(2, 3, 5, 1, '#ffd24a'); R(4, 4, 2, 1, '#ffd24a'); R(3, 5, 2, 1, '#ffd24a'); R(2, 6, 2, 1, '#f0b030'); R(1, 7, 2, 1, '#f0b030'); break;
    case 'bulb': R(2, 0, 4, 1, '#ffe46a'); R(1, 1, 6, 3, '#ffe46a'); R(2, 4, 4, 1, '#ffd24a'); R(3, 5, 2, 1, '#a9b0cf'); R(3, 6, 2, 1, '#8a8f9f'); P(2, 1, '#ffffff'); break;
    case 'mana': R(3, 0, 2, 1, '#9cc4ff'); R(2, 1, 4, 2, '#5b8de0'); R(1, 3, 6, 3, '#5b8de0'); R(2, 6, 4, 1, '#3a5aa8'); P(2, 3, '#c8dbff'); break;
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

// Power icons: one small glyph per category, tinted by category colour.
export const POWER_COLORS: Record<string, string> = { creation: '#6fcf5a', blessing: '#f2c14e', civilization: '#9cc4ff', destruction: '#ff7a5a', genetic: '#e05bd0' };
export function powerIcon(cat: string, key: string, scale = 3): string {
  const c = document.createElement('canvas'); c.width = c.height = 10 * scale; const g = c.getContext('2d')!; g.scale(scale, scale);
  const col = POWER_COLORS[cat] ?? '#ffffff';
  const R = (x: number, y: number, w: number, h: number, cc = col) => { g.fillStyle = cc; g.fillRect(x, y, w, h); };
  g.fillStyle = '#0e1226'; g.fillRect(0, 0, 10, 10);
  const shapes: Record<string, () => void> = {
    bless_wilds: () => { R(4, 5, 2, 4, '#6b4a2e'); R(2, 2, 6, 4); R(3, 1, 4, 1); R(3, 3, 1, 1, '#d9304a'); R(6, 4, 1, 1, '#d9304a'); },
    grow_forest: () => { R(1, 6, 1, 3, '#6b4a2e'); R(0, 3, 3, 3); R(6, 6, 1, 3, '#6b4a2e'); R(5, 2, 3, 4); R(4, 4, 1, 1); },
    fertile_soil: () => { R(1, 6, 8, 3, '#7a5232'); R(2, 4, 1, 2); R(5, 3, 1, 3); R(7, 5, 1, 1); },
    spring: () => { R(2, 5, 6, 3, '#3f86c6'); R(4, 1, 2, 4, '#9cc4ff'); R(3, 2, 1, 1, '#9cc4ff'); R(6, 2, 1, 1, '#9cc4ff'); },
    raise_land: () => { R(1, 7, 8, 2, '#3f86c6'); R(3, 3, 4, 4); R(4, 1, 2, 2); },
    settlers: () => { R(1, 2, 2, 2, '#f1c9a5'); R(1, 4, 2, 4); R(6, 2, 2, 2, '#f1c9a5'); R(6, 4, 2, 4, '#9cc4ff'); },
    heal: () => { R(4, 1, 2, 8); R(1, 4, 8, 2); },
    feast: () => { R(1, 5, 8, 3, '#c08a40'); R(2, 3, 2, 2); R(5, 2, 3, 3, '#d9304a'); },
    rain: () => { R(1, 1, 8, 3, '#a9b0cf'); R(2, 5, 1, 2, '#5b8de0'); R(5, 6, 1, 2, '#5b8de0'); R(7, 5, 1, 2, '#5b8de0'); },
    bless_harvest: () => { for (const x of [2, 4, 6]) { R(x, 3, 1, 6, '#c9a030'); R(x, 2, 1, 2, '#f0d050'); } },
    fertility: () => { R(2, 3, 2, 2, '#f6a6c0'); R(6, 3, 2, 2, '#f6a6c0'); R(2, 4, 6, 2, '#f6a6c0'); R(3, 6, 4, 1, '#f6a6c0'); R(4, 7, 2, 1, '#f6a6c0'); },
    inspire: () => { R(3, 1, 4, 4); R(4, 5, 2, 2, '#a9b0cf'); R(1, 2, 1, 1); R(8, 2, 1, 1); },
    grant_tech: () => { R(1, 2, 8, 6, '#e8d8a8'); R(2, 3, 6, 1, '#8a7a5a'); R(2, 5, 4, 1, '#8a7a5a'); },
    calm: () => { R(1, 5, 8, 1); R(2, 3, 6, 1); R(3, 7, 4, 1); },
    meteor: () => { R(5, 5, 4, 4, '#ff9a2a'); R(6, 6, 2, 2, '#ffe46a'); R(1, 1, 2, 2); R(3, 3, 2, 2); },
    lightning: () => { R(5, 0, 3, 1); R(4, 1, 3, 1); R(3, 2, 3, 2); R(4, 4, 2, 1); R(3, 5, 2, 2); R(2, 7, 2, 2); },
    wildfire: () => { R(2, 4, 6, 5, '#d8402a'); R(3, 2, 4, 4, '#ff9a2a'); R(4, 3, 2, 3, '#ffe46a'); },
    drought: () => { R(3, 1, 4, 4, '#ffd24a'); R(1, 7, 8, 2, '#c8a24e'); R(3, 7, 1, 1, '#6b4a2e'); R(6, 8, 1, 1, '#6b4a2e'); },
    plague: () => { R(3, 2, 4, 4, '#9acf5a'); R(2, 3, 6, 2, '#9acf5a'); R(4, 3, 1, 1, '#2a2a2a'); R(6, 7, 2, 2, '#9acf5a'); R(1, 7, 1, 1, '#9acf5a'); },
    quake: () => { R(0, 5, 10, 4, '#8b8680'); R(4, 5, 1, 2, '#0e1226'); R(5, 7, 1, 2, '#0e1226'); R(3, 2, 1, 2); R(7, 1, 1, 2); },
    blizzard: () => { R(1, 1, 1, 1, '#ffffff'); R(4, 2, 1, 1, '#ffffff'); R(7, 1, 1, 1, '#ffffff'); R(2, 5, 1, 1, '#ffffff'); R(6, 5, 1, 1, '#ffffff'); R(4, 8, 1, 1, '#ffffff'); R(0, 3, 10, 1, '#c8dbff'); },
    mutate: () => { for (let y = 0; y < 10; y++) { const a = Math.round(4.5 + Math.sin(y * 0.9) * 3.5); R(a, y, 1, 1); R(9 - a, y, 1, 1, '#ffffff'); } },
    gift_mutation: () => { R(4, 0, 2, 2); R(2, 2, 6, 6); R(4, 8, 2, 2); R(0, 4, 2, 2); R(8, 4, 2, 2); R(4, 4, 2, 2, '#ffffff'); },
    bless_trait: () => { R(1, 7, 2, 2); R(4, 4, 2, 5); R(7, 1, 2, 8); },
  };
  (shapes[key] ?? (() => R(3, 3, 4, 4)))();
  g.strokeStyle = col; g.lineWidth = 1 / scale * 2; g.strokeRect(0.2, 0.2, 9.6, 9.6);
  return c.toDataURL();
}

// ---------------- animals ----------------
// Sheet 64×48: rows deer, wolf, bear; columns idle, walk A, walk B, attack/alert. Facing right.
export const A_FRAMES = 4;
export function makeAnimalSheet(): HTMLCanvasElement {
  const { c, g } = canvas(A_FRAMES * TILE, 3 * TILE);
  for (let k = 0; k < 3; k++) for (let f = 0; f < A_FRAMES; f++) drawAnimal(g, f * TILE, k * TILE, k, f);
  return c;
}
function drawAnimal(g: CanvasRenderingContext2D, ox: number, oy: number, kind: number, f: number) {
  const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); };
  const OUT = '#2a2230';
  R(3, 15, 10, 1, 'rgba(0,0,0,0.25)');
  const step = f === 1 ? 1 : f === 2 ? -1 : 0;
  if (kind === 0) { // deer
    const body = '#b07a48', belly = '#e8d4b0', dark = '#7a5030';
    R(3, 8, 9, 4, body); R(4, 11, 7, 1, belly); R(2, 8, 1, 2, '#f4efe2');
    R(4, 12, 1, 3 + (step > 0 ? 0 : 0), dark); R(10, 12, 1, 3, dark); R(5 + step, 12, 1, 3, body); R(9 - step, 12, 1, 3, body);
    const hy = f === 3 ? 3 : 5; R(11, hy, 3, 3, body); R(12, hy + 3, 1, 2, body); R(13, hy + 1, 1, 1, OUT); R(14, hy + 2, 1, 1, '#3a2a20');
    R(11, hy - 3, 1, 3, '#8a6a4a'); R(13, hy - 3, 1, 3, '#8a6a4a'); R(10, hy - 3, 1, 1, '#8a6a4a'); R(14, hy - 3, 1, 1, '#8a6a4a');
  } else if (kind === 1) { // wolf
    const fur = '#8a8f9a', light = '#c8ccd4', dark = '#5a5f6a';
    R(3, 8, 9, 4, fur); R(4, 11, 7, 1, light); R(1, 8, 2, 1, fur); R(0, 7, 1, 1, fur);
    R(4 + step, 12, 1, 3, dark); R(6 - step, 12, 1, 3, fur); R(9 + step, 12, 1, 3, dark); R(11 - step, 12, 1, 3, fur);
    const hy = f === 3 ? 8 : 6; R(11, hy, 4, 3, fur); R(14, hy + 1, 2, 2, light); R(12, hy - 1, 1, 1, dark); R(13, hy - 1, 1, 1, dark); R(13, hy + 1, 1, 1, '#ffe46a');
    if (f === 3) { R(14, hy + 3, 1, 1, '#ffffff'); R(15, hy + 3, 1, 1, '#ffffff'); }
  } else { // bear
    const fur = '#6b4a30', light = '#8a6a48', dark = '#4a3020';
    const up = f === 3;
    if (up) { R(5, 3, 7, 10, fur); R(6, 6, 5, 6, light); R(4, 5, 2, 3, fur); R(11, 5, 2, 3, fur); R(6, 13, 2, 2, dark); R(9, 13, 2, 2, dark); R(6, 0, 5, 4, fur); R(6, 0, 1, 1, dark); R(10, 0, 1, 1, dark); R(8, 2, 1, 1, OUT); }
    else {
      R(2, 7, 11, 6, fur); R(3, 7, 9, 1, light); R(3 + step, 13, 2, 2, dark); R(10 - step, 13, 2, 2, dark);
      R(12, 7, 4, 4, fur); R(12, 6, 1, 1, dark); R(14, 6, 1, 1, dark); R(15, 9, 1, 1, OUT); R(14, 8, 1, 1, '#1e1a22');
    }
  }
}

// ---------------- activity icons (8×8, shown over heads in watch mode) ----------------
export const ICONS = ['food', 'water', 'zzz', 'berries', 'axe', 'hammer', 'wheat', 'chat', 'heart', 'pray', 'compass', 'swords', 'alert', 'bow', 'pick', 'box', 'sick', 'play', 'book', 'gear', 'heal', 'coin', 'shield'];
export function makeActIconSheet(): HTMLCanvasElement {
  const { c, g } = canvas(ICONS.length * 8, 8);
  ICONS.forEach((k, i) => {
    const P = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(i * 8 + x, y, 1, 1); };
    const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(i * 8 + x, y, w, h); };
    R(0, 0, 8, 8, 'rgba(20,24,43,0.85)');
    switch (k) {
      case 'food': R(1, 4, 6, 3, '#c08a40'); R(2, 3, 4, 1, '#f0d050'); P(3, 2, '#e8445a'); P(5, 2, '#6fcf5a'); break;
      case 'water': P(4, 1, '#9cc4ff'); R(3, 2, 3, 2, '#5b8de0'); R(2, 4, 5, 2, '#5b8de0'); R(3, 6, 3, 1, '#3a6ab8'); P(3, 4, '#c8dbff'); break;
      case 'zzz': R(1, 1, 3, 1, '#ffffff'); P(2, 2, '#ffffff'); R(1, 3, 3, 1, '#ffffff'); R(4, 4, 3, 1, '#c8dbff'); P(5, 5, '#c8dbff'); R(4, 6, 3, 1, '#c8dbff'); break;
      case 'berries': P(2, 2, '#6fcf5a'); R(1, 3, 2, 2, '#d9304a'); R(4, 3, 2, 2, '#d9304a'); R(2, 5, 2, 2, '#d9304a'); R(5, 5, 2, 2, '#b02040'); break;
      case 'axe': R(5, 1, 1, 6, '#a07040'); R(2, 1, 3, 3, '#c8ccd4'); P(2, 4, '#c8ccd4'); break;
      case 'hammer': R(4, 3, 1, 4, '#a07040'); R(2, 1, 5, 2, '#8a8f9f'); break;
      case 'wheat': for (const x of [2, 4, 6]) { R(x, 3, 1, 4, '#c9a030'); R(x, 1, 1, 2, '#f0d050'); } break;
      case 'chat': R(1, 1, 6, 4, '#ffffff'); R(2, 5, 2, 1, '#ffffff'); P(2, 3, '#14182b'); P(4, 3, '#14182b'); P(6, 3, '#14182b'); break;
      case 'heart': R(1, 2, 2, 2, '#f6a6c0'); R(5, 2, 2, 2, '#f6a6c0'); R(1, 3, 6, 2, '#f6a6c0'); R(2, 5, 4, 1, '#f6a6c0'); R(3, 6, 2, 1, '#f6a6c0'); break;
      case 'pray': P(4, 1, '#ffe46a'); R(3, 2, 3, 3, '#ffe46a'); R(1, 3, 7, 1, '#ffe46a'); P(4, 6, '#ffe46a'); break;
      case 'compass': R(2, 2, 4, 4, '#c8ccd4'); P(4, 1, '#e8445a'); P(4, 3, '#e8445a'); P(4, 5, '#14182b'); break;
      case 'swords': for (let d = 1; d < 7; d++) { P(d, d, '#e0e4ec'); P(7 - d, d, '#e0e4ec'); } P(1, 6, '#a07040'); P(6, 6, '#a07040'); break;
      case 'alert': R(3, 1, 2, 4, '#e8445a'); R(3, 6, 2, 1, '#e8445a'); break;
      case 'bow': for (let y = 1; y < 7; y++) P(2 + Math.abs(y - 3.5) < 2 ? 2 : 3, y, '#a07040'); R(3, 1, 1, 6, '#e0e4ec'); R(4, 4, 3, 1, '#c8ccd4'); break;
      case 'pick': R(2, 1, 4, 1, '#8a8f9f'); P(1, 2, '#8a8f9f'); P(6, 2, '#8a8f9f'); R(4, 2, 1, 5, '#a07040'); break;
      case 'box': R(1, 2, 6, 5, '#c08a40'); R(1, 2, 6, 1, '#e0b060'); R(4, 2, 1, 5, '#8a5a2a'); break;
      case 'sick': R(2, 2, 4, 4, '#9acf5a'); P(3, 3, '#14182b'); P(5, 3, '#14182b'); R(3, 5, 2, 1, '#14182b'); break;
      case 'shield': R(2, 1, 4, 5, '#c8ccd4'); R(3, 6, 2, 1, '#c8ccd4'); R(3, 2, 2, 3, '#b04040'); P(3, 1, '#e8e8ea'); break;
      case 'book': R(1, 2, 6, 4, '#f0ead8'); R(4, 2, 1, 4, '#8a5a2a'); R(1, 6, 6, 1, '#8a5a2a'); P(2, 3, '#8a8f9f'); P(5, 3, '#8a8f9f'); P(2, 4, '#8a8f9f'); P(5, 4, '#8a8f9f'); break;
      case 'gear': R(2, 2, 4, 4, '#c8ccd4'); P(4, 1, '#c8ccd4'); P(3, 1, '#c8ccd4'); P(1, 3, '#c8ccd4'); P(1, 4, '#c8ccd4'); P(6, 3, '#c8ccd4'); P(6, 4, '#c8ccd4'); P(3, 6, '#c8ccd4'); P(4, 6, '#c8ccd4'); R(3, 3, 2, 2, '#14182b'); break;
      case 'heal': R(3, 1, 2, 6, '#5fd17f'); R(1, 3, 6, 2, '#5fd17f'); break;
      case 'coin': R(2, 1, 4, 6, '#f2c14e'); R(1, 2, 6, 4, '#f2c14e'); R(3, 2, 2, 4, '#c99a2e'); P(3, 3, '#ffe08a'); break;
      case 'play': P(4, 1, '#f2c14e'); R(3, 2, 3, 3, '#f2c14e'); R(1, 3, 7, 1, '#f2c14e'); P(2, 5, '#f2c14e'); P(6, 5, '#f2c14e'); break;
    }
  });
  return c;
}
