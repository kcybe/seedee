// Made-up sources of lyrics and a made-up translator, for the tests: start the server with FAKE_LYRICS set
// to `url`. `answers` says what an address gives ("lrclib.net/api/search"): text, JSON, a status, an address
// to go to instead (a URL), or a function of the question that gives one of those. Nobody knows anything until a test says so.
import http from 'node:http';

export async function services() {
  const state = { answers: {}, asked: [] };
  // Translates by putting the language in front, and pronounces by counting the lines.
  const translator = ({ tl }, body) => {
    const lines = new URLSearchParams(body).get('q').split('\n♪\n');
    return [[...lines.flatMap((l, n) => [[`${n ? '♪\n' : ''}${tl}: ${l}\n`, l]]), [null, null, null, lines.map((l, n) => `sound ${n + 1}`).join(' ♪ ')]], null, 'xx'];
  };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), at = decodeURIComponent(u.pathname.slice(1)), body = Buffer.concat(await Array.fromAsync(req)).toString();
    state.asked.push(at);
    const known = state.answers[at] ?? (at === 'translate.googleapis.com/translate_a/single' ? translator : 404), v = await (typeof known === 'function' ? known(Object.fromEntries(u.searchParams), body) : known);
    if (v instanceof URL) res.writeHead(302, { location: v.href }).end(); else if (typeof v === 'number') res.writeHead(v).end('{}'); else res.writeHead(200).end(typeof v === 'string' ? v : JSON.stringify(v));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return Object.assign(state, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
/** What LRCLIB finds for a song: the one asked for, with these words. */
export const lrclib = (s, words) => ({ track_name, artist_name }) => [{ trackName: track_name, artistName: artist_name, duration: s, ...words }];
