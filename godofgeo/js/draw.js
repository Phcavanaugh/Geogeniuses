// God of Geo — drawing: creatures whose bodies show their genes, and the little world map.
import { Rng } from './sim.js';
import { art, drawArtCreature, sprite } from './art.js';

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Draw one creature standing at (x, y) = feet position. s = scale (1 ≈ 22px tall on the map).
 * opts: { walk: phase 0..1, face: 1|-1, alpha, crown, baby }
 */
export function drawCreature(ctx, x, y, s, g, hue, opts = {}) {
  if (art.ready) return drawArtCreature(ctx, x, y, s, g, hue, opts);
  const face = opts.face ?? 1, walk = opts.walk ?? 0;
  const k = s * (opts.baby ? 0.6 : 1);
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.translate(x, y); ctx.scale(face * k, k);
  const size = g.size / 100, legs = g.legs / 100, brain = g.brain / 100;
  const feat = v => Math.max(0, (v - 50) / 50);           // 0 for average-or-less, 1 at the top
  const fur = feat(g.fur), horns = feat(g.horns), fins = feat(g.fins);
  const bw = 4 + 11 * size, bh = 4 + 8 * size;        // body half-width / half-height
  const legLen = 1.5 + 13 * legs * legs;
  const by = -legLen - bh * 0.8;                     // body centre
  const bare = Math.max(0, (35 - g.fur) / 35);
  const light = 58 - 16 * fur + 14 * bare, sat = 42 + 18 * (1 - fur) - 22 * bare;
  const skinHue = lerp(hue, 200, fins * 0.55);
  const body = `hsl(${skinHue},${sat}%,${light}%)`;
  const dark = `hsl(${skinHue},${sat}%,${light - 18}%)`;
  // legs
  ctx.strokeStyle = dark; ctx.lineWidth = 1.6 + 2.4 * size; ctx.lineCap = 'round';
  const sw = Math.sin(walk * Math.PI * 2) * 3 * (0.4 + legs);
  for (const [lx, ph] of [[-bw * 0.4, 1], [bw * 0.35, -1]]) {
    ctx.beginPath(); ctx.moveTo(lx, by + bh * 0.6); ctx.lineTo(lx + sw * ph, 0); ctx.stroke();
  }
  // tail fin / tail
  if (fins > 0.05) {
    ctx.fillStyle = `hsl(${skinHue},55%,${light - 8}%)`;
    const f = 2 + 11 * fins;
    ctx.beginPath(); ctx.moveTo(-bw * 0.9, by); ctx.lineTo(-bw - f, by - f * 0.8); ctx.lineTo(-bw - f * 0.6, by); ctx.lineTo(-bw - f, by + f * 0.8); ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(-bw * 0.9, by); ctx.quadraticCurveTo(-bw - 5, by - 2, -bw - 6, by - 6); ctx.lineWidth = 1.5; ctx.stroke();
  }
  // fur halo
  if (fur > 0.05) {
    const n = 12 + Math.round(18 * fur), len = 1 + 7 * fur;
    ctx.fillStyle = `hsl(${skinHue},${sat - 10}%,${light - 10}%)`;
    ctx.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? 1 : 1 + len / Math.min(bw, bh);
      ctx.lineTo(Math.cos(a) * bw * rr, by + Math.sin(a) * bh * rr);
    }
    ctx.fill();
  }
  // body
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, by, bw, bh, 0, 0, Math.PI * 2); ctx.fill();
  // belly
  ctx.fillStyle = `hsla(${skinHue},30%,${Math.min(90, light + 22)}%,0.7)`;
  ctx.beginPath(); ctx.ellipse(bw * 0.15, by + bh * 0.25, bw * 0.55, bh * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  // dorsal fin
  if (fins > 0.05) {
    const f = 2 + 12 * fins;
    ctx.fillStyle = `hsl(${skinHue},60%,${light - 10}%)`;
    ctx.beginPath(); ctx.moveTo(-bw * 0.5, by - bh * 0.85); ctx.lineTo(-bw * 0.05, by - bh - f); ctx.lineTo(bw * 0.35, by - bh * 0.85); ctx.closePath(); ctx.fill();
  }
  // head
  const hr = 2.8 + 5 * brain * brain + 1.4 * size;
  const hx = bw * 0.75, hy = by - bh * 0.55 - hr * 0.4;
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
  if (brain > 0.6) { ctx.beginPath(); ctx.ellipse(hx - hr * 0.15, hy - hr * 0.55, hr * 0.75 * (brain - 0.3), hr * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
  if (fur > 0.4) { ctx.fillStyle = `hsl(${skinHue},${sat - 10}%,${light - 10}%)`; ctx.beginPath(); ctx.arc(hx - hr * 0.3, hy - hr * 0.2, hr * 0.85, Math.PI * 0.9, Math.PI * 1.9); ctx.fill(); }
  // horns
  if (horns > 0.05) {
    const hl = 1.5 + 14 * horns;
    ctx.strokeStyle = '#efe4c8'; ctx.lineWidth = 1 + 2.4 * horns;
    for (const off of [-0.45, 0.25]) {
      ctx.beginPath(); ctx.moveTo(hx + hr * off, hy - hr * 0.75);
      ctx.quadraticCurveTo(hx + hr * off - hl * 0.6, hy - hr - hl * 0.9, hx + hr * off - hl * 0.1, hy - hr - hl * 1.2); ctx.stroke();
    }
  }
  // eye and mouth
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + hr * 0.35, hy - hr * 0.15, 1.3 + 0.6 * brain, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b1b24'; ctx.beginPath(); ctx.arc(hx + hr * 0.45, hy - hr * 0.12, 0.75 + 0.35 * brain, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(hx + hr * 0.45, hy + hr * 0.3, hr * 0.28, 0.1, Math.PI * 0.7); ctx.stroke();
  // crown
  if (opts.crown) {
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#a77b12'; ctx.lineWidth = 0.6;
    const cy = hy - hr - (horns > 0.05 ? 2 : 0), cw = hr * 0.9;
    ctx.beginPath(); ctx.moveTo(hx - cw, cy); ctx.lineTo(hx - cw, cy - 3.5); ctx.lineTo(hx - cw * 0.5, cy - 1.8); ctx.lineTo(hx, cy - 4.5); ctx.lineTo(hx + cw * 0.5, cy - 1.8); ctx.lineTo(hx + cw, cy - 3.5); ctx.lineTo(hx + cw, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/** A creature portrait in its own small canvas (for cards and the family tree). */
export function portrait(genes, hue, { w = 84, h = 76, crown = false, bg = true } = {}) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px';
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  if (bg) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.beginPath(); ctx.ellipse(w / 2, h - 8, w * 0.36, 6, 0, 0, Math.PI * 2); ctx.fill(); }
  const s = art.ready ? Math.min(w / 64, h / 46) : Math.min(w / 46, h / 46);
  drawCreature(ctx, w / 2 - 2 * s, h - 8, s, genes, hue, { crown, walk: art.ready ? 0 : 0.25 });
  return c;
}

// ---------- the world ----------
const COLS = 26, ROWS = 18;
export function makeWorld(seed) {
  const r = new Rng('world' + seed);
  // value noise elevation: a land mass with sea on the left and bottom
  const grid = (n) => Array.from({ length: n }, () => Array.from({ length: n }, () => r.next()));
  const g1 = grid(6), g2 = grid(11);
  const sample = (g, x, y, n) => {
    const fx = x * (n - 1), fy = y * (n - 1), ix = Math.min(n - 2, Math.floor(fx)), iy = Math.min(n - 2, Math.floor(fy));
    const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return lerp(lerp(g[iy][ix], g[iy][ix + 1], sx), lerp(g[iy + 1][ix], g[iy + 1][ix + 1], sx), sy);
  };
  const elev = [], tree = [], rock = [], reed = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const u = x / (COLS - 1), v = y / (ROWS - 1);
    let e = 0.65 * sample(g1, u, v, 6) + 0.35 * sample(g2, u, v, 11);
    e += 0.55 * Math.min(1, u * 2.2) - 0.25 + 0.2 * (1 - v) - 0.12 * Math.max(0, v - 0.75) * 4;
    elev.push(e);
    tree.push(r.next() < 0.17 ? r.next() : -1);
    rock.push(r.next() < 0.05);
    reed.push(r.next() < 0.3);
  }
  const home = { x: COLS * 0.36, y: ROWS * 0.5 };
  const rivals = [{ x: COLS * 0.84, y: ROWS * 0.27 }, { x: COLS * 0.8, y: ROWS * 0.74 }, { x: COLS * 0.58, y: ROWS * 0.13 }];
  // make sure both camps are on high ground
  // clear ground around the camps so the people are easy to see
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if ([home, ...rivals].some(c => Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) < 3.2)) { tree[y * COLS + x] = -1; rock[y * COLS + x] = false; }
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    for (const c of [home, ...rivals]) { const d = Math.hypot(x - c.x, y - c.y); if (d < 4) elev[y * COLS + x] = Math.max(elev[y * COLS + x], 0.75 - d * 0.04); }
  }
  return { cols: COLS, rows: ROWS, elev, tree, rock, reed, home, rivals, seed };
}

/** Paint the world for this generation's conditions. env: { cold, heat, flood, pred } */
export function drawWorld(ctx, W, H, world, env, t = 0) {
  if (art.img.tile_grass) return drawWorldArt(ctx, W, H, world, env, t);
  const tw = W / world.cols, th = H / world.rows;
  const seaLevel = 0.32 + 0.38 * (env.flood ?? 0);
  const snowLine = 1.35 - 1.15 * (env.cold ?? 0);
  const dry = env.heat ?? 0;
  for (let y = 0; y < world.rows; y++) for (let x = 0; x < world.cols; x++) {
    const i = y * world.cols + x, e = world.elev[i];
    let col;
    if (e < seaLevel) {
      const deep = Math.min(1, (seaLevel - e) * 4);
      const wave = Math.sin(t * 2 + x * 0.7 + y * 0.4) * 3;
      col = `hsl(${205 - dry * 20},${55 - 15 * (env.cold ?? 0)}%,${48 - 18 * deep + wave + (env.cold ?? 0) * 25}%)`;
    } else if (e < seaLevel + 0.035) col = `hsl(45,${45 - dry * 10}%,${72 - (env.cold ?? 0) * 0}%)`;
    else if (e > snowLine) col = `hsl(200,20%,${92 - (e - snowLine) * 10}%)`;
    else {
      const gHue = lerp(105, 45, Math.min(1, dry * 1.2)), gSat = lerp(45, 50, dry), gL = lerp(44, 62, dry) + (e - 0.5) * 18;
      col = `hsl(${gHue},${gSat}%,${gL}%)`;
    }
    ctx.fillStyle = col;
    ctx.fillRect(Math.floor(x * tw), Math.floor(y * th), Math.ceil(tw) + 1, Math.ceil(th) + 1);
  }
  // trees and rocks
  for (let y = 0; y < world.rows; y++) for (let x = 0; x < world.cols; x++) {
    const i = y * world.cols + x, e = world.elev[i];
    if (e < seaLevel + 0.035) continue;
    const cx = (x + 0.5) * tw, cy = (y + 0.6) * th;
    if (world.tree[i] >= 0 && world.tree[i] > dry * 1.1) {
      const snowy = e > snowLine;
      ctx.fillStyle = '#5b3d24'; ctx.fillRect(cx - 1, cy, 2, th * 0.35);
      ctx.fillStyle = snowy ? '#e8f0f4' : `hsl(${lerp(130, 70, dry)},40%,${lerp(28, 38, dry)}%)`;
      ctx.beginPath(); ctx.moveTo(cx, cy - th * 0.75); ctx.lineTo(cx + tw * 0.38, cy + th * 0.1); ctx.lineTo(cx - tw * 0.38, cy + th * 0.1); ctx.closePath(); ctx.fill();
    } else if (world.rock[i]) {
      ctx.fillStyle = '#8b8a86'; ctx.beginPath(); ctx.ellipse(cx, cy, tw * 0.3, th * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}
export function isWater(world, env, px, py, W, H) {
  const x = Math.floor(px / W * world.cols), y = Math.floor(py / H * world.rows);
  if (x < 0 || y < 0 || x >= world.cols || y >= world.rows) return true;
  return world.elev[y * world.cols + x] < 0.32 + 0.38 * (env.flood ?? 0);
}

export function drawCamp(ctx, x, y, s, hue, label) {
  if (art.img.camp) {
    sprite(ctx, 'camp', x, y + 6 * s, 46 * s);
    // a banner in the people's colour
    ctx.save(); ctx.translate(x + 15 * s, y - 14 * s);
    ctx.strokeStyle = '#5b3d24'; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -14 * s); ctx.stroke();
    ctx.fillStyle = `hsl(${hue},65%,55%)`; ctx.beginPath(); ctx.moveTo(0, -14 * s); ctx.lineTo(9 * s, -11 * s); ctx.lineTo(0, -8 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = `hsl(${hue},35%,30%)`;
  for (const [dx, dy] of [[-12, -4], [10, -6], [0, 6]]) {
    ctx.beginPath(); ctx.moveTo(dx * s - 7 * s, dy * s + 5 * s); ctx.lineTo(dx * s, dy * s - 7 * s); ctx.lineTo(dx * s + 7 * s, dy * s + 5 * s); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ff9d2e'; ctx.beginPath(); ctx.arc(0, 0, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  if (label) { ctx.font = `600 ${Math.round(10 * s)}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(label, 1, 22 * s + 1); ctx.fillStyle = '#fff'; ctx.fillText(label, 0, 22 * s); }
  ctx.restore();
}

export function drawBeast(ctx, x, y, s, face, walk, kind = 'wolf') {
  if (art.img[kind]) {
    const bob = Math.abs(Math.sin(walk * Math.PI * 2)) * 1.2 * s;
    ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y + 1, (kind === 'mammoth' ? 16 : 11) * s, 2.5 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    sprite(ctx, kind, x, y - bob, (kind === 'mammoth' ? 46 : 30) * s, face);
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(face * s, s);
  ctx.fillStyle = '#3b3431';
  const sw = Math.sin(walk * Math.PI * 2) * 3;
  ctx.strokeStyle = '#3b3431'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (const [lx, p] of [[-7, 1], [-3, -1], [4, 1], [8, -1]]) { ctx.beginPath(); ctx.moveTo(lx, -7); ctx.lineTo(lx + sw * p, 0); ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0, -9, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(17, -11); ctx.lineTo(14, -6); ctx.lineTo(8, -6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(9, -13); ctx.lineTo(11, -18); ctx.lineTo(13, -13); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-10, -10); ctx.quadraticCurveTo(-16, -14, -18, -9); ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ff4d3a'; ctx.beginPath(); ctx.arc(13, -10, 1.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------- painted terrain ----------
const patCache = new Map();
function pattern(ctx, name, tw) {
  const p = ctx.createPattern(art.img[name], 'repeat');
  const k = (tw * 3.2) / art.img[name].width;
  p.setTransform(new DOMMatrix().scale(k, k));
  return p;
}
function drawWorldArt(ctx, W, H, world, env, t) {
  const tw = W / world.cols, th = H / world.rows;
  const seaLevel = 0.32 + 0.38 * (env.flood ?? 0);
  const snowLine = 1.5 - 1.3 * (env.cold ?? 0);
  const dry = Math.min(1, (env.heat ?? 0) * 1.15);
  const cold = env.cold ?? 0;
  // ground
  ctx.fillStyle = pattern(ctx, 'tile_grass', tw); ctx.fillRect(0, 0, W, H);
  if (dry > 0.05) { ctx.globalAlpha = dry; ctx.fillStyle = pattern(ctx, 'tile_dry_earth', tw); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (cold > 0.35) { ctx.globalAlpha = Math.min(0.55, (cold - 0.35) * 0.9); ctx.fillStyle = pattern(ctx, 'tile_snow', tw); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  // soft blobs give round, natural edges instead of squares
  const blob = (test, fill, grow = 0.78) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (let y = 0; y < world.rows; y++) for (let x = 0; x < world.cols; x++) {
      if (!test(world.elev[y * world.cols + x])) continue;
      const cx = (x + 0.5) * tw, cy = (y + 0.5) * th, r = Math.max(tw, th) * grow;
      ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  // gentle hills: darker low ground, lighter high ground
  blob(e => e > 0.75, 'rgba(255,255,230,0.10)');
  blob(e => e < 0.45, 'rgba(0,30,10,0.10)');
  blob(e => e > snowLine, pattern(ctx, 'tile_snow', tw));
  blob(e => e < seaLevel + 0.04, pattern(ctx, 'tile_sand', tw), 0.82);
  // water, with a lighter shallow rim
  blob(e => e < seaLevel, `hsl(${198 - dry * 15},${55 - 20 * cold}%,${52 + cold * 22}%)`, 0.8);
  blob(e => e < seaLevel - 0.05, `hsl(${205 - dry * 15},${58 - 20 * cold}%,${40 + cold * 25}%)`, 0.75);
  ctx.strokeStyle = `rgba(255,255,255,${0.18 + 0.08 * Math.sin(t * 2)})`; ctx.lineWidth = 1;
  for (let y = 0; y < world.rows; y += 2) for (let x = (y / 2) % 3; x < world.cols; x += 3) {
    if (world.elev[y * world.cols + x] >= seaLevel - 0.04) continue;
    const cx = (x + 0.5) * tw, cy = (y + 0.5) * th + Math.sin(t * 2 + x) * 1.5;
    ctx.beginPath(); ctx.moveTo(cx - tw * 0.35, cy); ctx.quadraticCurveTo(cx, cy - th * 0.2, cx + tw * 0.35, cy); ctx.stroke();
  }
  // trees and rocks, back to front
  for (let y = 0; y < world.rows; y++) for (let x = 0; x < world.cols; x++) {
    const i = y * world.cols + x, e = world.elev[i];
    const cx = (x + 0.5) * tw, cy = (y + 0.85) * th;
    if (e < seaLevel + 0.12 && e >= seaLevel && world.reed?.[i] && dry < 0.6 && cold < 0.6) { sprite(ctx, 'reeds', cx, cy, th * 1.5); continue; }
    if (e < seaLevel + 0.05) continue;
    if (world.tree[i] >= 0) {
      const alive = world.tree[i] > Math.max(0, dry - 0.15) * 1.3;
      const name = !alive ? 'dead_tree' : e > snowLine || cold > 0.7 ? 'snowy_pine' : 'pine_tree';
      sprite(ctx, name, cx, cy, th * (1.6 + world.tree[i] * 0.6) * (alive ? 1 : 0.9));
    } else if (world.rock[i]) sprite(ctx, 'boulder', cx, cy, th * 1.2);
  }
}
