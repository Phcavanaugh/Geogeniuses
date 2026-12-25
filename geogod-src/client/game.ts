import Phaser from 'phaser';
import { TILE, SEASONS, VARIANTS, OV, TX, BOAT, makeBoatSheet, makeWallSheet, makeTechTileSheet, makeTerrainSheet, makeOverlaySheet, CIV_COLORS, makeAnimalSheet, A_FRAMES, makeActIconSheet, ICONS } from './art';
import { makePeopleTemplate, buildPeopleSheet, peopleFrame, BODY, PF } from './people';
import { Act } from '../shared/sim/types';
import { loadReplacementArt } from './assets';

const WATER = new Set([0, 1, 2]);
const SEASON_IDX: Record<string, number> = { spring: 0, summer: 1, autumn: 2, winter: 3 };
let OV_FRAMES = 192;
// building frames whose roofs are drawn in the key colours (see assets/overlay.png)
const ROOF_FRAMES = new Set([57, 58, 66, 67, 68, 69, 70, 72, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 108, 109, 110, 111, 112, 113, 114, 115, 192, 193, 194, 195, 196, 197]);
const ROOF_KEY: Record<string, number> = { 'ff00ff': 0.22, 'cc00cc': 0, '990099': -0.32 };
const NEUTRAL_ROOF = 0x9c4a3a;
// era name -> outfit block in people-eras.png
const ERA_OUTFIT: Record<string, number> = { Primitive: 0, Tribal: 0, Ancient: 1, Medieval: 2, Renaissance: 2, Industrial: 3, Modern: 4, Futuristic: 5 };
function shadeRgb(c: number, f: number): [number, number, number] {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return [k(r), k(g), k(b)];
}
/** The overlay sheet stacked: slot 0 = neutral roofs, slot k = civ k-1's roof colour. */
function buildRoofSheet(src: HTMLCanvasElement, colors: number[]): HTMLCanvasElement {
  const H = src.height, out = document.createElement('canvas'); out.width = src.width; out.height = H * (colors.length + 1);
  const g = out.getContext('2d')!; const base = src.getContext('2d')!.getImageData(0, 0, src.width, H);
  [NEUTRAL_ROOF, ...colors].forEach((col, slot) => {
    const img = g.createImageData(src.width, H), d = img.data, s = base.data;
    const shades: Record<string, [number, number, number]> = {}; for (const k in ROOF_KEY) shades[k] = shadeRgb(col, ROOF_KEY[k]);
    for (let i = 0; i < s.length; i += 4) {
      d[i] = s[i]; d[i + 1] = s[i + 1]; d[i + 2] = s[i + 2]; d[i + 3] = s[i + 3];
      if (!s[i + 3] || s[i + 1] !== 0) continue;
      const key = s[i].toString(16).padStart(2, '0') + '00' + s[i + 2].toString(16).padStart(2, '0');
      const rep = shades[key]; if (rep) { d[i] = rep[0]; d[i + 1] = rep[1]; d[i + 2] = rep[2]; }
    }
    g.putImageData(img, 0, slot * H);
  });
  return out;
}
/** people-eras.png is six template blocks stacked vertically. */
function splitEras(src: HTMLCanvasElement): HTMLCanvasElement[] {
  const bh = 4 * TILE, out: HTMLCanvasElement[] = [];
  for (let y = 0; y + bh <= src.height; y += bh) { const c = document.createElement('canvas'); c.width = src.width; c.height = bh; c.getContext('2d')!.drawImage(src, 0, y, src.width, bh, 0, 0, src.width, bh); out.push(c); }
  return out;
}
/** Which boat a people sails: the newest they can build (war canoes for raiders before steam). */
function boatKind(t: string[], raiding = false): number {
  if (t.includes('smart_materials')) return BOAT.HOVER;
  if (t.includes('modern_transport')) return BOAT.MOTOR;
  if (t.includes('steam_power')) return BOAT.STEAM;
  if (raiding) return BOAT.CANOE;
  return t.includes('navigation') ? BOAT.SAIL : BOAT.RAFT;
}
function depthTint(d: number) {
  const k = Math.min(1, Math.max(0, (d - 4) / 55));
  const lerp = (a: number, b: number) => Math.round(a + (b - a) * k);
  return (lerp(255, 178) << 16) | (lerp(255, 196) << 8) | lerp(255, 228);
}
function rgb2hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
/** Brighter, more saturated water (and a touch more colour on land), applied to whichever terrain sheet is in use. */
function vividTerrain(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d')!; g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let y = 0; y < c.height; y++) {
    const row = Math.floor(y / TILE); // one terrain per row of 16 frames
    for (let x = 0; x < c.width; x++) {
      const o = (y * c.width + x) * 4; if (d[o + 3] === 0) continue;
      let [h, s, l] = rgb2hsl(d[o], d[o + 1], d[o + 2]);
      if (row === 0) { h = 0.575; s = Math.min(0.85, s * 1.7 + 0.05); l = Math.min(0.8, l * 1.3); }
      else if (row === 1 || row === 2) { h = h * 0.4 + 0.54 * 0.6; s = Math.min(1, s * 1.7 + 0.06); l = Math.min(0.8, l * 1.2); }
      else if (row < 13) { s = Math.min(1, s * 1.12); }
      else continue;
      const [r, gg, b] = hsl2rgb(h, s, l); d[o] = r; d[o + 1] = gg; d[o + 2] = b;
    }
  }
  g.putImageData(img, 0, 0); return c;
}
const TREE_BASE = [OV.TREE_TEMPERATE, OV.TREE_JUNGLE, OV.TREE_PINE, OV.TREE_ACACIA, OV.REEDS];
const PSTRIDE = 5;

export interface Bridge {
  worker: Worker;
  onPick: (x: number, y: number, screenX: number, screenY: number) => void;
  onFrame: (f: any) => void;
  getFollow: () => number;
  overlays: { territory: boolean; field: string | null; night: boolean; people: boolean };
  /** Checkpoint mode: years fly by, so people stroll between the places they are seen at instead of darting about. */
  calm: boolean;
  watch: { on: boolean; tickMs: number };
}

interface PSprite { next?: [number, number, number]; restUntil?: number; born?: number; boat?: Phaser.GameObjects.Sprite; hull?: Phaser.GameObjects.Sprite; wake?: Phaser.GameObjects.Sprite; trail?: number[]; trailLen?: number; trailStart?: number; trailDur?: number; icon?: Phaser.GameObjects.Image; id: number; s: Phaser.GameObjects.Sprite; tx: number; ty: number; flags: number; civ: number; seen: number; lastX: number }

export class WorldScene extends Phaser.Scene {
  bridge!: Bridge;
  worldMsg: any;
  W = 0; H = 0;
  map!: Phaser.Tilemaps.Tilemap;
  ground!: Phaser.Tilemaps.TilemapLayer;
  over!: Phaser.Tilemaps.TilemapLayer;
  snowL!: Phaser.Tilemaps.TilemapLayer;
  terrain!: Uint8Array; depth!: Uint8Array;
  ov: Uint8Array | null = null; snow: Uint8Array | null = null; owner: Int8Array | null = null;
  season = 1; waterFrame = 0; sway = 0;
  sprites = new Map<number, PSprite>();
  beasts = new Map<number, { s: Phaser.GameObjects.Sprite; tx: number; ty: number; kind: number; flags: number; seen: number }>();
  frameNo = 0;
  fires = new Map<number, Phaser.GameObjects.Sprite>();
  night!: Phaser.GameObjects.Rectangle;
  tint!: Phaser.GameObjects.Rectangle;
  glow!: Phaser.GameObjects.Graphics;
  borders!: Phaser.GameObjects.Graphics;
  fieldImg: Phaser.GameObjects.Image | null = null;
  weatherDrops: Phaser.GameObjects.Rectangle[] = [];
  coast!: Phaser.GameObjects.Graphics;
  wallsG!: Phaser.GameObjects.Graphics; wallsKey = ''; wallImgs: Phaser.GameObjects.Image[] = [];
  boats = new Map<string, { s: Phaser.GameObjects.Sprite; h?: Phaser.GameObjects.Sprite; x: number; y: number; tx: number; ty: number; home: number; base: number; seed: number }>();
  lastBoatCheck = 0; civTechs: string[][] = [];
  civColors: number[] = []; peopleSrc: HTMLCanvasElement[] = []; civBlock: number[] = []; peopleCanvas: HTMLCanvasElement | null = null;
  clouds: { g: Phaser.GameObjects.Image; x: number; y: number; v: number }[] = [];
  latest: any = null;
  tickF = 0; lastTickAt = 0; tps = 0; nightShown = 0; lastNightAmp = 0; lastTrailAt = 0;
  targetZoom = 2;
  drag = { down: false, moved: false, x: 0, y: 0, sx: 0, sy: 0, pinch: 0, pinchZoom: 1 };
  ready = false;
  civSlots = 1;

  constructor() { super('world'); }
  onReady: (s: WorldScene) => void = () => {};
  init(data: { bridge: Bridge; world: any; onReady: (s: WorldScene) => void }) { this.bridge = data.bridge; this.worldMsg = data.world; this.onReady = data.onReady; }

  async create() {
    const wm = this.worldMsg;
    this.W = wm.w; this.H = wm.h; this.terrain = wm.terrain; this.depth = wm.waterDepth;
    const repl = await loadReplacementArt();
    const terrainCanvas = vividTerrain(repl.terrain ?? makeTerrainSheet());
    const overlayCanvas = makeOverlaySheet();
    if (repl.overlay) { const og = overlayCanvas.getContext('2d')!; og.clearRect(0, 0, repl.overlay.width, repl.overlay.height); og.drawImage(repl.overlay, 0, 0); }
    for (const k of ['terrain', 'overlay', 'people']) if (this.textures.exists(k)) this.textures.remove(k);
    this.textures.addCanvas('terrain', terrainCanvas as HTMLCanvasElement);
    const colors = wm.civs.map((c: any) => c.color).concat(CIV_COLORS).slice(0, Math.max(1, wm.civs.length));
    this.civSlots = colors.length;
    // technology tiles (roads, rails, pastures, machine fields, boats) sit under the overlay frames
    const tech = makeTechTileSheet();
    if (repl.techtiles) { const tg = tech.getContext('2d')!; tg.clearRect(0, 0, repl.techtiles.width, repl.techtiles.height); tg.drawImage(repl.techtiles, 0, 0); }
    if (repl.military) { const tg = tech.getContext('2d')!; const y = (TX.MIL - 128) / 16 * TILE; tg.clearRect(0, y, repl.military.width, repl.military.height); tg.drawImage(repl.military, 0, y); }
    const full = document.createElement('canvas'); full.width = overlayCanvas.width; full.height = overlayCanvas.height + tech.height;
    full.getContext('2d')!.drawImage(overlayCanvas as HTMLCanvasElement, 0, 0); full.getContext('2d')!.drawImage(tech, 0, overlayCanvas.height);
    OV_FRAMES = (full.width / TILE) * (full.height / TILE);
    const roofed = buildRoofSheet(full, colors);
    this.textures.addCanvas('overlay', roofed);
    // people: one outfit block per era (people-eras.png), falling back to the single template
    this.civColors = colors;
    this.peopleSrc = repl.peopleEras ? splitEras(repl.peopleEras) : [repl.people ?? makePeopleTemplate()];
    this.civBlock = colors.map(() => 0);
    this.peopleCanvas = buildPeopleSheet(this.peopleSrc[0], colors, this.civBlock.map(b => this.peopleSrc[Math.min(b, this.peopleSrc.length - 1)]));
    this.textures.addSpriteSheet('people', this.peopleCanvas as any, { frameWidth: TILE, frameHeight: TILE });
    if (this.textures.exists('acticons')) this.textures.remove('acticons');
    const icons = makeActIconSheet(); if (repl.acticons) icons.getContext('2d')!.drawImage(repl.acticons, 0, 0); // a shorter replacement keeps the newer code-drawn icons
    this.textures.addSpriteSheet('acticons', icons as any, { frameWidth: 8, frameHeight: 8 });
    if (this.textures.exists('animals')) this.textures.remove('animals');
    this.textures.addSpriteSheet('animals', (repl.animals ?? makeAnimalSheet()) as any, { frameWidth: TILE, frameHeight: TILE });
    this.textures.addSpriteSheet('ovsheet', roofed as any, { frameWidth: TILE, frameHeight: TILE });
    const boats = makeBoatSheet(); if (repl.boats) { const bg = boats.getContext('2d')!; bg.clearRect(0, 0, repl.boats.width, repl.boats.height); bg.drawImage(repl.boats, 0, 0); }
    if (this.textures.exists('boats')) this.textures.remove('boats');
    this.textures.addSpriteSheet('boats', boats as any, { frameWidth: BOAT.W, frameHeight: BOAT.H });
    const walls = makeWallSheet(); if (repl.walls) { const wg = walls.getContext('2d')!; wg.clearRect(0, 0, repl.walls.width, repl.walls.height); wg.drawImage(repl.walls, 0, 0); }
    if (this.textures.exists('walls')) this.textures.remove('walls');
    this.textures.addSpriteSheet('walls', walls as any, { frameWidth: TILE, frameHeight: TILE });

    this.map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: this.W, height: this.H });
    const tsG = this.map.addTilesetImage('terrain', 'terrain', TILE, TILE, 0, 0)!;
    const tsO = this.map.addTilesetImage('overlay', 'overlay', TILE, TILE, 0, 0)!;
    this.ground = this.map.createBlankLayer('ground', tsG)!;
    this.over = this.map.createBlankLayer('over', tsO)!;
    this.snowL = this.map.createBlankLayer('snow', tsO)!;
    this.over.setDepth(2); this.snowL.setDepth(3);
    this.ground.setDepth(0);
    this.paintGround();
    this.makeOceanBorder(terrainCanvas as HTMLCanvasElement);
    this.coast = this.add.graphics().setDepth(1);
    this.wallsG = this.add.graphics().setDepth(2.5);
    this.drawCoast();
    this.makeClouds();

    this.borders = this.add.graphics().setDepth(4);
    this.glow = this.add.graphics().setDepth(1001).setBlendMode(Phaser.BlendModes.ADD);
    const cam = this.cameras.main;
    this.fitBounds();
    cam.setBackgroundColor('#1d3f6e');
    cam.roundPixels = true;
    this.night = this.add.rectangle(0, 0, 10, 10, 0x0a1440, 0).setOrigin(0).setScrollFactor(0).setDepth(1000);
    this.tint = this.add.rectangle(0, 0, 10, 10, 0xffc060, 0).setOrigin(0).setScrollFactor(0).setDepth(999);
    for (let k = 0; k < 90; k++) this.weatherDrops.push(this.add.rectangle(0, 0, 1, 3, 0xbfd8ff, 0.7).setScrollFactor(0).setDepth(1002).setVisible(false));

    const first = wm.civs[0];
    void first;
    this.targetZoom = Math.min(4, Math.max(1.5, cam.width / (TILE * 40)));
    cam.setZoom(this.targetZoom);
    this.setupInput();
    this.scale.on('resize', () => this.layoutFixed());
    this.layoutFixed();
    this.ready = true;
    this.onReady(this);
  }

  centerOnTile(i: number) {
    const x = (i % this.W + 0.5) * TILE, y = (Math.floor(i / this.W) + 0.5) * TILE;
    this.cameras.main.centerOn(x, y);
  }

  layoutFixed() {
    const cam = this.cameras.main;
    this.night.setSize(cam.width, cam.height); this.tint.setSize(cam.width, cam.height);
  }

  groundIndex(i: number, season: number, frame: number) {
    const t = this.terrain[i];
    let v: number;
    if (WATER.has(t) || t === 12) v = (frame + ((i * 7) % 4)) % VARIANTS; else v = ((i * 2654435761) >>> 30) % VARIANTS;
    return (t * SEASONS + season) * VARIANTS + v;
  }

  paintGround() {
    const data: number[][] = [];
    for (let y = 0; y < this.H; y++) {
      const row: number[] = [];
      for (let x = 0; x < this.W; x++) row.push(this.groundIndex(y * this.W + x, this.season, this.waterFrame));
      data.push(row);
    }
    this.ground.putTilesAt(data, 0, 0, false);
    // ocean gets gradually deeper blue away from the coast; shallows stay bright
    for (let i = 0; i < this.W * this.H; i++) if (this.terrain[i] === 0) {
      const t = this.ground.getTileAt(i % this.W, Math.floor(i / this.W)); if (t) t.tint = depthTint(this.depth[i]);
    }
  }

  makeOceanBorder(sheet: HTMLCanvasElement) {
    // the sea continues past the edge of the world instead of an empty void
    const c = document.createElement('canvas'); c.width = TILE * 2; c.height = TILE * 2;
    const g = c.getContext('2d')!; const fr = (0 * SEASONS + 1) * VARIANTS;
    for (let k = 0; k < 4; k++) g.drawImage(sheet, ((fr + k) % 16) * TILE, Math.floor((fr + k) / 16) * TILE, TILE, TILE, (k & 1) * TILE, (k >> 1) * TILE, TILE, TILE);
    if (this.textures.exists('oceanbg')) this.textures.remove('oceanbg');
    this.textures.addCanvas('oceanbg', c);
    const pad = 160; // sea far past the edges, so it still shows when zoomed right out at a corner
    this.add.tileSprite(-pad * TILE, -pad * TILE, (this.W + pad * 2) * TILE, (this.H + pad * 2) * TILE, 'oceanbg').setOrigin(0).setDepth(-1).setTint(depthTint(this.edgeDepth()));
  }

  edgeDepth() {
    // match the sea beyond the edge to the open sea along the edge (ignoring shallows near land)
    const d: number[] = []; const W = this.W, H = this.H;
    for (let k = 0; k < W; k++) for (const i of [k, (H - 1) * W + k]) if (this.terrain[i] === 0) d.push(this.depth[i]);
    for (let k = 0; k < H; k++) for (const i of [k * W, k * W + W - 1]) if (this.terrain[i] === 0) d.push(this.depth[i]);
    if (!d.length) return 60; d.sort((x, y) => x - y); return d[Math.floor(d.length * 0.85)];
  }

  drawCoast() {
    // foam where water meets land, and a dark ledge under land facing south so islands look raised
    const g = this.coast; g.clear();
    const W = this.W, H = this.H, T = this.terrain, isW = (i: number) => WATER.has(T[i]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!isW(i)) continue;
      const px = x * TILE, py = y * TILE;
      if (y > 0 && !isW(i - W)) { g.fillStyle(0x4a3826, 0.6); g.fillRect(px, py, TILE, 3); g.fillStyle(0xffffff, 0.55); g.fillRect(px, py + 3, TILE, 1); }
      if (y < H - 1 && !isW(i + W)) { g.fillStyle(0xffffff, 0.45); g.fillRect(px, py + TILE - 1, TILE, 1); }
      if (x > 0 && !isW(i - 1)) { g.fillStyle(0xffffff, 0.45); g.fillRect(px, py, 1, TILE); }
      if (x < W - 1 && !isW(i + 1)) { g.fillStyle(0xffffff, 0.45); g.fillRect(px + TILE - 1, py, 1, TILE); }
    }
  }

  /** Switch a civilization's clothes when it enters a new era (re-colours the shared people sheet in place). */
  updateOutfits(civs: any[]) {
    let dirty = false;
    for (let ci = 0; ci < this.civBlock.length && ci < civs.length; ci++) {
      const b = ERA_OUTFIT[civs[ci]?.era] ?? 0;
      if (b !== this.civBlock[ci]) { this.civBlock[ci] = b; dirty = true; }
    }
    if (!dirty || !this.peopleCanvas) return;
    const fresh = buildPeopleSheet(this.peopleSrc[0], this.civColors, this.civBlock.map(b => this.peopleSrc[Math.min(b, this.peopleSrc.length - 1)]));
    const g = this.peopleCanvas.getContext('2d')!; g.clearRect(0, 0, this.peopleCanvas.width, this.peopleCanvas.height); g.drawImage(fresh, 0, 0);
    (this.textures.get('people').source[0] as any).update();
  }

  /** Boats near coastal villages: rafts with fishing, sailboats with navigation, steamships with steam power.
   *  Purely decorative; they drift between water tiles near home in real time. */
  updateBoats(time: number, dtMs: number) {
    if (time - this.lastBoatCheck > 2000 && this.latest?.civs) {
      this.lastBoatCheck = time;
      const want = new Map<string, { home: number; base: number }>();
      this.latest.civs.forEach((c: any, ci: number) => {
        const t: string[] = c.techs ?? [];
        if (!t.includes('fishing')) return;
        const base = boatKind(t) * BOAT.COLS;
        const per = 1 + (t.includes('navigation') ? 1 : 0) + (t.includes('steam_power') ? 1 : 0);
        for (const st of c.settlements ?? []) {
          if (this.waterCount(st.center, 10) < 25) continue; // ponds and streams get no boats
          for (let k = 0; k < per; k++) want.set(`${ci}:${st.center}:${k}`, { home: st.center, base });
        }
      });
      for (const [key, b] of this.boats) if (!want.has(key)) { b.s.destroy(); b.h?.destroy(); this.boats.delete(key); }
      for (const [key, w] of want) {
        const b = this.boats.get(key);
        if (b) { b.base = w.base; b.home = w.home; continue; }
        let start = -1, best = 0;
        for (let k = 0; k < 30; k++) { const t = this.waterNear(w.home, 10, true); if (t < 0) continue; const n = this.waterCount(t, 3); if (n > best) { best = n; start = t; } }
        if (start < 0 || best < 12) continue;
        const x = (start % this.W + 0.5) * TILE, y = (Math.floor(start / this.W) + 0.5) * TILE;
        const s = this.add.sprite(x, y, 'boats', w.base).setDepth(6).setOrigin(0.5, 13 / 16);
        this.boats.set(key, { s, x, y, tx: x, ty: y, home: w.home, base: w.base, seed: this.boats.size * 7 + 1 });
      }
    }
    for (const b of this.boats.values()) {
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
      if (d < 2) {
        // next stop: a water tile reachable in a straight line over water
        for (let k = 0; k < 12; k++) {
          const t = this.waterNear(b.home, 12, true); if (t < 0) break;
          const nx = (t % this.W + 0.5) * TILE, ny = (Math.floor(t / this.W) + 0.5) * TILE;
          if (this.waterLine(b.x, b.y, nx, ny)) { b.tx = nx; b.ty = ny; break; }
        }
      }
      else { const step = Math.min(d, TILE * 0.9 * dtMs / 1000); b.x += dx / d * step; b.y += dy / d * step; if (Math.abs(dx) > 1) b.s.setFlipX(dx < 0); }
      const bob = (Math.floor(time / 600) + b.seed) & 1;
      b.s.setPosition(b.x, b.y).setFrame(b.base + bob);
      if (!b.h) b.h = this.add.sprite(b.x, b.y, 'boats', b.base + 2).setDepth(6.01).setOrigin(0.5, 13 / 16);
      b.h.setPosition(b.x, b.y).setFrame(b.base + 2 + bob).setFlipX(b.s.flipX);
    }
  }
  waterCount(c: number, r: number) {
    const cx = c % this.W, cy = Math.floor(c / this.W); let n = 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(this.H - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(this.W - 1, cx + r); x++) if (WATER.has(this.terrain[y * this.W + x])) n++;
    return n;
  }
  waterLine(x0: number, y0: number, x1: number, y1: number) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (TILE / 2));
    for (let k = 0; k <= steps; k++) { const x = Math.floor((x0 + (x1 - x0) * k / steps) / TILE), y = Math.floor((y0 + (y1 - y0) * k / steps) / TILE); if (!WATER.has(this.terrain[y * this.W + x])) return false; }
    return true;
  }
  /** A water tile within r tiles of a tile (random if pick, otherwise the first found), or -1. */
  waterNear(c: number, r: number, pick = false): number {
    const cx = c % this.W, cy = Math.floor(c / this.W);
    for (let k = 0; k < (pick ? 40 : 400); k++) {
      const x = pick ? cx + Math.round((Math.random() * 2 - 1) * r) : cx + ((k % 21) - 10), y = pick ? cy + Math.round((Math.random() * 2 - 1) * r) : cy + (Math.floor(k / 21) - 10);
      if (x < 0 || y < 0 || x >= this.W || y >= this.H) continue;
      const i = y * this.W + x;
      if (WATER.has(this.terrain[i])) return i;
    }
    return -1;
  }

  /** A ring of palisade stakes or stone wall around villages that have built one; gaps where roads and buildings are. */
  drawWalls() {
    const civs = this.latest?.civs; if (!civs || !this.ov) return;
    // the game's own wall: 1 wall, 2 gate, 3 broken gate (tile, code pairs per walled village)
    const tiles = new Map<number, [number, number, number]>(); // tile -> [level, code, civ]
    civs.forEach((c: any, ci: number) => { for (const st of c.settlements ?? []) if (st.wall) for (let k = 0; k < st.wall.length; k += 2) tiles.set(st.wall[k], [st.walls, st.wall[k + 1], ci]); });
    const key = [...tiles].map(([i, v]) => i + ':' + v.join('.')).join('|'); if (key === this.wallsKey) return; this.wallsKey = key;
    for (const im of this.wallImgs) im.destroy(); this.wallImgs = [];
    for (const [i, [level, code, ci]] of tiles) {
      const x = i % this.W, y = Math.floor(i / this.W), oc = this.ov[i];
      if (code === 3) { this.wallImgs.push(this.add.image(x * TILE, y * TILE, 'walls', (level - 1) * 16).setOrigin(0).setDepth(2.5).setAlpha(0.45).setTint(0x8a7a6a)); continue; } // rubble of a broken gate
      if (code === 2 && ((oc >= 30 && oc < 60) || (oc >= 80 && oc < 100))) continue; // a building stands in the gap
      if (code === 2) { this.wallImgs.push(this.add.image(x * TILE, y * TILE, 'ovsheet', TX.MIL + (level === 2 ? 1 : 0) + OV_FRAMES * Math.min(this.civSlots, ci + 1)).setOrigin(0).setDepth(2.6)); continue; }
      const has = (j: number) => tiles.has(j);
      const m = (has(i - this.W) ? 1 : 0) | (x < this.W - 1 && has(i + 1) ? 2 : 0) | (has(i + this.W) ? 4 : 0) | (x > 0 && has(i - 1) ? 8 : 0);
      this.wallImgs.push(this.add.image(x * TILE, y * TILE, 'walls', (level - 1) * 16 + m).setOrigin(0).setDepth(2.5));
    }
  }

  makeClouds() {
    // soft, blocky cloud shadows drifting slowly across the land (real time, not game time).
    // Each is drawn ONCE into a tiny canvas (1 px per 4x4 block) and shown as a scaled image,
    // so a cloud costs one sprite per frame instead of thousands of rectangles.
    const n = Math.max(4, Math.round(this.W * this.H / 2600)), B = 4;
    for (let k = 0; k < n; k++) {
      const r = 3 + Math.random() * 4, wpx = Math.ceil(r * 5 * TILE / B), hpx = Math.ceil(r * 2.4 * TILE / B);
      const c = document.createElement('canvas'); c.width = wpx; c.height = hpx;
      const g = c.getContext('2d')!; g.fillStyle = '#0a1830';
      for (let blob = 0; blob < 5; blob++) {
        const cx = wpx / 2 + (Math.random() - 0.5) * r * 2.2 * TILE / B, cy = hpx / 2 + (Math.random() - 0.5) * r * 0.9 * TILE / B, rr = r * (0.5 + Math.random() * 0.5) * TILE / B;
        for (let y = 0; y < hpx; y++) for (let x = 0; x < wpx; x++) if (((x - cx) / 1.4) ** 2 + (y - cy) ** 2 <= rr * rr) g.fillRect(x, y, 1, 1);
      }
      const key = 'cloud' + k; if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, c);
      const img = this.add.image(0, 0, key).setScale(B).setAlpha(0.1).setDepth(950);
      this.clouds.push({ g: img, x: Math.random() * this.W * TILE, y: Math.random() * this.H * TILE, v: 6 + Math.random() * 6 });
    }
  }

  moveClouds(dtMs: number) {
    const span = (this.W + 30) * TILE;
    for (const c of this.clouds) {
      c.x += c.v * dtMs / 1000; if (c.x > this.W * TILE + 15 * TILE) c.x -= span;
      c.g.setPosition(c.x, c.y);
    }
  }

  visibleRect() {
    const v = this.cameras.main.worldView;
    const x0 = Math.max(0, Math.floor(v.x / TILE) - 1), y0 = Math.max(0, Math.floor(v.y / TILE) - 1);
    const x1 = Math.min(this.W - 1, Math.ceil((v.x + v.width) / TILE) + 1), y1 = Math.min(this.H - 1, Math.ceil((v.y + v.height) / TILE) + 1);
    return { x0, y0, x1, y1 };
  }

  animateWater() {
    this.waterFrame = (this.waterFrame + 1) % VARIANTS;
    const r = this.visibleRect();
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const i = y * this.W + x, t = this.terrain[i];
      if (WATER.has(t) || t === 12) { const tile = this.ground.getTileAt(x, y); if (tile) tile.index = this.groundIndex(i, this.season, this.waterFrame); }
    }
  }

  /** Building frames in the civ's roof colour: the overlay sheet holds one recoloured copy per civ
   *  below the neutral one, so a building's frame is offset by its owner's slot. */
  overlayFrame(code: number, i: number): number {
    const f = this.baseOverlayFrame(code, i);
    if (f < 0 || !ROOF_FRAMES.has(f)) return f;
    const o = this.owner ? this.owner[i] : -1;
    return f + OV_FRAMES * (o >= 0 && o < this.civSlots ? o + 1 : 0);
  }

  baseOverlayFrame(code: number, i: number): number {
    if (code >= 1 && code <= 5) return TREE_BASE[code - 1] + this.season * 2 + (((i + this.sway) & 1));
    if (code === 11) return OV.BUSH + this.season * 2;
    if (code === 12) return OV.BUSH + this.season * 2 + 1;
    if (code >= 20 && code <= 24) return OV.FARM + (this.season === 3 && code === 20 ? 4 : code - 20);
    if (code === 30) return OV.HUT_SITE;
    const sn = this.snow && this.snow[i];
    if (code === 31) return sn ? OV.HUT_SNOW : OV.HUT;
    if (code === 33) return sn ? OV.HOUSE_SNOW : OV.HOUSE;
    if (code === 34) return sn ? OV.STONE_HOUSE_SNOW : OV.STONE_HOUSE;
    if (code === 35) return OV.GRANARY;
    if (code === 36) return OV.WELL;
    if (code === 37) return OV.SCHOOL;
    if (code === 38) return OV.SITE;
    if (code === 50) return OV.FIRE + ((i + this.fireFrame) & 3);
    if (code >= 60 && code < 76) return OV.ROAD + (code - 60);
    if (code === 80) return sn ? OV.TOWNHOUSE_SNOW : OV.TOWNHOUSE;
    const later: Record<number, number> = { 81: OV.APARTMENT, 82: OV.TOWER, 83: OV.SKYSCRAPER, 84: OV.MARKET, 85: OV.KEEP, 86: OV.LIBRARY, 87: OV.HOSPITAL, 88: OV.POWER_PLANT, 89: OV.SPACEPORT };
    if (later[code] != null) return later[code];
    if (code >= 92 && code <= 97) return TX.MIL + (code - 92);
    if (code === 26) return TX.PASTURE + (((this.fireFrame >> 1) + i) & 1);
    if (code >= 100 && code <= 104) return TX.MFARM + (this.season === 3 && code === 100 ? 4 : code - 100);
    if (code >= 140 && code < 156) return TX.COBBLE + (code - 140);
    if (code >= 160 && code < 176) return TX.PAVED + (code - 160);
    if (code >= 180 && code < 196) return TX.RAIL + (code - 180);
    if (code === 90) return OV.WINDMILL + ((this.fireFrame + i) & 3);
    if (code === 91) return OV.FACTORY + ((this.fireFrame + i) & 3);
    return -1;
  }

  applyTiles(m: any) {
    if (m.terrain) {
      let changed = false;
      for (let i = 0; i < m.terrain.length; i++) if (m.terrain[i] !== this.terrain[i]) { this.terrain[i] = m.terrain[i]; changed = true; const t = this.ground.getTileAt(i % this.W, Math.floor(i / this.W)); if (t) { t.index = this.groundIndex(i, this.season, this.waterFrame); t.tint = 0xffffff; } }
      if (changed) { this.worldMsg.terrain = this.terrain; this.drawCoast(); for (let i = 0; i < this.terrain.length; i++) if (this.terrain[i] === 0) { const t = this.ground.getTileAt(i % this.W, Math.floor(i / this.W)); if (t) t.tint = depthTint(this.depth[i]); } }
    }
    const prevOv = this.ov, prevSnow = this.snow, prevOwner = this.owner;
    this.ov = m.overlay; this.snow = m.snow; this.owner = m.owner;
    const n = this.W * this.H;
    const force = m.force || !prevOv;
    for (let i = 0; i < n; i++) {
      const c = this.ov![i];
      const changed = force || prevOv![i] !== c || (prevSnow![i] !== this.snow![i]) || (!!prevOwner && prevOwner[i] !== this.owner![i] && c >= 30);
      if (!changed) continue;
      const x = i % this.W, y = Math.floor(i / this.W);
      if (c === 32) {
        this.over.removeTileAt(x, y);
        if (!this.fires.has(i)) {
          const s = this.add.sprite((x + 0.5) * TILE, (y + 0.5) * TILE, 'ovsheet', OV.CAMPFIRE).setDepth(5 + y * 0.001);
          this.fires.set(i, s);
        }
      } else {
        const f = this.overlayFrame(c, i);
        if (f >= 0) this.over.putTileAt(f, x, y); else this.over.removeTileAt(x, y);
      }
      const snowy = this.snow![i] && !WATER.has(this.terrain[i]) && !(c >= 30 && c <= 38) && !(c >= 80 && c <= 91) && !(c >= 20 && c <= 26) && c !== 50 && !(c >= 60 && c < 76) && !(c >= 100 && c <= 104) && !(c >= 140 && c < 196);
      if (snowy) this.snowL.putTileAt(OV.SNOW_LIGHT, x, y); else this.snowL.removeTileAt(x, y);
    }
    if (force || !prevOwner || this.ownerChanged(prevOwner)) this.drawBorders();
  }
  ownerChanged(prev: Int8Array) { const o = this.owner!; for (let i = 0; i < o.length; i++) if (o[i] !== prev[i]) return true; return false; }

  refreshOverlayAll() {
    if (!this.ov) return;
    const r = { x0: 0, y0: 0, x1: this.W - 1, y1: this.H - 1 };
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const i = y * this.W + x, c = this.ov[i];
      if (c === 32 || c === 0) continue;
      const f = this.overlayFrame(c, i);
      if (f >= 0) this.over.putTileAt(f, x, y);
    }
  }

  swayTrees() {
    if (!this.ov) return;
    this.sway ^= 1;
    const r = this.visibleRect();
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      const i = y * this.W + x, c = this.ov[i];
      if (c >= 1 && c <= 5) { const t = this.over.getTileAt(x, y); if (t) t.index = this.overlayFrame(c, i); }
    }
  }

  drawBorders() {
    const g = this.borders; g.clear();
    if (!this.bridge.overlays.territory || !this.owner) return;
    const o = this.owner, W = this.W;
    const civs = this.worldMsg.civs;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < W; x++) {
      const c = o[y * W + x]; if (c < 0) continue;
      const col = civs[c]?.color ?? 0xffffff;
      if (x === 0 || o[y * W + x - 1] !== c) { let e = x; while (e + 1 < W && o[y * W + e + 1] === c) e++; g.fillStyle(col, 0.12); g.fillRect(x * TILE, y * TILE, (e - x + 1) * TILE, TILE); }
      g.fillStyle(col, 0.85);
      if (x === 0 || o[y * W + x - 1] !== c) g.fillRect(x * TILE, y * TILE, 2, TILE);
      if (x === W - 1 || o[y * W + x + 1] !== c) g.fillRect(x * TILE + TILE - 2, y * TILE, 2, TILE);
      if (y === 0 || o[(y - 1) * W + x] !== c) g.fillRect(x * TILE, y * TILE, TILE, 2);
      if (y === this.H - 1 || o[(y + 1) * W + x] !== c) g.fillRect(x * TILE, y * TILE + TILE - 2, TILE, 2);
    }
  }

  showField(field: string | null, data?: Float32Array) {
    if (this.fieldImg) { this.fieldImg.destroy(); this.fieldImg = null; }
    if (this.textures.exists('field')) this.textures.remove('field');
    if (!field || !data) return;
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H;
    const g = c.getContext('2d')!; const img = g.createImageData(this.W, this.H);
    for (let i = 0; i < data.length; i++) {
      if (WATER.has(this.terrain[i]) && field !== 'temperature') { img.data[i * 4 + 3] = 0; continue; }
      let t: number;
      if (field === 'temperature') t = Math.max(0, Math.min(1, (data[i] + 10) / 45));
      else if (field === 'food') t = Math.min(1, data[i] / 8);
      else t = Math.min(1, data[i] / 100);
      const col = field === 'temperature' ? heat(t) : ramp(t);
      img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = 150;
    }
    g.putImageData(img, 0, 0);
    this.textures.addCanvas('field', c);
    this.fieldImg = this.add.image(0, 0, 'field').setOrigin(0).setScale(TILE).setDepth(900);
  }

  onFrame(f: any) {
    this.latest = f;
    if (f.civs) this.civTechs = f.civs.map((c: any) => c.techs ?? []);
    if (this.peopleSrc.length > 1 && f.civs) this.updateOutfits(f.civs);
    const now = performance.now();
    if (f.tick !== this.tickF) { this.tickF = f.tick; this.lastTickAt = now; }
    if (f.tps > 0) this.tps = f.tps;
    const s = SEASON_IDX[f.season] ?? 1;
    if (s !== this.season) { this.season = s; this.paintGround(); this.refreshOverlayAll(); }
    const arr: Float32Array = f.people;
    this.frameNo++;
    const civCount = this.worldMsg.civs.length;
    for (let k = 0; k < arr.length; k += PSTRIDE) {
      const id = arr[k], flags = arr[k + 3], civ = arr[k + 4]; let x = arr[k + 1], y = arr[k + 2];
      let ps = this.sprites.get(id);
      if (this.bridge.calm) [x, y] = this.elbowRoom(id, x, y, flags);
      if (!ps) {
        const s2 = this.add.sprite(x * TILE, y * TILE, 'people', 0).setOrigin(0.5, 0.85);
        ps = { id, s: s2, tx: x, ty: y, flags: this.bridge.calm ? calmFlags(flags) : flags, civ, seen: 0, lastX: x, born: performance.now() };
        this.sprites.set(id, ps);
        void civCount;
      }
      if (this.bridge.calm) ps.next = [x, y, calmFlags(flags)]; else { ps.tx = x; ps.ty = y; ps.flags = flags; }
      ps.civ = civ; ps.seen = this.frameNo;
    }
    for (const [id, ps] of this.sprites) if (ps.seen !== this.frameNo) { ps.s.destroy(); ps.icon?.destroy(); ps.boat?.destroy(); ps.hull?.destroy(); ps.wake?.destroy(); this.sprites.delete(id); }
    const tr: Float32Array | null = f.trails;
    if (tr) {
      const now = performance.now();
      const tps = Math.max(0.01, Math.min(this.tps || 1e9, f.wantTps ?? this.tps));
      const dur = this.bridge.watch.on ? this.bridge.watch.tickMs : Math.min(1500, Math.max(now - (this.lastTrailAt || now - 50), 1000 / tps, 45));
      this.lastTrailAt = now;
      for (let k = 0; k < tr.length;) {
        const id = tr[k], n = tr[k + 1]; const pts = Array.from(tr.subarray(k + 2, k + 2 + n * 2)); k += 2 + n * 2;
        const ps = this.sprites.get(id); if (!ps) continue;
        // continue from where the sprite is drawn now, so a new route never makes it jump
        const sx = ps.s.x / TILE, sy = ps.s.y / TILE;
        if (Math.hypot(sx - pts[0], sy - pts[1]) < 8) { pts[0] = sx; pts[1] = sy; }
        let len = 0; for (let j = 2; j < pts.length; j += 2) len += Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]);
        // play it back over the time the simulation took to produce it
        ps.trail = pts; ps.trailLen = len; ps.trailStart = now; ps.trailDur = dur;
      }
    }
    const an: Float32Array | undefined = f.animals;
    if (an) {
      for (let k = 0; k < an.length; k += 5) {
        const id = an[k]; let b = this.beasts.get(id);
        if (!b) { b = { s: this.add.sprite(an[k + 1] * TILE, an[k + 2] * TILE, 'animals', an[k + 3] * A_FRAMES).setOrigin(0.5, 0.85), tx: an[k + 1], ty: an[k + 2], kind: an[k + 3], flags: 0, seen: 0 }; this.beasts.set(id, b); }
        b.tx = an[k + 1]; b.ty = an[k + 2]; b.kind = an[k + 3]; b.flags = an[k + 4]; b.seen = this.frameNo;
      }
      for (const [id, b] of this.beasts) if (b.seen !== this.frameNo) { b.s.destroy(); this.beasts.delete(id); }
    }
  }

  lastWater = 0; lastSway = 0; lastFire = 0; fireFrame = 0;
  /** Let the camera go far enough past the map's edges that any tile can be brought to the middle of the
   *  screen at any zoom, with extra room top and bottom for the bars that cover the view there. */
  boundsKey = '';
  fitBounds() {
    const cam = this.cameras.main, z = cam.zoom || 1;
    const key = `${z.toFixed(3)}:${cam.width}:${cam.height}`; if (key === this.boundsKey) return; this.boundsKey = key;
    const mx = cam.width / 2 / z + TILE * 2, myTop = cam.height / 2 / z + 140 / z, myBot = cam.height / 2 / z + 120 / z;
    cam.setBounds(-mx, -myTop, this.W * TILE + mx * 2, this.H * TILE + myTop + myBot);
  }

  update(time: number, dtMs: number) {
    this.fitBounds();
    if (this.clouds.length) this.moveClouds(dtMs);
    this.updateBoats(time, dtMs);
    if (time - this.lastBoatCheck < dtMs + 1) this.drawWalls();
    if (!this.ready) return;
    const cam = this.cameras.main;
    // smooth zoom
    if (Math.abs(cam.zoom - this.targetZoom) > 0.001) {
      const before = cam.getWorldPoint(cam.width / 2, cam.height / 2);
      cam.setZoom(cam.zoom + (this.targetZoom - cam.zoom) * Math.min(1, dtMs / 90));
      cam.centerOn(before.x, before.y);
    }
    if (time - this.lastWater > 380) { this.lastWater = time; this.animateWater(); }
    if (time - this.lastSway > 900) { this.lastSway = time; this.swayTrees(); }
    if (time - this.lastFire > 140) {
      this.lastFire = time; this.fireFrame = (this.fireFrame + 1) % 4;
      for (const s of this.fires.values()) s.setFrame(OV.CAMPFIRE + this.fireFrame);
      if (this.ov) { const r = this.visibleRect(); for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const i = y * this.W + x; const oc = this.ov[i]; if (oc === 50 || oc === 90 || oc === 91) { const t = this.over.getTileAt(x, y); if (t) t.index = this.overlayFrame(oc, i); } } }
    }

    // people
    const v = cam.worldView, margin = TILE * 4;
    const k = Math.min(1, dtMs / 120);
    const walk4 = Math.floor(time / 110) % 4, walk2 = Math.floor(time / 170) % 2, idlePhase = Math.floor(time / 700) % 2;
    const fid = this.bridge.getFollow(), calm = this.bridge.calm, nowP = performance.now(), hidden = calm && !this.bridge.overlays.people;
    for (const ps of this.sprites.values()) {
      const s = ps.s;
      if (calm && ps.next) this.nextStop(ps, nowP);
      const tx = ps.tx * TILE, ty = ps.ty * TILE;
      const vis = !hidden && tx > v.x - margin && tx < v.right + margin && ty > v.y - margin && ty < v.bottom + margin;
      s.setVisible(vis);
      if (!vis) { s.x = tx; s.y = ty; ps.icon?.setVisible(false); ps.boat?.setVisible(false); ps.hull?.setVisible(false); ps.wake?.setVisible(false); continue; }
      let dx = tx - s.x, dy = ty - s.y, moving: boolean;
      if (ps.trail && ps.trailLen! > 0.05) {
        // walk the real route at an even pace
        const t = Math.min(1, (performance.now() - ps.trailStart!) / (ps.trailDur || 100));
        let want = t * ps.trailLen!, px = ps.trail[0], py = ps.trail[1];
        for (let j = 2; j < ps.trail.length; j += 2) {
          const sl = Math.hypot(ps.trail[j] - ps.trail[j - 2], ps.trail[j + 1] - ps.trail[j - 1]);
          if (want <= sl) { const f = sl ? want / sl : 0; px = ps.trail[j - 2] + (ps.trail[j] - ps.trail[j - 2]) * f; py = ps.trail[j - 1] + (ps.trail[j + 1] - ps.trail[j - 1]) * f; break; }
          want -= sl; px = ps.trail[j]; py = ps.trail[j + 1];
        }
        dx = px * TILE - s.x; dy = py * TILE - s.y;
        s.x = px * TILE; s.y = py * TILE; moving = t < 1;
        if (t >= 1) ps.trail = undefined; // finished: hand back to normal easing
      } else if (calm) {
        const d = Math.hypot(dx, dy), step = Math.min(d, STROLL * TILE * dtMs / 1000);
        if (d > 0.01) { s.x += dx / d * step; s.y += dy / d * step; }
        moving = d > step;
      } else {
        const far = dx * dx + dy * dy > (TILE * 8) ** 2;
        s.x = far ? tx : s.x + dx * k; s.y = far ? ty : s.y + dy * k;
        moving = Math.abs(dx) + Math.abs(dy) > 0.6;
      }
      const act = ps.flags & 31, child = (ps.flags >> 6) & 1, carrying = (ps.flags >> 7) & 1, sick = (ps.flags >> 8) & 1, infant = (ps.flags >> 9) & 1, elder = (ps.flags >> 10) & 1, male = (ps.flags >> 5) & 1;
      const body = child ? BODY.child : elder ? BODY.elder : male ? BODY.male : BODY.female;
      const sailing = (ps.flags >> 11) & 1;
      let f: number;
      if (sailing) {
        // at sea: sitting in a boat of their people's best kind (back layer, the person, then the hull in front)
        const kind = boatKind(this.civTechs[ps.civ] ?? [], act === Act.Raid);
        const bob = (Math.floor(performance.now() / 500) + ps.id) & 1, row = kind * BOAT.COLS;
        if (!ps.boat) { ps.boat = this.add.sprite(0, 0, 'boats', 0).setOrigin(0.5, 13 / 16); ps.hull = this.add.sprite(0, 0, 'boats', 2).setOrigin(0.5, 13 / 16); ps.wake = this.add.sprite(0, 0, 'boats', 4).setOrigin(0.5, 13 / 16); }
        const flip = dx < -0.3 ? true : dx > 0.3 ? false : ps.boat.flipX;
        const bx = s.x, by = s.y + 1;
        ps.boat.setFrame(row + bob).setVisible(true).setPosition(bx, by).setDepth(s.depth - 0.0005).setFlipX(flip);
        ps.hull!.setFrame(row + 2 + bob).setVisible(true).setPosition(bx, by).setDepth(s.depth + 0.0005).setFlipX(flip);
        ps.wake!.setFrame(row + 4 + (Math.floor(performance.now() / 160) % 3)).setVisible(moving).setPosition(bx + (flip ? 14 : -14), by).setDepth(s.depth - 0.001).setFlipX(flip);
      } else if (ps.boat?.visible) { ps.boat.setVisible(false); ps.hull?.setVisible(false); ps.wake?.setVisible(false); }
      if (sailing) f = PF.idleA;
      else if (act === Act.Sleep && !moving) f = PF.sleep;
      else if (moving) f = carrying ? PF.carry + walk2 : PF.walk + walk4;
      else if (act === Act.Build || act === Act.Chop || act === Act.Farm || act === Act.Forage || act === Act.Quarry || act === Act.Fight || act === Act.Raid || act === Act.Craft || act === Act.Train) f = PF.work + walk2;
      else if (sick) f = PF.sick;
      else f = PF.idleA + idlePhase;
      s.setFrame(peopleFrame(Math.min(this.civSlots - 1, ps.civ), ps.id, body, f));
      if (dx < -0.3) s.setFlipX(true); else if (dx > 0.3) s.setFlipX(false);
      s.setScale(infant ? 0.6 : 1);
      s.setDepth(10 + s.y * 0.001);
      s.setAlpha((sick ? 0.75 : 1) * (calm ? Math.min(1, (nowP - (ps.born ?? 0)) / 400) : 1)); // newcomers fade in
      const showIcon = cam.zoom >= 2.4 && (this.bridge.watch.on || ps.id === fid);
      if (showIcon) {
        const ic = iconFor(act, sick);
        if (ic >= 0) {
          if (!ps.icon) ps.icon = this.add.image(0, 0, 'acticons', ic).setOrigin(0.5, 1);
          ps.icon.setFrame(ic).setVisible(true).setPosition(s.x, s.y - TILE * (infant ? 0.6 : child ? 0.75 : 0.95)).setDepth(2000);
        } else ps.icon?.setVisible(false);
      } else ps.icon?.setVisible(false);
    }

    for (const b of this.beasts.values()) {
      const tx = b.tx * TILE, ty = b.ty * TILE, s = b.s;
      const vis = !hidden && tx > v.x - margin && tx < v.right + margin && ty > v.y - margin && ty < v.bottom + margin;
      s.setVisible(vis);
      if (!vis) { s.x = tx; s.y = ty; continue; }
      const dx = tx - s.x, dy = ty - s.y;
      const far = dx * dx + dy * dy > (TILE * 8) ** 2;
      if (calm && !far) { const d = Math.hypot(dx, dy), step = Math.min(d, STROLL * TILE * dtMs / 1000); if (d > 0.01) { s.x += dx / d * step; s.y += dy / d * step; } }
      else { s.x = far ? tx : s.x + dx * k; s.y = far ? ty : s.y + dy * k; }
      const moving = Math.abs(dx) + Math.abs(dy) > 0.5;
      s.setFrame(b.kind * A_FRAMES + (b.flags && !moving ? 3 : moving ? 1 + walk2 : 0));
      if (dx < -0.3) s.setFlipX(true); else if (dx > 0.3) s.setFlipX(false);
      s.setDepth(10 + s.y * 0.001);
    }
    // follow
    if (fid >= 0) { const ps = this.sprites.get(fid); if (ps) cam.centerOn(ps.s.x, ps.s.y); }

    // day/night: tick % 4 → 0 morning, 1 afternoon, 2 evening, 3 night
    const f = this.latest;
    if (f) {
      // Night only shows when a day lasts long enough on screen to read as dusk and dawn
      // (watch mode, slow speeds). At fast speeds it would strobe, so it fades out entirely.
      const tps = f.speed > 0 ? Math.max(0.01, Math.min(this.tps || 1e9, f.wantTps ?? this.tps)) : 0;
      const dayLenSec = tps > 0 ? 4 / tps : Infinity;
      // paused: keep the look the player had while time was running (no sudden night on pause)
      const amp = !this.bridge.overlays.night ? 0 : tps === 0 ? this.lastNightAmp : dayLenSec >= 8 ? 0.45 : dayLenSec <= 2.5 ? 0 : 0.45 * (dayLenSec - 2.5) / 5.5;
      if (tps > 0) this.lastNightAmp = amp;
      const sub = tps > 0 ? Math.min(0.999, (performance.now() - this.lastTickAt) / 1000 * tps) : 0;
      const tod = ((this.tickF % 4) + sub) / 4; // 0..1 across the day
      const darkness = Math.max(0, -Math.cos((tod - 0.08) * Math.PI * 2)); // darkest around tod≈0.58-0.83
      const target = Math.min(0.5, darkness * amp);
      // ease toward the target so late or bunched frames never make the screen jump
      this.nightShown += (target - this.nightShown) * Math.min(1, dtMs / 350);
      const nightA = this.nightShown < 0.004 ? 0 : this.nightShown;
      this.night.setFillStyle(0x0a1440, nightA);
      this.drawLights(nightA);
      const dry = f.weather.rain < 0.6 && this.season !== 3;
      this.tint.setFillStyle(0xffb050, dry ? 0.08 : 0);
      this.updateWeather(time, f);
    }
  }

  /** Calm walking: once someone has arrived and rested a moment, send them to wherever the simulation has them now. */
  nextStop(ps: PSprite, now: number) {
    const s = ps.s, there = Math.abs(ps.tx * TILE - s.x) + Math.abs(ps.ty * TILE - s.y) < 0.6;
    if (!there) { ps.restUntil = now + 500 + (ps.id % 9) * 220; return; }
    if (now < (ps.restUntil ?? 0)) return;
    const [x, y, flags] = ps.next!; ps.next = undefined;
    ps.tx = x; ps.ty = y; ps.flags = flags; ps.restUntil = now + 500 + (ps.id % 9) * 220;
    // too far, or water in the way: fade in at the new place instead of trekking across the map
    const X = x * TILE, Y = y * TILE;
    if (Math.hypot(X - s.x, Y - s.y) > TILE * 10 || (!((flags >> 11) & 1) && this.crossesWater(s.x, s.y, X, Y))) { s.x = X; s.y = Y; ps.born = now; }
  }
  /** Calm walking: stand people a little apart (wider when resting or idle) so a crowd reads as people, not a pile. */
  elbowRoom(id: number, x: number, y: number, flags: number): [number, number] {
    if ((flags >> 11) & 1) return [x, y]; // at sea
    const act = flags & 31, loose = act === Act.Idle || act === Act.Rest || act === Act.Sleep || act === Act.Socialize || act === Act.Wander;
    const a = id * 2.39996, r = loose ? 0.5 + 2.2 * Math.sqrt((id % 23) / 23) : 0.35;
    const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r * 0.8;
    const i = Math.floor(ny) * this.W + Math.floor(nx);
    return nx < 0 || ny < 0 || nx >= this.W || ny >= this.H || WATER.has(this.terrain[i]) ? [x, y] : [nx, ny];
  }
  crossesWater(x0: number, y0: number, x1: number, y1: number) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (TILE / 2));
    for (let k = 1; k < steps; k++) if (WATER.has(this.terrain[Math.floor((y0 + (y1 - y0) * k / steps) / TILE) * this.W + Math.floor((x0 + (x1 - x0) * k / steps) / TILE)])) return true;
    return false;
  }
  /** The person drawn at a spot on the map (tile units), or -1. */
  personAt(x: number, y: number, r: number) {
    let best = -1, bd = r * r;
    for (const ps of this.sprites.values()) { if (!ps.s.visible) continue; const d = (ps.s.x / TILE - x) ** 2 + (ps.s.y / TILE - 0.35 - y) ** 2; if (d < bd) { bd = d; best = ps.id; } }
    return best;
  }

  drawLights(nightA: number) {
    const g = this.glow; g.clear();
    if (nightA < 0.03) return;
    for (const [i, s] of this.fires) {
      void i;
      const flick = 0.9 + Math.sin(performance.now() / 90 + s.x) * 0.1;
      g.fillStyle(0xffa040, 0.10 * nightA * 2 * flick); g.fillCircle(s.x, s.y, TILE * 2.6);
      g.fillStyle(0xffc060, 0.16 * nightA * 2 * flick); g.fillCircle(s.x, s.y, TILE * 1.3);
    }
    if (this.ov) {
      const r = this.visibleRect();
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        const c = this.ov[y * this.W + x];
        const o = this.owner ? this.owner[y * this.W + x] : -1, electric = o >= 0 && !!this.civTechs[o]?.includes('electricity');
        if (c === 31 || c === 33 || c === 34 || c === 37 || (c >= 80 && c <= 89)) { g.fillStyle(electric ? 0xfff4d0 : 0xffd080, (electric ? 0.16 : 0.10) * nightA * 2); g.fillCircle((x + 0.5) * TILE, (y + 0.7) * TILE, TILE * (electric ? 1.1 : 0.9)); }
        else if (electric && c >= 140 && c < 196 && ((x * 7 + y * 13) % 4 === 0)) { g.fillStyle(0xfff0b0, 0.14 * nightA * 2); g.fillCircle((x + 0.5) * TILE, (y + 0.5) * TILE, TILE * 0.7); } // street lights
        else if (c === 50) { g.fillStyle(0xff7030, 0.18 * nightA * 2); g.fillCircle((x + 0.5) * TILE, (y + 0.5) * TILE, TILE * 1.6); }
      }
    }
  }

  updateWeather(time: number, f: any) {
    const cam = this.cameras.main;
    const c = cam.getWorldPoint(cam.width / 2, cam.height / 2);
    const ci = Math.max(0, Math.min(this.W * this.H - 1, Math.floor(c.y / TILE) * this.W + Math.floor(c.x / TILE)));
    const temp = this.worldMsg.temperature[ci] + seasonalOffset(f.dayOfYear) + (f.weather.temp || 0);
    const wet = f.weather.rain > 1.1;
    const mode = temp < 0 && (this.season === 3 || temp < -3) ? 'snow' : wet && (Math.floor(f.day / 3) % 3 !== 0) ? 'rain' : 'none';
    const n = mode === 'none' ? 0 : mode === 'snow' ? 70 : Math.round(30 + (f.weather.rain - 1.1) * 120);
    this.weatherDrops.forEach((d, idx) => {
      if (idx >= n) { d.setVisible(false); return; }
      d.setVisible(true);
      const speed = mode === 'snow' ? 0.03 : 0.5;
      const seed = idx * 9301;
      const yy = ((time * speed + seed * 7) % (cam.height + 20)) - 10;
      const xx = ((seed * 13 + (mode === 'snow' ? Math.sin(time / 600 + idx) * 12 : -time * 0.08)) % cam.width + cam.width) % cam.width;
      d.setPosition(xx, yy);
      if (mode === 'snow') { d.setSize(2, 2); d.setFillStyle(0xffffff, 0.85); } else { d.setSize(1, 4); d.setFillStyle(0xbfd8ff, 0.6); }
    });
  }

  setupInput() {
    const cam = this.cameras.main;
    this.input.addPointer(1);
    this.input.on('wheel', (_p: any, _o: any, _dx: number, dy: number) => {
      this.targetZoom = Phaser.Math.Clamp(this.targetZoom * (dy > 0 ? 0.85 : 1.18), 0.35, 8);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown) { this.drag.pinch = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y); this.drag.pinchZoom = this.targetZoom; this.drag.moved = true; return; }
      this.drag = { ...this.drag, down: true, moved: false, x: p.x, y: p.y, sx: p.x, sy: p.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.target) this.drawTarget(p.x, p.y);
      const p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown && this.drag.pinch > 0) {
        const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        this.targetZoom = Phaser.Math.Clamp(this.drag.pinchZoom * d / this.drag.pinch, 0.35, 8); cam.setZoom(this.targetZoom);
        return;
      }
      if (!this.drag.down || !p.isDown) return;
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
      if (Math.abs(p.x - this.drag.sx) + Math.abs(p.y - this.drag.sy) > 6) this.drag.moved = true;
      if (this.drag.moved) { cam.scrollX -= dx / cam.zoom; cam.scrollY -= dy / cam.zoom; (this.bridge as any).stopFollow?.(); }
      this.drag.x = p.x; this.drag.y = p.y;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.drag.pinch = 0;
      if (this.drag.down && !this.drag.moved) {
        const wp = cam.getWorldPoint(p.x, p.y);
        this.bridge.onPick(wp.x / TILE, wp.y / TILE, p.x, p.y);
      }
      this.drag.down = false;
    });
  }

  target: { radius: number; color: number } | null = null;
  targetGfx: Phaser.GameObjects.Graphics | null = null;
  setTargeting(t: { radius: number; color: number } | null) {
    this.target = t;
    if (!this.targetGfx) this.targetGfx = this.add.graphics().setDepth(1100);
    this.targetGfx.clear();
  }
  drawTarget(px: number, py: number) {
    if (!this.target || !this.targetGfx) return;
    const cam = this.cameras.main, wp = cam.getWorldPoint(px, py);
    const tx = Math.floor(wp.x / TILE), ty = Math.floor(wp.y / TILE), r = this.target.radius;
    const g = this.targetGfx; g.clear();
    g.fillStyle(this.target.color, 0.28); g.lineStyle(2, this.target.color, 0.95);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 0.5) g.fillRect((tx + dx) * TILE, (ty + dy) * TILE, TILE, TILE);
    g.strokeCircle((tx + 0.5) * TILE, (ty + 0.5) * TILE, (r + 0.5) * TILE);
  }
  zoomBy(f: number) { this.targetZoom = Phaser.Math.Clamp(this.targetZoom * f, 0.35, 8); }
}

const STROLL = 2.2; // tiles per second when strolling in checkpoint mode
/** Sleepers are shown resting on their feet: a checkpoint is a snapshot, and a village of sleepers looks deserted. */
function calmFlags(f: number) { return (f & 31) === Act.Sleep ? (f & ~31) | Act.Rest : f; }
function seasonalOffset(d: number) { return -Math.cos(((d - 315) / 360) * 2 * Math.PI) * 11; }
function ramp(t: number): [number, number, number] { // brown → green
  return [Math.round(150 - 120 * t), Math.round(90 + 130 * t), Math.round(40 + 20 * t)];
}
function heat(t: number): [number, number, number] { // blue → red
  return [Math.round(40 + 215 * t), Math.round(90 + 80 * Math.sin(t * Math.PI)), Math.round(230 - 200 * t)];
}

export function createGame(parent: HTMLElement, bridge: Bridge, world: any): Promise<WorldScene> {
  return new Promise(resolve => {
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent, backgroundColor: '#1d3f6e', pixelArt: true, antialias: false,
      scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth, height: parent.clientHeight },
      input: { activePointers: 3 }, banner: false, fps: { target: 60 },
    });
    game.scene.add('world', WorldScene, true, { bridge, world, onReady: resolve });
    (window as any).__game = game;
  });
}

const ICON_OF: Record<number, string> = {
  [Act.Eat]: 'food', [Act.Drink]: 'water', [Act.Sleep]: 'zzz', [Act.Forage]: 'berries', [Act.Chop]: 'axe', [Act.Build]: 'hammer', [Act.Farm]: 'wheat',
  [Act.Socialize]: 'chat', [Act.SeekPartner]: 'heart', [Act.Family]: 'heart', [Act.CareChild]: 'heart', [Act.Pray]: 'pray', [Act.Explore]: 'compass',
  [Act.Fight]: 'swords', [Act.Raid]: 'swords', [Act.Flee]: 'alert', [Act.Hunt]: 'bow', [Act.Quarry]: 'pick', [Act.Deposit]: 'box', [Act.Play]: 'play',
  [Act.Study]: 'book', [Act.Craft]: 'gear', [Act.Heal]: 'heal', [Act.Trade]: 'coin', [Act.Patrol]: 'shield', [Act.Train]: 'swords',
};
function iconFor(act: number, sick: number): number {
  if (sick && act !== Act.Sleep) return ICONS.indexOf('sick');
  const k = ICON_OF[act]; return k ? ICONS.indexOf(k) : -1;
}
