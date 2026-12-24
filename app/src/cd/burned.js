// The cover and the disc of a mix, a radio or a disc somebody burned, which nobody designed. Set in type, on the colour of its room,
// with a disc in the same colour looking in from the corner. The shelf and the store draw it with this.
import { isLovedDisc } from '../../../server/app/services/cd.js';
import { inkFor } from '../lib/colour.ts';

const font = (weight, px) => `${weight} ${px}px "Instrument Sans Variable", sans-serif`;
const ring = (g, x, y, from, to) => { g.beginPath(); g.arc(x, y, to, 0, Math.PI * 2); g.arc(x, y, from, 0, Math.PI * 2, true); g.fill(); };
// the disc of loved songs has a heart where the others have their day
const HEART = 'M12 20.2C7.2 16.6 3.2 13.2 3.2 9.1 3.2 6.4 5.3 4.4 7.8 4.4c1.7 0 3.3.9 4.2 2.5.9-1.6 2.5-2.5 4.2-2.5 2.5 0 4.6 2 4.6 4.7 0 4.1-4 7.5-8.8 11.1z'; // as in components/icons.tsx
const heart = (g, x, y, size) => { g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.fill(new Path2D(HEART)); g.restore(); };
// "2026-12-23" in the id, after "mix:" or "burn:"
const dayOf = (a) => new Date(`${a.id.split(':')[1]}T12:00:00`).toLocaleDateString('en', { day: 'numeric', month: 'long' });

// As large as it can be in so many lines.
function lines(g, text, width, most, px) {
  for (; ; px -= 4) {
    g.font = font(600, px); g.letterSpacing = `${-px * 0.04}px`;
    const out = [''];
    for (const w of text.split(' ')) { const more = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (g.measureText(more).width <= width) out[out.length - 1] = more; else out.push(w); }
    if ((out.filter(Boolean).length <= most && out.every((l) => g.measureText(l).width <= width)) || px < 40) return { px, out: out.filter(Boolean) };
  }
}
const canvas = (size) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 1000, size / 1000); return { c, g }; };

export function burnedCover(a, size = 1024) {
  const { c, g } = canvas(size), ink = inkFor(a.room);
  g.fillStyle = a.room; g.fillRect(0, 0, 1000, 1000);
  g.fillStyle = ink;
  g.globalAlpha = 0.09; ring(g, 760, 760, 118, 520);
  g.globalAlpha = 0.07; ring(g, 760, 760, 118, 196);
  g.globalAlpha = 1; g.textBaseline = 'alphabetic';
  const { px, out } = lines(g, a.title, 850, 3, 190);
  out.forEach((l, i) => g.fillText(l, 70, 70 + px * (0.78 + i * 0.96)));
  if (isLovedDisc(a)) heart(g, 48, 790, 180);
  else { g.font = font(500, 44); g.letterSpacing = '-0.4px'; g.fillText(dayOf(a), 74, 930); }
  return c;
}
// What is printed on the disc itself. Its hole and hub are cut out of this.
export function burnedDisc(a, size = 1024) {
  const { c, g } = canvas(size), ink = inkFor(a.room);
  g.fillStyle = a.room; g.fillRect(0, 0, 1000, 1000);
  g.fillStyle = ink; g.globalAlpha = 0.1; ring(g, 500, 500, 0, 190);
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const { px, out } = lines(g, a.title, 560, 1, 104);
  g.fillText(out.join(' '), 500, 232 + px * 0.3, 600);
  if (isLovedDisc(a)) heart(g, 440, 725, 120);
  else { g.font = font(500, 34); g.letterSpacing = '0px'; g.fillText(dayOf(a), 500, 800); }
  return c;
}
