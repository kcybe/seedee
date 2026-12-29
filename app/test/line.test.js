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
const room = async (a) => { await a.page.click('#store-home'); await a.closed(); await a.page.click('#mini'); await a.view('playing'); };
const listed = (a) => a.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.line') ?? '{}')).then((all) => Object.values(all).flat().map((w) => w.song?.title ?? w.album.title));
const heard = (a) => a.page.evaluate(() => ({ title: __cd.deck.el && document.querySelector('#t-title').textContent, disc: document.querySelector('#s-title').textContent, current: [...document.querySelectorAll('#tracks [aria-current=true] span')].map((e) => e.textContent) }));
const hears = (a, title) => a.page.waitForFunction((t) => document.querySelector('#t-title').textContent === t && __cd.deck.playing && __cd.deck.el.currentTime > 0.1, title, { timeout: 30_000 });
const nearly = (a, left) => a.page.evaluate((left) => { __cd.deck.el.currentTime = __cd.deck.el.duration - left; }, left);
// Writes down each song as it is started, and how far it had to be held back, which says it met the one before.
const watch = (a) => a.page.evaluate(() => { window.went = []; let was = __cd.deck.el; __cd.deck.addEventListener('playing', () => { if (__cd.deck.el !== was) went.push([document.querySelector('#t-title').textContent, __cd.deck.el.lag > 0.3]); was = __cd.deck.el; }); });
const list = (a) => a.page.locator('#queued li > span').evaluateAll((all) => all.map((e) => e.firstChild.textContent));
const tab = (a) => a.page.locator('.panes').getByRole('button', { name: 'Next' });
const under = (a, name) => a.page.getByRole('list', { name, exact: true }).locator('li > button > span').evaluateAll((all) => all.map((e) => e.firstChild.textContent)), coming = (a) => under(a, 'On this disc');
const undo = (a) => a.page.locator('.note[data-on]').getByRole('button', { name: 'Undo' }), titles = (a, how) => a.page.evaluate((how) => { const { tracks } = __cd.collection.discs.find((d) => d.slug === 'kid-a'); return how === 'n' ? tracks.length : tracks.map((t) => t.title); }, how);
// Puts these in line without going to their pages.
const wait4 = (a, ...all) => a.page.evaluate(async (all) => { const { join, waiting } = await import('/src/lib/line.ts'); for (const [disc, n] of all) { const d = __cd.collection.discs.find((d) => d.title === disc); join(waiting(d, d.tracks[n]), false); } }, all);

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
    assert.equal(await tab(a).count(), 1, 'also while nothing waits: it says what comes on the disc');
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
  it('pressed again at once, a button in the list is still that of the same song, and what is taken out hands the keyboard on', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a; await visit(a, 'Elsewhere'); await queue(a, 'Side 1', 'Play later', '.list'); await queue(a, 'Side 2', 'Play later', '.list'); await queue(a, 'Elsewhere', 'Play later'); await room(a); await tab(a).click();
    await until(async () => (await listed(a)).length === 3);
    // all of it within one task, so not even a frame goes by between two presses
    const press = (name, times) => page.evaluate(([name, times]) => { const has = []; document.querySelector(`#queued [aria-label="${name}"]`).focus(); while (times--) { document.activeElement.click(); has.push(document.activeElement.ariaLabel ?? document.activeElement.textContent); } return has; }, [name, times]);
    assert.deepEqual(await press('Move Elsewhere up', 2), Array(2).fill('Move Elsewhere up')); assert.deepEqual(await listed(a), ['Elsewhere', 'Side 1', 'Side 2']);
    assert.deepEqual(await press('Move Elsewhere down', 1), ['Move Elsewhere down']); assert.deepEqual(await listed(a), ['Side 1', 'Elsewhere', 'Side 2']);
    assert.deepEqual(await press('Take Side 1 out of the line', 3), ['Take Elsewhere out of the line', 'Take Side 2 out of the line', 'On this disc']); assert.deepEqual(await listed(a), []);
    // and what is put back has it
    assert.equal(await page.evaluate(() => { [...document.querySelectorAll('.note[data-on] button')].find((b) => b.textContent === 'Undo').click(); return document.activeElement.ariaLabel; }), 'Take Side 2 out of the line'); assert.deepEqual(await listed(a), ['Side 2']);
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
  it('what is still to come on the disc is told in its true order, shuffled and on repeat too, and can be pressed', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await s.member('Ada') }), { page } = a;
    await page.click('#load'); await a.view('playing'); await a.playing(); await tab(a).click();
    const all = await titles(a);
    assert.deepEqual(await coming(a), all.slice(1));
    await page.getByRole('list', { name: 'On this disc' }).getByRole('button', { name: all[3] }).press('Enter'); await hears(a, all[3]);
    await until(async () => (await coming(a)).join() === all.slice(4).join());
    assert.ok((await focused(a)).endsWith(all[4]), 'the keyboard is with the one after it');
    await page.click('#repeat'); await until(async () => (await coming(a)).join() === [...all.slice(4), ...all.slice(0, 4)].join());
    // a disc that waits goes in rather than this one going round
    await page.evaluate(async () => { const { join, waiting } = await import('/src/lib/line.ts'); join(waiting({ ...__cd.collection.discs[0], id: 'other', slug: undefined, title: 'Another' }), false); });
    await until(async () => (await coming(a)).join() === all.slice(4).join()); await page.getByText('Then Another goes in.').waitFor();
    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.click('#repeat'); await page.getByText(`${all[3]} plays again until you turn repeat off.`).waitFor(); await page.click('#repeat');
    // shuffled, each is what really comes
    await page.click('#shuffle'); const drawn = await until(async () => { const now = await coming(a); return now.length === all.length - 1 && now; });
    assert.deepEqual([...drawn, all[3]].sort(), [...all].sort());
    for (const title of drawn.slice(0, 3)) { await page.click('#next'); await hears(a, title); }
    assert.deepEqual(await coming(a), drawn.slice(3));
    await page.click('#prev'); await hears(a, drawn[1]); assert.deepEqual(await coming(a), drawn.slice(2));
    await page.getByRole('list', { name: 'On this disc' }).getByRole('button', { name: drawn[6] }).click(); await hears(a, drawn[6]);
    assert.deepEqual(await coming(a), drawn.slice(2).filter((t) => t !== drawn[6]), 'one that was chosen has had its turn');
  }),
  it('shuffled and on repeat at once, what is told of the next round is what comes too', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await s.member('Ada') }), { page } = a;
    await page.evaluate(() => { const [kid] = __cd.collection.discs; kid.tracks = kid.tracks.slice(0, 5); });
    await page.click('#load'); await a.view('playing'); await a.playing(); await tab(a).click(); await page.click('#shuffle'); await page.click('#repeat');
    const told = await until(async () => { const now = await coming(a); return now.length === 9 && now; }), heard = [];
    for (let n = 0; n < 7; n++) { await page.click('#next'); await hears(a, told[n]); heard.push(await a.title()); if (n < 4) assert.deepEqual((await coming(a)).slice(0, 8 - n), told.slice(n + 1)); }
    assert.deepEqual(heard, told.slice(0, 7), 'over the change of a round');
  }),
  it('it opens with what comes at its top, what was heard is above that, and nobody is moved when the song changes', async ({ s, on }) => {
    s.yt.lasting(600); const ada = await s.member('Ada');
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 640 }]) { // low enough on the desk that there is something to scroll
      const a = await on({ as: ada, viewport }), { page } = a, next = async (n = 1) => { for (; n; n--) { const was = await a.title(); await page.click('#next'); await until(async () => await a.title() !== was); await a.playing(); } await page.waitForTimeout(150); };
      const exactly = (q) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top - document.querySelector('#queued').getBoundingClientRect().top, q), top = async (q) => Math.round(await exactly(q)), high = () => page.evaluate(() => document.querySelector('#queued').clientHeight);
      await page.click('#load'); await a.view('playing'); await a.playing(); const all = await titles(a); await tab(a).click(); assert.equal(await top('header:has(#on-disc)'), 10);
      await next(2); assert.equal(await top('header:has(#on-disc)'), 10, 'what was heard came above it'); assert.ok(await top('#heard') < 0); assert.ok(await top('[aria-labelledby=on-disc] li:nth-child(3)') + 30 < await high(), 'three songs at least are to be seen');
      await page.locator('.panes').getByRole('button', { name: 'Songs' }).click(); await tab(a).click(); assert.equal(await top('header:has(#on-disc)'), 10, 'opened anew');
      // by the keyboard it is the first thing there
      await tab(a).focus(); await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY'); assert.ok(await top('#heard') >= 0); const up = await top('#heard'); await next(); assert.equal(await top('#heard'), up);
      await page.keyboard.press('Tab'); await page.evaluate(() => document.activeElement.blur());
      // whoever has scrolled to a song still sees it there
      const mark = `[title="${all[8]}"]`, by = viewport.width > 500 ? 60 : 100; await page.evaluate((by) => { document.querySelector('#queued').scrollTop = 40 + by; }, by); await page.waitForTimeout(100); const at = await exactly(`#queued ${mark}`); for (let n = 0; n < 2; n++) { await next(); const now = await exactly(`#queued ${mark}`); assert.ok(Math.abs(now - at) < 1, `${viewport.width}: it was at ${at} and is at ${now}`); }
      // and at the end of the disc, with nothing left to fill the list
      await page.evaluate(() => { const q = document.querySelector('#queued'); q.scrollTop = document.querySelector('#queued > div').offsetTop - 10; }); await next(all.length - 6); assert.deepEqual(await coming(a), []); assert.equal(await top('header:has(#on-disc)'), 10);
    }
  }),
  it('a second press of a double click doesn’t land on the song after it', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await s.member('Ada') }), { page } = a;
    await page.click('#load'); await a.view('playing'); await a.playing(); await tab(a).click(); const all = await titles(a);
    await page.getByRole('list', { name: 'On this disc' }).getByRole('button').nth(2).dblclick(); await hears(a, all[3]); assert.equal(await a.title(), all[3]);
  }),
  it('a disc of hundreds shows some of its songs, and more when they are asked for', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await s.member('Ada') }), { page } = a;
    await page.evaluate(() => { const [kid] = __cd.collection.discs; kid.tracks = Array.from({ length: 400 }, (_, n) => ({ ...kid.tracks[0], title: `Song ${n + 1}`, yt: [n ? `song${String(n).padStart(7, '0')}` : kid.tracks[0].yt[0]] })); });
    await page.click('#load'); await a.view('playing'); await a.playing(); await tab(a).click();
    assert.equal((await coming(a)).length, 30);
    await page.getByRole('button', { name: 'Show 30 more of 399' }).press('Enter'); await until(async () => (await coming(a)).length === 60);
    await until(async () => (await focused(a)).endsWith('Song 32')); // the first of the new ones
    // a radio gets songs while it plays
    await page.evaluate(async () => { const { cd } = await import('/src/lib/player.ts'), { loaded } = cd.now; loaded.tracks.push({ ...loaded.tracks[0], title: 'New', yt: ['new00000000'] }); cd.set({ songs: loaded.tracks.length }); });
    await page.getByRole('button', { name: 'Show 30 more of 400' }).waitFor();
  }),
  it('a song in line is dragged to another place, and Escape or a song that begins puts it back', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a, { mouse } = page;
    await wait4(a, ['Unbroken', 1], ['Unbroken', 2], ['Elsewhere', 0], ['Elsewhere', 1]); await tab(a).click();
    const place = async (title) => { const b = await page.locator('.changing li', { hasText: title }).boundingBox(); return [b.x + 60, b.y + b.height / 2, b.height]; };
    const take = async (title, by) => { const [x, y, high] = await place(title); await mouse.move(x, y); await mouse.down(); await mouse.move(x, y + by * high * 0.5, { steps: 4 }); await mouse.move(x, y + by * high, { steps: 4 }); await page.locator('[data-held]').waitFor(); };
    await take('Part 2', 2); assert.deepEqual(await listed(a), ['Part 2', 'Part 3', 'Side 1', 'Side 2'], 'nothing is changed while it is held'); await mouse.up();
    assert.deepEqual(await listed(a), ['Part 3', 'Side 1', 'Part 2', 'Side 2']); assert.deepEqual(await list(a), await listed(a));
    assert.equal(await page.textContent('#queued .sr'), 'Part 2 is 3 of 4 in line');
    await take('Side 2', -5); await mouse.up(); assert.deepEqual(await listed(a), ['Side 2', 'Part 3', 'Side 1', 'Part 2'], 'no further than the first place');
    await take('Side 2', 1); await page.keyboard.press('Escape'); await page.locator('[data-held]').waitFor({ state: 'detached' }); await mouse.up();
    assert.deepEqual(await listed(a), ['Side 2', 'Part 3', 'Side 1', 'Part 2']); assert.equal(await page.evaluate(() => document.body.dataset.view), 'playing', 'and Escape did no more than that');
    // let go where the page wasn't told of it
    await take('Side 2', 1); await page.evaluate(() => dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 5, clientY: 5 }))); assert.equal(await page.locator('[data-held]').count(), 0); await mouse.up(); assert.deepEqual(await listed(a), ['Side 2', 'Part 3', 'Side 1', 'Part 2']);
    await take('Part 3', 2); await page.evaluate(() => __cd.press('next')); await hears(a, 'Side 2'); await page.locator('[data-held]').waitFor({ state: 'detached' }); await mouse.up();
    assert.deepEqual(await listed(a), ['Part 3', 'Side 1', 'Part 2']); assert.deepEqual(await page.locator('.changing li').evaluateAll((all) => all.map((r) => r.style.translate)), ['', '', '']);
  }),
  it('a finger takes a song by its grip, and scrolls the list anywhere else', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada, { viewport: { width: 390, height: 844 } }), { page } = a, client = await a.context.newCDPSession(page); await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await wait4(a, ...Array.from({ length: 8 }, (_, n) => (n % 2 ? ['Elsewhere', n % 4 >> 1] : ['Unbroken', n % 3]))); await tab(a).click();
    const was = await listed(a), first = page.locator('.changing li').first(), touch = (type, ...at) => client.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y]) => ({ x, y })) });
    const swipe = async (x, y, by) => { await touch('touchStart', [x, y]); for (let n = 1; n <= 8; n++) await touch('touchMove', [x, y + (by * n) / 8]); await page.waitForTimeout(60); await touch('touchEnd'); };
    const row = await first.boundingBox(), grip = await first.locator('.grip').boundingBox(), y = row.y + row.height / 2;
    assert.ok(grip.width >= 24 && grip.height >= 44, `${grip.width} × ${grip.height}`);
    await swipe(row.x + 120, y + 60, -60); assert.deepEqual(await listed(a), was); await until(() => page.evaluate(() => document.querySelector('#queued').scrollTop > 20));
    await until(() => page.evaluate(async () => { const q = document.querySelector('#queued'); q.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 150)); return q.scrollTop === 0; })); // it rolls on for a while
    await swipe(grip.x + 10, y, row.height); assert.deepEqual(await listed(a), [was[1], was[0], ...was.slice(2)]); assert.equal(await page.evaluate(() => document.querySelector('#queued').scrollTop), 0);
  }),
  it('what was taken out of the line comes back where it was, one or all of it', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a, all = ['Part 2', 'Part 3', 'Side 1'];
    await wait4(a, ['Unbroken', 1], ['Unbroken', 2], ['Elsewhere', 0]); await tab(a).click();
    await page.getByRole('button', { name: 'Take Part 3 out of the line' }).click(); await page.locator('#room-note[data-on]', { hasText: 'Part 3 is out of the line' }).waitFor(); assert.deepEqual(await listed(a), ['Part 2', 'Side 1']);
    await undo(a).click(); assert.deepEqual(await listed(a), all); await until(async () => await focused(a) === 'Take Part 3 out of the line');
    await page.getByRole('button', { name: 'Clear all' }).click(); assert.deepEqual(await listed(a), []); await until(() => page.evaluate(() => document.activeElement.id === 'on-disc'));
    await page.keyboard.press('Control+z'); assert.deepEqual(await listed(a), all, 'by the keyboard, without going to the message'); await page.keyboard.press('Control+z'); assert.deepEqual(await listed(a), all, 'once');
    await page.getByRole('button', { name: 'Clear all' }).click(); await until(() => page.evaluate(() => document.activeElement.id === 'on-disc')); await page.evaluate(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'я', code: 'KeyZ', ctrlKey: true, bubbles: true, cancelable: true })); }); assert.deepEqual(await listed(a), all, 'also where Z types another letter');
    // the line goes on meanwhile: what was put in stays, and what has played doesn't come back
    await page.getByRole('button', { name: 'Take Side 1 out of the line' }).click(); await page.click('#next'); await hears(a, 'Part 2'); await wait4(a, ['Elsewhere', 1]);
    await undo(a).click(); assert.deepEqual(await listed(a), ['Part 3', 'Side 1', 'Side 2']);
    // also from another tab
    await page.getByRole('button', { name: 'Clear all' }).click(); await page.locator('.panes').getByRole('button', { name: 'Lyrics' }).click(); await undo(a).click(); assert.deepEqual(await listed(a), ['Part 3', 'Side 1', 'Side 2']);
  }),
  it('what one person took out doesn’t come back into another’s line', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a;
    await wait4(a, ['Unbroken', 1]); const kept = await page.evaluate(async () => { const line = await import('/src/lib/line.ts'), whose = Object.keys(JSON.parse(localStorage.getItem('seedee.line')))[0], back = line.takeOut(); line.lineFor('somebody else'); back(); const now = [line.inLine().length, localStorage.getItem('seedee.line')]; line.lineFor(whose); return now; });
    assert.deepEqual(kept, [0, '{}']);
  }),
  it('what was heard before is folded away, plays once more, and the disc goes on where it was', async ({ s, on }) => {
    const ada = await shelf(s, 30), a = await start(on, ada), { page } = a, before = () => under(a, 'Heard before');
    await tab(a).click(); assert.equal(await page.locator('#queued details').count(), 0, 'nothing yet');
    await wait4(a, ['Elsewhere', 1]); await page.click('#next'); await hears(a, 'Side 2'); await page.click('#next'); await hears(a, 'Part 2');
    const fold = page.locator('#queued summary'); await fold.waitFor(); assert.equal(await page.getByRole('list', { name: 'Heard before' }).count(), 0); await fold.press('Enter');
    assert.deepEqual(await before(), ['Side 2', 'Part 1'], 'the last first, and not the one that plays');
    await page.getByRole('list', { name: 'Heard before' }).getByRole('button', { name: 'Part 1' }).click(); await hears(a, 'Part 1');
    assert.deepEqual([await before(), await coming(a), await listed(a)], [['Part 2', 'Side 2'], ['Part 3'], []], 'each is there once');
    await page.click('#next'); await hears(a, 'Part 3');
    // also once the disc is over
    await nearly(a, 0.3); await a.noted('End of disc'); await page.getByRole('list', { name: 'Heard before' }).getByRole('button', { name: 'Side 2' }).click(); await hears(a, 'Side 2'); await until(async () => !(await listed(a)).length, 5000);
    await page.click('#eject'); await a.view('browse'); await change(a, await somebody(s, 'Bea')); await page.evaluate(async () => { const { play } = await import('/src/lib/player.ts'); await play(__cd.collection.discs[0]); });
    await page.waitForFunction(() => __cd.deck.playing && document.querySelector('#queued')); assert.equal(await page.locator('#queued details').count(), 0, 'it is nobody else’s');
  }),
]);
