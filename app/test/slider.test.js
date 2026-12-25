// The slider on a long shelf, the letter that is shown meanwhile, and typing one.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { fillUp } from './steps.js';

const S = (a, f) => a.page.evaluate(f), still = (a) => a.page.waitForFunction(() => __cd.S.cursor === __cd.S.focus && __cd.S.held === null && !__cd.S.stand), slider = (a) => a.page.getByRole('slider', { name: 'Disc on the shelf' });
const front = async (a) => { await still(a); return S(a, () => __cd.S.focus); }, spoken = (a) => slider(a).getAttribute('aria-valuetext'), sign = (a) => S(a, () => { const s = document.querySelector('.sign'); return s.dataset.on === undefined ? null : s.textContent; });
/** Writes down every letter that is shown from here on. It goes after 0.9 s, which on a busy computer is over before somebody has asked for it. */
const signs = (a) => S(a, () => { const s = document.querySelector('.sign'); window.shown = []; new MutationObserver(() => { if (s.dataset.on !== undefined && shown.at(-1) !== s.textContent) shown.push(s.textContent); }).observe(s, { attributes: true, childList: true, characterData: true, subtree: true }); }), shown = (a) => S(a, () => window.shown);
/** Where on the page the knob is with that disc in front. */
const knob = (a, i) => a.page.evaluate((i) => { const { left, top, width, height } = document.querySelector('.slide').getBoundingClientRect(); return [left + 11 + ((width - 22) * i) / (__cd.cases.length - 1), top + height / 2]; }, i);
const long = async (on, n, how) => { const a = await on(how); await fillUp(a, n); return a; };

suite('the slider', (it) => [
  it('the letter a disc stands under is the one it is sorted under, and what is typed finds a disc', async ({ on }) => {
    const { page } = await on(), ask = (name, all) => page.evaluate(async ([name, all]) => { const m = await import('/src/lib/letters.ts'); return all.map((args) => m[name](...args)); }, [name, all]);
    const LETTERS = [['Radiohead', 'R'], ['björk', 'B'], ['Ólafur Arnalds', 'O'], ['Øresund', 'O'], ['Æther', 'A'], ['Élodie', 'E'], ['(What’s the Story)', 'W'], ['…And Justice', 'A'], ['808 State', '#'], ['$uicideboy$', '#'], ['!!!', '#'], ['', '#'], ['Кино', 'К'], ['йога', 'Й'], ['宇多田ヒカル', '宇'], ['אביב', 'א'], ['방탄', '방']];
    assert.deepEqual(await ask('letterOf', LETTERS.map(([n]) => [n])), LETTERS.map(([, l]) => l));
    const a = (artist, title, year) => ({ artist, title, year }), beatles = a('The Beatles', 'The White Album', 1968);
    assert.deepEqual(await ask('signOf', ['artist', 'title', 'year', 'added', 'played', 'whatever'].map((o) => [beatles, o])), ['B', 'T', '1968', '', '', '']); // titles are sorted with their “The”
    assert.deepEqual(await ask('signOf', [[a('X', 'Y'), 'year'], [null, 'artist'], [{ ...beatles, lead: { name: 'Åsa' } }, 'artist']]), ['', '', 'A']);
    const shelf = ['808 State', 'Abba', 'The Beatles', 'Beck', 'Björk', 'Radiohead', 'Sigur Rós', 'Кино'].map((artist, i) => a(artist, 'Zebra', 1990 + i)), typed = (order, ...all) => ask('findTyped', all.map((t) => [shelf, order, t]));
    assert.deepEqual(await typed('artist', '8', 'a', 'B', 'be', 'bec', 'bj', 'the b', 'the beatles', 'sigurr', 'sigur ro', 'к'), [0, 1, 2, 2, 3, 4, 2, 2, 6, 6, 7]);
    assert.deepEqual(await typed('artist', 'c', 'z', 'bex', ' ', 'the '), [5, 7, -1, -1, -1], 'one letter leads to what comes after it; more have to be there');
    assert.deepEqual([...await typed('title', 'z', 'a'), ...await typed('year', '1993', 'r'), ...await typed('added', 'b', 'q')], [0, 0, 3, 5, 2, -1]);
    assert.deepEqual(await ask('findTyped', [[[], 'artist', 'a']]), [-1]);
  }),
  it('it is there from twenty discs on, and only on the shelf', async ({ on }) => {
    const a = await long(on, 19), { page } = a; assert.equal(await slider(a).count(), 0);
    await fillUp(a, 20); assert.equal(await spoken(a), `Disc 1 of 20, ${await S(a, () => `${__cd.catalog[0].title} by ${__cd.catalog[0].artist}`)}`); assert.ok(await slider(a).isEnabled());
    assert.deepEqual(await S(a, () => { const s = document.querySelector('#slider'); return [s.type, s.min, s.max, s.step, s.value]; }), ['range', '1', '20', '1', '1']);
    await page.click('#load'); await a.view('playing'); await page.waitForFunction(() => getComputedStyle(document.querySelector('#browse')).visibility === 'hidden');
    assert.equal(await S(a, () => __cd.pull(3)), false); await page.keyboard.press('b'); assert.equal(await S(a, () => __cd.S.focus), 0, 'and typing is for the shelf alone');
    await page.keyboard.press('Escape'); await a.view('browse'); await page.evaluate(() => __cd.collection.remove(__cd.catalog[5])); await page.waitForFunction(() => !document.querySelector('.slide'));
  }),
  it('the keys go along the shelf and it says where it is', async ({ on }) => {
    const a = await long(on, 120), { page } = a; await slider(a).focus();
    for (const [key, to] of [['ArrowRight', 1], ['ArrowUp', 2], ['ArrowLeft', 1], ['ArrowDown', 0], ['End', 119], ['Home', 0], ['ArrowLeft', 0]]) { await page.keyboard.press(key); assert.equal(await front(a), to, key); }
    await page.keyboard.press('PageUp'); const far = await front(a); assert.ok(far >= 10 && far <= 13, `${far}`); await page.keyboard.press('PageDown'); assert.equal(await front(a), 0);
    await page.keyboard.press('End'); await front(a); assert.match(await spoken(a), /^Disc 120 of 120, .+ by Zband \d+$/); assert.equal(await page.textContent('#browse [aria-live]'), '', 'it is not said twice');
    await page.keyboard.press('k'); assert.match(await page.waitForFunction(() => __cd.S.cursor === __cd.S.focus && document.querySelector('#slider').getAttribute('aria-valuetext')).then((h) => h.jsonValue()), / by (The )?Kband/);
    await page.focus('#browse'); await page.keyboard.press('ArrowRight'); await front(a); assert.match(await page.textContent('#browse [aria-live]'), /, (The )?Kband/);
  }),
  it('a mouse takes the shelf along, and it stops at a disc', byHand({})), it('and a finger does', byHand({ viewport: { width: 390, height: 844 } })),
  it('a long shelf is there at once, with a tick for every disc that is seen to pass and covers only for where it stops', async ({ on }) => {
    const a = await long(on, 500, { calm: false }), { page } = a, asked = []; await still(a); await page.waitForFunction(() => __cd.S.part === 0); page.on('request', (r) => { const [, n] = r.url().match(/\?long(\d+)$/) ?? []; if (n) asked.push(+n); });
    const [x, y] = await knob(a, 0), [end] = await knob(a, 499);
    await page.evaluate(() => { window.ticks = []; const { deck } = __cd, { browse } = deck; deck.browse = (h) => { ticks.push(performance.now()); browse.call(deck, h); }; });
    await page.mouse.move(x, y); await page.mouse.down(); 
    // in half a second by the page's own clock: a hand that halts, because the computer is busy, gets covers wherever it does
    await page.evaluate(([x, end]) => new Promise((ok) => { const begin = performance.now(), box = document.querySelector('.slide'); requestAnimationFrame(function step() { const t = Math.min(1, (performance.now() - begin) / 500); box.dispatchEvent(new PointerEvent('pointermove', { clientX: x + (end - x) * t, bubbles: true })); if (t < 1) requestAnimationFrame(step); else ok(); }); }), [x, end]);
    const took = await page.evaluate(() => new Promise((ok) => { let all = 0, last = performance.now(); requestAnimationFrame(function step() { const now = performance.now(); all += Math.min(50, now - last); last = now; if (__cd.S.cursor === 499 && !__cd.S.stand) ok(all); else requestAnimationFrame(step); }); })); // it goes on by 50 ms a picture at most
    assert.ok(took < 1500, `${took} ms`); assert.equal(await sign(a), 'Z'); await page.mouse.up(); assert.equal(await front(a), 499);
    const ticks = await S(a, () => ticks); const each = (ticks.at(-1) - ticks[0]) / (ticks.length - 1); assert.ok(ticks.length >= 8 && each > 35, `${ticks.length} ticks, one in ${each} ms`); // which is an even run, however long the hand takes
    await page.waitForTimeout(400); const there = asked.filter((n) => n < 470); assert.ok(asked.some((n) => n > 485)); assert.ok(there.length <= 100, `${there.length} covers of discs that flew by`);
    assert.ok(await S(a, () => __cd.cases.filter((c) => c.group).length) <= 40, 'what flew by is let go');
    // at once after the app was opened as well, when the shelf is still coming in
    assert.ok(await page.evaluate(() => new Promise((ok) => { const { S, gsap, leaf } = __cd; S.part = 1; gsap.to(S, { part: 0, duration: 2.2, ease: 'power3.out' }); let all = 0, last = performance.now(); requestAnimationFrame(function step() { const now = performance.now(); if (all === 0) leaf(0); all += Math.min(50, now - last); last = now; if (S.cursor === 0 && !S.stand) ok(all); else requestAnimationFrame(step); }); })) < 2200);
    // somebody who plays a disc from far away sees the shelf go there first, and sees where it goes
    await page.evaluate(() => { __cd.S.focus = 499; __cd.load(3); }); await a.view('playing'); assert.equal(await S(a, () => __cd.S.loaded), 3);
  }),
  it('discs come and go while it is held, and it tells what is there', async ({ on }) => {
    const a = await long(on, 40), { page } = a, [x, y] = await knob(a, 0), [half] = await knob(a, 19.5); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(half + 1, y, { steps: 4 });
    const now = () => page.evaluate(() => { const s = document.querySelector('#slider'); return [__cd.S.held === null, +s.max, s.getAttribute('aria-valuetext') === `Disc ${s.value} of ${s.max}, ${__cd.catalog[s.value - 1].title} by ${__cd.catalog[s.value - 1].artist}`, +s.value]; });
    const at = async (n, place) => { await page.waitForFunction((n) => +document.querySelector('#slider')?.max === n && __cd.S.held !== null, n); assert.deepEqual(await now(), [false, n, true, place]); };
    await at(40, 21); await page.evaluate(async () => { for (const d of __cd.catalog.slice(0, 10)) await __cd.collection.remove(d); }); await at(30, 16);
    await page.evaluate(() => __cd.collection.orderBy('title')); await at(30, 16); await page.evaluate(() => __cd.collection.orderBy('added')); await at(30, 16); await page.mouse.move(half + 30, y); assert.equal(await sign(a), null, 'an order without letters shows none');
    await page.evaluate(() => __cd.collection.orderBy('year')); await page.mouse.move(half, y); assert.match(await sign(a), /^19\d\d$/);
    await page.evaluate(() => { const { collection } = __cd; collection.orderBy('played'); }); await page.mouse.move(half + 30, y); assert.equal(await sign(a), null);
    await page.evaluate(async () => { for (const d of __cd.catalog.slice(0, 11)) await __cd.collection.remove(d); }); await page.waitForFunction(() => !document.querySelector('.slide') && __cd.S.held === null); await page.mouse.up(); await still(a);
    // a disc that is put on while it is held takes the shelf out of the hand
    await fillUp(a, 40); const [from] = await knob(a, 0), [to] = await knob(a, 30); await page.mouse.move(from, y); await page.mouse.down(); await page.mouse.move(to, y); await page.keyboard.press('Enter'); await a.view('playing'); await page.mouse.move(from, y); await page.mouse.up(); assert.deepEqual(await S(a, () => [__cd.S.held, document.querySelector('.slide').dataset.held ?? null]), [null, null]);
  }),
  it('letters that are typed go to a disc, and leave the other keys alone', async ({ on }) => {
    // in one go: on a busy computer the letters of `keyboard.type` can come so far apart that each begins a new name
    const type = (text) => page.evaluate((text) => [...text].map((key) => new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })).forEach((e) => document.body.dispatchEvent(e)), text);
    const a = await long(on, 104), { page } = a, artist = async () => { const i = await front(a); return page.evaluate((i) => __cd.catalog[i].artist, i); };
    await signs(a); await page.keyboard.press('m'); assert.match(await artist(), /Mband/); assert.deepEqual(await shown(a), ['M']); const m = await front(a); assert.doesNotMatch(await page.evaluate((i) => __cd.catalog[i - 1].artist, m), /Mband/, 'the first of them');
    await page.waitForFunction(() => document.querySelector('.sign').dataset.on === undefined);
    await type('mband 05x'); assert.match(await artist(), /Mband 05\d/, 'what isn’t there leads nowhere');
    await page.waitForTimeout(1000); await page.keyboard.press('Shift+C'); assert.match(await artist(), /Cband/); await page.waitForTimeout(1000);
    for (const key of ['Control+m', 'Alt+m', 'Meta+m', 'Tab', '.', 'Shift']) await page.keyboard.press(key); assert.match(await artist(), /Cband/, 'a key with another one is something else');
    await page.keyboard.press('/'); await page.waitForFunction(() => document.activeElement.id === 'find'); await page.keyboard.type('zband'); assert.match(await artist(), /Cband/, 'the search has its own letters'); assert.equal(await page.inputValue('#find'), 'zband'); await page.keyboard.press('Escape'); if (await S(a, () => document.querySelector('#store').open)) await page.click('#store-close'); await a.closed();
    await page.keyboard.press('Control+k'); await page.waitForFunction(() => document.querySelector('#store').open); await page.click('#store-close'); await a.closed();
    // a space within a name is part of it, and any other one is for the music
    await page.click('#load'); await a.view('playing'); await a.playing(); await page.keyboard.press('Escape'); await a.view('browse');
    await type('the d'); assert.match(await artist(), /Dband/); assert.equal(await S(a, () => __cd.deck.on), true); await page.waitForTimeout(1000); await page.keyboard.press(' '); await page.waitForFunction(() => !__cd.deck.playing);
    await page.evaluate(() => { const f = document.createElement('input'); document.querySelector('#browse').append(f); f.focus(); }); await page.keyboard.type('z'); assert.match(await artist(), /Dband/, 'nor a field that may come here');
  }),
  it('it counts what is shown, and moves once when others are', async ({ s, on }) => {
    s.yt.lasting(600); const a = await long(on, 60, { as: await s.member('Ada'), calm: false }), { page } = a, says = () => page.evaluate(() => { const e = document.querySelector('#slider'); return e && [+e.value, +e.max]; });
    const see = (view) => page.evaluate((view) => __cd.collection.see(view), view), stands = () => page.waitForFunction(() => !__cd.sweeping()), told = async (value, max) => { await stands(); await page.waitForFunction(([v, m]) => { const e = document.querySelector('#slider'); return +e?.value === v && +e.max === m; }, [value, max]); };
    await page.evaluate(async () => { const { collection } = __cd; for (const d of collection.discs.slice(0, 50).filter((_, i) => i % 2)) await collection.favourite(d, true); }); assert.deepEqual(await says(), [1, 60]);
    // every value it has from here on. The shelf that is still seen is told until the other one is there
    await page.evaluate(() => { window.values = []; new MutationObserver(() => { const e = document.querySelector('#slider'); if (e) { const v = `${e.getAttribute('aria-valuetext').split(',')[0]}`; if (values.at(-1) !== v) values.push(v); } }).observe(document.querySelector('#browse'), { subtree: true, attributes: true, childList: true }); __cd.focus(31); }); await still(a);
    await see({ show: 'favourites' }); assert.match(await spoken(a), /^Disc 32 of 60, /); await told(16, 25); assert.match(await spoken(a), /^Disc 16 of 25, /); await see({ show: 'all' }); await told(32, 60);
    assert.deepEqual(await page.evaluate(() => values), ['Disc 32 of 60', 'Disc 16 of 25', 'Disc 32 of 60']);
    // in the hand: it is where the hand is, among those that come, also if it has let go by then
    const [x, y] = await knob(a, 31), [end] = await knob(a, 59), [begin] = await knob(a, 0); await page.mouse.move(x, y); await page.mouse.down(); await see({ show: 'favourites' }); await page.mouse.move(end, y, { steps: 3 }); await told(25, 25); assert.equal(await page.evaluate(() => __cd.S.held), 24); await page.waitForFunction(() => __cd.S.cursor === 24);
    await see({ show: 'all' }); await page.mouse.move(begin, y, { steps: 3 }); await page.mouse.up(); await told(1, 60); assert.equal(await front(a), 0);
    // a letter meanwhile waits for them, and is among them
    await see({ show: 'favourites', order: 'title' }); await page.keyboard.press('k'); await page.waitForFunction(() => __cd.catalog[__cd.S.focus].title.startsWith('K')); await front(a); assert.match(await spoken(a), /^Disc \d+ of 25, K record /);
    // a heart that is taken away leaves the disc there while somebody looks, and it counts what stands there
    await page.locator('#b-disc .heart').click(); await page.waitForFunction(() => __cd.collection.favourites.length === 24); assert.equal((await says())[1], 25); await see({ order: 'artist' }); await stands(); await page.waitForFunction(() => +document.querySelector('#slider').max === 24);
    // with a visitor, and with a disc that plays and isn't shown
    await page.evaluate(async () => { const { play } = await import('/src/lib/player.ts'), { collection, S, catalog } = __cd; await play(collection.lend({ ...collection.discs[0], id: 'MPREb_damnce', title: 'DAMN.', artist: 'Kendrick Lamar' }, catalog[S.focus], null), 0); });
    await a.view('playing'); await page.waitForFunction(() => !__cd.S.busy); await page.keyboard.press('Escape'); await a.view('browse'); await page.waitForFunction(() => __cd.S.part === 0 && +document.querySelector('#slider').max === 25); assert.match(await spoken(a), / of 25, DAMN\. by Kendrick Lamar$/);
    const [last] = await knob(a, 24), [now] = await knob(a, await front(a)); await page.mouse.move(now, y); await page.mouse.down(); await page.mouse.move(last, y, { steps: 4 }); await page.waitForFunction(() => __cd.S.cursor === 24); await page.mouse.up(); assert.equal(await front(a), 24); await page.locator('#mini').click(); await a.view('playing'); assert.equal(await page.evaluate(() => __cd.catalog[__cd.S.loaded].title), 'DAMN.');
    await page.evaluate(() => __cd.eject()); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy); await told(await front(a) + 1, 24);
    // fewer than twenty are at hand as they are, however many there are in all
    await page.evaluate(async () => { const { collection } = __cd; for (const d of collection.favourites.slice(0, 6)) await collection.favourite(d, false); }); assert.equal((await says())[1], 24); await see({ order: 'year' }); await stands(); assert.equal(await slider(a).count(), 0); await see({ show: 'all' }); await stands(); assert.equal((await says())[1], 60);
  }),
  it('letters leave the menu of the shelf alone', async ({ s, on }) => {
    const a = await long(on, 40, { as: await s.member('Ada') }), { page } = a, menu = page.locator('[role=menu]'), button = page.locator('.top .chooser > button'), at = () => S(a, () => __cd.S.focus);
    await signs(a); await button.click(); await menu.waitFor(); await page.keyboard.press('m'); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('m'); assert.deepEqual([await at(), await shown(a), await menu.count()], [0, [], 1]);
    await page.mouse.click(640, 60); await menu.waitFor({ state: 'detached' }); await page.keyboard.press('m'); assert.ok(await front(a) > 10); assert.deepEqual(await shown(a), ['M']);
    // the letter is above the disc in front, below the bar, and touches nothing
    for (const [width, height] of [[1280, 800], [1920, 1080], [1024, 640], [390, 844], [390, 664], [375, 667], [320, 568], [844, 390]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(150); await page.keyboard.press('m');
      const { box, top, others } = await page.evaluate(() => { const { cases, S, stage } = __cd, s = document.querySelector('.sign'), was = s.style.scale; s.style.scale = '1'; const box = s.getBoundingClientRect().toJSON(); s.style.scale = was; const p = cases[S.focus].group.position.clone(); p.y += 0.64; p.z += 0.06; stage.camera.updateMatrixWorld(); return { box, top: (1 - stage.toScreen(p)[1]) * innerHeight, others: [...document.querySelectorAll('.mark, .chooser > button, .top-right')].map((e) => e.getBoundingClientRect().toJSON()) }; });
      assert.ok(box.bottom < top - 2 && box.top >= 4, `${width}x${height}: ${JSON.stringify(box)} over ${top}`); for (const o of others) assert.ok(box.left >= o.right + 4 || box.right <= o.left - 4 || box.top >= o.bottom + 4, `${width}x${height}: ${JSON.stringify([box, o])}`);
    }
  }),
]);

// The same by hand, with a mouse and with a finger.
function byHand(how) {
  return async ({ on }) => {
    const a = await long(on, 40, how), { page } = a, touch = !!how.viewport, cdp = touch && await page.context().newCDPSession(page);
    const point = async (type, x, y) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] }) : type === 'move' ? page.mouse.move(x, y) : (type === 'down' && await page.mouse.move(x, y), page.mouse[type]()));
    const [x, y] = await knob(a, 0), [third] = await knob(a, 20), step = third - (await knob(a, 19))[0], held = () => S(a, () => __cd.S.held), place = () => page.waitForFunction(() => __cd.S.held !== null && Math.abs(__cd.S.cursor - __cd.S.held) < 0.05);
    const { height, width } = await page.locator('.slide').boundingBox(); assert.ok(height >= 44 && width > 200, `${width} x ${height}`);
    await point('down', x + 6, y + 9); assert.equal(await held(), 0, 'the knob stays under a finger that isn’t in the middle of it');
    for (let i = 1; i <= 10; i++) await point('move', x + 6 + ((third - x) * i) / 10, y + 9 - i * 8); // a hand isn't a ruler
    await place(); await page.waitForFunction(() => __cd.S.focus === 20); assert.ok(Math.abs(await held() - 20) < 0.3); assert.equal(await sign(a), 'N'); assert.match(await spoken(a), /^Disc 21 of 40, /);
    const at = await S(a, () => { const k = document.querySelector('.slide i').getBoundingClientRect(); return k.left + k.width / 2; }); assert.ok(Math.abs(at - third) < 1.5, `the knob is at ${at}, the finger at ${third}`);
    await point('move', third + 6 + step * 0.4, y); await place(); const off = await held() - 20; assert.ok(off > 0 && off < 0.42, `${off}: it leans to the next one`);
    await point('up'); assert.equal(await front(a), 20); await page.waitForFunction(() => document.querySelector('.sign').dataset.on === undefined);
    assert.equal(await page.textContent('#b-title'), await S(a, () => __cd.catalog[20].title)); assert.equal(await S(a, () => localStorage.getItem('seedee.front')), await S(a, () => __cd.catalog[20].id));
    const [near] = await knob(a, 32); await point('down', near, y); await point('up'); assert.equal(await front(a), 32, 'a press goes there'); await point('down', near, y); await point('move', 5000, y); await point('up'); assert.equal(await front(a), 39); await point('down', (await knob(a, 39))[0], y); await point('move', -500, y); await point('up'); assert.equal(await front(a), 0);
    assert.equal(await S(a, () => scrollY + scrollX), 0);
  };
}
