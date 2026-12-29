// The keys of the player, which count on every page (lib/keys.ts), for whom they don't, and the card that lists them (components/Keys.tsx).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { LEAFLET } from '../src/lib/leaflet.ts';
import { suite } from './device.js';
import { collection, me, until } from './steps.js';

const small = (s) => s[0].toLowerCase() + s.slice(1);
test('the card and the README say the same', async () => {
  const text = await readFile(new URL('../../README.md', import.meta.url), 'utf8'), rows = text.slice(text.indexOf('## Controls')).split('\n').filter((l) => l.startsWith('| ')).slice(1, 1 + LEAFLET.length);
  assert.deepEqual(rows, LEAFLET.map(({ where, note, facts }) => `| ${where} | ${facts.map(({ keys, does }) => `${keys.map((k) => `\`${k}\``).join(' or ')} ${small(does)}`).join('<br>')}${note ? `<br>*${note}*` : ''} |`));
});

const go = async ({ page }, to) => { await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to); await page.waitForFunction((to) => location.pathname === to && document.querySelector('#page')?.children.length, to); };
const plays = async (a) => { await a.page.click('#load'); await a.view('playing'); await a.playing(); };
const now = (a) => a.page.evaluate(() => { const on = document.body.dataset.playing === 'true', { volume } = __cd.deck; return { on, volume, shuffle: document.querySelector('#shuffle').getAttribute('aria-pressed') === 'true', repeat: document.querySelector('#repeat').getAttribute('aria-label') }; });
const is = (a, want) => until(async () => { const n = await now(a); return Object.keys(want).every((k) => n[k] === want[k]); }).catch(async () => assert.deepEqual(await now(a), want));
// A press as another keyboard, or another system, tells of it. Says whether the page took it.
const send = (a, init) => a.page.evaluate((init) => { const el = document.activeElement ?? document.body, how = { bubbles: true, cancelable: true, ...init }, e = new KeyboardEvent('keydown', how); el.dispatchEvent(e); el.dispatchEvent(new KeyboardEvent('keyup', how)); return e.defaultPrevented; }, init);
const found = (a) => until(() => a.page.evaluate(() => document.activeElement.id === 'find'));
const card = (a) => a.page.locator('#keys'), focused = (a) => a.page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
// Presses every key that means something and finds that nothing came of it.
const nothing = async (a, how = (k) => a.page.keyboard.press(k), keys = ['m', 'l', 's', 'r', '/', '?']) => { const was = await now(a), at = a.page.url(); for (const k of keys) await how(k); await a.page.waitForTimeout(150); assert.deepEqual(await now(a), was); assert.equal(a.page.url(), at); assert.equal(await card(a).isVisible(), false); };

suite('the keys of the player', (it) => [
  it('do on a page what they do at the player', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada }), { page } = a, { keyboard } = page, place = () => page.evaluate(() => __cd.deck.el.currentTime);
    s.yt.lasting(300); await plays(a);
    for (const to of ['/collection', '/store', '/settings']) {
      await go(a, to); await is(a, { on: true });
      await keyboard.press(' '); await is(a, { on: false }); await keyboard.press(' '); await is(a, { on: true });
      await keyboard.press('m'); await is(a, { volume: 0 }); await page.locator('.dock [role=status]', { hasText: 'Muted' }).waitFor({ state: 'attached' }); await keyboard.press('m'); await is(a, { volume: 0.8 });
      await keyboard.press('s'); await is(a, { shuffle: true }); await keyboard.press('s'); await is(a, { shuffle: false });
      await keyboard.press('r'); await is(a, { repeat: 'Repeat: the disc' }); await keyboard.press('r'); await keyboard.press('r'); await is(a, { repeat: 'Repeat: off' });
      const was = await place(); await keyboard.press('Shift+ArrowRight'); await until(async () => await place() >= was + 9.5); await keyboard.press('Shift+ArrowLeft'); await until(async () => await place() < was + 8);
      assert.equal(new URL(page.url()).pathname, to);
    }
    await go(a, '/collection'); const heart = page.locator('.dock .love'); const was = await heart.getAttribute('aria-pressed');
    await keyboard.press('l'); await until(async () => await heart.getAttribute('aria-pressed') !== was); await page.locator('.dock [role=status]', { hasText: 'Loved' }).waitFor({ state: 'attached' });
    await keyboard.press('/'); await until(() => page.evaluate(() => document.activeElement.id === 'find'));
  }),
  it('open the search from the player and the shelf', async ({ on }) => {
    const a = await on(), { page } = a, { keyboard } = page, found = () => until(() => page.evaluate(() => document.activeElement.id === 'find')), leave = async () => { await page.goBack(); await a.closed(); };
    await keyboard.press('/'); await found(); await leave(); await keyboard.press('Control+k'); await found(); await leave();
    await plays(a); await keyboard.press('/'); await found(); await leave(); await a.view('playing'); await keyboard.press('Control+K'); await found(); await leave(); await a.view('playing');
  }),
  it('are never for who types, chooses, is on a button that takes the key, or holds another one', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, { keyboard } = page; await plays(a); await go(a, '/collection');
    const settled = async () => { await page.evaluate(() => document.activeElement.blur()); };
    // in a field
    const before = await now(a); await page.focus('#find'); for (const k of [' ', 'm', 'l', 's', 'r', '/', '?']) await keyboard.press(k); assert.equal(await page.inputValue('#find'), ' mlsr/?'); assert.deepEqual(await now(a), before); assert.equal(await card(a).isVisible(), false); await page.waitForURL(/search/); await go(a, '/collection'); await settled();
    // what is no field to the browser, but somebody writes in it all the same
    await page.evaluate(() => { const p = document.createElement('p'); p.contentEditable = 'true'; p.id = 'written'; document.querySelector('#page').append(p); p.focus(); }); await nothing(a, undefined, [' ', 'm', 's']); await page.evaluate(() => document.querySelector('#written').remove());
    // on a button Space is the button's
    const dot = me(a, 'Ada'); await dot.focus(); await keyboard.press(' '); await page.getByRole('menu', { name: 'Your account' }).waitFor(); await is(a, { on: true });
    // in the menu that opened, letters are for its rows
    await nothing(a); await keyboard.press('Escape'); await page.getByRole('menu').waitFor({ state: 'detached' }); await settled();
    // with another key
    for (const down of ['Control', 'Alt', 'Meta', 'CapsLock', 'Insert', 'q']) { await keyboard.down(down); await nothing(a, undefined, ['m', 'l', 's']); await keyboard.up(down); }
    await nothing(a, (k) => keyboard.press(`Shift+${k.toUpperCase()}`), ['m', 'l', 's', 'r']);
    // with AltGr, whatever comes of that on this keyboard
    for (const init of [{ key: 'm', code: 'KeyM' }, { key: 'µ', code: 'KeyM' }, { key: 'ß', code: 'KeyS' }, { key: 's', code: 'KeyS' }, { key: 'r', code: 'KeyR', ctrlKey: true, altKey: true }]) await nothing(a, () => send(a, { ...init, modifierAltGraph: true }), ['']);
    // Q began a name in the collection, which goes on for a moment
    await page.waitForTimeout(950);
    // a Mac tells nothing of a key that is let go of while ⌘ is down, and the next one counts all the same
    await keyboard.down('Meta'); await keyboard.down('q'); await keyboard.up('Meta'); await keyboard.press('m'); await is(a, { volume: 0 }); await keyboard.up('q'); await keyboard.press('m'); await is(a, { volume: 0.8 });
    // Space with Shift scrolls the page back
    assert.equal(await send(a, { key: ' ', code: 'Space', shiftKey: true }), false); await is(a, { on: true });
    // while a word is put together, or somebody has seen to the key
    await nothing(a, (key) => page.evaluate((key) => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true })); const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); e.preventDefault(); document.body.addEventListener('keydown', (x) => x.preventDefault(), { once: true }); document.body.dispatchEvent(e); }, key), [' ', 'm', 's']);
    // a key that is held does it once
    await keyboard.down('m'); await keyboard.down('m'); await keyboard.down('m'); await keyboard.up('m'); await is(a, { volume: 0 }); await keyboard.press('m'); await is(a, { volume: 0.8 });
    // and one whose going up was never told doesn't silence the others for good
    await keyboard.down('q'); await nothing(a, undefined, ['m']); await page.waitForTimeout(2100); await keyboard.press('m'); await is(a, { volume: 0 }); await keyboard.up('q');
  }),
  it('are where the letters are, on every keyboard', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp'); const a = await on({ as: ada }), { page } = a; await plays(a);
    const leave = async () => { await page.goBack(); await a.closed(); await a.view('playing'); await page.evaluate(() => document.activeElement.blur()); };
    // Hebrew, Russian, Greek and Arabic have letters of their own there
    await send(a, { key: 'צ', code: 'KeyM' }); await is(a, { volume: 0 }); await send(a, { key: 'ь', code: 'KeyM' }); await is(a, { volume: 0.8 });
    await send(a, { key: 'ы', code: 'KeyS' }); await is(a, { shuffle: true }); await send(a, { key: 'σ', code: 'KeyS' }); await is(a, { shuffle: false }); await send(a, { key: 'ק', code: 'KeyE' }); await send(a, { key: 'ق', code: 'KeyR' }); await is(a, { repeat: 'Repeat: the disc' });
    for (const init of [{ key: 'ل', code: 'KeyK', ctrlKey: true }, { key: 'ל', code: 'KeyK', metaKey: true }, { key: 'ظ', code: 'Slash' }]) { await send(a, init); await found(a); await leave(); }
    await send(a, { key: '؟', code: 'Slash', shiftKey: true }); await card(a).waitFor(); await send(a, { key: '؟', code: 'Slash', shiftKey: true }); await card(a).waitFor({ state: 'hidden' });
    // and French and German ones have Latin letters, but elsewhere
    await nothing(a, () => send(a, { key: ',', code: 'KeyM' }), ['']); await send(a, { key: 'm', code: 'Semicolon' }); await is(a, { volume: 0 }); await send(a, { key: 'M', code: 'Semicolon', modifierCapsLock: true }); await is(a, { volume: 0.8 }); await nothing(a, () => send(a, { key: 'q', code: 'KeyA' }), ['']);
    await send(a, { key: '/', code: 'Digit7', shiftKey: true }); await found(a); await leave(); await send(a, { key: '/', code: 'Digit7', shiftKey: true, ctrlKey: true }); await card(a).waitFor(); await page.keyboard.press('Escape'); await card(a).waitFor({ state: 'hidden' });
    // on the shelf a letter is what was typed, and a sign that needs AltGr is that sign
    await page.keyboard.press('Escape'); await a.view('browse'); const was = await now(a); for (const [key, code] of [['к', 'KeyR'], ['ך', 'KeyL']]) await send(a, { key, code }); await page.waitForTimeout(150); assert.deepEqual(await now(a), was);
    for (const more of [{}, { ctrlKey: true, altKey: true }]) { await send(a, { key: '?', code: 'KeyW', modifierAltGraph: true, ...more }); await card(a).waitFor(); await page.keyboard.press('Escape'); await card(a).waitFor({ state: 'hidden' }); }
    await send(a, { key: '/', code: 'KeyQ', modifierAltGraph: true }); await found(a);
  }),
  it('scroll the page while there is nothing to play', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }); await go(a, '/collection'); await a.page.evaluate(() => document.activeElement.blur()); assert.equal(await send(a, { key: ' ', code: 'Space' }), false);
    await a.page.goBack(); await a.closed(); await plays(a); await go(a, '/collection'); await a.page.evaluate(() => document.activeElement.blur()); assert.equal(await send(a, { key: ' ', code: 'Space' }), true); await is(a, { on: false });
  }),
  it('are those of the mini player too, also over Discover', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), first: () => { window.__TAURI_INTERNALS__ = { invoke: async () => null, transformCallback: () => 1, unregisterCallback: () => {} }; } }), { page } = a, { keyboard } = page, small = (on) => page.evaluate(async (on) => { await (await import('/src/lib/desktop.ts')).setMini(on); }, on); s.yt.lasting(300); await plays(a);
    for (const to of ['/', '/store/feed']) {
      if (to !== '/') await go(a, to); await small(true); await page.locator('#mini-player').waitFor();
      await keyboard.press('s'); await is(a, { shuffle: true }); await keyboard.press('s'); await is(a, { shuffle: false }); await keyboard.press('r'); await is(a, { repeat: 'Repeat: the disc' }); await keyboard.press('r'); await keyboard.press('r'); await is(a, { repeat: 'Repeat: off' });
      await keyboard.press('m'); await is(a, { volume: 0 }); await keyboard.press('m'); await is(a, { volume: 0.8 });
      await nothing(a, undefined, ['/', '?', 'Control+k', 'ArrowUp', 'ArrowDown']); await small(false); await page.locator('#mini-player').waitFor({ state: 'detached' }); // it has no room for a page
    }
  }),
  it('leave the arrows to a room, also on the bar over it', async ({ s, on }) => {
    const ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { seen: true } }); const a = await on({ as: ada }), { page } = a; await plays(a); await go(a, '/people/ada/room');
    await page.locator('.bar button, .bar a').first().focus(); for (const k of ['ArrowUp', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k); await page.waitForTimeout(150); assert.equal((await now(a)).volume, 0.8);
  }),
  it('leave the letters to the shelf, and to pages with a sound of their own', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a, { keyboard } = page; await plays(a); await keyboard.press('Escape'); await a.view('browse'); await a.page.waitForTimeout(100);
    await nothing(a, undefined, ['m', 'l', 's', 'r']); await page.waitForTimeout(1000); /* a space right after letters is in a name */ await keyboard.press(' '); await is(a, { on: false }); await keyboard.press(' '); await is(a, { on: true });
    await page.getByRole('link', { name: 'Store', exact: true }).click().catch(() => go(a, '/store')); await page.getByRole('link', { name: 'Discover new songs' }).click(); await page.waitForSelector('.feed h1'); const was = await now(a);
    for (const k of ['m', 's', 'r']) await keyboard.press(k); const { on: _, ...rest } = was; assert.deepEqual((({ on: _, ...r }) => r)(await now(a)), rest);
  }),
  it('can be switched off as far as they are one letter, and that stays on this device', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a, { keyboard } = page, row = page.getByRole('switch', { name: /^Keys of one letter/ }); await plays(a);
    await go(a, '/settings'); await row.waitFor(); assert.equal(await row.isChecked(), true);
    await row.click(); assert.equal(await row.isChecked(), false); await page.evaluate(() => document.activeElement.blur()); await nothing(a);
    await keyboard.press(' '); await is(a, { on: false }); await keyboard.press(' '); await is(a, { on: true });
    await keyboard.press('Control+/'); await card(a).getByText('switched off').waitFor(); await keyboard.press('Escape'); await card(a).waitFor({ state: 'hidden' });
    await page.reload(); await page.waitForFunction(() => window.__cd); await row.waitFor(); assert.equal(await row.isChecked(), false); await nothing(a);
    await page.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); }); await a.closed(); await a.view('browse'); const front = () => page.evaluate(() => __cd.S.focus), was = await front(); for (const k of ['a', 'r', 'n']) await keyboard.press(k); await page.waitForTimeout(700); assert.equal(await front(), was, 'nor do they jump along the shelf');
    await go(a, '/settings'); await row.click(); await page.evaluate(() => document.activeElement.blur()); await keyboard.press('?'); await card(a).waitFor();
  }),
  it('have the volume where nothing scrolls, and leave the arrows to a page that does', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), viewport: { width: 1280, height: 1000 } }), { page } = a, { keyboard } = page; await plays(a); await go(a, '/collection'); await is(a, { on: true });
    const long = () => page.evaluate(() => { const el = document.querySelector('#store'); return el.scrollHeight > el.clientHeight + 1; });
    await page.waitForTimeout(400); assert.equal(await long(), false); await keyboard.press('ArrowUp'); await is(a, { volume: 0.85 }); await keyboard.press('ArrowDown'); await is(a, { volume: 0.8 });
    await page.setViewportSize({ width: 1280, height: 420 }); await go(a, '/settings'); await page.waitForTimeout(400); assert.equal(await long(), true);
    await page.evaluate(() => document.activeElement.blur()); await keyboard.press('ArrowDown'); await is(a, { volume: 0.8 }); await page.evaluate(() => document.querySelector('#page').focus({ preventScroll: true })); await keyboard.press('ArrowDown'); await until(() => page.evaluate(() => document.querySelector('#store').scrollTop > 0)); await is(a, { volume: 0.8 });
  }),
]);

suite('the card with the keys', (it) => [
  it('opens by a key and from the menu, and goes by the cross, Escape and a click beside it', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), viewport: { width: 1280, height: 820 } }), { page } = a, { keyboard } = page, gone = () => card(a).waitFor({ state: 'hidden' });
    await keyboard.press('?'); await card(a).waitFor(); assert.equal(await focused(a), 'Close'); assert.equal(await card(a).getAttribute('aria-labelledby'), 'keys-title');
    assert.deepEqual(await card(a).locator('h3').allTextContents(), LEAFLET.map((p) => p.where)); assert.equal(await card(a).locator('dt').count(), LEAFLET.flatMap((p) => p.facts).length);
    assert.equal(await card(a).getByRole('button').count(), 1, 'one cross'); await keyboard.press('Escape'); await gone(); await a.view('browse');
    await keyboard.press('Control+/'); await card(a).waitFor(); await keyboard.press('?'); await gone();
    await go(a, '/collection'); await me(a, 'Ada').click(); await page.getByRole('menuitem', { name: 'Keys', exact: true }).click(); await card(a).waitFor(); await keyboard.press('Escape'); await gone(); assert.equal(await focused(a), 'Your account, Ada'); assert.equal(new URL(page.url()).pathname, '/collection', 'the page stays');
    await keyboard.press('?'); await card(a).waitFor(); await page.mouse.click(5, 400); await gone();
    await keyboard.press('?'); await card(a).waitFor(); await card(a).getByRole('button', { name: 'Close' }).click(); await gone();
  }),
  it('fits a narrow window, and isn’t in the menu where there is no keyboard', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), viewport: { width: 380, height: 700 }, first: () => { const real = window.matchMedia; window.matchMedia = (q) => (q === '(any-pointer: fine)' ? { ...real.call(window, 'not all'), matches: false } : real.call(window, q)); } }), { page } = a, { keyboard } = page;
    await me(a, 'Ada').click(); await page.getByRole('menu').waitFor(); assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Profile', 'Your room', 'Replay', 'Settings', 'Sign out']); await keyboard.press('Escape'); await page.getByRole('menu').waitFor({ state: 'detached' });
    await page.evaluate(() => document.activeElement.blur()); await keyboard.press('?'); await card(a).waitFor();
    const at = await card(a).evaluate((d) => { const r = d.getBoundingClientRect(), shut = d.querySelector('.shut').getBoundingClientRect(); return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, wide: d.scrollWidth <= d.clientWidth, kept: [...d.querySelectorAll('dt, dd, kbd, h3')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= r.left && b.right <= r.right; }), shut: Math.min(shut.width, shut.height) }; });
    assert.deepEqual({ ...at, shut: at.shut >= 24 }, { inside: true, wide: true, kept: true, shut: true }); await keyboard.press('Escape'); await card(a).waitFor({ state: 'hidden' });
    await me(a, 'Ada').click(); await page.getByRole('menuitem', { name: 'Keys', exact: true }).waitFor(); // one was pressed, so there is a keyboard after all
  }),
]);
