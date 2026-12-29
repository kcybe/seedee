// The menu of one's own picture, somebody's page, and people in the search.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { home, suite } from './device.js';
import { back, cable, collection, gone, me, own, press, line, there, until } from './steps.js';

const PICTURE = path.join(import.meta.dirname, '../public/art/kid-a.jpg'), day = '2026-01-05', [kidA] = JSON.parse(readFileSync(path.join(import.meta.dirname, '../../server/resources/starter.json'), 'utf8'));
const post = (body, method = 'POST') => ({ method, body }), profile = (s, who, change) => s.call.as(who)('/api/profile', post(change, 'PATCH')).then((r) => { assert.equal(r.status, 200, r.data.error); return r.data; });
const burn = async (s, who, name) => (await s.call.as(who)('/api/discs', post({ name, from: { disc: 'kid-a', song: kidA.tracks[1].yt[0] }, day }))).data;
const handleOf = async (s, who) => (await s.call.as(who)('/api/home')).data.user.handle; // says nothing until others can find them
const seen = async (s, name, more) => { const p = await s.member(name); await profile(s, p, { seen: true, ...more }); return p; };
const focused = (a) => a.page.evaluate(() => document.activeElement.textContent), heading = (a, name) => a.page.getByRole('heading', { name, exact: true });
const named = (a, name) => a.page.locator('section', { has: heading(a, name) }), titles = (a, name) => named(a, name).locator('.tile strong').allTextContents();
const type = async (a, q) => { await a.page.keyboard.press('/'); await a.page.fill('#find', q); await a.page.waitForURL((u) => u.searchParams.get('q') === q); }, kinds = (a) => a.page.locator('.kinds button').allTextContents();

suite('the menu of one’s own picture', (it) => [
  it('has the ways to what is theirs, for a keyboard too', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, { keyboard } = page, button = me(a, 'Ada');
    assert.equal(await button.getAttribute('aria-expanded'), 'false'); await button.focus(); await keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Your account' }); assert.deepEqual(await menu.getByRole('menuitem').allTextContents(), ['Profile', 'Your room', 'Replay', 'Settings', 'Keys', 'Sign out']);
    assert.equal(await menu.locator('.who').textContent(), 'AAda'); assert.equal(await focused(a), 'Profile');
    const front = await page.evaluate(() => __cd.S.focus);
    for (const [key, at] of [['ArrowDown', 'Your room'], ['End', 'Sign out'], ['ArrowDown', 'Profile'], ['ArrowUp', 'Sign out'], ['Home', 'Profile']]) { await keyboard.press(key); assert.equal(await focused(a), at, key); }
    assert.equal(await page.evaluate(() => __cd.S.focus), front, 'the shelf doesn’t move with it');
    await keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); assert.equal(await page.evaluate(() => document.activeElement.className), 'me'); assert.equal(await page.evaluate(() => document.querySelector('#store').open), false);
    await keyboard.press('ArrowDown'); await menu.waitFor(); await keyboard.press('Space'); await a.at(`/people/${await handleOf(s, ada)}`); await heading(a, 'Ada').waitFor(); assert.equal(await menu.count(), 0);
    await own(a, 'Replay'); await a.at('/replay'); await own(a, 'Settings'); await a.at('/settings');
  }),
  it('a touch beside it only shuts it', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/collection' }), { page } = a, menu = page.getByRole('menu');
    const tile = await page.locator('.tile').first().boundingBox(), at = [tile.x + 20, tile.y + 40];
    await me(a).click(); await menu.waitFor(); await page.mouse.click(...at); await menu.waitFor({ state: 'detached' }); await page.waitForTimeout(150); await a.at('/collection');
    await page.mouse.click(...at); await a.at('/album/kid-a');
    await page.click('#store-home'); await a.closed(); await me(a).click(); await menu.waitFor(); await page.mouse.click(450, 300); await menu.waitFor({ state: 'detached' });
    await page.waitForTimeout(150); assert.equal(await page.evaluate(() => document.body.dataset.view), 'browse', 'the disc behind it doesn’t play');
  }),
  it('a press beside it that is no click takes none from the keyboard', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/collection' }), { page } = a, menu = page.getByRole('menu');
    await me(a).click(); await menu.waitFor(); await page.mouse.click(300, 500, { button: 'right' }); await menu.waitFor({ state: 'detached' });
    await page.locator('.tile').first().focus(); await page.keyboard.press('Enter'); await a.at('/album/kid-a');
  }),
  it('signs out, and asks first when that takes discs off this device', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/album/MPREb_okcomp' }), { page } = a; await press(a, 'Keep on this device'); await line(a, 'On this device');
    await own(a, 'Sign out'); await until(async () => await focused(a) === 'Sign out and remove it'); assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Sign out and remove it', 'Stay']);
    await page.getByRole('menuitem', { name: 'Stay' }).click(); assert.equal((await s.call.as(ada)('/api/home')).data.user.name, 'Ada');
    await own(a, 'Sign out'); await page.getByRole('menuitem', { name: 'Sign out and remove it' }).click(); await page.getByRole('link', { name: 'Sign in' }).waitFor(); await a.at('/');
    assert.equal((await s.call.as(ada)('/api/home')).data.user, null);
  }),
  it('without profiles on the server there is still the rest, and nothing asks for people', async ({ s, on }) => {
    const ada = await s.member('Ada'); await seen(s, 'Nora Lind');
    const old = (page) => page.route('**/api/home', async (r) => { const got = await r.fetch({ url: s.url + '/api/home' }), { others, user: { handle, picture, ...user }, ...rest } = await got.json(); await r.fulfill({ response: got, json: { ...rest, user } }); });
    const a = await on({ as: ada }), { page } = a, asked = []; await old(page); page.on('request', (r) => { if (r.url().includes('/api/people')) asked.push(r.url()); });
    await page.reload(); await there(a); await me(a).click(); assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Replay', 'Settings', 'Keys', 'Sign out']); await page.keyboard.press('Escape');
    await type(a, 'radiohead'); await heading(a, 'Artists').waitFor(); await type(a, 'nora'); await page.getByText('Nothing for “nora”').waitFor(); assert.deepEqual(asked, []);
  }),
  it('costs nothing as the app opens', async ({ s, on }) => {
    const ada = await s.member('Ada'); await seen(s, 'Nora Lind');
    const a = await on({ as: ada }), { page } = a, asked = []; page.on('request', (r) => asked.push(new URL(r.url()).pathname));
    await page.reload(); await there(a); await page.waitForTimeout(500); assert.deepEqual(asked.filter((u) => /^\/(api|src\/components)\/(people|portrait|profile)/.test(u)), []); assert.equal(asked.filter((u) => u === '/api/home').length, 1);
  }),
]);

suite('somebody’s page', (it) => [
  it('one’s own is changed where one sees it', async ({ s, on }) => {
    const ada = await s.member('Ada'), before = await handleOf(s, ada); await seen(s, 'Nora Lind');
    const a = await on({ as: ada, at: `/people/${before}` }), { page } = a, edit = async (field, text) => { await page.getByRole('button', { name: 'Edit', exact: true }).click(); await page.getByLabel(field).first().fill(text); await page.getByRole('button', { name: 'Save' }).click(); };
    await page.getByText('1 disc, since').waitFor(); assert.equal(await page.title(), 'Ada · Seedee'); assert.equal(await page.locator('.person .handle').count(), 0, 'one that says nothing isn’t shown');
    await edit('One line about you', '  Mostly   winter records. '); await page.locator('.motto', { hasText: 'Mostly winter records.' }).waitFor(); await until(async () => await focused(a) === 'Edit'); await a.at(`/people/${before}`);
    await page.getByRole('button', { name: 'Edit', exact: true }).click(); assert.equal(await page.getByLabel('Handle').inputValue(), ''); await page.keyboard.press('Escape');
    // somebody else's, a reserved one, and one that is none
    await edit('Handle', 'nora.lind'); await page.getByText('@nora.lind can’t be had. Try another one.').waitFor(); await page.getByLabel('Handle').fill('a b'); await page.keyboard.press('Enter'); await page.getByText('A handle has 3 to 24 letters').waitFor();
    await page.getByLabel('Handle').fill('@Ada.W'); await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ada Winter'); await page.keyboard.press('Enter'); await a.at('/people/ada.w'); await heading(a, 'Ada Winter').waitFor(); await page.getByText('@ada.w', { exact: true }).waitFor(); await me(a, 'Ada Winter').waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click(); await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Nobody'); await page.keyboard.press('Escape'); await heading(a, 'Ada Winter').waitFor(); await a.at('/people/ada.w'); // the page stays
    await page.goBack(); await page.waitForURL((u) => ![`/people/${before}`, '/people/ada.w'].includes(u.pathname), { timeout: 5000 }).catch(() => assert.fail('the old address is no step back'));
  }),
  it('nothing on the page moves while it is changed, and the keyboard goes in, stays in and comes back', async ({ s, on }) => {
    const ada = await s.member('Ada'); await profile(s, ada, { seen: true, line: 'Mostly winter records.' }); await seen(s, 'Nora Lind');
    const a = await on({ as: ada, at: '/people/ada' }), { page } = a, { keyboard } = page, card = page.getByRole('dialog', { name: 'Profile details' }), field = (name) => card.getByRole('textbox', { name, exact: true }), button = (name) => page.getByRole('button', { name, exact: true }), shut = () => card.waitFor({ state: 'detached' });
    const at = (l) => until(() => l.evaluate((e) => e === document.activeElement)), where = () => page.evaluate(() => JSON.stringify([document.querySelector('#store').scrollTop, ...[...document.querySelectorAll('.bar, .person, .person *, .page > section, .page > section *')].map((e) => { const { x, y, width, height } = e.getBoundingClientRect(); return [e.className, x, y, width, height]; })]));
    await page.getByText('1 disc, since').waitFor(); await page.locator('.tile img.here').waitFor(); await at(page.locator('#page')); const still = await where();
    // the name, the picture and the button all lead to it
    for (const [from, to] of [['Edit', field('Name')], ['Ada', field('Name')], ['Add a picture', card.getByLabel('Choose a picture')]]) {
      await button(from).focus(); await keyboard.press('Enter'); await at(to); assert.equal(await where(), still, from);
      for (let i = 0; i < 12; i++) { await keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab'); assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('.details')), 'the page behind it can’t be reached'); } // the body: a browser has buttons of its own after the last one
      await keyboard.press('Escape'); await shut(); await at(button(from)); assert.equal(await where(), still, from); await a.at('/people/ada');
    }
    await heading(a, 'Ada').hover(); assert.equal(await button('Ada').getAttribute('title'), 'Edit your profile'); assert.equal(await where(), still);
    // a press beside it takes nothing that was typed, nor does one that began in a field; the close button does what it says
    const beside = () => page.mouse.click(8, 300); await button('Edit').click(); await beside(); await shut(); await at(button('Edit'));
    await button('Edit').click(); await field('Name').fill('Ada Winter'); await beside(); await card.getByText('Press Save to keep what you changed.').waitFor(); assert.equal(await field('Name').inputValue(), 'Ada Winter'); await at(field('Name'));
    await field('Name').fill('Ada'); const { x, y } = await field('Name').boundingBox(); await page.mouse.move(x + 40, y + 20); await page.mouse.down(); await page.mouse.move(8, 300); await page.mouse.up(); await page.waitForTimeout(100); assert.equal(await card.count(), 1);
    await field('Name').fill('Nobody'); await card.getByRole('button', { name: 'Close' }).click(); await shut(); await heading(a, 'Ada').waitFor();
    // and it finds the way back to what was pressed at another address too
    await button('Ada').click(); await field('Name').fill('Ada Winter'); await card.getByLabel('Handle').fill('ada.winter'); await card.getByRole('button', { name: 'Save' }).click(); await shut(); await a.at('/people/ada.winter'); await at(button('Ada Winter')); await page.waitForTimeout(200); await at(button('Ada Winter'));
  }),
  it('it can be changed in a low window and on a phone', async ({ s, on }) => {
    const ada = await s.member('Ada'), at = `/people/${await handleOf(s, ada)}`;
    await Promise.all([[900, 600], [390, 844], [740, 340]].map(async ([width, height]) => {
      const { page } = await on({ as: ada, at, viewport: { width, height } }), card = page.getByRole('dialog', { name: 'Profile details' }), save = card.getByRole('button', { name: 'Save' });
      await page.getByRole('button', { name: 'Edit', exact: true }).click(); await save.scrollIntoViewIfNeeded(); const b = await save.boundingBox();
      assert.ok(b.x > 0 && b.y > 0 && b.x + b.width < width && b.y + b.height < height, `${width}: ${JSON.stringify(b)}`); assert.ok(b.width < 120, 'as wide as its word');
      assert.equal(await card.evaluate((e) => [e, e.firstElementChild].some((x) => x.scrollWidth > x.clientWidth)), false, `${width}`); await card.getByRole('button', { name: 'Close' }).click(); await card.waitFor({ state: 'detached' });
    }));
  }),
  it('its picture is a file, one of the covers, or the letter, and the menu has it at once', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: `/people/${await handleOf(s, ada)}` }), { page } = a, shown = () => page.locator('.person .avatar > img.here'), menu = () => me(a).locator('img.here'), card = page.getByRole('dialog', { name: 'Profile details' }), chosen = card.locator('.avatar > img.here'), save = async () => { await card.getByRole('button', { name: 'Save' }).click(); }, file = card.getByLabel('Choose a picture'), change = page.getByRole('button', { name: 'Change your picture' });
    const now = async () => (await s.call.as(ada)('/api/home')).data.user.picture;
    const none = page.getByRole('button', { name: 'Add a picture' }); assert.deepEqual([await none.getAttribute('title'), await none.innerText()], ['Add a picture', 'A']); await none.click(); await card.waitFor(); assert.equal(await card.getByRole('button', { name: 'Remove picture' }).count(), 0); assert.equal(await page.locator('dialog[open]').count(), 2, 'the pages, and this over them');
    await file.setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<script>alert(1)</script>') }); await card.getByRole('alert').getByText('This device can’t show that picture.').waitFor(); await save(); await card.getByRole('alert').getByText('That picture can’t be read.').waitFor(); assert.equal(await now(), null);
    await file.setInputFiles(PICTURE); await chosen.waitFor(); assert.equal(await now(), null, 'it is only shown until it is saved'); const sent = page.waitForRequest((r) => r.method() === 'PUT'); await save(); assert.equal((await sent).postDataBuffer().subarray(0, 2).toString('hex'), 'ffd8');
    await card.waitFor({ state: 'detached' }); await shown().waitFor(); await menu().waitFor(); const first = await now(); assert.match(first, /^\/api\/portrait\/[0-9a-f]{32}$/);
    // the covers come where the fields are, and what was typed there is still in them after that
    const cover = card.getByRole('button', { name: 'Use a cover' }), kid = card.getByRole('button', { name: 'Kid A, Radiohead' }), name = card.getByRole('textbox', { name: 'Name', exact: true });
    await change.click(); await name.fill(''); await cover.click(); assert.equal(await name.isVisible(), false); await until(async () => await page.evaluate(() => document.activeElement.ariaLabel) === 'Kid A, Radiohead');
    await page.keyboard.press('Escape'); await kid.waitFor({ state: 'detached' }); assert.equal(await focused(a), 'Use a cover'); assert.ok(await name.isVisible(), 'Escape goes one step back');
    await cover.click(); await save(); await until(() => name.evaluate((e) => e === document.activeElement)); assert.equal(await kid.count(), 0, 'what is wrong is seen'); await name.fill('Ada Winter');
    await cover.click(); await kid.click(); await until(async () => await chosen.getAttribute('src') === '/art/kid-a.jpg'); assert.equal(await now(), first); assert.equal(await name.inputValue(), 'Ada Winter');
    await save(); await card.waitFor({ state: 'detached' }); assert.ok(![null, first].includes(await now())); await heading(a, 'Ada Winter').waitFor(); await shown().waitFor();
    // one that is taken away is there until that is saved
    const second = await now(); await change.click(); await card.getByRole('button', { name: 'Remove picture' }).click(); assert.equal(await card.locator('.avatar img').count(), 0); await page.keyboard.press('Escape'); await card.waitFor({ state: 'detached' }); assert.equal(await now(), second); await shown().waitFor();
    await change.click(); await card.getByRole('button', { name: 'Remove picture' }).click(); await save(); await card.waitFor({ state: 'detached' }); assert.equal(await now(), null); assert.equal(await page.locator('.avatar img').count(), 0);
  }),
  it('a save that breaks off or takes its time loses nothing', async ({ s, on }) => {
    const ada = await s.member('Ada'); await profile(s, ada, { seen: true, line: 'First.' }); const a = await on({ as: ada, at: '/people/ada' }), { page } = a, c = await cable(a), card = page.getByRole('dialog', { name: 'Profile details' }), field = (name) => card.getByRole('textbox', { name, exact: true }), file = card.getByLabel('Choose a picture');
    const edit = () => page.getByRole('button', { name: 'Edit', exact: true }).click(), save = () => card.getByRole('button', { name: 'Save' }).click(), shut = () => card.waitFor({ state: 'detached' }), motto = (text) => page.locator('.motto', { hasText: text }).waitFor(), now = async () => { const { name, line, picture } = (await s.call.as(ada)('/api/people/ada')).data; return [name, line, !!picture]; };
    let sending = () => {}, go; const slow = () => { const held = new Promise((ok) => { go = ok; }); sending = () => held; }; await page.route('**/api/profile/picture', async (r) => { await sending(); return r.fallback(); });
    const upload = async () => { await file.setInputFiles(PICTURE); await card.locator('.avatar > img.here').waitFor(); const sent = page.waitForRequest('**/api/profile/picture'); await save(); await sent; };
    // the connection goes while the picture is on its way
    sending = () => { c.cut = true; }; await edit(); await field('Name').fill('Ada Winter'); await field('One line about you').fill('Second.'); await upload(); await until(() => card.getByRole('alert').textContent()); await page.waitForTimeout(300);
    assert.equal(await field('Name').inputValue(), 'Ada Winter'); assert.equal(await card.locator('.avatar > img.here').count(), 1); assert.deepEqual(await now(), ['Ada', 'Second.', false]); c.cut = false; sending = () => {}; await back(a); await save(); await shut(); assert.deepEqual(await now(), ['Ada Winter', 'Second.', true]);
    // the picture is refused, and the line that got through is put back
    await edit(); await field('One line about you').fill('Third.'); await file.setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no picture') }); await save(); await card.getByText('That picture can’t be read.').waitFor(); await motto('Third.');
    await field('One line about you').fill('Second.'); await upload(); await shut(); await motto('Second.'); assert.deepEqual(await now(), ['Ada Winter', 'Second.', true]);
    // a cover that doesn't load leaves nothing half saved
    const cover = async (r) => (r.request().resourceType() === 'fetch' ? r.fulfill({ status: 404, body: '' }) : r.fallback()); await page.route('**/art/kid-a.jpg', cover);
    await edit(); await field('One line about you').fill('Never.'); await card.getByRole('button', { name: 'Use a cover' }).click(); await card.getByRole('button', { name: 'Kid A, Radiohead' }).click(); await save(); await card.getByText('That cover didn’t load.').waitFor(); assert.deepEqual(await now(), ['Ada Winter', 'Second.', true]); assert.equal(await field('One line about you').inputValue(), 'Never.'); await page.keyboard.press('Escape'); await shut(); await page.unroute('**/art/kid-a.jpg', cover);
    // it was shut while it was at it, and what was opened next knows nothing yet of what is saved then
    slow(); await edit(); await field('One line about you').fill('Fourth.'); await upload(); await page.keyboard.press('Escape'); await shut(); await edit(); await field('Name').fill('Ada Frost'); go(); await motto('Fourth.'); await save(); await shut(); await heading(a, 'Ada Frost').waitFor(); assert.deepEqual(await now(), ['Ada Frost', 'Fourth.', true]);
    // and whoever has gone on to another page stays there, and finds the way back, also when the address is another by then
    slow(); await edit(); await card.getByLabel('Handle').fill('frost'); await upload(); await page.keyboard.press('Escape'); await shut(); await page.locator('#store').getByRole('link', { name: 'Store', exact: true }).click(); await a.at('/store'); go(); await page.locator('#store-note', { hasText: 'Your profile is saved' }).waitFor(); await page.waitForTimeout(300); await a.at('/store'); await page.goBack(); await a.at('/people/frost'); await heading(a, 'Ada Frost').waitFor();
  }),
  it('says who sees it, and shows what they see', async ({ s, on }) => {
    const ada = await s.member('Ada'), nora = await s.member('Nora Lind'), disc = await burn(s, ada, 'Night drive'); await burn(s, ada, 'Only mine'); const before = await handleOf(s, ada);
    const a = await on({ as: ada, at: `/people/${before}` }), { page } = a, find = page.getByRole('switch', { name: 'People on this server can find me' }), hers = () => s.call.as(nora)('/api/people/ada'), who = (says) => page.getByRole('button', { name: `Who can see your profile: ${says}` }), panel = page.getByRole('dialog', { name: 'Who can see your profile' });
    // a word on a button, and the rest behind it
    assert.equal(await who('only you').innerText(), 'Only you'); assert.equal(await find.count(), 0); await who('only you').focus(); await page.keyboard.press('Enter'); await until(() => find.evaluate((e) => e === document.activeElement)); assert.equal(await who('only you').getAttribute('aria-expanded'), 'true');
    assert.equal(await find.isChecked(), false); assert.match(await find.evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent), /They see your name.*Never your e-mail/); assert.equal((await hers()).status, 404); assert.equal((await s.call.as(nora)(`/api/people/${before}`)).status, 404);
    await page.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' }); assert.equal(await focused(a), 'Only you'); await a.at(`/people/${before}`); // the sheet stays
    await who('only you').click(); await page.locator('.person h1').click(); await panel.waitFor({ state: 'detached' }); await who('only you').click();
    await page.getByRole('button', { name: 'See it as others do' }).click(); await page.getByText('For now nobody can find you.').waitFor(); assert.equal(await heading(a, 'Burned discs').count(), 0); assert.equal(await find.count(), 0); assert.equal(await page.getByRole('button', { name: 'Edit', exact: true }).count(), 0);
    await until(async () => await focused(a) === 'Back to editing'); await page.keyboard.press('Enter'); await until(async () => await focused(a) === 'Only you');
    await page.keyboard.press('Enter'); await find.waitFor(); await page.keyboard.press('Space'); await who('anyone on this server').waitFor(); assert.ok(await find.isChecked(), 'the panel stays, and the switch in it'); await page.getByText('@ada', { exact: true }).waitFor(); await a.at(`/people/${before}`); assert.equal(await who('anyone on this server').innerText(), 'On this server'); assert.equal((await hers()).status, 200);
    assert.equal(await panel.getByRole('button', { name: 'Copy link' }).count(), 0, 'this server has no address for others');
    await page.keyboard.press('Space'); await who('only you').waitFor(); assert.equal((await hers()).status, 404); await page.keyboard.press('Space'); await who('anyone on this server').waitFor(); await page.keyboard.press('Escape'); await a.at('/people/ada'); assert.equal(await panel.count(), 0);
    const show = page.getByRole('button', { name: 'Show Night drive on your profile' }); await show.click(); await page.locator('[aria-label="Show Night drive on your profile"][aria-pressed=true]').waitFor(); await page.mouse.move(1, 1); assert.deepEqual(await show.evaluate((b) => { const c = getComputedStyle(b); return [c.opacity, c.backgroundColor, getComputedStyle(b.querySelector('.check')).opacity]; }), ['1', 'rgb(29, 29, 31)', '1'], 'a choice, which is plain to see without pointing at it'); assert.deepEqual((await hers()).data.burned.map((d) => d.id), [disc.id]);
    await who('anyone on this server').click(); await page.getByRole('button', { name: 'See it as others do' }).click(); await page.getByText('This is what others see.').waitFor(); assert.deepEqual(await titles(a, 'Burned discs'), ['Night drive']);
    await page.getByRole('button', { name: 'Back to editing' }).click(); await show.click(); await until(async () => !(await hers()).data.burned.length);
  }),
  it('discs that are ticked quickly one after the other are all shown', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const n of ['One', 'Two', 'Three']) await burn(s, ada, n); const at = `/people/${await handleOf(s, ada)}`;
    const a = await on({ as: ada, at }), { page } = a, tick = (n, on) => page.getByRole('button', { name: `Show ${n} on your profile`, pressed: on }), shown = async (...names) => assert.deepEqual((await s.call.as(ada)(`/api${at}`)).data.burned.map((d) => d.title), names);
    await page.route('**/api/profile', async (r) => { await new Promise((ok) => setTimeout(ok, 200)); return r.fallback(); });
    for (const n of ['One', 'Two', 'Three']) await tick(n, false).click(); await tick('Three', true).waitFor(); await shown('One', 'Two', 'Three');
    await tick('One', true).click(); await tick('One', false).waitFor(); await shown('Two', 'Three');
  }),
  it('what was changed on another device is found, and stays', async ({ s, on }) => {
    const ada = await s.member('Ada'), nora = await s.member('Nora'), a = await on({ as: ada }), { page } = a, now = async () => (await s.call.as(ada)('/api/people/winter')).data, edit = page.getByRole('button', { name: 'Edit', exact: true }), name = page.getByRole('textbox', { name: 'Name', exact: true }), menu = async (has) => { await me(a).click(); await page.locator('.mine .who', { hasText: has }).waitFor(); await page.keyboard.press('Escape'); };
    // the menu still has the handle from before, which is somebody else's by now
    await profile(s, ada, { handle: 'winter' }); await profile(s, nora, { handle: 'ada', seen: true }); await own(a, 'Profile'); await a.at('/people/winter'); await edit.waitFor(); await menu('@winter');
    await profile(s, ada, { handle: 'summer' }); await own(a, 'Replay'); await a.at('/replay'); await own(a, 'Profile'); await a.at('/people/summer'); await edit.waitFor(); await menu('@summer'); // and nobody's
    // a name that can't be is said before anything is changed, and a line that somebody didn't touch isn't written over
    await profile(s, ada, { handle: 'winter', line: 'From the phone' }); await edit.click(); await name.fill('  '); await page.getByLabel('Handle').fill('spring'); await page.keyboard.press('Enter'); await page.getByText('Your name needs at least one letter').waitFor(); assert.equal((await now()).handle, 'winter');
    await page.getByLabel('Handle').fill('summer'); await name.fill('Ada Winter'); await page.keyboard.press('Enter'); await heading(a, 'Ada Winter').waitFor(); await page.getByText('From the phone').waitFor(); assert.equal((await now()).line, 'From the phone');
  }),
  it('somebody else’s has their discs, and what both have is worked out here', async ({ s, on }) => {
    const ada = await s.member('Ada'), nora = await seen(s, 'Nora Lind', { line: 'Mostly winter records.' }); for (const id of ['MPREb_okcomp', 'MPREb_damnce']) await collection(s, nora, id); await collection(s, ada, 'MPREb_okcomp');
    const night = await burn(s, nora, 'Night drive'), secret = await burn(s, nora, 'Secret'); await profile(s, nora, { burned: [night.id] });
    const a = await on({ as: ada, at: '/people/nora.lind' }), { page } = a; await heading(a, 'Nora Lind').waitFor(); await page.getByText('Mostly winter records.').waitFor(); await page.getByText('3 discs, since').waitFor();
    assert.equal(await page.getByRole('button', { name: /^(Edit|Change your picture|Add a picture)$/ }).count() + await page.locator('.page .heart, .page .love').count(), 0); assert.equal(await page.getByText(secret.title).count(), 0);
    assert.deepEqual(await titles(a, 'Discs'), ['DAMN. COLLECTORS EDITION.', 'OK Computer', 'Kid A']); await page.getByRole('button', { name: 'Title', exact: true }).click(); assert.deepEqual(await titles(a, 'Discs'), ['DAMN. COLLECTORS EDITION.', 'Kid A', 'OK Computer']);
    const both = page.getByRole('button', { name: 'You both have 2 discs' }); await both.click(); assert.deepEqual(await titles(a, 'Discs'), ['Kid A', 'OK Computer']); await both.click();
    await page.getByRole('button', { name: 'Add DAMN. COLLECTORS EDITION. to your collection' }).click(); await page.getByRole('button', { name: 'You both have 3 discs' }).waitFor(); assert.ok((await a.shelf()).includes('DAMN. COLLECTORS EDITION.'));
    // the disc she burned has a page, which leads back to her, and plays
    await named(a, 'Burned discs').locator('.tile').click(); await page.getByText('Burned by Nora Lind').waitFor(); assert.equal(await page.getByRole('button', { name: /^(Change disc|Add to collection)$/ }).count(), 0); await page.locator('.by a').click(); await a.at('/people/nora.lind');
    await page.getByRole('button', { name: 'Play Night drive' }).click(); await a.view('playing'); await a.playing(); assert.equal(await a.title(), 'Kid A'); assert.ok(!(await s.call.as(ada)('/api/home')).data.own.added.some((d) => d.id === night.id), 'it only visits');
  }),
  it('whose a disc in line is doesn’t stay on this device', async ({ s, on }) => {
    const ada = await s.member('Ada'), nora = await seen(s, 'Nora Lind'), night = await burn(s, nora, 'Night drive'); await profile(s, nora, { burned: [night.id] });
    const a = await on({ as: ada, at: `/album/${night.id}` }), { page } = a; await page.getByText('Burned by Nora Lind').waitFor();
    await page.evaluate(async (id) => { const { join, waiting } = await import('/src/lib/line.ts'), { getAlbum } = await import('/src/lib/api.ts'); join(waiting(await getAlbum(id)), false); }, night.id);
    const kept = await page.evaluate(() => JSON.stringify(localStorage)); assert.match(kept, /Night drive/); assert.doesNotMatch(kept, /nora/i);
  }),
  it('one who hides is as good as not there, and a page needs an account', async ({ s, on }) => {
    const ada = await s.member('Ada'); await s.member('Nora Lind');
    const a = await on({ as: ada }), says = async (handle) => { await a.page.goto(`${home}/people/${handle}`); await there(a); await heading(a, 'That didn’t load').waitFor(); return a.page.locator('.page').textContent(); };
    const hidden = await says('nora.lind'); assert.match(hidden, /There is nobody here by that name/); assert.equal(await says('no.such.one'), hidden);
    const guest = await on({ at: '/people/nora.lind' }); await guest.page.waitForURL((u) => u.pathname === '/sign-in' && u.searchParams.get('next') === '/people/nora.lind');
  }),
  it('without the server it says so, and comes back with it', async ({ s, on }) => {
    const ada = await s.member('Ada'); await seen(s, 'Nora Lind'); const a = await on({ as: ada }), c = await cable(a);
    await gone(a, c); await own(a, 'Profile'); await heading(a, 'No connection').waitFor(); c.cut = false; await back(a); await heading(a, 'Ada').waitFor();
  }),
  it('what somebody wrote stays what it is, and a link is only given where it leads somewhere', async ({ s, on }) => {
    const ada = await s.member('Ada'); await seen(s, 'Nora Lind', { line: '/api/portrait/<b>x</b>' }); await seen(s, 'نورا'); // a name in the other direction, and without a letter a handle could have
    const a = await on({ as: ada, at: '/people/nora.lind' }), { page } = a; await page.locator('.motto').waitFor(); assert.equal(await page.locator('.motto').textContent(), '/api/portrait/<b>x</b>', 'no key is put to it, and no markup is read');
    assert.equal(await page.getByRole('button', { name: 'Copy link' }).count(), 0, 'this is only an address on this computer');
    const links = await page.evaluate(async () => { const { linkTo } = await import('/src/components/people.tsx'), { server } = await import('/src/lib/server.ts'), was = { ...server }; const at = (place, address) => { Object.assign(server, { place, address }); return linkTo('ada'); }; const all = [at('here', 'http://127.0.0.1:4000'), at('x', 'http://localhost:4000'), at('x', 'http://[::1]:4000'), at('x', 'https://music.example.com'), at('x', 'http://192.168.1.4:4000')]; Object.assign(server, was); return all; });
    assert.deepEqual(links, [null, null, null, 'https://music.example.com/people/ada', 'http://192.168.1.4:4000/people/ada']);
  }),
]);

suite('people in the search', (it) => [
  it('are found beside the music, and each kind can be looked at by itself', async ({ s, on }) => {
    const ada = await s.member('Ada'), nora = await seen(s, 'Radia Lind'), night = await burn(s, nora, 'Radio nights'); await profile(s, nora, { burned: [night.id] }); await burn(s, ada, 'Radio days'); await s.member('Radek Hidden');
    const a = await on({ as: ada }), { page } = a, only = (k) => page.locator('.kinds').getByRole('button', { name: k, exact: true }).click(), heads = () => page.locator('.page h2').allTextContents();
    assert.equal(await page.getAttribute('#find', 'placeholder'), 'Music and people'); await type(a, 'radi'); await heading(a, 'People').waitFor();
    assert.deepEqual(await kinds(a), ['All', 'Albums', 'Artists', 'Burned discs', 'People'].filter((k) => k !== 'Albums')); assert.deepEqual(await heads(), ['On your shelf', 'Artists', 'Burned discs', 'People']); assert.equal(await page.getByText('Radek').count(), 0);
    assert.equal(await page.locator('.persons li').innerText(), 'R\nRadia Lind\n@radia.lind · 1 disc'); assert.match(await named(a, 'Burned discs').locator('.tile').innerText(), /by \u2068Radia Lind\u2069 · /, 'a name in the other direction would turn round what is after it');
    const steps = await page.evaluate(() => history.length);
    await only('Burned discs'); await a.at('/search?q=radi&only=burned'); await page.waitForFunction(() => document.querySelectorAll('.page .tile').length === 2); assert.deepEqual(await titles(a, 'Burned discs'), ['Radio days', 'Radio nights']); assert.match(await named(a, 'Burned discs').locator('.tile').first().innerText(), /Yours/); assert.deepEqual(await heads(), ['Burned discs']);
    // the kind stays while somebody goes on typing, also when there is nothing of it
    await page.fill('#find', 'kendrick'); await a.at('/search?q=kendrick&only=burned'); await page.getByText('No burned discs for “kendrick”').waitFor(); await only('All'); await a.at('/search?q=kendrick'); await heading(a, 'Artists').waitFor(); assert.equal(await page.evaluate(() => history.length), steps, 'all of it is one step back');
    await page.fill('#find', 'radi'); await heading(a, 'People').waitFor(); await page.locator('.persons a').click(); await a.at('/people/radia.lind'); await heading(a, 'Radia Lind').waitFor();
  }),
  it('one whose name or handle was typed comes first', async ({ s, on }) => {
    const ada = await s.member('Ada'); await seen(s, 'Radiohead', { handle: 'fan.club' }); const a = await on({ as: ada }), { page } = a, first = async () => { await heading(a, 'People').waitFor(); return page.locator('.finds h2').first().textContent(); };
    await type(a, 'radioh'); await heading(a, 'Artists').waitFor(); assert.equal(await first(), 'Artists'); await type(a, 'Radiohead'); await until(async () => await first() === 'People'); await type(a, '@fan.club'); await until(async () => await first() === 'People');
    await seen(s, 'Kid Lind'); await type(a, 'ki'); await until(async () => await first() !== 'People'); await type(a, 'kid'); await until(async () => await first() === 'People'); // one of the names is enough, but all of it
  }),
  it('asks for nobody where there is nobody else, and does without them when they don’t answer', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, asked = []; page.on('request', (r) => { if (r.url().includes('/api/people')) asked.push(r.url()); });
    assert.equal(await page.getAttribute('#find', 'placeholder'), 'Artists, albums, songs'); await type(a, 'radiohead'); await heading(a, 'Artists').waitFor(); await page.waitForTimeout(300); assert.deepEqual(asked, []);
    await seen(s, 'Radia Lind'); await page.route('**/api/people?*', (r) => r.fulfill({ status: 500, json: { error: 'No' } })); await page.reload(); await there(a); await heading(a, 'Artists').waitFor(); await until(() => asked.length); await page.waitForTimeout(200); assert.equal(await page.getByText('No', { exact: true }).count(), 0);
    // and the people when the store doesn't
    await page.unroute('**/api/people?*'); await page.route('**/api/store/search?*', (r) => r.fulfill({ status: 502, json: { error: 'YouTube didn’t answer' } })); await type(a, 'radia'); await heading(a, 'People').waitFor(); await page.getByText('YouTube didn’t answer').waitFor();
  }),
]);
