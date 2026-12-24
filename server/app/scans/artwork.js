// Makes the printed parts of a CD on the spot: the disc, back cover, tray and booklet.
// MusicBrainz knows the CD pressings of a record and the Cover Art Archive has scans of them.
// Whatever is found is cropped, saved in the database and never fetched again.
import sharp from 'sharp';
import { get } from './fetch.js';
import { keyFor } from '../services/names.js';
import { record } from './records.js';
import { artKinds, keepArt } from '../services/store.js';

// ---------- the disc ----------
// Scans are never perfectly centred. Find the circle whose rim has the strongest radial edge.
export async function findDisc(buf, smallest = 138) {
  const N = 300;
  const { data } = await sharp(buf).resize(N, N, { fit: 'fill' }).flatten({ background: '#fff' }).greyscale().blur(0.8).raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => data[Math.min(N - 1, Math.max(0, Math.round(y))) * N + Math.min(N - 1, Math.max(0, Math.round(x)))];
  const cos = [], sin = [];
  for (let a = 0; a < 72; a++) { cos.push(Math.cos(a * Math.PI / 36)); sin.push(Math.sin(a * Math.PI / 36)); }
  const edge = (cx, cy, r) => {
    let s = 0;
    for (let a = 0; a < 72; a++) {
      const x = cx + cos[a] * (r + 1.5), y = cy + sin[a] * (r + 1.5);
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      s += Math.min(60, Math.abs(at(x, y) - at(cx + cos[a] * (r - 1.5), cy + sin[a] * (r - 1.5))));
    }
    return s;
  };
  let best = { s: -1 };
  const scan = (r0, r1, x0, x1, y0, y1, step) => {
    for (let r = r0; r <= r1; r += step) for (let cx = x0; cx <= x1; cx += step) for (let cy = y0; cy <= y1; cy += step) {
      const s = edge(cx, cy, r);
      if (s > best.s) best = { s, cx, cy, r };
    }
  };
  if (smallest >= 138) scan(138, 150, 144, 156, 144, 156, 1);
  else {
    scan(smallest, 150, 135, 165, 135, 165, 3);
    const { cx, cy, r } = best;
    scan(r - 3, Math.min(150, r + 3), cx - 3, cx + 3, cy - 3, cy + 3, 1);
  }
  // a pressed CD also has an edge around its centre hole (15 of 120 mm)
  let hole = 0;
  for (let r = best.r * 0.09; r <= best.r * 0.2; r += 0.5) hole = Math.max(hole, edge(best.cx, best.cy, r));
  return { cx: best.cx / N, cy: best.cy / N, r: best.r / N, rim: best.s / 72, hole: hole / 72 };
}
// Map the circle that was found onto the whole output square.
export async function cropDisc(buf, c) {
  const m = await sharp(buf).metadata();
  const pad = 200, rx = c.r * m.width, ry = c.r * m.height;
  const wide = await sharp(buf).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).toBuffer();
  return sharp(wide)
    .extract({ left: Math.round(c.cx * m.width - rx) + pad, top: Math.round(c.cy * m.height - ry) + pad, width: Math.round(rx * 2), height: Math.round(ry * 2) })
    .resize(1024, 1024, { fit: 'fill' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}

// ---------- finding scans ----------
const link = (i, size) => (i.thumbnails[size] ?? i.thumbnails.large ?? i.image).replace('http:', 'https:');
const is = (i, type) => i.types?.includes(type);

async function pressings(artist, title) {
  const { cds } = await record(artist, title);
  let missed = 0;
  const scans = await Promise.all(cds.map((id) => get(`https://coverartarchive.org/release/${id}`, { tries: 2, timeout: 12000 }).then((b) => JSON.parse(b).images, (e) => { if (e.status !== 404) missed++; return []; })));
  return { scans: scans.filter((s) => s.length), missed };
}

const makers = {
  async disc(scans) {
    let best = null;
    for (const i of scans.flat().filter((x) => x.types?.length === 1 && is(x, 'Medium')).slice(0, 5)) {
      const small = await get(link(i, '500'), { tries: 1 }).catch(() => null);
      const m = small && await sharp(small).metadata();
      if (!m || Math.abs(m.width / m.height - 1) > 0.06) continue;
      const c = await findDisc(small, 108);
      if (c.rim < 14 || c.hole < 8) continue;
      if (!best || c.rim + c.hole > best.rim + best.hole) best = { ...c, url: link(i, '1200') };
      if (c.rim > 30 && c.hole > 16) break;
    }
    return best && cropDisc(await get(best.url), best);
  },
  // The inlay card is 151 x 118 mm with its two folded spines, 138 x 118 without.
  back: (scans) => inlay(scans.flatMap((s) => s.filter((i) => is(i, 'Back') && !is(i, 'Front')))),
  tray: (scans) => inlay(scans.flatMap((s) => s.filter((i) => is(i, 'Tray') && !is(i, 'Medium')))),
  // What shows inside the open lid: a booklet page. Spreads are cut in half.
  async booklet(scans) {
    const pages = [...scans].sort((a, b) => b.filter((i) => is(i, 'Booklet')).length - a.filter((i) => is(i, 'Booklet')).length)[0]?.filter((i) => is(i, 'Booklet')) ?? [];
    for (const i of [pages.at(-1), pages[0], pages[1]].filter(Boolean)) {
      const buf = await get(link(i, '1200'), { tries: 2 }).catch(() => null);
      const m = buf && await sharp(buf).metadata();
      if (!m) continue;
      const wide = m.width / m.height;
      if (Math.abs(wide - 1) < 0.12) return sharp(buf).resize(1024, 1024, { fit: 'fill' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      if (Math.abs(wide - 2) < 0.2) return sharp(buf).extract({ left: 0, top: 0, width: Math.floor(m.width / 2), height: m.height }).resize(1024, 1024, { fit: 'fill' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
    }
    return null;
  },
};
async function inlay(list) {
  for (const i of list.slice(0, 4)) {
    const buf = await get(link(i, '1200'), { tries: 2 }).catch(() => null);
    const m = buf && await sharp(buf).metadata();
    if (!m) continue;
    const wide = m.width / m.height, spine = Math.round(m.width * 6.5 / 151);
    if (wide < 1.1 || wide > 1.36) continue;
    const card = wide > 1.225 ? sharp(buf).extract({ left: spine, top: 0, width: m.width - 2 * spine, height: m.height }) : sharp(buf);
    return card.resize(1024, 876, { fit: 'fill' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  }
  return null;
}

// ---------- one job per record ----------
export const KINDS = Object.keys(makers);
const jobs = new Map(), failedAt = new Map();

async function make(key, artist, title, missing) {
  const { scans, missed } = await pressings(artist, title);
  for (const kind of missing) {
    try {
      const jpg = await makers[kind](scans);
      if (jpg || !missed) keepArt(key, kind, jpg);
    } catch (e) { console.warn(`[artwork] ${kind} for ${title}: ${e.message}`); }
  }
}

// What there is right now, and whether more is on its way.
export function artwork(artist, title) {
  const key = keyFor(artist, title), have = artKinds(key), missing = KINDS.filter((k) => !(k in have));
  if (missing.length && !jobs.has(key) && Date.now() - (failedAt.get(key) ?? 0) > 60_000) {
    jobs.set(key, make(key, artist, title, missing).catch((e) => { console.warn(`[artwork] ${title}: ${e.message}`); }).finally(() => {
      jobs.delete(key);
      if (KINDS.some((k) => !(k in artKinds(key)))) failedAt.set(key, Date.now());
    }));
  }
  return { found: KINDS.filter((k) => have[k]), making: jobs.has(key) };
}
