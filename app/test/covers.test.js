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
  // Every moment in which the shelf can be seen, and a cover on it can't.
  window.bare = []; window.stood = false;
  const seen = () => { const c = window.__cd; if (c && c.S.part < 0.999) { window.stood = true; const n = c.cases.filter((k) => k.group?.parent && !k.prints.cover).length; if (n) window.bare.push(n); } requestAnimationFrame(seen); }; requestAnimationFrame(seen);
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
  it('they come where nothing can be decoded beside the page', async ({ s, on }) => {
    const first = `${asks()} window.Worker = class { constructor() { setTimeout(() => this.onerror?.(new Event('error')), 30); } postMessage() {} terminate() {} };`;
    await covered(await on({ as: await shelf(s), first }));
  }),
  it('what is on the shelf is asked for once, ahead of the app, and again if that came to nothing', async ({ s, on }) => {
    const ada = await shelf(s), times = ({ page }) => page.evaluate(() => asked.filter((u) => u.endsWith('/api/home')).length);
    const a = await on({ as: ada, first: asks() }); await covered(a); assert.equal(await times(a), 1); assert.equal(await a.page.evaluate(() => 'ahead' in window), false);
    const b = await on({ as: ada, first: `${asks()} { const f = window.fetch; let n = 0; window.fetch = (at, ...more) => (String(at).endsWith('/api/home') && !n++ ? (asked.push(String(at)), Promise.reject(new TypeError('gone'))) : f(at, ...more)); }` });
    await covered(b); assert.equal(await times(b), 2);
    const nobody = await on({ first: asks() }); assert.equal(await times(nobody), 1);
  }),
]);
