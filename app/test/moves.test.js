// Furnishing freely, in the app itself: with a mouse, a finger, keys and buttons. How moving feels is tried without a page (moving.test.js), and where things may be too (places.test.js).
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut' }, things: [{ is: 'sofa', at: [6, 5], turn: 0, tint: 'petrol' }], wall: [], ledge: [] }, WIDE = { width: 1280, height: 820 }, PHONE = { width: 390, height: 844 };
const button = (a, name) => a.page.getByRole('button', { name, exact: true }), things = (a) => a.page.evaluate(() => window.__visit.world.doc.things.map(({ is, at, deg, side, size }) => ({ is, at, deg, side, size }))), one = async (a, is) => (await things(a)).find((t) => t.is === is);
const chosen = (a) => a.page.locator('.deco-chosen b').textContent(), said = (a) => a.page.locator('.deco-say').textContent(), clash = (a) => a.page.evaluate(async () => (await import('/src/lounge/doc.js')).firstTrouble(window.__visit.world.doc)), close = (a, b, off = 0.011) => Math.abs(a - b) <= off;
async function decorate({ s, on }, viewport, room = ROOM) {
  const who = await s.member('Ada'), send = (method, more) => s.call.as(who)(method === 'PUT' ? '/api/profile/room' : '/api/profile', { method, body: more }); await send('PATCH', { seen: true }); const r = await send('PUT', room); assert.ok(r.status < 300, r.data?.error);
  const a = await on({ as: who, at: '/people/ada/room', viewport }); a.page.setDefaultTimeout(40_000); a.saved = () => s.call.as(who)('/api/people/ada').then((r) => r.data.room); await a.page.waitForFunction(() => document.body.dataset.lounge === 'room'); await button(a, 'Decorate').click(); await a.page.locator('.deco-tiles button').first().waitFor(); await still(a); return a;
}
// Until the room has got out of the way of what one chooses from.
async function still(a) { let was; await until(async () => { const now = await a.page.evaluate(() => { const w = window.__visit.world, r = document.querySelector('.deco-floor').getBoundingClientRect(); return `${w.eye.spot([16, 0, 14])} ${r.left} ${r.top} ${r.height}`; }), same = now === was; was = now; await a.page.waitForTimeout(120); return same; }); }
/** Where a point of the room is on the page: to the right, up and towards us, from the back left corner. */
const spot = (a, ...p) => a.page.evaluate((p) => { const r = document.querySelector('.deco-floor').getBoundingClientRect(), [x, y] = window.__visit.world.eye.spot(p); return [x + r.left, y + r.top]; }, p);
const wall = (a, x, up) => spot(a, x, up, 0);
async function drag(a, from, to, steps = 10) { const { mouse } = a.page; await mouse.move(...from); await mouse.down(); await mouse.move(...to, { steps }); await a.page.waitForTimeout(60); await mouse.up(); await a.page.waitForTimeout(60); }
const taps = async (a, at) => { await a.page.mouse.move(...at); await a.page.mouse.down(); await a.page.mouse.up(); await a.page.waitForTimeout(40); };
async function finger(a) { const c = await a.context.newCDPSession(a.page), send = (type, ...at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ id, x, y })) }); return { down: (...at) => send('touchStart', ...at), move: (...at) => send('touchMove', ...at), up: () => send('touchEnd') }; }

suite('moving things about', (it) => [
  it('with the mouse: flush to the wall, one step back, and saved as it is', async (t) => {
    const a = await decorate(t, WIDE), was = await one(a, 'sofa'), { page } = a; await drag(a, await spot(a, was.at[0], 3, was.at[1]), await spot(a, was.at[0] + 5, 3, -3));
    const now = await one(a, 'sofa'); assert.notDeepEqual(now.at, was.at); assert.equal(await clash(a), null); assert.equal(await chosen(a), 'Sofa');
    await drag(a, await spot(a, now.at[0], 3, now.at[1]), await spot(a, 25, 3, 16)); const { at: [x, z] } = await one(a, 'sofa'); await drag(a, await spot(a, x, 3, z), await spot(a, x + 14, 3, 17)); const front = await one(a, 'sofa');
    const wide = await page.evaluate(async () => (await import('/src/lounge/pieces.js')).PIECES.sofa.size[0]); assert.ok(close(front.at[0], 32.5 - wide / 2), `at the right wall: ${front.at}`);
    await until(async () => { const { exact } = (await a.saved()).things[0]; return exact && close(exact[0], front.at[0]) && close(exact[1], front.at[1]); });
    for (let i = 0; i < 3; i++) await button(a, 'Undo').click(); assert.deepEqual((await one(a, 'sofa')).at, was.at); assert.equal(await button(a, 'Undo').getAttribute('aria-disabled'), 'true', 'three drags, three steps');
  }),
  it('goes round what is in the way and past it, and never into it', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [...ROOM.things, { is: 'pouf', at: [11, 10], turn: 0 }] }), { mouse } = a.page, pouf = await one(a, 'pouf'), sofa = await one(a, 'sofa'), from = await spot(a, pouf.at[0], 1, pouf.at[1]);
    await mouse.move(...from); await mouse.down(); const seen = new Set(); for (let i = 1; i <= 24; i++) { await mouse.move(...await spot(a, pouf.at[0] - i, 1, sofa.at[1] + 3 * (1 - i / 12))); await a.page.waitForTimeout(25); assert.equal(await clash(a), null, `${i}`); seen.add(`${(await one(a, 'pouf')).at}`); }
    assert.ok(seen.size > 8, `${seen.size}`); await mouse.up(); assert.ok((await one(a, 'pouf')).at[0] < sofa.at[0], 'on the other side');
  }),
  it('and Escape puts it back where it was', async (t) => {
    const a = await decorate(t, WIDE), was = await one(a, 'sofa'), { mouse, keyboard } = a.page, [x, y] = await spot(a, was.at[0], 3, was.at[1]); await mouse.move(x, y); await mouse.down(); await mouse.move(x + 120, y + 40, { steps: 5 }); await until(async () => `${(await one(a, 'sofa')).at}` !== `${was.at}`);
    await keyboard.press('Escape'); assert.deepEqual((await one(a, 'sofa')).at, was.at); await mouse.up(); assert.equal(await said(a), 'Left as it was'); assert.equal(await a.page.locator('.deco').count(), 1); assert.equal(await button(a, 'Undo').getAttribute('aria-disabled'), 'true');
  }),
  it('with the keys: by a little, by more, as one step while a key is held, and it says where', async (t) => {
    const a = await decorate(t, WIDE), { keyboard } = a.page, was = await one(a, 'sofa'), x = async () => (await one(a, 'sofa')).at[0]; await taps(a, await spot(a, was.at[0], 3, was.at[1])); assert.equal(await chosen(a), 'Sofa');
    await keyboard.press('ArrowRight'); assert.ok(close(await x(), was.at[0] + 0.5)); await keyboard.press('Shift+ArrowRight'); assert.ok(close(await x(), was.at[0] + 3)); await until(async () => /^(In|On|Beside|Before|Behind)/.test(await said(a)));
    await a.page.waitForTimeout(1600); await keyboard.down('ArrowLeft'); for (let i = 0; i < 6; i++) await keyboard.down('ArrowLeft'); await keyboard.up('ArrowLeft'); assert.ok(close(await x(), was.at[0] - 0.5), `${await x()}`); await keyboard.press('Control+z'); assert.ok(close(await x(), was.at[0] + 3), 'one step');
    const deg = async () => (await one(a, 'sofa')).deg, letters = (on) => a.page.evaluate(async (on) => (await import('/src/lib/keys.ts')).setLetters(on), on), hebrew = (init) => a.page.evaluate((init) => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })); }, init);
    await letters(false); await keyboard.press('r'); await keyboard.press(','); assert.equal(await deg(), 0, 'switched off in the settings'); await letters(true);
    await hebrew({ key: 'ר', code: 'KeyR' }); assert.equal(await deg(), 315, 'a keyboard with other letters'); await hebrew({ key: 'ז', code: 'KeyZ', ctrlKey: true }); assert.equal(await deg(), 0);
    await keyboard.press('r'); assert.equal((await one(a, 'sofa')).deg, 315); await keyboard.press('Shift+R'); await keyboard.press(','); assert.equal((await one(a, 'sofa')).deg, 5); await keyboard.press('.'); await keyboard.press('.'); assert.equal((await one(a, 'sofa')).deg, 355); assert.equal(await clash(a), null);
  }),
  it('by the round handle, by hand and with the keys', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [{ is: 'armchair', at: [8, 6], turn: 0 }] }), { page } = a, t0 = await one(a, 'armchair'), handle = page.getByRole('slider', { name: 'Turn the leather armchair' }); await taps(a, await spot(a, t0.at[0], 3, t0.at[1]));
    const b = await handle.boundingBox(), m = [b.x + b.width / 2, b.y + b.height / 2]; assert.ok(b.width >= 44); await drag(a, m, await spot(a, t0.at[0] + 6, 0, t0.at[1] + 3)); const { deg } = await one(a, 'armchair'); assert.ok(deg > 20 && deg < 100, `${deg}`); assert.equal(await handle.getAttribute('aria-valuenow'), `${deg}`);
    await handle.focus(); await page.keyboard.press('ArrowRight'); assert.equal((await one(a, 'armchair')).deg, (deg + 355) % 360); await page.keyboard.press('PageUp'); assert.equal((await one(a, 'armchair')).deg % 45, 0); assert.deepEqual((await one(a, 'armchair')).at, t0.at);
  }),
  it('to where one taps, and from there by four arrows', async (t) => {
    const a = await decorate(t, PHONE), { page } = a, was = await one(a, 'sofa'); await taps(a, await spot(a, was.at[0], 3, was.at[1])); await button(a, 'Move').click(); await page.locator('.deco-hint').getByText('Tap where it should go').waitFor(); await still(a);
    await taps(a, await spot(a, 16, 0, 22)); const now = await one(a, 'sofa'); assert.ok(Math.hypot(now.at[0] - 16, now.at[1] - 22) < 1.5, `${now.at}`); assert.equal(await clash(a), null); assert.equal(await chosen(a), 'Sofa');
    const b = await button(a, 'To the back').boundingBox(); assert.ok(b.width >= 44 && b.height >= 44); await button(a, 'To the back').click(); assert.ok(close((await one(a, 'sofa')).at[1], now.at[1] - 0.5));
    await page.mouse.move(b.x + 22, b.y + 22); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up(); const far = (await one(a, 'sofa')).at[1]; assert.ok(far < now.at[1] - 1, `${far}`); await page.waitForTimeout(200); assert.equal((await one(a, 'sofa')).at[1], far, 'let go, it stays');
    await button(a, 'Undo').click(); assert.ok(close((await one(a, 'sofa')).at[1], now.at[1] - 0.5), 'held down is one step'); await page.keyboard.press('Escape'); await page.locator('.over-arrows').waitFor({ state: 'detached' }); assert.equal(await chosen(a), 'Sofa', 'that is only the end of moving');
  }),
  it('with a finger, and a second tap on the same spot means what is under it', async (t) => {
    const a = await decorate(t, PHONE, { ...ROOM, things: [{ is: 'persian', at: [6, 8], turn: 0 }, { is: 'sidetable', at: [6, 8], turn: 0 }, { is: 'radio', at: [6, 8], turn: 0 }] }), f = await finger(a), table = await one(a, 'sidetable'), top = await spot(a, table.at[0], 5, table.at[1]);
    const tap = async (p) => { await f.down(p); await f.up(); await a.page.waitForTimeout(60); }; await tap(top); const first = await chosen(a); await tap(top); const second = await chosen(a); assert.notEqual(second, first); assert.ok([first, second].includes('Side table'), `${first}, ${second}`);
    while (await chosen(a) !== 'Side table') await tap(top); const to = [top[0] + 70, top[1] + 30]; await f.down(top); for (let i = 1; i <= 8; i++) await f.move([top[0] + (70 * i) / 8, top[1] + (30 * i) / 8]); await a.page.waitForTimeout(80); await f.up(); await a.page.waitForTimeout(80); assert.ok(to);
    const now = await one(a, 'sidetable'), on = await one(a, 'radio'); assert.ok(now.at[0] > table.at[0] + 1, `${now.at}`); assert.ok(close(on.at[0], now.at[0], 0.03) && close(on.at[1], now.at[1], 0.03), 'what stands on it comes along'); assert.equal(await clash(a), null);
  }),
  it('a picture along the wall, and the records, which can go back over the sideboard', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, wall: [{ is: 'poster', at: [27, 14] }], ledge: ['kid-a'] }), poster = await one(a, 'poster'); await drag(a, await wall(a, ...poster.at), await wall(a, 24.3, 15.2)); const now = await one(a, 'poster'); assert.ok(Math.hypot(now.at[0] - 24.3, now.at[1] - 15.2) < 0.8, `${now.at}`); assert.equal(await clash(a), null);
    await a.page.keyboard.press('Escape'); await a.page.getByRole('button', { name: 'In this room' }).click(); await a.page.getByRole('button', { name: /^Sideboard/ }).click(); await button(a, 'Move the records').click(); assert.equal(await chosen(a), 'Records on the wall'); await a.page.locator('.deco-floor').focus(); await a.page.keyboard.press('ArrowUp'); await until(async () => !!(await a.saved()).shelf);
    await button(a, 'Over the sideboard').click(); await until(async () => !(await a.saved()).shelf); await button(a, 'Undo').click(); await until(async () => !!(await a.saved()).shelf);
  }),
]);

suite('rugs, tables, and what stands on them', (it) => [
  it('a rug comes in four sizes, and goes to the top of others', async (t) => {
    const a = await decorate(t, WIDE), { page } = a; await page.locator('.deco-foot').getByRole('button', { name: 'Rugs' }).click(); await page.locator('.deco-tiles button').first().click(); const [rug] = (await things(a)).filter((t) => t.size); assert.equal(rug.size, 'l', 'a new one is large'); assert.equal(await clash(a), null);
    for (const [name, size] of [['Very large', 'xl'], ['Small', 's'], ['Middle', undefined], ['Large', 'l']]) { await button(a, name).click(); assert.equal((await one(a, rug.is)).size, size); assert.equal(await button(a, name).getAttribute('aria-pressed'), 'true'); assert.equal(await clash(a), null); }
    assert.equal(await button(a, 'To the top').count(), 0); await page.locator('.deco-tiles button').nth(1).click(); const other = (await things(a)).filter((t) => t.size).map((t) => t.is).find((is) => is !== rug.is), r = await one(a, rug.is); await page.evaluate(([is, at]) => { /* over the first */ const w = window.__visit.world, t = w.doc.things.find((t) => t.is === is); t.at = [...at]; w.place(); }, [other, r.at]);
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'In this room' }).click(); await page.locator('.deco-tiles .deco-tile').filter({ hasText: await page.evaluate(async (is) => (await import('/src/lounge/pieces.js')).PIECES[is].name, rug.is) }).first().click(); await button(a, 'To the top').click(); assert.equal((await things(a)).filter((t) => t.size).at(-1).is, rug.is); assert.equal(await button(a, 'To the top').count(), 0);
  }),
  it('something small comes onto the table that is chosen, is in its line, and goes with it', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [...ROOM.things, { is: 'lowtable', at: [6, 9], turn: 0 }] }), { page } = a, table = await one(a, 'lowtable'); await taps(a, await spot(a, table.at[0], 3.4, table.at[1])); assert.equal(await chosen(a), 'Low table');
    const add = async (name) => { await page.locator('.deco-foot input[type=search]').fill(name); await page.locator('.deco-tiles').getByRole('button', { name, exact: true }).click(); };
    // they all go onto this one, and not to the sideboard or the floor: the next ones as well, though it is the first that is chosen by then
    for (const name of ['Rocket', 'Pocket radio', 'Snow globe']) { await add(name); assert.equal(await page.evaluate(async () => { const { topOver } = await import('/src/lounge/doc.js'), { doc } = window.__visit.world; return topOver(doc, doc.things.filter((t) => !t.side).at(-1).at)?.is; }), 'lowtable', name); assert.equal(await said(a), `${name} added, on the low table`); assert.equal(await clash(a), null); }
    const n = (await things(a)).length;
    await button(a, 'Done with this').click(); await page.getByRole('button', { name: 'In this room' }).click(); await page.locator('.deco-tiles').getByRole('button', { name: /^Low table/ }).click(); const on = page.getByRole('group', { name: 'On it' }); assert.equal(await on.getByRole('button').count(), 3);
    await button(a, 'Remove').click(); assert.equal((await things(a)).length, n - 4); assert.equal(await said(a), 'The low table and 3 things on it are gone. Undo brings them back.'); await button(a, 'Undo').click(); assert.equal((await things(a)).length, n);
  }),
  it('shows the last room that was good when one is done with a change that couldn’t be saved', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, was = await one(a, 'sofa'); await taps(a, await spot(a, was.at[0], 3, was.at[1])); await page.evaluate(() => { window.__visit.world.doc.board.tint = 'nothing'; }); await page.keyboard.press('ArrowRight'); await page.getByText('That last change can’t be saved.').first().waitFor();
    await page.locator('.deco-done').click(); await button(a, 'Decorate').waitFor(); await until(async () => `${(await one(a, 'sofa')).at}` === `${was.at}`);
  }),
]);

// Fingers by name, so that any of them can go up first. What isn't said to be down any more has gone up.
async function fingers(a) { const c = await a.context.newCDPSession(a.page), at = new Map(), send = (type) => c.send('Input.dispatchTouchEvent', { type, touchPoints: [...at].map(([id, [x, y]]) => ({ id, x, y })) }); return {
  down: (id, p) => { at.set(id, p); return send('touchStart'); }, up: (id) => { at.delete(id); return send(at.size ? 'touchMove' : 'touchEnd'); }, async move(id, to, n = 5) { const [x, y] = at.get(id); for (let i = 1; i <= n; i++) { at.set(id, [x + (to[0] - x) * i / n, y + (to[1] - y) * i / n]); await send('touchMove'); await a.page.waitForTimeout(20); } } }; }
const middleOf = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, handle = (a) => a.page.locator('.over-turn'), loose = (a) => a.page.locator('.deco[data-holding]').waitFor({ state: 'detached' });
/** How much of a thing is within the picture. */
const inside = (a, is) => a.page.evaluate((is) => { const w = window.__visit.world, t = w.doc.things.find((t) => t.is === is), [l, u, r, d] = w.outline(t), part = (a, b, most) => Math.max(0, Math.min(b, most) - Math.max(a, 0)) / (b - a); return part(l, r, w.w) * part(u, d, w.h); }, is);

suite('two fingers, and what is out of sight', (it) => [
  ...Object.entries({ 'in the room': [['handle', 'armchair'], ['handle', 'pouf'], ['handle', 'floor'], ['armchair', 'handle'], ['armchair', 'pouf']], 'with the arrows and the row': [/* there is no handle while there are arrows */ ['arrow', 'armchair'], ['armchair', 'arrow'], ['arrow', 'floor'], ['handle', 'row'], ['row', 'floor'], ['row', 'handle']] }).map(([name, pairs]) => it(`two fingers never leave anything held, ${name}`, async (t) => {
    const a = await decorate(t, PHONE, { ...ROOM, things: [{ is: 'armchair', at: [4, 4], turn: 0 }, { is: 'pouf', at: [7, 7], turn: 0 }] }), { page } = a, f = await fingers(a), on = async (is) => { const { at } = await one(a, is); return spot(a, at[0], 1.5, at[1]); };
    const tap = async (p) => { await f.down(1, p); await f.up(1); await page.waitForTimeout(60); }, by = ([x, y], dx, dy) => [x + dx, y + dy], places = {
      handle: () => middleOf(handle(a)), armchair: () => on('armchair'), pouf: () => on('pouf'), floor: () => spot(a, 11, 0, 21), arrow: () => middleOf(button(a, 'To the right')), row: () => middleOf(page.locator('.deco-strip button, .deco-tiles button').first()),
    };
    for (const [p, q] of pairs) for (const last of [1, 2]) {
      const say = `${p} and ${q}, ${last === 1 ? p : q} last`; if (!await page.locator('.deco-chosen b').getByText('Leather armchair').count()) await tap(await places.armchair()); assert.equal(await chosen(a), 'Leather armchair', say);
      const moving = p === 'arrow' || q === 'arrow'; if (moving) { await button(a, 'Move').click(); await page.locator('.over-arrows').waitFor(); } await still(a); const from = await places[p](), to = await places[q]();
      await f.down(1, from); await f.move(1, by(from, 18, -14)); await f.down(2, to); await f.move(2, by(to, -16, 12)); await f.move(1, by(from, 34, 8)); await f.up(3 - last); await f.move(last, by(last === 1 ? from : to, 10, 10)); await f.up(last);
      await loose(a).catch(() => assert.fail(`${say}: it is still held`)); assert.equal(await clash(a), null, say); if (moving) { await page.keyboard.press('Escape'); await page.locator('.over-arrows').waitFor({ state: 'detached' }); } if (!(await things(a)).some((t) => t.is === 'armchair')) assert.fail(`${say}: gone`);
      for (const extra of (await things(a)).filter((t) => !['armchair', 'pouf'].includes(t.is))) assert.ok(p === 'row' || q === 'row', `${say}: ${extra.is} came in`);
      while (await button(a, 'Undo').getAttribute('aria-disabled') !== 'true') await button(a, 'Undo').click(); await still(a);
    }
    await tap(await places.armchair()); const was = await one(a, 'armchair'), p = await places.armchair(); await f.down(1, p); await f.move(1, by(p, 50, 30)); await f.up(1); await loose(a); assert.notDeepEqual((await one(a, 'armchair')).at, was.at, 'and one finger moves it as ever');
  })),
  it('the round handle can be pressed on a phone held sideways, wherever the thing stands', async (t) => {
    const a = await decorate(t, { width: 844, height: 390 }, { ...ROOM, things: [{ is: 'armchair', at: [6, 5], turn: 0 }] }), { page } = a, { at } = await one(a, 'armchair'); await taps(a, await spot(a, at[0], 7, at[1] - 3)); assert.equal(await chosen(a), 'Leather armchair'); await still(a);
    for (const [x, z, deg] of [[16, 14, 0], [6, 6, 0], [26, 20, 90], [6, 22, 45], [16, 22, 180], [27, 7, 270]]) {
      await page.evaluate(([x, z, deg]) => { const w = window.__visit.world, t = w.doc.things[0]; t.at = [x, z]; t.deg = deg; w.place(); w.choose(t); w.seek(t); }, [x, z, deg]); await still(a); await page.waitForTimeout(60);
      const p = await middleOf(handle(a)), hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.className ?? '', p); assert.ok(hit.includes('over-turn'), `at ${x} ${z}, ${deg}: ${hit}`);
    }
    const before = await one(a, 'armchair'), f = await fingers(a), p = await middleOf(handle(a)); await f.down(1, p); await f.move(1, [p[0] + 60, p[1] - 50]); await f.up(1); await loose(a); assert.notEqual((await one(a, 'armchair')).deg, before.deg);
  }),
  it('the view goes along with what an arrow or Undo carries out of it', async (t) => {
    const a = await decorate(t, PHONE, { ...ROOM, things: [{ is: 'armchair', at: [6, 4], turn: 0 }], wall: [{ is: 'poster', at: [16, 14] }] }), { page } = a, sees = async (is, say) => { await still(a); const n = await inside(a, is); assert.ok(n > 0.7, `${say}: ${n} of it`); };
    const { at } = await one(a, 'armchair'); await taps(a, await spot(a, at[0], 1.5, at[1])); assert.equal(await chosen(a), 'Leather armchair'); await page.locator('.deco-floor').focus();
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) { for (let i = 0; i < 12; i++) await page.keyboard.press(`Shift+${key}`); await sees('armchair', key); } while (await button(a, 'Undo').getAttribute('aria-disabled') !== 'true') await button(a, 'Undo').click(); await sees('armchair', 'Undo');
    await page.keyboard.press('Escape'); await still(a); const q = await one(a, 'poster'); await taps(a, await wall(a, ...q.at)); assert.equal(await chosen(a), 'Poster'); await page.locator('.deco-floor').focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowUp'); assert.ok((await one(a, 'poster')).at[1] > 20); await sees('poster', 'up the wall');
    await page.keyboard.press('Escape'); await still(a); assert.equal(await page.evaluate(() => window.__visit.world.aim.up), 0, 'and it looks down again');
  }),
  it('the view goes along while something is held at its edge, up the wall and over the floor', async (t) => {
    const a = await decorate({ ...t, on: (how) => t.on({ ...how, calm: false }) }, PHONE, { ...ROOM, things: [{ is: 'armchair', at: [6, 5], turn: 0 }] }), { page } = a, f = await fingers(a), { at } = await one(a, 'armchair'), p = await spot(a, at[0], 1.5, at[1]), r = await page.locator('.deco-floor').boundingBox(), x = async () => (await one(a, 'armchair')).at[0], looks = () => page.evaluate(() => window.__visit.world.aim.x);
    await f.down(1, p); await f.move(1, [p[0] + 40, p[1]]); const mid = await looks(); await page.waitForTimeout(500); assert.equal(await looks(), mid, 'in the middle it stays'); await f.move(1, [r.x + r.width - 8, p[1]], 8); const then = await x(); await until(async () => await x() > 27); assert.ok(await looks() > mid && await x() > then, 'the finger rests, and it goes on'); await f.up(1); await loose(a); assert.equal(await clash(a), null);
    const stays = await looks(); await page.waitForTimeout(300); assert.equal(await looks(), stays, 'let go, it stays'); await button(a, 'Undo').click(); assert.equal(await x(), at[0], 'all of it is one step');
  }),
  it('and in steps for whoever doesn’t like to see things move', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, wall: [{ is: 'poster', at: [16, 14] }] }), { page } = a, { mouse } = page, q = await one(a, 'poster'), r = await page.locator('.deco-floor').boundingBox(), p = await wall(a, ...q.at); await mouse.move(...p); await mouse.down(); await mouse.move(p[0], p[1] - 30, { steps: 4 }); await mouse.move(p[0], r.y + 10, { steps: 8 });
    const seen = new Set(), since = Date.now(); while ((await one(a, 'poster')).at[1] < 21.2 && Date.now() - since < 20_000) { seen.add(await page.evaluate(() => window.__visit.world.aim.up)); await page.waitForTimeout(40); } seen.add(await page.evaluate(() => window.__visit.world.aim.up)); const n = (Date.now() - since) / 900 + 2; await mouse.up(); assert.ok((await one(a, 'poster')).at[1] > 21.1, `${(await one(a, 'poster')).at}`); assert.ok(seen.size > 1 && seen.size <= n, `${seen.size} places in ${n}`);
  }),
  it('a turn button held down goes on by a little, as one step', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, { mouse } = page, was = await one(a, 'sofa'); await taps(a, await spot(a, was.at[0], 3, was.at[1])); await still(a); const at = await middleOf(button(a, 'Turn left')); await mouse.move(...at); await mouse.down(); await until(async () => (await one(a, 'sofa')).deg >= 15); await mouse.up();
    const { deg } = await one(a, 'sofa'); assert.equal(deg % 5, 0); await page.waitForTimeout(250); assert.equal((await one(a, 'sofa')).deg, deg, 'let go, it stays, and that was no press as well'); await button(a, 'Undo').click(); assert.equal((await one(a, 'sofa')).deg, was.deg); assert.equal(await button(a, 'Undo').getAttribute('aria-disabled'), 'true');
    await button(a, 'Turn left').click(); assert.equal((await one(a, 'sofa')).deg, 45, 'pressed, it is an eighth');
  }),
]);

const DAYLIGHT = { v: 1, look: 'daylight', shell: 'daylight', board: { is: 'sideboard', place: 'right', tint: 'oak' }, things: [], wall: [{ is: 'poster', at: [9, 14], tint: 'sun' }], ledge: [] }, panes = (a) => a.page.evaluate(() => window.__visit.world.doc.windows.map(({ is, side, at, size, tint }) => ({ is, side, at: [...at], size: [...size], tint }))), drawn = (a) => a.page.evaluate(() => { const { shell, doc } = window.__visit.world; return shell.theirs ? doc.windows : null; }), ups = { back: (x, y) => [x, y, 0], left: (x, y) => [0, y, 27.5 - x], right: (x, y) => [32.5, y, x] };
const kind = async (a, name) => { await a.page.locator('.deco-find').getByRole('button', { name, exact: true }).click(); await a.page.locator('.deco-tiles .deco-tile, .deco-tiles button').first().waitFor(); }, tile = (a, name) => a.page.locator('.deco-tiles').getByRole('button', { name, exact: true });
suite('windows', (it) => [
  it('one is added, comes in three sizes and its own colours, and is like the last of its kind then', async (t) => {
    const a = await decorate(t, WIDE); await kind(a, 'Windows'); await tile(a, 'Sash window').click(); const [q] = await panes(a); assert.equal(q.is, 'sash'); assert.equal(await clash(a), null); assert.equal(await chosen(a), 'Sash window'); assert.equal(await said(a), 'Sash window added');
    for (const name of ['Small', 'Large', 'Middle']) { await button(a, name).click(); assert.equal(await button(a, name).getAttribute('aria-pressed'), 'true'); assert.equal(await clash(a), null); } assert.equal(await button(a, 'Very large').count(), 0); assert.deepEqual((await panes(a))[0].size, q.size);
    await button(a, 'Small').click(); await a.page.locator('.deco-dots button').nth(2).click(); const [{ tint, size }] = await panes(a); assert.match(tint, /^#/); await button(a, 'Done with this').click(); await tile(a, 'Sash window').click(); const both = await panes(a); assert.deepEqual([both[1].tint, both[1].size, both[1].at[1]], [tint, size, both[0].at[1]]); assert.equal(await clash(a), null);
    await until(async () => (await a.saved()).windows?.length === 2); for (let i = 0; i < 7; i++) await button(a, 'Undo').click(); assert.deepEqual(await panes(a), []); await until(async () => !(await a.saved()).windows);
  }),
  it('round the corner with the mouse, and the hole, the frame and the light go along', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, windows: [{ is: 'sash', side: 'back', at: [24, 13], size: [8, 14] }] }), { mouse } = a.page, seen_ = () => a.page.evaluate(() => { const w = window.__visit.world, [q] = w.doc.windows; return { hit: w.windowAt(...w.eye.spot({ back: (x, y) => [x, y, 0], left: (x, y) => [0, y, 27.5 - x], right: (x, y) => [32.5, y, x] }[q.side](...q.at))) === q }; });
    await mouse.move(...await spot(a, 24, 13, 0)); await mouse.down(); const seen = new Set(); for (let i = 1; i <= 24; i++) { await mouse.move(...await spot(a, ...(i < 14 ? [24 - i * 1.9, 13, 0] : [0, 13, (i - 13) * 1.1]))); await a.page.waitForTimeout(25); seen.add((await panes(a))[0].side); assert.equal(await clash(a), null, `${i}`); }
    assert.deepEqual([...seen], ['back', 'left']); assert.ok((await seen_()).hit, 'it is seen where it is'); await mouse.up(); await a.page.waitForTimeout(80); assert.equal((await panes(a))[0].side, 'left'); await until(async () => (await a.saved()).windows[0].side === 'left');
    await mouse.move(...await spot(a, ...ups.left(...(await panes(a))[0].at))); await mouse.down(); await mouse.move(700, 300, { steps: 6 }); await a.page.keyboard.press('Escape'); await mouse.up(); assert.equal((await panes(a))[0].side, 'left', 'Escape puts it back'); await button(a, 'Undo').click(); assert.deepEqual((await panes(a))[0].at, [24, 13]);
  }),
  it('the arrows go round the corner when they are pressed once more', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, windows: [{ is: 'round', side: 'back', at: [7, 15], size: [8, 8] }] }), { keyboard } = a.page; await taps(a, await wall(a, 7, 15)); assert.equal(await chosen(a), 'Round window');
    await keyboard.press('Shift+ArrowLeft'); await keyboard.press('Shift+ArrowLeft'); assert.equal((await panes(a))[0].side, 'back'); assert.match(await said(a), /corner/); await keyboard.press('ArrowLeft'); assert.equal((await panes(a))[0].side, 'left'); await until(async () => /left wall/.test(await said(a))); assert.equal(await clash(a), null);
  }),
  it('what hangs in its way makes way while it is held, and comes back when it goes on', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, wall: [{ is: 'poster', at: [16, 14] }], windows: [{ is: 'sash', side: 'back', at: [26, 13], size: [8, 14] }] }), { mouse } = a.page, was = await one(a, 'poster'); await mouse.move(...await wall(a, 26, 13)); await mouse.down(); await mouse.move(...await wall(a, 16, 13), { steps: 10 }); await a.page.waitForTimeout(120);
    const there = await one(a, 'poster'); assert.notDeepEqual([there.side, there.at], [was.side, was.at]); assert.equal(await clash(a), null); await mouse.move(...await wall(a, 26, 13), { steps: 10 }); await a.page.waitForTimeout(120); assert.deepEqual((await one(a, 'poster')).at, was.at);
    await mouse.move(...await wall(a, 16, 13), { steps: 10 }); await a.page.waitForTimeout(120); await mouse.up(); await a.page.waitForTimeout(60); assert.match(await said(a), /made way/); assert.equal((await things(a)).length, 2); assert.equal(await clash(a), null); await button(a, 'Undo').click(); assert.deepEqual((await one(a, 'poster')).at, was.at); assert.deepEqual((await panes(a))[0].at, [26, 13], 'one step');
  }),
  it('by arrows and in other sizes it makes way as well, and comes back, though each is a step for Undo', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [], wall: [{ is: 'poster', at: [19, 14] }], windows: [{ is: 'sash', side: 'back', at: [11, 13], size: [6, 10] }] }), { keyboard } = a.page, was = await one(a, 'poster'), there = async () => { const p = await one(a, 'poster'); return p.side === was.side && `${p.at}` === `${was.at}`; }; await taps(a, await wall(a, 11, 13)); assert.equal(await chosen(a), 'Sash window');
    await button(a, 'Large').click(); await button(a, 'Small').click(); assert.ok(await there()); const seen = []; for (let i = 0; i < 34; i++) { await keyboard.press('ArrowRight'); assert.equal(await clash(a), null, `${i}`); seen.push(await there()); } assert.deepEqual(seen.filter((v, i) => v !== seen[i - 1]), [true, false, true], `${seen}`);
    assert.equal((await panes(a))[0].at[0], 28); await button(a, 'Undo').click(); assert.equal((await panes(a))[0].at[0], 27.5); for (let i = 0; i < 16; i++) await keyboard.press('ArrowLeft'); assert.ok(!await there()); await taps(a, await wall(a, 30, 22)); assert.equal(await a.page.locator('.deco-chosen').count(), 0); assert.ok(!await there(), 'it stays where it went once the window does');
  }),
  it('another one is as large, and like the skirting too', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [], shell: 'city', look: 'rain', windows: [{ is: 'plain', side: 'left', at: [12, 13], size: [8, 10] }, { is: 'plain', side: 'back', at: [24, 13], size: [10, 15.4], tint: '#c69c6d' }] }), tiles = a.page.locator('.deco-here'); await a.page.getByRole('button', { name: 'In this room' }).click();
    assert.equal(await tiles.locator('.deco-tile > b').count(), await tiles.count(), 'each has a dot of its colour'); await button(a, 'Another paned window, like the skirting').click(); { const { is, size, tint } = (await panes(a)).at(-1); assert.deepEqual([is, size, tint], ['plain', [8, 10], undefined]); }
  }),
  it('a smaller one is taken where only that fits', async (t) => {
    const b = await decorate(t, WIDE, { ...ROOM, things: [], windows: [['back', 16.25], ['left', 13.75], ['right', 13.75]].map(([side, x]) => ({ is: 'tall', side, at: [x, 11], size: [14, 20] })) }); await kind(b, 'Windows'); await tile(b, 'Tall window').click(); assert.deepEqual((await panes(b)).at(-1).size, [7, 20]); assert.equal(await said(b), 'Only a smaller tall window had room'); assert.equal(await clash(b), null);
  }),
  it('the light goes along with it, by mouse and by keys, and what is behind something is reached by a second tap', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, shell: 'daylight', look: 'daylight', windows: [{ is: 'plain', side: 'left', at: [9, 13], size: [10, 15.4] }] }), { mouse, keyboard } = a.page, lamps = () => a.page.evaluate(() => { const { key, fill } = window.__visit.world; return [key, fill].map((l) => l.position.toArray()); }), was = await lamps(); assert.ok(was[0][2] > 0);
    await mouse.move(...await spot(a, ...ups.left(9, 13))); await mouse.down(); const { at: [over] } = await one(a, 'sofa'); for (const x of [6, 12, over]) await mouse.move(...await wall(a, x, 13), { steps: 5 }); await a.page.waitForTimeout(50); await mouse.up(); assert.equal((await panes(a))[0].side, 'back'); await until(async () => (await lamps())[0][2] < 0); const [, sky] = await lamps(); await keyboard.press('Shift+ArrowRight'); await until(async () => Math.abs((await lamps())[1][0] - sky[0] - 2.5) < 0.02);
    await keyboard.press('Shift+ArrowLeft'); await button(a, 'Done with this').click(); const low = await wall(a, (await panes(a))[0].at[0], 6); const met = []; for (let i = 0; i < 4; i++) { await taps(a, low); met.push(await chosen(a)); } assert.deepEqual(met, ['Sofa', 'Sideboard', 'Paned window', 'Sofa']);
  }),
  it('the one a light comes with stays as it is until it is taken, and Undo brings that one back', async (t) => {
    const a = await decorate(t, WIDE, DAYLIGHT), { mouse } = a.page, was = JSON.stringify(await a.saved()), [q] = await panes(a); assert.equal(await drawn(a), null, 'it is still that of the light'); await taps(a, await spot(a, ...ups.left(...q.at))); assert.equal(await chosen(a), 'Paned window'); assert.equal(await drawn(a), null, 'looking at it changes nothing');
    const from = await spot(a, ...ups.left(...q.at)); await mouse.move(...from); await mouse.down(); await mouse.move(from[0] + 260, from[1], { steps: 12 }); await a.page.waitForTimeout(80); await mouse.up(); await until(async () => (await a.saved()).windows?.length === 1); assert.equal((await drawn(a)).length, 1); assert.equal(await clash(a), null);
    await button(a, 'Undo').click(); assert.equal(await drawn(a), null); await until(async () => JSON.stringify(await a.saved()) === was); await taps(a, await spot(a, ...ups.left(...q.at))); await button(a, 'Remove').click(); assert.deepEqual(await drawn(a), []); await until(async () => (await a.saved()).windows?.length === 0); await button(a, 'Undo').click(); await until(async () => JSON.stringify(await a.saved()) === was);
  }),
  it('there are six at most, and all of them are among what is in the room', async (t) => {
    const a = await decorate(t, WIDE, { ...ROOM, things: [], windows: ['back', 'back', 'left', 'left', 'right'].map((side, i) => ({ is: 'round', side, at: [i % 2 ? 7 : 21, 15], size: [6, 6] })) }); await kind(a, 'Windows'); await tile(a, 'Round window').click(); assert.equal((await panes(a)).length, 6); assert.equal(await clash(a), null); await button(a, 'Done with this').click();
    await tile(a, 'Sash window').click(); assert.equal((await panes(a)).length, 6); assert.match(await said(a), /six|6/i); await a.page.getByRole('button', { name: 'In this room' }).click(); assert.equal(await a.page.locator('.deco-tiles').getByRole('button', { name: /^Round window/ }).count(), 6);
  }),
]);
