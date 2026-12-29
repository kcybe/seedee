// Covers go to the graphics card one after another, so that none of them holds up the shelf, and they all get there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { suite } from './device.js';
import { fillUp, until } from './steps.js';
import { Turns } from '../src/cd/turns.js';

const soon = () => new Promise((ok) => setImmediate(ok));
// A card that is done when it is told to be, and a clock that goes on when it is told to.
function table(t) {
  let now = 1000, hidden = false, hides;
  t.mock.timers.enable({ apis: ['setTimeout'] }); t.mock.method(performance, 'now', () => now);
  globalThis.document = { get hidden() { return hidden; }, addEventListener: (_, f) => { hides = f; } }; t.after(() => { delete globalThis.document; });
  const gl = { SYNC_STATUS: 1, UNSIGNALED: 2, SIGNALED: 3, done: false, lost: false, fenceSync: () => (gl.lost ? null : {}), getSyncParameter: () => (gl.lost ? null : gl.done ? 3 : 2), deleteSync() {}, flush() {} };
  const went = [], given = [], turns = new Turns(gl, (n) => n); turns.begin();
  return {
    gl, turns, went, given, go(ms) { for (let n = 0; n < ms; n++) { now++; t.mock.timers.tick(1); } }, stall(ms) { now += ms; t.mock.timers.tick(ms); }, hide() { hidden = true; hides(); },
    ask: (n, wanted = () => true) => turns.take(n, wanted, () => { went.push(n); return n; }).then((v) => given.push(v)),
  };
}
test('the next one goes when the card is done with the last, or has taken too long', (t) => {
  const { gl, went, ask, go } = table(t);
  for (const n of [5, 3, 9, 1]) ask(n);
  assert.deepEqual(went, [5]); go(40); assert.deepEqual(went, [5]);
  gl.done = true; go(16); assert.deepEqual(went, [5, 1], 'the nearest first'); gl.done = false; go(48); assert.deepEqual(went, [5, 1]); go(32); assert.deepEqual(went, [5, 1, 3]);
  gl.lost = true; go(100); assert.deepEqual(went, [5, 1, 3, 9], 'nor does it wait for one that is lost');
  go(100); ask(2); assert.deepEqual(went.at(-1), 2, 'with nobody before it, it goes at once');
  gl.lost = false; go(100); ask(4); ask(6); go(100); ask(7); assert.equal(went.at(-1), 6, 'but not while the card is busy with the last'); go(48); assert.equal(went.at(-1), 7);
});
test('where a picture takes long, more than one goes at a time', (t) => {
  const { went, ask, stall } = table(t);
  for (let n = 0; n < 9; n++) ask(n);
  stall(120); assert.equal(went.length, 2); stall(620); assert.equal(went.length, 6);
});
test('what nobody wants any more doesn’t go, and doesn’t hold up the rest', async (t) => {
  const { gl, went, given, ask, go } = table(t); gl.done = true;
  ask(0); for (const n of [1, 2, 3]) ask(n, () => false); ask(4); go(16); await soon();
  assert.deepEqual(went, [0, 4]); assert.deepEqual(given.toSorted(), [0, 4, null, null, null]);
});
test('what somebody waits for goes at once, and so does all of it for a card that lost everything', (t) => {
  const { turns, went, ask, go } = table(t);
  for (const n of [0, 1, 2, 3, 7, 8]) ask(n);
  turns.hurry(7); assert.deepEqual(went, [0, 7]); ask(7); assert.deepEqual(went, [0, 7, 7]); go(16); assert.deepEqual(went, [0, 7, 7, 1]);
  turns.hurry(null); go(16); assert.equal(went.length, 4);
  turns.renew([]); assert.deepEqual(went.slice(4), [2, 3, 8], 'nor does a card that lost everything get it one by one');
});
test('in a hidden window, too', async (t) => {
  const { went, ask, hide } = table(t);
  for (const n of [0, 1, 2, 3]) ask(n);
  hide(); assert.deepEqual(went, [0, 1, 2, 3]); ask(5); assert.equal(went.at(-1), 5);
});

const BARE = ({ cases, S }) => cases.slice(Math.max(0, S.focus - 9), S.focus + 10).filter((c) => !c.prints.cover).length;
// What the thread that decodes says can be held back, and let go all in one moment. `made` has the pixels of all it made.
const first = () => {
  window.made = []; const real = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
  Object.defineProperty(Worker.prototype, 'onmessage', { ...real, set(f) { real.set.call(this, (e) => { if (e.data.image) made.push(e.data.image.data); if (window.held) held.push(() => f(e)); else f(e); }); } });
};
// Of these discs the server has covers half as large, and up to four of those are decoded at once.
const halves = async ({ page }) => {
  await page.evaluate(async () => {
    const from = await createImageBitmap(await (await fetch('/art/kid-a.jpg')).blob()), c = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }); c.getContext('2d').drawImage(from, 0, 0, 600, 600);
    const half = await new Promise((ok) => c.toBlob(ok, 'image/jpeg')), real = window.fetch; window.fetch = (at, ...more) => (String(at).includes('&half') ? Promise.resolve(new Response(half)) : real(at, ...more));
    __cd.collection.discs.forEach((a, i) => { if (!a.slug) a.art = `/api/img?u=cover${i}=w1200-h1200`; });
  });
};
suite('covers on their way to the card', (it) => [
  ...[false, true].map((small) => it(`${small ? 'half ones' : 'those'} that arrive together don’t go up together, and all are there soon after, also behind the store`, async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), calm: false, first }), { page } = a;
    await fillUp(a, 120); if (small) await halves(a); await until(() => page.evaluate(`!(${BARE})(__cd)`));
    const most = await page.evaluate(async () => {
      const p = WebGL2RenderingContext.prototype, f = p.texSubImage2D, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), counts = []; let n = 0, on = true;
      p.texSubImage2D = function (...a) { if (a[4] >= 600) n += (a[4] * a[5]) / 1200 ** 2; return f.apply(this, a); };
      window.held = []; __cd.focus(60);
      for (let was = -1; !held.length || was !== held.length; await wait(700)) was = held.length; // until no more come
      (function next() { counts.push(n); n = 0; if (on) requestAnimationFrame(next); })();
      const all = held; window.held = null; all.forEach((f) => f());
      await wait(1500); on = false; p.texSubImage2D = f;
      return Math.max(...counts);
    });
    assert.ok(most > 0 && most <= 2, `${most} at once`);
    await until(() => page.evaluate(`!(${BARE})(__cd)`), 5000);
    await page.getByRole('link', { name: 'Store' }).click(); await page.waitForFunction(() => document.querySelector('#store').open);
    await page.evaluate(() => __cd.focus(100)); assert.ok(await page.evaluate(`(${BARE})(__cd)`) > 9);
    await until(() => page.evaluate(`!(${BARE})(__cd)`), 5000);
  })),
  it('the memory of one that nobody wants any more is free at once, as that of the others is', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), calm: false, first }), { page } = a, free = () => until(() => page.evaluate('made.every((d) => !d.buffer.byteLength)'), 5000);
    await fillUp(a, 120); await until(() => page.evaluate(`!(${BARE})(__cd)`)); await free();
    const line = await page.evaluate(async () => {
      const { S, focus } = __cd, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const p = WebGL2RenderingContext.prototype, f = p.getSyncParameter; p.getSyncParameter = () => p.UNSIGNALED; // a card that takes its time, so that some have to wait for it
      const held = () => made.filter((d) => d.buffer.byteLength).length; S.cursor = S.aim = 60; focus(60);
      for (let n = 0; held() < 2 && n < 500; n++) await wait(10);
      S.cursor = S.aim = 100; focus(100); // away from all that are in line
      const line = held(); p.getSyncParameter = f; return line;
    });
    assert.ok(line > 1, `${line} in line`);
    await free();
  }),
]);
