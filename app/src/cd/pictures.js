// Pictures are fetched and decoded on a thread of their own: a cover that turns up while the shelf moves
// would hold up the frame otherwise. The thread is there while there are pictures to get.
import { keptFile, link, nameOf } from '../lib/server.ts';
import { decode, taken as done } from './decode.js';

const waiting = new Map(), IDLE = 3000;
let worker = null, count = 0, idle = 0;
function hire() {
  worker = new Worker(new URL('./pictures.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, image, error } }) => {
    const { ok, no } = waiting.get(id); waiting.delete(id);
    if (image) ok(image); else no(new Error(error));
    if (!waiting.size) idle = setTimeout(() => { worker.terminate(); worker = null; }, IDLE);
  };
  // it can't run here: do its work ourselves
  worker.onerror = () => { load = decode; taken = done; for (const { from, square, ok, no } of waiting.values()) decode(from, square).then(ok, no); waiting.clear(); };
}
let load = (from, square) => new Promise((ok, no) => {
  clearTimeout(idle);
  if (!worker) hire();
  waiting.set(++count, { from, square, ok, no });
  worker.postMessage({ id: count, from, square });
});
// Its pixels are used, or nobody wants them: there may be another.
export let taken = () => worker?.postMessage({ taken: true });
// One that is kept on this device goes over as the file it is: a window of the app may not fetch the address of one.
export async function loadPicture(url, square) {
  const file = await keptFile(url);
  if (!file && !link.now.up && nameOf(url).startsWith('/api/')) throw new Error('There is no server to ask for this picture');
  return load(file ?? new URL(url, location.href).href, square);
}
