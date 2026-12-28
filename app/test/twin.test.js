// The player that stands in a room: it shows what this app plays, can be used, and gets its disc out of the case in front (lounge/twin.js).
import assert from 'node:assert/strict';
import { MODEL_IDS } from '../src/lib/looks.ts';
import { suite } from './device.js';
import { until } from './steps.js';
import { DAMN, EMPTY, ODD, OK, SAME, button, film, front, furnished, inside, like, play, press, songs, spot, steps, there, watch } from './twin.js';

suite('the player in a room', (it) => [
  it('shows the disc, the song and the keys of the one that plays, and says so when it is paused', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a; await inside(a); await like(a, { ...EMPTY, play: false, pause: false });
    await play(a, 'OK Computer'); await there(a, 'OK Computer'); await like(a, { ...SAME, play: false, pause: true });
    await page.keyboard.press('s'); await page.keyboard.press('r'); await page.waitForFunction(() => __cd.player.display.lamps.some(Boolean)); await like(a, SAME);
    await button(a, 'Pause').first().click(); await page.waitForFunction(() => !__cd.deck.playing && __cd.player.speed < 1e-5); await like(a, { ...SAME, play: true, pause: false });
    const at = () => page.evaluate(() => window.__visit.world.player.platter.rotation.y), was = await at(); await page.waitForTimeout(200); assert.equal(await at(), was, 'it stands');
    await page.locator('.front').getByRole('button', { name: 'Play', exact: true }).click(); await a.playing(); // the same disc goes on, and isn't put in again
    await page.keyboard.press('Escape'); await button(a, 'Look through your discs').waitFor(); await like(a, { ...SAME, play: false, pause: false }); // from there none of its keys can be made out
  }),
  it('is worked by its own keys, with a pointer and with a finger that is a little beside one', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a, over = () => page.evaluate(() => [document.querySelector('.floor').title, document.querySelector('.floor').hasAttribute('data-over')]); await inside(a);
    await front(a, 'OK Computer'); await press(a, 'play'); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => __cd.S.busy), false, 'without a disc its keys do nothing');
    await play(a, 'OK Computer'); await there(a, 'OK Computer'); const track = (n) => page.waitForFunction((n) => __cd.S.track === n && __cd.deck.playing, n);
    for (const [key, name] of [['prev', 'Previous track'], ['play', 'Pause'], ['next', 'Next track'], ['eject', 'Eject'], ['shuffle', 'Shuffle']]) { await page.waitForTimeout(80); await page.mouse.move(...await spot(a, key)); await until(async () => `${await over()}` === `${[name, true]}`); }
    await press(a, 'next'); assert.ok(await page.evaluate(() => window.__visit.world.twin.follow(window.__visit.world.shows(), 0) === 2 && window.__visit.world.player.keys.next.position.z < 0.79), 'it goes in'); await track(1); await press(a, 'prev'); await track(0);
    await press(a, 'play'); await page.waitForFunction(() => !__cd.deck.playing); await press(a, 'play'); await a.playing();
    await press(a, 'shuffle'); await press(a, 'repeat'); await page.waitForFunction(() => __cd.player.display.lamps.filter(Boolean).length > 1);
    const finger = async (key, off) => { const [x, y] = await spot(a, key); await page.evaluate(([x, y]) => { const f = document.querySelector('.floor'), how = { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }; f.setPointerCapture = () => {}; f.dispatchEvent(new PointerEvent('pointerdown', how)); f.dispatchEvent(new PointerEvent('pointerup', how)); }, [x + off[0], y + off[1]]); };
    await finger('play', [0, -11]); await page.waitForFunction(() => !__cd.deck.playing); 
    // Beside the small ones it does nothing: neither they, nor the play key next to them, nor what is behind.
    const beside = async (key) => page.evaluate(([key, [x, y]]) => { const w = window.__visit.world, f = document.querySelector('.floor').getBoundingClientRect(); for (let r = 2; r < 22; r++) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const at = [x - f.left + i * r, y - f.top + j * r], near = (by) => w.pickKey(...at, by); if (near() === null && near(r + 1) === false) return [i * r, j * r]; } return null; }, [key, await spot(a, key)]);
    const all = () => page.evaluate(() => [__cd.S.loaded, __cd.S.busy, __cd.S.track, `${__cd.player.display.lamps}`]), was = await all(); for (const key of ['eject', 'shuffle', 'repeat']) { const off = await beside(key); assert.ok(off, key); await finger(key, off); await page.waitForTimeout(60); assert.deepEqual(await all(), was, key); }
    await finger('eject', [0, 0]); await page.waitForFunction(() => __cd.S.loaded === null && !__cd.S.busy); await like(a, EMPTY);
    assert.equal(await page.locator('.front strong').textContent(), 'OK Computer', 'and nothing behind them was pressed');
  }),
  it('gets the disc out of its case, turns it once the lid is shut, and gives the one before back first', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/people/ada/room', calm: false }), { page } = a, damn = 'DAMN. COLLECTORS EDITION.'; await inside(a); await front(a, 'OK Computer'); await watch(a);
    await play(a, 'OK Computer'); await there(a, 'OK Computer'); await page.waitForTimeout(100); let f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['nowhere', 'case', 'air', 'player']); assert.deepEqual(steps(f, (x) => x.out.join()), ['', 'OK Computer', '']); assert.ok(!f.some((x) => x.twice), 'there is one case of it');
    assert.ok(!f.some((x) => x.playing && (x.lid || x.at !== 'player')), 'it sounds when it is in there and the lid is shut'); await like(a, SAME);
    await play(a, damn); await there(a, damn); await page.waitForTimeout(100); f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['player', 'air', 'case', 'nowhere', 'case', 'air', 'player']); assert.ok(!f.some((x) => x.twice)); await like(a, SAME);
    await button(a, songs).click(); await page.locator('.on-disc').getByRole('button', { name: 'Eject' }).click(); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); await page.waitForTimeout(100); f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['player', 'air', 'case', 'nowhere']); assert.deepEqual(steps(f, (x) => x.out.join()), ['', damn, '']); await like(a, EMPTY);
    assert.equal(await page.locator('.on-disc, .playing').count(), 0, 'there is nothing to choose from any more');
  }),
], 150_000);

// Every picture in which something is on its way is measured. Time goes on in steps of its own, however busy the computer is, and stops for whatever has to be fetched.
// `alone`: only against the player, for what the cases do among themselves is the same with any.
const measured = (a, alone = false) => a.page.evaluate(async (alone) => {
  const { SOLIDS, solidsOf, space } = await import('/test/solids.js'), { twin, row, player } = window.__visit.world, real = twin.follow, at = (o) => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone(); }, one = (kind, name, of, o) => ({ kind, name, of, at: at(o), solid: solidsOf(player)[kind] ?? SOLIDS[kind] }); window.met = {}; window.seen = 0;
  twin.follow = function (...by) {
    const news = real.apply(this, by), mine = this.porters.filter((o) => o.of), d = this.disc.group; if (!mine.length) return news; window.seen++;
    const moving = mine.flatMap((o) => [one('base', `case ${o.of.album.title}`, o, o.group), one('cover', `cover ${o.of.album.title}`, o, o.lidGroup)]); if (d.visible && d.parent === row.group) moving.push(one('disc', 'disc', d, d));
    const rest = [one('player', 'player', player, player.group), ...(solidsOf(player).glass ? [one('glass', 'lid', player, player.hinge)] : []), ...(alone ? [] : row.cases).filter((c) => c.group?.parent && c.group.visible).flatMap((c) => [one('base', c.album.title, c, c.group), one('cover', c.album.title, c, c.lidGroup)])];
    moving.forEach((m, i) => { for (const o of [...(alone ? [] : moving.slice(i + 1)), ...rest]) { if (o.of === m.of || (m.kind === 'disc' && (o.kind === 'player' || (o.kind === 'base' && mine.includes(o.of))))) continue; const n = space(m, o, 0.05), pair = `${m.name} and ${o.name}`; if (n < 0 && n < (window.met[pair]?.n ?? 0)) window.met[pair] = { n: +n.toFixed(3), t: mine.map((o) => +o.of.t.toFixed(2)), k: mine.map((o) => +o.of.k.toFixed(2)) }; } }); return news;
  };
  // Time goes on in steps of its own, however busy the computer is, and stops for whatever has to be fetched.
  const { gsap, stage, tick, S } = __cd; stage.renderer.setAnimationLoop(null); gsap.ticker.remove(gsap.updateRoot); let root = gsap.globalTimeline.time(), now = performance.now();
  window.until = async (done) => { while (!done()) { gsap.updateRoot(root += 0.02); tick(now += 20); await new Promise((ok) => setTimeout(ok)); } }; window.goes = async (i) => { __cd.load(i); await window.until(() => S.busy); await window.until(() => !S.busy); };
  window.leafs = async (i) => { row.go(i); await window.until(() => row.cursor === row.aim); };
}, alone);

const FEW = 3, some = Array.from({ length: Math.ceil(MODEL_IDS.length / FEW) }, (_, i) => MODEL_IDS.slice(i * FEW, (i + 1) * FEW)); // so many players to a page, that several can be tried side by side

suite('a disc in a room', (it) => [
  it('nothing goes through anything on the way there and back', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN, ODD), at: '/people/ada/room', calm: false, viewport: { width: 1280, height: 820 } }), { page } = a; await inside(a); await front(a, 'OK Computer');
    await measured(a);
    await page.evaluate(async () => { const { row } = window.__visit.world, of = (title) => __cd.cases.findIndex((c) => c.album.title === title), all = row.cases.map((c) => c.album.title), at = (t) => all.indexOf(t);
      await window.goes(of('OK Computer')); await window.leafs(at('Who?/What: Where')); await window.goes(of('Who?/What: Where')); await window.leafs(at('OK Computer')); // so one goes back to the front, and one to its place beside it
      await window.goes(of('DAMN. COLLECTORS EDITION.')); __cd.eject(); await window.until(() => !__cd.S.busy && __cd.S.loaded === null); });
    const { met, seen } = await page.evaluate(() => ({ met: window.met, seen: window.seen })); assert.ok(seen > 60, `only ${seen} moments`); assert.deepEqual(met, {});
  }),
  it('puts up with somebody who presses again, leafs on, or goes back into the room meanwhile', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN, ODD), at: '/people/ada/room', calm: false }), { page } = a, damn = 'DAMN. COLLECTORS EDITION.', away = (t) => page.waitForFunction((t) => __cd.cases.some((c) => c.k === 1 && c.t > t), t); await inside(a);
    await page.evaluate(() => { const { collection } = __cd, { reveal } = collection; window.asked = []; collection.reveal = function (d) { window.asked.push(d.title); return reveal.call(this, d); }; }); await play(a, 'OK Computer'); await away(0.5); await page.evaluate(() => { __cd.gsap.globalTimeline.timeScale(0.02); }); await play(a, damn); await play(a, 'Who?/What: Where'); await front(a, 'Kid A'); // two are asked for on the way: the one before gets there first, and of these two only the last one follows
    const heard = page.evaluate(() => new Promise((ok) => { const all = []; const i = setInterval(() => { const c = __cd.cases[__cd.S.loaded]; if (c && all.at(-1) !== c.album.title) all.push(c.album.title); if (all.at(-1) === 'Who?/What: Where' && __cd.deck.playing) { clearInterval(i); ok(all); } }, 10); __cd.gsap.globalTimeline.timeScale(1); }));
    assert.deepEqual(await heard, ['OK Computer', 'Who?/What: Where']); await there(a, 'Who?/What: Where'); assert.equal(await page.locator('.front strong').textContent(), 'Kid A', 'what one leafed to stays in front'); await like(a, SAME); assert.deepEqual(await page.evaluate(() => window.asked), ['OK Computer', 'Who?/What: Where'], 'and the one in between isn’t asked for');
    await play(a, damn); await page.waitForFunction(() => __cd.S.busy); await page.keyboard.press('Escape'); await button(a, 'Look through your discs').waitFor(); await there(a, damn); await like(a, { ...SAME, play: false, pause: false });
  }),
  it('left in the middle of it, the shelf shows what is so by then, and doesn’t begin again', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/', calm: false }), { page } = a; page.setDefaultTimeout(40_000); await page.evaluate(() => { history.pushState({}, '', '/people/ada/room'); dispatchEvent(new PopStateEvent('popstate')); }); await inside(a); await play(a, 'OK Computer'); await page.waitForFunction(() => __cd.cases.some((c) => c.k === 1 && c.t > 1));
    await page.goBack(); await a.closed(); await page.waitForTimeout(50); assert.deepEqual(await page.evaluate(() => { const { S, cases, player } = __cd, c = cases[S.loaded]; return [S.busy, c?.album.title, c?.disc.group.parent === player.platter, player.lid, c?.t, document.body.dataset.view]; }), [false, 'OK Computer', true, 0, 4.6, 'playing']); await a.playing();
  }),
  it('is as it is by now for who comes in while something plays, also in somebody else’s room', async ({ s, on }) => {
    const bea = await furnished(s, 'Bea', DAMN), ada = await furnished(s, 'Ada', OK), a = await on({ as: ada, calm: false }), { page } = a; page.setDefaultTimeout(40_000); await page.evaluate(() => { const i = __cd.cases.findIndex((c) => c.album.title === 'OK Computer'); __cd.load(i); }); await there(a, 'OK Computer');
    await page.evaluate(() => { window.outs = 0; history.pushState({}, '', '/people/bea/room'); dispatchEvent(new PopStateEvent('popstate')); }); await inside(a); await like(a, { ...SAME, play: false, pause: false }); await page.evaluate(() => { window.film = []; }); await front(a, 'DAMN. COLLECTORS EDITION.'); await like(a, { ...SAME, pause: true }); void bea;
    await watch(a); await press(a, 'eject'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); await page.waitForTimeout(100); const f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['player', 'air', 'case', 'nowhere']); assert.ok(f.filter((x) => x.up.length).at(-1).up[0] > 4, 'it isn’t of this shelf, so it goes away upwards: at the sides somebody’s own things may stand');
    await play(a, 'DAMN. COLLECTORS EDITION.'); await there(a, 'DAMN. COLLECTORS EDITION.'); await like(a, SAME); assert.deepEqual(await page.evaluate(() => __cd.catalog.map((d) => d.title).includes('OK Computer')), true);
  }),
  it('without movement there is only what comes of it', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/people/ada/room' }), { page } = a; await inside(a); await front(a, 'OK Computer'); await watch(a); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await play(a, 'DAMN. COLLECTORS EDITION.'); await there(a, 'DAMN. COLLECTORS EDITION.'); await page.waitForTimeout(60);
    const f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['nowhere', 'player', 'nowhere', 'player']); assert.ok(!f.some((x) => x.lid || x.out.length)); await like(a, SAME);
  }),
  it('played from a profile it is seen going in on the shelf, whole, though the small room was on that page', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK), at: '/', calm: false }), { page } = a; page.setDefaultTimeout(40_000);
    await page.evaluate(() => { window.__noDraw = false; history.pushState({}, '', '/people/ada'); dispatchEvent(new PopStateEvent('popstate')); }); await page.locator('.room-cube[data-drawn]').waitFor(); await page.evaluate(() => { window.__noDraw = true; }); // drawn for once, for only then the canvas is lent to it
    await page.evaluate(() => { window.went = []; const look = () => { const { S, cases, player, deck } = __cd; window.went.push([player.lid, cases[S.hero]?.t ?? 0, deck.playing]); requestAnimationFrame(look); }; look(); });
    await page.locator('#page').getByRole('button', { name: 'Play OK Computer' }).first().click(); await a.playing(); const went = await page.evaluate(() => window.went.filter((x) => !x[2]));
    assert.ok(went.some(([lid]) => lid > 0.5), 'the lid opens'); assert.ok(new Set(went.map(([, t]) => t).filter((t) => t > 0.2 && t < 4.4)).size > 5, 'and the disc is seen on its way');
  }),
], 150_000);

suite('every player there is, in a room', (it) => [
  ...some.map((models) => it(`goes into every player there is and comes out of it, and its keys can be pressed: ${models.join(', ')}`, async ({ s, on }) => {
    s.yt.slow = true; const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/people/ada/room', calm: false, viewport: { width: 1280, height: 820 } }), { page } = a; await inside(a); await front(a, 'OK Computer'); await measured(a, true); // no music is needed, and it would have the light of the player come up in another way
    const wrong = await page.evaluate(async (models) => {
      const { readLook } = await import('/src/lib/looks.ts'), { world: w } = window.__visit, wrong = [], ok = __cd.cases.findIndex((c) => c.album.title === 'OK Computer');
      for (const model of models) {
        const no = (what) => wrong.push(`${model}: ${what}`); w.dress(readLook(`studio-${model}`)); w.stir(true); if (w.player.model !== model) no(`it is the ${w.player.model}`); window.met = {}; window.seen = 0;
        await window.goes(ok); const { player, twin } = w; if (__cd.S.loaded !== ok || twin.disc.group.parent !== player.platter || Math.abs(twin.disc.group.position.y + player.platter.position.y - player.disc) > 1e-6) no('the disc isn’t in it');
        for (const h of player.hits) { const [x, y] = w.screen(h.getWorldPosition(w.camera.position.clone())); if (w.pickKey(x, y) !== h.userData.key) no(`${h.userData.key} can’t be pressed`); }
        // pressed at once, while the light of the player is still coming up
        __cd.eject(); let n = 0; await window.until(() => ++n > 3); if (!__cd.S.busy) { no('while the disc comes out something else can be asked for'); break; } await window.until(() => !__cd.S.busy && __cd.S.loaded === null); if (twin.disc.group.visible) no('the disc is still there'); if (window.seen < 30) no(`only ${window.seen} moments`); if (Object.keys(window.met).length) no(JSON.stringify(window.met));
      }
      return wrong;
    }, models); assert.deepEqual(wrong, []);
  })),
], 150_000);

// Time goes on in steps of its own here, 17 ms each, for the sound as well, and what is drawn is counted.
const clocked = (a) => a.page.evaluate(() => {
  const { gsap, stage, tick, deck } = __cd, w = window.__visit.world, count = { whole: 0, player: 0, at: null }, { draw, drawPlayer } = w; let now = performance.now(), sound = 0; window.runs = (yes) => { delete deck.place; if (!yes) { sound = deck.place; Object.defineProperty(deck, 'place', { configurable: true, get: () => sound }); } stage.renderer.setAnimationLoop(yes ? () => tick(now += 17) : null); gsap.ticker[yes ? 'add' : 'remove'](gsap.updateRoot); }; /* both clocks, or the real one would set this one back */ window.runs(false);
  w.draw = function (...by) { count.whole++; count.at = w.player.platter.rotation.y; return draw.apply(this, by); }; w.drawPlayer = function () { count.player++; count.at = w.player.platter.rotation.y; return drawPlayer.call(this); };
  window.goes = (n, until) => { count.whole = count.player = 0; for (let i = 0; i < n && !until?.(count); i++) { gsap.updateRoot(gsap.globalTimeline.time() + 0.017); if (deck.playing) sound += 0.017; tick(now += 17); } return { ...count, old: count.at !== w.player.platter.rotation.y }; };
});
// Counted is only once no picture of a record is on its way any more, and all that came is on.
const goes = (a, n) => a.page.evaluate(async (n) => {
  const { __visit: v } = window; for (let still = 0, i = 0; still < 3 && i < 100; i++) { const { length } = v.between; await Promise.all(v.between); const { whole } = window.goes(5); still = whole || v.fresh.size || v.between.length > length ? 0 : still + 1; await new Promise((ok) => setTimeout(ok, 20)); } return window.goes(n);
}, n), nothing = { whole: 0, player: 0, old: false }, drew = async (a, n) => { const { whole, player, old } = await goes(a, n); return { whole, player, old }; };

suite('how often a room with a player is drawn', (it) => [
  it('not at all at rest and once a pause is over, and with music only the player', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room' }), { page } = a, set = (how) => page.evaluate((how) => { const w = window.__visit.world; if ('slow' in how) w.slow = how.slow; if ('close' in how) window.__visit.reach(how.close); window.goes(300); }, how), pause = async () => { await page.evaluate(() => __cd.press('play')); await page.waitForFunction(() => !__cd.deck.playing); }; await inside(a);
    await clocked(a); for (const close of [0, 1]) { await set({ close, slow: false }); assert.deepEqual(await drew(a, 200), nothing, `at rest, ${close}`); }
    await page.evaluate(() => window.runs(true)); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await page.evaluate(() => { window.runs(false); window.goes(300); });
    assert.deepEqual(await drew(a, 100), { whole: 0, player: 100, old: false }, 'close by, each picture'); await set({ close: 0 }); const far = await drew(a, 100); assert.equal(far.whole, 0); assert.ok(far.player >= 19 && far.player <= 21, `from the middle ${far.player}`);
    await pause(); await goes(a, 600); assert.deepEqual(await drew(a, 200), nothing, 'after a pause'); await page.evaluate(() => __cd.press('play')); await a.playing(); await page.waitForFunction(() => { window.goes(20); return __cd.player.speed > 5; }); // it gets going a moment after the sound
    await set({ close: 1, slow: true }); const slow = await drew(a, 600); assert.equal(slow.whole, 0); assert.ok(slow.player >= 4 && slow.player <= 6, `where the processor draws ${slow.player}`);
    await page.evaluate(() => window.goes(200, (c) => c.player)); await pause(); const last = await goes(a, 600); assert.equal(last.old, false, 'the last picture is of how it stands now'); assert.deepEqual(await drew(a, 200), nothing);
  }),
  it('what is around the player is as it is by now, also when only the player was drawn', async ({ s, on }) => {
    // also with somebody's own things before it, right beside it and behind it
    const ada = await furnished(s, 'Ada', OK), things = [['camera', 8.2, 5.4, 10], ['robot', 9.95, 3.2, 0], ['cupcactus', 10.6, 1.9, 0], ['duck', 5.75, 3.7, 20]]; const { status } = await s.call.as(ada)('/api/profile/room', { method: 'PUT', body: { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'oak' }, things: [], wall: [], ledge: [], more: things.map(([is, x, z, deg]) => ({ is, exact: [x, z, deg] })), finish: { needs: 2 } } }); assert.equal(status, 200);
    const a = await on({ as: ada, at: '/people/ada/room', viewport: { width: 640, height: 480 } }), { page } = a; await inside(a); assert.equal(await page.evaluate(async () => { const { world: w } = window.__visit; return `${w.doc.things.length}, ${(await import('/src/lounge/doc.js')).firstTrouble(w.doc)}`; }), '4, null'); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await clocked(a);
    await page.evaluate(() => {
      const w = window.__visit.world, { renderer } = __cd.stage, gl = renderer.getContext(), px = () => { const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); renderer.setRenderTarget(null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      // How much of the picture, of a thousand parts, differs from the whole of it drawn anew.
      window.differs = () => { const p = px(); w.draw(); const q = px(); let off = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(...[0, 1, 2].map((j) => Math.abs(p[i + j] - q[i + j]))) > 8) off++; return off / p.length * 4000; };
      window.turns = () => { w.aim.sway = w.aim.sway ? 0 : 9; window.goes(3); }; w.slow = false;
    });
    for (const model of ['classic', 'turntable', 'jukebox']) {
      const { off, whole, player } = await page.evaluate(async (model) => { const { readLook } = await import('/src/lib/looks.ts'), w = window.__visit.world; w.dress(readLook(`studio-${model}`)); window.__noDraw = false; w.stir(); window.goes(6); window.turns(); const { whole, player } = window.goes(3), off = window.differs(); window.__noDraw = true; return { off, whole, player }; }, model);
      assert.equal(whole, 0); assert.equal(player, 3); assert.ok(off < 1, `${model}: ${off} of a thousand are of before`);
    }
    // Paused, nobody keeps the room, so what was kept with the music on is of no use any more.
    await page.evaluate(() => __cd.press('play')); await page.waitForFunction(() => !__cd.deck.playing); const off = await page.evaluate(() => { window.goes(600); window.__noDraw = false; window.turns(); window.__visit.world.drawPlayer(); const off = window.differs(); window.__noDraw = true; return off; }); assert.ok(off < 1, `${off} of a thousand are of before the pause`);
  }),
  it('rain on a window behind the player goes on around it and up to its edge, with music and without', async ({ s, on }) => {
    s.yt.lasting(600); const a = await on({ as: await furnished(s, 'Ada', OK), at: '/people/ada/room', viewport: { width: 640, height: 480 } }), { page } = a; await inside(a); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await clocked(a);
    const rains = (windows) => page.evaluate(async (windows) => {
      const { readRoom } = await import('/src/lounge/doc.js'), w = window.__visit.world, { renderer } = __cd.stage, gl = renderer.getContext(), { drawingBufferWidth: W, drawingBufferHeight: H } = gl, px = () => { const b = new Uint8Array(W * H * 4); renderer.setRenderTarget(null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      // Of a thousand parts of the picture, those that are others now: where the player is drawn anew, and around it.
      const apart = (p, q) => { const { x, y, w: a, h: b } = w.playerAt(), k = renderer.getPixelRatio(), n = [0, 0]; for (let i = 0; i < p.length; i += 4) if (Math.max(...[0, 1, 2].map((j) => Math.abs(p[i + j] - q[i + j]))) > 24) { const u = i / 4 % W / k, v = (H - 1 - Math.floor(i / 4 / W)) / k; n[u >= x && u < x + a && v >= y && v < y + b ? 0 : 1]++; } return n.map((v) => v / p.length * 4000); };
      w.show(readRoom({ v: 1, look: 'rain', shell: 'city', board: { is: 'sideboard', place: 'back', tint: 'walnut', exact: [16, 2.6, 0] }, things: [], wall: [], ledge: [], ...(windows && { windows, finish: { needs: 2 } }) }), w.ids); w.calm = w.slow = false; window.__visit.reach(1); window.goes(300); window.__noDraw = false; w.stir(true); window.goes(6);
      const was = px(), { whole } = window.goes(60), now = px(); w.draw(); const anew = px(); window.__noDraw = true; w.calm = true; return { whole, fell: apart(was, now), off: apart(now, anew) };
    }, windows), right = (r, what) => { assert.equal(r.whole, 0, what); assert.ok(r.fell[1] > 0.5, `${what}: around the player it stands still, ${r.fell}`); assert.ok(r.off[0] < 1 && r.off[1] < 2, `${what}: ${r.off} of a thousand are of before`); };
    const behind = [{ is: 'tall', side: 'back', at: [16, 12], size: [20, 20] }]; right(await rains(behind), 'with music'); right(await rains(null), 'the window of the room itself');
    await page.evaluate(() => __cd.press('play')); await page.waitForFunction(() => !__cd.deck.playing); await goes(a, 600); right(await rains(behind), 'without');
  }),
], 150_000);
