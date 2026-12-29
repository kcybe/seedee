// What else goes on without the server: the lyrics of a disc that is kept, and the history of what is played.
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { lrclib, services } from '../../server/tests/lyrics.js';
import { stack } from '../../server/tests/stack.js';
import { home, suite } from './device.js';
import { back, cable, change, collection, hear, line, me, own, pause, press, row, signIn, somebody, stored, there, until, waiting, wind } from './steps.js';

const all = await Promise.all(Array.from({ length: 2 }, services));
after(() => all.forEach((x) => x.close()));
const LINES = '[00:00.00]שלום לך עולם\n[00:05.00]Hello again\n[00:10.00]סירת נייר על המים';
const lyricsHere = async (a) => (await stored(a, 'files')).filter((n) => n.startsWith('/api/lyrics?')).map((n) => { const q = new URLSearchParams(n.split('?')[1]); return `${q.get('title')} ${q.get('to') ?? '-'}`; }).sort();
const lyrics = async (a) => { if (await a.page.getByRole('button', { name: 'Lyrics' }).getAttribute('aria-pressed') !== 'true') await a.page.getByRole('button', { name: 'Lyrics' }).click(); };
const says = (a, text) => a.page.waitForFunction((t) => document.querySelector('.lyrics-note')?.textContent === t, text);
const keepOkComputer = async (s, who, on) => { await collection(s, who.person, 'MPREb_okcomp'); const a = await on({ as: who.person, at: '/album/MPREb_okcomp' }); await press(a, 'Keep on this device'); await line(a, 'On this device'); return a; };
// The server is there and says nothing, as one that has only just started may. Gives how to have it speak again.
async function silence(a) {
  const held = []; let mute = true;
  await a.page.route('**/api/**', (r) => (mute ? void held.push(r) : r.fallback()));
  return () => { mute = false; for (const r of held.splice(0)) r.fallback().catch(() => {}); }; // one that was given up meanwhile is gone
}
// Left at 40 seconds, and the app opened again.
async function left(a) {
  await a.page.click('#load'); await a.view('playing'); await a.playing();
  await a.page.evaluate(() => { __cd.deck.el.currentTime = 40; }); await a.page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 41);
  await a.page.reload(); await there(a);
}
// Asks for the disc, and the app gives its server up while the disc is still going in.
const askAndLose = (a) => a.page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); document.querySelector('#load').click(); setLink(false); });
const where = (a) => a.page.evaluate(() => [__cd.deck.playing, Math.floor(__cd.deck.el.currentTime), document.querySelector('#t-note').textContent]);
const waits = async (a) => { await a.view('playing'); await a.noted('Loading…'); assert.deepEqual(await where(a), [false, 41, 'Loading…']); };
const goesOn = (a) => a.page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime > 41.5);
const play = async (s, a) => { await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a); await wind(s, a); await press(a, 'Play disc'); await a.view('playing'); };

suite('without the server', (it) => [
  it('what was asked for ahead isn’t taken for how things are once the app has opened without it', async ({ s, on }) => {
    const person = await s.member('Ada'), a = await keepOkComputer(s, { person }, on);
    const b = await on({ as: person, context: a.context, first: `{ const real = window.fetch; window.homes = 0; window.fetch = async (at, ...more) => {
      const url = String(at?.url ?? at), late = performance.now() > 2500;
      if (url.endsWith('/api/home')) { if (!homes++) await new Promise((ok) => setTimeout(ok, 1500)); } else if (url.includes('/api/') && !late) throw new TypeError('gone');
      return real(at, ...more);
    }; }` });
    await b.page.waitForFunction(() => homes > 1); await there(b);
  }),
  it('a page that hangs doesn’t take its server for gone, and one whose timers are slow still gives up in time', async ({ s, on }) => {
    const a = await on({ as: (await somebody(s)).person });
    const answered = () => a.page.evaluate(async () => {
      const { greet } = await import('/src/lib/server.ts'), asking = greet('', 2000);
      for (const from = performance.now(); performance.now() - from < 3000;); // busy in one piece, for longer than it was given
      return !!(await asking);
    });
    assert.deepEqual([await answered(), await answered(), await answered()], [true, true, true]);
    await a.page.route('**/api/server', () => {}); // nobody answers
    // a hidden window gets its timers one a second, or one a minute
    const givenUp = (every, hidden) => a.page.evaluate(async ([every, hidden]) => {
      const { greet } = await import('/src/lib/server.ts'), soon = window.setTimeout;
      window.setTimeout = (f, ms) => soon(f, Math.max(ms, every));
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      const from = performance.now(), there = await greet('', 3000), took = performance.now() - from;
      window.setTimeout = soon; delete document.hidden;
      return there ? 0 : Math.round(took);
    }, [every, hidden]);
    for (const [every, hidden] of [[0, false], [1000, false], [4000, true]]) {
      const took = await givenUp(every, hidden);
      assert.ok(took >= 2900 && took < 6000, `with timers every ${every} ms, ${hidden ? 'hidden' : 'seen'}, it took ${took} ms to give up`);
    }
  }),
  it('a disc brings its lyrics, translated for the account, one after another and without waiting for them', async ({ s, on }) => {
    const [made] = all, ada = await somebody(s);
    let go, now = 0, most = 0; const held = new Promise((ok) => { go = ok; });
    made.answers['lrclib.net/api/search'] = async (q) => { most = Math.max(most, ++now); await held; now--; return lrclib(0, { syncedLyrics: LINES })(q); };
    await collection(s, ada.person, 'MPREb_okcomp');
    const a = await on({ as: ada.person, at: '/album/MPREb_okcomp' });
    await a.page.evaluate(async () => { await (await import('/src/lib/preferences.ts')).prefer({ translateTo: 'en', pronounce: true }); });
    await press(a, 'Keep on this device'); await line(a, 'On this device'); // though no lyrics have come yet
    await until(() => now); assert.deepEqual(await lyricsHere(a), []);
    go(); await until(async () => (await lyricsHere(a)).length === 4);
    assert.deepEqual([most, await lyricsHere(a)], [1, ['Airbag -', 'Airbag en', 'Paranoid Android -', 'Paranoid Android en']]);
    s.process.kill(); await s.gone;
    await play(s, a); await lyrics(a);
    await a.page.waitForFunction(() => document.querySelector('.line[aria-current]')?.textContent.startsWith('שלום לך עולם')); await a.page.locator('.lines small').first().waitFor(); // what is under the lines comes a moment after them
    assert.deepEqual(await a.page.$$eval('.lines li:first-child small', (x) => x.map((e) => e.textContent)), ['Sound 1', 'En: שלום לך עולם'], 'what was chosen is known here as well');
  }, { FAKE_LYRICS: all[0].url }),
  it('lyrics that can’t be had hold nothing up, are said to be missing, and come once there is a chance', async ({ s, on }) => {
    const [, made] = all, ada = await somebody(s), a = await on({ as: ada.person }), c = await cable(a);
    made.answers['lrclib.net/api/search'] = lrclib(0, { syncedLyrics: LINES });
    let down = /./, missed = 0;
    await a.page.route((u) => u.pathname === '/api/lyrics' && down.test(u.searchParams.get('title')), (r) => { missed++; return r.fulfill({ status: 502, json: { error: 'Lyrics can’t be reached right now' } }); });
    await collection(s, ada.person, 'MPREb_okcomp');
    await a.page.goto(`${home}/album/MPREb_okcomp`); await there(a);
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    await until(() => missed === 2); assert.deepEqual(await lyricsHere(a), []);
    // the next time the app opens one of them is there
    down = /Android/; await a.page.goto(home); await there(a); await until(async () => (await lyricsHere(a)).length);
    c.cut = true; await play(s, a); await lyrics(a);
    await a.page.waitForFunction(() => document.querySelectorAll('.line').length === 3);
    await a.page.evaluate(() => document.querySelector('#next').click()); await says(a, 'These lyrics aren’t on this device');
    assert.equal(await a.title(), 'Paranoid Android');
    down = /^$/; c.cut = false; await back(a); await a.page.waitForFunction(() => document.querySelectorAll('.line').length === 3); // by itself
  }, { FAKE_LYRICS: all[1].url }),
  it('what is played while the server is stopped is in Replay once it is back, and only once', async ({ s, on }) => {
    const ada = await somebody(s), before = Array.from({ length: 5 }, (_, n) => ({ at: Date.UTC(2025, 2, n + 1), song: 'everything0', title: 'Everything', artist: 'Radiohead', album: 'Kid A', disc: 'kid-a', ms: 60_000, heard: 60_000 })); // Replay wants a few to begin with
    s.yt.lasting(600); await ada.send(...before);
    const a = await keepOkComputer(s, ada, on), PORT = new URL(s.url).port;
    s.process.kill(); await s.gone;
    await play(s, a); await hear(a, 50); await a.page.evaluate(() => document.querySelector('#next').click()); await a.page.waitForFunction(() => __cd.S.track === 1); await hear(a, 40); await pause(a);
    await until(async () => (await waiting(a)).length > 1); assert.deepEqual(await waiting(a), ['Airbag', 'Paranoid Android']); // the player says a moment later that it paused
    await a.page.goto(`${home}/replay`); await there(a); await a.page.getByRole('heading', { name: 'No connection' }).waitFor();
    await a.page.goto(`${home}/rewind/2025`); await there(a); await a.page.getByRole('heading', { name: 'No connection' }).waitFor();
    await a.page.goto(`${home}/replay`); await there(a);
    const again = await stack({ SEEDEE_HOME: s.home, PORT, SEEDEE_ORIGINS: home });
    try {
      await back(a); await a.page.locator('.total').waitFor(); assert.equal(await a.page.textContent('.total'), '2 min'); // the page goes on by itself
      await until(async () => !(await waiting(a)).length); await a.page.goto(home); await there(a); await a.page.waitForTimeout(300);
      assert.deepEqual((await ada.all()).songs.map((x) => [x.pick.id, x.plays, x.ms]).sort(), [['airbag00000', 1, 50_000], ['everything0', 5, 300_000], ['paranoid000', 1, 40_000]]);
    } finally { await a.page.goto('about:blank'); await again.close(); }
  }),
  it('signing out needs the server, and takes the discs but not what still waits to be told', async ({ s, on }) => {
    const ada = await somebody(s), bob = await somebody(s, 'Bob');
    s.yt.lasting(600);
    const a = await keepOkComputer(s, ada, on), c = await cable(a), out = () => a.page.getByRole('button', { name: 'Sign out and remove 1 disc' }).click();
    c.cut = true;
    await play(s, a); await hear(a, 50); await pause(a);
    await a.page.goto(`${home}/settings`); await there(a);
    await row(a, 'Sign out'); await out(); await a.page.getByText('The server didn’t answer.').waitFor();
    assert.deepEqual([await waiting(a), (await stored(a, 'files')).includes('/api/stream/airbag00000')], [['Airbag'], true], 'nothing is gone');
    // the server is back, but doesn't take the plays
    await a.page.route('**/api/plays', (r) => r.abort()); c.cut = false; await back(a);
    await out(); await a.page.getByRole('link', { name: 'Sign in' }).waitFor();
    for (const store of ['about', 'rows', 'files', 'parts']) assert.deepEqual(await stored(a, store), [], store);
    await a.page.unroute('**/api/plays'); await signIn(a, bob.person); await a.page.goto(`${home}/replay`); await there(a);
    await a.page.getByRole('heading', { name: 'Your Replay starts here' }).waitFor();
    assert.deepEqual([(await bob.all()).plays, (await ada.all()).plays, await waiting(a)], [0, 0, ['Airbag']]);
    await a.page.goto(home); await there(a); await change(a, ada); await until(async () => !(await waiting(a)).length);
    assert.deepEqual([(await ada.all()).plays, (await ada.all()).ms, (await bob.all()).plays], [1, 50_000, 0]);
  }),
  it('the first account of a server that was set up anew is somebody else', async ({ s, on }) => {
    const ada = await somebody(s);
    s.yt.lasting(600);
    const a = await keepOkComputer(s, ada, on);
    await a.page.route('**/api/plays', (r) => r.abort());
    await play(s, a); await hear(a, 50); await pause(a); assert.deepEqual(await waiting(a), ['Airbag']);
    const other = await stack({ SEEDEE_ORIGINS: home });
    try {
      const bob = await somebody(other, 'Bob'); other.yt.lasting(600);
      assert.equal(bob.user, ada.user);
      await a.page.goto('about:blank'); await a.page.unroute('**/api/plays');
      await a.page.route('**/api/**', (r) => { const u = new URL(r.request().url()); return r.continue({ url: other.url + u.pathname + u.search }); });
      // Even if this device had missed that Ada is gone: it is Bob's pass that it opens with.
      await a.context.addInitScript(([token, key]) => location.protocol !== 'about:' && localStorage.setItem('seedee.server', JSON.stringify({ place: '', passes: { '': { token, key } } })), [bob.person.token, bob.person.key]);
      await a.page.goto(home); await there(a); await me(a, 'Bob').waitFor();
      for (const store of ['rows', 'files', 'parts']) await until(async () => !(await stored(a, store)).length);
      await wind(s, a); await a.page.click('#load'); await a.view('playing'); await hear(a, 40); await pause(a);
      await until(async () => (await bob.all()).plays); await until(async () => (await waiting(a)).length < 2); // the device hears a moment later that the server has it
      assert.deepEqual([(await bob.all()).ms, await waiting(a)], [40_000, ['Airbag']]);
      // with an account itself what waits for it goes too, also what is playing at that moment
      await a.page.route('**/api/plays', (r) => r.abort()); await a.page.click('#play'); await hear(a, 40); assert.equal((await waiting(a)).length, 2);
      await a.page.click('#back'); await own(a, 'Settings', 'Bob');
      await row(a, 'Delete account'); await a.page.getByLabel('Password').fill(bob.person.password); await a.page.getByRole('button', { name: 'Delete account and collection' }).click();
      await a.page.getByRole('link', { name: 'Sign in' }).waitFor(); await hear(a, 1); assert.deepEqual(await waiting(a), ['Airbag']);
    } finally { await a.page.goto('about:blank'); await other.close(); }
  }),
  it('a disc asked for while the server says nothing waits for it, and starts by itself where it was left', async ({ s, on }) => {
    s.yt.lasting(120);
    const a = await on({ as: (await somebody(s)).person });
    await left(a);
    const speak = await silence(a);
    await askAndLose(a); await waits(a);
    speak(); await goesOn(a);
    // one that was playing has been cut off, and says so. Asked for again, it waits as well.
    const again = await silence(a), broken = (r) => r.abort();
    await a.page.route('**/api/stream/**', broken);
    await a.page.evaluate(async () => { (await import('/src/lib/server.ts')).setLink(false); __cd.deck.dispatchEvent(new CustomEvent('fail', { detail: __cd.deck.current })); });
    await a.noted('The music was cut off.');
    await a.page.unroute('**/api/stream/**', broken);
    const at = (await where(a))[1];
    await a.page.click('#play'); await a.noted('Loading…');
    again(); await a.page.waitForFunction((at) => __cd.deck.playing && __cd.deck.el.currentTime > at + 0.5, at);
  }),
  it('the waiting is over at a press of play, and the next one asks again', async ({ s, on }) => {
    s.yt.lasting(120);
    const a = await on({ as: (await somebody(s)).person });
    await left(a);
    const speak = await silence(a);
    await askAndLose(a); await waits(a);
    await a.page.click('#play'); await a.page.waitForFunction(() => !document.querySelector('#t-note').textContent.startsWith('Loading'));
    await a.page.click('#play'); await a.noted('Loading…'); // and once more, to leave it alone
    await a.page.click('#play');
    speak(); await a.page.waitForTimeout(3000);
    assert.equal((await where(a))[0], false, 'it doesn’t start by itself any more');
    await a.page.click('#play'); await goesOn(a);
  }),
  it('an app whose first question gets no answer goes on by itself once there is one', async ({ s, on }) => {
    const a = await on({ as: (await somebody(s)).person }), speak = await silence(a);
    await a.page.reload();
    await a.page.getByRole('heading', { name: 'No answer' }).waitFor({ timeout: 30_000 });
    await a.page.getByRole('alert').getByText('goes on by itself').waitFor();
    speak(); await there(a);
  }),
]);
