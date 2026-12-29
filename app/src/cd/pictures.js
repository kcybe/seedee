// Pictures are decoded on threads of their own: a cover that turns up while the shelf moves would hold up the
// frame otherwise. There are several, as the shelf wants twenty covers at once when it opens, and they are there while there are pictures to decode.
import { at, keptFile, link, nameOf } from '../lib/server.ts';
import { decode } from './decode.js';

// What a picture takes counts by its size: as much as four of the half covers the shelf asks for, for a whole one. So many are decoded at once as take what one whole one does,
// and there are never more than AHEAD, decoded or on the way to it, before the first is `taken`: how fast they are put on the card is another matter (turns.js).
const HALF = 600, WHOLE = 4, AHEAD = 4 * WHOLE, IDLE = 3000, THREADS = Math.max(1, Math.min(WHOLE, (navigator.hardwareConcurrency || 2) - 1));
const line = [], idle = [];
let working = 0, out = 0, threads = 0, timer = 0, apart = true, halves = true; // `halves`: as far as we know the server has them. One from before that sends whole ones
const weigh = ({ width, height }) => (Math.min(width, height) > HALF * 1.1 ? WHOLE : 1);

function hire() { threads++; return new Worker(new URL('./pictures.worker.js', import.meta.url), { type: 'module' }); }
const work = (file, square) => (!apart ? decode(file, square) : new Promise((ok, no) => {
  const w = idle.pop() ?? hire();
  w.onmessage = ({ data: { image, error } }) => { idle.push(w); if (image) ok(image); else no(new Error(error)); };
  w.onerror = () => { apart = false; threads--; w.terminate(); decode(file, square).then(ok, no); }; // it can't run here: do its work ourselves
  w.postMessage({ file, square });
}));
const load = (file, square, much) => new Promise((ok, no) => { line.push({ file, square, much, ok, no }); go(); });
function go() {
  clearTimeout(timer);
  for (let next; (next = line[0]);) {
    const { file, square, ok, no } = next, much = halves ? next.much : WHOLE;
    if ((working && working + much > WHOLE) || (out && out + much > AHEAD) || (apart && !idle.length && threads >= THREADS)) break;
    line.shift(); working += much; out += much;
    work(file, square).then((image) => { image.much = weigh(image); out += image.much - much; if (image.much > much) halves = false; ok(image); }, (e) => { out -= much; no(e); }).finally(() => { working -= much; go(); });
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
export async function loadPicture(url, square, px = Infinity) {
  const file = await keptFile(url), half = px <= HALF && !file;
  if (!file && !link.now.up && nameOf(url).startsWith('/api/')) throw new Error('There is no server to ask for this picture');
  return load(file ?? await fetched(new URL(half ? halfOf(url) : url, location.href).href), square, half ? 1 : WHOLE);
}
// It is wanted soon: the browser has it by then.
export async function fetchAhead(url) { if (link.now.up && !await keptFile(url)) await fetched(new URL(url, location.href).href).catch(() => {}); }
