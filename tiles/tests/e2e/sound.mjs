// Sound check: measures the game's real audio output, including after a quick "Try again" and after
// the phone's audio system gets stuck.   node tests/e2e/sound.mjs
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const server = await serve(8797);
const browser = await chromium.launch();
let failed = false;
const check = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) failed = true; };
const level = page => page.evaluate(async () => {
  const e = window.__tt.engine, a = e.ctx.createAnalyser(); a.fftSize = 2048; e.music.connect(a);
  const d = new Float32Array(2048); let max = 0;
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); a.getFloatTimeDomainData(d); for (const v of d) max = Math.max(max, Math.abs(v)); }
  return max;
});
async function open(session) {
  const page = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  page.on('pageerror', e => check(false, 'page error: ' + e.message));
  await page.addInitScript(s => {
    Object.defineProperty(navigator, 'audioSession', { value: s ? { type: 'auto' } : undefined, configurable: true });
    const P = HTMLMediaElement.prototype, play = P.play; window.__loops = 0;
    P.play = function () { if (this.loop) window.__loops++; return play.call(this); };
  }, session);
  await page.goto('http://localhost:8797/tiles/?nosw=1');
  await page.locator('[data-a="play"]').tap();
  await page.locator('.player-tile').first().tap();
  return page;
}
async function startSong(page) {
  await page.locator('.song-card').first().tap();
  await page.locator('.btn.diff.easy').tap();
  await page.waitForSelector('canvas.playfield');
  await page.waitForFunction(() => window.__tt.engine.time() > 1);
}
try {
  let page = await open(true);
  check(await page.evaluate(() => navigator.audioSession.type) === 'playback', 'asks iPhone to play even on silent');
  await startSong(page);
  check(await level(page) > 0.05, 'a song makes sound');
  await page.evaluate(() => window.__tt.game.fail());
  await page.locator('[data-g="restart"]').tap();
  await page.waitForFunction(() => window.__tt.engine.time() > 1);
  check(await level(page) > 0.05, 'a quick "Try again" still has sound');
  await page.evaluate(() => window.__tt.game.pause());
  await page.locator('[data-g="quit"]').tap();
  // stuck audio system: not running, and resume() never finishes
  await page.evaluate(async () => { const c = window.__tt.engine.ctx; window.__old = c; await c.suspend(); c.resume = () => new Promise(() => {}); });
  await startSong(page);
  check(await page.evaluate(() => window.__old !== window.__tt.engine.ctx), 'stuck audio is replaced');
  check(await level(page) > 0.05, 'and the next song has sound');
  page = await open(false);
  check(await page.evaluate(() => window.__loops) > 0, 'older iPhones get the silent-loop workaround');
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
