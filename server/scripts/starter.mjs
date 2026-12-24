// Makes the disc a new shelf begins with: resources/starter.json, and its pictures in ../app/public/art.
//   SEEDEE_HOME=/tmp/x node scripts/starter.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { cropDisc, findDisc } from '../app/scans/artwork.js';
import { get } from '../app/scans/fetch.js';
import { YouTube } from '../app/services/youtube.js';

const STARTER = [{
  slug: 'kid-a', id: 'MPREb_ob5cslgCNc0', room: '#7f97ad',
  cover: 'https://coverartarchive.org/release-group/e75c0549-ad55-39e3-8025-c72c5d4a3c5d/front-1200',
  discs: ['https://coverartarchive.org/release/18e2b05b-937a-3c25-ac78-07267e6411a0/38657160880-1200.jpg', 'https://coverartarchive.org/release/9046da34-87be-3727-80a9-c1cb0c276113/5554101484-1200.jpg'],
}];
const root = path.resolve(import.meta.dirname, '..'), art = path.join(root, '../app/public/art'), youtube = new YouTube();

const discs = await Promise.all(STARTER.map(async ({ slug, id, room, cover, discs }) => {
  const [a, front, ...scans] = await Promise.all([youtube.album(id), get(cover), ...discs.map((u) => get(u).catch(() => null))]);
  await sharp(front).resize(1024, 1024, { fit: 'cover' }).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(art, `${slug}.jpg`));
  const found = (await Promise.all(scans.filter(Boolean).map(async (scan) => ({ scan, ...(await findDisc(scan, 108)) })))).sort((x, y) => y.rim + y.hole - x.rim - x.hole)[0];
  if (found) fs.writeFileSync(path.join(art, `${slug}-disc.jpg`), await cropDisc(found.scan, found));
  // each song's own upload first, then others that are the same recording
  const tracks = await Promise.all(a.tracks.map(async (t) => ({ title: t.title, ms: t.ms, x: t.x ?? 0, yt: [...t.yt, ...(await youtube.match({ artist: a.artist, title: t.title, s: t.ms / 1000, explicit: false, not: t.yt })).map((m) => m.id)].slice(0, 4) })));
  return { slug, artist: a.artist, lead: a.lead, title: a.title, year: a.year, room, link: a.link, disc: !!found, tracks };
}));
fs.writeFileSync(path.join(root, 'resources/starter.json'), JSON.stringify(discs, null, 1) + '\n');
for (const d of discs) console.log(d.title, d.disc, d.tracks.map((t) => `${t.title}: ${t.yt.length}`).join(', '));
