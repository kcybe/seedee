// What is left alone when a picture is drawn has to look as if it had been drawn as well: where nothing stands no edge is smoothed, and between two whole pictures only what moves in the player is drawn.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { settled } from './motion.js';
import { collection } from './steps.js';
import { OK, furnished, inside, play, there } from './twin.js';

const SMALL = { width: 320, height: 240 };
// In the page: what is on the canvas, and how much of it is other than in another picture, by more than one step of 255.
const tools = () => {
  const { stage } = __cd, r = stage.renderer, gl = r.getContext();
  const seen = () => { const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); r.setRenderTarget(null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  const draws = () => { window.__noDraw = false; const did = stage.render(); window.__noDraw = true; return did && seen(); };
  // one that stays, for a part to be drawn into, and one that is drawn all at once, with each edge there is
  window.whole = () => { stage.sheet.holds(stage); stage.stir(); return draws(); };
  window.smooth = () => { stage.stir(); return draws(); };
  window.part = (...what) => { for (const o of what) stage.turn(o); return draws(); };
  // what the floor shows of it comes with the next whole picture
  window.still = () => { const { mirror } = stage; stage.mirror = () => {}; try { return whole(); } finally { stage.mirror = mirror; } };
  window.off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1) n++; return n; };
};
// The app as somebody sees it, though nothing is drawn, and how often it asks for a picture.
const awake = () => { window.__noDraw = false; localStorage.setItem('seedee.pixels', '1'); window.turns = 0; const ask = window.requestAnimationFrame.bind(window); window.even = window.shown = 0; window.requestAnimationFrame = (f) => ask((now) => { turns++; if (even && now !== shown) { shown = now; even += 1000 / 60; } f(even || now); }); }; // `even`: a clock on which no picture of the screen is ever late
const watching = () => { window.__noDraw = true; window.often = async (ms) => { const was = turns, t = performance.now(); await new Promise((ok) => setTimeout(ok, ms)); return (turns - was) / (performance.now() - t) * 1000; }; };
suite('sheet', (it) => [
  it('edges are smoothed wherever there are any, in a picture that stays as in one that doesn’t', async (on) => {
    const { page } = await settled(on, { viewport: SMALL }); await page.evaluate(tools);
    const wrong = await page.evaluate(async () => {
      const { stage, hold } = __cd, wrong = [], check = (what, ...n) => { if (n.some(Boolean)) wrong.push(`${what}: ${n}`); };
      check('the shelf', off(whole(), smooth())); __cd.load(3); await hold.ready();
      for (let i = 0; i < 9; i++) { hold.go(0.55); check(`a disc on its way, ${i}`, off(whole(), smooth())); } hold.go(8);
      // what smooths is only as large as what is drawn needs, and as large as the window again at once
      const { sheet } = stage, large = () => sheet.fine.width * sheet.fine.height / (sheet.width * sheet.height), all = smooth(); check('large enough', large() !== 1);
      for (let i = 0; i < 2; i++) { sheet.since = -1e4; check('smaller', off(whole(), all)); } if (large() > 0.9) wrong.push(`${large()} of the window for a player in it`); check('large again', off(smooth(), all), large() !== 1);
      sheet.direct = false; check('by way of the sheet', off(smooth(), all)); return wrong;
    });
    assert.deepEqual(wrong, []);
  }),
  ...[0, 1, 2].map((third) => it(`what turns in a player is drawn into a picture that stays, ${third + 1} of 3`, async (on) => {
    const { page } = await settled(on, { viewport: SMALL }); await page.evaluate(tools);
    const wrong = await page.evaluate(async (third) => {
      const { stage, hold, player } = __cd, { tryOn } = await import('/src/lib/look.ts'), { readLook, codeOf, THEME_IDS } = await import('/src/lib/looks.ts'), { BUILD } = await import('/src/cd/models/index.js'), wrong = [], check = (what, ...n) => { if (n.some(Boolean)) wrong.push(`${what}: ${n}`); };
      __cd.load(3); await hold.ready(); hold.go(8);
      const looks = Object.keys(BUILD).map((model, i) => [model, codeOf(THEME_IDS[i % THEME_IDS.length], { model })]).filter((_, i) => i % 3 === third);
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
    }, third);
    assert.deepEqual(wrong, []);
  })),
  it('a window with more dots across than the graphics card takes gets as many as it does', async (on) => {
    const { page } = await settled(on, { viewport: SMALL }); await page.evaluate(tools);
    const { off: n, w, h, made } = await page.evaluate(() => {
      const { stage } = __cd, { domElement: c } = stage.renderer, gl = stage.renderer.getContext(), draws = () => { stage.sheet.holds(stage); return whole(); }; for (const [name, side] of [['drawingBufferWidth', 'width'], ['drawingBufferHeight', 'height']]) Object.defineProperty(gl, name, { get: () => Math.min(200, c[side]), configurable: true });
      window.__noDraw = false; stage.resize(320, 240); window.__noDraw = true; const small = draws(), made = stage.sheet.width; delete gl.drawingBufferWidth; delete gl.drawingBufferHeight; return { off: off(small, draws()), w: c.width, h: c.height, made };
    });
    assert.deepEqual([w, h, made, n], [200, 150, 200, 0]);
  }),
  it('in large pixels the graphics card keeps nothing for smooth edges', async (on) => {
    const { page } = await settled(on, { viewport: SMALL }); await page.evaluate(tools);
    const has = () => page.evaluate(() => [stage.sheet.fine, stage.sheet.flat].filter(Boolean).length); await page.evaluate(() => { window.stage = __cd.stage; whole(); }); assert.equal(await has(), 2);
    await page.evaluate(async () => { (await import('/src/lib/pixels.ts')).pixelate(3); smooth(); }); assert.equal(await has(), 0);
    // a picture of the player for a page has smooth ones all the same
    await page.evaluate(() => { const { w, h } = stage; stage.smoothly(() => { stage.resize(120, 80); smooth(); }); stage.resize(w, h); }); assert.equal(await has(), 0);
    await page.evaluate(() => { stage.lend(1); stage.sheet.open(stage); stage.sheet.draw(true); stage.lend(0); }); assert.equal(await has(), 0, 'nor after a room');
  }),
  it('where nothing moves the browser isn’t kept busy, and whatever somebody does is followed at once', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { seen: true } });
    const opens = async (at) => { const { page } = await on({ as: ada, viewport: SMALL, calm: false, at, first: awake }); await page.evaluate(watching); return page; }, rests = async (page) => { let n; for (let i = 0; i < 15 && !(n < 14); i++) n = await page.evaluate(() => often(1000)); assert.ok(n < 14, `still ${n} pictures a second`); }; // waitForFunction would take the promise for a yes
    const page = await opens('/'); await rests(page);
    for (const what of [`document.querySelector('#stage').dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 100, bubbles: true }))`, `__cd.stage.stir()`, `__cd.deck.dispatchEvent(new Event('state'))`]) {
      // right after it has looked, so that the next time it does so by itself is a tenth of a second away
      const soon = []; for (let i = 0; i < 2; i++) { await rests(page); soon.push(await page.evaluate(`(async () => { const { stage } = __cd, { render } = stage, next = () => new Promise((ok) => { stage.render = () => { stage.render = render; ok(performance.now()); return render.call(stage); }; }); const t = await next(); ${what}; return await next() - t; })()`)); }
      assert.ok(Math.min(...soon) < 50, `${what}: ${soon}`); assert.ok(await page.evaluate(async () => await often(900)) > 14, `${what}: and it goes on`);
    }
    const from = await page.evaluate(() => { const { S } = __cd, from = S.cursor; __cd.focus(S.focus + 1); return from; }); await page.waitForFunction((from) => Math.abs(__cd.S.cursor - from) > 0.9, from);
    // under a page nobody sees the shelf, even if something moved there to the last, and in a room that somebody opened by its address it was never drawn
    await page.evaluate(async () => { const { stage } = __cd, { render } = stage; await new Promise((ok) => { stage.render = () => { stage.stir(); ok(); return render.call(stage); }; }); history.pushState({}, '', '/collection'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }); await page.waitForFunction(() => document.getElementById('store')?.open); await rests(page);
    const room = await opens('/people/ada/room'); await room.waitForFunction(() => document.body.dataset.lounge === 'room'); await rests(room);
    // nor does a slow one, when the display of a player far away has news that isn't drawn
    await room.evaluate(() => { const { world } = __visit; world.slow = true; world.owes = true; }); await rests(room); assert.ok(await room.evaluate(() => __visit.world.owes));
    // another look, chosen somewhere else meanwhile, doesn't put the shelf on the canvas of the room
    assert.deepEqual(await room.evaluate(async () => {
      const { stage } = __cd, { render } = stage, { look } = stage, was = window.__noDraw; let n = 0; window.__noDraw = false; stage.render = () => { n++; return render.call(stage); };
      const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]); tryOn(readLook('walnut'));
      await new Promise((ok) => setTimeout(ok, 700)); stage.render = render; window.__noDraw = was; return [stage.look !== look, n];
    }), [true, 0]);
  }),
  // SLEEP counts on by itself, and what is said for a moment goes again. The one that is asked is the display that is seen: that of the player, or of the one in the room.
  ...[['on the shelf', '/'], ['in a room', '/people/ada/room']].map(([where, at]) => it(`what the display of a paused player says is drawn as soon as it changes, and not before, ${where}`, async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), viewport: SMALL, calm: false, at, first: awake }), { page } = a; await page.evaluate(watching); if (at === '/') { await page.click('#load'); await a.view('playing'); await a.playing(); } else { await inside(a); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await page.evaluate(() => { window.__visit.world.slow = false; window.__visit.reach(1); }); }
    await page.evaluate(() => __cd.press('play')); await page.waitForFunction(() => !__cd.deck.playing); let n; for (let i = 0; i < 25 && !(n < 14); i++) n = await page.evaluate(() => often(1000)); assert.ok(n < 14, `still ${n} pictures a second`);
    const seen = await page.evaluate(async () => {
      const { stage, player, sleep } = __cd, w = document.body.dataset.lounge === 'room' && window.__visit.world, { display } = (w || __cd).player, says = () => String(display.data), drawn = [], out = {};
      for (const [o, k] of w ? [[w, 'draw'], [w, 'drawPlayer']] : [[stage, 'render']]) { const draw = o[k]; o[k] = function (...by) { const did = draw.apply(this, by); if (w || did) drawn.push(says()); return did; }; }
      const see = async (what, ms, job) => { const was = says(); drawn.length = 0; job?.(); await new Promise((ok) => setTimeout(ok, ms)); out[what] = [says() !== was, drawn.length > 0, !drawn.length || drawn.at(-1) === says()]; return was; };
      await see('chosen', 400, () => sleep.press()); await see('the same minute', 2500); const { now } = Date; await see('a minute later', 1500, () => { Date.now = () => now() + 61_000; });
      const was = await see('said', 400, () => player.display.flash('VOL 40')); await see('said no more', 1500); out.back = says() === was; await see('off', 400, () => sleep.off()); return out;
    });
    const news = [true, true, true]; assert.deepEqual(seen, { chosen: news, 'the same minute': [false, false, true], 'a minute later': news, said: news, 'said no more': news, back: true, off: news });
  })),
  it('while music plays and nobody is there, a window of another size is filled at once', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const { page } = await on({ as: ada, viewport: SMALL, calm: false, first: awake }); await page.evaluate(watching);
    const { left, half } = await page.evaluate(async () => {
      const { stage, deck } = __cd, { render } = stage; let drawn = 0; stage.render = () => { drawn++; return render.call(stage); }; Object.defineProperty(deck, 'playing', { get: () => true }); document.hasFocus = () => false;
      const frame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))); even = performance.now() + 20_000; for (let i = 0; i < 4; i++) await frame();
      const some = async (job) => { let left = 0; for (let i = 0; i < 12; i++) { let was = drawn; while (drawn === was) await frame(); was = drawn; job(); await frame(); if (drawn === was) left++; } return left; };
      return { half: await some(() => {}), left: await some(() => dispatchEvent(new Event('resize'))) };
    });
    assert.ok(half > 9, `only ${half} of 12 were left out before`); assert.equal(left, 0);
  }),
], 240_000);
