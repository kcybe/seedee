// Somebody's room as a page: who gets in and how, their discs, and one's own room, which is furnished and saved.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { change, own, until } from './steps.js';

const post = (body, method = 'POST') => ({ method, body }), seen = async (s, name, more) => { const p = await s.member(name), r = await s.call.as(p)('/api/profile', post({ seen: true, ...more }, 'PATCH')); assert.equal(r.status, 200, r.data.error); return p; };
const inside = (a) => { a.page.setDefaultTimeout(40_000); return a.page.waitForFunction(() => document.body.dataset.lounge === 'room'); }, // without a graphics card five rooms at once take their time
  button = (a, name) => a.page.getByRole('button', { name, exact: true }), saved = (s, who, handle) => s.call.as(who)(`/api/people/${handle}`).then((r) => r.data.room);
const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }], wall: [], ledge: [] };
const puts = async (a) => { const got = []; await a.page.route('**/api/profile/room', (route) => { got.push(JSON.parse(route.request().postData())); return a.refuse ? route.fulfill({ status: 500, json: { error: 'The disk is full.' } }) : route.fallback(); }); return got; };
const go = (a, to) => a.page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to), tile = (a, n) => a.page.locator('.deco-tiles button').nth(n).click(), here = (a) => a.page.evaluate(() => window.__visit.world.doc.things.map((t) => t.is)), many = async (s, who, handle) => { const { things, more = [] } = await saved(s, who, handle); return things.length + more.length; }; // `more`: what versions with a grid have no place for
const furnish = async (s, who, room = ROOM) => { const r = await s.call.as(who)('/api/profile/room', post(room, 'PUT')); assert.ok(r.status < 300, r.data?.error); }, decorate = async (a) => { await button(a, 'Decorate').click(); await a.page.locator('.deco-tiles button').first().waitFor(); };
// Where things are on the screen, once the room has got out of the way of what one chooses from.
const still = async (a) => { const spots = () => a.page.evaluate(() => { const w = window.__visit.world, r = document.querySelector('.deco-floor').getBoundingClientRect(); return [...w.furniture.values()].map((o) => { const [x, y] = w.screen(o.userData.box.getCenter(o.position.clone())); return [Math.round(x + r.left), Math.round(y + r.top)]; }); }); let was; await until(async () => { const now = `${await spots()}`, same = now === was; was = now; await a.page.waitForTimeout(150); return same; }); return spots(); };
const clash = (a) => a.page.evaluate(async () => !!(await import('/src/lounge/doc.js')).firstTrouble(window.__visit.world.doc));
const stands = (a, on) => until(() => a.page.evaluate((on) => document.activeElement.matches(on), on), on);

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
  it('is left by the arrow as by Escape: first what is open in it, then to where somebody came from', async ({ s, on }) => {
    const bea = await seen(s, 'Bea'); await furnish(s, bea); const a = await on({ as: bea }), { page } = a, there = () => new URL(page.url()).pathname;
    for (const step of [() => page.click('#store-back'), () => page.keyboard.press('Escape')]) {
      await own(a, 'Your room'); await a.at('/people/bea/room'); await inside(a);
      await button(a, 'Look through your discs').click(); await button(a, 'Back to the room').waitFor(); await step(); await button(a, 'Look through your discs').waitFor(); assert.equal(there(), '/people/bea/room');
      await decorate(a); await step(); await button(a, 'Decorate').waitFor(); assert.equal(there(), '/people/bea/room');
      await step(); await a.closed(); await a.at('/'); // it was opened from the shelf, and the profile was never there
    }
  }),
  it('goes to whose it is by the arrow too when its address was opened, and from there to the shelf', async ({ s, on }) => {
    await seen(s, 'Bea'); const a = await on({ as: await s.member('Ada'), at: '/people/bea/room' }), { page } = a; await inside(a);
    await page.click('#store-back'); await a.at('/people/bea'); await page.getByRole('heading', { name: 'Bea', exact: true }).waitFor(); await page.click('#store-back'); await a.closed(); await a.at('/');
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
  it('is never saved as something that couldn’t be read again', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a); await decorate(a);
    const keep = (more) => page.evaluate(async (more) => { const { keep } = await import('/src/lib/lounge.ts'), { of, doc } = window.__visit; keep(of, { ...structuredClone(doc), ...more }); }, more);
    await keep({ things: [{ is: 'armchair', at: [9, 6], turn: 0.5, tint: 'cognac' }] }); await page.getByText('That last change can’t be saved.').first().waitFor(); await page.waitForTimeout(1300); assert.equal(sent.length, 0); assert.deepEqual((await saved(s, ada, 'ada')).things, ROOM.things, 'the last good one is still there');
    await tile(a, 3); await until(async () => (await many(s, ada, 'ada')) === 2); assert.equal(sent.length, 1, 'and the next good one is saved');
  }),
  it('that a newer version furnished is shown, but not changed', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada, { ...ROOM, things: [...ROOM.things, { is: 'hammock', at: [3, 8], turn: 0, tint: 'oak' }] }); const a = await on({ as: ada, at: '/people/ada/room' }), sent = await puts(a); await inside(a);
    assert.deepEqual(await here(a), ['armchair']); await button(a, 'Decorate').click(); await a.page.getByText('A newer Seedee furnished this room.').first().waitFor(); assert.equal(await a.page.locator('.deco-tiles').count(), 0);
    await a.page.keyboard.press('Escape'); await a.at('/people/ada'); assert.equal(sent.length, 0); assert.equal(await many(s, ada, 'ada'), 2);
  }),
  it('makes way at once for what one decorates with, where drawing takes long', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room', calm: false }); await inside(a);
    const [quick, slow] = await a.page.evaluate(() => { const v = window.__visit, to = (slow, high) => { v.slow = slow; v.tray(high); return [v.low.is, v.low.t]; }; return [to(false, 120), to(true, 60)]; }); assert.deepEqual([quick, slow], [[0, 0], [60, 1]]);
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
    await page.getByRole('button', { name: 'Your account, Ada' }).click(); await page.getByRole('menuitem', { name: 'Your room' }).click(); await a.at('/people/ada.two/room'); await inside(a); await button(a, 'Decorate').waitFor(); await page.locator('#store-back').click(); await a.closed(); await a.at('/'); // the address it had before is no step
  }),
  it('never shows the address of who has not chosen one', async ({ s, on }) => {
    const hal = await s.member('Hal'), a = await on({ as: hal }), { page } = a; await page.getByRole('button', { name: 'Your account, Hal' }).click(); await page.getByRole('menuitem', { name: 'Your room' }).click(); await inside(a); await button(a, 'Decorate').waitFor();
    assert.match(new URL(page.url()).pathname, /^\/people\/listener\.[0-9a-f]{8}\/room$/); assert.doesNotMatch(await page.evaluate(() => document.title + document.body.innerText + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join()), /listener\./);
  }),
]);

suite('furnishing one’s own', (it) => [
  it('is one’s own when that is chosen in somebody else’s, and theirs isn’t saved as it', async ({ s, on }) => {
    const bea = await seen(s, 'Bea'), ada = await seen(s, 'Ada'); await furnish(s, bea, { ...ROOM, things: [{ is: 'sofa', at: [7, 6], turn: 0 }, { is: 'sidetable', at: [2, 8], turn: 0 }] }); await furnish(s, ada);
    const a = await on({ as: ada, at: '/people/bea/room' }); await inside(a); assert.deepEqual(await here(a), ['sofa', 'sidetable']); await own(a, 'Your room'); await a.at('/people/ada/room'); await button(a, 'Decorate').waitFor(); await a.page.waitForTimeout(500);
    await decorate(a); await tile(a, 3); await until(async () => (await saved(s, ada, 'ada')).things.length !== 1); assert.deepEqual((await saved(s, ada, 'ada')).things.map((t) => t.is), ['armchair', 'cushion']);
  }),
  it('is never saved as it was before, however late', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a); a.refuse = true;
    await decorate(a); await tile(a, 3); await until(() => sent.length); await page.locator('.deco-done').click(); await button(a, 'Decorate').waitFor(); await page.keyboard.press('Escape'); await a.at('/people/ada'); // that one is to be tried again
    await page.locator('.room-cube:not([aria-busy])').click(); await inside(a); a.refuse = false; await decorate(a); assert.equal((await here(a)).length, 2, 'what isn’t saved yet is there'); await tile(a, 5); await until(async () => await many(s, ada, 'ada') === 3);
    await page.waitForTimeout(5500); assert.equal(await many(s, ada, 'ada'), 3);
  }),
  it('is shown as it was left, also when the server knows only half of it', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, sent = await puts(a); await inside(a); await decorate(a); await tile(a, 3); await until(async () => await many(s, ada, 'ada') === 2);
    a.refuse = true; await page.keyboard.press('Escape'); await tile(a, 5); await until(() => sent.length > 1); await page.locator('.deco-done').click(); await button(a, 'Decorate').waitFor(); await go(a, '/'); await a.closed(); await go(a, '/people/ada/room'); await inside(a); assert.equal((await here(a)).length, 3);
  }),
  it('that isn’t saved yet is never saved as that of who signs in next', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'), bob = await seen(s, 'Bob'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), sent = await puts(a); await inside(a); a.refuse = true; await decorate(a); await tile(a, 3); await until(() => sent.length); await a.page.locator('.deco-done').click();
    await change(a, { person: bob }); a.refuse = false; await a.page.waitForTimeout(5500); assert.equal(await saved(s, bob, 'bob'), null); assert.equal(await many(s, bob, 'ada'), 1);
  }),
  it('is saved as it is when the arrow or the name leads out of decorating', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a; await inside(a);
    // a colour that is still being tried counts, and so it does with *Done*
    const paint = async (hue) => { await decorate(a); await button(a, 'Walls and floor').click(); await button(a, 'Any colour').click(); await page.locator('.deco-hue').evaluate((el, hue) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, hue); el.dispatchEvent(new Event('input', { bubbles: true })); }, hue); }, wall = async () => (await saved(s, ada, 'ada')).finish?.wall[1];
    await paint(200); await page.click('#store-back'); await button(a, 'Decorate').waitFor(); assert.equal(new URL(page.url()).pathname, '/people/ada/room'); let first; await until(async () => (first = await wall()));
    await paint(20); await page.click('#store-home'); await a.closed(); await a.at('/'); await until(async () => await wall() !== first);
  }),
  it('keeps a thing where a finger holds it when that ends the decorating', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 1280, height: 820 } }), { page } = a, chair = async () => { const t = (await saved(s, ada, 'ada')).things.find((t) => t.is === 'armchair'); return `${t.exact ?? t.at}`; }; await inside(a);
    for (const [way, by] of [[() => page.evaluate(() => document.querySelector('#store').dispatchEvent(new Event('cancel', { cancelable: true }))), 60], [() => page.evaluate(() => document.querySelector('#store-home').click()), -60]]) { // a phone’s own Back, and another finger
      if (new URL(page.url()).pathname === '/') { await own(a, 'Your room'); await inside(a); } await decorate(a); const was = await chair(), [[x, y]] = await still(a);
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by, y, { steps: 6 }); await way(); await page.locator('.deco').waitFor({ state: 'detached' }); await page.mouse.up(); await until(async () => await chair() !== was);
    }
  }),
  it('is saved when the window is closed right after a change', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, apart: true, first: () => { window.__TAURI_INTERNALS__ = { invoke: async () => null, transformCallback: () => 0 }; } });
    await go(a, '/people/ada/room'); await inside(a); await decorate(a); await tile(a, 3); await a.page.close(); await until(async () => await many(s, ada, 'ada') === 2, 5000);
  }),
  it('leaves the keys to the search and the menu over it', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'), a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, { keyboard } = page, menu = page.locator('.menu.mine'), account = page.getByRole('button', { name: 'Your account, Ada' }).last(); await inside(a);
    await account.click(); await menu.waitFor(); const one = await page.evaluate(() => document.activeElement.textContent); await keyboard.press('ArrowDown'); assert.notEqual(await page.evaluate(() => document.activeElement.textContent), one); await keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); assert.equal(new URL(page.url()).pathname, '/people/ada/room');
    await decorate(a); await account.click(); await menu.waitFor(); await keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); assert.equal(await page.locator('.deco').count(), 1, 'only the menu shuts');
    await page.locator('.deco-done').click(); await page.locator('#find').click(); await keyboard.type('a b'); assert.equal(await page.locator('#find').inputValue(), 'a b'); assert.equal(await page.locator('.front').count(), 0); // last, because 60 ms after any of these letters a search may begin, which leaves the room
  }),
  it('keeps the keyboard where one is, whatever comes and goes', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room' }), { page } = a, { keyboard } = page, press = async (name) => { await page.getByRole('button', { name, exact: true }).focus(); await keyboard.press('Enter'); }; await inside(a);
    await press('Look through your discs'); await stands(a, '.front .cta'); await keyboard.press('Escape'); await stands(a, 'header .wide'); await press('Decorate'); await page.locator('.deco-tiles button').first().waitFor(); await stands(a, '.deco *');
    await press('Walls and floor'); await press('Any colour'); await press('Done with this colour'); await stands(a, '.deco-any'); await keyboard.press('Enter'); await page.locator('.deco-mixer').waitFor(); await page.getByRole('button', { name: 'Done with this colour' }).focus(); await keyboard.press('Escape'); await stands(a, '.deco-any');
    await page.locator('.deco-done').focus(); await keyboard.press('Enter'); await stands(a, 'header .solid');
  }),
  it('loses nothing to a key pressed while a new thing is pulled out', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 1280, height: 820 } }), { page } = a; await inside(a); await decorate(a);
    const from = await page.locator('.deco-tiles button').nth(5).boundingBox(), [[X, Y]] = await still(a), [x, y] = [X, Y + 30];
    await page.mouse.move(from.x + 20, from.y + 20); await page.mouse.down(); await page.mouse.move(x, y, { steps: 8 }); await page.keyboard.press('Delete'); await page.mouse.up(); await page.waitForTimeout(100); assert.ok((await here(a)).includes('armchair'));
  }),
  it('lets one finger go on with what it pulls out when another comes down', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada, { ...ROOM, things: [...ROOM.things, { is: 'pouf', at: [11, 9], turn: 0 }] }); const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 1280, height: 820 } }), { page } = a; await inside(a); await decorate(a);
    const c = await a.context.newCDPSession(page), touch = (type, ...at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ id, x, y })) }), from = await page.locator('.deco-tiles button').nth(3).boundingBox(), x = from.x + 20, y = from.y + 20;
    const [[X, Y], other] = await still(a), over = [X, Y + 30];
    await touch('touchStart', [x, y]); for (let i = 1; i < 6; i++) await touch('touchMove', [x, y - 40 * i]); await touch('touchMove', over); await until(async () => `${await here(a)}` === 'armchair,pouf,cushion'); assert.equal(await clash(a), false, 'the chair is in the way, so it is beside that');
    await touch('touchStart', over, other); await touch('touchMove', over, [other[0] - 40, other[1] - 20]); await page.waitForTimeout(100); assert.equal(await page.locator('.deco[data-holding]').count(), 1, 'it is still held'); assert.equal(await clash(a), false); await touch('touchEnd', over); await touch('touchEnd'); await page.locator('.deco[data-holding]').waitFor({ state: 'detached' }); assert.deepEqual(await here(a), ['armchair', 'pouf', 'cushion']); assert.equal(await clash(a), false);
  }),
  it('keeps the pieces at hand while one in the room is chosen', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 1280, height: 820 } }), { page } = a, foot = () => page.locator('.deco-foot').evaluate((el) => el.offsetHeight), chosen = page.locator('.deco-chosen'); await inside(a); await decorate(a);
    const high = await foot(), names = await page.locator('.deco-tiles button').allTextContents(); await tile(a, 3); await chosen.waitFor(); assert.equal(await chosen.locator('b').textContent(), names[3]); assert.deepEqual(await page.locator('.deco-tiles button').allTextContents(), names); assert.equal(await foot(), high, 'and the room stays as large as it is');
    const at = () => page.evaluate(() => `${window.__visit.world.doc.things.at(-1).at}`), was = await at(); let moved; for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) { await page.keyboard.press(key); if ((moved = await at()) !== was) break; } assert.notEqual(moved, was, 'the arrows move it, and don’t go along the pieces');
    await tile(a, 5); assert.equal((await here(a)).length, 3, 'another one, without putting that one down first'); assert.equal(await chosen.locator('b').textContent(), names[5]); await page.keyboard.press('Escape'); await page.locator('.deco-tabs').waitFor(); assert.equal(await page.locator('.deco').count(), 1);
  }),
  it('has the windows that are put into its walls, and only those', async ({ s, on }) => {
    const ada = await seen(s, 'Ada'), q = { is: 'picture', side: 'back', at: [12, 14], size: [12, 9] }, poster = { is: 'poster', side: 'right', exact: [12, 13], tint: 'sun' }; await furnish(s, ada, { ...ROOM, things: [], more: [poster], windows: [], finish: { needs: 2 } });
    const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 480, height: 360 } }); await inside(a);
    const r = await a.page.evaluate((q) => {
      const { world: w } = window.__visit, r = w.renderer, gl = r.getContext(), v = w.camera.position.clone(), at = (q) => { w.see(); return w.screen(v.set(q.at[0] - 16.25, q.at[1], -13.75)); }, got = {}, hangs = (o) => [...w.furniture.values()][0].visible;
      const ink = () => { const [x, y] = at(q), b = new Uint8Array(4), k = r.getPixelRatio(); window.__noDraw = false; w.stir(true); w.draw(); gl.readPixels((x + w.f.x) * k, (w.H - y - w.f.y) * k, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); window.__noDraw = true; return [...b]; };
      got.wall = ink(); got.none = [w.shell.frames.length, w.shell.pane.children.length, w.windowAt(...at(q))]; w.slide(q, true); got.held = [w.shell.frames.length, w.shell.pane.children.length]; w.slide(q); got.cut = [w.shell.pane.children.length, w.doc.windows.length];
      w.doc.windows = [q]; w.glaze(); w.choose(null); got.glass = ink(); got.there = w.windowAt(...at(q)) === q; got.side = w.wallAt(...at(q)).side; w.show({ ...w.doc, windows: [] }, w.ids); got.again = ink(); got.left = w.shell.frames.length;
      w.show({ ...w.doc, windows: [q, null, { is: 'constructor' }, { is: 'porthole', side: 'back' }] }, w.ids); got.known = w.shell.frames.length === got.held[0]; w.show({ ...w.doc, windows: null }, w.ids); got.own = w.shell.theirs; w.slide(q); got.tried = w.shell.theirs; w.glaze(); w.choose(null); got.own ||= w.shell.theirs;
      const { calm } = w; let now = performance.now() + 1e5; const blew = (shell, windows) => { w.show({ ...w.doc, shell, windows }, w.ids); w.calm = false; const { time } = w.shell, was = time.value; for (let i = 0; i < 20; i++) w.tick(now += 50); w.calm = calm; return [w.shell.alive, time.value > was + 0.3]; };
      const paid = () => { const t = w.shell.cookie, b = new Uint8Array(t.width * 4); r.readRenderTargetPixels(t, 0, t.height / 2, t.width, 1, b); return `${b}`; };
      got.alive = [blew('city', null), blew('daylight', null), blew('city', [q]), blew('daylight', [q]), blew('daylight', []), blew('studio', [q])]; w.show({ ...w.doc, shell: 'daylight', windows: null }, w.ids); const lit = paid(); w.slide(q); w.calm = false; w.tick(now += 500); w.calm = calm; got.kept = paid() === lit; w.glaze(); w.choose(null); got.then = w.shell.alive;
      window.__noDraw = false; const far = { ...q, at: [22, 14] }, lit_ = () => { w.doc.windows = [q]; w.glaze(); w.slide(far); w.doc.windows = [far]; w.glaze(); return !!w.fades; }; got.calm = lit_(); w.calm = false; got.fades = [lit_()]; for (const ms of [0, 130, 300]) { w.tick(now += ms); got.fades.push(w.fades ? w.veil.uniforms.k.value : null); } w.calm = calm; // two pictures over each other, and only for who wants movement
      w.show({ ...w.doc, shell: 'city', windows: null }, w.ids); const thrown = new Set(); w.shell.group.traverse((o) => { if (o.isMesh) o.onBeforeShadow = (r, o_, eye, lamp) => { if (lamp === w.key.shadow.camera) thrown.add(o.userData.part); }; }); w.stir(true); w.draw(); got.thrown = [w.shell.group.children.some((o) => o.userData.part === 'front'), thrown.size > 0, thrown.has('front')]; window.__noDraw = true;
      got.inside = hangs(); const { open } = w; w.open = 0; w.rect = { x: 0, y: 0, w: 300, h: 300 }; w.see(true); got.outside = hangs(); w.open = open; w.see(); return got;
    }, q), apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    assert.deepEqual(r.none, [0, 0, null]); assert.ok(r.held[0] > 0 && r.held[1] === 0, 'where it can’t be there is a frame and no hole'); assert.deepEqual(r.cut, [1, 0], 'moved, it isn’t in the room yet'); assert.ok(apart(r.wall, r.glass) > 12, `${r.wall} and ${r.glass}`); assert.ok(r.there); assert.equal(r.side, 'back');
    assert.deepEqual(r.again, r.wall, 'without it the wall is as it was'); assert.equal(r.left, 0); assert.ok(r.known, 'what isn’t known is left out'); assert.deepEqual([r.tried, r.own], [true, false], 'one that isn’t put down leaves nothing behind'); assert.deepEqual([r.inside, r.outside], [true, false], 'what hangs on the wall that is cut away goes with it');
    assert.deepEqual(r.alive, [['pane', true], ['sun', true], ['pane', true], ['sun', true], [null, false], [null, false]], 'rain falls and leaves move, whoever put the windows in'); assert.ok(r.kept, 'while the first one is only tried the light stays as it was'); assert.equal(r.then, 'sun');
    assert.equal(r.calm, false); assert.deepEqual([r.fades[0], r.fades[1], r.fades[3]], [true, 1, null]); assert.ok(r.fades[2] > 0.2 && r.fades[2] < 0.8, `${r.fades}`); assert.deepEqual(r.thrown, [true, true, false], 'the wall behind us, which nobody sees, throws no shadow on the floor');
  }),
]);
