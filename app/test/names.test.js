// The names beside the player lead to their pages: the title to its record, who made it to theirs, and “From …” to the record a song out of the line is from.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { suite } from './device.js';
import { back, cable, collection, gone, press, somebody, until } from './steps.js';

const ways = (a) => a.page.evaluate(() => Object.fromEntries(['s-title', 's-artist', 't-title', 't-note'].map((id) => [id, decodeURIComponent(document.querySelector(`#${id} a`)?.getAttribute('href') ?? '')])));
const plays = async (a) => { await a.view('playing'); await a.playing(); await a.page.waitForFunction(() => !__cd.S.busy); };
const queue = (a, disc, n) => a.page.evaluate(async ([disc, n]) => { const { join, waiting } = await import('/src/lib/line.ts'), d = __cd.collection.discs.find((d) => d.title === disc); join(waiting(d, d.tracks[n]), true); }, [disc, n]);
const goes = async (a, to) => { for (const [id, page] of Object.entries(to)) { await a.page.locator(`#${id} a`).click(); await a.page.waitForURL((u) => decodeURIComponent(u.pathname) === page); await a.page.locator('.store h1, .store h2').first().waitFor(); assert.equal(await a.page.getByText(/^(No such|Not found)/).count(), 0); await a.page.goBack(); await a.closed(); await a.view('playing'); } };

suite('from the names beside the player to their pages', (it) => [
  it('of a disc on the shelf, and of a song out of the line', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp'); const a = await on({ as: ada.person }), { page } = a;
    await a.front('Kid A'); await page.click('#load'); await plays(a);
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
    const ada = await somebody(s), ids = ['UZeb0PmLsW4']; await ada.me('/api/loved', { method: 'POST', body: { disc: 'kid-a', song: ids[0] } }).catch(() => {});
    const a = await on({ as: ada.person, at: '/album/MPREb_okcomp' }), { page } = a; await press(a, 'Play disc'); await plays(a);
    const now = await ways(a); assert.equal(now['s-title'], '/album/MPREb_okcomp'); assert.match(now['s-artist'], /^\/artist\//); await goes(a, { 's-title': now['s-title'], 's-artist': now['s-artist'] });
    await page.click('#eject'); await a.view('browse');
    const burned = (await ada.me('/api/discs', { method: 'POST', body: { name: 'For the road', from: { disc: 'MPREb_okcomp', song: (await ada.me('/api/album?id=MPREb_okcomp')).data?.tracks?.[1]?.yt?.[0] }, day: new Date().toISOString().slice(0, 10) } })).data;
    console.log('DBG burned', JSON.stringify(burned).slice(0, 300));
    await page.goto(new URL(`/album/${encodeURIComponent(burned.id)}`, page.url()).href); await press(a, 'Play disc'); await plays(a);
    console.log('DBG', JSON.stringify(await ways(a)));
  }),
  it('of a mix: who the song is by, and its record, but not the mix, which is gone once it is made again', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a; await page.locator('.mixes li', { hasText: 'Daily Mix 1' }).getByRole('button').click(); await plays(a);
    console.log('DBG', JSON.stringify([await ways(a), await page.evaluate(() => [__cd.now, __cd.catalog[__cd.S.loaded].tracks.slice(0, 2)])]).slice(0, 900));
    const now = await ways(a); assert.equal(now['s-title'], ''); assert.equal(now['s-artist'], '');
  }),
  it('while the server is away only to what opens, and of one’s own files only to their record', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp');
    const r = await fetch(`${s.url}/api/music?name=own.mp3`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body: await songFile({ artist: 'Tone', album: 'Unbroken', title: 'Part 1', trackNumber: 1 }) }), { id } = await r.json(); await collection(s, ada.person, id);
    const a = await on({ as: ada.person }), { page } = a, c = await cable(a); await page.locator('body').waitFor(); await a.front('Kid A').catch(() => {});
    await page.evaluate(async () => { const { play } = await import('/src/lib/player.ts'); await play(__cd.collection.discs.find((d) => d.title === 'Unbroken')); }); await plays(a);
    const own = await ways(a); assert.equal(own['s-title'], `/album/${id}`); assert.equal(own['s-artist'], '', 'nobody is found by the name in a file');
    await page.click('#eject'); await a.view('browse'); await page.evaluate(async () => { const { play } = await import('/src/lib/player.ts'); await play(__cd.collection.discs.find((d) => d.slug === 'kid-a')); }); await plays(a);
    await gone(a, c); await until(async () => (await ways(a))['s-artist'] === ''); assert.equal((await ways(a))['s-title'], '/album/kid-a'); assert.equal(await page.textContent('#s-artist'), 'Radiohead, 2000');
    await goes(a, { 's-title': '/album/kid-a' }); await back(a); await until(async () => (await ways(a))['s-artist'] !== '');
  }),
]);
