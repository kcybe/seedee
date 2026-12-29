// A collection with hundreds of discs: only what is near the window is there, the others are their names in their places, and only what changed is drawn again.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { fillUp, somebody } from './steps.js';

const tile = (page, id) => page.locator(`.grid .tile[href="/album/${id}"]`);
const many = async ({ s, on }, how) => { const ada = await somebody(s), a = await on({ as: ada.person, ...how }); await fillUp(a, 200); await a.page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await a.page.locator('.grid .afar').first().waitFor({ state: 'attached' }); return a; };
// What of the grid is there: the number of each tile, as a screen reader hears it, and how many discs all rows stand for.
const there = () => { const li = [...document.querySelector('.grid').children], own = __cd.collection.shown; return { tiles: li.flatMap((l) => +l.ariaPosInSet || []), all: li.reduce((n, l) => n + (l.matches('.afar') ? own.filter((d) => ` ${l.textContent}`.includes(` ${d.title}, `)).length : 1), 0) }; };
// Whether all that is seen of the grid is tiles, and no row of names.
const drawn = () => [...document.querySelectorAll('.grid .afar')].every((l) => { const r = l.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight; });

suite('many discs', (it) => [
  it('a heart, another name and another place are on the page at once, and the other tiles stay as they are', async (t) => {
    const { page } = await many(t), hearts = page.locator('.grid').getByRole('img', { name: 'Favourite' });
    // a tile that is drawn asks the disc for its small cover, and what is kept of the shelf leaves this one out
    await page.evaluate(() => { window.drawn = new Set(); for (const d of __cd.collection.discs) { const { thumb } = d; Object.defineProperty(d, 'thumb', { configurable: true, enumerable: false, get() { drawn.add(d.id); return thumb; } }); } });
    const redrawn = () => page.evaluate(async () => { await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 50))); const is = [...drawn]; drawn.clear(); return is; }), at = (id) => page.evaluate((id) => [...document.querySelectorAll('.grid .tile')].findIndex((e) => e.getAttribute('href') === `/album/${id}`), id);
    await redrawn(); await page.evaluate(() => __cd.collection.favourite(__cd.collection.discs.find((d) => d.id === 'long7'), true));
    await hearts.waitFor(); assert.equal(await tile(page, 'long7').getByRole('img', { name: 'Favourite' }).count(), 1); assert.deepEqual(await redrawn(), ['long7']);
    // a disc stays the same object when what it says is written over
    await page.evaluate(() => { const { collection } = __cd, d = collection.discs.find((d) => d.id === 'long9'); collection.put({ ...d, kind: 'Mix', title: 'Written over' }); });
    await tile(page, 'long9').getByText('Written over').waitFor(); assert.equal(await hearts.count(), 1);
    const was = await at('long0'); await page.evaluate(() => { __cd.collection.see({ order: 'title' }); }); await page.waitForFunction((was) => [...document.querySelectorAll('.grid .tile')][was].getAttribute('href') !== '/album/long0', was);
    const [is, should] = await page.evaluate(() => { const li = [...document.querySelectorAll('.grid li[aria-posinset]')]; return [li.map((l) => l.querySelector('strong').textContent), li.map((l) => __cd.collection.shown[l.ariaPosInSet - 1].title)]; }); assert.deepEqual(is, should); assert.equal((await page.evaluate(there)).all, 200);
  }),
  it('a disc is known by its name, and of two with the same one it is the first, until that goes', async ({ on }) => {
    const { page } = await on();
    assert.deepEqual(await page.evaluate(async () => {
      const { Collection } = await import('/src/lib/collection.ts'), own = new Collection(), disc = (id, title, more) => ({ id, title, artist: 'Björk', tracks: [], year: 1995, kind: 'Album', ...more }), found = (d) => own.find(d)?.id ?? null, said = [], other = (title) => ({ id: 'elsewhere', title, artist: 'bjork' });
      const first = own.put(disc('a', 'Post')); own.put(disc('b', 'POST!', { year: 1996 })); own.put(disc('burn:c', 'Burned', { kind: 'Mix' }));
      said.push(found({ id: 'b' }), found(other('post')), found(other('Burned')), found({ ...other('Post'), kind: 'Mix' }), found(other('Debut')), found({ id: 'nobody', title: 'Debut' })); // one without an artist is asked for like any other
      own.discs.splice(own.discs.indexOf(first), 1); said.push(found(other('post')), found({ id: 'a', title: 'x', artist: 'y' }));
      own.put(disc('burn:c', 'Another name', { kind: 'Mix' })); said.push(own.find({ id: 'burn:c', kind: 'Mix' }).title);
      return said;
    }), ['b', 'a', null, null, null, null, 'b', null, 'Another name']);
  }),
  it('the disc behind a case shows when it is pointed at, and the last cover comes once it is scrolled to', async (t) => {
    const { page } = await many(t), first = page.locator('.grid .tile').first(), disc = () => first.locator('.cd').evaluate((e) => [getComputedStyle(e).visibility, getComputedStyle(e).translate]);
    assert.deepEqual(await disc(), ['hidden', 'none']); await first.hover(); assert.deepEqual(await disc(), ['visible', '26%']);
    const height = await page.evaluate(() => document.querySelector('#store').scrollHeight); await page.evaluate(() => { const s = document.querySelector('#store'); s.scrollTop = s.scrollHeight; });
    await page.waitForFunction(() => [...document.querySelectorAll('.grid .cover > img')].at(-1).className === 'here'); assert.equal(await page.evaluate(() => document.querySelector('#store').scrollHeight), height, 'nothing moves for it');
    // and back again from the page of a disc it is where it was
    await page.evaluate(() => { document.querySelector('#store').scrollTop = 2500; }); await page.waitForTimeout(200); const seen = page.locator('.grid .tile').nth(60); await seen.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const place = await page.evaluate(() => document.querySelector('#store').scrollTop);
    await seen.focus(); await page.keyboard.press('Enter'); await page.locator('.album').waitFor(); await page.goBack(); await page.waitForFunction((place) => Math.abs(document.querySelector('#store').scrollTop - place) < 2, place);
  }),
  // In Chromium an image that still waits to be scrolled to keeps its whole page in memory. Not as this app is built for the tests, though, so this looks at what the images are left with.
  it('covers that were never seen wait for nothing once their page is closed', async (t) => {
    const { page } = await many(t, { viewport: { width: 380, height: 600 } });
    await page.evaluate(() => { window.covers = [...document.querySelectorAll('.grid .cover > img')].map((img) => ({ img, waits: false })); for (const c of covers) c.waits = !c.img.complete; });
    await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    const [waited, still] = await page.evaluate(() => [covers.filter((c) => c.waits).length, covers.filter((c) => c.img.hasAttribute('src') && !c.img.complete).length]);
    assert.ok(waited > 100, `${waited} waited`); assert.equal(still, 0);
  }),
  it('a disc that got more songs elsewhere shows its new name, year and cover while the page is open', async ({ s, on }) => {
    const ada = await somebody(s), { page } = await on({ as: ada.person });
    const fill = (more) => page.evaluate(async (more) => { const { getHome } = await import('/src/lib/api.ts'), home = await getHome(), { collection } = __cd; window.songs ??= collection.discs[0].tracks; home.own.added = [{ id: 'own:1', kind: 'Album', title: 'Half', artist: 'Ada', year: 2000, room: '#888888', link: '', art: null, at: 1, tracks: songs.slice(0, 2), ...(more && { title: 'Whole', year: 2001, art: '/art/kid-a.jpg?whole', tracks: songs.slice(0, 3) }) }]; collection.fill(home); }, more);
    await fill(false); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await tile(page, 'own%3A1').or(tile(page, 'own:1')).getByText('Half').waitFor();
    await fill(true); const now = tile(page, 'own%3A1').or(tile(page, 'own:1')); await now.getByText('Whole').waitFor(); await now.getByText('2001').waitFor(); assert.match(await now.locator('.cover img').getAttribute('src'), /whole/);
  }),
  it('the rest of the tiles comes too when things go on changing meanwhile', async (t) => {
    const { context, page } = await many(t), cdp = await context.newCDPSession(page); await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const seen = await page.evaluate(async () => {
      const n = () => document.querySelectorAll('.grid .tile').length, { collection } = __cd, stir = setInterval(() => { collection.version++; collection.dispatchEvent(new CustomEvent('heart')); }, 50), seen = new Set();
      [...document.querySelectorAll('.top a')].find((a) => a.textContent === 'Collection').click();
      for (const end = performance.now() + 20_000; n() < 200 && performance.now() < end;) { await new Promise((ok) => setTimeout(ok, 20)); if (n()) seen.add(n()); }
      clearInterval(stir); return [...seen];
    });
    assert.equal(seen.length, 2, `${seen}`); assert.equal(seen[1], 200);
  }),
  it('what fits in the window comes first and the rest moves nothing, and on going back all of it is there at once', async (t) => {
    const { page } = await many(t); await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    // how many tiles there are, and how long the page is, each time it is another and has been laid out
    const watch = (job) => page.evaluate(async (job) => {
      const seen = []; let done = false; const look = new MutationObserver(() => { const n = document.querySelectorAll('.grid .tile').length; if (n && seen.at(-1)?.n !== n) { const o = { n }; seen.push(o); requestAnimationFrame(() => setTimeout(() => { o.height = document.querySelector('#store').scrollHeight; done ||= n === 200; })); } }); look.observe(document.body, { childList: true, subtree: true });
      if (job === 'open') [...document.querySelectorAll('.top a')].find((a) => a.textContent === 'Collection').click(); else history.back();
      while (!done) await new Promise((ok) => setTimeout(ok, 10)); look.disconnect(); return seen;
    }, job);
    const [first, all, ...more] = await watch('open'); assert.ok(first.n > 12 && first.n < 100, `${first.n} first`); assert.equal(all.n, 200); assert.equal(more.length, 0); assert.ok(Math.abs(first.height - all.height) < 2, `${first.height}, ${all.height}`);
    await page.evaluate(() => { document.querySelector('#store').scrollTop = 2500; }); await page.waitForTimeout(100); await page.evaluate(() => document.querySelectorAll('.grid .tile')[60].click()); await page.locator('.album').waitFor();
    assert.deepEqual((await watch('back')).map((o) => o.n), [200]); await page.waitForFunction(() => document.querySelector('#store').scrollTop === 2500);
    // nor is only the row of artists shorter than it was
    await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid')); await watch('open'); await page.evaluate(() => { document.querySelector('.faces').scrollLeft = 15000; }); await page.waitForTimeout(100); const far = await page.evaluate(() => document.querySelector('.faces').scrollLeft); assert.ok(far > 9000, `${far} far`);
    await page.evaluate(() => document.querySelectorAll('.grid .tile')[3].click()); await page.locator('.album').waitFor(); await watch('back'); await page.waitForFunction((far) => document.querySelector('.faces').scrollLeft === far, far); assert.equal(await page.evaluate(() => document.querySelector('#store').scrollTop), 0);
  }),
]);
