import assert from 'node:assert/strict';
import { after } from 'node:test';
import { lrclib, services } from '../../server/tests/lyrics.js';
import { suite } from './device.js';

const every = (n, line) => Array.from({ length: n }, (_, i) => line(i + 1, `${String(Math.floor(i * 10 / 60)).padStart(2, '0')}:${String(i * 10 % 60).padStart(2, '0')}`)).join('\n');
const LINES = every(20, (n, t) => `[${t}.00]This is line ${n}`), WORDS = every(20, (n, t) => `[${t}.00]<${t}.00>One <${t}.50>two <${t.slice(0, 4)}${+t[4] + 6}.00>number${n}`);
// Each test has its own made-up services, because they run side by side.
const all = await Promise.all(Array.from({ length: 4 }, services));
after(() => all.forEach((x) => x.close()));
const giving = (made, words) => { made.answers['lrclib.net/api/search'] = typeof words === 'number' ? words : lrclib(0, words); };
async function open(a) {
  await a.page.click('#load'); await a.view('playing'); await a.playing();
  await a.page.getByRole('button', { name: 'Lyrics' }).click();
}
// Sets the song to a time, until it plays there.
const seek = (a, to) => a.page.waitForFunction((to) => { const { el } = __cd.deck, there = el.currentTime >= to && el.currentTime < to + 4; if (!there && el.readyState) el.currentTime = to; return there && el.readyState > 2; }, to);
const sung = (a, text) => a.page.waitForFunction((t) => document.querySelector('.line[aria-current]')?.textContent.trim() === t, text);
const place = (a) => a.page.evaluate(() => { const box = document.querySelector('.lines').getBoundingClientRect(), line = document.querySelector('.line[aria-current]').getBoundingClientRect(); return line.top >= box.top && line.bottom <= box.top + box.height * 0.6; });

suite('lyrics', (it) => [
  it('they follow the song, word by word, and a touch on a line plays from there', async ({ s, on }) => {
    const [made] = all, a = await on();
    s.yt.lasting(320); giving(made, { syncedLyrics: WORDS });
    await open(a); await sung(a, 'One two number1');
    assert.equal(await a.page.textContent('.lyrics .credit p'), 'Lyrics from LRCLIB');
    assert.deepEqual([await a.page.locator('#tracks').count(), await a.page.locator('.sleeve').getAttribute('aria-label')], [0, 'Lyrics']);
    await seek(a, 103); await sung(a, 'One two number11'); assert.ok(await place(a), 'it is in sight');
    assert.deepEqual(await a.page.$$eval('.line[data-lit] span', (w) => w.map((x) => x.hasAttribute('data-lit'))), [true, true, false]);
    await seek(a, 106.5); await a.page.waitForFunction(() => document.querySelectorAll('.line[data-lit] span[data-lit]').length === 3);
    // also when it is paused
    await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing);
    await a.page.getByRole('button', { name: 'One two number14' }).click();
    await a.page.waitForFunction(() => __cd.deck.playing && __cd.deck.el.currentTime >= 130); await sung(a, 'One two number14');
    assert.ok(await a.page.evaluate(() => __cd.deck.el.currentTime) < 135);
    // with the keys: one stop for the whole list, and the arrows go through it
    await a.page.focus('.line[tabindex="0"]'); await a.page.keyboard.press('ArrowDown');
    assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'One two number15');
    assert.equal(await a.page.locator('.line[tabindex="0"]').count(), 1);
    await a.page.keyboard.press('Enter'); await sung(a, 'One two number15');
  }, { FAKE_LYRICS: all[0].url }),
  it('somebody who looks around is left alone for a moment; the choice stays on this device', async ({ s, on }) => {
    const [, made] = all, a = await on(), top = () => a.page.evaluate(() => document.querySelector('.lines').scrollTop);
    s.yt.lasting(320); giving(made, { syncedLyrics: LINES });
    await open(a); await seek(a, 101); await sung(a, 'This is line 11');
    const there = await top();
    assert.ok(there > 0);
    await a.page.hover('.lines'); await a.page.mouse.wheel(0, -600); await a.page.waitForFunction(() => document.querySelector('.lines').scrollTop === 0);
    assert.equal(await a.page.evaluate(async () => { document.querySelector('.lines').dispatchEvent(new WheelEvent('wheel')); __cd.deck.el.currentTime = 111; await new Promise((ok) => setTimeout(ok, 1200)); return document.querySelector('.lines').scrollTop; }), 0, 'the next line doesn’t pull it back');
    await sung(a, 'This is line 12'); assert.ok(await place(a), 'but it comes back by itself');
    // the next song has its own
    giving(made, { plainLyrics: 'Only text\n\nwithout times' });
    await a.page.evaluate(() => document.querySelector('#next').click()); // it was asked for ahead, with the old answer
    await sung(a, 'This is line 1');
    await a.page.click('#next'); await a.page.waitForFunction(() => document.querySelector('.lines[data-plain]')?.textContent === 'Only textwithout times');
    const loud = () => a.page.evaluate(() => __cd.deck.volume), was = await loud(); await a.page.focus('.lines[data-plain]'); await a.page.keyboard.press('ArrowDown'); await a.page.waitForTimeout(150); assert.equal(await loud(), was, 'here an arrow scrolls the words');
    await a.page.reload(); await a.view('browse');
    await a.page.click('#load'); await a.view('playing');
    assert.equal(await a.page.getByRole('button', { name: 'Lyrics' }).getAttribute('aria-pressed'), 'true');
    await a.page.getByRole('button', { name: 'Songs' }).click(); assert.equal(await a.page.locator('#tracks li').count(), 11);
  }, { FAKE_LYRICS: all[1].url }),
  it('translation and pronunciation stand under each line, and go with the account', async ({ s, on }) => {
    const [,, made] = all, ada = await s.member(), a = await on({ as: ada }), under = () => a.page.$$eval('.lines li:first-child small', (x) => x.map((e) => e.textContent));
    s.yt.lasting(320); giving(made, { syncedLyrics: '[00:00.00]שלום לך עולם\n[00:05.00]Hello again\n[00:10.00]סירת נייר על המים' });
    await open(a); await sung(a, 'שלום לך עולם');
    assert.equal(await a.page.evaluate(() => getComputedStyle(document.querySelector('.line')).textAlign), 'right');
    assert.equal(await a.page.evaluate(() => document.querySelector('.lines').lang), 'he');
    const track = () => a.page.evaluate(() => __cd.S.track), menu = a.page.getByRole('button', { name: 'Translate' });
    await menu.click();
    await a.page.getByRole('combobox', { name: 'Translation' }).selectOption('en'); await a.page.waitForFunction(() => document.querySelector('.lines small')?.textContent === 'En: שלום לך עולם');
    await a.page.getByRole('switch', { name: 'Pronunciation' }).click(); await a.page.waitForFunction(() => document.querySelectorAll('.lines li:first-child small').length === 2);
    assert.deepEqual([await under(), await a.page.locator('.lines li:nth-child(2) small').count()], [['Sound 1', 'En: שלום לך עולם'], 1], 'what is in Latin letters needs no pronunciation');
    // its keys are its own, and don't work the player
    await a.page.getByRole('combobox', { name: 'Translation' }).focus(); await a.page.keyboard.press('ArrowLeft'); await a.page.keyboard.press('ArrowRight');
    assert.equal(await track(), 0);
    await a.page.getByRole('combobox', { name: 'Translation' }).selectOption('en');
    await a.page.keyboard.press('Escape'); assert.equal(await a.page.getByRole('switch').count(), 0);
    assert.equal(await a.page.evaluate(() => document.body.dataset.view), 'playing');
    const { preferences } = (await s.call.as(ada)('/api/home')).data.user;
    assert.deepEqual([preferences.translateTo, preferences.pronounce], ['en', true]);
    // on another device as well; when the translator is away the lyrics stay
    made.answers['translate.googleapis.com/translate_a/single'] = 500; giving(made, { syncedLyrics: '[00:00.00]שלום לך ים\n[00:05.00]סירת נייר' });
    const b = await on({ as: ada });
    await b.page.click('#load'); await b.view('playing'); await b.page.click('#next'); await b.page.click('#next'); await b.page.getByRole('button', { name: 'Lyrics' }).click();
    await b.page.waitForFunction(() => document.querySelector('.lyrics .credit p')?.textContent === 'The translation can’t be reached right now' && document.querySelectorAll('.line').length === 2);
  }, { FAKE_LYRICS: all[2].url }),
  it('nothing found, only music, and no answer at all', async ({ s, on }) => {
    const [,,, made] = all, a = await on(), says = (t) => a.page.waitForFunction((t) => document.querySelector('.lyrics-note')?.textContent === t, t);
    s.yt.lasting(320);
    giving(made, { instrumental: true }); await open(a); await says('This one has no words, only music');
    assert.equal(await a.page.getByRole('button', { name: 'Translate' }).count(), 0);
    made.answers = {}; await a.page.evaluate(() => { document.querySelector('#next').click(); document.querySelector('#next').click(); }); await says('No lyrics for this song yet');
    let down = true;
    await a.page.route('**/api/lyrics?*', (r) => (down ? r.fulfill({ status: 502, json: { error: 'Lyrics can’t be reached right now' } }) : r.fallback()));
    await a.page.evaluate(() => { document.querySelector('#next').click(); document.querySelector('#next').click(); }); await says('Lyrics can’t be reached right nowTry again');
    down = false; giving(made, { syncedLyrics: LINES });
    await a.page.getByRole('button', { name: 'Try again' }).click(); await sung(a, 'This is line 1');
  }, { FAKE_LYRICS: all[3].url }),
]);
