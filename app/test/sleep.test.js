// The SLEEP key (cd/sleep.js): what it says, when the music ends, how, and what is there afterwards.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { collection, record, somebody, start, there, until } from './steps.js';

const MINUTE = 60_000;
// The clock on the wall is put on. To the player that is a computer that was asleep, as nothing was heard meanwhile.
const later = (a, ms) => a.page.evaluate((ms) => { const now = Date.now; Date.now = () => now() + ms; }, ms);
const key = (a) => a.page.locator('#sleep'), choose = async (a, label) => { for (let n = 0; n < 6 && await key(a).getAttribute('aria-label') !== label; n++) await key(a).click(); assert.equal(await key(a).getAttribute('aria-label'), label); };
const now = (a) => a.page.evaluate(() => { const { deck, S, sleep } = __cd; return { n: S.track, at: deck.el.currentTime, kind: sleep.kind, ending: sleep.ending, on: !deck.el.paused, shows: document.body.dataset.playing, gain: deck.gain.gain.value, volume: deck.volume, master: deck.master.gain.value, lamp: __cd.player.display.lamps[2] }; });
const kid = async (a) => { await a.page.click('#load'); await a.view('playing'); await a.playing(); };
const quiet = (a) => a.page.waitForFunction(() => __cd.sleep.kind === 'off' && !__cd.deck.playing && !__cd.deck.fading), sounds = (a) => a.page.waitForFunction(() => __cd.deck.playing && !__cd.deck.fading && __cd.deck.gain.gain.value > 0.99);
const track = (a, n) => a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n);
// How loud each of the two elements was heard, written down while time goes on: when, which song, whether it goes and by what its sound is multiplied.
const listen = (a) => a.page.evaluate(() => { window.heard = []; const t0 = performance.now(); setInterval(() => { const { deck } = __cd; for (const el of deck.els) if (!el.paused && el.src.startsWith('http')) heard.push([(performance.now() - t0) / 1000, new URL(el.src).pathname.split('/').at(-1), deck.gain.gain.value]); }, 20); });
const near = (is, want, by, what) => assert.ok(Math.abs(is - want) <= by, `${what}: ${is}, not ${want}`);

// The time is up so near the end of a song that this is over before it is quiet.
const outrun = async (a) => {
  await choose(a, 'Sleep: in 15 minutes'); await a.page.waitForFunction(() => Number.isFinite(__cd.deck.el.duration)); await a.page.evaluate(() => { const { el } = __cd.deck; el.currentTime = el.duration - 7.5; });
  await later(a, 15 * MINUTE - 1600); await a.page.waitForFunction(() => __cd.sleep.ending); await a.page.waitForFunction(() => __cd.deck.el.ended); assert.ok((await now(a)).ending, 'over, and not quiet yet');
};
const ends = async (a) => { await choose(a, 'Sleep: in 15 minutes'); await later(a, 15 * MINUTE - 2500); await a.page.waitForFunction(() => __cd.sleep.ending && __cd.deck.gain.gain.value < 0.9); };
const go = (a, to) => a.page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to);
/** With the starter disc in the player, and another one on the shelf. */
const two = async ({ s, on }) => { const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp'); s.yt.lasting(300); const a = await on({ as: ada.person }); await kid(a); return a; };
const other = async (a) => { await a.page.keyboard.press('Escape'); await a.view('browse'); await a.page.evaluate(() => __cd.focus((__cd.S.loaded + 1) % __cd.catalog.length)); };
const goesOn = async (a) => { await sounds(a); await a.page.waitForTimeout(1500); const { on, gain, ending, kind } = await now(a); assert.deepEqual([on, gain > 0.99, ending, kind], [true, true, false, 'off']); };

suite('sleep', (it) => [
  it('a press goes on to the next choice, and the display and the key say which', async ({ on }) => {
    const a = await on(), { page } = a, said = (t) => page.waitForFunction((t) => document.querySelector('.transport .sr').textContent === t, t); await kid(a);
    assert.equal(await key(a).getAttribute('aria-label'), 'Sleep: off');
    for (const [label, dots, lamp, says] of [['Sleep: in 15 minutes', 'SLEEP 15', '15', 'Sleep in 15 minutes'], ['Sleep: in 30 minutes', 'SLEEP 30', '30', 'Sleep in 30 minutes'], ['Sleep: in an hour', 'SLEEP 60', '60', 'Sleep in an hour'], ['Sleep: after this song', 'SLEEP SONG', 'SONG', 'Sleep after this song'], ['Sleep: after this disc', 'SLEEP DISC', 'DISC', 'Sleep after this disc'], ['Sleep: off', 'SLEEP OFF', '', 'Sleep off']]) {
      await key(a).click(); await said(says); assert.equal(await key(a).getAttribute('aria-label'), label); assert.equal((await now(a)).lamp, lamp);
      assert.ok(await page.evaluate(async (dots) => String(__cd.player.display.over?.cols) === String((await import('/src/cd/dots.js')).columns(dots)), dots), dots);
      assert.equal(await key(a).getAttribute('data-on'), lamp ? 'true' : null);
    }
    // it is lit beside the time, also with shuffle and repeat, and in no case over the time or off the edge
    const lit = () => page.evaluate(() => { const d = __cd.player.display; d.over = null; d.update(performance.now() + 100_000, 1, new Float32Array(15)); return [...d.data].map((v, i) => v && i % 72).filter((x) => x); }), plain = new Set(await lit());
    await choose(a, 'Sleep: in 30 minutes'); const with30 = await lit(); assert.ok(with30.some((x) => !plain.has(x)) || with30.length > plain.size); assert.ok(with30.every((x) => x < 72));
    await page.locator('#shuffle').click(); await page.locator('#repeat').click(); assert.ok((await lit()).every((x) => x < 72)); assert.deepEqual(await page.evaluate(() => __cd.player.display.lamps), ['SHUF', 'REP', '30']);
    // a radio has no end, so the disc is left out
    assert.deepEqual(await page.evaluate(() => { const d = __cd.catalog[__cd.S.loaded], all = []; d.radio = 'x'; for (let n = 0; n < 6; n++) { document.querySelector('#sleep').click(); all.push(__cd.sleep.kind); } delete d.radio; return all; }), [60, 'song', 'off', 15, 30, 60]); await choose(a, 'Sleep: in 30 minutes');
    // how long it still is: in minutes, and in the last one by the second
    await later(a, 5 * MINUTE); await page.waitForFunction(() => __cd.player.display.lamps[2] === '25'); assert.equal(await key(a).getAttribute('title'), 'Sleep: in 30 minutes, 25 min left');
    await later(a, 24 * MINUTE + 30_000); await page.waitForFunction(() => /^0:[12]\d$/.test(__cd.player.display.lamps[2])); assert.ok((await now(a)).on, 'and it plays');
    // and it is for tonight only
    await page.reload(); await there(a); await kid(a); assert.equal(await key(a).getAttribute('aria-label'), 'Sleep: off'); assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('sleep')), false);
  }),
  it('when the time is up it gets quieter over ten seconds and pauses, and everything is as it was', async ({ s, on }) => {
    const rec = await record(s, 3, 60), a = await start(on, rec), { page } = a; await page.locator('#shuffle').click(); await page.evaluate(() => { __cd.deck.el.currentTime = 20; });
    const before = await page.evaluate(() => ({ n: __cd.S.track, src: __cd.deck.el.src, modes: localStorage.getItem('seedee.modes'), volume: localStorage.getItem('seedee.volume') }));
    await choose(a, 'Sleep: in 15 minutes'); await later(a, 15 * MINUTE - 3500); await page.waitForTimeout(1500); assert.ok((await now(a)).on); assert.ok((await now(a)).gain > 0.99); await listen(a);
    await page.waitForFunction(() => __cd.sleep.ending); const at = await now(a), says = () => page.textContent('.transport .sr'); assert.equal(at.shows, 'false', 'the keys say Play already'); assert.equal(at.on, true);
    const from = Date.now(); await page.waitForTimeout(4900); const half = await now(a); near(half.gain, 0.5, 0.15, 'half way'); assert.deepEqual([half.volume, half.on], [0.8, true]); near(half.master, 0.64, 0.001, 'the volume itself'); assert.equal(await says(), 'Getting quieter. Play keeps the music on');
    await quiet(a); near((Date.now() - from) / 1000, 10, 1.5, 'seconds it took');
    const gains = await page.evaluate(() => heard.map((h) => h[2])); assert.ok(gains.every((g, i) => !i || g <= gains[i - 1] + 0.002), 'it only gets quieter'); assert.ok(gains.at(-1) < 0.05);
    const end = await now(a); assert.deepEqual([end.n, end.on, end.volume, end.lamp], [before.n, false, 0.8, '']); near(end.at, at.at + 10, 1.5, 'the place'); assert.equal(await says(), 'Getting quieter. Play keeps the music on', 'said once');
    assert.deepEqual(await page.evaluate(() => ({ n: __cd.S.track, src: __cd.deck.el.src, modes: localStorage.getItem('seedee.modes'), volume: localStorage.getItem('seedee.volume') })), before);
    await page.click('#play'); await sounds(a); const on2 = await now(a); assert.equal(on2.n, before.n); near(on2.at, end.at, 2, 'it goes on where it was'); near(on2.master, 0.64, 0.001, 'as loud as before'); assert.equal(on2.kind, 'off');
    await page.waitForTimeout(1500); assert.ok((await now(a)).on, 'and stays on');
  }),
  it('holds when the computer was asleep in between, and nothing of the rest is heard then', async ({ s, on }) => {
    const rec = await record(s, 2, 60), a = await start(on, rec), { page } = a;
    await choose(a, 'Sleep: in an hour'); await later(a, 8 * 60 * MINUTE); const from = Date.now(); await quiet(a); assert.ok(Date.now() - from < 2500); await page.click('#play'); await sounds(a); assert.equal((await now(a)).kind, 'off');
    // asleep while it was getting quieter
    await choose(a, 'Sleep: in 15 minutes'); await later(a, 15 * MINUTE - 2500); await page.waitForFunction(() => __cd.sleep.ending); await page.waitForTimeout(500); await later(a, 60 * MINUTE); const then = Date.now(); await quiet(a); assert.ok(Date.now() - then < 2500);
    await page.click('#play'); await sounds(a);
    // paused by hand before: it isn't started, and who presses play the next morning has their music
    await choose(a, 'Sleep: in 30 minutes'); await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); await later(a, 9 * 60 * MINUTE); await page.click('#play'); await sounds(a); await page.waitForTimeout(1500); const { on: goes, gain, kind } = await now(a); assert.deepEqual([goes, gain > 0.99, kind], [true, true, 'off']);
    // and a clock that is put back doesn't make it longer than it was
    await choose(a, 'Sleep: in 15 minutes'); await later(a, -120 * MINUTE); await page.evaluate((ms) => { const real = performance.now.bind(performance); performance.now = () => real() + ms; }, 15 * MINUTE); await page.waitForFunction(() => __cd.sleep.ending);
  }),
  it('whoever does something while it gets quieter has the music back, and sleep is off', async ({ s, on }) => {
    const rec = await record(s, 3, 60), a = await start(on, rec), { page } = a, { keyboard } = page, back = async (n) => { await sounds(a); await track(a, n); const at = await now(a); assert.deepEqual([at.kind, at.ending, at.shows, at.volume], ['off', false, 'true', 0.8]); };
    await ends(a); await page.click('#play'); await back(0);
    await ends(a); await page.evaluate(() => document.activeElement.blur()); await keyboard.press(' '); await back(0);
    await ends(a); await key(a).click(); await sounds(a); assert.deepEqual([(await now(a)).kind, (await now(a)).shows], [30, 'true'], 'half an hour more, then');
    await ends(a); await keyboard.press('Shift+ArrowRight'); await back(0);
    await ends(a); await page.locator('#next').click(); await back(1);
    await ends(a); await page.evaluate(() => __cd.playTrack(2)); await back(2);
  }),
  it('ends with this song, and the one that would follow without a gap isn’t heard', async ({ s, on }) => {
    const rec = await record(s, 3, 9), a = await start(on, rec), { page } = a; await listen(a); await page.waitForTimeout(300);
    // on the way to the choice after it, even this near the end
    await page.waitForFunction(() => Number.isFinite(__cd.deck.el.duration)); await page.evaluate(() => { const { el } = __cd.deck; el.currentTime = el.duration - 3.4; }); await page.waitForTimeout(100); await choose(a, 'Sleep: after this song'); await page.waitForTimeout(700); assert.equal((await now(a)).ending, false); await choose(a, 'Sleep: off'); await page.evaluate(() => { __cd.deck.el.currentTime = 0; });
    await choose(a, 'Sleep: after this song'); const mine = await a.upload(); await quiet(a);
    const { all, last, long } = await page.evaluate(() => ({ all: [...new Set(heard.map((h) => h[1]))], last: heard.at(-1)[2], long: __cd.deck.el.duration })); assert.deepEqual(all, [mine], 'only this one'); assert.ok(last < 0.05, `${last}`);
    const end = await now(a); assert.deepEqual([end.n, end.volume, end.shows], [0, 0.8, 'false']); near(end.at, long - 0.5, 0.4, 'its end');
    assert.deepEqual(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('seedee.places'))).map(({ n, at }) => [n, at])), [[1, 0]], 'after a restart the disc goes on with the next one');
    await until(async () => (await rec.all()).plays === 1); const [play] = (await rec.all()).songs; assert.equal(play.pick.title, 'Part 1'); near(play.ms, 8500, 800, 'it counts as heard, nearly all of it');
    await page.click('#play'); await track(a, 1); await sounds(a); assert.equal((await now(a)).kind, 'off'); assert.ok((await now(a)).at < 3, 'the next one goes on from its start');
  }),
  it('ends with a song that doesn’t say how long it is', async ({ s, on }) => {
    const rec = await record(s, 2, 9), a = await start(on, rec), { page } = a; await choose(a, 'Sleep: after this song'); await page.evaluate(() => { const { el } = __cd.deck; el.currentTime = el.duration - 3.5; Object.defineProperty(el, 'duration', { configurable: true, get: () => Infinity }); });
    await quiet(a); assert.equal((await now(a)).n, 0); await page.waitForTimeout(800); assert.deepEqual([(await now(a)).n, (await now(a)).on], [0, false]); await page.evaluate(() => { for (const el of __cd.deck.els) delete el.duration; }); await page.click('#play'); await track(a, 1);
  }),
  it('ends with this disc, after its last song, with what comes next still there', async ({ s, on }) => {
    const rec = await record(s, 2, 9), a = await start(on, rec), { page } = a; await choose(a, 'Sleep: after this disc'); await track(a, 1); assert.equal((await now(a)).kind, 'disc'); await quiet(a);
    assert.equal((await now(a)).n, 1); await a.noted('End of disc'); await page.click('#play'); await sounds(a); assert.equal((await now(a)).kind, 'off');
    // a disc that is repeated has an end as well
    await page.evaluate(() => __cd.playTrack(0)); await track(a, 0); await page.locator('#repeat').click(); await choose(a, 'Sleep: after this disc'); await track(a, 1); await quiet(a); assert.equal((await now(a)).n, 1); await page.click('#play'); await track(a, 0); assert.equal(await page.locator('#repeat').getAttribute('aria-label'), 'Repeat: the disc');
  }),
  it('also stops what is played in Discover', async ({ s, on }) => {
    const ada = await somebody(s); await collection(s, ada.person, 'MPREb_okcomp'); const a = await on({ as: ada.person }), { page } = a; await kid(a); await choose(a, 'Sleep: in 15 minutes');
    await page.keyboard.press('Escape'); await a.view('browse'); await page.evaluate(() => { history.pushState({}, '', '/store'); dispatchEvent(new PopStateEvent('popstate')); }); await page.getByRole('link', { name: 'Discover new songs' }).click();
    const sound = () => page.evaluate(async () => (await import('/src/lib/feed.ts')).feed.now.sound); await until(async () => await sound() === 'playing'); await page.waitForFunction(() => !__cd.deck.playing);
    await later(a, 15 * MINUTE); await until(async () => await sound() !== 'playing' && await sound() !== 'loading'); assert.equal(await page.evaluate(() => __cd.sleep.kind), 'off'); await page.waitForTimeout(1500); assert.notEqual(await sound(), 'playing');
  }),
  it('a song that is over before it is quiet starts no other, and whoever wants the next one or this one gets that', async ({ s, on }) => {
    const rec = await record(s, 4, 20), a = await start(on, rec), { page } = a;
    await outrun(a); await page.click('#next'); await track(a, 1); await goesOn(a); assert.equal((await now(a)).n, 1, 'and not the one after it');
    await outrun(a); await page.keyboard.press('Shift+ArrowLeft'); await goesOn(a); const back = await now(a); assert.equal(back.n, 1); near(back.at, 11.5, 1.5, 'ten seconds back in this one');
    await outrun(a); await page.click('#prev'); await goesOn(a); assert.deepEqual([(await now(a)).n, (await now(a)).at < 4], [1, true], 'from its beginning');
  }),
  it('also where the next one couldn’t be made ready', async ({ s, on }) => {
    const rec = await record(s, 3, 20), a = await start(on, rec); await a.page.evaluate(() => { __cd.catalog[__cd.S.loaded].tracks[1].yt = []; });
    await outrun(a); await quiet(a); await a.page.waitForTimeout(1500); assert.deepEqual([(await now(a)).n, (await now(a)).on], [0, false]);
  }),
  it('Play disc on the page of the disc that is in has the music back', async ({ s, on }) => {
    const rec = await record(s, 2, 60), a = await start(on, rec), { page } = a; await ends(a); await go(a, `/album/${rec.id}`);
    await page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await goesOn(a); assert.equal((await now(a)).n, 0);
    // and so has the one on the shelf
    await ends(a); await page.keyboard.press('Escape'); await a.view('browse'); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Enter'); await a.view('playing'); await goesOn(a);
  }),
  it('Discover opened while it gets quieter plays on, and so does the disc after it', async (t) => {
    const a = await two(t), { page } = a, sound = () => page.evaluate(async () => (await import('/src/lib/feed.ts')).feed.now.sound);
    await ends(a); await go(a, '/store'); await page.getByRole('link', { name: 'Discover new songs' }).click(); assert.equal((await now(a)).on, true, 'it isn’t quiet by then'); await until(async () => await sound() === 'playing'); await page.waitForTimeout(2500); assert.equal(await sound(), 'playing'); assert.equal((await now(a)).kind, 'off');
    await page.goBack(); await goesOn(a);
  }),
  it('this disc ends at its last song also if nothing plays that, instead of going round', async ({ s, on }) => {
    const rec = await record(s, 3, 9), a = await start(on, rec), { page } = a; s.yt.refused.add('nothere0000'); await page.evaluate(() => { __cd.catalog[__cd.S.loaded].tracks[2].yt = ['nothere0000']; }); await page.locator('#repeat').click(); await choose(a, 'Sleep: after this disc');
    await page.evaluate(() => __cd.playTrack(1)); await a.noted('This track won’t play here'); await quiet(a); await page.waitForTimeout(2000); const { n, on: goes } = await now(a); assert.deepEqual([n, goes], [2, false]); await a.noted('This track won’t play here.');
    await page.evaluate(() => __cd.playTrack(1)); await page.waitForFunction(() => __cd.S.track === 2); await track(a, 0); // without it the disc goes round
  }),
  it('this song and this disc are over with the disc, and minutes are not', async (t) => {
    const a = await two(t), { page } = a, load = async () => { await other(a); await page.click('#load'); await a.view('loading'); await a.view('playing'); await a.playing(); };
    await choose(a, 'Sleep: after this song'); await load(); await goesOn(a);
    await choose(a, 'Sleep: after this disc'); await load(); await goesOn(a);
    await choose(a, 'Sleep: in 30 minutes'); await load(); assert.equal((await now(a)).kind, 30);
    await choose(a, 'Sleep: after this song'); await page.click('#eject'); await page.waitForFunction(() => __cd.sleep.kind === 'off');
  }),
  it('is over when nothing plays the song, and the next disc isn’t silent', async (t) => {
    const { s } = t, a = await two(t), { page } = a; await choose(a, 'Sleep: in 15 minutes'); s.yt.down = true; await page.click('#next'); await a.noted('This track won’t play here. Choose another');
    await later(a, 15 * MINUTE); await page.waitForFunction(() => __cd.sleep.kind === 'off'); assert.equal(await key(a).getAttribute('aria-label'), 'Sleep: off');
    s.yt.down = false; await other(a); await page.click('#load'); await a.view('playing'); await a.playing(); await goesOn(a);
  }),
  it('waits for the song after one that nothing plays, and has that get quieter', async ({ s, on }) => {
    const rec = await record(s, 3, 60), a = await start(on, rec), { page } = a; s.yt.refused.add('nothere0000'); await page.evaluate(() => { __cd.catalog[__cd.S.loaded].tracks[1].yt = ['nothere0000']; }); await choose(a, 'Sleep: in 15 minutes');
    await page.click('#next'); await a.noted('This track won’t play here. Skipping'); await later(a, 15 * MINUTE); await page.waitForFunction(() => __cd.S.track === 2 && __cd.sleep.ending); await quiet(a); assert.equal((await now(a)).n, 2);
  }),
  it('whoever asks for a disc after a night has it, and not the end of the hour before', async (t) => {
    const a = await two(t), { page } = a, pause = async () => { await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); };
    // at once, before anything has looked at the clock again
    await choose(a, 'Sleep: in 30 minutes'); await pause(); await other(a); await page.evaluate((ms) => { const now = Date.now; Date.now = () => now() + ms; document.querySelector('#load').click(); }, 540 * MINUTE); await a.view('playing'); await a.playing(); await goesOn(a);
    await choose(a, 'Sleep: in 30 minutes'); await pause(); await page.evaluate(async (ms) => { const { play } = await import('/src/lib/player.ts'), d = __cd.catalog.find((d) => d !== __cd.catalog[__cd.S.loaded]), now = Date.now; Date.now = () => now() + ms; void play(d); }, 540 * MINUTE); await a.view('loading'); await a.view('playing'); await a.playing(); await goesOn(a);
  }),
  it('a song that waits for the server isn’t started once the time is up', async (t) => {
    const a = await two(t), { page } = a; await choose(a, 'Sleep: in 15 minutes'); let gone = true; const held = [];
    await page.route('**/api/**', (route) => (!gone ? route.fallback() : new URL(route.request().url()).pathname === '/api/server' ? held.push(route) : route.abort())); // it is there, and doesn't answer
    await page.evaluate(() => { dispatchEvent(new Event('offline')); }); await until(() => page.evaluate(async () => !(await import('/src/lib/server.ts')).link.now.up)); await page.click('#next'); await page.waitForFunction(() => __cd.song.waiting);
    await later(a, 15 * MINUTE); await page.waitForFunction(() => __cd.sleep.kind === 'off'); assert.equal(await page.evaluate(() => __cd.song.waiting), false);
    gone = false; for (const r of held) await r.abort().catch(() => {}); await page.evaluate(() => { dispatchEvent(new Event('online')); }); await until(() => page.evaluate(async () => (await import('/src/lib/server.ts')).link.now.up)); await page.waitForTimeout(2000); assert.equal((await now(a)).on, false);
  }),
], 200_000);
