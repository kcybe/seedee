// Songs, Lyrics and Next beside the player: what is above them stands still, and one makes way for another without anything of it being left, waited for or seen twice.
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { lrclib, services } from '../../server/tests/lyrics.js';
import { suite } from './device.js';
import { until } from './steps.js';

const all = await Promise.all(Array.from({ length: 4 }, services)); after(() => all.forEach((x) => x.close()));
const LINES = Array.from({ length: 6 }, (_, i) => `[00:${String(i * 50).padStart(2, '0')}.00]Line ${i + 1}`).slice(0, 2).join('\n'), giving = (made, words) => { made.answers['lrclib.net/api/search'] = typeof words === 'function' ? words : lrclib(0, words); };
const TABS = ['Songs', 'Lyrics', 'Next'], tab = (a, name) => a.page.locator('.panes').getByRole('button', { name, exact: true }).click(), frame = (a) => a.page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
// Puts on a disc with as many songs, which is called what all of them are.
const puts = async (a, songs, track = 0) => {
  await a.page.evaluate(async ([songs, track]) => { const { play } = await import('/src/lib/player.ts'), kid = __cd.catalog.find((d) => d.slug === 'kid-a'); await play(__cd.collection.lend({ ...kid, slug: undefined, id: `MPREb_long${songs}`, title: 'As long as it takes', tracks: Array.from({ length: songs }, (_, n) => ({ ...kid.tracks[n % 10], title: `Part ${n + 1} of ${songs}` })) }, undefined, __cd.cases[__cd.S.loaded]?.album), track); }, [songs, track]);
  await a.page.waitForFunction((n) => document.body.dataset.view === 'playing' && !__cd.S.busy && document.querySelector('.panes') && document.querySelector('#s-title').textContent === 'As long as it takes' && __cd.cases[__cd.S.loaded].album.tracks.length === n, songs);
};
// Where the title, who made it, its heart and the tabs are, to a hundredth of a pixel; and the first row of what is under them.
const head = (a) => a.page.evaluate(() => [...document.querySelectorAll('.sleeve h2, #s-artist, .sleeve .heart, .panes button')].map((e) => { const b = e.getBoundingClientRect(); return [e.id || e.textContent || 'heart', b.left, b.top, b.width, b.height].map((v) => (typeof v === 'number' ? +v.toFixed(2) : v)).join(' '); }));
const first = (a) => a.page.evaluate(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('#tracks li span, .lines .line, .lyrics-note, .queued h3')); const b = g.getBoundingClientRect(); return b.top + b.height / 2 - document.querySelector('.sleeve').getBoundingClientRect().top; });
async function stands(a, made, sizes) {
  let was = null; const rows = [];
  for (const songs of sizes) {
    await tabTo(a, 'Songs'); await puts(a, songs);
    for (const name of TABS) { await tab(a, name); if (name === 'Lyrics') await a.page.locator('.lines, .lyrics-note').first().waitFor(); await frame(a); const now = await head(a); was ??= now; assert.equal(now.length, 6); assert.deepEqual(now, was, `${name}, with ${songs} songs`); rows.push(await first(a)); }
  }
  assert.ok(Math.max(...rows) - Math.min(...rows) < 12, `the first row is at ${rows.map((r) => r.toFixed(1))}`);
  return was;
}
const tabTo = async (a, name) => { if (await a.page.locator('.panes').count()) await a.page.evaluate((n) => [...document.querySelectorAll('.panes button')].find((b) => b.textContent === n).click(), name); };
// Notes with every picture how much there is to be seen of each pane, and where the title is.
const film = (a) => a.page.evaluate(() => { window.film = []; const note = () => { film.push({ seen: [...document.querySelectorAll('.pane')].map((e) => [e.firstElementChild?.id || e.firstElementChild?.className, +getComputedStyle(e).opacity]).filter(([, o]) => o > 0), top: document.querySelector('.sleeve h2').getBoundingClientRect().top, tabs: document.querySelector('.panes').getBoundingClientRect().top }); requestAnimationFrame(note); }; note(); });
const pressing = (a, names, gap) => a.page.evaluate(async ([names, gap]) => { const b = [...document.querySelectorAll('.panes button')]; for (const n of names) { if (n !== names[0]) await new Promise((ok) => setTimeout(ok, gap)); b.find((x) => x.textContent === n).click(); }
  // at once, before anything is drawn: what came has the place to itself, and what went can't be reached
  const pane = document.querySelector('.under > .pane'), q = pane.getBoundingClientRect(), going = document.querySelector('.going'); return { panes: document.querySelectorAll('.under > .pane').length, hit: pane.contains(document.elementFromPoint(q.left + 40, q.top + 40)), going: going.children.length, inert: going.inert && going.ariaHidden === 'true' }; }, [names, gap]);
const whole = (a) => a.page.evaluate(() => { const panes = document.querySelectorAll('.pane'), s = getComputedStyle(panes[0]), p = document.querySelector('.panes [aria-pressed=true] i'), b = p.parentElement.getBoundingClientRect(), q = p.getBoundingClientRect(); return [panes.length, s.opacity, s.translate, document.querySelector('.going').children.length, document.querySelector('.sleeve').getAnimations({ subtree: true }).length, Math.abs(b.left - q.left) + Math.abs(b.width - q.width) < 0.1 && getComputedStyle(p).visibility]; });
const WHOLE = [1, '1', 'none', 0, 0, 'visible'];

suite('songs, lyrics and next', (it) => [
  ...[[1280, 820], [940, 600], [390, 844], [360, 640]].map(([width, height]) => it(`what is above them stands still at ${width} × ${height}, however many songs there are`, async ({ s, on }) => {
    const [made] = all, a = await on({ viewport: { width, height } }); s.yt.lasting(320); giving(made, { syncedLyrics: LINES }); await stands(a, made, [1, 14, 60]);
  }, { FAKE_LYRICS: all[0].url })),
  it('and in one’s own room, wide and on a phone, also without lyrics and while they are looked for', async ({ s, on }) => {
    const [, made] = all, ada = await s.member('Ada'); await s.call.as(ada)('/api/profile', { method: 'PATCH', body: { seen: true } }); await s.call.as(ada)('/api/account/preferences', { method: 'PATCH', body: { startInRoom: true } }); s.yt.lasting(320);
    let answer; const asked = new Promise((ok) => { answer = ok; }); giving(made, () => asked);
    for (const viewport of [{ width: 1280, height: 820 }, { width: 390, height: 844 }]) {
      const a = await on({ as: ada, viewport }); await a.page.waitForFunction(() => document.body.dataset.home === 'there'); await puts(a, 1);
      const was = await head(a); await tab(a, 'Lyrics'); await a.page.getByText('Looking for the lyrics…').or(a.page.getByText('No lyrics for this song yet')).waitFor(); assert.deepEqual(await head(a), was); answer([]);
      await a.page.getByText('No lyrics for this song yet').waitFor(); assert.deepEqual(await head(a), was); giving(made, { syncedLyrics: LINES }); await stands(a, made, [1, 14, 60]);
    }
  }, { FAKE_LYRICS: all[1].url }),
  it('three tabs within 60 ms end with the last one, whole, and nothing of another', async ({ s, on }) => {
    const [,, made] = all; s.yt.lasting(320); giving(made, { syncedLyrics: LINES });
    for (const calm of [false, true]) {
      const a = await on({ calm, viewport: { width: 1280, height: 820 } }); await puts(a, 14); await until(async () => (await whole(a)).join() === WHOLE.join());
      await film(a); const went = await pressing(a, ['Lyrics', 'Songs', 'Next'], 25); assert.deepEqual([went.panes, went.hit, went.inert, went.going <= (calm ? 0 : 1)], [1, true, true, true]);
      assert.equal(await a.page.locator('.sleeve').getAttribute('aria-label'), 'Next'); if (calm) assert.deepEqual(await whole(a), WHOLE, 'at once'); await a.page.waitForTimeout(400); assert.deepEqual(await whole(a), WHOLE); assert.equal(await a.page.locator('.pane > #queued').count(), 1);
      const { film: pictures, still } = await a.page.evaluate(() => ({ film, still: new Set(film.map((f) => `${f.top} ${f.tabs}`)).size }));
      assert.equal(still, 1, 'nothing above them moves'); assert.deepEqual(pictures.filter((f) => f.seen.length > 1), [], 'no two are seen at once'); if (calm) assert.ok(pictures.every((f) => f.seen.length === 1 && f.seen[0][1] === 1), 'and none is ever half there');
      // slowly, there and back
      for (const name of ['Lyrics', 'Songs']) { await tab(a, name); await a.page.waitForTimeout(90); } await until(async () => (await whole(a)).join() === WHOLE.join(), 2000); assert.equal(await a.page.locator('#tracks').count(), 1);
    }
  }, { FAKE_LYRICS: all[2].url }),
  it('the songs open where the one that plays is, or where somebody left them', async ({ s, on }) => {
    const a = await on({ calm: false, viewport: { width: 1280, height: 820 } }), top = () => a.page.evaluate(() => Math.round(document.querySelector('#tracks').scrollTop)); s.yt.lasting(320); await puts(a, 60, 39);
    const there = () => a.page.evaluate(() => { const l = document.querySelector('#tracks').getBoundingClientRect(), b = document.querySelector('#tracks [aria-current=true]').getBoundingClientRect(); return b.top >= l.top && b.bottom <= l.bottom; }); await until(there);
    const back = () => a.page.evaluate(() => { document.querySelector('.panes button').click(); return new Promise((ok) => queueMicrotask(() => ok(Math.round(document.querySelector('#tracks').scrollTop)))); });
    await a.page.waitForTimeout(800); const stood = await top(); assert.ok(stood > 500); await tab(a, 'Lyrics'); assert.equal(await back(), stood, 'from its first moment'); assert.ok(await there()); await a.page.waitForTimeout(300); assert.equal(await top(), stood, 'and it doesn’t move');
    await a.page.evaluate(() => { document.querySelector('#tracks').scrollTop = 120; }); await frame(a); await tab(a, 'Next'); await a.page.waitForTimeout(300); assert.equal(await back(), 120, 'as they left it');
    await tab(a, 'Lyrics'); await a.page.click('#next'); await a.page.waitForFunction(() => __cd.S.track === 40 && !__cd.S.busy); await back(); assert.ok(await there(), 'another song plays by now');
  }),
  it('lyrics that had to be waited for come softly, and those that are there come at once', async ({ s, on }) => {
    const [,,, made] = all, a = await on({ calm: false }); s.yt.lasting(320); let answer; const asked = new Promise((ok) => { answer = ok; }); giving(made, async (q) => { await asked; return lrclib(0, { syncedLyrics: LINES })(q); }); await puts(a, 1);
    await a.page.evaluate(() => { window.came = []; new MutationObserver(() => { if (document.querySelector('.lines')) came.push(+getComputedStyle(document.querySelector('.lyrics')).opacity); }).observe(document.querySelector('.sleeve'), { childList: true, subtree: true }); });
    await tab(a, 'Lyrics'); await a.page.getByText('Looking for the lyrics…').waitFor(); await a.page.waitForTimeout(300); answer(); await a.page.locator('.lines').waitFor(); assert.ok((await a.page.evaluate(() => came[0])) < 0.5, 'softly'); await until(() => a.page.evaluate(() => getComputedStyle(document.querySelector('.lyrics')).opacity === '1')); assert.equal(await a.page.locator('.lyrics-note').count(), 0);
    await tab(a, 'Songs'); await a.page.waitForTimeout(300);
    assert.deepEqual(await a.page.evaluate(() => { document.querySelectorAll('.panes button')[1].click(); return new Promise((ok) => queueMicrotask(() => ok([document.querySelectorAll('.lines .line').length, document.querySelectorAll('.lyrics-note').length]))); }), [2, 0], 'nothing is said to be looked for');
  }, { FAKE_LYRICS: all[3].url }),
]);
