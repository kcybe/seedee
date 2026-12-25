// What somebody has already is found first, on the device itself.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { back, cable, collection, gone, until } from './steps.js';

const mine = (a) => a.page.locator('section', { has: a.page.getByRole('heading', { name: 'On your shelf' }) }), names = (a) => mine(a).locator('.tile strong').allTextContents();
const type = async (a, q) => { await a.page.keyboard.press('/'); await a.page.fill('#find', q); await a.at(`/search?q=${encodeURIComponent(q).replaceAll('%20', '+')}`); };
const settled = (a) => a.page.waitForFunction(() => !__cd.S.busy && __cd.S.part === 0 && __cd.S.cursor === __cd.S.focus);

suite('the search', (it) => [
  it('takes what somebody types easily, and a song will do as well', async ({ on }) => {
    const a = await on(), found = await a.page.evaluate(() => {
      const c = new __cd.collection.constructor(), disc = (title, artist, ...songs) => ({ id: title, title, artist, tracks: songs.map((title) => ({ title, ms: 1, yt: [] })) });
      c.discs.push(disc('Homogenic', 'Björk', 'Jóga', 'Unravel'), disc('Back in Black', 'AC/DC', 'Hells Bells'), disc('LONG.LIVE.A$AP', 'A$AP Rocky', 'Goldie'), disc('Out of Time', 'R.E.M.', 'Losing My Religion', 'Shiny Happy People'),
        disc('June', 'June & the Tides', 'Don’t Go'), disc('First Love', '宇多田ヒカル', 'Automatic'), disc('?', 'XXXTENTACION', 'Moonlight'), disc('The Bends', 'Radiohead', 'High and Dry', 'Just'), disc('Winter Radio', 'Nora Lind', 'Religion'));
      return Object.fromEntries(['BJORK', 'björk homo', 'homo bjo', 'acdc', 'ac dc back', 'asap', 'rem', 'june and the', 'june & the tides', 'ヒカル', '?', 'radio', 'joga', 'dont go', 'losing religion', 'rem shiny', 'religion', 'jo', 'adio', 'bends nora', '', ' . '].map((q) => [q, c.search(q).map((f) => (f.song === undefined ? f.disc.title : `${f.disc.title}: ${f.disc.tracks[f.song].title}`))]));
    });
    assert.deepEqual(found, {
      BJORK: ['Homogenic'], 'björk homo': ['Homogenic'], 'homo bjo': ['Homogenic'], acdc: ['Back in Black'], 'ac dc back': ['Back in Black'], asap: ['LONG.LIVE.A$AP'], rem: ['Out of Time'],
      'june and the': ['June'], 'june & the tides': ['June'], ヒカル: ['First Love'], '?': ['?'], radio: ['The Bends', 'Winter Radio'], // a name that begins with it comes first
      joga: ['Homogenic: Jóga'], 'dont go': ['June: Don’t Go'], 'losing religion': ['Out of Time: Losing My Religion'], 'rem shiny': ['Out of Time: Shiny Happy People'],
      religion: ['Out of Time: Losing My Religion', 'Winter Radio: Religion'], jo: [], adio: [], 'bends nora': [], '': [], ' . ': [],
    });
  }),
  it('shows your own discs before the store has answered, and brings the one you choose to the front', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const id of ['MPREb_okcomp', 'MPREb_damnce', 'MPREb_oddone']) await collection(s, ada, id);
    const a = await on({ as: ada }), { page } = a, { keyboard } = page, asked = [];
    let go; const held = new Promise((ok) => { go = ok; });
    await page.route('**/api/store/search?*', async (r) => { asked.push(new URL(r.request().url()).searchParams.get('q')); await held; return r.fallback(); });
    await type(a, 'radioh'); await mine(a).waitFor(); assert.deepEqual((await names(a)).sort(), ['Kid A', 'OK Computer']);
    await page.locator('.finds .waiting').waitFor(); await until(() => asked.length); assert.deepEqual(asked, ['radioh']);
    assert.equal(await page.locator('[role=status]', { hasText: '2 discs on your shelf' }).count(), 1);
    // from the field down to the first one, and the keyboard is on the shelf after
    await page.fill('#find', 'computer'); await mine(a).locator('.tile').nth(1).waitFor({ state: 'detached' }); await keyboard.press('ArrowDown'); await keyboard.press('Enter');
    await a.closed(); await a.at('/'); await a.front('OK Computer'); await settled(a);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'browse'); assert.equal(await page.evaluate(() => __cd.S.loaded), null, 'it is only shown');
    await keyboard.press('Enter'); await a.view('playing'); await a.playing(); assert.equal(await a.title(), 'Airbag');

    // while that one plays, the shelf comes back for another one, and the music goes on
    go(); await page.click('#back'); await type(a, 'damn'); await mine(a).getByRole('link', { name: /^DAMN/ }).waitFor();
    await page.click('#store-close'); await a.closed(); await page.click('#mini'); await a.view('playing'); await page.goBack(); await mine(a).getByRole('link', { name: /^DAMN/ }).click();
    await a.closed(); await a.view('browse'); await a.front('DAMN. COLLECTORS EDITION.'); await settled(a);
    assert.deepEqual(await page.evaluate(() => [__cd.catalog[__cd.S.loaded].title, __cd.deck.playing, __cd.cases[__cd.S.loaded].k]), ['OK Computer', true, 0]);
    await type(a, 'ok comp'); await mine(a).getByRole('link', { name: /^OK/ }).click(); await a.closed(); await a.front('OK Computer'); assert.equal(await page.textContent('#load'), 'Back to player');

    // its button plays it, from the song it was found by
    await type(a, 'oddsong'); await page.getByText('Nothing for “oddsong”').waitFor(); await page.fill('#find', 'maybe');
    await mine(a).getByText('Yes/No: Maybe? · AC/DC').waitFor(); await mine(a).getByRole('button', { name: 'Play Yes/No: Maybe? from Who?/What: Where' }).click();
    await page.waitForFunction(() => __cd.catalog[__cd.S.loaded]?.artist.startsWith('AC/DC') && !__cd.S.busy); await a.playing(); assert.equal(await a.title(), 'Yes/No: Maybe?');
    assert.equal((await a.shelf()).length, 4);
  }),
  it('says nothing when nothing fits, and what is added from it stays where it is', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada') }), { page } = a;
    await page.route('**/api/store/search?*', (r) => r.fulfill({ json: { artists: [], discs: [{ id: 'MPREb_kida00', title: 'KID A', artist: 'Radiohead', year: 2000 }, { id: 'MPREb_okcomp', title: 'OK Computer', artist: 'Radiohead', year: 1997 }] } }));
    await type(a, 'computer'); await page.getByRole('heading', { name: 'Albums' }).waitFor(); assert.equal(await mine(a).count(), 0);
    await page.getByRole('button', { name: 'Add OK Computer to your collection' }).click(); await page.getByRole('button', { name: 'Remove OK Computer from your collection' }).waitFor(); assert.equal(await mine(a).count(), 0, 'nothing moves away from under the hand');
    await page.fill('#find', 'radiohead'); await mine(a).locator('.tile').nth(1).waitFor(); await page.locator('.finds').waitFor({ state: 'detached' }); // no disc is shown twice
    // back on the page, it is all there at once
    await page.locator('.bar').getByRole('link', { name: 'Collection' }).click(); await page.locator('.head h1').waitFor(); await page.goBack(); await mine(a).waitFor(); assert.equal(await page.locator('.waiting').count(), 0);
    await page.fill('#find', ''); await a.at('/store');
  }),
  it('stays when it is opened again as soon as it was closed', async ({ on }) => {
    const a = await on(), { page } = a, { keyboard } = page, now = () => page.evaluate(() => [document.querySelector('#store').open, location.pathname, document.activeElement.id]);
    for (const close of [() => page.click('#store-close'), () => keyboard.press('Escape')]) {
      await keyboard.press('Control+k'); await a.at('/store');
      // the key comes after the sheet has closed and before the browser tells of it, as it can on a busy computer
      await page.evaluate(() => { const d = document.querySelector('#store'); window.told = new Promise((ok) => d.addEventListener('close', ok, { once: true })); new MutationObserver((_, o) => { o.disconnect(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); }).observe(d, { attributeFilter: ['open'] }); });
      await close(); await page.evaluate(async () => { await told; }); await page.waitForTimeout(500); assert.deepEqual(await now(), [true, '/store', 'find']);
      await keyboard.press('Escape'); await a.closed(); await a.at('/');
    }
  }),
  it('finds them without the server too', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada }), { page } = a, c = await cable(a);
    await gone(a, c); await type(a, 'idiot'); await mine(a).getByText('Idioteque · Radiohead').waitFor(); await page.getByText('The store can’t be reached right now.').waitFor();
    await page.fill('#find', 'air'); await mine(a).getByText('Airbag · Radiohead').waitFor();
    await mine(a).getByRole('button', { name: 'Play Airbag from OK Computer' }).click(); await page.waitForFunction(() => /^OK Computer isn’t on this device/.test(document.querySelector('#store-note').textContent));
    await page.fill('#find', 'humble'); await page.getByRole('heading', { name: 'No connection' }).waitFor(); assert.equal(await mine(a).count(), 0);
    c.cut = false; await back(a); await page.getByRole('button', { name: /^Play HUMBLE/ }).waitFor();
    // the server is there, and YouTube isn't: that can be tried again
    let down = true; await page.route('**/api/store/search?*', (r) => (down ? r.fulfill({ status: 502, json: { error: 'YouTube didn’t answer' } }) : r.fallback()));
    await page.fill('#find', 'idiote'); await mine(a).waitFor(); await page.getByText('YouTube didn’t answer').waitFor();
    down = false; await page.getByRole('button', { name: 'Try again' }).click(); await page.getByText('YouTube didn’t answer').waitFor({ state: 'detached' });
  }),
]);
