// Pictures are decoded on threads of their own: a cover that turns up while the shelf moves would hold up the
// frame otherwise. There are two, as the shelf wants twenty covers at once when it opens and more of them bring nothing, and they are there while there are pictures to decode.
import { at, keptFile, link, nameOf } from '../lib/server.ts';
import { decode } from './decode.js';

// What a picture takes counts by its size: as much as four of the half covers the shelf asks for, for a whole one. So many are decoded at once as take what one whole one does,
// and there are never more than AHEAD, decoded or on the way to it, before the first is `taken`: how fast they are put on the card is another matter (turns.js).
const HALF = 600, WHOLE = 4, AHEAD = 4 * WHOLE, IDLE = 3000, THREADS = navigator.hardwareConcurrency > 2 ? 2 : 1;
const line = [], idle = [];
let working = 0, out = 0, threads = 0, timer = 0, apart = true, halves = true; // `halves`: as far as we know the server has them. One from before that sends whole ones
const weigh = ({ width, height }) => (Math.min(width, height) > HALF * 1.1 ? WHOLE : 1);

const cant = (w) => { apart = false; threads--; w.terminate(); }; // it can't run here: we do its work ourselves
function hire() {
  const w = new Worker(new URL('./pictures.worker.js', import.meta.url), { type: 'module' }); threads++;
  w.onerror = () => { idle.splice(idle.indexOf(w), 1); cant(w); };
  return w;
}
const work = (file, square) => (!apart ? decode(file, square) : new Promise((ok, no) => {
  const w = idle.pop() ?? hire();
  w.onmessage = ({ data: { image, error } }) => { idle.push(w); if (image) ok(image); else no(new Error(error)); };
  w.onerror = () => { cant(w); decode(file, square).then(ok, no); };
  w.postMessage({ file, square });
}));
const load = (file, square, half, much) => new Promise((ok, no) => { line.push({ file, square, half, much, ok, no }); go(); });
function go() {
  clearTimeout(timer);
  for (let next; (next = line[0]);) {
    const { file, square, half, ok, no } = next, much = half && !halves ? WHOLE : next.much;
    if ((working && working + much > WHOLE) || (out && out + much > AHEAD) || (apart && !idle.length && threads >= THREADS)) break;
    line.shift(); working += much; out += much;
    work(file, square).then((image) => { image.much = weigh(image); out += image.much - much; if (half && image.much > 1) halves = false; ok(image); }, (e) => { out -= much; no(e); }).finally(() => { working -= much; go(); });
  }
  if (!working && threads) timer = setTimeout(() => { for (const w of idle.splice(0)) { w.terminate(); threads--; } }, IDLE);
}
// Its pixels are used, or nobody wants them: there may be another.
export function taken(image) { out -= image.much; go(); }

// In the app the pictures come from another address than the page. One that an <img> showed first is kept without the word that this page may read it, for a month, and
// then can't be had here. Asked for anew, it is kept with that word, and will do for both.
async function fetched(url) {
  const r = await fetch(url).catch(() => fetch(url, { cache: 'reload' }));
  if (!r.ok) throw new Error(`The picture answered ${r.status}`);
  return r.blob();
}
// The same picture half as large, which is enough for the shelf. A server from before there were any doesn't look at that, and sends the whole one. A small one, for the pages, is asked for as they do.
const halfOf = (url) => { const name = nameOf(url); return /^\/api\/img\?u=(own|.*w1200)/.test(name) ? at(`${name}&half`) : url; };
// One that is kept on this device is decoded as the file it is: a window of the app may not fetch the address of one. `px` is how large it is wanted.
export function loadPicture(url, square, px = Infinity) { const key = `${px} ${url}`, early = sooner.get(key); sooner.delete(key); return early ?? pictureOf(url, square, px); }
async function pictureOf(url, square, px) {
  const file = await keptFile(url), here = nameOf(url).startsWith('/api/'), small = px <= HALF && !file && here, from = small ? halfOf(url) : url;
  if (!file && !link.now.up && here) throw new Error('There is no server to ask for this picture');
  return load(file ?? await fetched(new URL(from, location.href).href), square, from !== url, small ? 1 : WHOLE);
}
// Ask for one a moment before there is something to put it on. Whoever does that sees to it that it is loaded right after, or says that none of them will be.
const sooner = new Map();
export function loadSoon(url, square, px) {
  if (sooner.has(`${px} ${url}`)) return; // several discs can have the same cover, and each asks for its own once it is there
  if (apart && threads < THREADS) idle.push(hire()); // it takes as long as a cover until there is one
  const p = pictureOf(url, square, px); p.catch(go); sooner.set(`${px} ${url}`, p);
}
export function noneSoon() { for (const p of sooner.values()) p.then(taken, () => {}); sooner.clear(); }
// It is wanted soon: the browser has it by then.
export async function fetchAhead(url) { if (link.now.up && !await keptFile(url)) await fetched(new URL(url, location.href).href).catch(() => {}); }
