// Finding a piece for a room: by what people call it, in a grid by kind, and among those used lately; and getting it from there into the room, by a press or by pulling it out.
import assert from 'node:assert/strict';
import test from 'node:test';
import { byKind, find, goesWith, nearly, pieces } from '../src/lounge/find.js';
import { KINDS, PARTS, PIECES } from '../src/lounge/pieces.js';
import { suite } from './device.js';
import { until } from './steps.js';

const WORDS = ['sofa', 'couch', 'chair', 'armchair', 'table', 'desk', 'lamp', 'light', 'rug', 'carpet', 'plant', 'cactus', 'flower', 'tree', 'poster', 'picture', 'painting', 'frame', 'clock', 'mirror', 'shelf', 'bookshelf', 'books', 'tv', 'television', 'guitar', 'piano', 'speaker', 'computer', 'pc', 'laptop', 'toy', 'game', 'candle', 'cushion', 'pillow', 'curtain', 'window', 'stool', 'bench', 'bed', 'vase', 'pot', 'pouf', 'ottoman', 'footstool', 'cabinet', 'drawer', 'box', 'record', 'vinyl', 'turntable', 'fire', 'bike', 'neon', 'retro', 'japanese', 'wood', 'leather', 'black', 'dresser', 'bulb', 'chandelier', 'wall art', 'print'];
const ONE = { seat: 'seat', table: 'table', light: 'lamp', rug: 'rug', wall: 'wall', plant: 'plant', storage: 'shelf', thing: 'thing' }, list = (f) => f.groups.flatMap((g) => g.list), has = (words, ...is) => { const l = list(find(words)); for (const one of is) assert.ok(l.includes(one), `${words}: ${one}`); };

test('every piece says what else it goes by', () => {
  for (const [is, d] of Object.entries(PIECES)) if (!d.fixed) { assert.ok(d.also?.length && d.also.every((w) => typeof w === 'string' && w.trim()), `${is} needs \`also\`: the everyday words it is looked for by (pieces.js)`); if (d.part) assert.ok(PARTS[d.kind].includes(d.part), is); }
  for (const is of pieces().filter((is) => PARTS[PIECES[is].kind])) assert.ok(PIECES[is].part, `${is} needs a \`part\``);
});
test('what people call a thing finds it, or else what comes close', () => {
  for (const w of WORDS) { const f = find(w); assert.ok(list(f).length, w); assert.ok(!f.none || /^No .+ yet\. These come close:$/.test(f.none), `${w}: ${f.none}`); assert.ok(list(f).length < pieces().length, w); }
  has('couch', 'sofa', 'chesterfield', 'popsofa'); has('carpet', 'persian', 'shagrug', 'tatami'); has('tv', 'tvset'); has('bookshelf', 'bookcase', 'wallshelf'); has('turntable', 'gramophone'); has('vinyl', 'crate'); has('wall art', 'poster', 'macrame'); has('chair', 'armchair', 'wingchair', 'taskchair');
  assert.equal(list(find('sofa'))[0], 'sofa'); assert.deepEqual(find('black').groups.map((g) => g.name), ['In black']); assert.ok(find('leather sofa').groups[0].list.includes('chesterfield'));
});
test('a kind is found by its name, as one and as several', () => {
  for (const [kind, name] of Object.entries(KINDS)) for (const w of [name, ONE[kind] ?? name.replace(/s$/, ''), name.toUpperCase()]) { const all = pieces().filter((is) => PIECES[is].kind === kind), f = find(w); assert.equal(f.none, undefined, w); for (const is of all) assert.ok(list(f).includes(is), `${w}: ${is}`); }
});
test('one wrong letter is forgiven from five letters on, and only where nothing begins like that', () => {
  for (const [w, is] of [['caroet', 'persian'], ['guitr', 'guitar'], ['guittar', 'guitar'], ['armchiar', 'armchair'], ['cuoch', 'sofa'], ['misror', 'sunburst'], ['Macrame', 'macrame'], ['Macramé', 'macrame']]) has(w, is);
  assert.ok(nearly('lamp', 'lump')); assert.ok(!nearly('lamp', 'limb')); assert.match(find('tbel').none, /^No tbel/); assert.ok(!list(find('light')).includes('monstera'));
});
test('there is always something, whatever is looked for', () => {
  for (const w of ['', '   ', '???', 'zzzz', 'xylophone', '🦆', 'a', '__proto__', 'constructor', 'red bed', 'x'.repeat(500)]) assert.ok(list(find(w)).length, w);
  assert.equal(list(find('xylophone')).length, pieces().length); assert.equal(find('bed').none, 'No bed yet. These come close:'); assert.equal(find('curtains').none, 'No curtains yet. These come close:');
  assert.ok(list(find('lamp', 'Cabin')).every((is) => PIECES[is].style === 'cabin')); assert.equal(find('sofa', 'Tearoom').none, 'Nothing like that in Tearoom. Elsewhere there is:');
});
test('a kind with many pieces is laid out in parts, however many there are', () => {
  const some = (n) => { const of = pieces(); return Array.from({ length: n }, (_, i) => of[i % of.length]); };
  assert.deepEqual(byKind(pieces()).map((g) => g.name), Object.values(KINDS).filter((n) => byKind(pieces()).some((g) => g.name === n)));
  for (const n of [1, 40, 208, 520]) { const g = byKind(some(n)); assert.equal(g.reduce((sum, o) => sum + o.list.length, 0), n); assert.equal(new Set(g.map((o) => o.name)).size, g.length); } assert.deepEqual(byKind(some(208)).slice(0, 4).map((g) => g.name), PARTS.seat);
});
test('what goes with a piece is of its taste, not there yet, and of several kinds', () => {
  for (const is of pieces()) { const all = goesWith(is, new Set()); assert.ok(all.length > 2 && all.length <= 6, is); assert.equal(new Set(all).size, all.length); for (const o of all) { assert.equal(PIECES[o].style, PIECES[is].style); assert.notEqual(o, is); } assert.ok(new Set(all.map((o) => PIECES[o].kind)).size > 1, is); }
  const [first] = goesWith('armchair', new Set()); assert.ok(!goesWith('armchair', new Set([first])).includes(first));
});

// ---------- in the app ----------
const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }], wall: [], ledge: [] }, WIDE = { width: 1280, height: 820 }, PHONE = { width: 390, height: 844 };
const all = (a) => a.page.getByRole('button', { name: 'See all' }), grid = (a) => a.page.locator('.deco-grid:not([inert])'), piece = (a, name) => grid(a).getByRole('button', { name, exact: true }), here = (a) => a.page.evaluate(() => { const { doc } = window.__visit.world; return [...doc.things, ...doc.wall].map((t) => t.is); }), chosen = (a) => a.page.locator('.deco-chosen b').textContent(), focus = (a) => a.page.evaluate(() => document.activeElement.textContent || document.activeElement.className);
const decorate = async ({ s, on }, viewport, { room = ROOM, ...how } = {}) => {
  const ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { seen: true } }); const r = await s.call.as(ada)('/api/profile/room', { method: 'PUT', body: room }); assert.ok(r.status < 300, r.data?.error);
  const a = await on({ as: ada, at: '/people/ada/room', viewport, ...how }); a.page.setDefaultTimeout(40_000); await a.page.waitForFunction(() => document.body.dataset.lounge === 'room'); await a.page.getByRole('button', { name: 'Decorate', exact: true }).click(); await a.page.locator('.deco-tiles button').first().waitFor(); return a;
};
const open = async (a) => { await all(a).click(); await grid(a).waitFor(); }, shut = (a) => grid(a).waitFor({ state: 'detached' });
const fingers = async (a) => { const c = await a.context.newCDPSession(a.page), send = (type, at = []) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ id, x, y })) }); return { down: (...at) => send('touchStart', at), move: (...at) => send('touchMove', at), up: () => send('touchEnd') }; };
const middle = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, room = (a) => a.page.locator('.deco-floor').boundingBox(), clear = (a) => room(a).then((r) => [r.x + r.width * 0.3, r.y + r.height * 0.85]);

suite('all the pieces', (it) => [
  it('open beside the room, which stays in sight, and what is pressed lands in it, chosen', async (t) => {
    const a = await decorate(t, WIDE), before = await room(a); await open(a); await until(async () => (await room(a)).width < before.width); const [r, g] = [await room(a), await grid(a).boundingBox()]; assert.ok(r.x + r.width <= g.x, 'beside it'); assert.ok(r.height > before.height && r.width > 700); assert.equal(await a.page.evaluate(() => document.activeElement.type), 'search');
    for (const [i, name] of ['Desk', 'Star clock', 'Monstera'].entries()) { await piece(a, name).click(); assert.equal((await here(a)).length, 2 + i); assert.equal(await chosen(a), name); assert.equal(await focus(a), 'deco-floor', 'the arrows move it'); }
    assert.deepEqual(await room(a), r, 'the room stays as large as it is'); await grid(a).waitFor();
    for (const width of [701, 820, 821, 1061]) for (const chosen of [true, false]) { await a.page.setViewportSize({ width, height: 700 }); if (!chosen) await a.page.getByRole('button', { name: 'Done with this' }).click(); await until(() => a.page.evaluate(() => { const g = document.querySelector('.deco-grid').getBoundingClientRect(); return innerWidth === g.right && [...document.querySelectorAll('.deco-head button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= g.left && r.bottom <= innerHeight; }); })); if (!chosen) await a.page.locator('.deco-foot').getByRole('button', { name: 'Pieces', exact: true }).waitFor(); await a.page.setViewportSize(WIDE); if (!chosen && width < 1061) await piece(a, 'Floor cushion').click(); }
    await a.page.setViewportSize({ width: 844, height: 390 }); await until(() => a.page.evaluate(() => document.querySelector('.deco-floor').getBoundingClientRect().bottom <= document.querySelector('.deco-tray').getBoundingClientRect().top + 1)); await a.page.setViewportSize(WIDE); // a phone on its side
    await until(async () => (await room(a)).width > 700); await grid(a).getByRole('button', { name: 'Close' }).click(); await shut(a); await a.page.waitForFunction((h) => document.querySelector('.deco-floor').getBoundingClientRect().height < h, r.height);
  }),
  it('on a phone are a sheet that shuts when one is chosen', async (t) => {
    const a = await decorate(t, PHONE); await open(a); const g = await grid(a).boundingBox(); assert.ok(g.y > 200 && g.height > 560, JSON.stringify(g)); await piece(a, 'Bonsai').click(); await shut(a); assert.deepEqual(await here(a), ['armchair', 'bonsai']); assert.equal(await chosen(a), 'Bonsai');
    const was = await a.page.evaluate(() => `${window.__visit.world.doc.things.at(-1).at}`); let moved = was; for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) { await a.page.keyboard.press(key); moved = await a.page.evaluate(() => `${window.__visit.world.doc.things.at(-1).at}`); if (moved !== was) break; } assert.notEqual(moved, was);
  }),
  it('shut by the cross, by Escape, and by the step back, and only that', async (t) => {
    const a = await decorate(t, WIDE), { page } = a;
    for (const way of [() => grid(a).getByRole('button', { name: 'Close' }).click(), () => page.keyboard.press('Escape'), () => page.click('#store-back')]) { await open(a); await way(); await shut(a); assert.equal(await page.locator('.deco').count(), 1); assert.deepEqual(await here(a), ['armchair']); await until(async () => await focus(a) === 'See all'); }
    await page.click('#store-back'); await page.getByRole('button', { name: 'Decorate', exact: true }).waitFor(); assert.equal(new URL(page.url()).pathname, '/people/ada/room', 'the next step ends the decorating');
  }),
  it('and the same on a phone, where a finger also draws the sheet down', async (t) => {
    const a = await decorate(t, PHONE), { page } = a, f = await fingers(a); for (const way of [() => page.keyboard.press('Escape'), () => page.click('#store-back'), () => page.mouse.click(190, 200)]) { await open(a); await way(); await shut(a); assert.equal(await page.locator('.deco').count(), 1); }
    const draw = async (x, y, by) => { await f.down([x, y]); for (let i = 1; i <= 6; i++) await f.move([x, y + (by * i) / 6]); await f.up(); };
    await open(a); let g = await grid(a).boundingBox(); await draw(g.x + 190, g.y + 10, 200); await shut(a); await open(a); const head = await grid(a).getByRole('heading', { name: 'Seats' }).boundingBox(); await draw(190, head.y + head.height / 2, 220); await shut(a); // by its head, and by what is in it, where nothing is picked up however slow this computer is
    await open(a); await draw(190, g.y + 10, 40); await page.waitForTimeout(100); assert.equal(await grid(a).count(), 1, 'a little isn’t enough'); await page.locator('.deco-all-of-it').evaluate((el) => { el.scrollTop = 600; }); await draw(190, g.y + 260, 150); await page.waitForTimeout(300); assert.equal(await grid(a).count(), 1, 'first it scrolls'); assert.deepEqual(await here(a), ['armchair']);
  }),
  it('are at most three swipes away once a kind is chosen, large enough for a finger, also when there are twice as many', async (t) => {
    const a = await decorate(t, PHONE, { first: () => { window.__more = async () => { const { PIECES } = await import('/src/lounge/pieces.js'); for (const [is, d] of Object.entries(PIECES)) if (!d.fixed) PIECES[`${is}2`] = { ...d, name: `${d.name} two` }; return Object.keys(PIECES).length; }; } }), { page } = a;
    const check = async () => {
      await open(a); const found = await page.evaluate(async () => {
        const list = document.querySelector('.deco-all-of-it'), bad = [], small = [], chips = [...document.querySelectorAll('.deco-grid .deco-chips button')];
        for (const b of chips) { b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); const s = [...list.querySelectorAll('section')].find((s) => s.dataset.name === b.textContent), far = s.offsetTop + s.offsetHeight - list.scrollTop - list.clientHeight; if (far > 3 * 0.8 * list.clientHeight) bad.push([b.textContent, far]); if (b.ariaCurrent !== 'true') bad.push([b.textContent, 'isn’t shown as where one is']); }
        const reach = (b) => { b.scrollIntoView({ block: 'center', inline: 'center' }); const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return [[0, -21.5], [0, 21.5], [-21.5, 0], [21.5, 0]].every(([dx, dy]) => { const on = document.elementFromPoint(x + dx, y + dy); return on === b || b.contains(on) || on?.closest('label, .deco-style') === b.closest('label, .deco-style') && !!on.closest('label, .deco-style'); }); };
        for (const b of document.querySelectorAll('.deco-grid :is(button, select, input)')) { if (b.matches('.deco-tile')) { const r = b.getBoundingClientRect(); if (r.width < 72 || r.height < 72) small.push(b.textContent); } else if (!reach(b)) small.push(b.textContent || b.ariaLabel); }
        return { bad, small, tiles: list.querySelectorAll('.deco-tile').length };
      }); assert.deepEqual([found.bad, found.small], [[], []]); return found.tiles;
    };
    const n = await check(); await page.keyboard.press('Escape'); await shut(a);
    for (const b of await page.locator('.deco-find button').all()) assert.ok((await b.boundingBox()).height >= 36); await page.evaluate(() => window.__more()); await page.locator('.deco-done').click(); await page.getByRole('button', { name: 'Decorate', exact: true }).click(); await all(a).waitFor(); assert.equal(await check(), n * 2);
  }),
  it('are found by words, whatever kind is chosen, and never none', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, { keyboard } = page, names = () => grid(a).locator('.deco-tile').allTextContents(); await page.locator('.deco-foot').getByRole('button', { name: 'Rugs' }).click(); await open(a);
    assert.equal(await grid(a).locator('.deco-chips [aria-current]').textContent(), 'Rugs', 'it opens where one was'); await keyboard.type('couch'); await until(async () => (await names()).includes('Chesterfield')); assert.ok(!(await names()).includes('Round rug'));
    await page.locator('.deco-grid input').fill('bed'); await grid(a).getByText('No bed yet. These come close:').waitFor(); assert.ok((await names()).length); await page.locator('.deco-grid input').fill('xylophone'); await grid(a).getByText('No xylophone here. This is what there is:').waitFor(); assert.ok((await names()).length > 50);
    await keyboard.press('Escape'); assert.equal(await page.locator('.deco-grid input').inputValue(), ''); assert.equal(await grid(a).count(), 1, 'first the words go'); await keyboard.type('monstera'); await keyboard.press('Enter'); await until(async () => await focus(a) === 'Monstera'); await keyboard.press('Enter'); assert.deepEqual(await here(a), ['armchair', 'monstera']);
    await grid(a).getByRole('button', { name: 'Close' }).click(); await page.keyboard.press('Escape'); await page.locator('.deco-find input').waitFor(); assert.equal(await page.locator('.deco-find input').inputValue(), 'monstera', 'the row shows the same'); assert.deepEqual(await page.locator('.deco-tiles .deco-tile').allTextContents(), ['Monstera']);
  }),
  it('on a phone don’t move away from the finger that chooses what was found', async (t) => {
    const a = await decorate(t, PHONE); await a.page.locator('.deco-find').getByRole('button', { name: 'Find a piece' }).click(); await grid(a).waitFor(); assert.equal(await a.page.evaluate(() => document.activeElement.type), 'search'); await a.page.keyboard.type('chester'); await until(async () => await grid(a).locator('.deco-tile').count() === 1);
    await piece(a, 'Chesterfield').click(); await shut(a); assert.equal(await chosen(a), 'Chesterfield'); assert.equal(await a.page.evaluate(() => window.__visit.world.doc.things.at(-1).turn), 2, 'it only fits along the side, and faces the room there'); await a.page.getByRole('button', { name: 'Done with this' }).click(); await open(a); assert.equal(await a.page.locator('.deco-grid input').inputValue(), '', 'the next time all of it is there');
  }),
  it('are one stop for the keyboard, and the arrows go all four ways and over the headings', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, { keyboard } = page; await open(a); const at = () => page.evaluate(() => { const b = document.activeElement, r = b.getBoundingClientRect(), l = document.querySelector('.deco-all-of-it').getBoundingClientRect(); return { name: b.textContent, x: Math.round(r.left), y: r.top, under: b.closest('section')?.dataset.name, seen: r.top >= l.top - 1 && r.bottom <= l.bottom + 1 }; });
    assert.equal(await page.locator('.deco-all-of-it button[tabindex="0"]').count(), 1); await keyboard.press('ArrowDown'); const first = await at(); assert.equal(first.under, 'Seats'); await keyboard.press('ArrowRight'); const right = await at(); assert.equal(Math.round(right.y), Math.round(first.y)); assert.ok(right.x > first.x);
    let last = right; const under = new Set(); for (let i = 0; i < 12; i++) { await keyboard.press('ArrowDown'); const now = await at(); assert.ok(now.seen, now.name); under.add(now.under); if (now.name === last.name) break; last = now; } assert.ok(under.size > 1, 'on under the next heading'); await keyboard.press('ArrowUp'); assert.notEqual((await at()).name, last.name);
    await keyboard.press('Home'); assert.equal((await at()).name, first.name); await keyboard.press('PageDown'); assert.equal((await at()).under, 'Tables'); await keyboard.press('PageDown'); assert.equal((await at()).under, 'Lamps'); await keyboard.press('PageUp'); assert.equal((await at()).under, 'Tables'); await keyboard.press('End'); assert.equal((await at()).under, 'Things');
    await grid(a).locator('.deco-chips').getByRole('button', { name: 'Plants' }).focus(); await keyboard.press('Enter'); assert.equal((await at()).under, 'Plants', 'a kind leads there'); assert.ok((await grid(a).getByRole('heading').allTextContents()).length >= 8); await keyboard.press('Tab'); assert.notEqual((await at()).under, 'Plants', 'and one step further is out of it');
  }),
]);

suite('getting a piece out of the grid', (it) => [
  it('by the mouse, any way', async (t) => {
    const a = await decorate(t, WIDE), { mouse } = a.page; await open(a); const from = await middle(piece(a, 'Bench')), to = await clear(a); await mouse.move(...from); await mouse.down(); await mouse.move(from[0] - 20, from[1] + 4); await a.page.locator('.deco-ghost').waitFor(); await mouse.move(...to, { steps: 8 }); assert.equal(await a.page.locator('.deco-ghost').count(), 0); await mouse.up();
    await until(async () => (await here(a)).includes('bench')); assert.equal(await chosen(a), 'Bench'); assert.equal(await grid(a).count(), 1); await a.page.waitForTimeout(100); assert.equal((await here(a)).length, 2, 'once');
    const next = await middle(piece(a, 'Sofa')); await mouse.move(...next); await mouse.down(); await mouse.move(next[0], next[1] + 60, { steps: 4 }); await mouse.up(); await a.page.waitForTimeout(100); assert.equal((await here(a)).length, 2, 'let go before the room it is nothing'); assert.equal(await a.page.locator('.deco-ghost, .deco[data-holding]').count(), 0);
  }),
  it('by a finger sideways or after a rest, while up and down it scrolls', async (t) => {
    const a = await decorate(t, PHONE), f = await fingers(a), top = () => a.page.locator('.deco-all-of-it').evaluate((el) => el.scrollTop); await open(a);
    let [x, y] = await middle(piece(a, 'Shell chair')); await f.down([x, y]); for (let i = 1; i <= 8; i++) await f.move([x + 2, y - 20 * i]); await f.up(); await until(async () => await top() > 60); assert.deepEqual(await here(a), ['armchair'], 'that was only scrolling'); await a.page.locator('.deco-all-of-it').evaluate((el) => { el.scrollTop = 0; });
    const drop = await clear(a); [x, y] = await middle(piece(a, 'Bench')); await f.down([x, y]); for (let i = 1; i <= 4; i++) await f.move([x - 14 * i, y]); await a.page.locator('.deco[data-holding]').waitFor(); await f.move([x - 60, y - 60]); await f.move(drop); await until(async () => (await here(a)).includes('bench')); await f.up(); await shut(a); assert.equal(await chosen(a), 'Bench'); assert.equal((await here(a)).length, 2);
    await a.page.keyboard.press('Escape'); await open(a); [x, y] = await middle(piece(a, 'Floor cushion')); await f.down([x, y]); await a.page.locator('.deco[data-holding]').waitFor(); await f.move([x, y - 40]); await f.up(); await a.page.locator('.deco[data-holding]').waitFor({ state: 'detached' }); assert.equal(await grid(a).count() + (await here(a)).filter((is) => is === 'cushion').length, 1, 'over the room it stays there, and otherwise the sheet comes back');
  }),
]);

suite('what was used and what is there', (it) => [
  it('the last eight pieces come first, on this device, and none that is no longer there', async (t) => {
    const a = await decorate(t, WIDE, { first: () => { if (!localStorage.getItem('seedee.used')) localStorage.setItem('seedee.used', JSON.stringify(['throne', 'sideboard', '__proto__', 7, null, 'bonsai', 'bonsai'])); } }), { page } = a, lately = () => grid(a).locator('[data-name="Used lately"] .deco-tile').allTextContents(); await open(a); assert.deepEqual(await lately(), ['Bonsai']);
    for (const name of ['Pouf', 'Bench']) await piece(a, name).first().click(); assert.deepEqual(await lately(), ['Bonsai'], 'it doesn’t move under the pointer'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await shut(a); await open(a); assert.deepEqual(await lately(), ['Bench', 'Pouf', 'Bonsai']);
    await page.reload(); await page.waitForFunction(() => document.body.dataset.lounge === 'room'); await page.getByRole('button', { name: 'Decorate', exact: true }).click(); await open(a); assert.deepEqual(await lately(), ['Bench', 'Pouf', 'Bonsai']);
    await page.evaluate(() => localStorage.setItem('seedee.used', '{"a":')); await page.keyboard.press('Escape'); await shut(a); await open(a); assert.equal(await grid(a).locator('[data-name="Used lately"]').count(), 0, 'hidden while there is none');
  }),
  it('what is in the room is there for everybody: to choose, to be shown, and to have another of', async (t) => {
    const a = await decorate(t, WIDE, { room: { ...ROOM, wall: [{ is: 'poster', at: [5, 14], tint: 'waves' }] } }), { page } = a; await page.getByRole('button', { name: 'In this room' }).click(); await page.getByText('3 things in this room').waitFor(); const row = page.getByRole('group', { name: 'In this room' });
    await row.getByRole('button', { name: /^Poster/ }).click(); assert.equal(await chosen(a), 'Poster'); assert.equal(await focus(a), 'deco-floor'); assert.equal(await row.locator('[aria-pressed=true]').count(), 1); await row.getByRole('button', { name: 'Another leather armchair' }).click(); assert.deepEqual(await here(a), ['armchair', 'armchair', 'poster']); assert.equal(await row.getByRole('button', { name: 'Another sideboard' }).count(), 0);
    await page.keyboard.press('Delete'); assert.deepEqual(await here(a), ['armchair', 'poster']); assert.equal(await page.locator('.deco-tiles img').count(), 3, 'the sideboard has its picture too'); await open(a); assert.deepEqual(await grid(a).getByRole('heading', { level: 2 }).allTextContents(), ['In this room', 'Seats1', 'Walls1', 'Shelves1']); await grid(a).getByRole('button', { name: /^Sideboard/ }).click(); assert.equal(await chosen(a), 'Sideboard');
  }),
  it('what goes with a thing is in its line, and comes into the room from there', async (t) => {
    const a = await decorate(t, WIDE); await a.page.locator('.deco-tiles').getByRole('button', { name: 'Chesterfield' }).click(); const goes = a.page.getByRole('group', { name: 'Goes with this' }), names = await goes.getByRole('button').evaluateAll((all) => all.map((b) => b.ariaLabel)); assert.equal(names.length, 6); assert.ok(names.includes('Bookcase'));
    await goes.getByRole('button', { name: 'Bar cart' }).click(); assert.equal(await chosen(a), 'Bar cart'); assert.ok((await here(a)).includes('barcart')); assert.equal(await goes.getByRole('button', { name: 'Chesterfield' }).count(), 0, 'that is there');
  }),
  it('a new piece is in the picture and not behind what stands there', async (t) => {
    const a = await decorate(t, PHONE, { room: { ...ROOM, things: [{ is: 'sofa', at: [6, 7], turn: 0, tint: 'petrol' }] } });
    for (const name of ['Side table', 'Cube of light', 'Desk', 'Star clock']) {
      await open(a); await piece(a, name).click(); await shut(a); const [x, y] = await a.page.evaluate(() => { const w = window.__visit.world, t = [...w.doc.things, ...w.doc.wall].find((t) => w.ring.visible && Math.hypot(w.furniture.get(t).position.x - w.ring.position.x, w.furniture.get(t).position.y - w.ring.position.y) < 0.5 && t.is !== 'sofa' && document.querySelector('.deco-chosen b')); Object.assign(w.look, w.aim); w.see(false); const c = w.furniture.get(t).userData.box.getCenter(w.ring.position.clone()), [x, y] = w.screen(c); return [x / w.w, y / w.h]; }); assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${name} ${x} ${y}`); await a.page.getByRole('button', { name: 'Done with this' }).click();
    }
    const side = await a.page.evaluate(() => { const w = window.__visit.world, t = w.doc.things.find((t) => t.is === 'sidetable'); return w.seek(t); }); assert.ok(side > 0.5, `${side}`);
  }),
]);
