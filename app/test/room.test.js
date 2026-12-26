// Somebody's room as a page: who gets in and how, their discs, and one's own room, which is furnished and saved.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

const post = (body, method = 'POST') => ({ method, body }), seen = async (s, name, more) => { const p = await s.member(name), r = await s.call.as(p)('/api/profile', post({ seen: true, ...more }, 'PATCH')); assert.equal(r.status, 200, r.data.error); return p; };
const inside = (a) => a.page.waitForFunction(() => document.body.dataset.lounge === 'room'), button = (a, name) => a.page.getByRole('button', { name, exact: true }), saved = (s, who, handle) => s.call.as(who)(`/api/people/${handle}`).then((r) => r.data.room);
const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }], wall: [], ledge: [] };
const puts = async (a) => { const got = []; await a.page.route('**/api/profile/room', (route) => { got.push(JSON.parse(route.request().postData())); return a.refuse ? route.fulfill({ status: 500, json: { error: 'The disk is full.' } }) : route.fallback(); }); return got; };

suite('a room', (it) => [
  it('has an address of its own, and the way back from there is to whose it is', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea/room' }), { page } = a; await inside(a);
    assert.equal(await page.title(), 'Bea’s room · Seedee'); assert.equal(await button(a, 'Decorate').count(), 0, 'it is theirs');
    await page.keyboard.press('Escape'); await a.at('/people/bea'); await page.waitForFunction(() => !document.body.dataset.lounge); await page.getByRole('heading', { name: 'Bea', exact: true }).waitFor();
  }),
  it('is only for who is signed in, and of nobody who isn’t to be found', async ({ s, on }) => {
    await s.member('Hal'); const out = await on({ at: '/people/hal/room' }); await out.page.waitForURL(/\/sign-in/);
    const a = await on({ as: await s.member('Ada'), at: '/people/hal/room' }); await a.page.locator('#page h1').waitFor(); assert.equal(await a.page.locator('.lounge').count(), 0); assert.equal(await a.page.evaluate(() => document.body.dataset.lounge), undefined);
  }),
  it('comes from the menu too, and goes back to where that was opened', async ({ s, on }) => {
    const a = await on({ as: await seen(s, 'Ada') }), { page } = a; await page.getByRole('button', { name: 'Your account, Ada' }).click(); await page.getByRole('menuitem', { name: 'Your room' }).click();
    await a.at('/people/ada/room'); await inside(a); await page.goBack(); await a.closed(); await a.view('browse'); assert.equal(await page.evaluate(() => document.body.dataset.lounge), undefined);
  }),
  it('has their discs to look through, to play and to put on one’s own shelf', async ({ s, on }) => {
    const bea = await seen(s, 'Bea'); await s.call.as(bea)('/api/shelf', post({ id: 'MPREb_okcomp' })); const ada = await s.member('Ada'), a = await on({ as: ada, at: '/people/bea/room' }), { page } = a, { keyboard } = page, title = page.locator('.front strong');
    await inside(a); await button(a, 'Look through the discs').click(); await title.waitFor(); const all = (await s.call.as(ada)('/api/people/bea')).data.shelf.map((d) => d.title), first = await title.textContent(); assert.ok(all.includes(first));
    const others = []; for (let i = 0; i < all.length + 1; i++) { others.push(await title.textContent()); await keyboard.press('ArrowRight'); await page.waitForTimeout(60); } assert.deepEqual([...new Set(others)].sort(), [...all].sort(), 'the keys go through all of them');
    for (let i = 0; i < all.length && await title.textContent() !== 'OK Computer'; i++) { await button(a, 'Previous disc').click(); await page.waitForTimeout(60); } assert.equal(await title.textContent(), 'OK Computer');
    await button(a, 'Add to your shelf').click(); await page.locator('.front .on').waitFor(); assert.ok((await s.call.as(ada)('/api/home')).data.own.added.some((d) => (d.id ?? d) === 'MPREb_okcomp'));
    await page.locator('.front').getByRole('button', { name: 'Play disc' }).click(); await a.playing(); await page.locator('.playing').waitFor(); await page.locator('.playing').getByRole('button', { name: 'Pause' }).click(); await page.waitForFunction(() => !__cd.deck.playing); assert.equal(new URL(page.url()).pathname, '/people/bea/room', 'they are still there');
    await keyboard.press('Escape'); await button(a, 'Look through the discs').waitFor(); assert.equal(new URL(page.url()).pathname, '/people/bea/room', 'first back into the room'); await keyboard.press('Escape'); await a.at('/people/bea');
  }),
  it('of one’s own is saved a moment after the last change, once', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await s.call.as(ada)('/api/profile/room', post(ROOM, 'PUT')); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a);
    await button(a, 'Decorate').click(); const tiles = page.locator('.deco-tiles button'); await tiles.first().waitFor(); await page.evaluate(() => { const key = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); document.querySelectorAll('.deco-tiles button')[3].click(); key(); key(); }); // all at once, however busy the computer is
    await until(() => sent.length); await page.waitForTimeout(1300); assert.equal(sent.length, 1, 'three changes, one request'); assert.equal(sent[0].things.length, 2); await until(async () => (await saved(s, ada, 'ada')).things.length === 2);
    assert.equal(await page.getByRole('button', { name: 'Done', exact: true }).count(), 1); await page.locator('.deco-done').click(); await button(a, 'Decorate').waitFor(); await page.keyboard.press('Escape'); await a.at('/people/ada'); await button(a, 'Decorate').waitFor({ state: 'detached' });
  }),
  it('says when it couldn’t be saved, and tries again', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await s.call.as(ada)('/api/profile/room', post(ROOM, 'PUT')); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a); a.refuse = true;
    await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').nth(3).click(); await page.getByText('Your room isn’t saved yet. The disk is full.').first().waitFor();
    assert.equal((await saved(s, ada, 'ada')).things.length, 1); a.refuse = false; await page.getByText('Your room is saved').first().waitFor(); assert.equal((await saved(s, ada, 'ada')).things.length, 2); assert.equal(sent.length, 2);
  }),
  it('keeps the discs that can’t be shown in it', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'), wall = [{ is: 'frame', at: [20, 15], tint: 'oak', disc: 'MPREb_gone' }]; const r = await s.call.as(ada)('/api/profile/room', post({ ...ROOM, wall, ledge: ['MPREb_away', 'kid-a'] }, 'PUT')); assert.ok(r.status < 300, JSON.stringify(r.data));
    const before = await saved(s, ada, 'ada'), a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a); await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').nth(3).click(); await until(() => sent.length);
    assert.deepEqual([sent[0].ledge, sent[0].wall.map((t) => t.disc)], [before.ledge, before.wall.map((t) => t.disc)]); assert.equal(sent[0].things.length, 2);
  }),
  it('can’t be shown without WebGL, and says so on both pages', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea' }), { page } = a; // the app itself needs WebGL to be told apart from one that is still loading
    await page.evaluate(async () => { const { lounge } = await import('/src/lib/lounge.ts'); lounge.set({ undrawn: true }); }); await page.getByText('This browser can’t draw rooms.').waitFor();
    await page.evaluate(() => { history.pushState({}, '', '/people/bea/room'); dispatchEvent(new PopStateEvent('popstate')); }); await page.getByRole('heading', { name: 'This browser can’t draw rooms' }).waitFor(); await button(a, 'Back to their profile').click(); await a.at('/people/bea');
  }),
  it('of one’s own is found by the address it had before, and is no longer somebody’s', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'), a = await on({ as: ada }), { page } = a; await s.call.as(ada)('/api/profile', post({ handle: 'ada.two' }, 'PATCH')); // on another device
    await page.getByRole('button', { name: 'Your account, Ada' }).click(); await page.getByRole('menuitem', { name: 'Your room' }).click(); await a.at('/people/ada.two/room'); await inside(a); await button(a, 'Decorate').waitFor(); await page.locator('#store-back').click(); await a.at('/people/ada.two'); // there is nothing behind it, so it goes to whose room it is
  }),
  it('never shows the address of who has not chosen one', async ({ s, on }) => {
    const hal = await s.member('Hal'), a = await on({ as: hal }), { page } = a; await page.getByRole('button', { name: 'Your account, Hal' }).click(); await page.getByRole('menuitem', { name: 'Your room' }).click(); await inside(a); await button(a, 'Decorate').waitFor();
    assert.match(new URL(page.url()).pathname, /^\/people\/listener\.[0-9a-f]{8}\/room$/); assert.doesNotMatch(await page.evaluate(() => document.title + document.body.innerText + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join()), /listener\./);
  }),
]);
