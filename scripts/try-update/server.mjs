// Stands in for GitHub in a try: gives the list and the files offers.mjs made, or lets something go wrong with them.
//   node server.mjs <offers>    for a script in a shell, which says /is/cut to it, and asks /asked how often it was asked for the list
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/** `is` can be changed as it runs: a list of offers.mjs, or `changed` (one byte), `cut` (half of it), `big` or `quiet` for the file. */
export function serve(offers, port = 3397) {
  const files = JSON.parse(fs.readFileSync(path.join(offers, 'files.json'), 'utf8')), it = { is: 'ok', asked: [], since: Date.now(), close: () => { server.closeAllConnections(); return new Promise((ok) => server.close(ok)); } };
  const server = http.createServer((q, r) => {
    const name = decodeURIComponent(q.url.slice(1));
    if (name.startsWith('is/')) { it.is = name.slice(3); it.asked = []; return r.end(); }
    if (name === 'asked') return r.end(String(it.asked.length));
    it.asked.push({ name, after: Date.now() - it.since });
    if (name === 'latest.json') { const list = path.join(offers, `${it.is}.json`); return r.writeHead(200, { 'content-type': 'application/json' }).end(fs.readFileSync(fs.existsSync(list) ? list : path.join(offers, 'ok.json'))); }
    if (!files[name]) return r.writeHead(404).end();
    const bytes = fs.readFileSync(path.join(offers, files[name]));
    if (it.is === 'changed') bytes[bytes.length >> 1] ^= 1;
    if (it.is === 'big') { r.writeHead(200, { 'content-length': 2 ** 30 }); return r.write(bytes.subarray(0, 1 << 20)); }
    r.writeHead(200, { 'content-length': bytes.length });
    if (it.is === 'cut') return r.write(bytes.subarray(0, bytes.length >> 1), () => setTimeout(() => r.destroy(), 300));
    if (it.is === 'quiet') return r.write(bytes.subarray(0, 1000));
    r.end(bytes);
  });
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(it)));
}

if (process.argv[1] === import.meta.filename) await serve(process.argv[2]);
