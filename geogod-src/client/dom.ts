// Tiny DOM helpers.
type Child = Node | string | number | null | undefined | false | Child[];
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.includes('-')) el.setAttribute(k, String(v));
    else (el as any)[k] = v;
  }
  add(el, kids);
  return el;
}
function add(el: Node, kids: Child[]) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
  }
}
export function clear(el: HTMLElement) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function img(src: string, cls = 'px', size?: number) { return h('img', { src, class: cls, width: size, height: size, alt: '' }); }
export function toast(msg: string, ms = 2600) {
  const t = h('div', { class: 'toast panel' }, msg);
  document.getElementById('ui')!.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
export function modal(content: HTMLElement, onClose?: () => void) {
  const back = h('div', { class: 'modal-back', onclick: (e: Event) => { if (e.target === back) close(); } }, content);
  const close = () => { back.remove(); onClose?.(); };
  document.getElementById('ui')!.appendChild(back);
  return close;
}
export function confirmBox(title: string, text: string, okLabel: string): Promise<boolean> {
  return new Promise(res => {
    let close = () => {};
    const box = h('div', { class: 'modal panel col' }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row' }, h('button', { class: 'btn dark', onclick: () => { close(); res(false); } }, 'Cancel'), h('button', { class: 'btn red', onclick: () => { close(); res(true); } }, okLabel)));
    close = modal(box, () => res(false));
  });
}
export const fmt = (n: number) => n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));
