// The names beside the player lead to their pages: the title to its record, who made it to theirs, and “From …” to the record a song out of the line is from.
import assert from 'node:assert/strict';
import starter from '../../server/resources/starter.json' with { type: 'json' };
import { songFile } from '../../server/tests/youtube.js';
import { suite } from './device.js';
import { back, cable, collection, gone, press, somebody, until } from './steps.js';

const plainly = (a, title) => a.page.evaluate(async (title) => { const { play } = await import('/src/lib/player.ts'); await play(__cd.collection.discs.find((d) => d.title === title)); }, title), KID = starter[0].tracks;
const ways = (a) => a.page.evaluate(() => Object.fromEntries(['s-title', 's-artist', 't-title', 't-note'].map((id) => [id, decodeURIComponent(document.querySelector(`#${id} a`)?.getAttribute('href') ?? '')])));
const plays = async (a) => { await a.view('playing'); await a.playing(); await a.page.waitForFunction(() => !__cd.S.busy); };
const queue = (a, disc, n) => a.page.evaluate(async ([disc, n]) => { const { join, waiting } = await import('/src/lib/line.ts'), d = __cd.collection.discs.find((d) => d.title === disc); join(waiting(d, d.tracks[n]), true); }, [disc, n]);
const goes = async (a, to) => { for (const [id, page] of Object.entries(to)) { await a.page.locator(`#${id} a`).click(); await a.page.waitForURL((u) => decodeURIComponent(u.pathname) === page); await a.page.locator('.store h1, .store h2').first().waitFor(); assert.equal(await a.page.getByText(/^(No such|Not found)/).count(), 0); await a.page.goBack(); await a.closed(); await a.view('playing'); } };

suite('from the names beside the player to their pages', (it) => [
  it('of a disc on the shelf, and of a song out of the line', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp'); const a = await on({ as: ada.person }), { page } = a;
    await plainly(a, 'Kid A'); await plays(a);
    const now = await ways(a); assert.equal(now['s-title'], '/album/kid-a'); assert.match(now['s-artist'], /^\/artist\//); assert.equal(now['t-title'], '/album/kid-a'); assert.equal(now['t-note'], '');
    assert.equal(await page.textContent('#s-artist'), 'Radiohead, 2000'); assert.equal(await page.textContent('#s-artist a'), 'Radiohead', 'the year leads nowhere');
    // they look as they did until they are pointed at or have the keyboard
    const under = (id) => page.locator(`#${id} a`).evaluate((el) => [getComputedStyle(el).textDecorationLine, getComputedStyle(el).color === getComputedStyle(el.parentElement).color]);
    await page.mouse.move(1, 1); assert.deepEqual(await under('s-title'), ['none', true]); await page.locator('#s-title a').hover(); assert.deepEqual(await under('s-title'), ['underline', true]);
    await page.keyboard.press('Tab'); await page.locator('#s-artist a').focus(); assert.deepEqual(await under('s-artist'), ['underline', true]);
    await goes(a, { 's-title': '/album/kid-a', 's-artist': now['s-artist'], 't-title': '/album/kid-a' }); assert.equal(await page.evaluate(() => __cd.deck.playing), true, 'and the music goes on');
    await queue(a, 'OK Computer', 0); await page.click('#next'); await page.waitForFunction(() => document.querySelector('#t-note').textContent === 'From OK Computer');
    assert.deepEqual(await ways(a), { ...now, 't-title': '/album/MPREb_okcomp', 't-note': '/album/MPREb_okcomp' }); await goes(a, { 't-note': '/album/MPREb_okcomp' });
  }),
  it('of one that only visits, of one that somebody burned, and of the loved songs', async ({ s, on }) => {
    const ada = await somebody(s), day = new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10), from = (n) => ({ disc: 'kid-a', song: KID[n].yt[0] }), a = await on({ as: ada.person, at: '/album/MPREb_okcomp' }), { page } = a;
    await press(a, 'Play disc'); await plays(a); const now = await ways(a), who = now['s-artist'];
    assert.equal(now['s-title'], '/album/MPREb_okcomp'); assert.match(who, /^\/artist\//); await goes(a, { 's-title': now['s-title'], 's-artist': who });
    await page.click('#eject'); await a.view('browse');
    // the disc has a page, and a song on it leads to the record it is from; nobody has a page as who burned it
    const { data } = await ada.me('/api/discs', { method: 'POST', body: { name: 'For the road', from: from(3), day } }); await ada.me('/api/loved', { method: 'POST', body: from(2) });
    for (const [id, title] of [[data.id, 'For the road'], [(await ada.me('/api/home')).data.own.added.find((d) => d.id.startsWith('loved:')).id, 'Loved songs']]) {
      await page.goto(new URL(`/album/${encodeURIComponent(id)}`, page.url()).href); await press(a, 'Play disc'); await plays(a); assert.equal(await page.textContent('#s-title'), title);
      const { 's-artist': maker, 't-note': by, ...rest } = await ways(a); assert.deepEqual(rest, { 's-title': `/album/${id}`, 't-title': '/album/kid-a' }); assert.equal(maker, ''); if (by) assert.equal(by, who);
      await goes(a, { ...rest, ...(by && { 't-note': by }) }); await page.click('#eject'); await a.view('browse');
    }
  }),
  it('of a song out of the line to all of its record, also while the server takes its time', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp' }), { page } = a, songs = page.locator('.album .list li'); await songs.first().waitFor(); const all = await songs.count(); assert.ok(all > 1);
    await page.evaluate(async () => { const { join, waiting } = await import('/src/lib/line.ts'), { getAlbum } = await import('/src/lib/api.ts'), d = await getAlbum('MPREb_okcomp'); join(waiting(d, d.tracks[1]), true); });
    await page.goto(new URL('/', page.url()).href); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse'); await plainly(a, 'Kid A'); await plays(a); await page.click('#next'); await a.noted('From OK Computer');
    let answer; const wait = new Promise((ok) => { answer = ok; }); await page.route('**/api/store/album/**', async (r) => { await wait; await r.fallback(); });
    await page.locator('#t-title a').click(); await page.locator('.album h1', { hasText: 'OK Computer' }).waitFor(); assert.equal(await songs.count(), 0); assert.equal(await page.locator('.album .buttons').isVisible(), false, 'nothing to press before it is known what is on it');
    answer(); await until(async () => await songs.count() === all); await press(a, 'Play disc'); await a.closed(); await page.waitForFunction(() => document.querySelector('#s-title').textContent === 'OK Computer'); await plays(a); assert.equal(await page.locator('#tracks li').count(), all);
    await page.locator('#s-title a').click(); await until(async () => await songs.count() === all);
  }),
  it('of a mix: to its page, to the record a song is from and to who that is by', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a; await page.locator('.mixes li', { hasText: 'Daily Mix 1' }).getByRole('button').click(); await plays(a);
    const now = await ways(a); assert.match(now['s-title'], /^\/album\/mix:/); assert.equal(now['s-artist'], '', 'nobody made it'); assert.match(now['t-title'], /^\/album\/(kid-a|MPREb)/); assert.match(now['t-note'], /^\/artist\//);
    await goes(a, { 's-title': now['s-title'], 't-title': now['t-title'], 't-note': now['t-note'] });
  }),
  it('while the server is away only to what opens, and of one’s own files only to their record', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp');
    const r = await fetch(`${s.url}/api/music?name=own.mp3`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body: await songFile({ artist: 'Tone', album: 'Unbroken', title: 'Part 1', trackNumber: 1 }) }), { id } = await r.json(); await collection(s, ada.person, id);
    const a = await on({ as: ada.person }), { page } = a, c = await cable(a); await plainly(a, 'Unbroken'); await plays(a);
    const own = await ways(a); assert.equal(own['s-title'], `/album/${id}`); assert.equal(own['s-artist'], '', 'nobody is found by the name in a file');
    await page.click('#eject'); await a.view('browse'); await plainly(a, 'Kid A'); await plays(a);
    await gone(a, c); await until(async () => (await ways(a))['s-artist'] === ''); assert.equal((await ways(a))['s-title'], '/album/kid-a'); assert.equal(await page.textContent('#s-artist'), 'Radiohead, 2000');
    await goes(a, { 's-title': '/album/kid-a' }); c.cut = false; await back(a); await until(async () => (await ways(a))['s-artist'] !== '');
  }),
]);
