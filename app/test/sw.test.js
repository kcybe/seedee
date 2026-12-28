// The app as it is built for the web, on a phone that kept it: it opens without a connection, and a new version is never held back.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { build, preview } from 'vite';
import { stack } from '../../server/tests/stack.js';
import { launch } from './browser.js';

test('the web page opens and plays without a connection, and a new version comes at once', { timeout: 120_000 }, async () => {
  const root = path.resolve(import.meta.dirname, '..'), outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'seedee-web-'));
  const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); }), home = `http://127.0.0.1:${port}`;
  const [s, browser] = await Promise.all([stack({ SEEDEE_ORIGINS: home }), launch(['--autoplay-policy=no-user-gesture-required']), build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } })]);
  const serve = () => preview({ root, logLevel: 'silent', build: { outDir }, preview: { port, strictPort: true, host: '127.0.0.1', proxy: { '/api': s.url } } });
  const stop = (web) => new Promise((ok) => { web.httpServer.close(ok); web.httpServer.closeAllConnections(); });
  let web = await serve();
  try {
    const ada = await s.member('Ada'), context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', storageState: { cookies: [], origins: [{ origin: home, localStorage: [{ name: 'seedee.server', value: JSON.stringify({ place: '', passes: { '': { token: ada.token, key: ada.key } } }) }] }] } });
    // nothing is drawn: without a graphics card that takes so long that the disc hardly moves. A build has no `__noDraw`.
    await context.addInitScript(() => { for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
    await context.addInitScript(() => { requestAnimationFrame(() => { const { style } = document.documentElement; window.first = ['--room', '--sheet-room', '--heading'].map((k) => style.getPropertyValue(k)); }); });
    await context.addInitScript(() => { window.sounds = 0; const { start } = AudioBufferSourceNode.prototype; AudioBufferSourceNode.prototype.start = function (...at) { window.sounds++; return start.apply(this, at); }; });
    const page = await context.newPage(), errors = [], names = () => page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (n) => [n, (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname)]))));
    page.setDefaultTimeout(30_000); page.on('pageerror', (e) => errors.push(e.message));
    await s.call.as(ada)('/api/shelf', { method: 'POST', body: { id: 'MPREb_okcomp' } });
    await s.call.as(ada)('/api/account/preferences', { method: 'PATCH', body: { look: 'walnut-dffb348' } }); // with the classic player, as its lid is heard too
    await page.goto(`${home}/album/MPREb_okcomp`);
    await page.locator('.album').getByRole('button', { name: 'Keep on this device' }).click();
    await page.waitForFunction(() => document.querySelector('#where')?.textContent.startsWith('On this device'));
    await page.evaluate(() => navigator.serviceWorker.ready);
    const manifest = await (await fetch(`${home}/manifest.webmanifest`)).json();
    for (const { src } of manifest.icons) assert.match((await fetch(home + src)).headers.get('content-type'), /png/);

    await stop(web); s.process.kill(); await s.gone; // no connection at all
    await page.goto(`${home}/album/MPREb_okcomp`);
    await page.locator('.album').getByRole('button', { name: 'Play disc' }).click();
    await page.waitForFunction(() => document.body.dataset.view === 'playing' && document.querySelector('#t-title').textContent === 'Airbag' && Number(document.querySelector('#seek').value) > 0);
    assert.equal(await page.evaluate(() => sounds), 6, 'and it sounds like a disc that goes in');
    // in the look it had, from the first frame on, with the wood and the letters that belong to it
    assert.match((await page.evaluate(() => first)).join(), /^#7b492a,oklch\(.*'Young Serif'/);
    await page.waitForFunction(() => [...document.fonts].some((f) => f.family.includes('Young Serif') && f.status === 'loaded'));
    await page.waitForFunction(() => performance.getEntriesByName(`${location.origin}/looks/surfaces/walnut.webp`)[0]?.responseStatus === 200);
    const kinds = await page.evaluate((all) => Promise.all(all.map((f) => fetch(`/looks/${f}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((i) => i.width > 1, () => false))), ['surfaces/concrete', 'studio', 'daylight', 'walnut', 'jelly', 'concrete', 'night', 'rain', 'soda', 'bubblegum']);
    assert.ok(kinds.every(Boolean), 'and any other can be chosen');
    const before = await names();
    assert.equal(Object.keys(before).length, 1); assert.ok(Object.values(before)[0].length > 10 && !Object.values(before)[0].some((p) => p.startsWith('/api/')), 'the app and nothing else');
    assert.equal(Object.values(before)[0].filter((p) => p.endsWith('.mp3')).length, 9, 'each sound is a file');

    // a new version, as another build
    await fs.writeFile(path.join(outDir, 'index.html'), (await fs.readFile(path.join(outDir, 'index.html'), 'utf8')).replace('</head>', '<meta name="build" content="new" /></head>'));
    await fs.writeFile(path.join(outDir, 'sw.js'), (await fs.readFile(path.join(outDir, 'sw.js'), 'utf8')).replace(/VERSION = '\w+'/, "VERSION = 'new'"));
    web = await serve();
    await page.goto(home); await page.locator('meta[name=build]').waitFor({ state: 'attached' });
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); for (let i = 0; i < 400 && !r.waiting; i++) await new Promise((ok) => setTimeout(ok, 50)); });
    await page.goto('about:blank'); // the last page of the old one closes
    await page.goto(home);
    assert.deepEqual(await page.evaluate(async () => { for (let i = 0; i < 400 && (await caches.keys()).join() !== 'seedee-app-new'; i++) await new Promise((ok) => setTimeout(ok, 50)); return caches.keys(); }), ['seedee-app-new'], 'the old one is gone');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await stop(web); await s.close(); await fs.rm(outDir, { recursive: true, force: true }); }
});
