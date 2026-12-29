// What plays, over the shelf, and the way back to the player from there.
import assert from 'node:assert/strict';
import { contrast, mix } from '../src/lib/colour.ts';
import { suite } from './device.js';
import { pause, until } from './steps.js';

const TITLE = 'Everything In Its Right Place';
const start = async (a) => { await a.page.click('#load'); await a.view('playing'); await a.playing(); await a.page.click('#back'); await a.view('browse'); };
const pill = (a, how) => a.page.getByRole('button', { name: `${TITLE}, ${how}. Back to player`, exact: true });
const notes = (a) => a.page.evaluate(() => [...document.querySelectorAll('.notes span svg')].flatMap((n) => n.getAnimations().map((m) => m.playState)));
const become = (a, state) => until(async () => { const now = await notes(a); return now.length === 3 && now.every((n) => n === state); });
const alone = (a) => a.page.evaluate(() => +getComputedStyle(document.querySelector('.notes > svg')).opacity);

suite('what plays, over the shelf', (it) => [
  it('it is a button that says what plays and leads back to the player, with the keyboard too', async ({ s, on }) => {
    s.yt.lasting(600);
    const a = await on({ as: await s.member('Ada') }), { page } = a;
    assert.equal(await page.locator('#mini').isVisible(), false, 'nothing is in the player');
    await start(a); await pill(a, 'playing').waitFor();
    assert.equal(await page.locator('.called').textContent(), TITLE); assert.match(await page.locator('#mini img').getAttribute('src'), /kid-a/);
    await pill(a, 'playing').click(); await a.view('playing'); await pause(a); await page.click('#back'); await a.view('browse');
    await pill(a, 'paused').focus(); assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).borderRadius), '20px', 'it keeps its shape');
    await page.keyboard.press('Enter'); await a.view('playing');
  }),
  it('notes drift up from it while something is heard and somebody sees them', async ({ s, on }) => {
    s.yt.lasting(600);
    const a = await on({ as: await s.member('Ada'), calm: false }), { page } = a;
    await start(a); await become(a, 'running'); await until(async () => await alone(a) === 0);
    await page.locator('.top').getByRole('link', { name: 'Collection' }).click(); await become(a, 'paused');
    await page.click('#store-home'); await a.closed(); await become(a, 'running');
    await page.click('#mini'); await a.view('playing'); await become(a, 'paused'); await pause(a);
    await page.click('#back'); await a.view('browse'); await become(a, 'paused'); await until(async () => await alone(a) === 0.5);
  }),
  it('for who doesn’t like to see things move there is one that lies still, and is fainter once it is paused', async ({ s, on }) => {
    s.yt.lasting(600);
    const a = await on({ as: await s.member('Ada') });
    await start(a); assert.deepEqual([await notes(a), await alone(a)], [[], 1]);
    await a.page.click('#mini'); await a.view('playing'); await pause(a); await a.page.click('#back'); await a.view('browse'); assert.equal(await alone(a), 0.5);
  }),
  it('it is never harder to read on than the room, in every look and beside every record, and what is said over the room can be read', async ({ s, on }) => {
    const { page } = await on({ as: await s.member('Ada') });
    const all = await page.evaluate(async () => {
      const [{ worn }, { THEME_IDS, readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]), root = getComputedStyle(document.documentElement), out = [];
      for (const id of THEME_IDS) for (const record of [null, '#000000', '#ffffff', '#ff0000', '#0000ff', '#ffff00', '#808080', '#7f97ad']) { worn.set({ look: readLook(id), record }); out.push([`${id} with ${record}`, ...['--room', '--ink', '--lift', '--on-ink'].map((n) => root.getPropertyValue(n).trim().replace(/^#fff$/, '#ffffff'))]); }
      return out;
    });
    assert.equal(all.length, 72);
    for (const [name, room, ink, lift, onInk] of all) { const on = contrast(mix(lift, room, 0.3), ink), said = contrast(ink, onInk); assert.ok(on >= 4.5 && on >= contrast(room, ink), `${name}: ${on.toFixed(2)}`); assert.ok(said >= 4.5, `a message over ${name}: ${said.toFixed(2)}`); }
  }),
  it('goes along the bottom of the pages, but not into a room or where there is sound of its own', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, dock = page.locator('.dock'), go = (to) => page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to);
    await go('/collection'); await page.locator('.grid .tile').first().waitFor(); assert.equal(await dock.count(), 0, 'nothing plays yet');
    await go('/'); await a.closed(); await page.click('#load'); await a.view('playing'); await a.playing(); await go('/collection'); await dock.waitFor();
    assert.equal(await dock.locator('strong').textContent(), await a.title()); assert.equal(await dock.locator('small').textContent(), 'Radiohead');
    await dock.getByRole('button', { name: 'Pause' }).click(); await page.waitForFunction(() => !__cd.deck.playing); await dock.getByRole('button', { name: 'Play', exact: true }).click(); await a.playing();
    await dock.getByRole('button', { name: 'Next track' }).click(); await page.waitForFunction(() => __cd.S.track === 1); assert.equal(await dock.locator('strong').textContent(), await a.title());
    await dock.getByRole('slider', { name: 'Volume' }).fill('0.3'); assert.equal(await page.evaluate(() => document.querySelector('#vol').value), '0.3');
    // the last disc on the page can be scrolled out from under it
    await page.evaluate(() => { const el = document.querySelector('#store'); el.scrollTop = el.scrollHeight; }); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.grid li')].at(-1).getBoundingClientRect().bottom < document.querySelector('.dock').getBoundingClientRect().top));
    for (const to of ['/store/feed', '/people/ada/room']) { await go(to); await dock.waitFor({ state: 'detached' }); } await go('/store'); await dock.waitFor();
    await dock.locator('.dock-now').click(); await a.closed(); assert.equal(await page.evaluate(() => document.body.dataset.view), 'playing');
    await page.click('#back'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy); await go('/collection'); await dock.locator('.dock-now').click(); await a.closed(); await a.view('playing'); // also from the shelf
  }),
  it('the bar on the pages has a heart for the song, and the song can be moved along in it, also where there is little room', async ({ s, on }) => {
    s.yt.lasting(200); const ada = await s.member('Ada');
    const a = await on({ as: ada }), { page } = a, dock = page.locator('.dock'), bar = dock.getByRole('slider', { name: 'Position in track' }), at = () => page.evaluate(() => __cd.deck.el.currentTime);
    const near = (t, off = 4) => until(async () => Math.abs((await at()) - t) < off);
    await page.click('#load'); await a.view('playing'); await a.playing(); await page.evaluate(() => { history.pushState({}, '', '/collection'); dispatchEvent(new PopStateEvent('popstate')); }); await dock.waitFor();
    const heart = dock.locator('.love'); assert.equal(await heart.getAttribute('aria-pressed'), 'false'); await heart.click();
    await until(async () => (await s.call.as(ada)('/api/loved')).data.songs?.length === 1 || (await heart.getAttribute('aria-pressed')) === 'true'); assert.equal(await page.evaluate(() => document.querySelector('#t-heart').getAttribute('aria-pressed')), 'true', 'as beside the player');
    // with a mouse, along the upper edge
    await until(() => page.evaluate(() => __cd.deck.el.duration > 190)); let box = await bar.boundingBox(); assert.ok(box.height >= 24, `${box.height} px to take it by`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await near(100); assert.match(await bar.getAttribute('aria-valuetext'), /^1:4\d of 3:20$/); assert.equal(await page.evaluate(() => new URL(location).pathname), '/collection', 'and it stays on the page');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 4, box.y); await page.waitForTimeout(100); assert.ok(await at() > 90, 'it goes there once it is let go'); await page.mouse.up(); await near(50);
    // one right after the other, on a device so busy that whatever was put off comes in the middle of the second
    await page.evaluate(() => { window.soon = setTimeout; window.setTimeout = (job, ms = 0, ...all) => soon(job, ms + 400, ...all); });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 4, box.y); await page.waitForTimeout(900); await page.mouse.up(); await page.evaluate(() => { window.setTimeout = soon; }); await near(50);
    // let go where it was taken up it goes along with the song again
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.6, box.y + 4); await page.mouse.up(); await near(120); const was = await bar.inputValue();
    await page.mouse.move(box.x + (box.width - 14) * (+was / 1000) + 7, box.y + box.height / 2); await page.mouse.down(); await page.mouse.up(); await until(async () => +(await bar.inputValue()) > +was + 3);
    // by keys in steps of five seconds, or of ten
    await page.click('.dock [aria-label=Pause]'); await page.waitForFunction(() => !__cd.deck.playing); let now = await at(); await bar.focus();
    await page.keyboard.press('ArrowRight'); await near(now + 5, 0.5); await page.keyboard.press('Shift+ArrowLeft'); await near(now - 5, 0.5);
    await bar.evaluate((el) => { for (let n = 0; n < 5; n++) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); }); await near(now + 20, 0.5); // faster than a picture is drawn
    for (const [width, height] of [[1280, 820], [380, 700], [320, 600]]) {
      await page.setViewportSize({ width, height });
      const over = await dock.evaluate((d) => { const all = [...d.querySelectorAll('button')].map((b) => [b, b.getBoundingClientRect()]).filter(([, r]) => r.width); return { inside: all.every(([, r]) => r.left >= 0 && r.right <= innerWidth), apart: all.every(([, r], n) => !n || r.left >= all[n - 1][1].right - 0.5), names: all.map(([b]) => b.ariaLabel ?? b.title), title: d.querySelector('strong').getBoundingClientRect().width, edge: ((b, i) => Math.abs((i.top + i.bottom) / 2 - b.top) < 2 && i.width === innerWidth)(d.getBoundingClientRect(), d.querySelector('.scrub input').getBoundingClientRect()) }; });
      assert.ok(over.inside && over.apart && over.edge && over.title > 60, `${width}: ${JSON.stringify(over)}`); assert.equal(over.names.length, width > 760 ? 5 : 4, `${over.names}`);
    }
    // a finger takes it along as well
    await page.setViewportSize({ width: 390, height: 844 }); const client = await a.context.newCDPSession(page); await client.send('Emulation.setTouchEmulationEnabled', { enabled: true }); box = await bar.boundingBox();
    const y = box.y + box.height / 2, touch = (type, ...x) => client.send('Input.dispatchTouchEvent', { type, touchPoints: x.map((x) => ({ x, y })) });
    await touch('touchStart', box.x + box.width * 0.5); for (const part of [0.6, 0.7, 0.8, 0.9]) await touch('touchMove', box.x + box.width * part); await touch('touchEnd'); await near(180);
    await dock.locator('.dock-now').click(); await a.closed(); assert.equal(await page.evaluate(() => document.body.dataset.view), 'playing', 'the rest of it still leads to the player');
  }),
]);
