// God of Geo — painted art. Creatures are assembled from grey parts (by ChatGPT) and tinted, so every mix of
// traits gets its own look. Coordinates are in the parts' 512×512 space: the base body's feet rest at y = GROUND.

const PARTS = ['body', 'fur_light', 'fur_heavy', 'horns_small', 'horns_large', 'fins_small', 'fins_large', 'head_big_brain', 'leg_long'];
const TEX = ['tile_grass', 'tile_sand', 'tile_snow', 'tile_dry_earth', 'pine_tree', 'snowy_pine', 'camp', 'boulder', 'dead_tree', 'reeds', 'wolf', 'mammoth'];
/** Where each sprite's ground line is, as a share of its height (from the painted content). */
export const FOOT = { camp: 0.855, boulder: 0.82, dead_tree: 0.96, reeds: 0.96, wolf: 0.755, mammoth: 0.845, pine_tree: 0.92, snowy_pine: 0.92 };
/** Draw a sprite standing on (x, y), h pixels tall. */
export function sprite(ctx, name, x, y, h, face = 1) {
  const im = art.img[name]; if (!im) return false;
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  ctx.drawImage(im, -h / 2, -h * (FOOT[name] ?? 1), h, h);
  ctx.restore(); return true;
}
export const art = { ready: false, img: {} };

export function loadArt(base = './art/') {
  const all = [...PARTS, ...TEX];
  return Promise.all(all.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { art.img[n] = im; res(); };
    im.onerror = () => res();
    im.src = `${base}${n}.webp`;
  }))).then(() => { art.ready = PARTS.every(n => art.img[n]); return art.ready; });
}

// where each part sits on the base body (found by test renders; see README)
const RIG = {
  fur_light: { x: 230, y: 230, s: 0.62 }, fur_heavy: { x: 225, y: 225, s: 0.7 },
  horns_small: { x: 380, y: 108, s: 0.3 }, horns_large: { x: 372, y: 98, s: 0.4 },
  fins_small: { x: 180, y: 215, s: 0.8 }, fins_large: { x: 200, y: 200, s: 0.85 },
  head_big_brain: { x: 400, y: 132, s: 0.55 },
  leg: { x: 285, w: 0.62, pad: 45 }, lift: 110, cut: 385,
};
export const GROUND = 420, HEAD = { x: 400, y: 96 };
// the sprite canvas covers this part of the 512 space (room for horns, lifted bodies and tails)
const X0 = -30, Y0 = -150, XW = 590, YH = 580, K = 0.36;

const tintCache = new Map();
/** A grey part multiplied by a colour (alpha kept). */
function tinted(name, color) {
  const key = name + color;
  let c = tintCache.get(key);
  if (c) return c;
  const im = art.img[name];
  c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
  if (tintCache.size > 400) tintCache.clear();
  tintCache.set(key, c);
  return c;
}

const feat = v => Math.max(0, (v - 50) / 50);
const spriteCache = new Map();
/**
 * The creature for these traits as a canvas. Returns { c, ground, head } where ground/head are in canvas pixels.
 * Size is applied when drawing (it stretches the whole creature), everything else is baked in.
 */
export function creatureSprite(g, hue) {
  const key = [g.fur, g.horns, g.fins, g.brain, g.legs].map(v => Math.round(v / 5)).join(',') + '|' + Math.round(hue / 6);
  let sp = spriteCache.get(key);
  if (sp) return sp;
  const fur = feat(g.fur), horns = feat(g.horns), fins = feat(g.fins), brain = feat(g.brain), legs = feat(g.legs);
  const bare = Math.max(0, (35 - g.fur) / 35);
  const h = ((hue % 360) + 360) % 360;
  const finHue = h + (((195 - h + 540) % 360) - 180) * fins * 0.5;
  const bodyCol = `hsl(${finHue},${46 - 22 * bare}%,${66 + 10 * bare - 6 * fur}%)`;
  const furCol = `hsl(${h},42%,${52 - 8 * fur}%)`;
  const finCol = `hsl(${finHue},55%,${60}%)`;
  const c = document.createElement('canvas');
  c.width = Math.round(XW * K); c.height = Math.round(YH * K);
  const x = c.getContext('2d');
  x.scale(K, K); x.translate(-X0, -Y0);
  const put = (name, r, color, sy) => {
    const im = color ? tinted(name, color) : art.img[name];
    const sx = r.s, syy = sy ?? r.s;
    x.drawImage(im, r.x - 256 * sx, r.y - 256 * syy, 512 * sx, 512 * syy);
  };
  let oy = 0;
  const lift = legs > 0.2 ? RIG.lift * legs : 0;
  // behind the body: fins
  if (fins > 0) { x.save(); x.globalAlpha = Math.min(1, 0.35 + fins * 1.3); put(fins > 0.5 ? 'fins_large' : 'fins_small', { ...RIG[fins > 0.5 ? 'fins_large' : 'fins_small'], y: RIG[fins > 0.5 ? 'fins_large' : 'fins_small'].y - lift }, finCol); x.restore(); }
  const body = tinted('body', bodyCol);
  if (lift) {
    const top = RIG.cut - lift - RIG.leg.pad, sy = (GROUND - top) / 397;
    x.drawImage(body, 0, 0, body.width, body.height * RIG.cut / 512, 0, -lift, 512, RIG.cut);
    const legImg = tinted('leg_long', bodyCol);
    const cy = (top + GROUND) / 2 - (242.5 - 256) * sy;
    x.drawImage(legImg, RIG.leg.x - 256 * RIG.leg.w, cy - 256 * sy, 512 * RIG.leg.w, 512 * sy);
    oy = -lift;
  } else x.drawImage(body, 0, 0, 512, 512);
  if (fur > 0) { x.save(); x.globalAlpha = Math.min(1, 0.4 + fur * 1.4); const n = fur > 0.5 ? 'fur_heavy' : 'fur_light'; put(n, { ...RIG[n], y: RIG[n].y + oy }, furCol); x.restore(); }
  if (brain > 0.3) { x.save(); x.globalAlpha = Math.min(1, (brain - 0.3) * 3); put('head_big_brain', { ...RIG.head_big_brain, y: RIG.head_big_brain.y + oy }, bodyCol); x.restore(); }
  if (horns > 0) { const n = horns > 0.5 ? 'horns_large' : 'horns_small'; x.save(); x.globalAlpha = Math.min(1, 0.4 + horns * 1.4); put(n, { ...RIG[n], y: RIG[n].y + oy }, '#f2e6c9'); x.restore(); }
  sp = { c, ground: (GROUND - Y0) * K, head: { x: (HEAD.x - X0) * K, y: (HEAD.y + oy - (horns > 0.5 ? 20 : 0) - (brain > 0.5 ? 25 : 0) - Y0) * K }, cx: (260 - X0) * K };
  if (spriteCache.size > 600) spriteCache.clear();
  spriteCache.set(key, sp);
  return sp;
}

/** Draw a painted creature with its feet at (x, y). s = scale (1 ≈ 26px tall on the map). */
export function drawArtCreature(ctx, x, y, s, g, hue, opts = {}) {
  const sp = creatureSprite(g, hue);
  const size = g.size / 100;
  const k = s * (opts.baby ? 0.6 : 1) * 26 / (320 * K);   // 320 = base creature height in 512-space
  const sx = k * (0.62 + 0.75 * size), sy = k * (0.7 + 0.6 * size);
  const walk = opts.walk ?? 0, face = opts.face ?? 1;
  const bob = Math.abs(Math.sin(walk * Math.PI * 2)) * 1.5 * s;
  ctx.save();
  ctx.globalAlpha = (opts.alpha ?? 1) * 0.35;
  if (!opts.noShadow) { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + 1, 9 * s * (0.62 + 0.75 * size), 2.6 * s, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.translate(x, y - bob);
  ctx.rotate(Math.sin(walk * Math.PI * 2) * 0.05);
  ctx.scale(face * sx, sy);
  ctx.drawImage(sp.c, -sp.cx, -sp.ground);
  if (opts.crown) {
    ctx.translate(sp.head.x - sp.cx, sp.head.y - sp.ground);
    ctx.scale(1 / sx * s, 1 / sy * s);
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#a77b12'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2.5, -2.5); ctx.lineTo(0, -6.5); ctx.lineTo(2.5, -2.5); ctx.lineTo(5, -5); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
