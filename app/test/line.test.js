// What comes next, as somebody uses it: saying it of a song or a disc, the list beside the player, and what is heard.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { atButton, change, collection, somebody, until } from './steps.js';
import { suite } from './device.js';

// A tone of its own for every song, which ends where it began.
function tone(hz, long) {
  const rate = 8000, frames = rate * long, b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(16000 * Math.sin((2 * Math.PI * hz * i) / rate)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
// A record of somebody's own, in their collection: songs of `long` seconds called after `word`.
async function record(s, ada, album, word, songs, long = 4) {
  let id;
  for (let n = 0; n < songs; n++) {
    const body = await songFile({ artist: 'Tone', album, title: `${word} ${n + 1}`, trackNumber: n + 1, sound: tone(200 + 40 * n + 13 * album.length, long) });
    const r = await fetch(`${s.url}/api/music?name=${encodeURIComponent(album)}${n + 1}.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body });
    ({ id } = await r.json());
  }
  await collection(s, ada.person, id);
  return id;
}
const shelf = async (s, long) => { const ada = await somebody(s); return { ...ada, one: await record(s, ada, 'Unbroken', 'Part', 3, long), two: await record(s, ada, 'Elsewhere', 'Side', 2, long) }; };
const start = async (on, { person, one }, how) => { const a = await on({ as: person, at: `/album/${one}`, ...how }); await a.page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing(); return a; };
// to another record's page without leaving the app, so that the player goes on
const visit = async (a, title) => { if (await a.page.evaluate(() => document.body.dataset.view === 'playing')) { await a.page.click('#back'); await a.view('browse'); } await a.page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await a.page.locator('a.tile', { hasText: title }).first().click(); await a.page.locator('.album h1', { hasText: title }).waitFor(); };
const queue = async (a, name, how, within = '.album') => { await a.page.locator(within).getByRole('button', { name: `Put ${name} in line` }).click(); await a.page.getByRole('menuitem', { name: how }).click(); };
// back to the player, from whatever page is over it
const room = async (a) => { await a.page.click('#store-close'); await a.closed(); await a.page.click('#mini'); await a.view('playing'); };
const listed = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.line') ?? '{}')).then((all) => Object.values(all).flat().map((w) => w.song?.title ?? w.album.title));
const heard = (a) => a.page.evaluate(() => ({ title: __cd.deck.el && document.querySelector('#t-title').textContent, disc: document.querySelector('#s-title').textContent, current: [...document.querySelectorAll('#tracks [aria-current=true] span')].map((e) => e.textContent) }));
const hears = (a, title) => a.page.waitForFunction((t) => document.querySelector('#t-title').textContent === t && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, title, { timeout: 30_000 });
const nearly = (a, left) => a.page.evaluate((left) => { __cd.deck.el.currentTime = __cd.deck.el.duration - left; }, left);
// Writes down each song as it is started, and how far it had to be held back, which says it met the one before.
const watch = (a) => a.page.evaluate(() => { window.went = []; let was = __cd.deck.el; __cd.deck.addEventListener('playing', () => { if (__cd.deck.el !== was) went.push([document.querySelector('#t-title').textContent, __cd.deck.el.lag > 0.3]); was = __cd.deck.el; }); });
const list = (a) => a.page.locator('#queued li > span').evaluateAll((all) => all.map((e) => e.firstChild.textContent));
const tab = (a) => a.page.locator('.panes').getByRole('button', { name: 'Next' });

const menu = (a) => a.page.getByRole('menu', { name: /in line$/ }), focused = (a) => a.page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.textContent);

suite('what comes next', (it) => [
  it('the choice is a small menu at the button that was pressed, wherever that is, and all of it can be pressed', async ({ s, on }) => {
    const ada = await s.member('Ada'); s.yt.lasting(600); // the list goes along with the next song
    await Promise.all([{ width: 900, height: 600 }, { width: 390, height: 844 }].map(async (viewport) => {
      const a = await on({ as: ada, at: '/album/kid-a', viewport }), { page } = a;
      const opens = async (button) => {
        await button.evaluate((b) => b.scrollIntoView({ block: 'nearest' })); await button.click(); // which lands on this one, and not on the room for a thumb of another
        await menu(a).waitFor(); await page.mouse.move(1, 1);
        assert.deepEqual(await menu(a).getByRole('menuitem').allTextContents(), ['Play next', 'Play later']);
        await atButton(a, button);
        await page.keyboard.press('Escape'); await menu(a).waitFor({ state: 'detached' });
        await until(async () => await button.getAttribute('aria-expanded') === 'false'); // the browser tells a moment later
      };
      await opens(page.locator('.album .buttons .queue'));
      for (const row of ['first', 'last']) await opens(page.locator('.album .list .queue')[row]());
      await page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing();
      for (const row of ['first', 'last']) await opens(page.locator('#tracks .queue')[row]());
      await page.goto(new URL('/search?q=humble', page.url()).href); await opens(page.locator('.songs .queue').first());
    }));
  }),
  it('the menu is worked with the keyboard, and a press beside it only shuts it', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a;
    await visit(a, 'Elsewhere');
    const button = page.locator('.album').getByRole('button', { name: 'Put Side 1 in line' }), back = async () => { await menu(a).waitFor({ state: 'detached' }); assert.equal(await focused(a), 'Put Side 1 in line', 'the keyboard is back at the button'); };
    assert.equal(await button.getAttribute('aria-haspopup'), 'menu');
    await button.press('Enter'); await menu(a).waitFor();
    assert.equal(await focused(a), 'Play next');
    for (const [key, to] of [['ArrowDown', 'Play later'], ['ArrowDown', 'Play next'], ['ArrowUp', 'Play later'], ['Home', 'Play next'], ['End', 'Play later']]) { await page.keyboard.press(key); assert.equal(await focused(a), to, key); }
    await page.keyboard.press('Escape'); await back();
    assert.equal(await page.evaluate(() => document.querySelector('#store').open), true, 'and the page is still there');
    await button.press('Enter'); await menu(a).waitFor(); await page.keyboard.press('Tab'); await menu(a).waitFor({ state: 'detached' });
    assert.equal(await focused(a), 'Add Side 1 to a disc', 'Tab goes on from the button');
    // where another song is, which would play
    await button.click(); await menu(a).waitFor();
    const { x, y, height } = await page.locator('.album .list li').nth(1).boundingBox(); await page.mouse.click(x + 60, y + height / 2); await back();
    assert.deepEqual([await a.title(), await listed(a), new URL(page.url()).pathname], ['Part 1', [], `/album/${encodeURIComponent(ada.two)}`]);
    await button.press('Enter'); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.getByText('Side 1 is in line').waitFor(); await back();
    assert.deepEqual(await listed(a), ['Side 1']);
  }),
  it('the menu stays at its button when the list or the window moves, and goes when that is out of sight', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a; s.yt.lasting(600);
    await page.click('#load'); await a.view('playing'); await a.playing(); await page.click('#play');
    const button = page.locator('#tracks .queue').nth(3), roll = (by) => page.evaluate(async (by) => { document.querySelector('#tracks').scrollBy(0, by); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }, by);
    await button.click(); await menu(a).waitFor(); await atButton(a, button);
    const { y } = await menu(a).boundingBox(); await roll(40); await atButton(a, button);
    assert.equal(Math.round((await menu(a).boundingBox()).y - y), -40);
    await page.setViewportSize({ width: 820, height: 500 }); await until(() => atButton(a, button).then(() => true, () => false));
    await roll(400); await menu(a).waitFor({ state: 'detached' });
    // and when the row has become another song's
    await roll(-1000); await button.click(); await menu(a).waitFor();
    await page.evaluate(() => { const [kid] = __cd.collection.discs; __cd.collection.put({ ...kid, tracks: [...kid.tracks].reverse() }); });
    await page.locator('#tracks li > button:first-child span').first().getByText('Untitled').waitFor(); await menu(a).waitFor({ state: 'detached' });
  }),
  it('a song from another record is met after this one, without its disc going in, and the disc goes on', async ({ s, on }) => {
    const ada = await shelf(s), a = await start(on, ada), { page } = a;
    await watch(a);
    await visit(a, 'Elsewhere');
    await queue(a, 'Side 2', 'Play next');
    await page.getByText('Side 2 plays next').waitFor();
    assert.deepEqual(await listed(a), ['Side 2']);
    await room(a);
    await hears(a, 'Side 2');
    assert.deepEqual(await heard(a), { title: 'Side 2', disc: 'Unbroken', current: [] });
    assert.equal(await page.textContent('#t-note'), 'From Elsewhere');
    assert.equal(await page.evaluate(() => __cd.S.track), 0, 'the disc stays where it was');
    assert.deepEqual(await listed(a), [], 'it has had its turn');
    await hears(a, 'Part 2');
    assert.deepEqual(await page.evaluate(() => went), [['Side 2', true], ['Part 2', true]], 'both met the song before');
    const all = await until(async () => { const r = await ada.all(); return r.songs.length >= 2 && r; });
    assert.ok(all.songs.some((x) => x.pick.title === 'Side 2' && x.title === 'Elsewhere'), 'it counts for its own record');
  }),
  it('the list is put in order and thinned out by keyboard, is kept, and is each person’s own', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a;
    assert.equal(await tab(a).count(), 0, 'nothing waits, so there is nothing to show');
    await queue(a, 'Part 3', 'Play later', '.sleeve');
    await visit(a, 'Elsewhere');
    await queue(a, 'Side 1', 'Play later');
    await queue(a, 'Side 2', 'Play next');
    await queue(a, 'Elsewhere', 'Play next');
    await room(a);
    await tab(a).click();
    assert.deepEqual(await list(a), ['Side 2', 'Part 3', 'Side 1', 'Elsewhere'], 'a disc waits behind the songs that are to interrupt this one');
    const told = (text) => page.waitForFunction((t) => document.querySelector('#queued .sr').textContent === t, text);
    await page.getByRole('button', { name: 'Move Elsewhere up' }).focus();
    await page.keyboard.press('Enter'); await told('Elsewhere is 3 of 4 in line');
    await page.keyboard.press('Enter'); await told('Elsewhere is 2 of 4 in line'); // the keyboard stayed with it
    assert.deepEqual(await list(a), ['Side 2', 'Elsewhere', 'Part 3', 'Side 1']);
    await page.getByRole('button', { name: 'Take Part 3 out of the line' }).press('Enter');
    assert.deepEqual(await list(a), ['Side 2', 'Elsewhere', 'Side 1']);
    await page.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Take Side 1 out of the line');
    await page.reload(); await page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse');
    assert.deepEqual(await listed(a), ['Side 2', 'Elsewhere', 'Side 1'], 'closing the app keeps it');
    const bea = await somebody(s, 'Bea');
    await change(a, bea); // the same device
    await page.waitForFunction(() => __cd.cases.length);
    assert.deepEqual(await page.evaluate(async () => (await import('/src/lib/line.ts')).inLine()), []);
    assert.equal((await listed(a)).length, 3, 'and Ada’s is still there for them');
  }),
  it('back from a song in the line is where the disc was, and it is next again', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a;
    await visit(a, 'Elsewhere');
    await queue(a, 'Side 1', 'Play later'); await queue(a, 'Side 2', 'Play later');
    await room(a);
    await page.click('#next'); await hears(a, 'Side 1');
    await page.click('#next'); await hears(a, 'Side 2');
    await page.click('#prev'); await hears(a, 'Side 1');
    await page.click('#prev'); await hears(a, 'Part 1');
    assert.deepEqual(await listed(a), ['Side 1', 'Side 2']);
    await page.click('#next'); await hears(a, 'Side 1');
    await page.click('#next'); await hears(a, 'Side 2');
    await page.click('#next'); await hears(a, 'Part 2');
  }),
  it('back and next do no harm once the disc was emptied under a song from the line', async ({ s, on }) => {
    const ada = await shelf(s, 30), me = s.call.as(ada.person), { data } = await me('/api/shelf', { method: 'POST', body: { id: ada.one } }), [t] = data.album.tracks;
    const { data: { disc } } = await me('/api/loved', { method: 'POST', body: { disc: ada.one, song: t.yt[0], title: t.title } });
    const a = await start(on, { person: ada.person, one: encodeURIComponent(disc.id) }), { page } = a;
    await visit(a, 'Elsewhere');
    await queue(a, 'Side 1', 'Play next');
    await room(a);
    await page.click('#next'); await hears(a, 'Side 1');
    await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); // paused, it stays early in the song
    await page.evaluate(() => { __cd.deck.el.currentTime = 0; });
    await page.keyboard.press('r'); await page.keyboard.press('r'); // this one song
    // Nothing somebody can do leaves the disc in the player without a song, so it is handed one directly.
    await page.evaluate(() => __cd.collection.put({ ...__cd.collection.lovedDisc, tracks: [] }));
    await page.waitForFunction(() => !__cd.catalog[__cd.S.loaded].tracks.length);
    await page.click('#prev'); await page.click('#next');
    assert.deepEqual(a.errors, []);
    await page.click('#play'); await hears(a, 'Side 1');
  }),
  it('put in line when nothing is in the player, it just plays', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await on({ as: ada.person, at: `/album/${ada.two}` });
    await queue(a, 'Side 2', 'Play next');
    await a.view('playing'); await a.playing();
    await hears(a, 'Side 2');
    assert.deepEqual(await listed(a), []);
  }),
  it('a disc in line goes in when this one is over, also with repeat on and the window out of sight', async ({ s, on }) => {
    const ada = await shelf(s), a = await start(on, ada), { page } = a;
    await page.keyboard.press('r');
    await visit(a, 'Elsewhere');
    await queue(a, 'Elsewhere', 'Play next');
    await page.getByText('Elsewhere goes in after this disc').waitFor();
    await room(a);
    // a tab that is hidden draws no frames
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true }); window.requestAnimationFrame = () => 0; });
    await page.evaluate(() => __cd.playTrack(2)); await hears(a, 'Part 3');
    await page.waitForFunction(() => document.querySelector('#s-title').textContent === 'Elsewhere' && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, null, { polling: 100, timeout: 30_000 });
    assert.deepEqual(await heard(a), { title: 'Side 1', disc: 'Elsewhere', current: ['Side 1'] });
    assert.deepEqual(await listed(a), []);
  }),
  it('what is put in line once all has been heard begins at once', async ({ s, on }) => {
    const ada = await shelf(s), a = await start(on, ada), { page } = a;
    await page.evaluate(() => __cd.playTrack(2)); await hears(a, 'Part 3');
    await page.locator('#t-note', { hasText: 'End of disc' }).waitFor({ timeout: 30_000 });
    await visit(a, 'Elsewhere');
    await queue(a, 'Side 1', 'Play later');
    await room(a);
    await hears(a, 'Side 1');
  }),
  it('a song in line that nothing plays is passed over for the next one', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await collection(s, ada, 'MPREb_oddone');
    s.yt.refused.add('interlude02');
    const a = await on({ as: ada }), { page } = a;
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    const titles = await page.evaluate(async () => {
      const { join, waiting } = await import('/src/lib/line.ts'), disc = __cd.collection.discs.find((d) => d.id === 'MPREb_oddone'), bad = disc.tracks.find((t) => t.yt[0] === 'interlude02'), good = disc.tracks[0];
      join(waiting(disc, bad), false); join(waiting(disc, good), false);
      return [bad.title, good.title];
    });
    await page.click('#next');
    await a.noted('This track won’t play here. Skipping…');
    await hears(a, titles[1]);
    assert.deepEqual(await listed(a), []);
  }),
]);
