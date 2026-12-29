// Going on where one was: the discs played last, a disc that was left in the middle, and one that was taken off by mistake.
import assert from 'node:assert/strict';
import { home, suite } from './device.js';
import { back, cable, change, collection, gone, hear, line, own, press, somebody, stored, there, until, wind } from './steps.js';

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
const note = (a) => a.page.locator('.note[data-on]'), undo = (a) => note(a).getByRole('button', { name: 'Undo' }), said = (a, text) => note(a).filter({ hasText: text }).first().waitFor();
const songs = async (a) => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/'));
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
    await page.click('#back'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy); await hear(a, 20); await until(() => page.evaluate(() => !!JSON.parse(localStorage['seedee.plays'] ?? '[]').length)); assert.deepEqual(await a.shelf(), [DAMNED, 'OK Computer', 'Kid A']);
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

  // ---------- a disc taken off by mistake ----------
  it('a disc that was removed comes back as it was, by the message or by Ctrl and Z', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await ada.me(`/api/shelf/${OK}`, { method: 'PATCH', body: { favourite: true } }); const had = async () => (({ added, favourites }) => ({ added: added.map((d) => [d.id, d.at]), favourites }))((await ada.me('/api/home')).data.own), was = await had();
    const a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await page.evaluate(() => __cd.collection.see({ order: 'added' })); const all = await a.shelf();
    for (const how of ['button', 'Control+z', 'Meta+z']) {
      await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); await until(async () => (await had()).added.length === 1); assert.ok(!(await a.shelf()).includes('OK Computer'), 'it is off at once');
      if (how === 'button') await undo(a).click(); else await page.keyboard.press(how);
      await said(a, 'OK Computer is back on your shelf'); assert.deepEqual(await had(), was, how); assert.deepEqual(await a.shelf(), all); assert.equal(await page.locator('.album .heart').first().getAttribute('aria-pressed'), 'true');
      await page.locator('.album').getByRole('button', { name: 'Remove from collection' }).waitFor(); await until(() => page.evaluate(() => document.activeElement !== document.body));
    }
    await page.keyboard.press('Control+z'); await later(a, 300); assert.deepEqual(await had(), was, 'there is nothing more to undo');
    // the starter disc too, which the server knows by another name
    const kid = (await ada.me('/api/home')).data.own.starters; await page.goto(`${home}/album/kid-a`); await there(a); await press(a, 'Remove from collection'); await said(a, 'Removed Kid A'); await undo(a).click(); await said(a, 'Kid A is back on your shelf'); assert.deepEqual((await ada.me('/api/home')).data.own.starters, kid); assert.deepEqual((await a.shelf()).toSorted(), all.toSorted());
  }),
  it('Ctrl and Z belongs to a text while somebody writes, and to nobody once the message is gone', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a, there = async () => (await ada.me('/api/home')).data.own.added.length;
    await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); await page.locator('#store').getByRole('searchbox').or(page.locator('#store input[type=search], #store .find input')).first().focus(); await page.keyboard.press('Control+z'); await later(a, 300); assert.equal(await there(), 0);
    await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Control+Shift+z'); await later(a, 300); assert.equal(await there(), 0);
    await note(a).waitFor({ state: 'detached', timeout: 14_000 }); await page.keyboard.press('Control+z'); await later(a, 300); assert.equal(await there(), 0);
  }),
  it('what was done last is undone first: the disc, and then the line', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }), { page } = a, inLine = () => page.evaluate(async () => (await import('/src/lib/line.ts')).inLine().length);
    await plays(a, 'Kid A'); await page.evaluate(async () => { const { join, waiting } = await import('/src/lib/line.ts'), d = __cd.collection.discs.find((x) => x.title === 'OK Computer'); join(waiting(d, d.tracks[0])); });
    await page.getByRole('tab', { name: /^Next/ }).or(page.locator('.panes').getByRole('button', { name: /^Next/ })).first().click(); await page.getByRole('button', { name: 'Take Airbag out of the line' }).click(); assert.equal(await inLine(), 0);
    await page.evaluate(() => { history.pushState({}, '', '/album/MPREb_damnce'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }); await press(a, 'Remove from collection'); await said(a, 'Removed DAMN'); assert.equal(await a.page.evaluate(() => __cd.collection.discs.length), 2);
    await page.keyboard.press('Control+z'); await said(a, 'is back on your shelf'); assert.deepEqual([await a.page.evaluate(() => __cd.collection.discs.length), await inLine()], [3, 0], 'the disc');
    await page.goBack(); await a.view('playing'); await page.keyboard.press('Control+z'); await until(async () => (await inLine()) === 1); assert.equal(await page.evaluate(() => __cd.collection.discs.length), 3);
  }),
  it('what is kept on the device stays for as long as it can come back, and goes then', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await press(a, 'Keep on this device'); await line(a, 'On this device'); const kept = (await songs(a)).toSorted(); assert.equal(kept.length, 2);
    const c = await cable(a); await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); await later(a, 1500); assert.deepEqual((await songs(a)).toSorted(), kept);
    await undo(a).click(); await line(a, 'On this device'); assert.deepEqual((await songs(a)).toSorted(), kept); assert.deepEqual(c.asked.filter((p) => p.startsWith('/api/stream/')), [], 'nothing was fetched again');
    // the message goes, and it goes with it
    await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); await later(a, 1000); assert.equal((await songs(a)).length, 2); await until(async () => !(await songs(a)).length, 20_000);
  }),
  it('the app that is closed in the middle loses nothing but the way back', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await press(a, 'Keep on this device'); await line(a, 'On this device'); const [{ at }] = (await ada.me('/api/home')).data.own.added;
    await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); await page.goto(home); await there(a); assert.deepEqual(await a.shelf(), ['Kid A'], 'it was off from the first moment'); await until(async () => !(await songs(a)).length, 20_000);
    // closed right after Undo was pressed: the server has the word, whatever the app hears of it
    await collection(s, ada.person, OK); await page.goto(`${home}/album/${OK}`); await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); let sent; const asked = new Promise((ok) => { sent = ok; });
    await page.route('**/api/shelf/*/back', async (r) => { await r.fetch({ url: `${s.url}${new URL(r.request().url()).pathname}` }); sent(); await r.abort(); }); await undo(a).click(); await asked; await page.goto(home); await there(a); assert.ok((await a.shelf()).includes('OK Computer')); assert.ok(at);
  }),
  it('without an answer it can be tried again, and the disc is there once', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a, was = (await ada.me('/api/home')).data.own.added.map((d) => [d.id, d.at]); await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer');
    const c = await cable(a); c.cut = true; await undo(a).click(); await note(a).filter({ hasNotText: 'Removed' }).first().waitFor(); assert.equal((await ada.me('/api/home')).data.own.added.length, 0); await undo(a).waitFor(); c.cut = false; await back(a); await undo(a).click(); await said(a, 'OK Computer is back on your shelf');
    assert.deepEqual((await ada.me('/api/home')).data.own.added.map((d) => [d.id, d.at]), was); assert.equal((await a.shelf()).filter((t) => t === 'OK Computer').length, 1);
    // another device was quicker
    await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); const b = await on({ as: ada.person, at: `/album/${OK}` }); await press(b, 'Add to collection'); await said(b, 'OK Computer is on your shelf'); await undo(a).click(); await said(a, 'is back on your shelf'); assert.equal((await ada.me('/api/home')).data.own.added.length, 1); assert.equal((await a.shelf()).filter((t) => t === 'OK Computer').length, 1);
  }),
  it('the shelf that was asked for before it came back doesn’t take it off again', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer');
    let go, asked; const held = new Promise((ok) => { go = ok; }), old = new Promise((ok) => { asked = ok; }); let n = 0;
    await page.route('**/api/home', async (r) => { if (n++) return r.fallback(); const got = await r.fetch({ url: `${s.url}/api/home` }); asked(); await held; await r.fulfill({ response: got }); });
    await page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); setLink(false); setLink(true); }); await old; await undo(a).click(); await said(a, 'is back on your shelf'); go(); await until(() => n > 1); await later(a, 500);
    assert.deepEqual((await a.shelf()).toSorted(), ['Kid A', 'OK Computer']);
  }),
  it('it never comes back to somebody else', async ({ s, on }) => {
    const ada = await reader(s, OK), bob = await somebody(s, 'Bob'), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer');
    await page.evaluate(() => { window.held = document.querySelector('.note[data-on] button'); }); await change(a, bob, async () => { assert.equal(await undo(a).count(), 0, 'the way back goes with who took it off'); await page.keyboard.press('Control+z'); });
    await page.evaluate(() => { held.click(); }); await page.keyboard.press('Control+z'); await later(a, 500); for (const who of [ada, bob]) assert.equal((await who.me('/api/home')).data.own.added.length, 0); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('an older server takes it off as ever, with no way back, and a disc somebody burned asks first', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person, at: `/album/${OK}` }), { page } = a; await page.route('**/api/shelf/*', async (r) => { if (r.request().method() !== 'DELETE') return r.fallback(); await ada.me(new URL(r.request().url()).pathname, { method: 'DELETE' }); await r.fulfill({ json: { ok: true } }); });
    await press(a, 'Remove from collection'); await said(a, 'Removed OK Computer'); assert.equal(await undo(a).count(), 0); await page.keyboard.press('Control+z'); await later(a, 300); assert.equal((await ada.me('/api/home')).data.own.added.length, 0);
  }),
  it('the disc that plays stops as it is taken off, and comes back with its place', async ({ s, on }) => {
    s.yt.lasting(320); const ada = await reader(s, OK), a = await on({ as: ada.person }), { page } = a; await plays(a, 'Kid A'); await seek(a, 1, 50); await later(a, 5500); // a place is kept every few seconds
    await page.evaluate(() => { history.pushState({}, '', '/album/kid-a'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }); await press(a, 'Remove from collection'); await said(a, 'Removed Kid A'); await until(() => page.evaluate(() => !__cd.deck.playing));
    await undo(a).click(); await said(a, 'is back on your shelf'); assert.deepEqual((await a.shelf()).toSorted(), ['Kid A', 'OK Computer']);
    const main = page.locator('.album').getByRole('button', { name: /^Go on with song 2/ }); await main.waitFor(); await main.click(); await a.view('playing'); await a.playing(); const at = await now(a); assert.ok(at.n === 1 && at.at >= 48, JSON.stringify(at));
  }),
], 170_000);
