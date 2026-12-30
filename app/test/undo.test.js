// A disc that was taken off the shelf by mistake, and how it comes back.
import assert from 'node:assert/strict';
import { home, suite } from './device.js';
import { back, cable, change, collection, line, press, somebody, stored, there, until } from './steps.js';

const OK = 'MPREb_okcomp', DAMN = 'MPREb_damnce', ODD = 'MPREb_oddone', DAMNED = 'DAMN. COLLECTORS EDITION.', ODDLY = 'Who?/What: Where';
const reader = async (s, ...ids) => { const ada = await somebody(s); for (const id of ids) await collection(s, ada.person, id); return ada; };
const front = async (a, title) => { await a.page.evaluate((t) => __cd.focus(__cd.catalog.findIndex((d) => d.title === t)), title); await a.front(title); };
const plays = async (a, title) => { await front(a, title); await a.page.click('#load'); await a.view('playing'); await a.page.waitForFunction(() => !__cd.S.busy && __cd.deck.playing); };
const seek = async (a, n, to) => { await a.page.evaluate((n) => __cd.playTrack(n), n); await a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n); await a.page.evaluate((to) => { __cd.deck.el.currentTime = to; }, to); await a.page.waitForFunction((to) => __cd.deck.playing && __cd.deck.el.currentTime > to, to); };
const now = (a) => a.page.evaluate(() => ({ n: __cd.S.track, at: __cd.deck.el.currentTime }));
const note = (a) => a.page.locator('.note[data-on]'), undo = (a) => note(a).getByRole('button', { name: 'Undo' }), said = (a, text) => note(a).filter({ hasText: text }).first().waitFor();
const songs = async (a) => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/')), keep = async (a, id) => { await nav(a, `/album/${id}`); await press(a, 'Keep on this device'); await line(a, 'On this device'); };
const nav = (a, to) => a.page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, to);
const off = async (a, id, text) => { await nav(a, `/album/${id}`); await press(a, 'Remove from collection'); await said(a, text); };
const later = (a, ms) => a.page.waitForTimeout(ms), hold = () => { let go; const held = new Promise((ok) => { go = ok; }); return { go, held }; };
const shelfOf = async (who) => (({ added, favourites }) => ({ added: added.map((d) => [d.id, d.at]), favourites: favourites.toSorted() }))((await who.me('/api/home')).data.own);
const love = (who, id) => who.me(`/api/shelf/${id}`, { method: 'PATCH', body: { favourite: true } });

suite('a disc taken off by mistake', (it) => [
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
  it('another window leaves what is kept on the device alone for as long as the disc can come back', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }); await keep(a, OK); const kept = (await songs(a)).toSorted(); assert.equal(kept.length, 2);
    const b = await on({ as: ada.person, context: a.context }), again = async () => { await b.page.goto(home); await there(b); assert.ok(!(await b.shelf()).includes('OK Computer'), 'which knows that it is off'); }, asked = []; a.page.on('request', (r) => { if (r.url().includes('/api/stream/')) asked.push(r.url()); });
    await off(a, OK, 'Removed OK Computer'); await again(); await later(b, 2500); assert.deepEqual((await songs(a)).toSorted(), kept);
    await undo(a).click(); await said(a, 'OK Computer is back on your shelf'); await nav(a, `/album/${OK}`); await line(a, 'On this device'); await later(a, 500); assert.deepEqual([(await songs(a)).toSorted(), asked], [kept, []]);
    // the window it was taken off in is closed, and then the other one clears up
    await off(a, OK, 'Removed OK Computer'); await again(); await a.page.close(); await later(b, 1500); assert.deepEqual((await songs(b)).toSorted(), kept); await until(async () => !(await songs(b)).length, 20_000);
  }),
  it('two windows that both took a disc off each keep it for as long as they can put it back', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person }); await keep(a, OK); const kept = (await songs(a)).toSorted(), b = await on({ as: ada.person, context: a.context, at: `/album/${OK}` });
    await off(a, OK, 'Removed OK Computer'); await later(a, 6000); await press(b, 'Remove from collection'); await said(b, 'Removed OK Computer'); await note(a).waitFor({ state: 'detached', timeout: 14_000 }); await later(a, 1500); assert.deepEqual((await songs(a)).toSorted(), kept, 'the other one still can');
    await undo(b).click(); await said(b, 'OK Computer is back on your shelf'); await line(b, 'On this device'); await later(b, 500); assert.deepEqual((await songs(b)).toSorted(), kept); assert.equal(await b.page.evaluate(() => localStorage.getItem('seedee.leaving')), null);
  }),
  it('an answer from before a disc came back takes nothing of it from the device', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }); await keep(a, OK); const kept = (await songs(a)).toSorted(); await keep(a, DAMN); const b = await on({ as: ada.person, context: a.context });
    await off(a, OK, 'Removed OK Computer'); await b.page.goto(home); await there(b); const late = hold(); let asked = 0;
    // the other window asks about another disc, and hears of the shelf as it was while this one was off
    await b.page.route('**/api/home', async (r) => { const was = await r.fetch({ url: `${s.url}/api/home` }); asked++; await late.held; await r.fulfill({ response: was }); }); await ada.me(`/api/shelf/${DAMN}`, { method: 'DELETE' });
    await b.page.evaluate((id) => { const c = __cd.collection, d = c.discs.find((x) => x.id === id); c.discs.splice(c.discs.indexOf(d), 1); c.dispatchEvent(new CustomEvent('change', { detail: { added: [], removed: [d] } })); }, DAMN); await until(() => asked > 0);
    await undo(a).click(); await said(a, 'OK Computer is back on your shelf'); late.go(); await until(async () => (await songs(a)).length === kept.length, 20_000); await later(b, 1000); assert.deepEqual((await songs(a)).toSorted(), kept);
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
  it('several that were removed one after the other come back together, each as it was', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD); await love(ada, OK); await love(ada, ODD); const was = await shelfOf(ada), a = await on({ as: ada.person }), all = await a.shelf(); await keep(a, OK); await keep(a, DAMN); const kept = (await songs(a)).toSorted();
    for (const how of ['button', 'Control+z']) {
      await off(a, OK, 'Removed OK Computer'); await later(a, 7000); await off(a, DAMN, 'Removed 2 discs'); await later(a, 6500); assert.equal(await undo(a).count(), 1, 'the time begins anew'); await off(a, ODD, 'Removed 3 discs');
      assert.deepEqual(await shelfOf(ada), { added: [], favourites: [] }); assert.deepEqual((await songs(a)).toSorted(), kept, 'what is here of them stays');
      if (how === 'button') await undo(a).click(); else await a.page.keyboard.press(how); await said(a, '3 discs are back on your shelf'); assert.deepEqual(await shelfOf(ada), was); assert.deepEqual(await a.shelf(), all); assert.deepEqual((await songs(a)).toSorted(), kept);
    }
    // and once the message is gone, all of them are
    await off(a, OK, 'Removed OK Computer'); await off(a, DAMN, 'Removed 2 discs'); await until(async () => !(await songs(a)).length, 20_000); assert.deepEqual((await shelfOf(ada)).added.map(([id]) => id), [ODD]);
  }),
  it('if one of them can’t be put back the others are, and it says which one not', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD), a = await on({ as: ada.person }); await a.page.route(`**/api/shelf/${DAMN}/back`, (r) => r.fulfill({ status: 404, json: { error: 'That disc can’t be put back any more' } }));
    await off(a, OK, 'Removed OK Computer'); await off(a, DAMN, 'Removed 2 discs'); await off(a, ODD, 'Removed 3 discs'); await undo(a).click(); await said(a, `${DAMNED} couldn’t be put back`); assert.equal(await undo(a).count(), 0);
    assert.deepEqual((await shelfOf(ada)).added.map(([id]) => id).toSorted(), [ODD, OK].toSorted()); assert.deepEqual((await a.shelf()).toSorted(), ['Kid A', 'OK Computer', ODDLY]);
    await off(a, OK, 'Removed OK Computer'); await a.page.route(`**/api/shelf/${OK}/back`, (r) => r.fulfill({ status: 404, json: { error: 'That disc can’t be put back any more' } })); await undo(a).click(); await said(a, 'That disc can’t be put back any more');
  }),
  it('one that is being added again is there anew, and only the others can still be put back', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN); await love(ada, OK); const was = (await shelfOf(ada)).added, a = await on({ as: ada.person }), { page } = a; await keep(a, OK);
    const { go, held } = hold(); await page.route((u) => u.pathname === '/api/shelf', async (r) => { await held; await r.fallback(); }, { times: 1 });
    await off(a, DAMN, 'Removed DAMN'); await off(a, OK, 'Removed 2 discs'); await press(a, 'Add to collection'); await said(a, 'Removed DAMN'); await undo(a).click(); await said(a, `${DAMNED} is back`); go(); await said(a, 'OK Computer is on your shelf');
    const { added, favourites } = await shelfOf(ada); assert.deepEqual(favourites, []); assert.deepEqual(added[0], was[1]); assert.ok(added[1][0] === OK && added[1][1] > was[0][1]); assert.equal((await songs(a)).length, 2, 'what is here of it is for the disc that is there now');
    // the only one: the message goes as soon as it is pressed
    const next = hold(); await page.route((u) => u.pathname === '/api/shelf', async (r) => { await next.held; await r.fallback(); }, { times: 1 }); await off(a, DAMN, 'Removed DAMN'); await press(a, 'Add to collection'); await undo(a).waitFor({ state: 'detached' }); await page.keyboard.press('Control+z'); await later(a, 300); next.go(); await said(a, `${DAMNED} is on your shelf`);
  }),
  it('if only the answer got lost it is back, and nothing of it goes from the device before that is known', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person }), { page } = a; await keep(a, OK); const kept = (await songs(a)).toSorted(), lose = async (r) => { await r.fetch({ url: s.url + new URL(r.request().url()).pathname }); await r.abort(); };
    await off(a, OK, 'Removed OK Computer'); await page.route('**/api/shelf/*/back', lose, { times: 1 }); await undo(a).click(); await said(a, 'OK Computer is back on your shelf'); assert.deepEqual((await a.shelf()).toSorted(), ['Kid A', 'OK Computer']);
    // the shelf can't be asked for either, and nobody presses again
    await off(a, OK, 'Removed OK Computer'); let deaf = true; await page.route('**/api/home', (r) => (deaf ? r.abort() : r.fallback())); await page.route('**/api/shelf/*/back', lose, { times: 1 }); await undo(a).click(); await said(a, 'The server didn’t answer'); await undo(a).waitFor();
    await note(a).waitFor({ state: 'detached', timeout: 20_000 }); await later(a, 2500); assert.equal((await shelfOf(ada)).added.length, 1); assert.deepEqual((await songs(a)).toSorted(), kept);
    deaf = false; await back(a); await page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); setLink(false); setLink(true); }); await until(async () => (await a.shelf()).includes('OK Computer')); await later(a, 1000); assert.deepEqual((await songs(a)).toSorted(), kept);
  }),
  it('an answer that comes late doesn’t take away the way back of another disc', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD), a = await on({ as: ada.person }), { page } = a, first = hold(); await page.route('**/api/shelf/*/back', async (r) => { await first.held; await r.fallback(); }, { times: 1 });
    await off(a, OK, 'Removed OK Computer'); await undo(a).click(); await off(a, DAMN, 'Removed DAMN'); first.go(); await until(async () => (await a.shelf()).includes('OK Computer')); await later(a, 300); await said(a, 'Removed DAMN'); await undo(a).click(); await said(a, `${DAMNED} is back`);
    // what went wrong waits until that message is gone
    const next = hold(); await page.route('**/api/shelf/*/back', async (r) => { await next.held; await r.fulfill({ status: 404, json: { error: 'That disc can’t be put back any more' } }); }, { times: 1 });
    await off(a, OK, 'Removed OK Computer'); await undo(a).click(); await off(a, ODD, 'Removed Who'); next.go(); await later(a, 500); await said(a, 'Removed Who'); await page.keyboard.press('Control+z'); await said(a, 'That disc can’t be put back any more'); await until(async () => (await a.shelf()).includes(ODDLY));
  }),
  it('another message only goes over it, and all of them can be put back until their time is over', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN, ODD); await love(ada, OK); const was = await shelfOf(ada), a = await on({ as: ada.person }), { page } = a; await keep(a, OK); const kept = (await songs(a)).toSorted();
    const refused = () => page.route(`**/api/shelf/${ODD}`, (r) => r.fulfill({ status: 500, json: { error: 'Something went wrong' } }), { times: 1 }), two = async () => { await off(a, DAMN, 'Removed DAMN'); await off(a, OK, 'Removed 2 discs'); };
    // the third is refused, and then the message is there again
    await two(); await refused(); await off(a, ODD, 'Something went wrong'); await later(a, 1000); assert.deepEqual((await songs(a)).toSorted(), kept); await said(a, 'Removed 2 discs'); await undo(a).click(); await said(a, '2 discs are back on your shelf'); assert.deepEqual(await shelfOf(ada), was); assert.deepEqual((await songs(a)).toSorted(), kept);
    // the keys work while the other one is there
    await two(); await refused(); await off(a, ODD, 'Something went wrong'); assert.equal(await undo(a).count(), 0); await page.keyboard.press('Control+z'); await said(a, '2 discs are back on your shelf'); assert.deepEqual(await shelfOf(ada), was); assert.deepEqual((await songs(a)).toSorted(), kept);
    // one is added again, and the other one can still come back
    await two(); await nav(a, `/album/${DAMN}`); await press(a, 'Add to collection'); await said(a, `${DAMNED} is on your shelf`); await said(a, 'Removed OK Computer'); await undo(a).click(); await said(a, 'OK Computer is back on your shelf'); assert.deepEqual((await shelfOf(ada)).favourites, was.favourites); assert.deepEqual((await songs(a)).toSorted(), kept);
    // a message with an Undo of its own is undone first
    await two(); await page.evaluate(async () => { const { say } = await import('/src/lib/use.ts'); window.did = 0; say('Something else', { name: 'Undo', job() { did++; } }); }); await page.keyboard.press('Control+z'); await said(a, 'Removed 2 discs'); assert.deepEqual([await page.evaluate(() => did), (await shelfOf(ada)).added.length], [1, 1]); await page.keyboard.press('Control+z'); await said(a, '2 discs are back on your shelf');
    // and its time is over when it would have been, whatever else is said
    await two(); const began = Date.now(); await later(a, 6000); await page.evaluate(async () => (await import('/src/lib/use.ts')).say('Something else')); await said(a, 'Removed 2 discs'); await later(a, 11_000 - (Date.now() - began)); assert.deepEqual((await songs(a)).toSorted(), kept); await page.evaluate(async () => (await import('/src/lib/use.ts')).say('Something else')); await until(async () => !(await songs(a)).length, 5000); await note(a).waitFor({ state: 'detached' }); await page.keyboard.press('Control+z'); await later(a, 500); assert.equal(await note(a).count(), 0); assert.equal((await shelfOf(ada)).added.length, 1);
  }),
  it('if the question about the shelf gets lost, the next disc still comes to the device', async ({ s, on }) => {
    const ada = await reader(s, OK, DAMN), a = await on({ as: ada.person }), { page } = a; await keep(a, OK); const kept = await songs(a); let asked = 0; await off(a, OK, 'Removed OK Computer'); await page.route('**/api/home', () => { asked++; }, { times: 1 }); // no answer ever comes
    await until(() => asked === 1, 20_000); assert.deepEqual((await songs(a)).toSorted(), kept.toSorted(), 'no answer takes nothing away'); await nav(a, `/album/${DAMN}`); await press(a, 'Keep on this device'); await line(a, 'On this device'); await until(async () => { const now = await songs(a); return now.length && !now.some((n) => kept.includes(n)); }, 20_000);
  }),
  it('Ctrl and Z is where it is on every keyboard', async ({ s, on }) => {
    const ada = await reader(s, OK), a = await on({ as: ada.person }), type = (key, code) => a.page.evaluate(([key, code]) => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, ctrlKey: true, bubbles: true, cancelable: true })); }, [key, code]);
    for (const [key, code] of [['ז', 'KeyZ'], ['я', 'KeyZ'], ['ζ', 'KeyZ'], ['z', 'KeyY'], ['Z', 'KeyZ']]) { await off(a, OK, 'Removed OK Computer'); await type(key, code); await said(a, 'is back'); }
    await off(a, OK, 'Removed OK Computer'); for (const [key, code] of [['y', 'KeyZ'], ['ñ', 'KeyZ'], ['ט', 'KeyY'], ['Control', 'ControlLeft']]) await type(key, code); await later(a, 300); assert.equal((await shelfOf(ada)).added.length, 0);
  }),
], 200_000);
