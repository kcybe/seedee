// The shelf stands there quickly, with all of the covers on it that can be seen, however long those take.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { collection, until } from './steps.js';

const RECORDS = ['MPREb_okcomp', 'MPREb_kida00', 'MPREb_creep0'];
// What the page asks for, before the app does. A picture can take `slow` milliseconds, and `old` is a server that has no half ones and sends whole ones.
const asks = (how) => `{
  const how = ${JSON.stringify(how ?? {})}, real = window.fetch; window.asked = [];
  window.fetch = async (at, ...more) => {
    const url = String(at?.url ?? at); window.asked.push(url);
    if (!url.includes('/api/img')) return real(at, ...more);
    if (how.slow) await new Promise((ok) => setTimeout(ok, how.slow));
    return real(how.old ? url.replace('&half', '') : at, ...more);
  };
  // Home, with as many discs more as twins says, which share the covers of two others, or with same all of them one; with stall it goes silent halfway.
  { const ask = window.fetch; window.fetch = async (at, ...more) => {
    const r = await ask(at, ...more); if (!String(at?.url ?? at).endsWith('/api/home') || !(how.twins || how.stall)) return r;
    if (how.stall && !window.stalled) { window.stalled = true; return new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('{"user":')) }), { headers: { 'content-type': 'application/json' } }); }
    const all = await r.json(), { added } = all.own ?? {}; if (added?.length) { const [a] = added; for (let i = 0; i < how.twins; i++) added.splice(1, 0, { ...a, id: a.id + i, art: i % 3 ? a.art : added.at(-1).art }); if (how.same) for (const b of added) b.art = a.art; }
    return new Response(JSON.stringify(all), { headers: { 'content-type': 'application/json' } });
  }; }
  // Every moment in which the shelf can be seen, and a cover on it can't.
  window.bare = []; window.stood = false;
  const seen = () => { const c = window.__cd; if (c && c.S.part < 0.999) { window.stood = true; const n = c.cases.filter((k, i) => k.group?.parent && !k.prints.cover && Math.abs(i - c.S.focus) <= c.inSight()).length; if (n) window.bare.push(n); } requestAnimationFrame(seen); }; requestAnimationFrame(seen);
}`;
const shelf = async (s) => { s.yt.large = true; const ada = await s.member('Ada'); for (const id of RECORDS) await collection(s, ada, id); return ada; };
const covered = ({ page }) => page.waitForFunction(() => __cd.cases.length > 2 && __cd.cases.every((c) => c.prints.cover));
const wide = ({ page }) => page.evaluate(() => __cd.cases.filter((c) => c.album.art?.startsWith('/api/')).map((c) => c.prints.cover.image.width));

suite('covers', (it) => [
  it('the shelf has half ones, and the disc in front a whole one by the time it is taken', async ({ s, on }) => {
    const a = await on({ as: await shelf(s), first: asks() }), { page } = a, pictures = () => page.evaluate(() => asked.filter((u) => u.includes('/api/img') && u.includes('w1200')));
    await covered(a); const [at] = await page.evaluate(() => __cd.cases.flatMap((c, i) => (c.album.art?.startsWith('/api/') ? i : [])));
    assert.ok((await pictures()).length >= 1 && (await pictures()).every((u) => u.includes('&half')), String(await pictures()));
    assert.ok((await wide(a)).every((w) => w === 600), String(await wide(a)));
    await page.evaluate((at) => __cd.focus(at), at);
    await until(async () => (await pictures()).some((u) => !u.includes('&half')));
    await page.evaluate((at) => __cd.load(at), at); await page.waitForFunction((at) => __cd.cases[at].prints.cover.image.width === 1200, at);
  }),
  it('a server from before there were half ones sends whole ones, which do as well', async ({ s, on }) => {
    const a = await on({ as: await shelf(s), first: asks({ old: true }) });
    await covered(a); assert.ok((await wide(a)).every((w) => w === 600), 'no larger on the graphics card than they are seen');
  }),
  ...[true, false].map((calm) => it(`none turns up on a shelf that is seen${calm ? ', for whoever wants no movement' : ''}`, async ({ s, on }) => {
    const a = await on({ as: await shelf(s), calm, first: asks({ slow: 2000 }) }), { page } = a;
    assert.equal(await page.evaluate(() => stood || __cd.cases.every((c) => c.prints.cover)), false, 'it waits');
    await page.waitForFunction(() => __cd.S.part === 0); await covered(a);
    assert.deepEqual(await page.evaluate(() => bare), []);
  })),
  it('nor for somebody who takes a disc before the shelf is there', async ({ s, on }) => {
    const { page } = await on({ as: await shelf(s), calm: false, first: asks({ slow: 1500 }) });
    assert.equal(await page.evaluate(() => { const { S, load } = __cd, waits = S.part === 1; load(S.focus); return waits; }), true);
    await page.waitForFunction(() => __cd.S.hero !== null); assert.equal(await page.evaluate(() => stood), true); assert.deepEqual(await page.evaluate(() => bare), []);
    await page.waitForFunction(() => document.body.dataset.view === 'playing' && !__cd.S.busy);
  }),
  ...[4, 12, 40].flatMap((twins) => [false, true].map((same) => it(`${twins} discs more ${same ? 'and all of them with one cover' : 'with the covers of two others'} are no reason for the shelf to stay away`, async ({ s, on }) => {
    const a = await on({ as: await shelf(s), viewport: { width: 1700, height: 900 }, first: asks({ twins, same }) }), { page } = a;
    await page.waitForFunction(() => __cd.S.part === 0); assert.ok(await page.evaluate(() => __cd.catalog.length) > twins); assert.deepEqual(await page.evaluate(() => bare), []);
    const near = () => page.waitForFunction(() => __cd.cases.slice(Math.max(0, __cd.S.focus - 9), __cd.S.focus + 10).every((c) => c.prints.cover)); await near();
    await page.evaluate(() => __cd.focus(__cd.cases.length - 1)); await near(); // there is still room for others
    await page.evaluate(() => { __cd.load(__cd.S.focus); }); await page.waitForFunction(() => __cd.S.hero !== null || __cd.S.loaded !== null);
  }))),
  it('the whole cover of the disc in front is at hand soon after the app is opened, too', async ({ s, on }) => {
    const { page } = await on({ as: await shelf(s), first: `localStorage.setItem('seedee.order', 'added'); ${asks()}` }), front = await page.evaluate(() => __cd.cases[__cd.S.focus].album.art);
    assert.match(front, /w1200/); await page.waitForFunction((art) => asked.includes(new URL(art, location.href).href) || asked.includes(art), front);
  }),
  it('a question that was sent ahead and got lost is asked again, while the server answers all others', async ({ s, on }) => {
    const ada = await shelf(s), a = await on({ as: ada, first: `{ const real = window.fetch; window.homes = 0; window.fetch = (at, ...more) => (String(at?.url ?? at).endsWith('/api/home') && !homes++ ? new Promise(() => {}) : real(at, ...more)); }` });
    await covered(a); assert.deepEqual(await a.page.evaluate(() => [homes, performance.now() < 40_000]), [2, true]);
  }),
  it('they come where nothing can be decoded beside the page', async ({ s, on }) => {
    const first = `${asks()} window.Worker = class { constructor() { setTimeout(() => this.onerror?.(new Event('error')), 30); } postMessage() {} terminate() {} };`;
    await covered(await on({ as: await shelf(s), first }));
  }),
  it('what is on the shelf is asked for once, ahead of the app, and again if that came to nothing', async ({ s, on }) => {
    const ada = await shelf(s), times = ({ page }) => page.evaluate(() => asked.filter((u) => u.endsWith('/api/home')).length);
    const a = await on({ as: ada, first: asks() }); await covered(a); assert.equal(await times(a), 1); assert.equal(await a.page.evaluate(() => 'ahead' in window), false);
    const b = await on({ as: ada, first: `${asks()} { const f = window.fetch; let n = 0; window.fetch = (at, ...more) => (String(at).endsWith('/api/home') && !n++ ? (asked.push(String(at)), Promise.reject(new TypeError('gone'))) : f(at, ...more)); }` });
    await covered(b); assert.equal(await times(b), 2);
    await a.page.waitForTimeout(1200); // by then it is written down here
    const c = await on({ as: ada, context: a.context, first: `${asks({ stall: true })} { const f = window.setTimeout; window.setTimeout = (job, ms, ...a) => f(job, ms === 6000 ? 300 : ms, ...a); const g = window.fetch; let n = 0; window.fetch = (at, ...more) => (String(at).endsWith('/api/server') && n++ === 1 ? Promise.reject(new TypeError('gone')) : g(at, ...more)); }` });
    await covered(c); assert.equal(await c.page.evaluate(() => stalled), true, 'nor is it waited for when it goes silent halfway');
    const nobody = await on({ first: asks() }); assert.equal(await times(nobody), 1);
  }),
]);
