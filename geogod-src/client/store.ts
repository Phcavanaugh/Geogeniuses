// Saved worlds live in this browser's IndexedDB (Free Play is local until the server phase).
export interface SaveRec { id: string; name: string; updated: number; meta: any; setup: any; json: string }

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('geogod', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction('saves', mode); const r = f(t.objectStore('saves')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
export const saves = {
  list: async () => (await tx<SaveRec[]>('readonly', s => s.getAll() as any)).map(({ json, ...rest }) => ({ ...rest, size: json.length })).sort((a, b) => b.updated - a.updated),
  get: (id: string) => tx<SaveRec>('readonly', s => s.get(id)),
  put: (rec: SaveRec) => tx('readwrite', s => s.put(rec)),
  del: (id: string) => tx('readwrite', s => s.delete(id)),
};
export function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

export const prefs = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('geogod:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('geogod:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
