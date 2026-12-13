import { h, clear, img, fmt } from './dom';
import { icon, flagURL } from './art';
import { techIconURLs } from './techicons';
import { giftBar, pct } from './simple';
import { TRAITS, NT } from '../shared/genetics/genetics';

export type Req = (msg: any) => Promise<any>;
/** One colour per gift (Brawn, Health, Mind, Work ethic, Heart, Family, Hardiness) for charts. */
const GIFT_COLORS = ['#e8705a', '#e8445a', '#5b8de0', '#c9a030', '#d07ad8', '#6fcf5a', '#7fd1c8'];

/** A village card: its people, food, buildings, notable residents and recent news. */
export function renderVillage(body: HTMLElement, d: any, ctx: { openPerson: (id: number) => void; centerOn: (t: number) => void }) {
  clear(body);
  if (!d) { body.appendChild(h('p', { class: 'mute' }, 'This village is gone.')); return; }
  body.appendChild(h('div', { class: 'row' }, img(flagURL(d.flag, d.color), 'flag'), h('h2', { class: 'grow' }, d.name),
    h('button', { class: 'btn small dark', onclick: () => ctx.centerOn(d.center) }, 'Show on map')));
  const trendCls = d.foodTrend === 'growing' ? 'good' : d.foodTrend === 'shrinking' ? 'bad' : 'mute';
  body.appendChild(h('dl', { class: 'kv' },
    h('dt', {}, 'People'), h('dd', {}, `${d.civName} · founded year ${d.founded}`),
    h('dt', {}, 'Population'), h('dd', {}, `${d.pop} (${d.adults} adults, ${d.children} children)`),
    h('dt', {}, 'Food store'), h('dd', {}, `${fmt(d.food)} (about ${d.foodDays} days) `, h('span', { class: trendCls }, d.foodTrend)),
    h('dt', {}, 'Well fed'), h('dd', {}, Math.round(d.fed * 100) + '%'),
    h('dt', {}, 'Fields'), h('dd', {}, String(d.fields)),
    h('dt', {}, 'Wood / stone'), h('dd', {}, `${fmt(d.wood)} / ${fmt(d.stone)}`),
    d.walls ? [h('dt', {}, 'Walls'), h('dd', {}, 'level ' + d.walls)] : null));
  if (d.hist?.length >= 2) {
    body.appendChild(h('div', { class: 'sect' }, 'Population'));
    body.appendChild(lineChart([{ values: d.hist.map((x: number[]) => x[1]), color: hexc(d.color), label: 'pop' }], { xLabels: d.hist.map((x: number[]) => x[0]), height: 120 }));
  }
  if (d.buildings?.length) {
    body.appendChild(h('div', { class: 'sect' }, 'Buildings'));
    body.appendChild(h('div', {}, ...d.buildings.map(([k, v]: [string, number]) => h('span', { class: 'pill' }, `${k}: ${v}`))));
  }
  if (d.notable?.length) {
    body.appendChild(h('div', { class: 'sect' }, 'Notable residents'));
    for (const n of d.notable) body.appendChild(h('div', { class: 'event' }, h('span', { class: 'link', onclick: () => ctx.openPerson(n.id) }, `${n.name} (${n.age})`), h('span', { class: 'mute' }, ' · ' + n.why)));
  }
  body.appendChild(h('div', { class: 'sect' }, 'Recent news'));
  if (d.news?.length) for (const e of d.news) body.appendChild(h('div', { class: 'event' }, h('span', { class: 'y' }, 'Y' + e.year), e.text));
  else body.appendChild(h('p', { class: 'mute' }, 'Nothing much has happened here yet.'));
}
const hexc = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function lineChart(series: { values: number[]; color: string; label: string }[], opts: { xLabels?: number[]; min?: number; max?: number; height?: number; band?: { lo: number[]; hi: number[]; color: string } } = {}) {
  const c = h('canvas', { class: 'chart' });
  requestAnimationFrame(() => {
    const dpr = window.devicePixelRatio || 1, W = c.clientWidth || 360, H = opts.height ?? 150;
    c.style.height = H + 'px'; c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d')!; g.scale(dpr, dpr);
    const all = series.flatMap(s => s.values).concat(opts.band ? [...opts.band.lo, ...opts.band.hi] : []);
    const lo = opts.min ?? Math.min(0, ...all), hi = opts.max ?? Math.max(1, ...all) * 1.08;
    const n = Math.max(2, ...series.map(s => s.values.length));
    const X = (i: number) => 34 + (i / (n - 1)) * (W - 44), Y = (v: number) => H - 18 - ((v - lo) / (hi - lo || 1)) * (H - 28);
    g.strokeStyle = '#2c3458'; g.lineWidth = 1; g.fillStyle = '#a9b0cf'; g.font = '12px system-ui, -apple-system, sans-serif';
    for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * k / 3, y = Y(v); g.beginPath(); g.moveTo(34, y); g.lineTo(W - 8, y); g.stroke(); g.fillText(fmt(v), 2, y + 4); }
    if (opts.xLabels?.length) { g.fillText('yr ' + opts.xLabels[0], 34, H - 4); g.fillText('yr ' + opts.xLabels[opts.xLabels.length - 1], W - 50, H - 4); }
    if (opts.band) {
      g.fillStyle = opts.band.color; g.beginPath();
      opts.band.hi.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
      for (let i = opts.band.lo.length - 1; i >= 0; i--) g.lineTo(X(i), Y(opts.band.lo[i]));
      g.fill();
    }
    for (const s of series) {
      g.strokeStyle = s.color; g.lineWidth = 2; g.beginPath();
      s.values.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
      g.stroke();
    }
  });
  return c;
}

function barChart(bins: number[], color: string, marker?: number) {
  const c = h('canvas', { class: 'chart' });
  requestAnimationFrame(() => {
    const dpr = window.devicePixelRatio || 1, W = c.clientWidth || 360, H = 110;
    c.style.height = H + 'px'; c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d')!; g.scale(dpr, dpr);
    const mx = Math.max(1, ...bins), bw = (W - 20) / bins.length;
    g.fillStyle = color;
    bins.forEach((b, i) => { const bh = (b / mx) * (H - 26); g.fillRect(10 + i * bw + 1, H - 16 - bh, bw - 2, bh); });
    g.fillStyle = '#a9b0cf'; g.font = '12px system-ui, -apple-system, sans-serif';
    g.fillText('0', 8, H - 3); g.fillText('50', W / 2 - 6, H - 3); g.fillText('100', W - 26, H - 3);
    if (marker != null) { g.fillStyle = '#f2c14e'; g.fillRect(10 + (marker / 100) * (W - 20) - 1, 4, 2, H - 20); }
  });
  return c;
}

export function needBar(label: string, v: number, color = '#6fcf5a') {
  const pct = Math.max(0, Math.min(1, v));
  const col = pct < 0.25 ? '#e8445a' : pct < 0.5 ? '#f2c14e' : color;
  return h('div', { class: 'need' }, h('span', {}, label), h('div', { class: 'bar' }, h('i', { style: { width: pct * 100 + '%', background: col } })), h('span', { class: 'mute' }, Math.round(pct * 100) + '%'));
}

const LIFE: Record<string, (o: string) => string> = {
  founder: () => 'Arrived as a founder', born: () => 'Born', partner: o => `Formed a family with ${o}`, child: o => `Welcomed a child, ${o}`,
  expecting: o => `Expecting a child with ${o}`, widowed: o => `Lost their partner ${o}`, affair: o => `Had an affair with ${o}`, betrayed: o => `Found out ${o} had been unfaithful`, separated: o => `Separated from ${o}`, decree_split: o => `Split from ${o} by the gods' decree`, sick: () => 'Fell ill', injured: () => 'Was injured in an accident',
  poisoned: () => 'Ate something poisonous', quarrel: o => `Quarrelled with ${o}`,
  twin: () => 'Born a twin', battle: o => `Fought ${o} in battle`, migrated: () => 'Left to help found a new village', emigrated: () => 'Moved to live among another people', conquered: () => 'Their village was conquered', gift: () => 'Touched by a god', settler: () => 'Arrived as a gift of the gods',
};
function lifeText(e: any) {
  if (e.k.startsWith('died:')) return 'Died (' + e.k.slice(5) + ')';
  if (e.k.startsWith('attacked:')) return 'Attacked by a ' + e.k.slice(9);
  if (e.k.startsWith('killed:')) return 'Fought off and killed a ' + e.k.slice(7);
  const f = LIFE[e.k]; return f ? f(e.o?.name ?? 'someone') : e.k;
}

export function renderPerson(body: HTMLElement, d: any, ctx: { inspect: (id: number) => void; follow: (id: number) => void; tree: (id: number) => void; fav: (id: number) => void; isFav: (id: number) => boolean; following: number }) {
  clear(body);
  if (!d) { body.appendChild(h('p', { class: 'mute' }, 'No record of this person.')); return; }
  const ref = (r: any) => r ? h('span', { class: 'link' + (r.alive ? '' : ' dead'), onclick: () => ctx.inspect(r.id) }, `${r.name} (${r.alive ? r.age : '†'})`) : h('span', { class: 'mute' }, 'unknown');
  body.appendChild(h('div', { class: 'row' }, h('h2', { class: 'grow' }, d.name, d.alive ? '' : ' †'),
    d.alive ? h('button', { class: 'btn small ' + (ctx.following === d.id ? 'on' : 'dark'), onclick: () => ctx.follow(d.id) }, img(icon('eye')), ctx.following === d.id ? 'Following' : 'Follow') : null,
    h('button', { class: 'btn small ' + (ctx.isFav(d.id) ? 'on' : 'dark'), onclick: () => ctx.fav(d.id), title: 'Favourite' }, img(icon('star')))));
  body.appendChild(h('dl', { class: 'kv' },
    h('dt', {}, 'Age'), h('dd', {}, `${Math.floor(d.age)} years${d.alive ? '' : ` (died year ${d.diedYear}: ${d.cause})`}`),
    h('dt', {}, 'Sex'), h('dd', {}, d.sex ? 'Male' : 'Female'),
    h('dt', {}, 'People'), h('dd', {}, d.civName ?? '?'), h('dt', {}, 'Generation'), h('dd', {}, String(d.generation)),
    d.alive ? [h('dt', {}, 'Job'), h('dd', {}, d.job), h('dt', {}, 'Doing'), h('dd', {}, d.activity + (d.sick ? ' (ill)' : '') + (d.expecting ? ' · expecting' : ''))] : null,
    h('dt', {}, 'Parents'), h('dd', {}, ref(d.mother), ' & ', ref(d.father)),
    d.alive ? [h('dt', {}, 'Partner'), h('dd', {}, d.partner ? ref(d.partner) : h('span', { class: 'mute' }, 'none'))] : null,
    h('dt', {}, 'Children'), h('dd', {}, d.children.length ? d.children.map((c: any, i: number) => [i ? ', ' : '', ref(c)]) : h('span', { class: 'mute' }, 'none'))));
  body.appendChild(h('button', { class: 'btn small alt', style: { marginTop: '8px' }, onclick: () => ctx.tree(d.id) }, 'Family tree'));
  if (d.alive) {
    body.appendChild(h('div', { class: 'sect' }, 'Current needs (not genetic)'));
    body.appendChild(needBar('Food stores', d.needs.food)); body.appendChild(needBar('Water', d.needs.water)); body.appendChild(needBar('Energy', d.needs.energy));
    body.appendChild(needBar('Health', d.needs.health)); body.appendChild(needBar('Happiness', d.needs.happiness, '#5b8de0')); body.appendChild(needBar('Nourishment', d.needs.nourishment));
    if (d.adult) body.appendChild(needBar('Family urge', d.needs.urge, '#f6a6c0'));
    body.appendChild(h('div', { class: 'mute', style: { fontSize: '13px' } }, `Eats about ${d.dailyFood.toFixed(2)} food a day · grown up at ${d.maturity.toFixed(0)} · natural lifespan about ${d.lifespan.toFixed(0)} years`));
    body.appendChild(h('div', { class: 'sect' }, 'Learned skills (not inherited)'));
    for (const s of d.skills) body.appendChild(needBar(s.name[0].toUpperCase() + s.name.slice(1), s.value, '#c08aff'));
  }
  if (d.mutations?.length || d.carrier?.length) {
    body.appendChild(h('div', { class: 'sect' }, 'Rare traits'));
    if (d.mutations?.length) body.appendChild(h('div', {}, ...d.mutations.map((m: string) => h('span', { class: 'pill', style: { background: '#4a2a5a' } }, m))));
    if (d.carrier?.length) body.appendChild(h('div', { class: 'mute', style: { fontSize: '13px' } }, 'Hidden carrier of: ' + d.carrier.join(', ')));
  }
  body.appendChild(h('div', { class: 'sect' }, 'Genes (inherited, fixed for life)'));
  body.appendChild(h('div', { class: 'mute', style: { fontSize: '12px', marginBottom: '4px' } }, d.civAvg ? 'Bar = this person. Gold mark = average of their people today.' : ''));
  const grid = h('div', { class: 'tgrid' });
  for (let t = 0; t < NT; t++) {
    grid.appendChild(h('span', { title: TRAITS[t].benefit }, TRAITS[t].name));
    grid.appendChild(h('b', {}, String(d.traits[t])));
    grid.appendChild(h('div', { class: 'b' }, h('i', { style: { width: d.traits[t] + '%' } }), d.civAvg ? h('s', { style: { left: d.civAvg[t] + '%' } }) : null));
  }
  body.appendChild(grid);
  body.appendChild(h('div', { class: 'sect' }, 'Life story'));
  for (const e of [...d.life].reverse()) body.appendChild(h('div', { class: 'event' }, h('span', { class: 'y' }, 'Y' + e.year), lifeText(e)));
}

export function renderTree(body: HTMLElement, t: any, inspect: (id: number) => void) {
  clear(body);
  if (!t) return;
  const node = (n: any): HTMLElement => h('span', { class: 'link' + (n.alive ? '' : ' dead'), onclick: () => inspect(n.id) }, `${n.name}${n.alive ? ` (${n.age})` : ' †'}`);
  const up = (n: any): HTMLElement => h('li', {}, node(n), n.parents?.length ? h('ul', {}, ...n.parents.map(up)) : null);
  const down = (n: any): HTMLElement => h('li', {}, node(n), n.kids?.length ? h('ul', {}, ...n.kids.map(down)) : null);
  body.appendChild(h('h2', {}, 'Family of ', t.name));
  body.appendChild(h('div', { class: 'sect' }, 'Ancestors'));
  body.appendChild(h('div', { class: 'tree' }, h('ul', {}, ...(t.parents?.length ? t.parents.map(up) : [h('li', { class: 'mute' }, 'Founders have no recorded parents.')]))));
  body.appendChild(h('div', { class: 'sect' }, 'Descendants'));
  body.appendChild(h('div', { class: 'tree' }, h('ul', {}, ...(t.kids?.length ? t.kids.map(down) : [h('li', { class: 'mute' }, 'No children yet.')]))));
}

export async function renderOverview(body: HTMLElement, req: Req, frame: any, civ: number) {
  const st = await req({ type: 'stats' });
  clear(body);
  const c = frame.civs[civ];
  const ys = st.years.filter((y: any) => y.civ === civ);
  body.appendChild(h('div', { class: 'row' }, img(flagURL(c.flag, c.color), 'flag'), h('h2', { class: 'grow' }, c.name), c.alive ? null : h('span', { class: 'pill' }, 'Extinct')));
  body.appendChild(h('dl', { class: 'kv' },
    h('dt', {}, 'Population'), h('dd', {}, `${c.pop} (${c.adults} adults, ${c.pop - c.adults} children)`),
    h('dt', {}, 'Born / died'), h('dd', {}, `${c.births} / ${c.deaths}`),
    h('dt', {}, c.settlements?.length > 1 ? 'Villages' : 'Settlement'), h('dd', {}, c.settlements?.length ? c.settlements.map((x: any, i: number) => [i ? ', ' : '', h('span', { class: 'link', onclick: () => (window as any).__centerOn?.(x.center) }, `${x.name} (${x.pop})`)]) : '—'),
    h('dt', {}, 'Food store'), h('dd', {}, `${fmt(c.food)} (about ${c.pop ? Math.round(c.food / c.pop) : 0} days)`),
    h('dt', {}, 'Wood'), h('dd', {}, fmt(c.wood)),
    (c.soldiers || c.defenses?.length) ? [h('dt', {}, 'Military'), h('dd', {}, `${c.soldiers ?? 0} soldier${c.soldiers === 1 ? '' : 's'}` + (c.defenses?.length ? ' · ' + c.defenses.join(', ') : ''))] : null,
    c.atWar?.length ? [h('dt', {}, 'At war with'), h('dd', { style: { color: '#ff9a8a' } }, c.atWar.map((e: number) => frame.civs[e]?.name).join(', ') + ` (${c.warriors} warriors)`)] : null,
    h('dt', {}, 'World'), h('dd', {}, `${frame.scenario ?? 'Standard world'} · ${frame.difficulty ?? 'normal'}`),
    h('dt', {}, 'Era'), h('dd', {}, c.era),
    h('dt', {}, 'Researching'), h('dd', {}, c.research ? `${c.research.replace(/_/g, ' ')} (${Math.floor(c.knowledge)} / ${c.researchCost})` : '—'),
    h('dt', {}, 'Homes / beds'), h('dd', {}, `${c.huts} / ${c.housing}`),
    h('dt', {}, 'Farm plots'), h('dd', {}, String(c.farms)),
    h('dt', {}, 'Stone'), h('dd', {}, fmt(c.stone)),
    Object.keys(c.buffs).length ? [h('dt', {}, 'Blessings'), h('dd', {}, Object.entries(c.buffs).map(([k, v]) => `${k} (${v} yr)`).join(', '))] : null,
    c.mutants ? [h('dt', {}, 'Rare traits'), h('dd', {}, `${c.mutants} people`)] : null,
    h('dt', {}, 'Generations'), h('dd', {}, String(c.maxGen + 1)),
    h('dt', {}, 'Well fed'), h('dd', {}, Math.round(c.fed * 100) + '%'),
    h('dt', {}, 'Happiness'), h('dd', {}, Math.round(c.happiness * 100) + '%'),
    h('dt', {}, 'Health'), h('dd', {}, Math.round(c.health * 100) + '%')));
  body.appendChild(h('div', { class: 'sect' }, 'Jobs'));
  body.appendChild(h('div', {}, ...Object.entries(c.jobs).map(([k, v]) => h('span', { class: 'pill' }, `${k}: ${v}`))));
  body.appendChild(h('div', { class: 'sect' }, 'Right now'));
  body.appendChild(h('div', {}, ...Object.entries(c.acts).sort((a: any, b: any) => b[1] - a[1]).map(([k, v]) => h('span', { class: 'pill' }, `${k}: ${v}`))));
  if (ys.length) {
    const yl = ys.map((y: any) => y.year);
    body.appendChild(h('div', { class: 'sect' }, 'Population'));
    body.appendChild(lineChart([{ values: ys.map((y: any) => y.pop), color: '#f2c14e', label: 'pop' }], { xLabels: yl }));
    body.appendChild(h('div', { class: 'sect' }, 'Births and deaths per year'));
    body.appendChild(h('div', { class: 'legend' }, h('span', {}, h('i', { style: { background: '#6fcf5a' } }), 'births'), h('span', {}, h('i', { style: { background: '#e8445a' } }), 'deaths')));
    body.appendChild(lineChart([{ values: ys.map((y: any) => y.births), color: '#6fcf5a', label: 'b' }, { values: ys.map((y: any) => y.deaths), color: '#e8445a', label: 'd' }], { xLabels: yl }));
    body.appendChild(h('div', { class: 'sect' }, 'Food in store (end of year)'));
    body.appendChild(lineChart([{ values: ys.map((y: any) => y.food), color: '#c9a030', label: 'food' }], { xLabels: yl }));
    body.appendChild(h('div', { class: 'sect' }, 'Wellbeing'));
    body.appendChild(h('div', { class: 'legend' }, h('span', {}, h('i', { style: { background: '#6fcf5a' } }), 'fed'), h('span', {}, h('i', { style: { background: '#5b8de0' } }), 'happy'), h('span', {}, h('i', { style: { background: '#e8445a' } }), 'health')));
    body.appendChild(lineChart([{ values: ys.map((y: any) => y.avgFed), color: '#6fcf5a', label: 'f' }, { values: ys.map((y: any) => y.avgHappiness), color: '#5b8de0', label: 'h' }, { values: ys.map((y: any) => y.avgHealth), color: '#e8445a', label: 'hp' }], { xLabels: yl, min: 0, max: 1 }));
    const causes: Record<string, number> = {};
    for (const y of ys) for (const [k, v] of Object.entries(y.causes)) causes[k] = (causes[k] || 0) + (v as number);
    body.appendChild(h('div', { class: 'sect' }, 'Causes of death (all years)'));
    body.appendChild(h('div', {}, ...Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('span', { class: 'pill' }, `${k}: ${v}`))));
    const le = ys.filter((y: any) => y.lifeExp > 0).slice(-10);
    if (le.length) body.appendChild(h('p', { class: 'mute' }, `Average age at death, last ${le.length} years: ${(le.reduce((a: number, y: any) => a + y.lifeExp, 0) / le.length).toFixed(1)}`));
  } else body.appendChild(h('p', { class: 'mute' }, 'Charts appear after the first full year.'));
}

// The Genes tab: the seven big gifts first, a side-by-side comparison of peoples, and all the fine detail
// (single traits, distributions, mutations) tucked under Details.
let genesView: 'gifts' | 'compare' | 'details' = 'gifts';
let openGift: string | null = null;
export async function renderGenetics(body: HTMLElement, req: Req, civ: number, trait: number, setTrait: (t: number) => void, civs?: any[]) {
  const redraw = () => renderGenetics(body, req, civ, trait, setTrait, civs);
  const tabs = h('div', { class: 'row', style: { gap: '6px', margin: '4px 0 8px' } },
    ...([['gifts', 'Gifts'], ['compare', 'Compare peoples'], ['details', 'Details']] as const).map(([k, label]) =>
      h('button', { class: 'btn small ' + (genesView === k ? 'on' : 'dark'), onclick: () => { genesView = k; redraw(); } }, label)));
  if (genesView !== 'details') {
    const rr = await req({ type: 'report' });
    const reports: any[] = rr.reports;
    clear(body);
    body.appendChild(h('div', { class: 'row' }, img(icon('dna')), h('h2', { class: 'grow' }, 'Genes')));
    body.appendChild(tabs);
    if (genesView === 'gifts') {
      const r = reports.find(x => x.civ === civ) ?? reports[0];
      if (!r) return;
      if (r.favoured?.length) body.appendChild(h('div', { class: 'favoured' }, h('b', {}, '🌿 Nature is favouring'),
        ...r.favoured.map((f: any) => h('div', { style: { marginTop: '3px' } }, h('b', {}, `${f.emoji} ${f.name}: `), f.why))));
      // the seven gifts year by year: evolution drawing itself as the years pass
      const st = await req({ type: 'stats' });
      const ys = (st.years as any[]).filter(y => y.civ === r.civ && y.gifts);
      if (ys.length >= 2) {
        body.appendChild(h('div', { class: 'sect' }, 'Gifts over time'));
        body.appendChild(h('div', { class: 'legend' }, ...r.buckets.map((b: any, i: number) => h('span', {}, h('i', { style: { background: GIFT_COLORS[i] } }), b.name))));
        body.appendChild(lineChart(r.buckets.map((b: any, i: number) => ({ values: ys.map(y => y.gifts[i]), color: openGift && openGift !== b.key ? GIFT_COLORS[i] + '44' : GIFT_COLORS[i], label: b.key })),
          { xLabels: ys.map(y => y.year), height: 170 }));
      }
      body.appendChild(h('p', { class: 'mute', style: { margin: '0 0 6px', fontSize: '13px' } }, `${r.name}: the bar shows everyone's range, the white mark the average, the gold mark where the founders started. Tap a gift for what it does.`));
      for (const b of r.buckets) {
        const d = Math.round((b.mean - b.start) * 10) / 10;
        const row = h('div', { class: 'gift' + (openGift === b.key ? ' sel' : '') },
          h('div', { class: 'row', style: { gap: '6px' }, onclick: () => { openGift = openGift === b.key ? null : b.key; redraw(); } },
            h('span', { class: 'gemoji' }, b.emoji), h('b', { class: 'gname' }, b.name), giftBar(b), h('span', { class: 'gval' }, b.mean.toFixed(0)),
            Math.abs(d) < 0.5 ? h('span', { class: 'mute gch' }, '—') : h('span', { class: 'gch ' + (d > 0 ? 'good' : 'bad') }, (d > 0 ? '▲' : '▼') + Math.abs(d).toFixed(1))));
        if (openGift === b.key) {
          row.appendChild(h('div', { class: 'gift-why' }, h('span', { class: 'good' }, '+ ', b.blurb), ' ', h('span', { class: 'bad' }, '− ', b.cost)));
          row.appendChild(h('div', { class: 'mute', style: { fontSize: '12px' } }, `Average ${b.mean} (founders ${b.start}) · people range ${b.min}–${b.max} · variety ${b.sd}`));
        }
        body.appendChild(row);
      }
      body.appendChild(h('p', { class: 'mute', style: { fontSize: '13px' } }, 'Arrows show change since the founders: that is evolution. Wider bars mean more variety for nature to choose from.'));
    } else {
      const live = reports.filter(x => x.alive);
      body.appendChild(h('p', { class: 'mute', style: { margin: '0 0 6px', fontSize: '13px' } }, 'Each bar is a people\'s average. Longer means more of that gift (zoomed in so small gaps show).'));
      const keys = live[0]?.buckets.map((b: any) => b.key) ?? [];
      for (const k of keys) {
        const b0 = live[0].buckets.find((b: any) => b.key === k);
        const vals = live.map(x => ({ x, b: x.buckets.find((b: any) => b.key === k) })).sort((a, b) => b.b.mean - a.b.mean);
        const lo = Math.min(40, ...vals.map(v => v.b.mean - 3)), hi = Math.max(60, ...vals.map(v => v.b.mean + 3));
        const box = h('div', { class: 'gift' }, h('div', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'gemoji' }, b0.emoji), h('b', { class: 'gname' }, b0.name),
          vals.length > 1 && vals[0].b.mean - vals[vals.length - 1].b.mean >= 1 ? h('span', { class: 'mute', style: { fontSize: '12px' } }, 'most: ' + vals[0].x.name) : h('span', { class: 'mute', style: { fontSize: '12px' } }, 'all about equal')));
        for (const { x, b } of vals) box.appendChild(h('div', { class: 'cmp-row' },
          h('span', { class: 'cmp-name' }, h('span', { style: { color: hexc(x.color) } }, '● '), x.name),
          h('div', { class: 'cmp-track' }, h('i', { class: 'cmp-fill', style: { width: Math.max(2, (b.mean - lo) / (hi - lo) * 100) + '%', background: hexc(x.color) } })),
          h('span', { class: 'gval' }, b.mean.toFixed(0))));
        body.appendChild(box);
      }
      if (live.length < 2) body.appendChild(h('p', { class: 'mute' }, 'Only one people lives in this world, so there is no one to compare with yet.'));
    }
    return;
  }
  const st = await req({ type: 'stats', trait });
  clear(body);
  body.appendChild(tabs);
  const cur = st.current[civ], founders = st.civs[civ].founderStats;
  const ys = st.years.filter((y: any) => y.civ === civ);
  const sel = h('select', { onchange: () => setTrait(+sel.value) }, ...TRAITS.map((t, i) => h('option', { value: i, selected: i === trait }, t.name)));
  body.appendChild(h('div', { class: 'row' }, img(icon('dna')), h('h2', { class: 'grow' }, 'Genetics'), sel));
  const c = cur[trait], f = founders[trait];
  body.appendChild(h('p', { class: 'mute', style: { margin: '6px 0' } }, TRAITS[trait].benefit, ' ', h('span', { style: { color: '#ff9a8a' } }, TRAITS[trait].tradeoff)));
  body.appendChild(h('dl', { class: 'kv' },
    h('dt', {}, 'Mean'), h('dd', {}, `${c.mean} (founders ${f.mean}, ${(c.mean - f.mean >= 0 ? '+' : '') + (c.mean - f.mean).toFixed(1)})`),
    h('dt', {}, 'Median'), h('dd', {}, `${c.median} (founders ${f.median})`),
    h('dt', {}, 'Spread (SD)'), h('dd', {}, `${c.sd} (founders ${f.sd})`),
    h('dt', {}, 'Lowest – highest'), h('dd', {}, `${c.min} – ${c.max} (founders ${f.min} – ${f.max})`)));
  body.appendChild(h('div', { class: 'sect' }, 'Distribution today (gold = founders\' mean)'));
  body.appendChild(barChart(st.hist[civ], '#5b8de0', f.mean));
  if (ys.length) {
    body.appendChild(h('div', { class: 'sect' }, 'Mean over time (band = ±1 SD)'));
    body.appendChild(lineChart([{ values: ys.map((y: any) => y.traits[trait].mean), color: '#f2c14e', label: 'mean' }],
      { xLabels: ys.map((y: any) => y.year), min: 0, max: 100, band: { lo: ys.map((y: any) => y.traits[trait].mean - y.traits[trait].sd), hi: ys.map((y: any) => y.traits[trait].mean + y.traits[trait].sd), color: 'rgba(91,141,224,0.25)' } }));
  }
  const mut = await req({ type: 'mutations', civ });
  body.appendChild(h('div', { class: 'sect' }, 'Rare mutations'));
  const seen = mut.list.filter((m: any) => m.expressed || m.carriers);
  if (!seen.length) body.appendChild(h('p', { class: 'mute', style: { margin: '4px 0' } }, 'None yet. Rare traits appear by chance at birth (or by divine gift) and spread only if their carriers have children.'));
  for (const m of seen) body.appendChild(h('div', { class: 'event' }, h('b', {}, m.name), ` — ${m.expressed} show it, ${m.carriers} hidden carriers · ${m.inheritance}`, h('div', { class: 'mute', style: { fontSize: '12px' } }, m.desc)));
  body.appendChild(h('div', { class: 'sect' }, 'All traits: change since founding'));
  const rows = TRAITS.map((t, i) => ({ i, name: t.name, d: cur[i].mean - founders[i].mean, sd: cur[i].sd })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const grid = h('div', { class: 'tgrid', style: { gridTemplateColumns: '1fr 54px 54px' } }, h('b', {}, 'Trait'), h('b', {}, 'Δ mean'), h('b', {}, 'SD'));
  for (const r of rows) grid.appendChild(h('span', { class: 'link', onclick: () => setTrait(r.i) }, r.name)), grid.appendChild(h('span', { style: { color: r.d > 0.5 ? '#6fcf5a' : r.d < -0.5 ? '#ff9a8a' : '#a9b0cf' } }, (r.d >= 0 ? '+' : '') + r.d.toFixed(1))), grid.appendChild(h('span', { class: 'mute' }, r.sd.toFixed(1)));
  body.appendChild(grid);
  body.appendChild(h('p', { class: 'mute', style: { fontSize: '13px' } }, 'Genes only change through who is born, who survives and who has children — plus occasional mutations. The world never edits anyone\'s genes directly.'));
}

export async function renderHistory(body: HTMLElement, req: Req, civs: any[], inspect: (id: number) => void) {
  const r = await req({ type: 'events' });
  clear(body);
  body.appendChild(h('div', { class: 'row' }, img(icon('scroll')), h('h2', {}, 'History')));
  const evs = [...r.events].reverse();
  if (!evs.length) body.appendChild(h('p', { class: 'mute' }, 'Nothing has happened yet.'));
  for (const e of evs) {
    const c = civs[e.civ];
    body.appendChild(h('div', { class: 'event' + (e.important ? ' big' : '') },
      h('span', { class: 'y' }, 'Y' + Math.floor(e.t / 1440)),
      c ? h('span', { style: { color: hexc(c.color) } }, '■ ') : null,
      e.who != null ? h('span', { class: 'link', onclick: () => inspect(e.who) }, e.text) : e.text));
  }
}

export async function renderTech(body: HTMLElement, req: Req, frame: any, civ: number) {
  const r = await req({ type: 'techs' });
  const icons = await techIconURLs();
  clear(body);
  const c = r.civs[civ];
  body.appendChild(h('div', { class: 'row' }, img(icon('bulb')), h('h2', { class: 'grow' }, 'Technology'), h('span', { class: 'pill' }, r.eras[c.era] + ' era')));
  const cur = c.research ? r.techs.find((t: any) => t.key === c.research) : null;
  if (cur) {
    body.appendChild(h('p', { style: { margin: '8px 0 2px' } }, 'Researching ', h('b', {}, cur.name)));
    body.appendChild(h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, c.knowledge / cur.cost * 100) + '%', background: '#f2c14e' } })));
    body.appendChild(h('div', { class: 'mute', style: { fontSize: '13px' } }, `${Math.floor(c.knowledge)} of ${cur.cost} knowledge`));
  }
  body.appendChild(h('p', { class: 'mute', style: { fontSize: '13px' } }, 'Knowledge comes from adults thinking (intelligence, creativity, curiosity, learning), from explorers and from schools. It is learned culture, not genes. The people choose what to study based on their troubles.'));
  for (let era = 0; era < r.eras.length; era++) {
    const list = r.techs.filter((t: any) => t.era === era);
    if (!list.length) continue;
    body.appendChild(h('div', { class: 'sect' }, r.eras[era], r.eraPop?.[era] ? h('span', { class: 'mute', style: { fontWeight: 400, fontSize: '13px' } }, ` · needs ${r.eraPop[era]} people`) : ''));
    const g = h('div', { class: 'techgrid' });
    for (const t of list) {
      const known = c.techs.includes(t.key), ready = t.requires.every((q: string) => c.techs.includes(q));
      g.appendChild(h('div', { class: 'tech' + (known ? ' known' : '') + (c.research === t.key ? ' now' : '') + (!known && !ready ? ' locked' : '') },
        h('div', { class: 'row', style: { gap: '6px', alignItems: 'center' } }, img(icons.get(t.key) ?? '', 'px techico', 32), h('b', {}, (known ? '✓ ' : '') + t.name, h('span', { class: 'mute', style: { fontWeight: 400 } }, ` · ${t.cost}`))),
        h('small', {}, t.desc, t.requires.length ? ` Needs: ${t.requires.map((q: string) => r.techs.find((x: any) => x.key === q)?.name).join(', ')}.` : '', t.unlocks.length ? ` Unlocks: ${t.unlocks.join(', ').replace(/_/g, ' ')}.` : '')));
    }
    body.appendChild(g);
  }
  void frame;
}

export async function renderWorld(body: HTMLElement, req: Req) {
  const r = await req({ type: 'relations' });
  clear(body);
  body.appendChild(h('div', { class: 'row' }, img(icon('globe')), h('h2', { class: 'grow' }, 'Peoples of the world')));
  body.appendChild(h('div', { class: 'sect' }, 'Peoples'));
  for (const c of r.civs) body.appendChild(h('div', { class: 'event' }, img(flagURL(c.flag, c.color), 'flag'), ' ', h('b', {}, c.name), c.alive ? '' : h('span', { class: 'pill' }, 'gone'),
    h('div', { class: 'mute', style: { fontSize: '13px' } }, `Fighting strength ${c.strength} · warlike temperament ${c.warlike}/100`)));
  body.appendChild(h('div', { class: 'sect' }, 'Relations'));
  if (!r.rels.length) body.appendChild(h('p', { class: 'mute' }, 'No peoples have met yet. Peoples meet when their villages come within about 45 tiles of each other.'));
  const label: Record<string, string> = { none: 'not met', peace: 'at peace', ally: 'allies', war: 'AT WAR' };
  for (const x of r.rels) {
    const op = Math.round(x.opinion);
    body.appendChild(h('div', { class: 'event' },
      h('div', { class: 'row', style: { gap: '6px' } }, h('span', { style: { color: hexc(x.aColor) } }, '■'), h('b', {}, x.aName), ' & ', h('span', { style: { color: hexc(x.bColor) } }, '■'), h('b', {}, x.bName),
        h('span', { class: 'grow' }), h('span', { class: 'pill', style: { background: x.state === 'war' ? '#7a2a2a' : x.state === 'ally' ? '#2a6a3a' : '' } }, label[x.state] + (x.contact || x.state === 'war' ? '' : ' · out of touch'))),
      h('div', { class: 'bar', style: { marginTop: '4px' } }, h('i', { style: { width: ((op + 100) / 2) + '%', background: op < -30 ? '#e8445a' : op > 30 ? '#6fcf5a' : '#f2c14e' } })),
      h('div', { class: 'mute', style: { fontSize: '12px' } }, `Opinion ${op > 0 ? '+' : ''}${op}` + (x.traded ? ` · ${x.traded} trades` : '') + (x.state === 'war' ? ` · war weariness ${Math.round(x.weariness)}/70` : ''))));
  }
  body.appendChild(h('p', { class: 'mute', style: { fontSize: '13px' } }, 'Opinions drift with each people\'s temperament (aggression lowers them; cooperation and empathy raise them), crowded borders and trade. Warlike peoples declare war when they dislike a neighbour and think they can win; wars end when losses pile up or one side is crushed. Friendly peoples trade food, swap knowledge as allies, and exchange migrants — mixing their genes.'));
}
