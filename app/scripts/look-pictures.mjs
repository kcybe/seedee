// Takes the pictures of the looks for the settings, and the small ones of the players: node scripts/look-pictures.mjs, in app/, for
// all of them, or with the names of those it is about. The room draws them itself, in a browser. What begins with -- goes to that browser, such as --use-angle=gl-egl.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';
import { stack } from '../../server/tests/stack.js';
import { launch } from '../test/browser.js';

const app = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--'));
process.chdir(app);
const vite = await createServer({ root: app, logLevel: 'error', cacheDir: 'node_modules/.vite-pictures', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }).then((s) => s.listen());
const home = `http://127.0.0.1:${vite.httpServer.address().port}`, s = await stack({ SEEDEE_ORIGINS: home }), browser = await launch(args.filter((a) => a.startsWith('--')));
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, reducedMotion: 'reduce' });
  await page.route((u) => u.origin === home && u.pathname.startsWith('/api/'), (route) => { const u = new URL(route.request().url()); return route.continue({ url: s.url + u.pathname + u.search }); });
  await page.goto(`${home}/sign-in`); // a page over the room, so that it is free
  await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse', null, { timeout: 45_000 });
  // A player is shown in the Studio, made of what it is at its best in, and from a little nearer: `part` is how much of the picture is used.
  const all = await page.evaluate(async () => { const { MODELS, THEME_IDS } = await import('/src/lib/looks.ts'); return [...THEME_IDS.map((id) => ({ id, code: id, to: id, wide: 640, part: 1 })), ...Object.entries(MODELS).map(([id, { finish }]) => ({ id, code: `studio-${id}-${finish}`, to: `models/${id}`, wide: 224, part: 0.74 }))]; });
  const none = only.filter((id) => !all.some((p) => p.id === id)); if (none.length) throw new Error(`There is no look and no player called ${none.join(' or ')}`);
  await fs.mkdir(path.join(app, 'public/looks/models'), { recursive: true });
  for (const { id, code, to, wide, part } of all) {
    if (only.length && !only.includes(id)) continue;
    const url = await page.evaluate(async ([code, wide, part]) => {
      const [{ readLook }, { picture }] = await Promise.all([import('/src/lib/looks.ts'), import('/src/lib/player.ts')]);
      const high = wide * 5 / 8, canvas = Object.assign(document.createElement('canvas'), { width: 640 * 2, height: 400 * 2 }), small = Object.assign(document.createElement('canvas'), { width: wide, height: high });
      await picture(readLook(code), canvas);
      while (!('on' in canvas.dataset)) await new Promise((r) => setTimeout(r, 50));
      const c = small.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 640 * (1 - part), 400 * (1 - part) * 1.12, 1280 * part, 800 * part, 0, 0, wide, high);
      return small.toDataURL('image/webp', 0.84);
    }, [code, wide, part]);
    const file = path.join(app, 'public/looks', `${to}.webp`), picture = Buffer.from(url.split(',')[1], 'base64');
    await fs.writeFile(file, picture); console.log(`${path.relative(app, file)}, ${(picture.length / 1024).toFixed(1)} KB`);
  }
} finally { await browser.close(); await vite.close(); await s.close(); }
