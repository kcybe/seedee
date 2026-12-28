// The player that stands in a room: it shows what this app plays, can be used, and gets its disc out of the case in front (lounge/twin.js).
import assert from 'node:assert/strict';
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
    await finger('play', [0, -11]); await page.waitForFunction(() => !__cd.deck.playing); await finger('eject', [12, 6]); await page.waitForFunction(() => __cd.S.loaded === null && !__cd.S.busy); await like(a, EMPTY);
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

suite('a disc in a room', (it) => [
  it('nothing goes through anything on the way there and back', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN, ODD), at: '/people/ada/room', calm: false, viewport: { width: 1280, height: 820 } }), { page } = a; await inside(a); await front(a, 'OK Computer');
    await page.evaluate(async () => {
      const { SOLIDS, space } = await import('/test/solids.js'), { twin, row, player } = window.__visit.world, real = twin.follow, at = (o) => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone(); }, one = (kind, name, of, o) => ({ kind, name, of, at: at(o), solid: SOLIDS[kind] }); window.met = {}; window.seen = 0;
      twin.follow = function (...by) {
        const news = real.apply(this, by), mine = this.porters.filter((o) => o.of), d = this.disc.group; if (!mine.length) return news; window.seen++;
        const moving = mine.flatMap((o) => [one('base', `case ${o.of.album.title}`, o, o.group), one('cover', `cover ${o.of.album.title}`, o, o.lidGroup)]); if (d.visible && d.parent === row.group) moving.push(one('disc', 'disc', d, d));
        const rest = [one('player', 'player', player, player.group), one('glass', 'lid', player, player.hinge), ...row.cases.filter((c) => c.group?.parent && c.group.visible).flatMap((c) => [one('base', c.album.title, c, c.group), one('cover', c.album.title, c, c.lidGroup)])];
        moving.forEach((m, i) => { for (const o of [...moving.slice(i + 1), ...rest]) { if (o.of === m.of || (m.kind === 'disc' && (o.kind === 'player' || (o.kind === 'base' && mine.includes(o.of))))) continue; const n = space(m, o, 0.05), pair = `${m.name} and ${o.name}`; if (n < 0 && n < (window.met[pair]?.n ?? 0)) window.met[pair] = { n: +n.toFixed(3), t: mine.map((o) => +o.of.t.toFixed(2)), k: mine.map((o) => +o.of.k.toFixed(2)) }; } }); return news;
      };
      // Time goes on in steps of its own, however busy the computer is, and stops for whatever has to be fetched.
      const { gsap, stage, tick, S } = __cd; stage.renderer.setAnimationLoop(null); gsap.ticker.remove(gsap.updateRoot); let root = gsap.globalTimeline.time(), now = performance.now();
      window.until = async (done) => { while (!done()) { gsap.updateRoot(root += 0.02); tick(now += 20); await new Promise((ok) => setTimeout(ok)); } }; window.goes = async (i) => { __cd.load(i); await window.until(() => S.busy); await window.until(() => !S.busy); };
      window.leafs = async (i) => { row.go(i); await window.until(() => row.cursor === row.aim); };
    });
    await page.evaluate(async () => { const { row } = window.__visit.world, of = (title) => __cd.cases.findIndex((c) => c.album.title === title), all = row.cases.map((c) => c.album.title), at = (t) => all.indexOf(t);
      await window.goes(of('OK Computer')); await window.leafs(at('Who?/What: Where')); await window.goes(of('Who?/What: Where')); await window.leafs(at('OK Computer')); // so one goes back to the front, and one to its place beside it
      await window.goes(of('DAMN. COLLECTORS EDITION.')); __cd.eject(); await window.until(() => !__cd.S.busy && __cd.S.loaded === null); });
    const { met, seen } = await page.evaluate(() => ({ met: window.met, seen: window.seen })); assert.ok(seen > 60, `only ${seen} moments`); assert.deepEqual(met, {});
  }),
  it('puts up with somebody who presses again, leafs on, or goes back into the room meanwhile', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN, ODD), at: '/people/ada/room', calm: false }), { page } = a, damn = 'DAMN. COLLECTORS EDITION.', away = (t) => page.waitForFunction((t) => __cd.cases.some((c) => c.k === 1 && c.t > t), t); await inside(a);
    await play(a, 'OK Computer'); await away(0.5); await page.evaluate(() => { __cd.gsap.globalTimeline.timeScale(0.02); }); await play(a, damn); await play(a, 'Who?/What: Where'); await front(a, 'Kid A'); // two are asked for on the way: the one before gets there first, and of these two only the last one follows
    const heard = page.evaluate(() => new Promise((ok) => { const all = []; const i = setInterval(() => { const c = __cd.cases[__cd.S.loaded]; if (c && all.at(-1) !== c.album.title) all.push(c.album.title); if (all.at(-1) === 'Who?/What: Where' && __cd.deck.playing) { clearInterval(i); ok(all); } }, 10); __cd.gsap.globalTimeline.timeScale(1); }));
    assert.deepEqual(await heard, ['OK Computer', 'Who?/What: Where']); await there(a, 'Who?/What: Where'); assert.equal(await page.locator('.front strong').textContent(), 'Kid A', 'what one leafed to stays in front'); await like(a, SAME);
    await play(a, damn); await page.waitForFunction(() => __cd.S.busy); await page.keyboard.press('Escape'); await button(a, 'Look through your discs').waitFor(); await there(a, damn); await like(a, { ...SAME, play: false, pause: false });
  }),
  it('left in the middle of it, the shelf shows what is so by then, and doesn’t begin again', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/', calm: false }), { page } = a; page.setDefaultTimeout(40_000); await page.evaluate(() => { history.pushState({}, '', '/people/ada/room'); dispatchEvent(new PopStateEvent('popstate')); }); await inside(a); await play(a, 'OK Computer'); await page.waitForFunction(() => __cd.cases.some((c) => c.k === 1 && c.t > 1));
    await page.goBack(); await a.closed(); await page.waitForTimeout(50); assert.deepEqual(await page.evaluate(() => { const { S, cases, player } = __cd, c = cases[S.loaded]; return [S.busy, c?.album.title, c?.disc.group.parent === player.platter, player.lid, c?.t, document.body.dataset.view]; }), [false, 'OK Computer', true, 0, 4.6, 'playing']); await a.playing();
  }),
  it('is as it is by now for who comes in while something plays, also in somebody else’s room', async ({ s, on }) => {
    const bea = await furnished(s, 'Bea', DAMN), ada = await furnished(s, 'Ada', OK), a = await on({ as: ada, calm: false }), { page } = a; page.setDefaultTimeout(40_000); await a.front('Kid A').catch(() => {}); await page.evaluate(() => { const i = __cd.cases.findIndex((c) => c.album.title === 'OK Computer'); __cd.load(i); }); await there(a, 'OK Computer');
    await page.evaluate(() => { window.outs = 0; history.pushState({}, '', '/people/bea/room'); dispatchEvent(new PopStateEvent('popstate')); }); await inside(a); await like(a, { ...SAME, play: false, pause: false }); await page.evaluate(() => { window.film = []; }); await front(a, 'DAMN. COLLECTORS EDITION.'); await like(a, { ...SAME, pause: true }); void bea;
    await watch(a); await press(a, 'eject'); await page.waitForFunction(() => !__cd.S.busy && __cd.S.loaded === null); await page.waitForTimeout(100); assert.deepEqual(steps(await film(a), (x) => x.at), ['player', 'air', 'case', 'nowhere']); // it isn't of this shelf, so it goes out by the side
    await play(a, 'DAMN. COLLECTORS EDITION.'); await there(a, 'DAMN. COLLECTORS EDITION.'); await like(a, SAME); assert.deepEqual(await page.evaluate(() => __cd.catalog.map((d) => d.title).includes('OK Computer')), true);
  }),
  it('without movement there is only what comes of it', async ({ s, on }) => {
    const a = await on({ as: await furnished(s, 'Ada', OK, DAMN), at: '/people/ada/room' }), { page } = a; await inside(a); await front(a, 'OK Computer'); await watch(a); await play(a, 'OK Computer'); await there(a, 'OK Computer'); await play(a, 'DAMN. COLLECTORS EDITION.'); await there(a, 'DAMN. COLLECTORS EDITION.'); await page.waitForTimeout(60);
    const f = await film(a); assert.deepEqual(steps(f, (x) => x.at), ['nowhere', 'player', 'nowhere', 'player']); assert.ok(!f.some((x) => x.lid || x.out.length)); await like(a, SAME);
  }),
], 150_000);
