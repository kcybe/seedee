// Mixes, radio and songs to try, where discs are kept on the device and the server can go away.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { home, suite } from './device.js';
import { back, cable, collection, gone, hear, line, pause, press, somebody, stored, there, until, wind } from './steps.js';

const MIX = 'Daily Mix 1', LYRICS = { kind: 'lines', source: 'LRCLIB', lang: 'en', lines: [{ text: 'A line of their own', start: 0, end: 5 }] };
const mixes = (a) => a.page.locator('.mixes li', { hasText: MIX }), loaded = (a) => a.page.evaluate(() => { const { id, title, tracks } = __cd.catalog[__cd.S.loaded]; return { id, title, tracks }; });
const row = (a, id) => a.page.evaluate(async (id) => (await import('/src/lib/kept.ts')).rows.get(id), id);
const nothing = async (a) => { await a.page.getByRole('heading', { name: 'No connection' }).waitFor(); assert.equal(await a.page.locator('.page :is(.cta, .dot, .round, .tile)').count(), 1, 'only the way to the collection'); };

const offers = (a) => a.page.locator('.album .buttons .cta').allTextContents(), ready = (a, title) => a.page.waitForFunction((t) => __cd.catalog[__cd.S.loaded]?.title === t && !__cd.S.busy, title), eject = async (a) => { await a.page.click('#eject'); await a.view('browse'); await a.page.waitForFunction(() => !__cd.S.busy); };
const owned = async (s, who) => { const { own } = (await s.call.as(who)('/api/home')).data; return [...own.starters, ...own.added.map((d) => d.title)]; };

suite('playing only visits', (it) => [
  it('a song or a whole disc plays without being added, from wherever it is, and makes way for the next', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person }), { page } = a, DAMN = 'DAMN. COLLECTORS EDITION.';
    await page.keyboard.press('/'); await page.fill('#find', 'humble'); await page.getByRole('button', { name: 'Play HUMBLE. by Kendrick Lamar' }).click();
    await ready(a, DAMN); await a.playing(); assert.deepEqual(await a.shelf(), [DAMN, 'Kid A'], 'in front of where somebody was'); await page.locator('.sleeve').getByRole('button', { name: 'Add to collection' }).waitFor();
    // back is the page it was started from, with the music still on, and the album page offers both
    await page.goBack(); await a.at('/search?q=humble'); await page.getByRole('button', { name: 'Play HUMBLE. by Kendrick Lamar' }).waitFor(); assert.equal(await page.evaluate(() => __cd.deck.playing), true);
    await page.locator('.songs a').first().click(); await page.locator('.album ol li').first().waitFor(); assert.deepEqual(await offers(a), ['Play song', 'Add to collection', 'Start radio']);

    await page.goto(`${home}/album/MPREb_okcomp`); await there(a); assert.deepEqual(await a.shelf(), ['Kid A'], 'it was gone with the page');
    await press(a, 'Play disc'); await ready(a, 'OK Computer'); await a.playing();
    await page.click('#back'); await a.view('browse'); await page.locator('.browse .keep').waitFor();
    // a disc with nothing on it isn't played, and what plays stays
    await page.evaluate(() => { history.pushState({}, '', '/album/MPREb_silent'); dispatchEvent(new PopStateEvent('popstate')); }); await page.getByRole('heading', { name: 'Silence' }).waitFor(); await press(a, 'Play disc');
    await page.waitForFunction(() => document.querySelector('#store-note').textContent === 'This one has no tracks to play'); assert.equal((await loaded(a)).title, 'OK Computer');
    await page.click('#store-close'); await page.click('#mini'); await a.view('playing'); await eject(a); await a.front('Kid A'); assert.deepEqual(await a.shelf(), ['Kid A']);

    // one's own, removed: it is still a disc that everybody has
    const play = (title, disc, h) => ({ at: Date.now() - h * 36e5, song: 'svwJTnZOaco', title, artist: 'Radiohead', album: 'Kid A', disc, ms: 240_000, heard: 240_000 });
    await ada.send(...[1, 2, 3, 4, 5].map((h) => play('Idioteque', 'kid-a', h)));
    await page.evaluate(() => __cd.collection.remove(__cd.catalog[0])); await page.goto(`${home}/replay?by=all`); await there(a).catch(() => {}); await page.getByRole('button', { name: 'Play Idioteque by Radiohead' }).click();
    await ready(a, 'Kid A'); await a.playing(); assert.equal(await a.title(), 'Idioteque'); await eject(a); await page.getByText('Your shelf is empty').waitFor();
    assert.deepEqual(await owned(s, ada.person), []);
  }),
  it('one that is added plays on, stays, and is the server’s to save from then on', async ({ s, on }) => {
    const ada = await somebody(s); s.yt.lasting(600);
    const a = await on({ as: ada.person, at: '/album/MPREb_okcomp', scans: ['disc', 'back'] }), { page } = a, state = async () => (await ada.me('/api/downloads')).data;
    await wind(s, a); await page.locator('.list li').nth(1).getByRole('button').first().click(); await ready(a, 'OK Computer'); await hear(a, 40);
    await page.waitForFunction(() => Object.keys(__cd.cases[__cd.S.loaded].scans ?? {}).length === 2); assert.equal((await state()).jobs.MPREb_okcomp, undefined, 'a visitor is not saved');
    await page.evaluate(() => { window.stops = 0; __cd.deck.el.addEventListener('pause', () => stops++); __cd.deck.el.addEventListener('emptied', () => stops++); window.was = __cd.catalog[__cd.S.loaded]; });
    await page.goBack(); await press(a, 'Add to collection'); await page.locator('#where').getByRole('button', { name: 'Remove from collection' }).waitFor(); assert.deepEqual(await offers(a), ['Play disc', 'Start radio']);
    await page.waitForFunction(() => /^(Play disc)$/.test(document.activeElement.textContent)); await page.click('#store-close'); await a.closed(); await a.view('playing');
    assert.deepEqual(await page.evaluate(() => [stops, __cd.deck.playing, __cd.catalog[__cd.S.loaded] === was, __cd.S.track, !!document.querySelector('.keep'), document.querySelectorAll('#scans button').length]), [0, true, true, 1, false, 2]);
    await until(async () => (await state()).jobs.MPREb_okcomp); // its turn never comes: songs this long are never sent whole here
    await hear(a, 40); await pause(a); await until(async () => (await ada.all()).discs.some((d) => d.id === 'MPREb_okcomp' && d.ms >= 80_000)); assert.equal((await ada.all()).plays, 1, 'one play, however it came to be there');
    await eject(a); assert.deepEqual((await a.shelf()).sort(), ['Kid A', 'OK Computer']); assert.deepEqual(await owned(s, ada.person), ['kid-a', 'OK Computer']);
  }, { SEEDEE_DOWNLOADS: '1' }),
  it('a guest is asked to sign in, and then it plays and is not added', async ({ s, on }) => {
    const a = await on({ at: '/album/MPREb_okcomp' }), { page } = a, form = page.locator('.auth'); // on a server that is nobody's yet
    await page.locator('.list li').nth(1).getByRole('button').first().click(); await page.getByText('OK Computer plays right after.').waitFor();
    await form.getByLabel('Name').fill('Grace'); await form.getByLabel('Email').fill('grace@example.com'); await form.getByLabel('Password').fill('nanoseconds'); await form.getByRole('button', { name: 'Create account' }).click();
    await ready(a, 'OK Computer'); await a.playing(); assert.equal(await a.title(), 'Paranoid Android'); await a.at('/');
    await page.locator('.sleeve').getByRole('button', { name: 'Add to collection' }).waitFor(); await page.reload(); await a.view('browse'); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('from the music folder too, and while the server is away it says why it can’t', async ({ s, on }) => {
    const ada = await s.member('Ada'), file = await songFile({ artist: 'Boards of Canada', album: 'Geogaddi', title: 'Music Is Math', trackNumber: 1 });
    await s.call.as(ada)('/api/home'); const sent = await fetch(`${s.url}/api/music?name=1.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.token}`, 'content-type': 'application/octet-stream' }, body: file }); assert.equal(sent.status, 200); s.yt.down = true;
    const a = await on({ as: ada, at: '/store' }), { page } = a, c = await cable(a);
    await page.getByRole('link', { name: 'Geogaddi' }).click(); await press(a, 'Play disc'); await ready(a, 'Geogaddi'); await a.playing(); assert.match(await a.upload(), /^f-/); assert.match(await page.textContent('.credit'), /^Songs from your music folder/);
    await eject(a); assert.deepEqual(await a.shelf(), ['Kid A']);
    await page.goBack(); await page.locator('.album').waitFor(); await gone(a, c); await press(a, 'Play disc'); await page.waitForFunction(() => /^Geogaddi isn’t on this device/.test(document.querySelector('#store-note').textContent)); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('another one can be chosen while the first is still on its way', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_damnce');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp', calm: false }), { page } = a, DAMN = 'DAMN. COLLECTORS EDITION.';
    let go; const held = new Promise((ok) => { go = ok; }); // the first one waits for its cover, and then for its sequence
    await page.route('**/api/img?*', async (r) => { await held; return r.fallback(); });
    await press(a, 'Play disc'); await a.closed(); await page.waitForFunction(() => __cd.S.busy);
    await page.goto('about:blank').catch(() => {}); go(); await page.goto(`${home}/album/MPREb_okcomp`); await there(a);
    await press(a, 'Play disc'); await a.closed(); await page.waitForFunction(() => __cd.S.busy && __cd.S.hero !== null);
    await page.goBack(); await page.locator('.album').waitFor(); await page.fill('#find', 'damn'); await page.getByRole('button', { name: `Play ${DAMN}` }).click(); // one's own
    await ready(a, DAMN); await a.playing(); assert.deepEqual((await a.shelf()).sort(), [DAMN, 'Kid A']);
  }),
]);

suite('visitors', (it) => [
  it('a mix that visits is not kept, and one that was added is: with every cover, the lyrics, and its own cover and disc', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a, asked = [];
    await page.route('**/api/lyrics?*', (r) => { asked.push(Object.fromEntries(new URL(r.request().url()).searchParams)); return r.fulfill({ json: LYRICS }); });
    await mixes(a).getByRole('button').click(); await a.view('playing'); await a.playing();
    const mix = await loaded(a), offers = () => page.locator('.page').getByText(/this device/).count();
    await page.goBack(); await mixes(a).getByRole('link').click(); await page.locator('.list.mix li').nth(5).waitFor();
    assert.equal(await offers(), 0);
    await page.locator('.tabs').getByRole('link', { name: 'Collection' }).click(); await page.locator('.grid li', { hasText: 'Kid A' }).waitFor();
    assert.equal(await page.locator('.grid li').count(), 1);

    await page.goBack(); await press(a, 'Add to collection'); await press(a, 'Keep on this device'); await line(a, 'On this device');
    const covers = [...new Set(mix.tracks.flatMap((t) => t.on?.art ?? []))].map((art) => { const u = new URL(art, home); u.searchParams.delete('key'); return u.pathname + u.search; });
    const files = await stored(a, 'files'); assert.ok(covers.length);
    assert.deepEqual(covers.filter((c) => !files.includes(c)), []); assert.ok(!files.some((f) => /^\/api\/(face|art\?artist)/.test(f)), 'nobody looks for the scans or the face of a mix');
    const first = mix.tracks.findIndex((t) => t.on);
    await until(async () => (await stored(a, 'files')).some((n) => n.startsWith('/api/lyrics?') && new URLSearchParams(n.split('?')[1]).get('title') === mix.tracks[first].title));
    assert.equal(asked.find((q) => q.title === mix.tracks[first].title).album, mix.tracks[first].on.title, 'as a song of its own record');

    s.process.kill(); await s.gone;
    await page.goto(`${home}/album/${encodeURIComponent(mix.id)}`); await there(a); await line(a, 'On this device');
    await page.waitForFunction((n) => { const all = [...document.querySelectorAll('.origin img')]; return all.length === n && all.every((i) => i.src.startsWith('blob:') || i.src.includes('/art/kid-a')); }, mix.tracks.filter((t) => t.on).length);
    assert.equal(await page.evaluate(() => { const c = document.querySelector('.album canvas.cover'); return c.getContext('2d').getImageData(5, 5, 1, 1).data[3]; }), 255);
    await page.evaluate(() => { window.printed = []; });
    await page.locator('.list.mix li').nth(first).getByRole('button').first().click(); await a.view('playing'); await a.playing();
    assert.deepEqual(await page.evaluate(() => { const c = __cd.catalog[__cd.S.loaded]; return [c.title, new URL(__cd.deck.el.src).protocol, document.querySelector('.keep')]; }), [MIX, 'blob:', null]);
    assert.ok((await page.evaluate(() => window.printed)).some((t) => t === 'Daily' || t.startsWith(MIX)), 'the disc is drawn here');
    await until(() => page.evaluate((title) => { const { metadata: m } = navigator.mediaSession; return m.album === title && /^blob:|kid-a/.test(m.artwork[0].src); }, mix.tracks[first].on.title));
    await page.getByRole('button', { name: 'Lyrics' }).click(); await page.waitForFunction((t) => document.querySelector('.line')?.textContent === t, LYRICS.lines[0].text);
  }),
  it('listening to a visitor changes nothing about what is kept', async ({ s, on }) => {
    const ada = await somebody(s); s.yt.lasting(600); await collection(s, ada.person, 'MPREb_okcomp');
    const a = await on({ as: ada.person, at: '/album/MPREb_okcomp' }), { page } = a;
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    const kept = async () => { const { want, since, songs, played } = await row(a, 'MPREb_okcomp'); return { want, since, songs, played, files: (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/')).sort() }; }, before = await kept();
    assert.deepEqual([before.played, before.files.length], [undefined, 2]);
    // a radio on which the first song is from a disc that is kept
    await page.route('**/api/store/radio', async (r) => { const answer = await r.fetch({ url: `${s.url}/api/store/radio` }), d = await answer.json(); d.tracks[0].on = { id: 'MPREb_okcomp', title: 'OK Computer', art: null }; return r.fulfill({ response: answer, json: d }); });
    await wind(s, a); await page.locator('.album').getByRole('button', { name: 'Start radio', exact: true }).click(); await a.view('playing'); await hear(a, 40); await pause(a);
    await until(async () => (await ada.all()).discs.some((d) => d.id === 'MPREb_okcomp')); // that is what it counts for
    assert.deepEqual(await kept(), before);
    // the disc itself is another matter
    await page.click('#eject'); await a.view('browse'); await page.goto(`${home}/album/MPREb_okcomp`); await there(a);
    await wind(s, a); await press(a, 'Play disc'); await a.view('playing'); await hear(a, 40); await pause(a); await until(async () => (await kept()).played);
  }),
  it('without the server nothing is offered that needs it, and it is all there again once it is back', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' }), { page } = a, c = await cable(a), album = page.locator('.album'), mic = page.locator('.mic');
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await album.getByRole('button', { name: 'Start radio', exact: true }).waitFor(); await mic.waitFor(); assert.ok(await page.locator('.tune').count());
    await gone(a, c);
    await mic.waitFor({ state: 'detached' }); assert.equal(await page.getByRole('button', { name: /Start radio/ }).count(), 0);
    c.cut = false; await back(a); await mic.waitFor(); await album.getByRole('button', { name: 'Start radio', exact: true }).waitFor();

    // a page that was already there makes way
    await page.goto(`${home}/store`); await mixes(a).waitFor();
    await gone(a, c); await nothing(a);
    c.cut = false; await back(a); await mixes(a).waitFor(); await page.getByRole('link', { name: 'Discover new songs' }).waitFor();
    // and so do the songs to try, and the microphone
    await page.evaluate(() => { const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el) window.sample = this; return play.call(this); }; });
    await page.getByRole('link', { name: 'Discover new songs' }).click(); await page.waitForFunction(() => window.sample && !sample.paused);
    await gone(a, c); await nothing(a); await page.waitForFunction(() => sample.paused);
    await page.goto(`${home}/store/listen`); await there(a); await nothing(a);
    c.cut = false; await back(a); await page.getByRole('heading', { name: 'No connection' }).waitFor({ state: 'detached' });
  }),
  it('a radio that was refused more songs asks for them again', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/kid-a' }), { page } = a, c = await cable(a), songs = async () => (await loaded(a)).tracks.length;
    await page.locator('.album').getByRole('button', { name: 'Start radio', exact: true }).click(); await a.view('playing'); await a.playing();
    const n = await songs(); let refused = 0; const refuse = (r) => { refused++; c.cut = true; return r.abort(); }; await page.route('**/api/store/radio/*', refuse); // that is the first thing nobody answers, or the app would know and not ask
    await page.locator('#tracks li > button:first-child').nth(n - 1).click();
    await until(() => page.evaluate(async () => !(await import('/src/lib/server.ts')).link.now.up)); assert.ok(refused); assert.equal(await songs(), n);
    await page.unroute('**/api/store/radio/*', refuse); c.cut = false; await back(a); await until(async () => await songs() > n);
  }),
  it('a radio ends calmly when the server goes away, and goes on when it is back', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' }), { page } = a, c = await cable(a), at = () => page.evaluate(() => __cd.S.track), songs = async () => (await loaded(a)).tracks.length;
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await page.locator('.album').getByRole('button', { name: 'Start radio', exact: true }).click(); await a.view('playing'); await a.playing();
    const n = await songs(); await page.locator('#tracks li > button:first-child').nth(n - 6).click(); await a.playing(); // more are only asked for in a moment
    await page.evaluate(() => { window.said = []; new MutationObserver(() => said.push(document.querySelector('#t-note').textContent)).observe(document.querySelector('#t-note'), { childList: true, characterData: true, subtree: true }); });
    c.cut = true; await page.click('#next'); await a.noted('The server can’t be reached. Press play once it is back.');
    await page.locator('.sleeve').getByRole('button', { name: 'Add to collection' }).waitFor({ state: 'detached' });
    const stood = await at(); await page.waitForTimeout(2500);
    assert.equal(await at(), stood, 'it doesn’t run through the rest'); assert.equal((await page.evaluate(() => said)).filter((t) => t.startsWith('The server')).length, 1); assert.equal(await songs(), n);
    await page.click('#next'); await page.click('#next'); await a.noted('The server can’t be reached.'); assert.equal(await songs(), n);
    c.cut = false; await back(a);
    await until(async () => await songs() > n); assert.equal(await page.evaluate(() => __cd.deck.playing), false, 'nothing begins to play by itself');
    await page.click('#play'); await a.playing(); assert.equal(await at(), stood + 2);

    // it makes way for a disc that is here
    c.cut = true; await page.goto(home); await there(a); assert.deepEqual((await a.shelf()).sort(), ['Kid A', 'OK Computer']);
  }),
]);
