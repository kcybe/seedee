// The heart of a disc, and what the shelf shows in which order.
import assert from 'node:assert/strict';
import { home, suite } from './device.js';
import { back, cable, collection, gone, somebody, until } from './steps.js';

const OK = 'MPREb_okcomp', DAMN = 'MPREb_damnce', ODD = 'MPREb_oddone', DAMNED = 'DAMN. COLLECTORS EDITION.', ODDLY = 'Who?/What: Where';
const heart = (a, where = '#b-disc') => a.page.locator(`${where} .heart`), beats = async (a, on, where) => { await a.page.waitForFunction(([w, on]) => document.querySelector(`${w} .heart`)?.getAttribute('aria-pressed') === String(on), [where ?? '#b-disc', on]); };
const said = (a, text, at = '#room-note') => a.page.waitForFunction(([at, t]) => document.querySelector(at)?.hasAttribute('data-on') && document.querySelector(at).textContent === t, [at, text]);
const loved = async (who) => (await who.me('/api/home')).data.own.favourites, front = (a, i) => a.page.evaluate((i) => __cd.focus(i), i);
const choose = async (a, name, at = '.top') => { await a.page.locator(`${at} .chooser > button`).click(); await a.page.locator(at).getByRole('menuitemradio', { name }).click(); }, shows = (a, titles) => until(async () => { const now = await a.shelf(); return now.length === titles.length && now.every((t, i) => t === titles[i]); }).catch(async () => assert.deepEqual(await a.shelf(), titles));
const play = (disc, title, minutes, at) => ({ at: Date.now() - at * 36e5, song: `song${title}`.padEnd(11, '0').slice(0, 11), title, artist: 'Somebody', album: title, disc, ms: minutes * 60_000, heard: minutes * 60_000 });
const reader = async (s, ...ids) => { const ada = await somebody(s); for (const id of ids) await collection(s, ada.person, id); return ada; };

suite('favourites', (it) => [
  it('a heart is there at once, on every device, and nobody else has it', async ({ s, on }) => {
    const ada = await reader(s, OK), bob = await somebody(s, 'Bob'), a = await on({ as: ada.person }), { page } = a;
    await a.front('Kid A').catch(() => {}); await front(a, 1); await a.front('Kid A'); await beats(a, false); assert.equal(await heart(a).getAttribute('aria-label'), 'Favourite');
    await heart(a).focus(); await page.keyboard.press('Space'); await beats(a, true); await until(async () => (await loved(ada)).length); assert.deepEqual([await loved(ada), await loved(bob)], [['kid-a'], []]);
    // the album page, the player and another device say the same
    await page.goto(`${home}/album/kid-a`); await beats(a, true, '.album'); await page.locator('.album').getByRole('button', { name: 'Play disc' }).click(); await a.view('playing'); await a.playing(); await beats(a, true, '.sleeve');
    const phone = await on({ as: ada.person }); await front(phone, 1); await beats(phone, true); await heart(phone).click(); await beats(phone, false); await until(async () => !(await loved(ada)).length);
    await page.evaluate(async () => { const { getHome } = await import('/src/lib/api.ts'); __cd.collection.fill(await getHome()); }); await beats(a, false, '.sleeve'); assert.equal(await page.evaluate(() => __cd.deck.playing), true);
    // many times in a row: the last one counts, and one is asked after the other
    let at = 0, most = 0; await page.route('**/api/shelf/*', async (r) => { most = Math.max(most, ++at); await new Promise((ok) => setTimeout(ok, 60)); await r.fallback(); at--; });
    for (let n = 0; n < 5; n++) await heart(a, '.sleeve').click(); await beats(a, true, '.sleeve'); await until(async () => (await loved(ada)).length === 1); await page.waitForTimeout(300); assert.deepEqual([await loved(ada), most], [['kid-a'], 1]);
    // it goes with the disc
    await page.unroute('**/api/shelf/*'); await page.evaluate(() => { const { collection } = __cd; return collection.remove(collection.discs.find((d) => d.slug === 'kid-a')); }); assert.deepEqual(await loved(ada), []);
    await page.evaluate(() => __cd.collection.add({ id: 'kid-a', slug: 'kid-a', title: 'Kid A', artist: 'Radiohead' })); await front(a, 1); assert.equal(await page.evaluate(() => __cd.collection.favourites.length), 0);
  }),
  it('what the server doesn’t take goes back, and offline or on an older server it says why', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person }), { page } = a; await front(a, 0); await a.front('OK Computer');
    await page.route('**/api/shelf/*', (r) => r.fulfill({ status: 500, json: { error: 'Something went wrong' } })); await heart(a).click(); await said(a, 'Something went wrong'); await beats(a, false); await page.unroute('**/api/shelf/*');
    await heart(a).click(); await beats(a, true); await page.waitForFunction(() => __cd.collection.loved.length); assert.deepEqual(await loved(ada), [OK]); // and the app knows that it was taken
    const c = await cable(a); await gone(a, c); await heart(a).click(); await said(a, 'Hearts can be changed once the server is back.'); await beats(a, true);
    // what is kept for a day without the server has them too, and the order goes by what was known
    assert.deepEqual(await page.evaluate(async () => (await (await import('/src/lib/api.ts')).getHome()).own.favourites), ['MPREb_okcomp']); await choose(a, 'Most played'); await page.waitForFunction(() => __cd.collection.view.order === 'played'); await choose(a, 'Artist'); await front(a, 0); await a.front('OK Computer');
    c.cut = false; await back(a); await page.waitForFunction(() => document.querySelector('#b-disc .heart')); await heart(a).click(); await beats(a, false); await until(async () => !(await loved(ada)).length);
    const old = await on({ as: ada.person }); await old.page.route('**/api/home', async (r) => { const got = await r.fetch({ url: `${s.url}/api/home` }), home = await got.json(); delete home.own.favourites; delete home.own.played; await r.fulfill({ response: got, json: home }); });
    await old.page.reload(); await old.view('browse'); await heart(old).click(); await said(old, 'This server can’t keep favourites yet. It needs an update first.'); await beats(old, false);
    await choose(old, 'Most played'); await said(old, 'This server can’t tell what you played most yet. It needs an update first.'); assert.equal(await old.page.evaluate(() => __cd.collection.view.order), 'artist');
  }),
  it('a guest signs in first, and a disc that only visits is added with it', async ({ s, on }) => {
    const ada = await reader(s), a = await on(), { page } = a; assert.equal(await page.locator('.chooser').count(), 0);
    await heart(a).click(); const form = page.locator('.auth'); await page.getByText('Kid A goes on your shelf right after.').waitFor();
    await form.getByLabel('Email').fill(ada.person.email); await form.getByLabel('Password').fill(ada.person.password); await form.getByRole('button', { name: 'Sign in' }).click(); await a.at('/'); await beats(a, true); assert.deepEqual(await loved(ada), ['kid-a']);
    const b = await on({ as: ada.person, at: `/album/${OK}` }); await b.page.locator('.list li').nth(1).getByRole('button').first().click(); await b.view('playing'); await b.playing(); await b.page.waitForFunction(() => !__cd.S.busy);
    await b.page.evaluate(() => { window.stops = 0; for (const e of ['pause', 'emptied']) __cd.deck.el.addEventListener(e, () => stops++); });
    await heart(b, '.sleeve').click(); await said(b, 'OK Computer is on your shelf'); await beats(b, true, '.sleeve'); await until(async () => (await loved(ada)).length === 2); assert.deepEqual(await b.page.evaluate(() => [stops, __cd.deck.playing, __cd.collection.visitors.length, document.querySelector('.sleeve .keep')]), [0, true, 0, null]);
    await b.page.click('#eject'); await b.view('browse'); await b.page.waitForFunction(() => !__cd.S.busy); assert.deepEqual(await b.shelf(), ['Kid A', 'OK Computer'].sort((x, y) => (x < y ? 1 : -1)));
    // and from its page in the store
    await b.page.goto(`${home}/album/${DAMN}`); await heart(b, '.album').click(); await said(b, `${DAMNED} is on your shelf`, '#store-note'); await b.page.getByRole('button', { name: 'Remove from collection' }).waitFor(); await until(async () => (await loved(ada)).length === 3);
  }),
  it('the shelf shows all discs or the favourites, on this device, and the collection does too', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD), a = await on({ as: ada.person }), { page } = a, all = await a.shelf();
    await choose(a, /^Favourites/); await page.getByRole('heading', { name: 'Press the heart on a disc you love' }).waitFor(); assert.deepEqual(await a.shelf(), []);
    await page.click('.top >> text=Collection'); await page.locator('.page').getByRole('heading', { name: 'Press the heart on a disc you love' }).waitFor(); await page.getByText('0 of 4 discs').waitFor(); await page.click('#store-home');
    await page.locator('#b-none').getByRole('button', { name: 'Show all discs' }).click(); await shows(a, all); await page.waitForFunction(() => document.querySelector('#b-title'));
    for (const t of ['OK Computer', DAMNED]) { await front(a, all.indexOf(t)); await a.front(t); await heart(a).click(); await beats(a, true); }
    await until(async () => (await loved(ada)).length === 2);
    await choose(a, /^Favourites 2$/); await shows(a, [DAMNED, 'OK Computer']); await a.front(DAMNED);
    // not one that vanishes under the hand: it goes when nobody looks
    await heart(a).click(); await beats(a, false); assert.equal((await a.shelf()).length, 2); await heart(a).click(); await beats(a, true); await heart(a).click(); await beats(a, false); await until(async () => (await loved(ada)).length === 1);
    await page.click('.top >> text=Collection'); await shows(a, ['OK Computer']); assert.deepEqual(await page.locator('.grid strong').allTextContents(), ['OK Computer']); assert.equal(await page.locator('.grid').getByRole('img', { name: 'Favourite' }).count(), 1);
    // the same choice on both, and only here
    await choose(a, 'Title', '#store'); await choose(a, /^All discs 4$/, '#store'); assert.deepEqual(await page.locator('.grid strong').allTextContents(), [DAMNED, 'Kid A', 'OK Computer', ODDLY]); await page.click('#store-home'); await page.locator('.top').getByRole('button', { name: 'All discs, sorted by title' }).waitFor();
    await choose(a, /^Favourites/); await page.reload(); await a.view('browse'); assert.deepEqual([await a.shelf(), await page.evaluate(() => __cd.collection.view)], [['OK Computer'], { show: 'favourites', order: 'title' }]);
    assert.deepEqual(await (await on({ as: ada.person })).shelf(), all);
    // one that is added from the store shows, whatever is shown, and so does one that is chosen in the search
    await page.evaluate(() => __cd.collection.remove(__cd.collection.discs.find((d) => d.title.startsWith('DAMN')))); await page.goto(`${home}/album/${DAMN}`); await page.getByRole('button', { name: 'Add to collection' }).click(); await page.getByRole('button', { name: 'Remove from collection' }).waitFor(); await page.click('#store-home'); await a.front(DAMNED);
    await page.keyboard.press('/'); await page.fill('#find', 'kid'); await page.getByRole('link', { name: /^Kid A/ }).first().click(); await a.closed(); await a.front('Kid A'); await shows(a, ['Kid A', 'OK Computer']);
  }),
  // The engine comes late, or it is there and the type it waits for comes late. Until then somebody is on the pages already.
  ...['engine', 'type'].flatMap((what) => {
    const late = async (a) => {
      let come; const held = new Promise((ok) => { come = ok; });
      if (what === 'engine') await a.page.route(/\/cd\/engine\.js/, async (r) => { await held; await r.fallback(); });
      else await a.page.addInitScript(() => { const { load } = FontFaceSet.prototype, held = new Promise((ok) => { window.__come = ok; }); FontFaceSet.prototype.load = async function (...a) { window.__waits = true; await held; return load.apply(this, a); }; });
      return async () => { assert.notEqual(await a.page.evaluate(() => document.body.dataset.view), 'browse'); if (what === 'engine') return come(); await a.page.waitForFunction(() => window.__waits); await a.page.evaluate(() => __come()); };
    }, button = (a, name) => a.page.locator('.album').getByRole('button', { name, exact: true });
    return [
      it(`a disc that is added before the shelf is there is the one it opens at, also the next time (the ${what} is late)`, async ({ s, on }) => {
        const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }), { page } = a, come = await late(a);
        await page.goto(`${home}/album/${ODD}`); await button(a, 'Add to collection').click(); await button(a, 'Remove from collection').waitFor(); await page.click('#store-home'); await come();
        await a.view('browse'); await a.front(ODDLY); assert.deepEqual([await a.shelf(), await page.evaluate(() => __cd.cases.map((c) => c.album.title))], Array(2).fill([ODDLY, DAMNED, 'OK Computer', 'Kid A']));
        const b = await on({ as: ada.person, context: a.context }); await b.front(ODDLY);
      }),
      it(`what is taken off, or sorted, before the shelf is there is so on it (the ${what} is late)`, async ({ s, on }) => {
        const ada = await reader(s, OK, ODD, DAMN), a = await on({ as: ada.person }), { page } = a, come = await late(a);
        await page.goto(`${home}/album/${OK}`); await button(a, 'Remove from collection').click(); await button(a, 'Add to collection').waitFor(); await page.locator('.tabs').getByRole('link', { name: 'Collection' }).click(); await choose(a, 'Title', '#store'); await page.click('#store-home'); await come();
        await a.view('browse'); assert.deepEqual([await a.shelf(), await page.evaluate(() => __cd.cases.map((c) => c.album.title))], Array(2).fill([DAMNED, 'Kid A', ODDLY]));
        await front(a, 1); await a.front('Kid A');
      }),
    ];
  }),
  it('the disc in the player stays, whatever is shown, and the music plays on', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.me(`/api/shelf/${OK}`, { method: 'PATCH', body: { favourite: true } });
    const a = await on({ as: ada.person }), { page } = a; s.yt.lasting(600); await front(a, (await a.shelf()).indexOf('Kid A')); await a.front('Kid A'); await page.click('#load'); await a.view('playing'); await a.playing(); await page.waitForFunction(() => !__cd.S.busy);
    await page.evaluate(() => { window.stops = 0; for (const e of ['pause', 'emptied']) __cd.deck.el.addEventListener(e, () => stops++); }); const plays = async () => assert.deepEqual(await page.evaluate(() => [stops, __cd.deck.playing, __cd.catalog[__cd.S.loaded].title, __cd.cases[__cd.S.loaded].album.title]), [0, true, 'Kid A', 'Kid A']);
    await page.click('#back'); await a.view('browse'); await choose(a, /^Favourites/); await shows(a, ['Kid A', 'OK Computer'].sort((x) => (x === 'OK Computer' ? -1 : 1))); await plays(); assert.equal(await page.locator('.grid strong').count(), 0);
    await page.click('.top >> text=Collection'); assert.deepEqual(await page.locator('.grid strong').allTextContents(), ['OK Computer']); await page.click('#store-home'); await plays();
    // another device takes away the last heart, and then the disc itself
    await ada.me(`/api/shelf/${OK}`, { method: 'PATCH', body: { favourite: false } }); const again = () => page.evaluate(async () => { const { getHome } = await import('/src/lib/api.ts'); __cd.collection.fill(await getHome()); }); await again(); assert.deepEqual(await a.shelf(), ['Kid A']); await plays();
    await ada.me('/api/shelf/kid-a', { method: 'DELETE' }); await again(); assert.deepEqual(await a.shelf(), ['Kid A']); await plays();
    await page.click('#mini'); await a.view('playing'); await page.waitForFunction(() => document.querySelector('#back').textContent === 'Favourites'); await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy && !__cd.catalog.length); await page.locator('#b-none').waitFor();
    // one that is hidden is played from its page, and is there for that
    await page.goto(`${home}/album/${OK}`); await page.getByRole('button', { name: 'Play disc' }).click(); await a.view('playing'); await a.playing(); assert.equal(await a.title(), 'Airbag');
  }),
  it('most played first, by what this user heard, and never while they look', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD), bob = await somebody(s, 'Bob'); await bob.send(play(DAMN, 'Humble', 9, 1)); const a = await on({ as: ada.person }), { page } = a, byArtist = await a.shelf();
    await choose(a, 'Most played'); await page.waitForFunction(() => __cd.collection.view.order === 'played'); assert.deepEqual(await a.shelf(), byArtist); await page.locator('.top .chooser > button').click(); await page.getByRole('menuitemradio', { name: 'Most played Nothing yet' }).waitFor(); await page.keyboard.press('Escape');
    await ada.send(play(OK, 'One', 3, 5), play(OK, 'Two', 3, 4), play(ODD, 'Three', 5, 3)); await page.waitForTimeout(200); assert.deepEqual(await a.shelf(), byArtist);
    await choose(a, 'Most played'); const rest = byArtist.filter((t) => ![ODDLY, 'OK Computer'].includes(t)); await shows(a, ['OK Computer', ODDLY, ...rest]); await a.front('OK Computer');
    await ada.send(play(ODD, 'Four', 9, 2)); assert.deepEqual(await a.shelf(), ['OK Computer', ODDLY, ...rest]); await page.reload(); await a.view('browse'); await shows(a, [ODDLY, 'OK Computer', ...rest]);
    // a server that takes its time isn't waited for, and what is chosen last counts
    let go; const held = new Promise((ok) => { go = ok; }); await page.route('**/api/home', async (r) => { await held; await r.fallback(); }); await choose(a, 'Artist'); await shows(a, byArtist); await choose(a, 'Most played'); await page.waitForTimeout(100); await choose(a, 'Title'); await page.waitForTimeout(1700); assert.equal(await page.evaluate(() => __cd.collection.view.order), 'title');
    await choose(a, 'Most played'); await shows(a, [ODDLY, 'OK Computer', ...rest]); go();
    await ada.me('/api/plays', { method: 'DELETE' }); await page.unroute('**/api/home'); await choose(a, 'Most played'); await shows(a, byArtist);
  }),
  it('the menu works with the keyboard and by touch, and shuts without doing anything else', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }), { page } = a, { keyboard } = page, open = () => page.locator('[role=menu]').count(), at = () => page.evaluate(() => document.activeElement.querySelector('span')?.textContent ?? document.activeElement.textContent), button = page.locator('.top .chooser > button'), focus = () => page.evaluate(() => __cd.S.focus);
    await front(a, 1); const was = await focus(); await button.focus(); await keyboard.press('ArrowDown'); await page.locator('[role=menu]').waitFor(); assert.equal(await at(), 'All discs'); await keyboard.press('ArrowUp'); assert.equal(await at(), 'Most played'); await keyboard.press('ArrowDown'); assert.equal(await at(), 'All discs'); await keyboard.press('End'); await keyboard.press('Home'); await keyboard.press('ArrowDown'); assert.equal(await at(), 'Favourites'); await keyboard.press('ArrowLeft'); await keyboard.press('ArrowRight'); assert.equal(await focus(), was);
    await page.mouse.move(130, 200); await page.mouse.wheel(0, 200); await keyboard.press('Escape'); assert.deepEqual([await open(), await focus(), await button.evaluate((b) => b === document.activeElement), await button.getAttribute('aria-expanded')], [0, was, true, 'false']);
    await keyboard.press('Enter'); await page.locator('[role=menu]').waitFor(); for (let n = 0; n < 3; n++) await keyboard.press('ArrowDown'); assert.equal(await at(), 'Title'); await keyboard.press('Enter'); await page.waitForFunction(() => __cd.collection.view.order === 'title'); assert.deepEqual([await open(), await page.evaluate(() => __cd.S.busy)], [0, false]); assert.equal(await button.evaluate((b) => b === document.activeElement), true);
    await keyboard.press('Enter'); await page.locator('[role=menu]').waitFor(); await keyboard.press('Tab'); assert.equal(await open(), 0);
    // a touch on the disc behind it only shuts it
    await button.click(); await page.mouse.click(450, 260); await page.waitForTimeout(100); assert.deepEqual([await open(), await page.evaluate(() => __cd.S.busy)], [0, false]);
    // on the collection page Escape shuts the menu and not the page
    await page.click('.top >> text=Collection'); await page.locator('#store .chooser > button').click(); await keyboard.press('Escape'); assert.deepEqual([await open(), await page.evaluate(() => document.querySelector('#store').open)], [0, true]);
    // it stays in the window of a small phone, and one that is held sideways
    for (const [width, height] of [[320, 568], [667, 375], [390, 844]]) for (const where of ['.top', '#store']) {
      await page.setViewportSize({ width, height }); if (where === '.top') { await page.goto(home); await a.view('browse'); } else await page.click('.top >> text=Collection');
      await page.locator(`${where} .chooser > button`).click(); const box = await page.locator('[role=menu]').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width && (where !== '.top' || box.y + box.height <= height), `${where} ${width}x${height}: ${JSON.stringify(box)}`); await keyboard.press('Escape');
    }
  }),
]);
