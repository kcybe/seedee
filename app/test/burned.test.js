// Discs somebody burns themselves: putting songs on them, changing them, also while one plays.
import assert from 'node:assert/strict';
import starter from '../../server/resources/starter.json' with { type: 'json' };
import { suite } from './device.js';
import { atButton, collection, line, press, stored, until } from './steps.js';

const KID = starter[0].tracks, ids = KID.map((t) => t.yt[0]), names = KID.map((t) => t.title);
const day = () => new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
const at = (id) => `/album/${encodeURIComponent(id)}`;

/** Burns one on the server, with these songs of the starter disc. */
async function burnt(s, person, name, ...songs) {
  const me = s.call.as(person), from = (n) => ({ disc: 'kid-a', song: ids[n] });
  let disc = (await me('/api/discs', { method: 'POST', body: { name, from: from(songs[0]), day: day() } })).data;
  for (const n of songs.slice(1)) disc = (await me(`/api/discs/${encodeURIComponent(disc.id)}/songs`, { method: 'POST', body: from(n) })).data;
  return disc;
}
const rows = (a, which) => a.page.locator(`#tracks li > button${which} span`).evaluateAll((all) => all.map((e) => e.firstChild.textContent)); // without who it is by
const sleeve = (a) => rows(a, ':first-child'), marked = (a) => rows(a, '[aria-current=true]');
const listed = (a) => a.page.locator('.changing li > span').evaluateAll((all) => all.map((e) => e.firstChild.textContent));
const toCollection = async (a, title) => { if (await a.page.evaluate(() => document.body.dataset.view === 'playing' && !document.querySelector('#store').open)) { await a.page.click('#back'); await a.view('browse'); } await a.page.getByRole('link', { name: 'Collection', exact: true }).first().click(); await a.page.locator('.grid li', { hasText: title }).getByRole('link').click(); await a.page.locator('.album').getByRole('heading', { name: title }).waitFor(); };

suite('discs somebody burns', (it) => [
  it('a song goes on a new disc and on one there is, from a record and from the sleeve', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/album/kid-a' });
    const box = (title) => a.page.getByRole('dialog', { name: `Add ${title} to a disc` });
    await a.page.locator('.album').getByRole('button', { name: `Add ${names[7]} to a disc` }).click();
    await box(names[7]).getByRole('textbox', { name: 'New disc' }).fill('Night drive');
    await a.page.keyboard.press('Enter');
    await a.page.locator('#store-note', { hasText: `${names[7]} is on Night drive` }).waitFor();
    assert.equal(await a.page.getByRole('dialog', { name: /^Add / }).count(), 0);
    assert.equal(await a.page.evaluate(() => document.activeElement.getAttribute('aria-label')), `Add ${names[7]} to a disc`, 'the keyboard is back where it was');
    assert.deepEqual((await a.shelf()).sort(), ['Kid A', 'Night drive']);
    // the cover is printed, with the day it was made
    const made = await a.page.evaluate(() => new Date(Date.now() - 4 * 36e5).toLocaleDateString('en', { day: 'numeric', month: 'long' }));
    await a.page.waitForFunction((made) => window.printed.includes(made) && window.printed.includes('Night'), made);

    await a.page.locator('.album').getByRole('button', { name: 'Play disc' }).click();
    await a.view('playing'); await a.playing();
    await a.page.locator('.sleeve').getByRole('button', { name: `Add ${names[2]} to a disc` }).click();
    await box(names[2]).getByRole('button', { name: /Night drive/ }).click();
    await a.page.locator('#room-note', { hasText: `${names[2]} is on Night drive` }).waitFor();
    await a.page.locator('.sleeve').getByRole('button', { name: `Add ${names[2]} to a disc` }).click();
    const there = box(names[2]).getByRole('button', { name: /Night drive/ });
    assert.equal(await there.isDisabled(), true);
    assert.match(await there.textContent(), /Already on it/);
    await a.page.keyboard.press('Escape'); await box(names[2]).waitFor({ state: 'detached' });
    assert.equal(await a.page.evaluate(() => [__cd.deck.playing, document.body.dataset.view].join()), 'true,playing', 'it plays on, and Escape only closed the list');

    const phone = await on({ as: ada, viewport: { width: 380, height: 780 } });
    assert.deepEqual((await phone.shelf()).sort(), ['Kid A', 'Night drive']);
  }),
  it('says that a song didn’t go on a disc, also when the panel was shut meanwhile', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/kid-a' }), { page } = a, panel = page.locator('.to-disc'); let go; const held = new Promise((ok) => { go = ok; });
    await page.route('**/api/discs', async (r) => { await held; return r.fulfill({ status: 500, json: { error: 'Not today' } }); });
    await page.locator('.album').getByRole('button', { name: `Add ${names[7]} to a disc` }).click(); await panel.getByRole('textbox', { name: 'New disc' }).fill('Night drive'); const sent = page.waitForRequest('**/api/discs'); await page.keyboard.press('Enter'); await sent; await page.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
    go(); await page.locator('#store-note', { hasText: 'Not today' }).waitFor(); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('the list of discs is a small panel at its button, also with many of them and on a phone', async ({ s, on }) => {
    const ada = await s.member('Ada'); s.yt.lasting(600); for (let n = 1; n <= 12; n++) await burnt(s, ada, `Disc ${n}`, 0);
    await Promise.all([{ width: 900, height: 600 }, { width: 390, height: 844 }].map(async (viewport) => {
      const a = await on({ as: ada, at: '/album/kid-a', viewport }), { page } = a, rows = page.locator('.album .list .add:not(.queue)'), panel = page.locator('.to-disc'), field = panel.getByRole('textbox', { name: 'New disc' });
      for (const [button, full] of [[rows.first(), true], [rows.last(), false]]) { // the first song is on all of them
        await button.evaluate((b) => b.scrollIntoView({ block: 'nearest' })); await button.click(); await panel.waitFor(); await page.mouse.move(1, 1);
        await atButton(a, button);
        assert.equal(await page.evaluate(() => document.activeElement.name ?? ''), full ? 'name' : ''); assert.equal(await page.evaluate(() => document.activeElement.textContent.startsWith('Disc 12')), !full, 'the keyboard is at the first disc the song can go on');
        assert.ok(await panel.locator('ul').evaluate((ul) => ul.scrollHeight > ul.clientHeight + 40 && ul.clientHeight > 80), 'only the discs are scrolled');
        await page.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
        assert.equal(await button.evaluate((b) => document.activeElement === b), true);
      }
      // what goes wrong is said in it, and what was written stays
      const last = rows.last(); await last.click(); await field.fill('Mine');
      await page.route('**/api/discs', (route) => route.fulfill({ status: 400, json: { error: 'No more discs' } }));
      await panel.getByRole('button', { name: 'Burn' }).click(); await panel.getByRole('alert').getByText('No more discs').waitFor();
      await atButton(a, last); assert.equal(await field.inputValue(), 'Mine');
      // marking the words with the mouse and letting go outside isn't a press beside it
      const f = await field.boundingBox(); await page.mouse.move(f.x + 40, f.y + 20); await page.mouse.down(); await page.mouse.move(3, 3); await page.mouse.up();
      assert.equal(await field.inputValue(), 'Mine');
      await page.mouse.click(3, 3); await panel.waitFor({ state: 'detached' });
      assert.equal(new URL(page.url()).pathname, '/album/kid-a');
      // one that is shut before the server has answered doesn't take the keyboard back once it has
      await page.unroute('**/api/discs'); let answer; const asked = new Promise((ok) => { void page.route('**/api/discs/*/songs', async (route) => { ok(); await new Promise((go) => { answer = go; }); await route.fallback(); }); });
      const other = rows.nth(viewport.width > 500 ? 2 : 4); await other.click(); await panel.getByRole('button', { name: /^Disc 12/ }).click(); await asked; await page.mouse.click(3, 3); await panel.waitFor({ state: 'detached' });
      await page.locator('#store-close').focus(); answer(); await page.locator('#store-note', { hasText: 'is on Disc 12' }).waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'store-close');
      // beside the player there is little room over and under it
      await page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing();
      for (const n of [0, 3]) { const button = page.locator('#tracks .add:not(.queue)').nth(n); await button.click(); await panel.waitFor(); await page.mouse.move(1, 1); await atButton(a, button); await page.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' }); }
    }));
  }),
  it('a disc is changed on its page while it plays, and the music goes on', async ({ s, on }) => {
    const ada = await s.member('Ada'), disc = await burnt(s, ada, 'Road', 0, 1, 2, 3), a = await on({ as: ada, at: at(disc.id) });
    assert.match(await a.page.locator('.album .facts').textContent(), /4 songs · .* min left/);
    await a.page.locator('.album').getByRole('button', { name: 'Play disc' }).click();
    await a.view('playing'); await a.playing();
    await a.page.locator('#tracks li > button:first-child').nth(1).click();
    await a.page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing);
    const heard = await a.upload();
    await toCollection(a, 'Road');
    await a.page.getByRole('button', { name: 'Change disc' }).click();

    // with the keyboard: the song that plays goes down twice
    await a.page.getByRole('button', { name: `Move ${names[1]} down` }).press('Enter');
    await a.page.getByRole('button', { name: `Move ${names[1]} down` }).press('Enter');
    await a.page.locator('.editing [role=status]', { hasText: `${names[1]} is song 4 of 4` }).waitFor({ state: 'attached' });
    assert.deepEqual(await listed(a), [names[0], names[2], names[3], names[1]]);
    await until(() => a.page.evaluate((id) => document.activeElement?.id === id, `down-${ids[1]}`));
    assert.deepEqual(await sleeve(a), [names[0], names[2], names[3], names[1]]);
    assert.deepEqual(await marked(a), [names[1]]);
    assert.deepEqual([await a.upload(), await a.page.evaluate(() => [__cd.deck.playing, __cd.S.track].join())], [heard, 'true,3']);
    await a.page.getByRole('button', { name: `Move ${names[1]} up` }).press('Enter');
    await until(async () => (await marked(a)).length && (await listed(a))[2] === names[1]);

    // taken off while it plays: it is heard to its end, and the one that came after it is next
    await a.page.getByRole('button', { name: `Take ${names[1]} off this disc` }).click();
    await until(async () => (await listed(a)).length === 3);
    assert.deepEqual([await marked(a), await a.title(), await a.upload()], [[], names[1], heard]);
    assert.equal(await a.page.evaluate(() => __cd.deck.playing), true);

    await a.page.getByRole('textbox', { name: 'Title' }).fill('Home again'); await a.page.keyboard.press('Enter');
    await a.page.locator('.album').getByRole('heading', { name: 'Home again' }).waitFor();
    assert.equal(await a.page.textContent('#s-title'), 'Home again');
    await a.page.getByRole('radio', { name: 'Green' }).check();
    await until(() => a.page.evaluate(() => __cd.catalog.find((d) => d.title === 'Home again')?.room === '#3f7d5f'));
    await until(() => a.page.evaluate(() => window.printed.includes('Home')));

    await a.page.locator('#store-close').click(); await a.closed();
    await a.page.click('#mini'); await a.view('playing'); await a.page.waitForFunction(() => !__cd.S.busy);
    const small = (mini) => a.page.evaluate(async (mini) => (await import('/src/lib/player.ts')).glass.set({ mini }), mini); // the desktop app's small window names it too
    await small(true); await a.page.locator('#mini-player strong', { hasText: names[1] }).waitFor(); await small(false);
    await a.page.click('#next');
    await a.page.waitForFunction(() => __cd.S.track === 2 && __cd.deck.playing);
    assert.equal(await a.title(), names[3]);

    await toCollection(a, 'Home again');
    await a.page.getByRole('button', { name: 'Change disc' }).click();
    await a.page.getByRole('button', { name: 'Throw this disc away' }).click();
    assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'Keep it');
    await a.page.getByRole('button', { name: 'Keep it' }).press('Enter');
    await a.page.getByRole('button', { name: 'Throw this disc away' }).click();
    await a.page.getByRole('button', { name: 'Throw it away' }).click();
    await a.at('/collection');
    await a.page.waitForFunction(() => __cd.S.loaded === null && !__cd.deck.playing);
    assert.deepEqual(await a.shelf(), ['Kid A']);
    assert.deepEqual((await s.call.as(ada)('/api/shelf')).data.added ?? [], []);
  }),
  it('where it was left off follows a song that is moved, and one that is taken off passes it on', async ({ s, on }) => {
    const ada = await s.member('Ada'), disc = await burnt(s, ada, 'Road', 0, 1, 2), a = await on({ as: ada, at: at(disc.id) });
    s.yt.lasting(600); // no song ends by itself
    const kept = () => a.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('seedee.places') ?? '{}')).map((p) => [p.n, p.title]));
    await a.page.locator('.album').getByRole('button', { name: 'Play disc' }).click();
    await a.view('playing'); await a.playing();
    await a.page.locator('#tracks li > button:first-child').nth(1).click();
    await a.page.waitForFunction(() => __cd.S.track === 1 && __cd.deck.playing && !__cd.deck.el.seeking && __cd.deck.el.currentTime > 0.1);
    await toCollection(a, 'Road');
    await a.page.getByRole('button', { name: 'Change disc' }).click();
    await a.page.getByRole('button', { name: `Move ${names[1]} down` }).click();
    await until(async () => JSON.stringify(await kept()) === JSON.stringify([[2, names[1]]]));
    await a.page.getByRole('button', { name: `Move ${names[1]} up` }).click();
    await until(async () => JSON.stringify(await kept()) === JSON.stringify([[1, names[1]]]));
    await a.page.getByRole('button', { name: `Take ${names[1]} off this disc` }).click();
    await until(async () => JSON.stringify(await kept()) === JSON.stringify([[1, names[2]]]));
  }),
  it('one that was changed on another device meanwhile is shown as it is now, and nothing is undone', async ({ s, on }) => {
    const ada = await s.member('Ada'), disc = await burnt(s, ada, 'Road', 0, 1), a = await on({ as: ada, at: at(disc.id) });
    await a.page.getByRole('button', { name: 'Change disc' }).click();
    await s.call.as(ada)(`/api/discs/${encodeURIComponent(disc.id)}/songs`, { method: 'POST', body: { disc: 'kid-a', song: ids[4] } });
    await a.page.getByRole('button', { name: `Move ${names[0]} down` }).click();
    await a.page.locator('#store-note', { hasText: 'This disc was changed somewhere else' }).waitFor();
    await until(async () => (await listed(a)).length === 3);
    assert.deepEqual(await listed(a), [names[0], names[1], names[4]]);
  }),
  it('a disc that is kept on the device takes its new songs along, and lets go of those that left', async ({ s, on }) => {
    const ada = await s.member('Ada'), disc = await burnt(s, ada, 'Road', 0, 1), a = await on({ as: ada, at: at(disc.id) });
    const streams = async () => (await stored(a, 'files')).filter((n) => n.startsWith('/api/stream/')).map((n) => n.slice('/api/stream/'.length)).sort();
    await press(a, 'Keep on this device'); await line(a, 'On this device');
    assert.deepEqual(await streams(), [ids[0], ids[1]].sort());
    await a.page.getByRole('button', { name: 'Change disc' }).click();
    await a.page.getByRole('button', { name: `Take ${names[0]} off this disc` }).click();
    await until(async () => (await streams()).join() === ids[1]);
    await a.page.getByRole('button', { name: 'Finish changing' }).click();
    await a.page.locator('.album').getByRole('button', { name: `Add ${names[1]} to a disc` }).click();
    assert.match(await a.page.locator('.to-disc').textContent(), /Already on it/);
    await a.page.keyboard.press('Escape');
    await a.page.goto(`${new URL(a.page.url()).origin}/album/kid-a`);
    await a.page.locator('.album').getByRole('button', { name: `Add ${names[5]} to a disc` }).click();
    await a.page.locator('.to-disc').getByRole('button', { name: /Road/ }).click();
    await until(async () => (await streams()).includes(ids[5]));
  }),
  it('a song from the search can be put on one, on a phone too', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/search?q=humble', viewport: { width: 380, height: 780 } });
    await a.page.locator('.songs').getByRole('button', { name: 'Add HUMBLE. to a disc' }).click();
    await a.page.getByRole('textbox', { name: 'New disc' }).fill('Found');
    await a.page.getByRole('button', { name: 'Burn' }).click();
    await a.page.locator('#store-note', { hasText: 'HUMBLE. is on Found' }).waitFor();
  }),
]);
