// Passes a song's audio through to the page. The page can then draw its spectrum without CORS
// trouble and never holds an address that expires. Range requests go straight through, so
// seeking works.
import { Readable } from 'node:stream';
import { openAudio } from './open.js';

const PASSED = ['content-type', 'content-length', 'content-range', 'last-modified', 'etag'];

// `resolve` is what openAudio asks for an address. `left(stop)` calls stop when the listener is gone.
// Returns { status, headers, body }, or null if nobody is listening any more.
export async function proxyAudio({ method, range }, resolve, left) {
  const gone = new AbortController();
  left(() => gone.abort());
  const r = await openAudio(resolve, { range: method === 'GET' && range, gone: gone.signal });
  if (!r) return null;
  const headers = { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
  for (const h of PASSED) if (r.headers.has(h)) headers[h] = r.headers.get(h);
  if (method === 'HEAD' || !r.body) { await r.body?.cancel(); return { status: r.status, headers, body: null }; }
  const body = Readable.fromWeb(r.body);
  body.on('error', () => {}); // a listener who skips the song closes the connection halfway
  return { status: r.status, headers, body };
}
