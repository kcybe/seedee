// The PNGs in brand/png and every icon of the app, from the SVGs beside this folder: `node brand/draw/pictures.mjs`.
// It needs `npm ci` in app/ and a Chromium, as the app's tests do.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { launch } from '../../app/test/browser.js';

const BRAND = path.resolve(import.meta.dirname, '..'), APP = path.resolve(BRAND, '../app'), PINK = '#ff4aa2';
const b = await launch(), svg = (name) => fs.readFile(path.join(BRAND, `${name}.svg`), 'utf8');
/** One drawing in the middle of a picture. `fill` is how much of the width it takes, `behind` the colour around it, if any. */
async function picture(name, to, w, { h = w, fill = 1, behind = 'transparent' } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<style>body{margin:0;height:100vh;display:grid;place-items:center;background:${behind}}svg{display:block;width:${w * fill}px;height:auto}</style>${await svg(name)}`);
  await p.screenshot({ path: to, omitBackground: behind === 'transparent' }); await p.close();
}
const png = (f) => path.join(BRAND, 'png', f), icon = (f) => path.join(APP, 'public/icons', f), GRID = 824 / 1024; // a Mac's icons leave this much of their square empty
await fs.mkdir(png('.'), { recursive: true });
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'seedee-icons-')), source = path.join(tmp, 'icon.png');
for (const [name, to, w, more] of [
  ['logo', png('logo.png'), 1328, { h: 1180 }], ['logo-outline', png('logo-outline.png'), 1408, { h: 1260 }],
  ['icon', png('icon-1024.png'), 1024], ['icon', png('icon-512.png'), 512], ['icon-square', png('icon-square-1024.png'), 1024],
  ['icon', icon('app-192.png'), 192, { fill: GRID }], ['icon', icon('app-512.png'), 512, { fill: GRID }], ['icon-square', icon('apple-180.png'), 180],
  ['icon-square', icon('mask-512.png'), 512, { fill: 0.86, behind: PINK }], // a phone may cut it to a circle
  ['icon', source, 1024, { fill: GRID }],
]) await picture(name, to, w, more);
await fs.copyFile(path.join(BRAND, 'icon.svg'), icon('icon.svg'));
const tray = (f) => path.join(APP, 'src-tauri/tray', f);
await fs.mkdir(tray('.'), { recursive: true });
await picture('tray', tray('icon.png'), 48); await picture('tray-template', tray('template.png'), 44);
await b.close();
execFileSync('npx', ['tauri', 'icon', source, '--output', path.join(tmp, 'all')], { cwd: APP, stdio: 'ignore' });
const icons = path.join(APP, 'src-tauri/icons'); for (const f of await fs.readdir(icons)) await fs.copyFile(path.join(tmp, 'all', f), path.join(icons, f));
await fs.rm(tmp, { recursive: true });
