// What is written on the room can be read while the room changes. Time goes on in steps (solids.js), and what fades by itself in the page goes on with it. After every step
// the colour of every text is held against what is drawn behind it, in pieces as wide as a short word. That needs the pictures, so here they are drawn, but small.
import assert from 'node:assert/strict';
import { contrast } from '../src/lib/colour.ts';
import { suite } from './device.js';
import { TALL, first } from './motion.js';

const STEP = 1 / 20, READ = 2, TEXTS = '.back, .mark, .top-right a, #b-title, #b-artist, #s-title, #s-artist, .panes button, #tracks span, .line, .credit p, #t-title, #eject, output';
// In the page: chooses a look, and lets time go by while it writes down what every text looks like and what is behind it.
const reader = async ([STEP, TEXTS]) => {
  const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]), { hold, stage } = __cd, { clientWidth: w, clientHeight: h } = stage.renderer.domElement, known = new WeakSet();
  const paper = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true }), room = paper(w, h), dot = paper(1, 1);
  const solid = (v) => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = v; dot.fillRect(0, 0, 1, 1); const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const fades = () => { void document.body.offsetWidth; for (const a of document.getAnimations()) if (!known.has(a)) { known.add(a); a.pause(); a.currentTime = 0; } else if (a.playState === 'paused') { a.currentTime += STEP * 1000; if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish(); } };
  stage.dpr = 0.2; stage.resize(w, h); stage.mirror = () => {};
  window.wear = (code) => tryOn(readLook(code));
  window.settle = () => { hold.go(2.5); for (let i = 0; i < 20; i++) fades(); };
  window.reads = (seconds) => {
    const pieces = [...document.querySelectorAll(TEXTS)].filter((el) => el.checkVisibility({ visibilityProperty: true }) && el.textContent.trim()).flatMap((el) => {
      const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(), n = Math.ceil(b.width / 60);
      return b.top < 0 || b.bottom > h ? [] : Array.from({ length: n }, (_, i) => ({ name: `${el.textContent.trim().slice(0, 24)}, ${i + 1} of ${n}`, el, at: [b.x + (b.width * i) / n, b.y, b.width / n, b.height], film: [] }));
    });
    for (let t = 0; t < seconds; t += STEP) {
      window.__noDraw = t > 0; hold.go(1 / 120); window.__noDraw = true; hold.go(STEP - 1 / 120); fades(); // in the first one a picture is taken of the room that was
      window.__noDraw = false; stage.stir(); stage.render(); window.__noDraw = true; room.drawImage(stage.renderer.domElement, 0, 0, w, h);
      for (const { el, at, film } of pieces) { const { data } = room.getImageData(...at), on = [0, 0, 0]; data.forEach((v, i) => { if (i % 4 < 3) on[i % 4] += (v * 4) / data.length; }); film.push({ on, is: solid(getComputedStyle(el).color) }); }
    }
    return pieces.map(({ name, film }) => ({ name, film }));
  };
};
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
// Nothing is lost for longer than it takes the room to go by, and, unless the room changes more than once, everything has its new colour at the same moment.
function readable(films, why, once = true) {
  assert.ok(films.length > 5, why);
  const turns = films.map(({ name, film }) => {
    const read = film.map(({ on, is: [r, g, b, a] }) => contrast(hex(on), hex([r, g, b].map((v, k) => v * a + on[k] * (1 - a))))), lost = read.filter((c) => c < READ).length * STEP, [from, to] = [film[0].is[1], film.at(-1).is[1]];
    assert.ok(lost < 0.16, `${why}: “${name}” can’t be read for ${lost.toFixed(2)} s: ${read.map((c) => c.toFixed(1)).join(' ')}`); assert.ok(read.at(-1) >= READ && read[0] >= READ, `${why}: “${name}”`);
    return film.findIndex(({ is }) => Math.abs(is[1] - from) > Math.abs(to - from) / 2);
  });
  if (once) assert.equal(new Set(turns).size, 1, `${why}: they turn at ${[...new Set(turns)].map((n) => (n * STEP).toFixed(2)).join(', ')} s`);
}
const held = async (on, how) => {
  const a = await on({ calm: false, first, ...how }), { page } = a; await page.waitForFunction(() => window.__cd?.hold);
  await page.route('**/api/lyrics?*', (r) => r.fulfill({ json: { kind: 'lines', source: 'LRCLIB', lang: 'en', lines: ['Your records are here', 'Your eyes are on my wall', 'Your teeth are over there', 'But I am still no one'].map((text, i) => ({ text, start: i * 60, end: i * 60 + 60 })) } }));
  await page.evaluate(() => does.go(4)); await page.evaluate(reader, [STEP, TEXTS]);
  await page.evaluate(async () => { wear('walnut'); settle(); await does.load(0); settle(); }); return a;
};

suite('words', (it) => [
  it('beside the player, with the lyrics, also when the look is changed again halfway', async ({ on }) => {
    const { page } = await held(on, { viewport: { width: 1000, height: 640 } });
    await page.getByRole('button', { name: 'Lyrics' }).click(); await page.locator('.line').first().waitFor(); await page.evaluate(() => settle());
    readable(await page.evaluate(() => { wear('studio'); return reads(1.2); }), 'another look');
    readable(await page.evaluate(() => { settle(); wear('night'); const one = reads(0.5); wear('walnut'); reads(1.2).forEach(({ film }, i) => one[i].film.push(...film)); return one; }), 'and another one halfway', false);
    // from dark letters or light ones to blue ones and to black ones, on rooms with bubbles in them
    for (const look of ['soda', 'walnut', 'bubblegum']) readable(await page.evaluate((look) => { settle(); wear(look); return reads(1.2); }, look), `to ${look}`);
  }),
  it('a room that only takes the colour of a disc', async ({ on }) => {
    const { page } = await held(on, { viewport: { width: 1000, height: 640 } });
    readable(await page.evaluate(() => { wear('studio'); settle(); __cd.room('#f0c840', 0); settle(); __cd.room('#120f10'); return reads(1.5); }), 'a dark disc after a light one');
  }),
  it('on a phone, beside the player and on the shelf, and when it was chosen on a page over the room', async ({ on }) => {
    const { page } = await held(on, { viewport: TALL }), ink = (of) => page.evaluate((of) => getComputedStyle(document.querySelector(of)).getPropertyValue('--ink').trim(), of);
    readable(await page.evaluate(() => { wear('studio'); return reads(1.1); }), 'beside the player');
    await page.evaluate(() => { __cd.openShelf(); settle(); }); const [was, page1] = [await ink(':root'), await ink('.store')];
    await page.getByRole('link', { name: 'Store' }).click(); await page.waitForFunction(() => document.querySelector('#store').open); await page.evaluate(() => { __cd.hold.go(0.1); window.__noDraw = false; wear('night'); __cd.hold.go(0.5); window.__noDraw = true; });
    assert.equal(await ink(':root'), was, 'the room is as it was, under the page'); assert.notEqual(await ink('.store'), page1, 'and the page has its new colours');
    await page.click('#store-close'); await page.waitForFunction(() => !document.querySelector('#store').open);
    readable(await page.evaluate(() => reads(1.1)), 'on the shelf, when the page is closed');
  }),
  it('somebody who doesn’t like to see things move has all of it at once', async ({ on }) => {
    const { page } = await on(); await page.click('#load'); await page.waitForFunction(() => document.body.dataset.view === 'playing' && !__cd.S.busy);
    const seen = await page.evaluate(async () => {
      const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]), of = ['.back', '#s-title', '#tracks span', '#t-title', '#eject'].map((q) => getComputedStyle(document.querySelector(q))), out = [];
      tryOn(readLook('walnut')); for (let n = 0; n < 12; n++) { await new Promise(requestAnimationFrame); out.push([__cd.stage.look.code, ...new Set(of.map((s) => s.color))]); } return out;
    });
    assert.ok(seen.every((s) => s.length === 2), `not all alike: ${JSON.stringify(seen)}`); assert.ok(seen.filter(([look, ink]) => look === 'walnut' && ink !== seen.at(-1)[1]).length < 4, JSON.stringify(seen));
  }),
], 150_000);
