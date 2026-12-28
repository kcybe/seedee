// A browser with WebGL switched off: the room can't be drawn, and the page says so where it would be. It needs a
// browser of its own, started that way, so it doesn't go through device.js.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { createServer } from 'vite';
import { stack } from '../../server/tests/stack.js';
import { launch } from './browser.js';

process.env.SEEDEE_SERVER = 'http://127.0.0.1:9'; // nobody is there, as in device.js

test('without WebGL the page says why nothing plays, and the rest of it works', { timeout: 90_000 }, async (t) => {
  const vite = await createServer({ root: path.resolve(import.meta.dirname, '..'), logLevel: 'silent', cacheDir: 'node_modules/.vite-test/undrawn', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, proxy: {} } }).then((s) => s.listen());
  const home = `http://127.0.0.1:${vite.httpServer.address().port}`, browser = await launch(['--disable-3d-apis']), s = await stack({ SEEDEE_ORIGINS: home });
  t.after(async () => { await browser.close(); await vite.close(); await s.close(); });
  const { token, key } = await s.member('Ada');
  const context = await browser.newContext({ storageState: { cookies: [], origins: [{ origin: home, localStorage: [{ name: 'seedee.server', value: JSON.stringify({ place: '', passes: { '': { token, key } } }) }] }] } });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(45_000); // the first page is slow to build
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route((u) => u.origin === home && u.pathname.startsWith('/api/'), (route) => { const u = new URL(route.request().url()); return route.continue({ url: s.url + u.pathname + u.search }); });

  const why = page.getByRole('heading', { name: 'Seedee can’t draw its player here' }), room = page.locator('#browse');
  await page.goto(home); await why.waitFor();
  assert.equal(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), false);
  await page.getByText('graphics acceleration').waitFor();
  await page.getByRole('button', { name: 'Try again' }).press('Enter'); await page.waitForLoadState(); await why.waitFor();

  // the pages are all there, and the way back leads to the message
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await page.locator('#page').getByRole('button', { name: /^Play / }).first().click();
  await why.waitFor(); await page.waitForFunction(() => !document.querySelector('#store').open && document.activeElement.id === 'browse');
  assert.equal(await page.locator('#room-note').textContent(), '', 'no error of the drawing library’s');

  // with nothing in the player, what is put in line leads there too
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await page.locator('#page a[href*="/album/"]').first().click();
  await page.locator('#page .buttons').getByRole('button', { name: /in line$/ }).click();
  await page.getByRole('menuitem', { name: 'Play next' }).click();
  await page.waitForURL(`${home}/`); await room.getByRole('button', { name: 'Try again' }).waitFor();
  await page.getByRole('button', { name: 'Your account, Ada' }).click(); await page.getByRole('menuitem', { name: 'Settings' }).click(); await page.getByRole('heading', { name: 'Settings' }).waitFor();

  // who starts in their room gets the same there, and no picture of a room that never comes
  await s.call.as({ token, key })('/api/account/preferences', { method: 'PATCH', body: { startInRoom: true } }); await page.evaluate(() => localStorage.setItem('seedee.still', JSON.stringify({ whose: 'x', key: '1', at: { x: 0, y: 0, w: 9, h: 9, round: 0, W: 9, H: 9 }, page: '#fff', src: 'data:,' })));
  await page.goto(home); await why.waitFor(); await page.waitForFunction(() => !('home' in document.body.dataset) && !document.querySelector('#still')?.checkVisibility()); assert.equal(await page.locator('.lounge').count(), 0); await page.getByRole('link', { name: 'Collection', exact: true }).click(); await page.waitForURL(`${home}/collection`);
  assert.deepEqual(errors, []);
});
