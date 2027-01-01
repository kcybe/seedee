// What only the desktop app does, with a shell that is made up: what it is asked for, and what comes of what it says.
// The real one (src-tauri/src/desktop.rs) is a tray, a window and the keys of a computer.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

// `tray`: there is one. `refused`: what it says instead of giving the shortcuts. `late`: whether a song that has waited
// plays late, null for not known; then it is Linux. `bare`: the small window has no corners of its own.
function shell({ tray, refused, late, bare }) {
  const calls = [], callbacks = new Map();
  if (late !== undefined) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/60.5 Safari/605.1.15' });
  let n = 0;
  window.__shell = { calls, tray, refused, says(told) { this.news.onmessage(told); } };
  window.__TAURI_INTERNALS__ = {
    transformCallback: (f) => { callbacks.set(++n, f); return n; }, unregisterCallback: (id) => callbacks.delete(id),
    async invoke(command, args) {
      if (command === 'attach') window.__shell.news = args.news; else calls.push([command, args]);
      if (command === 'keep_playing') return window.__shell.tray;
      if (command === 'waited_late') return late;
      if (command === 'mini_player') return args.on && !!bare;
      if (command === 'take_keys' && args.on && window.__shell.refused) throw window.__shell.refused;
    },
  };
}
const inShell = (how = {}) => `(${shell})(${JSON.stringify({ tray: true, refused: '', ...how })})`;

const asked = (a, command) => a.page.evaluate((command) => __shell.calls.filter(([c]) => c === command).map(([, args]) => args), command);
const last = async (a, command) => (await asked(a, command)).at(-1);
const says = (a, told) => a.page.evaluate((told) => __shell.says(told), told);
const tray = async (a, want) => { let now; await until(async () => { now = (await last(a, 'now_playing'))?.now; return JSON.stringify(now) === JSON.stringify(want); }, 8000).catch(() => assert.deepEqual(now, want)); };
const insert = async (a) => { await a.page.click('#load'); await a.view('playing'); await a.playing(); };
const toggle = (a, name) => a.page.getByRole('switch', { name });
const note = (a, name) => toggle(a, name).evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent);
const KEEP = 'Keep playing when the window is closed', KEYS = 'Shortcuts everywhere on this computer';

suite('the desktop app', (it) => [
  it('the tray is told what plays, and what is pressed there happens', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), nothing = { line: '', on: false, playing: false, eject: false };
    await tray(a, nothing);
    await insert(a);
    const first = await a.title(), playing = { line: `${first} · Radiohead`, on: true, playing: true, eject: true };
    await tray(a, playing);
    await says(a, { key: 'toggle' }); await a.page.waitForFunction(() => !__cd.deck.playing); await tray(a, { ...playing, playing: false });
    await says(a, { key: 'toggle' }); await a.playing();
    await says(a, { key: 'next' }); await a.page.waitForFunction((t) => document.querySelector('#t-title').textContent !== t, first);
    await says(a, { key: 'prev' }); await a.page.waitForFunction((t) => document.querySelector('#t-title').textContent === t, first);
    await says(a, { key: 'eject' }); await a.view('browse'); await tray(a, nothing);
  }),
  it('closing is only put off for whoever asked, on this computer, and the row says when there is no tray', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/settings', first: inShell() });
    assert.equal(await toggle(a, KEEP).isChecked(), false);
    assert.deepEqual((await asked(a, 'keep_playing')).filter((c) => c.on), []);
    await toggle(a, KEEP).click(); await until(async () => (await last(a, 'keep_playing')).on);
    assert.equal(await note(a, KEEP), 'It waits in the tray. Quit from there.');
    assert.deepEqual(await a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.desktop'))), { keep: true });
    await a.page.reload(); await until(async () => (await asked(a, 'keep_playing').catch(() => [])).some((c) => c.on)); // the app hears it again before anybody looks
    assert.equal(await toggle(a, KEEP).isChecked(), true);

    const b = await on({ as: await s.member('Bob'), at: '/settings', first: inShell({ tray: false }) });
    await until(async () => await note(b, KEEP) === 'There’s no tray here, so closing still quits.');
  }),
  it('shortcuts that are refused stay off and say why, and those that are given are asked for again', async ({ s, on }) => {
    const why = 'Wayland doesn’t let an app take keys from the whole computer.';
    const a = await on({ as: await s.member('Ada'), at: '/settings', first: inShell({ refused: why }) });
    assert.match(await note(a, KEYS), /Ctrl\+Alt\+Shift\+P plays or pauses/);
    await toggle(a, KEYS).click(); await until(async () => await note(a, KEYS) === why);
    assert.equal(await toggle(a, KEYS).isChecked(), false);
    assert.equal(await a.page.evaluate(() => localStorage.getItem('seedee.desktop')), null);
    await a.page.evaluate(() => { __shell.refused = ''; }); await toggle(a, KEYS).click(); await until(async () => await toggle(a, KEYS).isChecked());
    assert.deepEqual(await last(a, 'take_keys'), { on: true });
    // the next time the system won’t: they are still wanted, and the row says why they don’t work
    await a.page.addInitScript(inShell({ refused: why })); await a.page.reload(); await until(async () => await note(a, KEYS) === why);
    assert.equal(await toggle(a, KEYS).isChecked(), false);
    assert.deepEqual(await a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.desktop'))), { keys: true });
  }),
  it('the settings of the app lead to whose work it is made with, as written while it was built', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/settings', first: inShell() }), { page } = a;
    let list = '<!doctype html>'; // the app’s own page is what comes back where no list was written
    await page.route('**/notices.txt', (route) => route.fulfill({ body: list }));
    const link = page.getByRole('link', { name: 'Made with other people’s work' }), heading = page.getByRole('heading', { name: 'Other people’s work' });
    await link.press('Enter'); await heading.waitFor();
    await page.getByText('this isn’t one').waitFor();
    await page.getByRole('button', { name: 'Back' }).click(); await link.waitFor();
    list = 'Seedee is under the MIT licence.\n\ngsap 1.0.0 [1]\n';
    await page.reload(); await link.click(); await page.getByText('gsap 1.0.0 [1]').waitFor();
  }),
  it('the window made small is the same player, and the room waits behind it', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a, { keyboard } = page;
    await insert(a);
    const first = await a.title(), small = page.getByRole('dialog', { name: 'Mini player' }), wide = await page.evaluate(() => __cd.stage.w);
    await page.getByRole('button', { name: 'Mini player' }).click();
    await small.waitFor(); await page.setViewportSize({ width: 360, height: 132 });
    assert.deepEqual(await last(a, 'mini_player'), { on: true });
    assert.equal(await small.locator('strong').textContent(), first); assert.equal(await small.locator('.what span').textContent(), 'Radiohead');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Pause');
    assert.deepEqual(await page.evaluate(async () => { __cd.stage.stir(); await new Promise((ok) => setTimeout(ok, 300)); return [__cd.stage.due, __cd.stage.w]; }), [true, wide], 'nothing is drawn, or made to fit a window that small');
    await page.waitForFunction(() => /^0:0[1-9] of /.test(document.querySelector('.far').getAttribute('aria-valuetext')));
    await keyboard.press('Space'); await page.waitForFunction(() => !__cd.deck.playing); // the button that has the keyboard
    await small.getByRole('button', { name: 'Play', exact: true }).click(); await a.playing();
    await keyboard.press('ArrowRight'); await page.waitForFunction((t) => document.querySelector('.mini-player strong').textContent !== t, first);
    assert.deepEqual(await asked(a, 'drag_window'), []); await small.locator('strong').click(); assert.equal((await asked(a, 'drag_window')).length, 1, 'by what isn’t a button');
    await keyboard.press('Escape'); await small.waitFor({ state: 'detached' });
    assert.deepEqual(await last(a, 'mini_player'), { on: false });
    await page.setViewportSize({ width: 900, height: 600 }); await page.waitForFunction((wide) => __cd.stage.w === wide && !__cd.stage.due, wide);
    assert.deepEqual(await page.evaluate(() => [document.body.dataset.view, document.activeElement.id]), ['playing', 'shrink'], 'Escape did not open the shelf as well');

    // showing all of Seedee from the tray, or starting it again, ends the small window too
    await page.getByRole('button', { name: 'Mini player' }).click(); await small.waitFor();
    await says(a, { key: 'eject' }); await small.getByText('Nothing playing').waitFor();
    assert.deepEqual(await small.evaluate((d) => [d.querySelectorAll('.far').length, d.querySelectorAll('.keys :disabled').length]), [0, 5]);
    await says(a, { full: true }); await small.waitFor({ state: 'detached' });
    assert.deepEqual(await last(a, 'mini_player'), { on: false });
  }),
  it('the small window is the page from edge to edge where the system makes it round, and is made round by the page where nothing else does', async ({ s, on }) => {
    const seen = async (bare) => {
      const a = await on({ as: await s.member('Ada'), first: inShell({ bare }) }), { page } = a; await insert(a);
      await page.getByRole('button', { name: 'Mini player' }).click(); await page.locator(`.mini-player${bare ? '.bare' : ':not(.bare)'}`).waitFor(); await page.setViewportSize({ width: 360, height: 132 });
      const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); // as a window that shows what is behind it
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const found = await page.evaluate(async (data) => {
        const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0);
        const at = (x, y) => c.getImageData(x, y, 1, 1).data[3], out = []; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (Math.hypot(11.5 - x, 11.5 - y) > 13) out.push([x, y]); /* past the curve */ const far = document.querySelector('.far').getBoundingClientRect();
        return { corners: [(x, y) => at(x, y), (x, y) => at(359 - x, y), (x, y) => at(x, 131 - y), (x, y) => at(359 - x, 131 - y)].map((f) => { const all = out.map(([x, y]) => f(x, y)); return [Math.min(...all), Math.max(...all)]; }), inside: [at(180, 1), at(1, 66), at(358, 66), at(180, 130)], far: [far.left >= 14, far.right <= 346, far.bottom <= 122] };
      }, data);
      await page.keyboard.press('Escape'); await page.locator('.mini-player').waitFor({ state: 'detached' });
      return { ...found, after: await page.evaluate(() => [document.body, document.documentElement].map((e) => getComputedStyle(e)).map((s) => [s.opacity, s.backgroundColor !== 'rgba(0, 0, 0, 0)'])) };
    };
    const whole = [255, 255, 255, 255], rest = { inside: whole, far: [true, true, true], after: [['1', true], ['1', true]] };
    assert.deepEqual(await seen(false), { corners: whole.map((a) => [a, a]), ...rest }); assert.deepEqual(await seen(true), { corners: whole.map(() => [0, 0]), ...rest });
  }),
  it('closed into the tray it goes on, draws nothing, and what is under way ends at once', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell(), calm: false }), { page } = a; // with everything moving as slowly as it does
    await insert(a);
    await says(a, { away: true });
    assert.deepEqual(await page.evaluate(async () => { __cd.stage.stir(); await new Promise((ok) => setTimeout(ok, 300)); return [__cd.stage.due, __cd.deck.playing]; }), [true, true]);
    await says(a, { key: 'eject' });
    await page.waitForFunction(() => __cd.S.loaded === null && document.body.dataset.view === 'browse' && !__cd.S.busy, null, { timeout: 1500 }); // it takes five seconds to watch
    await says(a, { away: false }); await page.waitForFunction(() => !__cd.stage.due);
  }),
  // WebKit, which is what the app runs in on a Mac and on Linux, pauses what can't be heard yet when its window is hidden,
  // and plays what played last once it is back. Chromium does neither, so here it is done by hand.
  it('hiding the window stops no song, and showing it starts none', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a, held = Promise.withResolvers();
    const see = (hidden) => page.evaluate((hidden) => { Object.defineProperty(document, 'hidden', { value: hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    const byItself = (what) => page.evaluate(async (what) => { const { el } = __cd.deck; el[what]()?.catch(() => {}); await new Promise((ok) => setTimeout(ok, 300)); return el.paused; }, what);
    await page.route('**/api/stream/**', async (route) => { await held.promise; await route.fallback(); });
    await page.click('#load'); await a.view('playing'); await page.waitForFunction(() => __cd.deck.playing && !__cd.deck.el.readyState);
    await page.evaluate(() => { __cd.deck.el.pause(); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    held.resolve(); await a.playing();

    await says(a, { key: 'toggle' }); await page.waitForFunction(() => __cd.deck.el.paused);
    await see(false); assert.equal(await byItself('play'), true, 'paused while it was hidden');
    await says(a, { key: 'toggle' }); await a.playing();
    assert.equal(await byItself('pause'), true, 'like for a phone call'); await see(true); await see(false); assert.equal(await page.evaluate(() => __cd.deck.el.paused), true);
    await says(a, { key: 'toggle' }); await a.playing();
    await see(true); await says(a, { key: 'eject' }); await a.view('browse');
    await see(false); assert.equal(await byItself('play'), true, 'taken out while it was hidden');
    await insert(a);
  }),
  it('the player hears whether a song that has waited plays late here, and takes it for yes if the app can’t tell', async ({ s, on }) => {
    const as = await s.member('Ada'), taken = (a) => a.page.evaluate(async () => (await import('/src/cd/audio.js')).waited.late);
    for (const [late, want] of [[false, false], [true, true], [null, true]]) {
      const a = await on({ as, first: inShell({ late }) });
      await until(async () => (await asked(a, 'waited_late')).length);
      assert.equal(await taken(a), want);
    }
    assert.equal(await taken(await on({ as })), false); // no Linux, nothing to mend
  }),
  // An <img> doesn't say which page it is on, so what the browser keeps of it isn't for the page to read. A video has only one cover, big and small.
  it('a cover that was looked at in the store is on the case as well', async ({ s, on }) => {
    const id = 'yt:livevideo00', a = await on({ as: await s.member('Ada'), at: `/album/${encodeURIComponent(id)}`, first: inShell(), apart: true }), { page } = a;
    await page.locator('.album .cover img.here').waitFor();
    const { art, free } = await page.evaluate(async () => { const art = document.querySelector('.album .cover img').src; return { art, free: await fetch(art).then(() => true, () => false) }; });
    assert.equal(new URL(art).origin, s.url); assert.equal(free, false, 'the browser has a copy that can’t be read');
    await page.getByRole('button', { name: 'Add to collection' }).click();
    // a stand-in would be 1024 wide, and what the made-up YouTube sends is 48
    const cover = () => until(() => page.evaluate((id) => window.__cd?.cases.find((c) => c.album.id === id)?.prints.cover?.image.width, id));
    assert.equal(await cover(), 48);
    assert.equal(await page.evaluate((art) => fetch(art).then((r) => r.ok, () => false), art), true, 'from now on it can');
    await page.goto(new URL('/', page.url()).href); assert.equal(await cover(), 48);
  }),
]);
