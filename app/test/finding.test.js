// Finding one's way: the last searches, the keys through what was found, and a few letters in the collection.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { change, collection, fillUp, hear, middle, phone, somebody, until, wind } from './steps.js';

const recent = (a) => a.page.locator('.recent li a').allTextContents(), kept = (a) => a.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('seedee.searches') ?? '{}')));
const type = async (a, q) => { await a.page.keyboard.press('/'); await a.page.fill('#find', q); await a.at(`/search?q=${encodeURIComponent(q).replaceAll('%20', '+')}`); };
const on = (a) => a.page.evaluate(() => { const e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.querySelector('strong')?.textContent || e.textContent; });
const place = () => { const r = document.activeElement.getBoundingClientRect(), bar = document.querySelector('.store .bar').getBoundingClientRect(); return { ok: r.top >= bar.bottom - 1 && r.bottom <= innerHeight + 1, top: r.top, bottom: r.bottom, bar: bar.bottom, is: document.activeElement.textContent.slice(0, 40) }; };
const inSight = async (a) => { let at; try { await until(async () => (at = await a.page.evaluate(place)).ok); } catch { assert.fail(`not in sight: ${JSON.stringify(at)}`); } };
const many = async ({ s, on }, n = 200, how) => { const ada = await somebody(s), a = await on({ as: ada.person, ...how }); await fillUp(a, n); await a.page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await a.page.locator('.grid .tile').first().waitFor(); return a; };

suite('finding', (it) => [
  it('the last searches that led somewhere are there for an empty one, and can be taken away', async ({ s, on: open }) => {
    const a = await open({ as: await s.member('Ada') }), { page } = a, { keyboard } = page;
    await keyboard.press('/'); await a.at('/store'); await page.locator('#page h1').waitFor(); assert.equal(await page.locator('.recent').count(), 0); assert.deepEqual(await kept(a), []);
    await page.route('**/api/store/search?*', (r) => (r.request().url().includes('computer') ? r.fulfill({ json: { artists: [], discs: [{ id: 'MPREb_okcomp', title: 'OK Computer', artist: 'Radiohead', year: 1997 }] } }) : r.fallback()));
    // only what was opened, played or added counts
    await page.fill('#find', 'nothing like it'); await page.getByText('Nothing for “nothing like it”').waitFor(); await page.fill('#find', 'ok computer'); await page.getByRole('button', { name: 'Add OK Computer to your collection' }).first().click(); await until(async () => (await kept(a))[0]?.[0] === 'ok computer');
    await page.fill('#find', 'humble'); await page.locator('.songs li a').first().click(); await page.locator('.album').waitFor(); assert.deepEqual(await kept(a), [['humble', 'ok computer']]);
    await page.click('#store-home'); await a.closed(); await keyboard.press('/'); await page.locator('.recent').waitFor(); assert.deepEqual(await recent(a), ['humble', 'ok computer']); assert.equal(await page.locator('#page h1').textContent(), 'Store', 'and the store is below');
    // with the keys to one of them, and it is the newest again
    await keyboard.press('ArrowDown'); assert.equal(await on(a), 'humble'); await keyboard.press('ArrowRight'); assert.equal(await on(a), 'ok computer'); await keyboard.press('ArrowUp'); await keyboard.press('ArrowUp'); assert.equal(await on(a), 'find'); await keyboard.press('ArrowDown'); await keyboard.press('ArrowDown'); await keyboard.press('Enter'); await a.at('/search?q=ok+computer'); assert.equal(await page.inputValue('#find'), 'ok computer');
    await page.locator('.grid .tile').first().waitFor(); await keyboard.press('ArrowDown'); assert.match(await on(a), /OK Computer/); await page.locator('.grid .tile').first().click(); await until(async () => (await kept(a))[0]?.[0] === 'ok computer'); assert.deepEqual(await kept(a), [['ok computer', 'humble']]);
    // the arrows needn't wait for the store
    await page.goto(new URL('/', page.url()).href); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse'); let store; await page.route('**/api/store/front', async (r) => { await new Promise((ok) => { store = ok; }); return r.fallback(); });
    await keyboard.press('/'); await until(() => store); await page.locator('.recent').waitFor(); await keyboard.press('ArrowDown'); assert.equal(await on(a), 'ok computer'); store(); await page.locator('#page h1').waitFor(); await page.waitForTimeout(300); assert.equal(await on(a), 'ok computer'); await page.unroute('**/api/store/front'); await keyboard.press('Escape'); await a.closed();
    // eight, and the same with other capitals is no other
    await page.evaluate(async () => { const { remember } = await import('/src/lib/recent.ts'); for (const q of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'HUMBLE']) remember(q); });
    if (await page.evaluate(() => document.querySelector('#store').open)) { await page.click('#store-home'); await a.closed(); } await keyboard.press('/'); await page.locator('.recent').waitFor(); assert.deepEqual(await recent(a), ['HUMBLE', 'seven', 'six', 'five', 'four', 'three', 'two', 'one']);
    await page.getByRole('button', { name: 'Forget seven' }).click(); await until(async () => (await on(a)) === 'Forget six'); assert.equal((await recent(a)).length, 7);
    // nothing of it goes to the server
    await page.getByRole('button', { name: 'Clear all' }).click(); await page.locator('.recent').waitFor({ state: 'detached' }); assert.equal(await on(a), 'find'); assert.deepEqual(await kept(a), []);
  }),
  it('a search that was emptied shows the last ones, wherever it was begun', async ({ s, on: open }) => {
    const a = await open({ as: await s.member('Ada') }), { page } = a; await page.evaluate(async () => { (await import('/src/lib/recent.ts')).remember('humble'); });
    for (const from of ['/store', '/collection', '/']) {
      await page.goto(new URL(from, page.url()).href); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse'); if (from === '/store') await page.locator('#page h1').waitFor(); assert.equal(await page.locator('.recent').count(), 0);
      await page.keyboard.press('/'); await page.fill('#find', 'kid'); await page.waitForURL(/search\?q=kid/); await page.fill('#find', ''); await page.waitForURL('**/store'); await page.locator('.recent').waitFor(); assert.deepEqual(await recent(a), ['humble'], from); await page.keyboard.press('ArrowDown'); assert.equal(await on(a), 'humble');
    }
    // nobody who only comes by is shown them
    await page.goto(new URL('/collection', page.url()).href); await page.locator('.tabs').getByRole('link', { name: 'Store' }).click(); await a.at('/store'); await page.locator('#page h1').waitFor(); assert.equal(await page.locator('.recent').count(), 0);
  }),
  it('nobody finds what somebody else searched for, and signing out takes them away, also at once', async ({ s, on: open }) => {
    const ada = await somebody(s), bea = await somebody(s, 'Bea'), a = await open({ as: ada.person }), { page } = a, note = () => page.evaluate(async () => { (await import('/src/lib/recent.ts')).remember('a secret'); });
    await note(); assert.deepEqual(await kept(a), [['a secret']]); await change(a, bea, async () => { assert.deepEqual(await kept(a), []); assert.equal(await page.evaluate(() => localStorage.getItem('seedee.searches')), null); });
    await page.goto(new URL('/store', page.url()).href); await page.locator('#page h1').waitFor(); await page.locator('#find').focus(); assert.equal(await page.locator('.recent').count(), 0);
    // what another account left behind on this server goes, and that of another server stays
    const cem = await s.member('Cem'), b = await open({ as: cem, first: () => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('seedee.searches', JSON.stringify({ '|999|1': ['theirs'], 'https://other.example|1|1': ['elsewhere'] })); } } }); assert.deepEqual(await kept(b), [['elsewhere']]);
    // in the first moment, before it is known who is here
    await b.page.evaluate(async () => { (await import('/src/lib/recent.ts')).remember('a secret'); }); assert.deepEqual((await kept(b)).flat().sort(), ['a secret', 'elsewhere']);
    const late = await b.context.newPage(); await late.route('**/api/**', () => {}); await late.goto(new URL('/', b.page.url()).href, { waitUntil: 'commit' }); await late.evaluate(() => { void import('/src/lib/server.ts').then((m) => { m.connectTo('', ''); return m.letGo(); }); }); await until(async () => (await kept(b)).flat().join() === 'elsewhere'); await until(async () => (await b.page.evaluate(async () => (await import('/src/lib/recent.ts')).recent.now.all)).length === 0); await late.close();
    // what is there may be anything
    const c = await open({ as: cem, first: () => { localStorage.setItem('seedee.searches', '[[1'); } }); await c.page.keyboard.press('/'); await c.at('/store'); await c.page.locator('#page h1').waitFor(); assert.equal(await c.page.locator('.recent').count(), 0);
  }),
  it('the arrows go through all that was found, in the order it is read in', async ({ s, on: open }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await open({ as: ada }), { page } = a, { keyboard } = page;
    await page.route('**/api/store/search?*', (r) => r.fulfill({ json: { artists: [{ id: 'UC1', name: 'Radiohead' }, { id: 'UC2', name: 'Radio Dept.' }], discs: [...Array.from({ length: 6 }, (_, i) => ({ id: `MPREb_r${i}`, title: `Record ${i}`, artist: 'Radiohead' })), { id: 'MPREb_s', title: 'Songs', artist: 'Radiohead', pick: { id: 'abcdefghijk', title: 'A song' } }, { id: 'MPREb_t', title: 'Songs', artist: 'Radiohead', pick: { id: 'abcdefghijl', title: 'Another' } }] } }));
    await type(a, 'radio'); await page.locator('.songs').waitFor(); const all = await page.evaluate(() => [...document.querySelectorAll('#page :is(.tile, a.face, .songs li > a)')].map((e) => e.querySelector('strong')?.textContent ?? e.textContent)); assert.equal(all.length, 2 + 6 + 2 + 2);
    const went = []; for (let i = 0; i < all.length; i++) { await keyboard.press('ArrowDown'); went.push(await page.evaluate(() => document.activeElement.querySelector('strong')?.textContent ?? document.activeElement.textContent)); await inSight(a); } assert.deepEqual(went, all);
    assert.ok(await page.evaluate(() => document.activeElement.matches(':focus-visible'))); await keyboard.press('ArrowDown'); assert.equal(await on(a), all.at(-1), 'there is nothing after the last');
    await keyboard.press('Home'); assert.equal(await on(a), all[0]); await keyboard.press('End'); assert.equal(await on(a), all.at(-1)); await keyboard.press('ArrowUp'); assert.equal(await on(a), all.at(-2));
    // along a row, and no further
    const row = page.locator('.finds .grid .tile'), n = await page.evaluate(() => getComputedStyle(document.querySelector('.finds .grid')).gridTemplateColumns.split(' ').length); await row.first().focus(); for (let i = 0; i < n + 2; i++) await keyboard.press('ArrowRight'); assert.equal(await on(a), `Record ${n - 1}`); await keyboard.press('ArrowLeft'); assert.equal(await on(a), `Record ${n - 2}`);
    await keyboard.press('Home'); await keyboard.press('ArrowUp'); assert.equal(await on(a), 'find'); await keyboard.press('Home'); assert.equal(await on(a), 'find', 'in the field they are its own');
    // Escape is as it was: a step back
    await keyboard.press('Escape'); await a.closed();
  }),
  it('Enter opens the first result, and only one that belongs to what was typed', async ({ s, on: open }) => {
    const ada = await s.member('Ada'), a = await open({ as: ada }), { page } = a, { keyboard } = page, go = {};
    await page.route('**/api/store/search?*', async (r) => { const q = new URL(r.request().url()).searchParams.get('q'); if (q !== 'first') await new Promise((ok) => { go[q] = ok; }); return r.fulfill({ json: { artists: [], discs: q === 'nobody' ? [] : [{ id: 'MPREb_okcomp', title: `For ${q}`, artist: 'Radiohead' }] } }); });
    await type(a, 'first'); await page.locator('.tile', { hasText: 'For first' }).waitFor(); await page.fill('#find', 'second'); await keyboard.press('Enter'); await until(() => go.second); await page.waitForTimeout(300); await a.at('/search?q=second'); assert.ok(await page.locator('.tile', { hasText: 'For first' }).isVisible(), 'what is still there belongs to the letters before');
    go.second(); await a.at('/album/MPREb_okcomp'); assert.deepEqual(await kept(a), [['second']]);
    // whoever goes on typing doesn't want it any more
    await type(a, 'third'); await keyboard.press('Enter'); await until(() => go.third); await page.fill('#find', 'fourth'); go.third(); await until(() => go.fourth); go.fourth(); await page.locator('.tile', { hasText: 'For fourth' }).waitFor(); await page.waitForTimeout(300); await a.at('/search?q=fourth');
    // on the shelf it is there without the store, also before the page has come
    await page.fill('#find', 'kid a'); await keyboard.press('Enter'); await a.closed(); await a.front('Kid A');
    await type(a, 'nobody'); await keyboard.press('Enter'); await until(() => go.nobody); go.nobody(); await page.getByText('Nothing for “nobody”').waitFor(); assert.equal(await on(a), 'find');
  }),
  it('a search that is still to come is taken back by whoever goes elsewhere, and so is Enter', async ({ s, on: open }) => {
    const a = await open({ as: await s.member('Ada') }), { page } = a, { keyboard } = page, go = {}, text = () => page.inputValue('#find'), still = async (at) => { await page.waitForTimeout(400); await a.at(at); };
    await page.route('**/api/store/search?*', async (r) => { const q = new URL(r.request().url()).searchParams.get('q'); if (q === 'slow' && !go.slow) await new Promise((ok) => { go[q] = ok; }); return r.fulfill({ json: { artists: [], discs: [{ id: 'MPREb_okcomp', title: `For ${q}`, artist: 'Radiohead' }] } }); });
    // In one go, so that it is within the moment however slow this computer is: a letter, and then away.
    const leave = (q, how) => page.evaluate(([q, how]) => { const el = document.querySelector('#find'); el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, q); el.dispatchEvent(new Event('input', { bubbles: true })); if (how === 'back') history.back(); else if (how.startsWith('/')) { history.pushState({}, '', how); dispatchEvent(new PopStateEvent('popstate')); } else document.querySelector(how).click(); }, [q, how]);
    await keyboard.press('/'); await a.at('/store'); await leave('kid', '.tabs a[href="/collection"]'); await still('/collection'); assert.equal(await text(), '');
    await leave('kid', '/settings'); await still('/settings'); assert.equal(await text(), '');
    await type(a, 'first'); await page.locator('.tile', { hasText: 'For first' }).waitFor(); await leave('first of all', '.finds a[href="/album/MPREb_okcomp"], #page a[href="/album/MPREb_okcomp"]'); await still('/album/MPREb_okcomp');
    await page.goBack(); await a.at('/search?q=first'); assert.equal(await text(), 'first'); await page.locator('.tile', { hasText: 'For first' }).waitFor(); await leave('first of', 'back'); await page.waitForTimeout(400); assert.notEqual(new URL(page.url()).pathname, '/search');
    // Enter waits for what was typed, and for nobody who has left meanwhile and comes to the same search again
    await type(a, 'slow'); await keyboard.press('Enter'); await until(() => go.slow); await page.evaluate(() => { history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate')); }); await still('/settings'); go.slow();
    await page.goBack(); await a.at('/search?q=slow'); await page.locator('.tile', { hasText: 'For slow' }).waitFor(); await still('/search?q=slow');
    // the field's own searches take nothing back: letters go on while the page of the one before is still coming, and Enter right after them is for all of them
    await page.locator('#find').focus(); await page.fill('#find', ''); await a.at('/store'); await keyboard.type('okay then', { delay: 45 }); await a.at('/search?q=okay+then'); assert.equal(await text(), 'okay then');
    await page.fill('#find', ''); await a.at('/store'); await keyboard.type('ending', { delay: 70 }); await keyboard.press('Enter'); await a.at('/album/MPREb_okcomp'); assert.equal((await kept(a))[0][0], 'ending');
  }),
  it('a few letters leave the discs of a collection they fit', async (t) => {
    const a = await many(t), { page } = a, { keyboard } = page, field = page.getByRole('searchbox', { name: 'Filter your discs' }), titles = () => page.locator('.grid .tile strong').allTextContents();
    await field.fill('record 19'); await page.waitForFunction(() => document.querySelectorAll('.grid .tile').length < 20); const some = await titles(); assert.ok(some.length > 5 && some.every((t) => /record 19/.test(t)), `${some}`); assert.ok(await page.locator('.head p').first().textContent().then((t) => t.startsWith(`${some.length} of 200 discs`))); assert.equal(await page.locator('#page [role=status]').first().textContent(), `${some.length} discs`);
    const order = await page.evaluate(() => __cd.collection.shown.map((d) => d.title)); assert.deepEqual(some, order.filter((t) => some.includes(t)), 'they stand as they did'); assert.equal(await page.locator('.faces').count(), 0);
    await field.press('ArrowDown'); assert.equal(await on(a), some[0]);
    // out of it first, and then off the page
    await keyboard.press('Escape'); await page.locator('.grid .afar').first().waitFor({ state: 'attached' }); assert.equal(await field.inputValue(), ''); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Filter your discs'); await keyboard.press('Escape'); await a.closed(); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.locator('.grid .tile').first().waitFor();
    await field.fill('zzzz'); await page.getByRole('heading', { name: 'No disc like that' }).waitFor(); await page.getByRole('button', { name: 'Show all discs' }).click(); await page.locator('.grid .tile').first().waitFor(); assert.equal(await field.inputValue(), ''); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Filter your discs');
    // a song will do, and is said
    const song = await page.evaluate(() => { const [d] = __cd.collection.discs; __cd.collection.put({ ...__cd.collection.discs[150], kind: 'Mix', tracks: [{ title: 'Quixotic', by: 'Nobody', ms: 1, yt: ['x'] }] }); return d && 'Quixotic'; }); await field.fill('quixot'); await page.locator('.grid .tile', { hasText: song }).waitFor(); assert.equal((await titles()).length, 1);
    // gone with the page, and the way back leads to the disc among all of them
    const id = await page.locator('.grid li').getAttribute('data-key'); await field.press('Enter'); await keyboard.press('Enter'); await page.locator('.album').waitFor(); await page.goBack(); await page.waitForFunction((id) => document.activeElement.closest('.grid li')?.dataset.key === id, id); await inSight(a); assert.equal(await field.inputValue(), ''); assert.ok(await page.locator('.grid .afar').count());
  }),
  it('sorted by what was played last, nothing changes places while somebody filters', async ({ s, on: open }) => {
    const ada = await somebody(s); for (const id of ['MPREb_okcomp', 'MPREb_damnce']) await collection(s, ada.person, id); const then = (disc, title, days) => ({ at: Date.now() - days * 864e5, song: 'song0000000', title, artist: 'Somebody', album: title, disc, ms: 60_000, heard: 60_000 });
    await ada.send(then('MPREb_okcomp', 'OK Computer', 3), then('MPREb_damnce', 'DAMN.', 1)); const a = await open({ as: ada.person }), { page } = a, field = page.getByRole('searchbox', { name: 'Filter your discs' }), titles = () => page.locator('.grid .tile strong').allTextContents(), go = (to) => page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to);
    await wind(s, a); await page.evaluate(() => { __cd.collection.see({ order: 'last' }); }); await page.waitForFunction(() => __cd.collection.view.order === 'last' && !__cd.sweeping()); await page.evaluate(() => __cd.focus(__cd.catalog.findIndex((d) => d.title === 'Kid A'))); await a.front('Kid A'); await page.click('#load'); await a.view('playing');
    await go('/collection'); await field.fill('radiohead'); await until(async () => (await titles()).join() === 'OK Computer,Kid A');
    await hear(a, 40); await until(() => page.evaluate(() => (__cd.collection.lately['kid-a'] ?? 0) > 0)); await page.waitForTimeout(300); assert.deepEqual(await titles(), ['OK Computer', 'Kid A']);
    await field.fill(''); await until(async () => (await titles()).length === 3); const all = await titles(); assert.deepEqual(all.slice(1), ['OK Computer', 'Kid A'], 'nor when all are there again');
    await go('/store'); await page.locator('#page h1', { hasText: 'Store' }).waitFor(); await go('/collection'); await until(async () => (await titles())[0] === 'Kid A');
  }),
  it('letters typed in the collection lead to the disc they begin, however far away it is', async (t) => {
    const a = await many(t), { page } = a, { keyboard } = page, at = () => page.evaluate(() => { const k = document.activeElement.closest('.grid li')?.dataset.key; return __cd.collection.shown.findIndex((d) => d.id === k); });
    const first = (letter) => page.evaluate((l) => __cd.collection.shown.findIndex((d) => d.artist.replace('The ', '').startsWith(l)), letter);
    for (const l of ['m', 'z', 'c']) { await page.waitForTimeout(950); await keyboard.press(l); const n = await first(l.toUpperCase()); assert.equal(await at(), n, l); await inSight(a); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.grid .afar')].every((l) => { const r = l.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight; }))); }
    // more letters, and a space in between, which presses nothing
    await page.waitForTimeout(950); await keyboard.type('mband 09'); const n = await at(); assert.match(await page.evaluate((n) => __cd.collection.shown[n].artist, n), /Mband 09/); await a.at('/collection'); assert.equal(await page.evaluate(() => document.body.dataset.view), 'browse');
    // Tab goes on from there, and a letter in a field is only that
    await keyboard.press('Tab'); await keyboard.press('Tab'); assert.equal(await at(), n + 1); await page.locator('#find').focus(); await keyboard.press('a'); assert.equal(await on(a), 'find');
  }),
  it('with a disc in the player M, L, S and R are for that in the collection too, except within a name', async (t) => {
    const a = await many(t), { page } = a, { keyboard } = page, at = () => page.evaluate(() => { const k = document.activeElement.closest('.grid li')?.dataset.key; return k && __cd.collection.shown.find((d) => d.id === k)?.artist; }), pause = () => page.waitForTimeout(950);
    await page.evaluate(() => { const { collection } = __cd; collection.discs.find((d) => d.id === 'long60').artist = 'Gslrm'; collection.orderBy('title'); collection.orderBy('artist'); });
    t.s.yt.lasting(300); await page.evaluate(() => __cd.load(__cd.S.focus)); await until(() => page.evaluate(() => __cd.deck.playing)); await page.evaluate(() => { history.pushState({}, '', '/collection'); dispatchEvent(new PopStateEvent('popstate')); }); await page.locator('.grid .tile').first().waitFor(); await page.evaluate(() => document.activeElement.blur());
    const loud = () => page.evaluate(() => __cd.deck.volume), was = await loud();
    // alone, each does what it does on every page, and leads nowhere
    await keyboard.press('m'); await until(async () => await loud() === 0); assert.equal(await at(), undefined); await keyboard.press('m'); await until(async () => await loud() === was); assert.equal(await at(), undefined);
    // the others lead to a disc, and after them these are a part of the name
    await keyboard.press('z'); assert.match(await at(), /^(The )?Z/); await pause(); await keyboard.type('gslrm'); assert.equal(await at(), 'Gslrm'); await page.waitForTimeout(150); assert.equal(await loud(), was, 'it goes on as loud');
    // also where no disc goes by it: whoever types a name does nothing else with it, and a moment later they are the player's again
    await pause(); const modes = () => page.evaluate(async () => { const { cd } = await import('/src/lib/player.ts'); return [cd.now.shuffle, cd.now.repeat, document.querySelector('.dock .love').ariaPressed]; }), set = await modes(); await keyboard.type('zmlsr'); await page.waitForTimeout(400); assert.equal(await loud(), was); assert.deepEqual(await modes(), set); assert.match(await at(), /^(The )?Z/); await pause(); await keyboard.press('m'); await until(async () => await loud() === 0); await keyboard.press('m'); await until(async () => await loud() === was);
    // and for whoever has no use for keys of one letter, none of it happens
    await page.evaluate(async () => (await import('/src/lib/keys.ts')).setLetters(false)); await pause(); const here = await at(); for (const k of ['c', 'm']) await keyboard.press(k); await page.waitForTimeout(150); assert.equal(await at(), here); assert.equal(await loud(), was);
  }),
  it('all of it goes with a finger alone', async (t) => {
    const a = await many(t), { page } = a, { keyboard } = page, finger = await phone(a), tap = async (it) => finger.tap(await middle(it)), field = page.getByRole('searchbox', { name: 'Filter your discs' }), titles = () => page.locator('.grid .tile strong').allTextContents(), has = (el) => el.evaluate((e) => e === document.activeElement);
    // the filter, and out of it again. What is typed comes from the keyboard on the glass
    await tap(field); await until(() => has(field)); await keyboard.type('record 19'); await page.waitForFunction(() => document.querySelectorAll('.grid .tile').length < 20); assert.ok((await titles()).every((t) => /record 19/.test(t)));
    await field.fill('zzzz'); await tap(page.getByRole('button', { name: 'Show all discs' })); await page.locator('.grid .afar').first().waitFor({ state: 'attached' }); assert.equal(await field.inputValue(), '');
    // the last searches: two that led somewhere, one is asked for again, one is taken away, and then all
    const find = page.locator('#find'), again = async () => { await tap(page.locator('.tabs a[href="/store"]')); await a.at('/store'); await tap(find); await page.locator('.recent').waitFor(); };
    for (const q of ['record 7', 'record 8']) { await tap(find); await until(() => has(find)); await find.fill(q); await a.at(`/search?q=${q.replace(' ', '+')}`); await tap(page.locator('.finds .tile, #page .grid .tile').first()); await until(async () => (await kept(a))[0]?.[0] === q); if (await page.evaluate(() => !document.querySelector('#store').open)) { await tap(page.locator('.top').getByRole('link', { name: 'Collection' })); await a.at('/collection'); } }
    await again(); assert.deepEqual(await recent(a), ['record 8', 'record 7']); await tap(page.locator('.recent li a').last()); await a.at('/search?q=record+7'); assert.equal(await page.inputValue('#find'), 'record 7');
    await again(); await tap(page.getByRole('button', { name: 'Forget record 8' })); await until(async () => (await recent(a)).length === 1); await tap(page.getByRole('button', { name: 'Clear all' })); await page.locator('.recent').waitFor({ state: 'detached' }); assert.deepEqual(await kept(a), []);
  }),
  it('and with the keys alone', async (t) => {
    const a = await many(t), { page } = a, { keyboard } = page, to = async (name) => { for (let n = 0; n < 40; n++) { if (await on(a) === name) return; await keyboard.press('Tab'); } assert.fail(`Tab doesn’t come to ${name}, but to ${await on(a)}`); };
    await page.evaluate(() => document.querySelector('#page').focus()); await to('Filter your discs'); await keyboard.type('zzzz'); await page.getByRole('heading', { name: 'No disc like that' }).waitFor(); await to('Show all discs'); await keyboard.press('Enter'); await until(async () => await on(a) === 'Filter your discs'); assert.equal(await page.locator('.empty').count(), 0);
    for (const q of ['record 7', 'record 8']) { await keyboard.press('Tab'); await keyboard.press('Control+k'); /* in a field that is the field's */ await until(async () => await on(a) === 'find'); await keyboard.type(q); await a.at(`/search?q=${q.replace(' ', '+')}`); await keyboard.press('ArrowDown'); await until(async () => /record/.test(await on(a))); await keyboard.press('Enter'); await until(async () => (await kept(a))[0]?.[0] === q); await page.evaluate(() => { if (document.querySelector('#store').open) return; history.pushState({}, '', '/collection'); dispatchEvent(new PopStateEvent('popstate')); }); }
    await page.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); }); await a.closed(); await keyboard.press('/'); await page.locator('.recent').waitFor(); await keyboard.press('ArrowDown'); assert.equal(await on(a), 'record 8');
    await keyboard.press('Tab'); assert.equal(await on(a), 'Forget record 8'); await keyboard.press('Enter'); await until(async () => await on(a) === 'Forget record 7'); await keyboard.press('Shift+Tab'); await keyboard.press('Shift+Tab'); assert.equal(await on(a), 'Clear all'); await keyboard.press('Enter'); await page.locator('.recent').waitFor({ state: 'detached' }); assert.equal(await on(a), 'find');
  }),
  it('the name of a found song has the room of the buttons that wait, until they come', async ({ s, on: open }) => {
    const title = 'A song with a name that is a good deal longer than the row it stands in, whatever the window', first = async (page) => { await page.route('**/api/store/search?*', (r) => r.fulfill({ json: { artists: [], discs: [{ id: 'MPREb_okcomp', title: 'OK Computer', artist: 'Radiohead', year: 1997, pick: { id: 'airbag00000', title } }] } })); };
    const ada = await s.member('Ada'), a = await open({ as: ada }), { page } = a, li = page.locator('.songs li').first(); await first(page); await type(a, 'longer'); await li.waitFor(); await page.mouse.move(1, 1);
    const seen = (at = li) => at.evaluate((li) => { const r = (e) => e.getBoundingClientRect(), n = r(li.querySelector('strong')), b = [...li.querySelectorAll('button')].filter((e) => e.checkVisibility()); return { to: Math.round(n.right), high: li.offsetHeight, name: n.top, first: Math.round(r(b[0]).left), play: Math.round(r(li.querySelector('[title=Play]') ?? b.at(-1)).left), all: b.map((e) => r(e).left).join() }; });
    const wide = async () => { await until(async () => { const r = await seen(); return r.to === r.play - 12; }); return seen(); }, narrow = async () => { await until(async () => { const r = await seen(); return r.to <= r.first; }); return seen(); }, still = ({ high, name, all }) => ({ high, name, all });
    const rest = await wide(); assert.ok(rest.to - rest.first > 100);
    // the mouse, and then the keys: nothing but the end of the name moves
    await li.hover(); assert.deepEqual(still(await narrow()), still(rest)); await page.mouse.move(1, 1); assert.deepEqual(await wide(), rest);
    await page.keyboard.press('ArrowDown'); await until(async () => (await on(a)) === title); await page.keyboard.press('Tab'); assert.equal(await on(a), `Love ${title}`); assert.deepEqual(still(await narrow()), still(rest)); await page.locator('#find').focus(); await wide();
    // a menu that is open, and a heart that is on
    await li.locator('.queue').click(); await page.locator('.pop').waitFor(); await page.mouse.move(1, 1); assert.deepEqual(still(await narrow()), still(rest)); await page.keyboard.press('Escape'); await page.locator('#find').focus(); await wide();
    await li.locator('.love').click(); await li.getByRole('button', { name: `Love ${title}`, pressed: true }).waitFor(); await page.mouse.move(1, 1); await page.locator('#find').focus(); await page.waitForTimeout(300); assert.deepEqual(still(await narrow()), still(rest));
    // where a finger may press, nothing lies over the name
    const b = await open({ as: await s.member('Bea') }), row = b.page.locator('.songs li').first(); await phone(b, 900, 700); await first(b.page); await b.page.goto(new URL('/search?q=longer', b.page.url()).href); await row.waitFor(); const r = await seen(row); assert.ok(r.to <= r.first, JSON.stringify(r));
  }),
  it('the cross in the field empties it, with the mouse and with a finger', async (t) => {
    const a = await many(t, 12), { page } = a, field = page.getByLabel('Filter your discs'), cross = async () => { const b = await field.boundingBox(); return [b.x + b.width - 18, b.y + b.height / 2]; };
    await field.fill('zzz'); await page.locator('.grid .tile').first().waitFor({ state: 'detached' }); await page.mouse.click(...await cross()); await page.locator('.grid .tile').first().waitFor(); assert.equal(await field.inputValue(), ''); assert.equal(await on(a), 'Filter your discs');
    await page.keyboard.type('zzz'); await page.locator('.grid .tile').first().waitFor({ state: 'detached' }); const [x, y] = await cross(), cdp = await a.context.newCDPSession(page); for (const type of ['touchStart', 'touchEnd']) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x, y }] : [] });
    await page.locator('.grid .tile').first().waitFor(); assert.equal(await field.inputValue(), '');
    // it is there in high contrast too
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' }); const [cx, cy] = await cross(), look = () => page.screenshot({ clip: { x: cx - 8, y: cy - 8, width: 16, height: 16 } }), none = await look(); await field.fill('zzz'); assert.notDeepEqual(await look(), none);
  }),
]);
