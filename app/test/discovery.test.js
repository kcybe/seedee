// Finding new music, as somebody sees it. The made-up radios are in server/tests/discovery_world.js.
import assert from 'node:assert/strict';
import { home, suite } from './device.js';
import { change, hear, pause, somebody, until, waiting, wind } from './steps.js';

const count = (page, selector) => page.locator(selector).count();
const visitors = (a) => a.page.evaluate(() => __cd.catalog.filter((d) => d.kind === 'Mix').map((d) => d.title));
const eject = async (a) => { await a.page.click('#eject'); await a.view('browse'); await a.page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); };

suite('discovery', (it) => [
  it('a mix is only lent: it leaves when it is ejected or the app is closed, and stays when it is added', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/store' }), mix = a.page.locator('.mixes li', { hasText: 'Daily Mix 1' });
    s.yt.lasting(200);
    await mix.getByRole('link').click();
    await a.page.locator('.album').getByRole('heading', { name: 'Daily Mix 1' }).waitFor();
    await a.page.locator('.list.mix li').nth(7).waitFor();
    await a.page.locator('.list.mix li').nth(1).getByRole('button').first().click();
    await a.view('playing'); await a.playing();
    assert.deepEqual(await a.shelf(), ['Daily Mix 1', 'Kid A']);
    const second = await a.page.evaluate(() => __cd.catalog[0].tracks[1]);
    assert.equal(await a.title(), second.title); await a.noted(second.by);
    await eject(a);
    assert.deepEqual(await a.shelf(), ['Kid A']); await a.front('Kid A');

    await a.page.goto(`${home}/store`); await mix.getByRole('button').click();
    await a.view('playing'); await a.playing();
    await a.page.reload(); await a.view('browse');
    assert.deepEqual(await a.shelf(), ['Kid A']);

    await a.page.goto(`${home}/store`); await mix.getByRole('button').click();
    await a.view('playing'); await a.playing();
    await a.page.locator('.sleeve').getByRole('button', { name: 'Add to collection' }).click();
    await a.page.waitForFunction(() => !document.querySelector('.keep'));
    assert.equal(await a.page.evaluate(() => __cd.deck.playing), true, 'it plays on');
    await eject(a);
    assert.deepEqual((await a.shelf()).sort(), ['Daily Mix 1', 'Kid A']);
    const phone = await on({ as: ada });
    assert.deepEqual((await phone.shelf()).sort(), ['Daily Mix 1', 'Kid A']);
  }),
  it('a radio starts from a song or an artist, goes on without an end, and makes way for the next', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp' }), songs = () => a.page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks.map((t) => t.yt[0]));
    s.yt.lasting(200);
    await a.page.locator('.list').getByRole('button', { name: 'Start radio from Airbag' }).click();
    await a.view('playing'); await a.playing();
    assert.deepEqual(await visitors(a), ['Airbag radio']);
    const first = await songs();
    await a.page.locator('#tracks li > button:first-child').nth(first.length - 2).click(); await a.playing();
    await a.page.waitForFunction((n) => document.querySelectorAll('#tracks li').length > n, first.length);
    const more = await songs();
    assert.deepEqual(more.slice(0, first.length), first); assert.equal(new Set(more).size, more.length, 'no song twice');
    await a.page.click('#next'); await a.page.click('#next'); await a.page.waitForFunction((n) => __cd.S.track === n, first.length); await a.playing();

    await a.page.goBack(); await a.page.getByRole('link', { name: 'Radiohead', exact: true }).first().click();
    await a.page.locator('.artist').getByRole('button', { name: 'Start radio' }).click();
    await a.page.waitForFunction(() => __cd.catalog[__cd.S.loaded]?.title === 'Radiohead radio' && !__cd.S.busy); await a.playing();
    assert.deepEqual(await visitors(a), ['Radiohead radio']);

    const guest = await on({ at: '/' });
    assert.equal(await count(guest.page, '.tune'), 0);
  }),
  it('songs to try start at their best part and go on by themselves, while the disc in the player waits', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, name = () => page.textContent('.feed h1');
    s.yt.lasting(200);
    await page.click('#load'); await a.view('playing'); await a.playing();
    await page.evaluate(() => { window.sounds = []; const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el) { window.sample = this; sounds.push(this); } return play.call(this); }; });
    const playing = () => page.waitForFunction(() => window.sample && !sample.paused && sample.currentTime > 0), other = (than) => page.waitForFunction((t) => document.querySelector('.feed h1').textContent !== t, than);
    await page.keyboard.press('Escape'); await a.view('browse');
    await page.getByRole('link', { name: 'Store', exact: true }).click();
    await page.getByRole('link', { name: 'Discover new songs' }).click();
    await playing();
    await page.waitForFunction(() => !__cd.deck.playing);
    const at = await page.evaluate(() => sample.currentTime);
    assert.ok(at > 55 && at < 70, `it starts at ${at}`);

    const turn = async (job) => { const was = await name(); await page.evaluate(() => { window.sample = null; }); await job(); await other(was); await playing(); return name(); };
    const two = await turn(() => page.keyboard.press('ArrowDown'));
    // its half minute is over, and somebody goes back at once: it begins again
    const now = await page.evaluate(async () => {
      const [last] = window.sounds.slice(-1), name = () => document.querySelector('.feed h1').textContent, was = name(), change = async (than) => { while (name() === than) await new Promise(requestAnimationFrame); return name(); };
      last.currentTime += 30; const after = await change(was); window.sample = null; dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); return change(after);
    });
    await playing(); assert.deepEqual([now, await name()], [two, two]); assert.ok(await page.evaluate(() => sample.currentTime) < 70);
    await turn(() => page.getByRole('button', { name: 'Not for me' }).click());
    await page.getByRole('button', { name: 'Previous song' }).click(); await page.locator('.feed [aria-pressed=true]', { hasText: 'Not for me' }).waitFor();
    await page.keyboard.press('ArrowDown'); await other(two);
    // on a phone the next case looks in from below, and can be pressed
    await page.setViewportSize({ width: 390, height: 844 });
    const seen = await page.evaluate(() => innerHeight - document.querySelector('.peek').getBoundingClientRect().top); assert.ok(seen > 40 && seen < 160, `${seen}px of it`);
    await turn(() => page.getByRole('button', { name: 'Next song' }).click({ position: { x: 60, y: 20 } }));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Pause', exact: true }).first().click(); await page.waitForFunction(() => sample.paused);
    await page.getByRole('button', { name: 'Listen', exact: true }).click(); await playing();

    // gone again, the disc goes on
    await page.goBack(); await page.waitForFunction(() => sample.paused && __cd.deck.playing);
    await page.getByRole('link', { name: 'Discover new songs' }).click(); await playing();
    const song = await name(), record = await page.textContent('.feed .facts');
    await page.getByRole('button', { name: `Play ${record}` }).click();
    await page.waitForFunction((t) => document.querySelector('#t-title').textContent === t && !__cd.S.busy, song); await a.playing();
    assert.equal(await page.evaluate(() => sample.paused), true);
    assert.deepEqual((await a.shelf()).sort(), [record, 'Kid A'].sort());
    const phone = await on({ as: ada });
    assert.deepEqual(await phone.shelf(), ['Kid A'], 'it was only lent');
  }),
  it('a song that is chosen again while it fades out plays, also if it was still loading', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a; s.yt.lasting(200);
    let first, next = false, go; const held = new Promise((ok) => { go = ok; }); // the connection is slow after the first song
    await page.route('**/api/stream/**', async (r) => { const { pathname } = new URL(r.request().url()); first ??= pathname; if (pathname !== first) { next = true; await held; } return r.fallback(); });
    await page.evaluate(() => { const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el) window.sample = this; return play.call(this); }; });
    const playing = () => until(() => page.evaluate(async () => (await import('/src/lib/feed.ts')).feed.now.sound === 'playing' && !sample.paused && sample.currentTime > 55)), name = () => page.textContent('.feed h1');
    await page.getByRole('link', { name: 'Store', exact: true }).click(); await page.getByRole('link', { name: 'Discover new songs' }).click(); await playing(); const was = await name();
    await until(() => next); // it is asked for before it is its turn
    await page.evaluate(() => { for (const key of ['ArrowDown', 'ArrowUp', 'ArrowDown']) dispatchEvent(new KeyboardEvent('keydown', { key })); });
    await page.waitForTimeout(600); go(); await playing(); assert.notEqual(await name(), was);
  }),
  it('nothing begins once somebody is past the last song or has paused, also if it comes while it fades out', async ({ s, on }) => {
    s.yt.lasting(200); const a = await on({ as: await s.member('Ada') }), { page } = a, samples = await (await s.call.as(await s.member('Bob'))('/api/store/samples', { method: 'POST', body: {} })).data;
    const [one, two] = samples.map((d) => d.pick.id), press = (key) => page.evaluate((key) => { const t = performance.now(); performance.now = () => t; /* it goes on fading for as long as that takes here */ dispatchEvent(new KeyboardEvent('keydown', { key })); }, key);
    let given, held, go, asked;
    await page.route('**/api/store/samples', (r) => { const json = given ? [] : samples.slice(0, 2); given = true; return r.fulfill({ json }); });
    await page.route((u) => u.pathname === `/api/store/best/${two}` || u.pathname === `/api/stream/${two}`, async (r) => { const what = r.request().url().includes('/best/') ? 'best' : 'stream'; asked.push(what); if (what === held) await new Promise((ok) => { go = ok; }); return r.fallback(); });
    await page.addInitScript(() => { window.els = new Set(); window.begun = []; const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el && !els.has(this)) { els.add(this); this.addEventListener('playing', () => begun.push(this.src)); } return play.call(this); }; });
    const now = () => page.evaluate(async () => { const { feed } = await import('/src/lib/feed.ts'); return { sound: feed.now.sound, on: [...els].filter((e) => !e.paused).map((e) => new URL(e.src).pathname.split('/').at(-1)) }; });
    // what the second song waits for, and what is pressed meanwhile
    for (const [what, key] of [['best', 'ArrowDown'], ['stream', 'ArrowDown'], ['stream', ' ']]) {
      const why = `“${key}” while the ${what} is on its way`; given = false; go = null; held = what; asked = [];
      await page.goto(`${home}/store`); await a.view('browse'); await page.getByRole('link', { name: 'Discover new songs' }).click();
      await until(async () => { const { sound, on } = await now(); return sound === 'playing' && on.includes(one); }); await until(() => go);
      await press('ArrowDown'); if (what === 'stream') await until(async () => (await now()).on.includes(two)); // told to play, and nothing there yet
      await press(key); await page.waitForTimeout(100); held = ''; go(); // and what it asks for next
      if (what === 'stream') await until(() => page.evaluate((id) => begun.some((src) => src.includes(`/${id}?`)), two)); // it has come, and isn’t heard
      else { await until(() => asked.includes('stream')); await page.waitForTimeout(1000); } // it has come by now, and would play
      if (key === ' ') await page.evaluate(() => els.forEach((e) => e.dispatchEvent(new Event('waiting')))); // as when it runs dry just then
      await page.evaluate(() => { delete performance.now; }); await page.waitForTimeout(600); const { sound, on } = await now(); assert.deepEqual(on, [], why);
      if (key === ' ') assert.equal(sound, 'paused', why); else await page.getByRole('heading', { name: 'That’s all for now' }).waitFor();
    }
  }),
  it('while songs are tried, the lock screen and the media keys are theirs, and then the disc’s again', async ({ s, on }) => {
    s.yt.lasting(200);
    const a = await on({ as: await s.member('Ada') }), { page } = a, name = () => page.textContent('.feed h1'), feed = () => page.getByRole('link', { name: 'Discover new songs' }).click();
    await page.addInitScript(() => { window.keys = {}; const set = MediaSession.prototype.setActionHandler; MediaSession.prototype.setActionHandler = function (k, f) { window.keys[k] = f; set.call(this, k, f); }; }); await page.reload(); await a.view('browse');
    const now = () => page.evaluate(async () => { const { feed } = await import('/src/lib/feed.ts'), { playbackState, metadata: m } = navigator.mediaSession; return [playbackState, m?.title, feed.now.sound, __cd.deck.on]; });
    const is = async (...what) => { let last; await until(async () => JSON.stringify(last = await now()) === JSON.stringify(what), 6000).catch(() => assert.deepEqual(last, what)); }, key = (k) => page.evaluate((k) => keys[k]({ action: k }), k);
    await page.click('#load'); await a.view('playing'); await a.playing(); const disc = await a.title(); await page.keyboard.press('Escape'); await a.view('browse');
    await page.getByRole('link', { name: 'Store', exact: true }).click(); await feed(); await page.waitForSelector('.feed h1'); const one = await name();
    await is('playing', one, 'playing', false); assert.equal(await page.evaluate(() => fetch(navigator.mediaSession.metadata.artwork[0].src).then((r) => r.status)), 200);
    await key('pause'); await is('paused', one, 'paused', false); await key('play'); await is('playing', one, 'playing', false);
    await key('nexttrack'); await page.waitForFunction((t) => document.querySelector('.feed h1').textContent !== t, one); await is('playing', await name(), 'playing', false);
    await key('previoustrack'); await is('playing', one, 'playing', false); assert.equal(await page.evaluate(() => keys.seekto), null);
    // the disc goes on where the songs made it wait, and works by the keys again
    await page.goBack(); await is('playing', disc, 'playing', true); await key('nexttrack'); await page.waitForFunction(() => __cd.S.track === 1); await a.playing(); const second = await a.title();
    // but not when somebody wanted it quiet
    await feed(); await page.waitForSelector('.feed h1'); await is('playing', await name(), 'playing', false); await key('pause'); await page.goBack(); await page.waitForTimeout(800); await is('paused', second, 'paused', false);
    await key('play'); await a.playing();
  }),
  it('a browser that wants a tap for every sound plays one song to try after another', async ({ s, on }) => {
    s.yt.lasting(200);
    const a = await on({ as: await s.member('Ada') }), { page } = a;
    // the same songs again after the page was loaded anew: the made-up store has few, and none are left once it has made its mixes of them
    let same; await page.route('**/api/store/samples', async (r) => { same ??= await r.fetch({ url: `${s.url}/api/store/samples` }).then((g) => g.json()); return r.fulfill({ json: same }); });
    // as Safari has it: an element that has played inside a tap may play later
    await page.addInitScript(() => {
      const { play } = HTMLMediaElement.prototype, may = new WeakSet(); let tap = false; window.songs = [];
      addEventListener('click', () => { tap = true; setTimeout(() => { tap = false; }); }, true);
      HTMLMediaElement.prototype.play = function () { if (tap) may.add(this); if (!may.has(this)) return Promise.reject(new DOMException('', 'NotAllowedError')); if (this.src.includes('/api/')) window.songs.push(this); return play.call(this); };
    });
    await page.goto(`${home}/store`); await a.view('browse');
    const on3 = async () => { for (let n = 1; n < 4; n++) { await page.waitForFunction((n) => window.songs.length === n && !window.songs[n - 1].paused && window.songs[n - 1].currentTime > 0, n); await page.evaluate(() => { window.songs.at(-1).currentTime += 30; }); } };
    await page.getByRole('link', { name: 'Discover new songs' }).click(); await on3();
    // opened by itself, it asks for that tap
    await page.reload(); await until(() => page.evaluate(async () => (await import('/src/lib/feed.ts')).feed.now.sound === 'blocked'));
    await page.getByRole('button', { name: 'Listen', exact: true }).click(); await on3();
  }),
  it('what somebody says of a song to try, and what they were about to play, is nothing to the next person', async ({ s, on }) => {
    const bob = await somebody(s, 'Bob'), a = await on({ as: await s.member('Ada') }), { page } = a, name = () => page.textContent('.feed h1'), dislike = page.getByRole('button', { name: 'Not for me' });
    const discover = async () => { await page.getByRole('link', { name: 'Store', exact: true }).click(); await page.getByRole('link', { name: 'Discover new songs' }).click(); };
    let same; await page.route('**/api/store/samples', async (r) => { same ??= await r.fetch({ url: `${s.url}/api/store/samples` }).then((g) => g.json()); return r.fulfill({ json: same }); }); // both are offered the same
    await discover(); const first = await name(); await dislike.click(); await page.waitForFunction((t) => document.querySelector('.feed h1')?.textContent !== t, first);
    await page.keyboard.press('ArrowUp'); await page.waitForFunction((t) => document.querySelector('.feed h1')?.textContent === t, first); assert.equal(await dislike.getAttribute('aria-pressed'), 'true');
    let go; const held = new Promise((ok) => { go = ok; }), asked = [];
    await page.route('**/api/store/album/**', async (r) => { asked.push(1); await held; return r.fallback(); });
    await page.locator('.feed').getByRole('button', { name: /^Play / }).click(); await until(() => asked.length);
    await page.click('#store-close'); await change(a, bob); go(); await page.waitForTimeout(500);
    assert.deepEqual(await a.shelf(), ['Kid A']);
    await discover(); assert.deepEqual([await name(), await dislike.getAttribute('aria-pressed')], [first, 'false']);
  }),
  it('a song on a mix counts for its own artist and record, also when the mix is gone', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/store' }), { page } = a;
    const mix = page.locator('.mixes li', { hasText: 'Daily Mix 1' }).getByRole('button'); await mix.waitFor(); await wind(s, a); await mix.click(); await a.view('playing');
    const [n, t] = await page.evaluate(() => { const { tracks } = __cd.catalog[__cd.S.loaded], n = tracks.findIndex((t) => t.on && t.by !== 'Radiohead'); return [n, tracks[n]]; });
    await page.locator('#tracks li > button:first-child').nth(n).click(); await page.waitForFunction((n) => __cd.S.track === n && !__cd.S.busy, n);
    await hear(a, 40); await pause(a); await until(async () => (await ada.all()).plays);
    const { artists: [artist, ...others], discs, songs: [song] } = await ada.all(), seen = (d) => [d.id, d.title, d.artist, d.art.split('&key=')[0]];
    assert.deepEqual([artist.name, artist.id, artist.plays, others], [t.by, t.byId, 1, []]);
    assert.deepEqual(discs.map(seen), [seen({ ...t.on, artist: t.by })], 'no mix among the records');
    assert.deepEqual([song.pick, ...seen(song)], [{ id: t.yt[0], title: t.title }, ...seen(discs[0])]);

    await eject(a); assert.deepEqual(await a.shelf(), ['Kid A']);
    await ada.send(...[1, 2, 3, 4].map((h) => ({ at: Date.now() - h * 36e5, song: t.yt[0], title: t.title, artist: t.by, artistId: t.byId, album: t.on.title, disc: t.on.id, ms: t.ms, heard: t.ms }))); // Replay needs a few to begin with
    await page.goto(`${home}/replay`); await page.getByRole('button', { name: `Play ${t.title} by ${t.by}` }).click(); await a.view('playing'); await a.playing();
    assert.deepEqual([await a.title(), await page.textContent('#s-title')], [t.title, t.on.title]);
  }),
  it('what is heard of the songs to try is no listening', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person }), { page } = a, name = () => page.textContent('.feed h1');
    await page.evaluate(() => { const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { if (this !== __cd.deck.el) window.sample = this; return play.call(this); }; });
    await wind(s, a); await page.click('#load'); await a.view('playing'); await hear(a, 40);
    await page.keyboard.press('Escape'); await a.view('browse'); await page.getByRole('link', { name: 'Store', exact: true }).click(); await page.getByRole('link', { name: 'Discover new songs' }).click();
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(() => window.sample && !sample.paused && sample.readyState > 2 && !__cd.deck.playing); const was = await name();
      await page.evaluate(() => { const el = sample; window.sample = null; for (let i = 0; i < 6; i++) __hear(5.1, el); }); await page.waitForFunction((t) => document.querySelector('.feed h1').textContent !== t, was);
    }
    await page.click('#store-close'); await page.click('#mini'); await a.view('playing'); await hear(a, 10); await pause(a); await until(async () => (await ada.all()).ms === 50_000); await until(async () => !(await waiting(a)).length); // the device hears a moment later that the server has it
    const { plays, songs } = await ada.all();
    assert.deepEqual([plays, songs.map((x) => x.pick.title)], [1, ['Everything In Its Right Place']], 'only the disc, which waited meanwhile');
  }),
  it('a radio gets longer while the lyrics are open and the song is counted', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/album/MPREb_okcomp' }), { page } = a, asked = [], songs = () => page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks);
    await page.route('**/api/lyrics?*', (r) => { const q = Object.fromEntries(new URL(r.request().url()).searchParams); asked.push(q); return r.fulfill({ json: { kind: 'lines', source: 'LRCLIB', lang: 'en', lines: [0, 1, 2].map((i) => ({ text: `${q.title}, line ${i + 1}`, start: i * 15, end: i * 15 + 14 })) } }); });
    let more; const held = new Promise((ok) => { more = ok; });
    await page.route('**/api/store/radio/*', async (r) => { await held; return r.fallback(); });
    const start = page.locator('.list').getByRole('button', { name: 'Start radio from Airbag' }); await start.waitFor(); await wind(s, a); await start.click(); await a.view('playing');
    const n = (await songs()).length - 1, [last] = (await songs()).slice(-1), line = (text) => page.waitForFunction((t) => document.querySelector('.line[aria-current]')?.textContent === t, text);
    await page.locator('#tracks li > button:first-child').nth(n).click(); await page.waitForFunction((n) => __cd.S.track === n && !__cd.S.busy, n);
    await page.getByRole('button', { name: 'Lyrics' }).click(); await hear(a, 20); await line(`${last.title}, line 2`);
    await page.evaluate(() => { window.pane = document.querySelector('.lines'); });
    const before = asked.length; more(); await page.waitForFunction((n) => __cd.catalog[__cd.S.loaded].tracks.length > n, n + 1);
    await hear(a, 20); await line(`${last.title}, line 3`);
    assert.equal(await page.evaluate(() => document.querySelector('.lines') === window.pane), true, 'the words stay where they are');
    assert.equal(asked.slice(before).filter((q) => q.title === last.title).length, 0, 'and aren’t asked for again');

    const next = (await songs())[n + 1]; await page.click('#next'); await a.noted(next.by); await hear(a, 40); await line(`${next.title}, line 3`); await pause(a);
    assert.equal(asked.find((q) => q.title === next.title).album, next.on.title, 'its own record, not the radio');
    await until(async () => (await ada.all()).plays === 2);
    assert.deepEqual((await ada.all()).songs.map((x) => [x.pick.title, x.artist, x.title, x.ms]).sort(), [last, next].map((t) => [t.title, t.by, t.on.title, 40_000]).sort(), 'each once, as much as was heard');
  }),
  it('the microphone finds the record of the song that is playing', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/store' }), { page } = a, mic = page.getByRole('link', { name: 'Find the song that is playing here' });
    await page.evaluate(() => {
      window.allowed = false; window.said = []; // on an iPhone a page that only plays gets no microphone
      Object.defineProperty(navigator, 'audioSession', { value: { type: 'playback' }, configurable: true });
      navigator.mediaDevices.getUserMedia = async () => {
        said.push(navigator.audioSession.type);
        if (!window.allowed) throw new DOMException('no', 'NotAllowedError');
        const c = new AudioContext(), to = c.createMediaStreamDestination();
        for (const f of [440, 980, 1700, 2900]) { const o = c.createOscillator(), g = c.createGain(), beat = c.createOscillator(); o.frequency.value = f; g.gain.value = 0.05; beat.frequency.value = f / 300; beat.connect(g.gain); o.connect(g).connect(to); o.start(); beat.start(); }
        window.mic = to.stream; return to.stream;
      };
    });
    await mic.click();
    await page.getByRole('heading', { name: 'The microphone is off' }).waitFor();
    assert.deepEqual(await page.evaluate(() => [[...new Set(said)], navigator.audioSession.type]), [['play-and-record'], 'playback']);
    await page.evaluate(() => { window.allowed = true; });
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('heading', { name: 'Listening…' }).waitFor();
    await page.locator('.album').getByRole('heading', { name: 'Kid A' }).waitFor();
    assert.match(await page.locator('.list [aria-current=true]').textContent(), /Idioteque/);
    assert.equal(await page.evaluate(() => window.mic.getTracks()[0].readyState), 'ended', 'it doesn’t go on listening');
    assert.deepEqual(await page.evaluate(() => [[...new Set(said)], navigator.audioSession.type]), [['play-and-record'], 'playback'], 'and songs sound as before');
    await page.goBack(); await a.at('/store');

    const guest = await on({ at: '/' });
    await guest.page.keyboard.press('/');
    assert.equal(await count(guest.page, '.mic'), 0);
  }),
  it('mixes that don’t load can be asked for again, and leaving out AI asks for new ones', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/account' }), { page } = a, asked = []; let broken = true;
    await page.route('**/api/store/mixes*', (r) => { asked.push(r.request().url()); return broken ? r.fulfill({ status: 503, json: { error: 'Later' } }) : r.fallback(); });
    const store = () => page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Store', exact: true }).click();
    await store(); await page.getByText('Your mixes didn’t load').waitFor();
    broken = false; await page.getByRole('button', { name: 'Try again' }).click();
    await page.locator('.mixes a').first().waitFor();
    const before = asked.length;
    await page.goBack(); const ai = page.getByRole('switch', { name: 'Don’t suggest artists made by AI' });
    await ai.click(); await store(); await page.locator('.mixes a').first().waitFor();
    assert.equal(asked.length, before + 1);
    const phone = await on({ as: ada, at: '/account' });
    assert.equal(await phone.page.getByRole('switch', { name: 'Don’t suggest artists made by AI' }).isChecked(), true);
  }),
]);

// Discover with the first `n` of nine songs, and more only when `net` gives them. Each lasts a minute, of which the half after its tenth second is played.
async function discover({ s, on }, n = 9) {
  s.yt.lasting(60);
  const songs = (await s.call.as(await s.member('Bob'))('/api/store/samples', { method: 'POST', body: {} })).data.slice(0, 9), ids = songs.map((d) => d.pick.id);
  const net = { more: () => [], best: 10, bad: [], asked: [], stream: () => {} }, first = () => { window.failed = []; window.voices = []; window.Audio = class extends Audio { constructor() { super(); voices.push(this); this.addEventListener('error', () => failed.push(this.src.split('/').at(-1).split('?')[0])); } }; };
  const a = await on({ as: await s.member('Ada'), at: '/store', first }), { page } = a; let given = false;
  await page.route('**/api/store/samples', async (r) => { const json = given ? await net.more() : songs.slice(0, n); given = true; return r.fulfill({ json }); });
  await page.route('**/api/store/best/**', (r) => r.fulfill({ json: { s: net.best } }));
  await page.route('**/api/stream/**', async (r) => { const at = ids.indexOf(new URL(r.request().url()).pathname.split('/').at(-1)); if (at < 0) return r.fallback(); net.asked.push(at); await net.stream(at); return net.bad.includes(at) ? r.fulfill({ status: 404, body: '' }) : r.fallback(); });
  // what is shown, what it says it does, and what is heard and from where: songs by their number
  const now = () => page.evaluate(async (ids) => { const { feed } = await import('/src/lib/feed.ts'), id = (v) => ids.indexOf(v.src.split('/').at(-1).split('?')[0]), on = voices.filter((v) => !v.paused && !v.error && id(v) >= 0); return { at: feed.now.at, of: feed.now.songs.length, sound: feed.now.sound, on: on.map(id), part: on.map((v) => v.currentTime - 10)[0], failed: failed.map((x) => ids.indexOf(x)) }; }, ids);
  const is = async (why, right) => { let last; await until(async () => right(last = await now())).catch(() => assert.fail(`${why}: ${JSON.stringify(last)}`)); return last; };
  return {
    page, net, now, is, songs, key: (key) => page.evaluate((key) => { dispatchEvent(new KeyboardEvent('keydown', { key })); }, key), listen: () => page.getByRole('button', { name: 'Listen', exact: true }).click(),
    open: () => page.getByRole('link', { name: 'Discover new songs' }).click(), plays: (n, why = `song ${n} plays`) => is(why, ({ at, sound, on }) => at === n && sound === 'playing' && `${on}` === `${n}`),
    over: () => page.getByRole('heading', { name: 'That’s all for now' }).waitFor(), jump: (by) => page.evaluate((by) => { voices.find((v) => !v.paused && v.src.includes('/api/')).currentTime += by; }, by),
  };
}

suite('songs to try', (it) => [
  it('a song to try that could not be made ready is asked for again when its turn comes, and else passed over', async (t) => {
    const f = await discover(t); f.net.bad = [1, 2]; await f.open(); await f.plays(0);
    await f.is('the next one fails before its turn', ({ failed }) => failed.includes(1)); f.net.bad = [2]; await f.key('ArrowDown'); await f.plays(1, 'it can be had by now');
    await f.is('and the one after it', ({ failed }) => failed.includes(2)); await f.key('ArrowDown'); await f.plays(3, 'the one that can’t be had is passed over');
    assert.equal(f.net.asked.filter((n) => n === 2).length, 2);
  }),
  it('three songs to try that fail end it, and Listen begins again', async (t) => {
    let go; const held = new Promise((ok) => { go = ok; }), f = await discover(t), silent = (n) => f.is(`silent at ${n}`, ({ at, sound, on }) => at === n && sound === 'silent' && !on.length);
    f.net.bad = [1, 2, 3, 4, 5]; f.net.stream = (n) => n === 1 && held; await f.open(); await f.plays(0);
    await f.key('ArrowDown'); await f.is('the first of them is told to play', ({ on }) => on.includes(1)); go(); await silent(3); await f.page.getByText('The songs don’t play right now. Try again in a while.').waitFor();
    assert.deepEqual(f.net.asked.filter((n) => n > 3), [], 'the others are left alone');
    await f.listen(); await silent(5); assert.deepEqual(f.net.asked.filter((n) => n > 5), []);
    f.net.bad = []; await f.listen(); await f.plays(5); await f.key('ArrowDown'); await f.plays(6);
  }),
  it('songs to try that come after the page has opened play, unless somebody has paused or left', async (t) => {
    const f = await discover(t, 1), { page, net, songs } = f, close = () => page.click('#store-close'), store = () => page.getByRole('link', { name: 'Store', exact: true }).last().click(); let go;
    await f.open(); await f.plays(0); await f.key('ArrowDown'); await f.over(); await f.is('all of them were heard', ({ on }) => !on.length);
    const back = async () => { go = null; net.more = () => new Promise((ok) => { go = ok; }); await store(); await f.open(); await f.over(); await until(() => go); net.more = () => []; };
    await close(); await back(); go(songs.slice(1, 2)); await f.plays(1);
    await f.key('ArrowDown'); await f.over(); await close(); await back(); await f.key(' '); go(songs.slice(2, 3)); // paused before they come
    await page.getByRole('heading', { name: songs[2].pick.title, exact: true }).waitFor(); assert.equal((await f.now()).sound, 'paused'); await f.listen(); await f.plays(2);
    await f.key('ArrowDown'); await f.over(); await close(); await back(); await close(); go(songs.slice(3, 4)); // gone before they come
    const { on } = await f.is('they have come', ({ of }) => of === 4); assert.deepEqual(on, []); await store(); await f.open(); await f.plays(3);
  }),
  it('songs to try make way for others when those by AI are left out, and what is no longer shown isn’t heard', async (t) => {
    const f = await discover(t, 2), { page, net, songs } = f, first = (n) => f.is(`song ${n} plays first`, ({ at, sound, on }) => !at && sound === 'playing' && `${on}` === `${n}`); let go;
    const others = async (n) => { await until(() => go); await f.is('the one before is gone', ({ on, of }) => !of && !on.length); go(songs.slice(n, n + 2)); go = null; await first(n); };
    net.more = () => new Promise((ok) => { go = ok; }); await f.open(); await f.plays(0);
    await page.click('#store-close'); await page.getByRole('link', { name: /^Your account/ }).click(); await page.getByRole('switch', { name: 'Don’t suggest artists made by AI' }).click();
    await page.getByRole('link', { name: 'Store', exact: true }).last().click(); await f.open(); await others(2);
    // switched on another device, which this one may hear of while Discover is open and plays
    await page.evaluate(async () => { void (await import('/src/lib/feed.ts')).fillFeed('Ada, once more'); }); await others(4);
  }),
  it('songs to try stay paused, also when the one that loads fails or its half minute ends just then', async (t) => {
    const f = await discover(t), { page, net } = f; let go; const held = new Promise((ok) => { go = ok; });
    net.bad = [1]; net.stream = (n) => n === 1 && held; await f.open(); await f.plays(0); await f.key('ArrowDown'); await f.is('it is told to play', ({ on }) => on.includes(1));
    await f.key(' '); go(); const { at, sound } = await f.is('it fails', ({ failed }) => failed.includes(1)); assert.deepEqual([at, sound], [1, 'paused']);
    await f.listen(); await f.plays(2, 'Listen passes over it');
    // the first ends half a minute after its best part began, the other one because there is no more of it
    for (const [n, best, by, what] of [[3, 10, 30, 'timeupdate'], [5, 40, 19.9, 'ended']]) {
      net.best = best; await f.key('ArrowDown'); await f.plays(n - (n === 5)); if (n === 5) { await f.key('ArrowDown'); await f.plays(n); }
      await page.evaluate(([by, what]) => { const t = performance.now(), v = voices.find((v) => !v.paused && v.src.includes('/api/')); window.ended = new Promise((ok) => v.addEventListener(what, ok, { once: true })); performance.now = () => t; /* it goes on fading until then */ dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); v.currentTime += by; }, [by, what]);
      await page.evaluate(() => ended); const { at, sound } = await f.now(); assert.deepEqual([at, sound], [n, 'paused'], what);
      await page.evaluate(() => { delete performance.now; }); await f.is('it has faded out', ({ on }) => !on.length);
      await f.listen(); await f.plays(n); const from = (await f.now()).part - (best - 10); assert.ok(from > -1 && from < 15, `from the beginning of its half minute, and not ${from} s into it`);
    }
  }),
  it('the last song to try can be heard again once it is over', async (t) => {
    const f = await discover(t, 2); await f.open(); await f.plays(0); await f.key('ArrowDown'); await f.plays(1);
    await f.jump(30); await f.over(); await f.page.getByRole('button', { name: 'Previous song' }).click(); await f.is('it begins again', ({ at, sound, on, part }) => at === 1 && sound === 'playing' && `${on}` === '1' && part < 15);
  }),
  it('going back before the next song to try is there loads the one before anew, and one that was only made ready is left as it is', async (t) => {
    const f = await discover(t), { page, net } = f; let go; const held = new Promise((ok) => { go = ok; }); net.stream = (n) => n === 1 && held;
    const count = () => page.evaluate(() => { window.loads = 0; for (const v of voices) v.onemptied = () => { loads++; }; }), loads = () => page.evaluate(() => loads);
    await f.open(); await f.plays(0); await f.jump(15); await until(() => net.asked.includes(1)); await count();
    await page.evaluate(() => { for (const key of ['ArrowDown', 'ArrowUp']) dispatchEvent(new KeyboardEvent('keydown', { key })); });
    const { part } = await f.is('the first one begins again', ({ at, sound, on, part }) => !at && sound === 'playing' && `${on}` === '0' && part < 15); assert.ok(part > -1); assert.equal(await loads(), 1);
    go(); await page.waitForFunction((id) => voices.some((v) => v.paused && v.readyState > 2 && v.src.includes(id)), f.songs[1].pick.id); await count();
    await page.evaluate(() => { window.before = null; const v = voices.find((v) => v.paused); v.addEventListener('play', () => { before = loads; }); }); await f.key('ArrowDown'); await f.plays(1); assert.equal(await page.evaluate(() => before), 0);
  }),
  it('the answer to “Not for me” goes on to the next song, but plays nothing once somebody has left or paused', async (t) => {
    const f = await discover(t), { page } = f; let go; await page.route('**/api/store/not-for-me', async (r) => { await new Promise((ok) => { go = ok; }); return r.fulfill({ json: {} }); });
    const refuse = async () => { go = null; await page.getByRole('button', { name: 'Not for me' }).click(); await until(() => go); };
    await f.open(); await f.plays(0); await refuse(); await page.click('#store-close'); await f.is('it is closed', ({ on }) => !on.length); go();
    const { sound, on } = await f.is('the answer has come', ({ at }) => at === 1); assert.notEqual(sound, 'loading'); assert.deepEqual(on, []);
    await page.getByRole('link', { name: 'Store', exact: true }).last().click(); await f.open(); await f.plays(1);
    // paused before the answer: the line of the next one is at its beginning, and what still fades out leaves it there
    const line = () => page.evaluate(async () => (await import('/src/lib/feed.ts')).heard.now.part); await f.jump(20); await until(async () => await line() > 0.6); await refuse();
    await page.evaluate(() => { const t = performance.now(); performance.now = () => t; /* it goes on fading until then */ dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); }); go();
    assert.equal((await f.is('the answer has come', ({ at }) => at === 2)).sound, 'paused'); assert.equal(await line(), 0);
    await page.evaluate(() => new Promise((ok) => voices.find((v) => !v.paused && v.src.includes('/api/')).addEventListener('timeupdate', ok, { once: true }))); assert.equal(await line(), 0);
    await page.evaluate(() => { delete performance.now; }); await f.is('it has faded out', ({ on }) => !on.length); assert.equal(await line(), 0); await f.listen(); await f.plays(2);
    await f.key(' '); await refuse(); go(); await f.plays(3, 'paused before that, it goes on with the next one');
  }),
]);
