// Furnishing the sideboard from close by, in the app itself. What is kept free there is in lane.test.js, and where a thing may stand in places.test.js.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { until } from './steps.js';

const ROOM = { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'walnut', exact: [22, 11, 30] }, things: [], wall: [], ledge: [], more: [{ is: 'sofa', exact: [4.9, 17.5, 90], tint: 'petrol' }], finish: { needs: 2 } }, WIDE = { width: 1280, height: 820 }, PHONE = { width: 390, height: 844 };
const button = (a, name) => a.page.getByRole('button', { name, exact: true }), said = (a) => a.page.locator('.deco-say').textContent(), clash = (a) => a.page.evaluate(async () => (await import('/src/lounge/doc.js')).firstTrouble(window.__visit.world.doc));
// What stands on the sideboard, as seen from the middle of it: to the right and to the front, and how it is turned against it.
const there = (a) => a.page.evaluate(() => { const { world: w } = window.__visit, { board, things } = w.doc; return things.filter((t) => t.is !== 'sofa').map((t) => { const [u, v] = w.onBoard({ x: t.at[0] - 16.25, z: t.at[1] - 13.75 }); return { is: t.is, u, v, deg: (t.deg - board.deg + 360) % 360 }; }); }), one = async (a, is) => (await there(a)).find((t) => t.is === is);
const spot = (a, u, v, up = 0) => a.page.evaluate(([u, v, up]) => { const w = window.__visit.world, { board: b } = w.doc, a = b.deg * Math.PI / 180, r = document.querySelector('.deco-floor').getBoundingClientRect(), [x, y] = w.eye.spot([b.at[0] + u * Math.cos(a) + v * Math.sin(a), 6.3 + up, b.at[1] - u * Math.sin(a) + v * Math.cos(a)]); return [x + r.left, y + r.top]; }, [u, v, up]);
const still = async (a) => { let was; await until(async () => { const now = `${await a.page.evaluate(() => { const w = window.__visit.world; return [w.close, ...w.eye.spot([16, 6, 14]), document.querySelector('.deco-floor')?.getBoundingClientRect().height]; })}`, same = now === was; was = now; await a.page.waitForTimeout(120); return same; }); };
const near = (a) => a.page.evaluate(() => window.__visit.world.close), add = async (a, name) => { const n = (await there(a)).length; await a.page.locator('.deco-tiles').getByRole('button', { name, exact: true }).first().click(); await until(async () => (await there(a)).length === n + 1); await still(a); };
async function room({ s, on }, viewport, discs) {
  const who = await s.member('Ada'), ask = s.call.as(who); await ask('/api/profile', { method: 'PATCH', body: { seen: true } }); for (const id of discs) await ask('/api/shelf', { method: 'POST', body: { id } }); const r = await ask('/api/profile/room', { method: 'PUT', body: ROOM }); assert.ok(r.status < 300, r.data?.error);
  const a = await on({ as: who, at: '/people/ada/room', viewport }); a.page.setDefaultTimeout(40_000); a.saved = () => ask('/api/people/ada').then((r) => r.data.room); await a.page.waitForFunction(() => document.body.dataset.lounge === 'room'); assert.equal(await clash(a), null, 'the room is in order'); return a;
}

suite('decorating from close by', (it) => [
  it('by the line of the sideboard and back: small things are added beside the player, dragged, moved with the keys and turned, and stay on it', async (t) => {
    const a = await room(t, WIDE, []), { page } = a, { keyboard, mouse } = page; await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').first().waitFor(); await still(a);
    const drag = async (from, to) => { await mouse.move(...from); await mouse.down(); await mouse.move(...to, { steps: 10 }); await page.waitForTimeout(60); await mouse.up(); await page.waitForTimeout(60); };
    await mouse.click(...await spot(a, -3, 2.3, -2)); assert.equal(await page.locator('.deco-chosen b').textContent(), 'Sideboard'); await button(a, 'Look from close by').click(); await still(a); assert.equal(await near(a), 1, 'also without any discs');
    assert.equal(await page.locator('.deco-tiles').getByRole('button', { name: 'Sofa', exact: true }).count(), 0, 'only what can stand here');
    await add(a, 'Duck with headphones'); let d = await one(a, 'duck'); assert.ok(Math.abs(d.u - 1.95) < 0.05 && Math.abs(d.v - 0.9) < 0.05, JSON.stringify(d)); assert.equal(d.deg, 0, 'it looks where the sideboard does'); assert.match(await said(a), /on the sideboard/);
    await keyboard.press('ArrowRight'); let e = await one(a, 'duck'); assert.ok(Math.abs(e.u - d.u - 0.1) < 0.02 && Math.abs(e.v - d.v) < 0.02, 'to the right as one sees it'); await keyboard.press('Shift+ArrowDown'); e = await one(a, 'duck'); assert.ok(Math.abs(e.v - d.v - 0.5) < 0.03); await until(async () => await said(a) === 'On the sideboard, to the right of the player');
    await keyboard.press('r'); assert.equal((await one(a, 'duck')).deg, 315, 'an eighth, as seen from the sideboard');
    await drag(await spot(a, e.u, e.v, 0.3), await spot(a, -2.4, 1.2, 0.3)); d = await one(a, 'duck'); assert.ok(Math.abs(d.u + 2.4) < 0.2 && Math.abs(d.v - 1.2) < 0.2, JSON.stringify(d)); assert.equal(await clash(a), null);
    await drag(await spot(a, d.u, d.v, 0.3), [640, 20]); d = await one(a, 'duck'); assert.ok(Math.abs(d.u) < 7.7 && Math.abs(d.v) < 2.35, `it can’t get off it: ${JSON.stringify(d)}`); assert.equal(await clash(a), null);
    await keyboard.press('Escape'); assert.equal(await page.locator('.deco-chosen').count(), 0); const along = () => page.evaluate(() => window.__visit.world.aim.along); await drag(await spot(a, 0, 2.2), await spot(a, -1, 2.2)); assert.ok(await along() > 0.7, 'the wood takes one along');
    await keyboard.press('Escape'); await still(a); assert.equal(await near(a), 0); assert.equal(await along(), 0); assert.equal(await page.locator('.deco').count(), 1, 'one step back is the room, and still Decorate'); await until(async () => (await a.saved()).things.concat((await a.saved()).more ?? []).some((t) => t.is === 'duck'));
    await keyboard.press('Escape'); await page.locator('.deco').waitFor({ state: 'detached' });
  }),
  it('“Decorate” pressed while one is close stays close, and so does Done; what is large leads back into the room', async (t) => {
    const a = await room(t, WIDE, ['MPREb_okcomp']), { page } = a; await button(a, 'Look through your discs').click(); await page.locator('.front').waitFor(); await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').first().waitFor(); await still(a); assert.equal(await near(a), 1);
    await add(a, 'Tin robot'); await button(a, 'Done').click(); await page.locator('.front').waitFor(); assert.equal(await near(a), 1);
    await button(a, 'Decorate').click(); await page.locator('.deco-tabs').waitFor(); await button(a, 'In this room').click(); await page.locator('.deco-tiles').getByRole('button', { name: /^Tin robot/ }).click(); await still(a); assert.equal(await near(a), 1); await page.keyboard.press('Escape');
    await page.locator('.deco-tiles').getByRole('button', { name: /^Sofa/ }).click(); await still(a); assert.equal(await near(a), 0); assert.equal(await page.locator('.deco-chosen b').textContent(), 'Sofa');
    await page.keyboard.press('Escape'); await page.locator('.deco-tiles').getByRole('button', { name: /^Tin robot/ }).click(); await button(a, 'Look from close by').click(); await still(a); assert.equal(await page.locator('.deco-chosen b').textContent(), 'Tin robot', 'it stays chosen'); await button(a, 'Back to the room').click(); await still(a); assert.equal(await near(a), 0);
  }),
  it('with a finger on a phone: Move and a tap, the four arrows, and the wood is drawn along', async (t) => {
    const a = await room(t, PHONE, []), { page } = a, c = await a.context.newCDPSession(page), send = (type, ...at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ id, x, y })) }), tap = async (at) => { await send('touchStart', at); await send('touchEnd'); await page.waitForTimeout(60); };
    await button(a, 'Decorate').click(); await page.locator('.deco-tiles button').first().waitFor(); await still(a); await tap(await spot(a, -3, 2.3, -2)); await button(a, 'Look from close by').click(); await still(a); await add(a, 'Snow globe');
    await button(a, 'Move').click(); await tap(await spot(a, 0.3, 2)); let g = await one(a, 'snowglobe'); assert.ok(Math.abs(g.u - 1.9) < 0.1, `it’s too high for before the player: ${JSON.stringify(g)}`); await tap(await spot(a, 2.3, 1.7)); g = await one(a, 'snowglobe'); assert.ok(Math.abs(g.u - 2.3) < 0.2 && Math.abs(g.v - 1.7) < 0.2, JSON.stringify(g)); await button(a, 'To the left').click(); assert.ok(Math.abs((await one(a, 'snowglobe')).u - g.u + 0.1) < 0.03);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); const from = await spot(a, 0, 2.2); await send('touchStart', from); for (let i = 1; i < 6; i++) await send('touchMove', [from[0] + i * 20, from[1]]); await send('touchEnd'); assert.ok(await page.evaluate(() => window.__visit.world.aim.along) < -0.3);
    for (const name of ['Back to the room', 'Undo', 'Redo', 'Done']) { const r = await button(a, name).boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= 390 && r.height >= 40, name); } await button(a, 'Back to the room').click(); await still(a); assert.equal(await near(a), 0);
  }),
]);
