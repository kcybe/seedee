// Choosing a song in a room: the small panel over the strip that plays (Songs in components/Lounge.tsx).
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';
import { ODD, OK, button, front, furnished, inside, play, songs, there } from './twin.js';

const panel = (a) => a.page.locator('.on-disc'), row = (a, n) => a.page.locator('.on-disc li button').nth(n), track = (a, n) => a.page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing, n);
const boxes = (a) => a.page.evaluate(() => { const box = (q) => { const { left, top, right, bottom } = document.querySelector(q).getBoundingClientRect(); return { left, top, right, bottom }; }, ol = document.querySelector('.on-disc ol'), on = document.querySelector('.on-disc [aria-current]').getBoundingClientRect(), list = ol.getBoundingClientRect();
  const keys = [...document.querySelectorAll('.on-disc :is(.keys button, header button, header strong, .scrub)')].map((e) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom }; }), w = window.__visit.world, f = document.querySelector('.floor').getBoundingClientRect(), { group } = w.player, low = document.querySelector('.front strong').getBoundingClientRect();
  return { keys, player: f.top + w.screen(group.localToWorld(group.position.clone().set(0, 0, 0.8)))[1], front: low.top, panel: box('.on-disc'), strip: box('.playing'), house: box('.lounge'), scrolls: ol.scrollHeight > ol.clientHeight + 1, seen: on.top >= list.top - 1 && on.bottom <= list.bottom + 1, wide: ol.scrollWidth > ol.clientWidth }; });

const SIDEWAYS = [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 667, height: 375 }]; // phones

suite('songs in a room', (it) => [
  it('are there for who asks for them, with the one that plays marked, and any can be played', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, ODD), at: '/people/ada/room' }), { page } = a; await inside(a); await play(a, 'Who?/What: Where'); await there(a, 'Who?/What: Where'); assert.equal(await panel(a).count(), 0);
    await button(a, songs).click(); await panel(a).waitFor(); assert.equal(await row(a, 0).getAttribute('aria-current'), 'true'); assert.ok(await row(a, 0).evaluate((b) => b === document.activeElement)); assert.equal(await page.locator('.on-disc li').count(), 4);
    await row(a, 2).click(); await track(a, 2); await until(async () => await row(a, 2).getAttribute('aria-current') === 'true'); assert.equal(await page.locator('.on-disc [aria-current]').count(), 1); assert.equal(await page.locator('.playing strong').textContent(), await row(a, 2).locator('span').textContent());
    await panel(a).getByRole('button', { name: 'Shuffle' }).click(); await page.waitForFunction(() => __cd.player.display.lamps.some(Boolean)); await panel(a).getByRole('button', { name: /^Repeat/ }).click(); assert.equal(new Set(await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id))).size, await page.locator('[id]').count(), 'every id is there once');
    await panel(a).getByRole('button', { name: 'Close' }).click(); await panel(a).waitFor({ state: 'detached' }); assert.ok(await button(a, songs).evaluate((b) => b === document.activeElement), 'one is where one was');
  }),
  it('go away by one step back, before the room does anything else', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a; await inside(a); await play(a, 'OK Computer'); await there(a, 'OK Computer');
    for (const step of [() => page.keyboard.press('Escape'), () => page.click('#store-back')]) {
      await front(a, 'OK Computer'); await button(a, songs).click(); await panel(a).waitFor(); await step(); await panel(a).waitFor({ state: 'detached' }); assert.ok(await button(a, 'Back to the room').isVisible());
      await step(); await button(a, 'Look through your discs').waitFor(); assert.equal(new URL(page.url()).pathname, '/people/ada/room');
    }
    await button(a, songs).click(); await panel(a).waitFor(); await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').first().waitFor(); assert.equal(await panel(a).count(), 0);
  }),
  it('are gone with the disc, and the keyboard goes on with what is there', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a, eject = async () => { await button(a, songs).click(); await panel(a).getByRole('button', { name: 'Eject' }).focus(); await page.keyboard.press('Enter'); await panel(a).waitFor({ state: 'detached' }); }, focus = (q) => page.waitForFunction((q) => document.activeElement?.matches(q), q, { timeout: 5000 }); await inside(a);
    await play(a, 'OK Computer'); await there(a, 'OK Computer'); await eject(); await focus('.front .cta'); await page.keyboard.press('Enter'); await there(a, 'OK Computer');
    await page.keyboard.press('Escape'); await button(a, 'Look through your discs').waitFor(); await eject(); await focus('header .wide');
  }),
  it('show where in the song it is, and go to somewhere else in it', async ({ s, on }) => {
    s.yt.lasting(120); const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a; await inside(a); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await button(a, songs).click(); const bar = panel(a).getByRole('slider', { name: 'Position in track' });
    await bar.focus(); const was = +await bar.inputValue(), on_ = await page.locator('.front strong').textContent(); for (let i = 0; i < 3; i++) await page.keyboard.press('PageUp'); await page.waitForFunction(() => __cd.deck.place > 10); assert.ok(+await bar.inputValue() > was); assert.equal(await page.locator('.front strong').textContent(), on_);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(80); assert.equal(await page.locator('.front strong').textContent(), on_, 'the arrows are the slider’s'); assert.match(await panel(a).locator('output').last().textContent(), /^\d+:\d\d$/);
    const busy = page.locator('.on-disc li button').nth(1); await busy.focus(); await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('.front strong').textContent(), on_);
  }),
  ...[{ width: 1280, height: 820 }, { width: 390, height: 844 }, { width: 900, height: 600 }, ...SIDEWAYS].map((viewport) => it(`of a disc with one and of one with forty fit at ${viewport.width} by ${viewport.height}`, async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room', viewport }), { page } = a; await inside(a);
    for (const n of [40, 1]) { // the disc is as long as the test wants it
      await page.evaluate(async (n) => { const { cd } = await import('/src/lib/player.ts'), c = __cd.collection.discs.find((d) => d.title === 'OK Computer'); c.tracks = Array.from({ length: n }, (_, i) => ({ ...c.tracks[0], title: i % 3 ? `Song ${i + 1}` : `A song with a name that goes on and on until nobody reads it any more ${i + 1}` })); void cd; }, n);
      await play(a, 'OK Computer'); await there(a, 'OK Computer'); if (n > 1) { await page.evaluate(() => __cd.playTrack(24)); await track(a, 24); } await button(a, songs).click(); await panel(a).waitFor(); await page.waitForTimeout(80); assert.equal(await page.locator('.on-disc li').count(), n);
      const b = await boxes(a); assert.ok(b.panel.left >= b.house.left + 7 && b.panel.right <= b.house.right - 7 && b.panel.top >= b.house.top + 50 && b.panel.bottom <= b.strip.top - 7, JSON.stringify(b)); assert.ok(b.keys.length > 4 && b.keys.every((k) => k.left >= b.panel.left && k.right <= b.panel.right && k.top >= b.panel.top && k.bottom <= b.panel.bottom), JSON.stringify(b)); if (SIDEWAYS.includes(viewport)) assert.ok(b.front >= b.player, JSON.stringify(b)); assert.equal(b.scrolls, n > 1); assert.ok(b.seen && !b.wide, JSON.stringify(b));
      await panel(a).getByRole('button', { name: 'Eject' }).click(); await panel(a).waitFor({ state: 'detached' }); await page.waitForFunction(() => __cd.S.loaded === null && !__cd.S.busy);
    }
  })),
]);
