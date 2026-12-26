// The small room on a profile, and the way from it into the room and back. Nothing is drawn, but the camera flies.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

const seen = async (s, name, more) => { const p = await s.member(name), r = await s.call.as(p)('/api/profile', { method: 'PATCH', body: { seen: true, ...more } }); assert.equal(r.status, 200, r.data.error); return p; };
const cube = (a) => a.page.locator('.room-cube'), ready = (a) => a.page.waitForFunction(() => document.querySelector('.room-cube:not([aria-busy])'));
const inside = (a) => a.page.waitForFunction(() => document.body.dataset.lounge === 'room'), outside = (a) => a.page.waitForFunction(() => !document.body.dataset.lounge && !window.__visit.flying);
// The camera moves as it does where it is drawn, and this writes down where it was in each picture.
const flies = (a) => a.page.evaluate(() => { const v = window.__visit, w = v.world, { tick } = v; window.__noDraw = false; w.draw = w.drawPane = () => {}; window.way = []; v.tick = function (now) { tick.call(this, now); if (this.flying) window.way.push([this.open, performance.now()]); }; });
const way = (a) => a.page.evaluate(() => window.way.splice(0)), steps = (w) => w.slice(1).map(([p], i) => Math.abs(p - w[i][0]));

suite('the small room on a profile', (it) => [
  it('leads into the room, and each way back stands before its door again', async ({ s, on }) => {
    await seen(s, 'Bea'); const ada = await s.member('Ada'), a = await on({ as: ada, at: '/people/bea' }), { page } = a, { keyboard } = page;
    await ready(a); assert.equal(await cube(a).getAttribute('aria-label'), 'Bea’s room'); const long = await page.evaluate(() => history.length), stands = () => until(() => page.evaluate(() => document.activeElement.className === 'room-cube'));
    await cube(a).focus(); await keyboard.press('Enter'); await a.at('/people/bea/room'); await inside(a); assert.equal(await page.locator('.lounge h1').textContent(), 'Bea’s room');
    await page.getByRole('button', { name: 'Back to their profile' }).click(); await a.at('/people/bea'); await outside(a); await stands();
    await keyboard.press('Enter'); await inside(a); await keyboard.press('Escape'); await a.at('/people/bea'); await outside(a); await stands();
    await keyboard.press('Enter'); await inside(a); await page.goBack(); await a.at('/people/bea'); await outside(a); assert.equal(await page.evaluate(() => document.querySelector('#store').open), true);
    assert.equal(await page.evaluate(() => history.length), long + 1, 'nothing piles up behind Back');
  }),
  it('flies there in about a second, all of it from one place to the next, and stops softly', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea', calm: false }), { page } = a; await ready(a); await flies(a);
    await cube(a).click(); await inside(a); const there = await way(a), took = there.at(-1)[1] - there[0][1];
    assert.ok(there[0][0] < 0.04, 'it begins where the small room stands'); assert.ok(took > 500 && took < 2500, `it took ${took} ms`); assert.ok(there.every(([p], i) => !i || p >= there[i - 1][0]), 'it only ever comes closer'); assert.ok(steps(there).at(-1) < 0.01);
    await page.keyboard.press('Escape'); await outside(a); const home = await way(a); assert.ok(home.every(([p], i) => !i || p <= home[i - 1][0]));
  }),
  it('turns round on the way without a jump', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea', calm: false }), { page } = a; await ready(a); await flies(a);
    await page.evaluate(() => { const v = window.__visit, { tick } = v; window.turns = [[0.3, () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))]]; v.tick = function (now) { tick.call(this, now); if (this.goal && window.turns.length && this.open > window.turns[0][0]) window.turns.shift()[1](); }; });
    await cube(a).click(); await page.waitForFunction(() => !window.turns.length); await outside(a); await a.at('/people/bea');
    const w = await way(a), top = w.findIndex(([p]) => p === Math.max(...w.map(([p]) => p))); assert.ok(top > 0 && top < w.length - 1); assert.ok(w[top][0] < 0.95, 'it never got in');
    // by how much it goes further in 1/60 s at most, however slow the computer is
    assert.ok(w.slice(1).every(([p, t], i) => Math.abs(p - w[i][0]) <= Math.max(3, (t - w[i][1]) / 16) * 0.05), 'and never went further at once than the camera can');
  }),
  it('says that nobody has furnished it yet, and to whom it belongs how to begin', async ({ s, on }) => {
    await seen(s, 'Bea'); const ada = await seen(s, 'Ada'), a = await on({ as: ada, at: '/people/bea' }), { page } = a; await ready(a);
    assert.equal(await cube(a).textContent(), 'Hardly moved in yet'); await page.evaluate(() => { history.pushState({}, '', '/people/ada'); dispatchEvent(new PopStateEvent('popstate')); });
    await until(async () => await cube(a).textContent() === 'Decorate your room'); assert.equal(await cube(a).getAttribute('aria-label'), 'Your room. It is empty.');
  }),
  it('gives the shelf its canvas back, and nothing is left on the page', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea' }), { page } = a; await ready(a); assert.ok(await page.evaluate(() => __cd.stage.lent > 0));
    await cube(a).click(); await inside(a); await page.locator('.bar .tabs a').first().click(); await a.at('/collection'); await page.waitForFunction(() => !__cd.stage.lent);
    assert.deepEqual(await page.evaluate(() => [document.body.dataset.lounge, document.querySelector('#page').getAttribute('style') || null, getComputedStyle(document.querySelector('#store')).backgroundColor === 'rgba(0, 0, 0, 0)']), [undefined, null, false]);
    await page.click('#store-close'); await a.closed(); await a.view('browse');
  }),
]);
