// The small room on a profile, and the way from it into the room and back. Nothing is drawn, but the camera flies.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

const seen = async (s, name, more) => { const p = await s.member(name), r = await s.call.as(p)('/api/profile', { method: 'PATCH', body: { seen: true, ...more } }); assert.equal(r.status, 200, r.data.error); return p; };
const cube = (a) => a.page.locator('.room-cube'), ready = (a) => a.page.waitForFunction(() => document.querySelector('.room-cube:not([aria-busy])'));
const inside = (a) => a.page.waitForFunction(() => document.body.dataset.lounge === 'room'), outside = (a) => a.page.waitForFunction(() => !document.body.dataset.lounge && !window.__visit.flying);
// The camera moves as it does where it is drawn, and this writes down where it was in each picture.
const flies = (a) => a.page.evaluate(() => { const v = window.__visit, w = v.world, { tick } = v; window.__noDraw = false; w.draw = w.drawPane = w.drawPlayer = () => {}; window.way = []; v.tick = function (now) { tick.call(this, now); if (this.flying) window.way.push([this.open, performance.now()]); }; });
// How long a flight took as the camera has it, which doesn't make up for a picture that came late (visit.js, tick).
const clock = (w) => w.slice(1).reduce((ms, [, t], i) => ms + Math.min(50, t - w[i][1]), 0);
const way = (a) => a.page.evaluate(() => window.way.splice(0)), steps = (w) => w.slice(1).map(([p], i) => Math.abs(p - w[i][0]));

suite('the small room on a profile', (it) => [
  it('leads into the room, and each way back stands before its door again', async ({ s, on }) => {
    await seen(s, 'Bea'); const ada = await s.member('Ada'), a = await on({ as: ada, at: '/people/bea' }), { page } = a, { keyboard } = page;
    await ready(a); assert.equal(await cube(a).getAttribute('aria-label'), 'Bea’s room. Nobody has furnished it yet.'); const long = await page.evaluate(() => history.length), stands = () => until(() => page.evaluate(() => document.activeElement.className === 'room-cube'));
    await cube(a).focus(); await keyboard.press('Enter'); await a.at('/people/bea/room'); await inside(a); assert.equal(await page.locator('.lounge h1').textContent(), 'Bea’s room');
    await page.locator('#store-back').click(); await a.at('/people/bea'); await outside(a); await stands();
    await keyboard.press('Enter'); await inside(a); await keyboard.press('Escape'); await a.at('/people/bea'); await outside(a); await stands();
    await keyboard.press('Enter'); await inside(a); await page.goBack(); await a.at('/people/bea'); await outside(a); assert.equal(await page.evaluate(() => document.querySelector('#store').open), true);
    assert.equal(await page.evaluate(() => history.length), long + 1, 'nothing piles up behind Back');
  }),
  it('flies there in about a second, all of it from one place to the next, and stops softly', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea', calm: false }), { page } = a; await ready(a); await flies(a);
    await page.evaluate(() => { window.seen = []; new MutationObserver(() => { const e = document.querySelector('.lounge[data-there] > header'); if (e && !seen.length) seen.push(+getComputedStyle(e).opacity); }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    await cube(a).click(); await inside(a); const there = await way(a), took = clock(there);
    assert.ok(there[0][0] < 0.04, 'it begins where the small room stands'); assert.ok(took > 500 && took < 2500, `it took ${took} ms`); assert.ok(there.every(([p], i) => !i || p >= there[i - 1][0]), 'it only ever comes closer'); assert.ok(steps(there).at(-1) < 0.01); assert.ok(await page.evaluate(() => seen[0] < 0.5), 'and what there is to press comes softly');
    await page.keyboard.press('Escape'); await outside(a); const home = await way(a); assert.ok(home.every(([p], i) => !i || p <= home[i - 1][0]));
  }),
  it('is flown into past the page, which gets larger but never lies over the bar', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea', calm: false }), { page } = a; await ready(a); await flies(a);
    await page.evaluate(() => { const v = window.__visit, { tick } = v, at = document.querySelector('#page'); window.past = []; v.tick = function (now) { tick.call(this, now); if (!this.flying) return; const by = new DOMMatrix(getComputedStyle(at).transform).a, cut = +(/inset\((\d[\d.]*)px/.exec(at.style.clipPath)?.[1] ?? 0); window.past.push([this.open, by, at.getBoundingClientRect().top + cut * by - this.f.under, +at.style.opacity]); }; });
    const past = () => page.evaluate(() => window.past.splice(0)), right = (w) => { assert.ok(w.length > 3); for (const [p, by, over, seen] of w) { assert.ok(by >= 1 && (p < 0.05 || by > 1), 'it only gets larger'); assert.ok(over > -1, `${over} px over the bar`); assert.ok(seen === 0 || by < 1.75, 'it is gone before it is large'); } };
    await cube(a).click(); await inside(a); right(await past()); await page.keyboard.press('Escape'); await outside(a); right(await past());
    assert.equal(await page.evaluate(() => { const { transform, clipPath, opacity } = document.querySelector('#page').style; return transform + clipPath + opacity; }), '', 'and it is as it was');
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
    assert.deepEqual([await cube(a).getAttribute('aria-label'), await cube(a).textContent()], ['Bea’s room. Nobody has furnished it yet.', ''], 'nothing is written on it'); await page.evaluate(() => { history.pushState({}, '', '/people/ada'); dispatchEvent(new PopStateEvent('popstate')); });
    await until(async () => await cube(a).textContent() === 'Decorate your room'); assert.equal(await cube(a).getAttribute('aria-label'), 'Your room. It is empty.');
  }),
  it('never shows the room of who was looked at before', async ({ s, on }) => {
    await seen(s, 'Bea'); await seen(s, 'Cat'); const a = await on({ as: await s.member('Ada') }), { page } = a, go = (to) => page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to); page.setDefaultTimeout(60_000);
    await page.evaluate(() => { window.__noDraw = false; }); await go('/people/bea'); await page.locator('.room-cube[data-drawn]').waitFor(); // drawn for once, or there would be no picture to mix up
    await page.evaluate(() => { window.__visit.prepare = () => new Promise(() => {}); }); await go('/people/cat'); await until(async () => await cube(a).getAttribute('aria-label') === 'Cat’s room. Nobody has furnished it yet.'); await page.waitForTimeout(200); assert.equal(await page.locator('.room-cube[data-drawn]').count(), 0);
  }),
  it('gives the shelf its canvas back, and nothing is left on the page', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea' }), { page } = a; await ready(a); assert.ok(await page.evaluate(() => __cd.stage.lent > 0));
    await cube(a).click(); await inside(a); await page.locator('.bar .tabs a').first().click(); await a.at('/collection'); await page.waitForFunction(() => !__cd.stage.lent);
    assert.deepEqual(await page.evaluate(() => [document.body.dataset.lounge, document.querySelector('#page').getAttribute('style') || null, getComputedStyle(document.querySelector('#store')).backgroundColor === 'rgba(0, 0, 0, 0)']), [undefined, null, false]);
    await page.click('#store-home'); await a.closed(); await a.view('browse');
  }),
  it('shows only discs that are on the profile, also in one’s own as others see it', async ({ s, on }) => {
    const bea = await seen(s, 'Bea'), ada = await seen(s, 'Ada'); await s.call.as(bea)('/api/shelf', { method: 'POST', body: { id: 'MPREb_okcomp' } });
    const frame = (disc, x) => ({ is: 'frame', at: [x, 15], tint: 'oak', disc }), own = (await s.call.as(ada)('/api/people/ada')).data.shelf[0], here = own.id ?? own.slug;
    const r = await s.call.as(ada)('/api/profile/room', { method: 'PUT', body: { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [], wall: [frame('MPREb_okcomp', 20), frame(here, 12)], ledge: ['MPREb_okcomp', here] } }); assert.ok(r.status < 300, JSON.stringify(r.data));
    const a = await on({ as: ada, at: '/people/bea' }), { page } = a, shown = () => page.evaluate(() => { const { doc } = window.__visit; return [doc.wall.map((t) => t.disc ?? null), doc.ledge]; }); await ready(a); // here it is known
    await page.evaluate(() => { history.pushState({}, '', '/people/ada'); dispatchEvent(new PopStateEvent('popstate')); }); await until(async () => await cube(a).getAttribute('aria-label') === 'Your room'); await ready(a);
    assert.deepEqual(await shown(), [[null, here], [here]]); await page.getByRole('button', { name: 'Who can see your profile: anyone on this server' }).click(); await page.getByRole('button', { name: 'See it as others do' }).click(); await until(async () => await cube(a).getAttribute('aria-label') === 'Ada’s room'); await ready(a); assert.deepEqual(await shown(), [[null, here], [here]]);
  }),
  it('comes back when the graphics card was lost, in the room, on the way and on the shelf after', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea', calm: false }), { page } = a, lose = () => page.evaluate(() => new Promise((ok) => { const x = __cd.stage.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => { x.restoreContext(); setTimeout(ok, 100); }, 100); })); await ready(a); await flies(a);
    const drawn = () => page.waitForFunction(() => window.__visit.world && !window.__visit.world.gone && window.__visit.ready);
    await cube(a).click(); await page.waitForFunction(() => window.__visit.open > 0.2); await lose(); await inside(a); await drawn();
    await lose(); await drawn(); await page.mouse.move(400, 300); await page.keyboard.press('Escape'); await a.at('/people/bea'); await outside(a); await ready(a);
    await page.click('#store-home'); await a.closed(); await page.waitForFunction(() => !__cd.stage.lent); await lose(); await page.waitForTimeout(500); assert.equal(await page.evaluate(() => !!__cd.stage.lent), false, 'the shelf keeps its canvas');
  }),
  it('stands on the page in the colour that has now, also when that changes meanwhile', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea' }), { page } = a; await ready(a); const cut = () => page.evaluate(() => window.__visit.world.cube.ink.value.getHexString()), wear = (code) => page.evaluate(async (code) => { const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]); tryOn(readLook(code)); }, code);
    const same = () => until(() => page.evaluate(() => { const g = document.createElement('canvas').getContext('2d'); g.fillStyle = getComputedStyle(document.querySelector('#store')).getPropertyValue('--room'); g.fillRect(0, 0, 1, 1); return window.__visit.world.page.getHexString() === [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join(''); }));
    await same(); const light = await cut(); await wear('bubblegum-dark'); await same(); assert.notEqual(await cut(), light); await cube(a).click(); await inside(a); await wear('studio'); await same(); assert.equal(await cut(), light);
  }),
  it('is tried again with the next profile when its code didn’t come', async ({ s, on }) => {
    await seen(s, 'Bea'); await seen(s, 'Cat'); const a = await on({ as: await s.member('Ada') }), { page } = a, go = (to) => page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to); let cut = true;
    await page.route('**/lounge/visit.js*', (r) => (cut ? r.abort() : r.fallback())); await go('/people/bea'); await page.locator('.no-room').waitFor(); cut = false; await page.click('#store-home'); await a.closed(); await page.waitForTimeout(300); await go('/people/cat'); await ready(a);
  }),
  it('lets the music play on', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp', calm: false }), { page } = a; await page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.playing();
    await page.evaluate(() => { history.pushState({}, '', '/people/bea'); dispatchEvent(new PopStateEvent('popstate')); }); await ready(a);
    await page.evaluate(() => { const el = __cd.deck.el; window.stops = []; for (const e of ['pause', 'seeking', 'emptied', 'waiting']) el.addEventListener(e, () => stops.push(e)); window.from = el.currentTime; });
    await cube(a).click(); await inside(a); await page.keyboard.press('Escape'); await a.at('/people/bea'); await outside(a); assert.deepEqual(await page.evaluate(() => [stops, __cd.deck.playing, __cd.deck.el.currentTime > from]), [[], true, true]);
  }),
]);
