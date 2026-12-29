import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import starter from '../../server/resources/starter.json' with { type: 'json' };
import { home, suite } from './device.js';
import { change as next, hear, pause, row, somebody, until, waiting, wind } from './steps.js';

const HOUR = 36e5, MIN = 60_000, [first, second] = starter[0].tracks;
const play = (at, more) => ({ at: Date.parse(at), song: first.yt[0], title: first.title, artist: 'Radiohead', artistId: 'UCr_iyUANcn9OX_yy9piYoLw', album: 'Kid A', disc: 'kid-a', ms: 4 * MIN, heard: 4 * MIN, ...more });
const other = (at, more) => play(at, { song: 'airbag00000', title: 'Airbag', album: 'OK Computer', disc: 'MPREb_okcomp', ...more });
const start = async (s, d) => { await wind(s, d); await d.page.click('#load'); await d.view('playing'); };
// The server was out of reach for a moment.
const online = (d) => d.page.evaluate(async () => { const { setLink } = await import('/src/lib/server.ts'); setLink(false); setLink(true); });
const change = async (d, who, between) => { await d.page.click('#eject'); await next(d, who, between); };

suite('listening', (it) => [
  it('what somebody hears is kept, also when the window closes in the middle of a song', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person });
    await start(s, a); await hear(a, 40); await hear(a, 3); // the last bit is only told as the window closes
    await a.context.setOffline(true); await a.page.goto('about:blank'); await a.context.setOffline(false);
    assert.equal((await ada.all()).plays, 0);
    await a.page.goto(home); await until(async () => (await ada.all()).plays);
    const r = await ada.all();
    assert.deepEqual([r.plays, r.ms, r.songs[0].pick.title, r.discs[0].slug, r.artists[0].name], [1, 43_000, first.title, 'kid-a', 'Radiohead']);
    await until(async () => !(await waiting(a)).length);
  }),
  it('a guest has no history, and a song that is skipped is no play', async ({ s, on }) => {
    const ada = await somebody(s), [g, a] = await Promise.all([on(), on({ as: ada.person })]);
    await start(s, g); await hear(g, 40); await pause(g); assert.deepEqual(await waiting(g), []);
    await a.page.route('**/api/plays', (r) => r.abort());
    await start(s, a); await hear(a, 29); await a.page.click('#next'); await hear(a, 31);
    assert.deepEqual(await waiting(a), [second.title]);
  }),
  it('plays wait for a connection, and are kept once however often they are sent', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person });
    let lost = false; // the server has them, but its answer doesn't arrive
    await a.page.route('**/api/plays', async (r) => { if (lost) await ada.me('/api/plays', { method: 'POST', body: r.request().postDataJSON() }); await r.abort(); });
    await start(s, a); await hear(a, 40); await a.page.click('#next'); await hear(a, 50); await pause(a);
    assert.deepEqual([await waiting(a), (await ada.all()).plays], [[first.title, second.title], 0]);
    lost = true; await until(async () => { await online(a); return (await ada.all()).plays === 2; });
    assert.deepEqual(await waiting(a), [first.title, second.title], 'the app can’t know');
    await a.page.unroute('**/api/plays'); await until(async () => { await online(a); return !(await waiting(a)).length; });
    assert.deepEqual((await ada.all()).songs.map((x) => [x.pick.title, x.plays, x.ms]), [[second.title, 1, 50_000], [first.title, 1, 40_000]]);
  }),
  it('two devices at once are both heard', async ({ s, on }) => {
    const ada = await somebody(s), [a, b] = await Promise.all([on({ as: ada.person }), on({ as: ada.person })]);
    await Promise.all([start(s, a), start(s, b)]); await b.page.click('#next');
    await Promise.all([hear(a, 40), hear(b, 50)]); await Promise.all([pause(a), pause(b)]);
    await until(async () => (await ada.all()).plays === 2);
    assert.equal((await ada.all()).ms, 90_000);
  }),
  it('what waits for one account doesn’t go to the next one on the device', async ({ s, on }) => {
    const ada = await somebody(s), bea = await somebody(s, 'Bea'), a = await on({ as: ada.person });
    await a.page.route('**/api/plays', (r) => r.abort());
    await start(s, a); await hear(a, 50); await pause(a);
    await change(a, bea, () => a.page.unroute('**/api/plays')); // the connection is back once Ada is gone
    await start(s, a); await hear(a, 40); await pause(a); await until(async () => (await bea.all()).plays); await until(async () => (await waiting(a)).length < 2); // the device hears a moment later that the server has it
    // whatever would go to the server for Bea has gone by now
    assert.deepEqual([(await bea.all()).plays, (await bea.all()).ms, (await ada.all()).plays, await waiting(a)], [1, 40_000, 0, [first.title]]);
    await change(a, ada); await until(async () => !(await waiting(a)).length);
    assert.deepEqual([(await ada.all()).plays, (await ada.all()).ms, (await bea.all()).plays], [1, 50_000, 1]);
  }),
  it('the history can be switched off, and cleared after asking once', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/settings' }), sw = a.page.getByRole('switch', { name: 'Remember what I play' }), button = (name) => a.page.getByRole('button', { name, exact: true });
    await ada.send(play('2025-03-10'), play('2025-03-11'));
    await row(a, 'Clear history'); await button('Keep it').click(); assert.equal((await ada.all()).plays, 2);
    await row(a, 'Clear history'); await button('Clear it').click(); await button('Keep it').waitFor({ state: 'detached' });
    assert.equal((await ada.all()).plays, 0);
    assert.equal(await sw.isChecked(), true); await sw.click(); await until(async () => (await ada.me('/api/home')).data.preferences?.history === false || (await ada.me('/api/home')).data.user.preferences?.history === false);
    await a.page.getByRole('link', { name: 'Replay' }).click(); await a.page.getByRole('heading', { name: 'Your history is off' }).waitFor();
    await a.page.click('#store-home'); await a.closed(); await start(s, a); await hear(a, 40); await pause(a);
    assert.deepEqual([await waiting(a), (await ada.all()).plays], [[], 0]);
  }),
  it('Replay looks back, and everything in it leads somewhere', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/replay' }), { page } = a, name = page.locator('.span h2'), total = page.locator('.total');
    await page.getByRole('heading', { name: 'Your Replay starts here' }).waitFor();
    await ada.send(play('2025-01-20T12:00Z'), ...[10, 11, 12].map((d) => play(`2025-03-${d}T12:00Z`)), other('2025-03-10T13:00Z', { heard: MIN }));
    await page.goto(`${home}/replay?by=month&on=2025-03-10`); await total.waitFor();
    assert.deepEqual([await name.textContent(), await total.textContent()], ['March 2025', '13 min']);
    assert.equal(await page.locator('.bar-of').count(), 31);
    assert.equal(await page.locator('.bar-of').nth(9).getAttribute('aria-label'), 'Monday 10 March: 5 min');
    await page.locator('.bar-of').first().focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Monday 3 March: 0 min');
    await page.getByRole('button', { name: 'Earlier' }).click(); await page.waitForFunction(() => document.querySelector('.span h2').textContent === 'January 2025');
    assert.equal(await page.getByRole('button', { name: 'Earlier' }).isDisabled(), true);
    await page.getByRole('button', { name: 'Later' }).click(); await page.waitForFunction(() => document.querySelector('.span h2').textContent === 'March 2025');
    await page.goto(`${home}/replay?by=year&on=2025-06-01`); await total.waitFor();
    await page.getByRole('link', { name: 'March 2025: 13 min' }).click(); await page.waitForFunction(() => document.querySelector('.span h2').textContent === 'March 2025');
    await page.locator('.tile', { hasText: 'OK Computer' }).click(); await page.waitForURL('**/album/MPREb_okcomp'); await page.goBack(); await total.waitFor();
    await page.locator('.face', { hasText: 'Radiohead' }).click(); await page.waitForURL('**/artist/**'); await page.goBack(); await total.waitFor();
    await page.getByRole('button', { name: `Play ${first.title} by Radiohead` }).click(); await a.view('playing'); await a.playing(); assert.equal(await a.title(), first.title);
  }),
  it('at the end of a year Replay has a card for its Rewind, as wide as the page, with nothing over its words', async ({ s, on }) => {
    const ada = await somebody(s), december = () => { Date.prototype.getMonth = () => 11; }; // it is only there then, and in January
    await ada.send(...[8, 11, 14].map((h) => play(`2025-03-14T${String(h).padStart(2, '0')}:00Z`, { ms: 2 * HOUR, heard: 2 * HOUR })), other('2025-01-02T12:00Z'), other('2025-01-03T12:00Z'));
    for (const viewport of [{ width: 1280, height: 820 }, { width: 390, height: 844 }]) {
      const { page } = await on({ as: ada.person, at: '/replay?by=year&on=2025-06-01', viewport, first: december }); await page.locator('a[href="/rewind/2025"] .case').nth(1).waitFor();
      assert.deepEqual(await page.evaluate(() => {
        const card = document.querySelector('a[href="/rewind/2025"]'), box = (e) => e.getBoundingClientRect(), c = box(card), p = box(card.parentElement), r = document.createRange(), hit = [...card.querySelectorAll('.case')].map(box);
        r.selectNodeContents(card.firstElementChild); const words = [...r.getClientRects()], over = words.some((w) => hit.some((h) => h.left < w.right && h.right > w.left && h.top < w.bottom && h.bottom > w.top));
        return { wide: Math.round(c.width) === Math.round(p.width), over, within: words.every((w) => w.left >= c.left && w.right <= c.right && w.top >= c.top && w.bottom <= c.bottom) };
      }), { wide: true, over: false, within: true }, `${viewport.width} px`);
    }
  }),
  it('Rewind goes by itself, by keys and by taps, waits while it is held, and Esc leaves it', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/rewind/2025' }), { page } = a, leaf = () => page.getAttribute('.story section', 'data-leaf'), at = (key) => page.waitForSelector(`.story section[data-leaf=${key}]`);
    await page.getByRole('heading', { name: 'There isn’t enough of 2025' }).waitFor();
    await ada.send(...[8, 11, 14].map((h) => play(`2025-03-14T${String(h).padStart(2, '0')}:00Z`, { ms: 2 * HOUR, heard: 2 * HOUR })), other('2025-01-02T12:00Z'), other('2025-01-03T12:00Z'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`${home}/replay?by=year&on=2025-06-01`); await page.locator('.total').waitFor();
    // the first page goes by itself, and each one after it stays for as long as the test needs
    await page.addStyleTag({ content: '.story:not(:has([data-leaf=year])) header i { animation-duration: 9999s !important; }' });
    await page.locator('a[href="/rewind/2025"]').click(); await at('first');
    assert.match(await page.textContent('.story section'), /On 2 January it began with\s*Airbag/);
    await page.keyboard.press('ArrowRight'); assert.equal(await leaf(), 'hours'); await page.keyboard.press('ArrowLeft'); assert.equal(await leaf(), 'first');
    // a tap is short, also when the computer is slow
    const tap = (x) => page.evaluate((x) => { const b = document.elementFromPoint(x, 300); for (const e of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(e, { bubbles: true })); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); }, x);
    await tap(700); assert.equal(await leaf(), 'hours'); await tap(60); assert.equal(await leaf(), 'first');
    const goes = () => page.evaluate(() => document.querySelector('.story [data-is=now] i').getAnimations()[0].playState);
    await page.mouse.move(700, 300); await page.mouse.down(); await page.waitForTimeout(500); assert.equal(await goes(), 'paused'); await page.mouse.up(); assert.deepEqual([await leaf(), await goes()], ['first', 'running'], 'holding is not tapping');
    await page.keyboard.press('Space'); assert.equal(await goes(), 'paused'); await page.keyboard.press('Space'); assert.equal(await goes(), 'running');
    while (await leaf() !== 'card') await page.keyboard.press('ArrowRight');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture' }).click()]), png = await fs.readFile(await file.path());
    assert.deepEqual([file.suggestedFilename(), png.readUInt32BE(16), png.readUInt32BE(20)], ['seedee-rewind-2025.png', 1080, 1350]);
    await page.keyboard.press('Escape'); await page.waitForURL('**/replay?**'); await page.waitForSelector('.story', { state: 'detached' });
    assert.equal(await page.evaluate(() => document.querySelector('#store').open), true, 'the page under it is still there');

    await page.locator('a[href="/rewind/2025"]').click(); await at('year');
    while (await leaf() !== 'record') await page.keyboard.press('ArrowRight');
    const record = await page.textContent('.story section h2');
    await page.locator('.story').getByRole('button', { name: 'Play disc' }).click(); await a.view('playing');
    assert.deepEqual([await page.textContent('#s-title'), new URL(page.url()).pathname], [record, '/']);
  }),
]);
