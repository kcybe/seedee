// The page and the server are two programs while developing, with Vite passing what is asked from one to the
// other. The server here is one as it runs for real, in production mode, which only knows its own pages.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createServer, preview } from 'vite';
import { stack } from '../../server/tests/stack.js';

// A request the way a browser makes it, with any Host and Origin, which fetch won't let a script choose.
const ask = (port, headers) => new Promise((ok, no) => {
  const r = http.request({ host: '127.0.0.1', port, path: '/api/sign-up', method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, (res) => { let said = ''; res.on('data', (b) => { said += b; }); res.on('end', () => ok([res.statusCode, said])); });
  r.on('error', no); r.end('{}'); // nobody signs up with that: 422 is the server itself answering
});

test('the development page is let in by whatever address it was opened, and no other page is', { timeout: 60_000 }, async () => {
  const s = await stack({ NODE_ENV: 'production' }), out = await fs.mkdtemp(path.join(os.tmpdir(), 'seedee-preview-'));
  const root = path.resolve(import.meta.dirname, '..'), how = { root, logLevel: 'silent' }, listen = { port: 0, host: '127.0.0.1' };
  process.env.SEEDEE_SERVER = s.url; // vite.config.ts reads it
  await fs.writeFile(path.join(out, 'index.html'), '');
  const served = [];
  try {
    served.push(await (await createServer({ ...how, cacheDir: 'node_modules/.vite-test/proxy', server: { ...listen, hmr: false, watch: null } })).listen());
    served.push(await preview({ ...how, build: { outDir: out }, preview: listen }));
    for (const [n, what] of ['dev', 'preview'].entries()) {
      const { port } = served[n].httpServer.address(), as = async (host, origin) => (await ask(port, { host, ...(origin && { origin }) }))[0];
      for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, `192.168.0.2:${port}`, `[::1]:${port}`]) assert.equal(await as(host, `http://${host}`), 422, `${what}: the page at ${host}`);
      assert.equal(await as(`localhost:${port}`), 422, `${what}: what is no page`);
      for (const origin of ['http://evil.example', 'null', `http://evil.example:${port}`, 'http://192.168.0.3:5188', 'http://localhost:3000']) assert.equal(await as(`192.168.0.2:${port}`, origin), 403, `${what}: ${origin}`);
      assert.equal(await as(`localhost:${port}`, 'http://evil.example'), 403, `${what}: a page from elsewhere posting here`);
      // a website that points its own name at this computer: it would pass for the page, so Vite turns the name away
      const [status, said] = await ask(port, { host: `evil.example:${port}`, origin: `http://evil.example:${port}` });
      assert.deepEqual([status, /Blocked request/.test(said)], [403, true], `${what}: ${said}`);
    }
    assert.match(s.said(), /Turned away a page from http:\/\/evil\.example/);
  } finally {
    await Promise.all(served.map((v) => v.close()));
    await Promise.all([s.close(), fs.rm(out, { recursive: true, force: true })]);
  }
});
