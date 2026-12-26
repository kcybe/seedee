// A picture the way the graphics card takes it: its pixels, from the bottom up. `square` cuts out the middle
// of one that isn't, as a video's thumbnail isn't. Decoded, a cover takes six megabytes, and three times that
// while it is worked on: so they take turns, and nothing is left for the garbage collector to find later.
// Nor are more than AHEAD of them made before the first is `taken`: how fast they are put on the card is another matter (turns.js).
const AHEAD = 4;
let last = Promise.resolve(), out = 0, room = null;
export function taken() { out = Math.max(0, out - 1); room?.(); }
export async function decode(from, square = false) {
  const file = from instanceof Blob ? from : await fetched(from), mine = last.then(async () => { if (out >= AHEAD) await new Promise((ok) => { room = ok; }); const image = await pixels(file, square); out++; return image; });
  last = mine.catch(() => {});
  return mine;
}
// In the app the pictures come from another address than the page. One that an <img> showed first is kept without the word that this page may read it, for a month, and
// then can't be had here. Asked for anew, it is kept with that word, and will do for both.
async function fetched(url) {
  const r = await fetch(url).catch(() => fetch(url, { cache: 'reload' }));
  if (!r.ok) throw new Error(`The picture answered ${r.status}`);
  return r.blob();
}
async function pixels(file, square) {
  const whole = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const { width, height } = whole, side = Math.min(width, height), cut = square && Math.abs(width - height) >= 8, w = cut ? side : width, h = cut ? side : height;
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, -1, 0, h); g.drawImage(whole, (w - width) >> 1, (h - height) >> 1); whole.close();
  const { data } = g.getImageData(0, 0, w, h);
  c.width = c.height = 0;
  return { data, width: w, height: h };
}
