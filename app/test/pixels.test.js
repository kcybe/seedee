import assert from 'node:assert/strict';
import test from 'node:test';
import { Pace, byProcessor, maybeProcessor } from '../src/cd/pace.js';
import { block, tiny } from '../src/cd/pixels.js';
import { STEPS } from '../src/lib/pixels.ts';
import { suite } from './device.js';
import { there } from './steps.js';

test('each step has bigger pixels than the one before, on every window and screen', () => {
  for (const [w, h] of [[1280, 820], [390, 844], [320, 480], [2560, 1440], [900, 300]]) for (const ratio of [1, 1.25, 1.5, 2, 3]) {
    const all = STEPS.map((step) => block(step, w, h, ratio, STEPS));
    all.forEach((b, i) => assert.ok(Number.isInteger(b) && b > (all[i - 1] ?? 1), `${w}x${h}@${ratio}: ${all}`));
  }
  assert.deepEqual(STEPS.map((step) => block(step, 1280, 820, 1, STEPS)), STEPS);
});

test('the small letters are there for all that the big ones are, and accents are left out', () => {
  assert.deepEqual(tiny('Été'), tiny('ETE')); assert.equal(tiny('A B').length, tiny('A').length + 2 + tiny('B').length);
  for (let c = 33; c < 94; c++) assert.ok(tiny(String.fromCharCode(c)).length > 1, String.fromCharCode(c));
});

// ---------- by itself ----------
// Pictures that take `each` milliseconds, for so long. Says after how long it is too slow.
function run(pace, from, each, ms, { seen = true, draws = () => true, rest = 0 } = {}) {
  for (let t = from; t < from + ms; t += each) if (pace.tooSlow(t, seen, draws(t), rest)) return t - from;
  return null;
}
test('a computer is too slow only once drawing by itself is, and that has been so for a while', () => {
  let looked = 0; const drawing = (ms) => new Pace(() => (looked++, ms));
  assert.equal(run(drawing(300), 0, 16, 60_000), null); assert.equal(looked, 0, 'where pictures come in time nothing is tried');
  const slow = drawing(300), after = run(slow, 0, 300, 60_000); assert.ok(after >= 3500 && after < 8000, `after ${after} ms`);
  looked = 0; assert.equal(run(drawing(4), 0, 300, 120_000), null, 'busy with something else'); assert.ok(looked < 6, `and it isn’t tried over and over: ${looked}`);
  assert.equal(run(drawing(300), 0, 300, 3000), null, 'the first seconds are slow everywhere');
  assert.equal(run(drawing(300), 0, 300, 60_000, { seen: false }), null, 'under a page nobody sees it');
  assert.equal(run(drawing(300), 0, 300, 60_000, { draws: () => false }), null, 'nothing was drawn');
  const resting = run(drawing(300), 0, 300, 60_000, { draws: (t) => t % 3000 < 1500 }); assert.ok(resting && resting < 16_000, `a shelf that stands still now and then: ${resting}`);
  looked = 0; assert.equal(run(drawing(300), 0, 50, 60_000, { rest: 40 }), null, 'pictures that weren’t asked for aren’t late'); assert.equal(looked, 0);
  assert.ok(run(drawing(300), 0, 300, 60_000, { rest: 40 }));
  const p = drawing(300); run(p, 0, 16, 5000); p.tooSlow(90_000, true, true); assert.equal(run(p, 90_016, 16, 5000), null, 'a window that was in the background');
});
test('a processor that draws is known by its name', () => {
  const gl = (name, info = true) => ({ RENDERER: 1, getExtension: () => info && { UNMASKED_RENDERER_WEBGL: 2 }, getParameter: (n) => (n === 2 ? name : 'WebKit WebGL') });
  for (const name of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 17.0.6, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Apple Software Renderer']) assert.ok(byProcessor(gl(name)), name);
  for (const name of ['Apple GPU', 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)']) assert.ok(!byProcessor(gl(name)), name);
  const wide = (line, point) => ({ ALIASED_LINE_WIDTH_RANGE: 1, ALIASED_POINT_SIZE_RANGE: 2, getParameter: (n) => [1, n === 1 ? line : point] });
  assert.deepEqual([wide(255, 255), wide(7.375, 255), wide(1, 511), wide(1, 1024)].map(maybeProcessor), [true, false, false, false]);
  assert.ok(!byProcessor(gl('llvmpipe', false)) && !byProcessor({ getExtension() { throw new Error('gone'); } }));
});

// ---------- in the app ----------
const now = (a) => a.page.evaluate(() => { const c = document.querySelector('#stage'), { stage } = __cd; return { block: stage.block, wide: c.width, tall: c.height, shown: [parseFloat(c.style.width), parseFloat(c.style.height)], how: c.style.imageRendering, kept: localStorage.getItem('seedee.pixels') }; });
const drawn = (a, on) => a.page.waitForFunction((on) => __cd.stage.block > 1 === on, on);
const again = async (a) => { await a.page.reload(); await there(a); };
const slider = (a) => a.page.getByRole('slider', { name: 'Size of the pixels' });
// The app as it is on a computer whose processor draws. Here it really does, on a small window.
const byHand = `window.__noDraw = false; { const p = WebGL2RenderingContext.prototype, f = p.getParameter; p.getParameter = function (n) { const v = f.call(this, n); return n === 37446 ? 'llvmpipe (LLVM 17.0.6, 256 bits)' : v; }; }`;

suite('pixels', (it) => [
  it('the slider works without an account and with the keyboard, says each step, and stays as it was left', async ({ on }) => {
    const a = await on({ viewport: { width: 380, height: 700 } }), { page } = a;
    await page.getByRole('button', { name: 'Pixels' }).click();
    const s = slider(a); assert.equal(await s.evaluate((el) => el === document.activeElement), true);
    const said = [await s.getAttribute('aria-valuetext')], steps = [];
    for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); said.push(await s.getAttribute('aria-valuetext')); steps.push((await now(a)).block); }
    assert.deepEqual(said, ['Off', 'Small', 'Medium', 'Large', 'Huge']); assert.ok(steps.every((b, i) => b > (steps[i - 1] ?? 1)), String(steps));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.pixels-card').getBoundingClientRect().right <= innerWidth), true);
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#pixels').evaluate((d) => d.open), false);
    const large = await now(a); assert.equal(large.kept, '4'); await again(a); assert.deepEqual(await now(a), large);
    await page.getByRole('button', { name: 'Pixels' }).click(); await page.keyboard.press('Home'); await page.locator('#pixels').getByRole('button', { name: 'Close', exact: true }).click();
    const off = await now(a); assert.deepEqual([off.block, off.wide, off.tall, off.how, off.kept], [1, 380, 700, '', '1']);
  }),
  it('every pixel is a whole number of those of the screen, and they cover the window', async ({ on }) => {
    const a = await on({ viewport: { width: 901, height: 607 }, first: `Object.defineProperty(window, 'devicePixelRatio', { value: 1.5 });` });
    for (const step of STEPS) {
      await a.page.evaluate(async (step) => (await import('/src/lib/pixels.ts')).pixelate(step), step);
      const { block, wide, tall, shown: [w, h], how } = await now(a);
      assert.equal(how, 'pixelated'); assert.ok(Math.abs((w * 1.5) / wide - block) < 0.01 && Math.abs((h * 1.5) / tall - block) < 0.01, `${step}: ${w * 1.5} over ${wide} is not ${block}`); assert.ok(w >= 901 && h >= 607 && w < 901 + block && h < 607 + block);
    }
  }),
  it('with an account it is found under the looks, and it is kept on the device', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    await a.page.getByRole('button', { name: 'Pixels Off' }).click(); await a.closed(); await slider(a).press('End'); assert.equal((await now(a)).block > 1, true);
    assert.equal((await now(await on({ as: ada }))).block, 1);
  }),
  it('where the processor draws there are pixels from the start, which is said once with a way back that is never overruled', async ({ on }) => {
    const small = { width: 320, height: 240 }, a = await on({ viewport: small, first: byHand }), { page } = a, note = page.locator('#room-note[data-on]');
    await note.getByText('Drawn in pixels').waitFor(); const first = await now(a); assert.ok(first.block > 1 && first.kept === null, JSON.stringify(first));
    await again(a); await drawn(a, true); await page.waitForTimeout(500); assert.equal(await note.count(), 0);
    await page.evaluate(() => localStorage.removeItem('seedee.slow')); await again(a);
    await note.getByRole('button', { name: 'Change' }).click(); await page.getByText('this device draws slowly').waitFor(); await slider(a).press('Home'); await drawn(a, false);
    await again(a); await page.waitForTimeout(500); assert.deepEqual([(await now(a)).block, (await now(a)).kept], [1, '1']);
  }),
  it('what was too slow twice begins with pixels the next time, for a week, and nonsense that is kept does no harm', async ({ on }) => {
    const a = await on({ viewport: { width: 320, height: 240 }, first: `window.__noDraw = false; WebGL2RenderingContext.prototype.getExtension = ((f) => function (n) { return n === 'WEBGL_debug_renderer_info' ? null : f.call(this, n); })(WebGL2RenderingContext.prototype.getExtension);` });
    const kept = async (slow, chosen) => { await a.page.evaluate(([slow, chosen]) => { localStorage.setItem('seedee.slow', slow); if (chosen) localStorage.setItem('seedee.pixels', chosen); }, [slow, chosen]); await again(a); return (await now(a)).block > 1; };
    const slow = (times, days) => JSON.stringify({ times, at: Date.now() - days * 864e5, step: 4, told: true });
    assert.deepEqual([await kept(slow(1, 0)), await kept(slow(2, 1)), await kept(slow(5, 8)), await kept('{nonsense')], [false, true, false, false]);
    assert.deepEqual([await kept(slow(2, 1), '1'), await kept('null', '3'), await kept('null', '5')], [false, true, false]);
  }),
  it('up and down the slider nothing is left behind, and a key is pressed where it is drawn', async ({ on }) => {
    const a = await on({ viewport: { width: 320, height: 240 }, first: byHand }); await drawn(a, true);
    const [before, after] = await a.page.evaluate(async () => {
      const { pixelate } = await import('/src/lib/pixels.ts'), { stage } = __cd, { info } = stage.renderer, see = () => ({ ...info.memory, programs: info.programs.length }), out = [];
      for (let i = 0; i < 6; i++) { for (const step of [2, 6, 1]) { pixelate(step); if (step > 1 || i === 0) { stage.frame(); stage.stir(); stage.render(); } } if (i === 0 || i === 5) out.push(see()); }
      pixelate(3); return out;
    });
    assert.deepEqual(after, before);
    const found = await a.page.evaluate(() => { const { stage } = __cd; stage.stir(); stage.render(); const { hits, size } = stage.art; return hits.map((k) => [k.name, stage.keyAt({ x: (k.x / size.x) * 2 * (size.x * stage.block / devicePixelRatio) / stage.w - 1, y: 1 - 2 * ((size.y - k.y) * stage.block / devicePixelRatio) / stage.h })]); });
    assert.ok(found.length > 1 && found.every(([name, hit]) => name === hit), JSON.stringify(found));
  }),
]);
