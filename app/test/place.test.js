// The volume and the place in a record that are still there when the app is opened again, and the keys for both.
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { lrclib, services } from '../../server/tests/lyrics.js';
import { suite } from './device.js';

const made = await services();
after(() => made.close());

async function play(a) { await a.page.click('#load'); await a.view('playing'); await a.playing(); }
// As good as closing the app and opening it again.
async function again(a) { await a.page.reload(); await a.page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse'); }
const now = (a) => a.page.evaluate(() => ({ n: __cd.S.track, at: __cd.deck.el.currentTime }));
const seek = async (a, to) => { await a.page.evaluate((to) => { __cd.deck.el.currentTime = to; }, to); await a.page.waitForFunction((to) => __cd.deck.playing && __cd.deck.el.currentTime > to, to); };
const track = async (a, n) => { await a.page.evaluate((n) => __cd.playTrack(n), n); await a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, n); };
const places = (a) => a.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}')).map((p) => [p.n, p.at]));
const volumes = (a) => a.page.evaluate(() => [+document.querySelector('#vol').value, __cd.deck.volume]);
const told = (a, text) => a.page.waitForFunction((t) => document.querySelector('.transport .sr').textContent === t, text);
// what is written on the player for a moment, as the dots have it
const shown = (a, text) => a.page.evaluate(async (text) => String(__cd.player.display.over?.cols) === String((await import('/src/cd/dots.js')).columns(text)), text);
const loud = (a, v) => a.page.waitForFunction((v) => Math.abs(__cd.deck.master.gain.value - v * v) < 0.005, v);

// As the Linux app’s WebKit does: one told where to be before it knows the song never gets going.
const HASTY = () => {
  const media = HTMLMediaElement.prototype, own = Object.getOwnPropertyDescriptor(media, 'currentTime');
  Object.defineProperty(media, 'currentTime', { ...own, set(to) { if (to && !this.readyState && this.src) this.defaultPlaybackRate = this.playbackRate = 0; own.set.call(this, to); } });
};

suite('the volume and the place', (it) => [
  it('the volume stays as it was left, from the first sound on', async ({ on }) => {
    const a = await on(), { keyboard } = a.page, is = async (v) => assert.deepEqual(await volumes(a), [v, v]);
    await play(a);
    await is(0.8); await loud(a, 0.8); // and not only once it was touched
    await keyboard.press('ArrowUp'); await is(0.85); await told(a, 'Volume 85%'); assert.ok(await shown(a, 'VOL 85'));
    await keyboard.press('ArrowDown'); await keyboard.press('ArrowDown'); await is(0.75); await loud(a, 0.75);
    await a.page.waitForFunction(() => !__cd.player.display.over); // the dots go back to the song
    await keyboard.press('m'); await is(0); await told(a, 'Muted'); assert.ok(await shown(a, 'MUTE'));
    await keyboard.press('m'); await is(0.75);
    await keyboard.press('m'); await a.page.fill('#vol', '0.3'); await is(0.3); // moving the slider ends the silence
    await keyboard.press('m'); await is(0.3); // and the slider, which has the focus, keeps its keys to itself
    await keyboard.press('ArrowUp'); await is(0.31);
    await a.page.locator('#vol').blur(); await keyboard.press('M'); await is(0);

    await again(a); await play(a);
    await is(0); await loud(a, 0);
    await a.page.locator('#load').blur(); await keyboard.press('m'); await is(0.31); await loud(a, 0.31);
    await again(a); await play(a);
    await is(0.31); await loud(a, 0.31);
    for (let n = 0; n < 8; n++) await keyboard.press('ArrowDown');
    await is(0); await told(a, 'Muted');
  }),
  it('Shift and the arrows move within the song, but not where arrows mean something else', async ({ s, on }) => {
    const a = await on(), { keyboard } = a.page, still = async () => assert.deepEqual([(await now(a)).n, ...await volumes(a)], [1, 0.8, 0.8]);
    s.yt.lasting(320); made.answers['lrclib.net/api/search'] = lrclib(0, { syncedLyrics: '[00:01.00]One\n[03:00.00]Two' });
    await play(a);
    await keyboard.press('ArrowRight'); await a.page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing && __cd.deck.el.currentTime > 0.1);
    await keyboard.press('Shift+ArrowRight'); await keyboard.press('Shift+ArrowRight'); await keyboard.press('Shift+ArrowRight'); await keyboard.press('Shift+ArrowLeft');
    const { n, at } = await now(a);
    assert.ok(n === 1 && at >= 20 && at < 25, `${n} ${at}`);
    await a.page.waitForFunction(() => /^At 0:2\d$/.test(document.querySelector('.transport .sr').textContent));
    await keyboard.press('Shift+ArrowLeft'); await keyboard.press('Shift+ArrowLeft'); await keyboard.press('Shift+ArrowLeft');
    assert.ok((await now(a)).at < 5, 'no further than the beginning'); await still();

    await a.page.focus('#seek');
    await keyboard.press('Shift+ArrowRight'); await still();

    await a.page.getByRole('button', { name: 'Lyrics' }).click();
    await a.page.focus('.line[tabindex="0"]');
    const before = (await now(a)).at;
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowLeft']) await keyboard.press(key);
    await still(); assert.ok((await now(a)).at < before + 3);
    assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'Two');
  }, { FAKE_LYRICS: made.url }),
  it('a disc that was left in the player goes on where it was', async ({ s, on }) => {
    s.yt.lasting(120);
    const a = await on({ as: await s.member('Ada') }), { page } = a;
    await play(a); await again(a);
    assert.deepEqual(await places(a), [], 'the first seconds aren’t worth it');

    await play(a); await track(a, 2); await seek(a, 40);
    await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}'))[0]?.at >= 40); // every few seconds
    await seek(a, 50); await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing);
    await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('seedee.places')))[0].at >= 50); // and on pause
    await page.evaluate(() => { __cd.deck.el.currentTime = 60; });
    await again(a); // and on the way out
    assert.deepEqual(await page.evaluate(() => [__cd.S.loaded, __cd.deck.el.src, document.querySelector('#load').textContent]), [null, '', 'Play disc'], 'it isn’t started by itself');
    await play(a);
    let { n, at } = await now(a);
    assert.ok(n === 2 && at >= 60 && at < 70, `${n} ${at}`);
    await a.noted('Going on where you left off');
    await a.noted('');

    // a song that is chosen starts at its beginning
    await again(a);
    await page.keyboard.press('/'); await page.fill('#find', 'idioteque');
    await page.getByRole('button', { name: 'Play Idioteque by Radiohead' }).click();
    await a.view('playing'); await a.playing();
    ({ n, at } = await now(a));
    assert.ok(n === 7 && at < 10, `${n} ${at}`);
    assert.equal(await page.textContent('#t-note'), '');

    // Play disc on its page goes on, as the one on the shelf does
    await seek(a, 30); await again(a);
    await page.click('.top >> text=Collection'); await page.locator('.grid').getByRole('link', { name: 'Kid A' }).click();
    await page.locator('#store').getByRole('button', { name: 'Play disc' }).click();
    await a.view('playing'); await a.playing();
    ({ n, at } = await now(a));
    assert.ok(n === 7 && at >= 30, `${n} ${at}`);

    // ejecting it is the end of that, and so is hearing it out
    await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy);
    assert.deepEqual(await places(a), []);
    await play(a); assert.equal((await now(a)).n, 0);
    const last = await page.evaluate(() => __cd.catalog[0].tracks.length - 1);
    await track(a, last); await seek(a, 30);
    await page.waitForFunction((last) => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}'))[0]?.n === last, last);
    await page.evaluate(() => { __cd.deck.el.currentTime = 119.7; });
    await a.noted('End of disc');
    await page.waitForTimeout(100);
    assert.deepEqual(await places(a), []);
    await again(a); assert.deepEqual(await places(a), []);
  }),
  it('a place is given to a song only once it is known, and counts as the place until then', async ({ s, on }) => {
    s.yt.lasting(120);
    const a = await on({ as: await s.member('Ada'), first: HASTY }), { page } = a;
    let held, open;
    await page.route('**/api/stream/**', async (route) => { await held; await route.fallback(); });
    // left at 40 seconds, and started again with a server that is slow to send the song
    const left = async () => {
      await again(a); held = new Promise((ok) => { open = ok; });
      await page.click('#load'); await a.view('playing'); await page.waitForFunction(() => __cd.deck.meant);
    };
    await play(a); await track(a, 2); await seek(a, 40);
    await left();
    assert.deepEqual(await page.evaluate(() => [__cd.deck.el.readyState, Math.floor(__cd.deck.el.currentTime), Math.floor(__cd.deck.place)]), [0, 40, 40]);
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    assert.equal(Math.floor((await places(a))[0][1]), 40, 'closed now, it would still know');
    open(); await page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 41);

    // another song that is chosen in that moment starts at its beginning
    await left();
    await page.evaluate(() => __cd.playTrack(0)); open();
    await page.waitForFunction(() => __cd.S.track === 0 && __cd.deck.playing && __cd.deck.el.currentTime > 0.1);
    assert.ok((await now(a)).at < 10);
  }),
  it('the place is the listener’s own, and one that no longer fits is dropped', async ({ s, on }) => {
    s.yt.lasting(120);
    const ada = await s.member('Ada'), bob = await s.member('Bob'), a = await on({ as: ada }), { page } = a;
    const become = async (who) => { await page.evaluate((who) => localStorage.setItem('seedee.server', JSON.stringify({ place: '', passes: who ? { '': who } : {} })), who && { token: who.token, key: who.key }); await again(a); };
    await play(a); await track(a, 2); await seek(a, 40);
    await become(bob);
    await play(a); assert.equal((await now(a)).n, 0, 'somebody else');
    await track(a, 4); await seek(a, 20);
    await become(null);
    await play(a); assert.equal((await now(a)).n, 0, 'nobody in particular');
    await seek(a, 20);
    await become(ada);
    assert.deepEqual((await places(a)).map((p) => p[0]).sort(), [2, 4]);
    await play(a); assert.equal((await now(a)).n, 2);

    // the disc has fewer songs by now, or another one there, or a shorter one
    for (const change of [{ n: 40 }, { title: 'Another' }, { ms: 9e6, at: 4000 }]) {
      await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy);
      await play(a); await track(a, 2); await seek(a, 40); await again(a);
      await page.evaluate((change) => {
        const all = JSON.parse(localStorage.getItem('seedee.places'));
        for (const p of Object.values(all)) Object.assign(p, change);
        localStorage.setItem('seedee.places', JSON.stringify(all));
      }, change);
      await play(a);
      const { n, at } = await now(a);
      assert.ok(n === 0 && at < 10, `${JSON.stringify(change)}: ${n} ${at}`);
      assert.equal(await page.textContent('#t-note'), '');
    }
  }),
  it('where nothing can be written down, it plays all the same', async ({ s, on }) => {
    s.yt.lasting(120);
    const refuse = () => {
      for (const key of ['getItem', 'setItem']) {
        const f = Storage.prototype[key];
        Storage.prototype[key] = function (name, ...x) { if (name === 'seedee.volume' || name === 'seedee.places') throw new DOMException('no', 'SecurityError'); return f.call(this, name, ...x); };
      }
    };
    const a = await on({ as: await s.member('Ada'), first: refuse }), { keyboard } = a.page;
    await play(a); await seek(a, 20);
    await keyboard.press('ArrowDown'); await keyboard.press('m'); assert.deepEqual(await volumes(a), [0, 0]);
    await keyboard.press('m'); assert.deepEqual(await volumes(a), [0.75, 0.75]);
    await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing);
    await again(a); await play(a);
    assert.ok((await now(a)).at < 10); assert.deepEqual(await volumes(a), [0.8, 0.8]);
  }),
], 180_000);
