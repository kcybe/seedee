// A collection with hundreds of discs: only what changed is drawn again, and that is.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { fillUp, somebody } from './steps.js';

const tile = (page, id) => page.locator(`.grid .tile[href="/album/${id}"]`);
const many = async ({ s, on }, how) => { const ada = await somebody(s), a = await on({ as: ada.person, ...how }); await fillUp(a, 200); await a.page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await a.page.waitForFunction(() => document.querySelectorAll('.grid .tile').length === 200); return a; };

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
    assert.deepEqual(await page.locator('.grid .tile strong').evaluateAll((all) => all.map((e) => e.textContent)), await page.evaluate(() => __cd.collection.shown.map((d) => d.title))); assert.equal(await at('long7'), await page.evaluate(() => __cd.collection.shown.findIndex((d) => d.id === 'long7')));
  }),
  it('a disc is known by its name, and of two with the same one it is the first, until that goes', async ({ on }) => {
    const { page } = await on();
    assert.deepEqual(await page.evaluate(async () => {
      const { Collection } = await import('/src/lib/collection.ts'), own = new Collection(), disc = (id, title, more) => ({ id, title, artist: 'Björk', tracks: [], year: 1995, kind: 'Album', ...more }), found = (d) => own.find(d)?.id ?? null, said = [], other = (title) => ({ id: 'elsewhere', title, artist: 'bjork' });
      const first = own.put(disc('a', 'Post')); own.put(disc('b', 'POST!', { year: 1996 })); own.put(disc('burn:c', 'Burned', { kind: 'Mix' }));
      said.push(found({ id: 'b' }), found(other('post')), found(other('Burned')), found({ ...other('Post'), kind: 'Mix' }), found(other('Debut')));
      own.discs.splice(own.discs.indexOf(first), 1); said.push(found(other('post')), found({ id: 'a', title: 'x', artist: 'y' }));
      own.put(disc('burn:c', 'Another name', { kind: 'Mix' })); said.push(own.find({ id: 'burn:c', kind: 'Mix' }).title);
      return said;
    }), ['b', 'a', null, null, null, 'b', null, 'Another name']);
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
  it('nothing stays behind of a page that was closed, though most of its covers were never seen', async (t) => {
    const { context, page } = await many(t, { viewport: { width: 380, height: 600 } }), cdp = await context.newCDPSession(page), close = () => page.click('#store-close').then(() => page.waitForFunction(() => !document.querySelector('.grid')));
    const nodes = async () => { await page.waitForTimeout(300); await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Memory.getDOMCounters')).nodes; };
    await close(); const once = await nodes(); // 200 tiles are more than 3000 nodes
    for (let n = 0; n < 3; n++) { await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.waitForFunction(() => document.querySelectorAll('.grid .tile').length === 200); await close(); }
    const now = await nodes(); assert.ok(now < once + 2000, `${once} and then ${now}`);
  }),
]);
