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
    for (const name of ['Rocket', 'Pocket radio']) { await add(name); const { on, n } = await page.evaluate(async () => { const { topOver } = await import('/src/lounge/doc.js'), { doc } = window.__visit.world, t = doc.things.filter((t) => !t.side).at(-1); return { on: topOver(doc, t.at)?.is, n: doc.things.length }; }); assert.ok(on, `${name}: ${JSON.stringify((await things(a)).at(-1))}`); assert.ok(n > 2); assert.equal(await clash(a), null); await taps(a, await spot(a, table.at[0], 0.6, table.at[1] + 3.2)); if (!await page.locator('.deco-chosen').count()) await taps(a, await spot(a, table.at[0], 3.4, table.at[1])); }
    const n = (await things(a)).length; await page.evaluate(() => { /* both on this one */ const { doc } = window.__visit.world, [t] = doc.things.filter((t) => t.is === 'lowtable'); doc.things.slice(2).forEach((o, i) => { o.at = [t.at[0] + (i ? 2 : -2), t.at[1]]; }); window.__visit.world.place(); });
    await button(a, 'Done with this').click(); await page.getByRole('button', { name: 'In this room' }).click(); await page.locator('.deco-tiles').getByRole('button', { name: /^Low table/ }).click(); const on = page.getByRole('group', { name: 'On it' }); assert.equal(await on.getByRole('button').count(), 2);
    await button(a, 'Remove').click(); assert.equal((await things(a)).length, n - 3); assert.equal(await said(a), 'The low table and 2 things on it are gone. Undo brings them back.'); await button(a, 'Undo').click(); assert.equal((await things(a)).length, n);
  }),
  it('shows the last room that was good when one is done with a change that couldn’t be saved', async (t) => {
    const a = await decorate(t, WIDE), { page } = a, was = await one(a, 'sofa'); await taps(a, await spot(a, was.at[0], 3, was.at[1])); await page.evaluate(() => { window.__visit.world.doc.board.tint = 'nothing'; }); await page.keyboard.press('ArrowRight'); await page.getByText('That last change can’t be saved.').first().waitFor();
    await page.locator('.deco-done').click(); await button(a, 'Decorate').waitFor(); await until(async () => `${(await one(a, 'sofa')).at}` === `${was.at}`);
  }),
]);
