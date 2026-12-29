// What the settings ask of somebody's hands, and where the keyboard is after each thing that goes away.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { app, back, cable, collection, line, press, row, somebody, there, until } from './steps.js';

const focused = (a, what) => a.page.waitForFunction((what) => { const e = document.activeElement; return [e.getAttribute('aria-label'), e.labels?.[0]?.textContent, e.textContent].some((t) => t?.trim().startsWith(what)); }, what);
const open = (a) => a.page.locator('.row[aria-expanded=true]').evaluateAll((all) => all.map((b) => b.firstChild.textContent));

suite('the settings', (it) => [
  it('its rows open one at a time, and the keyboard goes in and comes back', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' }), { keyboard } = a.page;
    await a.page.locator('.row', { hasText: 'Password' }).focus(); await keyboard.press('Enter'); await focused(a, 'Current password');
    assert.deepEqual(await open(a), ['Password']); assert.equal(await a.page.locator('[autocomplete=username]').inputValue(), ada.email, 'for what keeps passwords');
    await keyboard.press('Escape'); await focused(a, 'Password'); assert.deepEqual([await open(a), await a.page.evaluate(() => document.querySelector('#store').open)], [[], true], 'the page stays');
    await row(a, 'Equalizer'); await focused(a, 'Flat'); assert.deepEqual(await open(a), ['Equalizer']); await row(a, 'Name'); await focused(a, 'Your name'); await row(a, 'Clear history'); await focused(a, 'Keep it'); assert.deepEqual(await open(a), ['Clear history']);
    await keyboard.press('Enter'); await focused(a, 'Clear history'); assert.deepEqual(await open(a), []);
    await row(a, 'Name'); await a.page.getByLabel('Your name').fill('Ada Lovelace'); await keyboard.press('Enter'); await focused(a, 'Name Ada Lovelace'); assert.deepEqual(await open(a), []);
    await row(a, 'Delete account'); await row(a, 'Delete account'); await focused(a, 'Delete account'); assert.deepEqual(await open(a), []);
    await keyboard.press('Escape'); await a.closed(); // with nothing open it leaves the page, as everywhere
  }),
  it('a row is shown below the bar when it opens, also when a longer one above it closes', async ({ s, on }) => {
    const ada = await s.member('Ada');
    await Promise.all([[1280, 500], [390, 600]].map(async ([width, height]) => {
      const a = await on({ as: ada, at: '/settings', viewport: { width, height } }), last = a.page.locator('.row', { hasText: 'Delete account' });
      await row(a, 'Password'); await last.evaluate((b) => { const sheet = document.querySelector('#store'); sheet.scrollBy(0, b.getBoundingClientRect().top - document.querySelector('.bar').getBoundingClientRect().bottom - 10); b.click(); });
      await a.page.getByText('gone for good').waitFor(); const [top, bar] = await last.evaluate((b) => [b.getBoundingClientRect().top, document.querySelector('.bar').getBoundingClientRect().bottom]); assert.ok(top >= bar, `${width}: ${top} is behind the bar, which ends at ${bar}`);
    }));
  }),
  it('the keyboard goes back up a long page without getting behind the bar, and its line can be seen on a filled button too', async ({ s, on }) => {
    const ada = await somebody(s);
    await Promise.all([[1280, 500], [390, 600]].map(async ([width, height]) => {
      const { page } = await on({ as: ada.person, at: '/album/kid-a', viewport: { width, height } }), at = () => page.evaluate(() => { const e = document.activeElement, o = getComputedStyle(e); return { is: e.textContent, top: e.getBoundingClientRect().top, bar: document.querySelector('.bar').getBoundingClientRect().bottom, line: o.outlineColor, page: getComputedStyle(e.closest('.store')).backgroundColor }; });
      await page.locator('.list li').last().getByRole('button').first().focus(); let n = 0, now;
      do { await page.keyboard.press('Shift+Tab'); now = await at(); n++; assert.ok(now.top >= now.bar, `${width}: ${now.is} at ${now.top} is behind the bar, which ends at ${now.bar}`); } while (now.is !== 'Play disc' && n < 80);
      assert.equal(now.is, 'Play disc'); assert.notEqual(now.line, now.page);
    }));
  }),
  it('in high contrast a switch, a slider and the look that is worn can still be told from the page', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/settings' }), { page } = a; await page.getByRole('switch', { name: 'Remember what I play' }).waitFor(); await page.emulateMedia({ forcedColors: 'active' });
    const seen = await page.evaluate(() => { const o = (e, at) => getComputedStyle(e, at), page = o(document.querySelector('.store')).backgroundColor, sw = [...document.querySelectorAll('[role=switch]')], fill = (on) => o(sw.find((e) => e.checked === on)).backgroundColor; return { on: fill(true) !== page, off: fill(false) !== page && fill(false) !== fill(true), knob: o(sw[0], '::before').backgroundColor === page, slider: o(document.querySelector('#vol')).forcedColorAdjust, look: o(document.querySelector('.look input:checked + .view')).outlineStyle }; });
    assert.deepEqual(seen, { on: true, off: true, knob: true, slider: 'none', look: 'solid' });
    // the line of the keyboard round what is chosen is on the page, and not in the colour of the page
    await page.locator('.tabs a').first().focus(); await page.keyboard.press('Enter'); await a.at('/collection'); await page.locator('.tabs [aria-current]').focus();
    const [line, letters, behind] = await page.evaluate(() => { const o = getComputedStyle(document.activeElement); return [o.outlineColor, getComputedStyle(document.querySelector('.store')).color, getComputedStyle(document.querySelector('.store')).backgroundColor]; }); assert.equal(line, letters); assert.notEqual(line, behind);
  }),
  it('there is only what somebody can do something with', async ({ s, on }) => {
    const ada = await s.member('Ada'), bob = await s.member('Bob'), switches = (a) => a.page.getByRole('switch').evaluateAll((all) => all.map((e) => e.labels[0].textContent)), rows = (a) => a.page.locator('.rows .row').evaluateAll((all) => all.map((b) => b.textContent));
    const [a, b] = await Promise.all([on({ as: ada, at: '/settings' }), on({ as: bob, at: '/settings' })]), all = ['Start in your room', 'Even loudness', 'Sound effects', 'Remember what I play', 'Don’t suggest artists made by AI', 'Keep my collection on this device', 'Keys of one letter'], parts = (a) => a.page.locator('.settings h2').allTextContents();
    assert.deepEqual([await switches(a), await switches(b)], [[...all, 'Others can create an account'], all]);
    assert.deepEqual(await rows(b), ['Profile ', 'Name Bob', 'Password ', `Sign out ${bob.email}`, 'Delete account ', 'Pixels Off', 'Equalizer Off', 'ListenBrainz ', 'Clear history ']);
    assert.equal(await b.page.getByRole('link', { name: 'Soul Over AI' }).getAttribute('href'), 'https://souloverai.com');
    assert.deepEqual([await parts(a), await parts(b)], [['Account', 'Look', 'Sound', 'Listening', 'This device', 'Server'], ['Account', 'Look', 'Sound', 'Listening', 'This device']], 'no part is empty');
    await app(b, '/settings'); assert.deepEqual(await parts(b), ['Account', 'Look', 'Sound', 'Listening', 'This device', 'Server', 'About']); await row(b, 'Connected to'); await focused(b, 'Use another server'); // the page of a server can't go to another one, the app can
    await b.page.getByRole('button', { name: 'Use another server' }).click(); await b.page.getByRole('heading', { name: 'Welcome' }).or(b.page.locator('.welcome h1')).first().waitFor();
  }),
  it('the address they had before still leads here, and one step back is the shelf', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/account' }); await a.at('/settings'); await a.page.getByRole('heading', { name: 'Settings' }).waitFor();
    await a.page.locator('.settings').getByRole('link', { name: 'Profile' }).click(); await a.page.locator('.person h1').waitFor(); await a.page.click('#store-back'); await a.at('/settings');
    await a.page.click('#store-back'); await a.closed();
  }),
  it('Replay is found from here, and says how much is still missing', async ({ s, on }) => {
    const ada = await somebody(s), a = await on({ as: ada.person, at: '/settings' });
    await a.page.locator('.settings').getByRole('link', { name: 'Replay' }).click(); await a.page.getByText(/^Listen to a few songs, and /).waitFor();
    const play = (h) => ({ at: Date.UTC(2025, 0, 20, h), song: 'airbag00000', title: 'Airbag', artist: 'Radiohead', album: 'OK Computer', disc: 'MPREb_okcomp', ms: 240_000, heard: 240_000 });
    await ada.send(play(4), play(5), play(6)); await a.page.reload(); await a.page.getByText(/^Two more songs, and /).waitFor();
    await ada.send(play(7)); await a.page.reload(); await a.page.getByText(/^One more song, and /).waitFor();
    await ada.send(play(8)); await a.page.reload(); await a.page.getByRole('group', { name: 'How much to look back on' }).waitFor();
  }),
]);

suite('hands on the shelf', (it) => [
  it('after Done, Enter plays the disc in front, and once more hurries it along', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { keyboard } = a.page, speed = () => a.page.evaluate(() => __cd.gsap.globalTimeline.getChildren(false).map((t) => t.timeScale()));
    for (const leave of [() => a.page.click('#store-home'), () => keyboard.press('Escape')]) {
      await a.page.getByRole('link', { name: 'Store', exact: true }).focus(); await keyboard.press('Enter'); await a.page.getByRole('heading', { name: 'Artists you might like' }).waitFor();
      await leave(); await a.closed(); await a.page.waitForFunction(() => document.activeElement.id === 'browse');
    }
    await keyboard.press('Enter'); await a.page.waitForFunction(() => __cd.S.hero !== null && document.body.dataset.view === 'loading'); await a.at('/');
    await until(speed); await a.page.waitForFunction(() => __cd.gsap.globalTimeline.getChildren(false).some((t) => t.timeScale() === 3)); // those who want it calm get it faster anyway
    await keyboard.press('Space'); await a.page.waitForFunction(() => __cd.gsap.globalTimeline.getChildren(false).some((t) => t.timeScale() === 3.2)); await a.view('playing'); await a.playing();
    await keyboard.press('Space'); await a.page.waitForFunction(() => !__cd.deck.playing); // and then it is the key for a pause again
  }),
  it('a disc is added, kept, let go and removed without losing the keyboard', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp' }), { keyboard } = a.page;
    await a.page.getByRole('button', { name: 'Add to collection' }).focus(); await keyboard.press('Enter'); await focused(a, 'Play disc');
    assert.deepEqual(await a.page.locator('.album .buttons .cta').allTextContents(), ['Play disc', 'Start radio']);
    assert.deepEqual(await a.page.locator('#where').evaluate((p) => [...p.children].map((c) => c.textContent)), ['', 'Keep on this device', 'Remove from collection'], 'a server that saves nothing has nothing to say');
    await a.page.getByRole('button', { name: 'Keep on this device' }).focus(); await keyboard.press('Enter'); await line(a, 'On this device'); await focused(a, 'Remove from this device');
    await keyboard.press('Enter'); await focused(a, 'Keep on this device');
    await a.page.getByRole('button', { name: 'Remove from collection' }).focus(); await keyboard.press('Enter'); await focused(a, 'Add to collection');
    assert.equal(await a.page.locator('#where').count(), 0);
  }),
  it('a collection that can’t be reached says how much of it is here', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/collection' }), c = await cable(a), head = (text) => a.page.locator('.head').getByText(text, { exact: true }).waitFor(), to = (name) => a.page.locator('.tabs').getByRole('link', { name }).click();
    await head('2 discs'); await a.page.locator('.tile', { hasText: 'OK Computer' }).click(); await press(a, 'Keep on this device'); await line(a, 'On this device');
    c.cut = true; await a.page.reload(); await there(a); await to('Collection'); await head('2 discs, 1 on this device');
    assert.deepEqual(await a.page.locator('.tile', { hasText: 'Kid A' }).evaluate((t) => [t, t.querySelector('strong'), t.querySelector('.case')].map((e) => getComputedStyle(e).opacity)), ['1', '1', '0.38'], 'its name can be read');
    c.cut = false; await back(a); await a.page.locator('.tile[data-away]').waitFor({ state: 'detached' }); await head('2 discs, 1 on this device');
  }),
  it('the player says hello', async ({ s, on }) => {
    const says = (a) => a.page.evaluate(() => __cd.player.display.cols.length), wide = (a, text) => a.page.evaluate(async (text) => (await import('/src/cd/dots.js')).columns(text).length, text);
    const [a, b, c] = await Promise.all([on({ as: await s.member('Ada') }), on({ as: await s.member('Wilhelmina') }), on()]), all = [a, b, c];
    assert.ok([await wide(a, 'HELLO ADA'), await wide(a, 'INSERT DISC')].includes(await says(a))); assert.ok([await wide(b, 'HELLO'), await wide(b, 'INSERT DISC')].includes(await says(b)), 'a long name would run off');
    for (const d of all) await until(async () => await says(d) === await wide(d, 'INSERT DISC'));
  }),
]);
