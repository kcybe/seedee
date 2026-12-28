// The way back from the pages: the arrow in the bar and Escape, which do the same, and the name beside the arrow, which goes home. Out of a room it is in room.test.js.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { me, own, signIn } from './steps.js';

const ways = ({ page }) => [() => page.click('#store-back'), () => page.keyboard.press('Escape')], out = async (a) => { await a.closed(); await a.at('/'); };
const store = (a) => a.page.locator('.faces').first().waitFor(), album = (a) => a.page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).waitFor(), artist = (a) => a.page.getByRole('heading', { name: 'Singles and EPs' }).waitFor();
const deep = async (a) => { const { page } = a; await page.click('.top >> text=Collection'); await a.at('/collection'); await page.click('.tabs >> text=Store'); await page.getByRole('link', { name: 'OK Computer' }).first().click(); await album(a); await page.locator('.album').getByRole('link', { name: 'Radiohead' }).click(); await artist(a); };

suite('the way back', (it) => [
  it('is one step, by the arrow as by Escape, and from the first page to the shelf', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a;
    for (const step of ways(a)) {
      await deep(a);
      await step(); await a.at('/album/MPREb_okcomp'); await album(a); await step(); await a.at('/store'); await store(a); await step(); await a.at('/collection'); await page.locator('.head h1').waitFor(); await step(); await out(a);
      for (const to of ['Collection', 'Store']) { await page.click(`.top >> text=${to}`); await a.at(`/${to.toLowerCase()}`); assert.equal(await page.locator('#store-back').isVisible(), true); await step(); await out(a); }
      await own(a, 'Settings'); await a.at('/settings'); await step(); await out(a); // and not to the store, where nobody was
    }
  }),
  it('straight home is by the name, from wherever that is', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a, home = page.getByRole('link', { name: 'Seedee, home', exact: true });
    await deep(a); await home.click(); await out(a); assert.equal(await page.evaluate(() => document.activeElement.id), 'browse');
    await own(a, 'Settings'); await a.at('/settings'); await page.waitForFunction(() => document.activeElement.id === 'page'); /* a new page takes the keyboard once it has come */ await page.locator('#store-back').focus(); await page.keyboard.press('Tab'); assert.equal(await home.evaluate((b) => b === document.activeElement && getComputedStyle(b).outlineStyle), 'solid'); await page.keyboard.press('Enter'); await out(a);
    await own(a, 'Settings'); await a.at('/settings'); await page.click('#store-back'); await out(a); // what is behind the shelf by now doesn't come back
  }),
  it('from an address that was opened by itself is the shelf', async ({ s, on }) => {
    const ada = await s.member('Ada');
    for (const at of ['/settings', '/album/MPREb_okcomp', '/store']) { const a = await on({ as: ada, at }); await ways(a)[at === '/store' ? 1 : 0](); await out(a); await a.context.close(); }
  }),
  it('is still known after a reload in the middle of it', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a; await deep(a);
    await page.reload(); await artist(a); await page.click('#store-back'); await a.at('/album/MPREb_okcomp'); await album(a);
    await page.reload(); await album(a); await page.keyboard.press('Escape'); await a.at('/store'); await store(a); await page.click('#store-back'); await a.at('/collection'); await page.click('#store-back'); await out(a);
  }),
  it('from a search begun on the shelf is the shelf, and from one on a page that page', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a, { keyboard } = page, found = page.locator('#page :is(.tile, .face)').first(), field = () => page.evaluate(() => [document.activeElement.id, document.querySelector('#find').value]);
    for (const step of ways(a)) {
      await keyboard.press('/'); await a.at('/store'); await keyboard.type('radiohead'); await a.at('/search?q=radiohead'); await found.waitFor(); await step(); await out(a);
      await keyboard.press('Control+k'); await a.at('/store'); assert.deepEqual(await field(), ['find', '']); await step(); await out(a); // nothing was asked
      await keyboard.press('/'); await keyboard.type('radio'); await a.at('/search?q=radio'); await page.fill('#find', ''); await a.at('/store'); await page.fill('#find', 'kid'); await a.at('/search?q=kid'); await step(); await out(a);
      await page.click('.top >> text=Store'); await store(a); await page.fill('#find', 'radiohead'); await a.at('/search?q=radiohead'); await step(); await a.at('/store'); await page.waitForFunction(() => !document.querySelector('#find').value);
      await page.fill('#find', 'radiohead'); await a.at('/search?q=radiohead'); await page.fill('#find', ''); await a.at('/store'); await store(a); await step(); await out(a); // the store is there twice in a row, which is one step
      await page.click('.top >> text=Store'); await store(a); for (const q of ['radiohead', 'kid', 'radio']) { await page.fill('#find', q); await a.at(`/search?q=${q}`); await page.fill('#find', ''); await a.at('/store'); } await store(a); await step(); await out(a); // or four times
    }
    await keyboard.press('/'); await a.at('/store'); await keyboard.type('rad'); await keyboard.press('Escape'); await out(a); await page.waitForTimeout(300); await out(a); assert.equal(await page.inputValue('#find'), ''); // sooner than it was looked up, so it isn't any more
    await keyboard.press('/'); await a.at('/store'); assert.equal(await page.evaluate(() => { const f = document.querySelector('#find'); f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true })); return document.activeElement === f; }), true, 'it only ends what is being put together'); await a.at('/store');
  }),
  it('doesn’t lead to where one signed in, nor to the same page once more', async ({ on }) => {
    const a = await on(), { page } = a, email = 'grace@example.com', password = 'nanoseconds';
    await page.click('.top >> text=Store'); await page.getByRole('button', { name: 'Add OK Computer to your collection' }).click(); await page.getByText('OK Computer goes on your shelf right after.').waitFor();
    if (await page.getByLabel('Name').count() === 0) await page.getByRole('link', { name: 'Create an account' }).click();
    await page.getByLabel('Name').fill('Grace'); await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password); await page.getByRole('button', { name: 'Create account' }).click();
    await a.at('/store'); await page.getByText('OK Computer is on your shelf').waitFor(); await page.click('#store-back'); await out(a); // the store is there from before that as well
    await own(a, 'Sign out'); await signIn(a, { email, password }); await me(a).waitFor(); await out(a); await own(a, 'Settings'); await a.at('/settings'); await page.keyboard.press('Escape'); await out(a);
    await own(a, 'Sign out'); await page.getByRole('link', { name: 'Sign in' }).waitFor(); await page.click('.top >> text=Store'); await page.waitForURL('**/sign-in?next=%2Fstore'); // it is only for who has an account by now
    await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password); await page.locator('.auth').getByRole('button', { name: 'Sign in' }).click(); await a.at('/store'); await store(a); await page.keyboard.press('Escape'); await out(a);
    for (const step of ways(a)) { // and when the form is behind it twice
      await own(a, 'Sign out'); await page.getByRole('link', { name: 'Sign in' }).click(); await a.at('/sign-in'); await page.click('.tabs >> text=Store'); await page.waitForURL('**/sign-in?next=%2Fstore');
      await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password); await page.locator('.auth').getByRole('button', { name: 'Sign in' }).click(); await a.at('/store'); await store(a); await step(); await out(a);
    }
  }),
  it('is one step for a key that is held and for a phone’s own Back', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a, { keyboard } = page, cancel = (on, bubbles = false) => page.evaluate(([on, bubbles]) => document.querySelector(on).dispatchEvent(new Event('cancel', { cancelable: true, bubbles })), [on, bubbles]);
    await deep(a); for (let i = 0; i < 6; i++) await keyboard.down('Escape'); await keyboard.up('Escape'); await a.at('/album/MPREb_okcomp'); await album(a); await page.waitForTimeout(300); await a.at('/album/MPREb_okcomp');
    assert.equal(await cancel('#store'), false, 'the sheet stays open'); await a.at('/store'); await store(a);
    await page.click('.tabs >> text=Collection'); await page.locator('input[type=file]').first().waitFor({ state: 'attached' }); await cancel('input[type=file]', true); await page.waitForTimeout(300); await a.at('/collection'); // no file was chosen after all
    // where the browser shuts it whatever the page says, it ends at the shelf
    await page.evaluate(() => document.querySelector('#store').close()); await out(a);
  }),
  it('begins after what is open over the page', async ({ s, on }) => {
    const ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { handle: 'ada' } }); const a = await on({ as: ada }), { page } = a, { keyboard } = page, stays = async (at) => { await page.waitForTimeout(250); assert.equal(new URL(page.url()).pathname, at); assert.equal(await page.evaluate(() => document.querySelector('#store').open), true); };
    await page.click('.top >> text=Store'); await page.getByRole('link', { name: 'OK Computer' }).first().click(); await album(a);
    for (const opener of ['.list .queue', '.list .add:not(.queue)']) for (const lost of [false, true]) {
      await page.locator(opener).first().click(); await page.locator('.pop[open]').waitFor(); if (lost) await page.evaluate(() => document.activeElement.blur()); // the key comes from nowhere then
      await keyboard.press('Escape'); await page.locator('.pop').waitFor({ state: 'detached' }); await stays('/album/MPREb_okcomp');
    }
    await own(a, 'Profile'); await a.at('/people/ada'); const details = page.getByRole('dialog', { name: 'Profile details' });
    for (const lost of [false, true]) { await page.getByRole('button', { name: 'Edit', exact: true }).click(); await details.waitFor(); if (lost) await page.evaluate(() => document.activeElement.blur()); await keyboard.press('Escape'); await details.waitFor({ state: 'detached' }); await stays('/people/ada'); }
    await me(a).click(); await page.locator('.mine').waitFor(); await keyboard.press('Escape'); await page.locator('.mine').waitFor({ state: 'detached' }); await stays('/people/ada');
    await keyboard.press('Escape'); await a.at('/album/MPREb_okcomp'); await album(a); await page.click('#store-back'); await a.at('/store');
  }),
  it('and all else in the bar is in the same place on every page', async ({ s, on }) => {
    const ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { handle: 'ada' } }); const a = await on({ as: ada, at: '/collection' }), { page } = a, go = (to) => page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to);
    const parts = () => page.evaluate(() => Object.fromEntries(['#store-back', '#store-home', '.bar .find', '.bar .tabs', '.bar .me'].map((q) => { const { left, top, right, bottom } = document.querySelector(q).getBoundingClientRect(); return [q, [left, top, right, bottom].map(Math.round)]; }))), all = {};
    const pages = [['/collection', '.head h1'], ['/store', '.faces'], ['/album/MPREb_okcomp', '.album .list li'], ['/settings', '.settings'], ['/people/ada', '.person h1'], ['/search?q=radiohead', '#page :is(.tile, .face)']];
    for (const [to, there] of pages) { await go(to); await a.at(to); await page.locator(there).first().waitFor(); for (const width of [1280, 960, 780, 390, 360, 320]) { await page.setViewportSize({ width, height: 740 }); (all[width] ??= []).push(await parts()); } }
    for (const [width, seen] of Object.entries(all)) {
      for (const [i, now] of seen.entries()) assert.deepEqual(now, seen[0], `${width} px, ${pages[i][0]}`);
      const { '#store-back': arrow, '#store-home': name, '.bar .find': find, '.bar .tabs': tabs, '.bar .me': own } = seen[0], row = width > 760 ? [arrow, name, find, tabs, own] : [arrow, name, tabs, own];
      if (width >= 360) for (const [i, part] of row.slice(1).entries()) assert.ok(part[0] >= row[i][2], `${width} px: something touches, ${JSON.stringify(seen[0])}`);
      for (const [l, t, r, b] of [arrow, name]) assert.ok(r - l >= 40 && b - t >= 40, `${width} px: large enough to press`); assert.ok(own[2] <= width && arrow[0] >= 0);
      if (width <= 760) assert.ok(find[1] >= tabs[3]);
    }
    assert.deepEqual(await page.evaluate(() => { const f = document.querySelector('#find'), g = document.createElement('canvas').getContext('2d'); f.value = ''; g.font = getComputedStyle(f).font; return f.clientWidth > g.measureText(f.placeholder).width; }), true);
  }),
]);
