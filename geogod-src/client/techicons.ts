// Technology icons: one 16x16 picture per technology, in techs.json order, 13 per row.
// Code draws simple placeholder badges; assets/techicons.png (manifest key "techicons") replaces them.
import techCfg from '../shared/config/techs.json';
import { loadReplacementArt } from './assets';

export const TECH_ICON = 16, TECH_COLS = 13;
const TECHS: { key: string; name: string; era: number }[] = (techCfg as any).techs;
const ERA_COL = ['#8a6a4a', '#a07a3a', '#c9a030', '#7a8a9a', '#8a5aa0', '#5a6a7a', '#3a7ac8', '#2ab0b0'];

export function makeTechIconSheet(): HTMLCanvasElement {
  const rows = Math.ceil(TECHS.length / TECH_COLS);
  const c = document.createElement('canvas'); c.width = TECH_COLS * TECH_ICON; c.height = rows * TECH_ICON;
  const g = c.getContext('2d')!;
  TECHS.forEach((t, i) => {
    const x = (i % TECH_COLS) * TECH_ICON, y = Math.floor(i / TECH_COLS) * TECH_ICON;
    g.fillStyle = '#14182b'; g.fillRect(x + 1, y + 1, 14, 14);
    g.fillStyle = ERA_COL[t.era] ?? '#888'; g.fillRect(x + 2, y + 2, 12, 12);
    g.fillStyle = '#ffffff'; g.font = 'bold 7px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = t.name.split(/\s+/); const ab = (words.length > 1 ? words[0][0] + words[1][0] : t.name.slice(0, 2)).toUpperCase();
    g.fillText(ab, x + 8, y + 8.5);
  });
  return c;
}

let urls: Promise<Map<string, string>> | null = null;
/** Data URLs (scaled up 3x, crisp) for every technology icon, keyed by tech key. */
export function techIconURLs(): Promise<Map<string, string>> {
  if (!urls) urls = (async () => {
    const repl = await loadReplacementArt();
    const sheet = makeTechIconSheet();
    if (repl.techicons) sheet.getContext('2d')!.drawImage(repl.techicons, 0, 0);
    const out = new Map<string, string>(), S = 3;
    TECHS.forEach((t, i) => {
      const c = document.createElement('canvas'); c.width = c.height = TECH_ICON * S;
      const g = c.getContext('2d')!; g.imageSmoothingEnabled = false;
      g.drawImage(sheet, (i % TECH_COLS) * TECH_ICON, Math.floor(i / TECH_COLS) * TECH_ICON, TECH_ICON, TECH_ICON, 0, 0, TECH_ICON * S, TECH_ICON * S);
      out.set(t.key, c.toDataURL());
    });
    return out;
  })();
  return urls;
}
