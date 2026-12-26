import { decode, taken } from './decode.js';

new OffscreenCanvas(1, 1).getContext('2d').fillRect(0, 0, 1, 1); // an older WebKit can't: the page hears of it, and decodes itself

// Pixels and not an ImageBitmap: WebKit on Linux hands that over before it is finished, and other things show in it.
onmessage = async ({ data: { id, from, square, taken: used } }) => {
  if (used) return taken();
  try { const image = await decode(from, square); postMessage({ id, image }, [image.data.buffer]); } catch (e) { postMessage({ id, error: String(e) }); }
};
