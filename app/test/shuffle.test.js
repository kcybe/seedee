// Shuffle and repeat, as somebody uses them: the keys, what they say, and what is heard after what.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { cable, collection, gone, line, press, somebody, until } from './steps.js';
import { suite } from './device.js';

// A record of somebody's own: `songs` songs of `long` seconds, each a tone of its own that ends where it began.
function tone(n, long) {
  const rate = 8000, frames = rate * long, hz = 200 + 40 * n, b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(16000 * Math.sin((2 * Math.PI * hz * i) / rate)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
async function record(s, songs, long) {
  const ada = await somebody(s);
  let id;
  for (let n = 0; n < songs; n++) {
    const body = await songFile({ artist: 'Tone', album: 'Unbroken', title: `Part ${n + 1}`, trackNumber: n + 1, sound: tone(n, long) });
    const r = await fetch(`${s.url}/api/music?name=${n + 1}.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body });
    ({ id } = await r.json());
  }
  await collection(s, ada.person, id);
  return { ...ada, id };
}
const start = async (on, { person, id }, how) => { const a = await on({ as: person, at: `/album/${id}`, ...how }); await a.page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing(); return a; };

const kid = async (a) => { await a.page.click('#load'); await a.view('playing'); await a.playing(); };
const now = (a) => a.page.evaluate(() => ({ n: __cd.S.track, at: __cd.deck.el.currentTime }));
const track = (a, n) => a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n);
const nearly = (a, left) => a.page.evaluate((left) => { __cd.deck.el.currentTime = __cd.deck.el.duration - left; }, left);
const playAt = async (a, n) => { await a.page.evaluate((n) => __cd.playTrack(n), n); await track(a, n); };
// the element that waits for the next song has all of it, and has started on it
const spare = () => __cd.deck.els.find((e) => e !== __cd.deck.el);
const waiting = (a) => a.page.waitForFunction(`((e) => e.readyState === 4 && e.src.startsWith('http'))((${spare})())`);
const begun = (a) => a.page.waitForFunction(`!(${spare})().paused`, null, { polling: 5 });
// Writes down the number of each song as it is started, and how far the next had to be held back, which says it met the one before.
const watch = (a) => a.page.evaluate(() => { window.went = [__cd.S.track]; window.held = []; __cd.deck.addEventListener('playing', () => { if (went.at(-1) !== __cd.S.track) { went.push(__cd.S.track); held.push(__cd.deck.el.lag); } }); });
const went = (a) => a.page.evaluate(() => window.went);
const said = (a, text) => a.page.waitForFunction((t) => document.querySelector('.transport .sr').textContent === t, text);
const keys = (a) => a.page.evaluate(() => [document.querySelector('#shuffle').getAttribute('aria-pressed'), document.querySelector('#repeat').getAttribute('aria-label')]);
const kept = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.modes') ?? 'null'));
const places = (a) => a.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}')));
// shuffle and repeat as if they had been left like this
const left = (shuffle, repeat = 'off') => `localStorage.getItem('seedee.modes') ?? localStorage.setItem('seedee.modes', '${JSON.stringify({ shuffle, repeat })}')`;
// which of the two rows beside the time are lit on the player, once it shows the time
const lamps = (a) => a.page.evaluate(() => { const d = __cd.player.display; d.update(performance.now() + 100_000, 1, new Float32Array(15)); const lit = (row) => [...d.data.slice(row * 72 + 29, row * 72 + 47)].some(Boolean); return [lit(10), lit(4)]; });

suite('shuffle and repeat', (it) => [
  it('the keys are pressed on screen, on the keyboard and on the player, say how they are, and stay that way', async ({ on }) => {
    const a = await on(), { page } = a, { keyboard } = page;
    await kid(a);
    assert.deepEqual(await keys(a), ['false', 'Repeat: off']);
    assert.deepEqual(await lamps(a), [false, false]);
    await page.getByRole('button', { name: 'Shuffle' }).click(); await said(a, 'Shuffle on');
    assert.deepEqual(await keys(a), ['true', 'Repeat: off']);
    assert.ok(await page.evaluate(async () => String(__cd.player.display.over?.cols) === String((await import('/src/cd/dots.js')).columns('SHUFFLE'))));
    assert.deepEqual(await lamps(a), [true, false]);
    await page.getByRole('button', { name: 'Repeat: off' }).click(); await said(a, 'Repeating the disc');
    await keyboard.press('r'); await said(a, 'Repeating this song');
    assert.deepEqual(await keys(a), ['true', 'Repeat: this song']);
    assert.deepEqual(await lamps(a), [true, true]);
    assert.deepEqual(await kept(a), { shuffle: true, repeat: 'one' });
    await keyboard.press('R'); await said(a, 'Repeat off');
    await keyboard.press('s'); await said(a, 'Shuffle off');
    assert.deepEqual(await lamps(a), [false, false]);
    assert.ok(await page.evaluate(() => __cd.deck.playing), 'and the song goes on');

    // the two small keys on the front of the player itself
    await page.evaluate(() => { __cd.press('shuffle'); __cd.press('repeat'); });
    assert.deepEqual(await keys(a), ['true', 'Repeat: the disc']);
    assert.ok(await page.evaluate(() => __cd.player.hits.some((h) => h.userData.key === 'shuffle') && __cd.player.hits.some((h) => h.userData.key === 'repeat')));
    await page.reload(); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse');
    await keyboard.press('s'); // on the shelf letters are for jumping
    await kid(a);
    assert.deepEqual(await keys(a), ['true', 'Repeat: the disc']);
    await page.click('#eject'); await a.view('browse');
    assert.deepEqual(await kept(a), { shuffle: true, repeat: 'disc' });
  }),
  it('a shuffled disc plays every song once, each meeting the next, and then is over', async ({ s, on }) => {
    const ada = await record(s, 5, 4), a = await start(on, ada, { first: left(true) });
    await watch(a);
    await a.page.waitForFunction(() => document.querySelector('#t-note').textContent.startsWith('End of disc'), null, { timeout: 40_000 });
    const heard = await went(a);
    assert.deepEqual([...heard].sort(), [0, 1, 2, 3, 4]);
    assert.ok((await a.page.evaluate(() => window.held)).every((s) => s > 0.3), 'none of them with a hole before it');
    const all = await until(async () => { const r = await ada.all(); return r.songs.length === 5 && r; });
    assert.deepEqual(all.songs.map((x) => x.plays), [1, 1, 1, 1, 1]);
    assert.deepEqual(await places(a), [], 'heard to its end');
  }),
  it('a song on repeat meets itself without a hole, and each time counts', async ({ s, on }) => {
    const ada = await record(s, 3, 4), a = await start(on, ada);
    await a.page.keyboard.press('r'); await a.page.keyboard.press('r');
    await a.page.evaluate(() => { window.times = []; let was = __cd.deck.el; __cd.deck.addEventListener('playing', () => { if (__cd.deck.el !== was) times.push([__cd.S.track, __cd.deck.el.lag > 0.3]); was = __cd.deck.el; }); });
    await a.page.waitForFunction(() => times.length >= 3, null, { timeout: 30_000 });
    assert.deepEqual(await a.page.evaluate(() => times.slice(0, 3)), [[0, true], [0, true], [0, true]]);
    const all = await until(async () => { const r = await ada.all(); return r.songs[0]?.plays >= 3 && r; });
    assert.deepEqual(all.songs.map((x) => x.pick.title), ['Part 1']);
    // another one is chosen, and then that is repeated; and next goes on to the one after
    await playAt(a, 2); await nearly(a, 3); await a.page.waitForTimeout(3500);
    assert.equal((await now(a)).n, 2);
    await a.page.click('#next'); await track(a, 0);
    await a.page.click('#prev'); await track(a, 2);
  }),
  it('a disc on repeat goes round, shuffled or not', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 4), { first: left(false, 'disc') });
    await watch(a);
    await a.page.waitForFunction(() => went.length >= 5, null, { timeout: 30_000 });
    const straight = await went(a);
    assert.deepEqual(straight.slice(0, 5), [0, 1, 2, 0, 1]);
    await a.page.keyboard.press('s');
    await watch(a);
    await a.page.waitForFunction(() => went.length >= 6, null, { timeout: 30_000 });
    const mixed = await went(a);
    assert.equal(new Set(mixed.slice(0, 3)).size, 3, `${mixed}`);
    assert.equal(new Set(mixed.slice(3, 6)).size, 3, `${mixed}`);
    assert.notEqual(mixed[2], mixed[3], 'a new round doesn’t begin with the song that just ended');
    assert.equal(await a.page.textContent('#t-note'), '');
  }),
  it('back is the song that was heard before, a chosen one keeps the rest to come, and off goes on in order', async ({ on, s }) => {
    s.yt.lasting(120);
    const a = await on(), { page } = a;
    await kid(a);
    const songs = await page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks.length);
    await playAt(a, 3);
    await page.keyboard.press('s');
    assert.equal((await now(a)).n, 3, 'turning it on keeps the song');
    const heard = [3];
    const step = async (key) => { const was = (await now(a)).n; await page.click(key); await page.waitForFunction((w) => __cd.S.track !== w && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, was); return (await now(a)).n; };
    for (let i = 0; i < 3; i++) heard.push(await step('#next'));
    assert.equal(await step('#prev'), heard[2]);
    assert.equal(await step('#prev'), heard[1]);
    assert.equal(await step('#next'), heard[2], 'forward again is the same way');
    assert.equal(await step('#next'), heard[3]);
    await page.evaluate(() => { __cd.deck.el.currentTime = 10; }); await page.click('#prev'); await page.waitForFunction(() => __cd.deck.el.currentTime < 3);
    assert.equal((await now(a)).n, heard[3], 'some way into a song, back is its beginning');
    // one that hasn't been played is chosen: all the others still come, once each
    const free = [...Array(songs).keys()].find((n) => !heard.includes(n));
    await page.locator('#tracks li > button:first-child').nth(free).click(); await track(a, free); heard.push(free);
    while (heard.length < songs) heard.push(await step('#next'));
    assert.deepEqual([...heard].sort((x, y) => x - y), [...Array(songs).keys()]);
    // off: it goes on from this song in the order of the disc
    await playAt(a, 6);
    await page.keyboard.press('s'); assert.equal((await now(a)).n, 6);
    assert.equal(await step('#next'), 7);
    assert.equal(await step('#prev'), 6);
    // the keys wrap around as ever
    await playAt(a, 0); await page.click('#prev'); await track(a, songs - 1);
  }),
  it('a change while the next song waits, or has begun, is followed', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6)), { page } = a;
    await nearly(a, 5); await waiting(a);
    await page.keyboard.press('r'); await page.keyboard.press('r'); // this one again instead
    await watch(a);
    await page.waitForFunction(() => __cd.deck.el === __cd.deck.els[1] && __cd.deck.playing && __cd.deck.el.currentTime > 0.1);
    assert.deepEqual([(await now(a)).n, await a.title()], [0, 'Part 1']);
    // once the next has begun, held back, and then the choice is changed
    await nearly(a, 3); await begun(a);
    await page.keyboard.press('r'); // off: the next one
    await track(a, 1);
    // the one before is left to end by itself, and may be a few milliseconds from it
    assert.equal(await page.evaluate(() => __cd.deck.els.filter((e) => !e.paused && (e === __cd.deck.el || e.duration - e.currentTime > 0.3)).length), 1);
    await page.waitForFunction(() => __cd.deck.els.filter((e) => !e.paused).length === 1);
    // and at the last song, where off means the end
    await page.keyboard.press('r'); await playAt(a, 2); await nearly(a, 3); await begun(a);
    await page.keyboard.press('r'); await page.keyboard.press('r');
    await a.noted('End of disc'); await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => [__cd.deck.playing, __cd.deck.els.filter((e) => !e.paused).length, __cd.S.track]), [false, 0, 2]);
  }),
  // A song that met the one before is held back, so its element is over while some of it is still to be heard.
  it('a key pressed while the end of a song is heard out doesn’t leave the player stranded', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await track(a, 1);
    await a.page.waitForFunction(() => { if (!__cd.deck.el.ended) return false; __cd.press('repeat'); __cd.press('repeat'); return true; }, null, { polling: 5 });
    await track(a, 1); // this one again, as that is what was asked for
    await a.page.waitForFunction(() => __cd.deck.el.currentTime < 3);
    assert.equal(await a.page.evaluate(() => __cd.deck.playing), true);
  }),
  it('a shuffled disc goes on where it was, and every song still comes once', async ({ s, on }) => {
    s.yt.lasting(120);
    const a = await on({ as: await s.member('Ada'), first: left(true) }), { page } = a;
    await kid(a);
    const heard = [(await now(a)).n];
    for (let i = 0; i < 3; i++) { await page.click('#next'); await page.waitForFunction((was) => __cd.S.track !== was && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, heard.at(-1)); heard.push((await now(a)).n); }
    await page.evaluate(() => { __cd.deck.el.currentTime = 40; }); await page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 40);
    await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing);
    await page.reload(); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse');
    await kid(a);
    const { n, at } = await now(a);
    assert.ok(n === heard[3] && at >= 40 && at < 50, `${n} ${at}`);
    await a.noted('Going on where you left off');
    await page.evaluate(() => { __cd.deck.el.currentTime = 0; }); await page.click('#prev');
    await track(a, heard[2]);
    await page.click('#next'); await track(a, heard[3]);
    const songs = await page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks.length);
    while (heard.length < songs) { await page.click('#next'); await page.waitForFunction((was) => __cd.S.track !== was, heard.at(-1)); heard.push((await now(a)).n); await a.playing(); }
    assert.deepEqual([...heard].sort((x, y) => x - y), [...Array(songs).keys()]);
    // and ejected, it begins anew
    await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy);
    assert.deepEqual(await places(a), []);
  }),
  it('a disc on repeat where nothing plays stops, and says so', async ({ s, on }) => {
    s.yt.silent = true;
    const a = await on({ first: left(false, 'disc') }), asked = [];
    a.page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/stream/') && !u.searchParams.has('preload')) asked.push(u.pathname); });
    await a.page.click('#load'); await a.view('playing');
    await a.noted('YouTube isn’t giving us audio right now');
    const tries = asked.length;
    await a.page.waitForTimeout(3000);
    assert.equal(asked.length, tries);
    assert.equal(await a.page.evaluate(() => __cd.deck.playing), false);
  }),
  it('without the server, a shuffled disc on repeat goes round what is here', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_oddone'); // four songs, of which the last two never come to the device
    s.yt.refused.add('interlude02'); s.yt.refused.add('longsong000');
    const a = await on({ as: ada, at: '/album/MPREb_oddone', first: left(true, 'disc') }), { page } = a;
    const c = await cable(a);
    await press(a, 'Keep on this device'); await line(a, '2 of 4 songs came');
    await gone(a, c);
    await press(a, 'Play disc'); await a.view('playing'); await a.playing();
    const heard = [(await now(a)).n];
    for (let i = 0; i < 5; i++) {
      const was = heard.at(-1);
      await nearly(a, 1); await page.waitForFunction((was) => __cd.S.track !== was && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, was, { timeout: 30_000 });
      heard.push((await now(a)).n);
    }
    assert.ok(heard.every((n) => n < 2), `${heard}`);
    assert.ok(heard.every((n, i) => !i || n !== heard[i - 1]), `${heard}`);
  }),
  it('with repeat on this song, one that won’t play isn’t traded for another', async ({ s, on }) => {
    const a = await on({ first: left(false, 'one') });
    for (const id of await a.page.evaluate(() => __cd.catalog[0].tracks[0].yt)) s.yt.refused.add(id);
    await a.page.click('#load'); await a.view('playing');
    await a.noted('This track won’t play here. Choose another track or disc.');
    await a.page.waitForTimeout(2500);
    assert.equal((await now(a)).n, 0);
  }),
  it('the mini player has both keys, and says what they changed', async ({ s, on }) => {
    s.yt.lasting(120);
    const shell = () => { window.__TAURI_INTERNALS__ = { invoke: async () => true, transformCallback: () => 1, unregisterCallback: () => {} }; };
    const a = await on({ as: await s.member('Ada'), first: shell }), { page } = a;
    await kid(a);
    await page.click('#shrink');
    const mini = page.locator('#mini-player');
    await mini.getByRole('button', { name: 'Shuffle' }).click();
    assert.equal(await mini.getByRole('button', { name: 'Shuffle' }).getAttribute('aria-pressed'), 'true');
    await mini.getByRole('status').filter({ hasText: 'Shuffle on' }).waitFor();
    await page.keyboard.press('r');
    await mini.getByRole('button', { name: 'Repeat: the disc' }).waitFor();
    await page.keyboard.press('s');
    await mini.getByRole('status').filter({ hasText: 'Shuffle off' }).waitFor();
  }),
], 180_000);
