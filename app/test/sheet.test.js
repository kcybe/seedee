// What is left alone when a picture is drawn has to look as if it had been drawn as well: where nothing stands no edge is smoothed, and between two whole pictures only what moves in the player is drawn.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { settled } from './motion.js';
import { collection } from './steps.js';

const SMALL = { width: 320, height: 240 };
// In the page: what is on the canvas, and how much of it is other than in another picture, by more than one step of 255.
const tools = () => {
  const { stage } = __cd, r = stage.renderer, gl = r.getContext();
  const seen = () => { const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); r.setRenderTarget(null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  const draws = () => { window.__noDraw = false; const did = stage.render(); window.__noDraw = true; return did && seen(); };
  window.whole = () => { stage.stir(); return draws(); };
  window.part = (...what) => { for (const o of what) stage.turn(o); return draws(); };
  // each edge there is
  window.smooth = () => { const o = new __cd.player.group.constructor(); stage.scene.add(o); const b = whole(); o.removeFromParent(); return b; };
  // what the floor shows of it comes with the next whole picture
  window.still = () => { const { mirror } = stage; stage.mirror = () => {}; try { return whole(); } finally { stage.mirror = mirror; } };
  window.off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1) n++; return n; };
};
suite('sheet', (it) => [
  it('edges are smoothed wherever there are any, and what turns is drawn into a picture that stays', async (on) => {
    const a = await settled(on, { viewport: SMALL }), { page } = a; await page.evaluate(tools);
    const wrong = await page.evaluate(async () => {
      const { stage, hold, player } = __cd, { tryOn } = await import('/src/lib/look.ts'), { readLook, codeOf, THEME_IDS } = await import('/src/lib/looks.ts'), { BUILD } = await import('/src/cd/models/index.js'), wrong = [], check = (what, ...n) => { if (n.some(Boolean)) wrong.push(`${what}: ${n}`); };
      check('the shelf', off(whole(), smooth())); __cd.load(3); await hold.ready();
      for (let i = 0; i < 9; i++) { hold.go(0.55); check(`a disc on its way, ${i}`, off(whole(), smooth())); } hold.go(5);
      const looks = Object.keys(BUILD).map((model, i) => [model, codeOf(THEME_IDS[i % THEME_IDS.length], { model })]);
      for (const [model, code] of looks) {
        const look = readLook(code); if (!look) { wrong.push(`no ${code}`); continue; } tryOn(look); hold.go(3); if (player.model !== model) wrong.push(`${player.model} instead of ${model}`);
        whole(); player.update(0); const now = whole(), all = smooth(); let moved = 0, left = 0; // what glows takes the colour of the lamp, which comes with a picture
        for (let i = 0; i < 3; i++) {
          const did = player.update(1 / 60, __cd.deck), said = player.display.update(performance.now() + 9e5 + i * 1000, i, new Float32Array(15).fill(i / 3));
          const parts = part(...(did ? [did > 1 ? player.group : player.platter] : []), ...(said ? [player.display.mesh] : [])); if (parts) { moved += off(parts, now); if (i === 2) left = off(parts, still()); }
        }
        check(model, off(now, all), left > 8 && left); /* a needle may be a hair ahead */ if (!moved) wrong.push(`${model}: nothing moved`);
      }
      return wrong;
    });
    assert.deepEqual(wrong, []);
  }),
  it('where nothing moves the browser isn’t kept busy, and whatever somebody does is followed at once', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, viewport: SMALL, calm: false, first: () => {
      window.__noDraw = false; localStorage.setItem('seedee.pixels', '1'); window.turns = 0; const ask = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => ask((now) => { turns++; f(now); });
    } }), { page } = a;
    await page.evaluate(() => { window.__noDraw = true; window.often = async (ms) => { const was = turns, t = performance.now(); await new Promise((ok) => setTimeout(ok, ms)); return (turns - was) / (performance.now() - t) * 1000; }; });
    await page.waitForFunction(async () => await often(1000) < 14);
    for (const what of [`document.querySelector('#stage').dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 100, bubbles: true }))`, `__cd.stage.stir()`, `__cd.deck.dispatchEvent(new Event('state'))`]) {
      await page.waitForFunction(async () => await often(500) < 14); assert.ok(await page.evaluate(`(async () => { const was = turns; ${what}; await new Promise((ok) => setTimeout(ok, 900)); return turns - was; })()`) > 14, what);
    }
    const { from, to } = await page.evaluate(async () => { const { S } = __cd, from = S.cursor; __cd.focus(S.focus + 1); await new Promise((ok) => setTimeout(ok, 1500)); return { from, to: S.cursor }; }); assert.ok(Math.abs(to - from) > 0.9, `${from} to ${to}`);
  }),
], 180_000);
