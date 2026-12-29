import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, lch, mix } from '../src/lib/colour.ts';
import { FINISHES, MODELS, THEMES, THEME_IDS, codeOf, paper, readLook, tones, withModel } from '../src/lib/looks.ts';
import { home, suite } from './device.js';
import { app, own, signIn, somebody, until } from './steps.js';

// from oklch() to how a screen writes it, by the browser's own rules and not ours
const solid = (page, colours) => page.evaluate((colours) => { const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); return colours.map((v) => { c.fillStyle = v; c.fillRect(0, 0, 1, 1); return `#${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`; }); }, colours);
const css = (d, name, of = ':root') => d.page.evaluate(([name, of]) => getComputedStyle(document.querySelector(of)).getPropertyValue(name).trim(), [name, of]);
const dressed = (d, code) => d.page.waitForFunction((code) => window.__cd?.stage.look?.code === code && document.documentElement.style.getPropertyValue('--ink'), code);
const keptBy = async (s, who) => (await s.call.as(who)('/api/home')).data.user.preferences.look;
const inSight = (d, name) => d.page.waitForFunction((name) => { const l = [...document.querySelectorAll('.look')].find((l) => l.textContent.startsWith(name))?.getBoundingClientRect(), r = document.querySelector('.looks')?.getBoundingClientRect(); return l && l.left >= r.left && l.right <= r.right; }, name);
const pick = (d, name) => d.page.getByRole('radio', { name, exact: true }).check();

test('a look is read back from its code, and nothing else is read as one', () => {
  for (const id of THEME_IDS) assert.equal(readLook(id).code, id);
  const code = 'night-r7a3b2c-walnut-dffb347-light', look = readLook(code);
  assert.deepEqual([look.code, look.finish, look.display, look.dark, look.name], [code, 'walnut', '#ffb347', false, 'Night']);
  assert.equal(codeOf('night', look.changes), code);
  assert.equal(readLook('night-black-dark').code, 'night', 'what is as it was isn’t a change');
  for (const bad of [undefined, null, 7, {}, '', 'nope', 'Night', 'night-', 'night--dark', 'night-dark-light', 'night-r12345', 'night-r1234567', 'night-rGGGGGG', 'night-r7a3b2c-r7a3b2c', 'night-url(x)', 'night-r7a3b2c;color:red', '<img src=x>', '__proto__', 'constructor', 'night-constructor', 'night-__proto__', ' night', 'night walnut', `night${'-dark'.repeat(80)}`]) assert.equal(readLook(bad), null, String(bad));
});

test('which player it is is a part of the code, and one that is chosen brings what it is at its best in', () => {
  assert.equal(readLook('night-other'), null); MODELS.other = { name: 'Other', finish: 'ivory' };
  try {
    const { code, model, finish } = readLook('night-other'); assert.deepEqual([code, model, finish], ['night-other', 'other', 'black'], 'by itself it changes nothing else');
    assert.equal(readLook('night-light-dffb347-walnut-other-r7a3b2c').code, 'night-r7a3b2c-other-walnut-dffb347-light');
    assert.equal(readLook('studio-classic').code, 'studio'); assert.equal(readLook('night-valve').code, 'night');
    for (const bad of ['other', 'night-other-other', 'night-other-classic', 'night-Other', 'night-others', 'night-model']) assert.equal(readLook(bad), null, bad);
    const then = (from, model) => { const l = readLook(from); return codeOf(l.theme, { ...l.changes, ...withModel(l, model) }); };
    assert.equal(then('night', 'other'), 'night-other-ivory'); assert.equal(then('night-other-ivory', 'valve'), 'night', 'and back'); assert.equal(then('night-other-ivory', 'classic'), 'night-classic', 'which comes in what the room has');
    assert.equal(then('night-walnut', 'other'), 'night-other-walnut', 'what somebody chose stays'); assert.equal(then('night-other-walnut', 'classic'), 'night-walnut');
  } finally { delete MODELS.other; }
});

test('every theme has a player of its own, and what somebody made before that keeps the one it was made with', () => {
  assert.equal(new Set(THEME_IDS.map((id) => THEMES[id].model)).size, THEME_IDS.length);
  for (const id of THEME_IDS) {
    const { model } = THEMES[id], other = THEMES[id].finish === 'red' ? 'mint' : 'red';
    assert.equal(readLook(id).model, model);
    for (const code of [`${id}-${other}`, `${id}-r7a3b2c`, `${id}-d00ff00`, `${id}-${THEMES[id].dark ? 'light' : 'dark'}`]) { const l = readLook(code); assert.deepEqual([l.model, l.code], ['classic', code]); assert.equal(codeOf(id, l.changes), code); }
    // one that is made now says which it is, unless that is the classic one
    const code = codeOf(id, { finish: other }), l = readLook(code); assert.deepEqual([l.model, l.finish, l.code], [model, other, code]);
    assert.equal(codeOf(id, { ...l.changes, finish: THEMES[id].finish }), id, 'and back');
  }
});

test('light letters have a plate behind them on whatever is light or coloured', () => {
  for (const finish of ['white', 'jelly', 'cobalt', 'ivory', 'grey', 'mint', 'yellow', 'red']) assert.equal(readLook(`studio-${finish}`).plate, '#101113', finish);
  for (const finish of ['black', 'piano']) assert.equal(readLook(`studio-${finish}`).plate, undefined, finish);
});

const records = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#808080', '#7f97ad', '#120f10', '#f4f1e8'];

test('what is written on a room can be read, whatever record is playing', () => {
  for (const id of THEME_IDS.filter((id) => id !== 'studio')) for (const record of [null, ...records]) {
    const { room, ink } = tones(readLook(id), record);
    assert.ok(contrast(room, mix(ink, room, 0.86)) >= 4.5, `${id} with ${record}: ${ink} on ${room} is ${contrast(room, ink).toFixed(2)}`);
    const card = mix(ink, room, 0.07); if (!record) assert.ok(contrast(card, mix(ink, card, 0.86)) >= 4.5, `${id}, where the server is chosen`);
  }
  // rooms somebody made
  for (const id of THEME_IDS) for (const c of records) { const { room, ink } = tones(readLook(codeOf(id, { room: c }))); assert.ok(contrast(room, ink) >= 4.5, `${id} in ${c}: ${ink} on ${room}`); }
  // and what the player says, on its glass
  for (const finish of Object.keys(FINISHES)) for (const display of ['#000000', '#ffffff', '#ff0000', '#0000ff', '#ffb347']) { const l = readLook(codeOf('studio', { finish, display })); if (l.plate) assert.ok(contrast(l.plate, display) > 2.4, `${display} on ${l.plate}`); }
});

test('Soda stays yellow whatever record plays, with its blue ink and a heart that is red', () => {
  const soda = readLook('soda'), degrees = (hex) => lch(hex)[2] * (180 / Math.PI), own = degrees(soda.room);
  for (const record of records) {
    const { room, ink } = tones(soda, record), [light, colour] = lch(room), turn = degrees(room) - own;
    assert.ok(turn > -6 && turn < 2 && light > 0.87 && light < 0.91 && colour > 0.16, `${record} makes it ${room}`); // greener or duller than that is khaki, more orange is peach
    assert.equal(ink, '#1d1ff2'); assert.ok(contrast(room, '#e0243b') >= 3, `a heart on ${room}`);
  }
  assert.notEqual(tones(soda, '#ff0000').room, tones(soda, '#00ff00').room, 'but it does go along a little');
  assert.equal(tones(soda, '#808080').room, tones(soda, '#000000').room);
  // the other looks take a record's hue as it is, as far as they take it
  assert.deepEqual(['jelly', 'concrete', 'night', 'rain'].map((id) => tones(readLook(id), '#0000ff').room), ['#d2def6', '#505661', '#111826', '#141f35']);
});

test('Bubblegum has the colours of the brand, and stays that pink whatever record plays', () => {
  const gum = readLook('bubblegum'), [, , own] = lch(gum.room); assert.deepEqual([gum.room, gum.ink, gum.display, gum.pageInk], ['#ff4aa2', '#0a0a0a', '#ff4aa2', '#0a0a0a']);
  assert.equal(paper(readLook('bubblegum-dark')).room, '#0a0a0a', 'and dark is its black');
  for (const record of records) {
    const { room, ink } = tones(gum, record), [light, colour, hue] = lch(room), turn = Math.atan2(Math.sin(hue - own), Math.cos(hue - own)) * (180 / Math.PI);
    assert.ok(Math.abs(turn) < 7 && light > 0.66 && light < 0.7 && colour > 0.19, `${record} makes it ${room}`);
    assert.equal(ink, '#0a0a0a'); assert.ok(contrast(room, '#ffffff') >= 3, `a white heart on ${room}`);
  }
});

test('the player can be of cobalt, in Soda by itself and in any other look', () => {
  assert.equal(readLook('soda').finish, 'cobalt'); assert.equal(readLook('soda-cobalt').code, 'soda');
  const { code, finish } = readLook('studio-cobalt'); assert.deepEqual([code, finish], ['studio-cobalt', 'cobalt']);
  assert.equal(readLook('soda-aluminium').code, 'soda-aluminium');
});

suite('looks', (it) => [
  it('one is chosen in the settings, and is there on every device', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    assert.equal(await a.page.getByRole('radio', { name: 'Studio', exact: true }).isChecked(), true);
    assert.equal(await a.page.evaluate(() => document.documentElement.style.length), 3, 'the first look leaves the style sheet alone');
    assert.deepEqual([await css(a, '--room', '.store'), await css(a, '--ink', '.store')], ['#f6f6f8', '#1d1d1f']);
    await pick(a, 'Night'); await dressed(a, 'night');
    assert.equal(await a.page.evaluate(() => __cd.player.look.finish), 'black');
    assert.equal(await css(a, 'color-scheme', '.store'), 'dark only'); assert.equal(await a.page.locator('meta[name=theme-color]').getAttribute('content'), THEMES.night.room);
    // on with the keyboard
    await a.page.keyboard.press('ArrowRight'); await dressed(a, 'rain');
    await a.page.keyboard.press('ArrowLeft'); await a.page.keyboard.press('ArrowLeft'); await dressed(a, 'concrete');
    await a.page.waitForFunction(() => document.activeElement.value === 'concrete');
    for (let n = 0; n < 40 && await keptBy(s, ada) !== 'concrete'; n++) await a.page.waitForTimeout(50);
    const b = await on({ as: ada }); await dressed(b, 'concrete');
    // the colour of a record, the way this room takes it
    await b.page.evaluate(() => { __cd.room('#ffff00', 0); });
    assert.equal(await css(b, '--room'), tones(readLook('concrete'), '#ffff00').room);
    // nothing in it is made stronger, as all of it could be read before
    for (const c of ['#6d5f64', '#636367', '#cc2222']) { await b.page.evaluate((c) => { __cd.room(c, 0); }, c); assert.deepEqual([await css(b, '--softly'), await css(b, '--marked')], ['', ''], c); }
    const c = await on(); await dressed(c, 'studio');
  }),
  it('it is there from the first moment', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    await pick(a, 'Walnut'); await dressed(a, 'walnut');
    const p = await a.context.newPage();
    await p.route('**/api/**', (route) => route.abort());
    await p.route('**/src/main.tsx*', (route) => route.abort()); // so this is the page before any of the app has come
    await p.goto(home, { waitUntil: 'domcontentloaded' });
    assert.deepEqual(await p.evaluate(() => { const { style } = document.documentElement; return [style.getPropertyValue('--room'), style.getPropertyValue('--ink'), style.colorScheme, document.querySelector('meta[name=theme-color]').content]; }), [THEMES.walnut.room, THEMES.walnut.ink, 'dark only', THEMES.walnut.room]);
    await p.evaluate(() => localStorage.setItem('seedee.look', '{nonsense')); await p.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await p.evaluate(() => document.documentElement.style.length), 0);
    await p.unroute('**/src/main.tsx*'); await p.reload(); await p.getByText('The server isn’t answering').waitFor(); // and the app gets over it
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue('--room')), THEMES.studio.room);
  }),
  it('it belongs to whoever chose it: a guest takes it along into the account they make, and nobody else gets it', async ({ s, on }) => {
    const bob = await s.member('Bob'); await s.member('Eve'); // who can let others in
    const a = await on(), { page } = a, kept = () => page.evaluate(() => localStorage.getItem('seedee.look')), out = async () => { await own(a, 'Settings'); await page.getByRole('button', { name: 'Sign out' }).click(); await a.closed(); await page.getByRole('link', { name: 'Sign in' }).waitFor(); };
    const take = async (code) => { await page.goto(`${home}/look/${code}`); await page.getByRole('button', { name: 'Use this look' }).click(); await a.closed(); await dressed(a, code); await page.reload(); await a.view('browse'); await dressed(a, code); };
    await take('night-white');
    // somebody who has an account wears what they chose there, which is nothing yet
    await signIn(a, bob); await dressed(a, 'studio'); assert.equal(await keptBy(s, bob), undefined); await out(); await dressed(a, 'studio'); assert.equal(await kept(), null);
    await take('walnut-white'); await page.evaluate(async () => { await (await import('/src/lib/preferences.ts')).prefer({ translateTo: 'fr' }); });
    await page.getByRole('link', { name: 'Sign in' }).click(); await page.getByRole('link', { name: 'Create an account' }).click();
    const form = page.locator('.auth'); await form.getByLabel('Name').fill('Ada'); await form.getByLabel('Email').fill('ada@example.com'); await form.getByLabel('Password').fill('correct horse'); await form.getByRole('button', { name: 'Create account' }).click();
    await own(a, 'Settings', 'Ada'); await page.getByRole('radio', { name: 'Your Walnut' }).waitFor(); await dressed(a, 'walnut-white');
    const ada = (await s.call('/api/sign-in', { method: 'POST', body: { email: 'ada@example.com', password: 'correct horse' } })).data;
    assert.equal((await s.call.as(ada)('/api/home')).data.user.preferences.translateTo, 'fr', 'with the rest of what they chose'); assert.equal(await keptBy(s, ada), 'walnut-white walnut-white');
    await page.click('#store-home'); await out(); await dressed(a, 'studio'); assert.equal(await kept(), null);
    await signIn(a, bob); await dressed(a, 'studio'); await own(a, 'Settings', 'Bob'); await page.getByRole('radio', { name: 'Studio', exact: true }).waitFor();
    assert.equal(await page.getByRole('radio', { name: /^Your / }).count(), 0); await pick(a, 'Rain'); await dressed(a, 'rain'); await until(async () => await keptBy(s, bob) === 'rain');
  }),
  it('somebody makes their own, and it stays when they choose another', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' }), save = a.page.getByRole('button', { name: 'Save', exact: true });
    await pick(a, 'Walnut'); await a.page.click('text=Make your own');
    await a.page.getByLabel('Room', { exact: true }).fill('#2244aa'); await pick(a, 'White'); await a.page.getByLabel('Display', { exact: true }).fill('#66ffcc'); await a.page.click('.making >> text=Dark');
    const code = 'walnut-r2244aa-turntable-white-d66ffcc-dark';
    await dressed(a, code); assert.equal(await css(a, 'color-scheme', '.store'), 'dark only');
    await a.page.click('.making >> text=Cancel'); await dressed(a, 'walnut'); assert.equal(await keptBy(s, ada), 'walnut', 'it was only tried');
    await a.page.waitForFunction(() => document.activeElement.value === 'walnut'); // the keyboard goes on from there
    await a.page.click('text=Make your own'); await pick(a, 'White'); await save.click();
    await a.page.getByRole('radio', { name: 'Your Walnut' }).waitFor(); assert.equal(await keptBy(s, ada), 'walnut-turntable-white walnut-turntable-white');
    await pick(a, 'Rain'); await dressed(a, 'rain'); await pick(a, 'Your Walnut'); await dressed(a, 'walnut-turntable-white');
    await a.page.reload(); await a.view('browse'); await dressed(a, 'walnut-turntable-white'); await inSight(a, 'Your Walnut'); // further on in the row than fits
    await a.page.click('text=Change'); await pick(a, 'Black'); await save.click(); await dressed(a, 'walnut-turntable-black'); await a.page.getByRole('radio', { name: 'Your Walnut' }).waitFor();
    assert.equal(await a.page.getByRole('radio', { name: 'Your Walnut' }).count(), 1);
    await a.page.click('text=Change'); await a.page.click('text=Remove'); await dressed(a, 'walnut'); assert.equal(await a.page.getByRole('radio', { name: 'Your Walnut' }).count(), 0);
  }),
  it('what can be done with one’s own never lies over its name', async ({ s, on }) => {
    const ada = await s.member('Ada'); await s.call.as(ada)('/api/account/preferences', { method: 'PATCH', body: { look: 'bubblegum-white bubblegum-white' } });
    const a = await on({ as: ada, at: '/settings', viewport: { width: 1280, height: 820 } }); await a.page.getByRole('button', { name: 'Change this look' }).waitFor();
    for (const width of [1280, 1091, 900, 380]) {
      await a.page.setViewportSize({ width, height: 820 });
      const { name, pass } = await a.page.evaluate(() => { const look = document.querySelector('.look:has(:checked)'), r = document.createRange(), box = ({ left, right, top, bottom }) => ({ left, right, top, bottom }); r.selectNodeContents(look.querySelector('.view + span')); return { name: box(r.getBoundingClientRect()), pass: box(look.querySelector('.pass').getBoundingClientRect()) }; });
      assert.ok(pass.top >= name.bottom || pass.left >= name.right, `${width}: ${JSON.stringify({ name, pass })}`);
    }
  }),
  it('another player is chosen from pictures of them, also with the keyboard, and comes in what suits it', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada }), { page } = a, save = page.getByRole('button', { name: 'Save', exact: true });
    // one more than there are, which looks like the first
    const more = (file, from, to) => page.route(file, async (r) => { const there = await r.fetch(), body = await there.text(); assert.ok(body.includes(from), file); await r.fulfill({ response: there, body: body.replace(from, to) }); });
    await more('**/src/lib/looks.ts*', 'MODELS = {', "MODELS = { other: { name: 'Other', finish: 'ivory' },"); await more('**/src/cd/models/index.js*', 'BUILD = {', 'BUILD = { other: classic,');
    await page.route('**/looks/models/other.webp', async (r) => r.fulfill({ response: await r.fetch({ url: `${home}/looks/models/classic.webp` }) }));
    await page.goto(`${home}/settings`); await page.click('text=Make your own');
    const players = page.getByRole('radiogroup', { name: 'Player' }), of = page.getByRole('radiogroup', { name: 'Made of' }), is = async (code, model, finish) => { await dressed(a, code); assert.equal(await page.evaluate(() => __cd.player.model), model); assert.equal(await of.getByRole('radio', { name: finish, exact: true }).isChecked(), true); };
    await is('studio', 'classic', 'Aluminium'); assert.equal(await players.getByRole('radio', { name: 'Classic' }).isChecked(), true);
    assert.ok(await players.locator('img').evaluateAll((all) => Promise.all(all.slice(0, 2).map((i) => i.decode().then(() => i.naturalWidth === 224)))).then((all) => all.every(Boolean)));
    await pick(a, 'Other'); await is('studio-other-ivory', 'other', 'Ivory');
    await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.activeElement.name === 'model' && __cd.player.model !== 'other'); await page.keyboard.press('ArrowLeft'); await is('studio-other-ivory', 'other', 'Ivory');
    await pick(a, 'Classic'); await is('studio', 'classic', 'Aluminium');
    await pick(a, 'Red'); await pick(a, 'Other'); await is('studio-other-red', 'other', 'Red');
    await save.click(); await page.getByRole('radio', { name: 'Your Studio' }).waitFor(); await until(async () => await keptBy(s, ada) === 'studio-other-red studio-other-red');
  }),
  it('one is passed on, and seen before it is taken', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    await a.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await pick(a, 'Jelly'); await a.page.click('text=Make your own'); await a.page.getByLabel('Room', { exact: true }).fill('#cc3355'); await a.page.getByRole('button', { name: 'Save', exact: true }).click(); await dressed(a, 'jelly-rcc3355-frame');
    await a.page.getByRole('button', { name: 'Share this look' }).click(); await a.page.getByText('Link copied').waitFor();
    const link = await a.page.evaluate(() => navigator.clipboard.readText()); assert.equal(link, `${home}/look/jelly-rcc3355-frame`);
    const b = await on({ at: link.slice(home.length) }); await dressed(b, 'jelly-rcc3355-frame');
    assert.equal(await b.page.evaluate(() => localStorage.getItem('seedee.look')), null);
    await b.page.click('text=Not now'); await b.closed(); await dressed(b, 'studio');
    await b.page.goto(link); await b.page.click('text=Use this look'); await b.closed(); await dressed(b, 'jelly-rcc3355-frame');
    await b.page.reload(); await b.view('browse'); await dressed(b, 'jelly-rcc3355-frame');
    // in the app by its code, which is where one's own are made; it can be changed like any other
    await a.page.click('text=Make your own'); assert.equal(await a.page.getByLabel('Shared look').count(), 0, 'a page has links for that'); await app(a, '/settings'); await a.page.click('text=Make your own'); await a.page.getByLabel('Shared look').fill(' night-walnut '); await dressed(a, 'night-walnut'); await a.page.click('.making >> text=Light');
    await a.page.getByRole('button', { name: 'Save', exact: true }).click(); await a.page.getByRole('radio', { name: 'Your Night' }).waitFor(); assert.equal(await keptBy(s, ada), 'night-walnut-light night-walnut-light jelly-rcc3355-frame');
    // what can't copy by itself says what there is to copy
    await a.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); }); await a.page.getByRole('button', { name: 'Share this look' }).click(); assert.equal(await a.page.getByLabel('Copy this').inputValue(), 'night-walnut-light');
  }),
  it('a broken code is refused and changes nothing', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: `/look/${encodeURIComponent('night-r12;--ink:red')}` });
    await a.page.getByText('No look here').waitFor(); await dressed(a, 'studio');
    await app(a, '/settings'); await a.page.click('text=Make your own'); await a.page.getByLabel('Shared look').fill('https://example.com/look/<img src=x onerror=alert(1)>'); await a.page.getByRole('button', { name: 'Save', exact: true }).click();
    await a.page.getByText('This link or code isn’t complete').waitFor(); await dressed(a, 'studio'); assert.equal(await a.page.locator('.making').count(), 1, 'nothing is saved');
    // an account can hold anything as well: what can't be read is left out
    await s.call.as(ada)('/api/account/preferences', { method: 'PATCH', body: { look: 'rain nonsense night-white <b> night-white jelly studio-hologram-red' } });
    const b = await on({ as: ada, at: '/settings' }); await dressed(b, 'rain'); assert.equal(await b.page.getByRole('radio').count(), THEME_IDS.length + 1);
    // but what a newer app may have written stays there for it
    await pick(b, 'Walnut'); await dressed(b, 'walnut'); assert.equal(await keptBy(s, ada), 'walnut night-white studio-hologram-red');
  }),
  it('without the server the room goes back to what is saved', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings' });
    await pick(a, 'Rain'); await dressed(a, 'rain');
    await a.page.route('**/api/account/preferences', (route) => route.abort());
    await a.page.getByRole('radio', { name: 'Jelly', exact: true }).click(); await a.page.getByText('The server didn’t answer').waitFor(); await dressed(a, 'rain');
    assert.equal(await a.page.getByRole('radio', { name: 'Rain', exact: true }).isChecked(), true);
  }),
  it('a room that is alive moves only while it can be seen, and not for those who want it still', async ({ s, on }) => {
    const ada = await s.member('Ada'), choose = (look) => s.call.as(ada)('/api/account/preferences', { method: 'PATCH', body: { look } });
    for (const look of ['rain', 'soda']) {
      await choose(look);
      const a = await on({ as: ada }), time = () => a.page.evaluate(() => __cd.stage.bg.uTime.value), wait = () => a.page.waitForTimeout(400);
      await dressed(a, look); await wait(); assert.equal(await time(), 0, look);
      await a.page.emulateMedia({ reducedMotion: 'no-preference' }); await a.page.reload(); await a.view('browse'); await dressed(a, look);
      await a.page.waitForFunction(() => __cd.stage.bg.uTime.value > 0.2);
      await a.page.click('text=Collection'); await a.page.waitForFunction(() => document.querySelector('#store').open); const t = await time(); await wait(); assert.equal(await time(), t, look);
      await a.page.click('#store-home'); await a.closed(); await a.page.waitForFunction((t) => __cd.stage.bg.uTime.value > t, t);
    }
  }),
  it('in Soda the title beside the player comes up like a bubble, unless motion is unwanted', async ({ on }) => {
    const a = await on(), { page } = a, size = () => page.evaluate(() => getComputedStyle(document.querySelector('.sleeve h2')).scale);
    const wear = (code) => page.evaluate(async (code) => { const [{ tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]); tryOn(readLook(code)); }, code);
    const becomes = (v) => page.waitForFunction((v) => getComputedStyle(document.querySelector('.sleeve h2')).scale === v, v);
    await wear('soda'); assert.equal(await size(), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await becomes('0.8');
    await page.evaluate(() => { window.sizes = new Set(); const h = document.querySelector('.sleeve h2'), note = () => { sizes.add(getComputedStyle(h).scale); requestAnimationFrame(note); }; note(); });
    await page.click('#load'); await a.view('playing'); await becomes('none'); assert.ok(await page.evaluate(() => sizes.size > 3), 'it comes up to its size, not all at once');
    await wear('studio'); await page.click('#eject'); await a.view('browse'); await becomes('1');
  }),
  it('it can change while a radio plays and gets longer: the music and the shelf don’t notice', async ({ s, on }) => {
    const a = await on({ as: await s.member('Ada'), at: '/album/MPREb_okcomp' }), { page } = a, songs = () => page.evaluate(() => __cd.catalog[__cd.S.loaded].tracks.length), shelf = ['Airbag radio', 'Kid A'];
    s.yt.lasting(200); let more; const held = new Promise((ok) => { more = ok; }); await page.route('**/api/store/radio/*', async (r) => { await held; return r.fallback(); });
    await page.locator('.list').getByRole('button', { name: 'Start radio from Airbag' }).click(); await a.view('playing'); await a.playing();
    const n = await songs(); await page.locator('#tracks li > button:first-child').nth(n - 2).click(); await a.playing(); const title = await a.title();
    await page.evaluate(() => { window.stops = 0; __cd.deck.el.addEventListener('pause', () => { window.stops++; }); document.querySelector('.me').click(); });
    await page.waitForSelector('[role=menu]', { state: 'attached' }); await page.evaluate(() => document.querySelector('[role=menuitem][href="/settings"]').click()); // out of sight while a disc plays
    await pick(a, 'Walnut'); await dressed(a, 'walnut'); more(); await pick(a, 'Rain'); await page.waitForFunction((n) => __cd.catalog[__cd.S.loaded].tracks.length > n, n); await dressed(a, 'rain'); await pick(a, 'Jelly'); await dressed(a, 'jelly');
    assert.deepEqual([await a.shelf(), await a.title(), await page.evaluate(() => [__cd.deck.playing, window.stops])], [shelf, title, [true, 0]]);
    await page.click('#store-home'); await a.closed(); await a.view('playing'); assert.equal(await page.locator('#tracks li').count(), await songs());
    await page.click('#eject'); await a.view('browse'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); assert.deepEqual(await a.shelf(), ['Kid A']);
  }),
  it('lyrics that wait, what is under them and the panel for languages can be read in every look', async ({ on }) => {
    const a = await on(), { page } = a, lines = ['Sirat niyar', 'Or katan', 'Hello again'].map((text, i) => ({ text, start: i * 60, end: i * 60 + 60, say: `Say ${i}`, in: `In ${i}`, ...(i === 1 && { back: true }) }));
    await page.route('**/api/lyrics?*', (r) => r.fulfill({ json: { kind: 'lines', source: 'LRCLIB', lang: 'he', lines } }));
    await page.click('#load'); await a.view('playing'); await a.playing(); await page.getByRole('button', { name: 'Lyrics' }).click(); await page.locator('.line small').first().waitFor(); await page.evaluate(() => __cd.deck.pause()); await page.getByRole('button', { name: 'Translate' }).click();
    const over = ([r, g, b, o], [R, G, B]) => `#${[[r, R], [g, G], [b, B]].map(([x, y]) => Math.round(x * o + y * (1 - o)).toString(16).padStart(2, '0')).join('')}`;
    for (const id of THEME_IDS) for (const record of id === 'studio' ? ['#f0b83c', '#8fa6bd', '#c8102e', '#7b756c', '#b9614f', '#e8e8eb'] : [null]) {
      const c = await page.evaluate(async ([id, record]) => {
        const [{ fill, tryOn }, { readLook }] = await Promise.all([import('/src/lib/look.ts'), import('/src/lib/looks.ts')]); tryOn(readLook(id)); if (record) fill(record); await new Promise((r) => setTimeout(r, 80));
        const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'), raw = (v) => { x.clearRect(0, 0, 1, 1); x.fillStyle = v; x.fillRect(0, 0, 1, 1); const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; }, of = (q, k) => raw(getComputedStyle(document.querySelector(q))[k]);
        const wait = '.lines li:not([data-back]) .line:not([data-lit])';
        return { room: raw(getComputedStyle(document.documentElement).getPropertyValue('--room')), big: of(wait, 'color'), small: of(`${wait} small`, 'color'), back: of('.lines li[data-back] .line:not([data-lit])', 'color'), panel: of('.languages > div', 'backgroundColor'), text: of('.languages > div', 'color'), option: of('.languages option', 'color'), list: of('.languages option', 'backgroundColor') };
      }, [id, record]);
      // on the colours in the middle not even white comes to 4.5
      for (const [text, on, least] of [['big', 'room', 3.4], ['small', 'room', record ? 3.4 : 4], ['back', 'room', record ? 3.4 : 4], ['text', 'panel', record ? 4 : 4.5], ['option', 'list', 7]]) assert.ok(contrast(over(c[text], c[on]), over(c[on], c[on])) >= least, `${id} ${record ?? ''}: ${text} on ${on} is ${contrast(over(c[text], c[on]), over(c[on], c[on])).toFixed(2)}`);
      if (id !== 'studio') assert.equal(over(c.panel, c.panel), THEMES[id].room, 'the panel is of the room, whatever is playing');
    }
  }),
  it('Rewind has its own colours and type, and its picture is the same in every look', async ({ s, on }) => {
    const ada = await somebody(s), seen = [];
    await ada.send(...['01-02', '03-14', '03-15', '06-20'].map((day) => ({ at: Date.parse(`2025-${day}T12:00Z`), song: 'airbag00000', title: 'Airbag', artist: 'Radiohead', artistId: 'UCr_iyUANcn9OX_yy9piYoLw', album: 'OK Computer', disc: 'MPREb_okcomp', ms: 2 * 36e5, heard: 2 * 36e5 })));
    const a = await on({ as: ada.person, at: '/replay?by=year&on=2025-06-01' }), { page } = a;
    for (const look of ['studio', 'walnut-dark', 'rain']) {
      await ada.me('/api/account/preferences', { method: 'PATCH', body: { look } }); await page.goto(`${home}/rewind/2025`); await dressed(a, look);
      await page.waitForSelector('.story'); const type = await page.evaluate(() => { const l = getComputedStyle(document.querySelector('.story')); return [getComputedStyle(document.querySelector('.story h2')).fontFamily, l.getPropertyValue('--room'), l.getPropertyValue('--ink')]; });
      while (!await page.locator('.card canvas').count()) await page.keyboard.press('ArrowRight');
      await page.waitForSelector('.words .cta:not([disabled])'); // it can be saved once it is drawn
      seen.push([...type, await page.evaluate(() => document.querySelector('.card canvas').toDataURL())]);
    }
    // a graphics card does not draw the same edge twice to the last bit, so what counts is what can be seen
    const apart = (one, other) => page.evaluate(async (both) => {
      const [p, q] = await Promise.all(both.map(async (src) => { const i = Object.assign(new Image(), { src }); await i.decode(); const g = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }));
      return p.length === q.length ? p.reduce((most, v, i) => Math.max(most, Math.abs(v - q[i])), 0) : 255;
    }, [one, other]);
    const [[font, ...colours], card] = [seen[0].slice(0, 3), seen[0][3]]; assert.match(font, /^"?Instrument Sans/);
    for (const [n, look] of [[1, 'walnut-dark'], [2, 'rain']]) {
      assert.deepEqual(seen[n].slice(0, 3), [font, ...colours], look);
      const most = await apart(card, seen[n][3]); assert.ok(most <= 4, `${look}: the card is ${most} of 255 away from the first`);
    }
  }),
  it('the pages can be read in every look', async ({ on }) => {
    const { page } = await on(), looks = [...THEME_IDS, 'studio-dark', 'walnut-dark', 'night-light', 'jelly-dark', 'soda-dark', 'bubblegum-dark'].map((c) => [c, paper(readLook(c))]);
    for (const [code, p] of looks) {
      const names = Object.keys(p).filter((k) => k !== 'scheme'), c = Object.fromEntries((await solid(page, names.map((k) => p[k]))).map((hex, i) => [names[i], hex]));
      for (const [a, b, least] of [['ink', 'room', 7], ['ink', 'fill', 7], ['ink', 'pressed', 4.5], ['ink', 'raised', 4.5], ['soft', 'room', 4.5], ['soft', 'fill', 4.5], ['on-ink', 'ink', 7], ['alarm', 'room', 4.5], ['faint', 'blank', 3], ...(p.slab ? [['on-slab', 'slab', 7]] : [])]) assert.ok(contrast(c[a], c[b]) >= least, `${code}: ${a} on ${b} is ${contrast(c[a], c[b]).toFixed(2)}`);
      if (p.scheme === 'only dark') assert.ok(contrast(c.slab, c.room) < 2, `${code}: a dark page stays dark`);
    }
  }),
]);
