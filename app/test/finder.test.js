// Finding a piece for a room: by what people call it, in a grid by kind, and among those used lately; and getting it from there into the room, by a press or by pulling it out.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CHOICE, byKind, find, goesWith, nearly, pieces } from '../src/lounge/find.js';
import { KINDS, PARTS } from '../src/lounge/pieces.js';
import { suite } from './device.js';
import { until } from './steps.js';

const WORDS = ['sofa', 'couch', 'chair', 'armchair', 'table', 'desk', 'lamp', 'light', 'rug', 'carpet', 'plant', 'cactus', 'flower', 'tree', 'poster', 'picture', 'painting', 'frame', 'clock', 'mirror', 'shelf', 'bookshelf', 'books', 'tv', 'television', 'guitar', 'piano', 'speaker', 'computer', 'pc', 'laptop', 'toy', 'game', 'candle', 'cushion', 'pillow', 'curtain', 'window', 'stool', 'bench', 'bed', 'vase', 'pot', 'pouf', 'ottoman', 'footstool', 'cabinet', 'drawer', 'box', 'record', 'vinyl', 'turntable', 'fire', 'bike', 'neon', 'retro', 'japanese', 'wood', 'leather', 'black', 'dresser', 'bulb', 'chandelier', 'wall art', 'print'];
const ONE = { seat: 'seat', table: 'table', light: 'lamp', rug: 'rug', wall: 'wall', window: 'window', plant: 'plant', storage: 'shelf', thing: 'thing', toy: 'toy' }, list = (f) => f.groups.flatMap((g) => g.list), holds = (words, is) => { const l = list(find(words)); assert.ok(l.length < pieces().length, `${words}: something, and not all`); for (const one of is) assert.ok(l.includes(one), `${words}: ${one}`); };
const has = (words, ...is) => { assert.equal(find(words).none, undefined, words); holds(words, is); }, near = (words, ...is) => { assert.match(find(words).none ?? '', /These come close:$/, words); holds(words, is); };

test('every piece says what else it goes by', () => {
  for (const [is, d] of Object.entries(CHOICE)) if (!d.fixed) { assert.ok(d.also?.length && d.also.every((w) => typeof w === 'string' && w.trim()), `${is} needs \`also\`: the everyday words it is looked for by (pieces.js)`); if (d.part) assert.ok(PARTS[d.kind].includes(d.part), is); }
  for (const is of pieces().filter((is) => PARTS[CHOICE[is].kind])) assert.ok(CHOICE[is].part, `${is} needs a \`part\``);
});
test('what people call a thing finds it, or else what comes close', () => {
  for (const w of WORDS) { const f = find(w); assert.ok(list(f).length, w); assert.ok(!f.none || /^No .+ yet\. These come close:$/.test(f.none), `${w}: ${f.none}`); assert.ok(list(f).length < pieces().length, w); }
  has('couch', 'sofa', 'chesterfield', 'popsofa'); has('carpet', 'persian', 'shagrug', 'tatami'); has('tv', 'tvset'); has('bookshelf', 'bookcase', 'wallshelf'); has('turntable', 'gramophone'); has('vinyl', 'crate'); has('wall art', 'poster', 'macrame'); has('chair', 'armchair', 'wingchair', 'taskchair');
  has('lampshade', 'floorlamp', 'tablelamp'); has('shelving', 'pipeshelf', 'wallshelf'); has('headphones', 'headphones'); has('sofas', 'sofa'); has('couches', 'sofa'); has('shelves', 'bookcase'); has('kitchen', 'teaset');
  near('monitor', 'laptop', 'tvset'); near('jukebox', 'arcade', 'gramophone'); near('loveseat', 'sofa', 'popsofa'); near('radiator', 'fireplace');
  has('window', ...pieces().filter((is) => CHOICE[is].glass)); has('porthole', 'window-round'); has('french window', 'window-tall'); assert.equal(CHOICE[list(find('picture'))[0]].kind, 'wall', 'a picture is a picture first'); assert.equal(find('brass window').tints['window-round'], 'brass'); near('door', 'window-tall');
  for (const [w, ...is] of [['big window', 'picture', 'round'], ['small window', 'sash', 'steel'], ['window sill', 'sash', 'plain'], ['windowsill', 'sash', 'picture'], ['wood window', 'sash', 'tall'], ['a large round window', 'round']]) { assert.equal(find(w).none, undefined, w); assert.ok(list(find(w)).every((o) => CHOICE[o].glass), w); has(w, ...is.map((o) => `window-${o}`)); }
  has('big rug', 'persian'); assert.ok(!list(find('big')).includes('persian'), 'every rug is, and none is called so'); near('huge sofa', 'sofa');
});
test('it is found however it is said', () => {
  for (const w of ['the sofa', 'my sofa', 'a sofa, please', 'I want another sofa']) assert.deepEqual(list(find(w)), list(find('sofa')), w); assert.deepEqual(find('the').groups, find('').groups, 'nothing is said yet');
  for (const [w, is] of [['fire place', 'fireplace'], ['book case', 'bookcase'], ['hi-fi', 'speaker'], ['floorlamp', 'floorlamp'], ['hanging lamp', 'hanginglamp'], ['reading lamp', 'floorlamp']]) { has(w, is); assert.ok(!list(find(w)).includes('trailing') && !list(find(w)).includes('hangingchair'), w); }
  assert.deepEqual(list(find('hi-fi')), ['speaker', 'headphones'], 'and nothing that only begins with hi and fi'); near('comfy couch', 'sofa', 'cordsofa'); near('lounge lamp', 'lounger'); assert.equal(CHOICE[list(find('lounge lamp'))[0]].kind, 'light', 'the last word says most');
});
test('what fits best comes first, and a whole word before the beginning of one', () => {
  assert.equal(list(find('sofa'))[0], 'sofa'); assert.deepEqual(list(find('car')).slice(0, 2), ['racer', 'barcart']); assert.ok(list(find('car')).includes('persian')); assert.equal(list(find('desk'))[0], 'desk'); assert.equal(list(find('speaker'))[0], 'speaker');
  const chairs = list(find('chair')).map((is) => / chair$/.test(CHOICE[is].name)); assert.ok(chairs[0] && !chairs.at(-1)); assert.equal(chairs.lastIndexOf(true) + 1, chairs.indexOf(false), 'by name first'); assert.equal(list(find('bed'))[0], 'lounger');
  assert.deepEqual(list(find('chest')), ['crate', 'logbasket', 'bookcase', 'chesterfield'], 'a chest isn’t a Chesterfield'); assert.match(find('chest').none, /^No chest yet/);
});
test('a colour finds what comes in it, and says in which', () => {
  const f = find('black'); assert.deepEqual(f.groups.map((g) => g.name), ['In black']); for (const is of list(f)) { const { tints } = CHOICE[is], tint = f.tints[is]; assert.ok(tints[tint], is); } assert.equal(f.tints.bench, 'black'); assert.equal(f.tints.chesterfield, 'black');
  for (const [w, is, tint] of [['purple', 'sofa', 'plum'], ['violet', 'gamingchair', 'violet'], ['gray', 'fleecechair', 'grey'], ['grey', 'atomrug', 'charcoal'], ['leather oxblood sofa', 'chesterfield', 'oxblood'], ['white', 'desk', 'white'], ['dark green lamp', 'bankerlamp', 'green']]) { const f = find(w); assert.equal(f.none, undefined, w); assert.equal(f.tints[is], tint, w); }
  const red = find('red sofa'); assert.equal(red.none, undefined); assert.deepEqual(new Set(list(red)), new Set(list(find('sofa')))); assert.equal(red.tints.chesterfield, 'oxblood'); assert.ok(Object.hasOwn(CHOICE[list(red)[0]].tints, red.tints[list(red)[0]]), 'those that come in it first'); assert.match(red.tints.sofa, /^#[0-9a-f]{6}$/, 'and it takes any'); assert.equal(find('purple xylophone').none, 'No purple xylophone here. This is what there is:');
  const none = find('petrol armchair'); assert.match(none.none, /^Nothing like that in petrol\. In other colours/); assert.ok(list(none).includes('armchair')); assert.deepEqual(none.tints, {}); assert.ok(list(find('white')).every((is) => find('white').tints[is]), 'the colour is meant, not the taste'); has('white studio', 'taskchair');
  assert.ok(find('leather sofa').groups[0].list.includes('chesterfield')); assert.deepEqual(find('leather sofa').tints, {});
});
test('what every room has is said to be there, and what isn’t a piece is where it is chosen', () => {
  for (const w of ['sideboard', 'sideb', 'the sideboards', 'cd player', 'black sideboard']) { const f = find(w); assert.equal(f.there, 'sideboard', w); assert.equal(f.none, 'Every room has its sideboard, with the CD player on it.'); assert.ok(list(f).length && !list(f).includes('sideboard')); }
  for (const w of ['side', 'side table', 'cd', 'player', 'board', 'sofa']) assert.equal(find(w).there, undefined, w); assert.equal(find('wallpaper').walls, true); assert.ok(!find('wall').walls);
});
test('a kind is found by its name, as one and as several', () => {
  for (const [kind, name] of Object.entries(KINDS)) for (const w of [name, ONE[kind] ?? name.replace(/s$/, ''), name.toUpperCase()]) { const all = pieces().filter((is) => CHOICE[is].kind === kind), f = find(w); assert.equal(f.none, undefined, w); for (const is of all) assert.ok(list(f).includes(is), `${w}: ${is}`); }
});
test('one wrong letter is forgiven from five letters on, only where nothing begins like that, and is never said to be found', () => {
  for (const [w, is, what] of [['caroet', 'persian', 'wrong'], ['misror', 'sunburst', 'wrong'], ['guitr', 'guitar', 'missing'], ['guittar', 'guitar', 'too many'], ['armchiar', 'armchair', 'swapped'], ['cuoch', 'sofa', 'swapped'], ['chairz', 'wingchair', 'at the end']]) { near(w, is); assert.match(find(w).none, /^No .+ here\. These come close:$/, what); }
  for (const w of ['chain', 'cable', 'plate']) assert.deepEqual(find(w).groups.map((g) => g.name), ['Close to it'], w); near('matress', 'cushion'); near('curtians', 'screen'); has('Macrame', 'macrame'); has('Macramé', 'macrame');
  assert.ok(nearly('lamp', 'lump')); assert.ok(nearly('lamp', 'lmap')); assert.ok(!nearly('lamp', 'limb')); assert.match(find('tbel').none, /^No tbel here\. This is/); assert.ok(!list(find('light')).includes('monstera'));
});
test('there is always something, whatever is looked for', () => {
  for (const w of ['', '   ', '???', 'zzzz', 'xylophone', '🦆', 'a', '__proto__', 'constructor', 'red bed', 'x'.repeat(500), 'lamp '.repeat(6000), 'the my a']) assert.ok(list(find(w)).length, w);
  assert.equal(list(find('xylophone')).length, pieces().length); assert.equal(find('bed').none, 'No bed yet. These come close:'); assert.equal(find('curtains').none, 'No curtains yet. These come close:');
  assert.ok(list(find('lamp', 'Cabin')).every((is) => CHOICE[is].style === 'cabin')); assert.equal(find('sofa', 'Tearoom').none, 'Nothing like that in Tearoom. Elsewhere there is:');
});
test('a kind with many pieces is laid out in parts, however many there are', () => {
  const some = (n) => { const of = pieces(); return Array.from({ length: n }, (_, i) => of[i % of.length]); };
  assert.deepEqual(byKind(pieces()).map((g) => g.name), Object.values(KINDS).filter((n) => byKind(pieces()).some((g) => g.name === n)));
  for (const n of [1, 40, 208, 520]) { const g = byKind(some(n)); assert.equal(g.reduce((sum, o) => sum + o.list.length, 0), n); assert.equal(new Set(g.map((o) => o.name)).size, g.length); } assert.deepEqual(byKind(some(208)).slice(0, 4).map((g) => g.name), PARTS.seat);
});
test('what goes with a piece is of its taste, not there yet, and of several kinds', () => {
  for (const is of pieces()) { const all = goesWith(is, new Set()); assert.ok(all.length > 2 && all.length <= 6, is); assert.equal(new Set(all).size, all.length); for (const o of all) { assert.equal(CHOICE[o].style, CHOICE[is].style); assert.notEqual(o, is); } assert.ok(new Set(all.map((o) => CHOICE[o].kind)).size > 1, is); }
  const [first] = goesWith('armchair', new Set()); assert.ok(!goesWith('armchair', new Set([first])).includes(first));
});

// ---------- in the app ----------
const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }], wall: [], ledge: [] }, WIDE = { width: 1280, height: 820 }, PHONE = { width: 390, height: 844 };
const all = (a) => a.page.getByRole('button', { name: 'See all' }), grid = (a) => a.page.locator('.deco-grid:not([inert])'), piece = (a, name) => grid(a).getByRole('button', { name, exact: true }), here = (a) => a.page.evaluate(() => window.__visit.world.doc.things.map((t) => t.is)), chosen = (a) => a.page.locator('.deco-chosen b').textContent(), focus = (a) => a.page.evaluate(() => document.activeElement.textContent || document.activeElement.className);
const decorate = async ({ s, on }, viewport, { room = ROOM, ...how } = {}) => {
  const ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { seen: true } }); const r = await s.call.as(ada)('/api/profile/room', { method: 'PUT', body: room }); assert.ok(r.status < 300, r.data?.error);
  const a = await on({ as: ada, at: '/people/ada/room', viewport, ...how }); a.page.setDefaultTimeout(40_000); await a.page.waitForFunction(() => document.body.dataset.lounge === 'room'); await a.page.getByRole('button', { name: 'Decorate', exact: true }).click(); await a.page.locator('.deco-tiles button').first().waitFor(); return a;
};
const open = async (a) => { await all(a).click(); await grid(a).waitFor(); }, shut = (a) => grid(a).waitFor({ state: 'detached' });
const fingers = async (a) => { const c = await a.context.newCDPSession(a.page), send = (type, at = []) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ id, x, y })) }); return { down: (...at) => send('touchStart', at), move: (...at) => send('touchMove', at), up: () => send('touchEnd') }; };
// Where something is once it has come to rest: the grid slides in after a tenth of a second, and after a swipe the list still rolls on.
const middle = (locator) => locator.evaluate(async (el) => {
  let was, still = performance.now(); const { x, y, width, height } = await new Promise((ok) => (function look() { const b = el.getBoundingClientRect(), now = performance.now(); if (!was || b.x !== was.x || b.y !== was.y) still = now; was = b; if (now - still > 250) ok(b); else requestAnimationFrame(look); })());
  return [x + width / 2, y + height / 2];
}), room = (a) => a.page.locator('.deco-floor').boundingBox(), clear = (a) => room(a).then((r) => [r.x + r.width * 0.3, r.y + r.height * 0.85]);

suite('all the pieces', (it) => [
  it('open beside the room, which stays in sight, and what is pressed lands in it, chosen', async (t) => {
    const a = await decorate(t, WIDE), before = await room(a); await open(a); await until(async () => (await room(a)).width < before.width); const [r, g] = [await room(a), await grid(a).boundingBox()]; assert.ok(r.x + r.width <= g.x, 'beside it'); assert.ok(r.height > before.height && r.width > 700); assert.equal(await a.page.evaluate(() => document.activeElement.type), 'search');
    for (const [i, name] of ['Desk', 'Star clock', 'Monstera'].entries()) { await piece(a, name).click(); assert.equal((await here(a)).length, 2 + i); assert.equal(await chosen(a), name); assert.equal(await focus(a), 'deco-floor', 'the arrows move it'); }
    assert.deepEqual(await room(a), r, 'the room stays as large as it is'); await grid(a).waitFor();
    for (const width of [701, 820, 821, 1061]) for (const chosen of [true, false]) { await a.page.setViewportSize({ width, height: 700 }); if (!chosen) await a.page.getByRole('button', { name: 'Done with this' }).click(); await until(() => a.page.evaluate(() => { const g = document.querySelector('.deco-grid').getBoundingClientRect(); return innerWidth === g.right && [...document.querySelectorAll('.deco-head button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= g.left && r.bottom <= innerHeight; }); })); if (!chosen) await a.page.locator('.deco-foot').getByRole('button', { name: 'Pieces', exact: true }).waitFor(); await a.page.setViewportSize(WIDE); if (!chosen && width < 1061) await piece(a, 'Floor cushion').click(); }
    await a.page.setViewportSize({ width: 844, height: 390 }); await until(() => a.page.evaluate(() => document.querySelector('.deco-floor').getBoundingClientRect().bottom <= document.querySelector('.deco-tray').getBoundingClientRect().top + 1)); /* a phone on its side */ assert.ok(await a.page.evaluate(() => [...document.querySelectorAll('.deco-grid .deco-tile span')].every((s) => s.scrollWidth <= s.clientWidth && s.getBoundingClientRect().right <= innerWidth - 12)), 'no name runs to the edge'); await a.page.setViewportSize(WIDE);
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
    const a = await decorate(t, PHONE, { first: () => { window.__more = async () => { const { CHOICE } = await import('/src/lounge/find.js'); for (const [is, d] of Object.entries(CHOICE)) if (!d.fixed) CHOICE[`${is}2`] = { ...d, name: `${d.name} two` }; return Object.keys(CHOICE).length; }; } }), { page } = a;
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
    const a = await decorate(t, PHONE, { room: { ...ROOM, things: [{ is: 'armchair', at: [6, 6], turn: 0, tint: 'cognac' }, { is: 'pouf', at: [4, 10], turn: 0 }, { is: 'pouf', at: [8, 10], turn: 0 }] } }); await a.page.locator('.deco-find').getByRole('button', { name: 'Find a piece' }).click(); await grid(a).waitFor(); assert.equal(await a.page.evaluate(() => document.activeElement.type), 'search'); await a.page.keyboard.type('chester'); await until(async () => await grid(a).locator('.deco-tile').count() === 1);
    await piece(a, 'Chesterfield').click(); await shut(a); assert.equal(await chosen(a), 'Chesterfield'); { const { at, deg } = await a.page.evaluate(() => window.__visit.world.doc.things.at(-1)); assert.equal(deg, at[0] > 16.25 ? 270 : 90, 'it only fits along the side, and faces the room there'); } await a.page.getByRole('button', { name: 'Done with this' }).click(); await open(a); assert.equal(await a.page.locator('.deco-grid input').inputValue(), '', 'the next time all of it is there');
  }),
  it('are one stop for the keyboard, and the arrows go all four ways and over the headings', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, { keyboard } = page; await open(a); const at = () => page.evaluate(() => { const b = document.activeElement, r = b.getBoundingClientRect(), l = document.querySelector('.deco-all-of-it').getBoundingClientRect(); return { name: b.textContent, x: Math.round(r.left), y: r.top, under: b.closest('section')?.dataset.name, seen: r.top >= l.top - 1 && r.bottom <= l.bottom + 1 }; });
    assert.equal(await page.locator('.deco-all-of-it button[tabindex="0"]').count(), 1); await keyboard.press('ArrowDown'); const first = await at(); assert.equal(first.under, 'Seats'); await keyboard.press('ArrowRight'); const right = await at(); assert.equal(Math.round(right.y), Math.round(first.y)); assert.ok(right.x > first.x);
    let last = right; const under = new Set(); for (let i = 0; i < 12; i++) { await keyboard.press('ArrowDown'); const now = await at(); assert.ok(now.seen, now.name); under.add(now.under); if (now.name === last.name) break; last = now; } assert.ok(under.size > 1, 'on under the next heading'); await keyboard.press('ArrowUp'); assert.notEqual((await at()).name, last.name);
    await keyboard.press('Home'); assert.equal((await at()).name, first.name); await keyboard.press('PageDown'); assert.equal((await at()).under, 'Tables'); await keyboard.press('PageDown'); assert.equal((await at()).under, 'Lamps'); await keyboard.press('PageUp'); assert.equal((await at()).under, 'Tables'); await keyboard.press('End'); assert.equal((await at()).under, 'Toys and trinkets');
    await grid(a).locator('.deco-chips').getByRole('button', { name: 'Plants' }).focus(); await keyboard.press('Enter'); assert.equal((await at()).under, 'Plants', 'a kind leads there'); assert.ok((await grid(a).getByRole('heading').allTextContents()).length >= 8); await keyboard.press('Tab'); assert.notEqual((await at()).under, 'Plants', 'and one step further is out of it');
  }),
]);

suite('getting a piece out of the grid', (it) => [
  it('by the mouse, any way', async (t) => {
    const a = await decorate(t, WIDE), { mouse } = a.page; await open(a); const from = await middle(piece(a, 'Bench')), to = await clear(a); await mouse.move(...from); await mouse.down(); await mouse.move(from[0] - 20, from[1] + 4); await a.page.locator('.deco-ghost').waitFor(); await mouse.move(...to, { steps: 8 }); assert.equal(await a.page.locator('.deco-ghost').count(), 0); await mouse.up();
    await until(async () => (await here(a)).includes('bench')); assert.equal(await chosen(a), 'Bench'); assert.equal(await grid(a).count(), 1); await a.page.waitForTimeout(100); assert.equal((await here(a)).length, 2, 'once'); assert.equal(await a.page.evaluate(() => localStorage.getItem('seedee.used')), '["bench"]', 'and remembered');
    const next = await middle(piece(a, 'Sofa')); await mouse.move(...next); await mouse.down(); await mouse.move(next[0], next[1] + 60, { steps: 4 }); await mouse.up(); await a.page.waitForTimeout(100); assert.equal((await here(a)).length, 2, 'let go before the room it is nothing'); assert.equal(await a.page.locator('.deco-ghost, .deco[data-holding]').count(), 0);
  }),
  it('by a finger sideways or after a rest, while up and down it scrolls', async (t) => {
    const a = await decorate(t, PHONE), f = await fingers(a), top = () => a.page.locator('.deco-all-of-it').evaluate((el) => el.scrollTop); await open(a);
    let [x, y] = await middle(piece(a, 'Shell chair')); await f.down([x, y]); for (let i = 1; i <= 8; i++) await f.move([x + 2, y - 20 * i]); await f.up(); await until(async () => await top() > 60); assert.deepEqual(await here(a), ['armchair'], 'that was only scrolling'); await middle(piece(a, 'Shell chair')); /* it rolls on, also from where it is put */ await a.page.locator('.deco-all-of-it').evaluate((el) => { el.scrollTop = 0; });
    const drop = await clear(a); [x, y] = await middle(piece(a, 'Bench')); await f.down([x, y]); for (let i = 1; i <= 4; i++) await f.move([x - 14 * i, y]); await a.page.locator('.deco[data-holding]').waitFor(); await f.move([x - 60, y - 60]); await f.move(drop); await until(async () => (await here(a)).includes('bench')); await f.up(); await shut(a); assert.equal(await chosen(a), 'Bench'); assert.equal((await here(a)).length, 2);
    await a.page.keyboard.press('Escape'); await open(a); [x, y] = await middle(piece(a, 'Floor cushion')); await f.down([x, y]); await a.page.locator('.deco-ghost').waitFor(); await f.move([x, y - 40]); await a.page.locator('.deco[data-holding]').waitFor(); await f.up(); await a.page.locator('.deco[data-holding]').waitFor({ state: 'detached' }); assert.equal(await grid(a).count() + (await here(a)).filter((is) => is === 'cushion').length, 1, 'over the room it stays there, and otherwise the sheet comes back');
  }),
  it('by a finger that rests on it and lets go, as by any press', async (t) => {
    const a = await decorate(t, PHONE), f = await fingers(a); for (const [i, name] of ['Floor cushion', 'Bench'].entries()) {
      await open(a); await f.down(await middle(piece(a, name))); await a.page.locator('.deco-ghost').waitFor(); assert.equal(await a.page.locator('.deco[data-holding]').count(), 0, 'it isn’t pulled yet'); await a.page.waitForTimeout(300); await f.up(); await shut(a); assert.equal(await chosen(a), name);
      await a.page.waitForTimeout(500); assert.equal((await here(a)).length, 2 + i, 'once'); assert.equal(await a.page.locator('.deco-ghost').count(), 0); await a.page.getByRole('button', { name: 'Done with this' }).click();
    }
  }),
  it('and back again: Escape and letting go where it came from leave the room as it was', async (t) => {
    const a = await decorate(t, WIDE), { mouse, keyboard } = a.page, ghost = a.page.locator('.deco-ghost'), quiet = async (why) => { await a.page.waitForTimeout(100); assert.deepEqual(await here(a), ['armchair'], why); assert.equal(await a.page.locator('.deco-ghost, .deco[data-holding]').count(), 0, why); assert.ok(await a.page.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled') === 'true', why); }; await open(a);
    let to = await clear(a); const wide = (await room(a)).height, from = await middle(piece(a, 'Bench')), take = async () => { await mouse.move(...from); await mouse.down(); await mouse.move(from[0] - 20, from[1] + 4); await ghost.waitFor(); }, into = async () => { await mouse.move(...to, { steps: 6 }); await until(async () => (await here(a)).includes('bench')); };
    await take(); await keyboard.press('Escape'); assert.equal(await ghost.count(), 0); assert.equal(await grid(a).count(), 1, 'the pieces stay'); await mouse.move(...to, { steps: 6 }); await mouse.up(); await quiet('Escape over the grid');
    await take(); await into(); await keyboard.press('Escape'); await mouse.move(to[0] + 30, to[1]); await mouse.up(); await quiet('Escape over the room'); assert.equal(await grid(a).count(), 1);
    await take(); await into(); await mouse.move(...from, { steps: 6 }); await ghost.waitFor(); assert.deepEqual(await here(a), ['armchair'], 'it is out again'); await mouse.up(); await quiet('back over the grid');
    await take(); await into(); await mouse.move(...from, { steps: 6 }); await into(); await mouse.up(); assert.equal(await chosen(a), 'Bench', 'and in after all'); assert.deepEqual(await here(a), ['armchair', 'bench']); await keyboard.press('Delete'); await grid(a).getByRole('button', { name: 'Close' }).click(); await shut(a); await until(async () => (await room(a)).height < wide); to = await clear(a);
    const row = await middle(a.page.locator('.deco-tiles').getByRole('button', { name: 'Bench', exact: true })); await mouse.move(...row); await mouse.down(); await mouse.move(row[0], row[1] - 30, { steps: 3 }); await into(); await mouse.move(...row, { steps: 6 }); await mouse.up(); await a.page.waitForTimeout(100); assert.deepEqual(await here(a), ['armchair'], 'over the row it is the same');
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
    await page.keyboard.press('Delete'); assert.deepEqual(await here(a), ['armchair', 'poster']); assert.equal(await page.locator('.deco-tiles img').count(), 3, 'the sideboard has its picture too'); await open(a); assert.deepEqual(await grid(a).getByRole('heading', { level: 2 }).allTextContents(), ['In this room', 'Seats 1', 'Walls 1', 'Shelves 1']); await grid(a).getByRole('button', { name: /^Sideboard/ }).click(); assert.equal(await chosen(a), 'Sideboard');
  }),
  it('what goes with a thing is in its line, and comes into the room from there', async (t) => {
    const a = await decorate(t, WIDE); await a.page.locator('.deco-tiles').getByRole('button', { name: 'Chesterfield' }).click(); const goes = a.page.getByRole('group', { name: 'Goes with this' }), names = await goes.getByRole('button').evaluateAll((all) => all.map((b) => b.ariaLabel)); assert.equal(names.length, 6); assert.ok(names.includes('Bookcase'));
    await goes.getByRole('button', { name: 'Bar cart' }).click(); assert.equal(await chosen(a), 'Bar cart'); assert.ok((await here(a)).includes('barcart')); assert.equal(await goes.getByRole('button', { name: 'Chesterfield' }).count(), 0, 'that is there');
  }),
  it('a new piece is in the picture and not behind what stands there', async (t) => {
    const a = await decorate(t, PHONE, { room: { ...ROOM, things: [{ is: 'sofa', at: [6, 7], turn: 0, tint: 'petrol' }] } });
    for (const name of ['Side table', 'Cube of light', 'Desk', 'Star clock']) {
      await open(a); await piece(a, name).click(); await shut(a); const [x, y] = await a.page.evaluate(() => { const w = window.__visit.world, t = w.doc.things.find((t) => w.ring.visible && Math.hypot(w.furniture.get(t).position.x - w.ring.position.x, w.furniture.get(t).position.y - w.ring.position.y) < 0.5 && t.is !== 'sofa' && document.querySelector('.deco-chosen b')); Object.assign(w.look, w.aim); w.see(false); const c = w.furniture.get(t).userData.box.getCenter(w.ring.position.clone()), [x, y] = w.screen(c); return [x / w.w, y / w.h]; }); assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${name} ${x} ${y}`); await a.page.getByRole('button', { name: 'Done with this' }).click();
    }
    const side = await a.page.evaluate(() => { const w = window.__visit.world, t = w.doc.things.find((t) => t.is === 'sidetable'); return w.seek(t); }); assert.ok(side > 0.5, `${side}`);
  }),
  it('the eye turns to a new piece, and to what is chosen from the list', async (t) => {
    const a = await decorate(t, PHONE, { room: { ...ROOM, wall: [{ is: 'poster', at: [28, 14], tint: 'waves' }] } }), away = () => a.page.evaluate(() => { const w = window.__visit.world; for (const o of [w.aim, w.look]) Object.assign(o, { near: 1, x: -12, az: 0, el: 0 }); }), list = () => a.page.locator('.deco-foot').getByRole('button', { name: /^In (this )?room$/ });
    const seen = (is) => a.page.evaluate((is) => { const w = window.__visit.world, t = w.doc.things.find((t) => t.is === is); Object.assign(w.look, w.aim); w.see(false); const p = w.furniture.get(t).position, [x, y] = w.screen(p.clone()); return x > 0 && x < w.w && y > 0 && y < w.h; }, is);
    await away(); assert.equal(await seen('poster'), false); await list().click(); await a.page.getByRole('group', { name: 'In this room' }).getByRole('button', { name: /^Poster/ }).click(); assert.equal(await seen('poster'), true, 'the one that is chosen');
    await a.page.getByRole('button', { name: 'Done with this' }).click(); await a.page.locator('.deco-foot').getByRole('button', { name: 'Pieces', exact: true }).click(); await away(); await a.page.locator('.deco-tiles').getByRole('button', { name: 'Star clock', exact: true }).click(); assert.equal(await chosen(a), 'Star clock'); assert.equal(await seen('starclock'), true, 'the new one');
  }),
  it('comes in the colour it was found by, and another one in that of the first', async (t) => {
    const a = await decorate(t, WIDE, { room: { ...ROOM, things: [{ ...ROOM.things[0], tint: 'oxblood' }] } }), { page } = a, last = () => page.evaluate(() => { const { is, tint } = window.__visit.world.doc.things.at(-1); return [is, tint]; }); await page.getByRole('button', { name: 'In this room' }).click();
    await page.getByRole('button', { name: 'Another leather armchair, oxblood' }).click(); assert.deepEqual(await last(), ['armchair', 'oxblood']); await page.getByRole('button', { name: 'Leather armchair, oxblood, 2 of 2', exact: true }).waitFor(); await page.getByRole('button', { name: 'Done with this' }).click(); await page.locator('.deco-foot').getByRole('button', { name: 'Pieces', exact: true }).click();
    await open(a); await page.locator('.deco-grid input').fill('black'); const bench = grid(a).getByRole('button', { name: 'Bench, black', exact: true }); assert.equal(await bench.locator('b').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(43, 38, 36)', 'which is shown'); await bench.click(); assert.deepEqual(await last(), ['bench', 'black']);
    await page.locator('.deco-grid input').fill('red cushion'); const from = await middle(grid(a).locator('.deco-tile').first()), to = await clear(a); await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] - 20, from[1]); await page.mouse.move(to[0] - 60, to[1], { steps: 6 }); await until(async () => (await here(a)).includes('cushion')); assert.match((await last())[1], /^#/, 'also when it is pulled'); await page.mouse.up();
  }),
  it('one after the other, with all there is within reach while a thing is chosen', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, about = page.locator('.deco-about'), row = page.locator('.deco-tiles'); await row.getByRole('button', { name: 'Bench', exact: true }).click(); await about.getByRole('searchbox').fill('pouf'); await until(async () => await row.locator('.deco-tile').count() < 5); await row.getByRole('button', { name: 'Pouf', exact: true }).click(); assert.deepEqual((await here(a)).slice(1), ['bench', 'pouf']);
    await about.getByRole('searchbox').focus(); await page.keyboard.press('Escape'); assert.equal(await about.getByRole('searchbox').inputValue(), ''); await about.getByRole('button', { name: 'See all' }).click(); await grid(a).waitFor(); assert.equal(await chosen(a), 'Pouf'); assert.equal(await about.getByRole('searchbox').count(), 0, 'the grid has its own'); assert.equal(await page.evaluate(() => document.activeElement.type), 'search');
    await page.keyboard.press('Escape'); await shut(a); assert.equal(await chosen(a), 'Pouf'); await until(async () => await focus(a) === 'See all'); for (const width of [701, 900, 1061]) { await page.setViewportSize({ width, height: 700 }); await until(() => page.evaluate(() => { const all = [...document.querySelectorAll('.deco-about > *')].map((e) => e.getBoundingClientRect()); return innerWidth >= all.at(-1).right && all.slice(1).every((r, i) => r.left >= all[i].right); })); }
    await page.setViewportSize(PHONE); await until(() => about.getByRole('button', { name: 'See all' }).isVisible()); await about.getByRole('button', { name: 'See all' }).click(); await piece(a, 'Bonsai').click(); await shut(a); assert.equal((await here(a)).length, 4);
  }),
  it('the sideboard is said to be there, and wallpaper to be with the walls', async (t) => {
    const a = await decorate(t, WIDE), { page } = a; await open(a); await page.locator('.deco-grid input').fill('sideboard'); await grid(a).getByText('Every room has its sideboard').waitFor(); await grid(a).getByRole('button', { name: 'Show it' }).click(); assert.equal(await chosen(a), 'Sideboard'); assert.equal(await focus(a), 'deco-floor');
    await page.locator('.deco-grid input').fill('wallpaper'); await grid(a).getByRole('button', { name: 'Go there' }).click(); await shut(a); await page.getByRole('group', { name: 'What the walls are of' }).waitFor();
  }),
  it('is told to whoever can’t see it, in few words, and as they are looked for', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, said = page.locator('.deco-tray > [role=status]'); assert.equal(await said.count(), 1, 'it is there before it has something to say'); assert.equal(await said.textContent(), ''); await open(a);
    assert.match(await grid(a).getByRole('heading').first().ariaSnapshot(), /"Seats, \d+"/); await page.locator('.deco-grid input').fill('couch'); await until(async () => await said.textContent() === '6 found'); await page.locator('.deco-grid input').fill('bed'); await until(async () => await said.textContent() === 'No bed yet. These come close:'); assert.equal(await page.locator('.deco-grid input').getAttribute('maxlength'), '60');
  }),
  it('what the keyboard of a phone lies over can still be scrolled to', async (t) => {
    const a = await decorate(t, PHONE, { first: () => { let h = null; const p = VisualViewport.prototype, d = Object.getOwnPropertyDescriptor(p, 'height'); Object.defineProperty(p, 'height', { get() { return h ?? d.get.call(this); } }); window.__keys = (v) => { h = v; visualViewport.dispatchEvent(new Event('resize')); }; } }), { page } = a;
    await page.locator('.deco-find').getByRole('button', { name: 'Find a piece' }).click(); await grid(a).waitFor(); await page.evaluate(() => window.__keys(508)); await page.keyboard.type('lamp'); await until(async () => await grid(a).locator('.deco-tile').count() < 40);
    await until(() => page.evaluate(() => { const l = document.querySelector('.deco-all-of-it'); l.scrollTop = 1e6; const r = [...l.querySelectorAll('.deco-tile')].at(-1).getBoundingClientRect(); return r.bottom <= 508 && r.top > 0; }));
  }),
]);
