// Simple mode UI: a 7-slider founder designer and the end-of-year "god's choice" card.
import { h, clear, img, modal } from './dom';
import { CIV_COLORS, flagURL } from './art';
import { BUCKETS, BLESS, simpleSpec, levelsFromSpec, BlessAction } from '../shared/genetics/buckets';
import { prefs } from './store';
import type { CivSetup } from '../shared/sim/types';
import type { YearReport } from '../shared/sim/simple';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
// bars show scores from LO to HI (50 = an average founder)
const LO = 15, HI = 85;
export const pct = (v: number) => Math.max(0, Math.min(100, (v - LO) / (HI - LO) * 100));

const SIMPLE_PRESETS: Record<string, { label: string; set: Record<string, number> }> = {
  balanced: { label: 'Balanced', set: {} },
  survivors: { label: 'Survivors', set: { hardy: 65, health: 60, family: 45 } },
  builders: { label: 'Builders', set: { work: 65, brawn: 60, heart: 45 } },
  thinkers: { label: 'Thinkers', set: { mind: 68, brawn: 42 } },
  big: { label: 'Big families', set: { family: 68, heart: 58, hardy: 44 } },
  warriors: { label: 'Warriors', set: { brawn: 70, heart: 35, health: 55 } },
};

export function openSimpleDesigner(root: HTMLElement, start: CivSetup, usedColors: number[]): Promise<CivSetup | null> {
  return new Promise(resolve => {
    const s: CivSetup = JSON.parse(JSON.stringify(start));
    const levels = levelsFromSpec(s.spec);
    let spread = Math.round(Math.max(5, (s.spec[0].max - s.spec[0].min) / 2));
    const sliders: Record<string, { input: HTMLInputElement; val: HTMLElement }> = {};
    const word = (v: number) => v >= 70 ? 'very high' : v >= 58 ? 'high' : v > 42 ? 'average' : v > 30 ? 'low' : 'very low';
    const set = (k: string, v: number) => { levels[k] = v; sliders[k].input.value = String(v); sliders[k].val.textContent = `${v} · ${word(v)}`; };

    const name = h('input', { type: 'text', value: s.name, maxLength: 24, oninput: () => { s.name = name.value || 'Nameless'; } });
    const fLabel = h('b', {}, String(s.founders));
    const founders = h('input', { type: 'range', min: 6, max: 60, value: String(s.founders), oninput: () => { s.founders = +founders.value; fLabel.textContent = founders.value; } });
    const swatches = h('div', { class: 'swatches' });
    const drawPick = () => { clear(swatches); for (const c of CIV_COLORS) swatches.appendChild(h('div', { class: 'swatch' + (c === s.color ? ' sel' : ''), style: { background: hex(c), opacity: usedColors.includes(c) && c !== s.color ? 0.35 : 1 }, onclick: () => { s.color = c; drawPick(); } })); };
    drawPick();
    const spLabel = h('b', {});
    const spWord = () => spLabel.textContent = spread <= 8 ? 'alike' : spread <= 16 ? 'normal' : 'very different';
    const spreadIn = h('input', { type: 'range', min: 4, max: 28, value: String(spread), oninput: () => { spread = +spreadIn.value; spWord(); } });
    spWord();

    const rows = BUCKETS.map(b => {
      const input = h('input', { type: 'range', min: 20, max: 80, value: String(levels[b.key] ?? 50) });
      const val = h('span', { class: 'mute' });
      sliders[b.key] = { input, val };
      input.oninput = () => set(b.key, +input.value);
      return h('div', { class: 'gift-design' },
        h('div', { class: 'row' }, h('span', { class: 'gemoji' }, b.emoji), h('b', { class: 'grow' }, b.name), val),
        input,
        h('div', { class: 'gift-why' }, h('span', { class: 'good' }, '+ ', b.blurb), ' ', h('span', { class: 'bad' }, '− ', b.cost)));
    });
    BUCKETS.forEach(b => set(b.key, Math.max(20, Math.min(80, levels[b.key] ?? 50))));

    const presetRow = h('div', { class: 'row wrap', style: { gap: '6px' } }, ...Object.values(SIMPLE_PRESETS).map(p =>
      h('button', { class: 'btn small dark', onclick: () => BUCKETS.forEach(b => set(b.key, p.set[b.key] ?? 50)) }, p.label)));

    const screen = h('div', { class: 'screen', style: { background: 'var(--ink)', zIndex: '20' } },
      h('div', { class: 'designer' },
        h('header', { class: 'panel' }, h('h2', { class: 'grow' }, 'Design ' + s.name),
          h('button', { class: 'btn dark small', onclick: () => { screen.remove(); resolve(null); } }, 'Cancel'),
          h('button', { class: 'btn', onclick: () => { s.spec = simpleSpec(levels, spread); screen.remove(); resolve(s); } }, 'Done')),
        h('div', { class: 'panel card col' },
          h('div', { class: 'row' }, h('div', { class: 'col grow' }, h('label', { class: 'mute' }, 'Name'), name),
            h('div', { class: 'col', style: { minWidth: '180px' } }, h('label', { class: 'mute' }, 'Founders: ', fLabel), founders)),
          h('div', { class: 'col' }, h('label', { class: 'mute' }, 'Colour'), swatches)),
        h('div', { class: 'panel card col' },
          h('b', {}, 'Seven gifts'),
          h('p', { class: 'mute', style: { margin: 0 } }, 'Every gift has a price. Raise one and something else gets harder. At the end of each year you can nudge one gift a little — and watch what happens.'),
          presetRow, ...rows,
          h('div', { class: 'gift-design' }, h('div', { class: 'row' }, h('span', { class: 'gemoji' }, '🎲'), h('b', { class: 'grow' }, 'How different are the founders?'), spLabel), spreadIn,
            h('div', { class: 'gift-why mute' }, 'More difference gives evolution more to choose from, but some founders will be weak.')))));
    root.appendChild(screen);
  });
}

/** A bar: founder level marker, min–max range, ±1 SD band and the average. */
export function giftBar(b: YearReport['buckets'][number], preview?: number) {
  return h('div', { class: 'gbar' },
    h('i', { class: 'grange', style: { left: pct(b.min) + '%', width: Math.max(1, pct(b.max) - pct(b.min)) + '%' } }),
    h('i', { class: 'gsd', style: { left: pct(b.mean - b.sd) + '%', width: Math.max(1, pct(b.mean + b.sd) - pct(b.mean - b.sd)) + '%' } }),
    h('i', { class: 'gstart', title: 'Founders', style: { left: pct(b.start) + '%' } }),
    h('i', { class: 'gmean', style: { left: pct(b.mean) + '%' } }),
    preview != null ? h('i', { class: 'gprev', style: { left: pct(preview) + '%' } }) : null);
}

export const GOD_TAG: Record<string, string> = { rival: ' 🤖', none: ' 🌿' };
export const GOD_NAMES: Record<string, string> = { player: '🙋 You', rival: '🤖 Rival god', none: '🌿 No god' };
export { TEMPERS, TEMPER_KEYS } from '../shared/sim/simple';
const ACTION_LABEL: Record<BlessAction, string> = { raise: '▲ Strengthen', lower: '▼ Weaken', widen: '↔ More variety' };
const ACTION_PAST: Record<string, string> = { raise: 'strengthened', lower: 'weakened', widen: 'stirred up' };

/**
 * The god's yearly choice. `bless` sends one nudge to the simulation and resolves with fresh reports.
 * Resolves when the player continues.
 */
export function openGodChoice(reports: YearReport[], opts: { yearEnd: boolean; bless: (civ: number, bucket: string, action: BlessAction) => Promise<YearReport[]>; setEvery?: (n: number) => void }): Promise<void> {
  return new Promise(done => {
    const firstMine = reports.findIndex(r => r.alive && r.god === 'player');
    let civIdx = Math.max(0, firstMine >= 0 ? firstMine : reports.findIndex(r => r.alive));
    let sel: string | null = null;
    let justDid: { civ: number; bucket: string; action: BlessAction; before: number; after: number; sdBefore: number; sdAfter: number } | null = null;
    const box = h('div', { class: 'modal panel col god-box' });
    let close = () => {};
    const finish = () => { close(); done(); };

    const draw = () => {
      clear(box);
      const r = reports[civIdx];
      const d = r.pop - r.popBefore;
      const mine = r.god === 'player', canAct = mine && !r.usedThisYear;
      box.appendChild(h('div', { class: 'row' },
        h('h2', { class: 'grow' }, opts.yearEnd ? `End of year ${r.year + 1}` : `Year ${r.year + 2} · the gifts`),
        ...(reports.length > 1 ? reports.map((x, i) => h('button', { class: 'btn small ' + (i === civIdx ? 'alt' : 'dark'), onclick: () => { civIdx = i; sel = null; justDid = null; draw(); } }, img(flagURL(x.flag, x.color, 18, 12)), x.god === 'player' ? '' : GOD_TAG[x.god])) : [])));
      if (!mine) box.appendChild(h('div', { class: 'god-other' }, r.god === 'rival' ? '🤖 A rival god guides these people. Watch what it chooses — and whether it beats you.' : '🌿 No god watches over these people. Only evolution shapes them.'));
      if (!r.alive) {
        box.appendChild(h('p', { class: 'bad' }, `${r.name} has died out.`));
        box.appendChild(h('button', { class: 'btn', onclick: finish }, 'Continue'));
        return;
      }
      // what happened
      box.appendChild(h('div', { class: 'god-sum' },
        h('div', {}, h('b', { style: { color: hex(r.color) } }, r.name), ` · ${r.popBefore} → `, h('b', {}, String(r.pop)), ' people ',
          h('span', { class: d >= 0 ? 'good' : 'bad' }, `(${d >= 0 ? '+' : ''}${d})`)),
        h('div', { class: 'mute' }, `${r.births} born · ${r.deaths} died${r.causes.length ? ' — ' + r.causes.slice(0, 3).map(([k, n]) => `${k} ${n}`).join(', ') : ''}`),
        h('div', { class: 'row', style: { gap: '10px' } },
          meter('Fed', r.fed), meter('Health', r.health), meter('Happy', r.happiness))));
      if (r.last) {
        const lp = r.pop - (r.last.popThen || r.pop);
        box.appendChild(h('div', { class: 'god-last' }, `${mine ? 'Your' : 'The rival god\'s'} last gift (year ${r.last.year + 1}): ${r.last.bucket} ${ACTION_PAST[r.last.action] ?? r.last.action}. `,
          r.last.popThen ? h('span', { class: lp >= 0 ? 'good' : 'bad' }, `Population since then ${lp >= 0 ? '+' : ''}${lp}.`) : null));
      }
      if (r.omens.length) box.appendChild(h('div', { class: 'god-omens' }, h('b', {}, '🔮 The people pray…'),
        ...r.omens.map(o => h('div', { class: 'omen', onclick: () => { if (canAct) { sel = o.bucket; draw(); } } }, o.text))));

      // the seven gifts
      const list = h('div', { class: 'col', style: { gap: '4px' } });
      for (const b of r.buckets) {
        const open = sel === b.key;
        const ch = b.change;
        const changeEl = Math.abs(ch) < 0.15 ? h('span', { class: 'mute gch' }, '—') : h('span', { class: 'gch ' + (ch > 0 ? 'good' : 'bad') }, (ch > 0 ? '▲' : '▼') + Math.abs(ch).toFixed(1));
        const row = h('div', { class: 'gift' + (open ? ' sel' : '') + (justDid?.civ === r.civ && justDid.bucket === b.key ? ' did' : '') },
          h('div', { class: 'row', style: { gap: '6px' }, onclick: () => { if (justDid && justDid.civ === r.civ) return; sel = open ? null : b.key; draw(); } },
            h('span', { class: 'gemoji' }, b.emoji), h('b', { class: 'gname' }, b.name), giftBar(b), h('span', { class: 'gval' }, b.mean.toFixed(0)), changeEl));
        if (open) {
          row.appendChild(h('div', { class: 'gift-why' }, h('span', { class: 'good' }, '+ ', b.blurb), ' ', h('span', { class: 'bad' }, '− ', b.cost)));
          row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Average ${b.mean} · people range ${b.min}–${b.max} · founders started at ${b.start}`));
          if (canAct) {
            row.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } }, ...(['widen'] as BlessAction[]).map(a =>
              h('button', { class: 'btn small', onclick: async (e: Event) => {
                (e.currentTarget as HTMLButtonElement).disabled = true;
                const before = b.mean, sdBefore = b.sd;
                reports = await opts.bless(r.civ, b.key, a);
                const nb = reports[civIdx].buckets.find(x => x.key === b.key)!;
                justDid = { civ: r.civ, bucket: b.key, action: a, before, after: nb.mean, sdBefore, sdAfter: nb.sd };
                draw();
              } }, ACTION_LABEL[a]))));
            row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Gods can't make a people stronger or weaker, only more varied: everyone alive moves further from the average in ${b.name}, and their children inherit it. Then nature keeps what works.`));
          }
        }
        list.appendChild(row);
      }
      box.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, opts.yearEnd && canAct ? 'Arrows show how each gift changed since your last choice — that\'s evolution at work. Tap a gift to change it.' : 'Tap a gift to see more.'));
      box.appendChild(list);

      if (justDid && justDid.civ === r.civ) {
        const b = BUCKETS.find(x => x.key === justDid!.bucket)!;
        box.appendChild(h('div', { class: 'god-did' }, '✨ ', h('b', {}, `${b.name} ${ACTION_PAST[justDid.action]}. `),
          justDid.action === 'widen' ? `Spread ${justDid.sdBefore} → ${justDid.sdAfter}. Nature now has more to choose from.` : `Average ${justDid.before} → ${justDid.after}.`,
          ' Watch next year to see how they do.'));
      } else if (mine && r.usedThisYear) box.appendChild(h('div', { class: 'god-did' }, 'You have already used this year\'s gift.'));

      const every = prefs.get('blessEvery', 1);
      const foot = h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } },
        h('button', { class: 'btn', onclick: finish }, !reports.some(x => x.god === 'player' && x.alive && !x.usedThisYear) || !opts.yearEnd ? 'Continue ▶' : 'Let nature decide ▶'));
      if (opts.setEvery) foot.appendChild(h('span', { class: 'row', style: { gap: '4px', marginLeft: 'auto' } }, h('span', { class: 'mute', style: { fontSize: '12px' } }, 'Ask every'),
        ...[1, 5, 10].map(n => h('button', { class: 'btn small ' + (n === every ? 'on' : 'dark'), onclick: () => { prefs.set('blessEvery', n); opts.setEvery!(n); draw(); } }, n === 1 ? '1 yr' : n + ' yrs'))));
      box.appendChild(foot);
    };
    draw();
    close = modal(box, () => done());
  });
}

export function meter(label: string, v: number) {
  const p = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return h('div', { class: 'gmeter' }, h('span', { class: 'mute' }, label), h('div', { class: 'bar' }, h('i', { style: { width: p + '%', background: p < 50 ? '#e0765b' : p < 70 ? '#e0c05b' : '#6cc46c' } })));
}
