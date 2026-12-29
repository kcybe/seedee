// The one menu of a disc or a song: how it is asked for with a mouse, a finger and the keys, and what is in it.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { collection, fillUp, middle, phone, until } from './steps.js';

const menu = (a) => a.page.locator('.things'), entries = (a) => menu(a).getByRole('menuitem').allTextContents(), gone = (a) => a.page.waitForFunction(() => !document.querySelector('.pop'));
const pick = (a, name) => menu(a).getByRole('menuitem', { name, exact: true }).click(), focused = (a) => a.page.evaluate(() => { const e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.querySelector('strong')?.textContent || e.textContent; });
const said = (a, text) => a.page.waitForFunction((text) => [...document.querySelectorAll('.note')].some((n) => n.textContent === text), text);
const inLine = (a) => a.page.evaluate(async () => (await import('/src/lib/line.ts')).inLine().map((w) => w.song?.title ?? w.album.title));

suite('the menu', (it) => [
  it('with a mouse: a right click on a tile, the three dots on its cover, and a row of songs', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada, at: '/collection' }), { page } = a, tile = page.locator('.grid .tile', { hasText: 'OK Computer' }), at = await middle(tile);
    await page.mouse.click(...at, { button: 'right' }); await menu(a).waitFor();
    assert.deepEqual(await entries(a), ['Play', 'Play next', 'Play later', 'Love', 'Start radio', 'Go to the record', 'Go to the artist', 'Keep on this device', 'Remove from collection']);
    const box = await menu(a).boundingBox(); assert.ok(Math.abs(box.x - at[0]) < 2 && Math.abs(box.y - at[1] - 2) < 2 || box.y + box.height <= 588, JSON.stringify([box, at]));
    assert.equal(new URL(page.url()).pathname, '/collection'); assert.equal(await page.locator('.pop').count(), 1);
    // beside it another one: that disc has its menu then, and a click only shuts it
    const other = await middle(page.locator('.grid .tile', { hasText: 'Kid A' })); await page.mouse.click(...at, { button: 'right' }); await page.mouse.click(box.x > 400 ? 30 : 880, 590); await gone(a); assert.equal(await focused(a), 'OK Computer');
    await page.mouse.click(...at, { button: 'right' }); await menu(a).waitFor(); await page.mouse.click(...other, { button: 'right' }).catch(() => {}); await until(async () => (await menu(a).locator('p').textContent()) === 'Kid A' || (await menu(a).locator('p').textContent()) === 'OK Computer'); await page.keyboard.press('Escape'); await gone(a);
    assert.equal(new URL(page.url()).pathname, '/collection', 'Escape only shut the menu');
    // the dots
    await tile.hover(); const dots = page.locator('.grid li', { hasText: 'OK Computer' }).locator('.dots'); assert.equal(await dots.evaluate((e) => getComputedStyle(e).opacity), '1'); await dots.click(); await menu(a).waitFor(); await page.mouse.move(1, 1); assert.equal(await dots.evaluate((e) => getComputedStyle(e).opacity), '1', 'they stay while it is there');
    await pick(a, 'Love'); await said(a, 'Loved OK Computer'); await tile.getByRole('img', { name: 'Favourite' }).waitFor(); assert.equal(await focused(a), 'OK Computer');
    await page.mouse.click(...at, { button: 'right' }); assert.ok((await entries(a)).includes('No longer love')); await pick(a, 'Go to the record'); await a.at('/album/MPREb_okcomp');
    // a row: its buttons are as they were, and there are no dots
    const row = page.locator('.list li').nth(1); await row.hover(); assert.equal(await row.locator('.dots').isVisible(), false); assert.equal(await row.locator('.dot:visible').count(), 3);
    await page.mouse.click(...await middle(row), { button: 'right' }); await menu(a).waitFor(); assert.deepEqual(await entries(a), ['Play', 'Play next', 'Play later', 'Put on a disc…', 'Love', 'Start radio', 'Go to the artist'], 'not the page one is on');
    const name = await menu(a).locator('p').textContent(); await pick(a, 'Put on a disc…'); await page.locator('.to-disc').getByText(`Add ${name} to a disc`).waitFor(); await page.keyboard.press('Escape'); await gone(a);
    await page.mouse.click(...await middle(row), { button: 'right' }); await pick(a, 'Love'); await row.getByRole('button', { name: `Love ${name}`, pressed: true }).waitFor();
    await page.mouse.click(...await middle(row), { button: 'right' }); await pick(a, 'Play'); await a.playing(); assert.equal(await a.title(), name);
  }),
  it('what takes a disc out of the collection leads on to the one beside it', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const id of ['MPREb_okcomp', 'MPREb_damnce']) await collection(s, ada, id); const a = await on({ as: ada, at: '/collection' }), { page } = a, { keyboard } = page;
    await page.locator('.grid .tile').nth(1).focus(); const third = await page.locator('.grid .tile strong').nth(2).textContent();
    await keyboard.press('Shift+F10'); await menu(a).waitFor(); assert.equal(await focused(a), 'Play'); await keyboard.press('End'); assert.equal(await focused(a), 'Remove from collection'); await keyboard.press('Enter');
    await until(async () => (await page.locator('.grid .tile').count()) === 2); await until(async () => (await focused(a)) === third);
    await keyboard.press('ContextMenu'); await menu(a).waitFor(); await keyboard.press('Escape'); await gone(a); assert.equal(await focused(a), third);
    // it can be put back, as from its page
    await keyboard.press('Control+z'); await until(async () => (await page.locator('.grid .tile').count()) === 3);
    // with none beside it the page has the keyboard, and the filter is still there with one disc left, and as long as somebody is in it
    const field = page.getByLabel('Filter your discs'); for (const [q, left] of [['kid', 2], ['ok comp', 1]]) {
      await field.fill(q); await page.waitForFunction(() => document.querySelectorAll('.grid .tile').length === 1); await keyboard.press('ArrowDown'); await keyboard.press('Shift+F10'); await menu(a).waitFor(); await keyboard.press('End'); await keyboard.press('Enter');
      await page.getByText('No disc like that').waitFor(); assert.equal(await page.evaluate(() => __cd.collection.discs.length), left); await until(async () => (await focused(a)) === 'page'); assert.equal(await field.inputValue(), q);
    }
    await field.focus(); await field.fill(''); await page.locator('.grid .tile', { hasText: 'DAMN' }).waitFor(); assert.equal(await focused(a), 'Filter your discs');
  }),
  it('a disc that is on its way to this device can be stopped, by the same word as on its page', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada, at: '/collection' }), { page } = a, tile = page.locator('.grid .tile', { hasText: 'OK Computer' }), last = async () => { await tile.click({ button: 'right' }); await menu(a).waitFor(); return (await entries(a)).at(-2); };
    let come; const held = new Promise((ok) => { come = ok; }); await page.route('**/api/stream/**', async (r) => { await held; return r.fallback().catch(() => {}); });
    assert.equal(await last(), 'Keep on this device'); await pick(a, 'Keep on this device'); await said(a, 'OK Computer comes to this device'); await gone(a); assert.equal(await last(), 'Stop'); await page.keyboard.press('Escape'); await gone(a);
    await tile.click(); await page.locator('#where').getByRole('button', { name: 'Stop' }).waitFor(); await page.goBack(); await tile.waitFor(); assert.equal(await last(), 'Stop'); await pick(a, 'Stop'); await said(a, 'OK Computer is off this device'); await gone(a); assert.equal(await last(), 'Keep on this device'); come();
  }),
  it('on the shelf: the disc that is pointed at, and with the keys the one in front', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const id of ['MPREb_okcomp', 'MPREb_damnce']) await collection(s, ada, id); const a = await on({ as: ada, viewport: { width: 1280, height: 820 } }), { page } = a, { keyboard, mouse } = page;
    await page.waitForFunction(() => !__cd.S.busy && __cd.S.part === 0 && __cd.S.cursor === __cd.S.focus && !__cd.sweeping()); await page.waitForTimeout(500);
    const spot = (n) => page.evaluate((n) => { const { cases, S, stage } = __cd, [x, y] = stage.toScreen(cases[S.focus + n].group.position); return [x * innerWidth, (1 - y) * innerHeight]; }, n);
    await keyboard.press('Shift+F10'); await menu(a).waitFor(); assert.equal(await menu(a).locator('p').textContent(), await page.textContent('#b-title')); await keyboard.press('Escape'); await gone(a); assert.equal(await focused(a), 'browse');
    await page.getByRole('button', { name: /^More for/ }).click(); await menu(a).waitFor(); await keyboard.press('Escape'); await gone(a);
    // the one beside it, which stays where it is
    const front = await page.textContent('#b-title'), n = await page.evaluate(() => (__cd.S.focus ? -1 : 1)), other = await page.evaluate((n) => __cd.cases[__cd.S.focus + n].album.title, n);
    await mouse.click(...await spot(n), { button: 'right' }); await menu(a).waitFor(); assert.equal(await menu(a).locator('p').textContent(), other); await page.waitForTimeout(400); assert.equal(await page.textContent('#b-title'), front, 'a right press brings nothing to the front'); await pick(a, 'Go to the record'); await page.locator('.album h1', { hasText: other }).waitFor();
    await page.click('#store-home'); await a.closed(); await mouse.click(...await spot(0), { button: 'right' }); await menu(a).waitFor(); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => __cd.S.loaded), null); await pick(a, 'Play'); await a.playing(); assert.equal(await page.evaluate(() => __cd.catalog[__cd.S.loaded].title), front);
    // the songs beside the player
    await a.view('playing'); await page.waitForFunction(() => !__cd.S.busy); const row = page.locator('#tracks li').nth(1); await row.click({ button: 'right' }); await menu(a).waitFor(); await pick(a, 'Play next'); await until(async () => (await inLine(a)).length === 1);
  }),
  it('with a finger: held it has its menu, and on a phone a row has the heart and the dots alone', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada, at: '/collection' }), { page } = a, finger = await phone(a), tile = page.locator('.grid .tile', { hasText: 'OK Computer' });
    await finger.hold(await middle(tile)); await menu(a).waitFor(); assert.equal(await menu(a).locator('p').textContent(), 'OK Computer'); await page.waitForTimeout(500); assert.equal(new URL(page.url()).pathname, '/collection', 'it isn’t opened by letting go'); assert.equal(await menu(a).count(), 1);
    await finger.tap(await middle(menu(a).getByRole('menuitem', { name: 'Play later' }))); await gone(a); await a.view('playing'); // nothing was in the player
    await a.playing(); await page.goto(new URL('/album/MPREb_okcomp', page.url()).href); await page.locator('.list li').first().waitFor();
    // neither when it moves, nor with a second finger, nor for a moment
    const row = page.locator('.list li').nth(1), at = await middle(row.locator('button').first());
    await finger.down(at); await finger.move([at[0], at[1] - 30]); await page.waitForTimeout(700); await finger.up(); assert.equal(await menu(a).count(), 0);
    await finger.down(at); await finger.down(at, [at[0] + 60, at[1]]); await page.waitForTimeout(700); await finger.up(); assert.equal(await menu(a).count(), 0);
    const seen = (row) => row.evaluate((li) => [...li.querySelectorAll('button')].filter((b) => b.checkVisibility()).map((b) => b.className)); assert.deepEqual(await seen(row), ['', 'love', 'dots']);
    const [name, room] = await row.evaluate((li) => [li.querySelector('span'), li].map((e) => e.getBoundingClientRect().width)); assert.ok(name > room * 0.6, `${name} of ${room}`);
    const dots = row.locator('.dots'); await finger.tap(await middle(dots)); await menu(a).waitFor(); assert.ok(await dots.evaluate((b) => b.ariaExpanded === 'true')); const m = await menu(a).evaluate((e) => { const r = e.getBoundingClientRect(); return { in: r.left >= 12 && r.right <= innerWidth - 12 && r.top >= 12 && r.bottom <= innerHeight - 12, whole: e.scrollHeight <= e.clientHeight + 1, least: Math.min(...[...e.querySelectorAll('button')].map((b) => b.offsetHeight)) }; }); assert.deepEqual({ ...m, least: m.least >= 44 }, { in: true, whole: true, least: true });
    await finger.tap(await middle(menu(a).getByRole('menuitem', { name: 'Love' }))); await row.getByRole('button', { name: /^Love/, pressed: true }).waitFor();
    // a song the search found
    await page.goto(new URL('/search?q=humble', page.url()).href); const song = page.locator('.songs li').first(); await song.waitFor(); assert.deepEqual(await seen(song), ['love', 'dots']); assert.ok(await song.evaluate((li) => li.offsetHeight < 80), 'one line');
    await finger.hold(await middle(song.locator('a'))); await menu(a).waitFor(); assert.ok((await entries(a)).includes('Put on a disc…')); assert.equal(new URL(page.url()).pathname, '/search');
    await finger.tap([5, 5]); await gone(a); assert.equal(new URL(page.url()).pathname, '/search', 'beside it a finger only shuts it');
    // the tile of a disc one has: its button is on the cover, and the name has all of the width
    await page.goto(new URL('/collection', page.url()).href); await tile.waitFor(); const it = await page.locator('.grid li', { hasText: 'OK Computer' }).evaluate((li) => { const b = li.querySelector('.play').getBoundingClientRect(), c = li.querySelector('.case').getBoundingClientRect(), t = li.querySelector('strong'); return [b.bottom <= c.bottom && b.right <= c.right && b.left > c.left, getComputedStyle(li.querySelector('.play')).opacity, getComputedStyle(t).paddingRight, !!li.querySelector('.dots')?.checkVisibility()]; }); assert.deepEqual(it, [true, '1', '0px', false]);
  }),
  it('a finger on the shelf: held on a disc, and not while it pulls the shelf along', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const id of ['MPREb_okcomp', 'MPREb_damnce']) await collection(s, ada, id); const a = await on({ as: ada }), { page } = a, finger = await phone(a);
    const still = () => page.waitForFunction(() => !__cd.S.busy && __cd.S.part === 0 && __cd.S.cursor === __cd.S.focus && !__cd.sweeping()), spot = () => page.evaluate(() => { const { cases, S, stage } = __cd, [x, y] = stage.toScreen(cases[S.focus].group.position); return [x * innerWidth, (1 - y) * innerHeight]; });
    await still(); await page.waitForTimeout(500); const at = await spot(), front = await page.textContent('#b-title');
    await finger.hold(at); await menu(a).waitFor(); assert.equal(await menu(a).locator('p').textContent(), front); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => __cd.S.loaded), null, 'letting go puts nothing in'); await finger.tap([200, 5]); await gone(a);
    const dir = await page.evaluate(() => (__cd.S.focus ? 1 : -1)); await finger.down(at); for (let i = 1; i <= 8; i++) await finger.move([at[0] + dir * i * 10, at[1]]); await page.waitForTimeout(700); assert.equal(await menu(a).count(), 0); await finger.up(); await still(); assert.notEqual(await page.textContent('#b-title'), front, 'it was pulled along');
    await finger.tap(await middle(page.getByRole('button', { name: /^More for/ }))); await menu(a).waitFor(); await finger.tap(await middle(menu(a).getByRole('menuitem', { name: 'Go to the record' }))); await page.locator('.album').waitFor();
  }),
  it('a disc that was left in the middle goes on from there, or from the start', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada }), { page } = a, tile = page.locator('.grid .tile', { hasText: 'Kid A' }), at = () => page.evaluate(() => ({ n: __cd.S.track, at: __cd.deck.el.currentTime }));
    const leave = async () => { await page.evaluate(() => __cd.playTrack(2)); await page.waitForFunction(() => __cd.S.track === 2 && __cd.deck.playing && __cd.deck.el.currentTime > 0.1); await page.evaluate(() => { __cd.deck.el.currentTime = 60; }); await page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 60); await page.goto(new URL('/collection', page.url()).href); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse'); await tile.waitFor(); };
    await page.evaluate(() => __cd.focus(__cd.catalog.findIndex((d) => d.title === 'Kid A'))); await a.front('Kid A'); await page.click('#load'); await a.view('playing'); await a.playing(); await leave();
    await tile.click({ button: 'right' }); await menu(a).waitFor(); assert.deepEqual((await entries(a)).slice(0, 3), ['Go on', 'Play from the start', 'Play next']); await menu(a).getByRole('menuitem', { name: /^Go on with song 3, .+, at 1:0\d$/ }).click(); await a.view('playing'); await a.playing(); let is = await at(); assert.ok(is.n === 2 && is.at >= 55, JSON.stringify(is));
    await leave(); await tile.click({ button: 'right' }); await pick(a, 'Play from the start'); await a.view('playing'); await a.playing(); is = await at(); assert.ok(is.n === 0 && is.at < 30, JSON.stringify(is));
    // the same on the shelf, and the others have been left nowhere
    await leave(); await page.click('#store-home'); await a.closed(); await a.front('Kid A'); await page.getByRole('button', { name: /^More for/ }).click(); await menu(a).waitFor(); assert.deepEqual((await entries(a)).slice(0, 2), ['Go on', 'Play from the start']); await pick(a, 'Play from the start'); await a.view('playing'); await a.playing(); is = await at(); assert.ok(is.n === 0 && is.at < 30, JSON.stringify(is));
    await page.evaluate(() => { history.pushState({}, '', '/collection'); dispatchEvent(new PopStateEvent('popstate')); }); await page.locator('.grid .tile', { hasText: 'OK Computer' }).click({ button: 'right' }); await menu(a).waitFor(); assert.equal((await entries(a))[0], 'Play');
  }),
  it('fields and links that lead out of Seedee keep the menu of the browser, and so does whoever holds Shift', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/collection' }), { page } = a;
    await page.evaluate(() => { window.kept = []; addEventListener('contextmenu', (e) => { kept.push(!e.defaultPrevented); e.preventDefault(); }); });
    const right = async (it, how) => { await it.click({ button: 'right', ...how }); return page.evaluate(() => kept.pop()); }, tile = page.locator('.grid .tile').first();
    assert.equal(await right(page.locator('#find')), true); assert.equal(await right(tile, { modifiers: ['Shift'] }), true); assert.equal(await menu(a).count(), 0); assert.equal(await right(tile), false); await menu(a).waitFor(); assert.equal(await right(menu(a)), false); await page.keyboard.press('Escape'); await gone(a);
    await page.click('#store-home'); await a.closed(); await page.click('#load'); await a.playing(); const out = page.locator('#s-link'); if (await out.count()) assert.equal(await right(out), true); assert.equal(await menu(a).count(), 0);
  }),
  it('a guest and somebody without a connection are offered what they can do', async ({ s, on }) => {
    const guest = await on({ at: '/album/kid-a' }); await guest.page.mouse.click(...await middle(guest.page.locator('.list li').first()), { button: 'right' }); await menu(guest).waitFor(); assert.deepEqual(await entries(guest), ['Play', 'Play next', 'Play later', 'Go to the artist']);
    const { cable, gone: cut } = await import('./steps.js'), a = await on({ as: await s.member('Ada'), at: '/collection' }), c = await cable(a), tile = a.page.locator('.grid .tile').first(); await cut(a, c);
    await tile.click({ button: 'right' }); await menu(a).waitFor(); assert.deepEqual(await entries(a), ['Go to the record', 'Keep on this device']);
  }),
  it('until it is known what is on this device the menu says nothing about it', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    // the database opens when the test says so
    const a = await on({ as: ada, at: '/collection', first: () => { const { open } = IDBFactory.prototype, wait = new Promise((ok) => { window.known = ok; }); IDBFactory.prototype.open = function (...a) { const f = {}; void wait.then(() => { const r = open.apply(this, a); for (const on of ['onupgradeneeded', 'onsuccess', 'onerror']) r[on] = () => { f.result = r.readyState === 'done' && !r.error ? r.result : undefined; f.error = r.error; f[on]?.(); }; }); return f; }; } }), { page } = a;
    await page.locator('.grid .tile', { hasText: 'OK Computer' }).click({ button: 'right' }); await menu(a).waitFor(); const about = async () => (await entries(a)).filter((e) => e.includes('device'));
    assert.deepEqual(await about(), []); await page.evaluate(() => known()); await until(async () => (await about()).join() === 'Keep on this device');
  }),
]);
