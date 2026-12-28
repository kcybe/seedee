// For the tests of the app: it runs in a real browser, each test with a real server of its own. Only
// YouTube and the scans are made up, and nothing is drawn, which keeps it quick without a graphics card.
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';
import { stack } from '../../server/tests/stack.js';
import { launch } from './browser.js';

process.env.SEEDEE_SERVER = 'http://127.0.0.1:9'; // nobody is there: what a closing page still sends must not reach a server that happens to run here
export let home;
let vite, browser; const servers = new Set(); // those that still run
before(async () => {
  [vite, browser] = await Promise.all([
    createServer({ root: path.resolve(import.meta.dirname, '..'), logLevel: 'error', cacheDir: `node_modules/.vite-test/${path.basename(process.argv[1])}`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, proxy: {} } }).then((s) => s.listen()),
    launch(['--autoplay-policy=no-user-gesture-required']),
  ]);
  home = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const page = await browser.newPage(); // the first page is slow to build
  await page.route('**/api/**', (route) => route.abort()); // not to a server that happens to run here
  await page.goto(home); await page.waitForLoadState('networkidle'); await page.close();
});
// A test whose time ran out may wait for the browser for ever, and then nobody but this closes its server, which would keep the file from ending.
after(async () => { await browser?.close(); await vite?.close(); await Promise.all([...servers].map((s) => s.close())); });

// The app on a new device, on the server `s`. `as` is somebody with an account who is signed in there. With the
// `context` of another one it is a second tab on that device. `calm`: somebody who doesn't like to see things move. `first` runs in the page before the app does.
// `apart`: the server has another address than the page, as it has for the window of the app. Nothing is passed on then, which would also turn off what the browser keeps.
async function device(s, { as, at = '/', scans, context, viewport = { width: 900, height: 600 }, calm = true, first, apart = false } = {}) {
  const pass = as && { token: as.token, key: as.key }, place = apart ? s.url : '';
  context ??= await browser.newContext({
    viewport, reducedMotion: calm ? 'reduce' : 'no-preference',
    storageState: { cookies: [], origins: pass ? [{ origin: home, localStorage: [{ name: 'seedee.server', value: JSON.stringify({ place, passes: { [place]: pass } }) }] }] : [] },
  });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__noDraw = true; window.printed = [];
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...at) { window.printed.push(String(t)); return f.call(this, t, ...at); };
  });
  if (first) await page.addInitScript(first);
  let polls = 0;
  if (!apart) await page.route((u) => u.origin === home && u.pathname.startsWith('/api/'), (route) => {
    const u = new URL(route.request().url());
    if (scans && u.pathname.startsWith('/api/art/')) return route.fulfill({ path: path.join(import.meta.dirname, '../public/art/kid-a-disc.jpg') });
    if (scans && u.pathname === '/api/art') return route.fulfill({ json: polls++ ? { making: false, scans: Object.fromEntries(scans.map((k) => [k, `/api/art/${k}`])) } : { making: true, scans: {} } });
    return route.continue({ url: s.url + u.pathname + u.search });
  });
  await page.goto(home + at);
  await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse', null, { timeout: 45_000 }); // on a busy computer the first look takes a while
  return {
    context, page, errors, view: (v) => page.waitForFunction((v) => document.body.dataset.view === v, v), noted: (t) => page.waitForFunction((t) => document.querySelector('#t-note').textContent.startsWith(t), t),
    playing: () => page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 0.1), title: () => page.textContent('#t-title'), upload: () => page.evaluate(() => new URL(__cd.deck.el.src).pathname.split('/').at(-1)), shelf: () => page.evaluate(() => __cd.catalog.map((d) => d.title)),
    front: (title) => page.waitForFunction((t) => document.querySelector('#b-title')?.textContent === t, title), closed: () => page.waitForFunction(() => !document.querySelector('#store').open), at: (path) => page.waitForURL(home + path),
  };
}

// Tests that run side by side. A job gets the server `s`, and `on(how)` to open the app on a new device.
export const suite = (name, jobs, timeout = 90_000) => test(name, { concurrency: 5, timeout }, async (t) => {
  const it = (name, job, env) => t.test(name, async () => {
    const s = await stack({ SEEDEE_ORIGINS: home, ...env }), open = []; servers.add(s);
    try {
      await job({ s, on: async (how) => { const d = await device(s, how); open.push(d); return d; } });
      assert.deepEqual(open.flatMap((d) => d.errors), []);
    } finally { try { await Promise.all(open.map((d) => d.context.close())); } finally { await s.close(); servers.delete(s); } }
  });
  await Promise.all(jobs(it));
});
