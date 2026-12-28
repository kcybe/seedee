// What the app says about new versions, with a shell that is made up. What the real one does (src-tauri/src/update.rs)
// is tried on whole downloads by scripts/try-update.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { own, until } from './steps.js';

const NOTES = 'Discs can be lent.\n<b>Faster</b> on old computers.';
// `found`: what a look finds, `refuses`: what each command says instead of doing it. A minute and an hour pass at once if `soon`.
function shell({ standing, found, refuses, soon }) {
  const calls = [], callbacks = new Map();
  let n = 0;
  if (soon) {
    const after = window.setTimeout, every = window.setInterval;
    window.setTimeout = (f, ms, ...more) => after(f, ms === 6e4 ? 50 : ms, ...more);
    window.setInterval = (f, ms, ...more) => every(f, ms === 36e5 ? 200 : ms, ...more);
  }
  const it = window.__shell = { calls, found, refuses, soon };
  window.__TAURI_INTERNALS__ = {
    transformCallback: (f) => { callbacks.set(++n, f); return n; }, unregisterCallback: (id) => callbacks.delete(id),
    async invoke(command, args) {
      calls.push(command);
      if (it.refuses[command]) throw it.refuses[command];
      if (command === 'update_standing') return standing;
      if (command === 'look_for_update') return it.found;
      if (command === 'fetch_update') { it.got = (done, total) => args.progress.onmessage({ done, total }); return new Promise((ok, no) => { it.here = ok; it.fails = no; }); }
    },
  };
}
const inShell = ({ standing, ...how } = {}) => `(${shell})(${JSON.stringify({
  standing: { version: '1.0.0', way: 'itself', page: 'https://example.com/releases', ready: null, failed: null, ...standing }, found: { version: '1.1.0', notes: NOTES }, refuses: {}, soon: true, ...how,
})})`;
const count = (a, command) => a.page.evaluate((c) => __shell.calls.filter((x) => x === c).length, command);
const kept = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.desktop')));
const key = (a, name) => a.page.getByRole('button', { name, exact: true });
const slip = (a, line) => a.page.locator('.slip-key', { hasText: line });
const card = (a) => a.page.getByRole('region', { name: 'New version' });

suite('new versions', (it) => [
  it('what is out is said on the shelf, and it is fetched while the music plays, and goes in when somebody says so', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a;
    await slip(a, 'Seedee 1.1.0 is out').waitFor();
    assert.equal(await page.locator('.slip [role=status]').textContent(), 'Seedee 1.1.0 is out');
    assert.equal(await card(a).count(), 0, 'folded until somebody wants to know');
    await slip(a, 'is out').press('Enter');
    assert.equal(await card(a).locator('.new').textContent(), NOTES, 'as text, and not as a page of its own');
    await page.keyboard.press('Escape'); await until(async () => await card(a).count() === 0);
    assert.equal(await page.evaluate(() => document.activeElement.className), 'slip-key');

    await page.keyboard.press('Enter'); await key(a, 'Update now').click();
    await card(a).getByText('You can go on listening meanwhile.').waitFor();
    await page.evaluate(() => __shell.got(35e6, 70e6));
    await card(a).getByText('35 MB of 70').waitFor();
    assert.equal(await card(a).getByRole('progressbar', { name: 'Download' }).evaluate((e) => e.value), 0.5);
    await page.keyboard.press('Escape');
    await page.click('#load'); await a.view('playing'); await a.playing();
    assert.equal(await page.locator('.slip-key').isVisible(), false, 'nothing lies over what plays');
    await page.evaluate(() => __shell.here());
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => __cd.deck.playing), true, 'and the music goes on');
    assert.equal(await count(a, 'restart_into_update'), 0, 'nothing is opened again by itself');
    await page.click('#back'); await a.view('browse');
    await slip(a, 'Seedee 1.1.0 is ready').click();
    await card(a).getByText('It goes in when you next open Seedee.').waitFor();
    await key(a, 'Restart now').click(); await until(async () => await count(a, 'restart_into_update') === 1);
  }),
  it('the room’s own note doesn’t lie over it, however wide the window is, nor over what is folded out', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a, note = page.locator('#room-note[data-on]');
    await slip(a, 'is out').waitFor();
    for (const [width, height] of [[1280, 820], [760, 560], [390, 844], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => (await import('/src/lib/use.ts')).say('Drawn in pixels, as this device is slow at drawing', { name: 'Change', job() {} }));
      await note.waitFor(); await page.waitForTimeout(400);
      const [line, said] = [await slip(a, 'is out').boundingBox(), await note.boundingBox()];
      assert.ok(said.y >= line.y + line.height && said.y + said.height < height / 2 && said.x >= 0 && said.x + said.width <= width, `${width}: ${JSON.stringify([line, said])}`);
      await slip(a, 'is out').click(); await key(a, 'Later').click({ trial: true }); await key(a, 'Update now').click({ trial: true });
      await slip(a, 'is out').click();
    }
  }),
  it('later is a week later, and something newer is said at once', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a;
    await slip(a, 'is out').click(); await key(a, 'Later').click();
    await until(async () => await page.locator('.slip-key').count() === 0);
    const { later } = await kept(a), days = (later.until - Date.now()) / 864e5;
    assert.equal(later.version, '1.1.0'); assert.ok(days > 6.9 && days <= 7, `${days} days`);
    const looks = () => until(async () => await count(a, 'look_for_update') > 0);
    await page.reload(); await looks(); await page.waitForTimeout(300);
    assert.equal(await page.locator('.slip-key').count(), 0);
    await page.evaluate(() => localStorage.setItem('seedee.desktop', JSON.stringify({ later: { version: '1.1.0', until: Date.now() - 1 } })));
    await page.reload(); await slip(a, 'Seedee 1.1.0 is out').waitFor();
    await page.evaluate(() => localStorage.setItem('seedee.desktop', JSON.stringify({ later: { version: '1.0.9', until: Date.now() + 1e9 } })));
    await page.reload(); await slip(a, 'Seedee 1.1.0 is out').waitFor();
  }),
  it('a look by itself that fails says nothing, and one somebody asks for says why', async ({ s, on }) => {
    const why = 'Could not find out whether there is a new version. Check your connection and try again.';
    const a = await on({ as: await s.member('Ada'), first: inShell({ refuses: { look_for_update: why } }) }), { page } = a;
    await until(async () => await count(a, 'look_for_update') === 1); await page.waitForTimeout(500);
    assert.equal(await page.locator('.slip-key').count(), 0);
    assert.equal(await count(a, 'look_for_update'), 1, 'and it isn’t asked again every hour');
    await own(a, 'Settings'); await key(a, 'Version 1.0.0').click(); await key(a, 'Look now').click();
    await page.getByText(why).waitFor();
    await page.evaluate(() => { __shell.refuses = {}; __shell.found = null; }); await key(a, 'Look now').click();
    await page.getByText('This is the newest version.').waitFor();
    await page.evaluate(() => { __shell.found = { version: '1.2.0', notes: '' }; }); await key(a, 'Look now').click();
    await page.getByRole('heading', { name: 'Seedee 1.2.0' }).waitFor(); await key(a, 'Update now').waitFor();
    assert.equal(await page.getByText('This is the newest version.').count(), 0);
  }),
  it('switched off, nothing is asked until somebody does', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/settings', first: `localStorage.setItem('seedee.desktop', '{"looks":false}'); ${inShell()}` }), { page } = a;
    const looks = page.getByRole('switch', { name: 'Look for new versions of Seedee' });
    assert.equal(await looks.isChecked(), false);
    await page.waitForTimeout(700); assert.equal(await count(a, 'look_for_update'), 0);
    await looks.click(); await until(async () => await count(a, 'look_for_update') === 1);
    assert.equal((await kept(a)).looks, true);
    await looks.click(); assert.equal((await kept(a)).looks, false);
  }),
  it('a download that fails leaves everything as it is, and can be tried again', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: inShell() }), { page } = a;
    await slip(a, 'is out').click(); await key(a, 'Update now').click();
    await until(() => page.evaluate(() => !!__shell.fails)); await page.evaluate(() => __shell.fails('The download broke off. This version goes on as it is; try again later.'));
    await slip(a, 'The new version didn’t come').waitFor(); await card(a).getByRole('alert').getByText('The download broke off').waitFor();
    await key(a, 'Update now').click(); await until(async () => await count(a, 'fetch_update') === 2);
    await until(() => page.evaluate(() => __shell.calls.length && !!__shell.here)); await page.evaluate(() => __shell.here());
    await slip(a, 'is ready').waitFor();
  }),
  it('one that didn’t go in is told once, and isn’t offered again by itself', async ({ s, on }) => {
    const failed = { version: '1.1.0', why: 'It was stopped halfway.' };
    const a = await on({ as: await s.member('Ada'), first: inShell({ standing: { failed } }) }), { page } = a;
    await slip(a, 'Seedee 1.1.0 didn’t go in').click();
    await card(a).getByText('It was stopped halfway. You still have the version you had, and it works as before.').waitFor();
    assert.equal(await card(a).getByRole('link', { name: 'Get it on GitHub' }).getAttribute('href'), 'https://example.com/releases/tag/v1.1.0');
    assert.equal(await count(a, 'update_told'), 1);
    await key(a, 'Close').click(); await until(async () => await page.locator('.slip-key').count() === 0);
    await until(async () => await count(a, 'look_for_update') === 1); await page.waitForTimeout(300);
    assert.equal(await page.locator('.slip-key').count(), 0, 'not the one that didn’t go in');
    await own(a, 'Settings'); await key(a, 'Version 1.0.0, and 1.1.0 is out').click(); await key(a, 'Update now').waitFor(); // but whoever looks for it can try once more
  }),
  it('where Seedee can’t replace itself, it says how the new one goes in', async ({ s, on }) => {
    const ada = await s.member('Ada');
    for (const [way, words] of [['package', 'sudo apt install ./Seedee-1.1.0-linux-x64.deb'], ['stuck', 'Install the new version yourself.']]) {
      const a = await on({ as: ada, first: inShell({ standing: { way } }) });
      await slip(a, 'is out').click(); await card(a).getByText(words).waitFor();
      assert.equal(await key(a, 'Update now').count(), 0);
      assert.equal(await card(a).getByRole('link').getAttribute('href'), 'https://example.com/releases/tag/v1.1.0');
    }
    const own = await on({ as: ada, at: '/settings', first: inShell({ standing: { way: 'none' } }) });
    await key(own, 'Version 1.0.0').click(); await own.page.getByText('no releases to look at').waitFor();
    assert.equal(await own.page.getByRole('switch', { name: 'Look for new versions of Seedee' }).count(), 0);
    assert.equal(await count(own, 'look_for_update'), 0);
  }),
]);
