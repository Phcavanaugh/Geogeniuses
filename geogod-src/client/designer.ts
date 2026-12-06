import { h, clear, img } from './dom';
import { TRAITS, TI, defaultFounderSpec, traitCost, specCost, POINTS, FounderSpec } from '../shared/genetics/genetics';
import { CIV_COLORS, FLAG_COUNT, flagURL, icon } from './art';
import type { CivSetup } from '../shared/sim/types';

const CATS: [string, string][] = [['physical', 'Body'], ['cognitive', 'Mind'], ['behavioral', 'Behaviour'], ['biological', 'Biology'], ['environmental', 'Environment']];

export const PRESETS: Record<string, { label: string; blurb: string; set: Record<string, number> }> = {
  balanced: { label: 'Balanced', blurb: 'Everything average. A safe start.', set: {} },
  hardy: { label: 'Hardy', blurb: 'Tough bodies that shrug off cold, heat and illness.', set: { constitution: 65, diseaseResistance: 65, coldTolerance: 62, heatTolerance: 60, healingRate: 60 } },
  fertile: { label: 'Big families', blurb: 'Many children — wonderful in good years, risky in famine.', set: { fertility: 68, reproductiveDrive: 72, parentalInstinct: 60 } },
  clever: { label: 'Clever', blurb: 'Quick learners and planners who stock up for winter.', set: { intelligence: 66, learning: 66, planning: 65, curiosity: 60 } },
  strong: { label: 'Strong', blurb: 'Big, strong workers who eat a lot and pick fights.', set: { strength: 70, bodySize: 64, aggression: 62, courage: 60 } },
  thrifty: { label: 'Thrifty', blurb: 'Small appetites, efficient bodies: built to survive scarcity.', set: { metabolism: 35, foodEfficiency: 64, appetite: 38, hungerRate: 50 } },
};

export function applyPreset(key: string): FounderSpec {
  const spec = defaultFounderSpec();
  for (const [k, m] of Object.entries(PRESETS[key].set)) { const t = TI[k]; const w = (spec[t].max - spec[t].min) / 2; spec[t] = { mean: m, min: Math.max(0, m - w), max: Math.min(100, m + w) }; }
  return spec;
}

export function openDesigner(root: HTMLElement, start: CivSetup, opts: { budget: boolean; title: string; usedColors: number[] }): Promise<CivSetup | null> {
  return new Promise(resolve => {
    const s: CivSetup = JSON.parse(JSON.stringify(start));
    let useBudget = opts.budget;
    const budgetEl = h('div', { class: 'budget' });
    const traitEls: Record<number, { cost: HTMLElement; mean: HTMLInputElement; spread: HTMLInputElement; val: HTMLElement }> = {};

    const refreshBudget = () => {
      const c = specCost(s.spec);
      budgetEl.textContent = useBudget ? `${c.toFixed(1)} / ${POINTS.budget} pts` : `cost ${c.toFixed(1)} pts`;
      budgetEl.classList.toggle('over', useBudget && c > POINTS.budget);
      doneBtn.disabled = useBudget && c > POINTS.budget;
      for (const [t, e] of Object.entries(traitEls)) {
        const tc = traitCost(+t, s.spec[+t]);
        e.cost.textContent = Math.abs(tc) < 0.05 ? '—' : (tc > 0 ? '+' : '') + tc.toFixed(1);
        e.cost.className = 'cost ' + (tc > 0.05 ? 'pos' : tc < -0.05 ? 'neg' : '');
      }
    };
    const setTrait = (t: number, mean: number, spread: number) => {
      const lo = Math.max(0, Math.round(mean - spread)), hi = Math.min(100, Math.round(mean + spread));
      s.spec[t] = { mean, min: lo, max: hi };
      const e = traitEls[t];
      e.val.textContent = `${mean}  (${lo}–${hi})`;
      e.mean.value = String(mean); e.spread.value = String(spread);
      refreshBudget();
    };

    const name = h('input', { type: 'text', value: s.name, maxLength: 24, oninput: () => { s.name = name.value || 'Nameless'; } });
    const founders = h('input', { type: 'range', min: 6, max: 60, value: String(s.founders) });
    const fLabel = h('b', {}, String(s.founders));
    founders.oninput = () => { s.founders = +founders.value; fLabel.textContent = founders.value; };
    const swatches = h('div', { class: 'swatches' });
    const flags = h('div', { class: 'swatches' });
    const drawPick = () => {
      clear(swatches); clear(flags);
      for (const c of CIV_COLORS) swatches.appendChild(h('div', { class: 'swatch' + (c === s.color ? ' sel' : ''), style: { background: '#' + c.toString(16).padStart(6, '0'), opacity: opts.usedColors.includes(c) && c !== s.color ? 0.35 : 1 }, title: 'Colour', onclick: () => { s.color = c; drawPick(); } }));
      for (let f = 0; f < FLAG_COUNT; f++) flags.appendChild(h('button', { class: 'flagpick' + (f === s.flag ? ' sel' : ''), onclick: () => { s.flag = f; drawPick(); } }, img(flagURL(f, s.color, 36, 24))));
    };
    drawPick();

    const presetRow = h('div', { class: 'row' }, ...Object.entries(PRESETS).map(([k, p]) =>
      h('button', { class: 'btn small dark', title: p.blurb, onclick: () => { const sp = applyPreset(k); TRAITS.forEach((_, t) => { const m = sp[t].mean, w = Math.round((sp[t].max - sp[t].min) / 2); setTrait(t, m, w); }); } }, p.label)));

    const budgetToggle = h('button', { class: 'btn small ' + (useBudget ? 'on' : 'dark'), onclick: () => { useBudget = !useBudget; budgetToggle.className = 'btn small ' + (useBudget ? 'on' : 'dark'); budgetToggle.textContent = useBudget ? 'Point budget: on' : 'Point budget: off'; refreshBudget(); } }, useBudget ? 'Point budget: on' : 'Point budget: off');

    const cats = CATS.map(([cat, label]) => {
      const body = h('div', {});
      const sec = h('div', { class: 'panel cat' }, h('h3', { onclick: () => { body.style.display = body.style.display === 'none' ? '' : 'none'; } }, label, h('span', { class: 'mute' }, '▾')), body);
      TRAITS.forEach((tr, t) => {
        if (tr.category !== cat) return;
        const cur = s.spec[t];
        const spread0 = Math.round((cur.max - cur.min) / 2);
        const mean = h('input', { type: 'range', min: 0, max: 100, value: String(cur.mean) });
        const spread = h('input', { type: 'range', min: 0, max: 40, value: String(spread0) });
        const val = h('span', {});
        const cost = h('div', { class: 'cost' });
        const row = h('div', { class: 'trait' },
          h('div', { class: 'nm', onclick: () => row.classList.toggle('open') }, tr.name, h('small', {}, 'tap for details')),
          h('div', {}, h('label', {}, 'Average ', val), mean),
          h('div', {}, h('label', {}, 'Variation'), spread),
          cost,
          h('div', { class: 'info' }, h('div', { class: 'good' }, '+ ', tr.benefit), h('div', { class: 'bad' }, '− ', tr.tradeoff)));
        traitEls[t] = { cost, mean, spread, val };
        mean.oninput = () => setTrait(t, +mean.value, +spread.value);
        spread.oninput = () => setTrait(t, +mean.value, +spread.value);
        body.appendChild(row);
        val.textContent = `${cur.mean}  (${cur.min}–${cur.max})`;
      });
      return sec;
    });

    const doneBtn = h('button', { class: 'btn', onclick: () => { cleanup(); resolve(s); } }, 'Done');
    const screen = h('div', { class: 'screen', style: { background: 'var(--ink)', zIndex: '20' } },
      h('div', { class: 'designer' },
        h('header', { class: 'panel' }, img(icon('dna', 3), 'px', 24), h('h2', { class: 'grow' }, opts.title), budgetEl,
          h('button', { class: 'btn dark small', onclick: () => { cleanup(); resolve(null); } }, 'Cancel'), doneBtn),
        h('div', { class: 'panel card col' },
          h('div', { class: 'row' }, h('div', { class: 'col grow' }, h('label', { class: 'mute' }, 'Civilization name'), name),
            h('div', { class: 'col', style: { minWidth: '200px' } }, h('label', { class: 'mute' }, 'Founders: ', fLabel), founders)),
          h('div', { class: 'col' }, h('label', { class: 'mute' }, 'Colour'), swatches),
          h('div', { class: 'col' }, h('label', { class: 'mute' }, 'Flag'), flags)),
        h('div', { class: 'panel card col' },
          h('div', { class: 'row' }, h('b', { class: 'grow' }, 'Founding genes'), budgetToggle),
          h('p', { class: 'mute', style: { margin: 0 } }, 'Set the average and the variation for each inherited trait. Founders are born somewhere inside each range; their descendants are not limited to it. These are invented game genes, not real human biology.'),
          h('div', { class: 'col' }, h('span', { class: 'mute' }, 'Start from a preset:'), presetRow)),
        ...cats));
    root.appendChild(screen);
    refreshBudget();
    function cleanup() { screen.remove(); }
  });
}
