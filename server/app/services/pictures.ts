// Covers and portraits, passed on from YouTube's image hosts under our own address so the page can use
// them as WebGL textures. They are kept in the server's folder, so they are there without a connection too.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import env from '#start/env';
import type { Disc, Person, Track } from '../types.ts';
import { fail } from './errors.ts';

const HOST = /(^|\.)(googleusercontent|ggpht|ytimg)\.com$/;
const PICTURE = /^image\/(jpeg|png|webp|avif|gif)\b/; // not SVG, which could run scripts on our address
const LIMIT = 12 << 20;
const COVER = 1200, TILE = 480, FACE = 360;

// YouTube Music sends a cover in whatever size the end of its address asks for (512px if it doesn't).
// `-p` crops a picture that isn't square, as portraits often aren't.
export const sized = (u: string, px: number, crop = '') => (/(googleusercontent|ggpht)\.com\//.test(u) ? `${u}=w${px}-h${px}${crop}-l90-rj` : u);
const img = (u: string | null | undefined, px: number, crop?: string) => (u ? `/api/img?u=${encodeURIComponent(sized(u, px, crop))}` : null);
export const portrait = (u: string) => sized(u, FACE, '-p');

export const tile = (d: Disc): Disc => ({ ...d, art: img(d.art, TILE) });
export const face = <T extends Person>(a: T): T => ({ ...a, art: img(a.art, FACE, '-p') });
// A song on a mix has the cover of its own record.
export const sample = (t: Track): Track => (t.on ? { ...t, on: { ...t.on, art: img(t.on.art, TILE) } } : t);
export const cased = <T extends Disc & { tracks?: Track[] }>(a: T): T => ({ ...a, art: img(a.art, COVER), thumb: img(a.art, TILE), ...(a.tracks && { tracks: a.tracks.map(sample) }) });

export async function remotePicture(address: string | null) {
  const u = address && URL.canParse(address) ? new URL(address) : null;
  if (u?.protocol !== 'https:' || u.username || u.password || !HOST.test(u.hostname)) throw fail(400, 'Image address not allowed');
  const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  if (r.ok && PICTURE.test(r.headers.get('content-type') ?? '') && Number(r.headers.get('content-length')) <= LIMIT) return r;
  await r.body?.cancel();
  throw r.ok ? fail(502, 'Not an image') : fail(r.status === 404 ? 404 : 502, `Image host answered ${r.status}`);
}

const DIR = path.join(env.get('SEEDEE_HOME'), 'Pictures');
const fetching = new Map<string, Promise<Buffer>>();
export const typeOf = (b: Buffer) => (b[0] === 0x89 ? 'image/png' : b[0] === 0x47 ? 'image/gif' : b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : b.subarray(4, 8).toString() === 'ftyp' ? 'image/avif' : 'image/jpeg');

async function keep(file: string, body: Buffer) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(`${file}.new`, body); await fs.rename(`${file}.new`, file);
}
// The picture in the folder if it is new enough, or a new one. Two people asking at once share one download.
export async function keptPicture(name: string, days: number, make: () => Promise<Response>): Promise<Buffer> {
  const id = createHash('sha256').update(name).digest('hex'), file = path.join(DIR, id.slice(0, 2), id);
  const at = await fs.stat(file).then((s) => (s.size ? s.mtimeMs : 0), () => 0); // an empty one is what a power cut can leave
  if (at && Date.now() - at < days * 864e5) return fs.readFile(file);
  if (!fetching.has(id)) fetching.set(id, (async () => {
    try {
      const body = Buffer.from(await (await make()).arrayBuffer());
      await keep(file, body).catch(() => {}); // a full disk: it is made again next time
      return body;
    } catch (e) { if (at) return fs.readFile(file); throw e; }
  })().finally(() => fetching.delete(id)));
  return fetching.get(id)!;
}
