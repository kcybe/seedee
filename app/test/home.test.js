// One's own room as the page Seedee starts with: who gets it, that one plays there whatever one came for, and that it never stands between somebody and their music.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { cable, collection, gone, line, own, press, there, until } from './steps.js';

const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }], wall: [], ledge: [] };
const ask = async (s, who, address, method, body) => { const r = await s.call.as(who)(address, { method, body }); assert.ok(r.status < 300, r.data?.error); return r.data; };
const furnish = (s, who, room = ROOM) => ask(s, who, '/api/profile/room', 'PUT', room), prefers = (s, who, startInRoom = true) => ask(s, who, '/api/account/preferences', 'PATCH', { startInRoom });
const MORE = ['MPREb_okcomp', 'MPREb_damnce', 'MPREb_amber00'], known = async (s, name) => { const p = await s.member(name); await ask(s, p, '/api/profile', 'PATCH', { seen: true }); return p; };
const starts = async (s, name = 'Ada', room = ROOM) => { const p = await known(s, name); for (const id of MORE) await collection(s, p, id); await prefers(s, p); if (room) await furnish(s, p, room); return p; }; // somebody who starts in their room
const inRoom = (a) => a.page.waitForFunction(() => document.body.dataset.home === 'there' && document.querySelector('.home .browse, .home .transport'), null, { timeout: 40_000 });
const onShelf = async (a) => { await a.page.waitForFunction(() => !('home' in document.body.dataset) && !document.querySelector('#store').open && document.querySelector('.top')); assert.equal(await a.page.locator('.lounge').count(), 0); };
const button = (a, name) => a.page.getByRole('button', { name, exact: true }), near = (a) => a.page.locator('.home[data-near]').waitFor(), rests = (a) => a.page.locator('.home:not([data-near])').waitFor(), choice = (a) => a.page.getByRole('switch', { name: /^Start in your room/ });
const path = (a) => new URL(a.page.url()).pathname, disc = (a, title) => a.page.waitForFunction((t) => window.__cd.cases[window.__cd.S.loaded] && window.__cd.cases[window.__cd.S.loaded].album.title === t, title);

suite('a room to start in', (it) => [
  it('is for who chose it: without the setting the shelf is there, and nothing of a room is loaded', async ({ s, on }) => {
    const ada = await s.member('Ada'); await furnish(s, ada); const a = await on({ as: ada, at: '/shelf' }); await a.at('/'); await onShelf(a); // which has no address of its own then
    assert.deepEqual(await a.page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((p) => /Home\.tsx|home\.css|\/lounge\/(visit|world)/.test(p))), []); assert.equal(await a.page.locator('#still').count(), 0);
  }),
  it('is chosen in the settings, on every device, and given up there too', async ({ s, on }) => {
    const ada = await s.member('Ada'); await furnish(s, ada); const a = await on({ as: ada }), { page } = a; await own(a, 'Settings'); assert.equal(await choice(a).getAttribute('aria-checked') ?? `${await choice(a).isChecked()}`, 'false');
    await choice(a).click(); await until(async () => (await ask(s, ada, '/api/home')).user.preferences.startInRoom === true); await page.click('#store-home'); await a.at('/'); await inRoom(a); assert.deepEqual(await page.evaluate(() => window.__visit.world.doc.things.map((t) => t.is)), ['armchair'], 'it is the one they furnished');
    const b = await on({ as: ada }); await inRoom(b);
    await own(a, 'Settings'); await choice(a).click(); await until(async () => (await ask(s, ada, '/api/home')).user.preferences.startInRoom === false); await page.click('#store-home'); await a.at('/'); await onShelf(a);
  }),
  it('has all the discs, and one puts on whichever is in front', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); const all = await a.shelf(), title = page.locator('#b-title'), first = await title.textContent(); assert.equal(await page.title(), 'Seedee');
    await page.keyboard.press('ArrowRight'); await near(a); await until(async () => await title.textContent() !== first); const others = new Set([first]); for (let i = 0; i < all.length + 1; i++) { others.add(await title.textContent()); await page.keyboard.press(i < all.length / 2 ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(60); } assert.ok(others.size > 1);
    const now = await title.textContent(); await page.click('#load'); await a.view('playing'); await a.playing(); await rests(a); await disc(a, now); assert.equal(path(a), '/');
    await page.locator('.home #tracks li').nth(1).getByRole('button').first().click(); await page.waitForFunction(() => window.__cd.deck.track === 1 || document.querySelector('#tracks li:nth-child(2) [aria-current]')); await page.getByRole('tab', { name: 'Lyrics' }).or(button(a, 'Lyrics')).first().click();
    await page.click('#panel'); await page.locator('.home .sleeve').waitFor({ state: 'detached' }); await page.click('#play'); await page.waitForFunction(() => !window.__cd.deck.playing);
    await button(a, 'Discs').click(); await near(a); await a.view('browse'); assert.equal(await page.textContent('#load'), 'Play', 'one button is enough to get back'); await button(a, 'Back to the room').click(); await a.view('playing'); await rests(a);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.deepEqual([path(a), await page.evaluate(() => document.body.dataset.view)], ['/', 'playing'], 'there is no step back from here');
  }),
  it('is where a disc from the collection, the store and a friend’s goes', async ({ s, on }) => {
    const bea = await known(s, 'Bea'); await collection(s, bea, 'MPREb_okcomp'); const a = await on({ as: await starts(s), at: '/collection' }), { page } = a, playsHere = async () => { await a.at('/'); await inRoom(a); await a.view('playing'); await a.playing(); await rests(a); };
    await page.locator('#page').getByRole('button', { name: /^Play / }).first().click(); await playsHere();
    await page.getByRole('link', { name: 'Collection', exact: true }).last().click(); await a.at('/collection'); await page.evaluate(() => { history.pushState({}, '', '/people/bea'); dispatchEvent(new PopStateEvent('popstate')); }); await page.getByRole('heading', { name: 'Bea', exact: true }).waitFor();
    await page.locator('#page').getByRole('link', { name: /OK Computer/ }).first().click(); await press(a, 'Play disc'); await disc(a, 'OK Computer'); await playsHere();
    await page.evaluate(() => { history.pushState({}, '', '/album/MPREb_okcomp'); dispatchEvent(new PopStateEvent('popstate')); }); await page.locator('.album').waitFor(); await page.click('#store-home'); await a.at('/'); await inRoom(a);
  }),
  it('is the end of the way back, one step at a time', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a, back = () => page.keyboard.press('Escape'); await inRoom(a); await back(); await page.waitForTimeout(200); assert.equal(path(a), '/'); await inRoom(a); assert.equal(await page.locator('#store-back').isVisible(), false, 'there is nowhere to go back to');
    const held = (what) => page.waitForFunction((q) => document.activeElement.matches(q), what); // where the keyboard goes on once a button is gone
    await button(a, 'Discs').press('Enter'); await near(a); await held('#load'); await button(a, 'Back to the room').press('Enter'); await rests(a); await held('.discs'); await button(a, 'Discs').click(); await near(a); await back(); await rests(a);
    await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').first().waitFor(); await back(); await button(a, 'Decorate').waitFor(); await held('.solid'); assert.equal(path(a), '/');
    await page.getByRole('link', { name: 'Collection', exact: true }).last().click(); await a.at('/collection'); await page.locator('#store-back').click(); await a.at('/'); await inRoom(a);
    await page.locator('.home').getByRole('link', { name: 'Shelf' }).click(); await a.at('/shelf'); await onShelf(a); await back(); await a.at('/'); await inRoom(a);
    await page.locator('.home').getByRole('link', { name: 'Shelf' }).click(); await onShelf(a); await page.getByRole('link', { name: 'Your room' }).click(); await a.at('/'); await inRoom(a);
  }),
  it('leaves what is typed into the search alone', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); const front = await page.locator('#b-title').textContent(); await page.evaluate(() => document.querySelector('#find').focus()); for (const key of ['ArrowRight', ' ']) await page.keyboard.press(key); await page.waitForTimeout(200);
    assert.equal(await page.locator('#b-title').textContent(), front); assert.equal(await page.evaluate(() => document.body.dataset.view), 'browse');
  }),
  it('is one to look at from the start for who has none, and nothing is saved until they change it', async ({ s, on }) => {
    const ada = await starts(s, 'Ada', null), a = await on({ as: ada }), { page } = a; await inRoom(a); assert.ok(await page.evaluate(() => window.__visit.world.doc.things.length) > 2, 'it isn’t empty'); assert.equal((await ask(s, ada, '/api/home')).room, null);
    await button(a, 'Make it yours').click(); const tiles = page.locator('.deco-tiles button'); await tiles.first().waitFor(); await page.keyboard.press('Escape'); await button(a, 'Make it yours').waitFor(); await page.waitForTimeout(1200); assert.equal((await ask(s, ada, '/api/home')).room, null);
    await page.click('#load'); await a.playing();
  }),
  it('that a newer Seedee furnished has the player all the same, and stays as it is', async ({ s, on }) => {
    const ada = await starts(s); await ask(s, ada, '/api/profile/room', 'PUT', ROOM); const a = await on({ as: ada }), { page } = a; await inRoom(a);
    await page.route('**/api/home', async (route) => { const r = await route.fetch({ url: s.url + '/api/home' }), json = await r.json(); return route.fulfill({ response: r, json: { ...json, room: { ...json.room, v: 99, things: [{ is: 'hologram', at: [1, 1] }] } } }); });
    await page.reload(); await there(a); await inRoom(a); await button(a, 'Decorate').click(); await page.getByText('A newer Seedee furnished this room').waitFor(); assert.equal(await page.locator('.deco-tiles').count(), 0); await page.click('#load'); await a.playing();
  }),
  it('that can’t be had leaves the shelf, which plays', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }); await inRoom(a); await a.page.close(); await a.context.route('**/lounge/visit.js*', (route) => route.abort());
    const b = await on({ context: a.context }); await onShelf(b); await b.page.click('#load'); await b.playing(); assert.equal(path(b), '/');
  }),
  it('that is too slow here leaves the shelf too, on this device, and says so where it is chosen', async ({ s, on }) => {
    const ada = await starts(s), a = await on({ as: ada, first: () => { if (!sessionStorage.been) { sessionStorage.been = 1; localStorage.setItem('seedee.start', 'shelf'); } } }), { page } = a; await onShelf(a); assert.equal((await ask(s, ada, '/api/home')).user.preferences.startInRoom, true);
    await own(a, 'Settings'); await page.getByText('This device is slow at drawing rooms').waitFor(); await button(a, 'Start there on this device all the same').click(); await page.click('#store-home'); await inRoom(a); await page.reload(); await inRoom(a);
  }),
  it('has its picture there while the server is asked, for a second, and then a word about the wait', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); await page.evaluate(async () => { const { keepStill } = await import('/src/lib/still.ts'), { preferences } = await import('/src/lib/preferences.ts'); keepStill({ whose: preferences.now.whose, key: '1', at: { x: 16, y: 60, w: 800, h: 500, round: 24, W: innerWidth, H: innerHeight }, page: '#fff', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }); });
    let answer; const held = new Promise((ok) => { answer = ok; }); await page.route(/\/api\/(server|home)$/, async (route) => { await held; await route.fallback(); }); // it is asked for what is on the shelf at once
    const seen = () => page.evaluate(() => ['#still', '.welcome'].map((e) => !!document.querySelector(e)?.checkVisibility({ visibilityProperty: true })));
    await page.addInitScript(() => { window.saw = new Set(); const look = () => { const card = document.querySelector('.welcome[data-waits]:not([data-quiet])'); if (card) { window.since ??= performance.now(); if (performance.now() - since < 700) saw.add(['#still', '.welcome'].map((e) => !!document.querySelector(e)?.checkVisibility({ visibilityProperty: true })).join()); } requestAnimationFrame(look); }; look(); });
    await page.reload(); await page.waitForFunction(() => window.since && performance.now() - since > 1300); assert.deepEqual(await page.evaluate(() => [...saw]), ['true,false']); assert.deepEqual(await seen(), [false, true]); answer(); await there(a); await inRoom(a);
  }),
  it('goes on playing when the graphics card is lost, shows its picture, and comes back to where the eye rests', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); await page.click('#load'); await a.view('playing'); await a.playing();
    await page.evaluate(async () => { const { keepStill } = await import('/src/lib/still.ts'), { preferences } = await import('/src/lib/preferences.ts'); keepStill({ whose: preferences.now.whose, key: '1', at: { x: 16, y: 60, w: 800, h: 500, round: 24, W: innerWidth, H: innerHeight }, page: '#fff', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }); });
    await page.evaluate(() => { window.card = __cd.stage.renderer.getContext().getExtension('WEBGL_lose_context'); card.loseContext(); }); await page.waitForFunction(() => document.body.dataset.home === '' && document.querySelector('#still')?.checkVisibility());
    await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); await page.evaluate(() => card.restoreContext()); await inRoom(a); assert.deepEqual(await page.evaluate(() => { const { close, start, stand } = window.__visit.world; return [close, start.by, stand.t, !!stand.to]; }), [0, true, 1, true]);
  }),
  it('is there without the server', async ({ s, on }) => {
    const a = await on({ as: await starts(s), at: '/album/MPREb_okcomp' }), { page } = a; await press(a, 'Keep on this device'); await line(a, 'On this device'); const c = await cable(a); await page.click('#store-home'); await inRoom(a); await gone(a, c); await page.reload(); await there(a); await inRoom(a); assert.deepEqual(await page.evaluate(() => window.__visit.world.doc.things.map((t) => t.is)), ['armchair']);
    c.cut = false; await page.evaluate(() => dispatchEvent(new Event('online'))); await inRoom(a);
  }),
  it('is nobody’s who isn’t signed in, and leaves no picture behind', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); await page.evaluate(() => localStorage.setItem('seedee.still', JSON.stringify({ whose: 'x', key: '1', at: { x: 0, y: 0, w: 9, h: 9, round: 0, W: 9, H: 9 }, page: '#fff', src: 'data:,' })));
    await own(a, 'Settings'); await page.getByRole('button', { name: 'Sign out' }).click(); await page.getByRole('link', { name: 'Sign in' }).waitFor(); await onShelf(a); assert.deepEqual(await page.evaluate(() => [localStorage.getItem('seedee.still'), document.querySelectorAll('#still').length]), [null, 0]);
    await page.click('#load'); await a.playing();
  }),
  it('shows all of the room, and the player with what is beside it while a disc plays', async ({ s, on }) => {
    for (const viewport of [{ width: 1280, height: 820 }, { width: 390, height: 844 }]) {
      const a = await on({ as: await starts(s, viewport.width > 500 ? 'Ada' : 'Bea'), viewport }), { page } = a; await inRoom(a);
      // where the player is on the page, how large it is, and whether something lies over it
      const player = () => page.evaluate(() => { const w = __visit.world, f = document.querySelector('.home').getBoundingClientRect(), c = w.player.group.position.clone(); w.player.group.getWorldPosition(c); const [x, y] = w.screen(c), at = [x + f.left, y + f.top], over = document.elementFromPoint(...at)?.className; return { in: at[0] > f.left && at[0] < f.right && at[1] > f.top && at[1] < f.bottom, over, h: w.stands().h }; });
      const all = await player(); assert.deepEqual([all.in, all.over], [true, 'floor']); await page.click('#load'); await a.view('playing'); await a.playing(); await rests(a); const by = await player(); assert.deepEqual([by.in, by.over], [true, 'floor']); assert.ok(by.h < all.h * 0.8, `${by.h} of ${all.h}`);
      await page.locator('.floor').hover({ position: { x: 100, y: 120 } }); await page.mouse.wheel(0, 200); await until(async () => (await player()).h > by.h * 1.25); await page.mouse.wheel(0, -200); await until(async () => (await player()).h === by.h); // a step back from it, and to it again
      await page.click('#eject'); await a.view('browse'); await button(a, 'Back to the room').click(); await rests(a); assert.equal((await player()).h, all.h);
      // on a phone there isn't room for all of it, and a window somebody has put in is something to see as well
      if (viewport.width < 500) { const x = await page.evaluate(async () => { const { fit } = await import('/src/lounge/rest.js'), w = window.__visit.world, was = w.doc.windows, { cover } = w.start, x = (windows) => { w.doc.windows = windows; return fit(w, false, cover).x; }, out = [x(null), x([{ is: 'sash', side: 'back', at: [24, 13.5], size: [7.4, 12] }])]; w.doc.windows = was; return out; }); assert.ok(x[1] > x[0] + 1, `${x}`); }
    }
  }),
  it('has the keys for what plays, also for who comes back from the shelf or a page', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a; await inRoom(a); await page.click('#load'); await a.view('playing'); await a.playing();
    await page.locator('.home').getByRole('link', { name: 'Shelf' }).click(); await onShelf(a); await a.view('browse'); await page.keyboard.press('Escape'); await a.at('/'); await inRoom(a); await a.view('playing'); await page.locator('.home #play').waitFor();
    await page.evaluate(() => { __cd.room('#c8591c', 0); }); assert.deepEqual(await page.evaluate(() => [document.documentElement, document.querySelector('.home .transport')].map((e) => getComputedStyle(e).getPropertyValue('--marked'))), ['#000000', ''], 'the glass is dark in any room, and marks as it always did');
    await button(a, 'Discs').click(); await a.view('browse'); await page.getByRole('link', { name: 'Collection', exact: true }).last().click(); await a.at('/collection'); await page.click('#store-home'); await inRoom(a); await a.view('playing');
  }),
  it('lets a click hurry the disc, and one beside an open menu only shut that', async ({ s, on }) => {
    const a = await on({ as: await starts(s), calm: false }), { page } = a; await inRoom(a); const menu = page.locator('.home [role=menu]'), open = () => page.locator('.home .chooser > button').click(), floor = { position: { x: 300, y: 260 } };
    await page.evaluate(() => { const { press } = __visit; __visit.press = () => { window.pressed = (window.pressed ?? 0) + 1; __visit.press = press; return { front: true }; }; });
    await open(); await menu.waitFor(); await page.locator('.floor').click(floor); await menu.waitFor({ state: 'detached' }); await page.waitForTimeout(200); assert.deepEqual(await page.evaluate(() => [window.pressed, document.body.dataset.view]), [undefined, 'browse']);
    await page.click('#load'); await a.view('loading'); const t = Date.now(); await page.locator('.floor').click(floor); await a.view('playing'); assert.ok(Date.now() - t < 4300, `${Date.now() - t} ms`); assert.equal(await page.evaluate(() => window.pressed), undefined);
    await page.locator('.home').getByRole('link', { name: 'Shelf' }).click(); await onShelf(a); await page.locator('.top .chooser > button').click(); await page.locator('.top [role=menu]').waitFor(); await page.keyboard.press('Escape'); await page.locator('.top [role=menu]').waitFor({ state: 'detached' }); assert.equal(path(a), '/shelf'); await page.keyboard.press('Escape'); await a.at('/');
  }),
  it('is another one as soon as somebody else is here', async ({ s, on }) => {
    const bea = await starts(s, 'Bea', { ...ROOM, things: [] }), a = await on({ as: await starts(s) }), { page } = a; await inRoom(a);
    await page.evaluate(async ({ token, key }) => { const { setPass, link } = await import('/src/lib/server.ts'); setPass({ token, key }); link.set({ up: false }); link.set({ up: true }); }, bea);
    await page.waitForFunction(() => window.__visit.of?.handle === 'bea' && document.body.dataset.home === 'there'); assert.equal(await page.evaluate(() => window.__visit.world.doc.things.length), 0); await page.click('#load'); await a.playing();
  }),
  it('is tried again once the server is back, or by who switches it on', async ({ s, on }) => {
    const a = await on({ as: await starts(s) }), { page } = a, trouble = () => page.evaluate(async () => { (await import('/src/lib/home.ts')).without('trouble'); }); await inRoom(a); await trouble(); await onShelf(a);
    await page.evaluate(async () => { const { link } = await import('/src/lib/server.ts'); link.set({ up: false }); link.set({ up: true }); }); await inRoom(a); await trouble(); await onShelf(a);
    await own(a, 'Settings'); for (const on of [false, true]) { await choice(a).click(); await until(() => page.evaluate(async (on) => (await import('/src/lib/preferences.ts')).preferences.now.startInRoom === on, on)); } await page.click('#store-home'); await inRoom(a);
  }),
  it('is drawn by the processor for who wants it all the same', async ({ s, on }) => {
    const drawn = () => { window.__noDraw = false; for (const { prototype: p } of [WebGLRenderingContext, WebGL2RenderingContext]) { const { getParameter } = p; p.getParameter = function (what) { return what === 37446 ? 'llvmpipe (LLVM 17.0.6, 256 bits)' : getParameter.call(this, what); }; } }; // it is drawn for real, and only the name is made up
    const a = await on({ as: await starts(s), first: drawn }), { page } = a; await page.waitForFunction(() => localStorage.getItem('seedee.start') === 'shelf'); await onShelf(a); assert.equal(await page.evaluate(() => localStorage.getItem('seedee.still')), null);
    await own(a, 'Settings'); await button(a, 'Start there on this device all the same').click(); await page.click('#store-home'); await inRoom(a); assert.deepEqual(await page.evaluate(() => [__visit.ready, __visit.slow, __visit.world.calm]), [true, true, true]); await page.click('#load'); await a.view('playing'); await a.playing(); await page.reload(); await there(a); await inRoom(a);
  }),
  it('leaves no picture behind that is somebody else’s, of a room nobody starts in any more, or of how it was', async ({ s, on }) => {
    const ada = await starts(s), a = await on({ as: ada }), { page } = a, kept = (how) => page.evaluate(async (how) => { const { takeStill, still, hang } = await import('/src/lib/still.ts'), { preferences } = await import('/src/lib/preferences.ts'), { whose } = preferences.now, at = { x: 0, y: 0, w: 9, h: 9, round: 0, W: 9, H: 9 }, canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const take = (name) => { takeStill(whose, { canvas, name, page: '#fff', at }); return still().key; }; if (how === 'again') { const [one, two, three] = [take('a'), take('b'), take('a')]; return [one === three, one !== two]; } take('a'); hang(how === 'theirs' ? 'somebody else' : whose); return [!!still(), !!document.querySelector('#still')]; }, how);
    await inRoom(a); assert.deepEqual(await kept('again'), [true, true]); assert.deepEqual(await kept('mine'), [true, true]); assert.deepEqual(await kept('theirs'), [false, false]); await kept('mine'); await prefers(s, ada, false); await page.reload(); await there(a); await onShelf(a); assert.deepEqual(await page.evaluate(() => [localStorage.getItem('seedee.still'), document.querySelectorAll('#still').length]), [null, 0]);
  }),
  it('can be left by a phone’s own Back, and has a search there', async ({ s, on }) => {
    const ada = await starts(s), a = await on({ as: ada, viewport: { width: 390, height: 844 } }), { page } = a, modal = () => page.locator('#store:modal').count(), field = page.locator('#find'), seen = () => page.evaluate(() => { const b = document.querySelector('.find').getBoundingClientRect(); return getComputedStyle(document.querySelector('.find')).opacity === '1' && b.left >= 0 && b.right <= innerWidth && document.querySelector('.find').contains(document.elementFromPoint(b.left + 60, b.top + 20)); });
    await inRoom(a); assert.equal(await modal(), 0, 'the browser has nothing to shut'); await field.focus(); assert.ok(await seen(), 'over the bar as long as one types'); await field.blur(); await button(a, 'Search').click(); await a.at('/store'); assert.equal(await modal(), 1); await page.waitForFunction(() => document.activeElement.id === 'find'); assert.ok(await seen());
    await page.click('#store-home'); await inRoom(a); assert.equal(await modal(), 0); await page.evaluate(() => { history.pushState({}, '', '/people/ada/room'); dispatchEvent(new PopStateEvent('popstate')); }); await page.waitForFunction(() => document.body.dataset.lounge === 'room'); assert.equal(await modal(), 1);
    for (const width of [320, 351, 360, 375, 390]) { await page.setViewportSize({ width, height: 780 }); const [sideways, left] = await (await page.waitForFunction(() => { const s = document.querySelector('#store'); return document.body.dataset.lounge === 'room' && [s.scrollWidth - s.clientWidth, innerWidth - document.querySelector('.bar .own').getBoundingClientRect().right]; })).jsonValue(); /* while the room finds its new size the bar is that of any page */ assert.ok(sideways <= 0 && left >= 11, `at ${width} the bar is ${sideways} too long, and ends ${left} before the edge`); }
    await button(a, 'Search').click(); await a.at('/store');
  }),
  it('can be furnished from by the discs, and each step back is one', async ({ s, on }) => {
    const ada = await starts(s), a = await on({ as: ada }), { page } = a, tiles = page.locator('.deco-tiles button'); await inRoom(a); await button(a, 'Discs').click(); await near(a);
    await button(a, 'Decorate').click(); await tiles.first().waitFor(); await button(a, 'Sofa').waitFor({ state: 'detached' }); await tiles.and(button(a, 'Duck with headphones')).first().click(); await until(async () => (await ask(s, ada, '/api/home')).room?.things.some((t) => t.is === 'duck'));
    await page.keyboard.press('Escape'); assert.ok(await tiles.count(), 'the duck was let go first'); await page.keyboard.press('Escape'); await button(a, 'Decorate').waitFor(); await near(a); await page.keyboard.press('Escape'); await rests(a);
    await page.click('#load'); await a.view('playing'); await a.playing(); await rests(a); assert.equal(path(a), '/');
  }),
  it('is given back with a word by a server too old to know it', async ({ s, on }) => {
    const ada = await known(s, 'Ada'), a = await on({ as: ada }), { page } = a, said = page.getByText('Your Seedee server is too old for this. Update it first.'); await page.route('**/api/home', async (r) => { const res = await r.fetch({ url: s.url + '/api/home' }), home = await res.json(); delete home.user?.preferences.startInRoom; delete home.room; await r.fulfill({ response: res, json: home }); });
    await own(a, 'Settings'); await choice(a).click(); await said.first().waitFor(); assert.equal(await choice(a).getAttribute('aria-checked') ?? `${await choice(a).isChecked()}`, 'false'); await page.click('#store-home'); await a.at('/'); await onShelf(a);
  }),
  it('is offered once, in one’s own', async ({ s, on }) => {
    const ada = await known(s, 'Ada'); await furnish(s, ada); const at = '/people/ada/room', offer = (a) => a.page.getByRole('group', { name: 'Start in your room' }), inside = (a) => a.page.waitForFunction(() => document.body.dataset.lounge === 'room', null, { timeout: 40_000 });
    const a = await on({ as: ada, at }); await inside(a); await offer(a).waitFor(); await a.page.reload(); await inside(a); await a.page.waitForTimeout(300); assert.equal(await offer(a).count(), 0, 'not a second time here');
    const b = await on({ as: ada, at }); await inside(b); await offer(b).getByRole('button', { name: 'No thanks' }).click(); await offer(b).waitFor({ state: 'detached' }); await until(async () => (await ask(s, ada, '/api/home')).user.preferences.startInRoom === false);
    const c = await on({ as: ada, at }); await inside(c); await c.page.waitForTimeout(300); assert.equal(await offer(c).count(), 0, 'nor anywhere else after a no');
    const bea = await known(s, 'Bea'); await furnish(s, bea); const d = await on({ as: bea, at: '/people/bea/room' }); await inside(d); await offer(d).getByRole('button', { name: 'Yes' }).click(); await inRoom(d); await until(async () => (await ask(s, bea, '/api/home')).user.preferences.startInRoom === true); await d.page.click('#store-home'); await d.at('/'); await inRoom(d);
  }),
], 180_000);
