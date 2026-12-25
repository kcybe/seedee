// One song after another without a hole between them, and everything somebody can do in the moment where they meet.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { suite } from './device.js';
import { collection, press, somebody, until } from './steps.js';

const RATE = 48_000, HZ = 443.3, LOUD = 0.5;
// One unbroken tone, cut into songs: song `n` of `long` seconds each. None begins where a wave does.
function tone(n, long) {
  const frames = RATE * long, b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(32767 * LOUD * Math.sin((2 * Math.PI * HZ * (n * frames + i)) / RATE)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
// A record of somebody's own, on their shelf, of these pieces of the tone. Its songs are called after `word`.
async function cut(s, ada, album, word, pieces, long) {
  let id;
  for (const [i, n] of pieces.entries()) {
    const body = await songFile({ artist: 'Tone', album, title: `${word} ${i + 1}`, trackNumber: i + 1, sound: tone(n, long) });
    const r = await fetch(`${s.url}/api/music?name=${album}${i + 1}.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body });
    ({ id } = await r.json());
  }
  await collection(s, ada.person, id);
  return id;
}
// Somebody whose own record it is, on the server `s`.
async function record(s, songs, long) {
  const ada = await somebody(s);
  return { ...ada, id: await cut(s, ada, 'Unbroken', 'Part', [...Array(songs).keys()], long) };
}
const start = async (on, { person, id }, how) => { const a = await on({ as: person, at: `/album/${id}`, ...how }); await press(a, 'Play disc'); await a.view('playing'); await a.playing(); return a; };

// Somebody’s record of four songs, the first three of them loved, which puts them on the disc of loved songs in their order.
async function loved(s) {
  const ada = await record(s, 4, 8), me = s.call.as(ada.person), { data } = await me('/api/shelf', { method: 'POST', body: { id: ada.id } });
  const songs = data.album.tracks.map((t) => ({ by: 'Tone', title: t.title, yt: t.yt })), from = (t) => ({ disc: ada.id, song: t.yt[0], title: t.title });
  let disc;
  for (const n of [2, 1, 0]) ({ data: { disc } } = await me('/api/loved', { method: 'POST', body: from(songs[n]) }));
  return { person: ada.person, id: disc.id, songs: songs.map((t) => [t, from(t)]) };
}
// Takes the third song off a burned disc just as the second one is over for its element, while the end of it is
// still to be heard and the third has been started to meet it.
async function takenAtTheEnd(s, on, songs) {
  const ada = await record(s, songs, 8), me = s.call.as(ada.person), { data } = await me('/api/shelf', { method: 'POST', body: { id: ada.id } });
  const from = (t) => ({ disc: ada.id, song: t.yt[0] });
  let { data: disc } = await me('/api/discs', { method: 'POST', body: { name: 'Road', from: from(data.album.tracks[0]), day: '2026-01-01' } });
  for (const t of data.album.tracks.slice(1)) ({ data: disc } = await me(`/api/discs/${encodeURIComponent(disc.id)}/songs`, { method: 'POST', body: from(t) }));
  const a = await start(on, { person: ada.person, id: encodeURIComponent(disc.id) }), { page } = a;
  await nearly(a, 3); await track(a, 1);
  const { data: shorter } = await me(`/api/discs/${encodeURIComponent(disc.id)}/songs/${encodeURIComponent(disc.tracks[2].yt[0])}`, { method: 'DELETE' });
  await page.evaluate((shorter) => {
    const el = __cd.deck.el;
    el.addEventListener('ended', () => { window.was = [el.lag > 0.3, __cd.deck.els.some((e) => e !== el && !e.paused)]; __cd.collection.put(shorter); }, { once: true });
  }, shorter);
  await page.waitForFunction(() => window.was, null, { timeout: 30_000 });
  assert.deepEqual(await page.evaluate(() => was), [true, true], 'its end was still to be heard, and the next one had begun');
  return a;
}
// a heart put on a song or taken away, as the button does it
const heart = (a, [song, from], on) => a.page.evaluate(([song, from, on]) => __cd.collection.loveSong(song, from, on), [song, from, on]);
const listed = () => __cd.collection.lovedDisc.tracks.map((t) => t.title);
// Writes down what comes out of the player, from here on.
const listen = (a) => a.page.evaluate(async () => {
  const { ctx, an } = __cd.deck, got = window.got = [], code = 'registerProcessor("tap", class extends AudioWorkletProcessor { process([[x]]) { this.port.postMessage(x ? x.slice() : new Float32Array(128)); return true; } });';
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap');
  tap.port.onmessage = (e) => got.push(e.data); an.connect(tap).connect(ctx.destination);
});
// Where it is not the one tone: for each such place, how many milliseconds of it. A pure tone follows from its last two samples; a hole or two songs at once don't.
const broken = (a) => a.page.evaluate((hz) => {
  const x = new Float32Array(got.length * 128), rate = __cd.deck.ctx.sampleRate, k = 2 * Math.cos((2 * Math.PI * hz) / rate), places = [];
  got.forEach((part, i) => x.set(part, i * 128));
  let end = x.length - 1; while (end && Math.abs(x[end]) < 0.01) end--;
  for (let i = 2; i < end - 100; i++) {
    if (Math.abs(x[i] - k * x[i - 1] + x[i - 2]) < 0.01) continue;
    const last = places.at(-1);
    if (last && i - last[1] < rate / 2) last[1] = i; else places.push([i, i]);
  }
  return { seconds: end / rate, places: places.map(([from, to]) => ((to - from) / rate) * 1000) };
}, HZ);

// The element that isn't heard, and whether it has begun
const spare = () => __cd.deck.els.find((e) => e !== __cd.deck.el);
const begun = (a) => a.page.waitForFunction(`(${spare})() && !(${spare})().paused`, null, { polling: 5 });
// Until it holds the next song, all of it. The silence it was primed with doesn't count.
const waiting = (a) => a.page.waitForFunction(`((e) => e.readyState === 4 && e.src.startsWith('http'))((${spare})())`);
// Takes the song to so many seconds before its end, once it is there to be taken.
const nearly = (a, left) => a.page.evaluate((left) => { __cd.deck.el.currentTime = __cd.deck.el.duration - left; }, left);
const state = (a) => a.page.evaluate(() => ({ track: __cd.S.track, on: __cd.deck.on, at: __cd.deck.el.currentTime, both: __cd.deck.els.map((e) => e.paused) }));
const track = (a, n) => a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n);

suite('one song after another', (it) => [
  it('the songs of a record meet without a hole, and each counts once', async ({ s, on }) => {
    const ada = await record(s, 6, 4), a = await start(on, ada);
    await listen(a);
    await a.page.waitForFunction(() => document.querySelector('#t-note').textContent.startsWith('End of disc'), null, { timeout: 40_000 });
    await a.page.waitForFunction(() => !__cd.deck.playing);
    assert.equal((await state(a)).track, 5);
    assert.ok(await a.page.evaluate(() => __cd.deck.el.duration - __cd.deck.place < 0.05), 'and the clock got to the end of it');
    const { places, seconds } = await broken(a), sorted = places.toSorted((x, y) => x - y), why = places.map((ms) => ms.toFixed(1)).join(', ');
    assert.ok(places.length <= 5, `five joins: ${why}`);
    assert.ok(seconds > 22 && seconds < 24.2, `${seconds} s of sound`);
    // on a quiet computer each is under a millisecond; this leaves room for a busy one
    assert.ok((sorted[places.length >> 1] ?? 0) < 20 && (sorted.at(-1) ?? 0) < 80, `milliseconds at each join: ${why}`);
    const heard = await until(async () => { const r = await ada.all(); return r.songs.length === 6 && r; });
    assert.deepEqual(heard.songs.map((x) => [x.pick.title, x.plays]).sort(), Array.from({ length: 6 }, (_, n) => [`Part ${n + 1}`, 1]));
    for (const x of heard.songs) assert.ok(x.ms > 3000 && x.ms <= 4000, `${x.pick.title}: ${x.ms}`);
  }),
  it('a song from another record, in line, is met on both sides', async ({ s, on }) => {
    // the disc in the player has the first and the third piece of the tone, and the record from elsewhere the one between
    const ada = await somebody(s), id = await cut(s, ada, 'Unbroken', 'Part', [0, 2], 8);
    await cut(s, ada, 'Elsewhere', 'Between', [1], 8);
    const a = await start(on, { ...ada, id }), { page } = a;
    await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); // there is no hurry while it is found
    await page.click('#back'); await a.view('browse');
    await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.locator('a.tile', { hasText: 'Elsewhere' }).first().click();
    await page.getByRole('button', { name: 'Put Between 1 in line' }).click(); await page.locator('.picker').getByRole('button', { name: 'Play next' }).click();
    await page.click('#store-close'); await a.closed(); await page.click('#mini'); await a.view('playing');
    await page.evaluate(() => { window.went = []; __cd.deck.addEventListener('playing', () => went.push(document.querySelector('#t-title').textContent)); });
    await page.click('#play'); await a.playing(); await page.waitForTimeout(500); await listen(a);
    await page.waitForFunction(() => document.querySelector('#t-note').textContent.startsWith('End of disc'), null, { timeout: 40_000 });
    await page.waitForFunction(() => !__cd.deck.playing);
    const { places, seconds } = await broken(a), why = places.map((ms) => ms.toFixed(1)).join(', ');
    assert.deepEqual((await page.evaluate(() => went)).filter((t, i, all) => t !== all[i - 1]), ['Part 1', 'Between 1', 'Part 2']);
    assert.ok(seconds > 18 && seconds < 24.2, `${seconds} s of sound`);
    assert.ok(places.length <= 2 && places.every((ms) => ms < 80), `milliseconds at each join: ${why}`);
  }),
  it('a burned disc goes on when its next song is taken off while the end of this one still sounds', async ({ s, on }) => {
    const a = await takenAtTheEnd(s, on, 4);
    await track(a, 2);
    assert.equal(await a.title(), 'Part 4');
  }),
  it('and it ends there when that was the last one', async ({ s, on }) => {
    const a = await takenAtTheEnd(s, on, 3);
    await a.noted('End of disc');
    await a.page.waitForFunction(() => !__cd.deck.playing);
  }),
  it('what the player says and shows goes over to the next song as it is heard', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await a.page.evaluate(() => { window.seen = []; const look = () => { seen.push([__cd.S.track, navigator.mediaSession.metadata?.title, navigator.mediaSession.playbackState, document.querySelector('#t-note').textContent, __cd.deck.el.duration]); }; __cd.deck.addEventListener('state', look); __cd.deck.addEventListener('playing', () => queueMicrotask(look)); });
    await nearly(a, 3); await track(a, 1);
    assert.equal(await a.title(), 'Part 2');
    await a.page.waitForFunction(() => navigator.mediaSession.metadata?.title === 'Part 2' && document.querySelector('#t-end').textContent === '0:06');
    assert.deepEqual(await a.page.evaluate(() => seen.filter(([n, , state, note]) => n === 1 && (state !== 'playing' || note))), []);
    assert.equal(await a.page.evaluate(() => __cd.deck.el === __cd.deck.els[1] && !__cd.deck.el.paused), true, 'it was ready and waiting');
  }),
  it('a song that follows by itself is remembered as the place in the disc', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await track(a, 1); await a.page.waitForTimeout(500);
    await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing);
    const [n, at, place] = await a.page.evaluate(() => { const [p] = Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}')); return [p?.n, p?.at, __cd.deck.place]; });
    assert.deepEqual([n, at], [1, Math.floor(place)]);
  }),
  it('the next song isn’t fetched until this one is nearly over', async ({ s, on }) => {
    s.yt.lasting(600);
    const a = await on(), asked = [];
    a.page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/stream/') && !u.searchParams.has('preload')) asked.push(u.pathname); });
    await a.page.click('#load'); await a.view('playing'); await a.playing(); await a.page.waitForTimeout(1500);
    assert.equal(new Set(asked).size, 1, 'somebody who skips costs nothing');
    await nearly(a, 40); await a.page.waitForTimeout(1000);
    assert.equal(new Set(asked).size, 1);
    await nearly(a, 20); await until(() => new Set(asked).size === 2);
    assert.equal(await a.page.evaluate(() => __cd.deck.playing), true);
  }),
  it('a next song that won’t come leaves this one alone, and is tried as before', async ({ s, on }) => {
    const a = await on();
    const [first, second] = await a.page.evaluate(() => __cd.catalog[0].tracks[1].yt);
    s.yt.refused.add(first);
    let tried = 0;
    a.page.on('request', (r) => { if (r.url().includes(`/api/stream/${first}`) && !r.url().includes('preload')) tried++; });
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    await a.page.evaluate(() => { window.stops = 0; for (const e of ['pause', 'emptied', 'error', 'waiting']) __cd.deck.el.addEventListener(e, () => { if (__cd.S.track === 0 && !__cd.deck.el.ended) stops++; }); });
    await until(() => tried); await a.page.waitForTimeout(1000);
    assert.deepEqual([await a.page.evaluate(() => [stops, __cd.deck.playing, __cd.S.track, document.querySelector('#t-note').textContent]), tried], [[0, true, 0, ''], 1], 'once, and nothing is made of it');
    await track(a, 1);
    assert.equal(await a.upload(), second); await a.noted('');
  }),
  it('a pause just as they meet holds both, and play goes on from there', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await begun(a);
    await a.page.click('#play'); await a.page.waitForTimeout(600);
    const was = await state(a);
    assert.deepEqual([was.on, was.both], [false, [true, true]]);
    await a.page.waitForTimeout(600);
    assert.deepEqual(await state(a), was, 'it stays that way');
    await a.page.click('#play'); await track(a, 1);
    assert.equal(await a.title(), 'Part 2');
  }),
  it('a jump back from the last second stays on the song, which meets the next one later', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await begun(a);
    await nearly(a, 4); await a.page.waitForTimeout(500);
    assert.deepEqual(await a.page.evaluate(() => [__cd.S.track, __cd.deck.playing, __cd.deck.els.find((e) => e !== __cd.deck.el).paused, __cd.deck.els.find((e) => e !== __cd.deck.el).currentTime]), [0, true, true, 0]);
    await track(a, 1);
  }),
  it('a jump back when the element has ended, with some of the song still to be heard, plays on', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 6));
    await nearly(a, 3); await track(a, 1); // the last one, and held back, as it met the one before
    await a.page.waitForFunction(() => { const { el } = __cd.deck; if (!el.ended) return false; el.currentTime = 1; return true; }, null, { polling: 5 });
    await a.page.waitForTimeout(1500);
    const { track: n, on: playing, at, both } = await state(a);
    assert.deepEqual([n, playing, both.filter((p) => !p).length, await a.page.evaluate(() => [__cd.deck.playing, document.querySelector('#t-note').textContent])], [1, true, 1, [true, '']]);
    assert.ok(at > 1.5 && at < 4, `${at}`);
  }),
  it('a skip or another track just as they meet goes where it was asked to', async ({ s, on }) => {
    const a = await start(on, await record(s, 4, 6));
    await nearly(a, 3); await begun(a);
    await a.page.click('#next'); await track(a, 1);
    assert.ok((await state(a)).at < 3, 'from its beginning');
    await nearly(a, 3); await begun(a);
    await a.page.locator('#tracks li > button:first-child').nth(3).click(); await track(a, 3);
    await a.page.waitForTimeout(500);
    assert.deepEqual(await a.page.evaluate(() => [__cd.S.track, __cd.deck.els.filter((e) => !e.paused).length, __cd.deck.el.duration]), [3, 1, 6]);
  }),
  it('a disc that is ejected just as they meet is quiet', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await begun(a);
    await a.page.click('#eject'); await a.view('browse');
    await a.page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null);
    assert.deepEqual(await a.page.evaluate(() => [__cd.deck.els.map((e) => [e.paused, e.getAttribute('src')]), __cd.deck.playing]), [[[true, null], [true, null]], false]);
  }),
  it('a burned disc that is changed just as they meet goes on with what follows now', async ({ s, on }) => {
    const ada = await record(s, 3, 6), me = s.call.as(ada.person), { data } = await me('/api/shelf', { method: 'POST', body: { id: ada.id } });
    let disc;
    for (const t of data.album.tracks) {
      const from = { disc: ada.id, song: t.yt[0] };
      disc = (await me(disc ? `/api/discs/${encodeURIComponent(disc.id)}/songs` : '/api/discs', { method: 'POST', body: disc ? from : { name: 'Road', from, day: '2026-01-02' } })).data;
    }
    const a = await start(on, { person: ada.person, id: disc.id });
    await a.page.evaluate(() => { window.seen = []; __cd.deck.addEventListener('playing', () => queueMicrotask(() => seen.push(navigator.mediaSession.metadata?.title, __cd.S.playing.title))); });
    await nearly(a, 3);
    // the second song is taken off while it is already on its way
    await a.page.waitForFunction((id) => {
      if (__cd.deck.els.find((e) => e !== __cd.deck.el).paused) return false;
      const disc = __cd.collection.discs.find((d) => d.id === id);
      __cd.collection.put({ ...disc, tracks: disc.tracks.toSpliced(1, 1) });
      return true;
    }, disc.id, { polling: 5 });
    await track(a, 1);
    assert.equal(await a.title(), 'Part 3');
    assert.deepEqual(await a.page.evaluate(() => [seen.includes('Part 2'), __cd.deck.els.filter((e) => !e.paused).length]), [false, 1]);
  }),
  it('a last song that is taken off the disc while it waits is not started', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 8));
    await a.page.evaluate(() => { window.begun = []; const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el) begun.push(this.currentSrc); return play.call(this); }; });
    await nearly(a, 6);
    await waiting(a);
    // as if it had been burned, and somebody took the second song off meanwhile
    await a.page.evaluate(() => { const disc = __cd.catalog[__cd.S.loaded]; disc.tracks = disc.tracks.slice(0, 1); __cd.collection.dispatchEvent(new CustomEvent('edit', { detail: { album: disc, before: [...disc.tracks] } })); });
    await a.page.waitForFunction(() => document.querySelector('#t-note').textContent.startsWith('End of disc'));
    assert.deepEqual(await a.page.evaluate(() => [begun, __cd.deck.playing]), [[], false]);
  }),
  it('hearts that change the next song while it waits are followed', async ({ s, on }) => {
    const ada = await loved(s), a = await start(on, ada);
    await a.page.evaluate(() => { window.seen = []; __cd.deck.addEventListener('playing', () => queueMicrotask(() => seen.push(__cd.S.playing.title))); });
    await nearly(a, 6); await waiting(a);
    await heart(a, ada.songs[3], true); await heart(a, ada.songs[1], false);
    assert.deepEqual(await a.page.evaluate(listed), ['Part 4', 'Part 1', 'Part 3']);
    await track(a, 2);
    assert.deepEqual(await a.page.evaluate(() => [__cd.S.playing.title, seen.includes('Part 2'), __cd.deck.el.lag > 0.5]), ['Part 3', false, true]);
  }),
  it('a heart put on just as they meet leaves the meeting as it was', async ({ s, on }) => {
    const ada = await loved(s), a = await start(on, ada);
    await nearly(a, 3); await begun(a);
    await heart(a, ada.songs[3], true);
    await track(a, 2); // the new one went to the front
    assert.deepEqual(await a.page.evaluate(() => [__cd.S.playing.title, __cd.deck.el.lag > 0.5]), ['Part 2', true]);
  }),
  it('a heart taken from the next song just as they meet lets the one after follow', async ({ s, on }) => {
    const ada = await loved(s), a = await start(on, ada);
    await a.page.evaluate(() => { window.seen = []; __cd.deck.addEventListener('playing', () => queueMicrotask(() => seen.push(__cd.S.playing.title))); });
    await nearly(a, 3);
    // as the disc comes back from the server, at that very moment
    await a.page.waitForFunction(() => {
      if (__cd.deck.els.find((e) => e !== __cd.deck.el).paused) return false;
      const disc = __cd.collection.lovedDisc;
      __cd.collection.put({ ...disc, tracks: disc.tracks.toSpliced(1, 1) });
      return true;
    }, null, { polling: 5 });
    await track(a, 1);
    assert.deepEqual(await a.page.evaluate(() => [__cd.S.playing.title, seen.includes('Part 2'), __cd.deck.els.filter((e) => !e.paused).length]), ['Part 3', false, 1]);
  }),
  // WebKit plays whatever played last once a hidden window is shown again (see desktop.test.js). Here it is done by hand.
  it('the element that waits is not started behind our back', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 4);
    await waiting(a);
    assert.equal(await a.page.evaluate(async () => { const e = __cd.deck.els.find((e) => e !== __cd.deck.el); await e.play().catch(() => {}); await new Promise((ok) => setTimeout(ok, 100)); return e.paused; }), true);
    await track(a, 1);
    assert.equal(await a.title(), 'Part 2');
  }),
  it('what takes the sound just as they meet gets it, and gives it back', async ({ s, on }) => {
    const a = await start(on, await record(s, 3, 6));
    await nearly(a, 3); await begun(a);
    await a.page.evaluate(async () => { window.back = (await import('/src/lib/player.ts')).hush(); });
    await a.page.waitForTimeout(1200);
    assert.deepEqual([(await state(a)).on, (await state(a)).both], [false, [true, true]]);
    await a.page.evaluate(() => window.back()); await track(a, 1);
  }),
]);

// In the Linux app a song now and then stands still: not paused, all of it there, and no sound (WebKit’s doing). Here one
// is made to, by a speed of nothing, which loading it afresh puts right.
const LINUX = () => Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/60.5 Safari/605.1.15' });
// Counts how often the element that is heard is loaded from here on.
const loads = (a) => a.page.evaluate(() => { window.loads = 0; __cd.deck.el.addEventListener('emptied', () => loads++); });
const stand = (a) => a.page.evaluate(() => { __cd.deck.el.playbackRate = 0; return __cd.deck.el.currentTime; });
const loaded = (a, n = 1) => a.page.waitForFunction((n) => window.loads === n, n);
const past = (a, s) => a.page.waitForFunction((s) => !__cd.deck.el.paused && __cd.deck.el.currentTime > s, s);
const untouched = async (a) => { await a.page.waitForTimeout(5000); assert.equal(await a.page.evaluate(() => loads), 0); };

suite('a song that stands still', (it) => [
  it('it is loaded again and goes on from where it was, and counts once', async ({ s, on }) => {
    const ada = await record(s, 2, 12), a = await start(on, ada, { first: LINUX });
    await loads(a);
    await stand(a); // a moment into it: from the beginning
    await loaded(a); await past(a, 0.5);
    assert.ok((await state(a)).at < 2.5);
    await past(a, 7); // by now it counts. Back near the beginning, so that there is enough left to count twice
    await a.page.evaluate(() => { __cd.deck.el.currentTime = 1; });
    await past(a, 1.2); await stand(a);
    await loaded(a, 2); await past(a, 6.5); // from the beginning once more, long enough to count by itself
    const was = await stand(a);
    await loaded(a, 3); await past(a, was - 1);
    const { at, on: playing } = await state(a);
    assert.ok(at > 2.5 && at < was + 2, `${was} → ${at}`);
    assert.equal(playing, true);
    await a.noted('');
    await a.page.evaluate(() => __cd.playTrack(1)); await track(a, 1); await a.page.waitForTimeout(500);
    const heard = await until(async () => { const r = await ada.all(); return r.songs.some((x) => x.pick.title === 'Part 1') && r; });
    assert.deepEqual(heard.songs.filter((x) => x.pick.title === 'Part 1').map((x) => x.plays), [1]);
  }),
  it('it is left as it is while paused, seeking, or waiting for more of the file', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 60), { first: LINUX });
    await loads(a);
    await stand(a); await a.page.click('#play');
    await untouched(a);
    await a.page.evaluate(() => { Object.defineProperty(__cd.deck.el, 'seeking', { get: () => true, configurable: true }); });
    await a.page.click('#play');
    await untouched(a);
    await a.page.evaluate(() => { const { el } = __cd.deck; delete el.seeking; Object.defineProperty(el, 'buffered', { get: () => ({ length: 1, start: () => 0, end: () => el.currentTime + 0.5 }), configurable: true }); });
    await untouched(a);
    await a.page.evaluate(() => { delete __cd.deck.el.buffered; });
    await loaded(a); await past(a, 1); // all else was as it is when it stands still
  }),
  it('one that never gets going is left alone after a few tries', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: LINUX });
    await loads(a);
    await a.page.evaluate(() => { __cd.deck.el.defaultPlaybackRate = 0; });
    await stand(a);
    await a.page.waitForFunction(() => window.loads === 3, null, { timeout: 30_000 });
    await a.page.waitForTimeout(5000);
    assert.equal(await a.page.evaluate(() => loads), 3);
  }),
  it('the next one, standing still from where the two met, is loaded again once it is the one that is heard', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 8), { first: LINUX });
    await nearly(a, 3); await begun(a);
    await a.page.evaluate(() => { const el = __cd.deck.els.find((e) => e !== __cd.deck.el); window.loads = 0; el.playbackRate = 0; el.addEventListener('emptied', () => loads++); });
    await track(a, 1); await loaded(a); await past(a, 1);
    assert.deepEqual([await a.title(), await a.page.evaluate(() => [__cd.deck.playing, __cd.deck.el.lag])], ['Part 2', [true, 0]]);
  }),
  // It also says now and then that it can't play a kept song, before it has read any of it. Here it is made to say so.
  it('a kept one it refuses before reading any of it is loaded again, three times at most', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: LINUX });
    const cured = await a.page.evaluate(async () => {
      const { deck } = __cd, { el } = deck;
      window.fails = 0; window.tries = 0;
      deck.addEventListener('fail', () => fails++);
      const kept = URL.createObjectURL(await (await fetch(el.src)).blob());
      deck.cue(kept, 5); deck.play();
      el.addEventListener('loadstart', () => tries++);
      Object.defineProperty(el, 'error', { get: () => ({ code: 4 }), configurable: true });
      el.dispatchEvent(new Event('error'));
      delete el.error;
      return kept;
    });
    await past(a, 5.5);
    assert.deepEqual(await a.page.evaluate(() => [fails, __cd.deck.el.src]), [0, cured]);
    // one that really is broken is told of as before, after the third time
    await a.page.evaluate(() => { tries = 0; __cd.deck.cue(URL.createObjectURL(new Blob(['nothing to hear'], { type: 'audio/mpeg' }))); __cd.deck.play(); });
    await a.page.waitForFunction(() => window.fails === 1);
    await a.page.waitForTimeout(500);
    assert.deepEqual(await a.page.evaluate(() => [fails, tries]), [1, 4]);
  }),
  it('other browsers can have a good reason to stand still, and are left to it', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30));
    await loads(a); await stand(a);
    await untouched(a);
  }),
]);

// It also now and then says, right after a jump, that the song has run to its end, while it plays on from where it went.
// Here it is made to say so: for one look it is at its end.
const ranOff = (a) => a.page.evaluate(async () => {
  const { el } = __cd.deck;
  el.currentTime = 10; await new Promise((ok) => el.addEventListener('seeked', ok, { once: true }));
  Object.defineProperty(el, 'currentTime', { configurable: true, get: () => { delete el.currentTime; return el.duration; } });
  el.dispatchEvent(new Event('ended'));
});

suite('a jump that runs to the end', (it) => [
  it('the song is loaded again where it would be, three times at most', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 30), { first: LINUX });
    await past(a, 1); await loads(a);
    for (const time of [1, 2, 3]) {
      await ranOff(a); await loaded(a, time); await past(a, 10.5);
      const { track: n, on: playing, at } = await state(a);
      assert.deepEqual([n, playing, at < 13], [0, true, true], `${at}`);
    }
    await ranOff(a); await track(a, 1); // after that it is taken at its word
  }),
  it('one that does end soon after a jump is not', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 12), { first: LINUX });
    await past(a, 1); await loads(a);
    await nearly(a, 3); await track(a, 1);
    assert.equal(await a.page.evaluate(() => loads), 0);
  }),
  it('a second jump, far ahead, soon after a first is not', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 60), { first: LINUX });
    await past(a, 1); await loads(a);
    const at = await a.page.evaluate(async () => {
      const { el } = __cd.deck, sought = () => new Promise((ok) => el.addEventListener('seeked', ok, { once: true }));
      el.currentTime = 10; await sought();
      el.currentTime = 40; el.dispatchEvent(new Event('timeupdate')); // one that was on its way, ahead of 'seeking'
      await sought(); return el.currentTime;
    });
    assert.deepEqual([await a.page.evaluate(() => loads), at >= 40], [0, true], `${at}`);
  }),
  it('nor is another song that goes on from its own place soon after a jump', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 60), { first: LINUX });
    await past(a, 1);
    const at = await a.page.evaluate(async () => {
      const { deck } = __cd, { el } = deck;
      el.currentTime = 5; await new Promise((ok) => el.addEventListener('seeked', ok, { once: true }));
      deck.cue(`${el.src}&again`, 30); el.dispatchEvent(new Event('timeupdate')); // one that was on its way, ahead of 'loadstart'
      await deck.play(); await new Promise((ok) => setTimeout(ok, 1500)); return el.currentTime;
    });
    assert.ok(at >= 30, `${at}`);
  }),
]);

// In the Linux app a song that begins anew, or somewhere else, is left out of the audio graph for a moment, so that its two
// sides stay together (audio.js). Here is written down what takes an element's sound is connected and disconnected, and when.
const TAPPED = () => {
  window.taps = [];
  for (const how of ['connect', 'disconnect']) {
    const was = AudioNode.prototype[how];
    AudioNode.prototype[how] = function (...to) {
      if (this instanceof MediaElementAudioSourceNode) taps.push({ how, el: this.mediaElement, when: performance.now() });
      return was.apply(this, to);
    };
  }
};
// How the element that is heard is connected once it has gone on at `from`, and what happened to it since `since`.
const tapped = (a, since) => a.page.evaluate((since) => {
  const { el } = __cd.deck;
  return taps.filter((t) => t.el === el && t.when > since).map((t) => [t.how, Math.round(t.when - since)]);
}, since);
const heard = (a) => a.page.waitForFunction(() => { const d = new Float32Array(1024); __cd.deck.an.getFloatTimeDomainData(d); return d.some((v) => Math.abs(v) > 0.02); });

suite('the two sides of a song', (it) => [
  it('on Linux it is connected a moment after it goes, when it starts and after a jump', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: `(${LINUX})(); (${TAPPED})()` });
    await past(a, 1); await heard(a);
    const first = await tapped(a, 0);
    assert.equal(first.at(-1)[0], 'connect');
    assert.equal(first.at(-2)[0], 'disconnect');
    const jumped = await a.page.evaluate(() => { const now = performance.now(); __cd.deck.el.currentTime = 15; return now; });
    await past(a, 16); await heard(a);
    const after = await tapped(a, jumped);
    assert.deepEqual(after.map(([how]) => how), ['disconnect', 'connect']);
    assert.ok(after[1][1] - after[0][1] >= 80, `${after[1][1] - after[0][1]} ms`);
  }),
  it('one that is loaded again because it stands still is connected again', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: `(${LINUX})(); (${TAPPED})()` });
    await past(a, 1); await heard(a); await loads(a);
    const stood = await a.page.evaluate(() => performance.now()), was = await stand(a);
    await loaded(a); await past(a, was + 0.5); await heard(a);
    assert.deepEqual((await tapped(a, stood)).map(([how]) => how), ['disconnect', 'connect']);
  }),
  it('other browsers are left as they are', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: TAPPED });
    await past(a, 1); await heard(a);
    await a.page.evaluate(() => { __cd.deck.el.currentTime = 15; });
    await past(a, 16); await heard(a);
    assert.deepEqual(await a.page.evaluate(() => taps.filter((t) => t.how === 'disconnect').length), 0);
  }),
]);

// In the Linux app, on some versions of WebKit, an element that has waited without ever playing is as late as it waited. So
// one that has waited is loaded anew as it is told to play (audio.js). Here is counted how often an element is loaded.
const watched = (a) => a.page.evaluate(() => {
  window.anew = 0;
  __cd.deck.els.find((e) => e !== __cd.deck.el).addEventListener('loadstart', () => anew++);
});
// How often the element that is heard is loaded, when the same song is cued anew at 12 s and played so long after.
const cuedAndPlayed = (a, after) => a.page.evaluate(async (after) => {
  const { deck } = __cd, { el } = deck;
  let n = 0;
  el.addEventListener('loadstart', () => n++);
  deck.pause(0);
  deck.cue(`${el.src}&again=${after}`, 12);
  await new Promise((ok) => setTimeout(ok, after));
  await deck.play();
  await new Promise((ok) => setTimeout(ok, 1500));
  return [n, el.paused, el.currentTime > 12.5 && el.currentTime < 16];
}, after);
const overTheJoin = async (a) => {
  await watched(a);
  await nearly(a, 14); await waiting(a); await a.page.waitForTimeout(1000);
  await nearly(a, 3); await track(a, 1); await past(a, 1);
  return a.page.evaluate(() => anew);
};

suite('a song that has waited', (it) => [
  it('on Linux the next one is loaded anew when its turn comes, and meets this one', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 30), { first: LINUX });
    await past(a, 1);
    assert.equal(await overTheJoin(a), 2); // made ready, then anew as it starts
    await heard(a);
  }),
  it('one that is heard and was left waiting is loaded anew as it is played, and one played at once is not', async ({ s, on }) => {
    const a = await start(on, await record(s, 1, 30), { first: LINUX });
    await past(a, 1);
    assert.deepEqual(await cuedAndPlayed(a, 1000), [2, false, true]);
    assert.deepEqual(await cuedAndPlayed(a, 0), [1, false, true]);
  }),
  it('it isn’t where the app says that PulseAudio is mended', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 30), { first: LINUX });
    await a.page.evaluate(async () => { (await import('/src/cd/audio.js')).waited.late = false; });
    await past(a, 1);
    assert.equal(await overTheJoin(a), 1);
    await nearly(a, 25);
    assert.deepEqual(await cuedAndPlayed(a, 1000), [1, false, true]);
  }),
  it('other browsers are left as they are', async ({ s, on }) => {
    const a = await start(on, await record(s, 2, 30));
    await past(a, 1);
    assert.equal(await overTheJoin(a), 1);
    await nearly(a, 25);
    assert.deepEqual(await cuedAndPlayed(a, 1000), [1, false, true]);
  }),
]);
