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
    await page.evaluate(() => { document.querySelector('#store').scrollTop = 2500; }); await page.waitForTimeout(200); const seen = page.locator('.grid li[aria-posinset="42"] .tile'); await seen.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); const place = await page.evaluate(() => document.querySelector('#store').scrollTop); assert.ok(place > 1500, `${place}`);
    await seen.focus(); await page.keyboard.press('Enter'); await page.locator('.album').waitFor(); await page.goBack(); await page.waitForFunction((place) => Math.abs(document.querySelector('#store').scrollTop - place) < 2, place); await seen.waitFor(); assert.ok(await page.evaluate(drawn));
    // and has the focus, also where all of it takes longer, and leaves it to whoever has moved on; a page one comes to anew begins at its top
    const on = () => page.evaluate(() => document.activeElement.closest('.grid li')?.ariaPosInSet ?? document.activeElement.id); await page.waitForFunction(() => document.activeElement.closest('.grid li')?.ariaPosInSet === '42'); await page.waitForTimeout(400); assert.equal(await on(), '42');
    const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await page.keyboard.press('Enter'); await page.locator('.album').waitFor(); await page.goBack(); await page.waitForFunction(() => document.activeElement.closest('.grid li')?.ariaPosInSet === '42'); await page.waitForTimeout(800); assert.equal(await on(), '42'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); assert.equal(await on(), '43');
    await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid')); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.locator('.grid .afar').first().waitFor({ state: 'attached' }); await page.waitForTimeout(400); assert.equal(await on(), 'page');
  }),
  it('the button for all discs leads on to the first one that wasn’t there yet, however many there are', async ({ s, on }) => {
    const bea = await s.member('Bea'), { status } = await s.call.as(bea)('/api/profile', { method: 'PATCH', body: { seen: true } }); assert.equal(status, 200); const { page } = await on({ as: await s.member('Ada'), viewport: { width: 390, height: 700 } });
    await page.route('**/api/people/bea', async (r) => { const got = await r.fetch({ url: `${s.url}/api/people/bea` }), all = await got.json(), one = { title: 'Post', artist: 'Björk', year: 1995, kind: 'Album', art: null, ...all.shelf[0] }; await r.fulfill({ json: { ...all, shelf: Array.from({ length: 200 }, (_, i) => ({ ...one, id: `long${i}`, title: `Record ${i}` })) } }); });
    await page.goto(new URL('/people/bea', page.url()).href); const more = page.getByRole('button', { name: 'Show all 200' }); await more.waitFor(); assert.equal(await page.locator('.grid .tile').count(), 60);
    await more.scrollIntoViewIfNeeded(); const place = await page.evaluate(() => document.querySelector('#store').scrollTop); await more.click(); await page.waitForFunction(() => document.activeElement.closest('.grid li')?.ariaPosInSet === '61'); assert.ok(await page.evaluate(drawn)); assert.equal(await page.evaluate(() => document.querySelector('#store').scrollTop), place, 'nothing moves');
  }),
  // In Chromium an image that still waits to be scrolled to keeps its whole page in memory. Not as this app is built for the tests, though, so this looks at what the images are left with.
  it('covers that haven’t come wait for nothing once their page is closed', async (t) => {
    const { page } = await many(t); await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    await page.route('**/art/kid-a.jpg?long*', () => {}); await page.evaluate(() => { for (const d of __cd.collection.discs) if (d.thumb ?? d.art) d.thumb = `/art/kid-a.jpg?long-other-${d.id}`; }); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.locator('.grid .cover > img').first().waitFor({ state: 'attached' });
    await page.evaluate(() => { window.covers = [...document.querySelectorAll('.grid .cover > img')].map((img) => ({ img, waits: false })); for (const c of covers) c.waits = !c.img.complete; });
    await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    const [waited, still] = await page.evaluate(() => [covers.filter((c) => c.waits).length, covers.filter((c) => c.img.hasAttribute('src') && !c.img.complete).length]);
    assert.ok(waited > 10, `${waited} waited`); assert.equal(still, 0);
  }),
  it('a disc that got more songs elsewhere shows its new name, year and cover while the page is open', async ({ s, on }) => {
    const ada = await somebody(s), { page } = await on({ as: ada.person });
    const fill = (more) => page.evaluate(async (more) => { const { getHome } = await import('/src/lib/api.ts'), home = await getHome(), { collection } = __cd; window.songs ??= collection.discs[0].tracks; home.own.added = [{ id: 'own:1', kind: 'Album', title: 'Half', artist: 'Ada', year: 2000, room: '#888888', link: '', art: null, at: 1, tracks: songs.slice(0, 2), ...(more && { title: 'Whole', year: 2001, art: '/art/kid-a.jpg?whole', tracks: songs.slice(0, 3) }) }]; collection.fill(home); }, more);
    await fill(false); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await tile(page, 'own%3A1').or(tile(page, 'own:1')).getByText('Half').waitFor();
    await fill(true); const now = tile(page, 'own%3A1').or(tile(page, 'own:1')); await now.getByText('Whole').waitFor(); await now.getByText('2001').waitFor(); assert.match(await now.locator('.cover img').getAttribute('src'), /whole/);
  }),
  it('only the tiles near the window are there, and wherever somebody goes there are tiles, and never the names that keep the places of the others', async (t) => {
    const { page } = await many(t), sheet = (job) => page.evaluate(job), frame = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))));
    const first = await page.evaluate(there); assert.ok(first.tiles.length < 70, `${first.tiles.length} tiles`); assert.equal(first.all, 200); assert.equal(first.tiles[0], 1); assert.equal(first.tiles.at(-1), 200); assert.equal(await page.locator('.grid li[aria-setsize="200"]').count(), first.tiles.length);
    const height = await sheet(() => document.querySelector('#store').scrollHeight);
    // from one end to the other in one go, and somewhere between: in the very frame in which it is there
    for (const to of [1e6, 0, 3000, 5200, 900]) { await page.evaluate((to) => { document.querySelector('#store').scrollTop = to; }, to); await frame(); assert.ok(await page.evaluate(drawn), `at ${to}`); assert.equal(await sheet(() => document.querySelector('#store').scrollHeight), height); assert.equal((await page.evaluate(there)).all, 200); }
    // another width has another number side by side
    const beside = () => page.evaluate(() => getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length), was = await beside();
    for (const [width, h] of [[640, 700], [380, 700], [1250, 500]]) { await page.setViewportSize({ width, height: h }); await frame(); await frame(); assert.ok(await page.evaluate(drawn), `${width} wide`); const now = await page.evaluate(there); assert.equal(now.all, 200); assert.equal(new Set(now.tiles).size, now.tiles.length); }
    assert.notEqual(await beside(), was);
    await page.setViewportSize({ width: 900, height: 600 }); await frame(); await frame(); assert.equal(await beside(), was); assert.equal(await sheet(() => document.querySelector('#store').scrollHeight), height, 'as long as it was, once the window is as wide again');
    // and larger letters make every row taller, those of names as well
    await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); await frame(); await frame(); const rows = await page.evaluate(() => { const g = document.querySelector('.grid'); return [g.querySelector('.afar').getBoundingClientRect().height, g.children[0].getBoundingClientRect().height]; }); assert.ok(Math.abs(rows[0] - rows[1]) < .1, `${rows}`); assert.ok(await page.evaluate(drawn));
  }),
  it('another width or other letters leave the same disc in the window, and whoever goes back to what it was is where they were', async (t) => {
    const { page } = await many(t), sheet = () => page.evaluate(() => document.querySelector('#store').scrollTop), settle = () => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))); });
    const seen = () => page.evaluate(() => [...document.querySelectorAll('.grid li[aria-posinset]')].filter((l) => { const r = l.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }).map((l) => +l.ariaPosInSet)); // where a row begins in the window
    for (const from of [3000, 5210]) {
      await page.setViewportSize({ width: 900, height: 600 }); await settle(); await page.evaluate((y) => { document.querySelector('#store').scrollTop = y; }, from); await settle(); const was = await sheet(), [disc] = await seen();
      for (const [width, height] of [[700, 600], [390, 700], [1250, 600], [900, 600]]) { await page.setViewportSize({ width, height }); await settle(); assert.ok((await seen()).includes(disc), `${disc} at ${width} from ${from}, not ${await seen()}`); assert.ok(await page.evaluate(drawn)); }
      assert.ok(Math.abs(await sheet() - was) <= 1, `${await sheet()}, not ${was}`);
      for (const size of ['24px', '32px', '']) { await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, size); await settle(); assert.ok((await seen()).includes(disc), `${disc} with ${size}, not ${await seen()}`); assert.ok(await page.evaluate(drawn)); }
      assert.ok(Math.abs(await sheet() - was) <= 1, `${await sheet()}, not ${was}`); const tall = await page.evaluate(() => ['.afar', 'li:first-child'].map((q) => document.querySelector(`.grid ${q}`).getBoundingClientRect().height)); assert.ok(Math.abs(tall[0] - tall[1]) < .1, `${tall}`);
      // and what is scrolled to in between counts
      await page.setViewportSize({ width: 390, height: 700 }); await settle(); await page.evaluate(() => { document.querySelector('#store').scrollTop += 1500; }); await settle(); const [now] = await seen(); assert.ok(now > disc); await page.setViewportSize({ width: 900, height: 600 }); await settle(); assert.ok((await seen()).includes(now), `${now}, not ${await seen()}`);
    }
  }),
  it('without the router’s name for a page of the history nothing is remembered, and nothing is given back', async (t) => {
    const { page } = await many(t, { first: () => { const { get } = Object.getOwnPropertyDescriptor(History.prototype, 'state'), named = new WeakMap(); Object.defineProperty(History.prototype, 'state', { get() { const is = get.call(this); if (!is?.__TSR_key) return is; if (!named.has(is)) { const { __TSR_key: key, ...rest } = is; named.set(is, { ...rest, key }); } return named.get(is); } }); } });
    await page.evaluate(() => { document.querySelector('#store').scrollTop = 2500; }); await page.locator('.grid li[aria-posinset="42"] .tile').click(); await page.locator('.album').waitFor();
    await page.locator('.tabs').getByRole('link', { name: 'Collection' }).click(); await page.locator('.grid .afar').first().waitFor({ state: 'attached' }); await page.waitForTimeout(500); assert.equal(await page.evaluate(() => document.activeElement.id), 'page');
  }),
  it('the keyboard goes through all discs one after the other, comes in at either end, and what has the focus stays there', async (t) => {
    const { page } = await many(t), { keyboard } = page, on = () => page.evaluate(() => +document.activeElement.closest('.grid li')?.ariaPosInSet || document.activeElement.className);
    await page.locator('.grid li[aria-posinset="1"] .tile').focus(); const went = [];
    for (let i = 0; i < 90; i++) { await keyboard.press('Tab'); if (i % 2) went.push(await on()); } // each has a button too
    assert.deepEqual(went, Array.from({ length: 45 }, (_, i) => i + 2)); assert.ok(await page.evaluate(drawn));
    await keyboard.press('Shift+Tab'); assert.equal(await on(), 45);
    // scrolled away it keeps the focus, and Tab goes on from there
    await page.evaluate(() => { document.querySelector('#store').scrollTop = 0; }); await page.waitForTimeout(100); assert.equal(await on(), 45); await keyboard.press('Tab'); assert.equal(await on(), 46); await page.waitForFunction(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); await page.waitForFunction(drawn);
    // also at the end of a row and at the start of one: the disc before and the one after it are in rows that are far away as well
    const n = await page.evaluate(() => getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length), far = () => page.evaluate(async () => { document.querySelector('#store').scrollTop = 6000; await new Promise((ok) => setTimeout(ok, 100)); });
    for (const [from, key, to] of [[2 * n, 'Tab', 2 * n + 1], [2 * n + 1, 'Shift+Tab', 2 * n], [1, 'Tab', 2], [n, 'Tab', n + 1]]) {
      await page.evaluate(() => { document.querySelector('#store').scrollTop = 0; }); const li = page.locator(`.grid li[aria-posinset="${from}"]`); await li.locator(key === 'Tab' ? '.dot' : '.tile').focus(); await far(); assert.equal(await on(), from); await keyboard.press(key); assert.equal(await on(), to, `${key} from ${from}`);
    }
    // and the other way it comes in by the last one
    await page.evaluate(() => { const b = document.createElement('button'); b.id = 'after'; document.querySelector('#page').append(b); b.focus({ preventScroll: true }); }); await keyboard.press('Shift+Tab'); assert.equal(await on(), 200); await keyboard.press('Shift+Tab'); await keyboard.press('Shift+Tab'); assert.equal(await on(), 199); await page.waitForFunction(drawn);
    const third = await page.locator('.faces a').nth(3).textContent(); await page.locator('.faces a').nth(2).focus(); await page.evaluate(async () => { document.querySelector('.faces').scrollLeft = 9000; await new Promise((ok) => setTimeout(ok, 100)); }); await keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.textContent), third); await keyboard.press('Shift+Tab'); await keyboard.press('Shift+Tab'); assert.equal(await page.evaluate(() => [...document.querySelectorAll('.faces li')].indexOf(document.activeElement.closest('li'))), 1);
    // the artists as well, of whom the last is far to the right
    const face = () => page.evaluate(() => document.activeElement.closest('.faces') && document.activeElement.textContent); await page.locator('.faces a').first().focus(); const one = await face(); await keyboard.press('Tab'); const two = await face(); assert.notEqual(one, two); await page.locator('.grid li[aria-posinset="1"] .tile').focus(); await keyboard.press('Shift+Tab'); assert.equal(await face(), await page.evaluate(() => document.querySelector('.faces').lastElementChild.textContent));
  }),
  it('a search on the page finds the names of discs and artists that are far away', async (t) => {
    const { page } = await many(t), title = await page.evaluate(() => __cd.collection.shown[150].title);
    assert.equal(await page.locator('.grid .tile', { hasText: title }).count(), 0); assert.equal(await page.evaluate((title) => { const found = window.find(title); getSelection().anchorNode.parentElement.scrollIntoView({ block: 'center' }); /* which a browser does of itself, but not without a window */ return found; }, title), true);
    await page.locator('.grid .tile', { hasText: title }).first().waitFor(); assert.ok(await page.evaluate(drawn));
    assert.equal(await page.locator('.faces li').count(), await page.evaluate(() => __cd.collection.artists.length));
  }),
  it('while things go on changing all is there as well, and on going back it is where it was, with its tiles', async (t) => {
    const { context, page } = await many(t), cdp = await context.newCDPSession(page), height = await page.evaluate(() => document.querySelector('#store').scrollHeight); await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // what the page is like each time something was painted
    const watch = (job) => page.evaluate(async ([job, there, drawn]) => {
      const seen = [], { collection } = __cd, stir = setInterval(() => { collection.version++; collection.dispatchEvent(new CustomEvent('heart')); }, 50); let on = true;
      const look = () => { const s = document.querySelector('#store'); if (document.querySelector('.grid')) seen.push([s.scrollHeight, s.scrollTop, new Function(`return (${there})()`)().all, new Function(`return (${drawn})()`)()]); if (on) requestAnimationFrame(() => setTimeout(look)); }; look();
      if (job === 'open') [...document.querySelectorAll('.top a')].find((a) => a.textContent === 'Collection').click(); else history.back();
      await new Promise((ok) => setTimeout(ok, 2500)); on = false; clearInterval(stir); return seen;
    }, [job, String(there), String(drawn)]);
    for (const is of await watch('open')) assert.deepEqual(is, [height, 0, 200, true]);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.evaluate(() => { document.querySelector('#store').scrollTop = 2500; }); await page.waitForTimeout(100); await page.locator('.grid li[aria-posinset="42"] .tile').evaluate((e) => e.click()); await page.locator('.album').waitFor();
    const back = await watch('back'); assert.deepEqual(back.at(-1), [height, 2500, 200, true]); assert.ok(back.filter((is) => is.join() !== back.at(-1).join()).length <= 1, JSON.stringify(back.slice(0, 5)));
    // nor is only the row of artists shorter than it was
    await page.click('#store-home'); await page.waitForFunction(() => !document.querySelector('.grid')); await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await page.locator('.faces a').first().waitFor(); await page.evaluate(() => { document.querySelector('.faces').scrollLeft = 15000; }); await page.waitForTimeout(100); const far = await page.evaluate(() => document.querySelector('.faces').scrollLeft); assert.ok(far > 9000, `${far} far`);
    await page.locator('.grid .tile').nth(3).evaluate((e) => e.click()); await page.locator('.album').waitFor(); await page.goBack(); await page.waitForFunction((far) => document.querySelector('.faces')?.scrollLeft === far, far); assert.equal(await page.evaluate(() => document.querySelector('#store').scrollTop), 0);
  }),
]);
