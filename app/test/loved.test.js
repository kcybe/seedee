// Hearts on songs, and the disc they are on.
import assert from 'node:assert/strict';
import starter from '../../server/resources/starter.json' with { type: 'json' };
import { home, suite } from './device.js';
import { cable, collection, gone, line, press, somebody, stored, until } from './steps.js';

const KID = starter[0].tracks, ids = KID.map((t) => t.yt[0]), names = KID.map((t) => t.title);
const OK = 'MPREb_okcomp', TITLE = 'Loved songs';
const day = () => new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
const lovedDisc = async (who) => (await who.me('/api/home')).data.own.added.find((a) => a.id.startsWith('loved:'));
const titles = async (who) => (await lovedDisc(who))?.tracks.map((t) => t.title) ?? [];
const holds = (who, ...want) => until(async () => JSON.stringify(await titles(who)) === JSON.stringify(want)).catch(async () => assert.deepEqual(await titles(who), want));
const love = (who, n, disc = 'kid-a') => who.me('/api/loved', { method: 'POST', body: { disc, song: ids[n] } });

const heart = (a, title, within = '.album') => a.page.locator(within).getByRole('button', { name: `Love ${title}`, exact: true });
const beats = (a, title, on, within) => until(async () => (await heart(a, title, within).getAttribute('aria-pressed')) === String(on));
const big = (a, on) => a.page.waitForFunction((on) => document.querySelector('#t-heart')?.getAttribute('aria-pressed') === String(on), on);
const sleeve = (a) => a.page.locator('#tracks li > button:first-child span').evaluateAll((all) => all.map((e) => e.firstChild.textContent));
const at = (a) => a.page.evaluate(() => [__cd.S.track, __cd.deck.playing].join());
const said = (a, text, where = '#store-note') => a.page.waitForFunction(([where, text]) => document.querySelector(where)?.textContent === text, [where, text]);
const toStore = (a, path) => a.page.evaluate((path) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')); }, path); // the store opens over whatever is there, as by a link
/** The loved disc from the collection page, which is where somebody would look for it. */
const open = async (a) => { await toStore(a, '/collection'); await a.page.locator('.grid li', { hasText: TITLE }).getByRole('link').click(); await a.page.locator('.album').getByRole('heading', { name: TITLE }).waitFor(); };
const play = async (a) => { await a.page.locator('.album').getByRole('button', { name: /^(Play disc|Go on)/ }).click(); await a.view('playing'); await a.playing(); await a.page.waitForFunction(() => !__cd.S.busy); };
// Every heart and row is inside the window, and nothing has been pushed out of its row.
const fits = async (a) => assert.deepEqual(await a.page.evaluate(() => {
  const off = [...document.querySelectorAll('.love, .list li, .songs li, #tracks li, .transport, .mini-player > *')].filter((e) => e.checkVisibility() && (e.getBoundingClientRect().right > innerWidth + 0.5 || e.getBoundingClientRect().left < -0.5));
  return [document.documentElement.scrollWidth > innerWidth, ...off.map((e) => e.outerHTML.slice(0, 80))];
}), [false]);

suite('loved songs', (it) => [
  it('a song is hearted where it is shown, and they are on a disc of their own, on every device and nobody else’s', async ({ s, on }) => {
    const ada = await somebody(s), bob = await somebody(s, 'Bob'), a = await on({ as: ada.person, at: '/album/kid-a' }), { page } = a;
    assert.equal((await a.shelf()).includes(TITLE), false);
    await page.locator('.list li').nth(3).hover(); await heart(a, names[3]).click();
    await said(a, 'Loved songs is on your shelf'); await beats(a, names[3], true); await holds(ada, names[3]);
    await until(async () => (await a.shelf()).includes(TITLE));

    // the song that plays, with L and with the heart beside its name
    await play(a); await big(a, false);
    await page.keyboard.press('l'); await big(a, true); await page.locator('.transport .sr', { hasText: 'Loved' }).waitFor({ state: 'attached' });
    await holds(ada, names[0], names[3]); await beats(a, names[0], true, '#tracks');
    await page.keyboard.press('l'); await big(a, false); await page.locator('.transport .sr', { hasText: 'Heart taken away' }).waitFor({ state: 'attached' }); await holds(ada, names[3]);
    await page.click('#t-heart'); await big(a, true); await holds(ada, names[0], names[3]);
    assert.equal(await at(a), '0,true', 'it plays on');

    // from the search
    await toStore(a, '/search'); await page.getByRole('searchbox').fill('humble');
    await page.locator('.songs').getByRole('button', { name: 'Love HUMBLE.' }).click(); await beats(a, 'HUMBLE.', true, '.songs'); await holds(ada, 'HUMBLE.', names[0], names[3]);

    // the disc itself: newest first, played like any other, and not somebody’s to write
    await open(a);
    assert.equal(await page.locator('.album').getByRole('button', { name: /collection|Change disc|^Favourite$/ }).count(), 0);
    await play(a); assert.deepEqual(await sleeve(a), ['HUMBLE.', names[0], names[3]]);
    await page.click('#eject'); await a.view('browse');

    const other = await on({ as: ada.person, at: '/album/kid-a' });
    assert.ok((await other.shelf()).includes(TITLE));
    await beats(other, names[3], true); await beats(other, names[1], false);
    const his = await on({ as: bob.person, at: '/album/kid-a' });
    await beats(his, names[3], false); assert.equal((await his.shelf()).includes(TITLE), false); assert.equal(await lovedDisc(bob), undefined);
  }),
  it('a song is the same on every disc that has it', async ({ s, on }) => {
    const ada = await somebody(s);
    const burnt = (await ada.me('/api/discs', { method: 'POST', body: { name: 'Road', from: { disc: 'kid-a', song: ids[1] }, day: day() } })).data;
    const a = await on({ as: ada.person, at: `/album/${encodeURIComponent(burnt.id)}` });
    await heart(a, names[1]).click(); await beats(a, names[1], true); await holds(ada, names[1]);
    await toStore(a, '/album/kid-a'); await beats(a, names[1], true); await beats(a, names[2], false);
    // and the disc of loved songs itself
    await open(a); await beats(a, names[1], true);
    await toStore(a, '/album/kid-a'); await heart(a, names[1]).click(); await beats(a, names[1], false); await holds(ada);
    await toStore(a, `/album/${encodeURIComponent(burnt.id)}`); await beats(a, names[1], false);
    await until(async () => !(await a.shelf()).includes(TITLE));
  }),
  it('the loved disc plays on while hearts come and go, and what comes next is right', async ({ s, on }) => {
    const ada = await somebody(s);
    for (const n of [0, 1, 2]) await love(ada, n);
    const a = await on({ as: ada.person, at: `/album/${encodeURIComponent((await lovedDisc(ada)).id)}` }), { page } = a;
    s.yt.lasting(600); // no song ends by itself
    await play(a);
    await page.locator('#tracks li > button:first-child').nth(1).click(); await page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing && !__cd.S.busy);
    const heard = await a.upload();

    // one more, from another record: it goes to the front, and the song that plays is where it is now
    await toStore(a, '/album/kid-a'); await heart(a, names[5]).click(); await holds(ada, names[5], names[2], names[1], names[0]);
    await until(async () => (await sleeve(a)).length === 4);
    assert.deepEqual(await sleeve(a), [names[5], names[2], names[1], names[0]]);
    assert.deepEqual([await at(a), await a.upload()], ['2,true', heard]);
    await page.locator('#store-home').click(); await a.closed();

    // the heart of what plays is taken away: it is heard to its end, and the one after it is next
    await page.click('#t-heart'); await holds(ada, names[5], names[2], names[0]);
    await until(async () => (await sleeve(a)).length === 3); // the server has it a moment before the app hears
    assert.deepEqual([await a.title(), await a.upload(), await page.evaluate(() => __cd.deck.playing)], [names[1], heard, true]);
    await page.click('#next'); await page.waitForFunction(() => __cd.S.track === 2 && __cd.deck.playing && !__cd.S.busy);
    assert.equal(await a.title(), names[0]);

    // the last heart goes, and the disc stays for as long as it is in the player
    for (const t of [names[5], names[2], names[0]]) { await page.locator('#tracks li', { hasText: t }).hover(); await heart(a, t, '#tracks').click(); }
    await page.waitForFunction(() => !__cd.collection.lovedDisc);
    await big(a, false);
    assert.deepEqual([await a.title(), await page.evaluate(() => [__cd.deck.playing, __cd.collection.lovedDisc, __cd.collection.visitors.length])], [names[0], [true, undefined, 1]]);
    // loved again before it is ejected, it is the same disc
    await page.click('#t-heart'); await big(a, true); await holds(ada, names[0]);
    await page.waitForFunction(() => __cd.collection.lovedDisc && !__cd.collection.visitors.length);
    assert.deepEqual([await a.shelf().then((all) => all.filter((t) => t === TITLE).length), await page.evaluate(() => __cd.deck.playing)], [1, true]);
    await page.click('#t-heart'); await big(a, false); await until(async () => !(await lovedDisc(ada)));
    await page.click('#eject'); await a.view('browse'); await until(async () => !(await a.shelf()).includes(TITLE));
  }),
  it('where it was left off is found again, though new songs went in front', async ({ s, on }) => {
    const ada = await somebody(s);
    for (const n of [0, 1, 2]) await love(ada, n);
    const path = `/album/${encodeURIComponent((await lovedDisc(ada)).id)}`, a = await on({ as: ada.person, at: path }), { page } = a;
    s.yt.lasting(600);
    await play(a);
    await page.locator('#tracks li > button:first-child').nth(1).click();
    await page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing && !__cd.deck.el.seeking && __cd.deck.el.currentTime > 0.1);
    await until(() => page.evaluate((title) => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}')).some((p) => p.title === title), names[1]));
    await love(ada, 6);
    await page.reload(); await a.view('browse');
    await page.goto(home + path); await play(a);
    assert.deepEqual([await a.title(), await at(a)], [names[1], '2,true']);
  }),
  it('kept on the device, it takes new songs along and lets go of the others, down to the last', async ({ s, on }) => {
    const ada = await somebody(s);
    for (const n of [0, 1]) await love(ada, n);
    const path = `/album/${encodeURIComponent((await lovedDisc(ada)).id)}`, a = await on({ as: ada.person, at: path });
    const streams = async () => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/')).map((n) => n.slice('/api/stream/'.length)).sort();
    const keeps = (...n) => until(async () => (await streams()).join() === n.map((i) => ids[i]).sort().join()).catch(async () => assert.deepEqual(await streams(), n.map((i) => ids[i]).sort()));
    await press(a, 'Keep on this device'); await line(a, 'On this device'); await keeps(0, 1);
    await toStore(a, '/album/kid-a'); await heart(a, names[5]).click(); await keeps(0, 1, 5);
    await heart(a, names[0]).click(); await keeps(1, 5);
    await heart(a, names[1]).click(); await heart(a, names[5]).click(); await keeps();
  }),
  it('what the server doesn’t take goes back, and offline or on an older server it says why', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/album/kid-a' }), { page } = a;
    await page.route('**/api/loved', (r) => r.fulfill({ status: 500, json: { error: 'Something went wrong' } }));
    await heart(a, names[0]).click(); await said(a, 'Something went wrong'); await beats(a, names[0], false); await page.unroute('**/api/loved');
    // many times in a row: the last one counts
    await page.route('**/api/loved**', async (r) => { await new Promise((ok) => setTimeout(ok, 80)); await r.fallback(); });
    for (let n = 0; n < 5; n++) await heart(a, names[0]).click();
    await beats(a, names[0], true); await holds(ada, names[0]); await page.waitForTimeout(500); await holds(ada, names[0]);
    await page.unroute('**/api/loved**');

    const c = await cable(a); await gone(a, c);
    await heart(a, names[1]).click(); await said(a, 'Hearts can be changed once the server is back.'); await beats(a, names[1], false); await beats(a, names[0], true);

    const old = await on({ as: ada.person });
    await old.page.route('**/api/home', async (r) => { const got = await r.fetch({ url: `${s.url}/api/home` }), json = await got.json(); delete json.songHearts; await r.fulfill({ response: got, json }); });
    await old.page.reload(); await old.view('browse'); await toStore(old, '/album/kid-a');
    await heart(old, names[1]).click(); await said(old, 'This server can’t keep loved songs yet. It needs an update first.'); await beats(old, names[1], false);

    // and a guest has no hearts for songs
    const guest = await on({ at: '/album/kid-a' });
    await guest.page.locator('.list li').first().waitFor(); assert.equal(await guest.page.locator('.love').count(), 0);
  }),
  it('nothing runs over on a phone', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, OK);
    const a = await on({ as: ada.person, at: '/album/kid-a', viewport: { width: 380, height: 780 } }), { page } = a;
    await fits(a);
    await heart(a, names[7]).click(); await beats(a, names[7], true); await fits(a);
    await play(a); await big(a, false); await fits(a);
    await toStore(a, '/search'); await page.getByRole('searchbox').fill('humble'); await page.locator('.songs li').first().waitFor(); await fits(a);
    // the name of a song keeps most of its row
    assert.ok(await page.locator('.songs li strong').first().evaluate((e) => e.getBoundingClientRect().width > 60));
    await toStore(a, '/album/kid-a');
    assert.ok(await page.locator('.list li').first().getByRole('button').first().evaluate((e) => e.getBoundingClientRect().width > 180));
  }),
  it('the small window hearts what plays', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/album/kid-a' }), { page } = a;
    await play(a);
    await page.setViewportSize({ width: 360, height: 132 });
    await page.evaluate(async () => (await import('/src/lib/player.ts')).glass.set({ mini: true }));
    const mini = page.locator('#mini-player'), button = mini.getByRole('button', { name: `Love ${names[0]}` });
    await mini.locator('strong', { hasText: names[0] }).waitFor(); await fits(a);
    await button.click(); await until(async () => (await button.getAttribute('aria-pressed')) === 'true'); await holds(ada, names[0]);
    await mini.locator('[role=status]', { hasText: 'Loved songs is on your shelf' }).waitFor();
    await page.keyboard.press('l'); await until(async () => (await button.getAttribute('aria-pressed')) === 'false'); await holds(ada);
    // it takes nothing away from the other buttons
    const boxes = await mini.locator('button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })));
    for (const [i, x] of boxes.entries()) for (const y of boxes.slice(i + 1)) assert.ok(x.r <= y.l + 0.5 || y.r <= x.l + 0.5 || x.b <= y.t + 0.5 || y.b <= x.t + 0.5, JSON.stringify([x, y]));
  }),
]);
