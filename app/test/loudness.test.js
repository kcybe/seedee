// Songs from different records are about as loud. What counts is what comes out: tones of known levels are played
// by the real app, and what it sends on is written down.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { suite } from './device.js';
import { cable, collection, gone, line, press, somebody, there, until } from './steps.js';

const RATE = 48_000;
// `long` seconds of a 1 kHz tone on both channels that goes `db` decibels under full scale. That is its loudness in LUFS too.
function tone(db, long) {
  const frames = RATE * long, b = Buffer.alloc(44 + frames * 4), high = 32767 * 10 ** (db / 20);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(high * Math.sin((2 * Math.PI * 1000 * i) / RATE)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
// Somebody's own record `album`, of songs `{ db, long, ...tags }`.
async function record(s, person, album, songs) {
  let id;
  for (const [n, { db, long = 4, ...tags }] of songs.entries()) {
    const body = await songFile({ artist: 'Tone', album, title: `${album} ${n + 1}`, trackNumber: n + 1, ...tags, sound: tone(db, long) });
    const r = await fetch(`${s.url}/api/music?name=${album}-${n + 1}.wav`, { method: 'POST', headers: { authorization: `Bearer ${person.token}`, 'content-type': 'application/octet-stream' }, body });
    ({ id } = await r.json());
  }
  await collection(s, person, id);
  return id;
}

// Writes down what the player sends on to the volume, from here on.
const listen = (a) => a.page.evaluate(async () => {
  const { ctx, an } = __cd.deck, code = 'registerProcessor("tap", class extends AudioWorkletProcessor { process([[x]]) { this.port.postMessage(x ? x.slice() : new Float32Array(128)); return true; } });';
  window.got = []; window.highest = 0;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap');
  tap.port.onmessage = ({ data }) => { got.push(data); for (const v of data) window.highest = Math.max(window.highest, Math.abs(v)); };
  an.connect(tap).connect(ctx.destination);
});
const db = (v) => Math.round(200 * Math.log10(v)) / 10;
// How high song `n` of the disc goes as it is heard, in dB under full scale. It goes by how much of it has been
// heard: its element is a second and a half further when the two songs meet, and there they overlap for a moment.
const sounds = async (a, n) => {
  await a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.place > 1.2, n, { polling: 20 });
  return db(await a.page.evaluate(() => new Promise((ok) => { got.length = 0; setTimeout(() => ok(got.reduce((top, x) => x.reduce((t, v) => Math.max(t, Math.abs(v)), top), 0)), 400); })));
};
const ended = (a) => a.page.waitForFunction(() => document.querySelector('#t-note').textContent.startsWith('End of disc') && !__cd.deck.playing, null, { timeout: 40_000 });
const begin = async (a) => { await press(a, 'Play disc'); await a.view('playing'); await a.playing(); await listen(a); };
// Plays a disc of `songs` songs from beginning to end, and says how loud each came out, and how high it ever went.
async function play(a, id, songs) {
  if (id) { await a.page.goto(new URL(`/album/${id}`, a.page.url()).href); await there(a); }
  await begin(a);
  const levels = [];
  for (let n = 0; n < songs; n++) levels.push(await sounds(a, n));
  await ended(a);
  return { levels, top: db(await a.page.evaluate(() => window.highest)) };
}
const near = (got, want, by = 0.5) => assert.ok(got.length === want.length && got.every((v, i) => Math.abs(v - want[i]) <= by), `${got.join(', ')} dB, not ${want.join(', ')}`);
const even = (a, even) => a.page.evaluate(async (even) => { await (await import('/src/lib/preferences.ts')).prefer({ even }); }, even);

suite('even loudness', (it) => [
  it('two records, a loud one and a quiet one, are about as loud once each has been heard', async ({ s, on }) => {
    const ada = await somebody(s), loud = await record(s, ada.person, 'Loud', [{ db: -6 }]), quiet = await record(s, ada.person, 'Quiet', [{ db: -30 }]);
    const a = await on({ as: ada.person, at: `/album/${loud}` });
    near([...(await play(a, null, 1)).levels, ...(await play(a, quiet, 1)).levels], [-6, -30]); // nobody knows yet: as they are
    const after = [await play(a, loud, 1), await play(a, quiet, 1)];
    near(after.flatMap((p) => p.levels), [-14, -15]); // 15 dB up is as far as it goes
    for (const p of after) assert.ok(p.top < -1, `nothing clips: ${p.top}`);
  }),

  it('a record keeps its loud and its quiet song as far apart as they were', async ({ s, on }) => {
    const ada = await somebody(s), id = await record(s, ada.person, 'Both', [{ db: -6 }, { db: -18 }]);
    const a = await on({ as: ada.person, at: `/album/${id}` });
    near((await play(a, null, 2)).levels, [-6, -18]);
    // both songs are about -8.7 LUFS together, so both go down by 5.3 dB
    near((await play(a, id, 2)).levels, [-11.3, -23.3]);
  }),

  it('what the tags say counts from the first song on, and until it is switched off', async ({ s, on }) => {
    const ada = await somebody(s), album = { replayGainAlbumGain: '-8.00 dB', replayGainAlbumPeak: '0.501' }; // the record is -10 LUFS
    const id = await record(s, ada.person, 'Tagged', [
      { db: -6, long: 7, replayGainTrackGain: '-12.00 dB', replayGainTrackPeak: '0.501', ...album },
      { db: -18, long: 5, replayGainTrackGain: '0.00 dB', replayGainTrackPeak: '0.126', ...album }]);
    const a = await on({ as: ada.person, at: `/album/${id}` });
    near((await play(a, null, 2)).levels, [-10, -22]);
    await a.page.goto(new URL(`/album/${id}`, a.page.url()).href); await there(a);
    await begin(a);
    const first = await sounds(a, 0);
    await even(a, false);
    near([first, await sounds(a, 0)], [-10, -10]); // the song that is heard stays as it is
    near([await sounds(a, 1)], [-18]); // and from the next one on they are what they are
    await even(a, true);
    near([await sounds(a, 1)], [-18]);
  }),

  // 12 seconds of a loud song and 65 of quiet ones are -12.8 LUFS together, so all go down by 1.2 dB. Whoever
  // is told about the loud one only turns the record down by 8.
  // An older server makes no list of more than 20 songs with plain commas, and an older app sends it one.
  ...['server', 'app'].map((older) => it(`a disc of more than 20 songs has one gain that goes by all of them, from its first song on, also with an older ${older}`, async ({ s, on }) => {
    const ada = await somebody(s), quiet = { db: -18, long: 3, replayGainTrackGain: '0.00 dB', replayGainTrackPeak: '0.126' };
    const id = await record(s, ada.person, 'Long', [{ db: -6, long: 12, replayGainTrackGain: '-12.00 dB', replayGainTrackPeak: '0.501' }, { ...quiet, long: 5 }, ...Array(20).fill(quiet)]);
    const a = await on({ as: ada.person, at: `/album/${id}` }), asked = [];
    await a.page.route('**/api/loudness?**', async (route) => {
      const url = route.request().url();
      asked.push(new URL(url).searchParams.get('ids').split(',').length);
      if (older === 'app') await route.fallback({ url: url.replaceAll('%2C', ',') });
      else if (url.split(',').length > 20) await route.fulfill({ json: {} });
      else await route.fallback();
    });
    await begin(a);
    const first = await sounds(a, 0);
    await a.page.waitForFunction(() => __cd.deck.place > 4); // longer than a song waits to be told
    const later = await sounds(a, 0);
    near([first, later, await sounds(a, 1)], [-7.2, -7.2, -19.2]);
    assert.deepEqual(asked.filter((n) => n > 1), [22]);
  })),

  it('on the disc of loved songs each one goes by itself, and turning up stops short of clipping', async ({ s, on }) => {
    const ada = await somebody(s), me = s.call.as(ada.person);
    const id = await record(s, ada.person, 'Mixed', [
      { db: -6, replayGainTrackGain: '-12.00 dB', replayGainTrackPeak: '0.501', replayGainAlbumGain: '-8.00 dB' },
      { db: -30, replayGainTrackGain: '12.00 dB', replayGainTrackPeak: '0.0316', replayGainAlbumGain: '-8.00 dB' },
      // says it is very quiet, and goes up to half of full scale
      { db: -6, replayGainTrackGain: '20.00 dB', replayGainTrackPeak: '0.501' }]);
    const { data: { album } } = await me('/api/shelf', { method: 'POST', body: { id } });
    let loved;
    for (const t of album.tracks.toReversed()) ({ data: { disc: loved } } = await me('/api/loved', { method: 'POST', body: { disc: id, song: t.yt[0], title: t.title } }));
    const a = await on({ as: ada.person, at: `/album/${loved.id}` });
    const { levels } = await play(a, null, 3);
    near(levels, [-14, -15, -1]);
    assert.ok(levels[2] <= -0.9, `the highest the last one went is ${levels[2]}`);
  }),

  it('a kept disc is as even without the server', async ({ s, on }) => {
    const ada = await somebody(s), id = await record(s, ada.person, 'Kept', [{ db: -6, replayGainTrackGain: '-12.00 dB', replayGainTrackPeak: '0.501' }]);
    const a = await on({ as: ada.person, at: `/album/${id}` }), c = await cable(a);
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await until(() => a.page.evaluate(() => localStorage.getItem('seedee.loudness')));
    await gone(a, c);
    near((await play(a, null, 1)).levels, [-14]);
  }),

  it('a song that follows itself is as loud the second time, and a shuffled record keeps its one gain', async ({ s, on }) => {
    const ada = await somebody(s), album = { replayGainAlbumGain: '-8.00 dB', replayGainAlbumPeak: '0.501' };
    const id = await record(s, ada.person, 'Again', [{ db: -6, long: 5, ...album }, { db: -18, long: 5, ...album }]);
    const a = await on({ as: ada.person, at: `/album/${id}` });
    await begin(a);
    for (const key of ['r', 'r']) await a.page.keyboard.press(key); // this one song
    const n = await a.page.evaluate(() => __cd.S.track), first = await sounds(a, n);
    await a.page.waitForFunction(() => __cd.deck.el === __cd.deck.els[1], null, { polling: 20 });
    near([first, await sounds(a, n)], n ? [-22, -22] : [-10, -10]);
    // on to the whole disc, in an order of its own
    for (const key of ['r', 's', 'r']) await a.page.keyboard.press(key);
    near([await sounds(a, 1 - n)], n ? [-10] : [-22]);
  }),

  it('a song from the line goes by itself, one of the record in the player by that record, which keeps its gain', async ({ s, on }) => {
    const ada = await somebody(s), me = s.call.as(ada.person);
    const here = await record(s, ada.person, 'Here', [{ db: -6, long: 9 }, { db: -18, long: 6 }]); // untagged: what is known of it changes as it plays
    // alone it is -6 LUFS and goes down by 8 dB, as a record it would be -16 and go up by 2
    const away = await record(s, ada.person, 'Away', [{ db: -6, long: 6, replayGainTrackGain: '-12.00 dB', replayGainTrackPeak: '0.501', replayGainAlbumGain: '-2.00 dB', replayGainAlbumPeak: '0.501' }]);
    const a = await on({ as: ada.person, at: `/album/${here}` });
    await begin(a);
    const first = await sounds(a, 0);
    for (const id of [away, here]) {
      const { data: { album } } = await me('/api/shelf', { method: 'POST', body: { id } });
      await a.page.evaluate(async (album) => { const { join, waiting } = await import('/src/lib/line.ts'); join(waiting(album, album.tracks[0]), false); }, album);
    }
    const next = async (title) => { // the song of that name, once it is well under way
      await a.page.waitForFunction((t) => document.querySelector('#t-title').textContent === t && __cd.deck.playing && __cd.deck.place > 1.2 && __cd.deck.place < 4, title, { polling: 20, timeout: 30_000 });
      return db(await a.page.evaluate(() => new Promise((ok) => { got.length = 0; setTimeout(() => ok(got.reduce((top, x) => x.reduce((t, v) => Math.max(t, Math.abs(v)), top), 0)), 400); })));
    };
    near([first, await next('Away 1'), await next('Here 1'), await next('Here 2')], [-6, -14, -6, -18]);
  }),

  // WebKit stops and starts its output when a context’s first worklet is ready, and some versions are then silent for as
  // long as the context had been running: minutes, if the meter is only asked for with the first song it is to measure.
  it('the meter is asked for as the player wakes, and not again when there is a song to measure', async ({ s, on }) => {
    const ada = await somebody(s), id = await record(s, ada.person, 'Early', [{ db: -6 }]);
    const a = await on({ as: ada.person, at: `/album/${id}`, first: () => {
      const real = AudioWorklet.prototype.addModule;
      window.asked = [];
      AudioWorklet.prototype.addModule = function (url, ...more) { if (String(url).includes('meter')) asked.push(window.__cd?.deck.current || 'no song yet'); return real.call(this, url, ...more); };
    } });
    assert.deepEqual(await a.page.evaluate(() => [!!__cd.deck.ctx, asked]), [false, []]);
    await a.page.keyboard.press('a'); // a press that asks for nothing
    assert.deepEqual(await a.page.evaluate(() => [!!__cd.deck.ctx, asked]), [true, ['no song yet']]);
    await press(a, 'Play disc'); await a.view('playing'); await a.playing();
    await until(() => a.page.evaluate(() => __cd.deck.el.meter));
    assert.equal(await a.page.evaluate(() => asked.length), 1);
  }),

  it('without the meter’s worklet the song plays all the same, as it is', async ({ s, on }) => {
    const ada = await somebody(s), id = await record(s, ada.person, 'Unmetered', [{ db: -6 }]);
    const a = await on({ as: ada.person, at: `/album/${id}`, first: () => { AudioWorklet.prototype.addModule = () => Promise.reject(new Error('no')); } });
    await press(a, 'Play disc'); await a.view('playing'); await a.playing();
    await a.page.evaluate(async () => { // listens by other means, as no worklet is to be had
      const { ctx, an } = __cd.deck, tap = ctx.createAnalyser(), wave = new Float32Array(tap.fftSize = 2048);
      an.connect(tap);
      window.top_ = () => { tap.getFloatTimeDomainData(wave); return wave.reduce((t, v) => Math.max(t, Math.abs(v)), 0); };
    });
    await until(() => a.page.evaluate(() => top_() > 0.1));
    near([db(await a.page.evaluate(() => top_()))], [-6]);
  }),

  // The answer about loudness and the refusal of a song come from the same question, so they can arrive together.
  it('a song that refuses before it can be started gives way to the next', async ({ s, on }) => {
    s.yt.silent = true;
    // as an element does that already has its error when it is asked to play: it stays paused
    const a = await on({ first: () => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { return this.src.includes('/api/stream/') ? new Promise((_, no) => this.addEventListener('error', () => no(new DOMException('', 'NotSupportedError')), { once: true })) : play.call(this); };
    } });
    // the songs are slow to say no, so the wait is over by then
    await a.page.route('**/api/stream/**', async (route) => { await new Promise((ok) => setTimeout(ok, 400)); await route.fallback(); });
    await a.page.click('#load'); await a.view('playing');
    await a.noted('YouTube isn’t giving us audio');
  }),

  it('half a song says how loud it is, but not how high it goes: it is turned down only', async ({ s, on }) => {
    const ada = await somebody(s), id = await record(s, ada.person, 'Half', [{ db: -6, long: 8 }, { db: -30, long: 8 }]);
    const a = await on({ as: ada.person, at: `/album/${id}` });
    await begin(a);
    for (let n = 0; n < 2; n++) {
      await a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.el.currentTime > 5, n);
      if (!n) await a.page.click('#next');
    }
    await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing);
    const heard = await until(() => a.page.evaluate(() => { const all = Object.values(JSON.parse(localStorage.getItem('seedee.loudness') ?? '{}')).flatMap((k) => k.heard ?? []); return all.length === 2 && all; }));
    assert.deepEqual(heard.map((h) => [Math.round(h.lufs), h.peak]), [[-6, undefined], [-30, undefined]]);
  }),
], 120_000);
