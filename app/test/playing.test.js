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
    await page.click('#store-close'); await a.closed(); await become(a, 'running');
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
]);
