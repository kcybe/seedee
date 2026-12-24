// The tone control, by what comes out of it: a song of five tones, one for each band, and how much of each is left.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { suite } from './device.js';
import { collection, press, somebody, there, until } from './steps.js';

const RATE = 48_000, HZ = [60, 250, 1000, 4000, 12000], HIGH = 0.19; // together just under full scale
function chord(long) {
  const frames = RATE * long, b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(32767 * HZ.reduce((s, hz) => s + HIGH * Math.sin((2 * Math.PI * hz * i) / RATE), 0)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
// Somebody with that song on a record, playing it. Even loudness is off, so that the tone control is all there is.
async function playing({ s, on }, how) {
  const ada = await somebody(s), body = await songFile({ artist: 'Tone', album: 'Five', title: 'All five', trackNumber: 1, sound: chord(60) });
  const r = await fetch(`${s.url}/api/music?name=five.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body });
  const { id } = await r.json();
  await collection(s, ada.person, id);
  await ada.me('/api/account/preferences', { method: 'PATCH', body: { even: false } });
  const a = await on({ as: ada.person, at: `/album/${id}`, ...how });
  a.album = a.page.url();
  await press(a, 'Play disc'); await a.view('playing'); await a.playing(); await listen(a);
  return a;
}
// Writes down what goes on to the volume, behind the filters.
const listen = (a) => a.page.evaluate(async () => {
  const { ctx, gain } = __cd.deck, code = 'registerProcessor("tap", class extends AudioWorkletProcessor { process([[x]]) { this.port.postMessage(x ? x.slice() : new Float32Array(128)); return true; } });';
  window.got = [];
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = new AudioWorkletNode(ctx, 'tap');
  tap.port.onmessage = ({ data }) => got.push(data);
  gain.connect(tap).connect(ctx.destination);
});
// How much of each of the five is in one second of what comes out, in dB under full scale, and the highest sample.
const heard = async (a) => {
  await a.page.waitForTimeout(500); // a change is there, and has settled
  return a.page.evaluate((all) => new Promise((ok) => {
    got.length = 0;
    const rate = __cd.deck.ctx.sampleRate;
    const look = () => {
      if (got.length * 128 < rate) return setTimeout(look, 50);
      const x = new Float32Array(got.length * 128); got.forEach((part, i) => x.set(part, i * 128));
      const of = (hz) => { let re = 0, im = 0; for (let i = 0; i < rate; i++) { re += x[i] * Math.cos((2 * Math.PI * hz * i) / rate); im += x[i] * Math.sin((2 * Math.PI * hz * i) / rate); } return 20 * Math.log10((2 * Math.hypot(re, im)) / rate); };
      ok({ db: all.map(of), top: x.reduce((t, v) => Math.max(t, Math.abs(v)), 0) });
    };
    look();
  }), HZ);
};
const open = (a) => a.page.getByRole('button', { name: 'Tone', exact: true }).click();
const preset = (a, name) => a.page.getByRole('dialog', { name: 'Tone' }).getByRole('button', { name, exact: true }).click();
const changed = async (a, flat) => (await heard(a)).db.map((v, i) => v - flat.db[i]);
const within = (got, low, high, what) => assert.ok(got >= low && got <= high, `${what}: ${got.toFixed(2)} dB, not ${low} to ${high}`);
const said = (v) => v.map((x) => x.toFixed(1)).join(', ');

suite('the tone control', (it) => [
  it('flat leaves the sound as it is, and every curve does what its name says without going past full scale', async (t) => {
    const a = await playing(t), flat = await heard(a);
    for (const v of flat.db) within(v - 20 * Math.log10(HIGH), -0.05, 0.05, 'as it is in the file');
    assert.equal(await a.page.evaluate(() => __cd.deck.tone.on), false, 'no filter is there');
    await open(a);
    // for each curve: how far each tone is from the one at 1 kHz
    const shape = async (name) => {
      await preset(a, name);
      const d = await changed(a, flat);
      assert.ok(Math.max(...d) <= 0.1, `${name}: nothing comes out higher than it went in: ${said(d)}`);
      return d.map((v) => v - d[2]);
    };
    let [low, mid, , high, top] = await shape('More bass');
    within(low, 4.5, 7, 'more bass, 60 Hz'); within(mid, 2, 4.5, 'more bass, 250 Hz'); within(high, -0.7, 0.7, 'more bass, 4 kHz'); within(top, -0.7, 0.7, 'more bass, 12 kHz');
    [low, mid, , high, top] = await shape('Less bass');
    within(low, -7, -4.5, 'less bass, 60 Hz'); within(mid, -4.5, -2, 'less bass, 250 Hz'); within(top, -0.7, 0.7, 'less bass, 12 kHz');
    [low, mid, , high, top] = await shape('Small speakers');
    within(low, -5, -1, 'small speakers, 60 Hz'); within(mid, 3.5, 6.5, 'small speakers, 250 Hz'); within(top, 1.5, 3.5, 'small speakers, 12 kHz');
    [low, mid, , high] = await shape('Voice');
    within(low, -7, -4, 'voice, 60 Hz'); within(high, 1, 3.5, 'voice, 4 kHz');
    // everything all the way up is as loud as flat at most
    for (let n = 0; n < 5; n++) { await a.page.getByRole('slider').and(a.page.locator('.tone-bands input')).nth(n).press('End'); }
    const all = await heard(a);
    assert.ok(all.top <= 1 && Math.max(...all.db.map((v, i) => v - flat.db[i])) <= 0.1, `all the way up: ${said(all.db)}, highest ${all.top}`);
    await preset(a, 'Flat');
    for (const v of await changed(a, flat)) within(v, -0.001, 0.001, 'flat again');
    assert.equal(await a.page.evaluate(() => __cd.deck.tone.on), false, 'and the filters are gone');
  }),

  // Connections are made one call after another, and the sound goes on in between. Here each call takes its time.
  it('the filters go in and come out without a hole and without the sound going two ways at once', async (t) => {
    const a = await playing(t);
    await open(a);
    await a.page.evaluate(() => {
      for (const name of ['connect', 'disconnect']) {
        const real = AudioNode.prototype[name];
        AudioNode.prototype[name] = function (...to) { const end = performance.now() + 30; while (performance.now() < end); return real.apply(this, to); };
      }
      got.length = 0;
    });
    for (const name of ['More bass', 'Flat', 'Less bass', 'Flat']) { await preset(a, name); await a.page.waitForTimeout(900); }
    // the highest point of every block of 128 samples: all five tones together never stay low for that long
    const tops = await a.page.evaluate(() => got.map((block) => block.reduce((t, v) => Math.max(t, Math.abs(v)), 0)));
    assert.ok(tops.length > 1000 && Math.min(...tops) > 0.05 && Math.max(...tops) < 0.96, `${tops.length} blocks from ${Math.min(...tops).toFixed(3)} to ${Math.max(...tops).toFixed(3)}`);
    assert.equal(await a.page.evaluate(() => __cd.deck.tone.on), false);
    // Picked again while the filters are on their way out, a curve still comes in gently: they are the way through first, and
    // then the bands move. The chord comes round ten times a second, so each stretch of 128 samples is set against the one a
    // tenth of a second on, and the difference in their levels moves by no more than the bands can in the time.
    const step = await a.page.evaluate(async () => {
      const { setTone, PRESETS } = await import('/src/lib/tone.ts'), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      got.length = 0; await wait(300);
      for (const [name, then] of [['Voice', 600], ['Flat', 300], ['Voice', 600], ['Flat', 300], ['Voice', 600]]) { setTone(PRESETS[name]); await wait(then); }
      const x = new Float32Array(got.length * 128), round = __cd.deck.ctx.sampleRate / 10; got.forEach((block, i) => x.set(block, i * 128));
      const level = (i) => 10 * Math.log10(x.subarray(i, i + 128).reduce((s, v) => s + v * v, 0) / 128);
      let most = 0, was = 0;
      for (let i = 0; i + round + 128 <= x.length; i += 128) { const moved = level(i + round) - level(i); if (i) most = Math.max(most, Math.abs(moved - was)); was = moved; }
      return most;
    });
    assert.ok(step < 2.5, `from one block to the next the level jumped by ${step.toFixed(1)} dB`);
  }),

  it('a band goes by the keyboard while the music plays, and stays as it was left on this device', async (t) => {
    const a = await playing(t, { viewport: { width: 390, height: 844 } }), flat = await heard(a);
    await a.page.getByRole('button', { name: 'Tone', exact: true }).focus(); await a.page.keyboard.press('Enter');
    const slider = a.page.getByRole('slider', { name: '4 kilohertz' });
    await slider.focus(); for (let i = 0; i < 6; i++) await a.page.keyboard.press('ArrowDown');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'minus 6 decibels');
    const d = await changed(a, flat);
    within(d[3] - d[2], -6.5, -4.5, 'six down at 4 kHz');
    for (const n of [0, 1, 2]) within(d[n], -1, 0.1, `${HZ[n]} Hz is hardly touched`);
    assert.equal(await a.page.evaluate(() => __cd.deck.playing && !__cd.deck.el.paused), true);
    await a.page.keyboard.press('Escape');
    await until(() => a.page.evaluate(() => document.activeElement?.id === 'tone'));
    assert.deepEqual([await a.page.evaluate(() => localStorage.getItem('seedee.tone')), await a.page.getAttribute('#tone', 'data-on')], ['[0,0,0,-6,0]', 'true']);
    // the next time it is so from the first sound
    await a.page.goto(a.album); await there(a);
    await press(a, 'Play disc'); await a.view('playing'); await a.playing(); await listen(a);
    const again = await changed(a, flat);
    within(again[3] - again[2], -6.5, -4.5, 'after a reload');
  }),
]);
