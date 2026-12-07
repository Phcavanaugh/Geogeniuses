// Optional replacement art. If an artist drops a PNG at the path named in assets/manifest.json,
// it is used instead of the generated sheet. Frame layout must match the manifest.
export async function loadReplacementArt(): Promise<{ terrain?: HTMLCanvasElement; overlay?: HTMLCanvasElement; people?: HTMLCanvasElement; animals?: HTMLCanvasElement; acticons?: HTMLCanvasElement; peopleEras?: HTMLCanvasElement; techtiles?: HTMLCanvasElement; techicons?: HTMLCanvasElement; boats?: HTMLCanvasElement; walls?: HTMLCanvasElement; military?: HTMLCanvasElement }> {
  const out: any = {};
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return out;
    const man = await res.json();
    for (const sheet of man.sheets ?? []) {
      if (!sheet.replaceable || !sheet.file || !sheet.useFile) continue;
      const img = await loadImage('assets/' + sheet.file);
      if (!img) continue;
      // copy into a canvas so the renderer treats it exactly like generated art
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      c.getContext('2d')!.drawImage(img, 0, 0);
      out[sheet.key] = c;
    }
  } catch { /* no manifest: generated art only */ }
  return out;
}
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
}
