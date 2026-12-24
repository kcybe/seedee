// Takes the pictures of the looks for the account page: node scripts/look-pictures.mjs, in app/. The room draws
// them itself, in a browser. Anything after the name goes to that browser, such as --use-angle=gl-egl.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';
import { stack } from '../../server/tests/stack.js';
import { launch } from '../test/browser.js';

const app = path.resolve(import.meta.dirname, '..');
process.chdir(app);
const vite = await createServer({ root: app, logLevel: 'error', cacheDir: 'node_modules/.vite-pictures', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }).then((s) => s.listen());
const home = `http://127.0.0.1:${vite.httpServer.address().port}`, s = await stack({ SEEDEE_ORIGINS: home }), browser = await launch(process.argv.slice(2));
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, reducedMotion: 'reduce' });
  await page.route((u) => u.origin === home && u.pathname.startsWith('/api/'), (route) => { const u = new URL(route.request().url()); return route.continue({ url: s.url + u.pathname + u.search }); });
  await page.goto(`${home}/sign-in`); // a page over the room, so that it is free
  await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse', null, { timeout: 45_000 });
  const ids = await page.evaluate(async () => (await import('/src/lib/looks.ts')).THEME_IDS);
  for (const id of ids) {
    const url = await page.evaluate(async (id) => {
      const [{ readLook }, { picture }] = await Promise.all([import('/src/lib/looks.ts'), import('/src/lib/player.ts')]);
      const canvas = Object.assign(document.createElement('canvas'), { width: 640 * 2, height: 400 * 2 }), small = Object.assign(document.createElement('canvas'), { width: 640, height: 400 });
      await picture(readLook(id), canvas);
      while (!('on' in canvas.dataset)) await new Promise((r) => setTimeout(r, 50));
      const c = small.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 0, 0, 640, 400);
      return small.toDataURL('image/webp', 0.84);
    }, id);
    const file = path.join(app, 'public/looks', `${id}.webp`), picture = Buffer.from(url.split(',')[1], 'base64');
    await fs.writeFile(file, picture); console.log(`${path.relative(app, file)}, ${Math.round(picture.length / 1024)} KB`);
  }
} finally { await browser.close(); await vite.close(); await s.close(); }
