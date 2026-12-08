// Generations mode UI: the between-generations planning screen (trait management) and the planning bar.
import { h, clear, img, modal } from './dom';
import { flagURL } from './art';
import { BUCKETS } from '../shared/genetics/buckets';
import { giftBar, meter, GOD_TAG } from './simple';
import { GEN_CFG, type GenReport } from '../shared/sim/generations';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const B = Object.fromEntries(BUCKETS.map(b => [b.key, b]));

export type PlanResult = 'start' | 'fast' | 'powers' | 'close';

/**
 * The round's planning screen. While planning, the player spends gift points (more variety in a gift,
 * or strengthen one gift by taking from another), then starts the generation or goes to spend mana.
 * Outside planning it is a read-only look at the gifts.
 */
export function openGenPanel(reports: GenReport[], opts: {
  mana: number; unlimited: boolean;
  nudge: (civ: number, action: 'widen' | 'trade', bucket: string, from?: string) => Promise<{ ok: boolean; message: string; reports: GenReport[] }>;
}): Promise<PlanResult> {
  return new Promise(done => {
    const firstMine = reports.findIndex(r => r.alive && r.god === 'player');
    let civIdx = Math.max(0, firstMine >= 0 ? firstMine : reports.findIndex(r => r.alive));
    let sel: string | null = null, trading = false, msg = '';
    const box = h('div', { class: 'modal panel col god-box' });
    let close = () => {}, result: PlanResult = 'close';
    const finish = (r: PlanResult) => { result = r; close(); };

    const draw = () => {
      clear(box);
      const r = reports[civIdx];
      const mine = r.god === 'player', canAct = r.planning && mine && r.alive && r.nudges > 0;
      const title = !r.planning ? `Generation ${r.round} · year ${r.year + 1}` : r.first ? 'Generation 1 · your founders' : `Generation ${r.round - 1} is over`;
      box.appendChild(h('div', { class: 'row' }, h('h2', { class: 'grow' }, title),
        ...(reports.length > 1 ? reports.map((x, i) => h('button', { class: 'btn small ' + (i === civIdx ? 'alt' : 'dark'), onclick: () => { civIdx = i; sel = null; trading = false; msg = ''; draw(); } }, img(flagURL(x.flag, x.color, 18, 12)), x.god === 'player' ? '' : GOD_TAG[x.god])) : [])));
      if (!mine) box.appendChild(h('div', { class: 'god-other' }, r.god === 'rival' ? '🤖 A rival god guides these people.' : '🌿 No god watches over these people. Only evolution shapes them.'));
      if (!r.alive) {
        box.appendChild(h('p', { class: 'bad' }, `${r.name} has died out.`));
        box.appendChild(foot(r));
        return;
      }
      // what happened last generation
      if (!r.first) {
        const d = r.pop - r.popBefore;
        box.appendChild(h('div', { class: 'god-sum' },
          h('div', {}, h('b', { style: { color: hex(r.color) } }, r.name), ` · ${r.popBefore} → `, h('b', {}, String(r.pop)), ' people ',
            h('span', { class: d >= 0 ? 'good' : 'bad' }, `(${d >= 0 ? '+' : ''}${d})`), h('span', { class: 'mute' }, ` over ${r.years} years`)),
          h('div', { class: 'mute' }, `${r.births} born · ${r.deaths} died${r.causes.length ? ' — ' + r.causes.slice(0, 4).map(([k, n]) => `${k} ${n}`).join(', ') : ''}`),
          h('div', { class: 'row', style: { gap: '10px' } }, meter('Fed', r.fed), meter('Health', r.health), meter('Happy', r.happiness))));
      } else box.appendChild(h('div', { class: 'god-sum' }, h('div', {}, h('b', { style: { color: hex(r.color) } }, r.name), ` · ${r.pop} founders`)));
      if (r.favoured.length && !r.first) box.appendChild(h('div', { class: 'favoured' }, '🌿 Nature favoured ', r.favoured.map(f => `${f.emoji} ${f.name}`).join(', '), '. Their children are born with more of it, and the fittest have the most children.'));
      if (r.planning && r.omens.length && mine) box.appendChild(h('div', { class: 'god-omens' }, h('b', {}, '🔮 The people pray…'),
        ...r.omens.map(o => h('div', { class: 'omen', onclick: () => { if (canAct) { sel = o.bucket; trading = false; draw(); } } }, o.text))));

      // trait management
      if (r.planning && mine) box.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } },
        h('b', {}, 'Gift points'), h('span', { class: 'gen-dots' }, ...[...Array(GEN_CFG.nudges).keys()].map(i => h('i', { class: i < r.nudges ? 'on' : '' }))),
        h('span', { class: 'mute', style: { fontSize: '12px' } }, r.nudges ? 'Tap a gift to spend one.' : 'All spent for this generation.')));
      const list = h('div', { class: 'col', style: { gap: '4px' } });
      for (const b of r.buckets) {
        const open = sel === b.key, ch = b.change;
        const changeEl = r.first || Math.abs(ch) < 0.15 ? h('span', { class: 'mute gch' }, '—') : h('span', { class: 'gch ' + (ch > 0 ? 'good' : 'bad') }, (ch > 0 ? '▲' : '▼') + Math.abs(ch).toFixed(1));
        const row = h('div', { class: 'gift' + (open ? ' sel' : '') },
          h('div', { class: 'row', style: { gap: '6px' }, onclick: () => { sel = open ? null : b.key; trading = false; msg = ''; draw(); } },
            h('span', { class: 'gemoji' }, b.emoji), h('b', { class: 'gname' }, b.name), giftBar(b), h('span', { class: 'gval' }, b.mean.toFixed(0)), changeEl));
        if (open) {
          row.appendChild(h('div', { class: 'gift-why' }, h('span', { class: 'good' }, '+ ', b.blurb), ' ', h('span', { class: 'bad' }, '− ', b.cost)));
          row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Average ${b.mean} · people range ${b.min}–${b.max} · founders started at ${b.start}`));
          if (canAct && !trading) {
            row.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } },
              h('button', { class: 'btn small', onclick: () => act(r, 'widen', b.key) }, '↔ More variety'),
              h('button', { class: 'btn small', onclick: () => { trading = true; draw(); } }, `▲ More ${b.name}…`)));
            row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, 'More variety spreads people out so nature has more to choose from. Or strengthen this gift by taking the same amount from another one.'));
          } else if (canAct && trading) {
            row.appendChild(h('div', { class: 'mute', style: { fontSize: '13px' } }, `Take ${b.name} from which gift?`));
            row.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } },
              ...r.buckets.filter(o => o.key !== b.key).map(o => h('button', { class: 'btn small dark', onclick: () => act(r, 'trade', b.key, o.key) }, `${o.emoji} ${o.name} ${o.mean.toFixed(0)}`)),
              h('button', { class: 'btn small dark', onclick: () => { trading = false; draw(); } }, 'Back')));
          }
        }
        list.appendChild(row);
      }
      box.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, r.first ? 'The bars show your founders. Gold is the average.' : 'Arrows show how each gift changed during the last generation — that\'s evolution at work.'));
      box.appendChild(list);
      if (msg) box.appendChild(h('div', { class: 'god-did' }, '✨ ', msg));
      if (r.madeThisRound.length) box.appendChild(h('div', { class: 'god-last' }, mine ? 'This round: ' : 'The rival god this round: ',
        r.madeThisRound.map(m => m.action === 'trade' ? `${B[m.bucket].emoji} more ${B[m.bucket].name} (from ${B[m.from!].name})` : `${B[m.bucket].emoji} ${B[m.bucket].name} stirred up`).join(' · ')));
      box.appendChild(foot(r));
    };

    const foot = (r: GenReport) => {
      const f = h('div', { class: 'col', style: { gap: '8px' } });
      if (!r.planning) { f.appendChild(h('button', { class: 'btn', onclick: () => finish('close') }, 'Close')); return f; }
      const manaTxt = opts.unlimited ? '∞' : String(Math.floor(opts.mana));
      f.appendChild(h('div', { class: 'row wrap', style: { gap: '8px' } },
        h('button', { class: 'btn dark', onclick: () => finish('powers') }, `⚡ Spend mana (${manaTxt})`),
        r.manaGained && !r.first ? h('span', { class: 'mute', style: { fontSize: '12px', alignSelf: 'center' } }, `+${r.manaGained} from your people's faith`) : null));
      f.appendChild(h('div', { class: 'row wrap', style: { gap: '8px' } },
        h('button', { class: 'btn', onclick: () => finish('start') }, `▶ Watch generation ${r.round}`),
        h('button', { class: 'btn alt', onclick: () => finish('fast') }, `⏩ Skip to the end`)));
      f.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Once it starts, ${r.years} years play out with no gifts or powers. You can fast-forward any time.`));
      return f;
    };

    const act = async (r: GenReport, action: 'widen' | 'trade', bucket: string, from?: string) => {
      const res = await opts.nudge(r.civ, action, bucket, from);
      if (res.reports.length) reports = res.reports;
      msg = res.message; trading = false; sel = res.ok ? null : sel;
      draw();
    };

    draw();
    close = modal(box, () => done(result));
  });
}
