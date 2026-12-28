import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { launch } from './browser.js';
import { home, suite } from './device.js';
import { change, collection, me, own, row, somebody, until } from './steps.js';

// The server has every song of a record in its folder.
const saved = (s, who, id) => until(async () => { const { have, total } = (await s.call.as(who)('/api/downloads')).data.local[id] ?? {}; return total && have === total; });
const quiet = (a) => a.page.waitForFunction(() => document.querySelector('#where [role=status]')?.textContent === '');

suite('the app', (it) => [
  it('somebody new plays Kid A right away; an upload that refuses gives way to the next', async ({ s, on }) => {
    const a = await on();
    assert.deepEqual(await a.shelf(), ['Kid A']);
    const [first, second] = await a.page.evaluate(() => __cd.catalog[0].tracks[0].yt);
    s.yt.refused.add(first);
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    assert.equal(await a.upload(), second);
    await a.noted('');
    await a.page.click('#next'); await a.playing();
    assert.equal(await a.page.evaluate(() => __cd.S.track), 1);
    assert.equal(await a.page.locator('#tracks [aria-current=true]').textContent(), `2${await a.title()}`);
    await a.page.evaluate(() => { const s = document.querySelector('#seek'); s.value = 500; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
    assert.ok(await a.page.evaluate(() => __cd.deck.el.currentTime) >= 3.9);
    await a.page.waitForFunction(() => document.querySelector('#t-now').textContent === '0:04' && document.querySelector('#t-end').textContent === '0:08' && document.querySelector('#seek').value >= 500);
    await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing);
    await a.page.click('#eject'); await a.view('browse');
    assert.equal(await a.page.evaluate(() => __cd.S.loaded), null);
    await a.page.waitForFunction(() => !__cd.S.busy);
    assert.deepEqual(await a.page.evaluate(() => { const c = __cd.cases[__cd.S.focus]; return [c.disc.group.parent === c.slot, c.disc.group.position.length(), c.open, c.k]; }), [true, 0, 0, 0], 'the disc is in its tray, the case shut and back on the shelf');
    assert.equal(await a.page.textContent('#load'), 'Play disc');
    assert.equal(await a.page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light only', 'browsers must not recolour the text');
  }),
  it('after a pause the song goes on from where it was, whatever became of it meanwhile', async ({ s, on }) => {
    const a = await on(), now = () => a.page.evaluate(() => ({ at: __cd.deck.el.currentTime, on: !__cd.deck.el.paused })), seek = (v) => a.page.evaluate((v) => { const s = document.querySelector('#seek'); s.value = v; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }, v);
    s.yt.lasting(600);
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    const upload = await a.upload(), paused = () => a.page.waitForFunction(() => !__cd.deck.playing);
    await a.page.click('#play'); await paused();
    const { at } = await now();
    await a.page.waitForTimeout(300);
    assert.equal((await now()).at, at, 'it stays where it is');
    await a.page.click('#play'); await a.page.waitForFunction((at) => __cd.deck.playing && __cd.deck.el.currentTime > at, at);
    assert.ok((await now()).at < at + 2);
    // pressed twice before the sound has faded
    await a.page.evaluate(() => { const b = document.querySelector('#play'); b.click(); b.click(); });
    await a.page.waitForTimeout(300);
    assert.equal((await now()).on, true, 'it plays on');

    // another file under the same address, as when it was saved to the music folder meanwhile
    const broken = () => a.page.waitForFunction(() => __cd.deck.el.error);
    await a.page.click('#play'); await paused();
    s.yt.lasting(590); await seek(500); await broken();
    await a.page.waitForTimeout(300);
    assert.deepEqual([await now(), await a.upload()], [{ at: 300, on: false }, upload], 'it waits to be asked');
    await a.page.click('#play'); await a.page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 300.1);
    assert.ok((await now()).at < 302); assert.equal(await a.upload(), upload);
    await a.noted('');

    // no connection at all for a while
    await a.page.click('#play'); await paused();
    s.yt.down = true; await seek(100); await a.page.waitForFunction(() => __cd.deck.el.error || __cd.deck.el.readyState > 2);
    await seek(900); await broken();
    const { at: place } = await now();
    await a.page.click('#play'); await a.noted('The music was cut off');
    assert.equal((await now()).at, place); assert.equal(await a.page.evaluate(() => __cd.S.track), 0);
    s.yt.down = false;
    await a.page.click('#play'); await a.page.waitForFunction((at) => __cd.deck.playing && __cd.deck.el.currentTime > at + 0.1, place);
    assert.ok((await now()).at < place + 2);
  }),
  it('when nothing plays it says so, and play tries again', async ({ s, on }) => {
    const a = await on();
    s.yt.silent = true;
    await a.page.click('#load'); await a.view('playing');
    await a.noted('YouTube isn’t giving us audio');
    const stuck = await a.page.evaluate(() => __cd.S.track);
    assert.equal(stuck, 2, 'three songs in a row are enough to know');
    s.yt.silent = false;
    await a.page.click('#play'); await a.playing();
    assert.equal(await a.page.evaluate(() => __cd.S.track), stuck);
  }),
  it('a song from the search plays off the disc that has it', async ({ on }) => {
    const a = await on();
    await a.page.keyboard.press('/');
    await a.page.keyboard.type('nothing');
    await a.page.getByText('Nothing for').waitFor();
    await a.at('/search?q=nothing');
    await a.page.fill('#find', 'idioteque');
    await a.page.getByRole('button', { name: 'Play Idioteque by Radiohead' }).click();
    await a.view('playing'); await a.playing();
    assert.equal(await a.title(), 'Idioteque');
    assert.deepEqual(await a.shelf(), ['Kid A'], 'Kid A was on the shelf already');
    assert.equal(await a.page.evaluate(() => document.querySelector('#store').open), false);
    await a.at('/');
  }),
  it('the first person finds a disc, makes an account, and it is on the shelf', async ({ s, on }) => {
    const a = await on(), person = { name: 'Grace Hopper', email: 'grace@example.com', password: 'nanoseconds' };
    await a.page.click('.top >> text=Store');
    await a.page.getByRole('button', { name: 'Add OK Computer to your collection' }).click();
    await a.page.getByText('OK Computer goes on your shelf right after.').waitFor();
    if (await a.page.getByLabel('Name').count() === 0) await a.page.getByRole('link', { name: 'Create an account' }).click();
    await a.page.getByLabel('Name').fill(person.name); await a.page.getByLabel('Email').fill(person.email); await a.page.getByLabel('Password').fill(person.password);
    await a.page.getByRole('button', { name: 'Create account' }).click();
    await a.page.getByText('OK Computer is on your shelf').waitFor();
    assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A']);
    await a.page.click('#store-home'); await a.front('OK Computer');
    await own(a, 'Settings', 'Grace Hopper');
    await a.page.getByRole('button', { name: 'Name Grace Hopper' }).waitFor();
    await a.page.getByRole('button', { name: 'Sign out' }).click();
    await a.page.getByRole('link', { name: 'Sign in' }).waitFor();
    assert.deepEqual(await a.shelf(), ['Kid A']);

    // the server belongs to somebody now: a guest is asked to sign in, by a link to a record too
    await a.page.goto(`${home}/album/MPREb_okcomp`); await a.view('browse');
    await a.page.getByRole('heading', { name: 'Sign in' }).waitFor();
    assert.equal(await a.page.getByRole('link', { name: 'Create an account' }).count(), 0, 'and can’t make an account');
    const form = a.page.locator('.auth'), inn = async (password) => { await form.getByLabel('Email').fill(person.email); await form.getByLabel('Password').fill(password); await form.getByRole('button', { name: 'Sign in' }).click(); };
    await inn('microseconds');
    await a.page.getByText('That email and password don’t belong together').waitFor();
    await inn(person.password);
    await a.page.locator('.album').getByRole('heading', { name: 'OK Computer' }).waitFor();
    await a.page.locator('.list li').nth(1).getByRole('button').first().click();
    await a.view('playing'); await a.playing();
    assert.equal(await a.title(), 'Paranoid Android');
    assert.equal(await a.upload(), 'paranoid000');
  }),
  it('a disc stays in its owner’s collection, on every device, until it is removed', async ({ s, on }) => {
    const ada = await s.member('Ada'), bob = await s.member('Bob'), a = await on({ as: ada });
    await a.page.click('.top >> text=Store');
    await a.page.getByRole('button', { name: 'Add OK Computer to your collection' }).click();
    await a.page.getByText('OK Computer is on your shelf').waitFor();
    await a.page.click('#store-home'); await a.front('OK Computer');
    assert.deepEqual(await a.page.evaluate(() => [__cd.catalog.length, __cd.cases.length, __cd.cases.every((c, i) => c.album === __cd.catalog[i])]), [2, 2, true]);
    assert.match(await a.page.evaluate(() => __cd.catalog.find((d) => d.title === 'OK Computer').room), /^#[a-d]/, 'its red cover makes a red room');
    assert.deepEqual(await (await on({ as: bob })).shelf(), ['Kid A'], 'somebody else');

    const again = await on({ as: ada, at: '/album/MPREb_okcomp?song=paranoid000' }); // another device, by a link to a song
    assert.equal((await again.shelf()).length, 2);
    assert.equal(await again.page.evaluate(async () => { for (let n = 0; n < 12; n++) await new Promise(requestAnimationFrame); return __cd.stage.renderer.shadowMap.needsUpdate; }), true, 'shadows that moved under the open store are still to be drawn');
    await again.page.getByRole('button', { name: 'Play song' }).click();
    await again.view('playing'); await again.playing();
    assert.equal(await again.title(), 'Paranoid Android');
    await again.page.click('#back'); await again.view('browse');
    // sorting moves the disc that is playing; it is still the one that is playing
    await again.page.click('.top >> text=Collection');
    await again.page.locator('#store').getByRole('button', { name: 'All discs, sorted by artist' }).click(); await again.page.getByRole('menuitemradio', { name: 'Year' }).click();
    assert.deepEqual(await again.page.evaluate(() => [__cd.catalog[__cd.S.loaded].title, __cd.catalog[__cd.S.focus].title, __cd.catalog[0].title]), ['OK Computer', 'OK Computer', 'Kid A']);
    await again.page.locator('.grid').getByRole('link', { name: 'OK Computer' }).click();
    await again.page.getByRole('button', { name: 'Remove from collection' }).click();
    await again.page.getByRole('button', { name: 'Add to collection' }).waitFor();
    assert.deepEqual(await again.page.evaluate(() => [__cd.catalog.length, __cd.cases.length, __cd.S.loaded, __cd.deck.playing]), [1, 1, null, false], 'it was playing, and stopped');
    await a.page.reload(); await a.view('browse');
    assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('a disc in the store is added on its cover, where it shows at once, and taken out there too', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a, tile = page.locator('.grid li', { hasText: 'OK Computer' }).first(), button = tile.getByRole('button'), tick = tile.getByRole('img', { name: 'In your collection' });
    // the sign on the button, and nothing while that can't be seen
    const shows = (sign) => until(() => button.evaluate((b, sign) => (getComputedStyle(b).opacity > 0.9 || b.ariaBusy ? ['plus', 'check', 'minus'].filter((k) => getComputedStyle(b.querySelector(`.${k}`)).opacity > 0.5).join() : '') === sign, sign));
    const places = () => tile.evaluate((li) => [li, ...li.querySelectorAll('.tile > *')].map((e) => { const { x, y, width, height } = e.getBoundingClientRect(); return [x, y - li.getBoundingClientRect().y, width, height]; })), away = () => page.mouse.move(1, 1);
    await tile.waitFor(); await away(); await shows(''); const were = await places(); assert.equal(were[0][2], were[2][2]); assert.equal(await tile.locator('strong').evaluate((e) => getComputedStyle(e).paddingRight), '0px', 'the name has the whole width');
    let go, fails = false; const held = new Promise((ok) => { go = ok; }); await page.route('**/api/shelf', async (r) => { if (fails) return r.fulfill({ status: 500, json: { error: 'Not today' } }); await held; return r.fallback(); });
    await tile.hover(); await shows('plus'); await button.click(); await shows('check'); assert.equal(await button.getAttribute('aria-pressed'), 'false', 'the server hasn’t answered'); assert.equal(await tick.count(), 0);
    go(); await tick.waitFor(); await page.getByRole('button', { name: 'Remove OK Computer from your collection', pressed: true }).first().waitFor(); await shows('check'); assert.deepEqual(await places(), were, 'nothing moves for it');
    // only the tick stays, and whoever comes back can take the disc out
    await away(); await shows(''); assert.ok(await tick.isVisible()); await tile.hover(); await shows('minus'); await button.click(); await shows('plus'); assert.equal(await tick.count(), 0); assert.deepEqual(await a.shelf(), ['Kid A']);
    fails = true; await button.click(); await page.getByText('Not today').waitFor(); await shows('plus'); fails = false;
    // the same with the keyboard
    await away(); await shows(''); await button.focus(); await page.keyboard.press('Shift+Tab'); await shows('plus'); assert.equal(await page.evaluate(() => document.activeElement.className), 'tile'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await tick.waitFor(); await shows('check');
    await page.keyboard.press('Shift+Tab'); await shows('minus'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await shows('plus'); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('by touch the button stays beside the name, and is the tick itself', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a, tile = page.locator('.grid li', { hasText: 'OK Computer' }).first(), button = tile.getByRole('button'), cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true }); await page.waitForFunction(() => matchMedia('(hover: none)').matches);
    const look = () => button.evaluate((b) => { const { x, y } = b.getBoundingClientRect(), name = b.parentElement.querySelector('strong').getBoundingClientRect(), room = getComputedStyle(b, '::after'), li = b.parentElement.getBoundingClientRect(); return { at: [x - li.x, y - li.y], beside: y + 36 > name.y, room: Math.min(parseFloat(room.width), parseFloat(room.height)), seen: getComputedStyle(b).opacity, filled: getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)' }; });
    await tile.waitFor(); const was = await look(); assert.ok(was.beside && was.filled && was.seen === '1' && was.room >= 44, JSON.stringify(was));
    await button.click(); await page.getByRole('button', { name: 'Remove OK Computer from your collection', pressed: true }).first().waitFor(); await until(async () => !(await look()).filled); assert.deepEqual({ ...await look(), filled: true }, was, 'a bare tick in the same place');
    assert.equal(await tile.locator('.tile i').isVisible(), false, 'one tick is enough'); assert.equal(await button.locator('.check').evaluate((e) => getComputedStyle(e).opacity), '1');
    await button.click(); await page.getByRole('button', { name: 'Add OK Computer to your collection' }).first().waitFor(); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('on a laptop with a touch screen a finger on a cover opens the disc, and presses nothing that can’t be seen', async ({ s, on }) => {
    const ada = await s.member('Ada'), storageState = await (await on({ as: ada })).context.storageState(), laptop = await launch(['--blink-settings=availablePointerTypes=6,availableHoverTypes=2,primaryPointerType=4,primaryHoverType=2']); // a mouse and a finger, and the mouse comes first
    try {
      const a = await on({ at: '/store', context: await laptop.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: 'reduce', storageState }) }), { page } = a, tile = page.locator('.grid li', { hasText: 'OK Computer' }).first(), cdp = await page.context().newCDPSession(page);
      assert.deepEqual(await page.evaluate(() => ['(hover: hover)', '(any-pointer: coarse)'].map((q) => matchMedia(q).matches)), [true, true]);
      await tile.waitFor(); await tile.scrollIntoViewIfNeeded(); assert.equal(await tile.getByRole('button').evaluate((b) => getComputedStyle(b).opacity), '1'); const { x, y, width, height } = await tile.locator('.case').boundingBox();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width - 30, y: y + height - 30 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await a.at('/album/MPREb_okcomp'); assert.deepEqual(await a.shelf(), ['Kid A']);
    } finally { await laptop.close(); }
  }),
  it('a disc that comes to the shelf while another one goes into the player changes nothing about that', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/album/MPREb_damnce' }), { page } = a;
    let go; const held = new Promise((ok) => { go = ok; });
    await page.route('**/api/shelf', async (r) => { await held; return r.fallback(); });
    await page.getByRole('button', { name: 'Add to collection' }).click(); await page.click('#store-home'); await a.front('Kid A');
    await page.click('#load'); await page.waitForFunction(() => __cd.S.hero !== null);
    go(); await page.waitForFunction(() => __cd.catalog.length === 2); await a.view('playing'); await a.playing();
    assert.deepEqual(await a.shelf(), ['DAMN. COLLECTORS EDITION.', 'Kid A'], 'it comes before the one that plays');
    const [shown, ids] = await page.evaluate(() => { const a = __cd.catalog.find((d) => d.title === 'Kid A'); return [[document.querySelector('#t-title').textContent, document.querySelector('.sleeve h2')?.textContent, __cd.catalog[__cd.S.loaded].title, document.querySelectorAll('#tracks li').length === a.tracks.length, navigator.mediaSession.metadata?.album], a.tracks[0].yt]; });
    assert.deepEqual(shown, ['Everything In Its Right Place', 'Kid A', 'Kid A', true, 'Kid A']); assert.ok(ids.includes(await a.upload()));
  }),
  it('the lock screen shows the cover of a disc that is not on this device', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' }), { page } = a;
    await page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing();
    const cover = await until(() => page.evaluate(() => navigator.mediaSession.metadata?.artwork[0]?.src));
    assert.equal(new URL(cover).searchParams.getAll('key').length, 1); assert.equal(await page.evaluate((cover) => fetch(cover).then((r) => r.status), cover), 200);
  }),
  it('an account can be renamed, let others in, get another password, and be deleted', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    const button = (name) => a.page.getByRole('button', { name, exact: true });
    await row(a, 'Name'); await a.page.getByLabel('Your name').fill('Ada Lovelace'); await button('Save').click();
    await button('Name Ada Lovelace').waitFor();
    const others = a.page.getByRole('switch', { name: 'Others can create an account' });
    assert.equal(await others.isChecked(), false);
    await others.click(); await a.page.waitForFunction(() => [...document.querySelectorAll('.switch')].find((l) => l.textContent.startsWith('Others')).querySelector('input').checked);
    assert.equal((await s.call('/api/server')).data.signups, true);
    await row(a, 'Password'); await a.page.getByLabel('Current password').fill('wrong'); await a.page.getByLabel('New password').fill('battery staple'); await button('Change password').click();
    await a.page.getByText('That isn’t your current password').waitFor();
    await a.page.getByLabel('Current password').fill(ada.password); await button('Change password').click();
    await a.page.getByText('Your password is changed').waitFor();
    await row(a, 'Delete account'); await a.page.getByLabel('Password').fill('battery staple'); await button('Delete account and collection').click();
    await a.closed(); await a.page.getByRole('link', { name: 'Sign in' }).waitFor();
    assert.equal((await s.call('/api/sign-in', { method: 'POST', body: { email: ada.email, password: 'battery staple' } })).status, 400);
  }),
  it('signing in counts, also when the app was just asking who is looking', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ at: '/sign-in' }), { page } = a, form = page.locator('.auth'), asked = [];
    await form.getByLabel('Email').fill(ada.email); await form.getByLabel('Password').fill(ada.password);
    let go; const held = new Promise((ok) => { go = ok; });
    await page.route('**/api/home', async (r) => { asked.push(r.request().headers().authorization); if (asked.length > 1) return r.fallback(); const got = await r.fetch({ url: `${s.url}/api/home` }); await held; return r.fulfill({ response: got }); });
    await page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); setLink(false); setLink(true); }); await until(() => asked.length);
    await form.getByRole('button', { name: 'Sign in' }).click(); await until(() => page.evaluate(() => JSON.parse(localStorage.getItem('seedee.server')).passes['']));
    go(); await me(a, 'Ada').waitFor(); await page.waitForTimeout(300);
    assert.equal(asked[0], undefined, 'that was asked as a guest');
    await page.reload(); await a.view('browse'); await me(a, 'Ada').waitFor();
  }),
  it('what the server answers after somebody else signed in is not theirs', async ({ s, on }) => {
    const ada = await somebody(s), bob = await somebody(s, 'Bob'); await collection(s, ada.person, 'MPREb_okcomp');
    const a = await on({ as: ada.person }), { page } = a, late = [], known = async (who) => (await who.me('/api/home')).data.own;
    // the server is quick, only its answers take their time
    let go; const held = new Promise((ok) => { go = ok; });
    for (const at of ['/api/shelf', '/api/shelf/*', '/api/account/preferences']) await page.route(`**${at}`, async (r) => { if (late.length > 2) return r.fallback(); const u = new URL(r.request().url()), got = await r.fetch({ url: s.url + u.pathname }); late.push(u.pathname); await held; await r.fulfill({ response: got }); });
    await page.evaluate(async () => {
      const { collection } = __cd, { prefer } = await import('/src/lib/preferences.ts'), end = (job) => job.then(() => 'done', (e) => e.message);
      window.ends = Promise.all([end(collection.add({ id: 'MPREb_damnce', title: 'DAMN. COLLECTORS EDITION.', artist: 'Kendrick Lamar' })), end(collection.remove(collection.discs.find((d) => d.slug === 'kid-a'))), end(prefer({ translateTo: 'fr' }))]);
    });
    await until(() => late.length === 3); await change(a, bob); go();
    assert.deepEqual(await page.evaluate(() => window.ends), Array(3).fill('You signed out before the server answered.'));
    assert.deepEqual([await a.shelf(), await page.evaluate(async () => (await import('/src/lib/preferences.ts')).preferences.now.translateTo)], [['Kid A'], '']);
    const kept = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('seedee', 1); r.onsuccess = () => { const q = r.result.transaction('about').objectStore('about').getAll(); q.onsuccess = () => { ok(q.result.map((x) => JSON.parse(x.home))); r.result.close(); }; }; }));
    assert.deepEqual(kept.map((h) => [h.user.name, h.own.starters, h.own.added, h.user.preferences.translateTo ?? '']), [['Bob', ['kid-a'], [], '']]);
    assert.deepEqual([(await known(ada)).added.map((d) => d.title).sort(), (await known(bob)).starters], [['DAMN. COLLECTORS EDITION.', 'OK Computer'], ['kid-a']], 'Ada has what she asked for');
  }),
  it('files that are still on their way when somebody else signs in are not theirs', async ({ s, on }) => {
    const ada = await somebody(s), bob = await somebody(s, 'Bob'), a = await on({ as: ada.person, at: '/collection' }), { page } = a;
    const file = async (album) => ({ name: `${album}.wav`, mimeType: 'audio/wav', buffer: await songFile({ artist: 'Boards of Canada', album, title: 'One', trackNumber: 1 }) });
    let go, n = 0; const held = new Promise((ok) => { go = ok; });
    await page.route('**/api/music?*', async (r) => { if (++n > 1) await held; return r.fallback(); });
    await page.setInputFiles('input[type=file]', await Promise.all(['Geogaddi', 'Twoism', 'Hi Scores'].map(file))); await until(() => n > 2);
    await page.click('#store-home'); await change(a, bob); go(); await until(async () => /signed out/.test(await page.textContent('#room-note')));
    assert.deepEqual([await a.shelf(), (await bob.me('/api/home')).data.own.added, n], [['Kid A'], [], 3]);
    assert.equal(await page.textContent('#room-note'), 'You signed out before the server answered.');
  }),
  it('back goes back a page, and an empty shelf says so', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') });
    await a.page.click('.top >> text=Store');
    await a.page.locator('.faces').getByRole('link', { name: 'Baby Keem' }).waitFor();
    await a.page.getByRole('link', { name: 'OK Computer' }).click();
    await a.page.getByRole('button', { name: 'Add to collection' }).waitFor();
    await a.page.locator('.album').getByRole('link', { name: 'Radiohead' }).click();
    await a.page.getByRole('heading', { name: 'Singles and EPs' }).waitFor();
    await a.page.click('#store-back'); await a.page.getByRole('heading', { name: 'More by Radiohead' }).waitFor();
    await a.page.goBack(); await a.page.getByRole('heading', { name: 'Artists you might like' }).waitFor();
    await a.at('/store');
    await a.page.goBack(); await a.closed();
    await a.page.evaluate(async () => { await Promise.all([...__cd.catalog].map((d) => __cd.collection.remove(d))); });
    await a.page.getByText('Your shelf is empty').waitFor();
    await a.page.evaluate(() => document.activeElement.blur());
    await a.page.keyboard.press('Enter'); await a.page.keyboard.press('ArrowRight');
    await a.page.click('.browse .cta >> text=Open the store');
    await a.page.fill('#find', 'radiohead');
    await a.page.locator('.faces').getByRole('link', { name: 'Radiohead' }).click();
    await a.page.getByRole('button', { name: 'Add OK Computer to your collection' }).click();
    await a.page.getByText('OK Computer is on your shelf').waitFor();
    for (const at of ['/search?q=radiohead', '/store']) { await a.page.keyboard.press('Escape'); await a.at(at); } // a page at a time
    await a.page.keyboard.press('Escape');
    await a.closed(); await a.front('OK Computer');
    await a.at('/');
  }),
  it('the owner’s own files become a disc, and play without YouTube', async ({ s, on }) => {
    const file = async (name, tags) => ({ name, mimeType: 'audio/wav', buffer: await songFile({ artist: 'Boards of Canada', album: 'Geogaddi', year: 2002, ...tags }) });
    const a = await on({ as: await s.member('Ada'), at: '/collection' });
    s.yt.down = true;
    await a.page.setInputFiles('input[type=file]', [await file('2.wav', { title: 'Music Is Math', trackNumber: 2 }), await file('1.wav', { title: 'Ready Lets Go', trackNumber: 1, cover: true }), { name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('no') }]);
    await a.page.getByText('Geogaddi is on your shelf. broken.mp3 can’t be read as music').waitFor();
    await a.page.locator('.grid').getByRole('link', { name: 'Geogaddi' }).click();
    await a.page.locator('.list li').nth(1).getByRole('button').first().click();
    await a.view('playing'); await a.playing();
    assert.equal(await a.title(), 'Music Is Math');
    assert.match(await a.upload(), /^f-/);
    // however long its name is, it takes three lines at most, and whole ones
    const lines = await a.page.evaluate(() => { const h = document.querySelector('#s-title'), was = h.textContent; h.textContent = 'Several Species of Small Furry Animals '.repeat(6); const n = h.clientHeight / parseFloat(getComputedStyle(h).lineHeight); h.textContent = was; return n; });
    assert.ok(lines > 2 && lines < 3.15 && lines % 1 < .15, `${lines} lines`);
    const again = await on({ as: await s.member('Bob'), at: '/collection' });
    await again.page.getByRole('heading', { name: 'Collection', exact: true }).waitFor();
    assert.equal(await again.page.getByRole('button', { name: 'Add your music' }).count(), 0, 'only the owner');
    await again.page.locator('.tabs').getByRole('link', { name: 'Store' }).click();
    await again.page.getByRole('heading', { name: 'In your music folder' }).waitFor();
    await again.page.getByRole('button', { name: 'Add Geogaddi to your collection' }).click();
    await again.page.getByText('Geogaddi is on your shelf').waitFor();
    assert.deepEqual(await again.shelf(), ['Geogaddi', 'Kid A']);
  }),
  it('a new disc gets its scans as they are made', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), scans: ['disc', 'back', 'tray', 'booklet'] });
    await a.page.click('#search-open');
    await a.page.fill('#find', 'live');
    await a.page.getByRole('button', { name: 'Add Live at Home to your collection' }).click();
    await a.page.waitForFunction(() => Object.keys(__cd.cases[__cd.S.focus].scans ?? {}).length === 4);
    await a.page.click('#store-home');
    await a.front('Live at Home');
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    assert.ok(!(await a.page.evaluate(() => window.printed)).includes('null'), 'a disc without a year prints none');
    await a.page.locator('#scans button').first().click();
    assert.match(await a.page.textContent('#scan-caption'), /^Disc, Live at Home/);
    await a.page.keyboard.press('Escape');
    await a.page.waitForFunction(() => !document.querySelector('#scan').open);
    assert.equal(await a.page.evaluate(() => document.body.dataset.view), 'playing', 'Esc closes the scan, not the player');
    assert.equal(await a.page.evaluate(() => document.activeElement.parentElement.id), 'scans', 'focus goes back');
  }),
  it('what only shows something is shut by a cross at its top right, by Escape and by a press beside it', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), scans: ['disc', 'back'] }), { page } = a; await page.click('#load'); await a.view('playing'); await a.playing(); await page.locator('#scans button').nth(1).waitFor();
    const scan = [page.locator('#scan'), () => page.locator('#scans button').first().click(), '#scan-full'], size = [page.locator('#pixels'), () => page.evaluate(async () => (await import('/src/components/Pixels.tsx')).openPixels()), '.pixels-card'];
    for (const [width, height] of [[1280, 820], [390, 844]]) for (const [box, open, shown] of [scan, size]) {
      await page.setViewportSize({ width, height }); const cross = box.getByRole('button', { name: 'Close', exact: true }), shut = () => box.evaluate(async (d) => { while (d.open) await new Promise(requestAnimationFrame); });
      for (const how of [() => cross.click(), () => page.keyboard.press('Escape'), () => page.mouse.click(4, 4)]) {
        await open(); await box.locator(shown).waitFor(); if (shown === '#scan-full') await page.waitForFunction(() => document.querySelector('#scan-full').naturalWidth);
        const [k, of] = [await cross.boundingBox(), await box.locator(shown).boundingBox()]; assert.deepEqual([k.width, k.height], [40, 40]); assert.equal(await box.getByText('Done').count(), 0);
        assert.ok(k.y >= of.y && k.y - of.y <= 16 && of.x + of.width - k.x - k.width >= 0 && of.x + of.width - k.x - k.width <= 16, `${shown} at ${width}: ${JSON.stringify([k, of])}`);
        if (shown === '#scan-full') assert.ok(k.y + k.height <= (await box.locator('figcaption').boundingBox()).y, 'and not over the caption');
        await cross.focus(); await page.keyboard.press('Shift+Tab'); await cross.focus(); assert.equal(await cross.evaluate((b) => getComputedStyle(b).outlineStyle), 'solid');
        await how(); await shut();
      }
    }
  }),
  it('what is pressed just after a dialog has shut opens, though the browser hasn’t told of that yet', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), scans: ['disc', 'back', 'tray', 'booklet'] }), { page } = a, press = (buttons, n) => page.evaluate(([buttons, n]) => document.querySelectorAll(buttons)[n].click(), [buttons, n]);
    await page.click('#load'); await a.view('playing'); await a.playing(); await page.waitForFunction(() => document.querySelectorAll('#scans button').length === 4);
    for (const [dialog, buttons, shut, says] of [['#scan', '#scans button', '#scan-close', 'figure:has(img) #scan-caption'], ['.pop', '#tracks .queue', null, '[role=menu]'], ['.pop', '#tracks .add:not(.queue)', null, '#to-disc']]) for (const close of [() => (shut ? page.click(shut) : page.mouse.click(5, 5)), () => page.keyboard.press('Escape')]) {
      const said = () => page.evaluate(([dialog, says]) => { const e = document.querySelector(`${dialog}[open] ${says}`); return e?.ariaLabel ?? e?.textContent; }, [dialog, says]);
      await press(buttons, 0); await page.locator(`${dialog}[open] ${says}`).waitFor(); const first = await said(); assert.ok(first);
      await page.evaluate(([dialog, buttons]) => { const d = document.querySelector(`${dialog}[open]`); window.told = new Promise((ok) => d.addEventListener('close', ok, { once: true })); new MutationObserver((_, o) => { if (d.open) return; o.disconnect(); document.querySelectorAll(buttons)[1].click(); }).observe(d, { attributeFilter: ['open'] }); }, [dialog, buttons]);
      await close(); await page.evaluate(async () => { await told; }); await page.waitForTimeout(300); const second = await said(); assert.ok(second && second !== first, `${buttons}: ${second} after ${first}`);
      await page.keyboard.press('Escape'); await page.waitForFunction(([dialog, says]) => !document.querySelector(`${dialog} ${says}`), [dialog, says]); // not only shut: the browser has told of it, and nothing is left of it
    }
  }),
  it('a disc added to a collection is saved for offline listening', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/album/MPREb_okcomp' });
    await a.page.getByRole('button', { name: 'Add to collection' }).click();
    await a.page.getByText('OK Computer is on your shelf').waitFor();
    await saved(s, ada, 'MPREb_okcomp'); await quiet(a); // and then there is nothing to say about it
    s.yt.down = true; // no YouTube from here on: the songs come from the music folder
    await a.page.locator('.album').getByRole('button', { name: 'Play disc' }).click();
    await a.view('playing'); await a.playing();
    assert.equal(await a.title(), 'Airbag');
    assert.match(await a.page.textContent('.credit'), /^Songs saved on the server/);
    await a.page.click('#back'); await a.view('browse');
  }, { SEEDEE_DOWNLOADS: '1' }),
  it('songs that could not be saved are tried again on request, and any edition of a disc says how it is', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/album/MPREb_kida00' }), where = a.page.locator('#where');
    await saved(s, ada, 'kid-a'); await quiet(a); await where.getByRole('button', { name: 'Remove from collection' }).waitFor(); // the disc on the shelf is the starter disc, which has another id
    assert.equal(await where.getByRole('button', { name: /server|again/ }).count(), 0);
    s.yt.refused.add('paranoid000');
    await a.page.locator('.album').getByRole('link', { name: 'Radiohead' }).click();
    await a.page.getByRole('link', { name: 'OK Computer' }).click();
    await a.page.getByRole('button', { name: 'Add to collection' }).click();
    await where.getByText('1 of 2 songs are saved on the server.').waitFor();
    s.yt.refused.clear();
    await where.getByRole('button', { name: 'Try saving again' }).click();
    await quiet(a);
    assert.equal(await where.getByRole('button', { name: /server|again/ }).count(), 0);
  }, { SEEDEE_DOWNLOADS: '1' }),
  it('a server that goes away says so, and the app comes back with it', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') });
    let cut = true;
    await a.page.route('**/api/**', (route) => (cut ? route.abort() : route.fallback()));
    assert.equal(await a.page.evaluate(() => __cd.collection.add({ id: 'MPREb_okcomp', title: 'OK Computer', artist: 'Radiohead' }).then(() => 'added', (e) => e.message)), 'The server didn’t answer. Check your connection and try again.');
    await a.page.reload();
    await a.page.getByRole('button', { name: 'Try again' }).waitFor();
    cut = false;
    await a.page.getByRole('button', { name: 'Try again' }).click();
    await a.view('browse');
    await me(a, 'Ada').waitFor();
  }),
]);
