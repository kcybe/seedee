// The picture somebody can keep of their year: drawn, so that what they see is what they save.
import { long } from './spans';
import type { Rewind } from './types';
import { LETTERS, SIZE } from './wordmark';

export const WIDTH = 1080, HEIGHT = 1350;
const EDGE = 76, font = (px: number, weight = 600) => `${weight} ${px}px "Instrument Sans Variable", system-ui, sans-serif`;

async function picture(src?: string | null) {
  if (!src) return null;
  // asked for anew: the copy the page has may be one that isn't for drawing with
  return fetch(src, { cache: 'reload' }).then((r) => (r.ok ? r.blob() : Promise.reject())).then(createImageBitmap).catch(() => null);
}

export async function drawCard(canvas: HTMLCanvasElement, r: Rewind, ink: string) {
  const g = canvas.getContext('2d')!, [disc] = r.discs, art = disc!.art ?? (disc!.slug ? `/art/${disc!.slug}.jpg` : null);
  const [cover] = await Promise.all([picture(art), document.fonts.load(font(40)).catch(() => {})]);
  Object.assign(canvas, { width: WIDTH, height: HEIGHT });
  const write = (text: string, x: number, y: number, px: number, { width = WIDTH - 2 * EDGE, soft = false, close = -0.03 } = {}) => {
    g.font = font(px); g.letterSpacing = `${px * close}px`; g.globalAlpha = soft ? 0.72 : 1;
    let line = text;
    while (g.measureText(line).width > width && line.length > 1) line = `${line.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    g.fillText(line, x, y); g.globalAlpha = 1;
  };
  g.fillStyle = disc!.room; g.fillRect(0, 0, WIDTH, HEIGHT);

  g.fillStyle = ink; g.textBaseline = 'alphabetic';
  write(String(r.year), EDGE - 12, 262, 268, { close: -0.065 });
  const wide = 126, small = wide / SIZE.width;
  g.save(); g.translate(WIDTH - EDGE - wide, 74); g.scale(small, small); g.translate(-SIZE.left, -SIZE.top); g.fill(new Path2D(LETTERS), 'evenodd'); g.restore();

  // the record of the year in its case
  const side = 470, top = 352, spine = 56;
  g.save(); g.shadowColor = 'rgb(0 0 0 / .38)'; g.shadowBlur = 60; g.shadowOffsetY = 30; g.fillStyle = '#1b1c1f'; g.beginPath(); g.roundRect(EDGE, top, side + spine + 6, side + 12, 6); g.fill(); g.restore();
  const plastic = g.createLinearGradient(EDGE, 0, EDGE + spine, 0);
  for (const [at, c] of [[0, '#2b2c30'], [0.1, '#17181a'], [0.8, '#17181a'], [0.9, '#34363b'], [1, '#1b1c1f']] as const) plastic.addColorStop(at, c);
  g.fillStyle = plastic; g.fillRect(EDGE + 2, top + 2, spine - 2, side + 8);
  if (cover) { const s = Math.min(cover.width, cover.height); g.drawImage(cover, (cover.width - s) / 2, (cover.height - s) / 2, s, s, EDGE + spine, top + 6, side, side); }
  else { g.fillStyle = '#77777f'; g.fillRect(EDGE + spine, top + 6, side, side); }
  const shine = g.createLinearGradient(EDGE, top, EDGE + side * 0.62, top + side * 0.3);
  shine.addColorStop(0, 'rgb(255 255 255 / .2)'); shine.addColorStop(0.995, 'rgb(255 255 255 / .05)'); shine.addColorStop(1, 'rgb(255 255 255 / 0)');
  g.fillStyle = shine; g.fillRect(EDGE, top, side + spine + 6, side + 12);

  const x = EDGE + side + spine + 58, w = WIDTH - x - EDGE;
  g.fillStyle = ink;
  const [amount, unit] = r.ms < 36e5 * 100 ? [long(r.ms).split(' hr')[0]!, 'hours'] : [Math.round(r.ms / 36e5).toLocaleString('en'), 'hours'];
  ([[amount, unit], [r.artistCount.toLocaleString('en'), 'artists'], [r.songCount.toLocaleString('en'), 'songs']] as const).forEach(([n, what], i) => {
    const y = top + 82 + i * 164;
    write(n, x - 4, y, 96, { width: w, close: -0.05 }); write(what, x, y + 42, 32, { width: w, soft: true, close: -0.015 });
  });

  const column = (WIDTH - 2 * EDGE - 48) / 2;
  ([['Artists', r.artists.map((a) => a.name)], ['Songs', r.songs.map((s) => s.pick!.title)]] as const).forEach(([title, list], i) => {
    const at = EDGE + i * (column + 48);
    write(title, at, 946, 30, { soft: true, close: -0.015 });
    list.slice(0, 5).forEach((name, n) => write(name, at, 1006 + n * 61, 44, { width: column }));
  });
}

// The system's own way to send or keep a picture where a page can't just download one: phones, and the app
// (which on a Mac turns downloads away).
export async function saveCard(canvas: HTMLCanvasElement, year: number, shares: boolean) {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png')), name = `seedee-rewind-${year}.png`;
  if (!blob) throw new Error('The picture couldn’t be made. Try again.');
  const file = new File([blob], name, { type: 'image/png' });
  if (shares && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).then(() => true, (e: Error) => { if (e.name !== 'AbortError') throw e; return false; });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return true;
}
