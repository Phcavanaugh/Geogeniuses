// Generations and checkpoint modes: the planning screen between stretches of time.
// Generations mode: trait management, then a generation plays out (watched or fast-forwarded).
// Checkpoint mode: the god also picks how many years until the next checkpoint (1, 5, 10 or 20)
// and may issue a sterilization decree; nothing is watched, the years are simulated straight through.
import { h, clear, img, modal } from './dom';
import { flagURL } from './art';
import { BUCKETS } from '../shared/genetics/buckets';
import { TRAITS } from '../shared/genetics/genetics';
import { giftBar, meter } from './simple';
import type { GenReport, Decree, WarStance } from '../shared/sim/generations';
import { STANCES } from '../shared/sim/generations';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const B = Object.fromEntries(BUCKETS.map(b => [b.key, b]));
const GOD_LABEL: Record<string, string> = { rival: 'rival', none: 'wild' };
const yrs = (n: number) => `${n} year${n === 1 ? '' : 's'}`;

/** Readable name of a decree target ('g:mind' or 't:intelligence'). */
export function targetName(t: string) {
  if (t.startsWith('t:')) return TRAITS.find(x => x.key === t.slice(2))?.name ?? t.slice(2);
  return B[t.slice(2)]?.name ?? t.slice(2);
}

export type PlanResult = 'start' | 'fast' | 'powers' | 'close';

export interface PlanOpts {
  mana: number; unlimited: boolean;
  nudge: (civ: number, action: 'widen' | 'trade', bucket: string, from?: string) => Promise<{ ok: boolean; message: string; reports: GenReport[] }>;
  /** Checkpoint mode only. */
  setLength?: (years: number) => Promise<{ ok: boolean; reports: GenReport[] }>;
  decree?: (civ: number, target: string | null, threshold: number | null) => Promise<{ ok: boolean; message: string; reports: GenReport[] }>;
  decreeScores?: (civ: number, target: string) => Promise<{ scores: number[]; adults: number[] }>;
  /** Checkpoint mode: the player's war stance. */
  stance?: (civ: number, stance: WarStance) => Promise<{ ok: boolean; message: string; reports: GenReport[] }>;
  /** Open the copyable game report. */
  report?: () => void;
}

/**
 * The round's planning screen. While planning, the player spends gift points (more variety in a gift,
 * or strengthen one gift by taking from another), then starts the next stretch or goes to spend mana.
 * Outside planning it is a read-only look at the gifts.
 */
export function openGenPanel(reports: GenReport[], opts: PlanOpts): Promise<PlanResult> {
  return new Promise(done => {
    const firstMine = reports.findIndex(r => r.alive && r.god === 'player');
    let civIdx = Math.max(0, firstMine >= 0 ? firstMine : reports.findIndex(r => r.alive));
    let sel: string | null = null, trading = false, msg = '';
    const box = h('div', { class: 'modal panel col god-box' });
    let close = () => {}, result: PlanResult = 'close';
    const finish = (r: PlanResult) => { result = r; close(); };
    // decree editor state, per civilization
    const dec: Record<number, { target: string; thr: number | null; open: boolean }> = {};
    const scoreCache = new Map<string, { scores: number[]; adults: number[] }>();

    const draw = () => {
      clear(box);
      const r = reports[civIdx];
      const mine = r.god === 'player', canAct = r.planning && mine && r.alive && r.nudges > 0;
      const title = r.epochs
        ? (r.first ? 'Year 0 · your founders' : `Checkpoint · year ${r.year + 1}`)
        : !r.planning ? `Generation ${r.round} · year ${r.year + 1}` : r.first ? 'Generation 1 · your founders' : `Generation ${r.round - 1} is over`;
      box.appendChild(h('div', { class: 'row' }, h('h2', { class: 'grow' }, title),
        ...(reports.length > 1 ? reports.map((x, i) => h('button', { class: 'btn small ' + (i === civIdx ? 'alt' : 'dark'), onclick: () => { civIdx = i; sel = null; trading = false; msg = ''; draw(); } }, img(flagURL(x.flag, x.color, 18, 12)), x.god === 'player' ? '' : ' ' + GOD_LABEL[x.god])) : [])));
      if (!mine) box.appendChild(h('div', { class: 'god-other' }, r.god === 'rival' ? 'A rival god guides these people.' : 'No god watches over these people. Only evolution shapes them.'));
      if (!r.alive) {
        box.appendChild(h('p', { class: 'bad' }, `${r.name} has died out.`));
        box.appendChild(foot(r));
        return;
      }
      // what happened last stretch
      if (!r.first) {
        const d = r.pop - r.popBefore;
        box.appendChild(h('div', { class: 'god-sum' },
          h('div', {}, h('b', { style: { color: hex(r.color) } }, r.name), ` · ${r.popBefore} → `, h('b', {}, String(r.pop)), ' people ',
            h('span', { class: d >= 0 ? 'good' : 'bad' }, `(${d >= 0 ? '+' : ''}${d})`), h('span', { class: 'mute' }, r.epochs ? ' since the last checkpoint' : ` over ${r.years} years`)),
          h('div', { class: 'mute' }, `${r.births} born · ${r.deaths} died${r.causes.length ? ' — ' + r.causes.slice(0, 4).map(([k, n]) => `${k} ${n}`).join(', ') : ''}`),
          r.lastDecree ? h('div', { class: 'decree-result' }, `Decree: no children below ${r.lastDecree.threshold} ${targetName(r.lastDecree.target)}. `,
            h('b', {}, `${r.lastDecree.affected} people`), ' were barred and about ', h('b', {}, String(r.lastDecree.blocked)), ` child${r.lastDecree.blocked === 1 ? ' was' : 'ren were'} never born.`) : null,
          h('div', { class: 'row', style: { gap: '10px' } }, meter('Fed', r.fed), meter('Health', r.health), meter('Happy', r.happiness))));
      } else box.appendChild(h('div', { class: 'god-sum' }, h('div', {}, h('b', { style: { color: hex(r.color) } }, r.name), ` · ${r.pop} founders`)));
      if (r.favoured.length && !r.first) box.appendChild(h('div', { class: 'favoured' }, 'Nature favoured ', r.favoured.map(f => f.name).join(', '), '. Their children are born with more of it, and the fittest have the most children.'));
      if (r.planning && r.omens.length && mine) box.appendChild(h('div', { class: 'god-omens' }, h('b', {}, 'The people pray…'),
        ...r.omens.map(o => h('div', { class: 'omen', onclick: () => { if (canAct) { sel = o.bucket; trading = false; draw(); } } }, o.text))));

      // checkpoint mode: how long until the next checkpoint
      if (r.epochs && r.planning && opts.setLength) {
        box.appendChild(h('div', { class: 'col', style: { gap: '6px' } },
          h('b', {}, 'Next checkpoint in'),
          h('div', { class: 'row wrap', style: { gap: '6px' } }, ...r.lengths.map(n => h('button', { class: 'btn small ' + (r.years === n ? 'on' : 'dark'), onclick: async () => {
            const res = await opts.setLength!(n); if (res.reports.length) reports = res.reports; draw(); } }, yrs(n)))),
          h('div', { class: 'mute', style: { fontSize: '12px' } }, 'Longer stretches earn more gift points and mana for the next checkpoint (1 point after 1 year, 2 after 5, 3 after 10, 4 after 20).')));
      }

      // trait management
      if (r.planning && mine) box.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } },
        h('b', {}, 'Gift points'), h('span', { class: 'gen-dots' }, ...[...Array(Math.max(r.pointsMax, r.nudges)).keys()].map(i => h('i', { class: i < r.nudges ? 'on' : '' }))),
        h('span', { class: 'mute', style: { fontSize: '12px' } }, r.nudges ? 'Tap a gift to spend one.' : r.epochs ? 'All spent for this checkpoint.' : 'All spent for this generation.')));
      const list = h('div', { class: 'col', style: { gap: '4px' } });
      for (const b of r.buckets) {
        const open = sel === b.key, ch = b.change;
        const changeEl = r.first || Math.abs(ch) < 0.15 ? h('span', { class: 'mute gch' }, '—') : h('span', { class: 'gch ' + (ch > 0 ? 'good' : 'bad') }, (ch > 0 ? '▲' : '▼') + Math.abs(ch).toFixed(1));
        const row = h('div', { class: 'gift' + (open ? ' sel' : '') },
          h('div', { class: 'row', style: { gap: '6px' }, onclick: () => { sel = open ? null : b.key; trading = false; msg = ''; draw(); } },
            h('b', { class: 'gname' }, b.name), giftBar(b), h('span', { class: 'gval' }, b.mean.toFixed(0)), changeEl));
        if (open) {
          row.appendChild(h('div', { class: 'gift-why' }, h('span', { class: 'good' }, '+ ', b.blurb), ' ', h('span', { class: 'bad' }, '− ', b.cost)));
          row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Average ${b.mean} · people range ${b.min}–${b.max} · founders started at ${b.start}`));
          if (canAct && !trading) {
            row.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } },
              h('button', { class: 'btn small', onclick: () => act(r, 'widen', b.key) }, 'More variety'),
              h('button', { class: 'btn small', onclick: () => { trading = true; draw(); } }, `More ${b.name}…`)));
            row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, 'More variety spreads people out so nature has more to choose from. Or strengthen this gift by taking the same amount from another one.'));
          } else if (canAct && trading) {
            row.appendChild(h('div', { class: 'mute', style: { fontSize: '13px' } }, `Take ${b.name} from which gift?`));
            row.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } },
              ...r.buckets.filter(o => o.key !== b.key).map(o => h('button', { class: 'btn small dark', onclick: () => act(r, 'trade', b.key, o.key) }, `${o.name} ${o.mean.toFixed(0)}`)),
              h('button', { class: 'btn small dark', onclick: () => { trading = false; draw(); } }, 'Back')));
          }
        }
        list.appendChild(row);
      }
      box.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, r.first ? 'The bars show your founders. Gold is the average.' : r.epochs ? 'Arrows show how each gift changed since the last checkpoint — that\'s evolution at work.' : 'Arrows show how each gift changed during the last generation — that\'s evolution at work.'));
      box.appendChild(list);
      if (msg) box.appendChild(h('div', { class: 'god-did' }, msg));
      if (r.madeThisRound.length) box.appendChild(h('div', { class: 'god-last' }, mine ? 'This checkpoint: ' : 'The rival god this checkpoint: ',
        r.madeThisRound.map(m => m.action === 'trade' ? `more ${B[m.bucket].name} (from ${B[m.from!].name})` : `${B[m.bucket].name} stirred up`).join(' · ')));

      if (r.epochs && r.planning && mine && opts.stance) {
        const cur: WarStance = r.stance ?? 'normal';
        box.appendChild(h('div', { class: 'col', style: { gap: '6px' } },
          h('b', {}, 'War stance'),
          h('div', { class: 'row wrap', style: { gap: '6px' } }, ...(Object.keys(STANCES) as WarStance[]).map(k => h('button', { class: 'btn small ' + (cur === k ? 'on' : 'dark'), onclick: async () => {
            const res = await opts.stance!(r.civ, k); if (res.reports.length) reports = res.reports; msg = res.message; draw(); } }, STANCES[k].name))),
          h('div', { class: 'mute', style: { fontSize: '12px' } }, STANCES[cur].blurb + ' The stance stays until you change it. For a truce with everyone (nobody may attack you either), use Whisper of peace.')));
      }
      if (r.epochs && r.planning && mine && opts.decree) box.appendChild(decreeBox(r));
      if (r.planning && mine && r.warning) box.appendChild(h('div', { class: 'decree-warn' }, r.warning));
      box.appendChild(foot(r));
    };

    // ---------- sterilization decree ----------
    const decreeBox = (r: GenReport) => {
      const st = dec[r.civ] ??= { target: r.decree?.target ?? r.lastDecree?.target ?? 'g:mind', thr: r.decree?.threshold ?? r.lastDecree?.threshold ?? null, open: !!r.decree };
      const wrap = h('div', { class: 'decree col' });
      const head = h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', cursor: 'pointer' }, onclick: () => { st.open = !st.open; draw(); } },
        h('b', { class: 'grow' }, 'Sterilization decree'),
        r.decree ? h('span', { class: 'decree-on' }, `In force: below ${r.decree.threshold} ${targetName(r.decree.target)}`) : h('span', { class: 'mute', style: { fontSize: '12px' } }, 'none'),
        h('span', { class: 'mute' }, st.open ? '▾' : '▸'));
      wrap.appendChild(head);
      if (!st.open) return wrap;
      wrap.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } },
        `Pick a gift or a single trait and draw a line. For the next ${yrs(r.years)}, nobody below the line may have children — including children who grow up during that time. Those barred are unhappier, and fewer babies are born, but the next generation comes only from people above the line. The decree ends at the next checkpoint.`));
      const sel = h('select', { onchange: () => { st.target = sel.value; st.thr = null; void refresh(); } },
        h('optgroup', { label: 'Gifts' }, ...BUCKETS.map(b => h('option', { value: 'g:' + b.key, selected: st.target === 'g:' + b.key }, b.name))),
        h('optgroup', { label: 'Single traits' }, ...[...TRAITS].sort((a, b) => a.name.localeCompare(b.name)).map(t => h('option', { value: 't:' + t.key, selected: st.target === 't:' + t.key }, t.name))));
      const canvas = h('canvas', { class: 'decree-hist', width: 320, height: 70 }) as HTMLCanvasElement;
      const slider = h('input', { type: 'range', min: 0, max: 100, step: 1, value: 50, style: { width: '100%' } }) as HTMLInputElement;
      const readout = h('div', { style: { fontSize: '13px' } }, 'Counting…');
      const note = h('div', { class: 'mute', style: { fontSize: '12px' } });
      const issue = h('button', { class: 'btn small red' }, 'Issue decree');
      const lift = r.decree ? h('button', { class: 'btn small dark', onclick: async () => { const res = await opts.decree!(r.civ, null, null); if (res.reports.length) reports = res.reports; msg = res.message; draw(); } }, 'Lift decree') : null;
      wrap.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('span', { class: 'mute' }, 'Target'), sel));
      wrap.appendChild(canvas); wrap.appendChild(slider); wrap.appendChild(readout); wrap.appendChild(note);
      wrap.appendChild(h('div', { class: 'row wrap', style: { gap: '6px' } }, issue, lift));

      let data: { scores: number[]; adults: number[] } | null = null, lo = 0, hi = 100;
      const below = (arr: number[], t: number) => { let n = 0; while (n < arr.length && arr[n] < t) n++; return n; };
      const paint = () => {
        if (!data) return;
        const t = +slider.value; st.thr = t;
        const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height;
        g.clearRect(0, 0, W, H);
        const bins = 40, cnt = new Array(bins).fill(0), w = (hi - lo) / bins || 1;
        for (const v of data.scores) cnt[Math.max(0, Math.min(bins - 1, Math.floor((v - lo) / w)))]++;
        const mx = Math.max(1, ...cnt), bw = W / bins;
        for (let i = 0; i < bins; i++) {
          const x0 = lo + i * w, bh = Math.round((H - 14) * cnt[i] / mx);
          g.fillStyle = x0 + w <= t ? '#d9574a' : x0 < t ? '#e8945a' : '#e8c35a';
          g.fillRect(Math.round(i * bw) + 1, H - 12 - bh, Math.max(1, Math.round(bw) - 2), bh);
        }
        const lx = (t - lo) / (hi - lo) * W;
        g.fillStyle = '#ffffff'; g.fillRect(Math.round(lx) - 1, 0, 2, H - 12);
        g.fillStyle = '#9aa3c7'; g.font = '10px sans-serif'; g.textAlign = 'left'; g.fillText(String(Math.round(lo)), 2, H - 1);
        g.textAlign = 'right'; g.fillText(String(Math.round(hi)), W - 2, H - 1);
        const n = below(data.scores, t), na = below(data.adults, t), tot = data.scores.length;
        clear(readout);
        readout.append(h('b', { class: n ? 'bad' : '' }, `${n} of ${tot}`), ` people (${tot ? Math.round(100 * n / tot) : 0}%) are below `, h('b', {}, `${t} ${targetName(st.target)}`), ` — ${na} of them adults now.`);
        const keep = tot - n;
        note.textContent = keep < 6 ? 'Careful: almost nobody would be left to have children.' : n === 0 ? 'Nobody is below the line yet. Slide it right.' : `Only the ${keep} at or above the line can become parents.`;
        issue.textContent = r.decree && r.decree.threshold === t && r.decree.target === st.target ? 'Decree in force' : r.decree ? 'Change decree' : 'Issue decree';
        (issue as HTMLButtonElement).disabled = !!(r.decree && r.decree.threshold === t && r.decree.target === st.target);
      };
      const refresh = async () => {
        const key = r.civ + '|' + st.target;
        data = scoreCache.get(key) ?? await opts.decreeScores!(r.civ, st.target);
        scoreCache.set(key, data);
        const s = data.scores;
        lo = Math.floor(Math.min(...s, 50) - 2); hi = Math.ceil(Math.max(...s, 50) + 2);
        lo = Math.max(0, lo); hi = Math.min(100, Math.max(hi, lo + 10));
        slider.min = String(lo); slider.max = String(hi);
        // default line: the bottom quarter
        slider.value = String(st.thr ?? (s.length ? Math.round(s[Math.floor(s.length * 0.25)]) : 50));
        paint();
      };
      slider.oninput = paint;
      issue.onclick = async () => { const res = await opts.decree!(r.civ, st.target, +slider.value); if (res.reports.length) reports = res.reports; msg = res.message; draw(); };
      void refresh();
      return wrap;
    };

    const foot = (r: GenReport) => {
      const f = h('div', { class: 'col', style: { gap: '8px' } });
      if (!r.planning) { f.appendChild(h('button', { class: 'btn', onclick: () => finish('close') }, 'Close')); return f; }
      const manaTxt = opts.unlimited ? '∞' : String(Math.floor(opts.mana));
      f.appendChild(h('div', { class: 'row wrap', style: { gap: '8px' } },
        h('button', { class: 'btn dark', onclick: () => finish('powers') }, `Spend mana (${manaTxt})`),
        r.manaGained && !r.first ? h('span', { class: 'mute', style: { fontSize: '12px', alignSelf: 'center' } }, `+${r.manaGained} from your people's faith`) : null));
      if (r.epochs) {
        f.appendChild(h('button', { class: 'btn', style: { fontSize: '18px' }, onclick: () => finish('fast') }, `Run ${yrs(r.years)} ▶`));
        if (opts.report && !r.first) f.appendChild(h('button', { class: 'btn small dark', onclick: () => opts.report!() }, 'Game report (copy to share)'));
        f.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `The world is simulated for ${yrs(r.years)} with no gifts or powers, then you get the next checkpoint.`));
      } else {
        f.appendChild(h('div', { class: 'row wrap', style: { gap: '8px' } },
          h('button', { class: 'btn', onclick: () => finish('start') }, `Watch generation ${r.round}`),
          h('button', { class: 'btn alt', onclick: () => finish('fast') }, 'Skip to the end')));
        f.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Once it starts, ${r.years} years play out with no gifts or powers. You can fast-forward any time.`));
      }
      return f;
    };

    const act = async (r: GenReport, action: 'widen' | 'trade', bucket: string, from?: string) => {
      const res = await opts.nudge(r.civ, action, bucket, from);
      if (res.reports.length) reports = res.reports;
      msg = res.message; trading = false; sel = res.ok ? null : sel;
      scoreCache.clear(); // genes changed, so decree previews must be recounted
      draw();
    };

    draw();
    close = modal(box, () => done(result));
  });
}

export type { Decree };
