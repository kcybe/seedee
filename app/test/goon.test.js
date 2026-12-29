// Going on where one was: the discs played last, and a disc that was left in the middle.
import assert from 'node:assert/strict';
import { home, suite } from './device.js';
import { back, cable, collection, gone, hear, line, own, press, row, somebody, there, until, wind } from './steps.js';

const OK = 'MPREb_okcomp', DAMN = 'MPREb_damnce', ODD = 'MPREb_oddone', DAMNED = 'DAMN. COLLECTORS EDITION.', ODDLY = 'Who?/What: Where', DAY = 864e5;
const play = (disc, title, days) => ({ at: Date.now() - days * DAY - 60_000, song: 'song0000000', title, artist: 'Somebody', album: title, disc, ms: 60_000, heard: 60_000 });
const reader = async (s, ...ids) => { const ada = await somebody(s); for (const id of ids) await collection(s, ada.person, id); return ada; };
const last = async (a) => { await a.page.locator('.top .chooser > button').click(); await a.page.getByRole('menuitemradio', { name: 'Last played' }).click(); await a.page.waitForFunction(() => __cd.collection.view.order === 'last'); };
const orders = async (a, at = '.top') => { await a.page.locator(`${at} .chooser > button`).click(); const all = await a.page.locator(`${at} [role=menuitemradio]`).allTextContents(); await a.page.keyboard.press('Escape'); return all.slice(2); };
const shows = (a, titles) => until(async () => (await a.shelf()).join() === titles.join()).catch(async () => assert.deepEqual(await a.shelf(), titles)), grid = (a) => a.page.locator('.grid strong').allTextContents();
const front = async (a, title) => { await a.page.evaluate((t) => __cd.focus(__cd.catalog.findIndex((d) => d.title === t)), title); await a.front(title); };
const plays = async (a, title) => { await front(a, title); await a.page.click('#load'); await a.view('playing'); await a.page.waitForFunction(() => !__cd.S.busy && __cd.deck.playing); };
const again = async (a) => { await a.page.reload(); await there(a); };
const seek = async (a, n, to) => { await a.page.evaluate((n) => __cd.playTrack(n), n); await a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n); await a.page.evaluate((to) => { __cd.deck.el.currentTime = to; }, to); await a.page.waitForFunction((to) => __cd.deck.playing && __cd.deck.el.currentTime > to, to); };
const now = (a) => a.page.evaluate(() => ({ n: __cd.S.track, at: __cd.deck.el.currentTime }));
const nav = (a, to) => a.page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, to);
const later = (a, ms) => a.page.waitForTimeout(ms);

suite('going on', (it) => [
  // ---------- the discs played last ----------
  it('the disc played last comes first, and one that never was last, the newest before the others', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD); await ada.send(play(OK, 'OK Computer', 3), play(OK, 'OK Computer', 90), play(DAMN, DAMNED, 40));
    const a = await on({ as: ada.person }), { page } = a; assert.deepEqual(await orders(a), ['Artist', 'Title', 'Year', 'Last added', 'Last played', 'Most played']);
    await last(a); await shows(a, ['OK Computer', DAMNED, ODDLY, 'Kid A']); await a.front('OK Computer');
    // the same on the collection page, and after the app was closed
    await page.click('.top >> text=Collection'); assert.deepEqual(await grid(a), ['OK Computer', DAMNED, ODDLY, 'Kid A']);
    await page.goto(home); await there(a); assert.deepEqual(await a.shelf(), ['OK Computer', DAMNED, ODDLY, 'Kid A']);
  }),
  it('what plays comes to the front once it counts, and not under somebody who looks at the shelf', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.send(play(OK, 'OK Computer', 3), play(DAMN, DAMNED, 1)); const a = await on({ as: ada.person }), { page } = a; await wind(s, a);
    await last(a); await shows(a, [DAMNED, 'OK Computer', 'Kid A']);
    await plays(a, 'Kid A'); await hear(a, 20); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A'], 'a few seconds are no play');
    // with the shelf in sight nothing moves
    await page.click('#back'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.part === 0); await hear(a, 20); await until(() => page.evaluate(() => !!JSON.parse(localStorage['seedee.plays'] ?? '[]').length)); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A']);
    await page.evaluate(() => { window.drawn = []; new MutationObserver(() => { const t = document.querySelector('.grid strong')?.textContent; if (t) drawn.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }); await page.click('.top >> text=Collection'); await page.locator('.grid').waitFor(); assert.deepEqual(await grid(a), ['Kid A', DAMNED, 'OK Computer'], 'who goes there sees it as it is by now'); assert.deepEqual([...new Set(await page.evaluate(() => drawn))], ['Kid A'], 'and never as it was');
    // and nor on that page
    await page.evaluate(() => __cd.press('next')); await later(a, 300); assert.deepEqual(await grid(a), ['Kid A', DAMNED, 'OK Computer']);
    await page.click('#store-home'); await a.view('browse'); assert.deepEqual(await a.shelf(), ['Kid A', DAMNED, 'OK Computer']);
    // while the player is in front it does at once, and the disc in it goes on
    await page.click('#mini'); await a.view('playing'); await page.waitForFunction(() => !__cd.S.busy); await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); await plays(a, 'OK Computer'); await hear(a, 45); await until(async () => (await a.shelf())[0] === 'OK Computer');
    assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A', DAMNED]); assert.deepEqual(await page.evaluate(() => [__cd.deck.playing, __cd.catalog[__cd.S.loaded].title, __cd.cases[__cd.S.loaded].album.title]), [true, 'OK Computer', 'OK Computer']);
    await again(a); await shows(a, ['OK Computer', 'Kid A', DAMNED]);
  }),
  it('it isn’t offered by a server that can’t say, or to somebody whose history isn’t kept', async ({ s, on }) => {
    const ada = await reader(s, OK); await ada.send(play('kid-a', 'Kid A', 2)); const a = await on({ as: ada.person }), { page } = a, five = ['Artist', 'Title', 'Year', 'Last added', 'Most played'];
    await last(a); await shows(a, ['Kid A', 'OK Computer']);
    let old = true; await page.route('**/api/home', async (r) => { const got = await r.fetch({ url: `${s.url}/api/home` }), all = await got.json(); if (old) delete all.own.last; await r.fulfill({ response: got, json: all }); });
    await again(a); assert.deepEqual(await orders(a), five); assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A'], 'by artist meanwhile, and there by year'); assert.equal(await page.evaluate(() => localStorage['seedee.order']), 'last', 'and what they chose is still known');
    old = false; await again(a); await shows(a, ['Kid A', 'OK Computer']);
    // switched off, and on again
    await own(a, 'Settings'); await page.getByRole('switch', { name: 'Remember what I play' }).click(); await until(async () => (await ada.me('/api/home')).data.user.preferences.history === false);
    await page.goto(home); await there(a); assert.deepEqual(await orders(a), five); assert.deepEqual(await a.shelf(), ['OK Computer', 'Kid A']);
  }),
  it('once a server that was updated meanwhile can say, the shelf goes by it at once', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.send(play(OK, 'OK Computer', 3)); const a = await on({ as: ada.person }), { page } = a; let old = true;
    await page.route('**/api/home', async (r) => { const got = await r.fetch({ url: `${s.url}/api/home` }), all = await got.json(); if (old) delete all.own.last; await r.fulfill({ response: got, json: all }); });
    await page.evaluate(() => localStorage.setItem('seedee.order', 'last')); await again(a); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A']);
    old = false; await page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); setLink(false); setLink(true); }); await shows(a, ['OK Computer', DAMNED, 'Kid A']);
  }),
  it('without the server it is as it was heard on this device, and a history that was cleared is gone from there too', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.send(play(DAMN, DAMNED, 9), play(OK, 'OK Computer', 40)); const a = await on({ as: ada.person }), { page } = a;
    const here = () => page.evaluate(async () => { const { homeKept } = await import('/src/lib/kept.ts'), { place, passes } = JSON.parse(localStorage['seedee.server']), { last, played } = JSON.parse(await homeKept(place, passes[place].key)).own; return { last, played }; });
    await nav(a, `/album/${OK}`); await press(a, 'Keep on this device'); await line(a, 'On this device'); await page.goto(home); await there(a); await last(a); await shows(a, [DAMNED, 'OK Computer', 'Kid A']); await wind(s, a);
    await plays(a, 'OK Computer'); await hear(a, 45); await shows(a, ['OK Computer', DAMNED, 'Kid A']); await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await until(async () => (await ada.me('/api/home')).data.own.last[OK] > Date.now() - DAY); assert.ok((await here()).last[OK] > Date.now() - DAY, 'what is kept here says so too');
    const c = await cable(a); c.cut = true; await page.reload({ waitUntil: 'commit' }).catch(() => {}); await there(a); assert.deepEqual(await a.shelf(), ['OK Computer', DAMNED, 'Kid A']); c.cut = false; await back(a);
    await own(a, 'Settings'); await row(a, 'Clear history'); await page.getByRole('button', { name: 'Clear it' }).click(); await page.locator('.note', { hasText: 'Your history is cleared' }).first().waitFor(); await until(async () => !Object.keys((await here()).last).length); assert.deepEqual(await here(), { last: {}, played: {} });
    c.cut = true; await page.reload({ waitUntil: 'commit' }).catch(() => {}); await there(a); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A'], 'as they were added');
  }),
  it('the disc of loved songs was heard too, and what was heard while one looked is in its place once one has looked elsewhere', async ({ s, on }) => {
    const ada = await reader(s, OK), { data: { disc } } = await ada.me('/api/loved', { method: 'POST', body: { disc: OK, song: 'paranoid000' } }); await ada.send(play(OK, 'OK Computer', 3)); const a = await on({ as: ada.person }), { page } = a; await wind(s, a); await last(a); await shows(a, ['OK Computer', disc.title, 'Kid A']);
    await plays(a, disc.title); await page.click('#back'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.part === 0); await hear(a, 45); await until(async () => (await ada.me('/api/home')).data.own.last[disc.id] > Date.now() - DAY || page.evaluate(() => { dispatchEvent(new Event('pagehide')); })); assert.deepEqual(await a.shelf(), ['OK Computer', disc.title, 'Kid A']);
    await nav(a, '/store'); await until(async () => (await a.shelf())[2] === 'Kid A' && (await page.evaluate((id) => __cd.collection.last[id], disc.id)) > 0); assert.equal((await a.shelf()).indexOf(disc.title) < 2, true);
    const { last: now } = (await ada.me('/api/home')).data.own; assert.equal(now[disc.id], now[OK], 'and so was the record its song is from'); await again(a); await shows(a, [disc.title, 'OK Computer', 'Kid A']);
  }),
  it('in one’s room it is put in order as one comes to the shelf, by the arrow keys too', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.send(play(OK, 'OK Computer', 3), play(DAMN, DAMNED, 1)); await ada.me('/api/profile', { method: 'PATCH', body: { seen: true } }); await ada.me('/api/account/preferences', { method: 'PATCH', body: { startInRoom: true } });
    await ada.me('/api/profile/room', { method: 'PUT', body: { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [], wall: [], ledge: [] } });
    const a = await on({ as: ada.person }), { page } = a, near = page.locator('.home[data-near]'), button = (name) => page.getByRole('button', { name, exact: true }); await page.waitForFunction(() => document.body.dataset.home === 'there', null, { timeout: 40_000 }); await wind(s, a);
    await page.evaluate(() => __cd.collection.see({ order: 'last' })); await shows(a, [DAMNED, 'OK Computer', 'Kid A']); await front(a, 'Kid A'); await page.click('#load'); await a.view('playing'); await page.waitForFunction(() => !__cd.S.busy && __cd.deck.playing);
    await button('Discs').click(); await near.waitFor(); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy); await hear(a, 45); await until(() => page.evaluate(() => __cd.collection.lately['kid-a'] > 0)); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A'], 'not while one looks');
    await page.evaluate(() => __cd.press('eject')); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); await button('Back to the room').click(); await page.locator('.home:not([data-near])').waitFor(); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A']);
    await page.keyboard.press('ArrowLeft'); await near.waitFor(); await shows(a, ['Kid A', DAMNED, 'OK Computer']);
  }),
  it('the sign above the slider says when that was', async ({ s, on }) => {
    const a = await on(), when = (...d) => new Date(...d).getTime(), today = [2026, 11, 29, 15], one = (at, first = 1) => a.page.evaluate(async ([at, today, first]) => (await import('/src/lib/spans.ts')).ago(at, new Date(...today), first), [at, today, first]); // a Tuesday
    const said = [[[2026, 11, 29, 0, 1], 'Today'], [[2026, 11, 28, 23, 59], 'Yesterday'], [[2026, 11, 27], 'Last week'], [[2026, 11, 21], 'Last week'], [[2026, 11, 20], 'December'], [[2026, 8, 1], 'September'], [[2026, 0, 1], 'January'], [[2025, 11, 31, 23], 'December 2025'], [[2019, 4, 5], 'May 2019']];
    for (const [d, text] of said) assert.equal(await one(when(...d)), text, String(d));
    assert.deepEqual([await one(when(2026, 11, 27), 7), await one(when(2026, 11, 26), 7)], ['This week', 'Last week'], 'where the week begins on Sunday');
    assert.deepEqual(await a.page.evaluate(async () => { const { signOf } = await import('/src/lib/letters.ts'), d = { id: 'x' }; return [signOf(d, 'last', { x: Date.now() }), signOf(d, 'last', {}), signOf(d, 'last')]; }), ['Today', 'Never', 'Never']);
    // in full on a small phone, however long it is
    await a.page.setViewportSize({ width: 320, height: 640 }); const box = await a.page.evaluate(() => { const e = document.querySelector('.sign'); e.dataset.words = 'true'; e.dataset.on = ''; e.textContent = 'September 2025'; const { left, right } = e.getBoundingClientRect(); return [left >= 8, right <= innerWidth - 8, e.scrollWidth <= e.clientWidth]; }); assert.deepEqual(box, [true, true, true]);
  }),

  // ---------- a disc left in the middle ----------
  it('a disc that was left in the middle says Go on, and where, on the shelf and on its page', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await reader(s, OK), a = await on({ as: ada.person }), { page } = a, load = page.locator('#load'), says = () => load.evaluate((b) => [b.textContent, b.title, b.getAttribute('aria-label')]);
    await front(a, 'Kid A'); assert.deepEqual(await says(), ['Play disc', '', null]); assert.equal(await page.locator('#anew').count(), 0);
    await plays(a, 'Kid A'); await seek(a, 3, 92); const { title } = await page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks[3]);
    await again(a); await front(a, 'Kid A'); const [text, tip, label] = await says(); assert.equal(text, 'Go on'); assert.match(tip, /^Song 4, 1:3\d$/); assert.equal(label, `Go on with song 4, ${title}, at ${tip.slice(-4)}`);
    assert.equal(await page.evaluate(() => __cd.deck.el.src), '', 'nothing starts by itself');
    await front(a, 'OK Computer'); assert.deepEqual(await says(), ['Play disc', '', null]); await front(a, 'Kid A');
    // Enter does what it did
    await page.locator('#browse').focus(); await page.keyboard.press('Enter'); await a.view('playing'); await a.playing(); let at = await now(a); assert.ok(at.n === 3 && at.at >= 90, JSON.stringify(at));
    // in the player it isn't left anywhere, and ejecting forgets it, as ever
    await page.click('#back'); await a.view('browse'); assert.equal((await says())[0], 'Back to player'); assert.equal(await page.locator('#anew').count(), 0);
    await page.goto(`${home}/album/kid-a`); await there(a); const main = page.locator('.album').getByRole('button', { name: /^Go on with song 4/ }); await main.waitFor(); assert.match(await main.getAttribute('title'), /^Song 4, 1:\d\d$/);
    await main.click(); await a.view('playing'); await a.playing(); at = await now(a); assert.ok(at.n === 3 && at.at >= 90, JSON.stringify(at));
    await page.click('#eject'); await a.view('browse'); await until(async () => (await says())[0] === 'Play disc');
  }),
  it('the small button beside it plays from the start', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await reader(s, OK), a = await on({ as: ada.person }), { page } = a; await plays(a, 'Kid A'); await seek(a, 2, 60); await again(a); await front(a, 'Kid A');
    const anew = page.getByRole('button', { name: 'Play from the start' }); await anew.focus(); await page.keyboard.press('Enter'); await a.view('playing'); await a.playing(); let at = await now(a); assert.ok(at.n === 0 && at.at < 30, JSON.stringify(at));
    await seek(a, 2, 60); await page.goto(`${home}/album/kid-a`); await there(a); await page.locator('.album').getByRole('button', { name: 'Play from the start' }).click(); await a.view('playing'); await a.playing(); at = await now(a); assert.ok(at.n === 0 && at.at < 30, JSON.stringify(at));
    // both have their place in every window
    await seek(a, 2, 60); for (const [width, height] of [[320, 640], [390, 844], [667, 375], [900, 600], [1240, 800]]) {
      await page.setViewportSize({ width, height }); await page.goto(home); await there(a); await front(a, 'Kid A'); await anew.waitFor(); await later(a, 300);
      const boxes = await page.locator('.pick button:visible').evaluateAll((all) => all.map((b) => { const { left, right, top, bottom, width } = b.getBoundingClientRect(); return { id: b.id, left, right, top, bottom, width }; })); assert.ok(boxes.some((b) => b.id === 'load') && boxes.some((b) => b.id === 'anew'), `${width}: ${JSON.stringify(boxes)}`);
      boxes.forEach((b, i) => { assert.ok(b.left >= 0 && b.right <= width && b.bottom <= height && (!i || b.left >= boxes[i - 1].right - 4.5), `${width}x${height}: ${JSON.stringify(boxes)}`); });
    }
  }),
  it('on the shelf in one’s room it is the same', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await reader(s); await ada.me('/api/profile', { method: 'PATCH', body: { seen: true } }); const a = await on({ as: ada.person }), { page } = a, front = page.locator('.front'); await plays(a, 'Kid A'); await seek(a, 2, 60);
    const look = async () => { await page.goto(`${home}/people/ada/room`); await page.waitForFunction(() => document.body.dataset.lounge === 'room', null, { timeout: 40_000 }); await page.getByRole('button', { name: 'Look through your discs' }).click(); await front.getByRole('button', { name: /^Go on with song 3, .+, at 1:0\d$/ }).waitFor(); };
    await look(); await front.getByRole('button', { name: /^Go on/ }).click(); await a.playing(); let at = await now(a); assert.ok(at.n === 2 && at.at >= 58, JSON.stringify(at));
    await look(); await front.getByRole('button', { name: 'Play from the start' }).click(); await a.playing(); at = await now(a); assert.ok(at.n === 0 && at.at < 30, JSON.stringify(at)); await front.getByRole('button', { name: 'Pause' }).waitFor();
  }),
  it('a guest, and a disc that can’t be played here, have nowhere to go on', async ({ s, on }) => {
    s.yt.lasting(320); const g = await on(); await g.page.click('#load'); await g.view('playing'); await g.playing(); await seek(g, 1, 40); await again(g); assert.equal(await g.page.textContent('#load'), 'Play disc');
    const ada = await reader(s), a = await on({ as: ada.person }); await plays(a, 'Kid A'); await seek(a, 1, 40); await again(a); await a.page.locator('#anew').waitFor();
    const c = await cable(a); await gone(a, c); await a.page.locator('#load[data-away]').waitFor(); assert.equal(await a.page.locator('#anew').count(), 0); c.cut = false; await back(a); await a.page.locator('#anew').waitFor();
  }),
], 170_000);
