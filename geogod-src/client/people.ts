// Character sprites: a template sheet drawn in KEY colours, recoloured at load time for every
// civilization (shirt), skin tone and hair colour. An artist can replace the template with
// assets/people.png (same layout, same key colours) — see ASSET_MANIFEST.md.
import { TILE } from './art';

export const P_COLS = 12;            // frames per body row
export const P_ROWS = 4;             // body rows
export const BODY = { female: 0, male: 1, child: 2, elder: 3 };
export const PF = { idleA: 0, idleB: 1, walk: 2 /* 2..5 */, sleep: 6, work: 7 /* 7..8 */, carry: 9 /* 9..10 */, sick: 11 };

// Key colours (light, mid, shadow) that get replaced
export const KEY = {
  shirt: ['#ff00ff', '#cc00cc', '#990099'],
  skin: ['#00ffff', '#00cccc', '#009999'],
  hair: ['#ffff00', '#cccc00', '#999900'],
};
export const SKIN_TONES = ['#f1c9a5', '#e0b088', '#c08a5e', '#8e5d3a', '#5e3b24'];
export const HAIR = ['#4a3426', '#22201f', '#9a4a24', '#d8b25a'];
const GREY_HAIR = '#c9c6c0';
export const N_SKIN = SKIN_TONES.length, N_HAIR = HAIR.length;

type RGB = [number, number, number];
const hx = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (c: RGB, f: number): RGB => c.map(v => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))))) as RGB;
const toHex = (c: RGB) => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');

// ---------------- default template (drawn in code) ----------------
export function makePeopleTemplate(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = P_COLS * TILE; c.height = P_ROWS * TILE;
  const g = c.getContext('2d')!;
  for (let r = 0; r < P_ROWS; r++) for (let f = 0; f < P_COLS; f++) drawFrame(g, f * TILE, r * TILE, r, f);
  return c;
}

function drawFrame(g: CanvasRenderingContext2D, ox: number, oy: number, body: number, f: number) {
  const P = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); };
  const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); };
  const [S1, S2, S3] = KEY.shirt, [K1, K2, K3] = KEY.skin, [H1, H2, H3] = KEY.hair;
  const OUT = '#2a2230', PANT = '#3d3a58', PANT2 = '#2e2b45', SHOE = '#3a2a20', EYE = '#1e1a22', SKIRT = PANT;
  const child = body === BODY.child, elder = body === BODY.elder, female = body === BODY.female;
  // shadow
  R(5, 15, 6, 1, 'rgba(0,0,0,0.25)');
  if (f === PF.sleep) {
    // lying down with a blanket and a "z"
    R(3, 12, 10, 3, S2); R(3, 12, 10, 1, S1); R(2, 12, 1, 3, OUT); R(13, 12, 1, 3, OUT);
    R(1, 11, 3, 3, K1); R(1, 11, 3, 1, H2); P(1, 12, H3);
    P(12, 8, '#ffffff'); P(13, 8, '#ffffff'); P(13, 7, '#ffffff'); P(12, 6, '#ffffff'); P(13, 6, '#ffffff');
    return;
  }
  const walk = f >= PF.walk && f < PF.walk + 4 ? f - PF.walk : f >= PF.carry && f <= PF.carry + 1 ? (f - PF.carry) * 2 : -1;
  const bob = (f === PF.idleB || walk === 1 || walk === 3) ? 1 : 0;
  const sick = f === PF.sick;
  const top = child ? 5 : 2;            // head top row
  const y0 = top + bob + (sick ? 1 : 0);
  const headW = child ? 5 : 5, hx0 = 5;
  // legs
  const legTop = child ? 12 : 11, legH = 15 - legTop;
  const stride = walk === 0 ? [-1, 1] : walk === 2 ? [1, -1] : [0, 0];
  if (female && !child) {
    R(5, legTop - 1, 6, 2, SKIRT); R(5, legTop + 1, 6, 1, PANT2);
    R(6 + stride[0], legTop + 2, 1, legH - 2, K2); R(9 + stride[1], legTop + 2, 1, legH - 2, K2);
    P(6 + stride[0], 14, SHOE); P(9 + stride[1], 14, SHOE);
  } else {
    R(6 + stride[0], legTop, 2, legH, PANT); R(8 + stride[1], legTop, 2, legH, PANT2);
    P(6 + stride[0], 14, SHOE); P(7 + stride[0], 14, SHOE); P(8 + stride[1], 14, SHOE); P(9 + stride[1], 14, SHOE);
  }
  // torso
  const tTop = y0 + headW, tH = legTop - tTop;
  R(5, tTop, 6, tH, S2); R(5, tTop, 6, 1, S1); R(5, tTop + tH - 1, 6, 1, S3); R(10, tTop + 1, 1, tH - 1, S3);
  if (elder) { R(5, tTop, 6, 1, S3); }
  // arms
  const armSwing = walk === 0 ? 1 : walk === 2 ? -1 : 0;
  if (f === PF.work || f === PF.work + 1) {
    const up = f === PF.work;
    if (up) { R(4, tTop - 3, 1, 4, K2); R(11, tTop - 3, 1, 4, K2); R(3, tTop - 5, 10, 2, '#8a6a3a'); R(12, tTop - 6, 2, 4, '#a8a29a'); }
    else { R(4, tTop + 1, 1, 3, K2); R(11, tTop + 1, 1, 3, K2); R(11, tTop + 3, 4, 1, '#8a6a3a'); R(14, tTop + 1, 1, 4, '#a8a29a'); }
  } else if (walk >= 0 && f >= PF.carry) {
    R(10, tTop, 5, 4, '#b8823e'); R(10, tTop, 5, 1, '#e0b060'); P(12, tTop + 2, '#8a5a2a'); R(11, tTop + 1, 1, 2, K2);
    R(4, tTop + 1 + armSwing, 1, 3, K2);
  } else if (sick) {
    R(4, tTop + 2, 1, 3, K3); R(11, tTop + 2, 1, 3, K3);
  } else {
    R(4, tTop + 1 + armSwing, 1, 3, K2); R(11, tTop + 1 - armSwing, 1, 3, K2);
  }
  // head
  R(hx0, y0, headW, 5, K1); R(hx0 + headW - 1, y0 + 1, 1, 4, K2); R(hx0, y0 + 4, headW, 1, K2);
  P(hx0 + 3, y0 + 2, EYE); if (!sick) P(hx0 + 1, y0 + 2, EYE);
  if (sick) { P(hx0 + 1, y0 + 2, K3); P(hx0 + 2, y0 + 3, K3); }
  else if (!child) P(hx0 + 3, y0 + 3, K3);
  // hair
  if (female && !child) { R(hx0 - 1, y0 - 1, headW + 1, 2, H1); R(hx0 - 1, y0, 2, 5, H2); R(hx0 - 1, y0 + 4, 2, 2, H3); P(hx0 + 2, y0 - 1, H2); }
  else if (child) { R(hx0, y0 - 1, headW, 2, H1); P(hx0, y0 + 1, H2); P(hx0 + 4, y0 - 1, H2); }
  else if (elder) { R(hx0, y0 - 1, headW, 1, H1); R(hx0 - 1, y0, 2, 3, H2); P(hx0 + 1, y0 + 3, H1); R(hx0 + 1, y0 + 4, 3, 1, H1); }
  else { R(hx0, y0 - 1, headW, 2, H1); R(hx0 - 1, y0, 1, 3, H2); P(hx0 + 1, y0, H3); }
  // outline accents
  P(hx0 - 1, y0 + 2, OUT);
  if (elder && !sick) R(13, tTop - 1, 1, 15 - tTop + 1, '#7a5a3a'); // walking stick
}

// ---------------- recolouring ----------------
/** Builds the final sheet: one 12×4-frame block per (civ, skin, hair) combo, 8 blocks per row. */
export function buildPeopleSheet(template: HTMLCanvasElement, civColors: number[], perCiv?: HTMLCanvasElement[]) {
  const tw = P_COLS * TILE, th = P_ROWS * TILE;
  const combos = civColors.length * N_SKIN * N_HAIR;
  const per = 8, rows = Math.ceil(combos / per);
  const out = document.createElement('canvas'); out.width = tw * per; out.height = th * rows;
  const og = out.getContext('2d')!;
  const srcs = new Map<HTMLCanvasElement, ImageData>();
  const srcFor = (ci: number) => { const t = perCiv?.[ci] ?? template; let d = srcs.get(t); if (!d) { d = t.getContext('2d')!.getImageData(0, 0, tw, th); srcs.set(t, d); } return d; };
  const keyMap = (ci: number, si: number, hi: number, elderRow: boolean) => {
    const shirt = hx('#' + civColors[ci].toString(16).padStart(6, '0'));
    const skin = hx(SKIN_TONES[si]); const hair = hx(elderRow ? GREY_HAIR : HAIR[hi]);
    const m = new Map<string, RGB>();
    const set = (keys: string[], base: RGB) => { m.set(keys[0], shade(base, 0.25)); m.set(keys[1], base); m.set(keys[2], shade(base, -0.3)); };
    set(KEY.shirt, shirt); set(KEY.skin, skin); set(KEY.hair, hair);
    return m;
  };
  for (let ci = 0; ci < civColors.length; ci++) for (let si = 0; si < N_SKIN; si++) for (let hi = 0; hi < N_HAIR; hi++) {
    const combo = (ci * N_SKIN + si) * N_HAIR + hi;
    const bx = (combo % per) * tw, by = Math.floor(combo / per) * th;
    const img = og.createImageData(tw, th);
    const normal = keyMap(ci, si, hi, false), old = keyMap(ci, si, hi, true), src = srcFor(ci);
    for (let i = 0; i < src.data.length; i += 4) {
      const a = src.data[i + 3];
      if (!a) continue;
      const key = toHex([src.data[i], src.data[i + 1], src.data[i + 2]]);
      const y = Math.floor(i / 4 / tw);
      const rep = (Math.floor(y / TILE) === BODY.elder ? old : normal).get(key);
      img.data[i] = rep ? rep[0] : src.data[i]; img.data[i + 1] = rep ? rep[1] : src.data[i + 1]; img.data[i + 2] = rep ? rep[2] : src.data[i + 2];
      img.data[i + 3] = a;
    }
    og.putImageData(img, bx, by);
  }
  return out;
}

/** Frame index in the built sheet (frames numbered row-major across the whole sheet). */
export function peopleFrame(civ: number, id: number, body: number, f: number): number {
  const combo = (civ * N_SKIN + ((id * 7) % N_SKIN)) * N_HAIR + ((id * 13) % N_HAIR);
  const per = 8, colsPerRow = per * P_COLS;
  const bx = combo % per, by = Math.floor(combo / per);
  return (by * P_ROWS + body) * colsPerRow + bx * P_COLS + f;
}
