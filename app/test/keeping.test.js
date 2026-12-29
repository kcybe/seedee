// Discs on the device: kept, played and removed again without the server, which is stopped or out of reach.
import assert from 'node:assert/strict';
import { stack } from '../../server/tests/stack.js';
import { songFile } from '../../server/tests/youtube.js';
import { home, suite } from './device.js';
import { back, cable, collection, hear, line, me, own, press, row, signIn, stored, there, until, wind } from './steps.js';

const src = (a) => a.page.evaluate(() => __cd.deck.el.src);

// This device opens its database only after so long, as a slow one does, or one on which it never comes to that.
const late = (ms) => `{ const { open } = IDBFactory.prototype; window.__late = ${ms}; IDBFactory.prototype.open = function (...a) { if (!window.__late) return open.apply(this, a); const f = {}; setTimeout(() => { const r = open.apply(this, a), pass = (on, get) => { r[on] = () => { f.result = get(); f[on]?.(); }; }; pass('onupgradeneeded', () => r.result); pass('onsuccess', () => r.result); }, window.__late); return f; }; }`;
const quick = (a) => a.page.evaluate(() => { window.__late = 0; });
const songs = async (a) => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/')).length;
const go = async (a, at) => { await a.page.evaluate((at) => { history.pushState({}, '', at); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, at); await there(a); };
const keeps = async (s, on) => { const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada, at: '/album/MPREb_okcomp' }); await press(a, 'Keep on this device'); await line(a, 'On this device'); await a.page.waitForTimeout(1200); return { a, ada }; }; // by then the shelf is written down

suite('discs on this device', (it) => [
  it('until it is known what is here a disc says nothing about it, and somebody is asked before they lose one', async ({ s, on }) => {
    const { a, ada } = await keeps(s, on), had = await songs(a); await a.page.close();
    const b = await on({ as: ada, context: a.context, at: '/album/MPREb_okcomp', first: late(2500) }), buttons = () => b.page.locator('.saved button').allTextContents();
    assert.deepEqual(await buttons(), ['Remove from collection']); await go(b, '/settings'); await row(b, 'Sign out'); await b.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).waitFor(); await b.page.getByRole('button', { name: 'Stay' }).click();
    await go(b, '/album/MPREb_okcomp'); await line(b, 'On this device'); assert.deepEqual(await buttons(), ['Remove from this device', 'Remove from collection']); await quick(b); assert.equal(await songs(b), had);
  }),
  it('what somebody switches on before it is known what is here is on, also the next time', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings', first: late(1200) }), all = (o) => o.page.getByRole('switch', { name: 'Keep my collection on this device' });
    await all(a).click(); await a.page.waitForFunction(() => document.querySelector('#keep-all').checked); assert.equal(await a.page.textContent('#store-note'), ''); await a.page.waitForTimeout(1000); await a.page.close();
    const b = await on({ as: ada, context: a.context, at: '/settings' }); await b.page.waitForFunction(() => document.querySelector('#keep-all').checked);
  }),
  it('the switch says nothing until it is known what is here, and what was taken off stays off', async ({ s, on }) => {
    const { a, ada } = await keeps(s, on), all = (o) => o.page.locator('#keep-all'); await go(a, '/settings'); await all(a).click(); await a.page.waitForFunction(() => document.querySelector('#keep-all').checked);
    await go(a, '/album/MPREb_okcomp'); await press(a, 'Remove from this device'); await a.page.locator('.album').getByRole('button', { name: 'Keep on this device' }).waitFor(); await a.page.waitForTimeout(1200); await a.page.close();
    const b = await on({ as: ada, context: a.context, at: '/settings', first: late(2500) }); assert.deepEqual([await all(b).isDisabled(), await all(b).evaluate((e) => getComputedStyle(e, '::before').visibility)], [true, 'hidden']);
    await b.page.waitForFunction(() => !document.querySelector('#keep-all').disabled); assert.equal(await all(b).isChecked(), true); await quick(b);
    await go(b, '/album/MPREb_okcomp'); await b.page.locator('.album').getByRole('button', { name: 'Keep on this device' }).waitFor();
  }),
  it('what one window chose about keeping counts in the other when a disc is added there', async ({ s, on }) => {
    const { a, ada } = await keeps(s, on); await go(a, '/settings'); await a.page.locator('#keep-all').click(); await a.page.waitForFunction(() => document.querySelector('#keep-all').checked); await a.page.waitForTimeout(500);
    const b = await on({ as: ada, context: a.context, at: '/settings' }); await b.page.waitForFunction(() => document.querySelector('#keep-all').checked); await b.page.locator('#keep-all').click(); await b.page.waitForFunction(() => !document.querySelector('#keep-all').checked); await b.page.waitForTimeout(300);
    const c = await cable(a); await go(a, '/album/MPREb_damnce'); await press(a, 'Add to collection'); await a.page.locator('.album').getByRole('button', { name: 'Remove from collection' }).waitFor(); await a.page.waitForTimeout(1500);
    assert.deepEqual(c.asked.filter((u) => u.startsWith('/api/stream/')), []);
  }),
  it('a disc can be kept after the browser cleared its database with the app open', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada, at: '/album/MPREb_okcomp' }); await a.page.waitForTimeout(1200);
    await (await a.context.newCDPSession(a.page)).send('Storage.clearDataForOrigin', { origin: home, storageTypes: 'indexeddb' }); await a.page.waitForTimeout(300);
    const c = await cable(a); await press(a, 'Keep on this device'); await line(a, 'On this device'); assert.ok(c.asked.length < 40, `${c.asked.length} questions`);
    c.cut = true; await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a); await line(a, 'On this device'); // with its shelf, too
  }),
  it('a disc that is here can be opened without the server, however soon it is gone', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    // the shelf is written a moment after the app has opened, and here that moment doesn’t come
    const a = await on({ as: ada, at: '/album/MPREb_okcomp', first: '{ const later = setTimeout; window.__held = 0; window.setTimeout = (f, ms, ...a) => (ms === 700 ? (window.__held++, later(() => {}, ms)) : later(f, ms, ...a)); }' }), c = await cable(a);
    assert.ok(await a.page.evaluate(() => __held) > 0);
    await press(a, 'Keep on this device'); await line(a, 'On this device'); c.cut = true;
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a); await line(a, 'On this device');
  }),
  it('a cover that was read from this device is shown to nobody else, nor once it was taken off', async ({ s, on }) => {
    const bea = await s.member('Bea'); await collection(s, bea, 'MPREb_okcomp');
    const { a } = await keeps(s, on), leave = async () => { await go(a, '/settings'); await a.page.locator('.album').waitFor({ state: 'detached' }); };
    // where the cover on the page of the disc comes from, on coming to that page anew
    const cover = async () => { await leave(); await go(a, '/album/MPREb_okcomp'); await a.page.waitForFunction(() => document.querySelector('.album img')?.complete); return a.page.evaluate(() => document.querySelector('.album img').src.split(':')[0]); };
    assert.deepEqual([await cover(), await cover()], ['blob', 'blob']);
    await press(a, 'Remove from this device'); await a.page.locator('.album').getByRole('button', { name: 'Keep on this device' }).waitFor(); assert.equal(await cover(), 'http');
    await press(a, 'Keep on this device'); await line(a, 'On this device'); assert.equal(await cover(), 'blob');
    await leave(); await row(a, 'Sign out'); await a.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).click(); await a.page.getByRole('link', { name: 'Sign in' }).waitFor(); await signIn(a, bea); assert.equal(await cover(), 'http');
    assert.deepEqual(await a.page.evaluate(() => [...document.images].filter((i) => i.src.startsWith('blob:')).length), 0);
  }),
  it('opens by itself with what is here when this device is slow to say so and there is no server', async ({ s, on }) => {
    const { a } = await keeps(s, on); s.process.kill(); await s.gone; await a.page.addInitScript(late(4500)); await a.page.goto(home);
    await a.page.getByRole('heading', { name: 'No answer' }).waitFor(); await there(a); assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A']);
  }),
  it('a device that never says what is on it keeps nobody waiting, and what is left there goes the next time', async ({ s, on }) => {
    const { a, ada } = await keeps(s, on); await a.page.close();
    const b = await on({ as: ada, context: a.context, at: '/album/MPREb_okcomp', first: late(1e8) }), button = b.page.locator('.album').getByRole('button', { name: 'Keep on this device', exact: true });
    await button.click(); await b.page.getByText('This device doesn’t say what is kept on it.').waitFor(); assert.equal(await button.getAttribute('aria-busy'), null);
    await go(b, '/settings'); await row(b, 'Sign out'); await b.closed(); await b.page.close();
    const c = await on({ context: a.context }); for (const store of ['about', 'rows', 'files', 'parts']) await until(async () => !(await stored(c, store)).length);
  }),
  it('a disc that is kept plays from beginning to end without the server, also after a restart', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp', scans: ['disc', 'back'] });
    let go; const held = new Promise((ok) => { go = ok; });
    await a.page.route('**/api/stream/paranoid000', async (route) => { await held; return route.fallback(); });
    await press(a, 'Keep on this device');
    await line(a, 'Coming to this device… 50%'); // one of its two songs
    go(); await line(a, 'On this device');
    assert.equal(await a.page.locator('.saved').count(), 1, 'one line about where it is');
    assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'Remove from this device', 'the keyboard is where it was');
    await a.page.locator('.tabs').getByRole('link', { name: 'Collection' }).click();
    await a.page.locator('.grid li', { hasText: 'OK Computer' }).getByTitle('On this device').waitFor();
    assert.equal(await a.page.getByTitle('On this device').count(), 1, 'the other disc has no mark');

    while (!(await stored(a, 'files')).some((n) => n.startsWith('/api/art?'))) await a.page.waitForTimeout(100); // the scans follow once the server has found them
    s.process.kill(); await s.gone; // the train leaves
    await a.page.goto(home); await there(a);
    assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A']);
    await a.page.click('.top >> text=Collection');
    await a.page.locator('.tile[data-away]', { hasText: 'Kid A' }).waitFor();
    assert.equal(await a.page.locator('.tile[data-away]').count(), 1);
    assert.match(await a.page.locator('.grid li', { hasText: 'OK Computer' }).locator('.cover img').getAttribute('src'), /^blob:/);
    await a.page.getByRole('button', { name: 'Play Kid A' }).click();
    await a.page.getByText('Kid A isn’t on this device, and the server can’t be reached.').waitFor();
    await a.page.getByRole('button', { name: 'Play OK Computer' }).click();
    await a.view('playing'); await a.playing();
    assert.equal(await a.title(), 'Airbag'); assert.match(await src(a), /^blob:/);
    assert.match(await a.page.textContent('.credit'), /^Songs on this device/);
    await a.page.waitForFunction(() => document.querySelectorAll('#scans img').length === 2 && [...document.querySelectorAll('#scans img')].every((i) => i.src.startsWith('blob:') && i.naturalWidth));
    assert.match(await a.page.evaluate(() => navigator.mediaSession.metadata.artwork[0].src), /^blob:/);
    // to the middle, and then over the end into the next song
    await a.page.evaluate(() => { const s = document.querySelector('#seek'); s.value = 950; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
    assert.ok(await a.page.evaluate(() => __cd.deck.el.currentTime) > 7);
    await a.page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing && __cd.deck.el.currentTime > 0.1);
    assert.equal(await a.title(), 'Paranoid Android');
    await a.noted('');
  }),
  it('pages that need the server say so, and everything goes on when it is back', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' }), c = await cable(a);
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    c.cut = true;
    await a.page.goto(`${home}/store`); await there(a);
    await a.page.getByRole('heading', { name: 'No connection' }).waitFor();
    await collection(s, ada, 'MPREb_damnce'); // from another device
    c.cut = false;
    await a.page.getByRole('heading', { name: 'Artists you might like' }).waitFor();
    assert.equal(await a.page.getByRole('heading', { name: 'No connection' }).count(), 0);
    assert.equal((await a.shelf()).length, 3, 'and the shelf is as it is now');
  }),
  it('a download that breaks off goes on where it was, and half a song is no song', async ({ s, on }) => {
    s.yt.lasting(700); // eleven megabytes
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_damnce');
    const a = await on({ as: ada, at: '/album/MPREb_damnce' }), c = await cable(a);
    let parts = 0;
    await a.page.route('**/api/stream/**', (route) => (++parts === 2 ? (c.cut = true, route.abort()) : route.fallback()));
    await press(a, 'Keep on this device');
    await line(a, 'Comes to this device when the server is back');
    await a.page.goto(`${home}/album/MPREb_damnce`);
    await a.page.getByRole('button', { name: 'Try again' }).waitFor(); // a third of a song doesn't open the app
    c.asked = []; c.cut = false;
    await a.page.getByRole('button', { name: 'Try again' }).click();
    await line(a, 'On this device');
    const songs = c.asked.filter((p) => p.startsWith('/api/stream/'));
    assert.deepEqual(songs.map((p) => p.split('bytes=')[1]), ['4194304-8388607', '8388608-12582911'], 'what was there is not asked for again');
    c.cut = true;
    await press(a, 'Play disc'); await a.view('playing'); await a.playing();
    await a.page.evaluate(() => { __cd.deck.el.currentTime = 690; });
    await a.page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 690.1);
    assert.ok(Math.abs(await a.page.evaluate(() => __cd.deck.el.duration) - 700) < 1);
  }),
  it('a song that became another file halfway is fetched anew', async ({ s, on }) => {
    s.yt.lasting(700);
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_damnce');
    const a = await on({ as: ada, at: '/album/MPREb_damnce' });
    let parts = 0;
    await a.page.route('**/api/stream/**', (route) => { if (++parts === 2) s.yt.lasting(600); return route.fallback(); });
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await press(a, 'Play disc'); await a.view('playing'); await a.playing();
    assert.match(await src(a), /^blob:/);
    assert.ok(Math.abs(await a.page.evaluate(() => __cd.deck.el.duration) - 600) < 1);
  }),
  it('a song that no upload allows is said, and tried again on request', async ({ s, on }) => {
    s.yt.refused.add('paranoid000');
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' });
    await press(a, 'Keep on this device');
    await line(a, '1 of 2 songs came to this device. The rest won’t download.');
    s.yt.refused.clear();
    await press(a, 'Try again'); await line(a, 'On this device');
  }),
  it('the collection comes along by itself, and what wasn’t played for longest makes room', async ({ s, on }) => {
    s.yt.lasting(300); // about as large as a song from YouTube, so that the guess and the file agree
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_symbol'); await collection(s, ada, 'MPREb_damnce');
    const a = await on({ as: ada, at: '/album/MPREb_symbol' });
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await a.page.goto(`${home}/settings`); await there(a);
    await a.page.getByRole('switch', { name: 'Keep my collection on this device' }).click();
    await row(a, 'Space on this device'); await a.page.getByRole('button', { name: '5 GB', pressed: true }).waitFor();
    const collected = async () => { await a.page.goto(`${home}/collection`); await there(a); };
    const marked = (...titles) => a.page.waitForFunction((titles) => [...document.querySelectorAll('.grid li')].filter((l) => l.querySelector('.here-mark:not([data-coming])')).map((l) => l.querySelector('strong').textContent).sort().join() === titles, titles.sort().join());
    await a.page.evaluate(async () => { await (await import('/src/lib/keeping.ts')).allow(23.5e6); }); // that is five songs less a little, of which Kid A alone has eleven
    await collected(); await marked('?', 'DAMN. COLLECTORS EDITION.');
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a);
    await a.page.getByRole('button', { name: 'Add to collection' }).click();
    await line(a, 'On this device');
    await collected(); await marked('?', 'OK Computer'); // what is new goes first, and what was asked for by hand stays
    await a.page.goto(`${home}/album/MPREb_damnce`); await there(a);
    await press(a, 'Play disc'); await a.view('playing'); await a.playing(); await wind(s, a, 0); await hear(a, 40);
    await collected(); await marked('?', 'DAMN. COLLECTORS EDITION.'); // and what is played counts as new
  }),
  it('what somebody sent away stays away, and everything can go at once', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/settings' });
    await a.page.getByRole('switch', { name: 'Keep my collection on this device' }).click();
    await a.page.getByText(/^2 discs, \d+ MB$/).waitFor();
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a);
    await line(a, 'On this device');
    await press(a, 'Remove from this device');
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await press(a, 'Remove from this device');
    while ((await stored(a, 'files')).some((n) => n.startsWith('/api/stream/airbag'))) await a.page.waitForTimeout(50); // it is written down before the page is left
    await a.page.goto(`${home}/settings`); await there(a);
    await a.page.getByText(/^1 of 2 discs, \d+ MB$/).waitFor();
    await row(a, 'Space on this device'); await a.page.getByRole('button', { name: 'Remove 1 disc' }).click();
    await a.page.locator('.row', { hasText: 'Space on this device' }).waitFor({ state: 'detached' });
    const sw = a.page.getByRole('switch', { name: 'Keep my collection on this device' }); assert.equal(await sw.isChecked(), false);
    await until(() => sw.evaluate((e) => e === document.activeElement)); // where the keyboard goes on, now that the row is gone
    for (const store of ['rows', 'files', 'parts']) while ((await stored(a, store)).length) await a.page.waitForTimeout(50); // what was still on its way goes too
  }),
  it('signing out, or being signed out from elsewhere, removes it, and nobody else sees it', async ({ s, on }) => {
    const ada = await s.member('Ada'), bob = await s.member('Bob');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' });
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await a.page.goto(`${home}/settings`); await there(a);
    await row(a, 'Sign out');
    await a.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).click();
    await a.closed(); await a.page.getByRole('link', { name: 'Sign in' }).waitFor();
    for (const store of ['about', 'rows', 'files', 'parts']) assert.deepEqual(await stored(a, store), [], store);

    // another password on another device, while this one is away
    const b = await on({ as: bob, at: '/album/kid-a' }), d = await cable(b);
    await press(b, 'Keep on this device'); await line(b, 'On this device');
    d.cut = true;
    const other = await s.call('/api/sign-in', { method: 'POST', body: { email: bob.email, password: bob.password } });
    assert.equal((await s.call.as(other.data)('/api/account/password', { method: 'POST', body: { now: bob.password, new: 'battery staple' } })).status, 200);
    await b.page.goto(home); await there(b);
    assert.deepEqual(await b.shelf(), ['Kid A']); await me(b, 'Bob').waitFor();
    d.cut = false;
    await b.page.getByRole('link', { name: 'Sign in' }).waitFor();
    for (const store of ['about', 'rows', 'files', 'parts']) assert.deepEqual(await stored(b, store), [], store);

    // and while the page is open: the next thing it asks for tells
    const eve = await s.member('Eve'), e = await on({ as: eve, at: '/album/kid-a' });
    const elsewhere = await s.call('/api/sign-in', { method: 'POST', body: { email: eve.email, password: eve.password } });
    await s.call.as(elsewhere.data)('/api/account/password', { method: 'POST', body: { now: eve.password, new: 'battery staple' } });
    await press(e, 'Keep on this device');
    await e.page.getByRole('link', { name: 'Sign in' }).waitFor();
    assert.deepEqual(await stored(e, 'rows'), []);
  }),
  it('of two tabs, the one with the old pass takes nothing from the one that signed in since', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const b = await on({ as: ada }), c = await cable(b), a = await on({ context: b.context });
    const out = (d) => row(d, 'Sign out'), song = (d) => d.page.evaluate(async () => (await import('/src/lib/server.ts')).at('/api/stream/x'));
    await own(a, 'Settings', 'Ada'); await out(a); await a.page.getByRole('link', { name: 'Sign in' }).waitFor(); await signIn(a, ada);
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a); await press(a, 'Keep on this device'); await line(a, 'On this device');
    const songs = async () => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/'));
    // the connection drops for a moment, and the old tab asks who is looking
    c.cut = true; await b.page.evaluate(() => { dispatchEvent(new Event('offline')); }); await until(() => b.page.evaluate(async () => !(await import('/src/lib/server.ts')).link.now.up));
    c.cut = false; c.asked = []; await back(b); await until(() => c.asked.includes('/api/home')); await b.page.waitForTimeout(500);
    assert.deepEqual(await songs(), ['/api/stream/airbag00000', '/api/stream/paranoid000']);
    await until(async () => await song(b) === await song(a)); await me(b, 'Ada').waitFor();
    for (const d of [a, b]) { await d.page.goto(`${home}/album/MPREb_okcomp`); await there(d); await line(d, 'On this device'); }
    // one tab signs out, and the other one does the same without knowing
    await a.page.click('#store-home'); await own(a, 'Settings', 'Ada'); await out(a); await a.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).click(); await a.page.getByRole('link', { name: 'Sign in' }).waitFor();
    await b.page.evaluate(async () => (await import('/src/lib/api.ts')).signOut());
    assert.deepEqual([await song(b), await b.page.evaluate(async () => { const { bytesHere, rows } = await import('/src/lib/kept.ts'); return [bytesHere(), rows.size]; })], ['/api/stream/x', [0, 0]], 'nothing of hers is left in its memory');
  }),
  it('the app goes from one server to another and back, also to one that is away', async ({ s, on }) => {
    const other = await stack({ SEEDEE_ORIGINS: home });
    try {
      const ada = await s.member('Ada'), bob = await other.member('Bob'), a = await on(), { page } = a; await Promise.all([collection(s, ada, 'MPREb_okcomp'), collection(other, bob, 'MPREb_okcomp')]);
      await page.addInitScript(() => { window.__TAURI_INTERNALS__ = { invoke: async () => { throw new Error('There is no server on this computer'); } }; });
      await page.evaluate(([place, passes]) => localStorage.setItem('seedee.server', JSON.stringify({ place, passes })), [s.url, { [s.url]: { token: ada.token, key: ada.key }, [other.url]: { token: bob.token, key: bob.key } }]);
      const album = async () => { await page.goto(`${home}/album/MPREb_okcomp`); await there(a); }, who = (name) => me(a, name).waitFor();
      const goTo = async (address) => { await page.goto(`${home}/settings`); await there(a); await row(a, 'Connected to'); await page.getByRole('button', { name: 'Use another server' }).click(); await page.getByRole('button', { name: 'On a server you have' }).click(); await page.getByLabel('Address').fill(address); await page.getByRole('button', { name: 'Connect' }).click(); await there(a); };
      await album(); await press(a, 'Keep on this device'); await line(a, 'On this device');
      s.process.kill(); await s.gone; await goTo(other.url); await who('Bob'); await album(); await page.locator('.album').getByRole('button', { name: 'Keep on this device' }).waitFor();
      await goTo(s.url); await who('Ada'); await album(); await line(a, 'On this device');
      await page.locator('.album').getByRole('button', { name: 'Play disc' }).click(); await a.view('playing'); await a.playing(); assert.match(await src(a), /^blob:/);
    } finally { await other.close(); }
  }),
  it('a device that keeps nothing says so, and one that is full what to do', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const said = (a) => a.page.textContent('#store-note'), REFUSED = 'This device doesn’t let Seedee keep anything.', FULL = 'There is no room left on this device. Make some, then try again.';
    const a = await on({ as: ada }); // a private window in some browsers
    await a.page.addInitScript(() => { IDBFactory.prototype.open = function () { const r = new EventTarget(); r.error = new DOMException('A mutation operation was attempted on a database that did not allow mutations.', 'InvalidStateError'); setTimeout(() => r.onerror?.()); return r; }; });
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a); await press(a, 'Keep on this device'); await until(async () => await said(a) === REFUSED);
    await a.page.locator('.album').getByRole('button', { name: 'Keep on this device' }).waitFor(); // nothing is on its way
    await a.page.goto(`${home}/settings`); await there(a); const all = a.page.getByRole('switch', { name: 'Keep my collection on this device' }); await all.click(); await until(async () => await said(a) === REFUSED); assert.equal(await all.isChecked(), false);

    const b = await on({ as: ada, at: '/album/MPREb_okcomp' });
    await b.page.evaluate(() => { const { put } = IDBObjectStore.prototype; window.full = true; IDBObjectStore.prototype.put = function (v, k) { if (!window.full) return put.call(this, v, k); const t = this.transaction; Object.defineProperty(t, 'error', { value: new DOMException('Encountered full disk while opening backing store.', 'QuotaExceededError') }); queueMicrotask(() => t.abort()); }; });
    await press(b, 'Keep on this device'); await until(async () => await said(b) === FULL);
    await b.page.evaluate(() => { window.full = false; }); await press(b, 'Keep on this device'); await line(b, 'On this device');
  }),
  it('somebody’s own files are kept too, and a disc that leaves the shelf leaves the device', async ({ s, on }) => {
    const file = async (name, tags) => ({ name, mimeType: 'audio/wav', buffer: await songFile({ artist: 'Boards of Canada', album: 'Geogaddi', year: 2002, ...tags }) });
    const a = await on({ as: await s.member('Ada'), at: '/collection' });
    await a.page.setInputFiles('input[type=file]', [await file('1.wav', { title: 'Ready Lets Go', trackNumber: 1, cover: true })]);
    await a.page.getByText('Geogaddi is on your shelf').waitFor();
    await a.page.locator('.grid').getByRole('link', { name: 'Geogaddi' }).click();
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    assert.ok((await stored(a, 'files')).some((n) => n.startsWith('/api/stream/f-')));
    await press(a, 'Remove from collection');
    await a.page.getByRole('button', { name: 'Add to collection' }).waitFor();
    await until(async () => !(await stored(a, 'files')).some((n) => n.startsWith('/api/stream/')), 20_000); // once it can't be put back any more
  }),
  it('while the server is still saving a disc, its songs are not asked for a second time', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp' }), c = await cable(a);
    s.yt.slow = true; // a song that never ends
    await a.page.getByRole('button', { name: 'Add to collection' }).click();
    await press(a, 'Keep on this device');
    await line(a, 'Comes to this device once the server has it');
    await a.page.waitForTimeout(1500);
    assert.deepEqual(c.asked.filter((p) => p.startsWith('/api/stream/')), []);
  }, { SEEDEE_DOWNLOADS: '1' }),
  it('whoever signs out right after the app was opened for the first time leaves nothing behind', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp', first: '{ const { setTimeout: f } = window; window.setTimeout = (job, ms, ...a) => f(job, ms === 700 ? 60000 : ms, ...a); }' }); // the shelf isn't written down yet
    await press(a, 'Keep on this device'); await line(a, 'On this device'); assert.ok((await stored(a, 'files')).length > 1);
    await a.page.evaluate(() => { history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }); await there(a);
    await row(a, 'Sign out'); await a.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).click(); await a.closed();
    for (const store of ['about', 'rows', 'files', 'parts']) await until(async () => !(await stored(a, store)).length);
  }),
  it('what is here is read once when the app opens, and nothing that happens meanwhile is undone', async ({ s, on }) => {
    const { page } = await on({ as: await s.member('Ada') }); await page.waitForTimeout(1200); // by then the shelf is written
    const lost = await page.evaluate(async () => {
      const { key, owner } = await new Promise((ok) => { const r = indexedDB.open('seedee', 1); r.onsuccess = () => { const q = r.result.transaction('about').objectStore('about').getAll(); q.onsuccess = () => { ok(q.result[0]); r.result.close(); }; }; });
      const [place, id, since] = owner.split('|'), out = [];
      for (let n = 0; n < 24; n++) {
        const { homeKept, meet, putRow, rows } = await import(`/src/lib/kept.ts?${n}`), row = `row ${n}`; // the app opens once more
        const one = homeKept(place, key); for (let i = 0; i < n % 8; i++) await new Promise((ok) => setTimeout(ok)); const two = meet(place, { id, since }, key);
        await Promise.race([one, two]); await putRow(row, { want: 'hand', since: 1, names: [], songs: {} }); await Promise.all([one, two]); await new Promise((ok) => setTimeout(ok, 30)); if (!rows.has(row)) out.push(n);
      }
      return out;
    });
    assert.deepEqual(lost, []); assert.ok((await stored({ page }, 'rows')).includes('row 0'));
  }),
  it('what somebody chooses while the shelf is being written down stays chosen, and the shelf is written', async ({ s, on }) => {
    const { page } = await on({ as: await s.member('Ada') }); await page.waitForTimeout(1200); // by then its own is written
    const lost = await page.evaluate(async () => {
      const { meet, saveSettings, settings } = await import('/src/lib/kept.ts'), out = [];
      const about = () => new Promise((ok) => { const r = indexedDB.open('seedee', 1); r.onsuccess = () => { const q = r.result.transaction('about').objectStore('about').getAll(); q.onsuccess = () => { ok(q.result[0]); r.result.close(); }; }; });
      const { owner, key } = await about(), [place, id, since] = owner.split('|');
      for (let n = 1; n < 25; n++) {
        const written = meet(place, { id, since }, key, `{"n":${n}}`); for (let i = 0; i < n % 6; i++) await new Promise((ok) => setTimeout(ok));
        await Promise.all([written, saveSettings({ limit: n })]); const now = await about(); if (now.limit !== n || now.home !== `{"n":${n}}` || settings().limit !== n) out.push([n, now.limit, now.home, settings().limit]);
      }
      return out;
    });
    assert.deepEqual(lost, []);
  }),
  it('a full device says so in plain words', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' });
    await a.page.evaluate(() => { const put = IDBObjectStore.prototype.put; window.__full = true; IDBObjectStore.prototype.put = function (v, k) { if (window.__full && this.name === 'parts') { const t = this.transaction; Object.defineProperty(t, 'error', { value: new DOMException('', 'QuotaExceededError') }); queueMicrotask(() => t.abort()); return; } return put.call(this, v, k); }; });
    await press(a, 'Keep on this device');
    await line(a, 'There is no room left on this device.');
    await a.page.evaluate(() => { window.__full = false; });
    await press(a, 'Try again'); await line(a, 'On this device');
  }),
], 180_000);
