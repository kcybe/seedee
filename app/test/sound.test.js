// The small sounds: which one is asked for and how. Nobody listens here, so what counts is what is started, when, and how loud.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { launch } from './browser.js';
import { home, suite } from './device.js';
import { collection, until } from './steps.js';

const LOUD = { tick1: 0.293, tick2: 0.286, tick3: 0.284, open: 0.313, lift: 0.393, close: 0.482, lid: 0.487, seat: 0.75, shut: 0.806 }, NAMES = Object.keys(LOUD);
const near = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} is not within ${by} of ${b}`);

// Writes down every sound that is started from here on, in `heard`. The three for a disc that passes are all a `tick`, and `file` is which.
const listen = () => {
  if (window.heard) return;
  window.heard = [];
  const to = new Map(), { connect } = AudioNode.prototype, { start, stop } = AudioBufferSourceNode.prototype;
  AudioNode.prototype.connect = function (n, ...x) { if (!to.has(this)) to.set(this, n); return connect.call(this, n, ...x); };
  AudioBufferSourceNode.prototype.start = function (at, from) {
    const { ready } = __cd.deck.sounds, file = Object.keys(ready).find((k) => ready[k].buffer === this.buffer), name = file.replace(/^tick./, 'tick'), g = to.get(this), begin = at || this.context.currentTime;
    heard.push(this.told = { name, file, drawn: document.timeline.currentTime, at: begin, end: begin + this.buffer.duration - from, from, gain: g.gain.value, out: to.get(g) === __cd.deck.master });
    return start.call(this, at, from);
  };
  AudioBufferSourceNode.prototype.stop = function (at) { Object.assign(this.told, { end: Math.min(this.told.end, at), cut: true }); return stop.call(this, at); };
};
const files = (u) => u.pathname.includes('/cd/sounds/') && u.pathname.endsWith('.mp3') && !u.searchParams.has('import'); // while developing, their addresses are modules
const ready = (a) => a.page.waitForFunction((n) => Object.keys(__cd.deck.sounds.ready).length === n, NAMES.length);
const heard = (a) => a.page.evaluate(() => heard.splice(0));
const still = (a) => a.page.waitForFunction(() => __cd.S.cursor === __cd.S.focus && !__cd.S.busy && __cd.S.part === 0);
const awake = async (a) => { await a.page.keyboard.press('.'); /* a letter would go to a disc */ await a.page.waitForFunction(() => __cd.deck.ctx?.state === 'running'); };
/** The most that are heard at the same moment. */
const most = (all) => Math.max(0, ...all.map((x) => all.filter((y) => y.at <= x.at && y.end > x.at).length));
/** A shelf with `n` discs, `at` in front, and sound from here on. */
async function shelf(a, n, at) {
  await ready(a); await a.page.evaluate(listen);
  await a.page.evaluate(([n, at]) => {
    const { collection, focus } = __cd, [kid] = collection.discs;
    collection.discs.push(...Array.from({ length: n - 1 }, (_, i) => ({ ...kid, slug: undefined, id: `copy${i}`, title: `Lost ${String(i).padStart(2, '0')}`, art: '/art/kid-a.jpg', year: 2001 + i })));
    collection.orderBy('title'); focus(at);
  }, [n, at]);
  await still(a); await awake(a); assert.deepEqual(await heard(a), []);
}

// A room that is held still (solids.js), where time only goes on when it is told to, for the sounds as well. `follow` does something there and tells what is
// heard, and what is seen: from one picture to the next something has parted, or met, with a millimetre between.
const TOUCH = 0.009; // how long after a file begins things touch in it
const held = () => {
  let room; Object.defineProperty(window, '__cd', { get: () => room, set(v) { room = v; import('/test/solids.js').then((m) => m.hold(v)); } });
  window.follow = async (job, during = () => {}) => {
    const { hold, cases, player, deck, S } = room, { ready } = deck.sounds, p = player.group.position.clone(), q = p.clone(), was = new Map(), seen = [], MM = 0.01;
    const of = (o) => was.get(o) ?? was.set(o, {}).get(o);
    const now = (o, what, is, yes, no) => { const w = of(o), before = w[what]; w[what] = is; if (before === !is && (is ? yes : no)) seen.push({ name: is ? yes : no, t: hold.time() }); };
    const look = () => {
      now(player, 'lid', -player.hinge.rotation.x * 1.39 > MM, 'lid', 'shut'); // the glass is 1.39 deep
      for (const c of cases) {
        now(c, 'cover', -c.lidGroup.rotation.y * 1.42 > MM, 'open', 'close'); // and a cover 1.42 wide
        if (c.disc) { c.disc.group.getWorldPosition(p); now(c, 'disc', [c.slot, player.platter].some((o) => o.getWorldPosition(q).distanceTo(p) < MM), 'seat', 'lift'); }
      }
    };
    Object.defineProperty(deck.ctx, 'currentTime', { get: () => hold.time(), configurable: true });
    await job(room); await hold.ready(); heard.length = 0; hold.go(20, () => { look(); during(hold.time()); return !S.busy; });
    const all = heard.splice(0); hold.go(2); hold.cut(); // and from the beginning again
    return { all, seen, heard: all.map(({ name, at, from }) => ({ name, begins: at, from: from - ready[name].from })) };
  };
};
const APART = 0.2; // two sounds that are nearer than that become one, and not a good one
/** Every sound is heard when what it belongs to is seen, within `by` seconds. Gives what is heard, in its order. */
function together({ all, seen, heard }, why, by = 0.03) {
  heard = heard.map(({ name, begins, from }) => ({ name, t: begins + TOUCH - from }));
  const sorted = (list) => list.toSorted((a, b) => a.name.localeCompare(b.name) || a.t - b.t), [h, s] = [sorted(heard), sorted(seen)];
  assert.deepEqual(h.map((x) => x.name), s.map((x) => x.name), why); h.forEach((x, i) => near(x.t, s[i].t, by, `${why}: ${x.name} is heard at`));
  assert.ok(most(all) <= 4, `${why}: ${most(all)} at once`); // three, and one that is fading
  return heard.sort((a, b) => a.t - b.t);
}

/** Somebody who moves the shelf. */
function hands(a) {
  const { mouse } = a.page, front = () => a.page.evaluate(() => __cd.S.focus);
  // what is heard while the shelf is moved
  const moved = async (job, by, why) => {
    const was = await front(); await job(); await (by ? a.page.waitForFunction((f) => __cd.S.focus === f, was + by) : a.page.waitForTimeout(100)); await still(a); const all = await heard(a);
    assert.equal(await front() - was, by, why); assert.deepEqual(all.map((x) => [x.name, x.out]), Array.from({ length: Math.abs(by) }, () => ['tick', true]), why);
    for (const x of all) assert.ok(x.gain <= LOUD[x.file] * 1.04 + 1e-6, `${why}: gain ${x.gain}`);
    return all;
  };
  const drag = async (px, rest = 0) => { await mouse.move(450, 330); await mouse.down(); for (let i = 1; i <= 10; i++) { await mouse.move(450 + (px * i) / 10, 330); await a.page.waitForTimeout(16); } for (let i = 0; i < rest; i++) await mouse.move(450 + px + (i % 2), 330); await mouse.up(); };
  return { front, moved, drag };
}

suite('the sounds', (it) => [
  it('every sound is there and begins at its start, also where the silence of mp3 stays', async ({ on }) => {
    const a = await on(), sounds = (b) => b.page.evaluate(() => Object.fromEntries(Object.entries(__cd.deck.sounds.ready).map(([k, { buffer: b, from }]) => [k, { from, long: b.duration, sides: b.numberOfChannels, peak: b.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0) }])));
    await ready(a); const right = await sounds(a);
    assert.deepEqual(Object.keys(right).sort(), [...NAMES].sort());
    for (const [k, s] of Object.entries(right)) { assert.equal(s.from, 0, k); assert.ok(s.sides === 2 && s.peak > 0.2 && s.long > 0.08 && s.long < 0.2, k); }

    // without the frame that tells how much silence there is, no browser can take it away
    await a.page.route(files, async (route) => {
      const file = await fs.readFile(path.join(import.meta.dirname, '../src', new URL(route.request().url()).pathname.split('/src/')[1])), begin = file.indexOf('Info') - 36, next = file.indexOf(file.subarray(begin, begin + 2), begin + 36);
      assert.ok(begin > 0 && next > begin); return route.fulfill({ body: file.subarray(next), contentType: 'audio/mpeg' });
    });
    await a.page.reload(); await a.view('browse'); await ready(a); const uncut = await sounds(a);
    for (const k of NAMES) { assert.ok(uncut[k].long > right[k].long + 0.023, k); near(uncut[k].from, 1105 / 48_000, 0.001, k); }
  }),
  it('one that isn’t there or is broken is silent, and the disc plays all the same', async ({ on }) => {
    const a = await on();
    await a.page.route(files, (route) => (/seat/.test(route.request().url()) ? route.fulfill({ status: 404, body: 'no' }) : /shut/.test(route.request().url()) ? route.abort() : /lift/.test(route.request().url()) ? route.fulfill({ body: 'broken' }) : route.fallback()));
    await a.page.reload(); await a.view('browse'); await a.page.waitForFunction(() => Object.keys(__cd.deck.sounds.ready).length === 6); await a.page.evaluate(listen);
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    assert.deepEqual((await heard(a)).map((x) => x.name), ['open', 'lid', 'close']);
  }),
  it('a disc that goes in and comes out sounds like it, and the buttons are silent', async ({ on }) => {
    const a = await on(); await ready(a); await a.page.evaluate(listen);
    const names = async (n) => { await until(() => a.page.evaluate((n) => heard.length >= n, n)); const all = await heard(a); for (const x of all) { near(x.gain, LOUD[x.name], 1e-6, x.name); assert.ok(x.out, x.name); } return all.map((x) => x.name); };
    await a.page.click('#load'); await a.view('playing'); await a.playing();
    assert.deepEqual(await names(6), ['open', 'lid', 'lift', 'close', 'seat', 'shut']);
    await a.page.click('#next'); await a.playing(); await a.page.click('#play'); await a.page.waitForFunction(() => !__cd.deck.playing); assert.deepEqual(await heard(a), [], 'the music is what answers');
    await a.page.click('#eject'); await a.view('browse'); await still(a);
    assert.deepEqual(await names(6), ['lid', 'lift', 'open', 'seat', 'shut', 'close']); // the lid is what answers to this button
    // as loud as everything else
    await a.page.evaluate(() => __cd.deck.setVolume(0)); await a.page.waitForFunction(() => __cd.deck.master.gain.value < 1e-4);
  }),
  it('each is heard when things touch or part, and by itself', async ({ s, on }) => {
    const ada = await s.member('Ada'); s.yt.lasting(600); for (const id of ['MPREb_okcomp', 'MPREb_amber00', 'MPREb_birch00']) await collection(s, ada, id);
    const a = await on({ as: ada, viewport: { width: 1280, height: 800 }, calm: false, first: held }), { page } = a;
    await page.waitForFunction(() => window.__cd?.hold && __cd.cases.length === 4); await ready(a); await page.evaluate(listen); await page.evaluate(() => { __cd.hold.go(4); __cd.hold.cut(); __cd.deck.wake(); }); await page.waitForFunction(() => __cd.deck.ctx.state === 'running');
    const IN = ['open', 'lid', 'lift', 'close', 'seat', 'shut'], OUT = ['lid', 'lift', 'open', 'seat', 'shut', 'close'];
    const alone = (result, names, why) => {
      const clicks = together(result, why); assert.deepEqual(clicks.map((x) => x.name), names, why);
      clicks.slice(1).forEach((x, i) => assert.ok(x.t - clicks[i].t >= APART, `${why}: ${x.name} comes ${(x.t - clicks[i].t).toFixed(3)} s after ${clicks[i].name}`));
    };
    alone(await page.evaluate(() => follow((cd) => { cd.load(1); })), IN, 'going in');
    alone(await page.evaluate(() => follow((cd) => { cd.load(3); })), [...OUT, ...IN], 'another disc');
    alone(await page.evaluate(() => follow((cd) => { cd.eject(); })), OUT, 'coming out');
    const visit = (id) => page.evaluate((id) => follow(async ({ collection, cases, catalog, S }) => { const { play } = await import('/src/lib/player.ts'); await play(collection.lend({ ...catalog.find((d) => d.id), id, title: `Visitor ${id}` }, cases[S.focus]?.album, cases[S.loaded]?.album), 0); }), id);
    alone(await visit('one'), IN, 'a visitor, which comes from above'); alone(await visit('two'), [...OUT, ...IN], 'another visitor, which waits on the shelf until that has left'); alone(await page.evaluate(() => follow((cd) => { cd.eject(); })), OUT, 'which leaves');
    const shelf = await page.evaluate(async () => { await follow((cd) => { cd.load(0); }); __cd.openShelf(); __cd.hold.go(3); __cd.hold.cut(); return follow((cd) => { cd.eject(); }); });
    alone(shelf, OUT, 'coming out from the shelf');
    // in a hurry they come faster, as what is seen does
    for (const at of [0.05, 1.5, 3, 5.9]) {
      const [into, out] = await page.evaluate(async (at) => {
        const hurry = (at) => (t) => { if (t > at) { at = Infinity; dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); } };
        return [await follow((cd) => { cd.load(2); }, hurry(at)), await follow((cd) => { cd.eject(); }, hurry(at / 2))];
      }, at);
      // one that is already on its way as the hurry begins comes a little late
      together(into, `hurried after ${at} s, going in`, 0.05); together(out, `hurried after ${at / 2} s, coming out`, 0.05);
    }
  }),
  it('a tick for the disc that comes to the front, however the shelf is moved', async ({ on }) => {
    const a = await on(), { keyboard, mouse } = a.page; await shelf(a, 9, 4);
    const { front, moved, drag } = hands(a);
    const side = async (n) => { const [x, y] = await a.page.evaluate((n) => { const { cases, S, stage } = __cd, p = cases[S.focus + n].group.position; return stage.toScreen(p); }, n); await mouse.click(x * 900, (1 - y) * 600); };
    const one = [
      ...await moved(() => keyboard.press('ArrowRight'), 1, 'arrow'), ...await moved(() => keyboard.press('ArrowLeft'), -1, 'arrow back'),
      ...await moved(() => a.page.click('#right'), 1, 'button'), ...await moved(() => a.page.click('#left'), -1, 'button back'),
      ...await moved(() => side(1), 1, 'a case'), ...await moved(() => side(-1), -1, 'a case back'),
      ...await moved(() => mouse.wheel(0, 100), 1, 'wheel'), ...await moved(() => mouse.wheel(0, -100), -1, 'wheel back'),
      ...await moved(() => drag(-144, 20), 1, 'drag'), ...await moved(async () => { await a.page.waitForTimeout(500); await drag(144, 20); }, -1, 'drag back'),
    ];
    assert.ok(one.every((x) => x.gain >= LOUD[x.file] * 0.96 - 1e-6), `one by itself is as loud as it is: ${one.map((x) => x.gain.toFixed(2))}`);
    assert.ok(one.every((x, i) => !i || x.file !== one[i - 1].file)); assert.equal(new Set(one.map((x) => x.gain)).size, one.length, 'no two are alike');
    await moved(() => side(2), 2, 'two further');
    await moved(() => drag(20, 20), 0, 'let go before the next one');
  }),
  it('it glides when it is thrown, and is silent where the shelf ends', async ({ on }) => {
    const a = await on(), { keyboard, mouse } = a.page, { front, moved, drag } = hands(a); await shelf(a, 9, 1);
    const was = await front(); await drag(-280); await still(a); const glide = await heard(a), by = await front() - was; // thrown
    assert.ok(by > 1, `it glides on: ${by}`); assert.ok(glide.length > 1 && glide.length <= by);

    // where the shelf ends nothing moves
    await a.page.evaluate(() => { __cd.focus(8); }); await still(a);
    for (const job of [() => keyboard.press('ArrowRight'), () => mouse.wheel(0, 100), () => drag(-300, 20)]) await moved(job, 0, 'the end');
    await a.page.evaluate(() => { __cd.focus(0); }); await still(a);
    for (const job of [() => keyboard.press('ArrowLeft'), () => mouse.wheel(0, -100), () => drag(300, 20)]) await moved(job, 0, 'the beginning');
  }),
  it('moving fast every disc is still heard, hardly lighter, and it never becomes a rattle', async ({ on }) => {
    const a = await on(), { keyboard } = a.page; await shelf(a, 40, 0);
    const check = (all, why) => {
      const gaps = all.slice(1).map((x, i) => x.at - all[i].at); assert.ok(Math.min(...gaps) > 0.0399, `${why}: ${gaps}`);
      assert.ok(most(all) <= 4, `${why}: ${most(all)} at once`); // three, and one that is fading
      return all;
    };
    await a.page.evaluate(() => { for (let i = 0; i < 30; i++) dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); });
    await still(a); const all = check(await heard(a), 'far'), fast = all.filter((x, i) => i && x.drawn - all[i - 1].drawn < 120); // but for where this computer was held up, by the clock of the pictures: how light a tick is goes by that, and the audio's can stand still meanwhile
    assert.ok(all.length > 20 && all.length <= 30, `${all.length} of 30`); assert.ok(all.every((x) => x.name === 'tick'));
    assert.ok(all[0].gain >= LOUD[all[0].file] * 0.96 - 1e-6); assert.ok(fast.length >= 12, `${fast.length}`); for (const x of fast) { const much = x.gain / LOUD[x.file]; assert.ok(much > 0.76 && much < 0.9, `${much}`); }
    // back and forth
    await a.page.evaluate(async () => { for (let i = 0; i < 40; i++) { dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowRight' : 'ArrowLeft' })); await new Promise((ok) => setTimeout(ok, 25)); } });
    await still(a); check(await heard(a), 'back and forth');
    await keyboard.press('ArrowLeft'); await still(a); const [last] = await heard(a);
    assert.ok(last.gain >= LOUD[last.file] * 0.96 - 1e-6, 'and after that one by itself is itself again');
  }),
  it('what the app moves by itself is silent', async ({ s, on }) => {
    const ada = await s.member('Ada'); for (const id of ['MPREb_damnce', 'MPREb_oddone', 'MPREb_symbol']) await collection(s, ada, id);
    const a = await on({ as: ada }), { page } = a, ticks = async (why) => assert.deepEqual((await heard(a)).filter((x) => x.name === 'tick'), [], why);
    await page.addInitScript(listen); await page.addInitScript(() => { localStorage.setItem('seedee.front', 'MPREb_symbol'); });
    await page.reload(); await page.waitForFunction(() => window.__cd); await awake(a); await a.view('browse'); await still(a); await ready(a); await page.waitForTimeout(300); await ticks('starting up');
    const sort = (o) => page.evaluate((o) => __cd.collection.orderBy(o), o);
    for (const o of ['title', 'year', 'artist']) { await sort(o); await page.waitForTimeout(150); } await ticks('sorting');
    // also when that comes while somebody moves the shelf
    await page.evaluate(() => { __cd.focus(1); }); await still(a); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); assert.equal((await heard(a)).length, 1); await sort('title'); await still(a); await ticks('sorting on the way');
    await page.evaluate(() => { __cd.focus(0); }); await still(a);
    await page.evaluate(() => __cd.collection.add({ id: 'MPREb_okcomp', title: 'OK Computer', artist: 'Radiohead' })); await a.front('OK Computer'); await still(a); await ticks('a disc that is new');
    await page.evaluate(() => { const { collection } = __cd; return collection.remove(collection.discs.find((d) => d.title === 'OK Computer')); }); await still(a); await ticks('a disc that goes');
    // a disc from far away, by the search for instance
    await page.evaluate(async () => { const { play } = await import('/src/lib/player.ts'), { S, catalog } = __cd; await play(catalog[S.focus > 1 ? 0 : 3], 0); }); await a.view('playing'); await a.playing(); await ticks('going in');
    await page.keyboard.press('Escape'); await a.view('browse'); await still(a); await ticks('back on the shelf');
    const away = await page.evaluate(() => (__cd.S.loaded === 0 ? 'ArrowRight' : 'ArrowLeft'));
    for (let i = 0; i < 3; i++) await page.keyboard.press(away); await still(a); assert.equal((await heard(a)).filter((x) => x.name === 'tick').length, 3, 'somebody moves it');
    await page.evaluate(() => { __cd.eject(); }); await a.view('loading'); await page.waitForFunction(() => __cd.S.loaded === null); await a.view('browse'); await still(a); await ticks('coming out');
    // chosen while the shelf still moves
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter'); await a.view('playing'); assert.ok((await heard(a)).filter((x) => x.name === 'tick').length <= 2);
    // the cases that go down one side and come back in another order, which is only seen where movement is wanted
    const b = await on({ as: ada, calm: false }); await ready(b); await b.page.evaluate(listen); await awake(b); await b.view('browse'); await still(b); await heard(b);
    for (const view of [{ order: 'title' }, { show: 'favourites' }, { show: 'all', order: 'year' }]) {
      await b.page.evaluate((v) => { __cd.collection.see(v); }, view); await b.page.waitForTimeout(1800); await still(b); assert.deepEqual(await heard(b), [], `sweeping to ${JSON.stringify(view)}`);
    }
  }),
  it('a sequence that is hurried or cut short leaves no pile of sounds', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada }), { page } = a; await ready(a); await page.evaluate(listen);
    await page.click('#load'); await page.waitForFunction(() => heard.length > 0); for (let i = 0; i < 5; i++) await page.evaluate(() => document.querySelector('#stage').dispatchEvent(new PointerEvent('pointerup')) && dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })));
    await a.view('playing'); await a.playing(); let all = await heard(a); assert.equal(all.length, 6); assert.ok(most(all) <= 3, `${most(all)} at once`);
    // another disc comes to stand on the shelf while this one is changed for the next
    await page.keyboard.press('Escape'); await a.view('browse'); await page.keyboard.press(await page.evaluate(() => (__cd.S.focus ? 'ArrowLeft' : 'ArrowRight'))); await still(a); await heard(a);
    await page.click('#load'); await page.waitForFunction(() => heard.length > 0); const before = await page.evaluate(() => { const n = heard.length, { collection } = __cd; collection.lend({ ...collection.discs[0], id: 'MPREb_damnce', title: 'DAMN.', artist: 'Kendrick Lamar' }, null, null); return n; });
    await a.view('playing'); await a.playing(); all = await heard(a);
    assert.deepEqual(all.slice(before).map((x) => x.name), [], 'what is over at once is silent');
    // when the pictures are held up, what is late begins further on, to be heard on time or as soon as it is seen
    const late = await page.evaluate(() => { const { sounds, ctx } = __cd.deck, now = ctx.currentTime; return [sounds.due('shut', 0.5), sounds.due('shut', 0.05), sounds.due('shut', -0.3), ...heard.splice(0).map((x) => [x.from - sounds.ready.shut.from, x.at - now])]; });
    assert.deepEqual(late.slice(0, 3), [false, true, true]); assert.equal(late.length, 5); near(late[3][0], 0, 1e-6); near(late[3][1], 0.041, 0.005); near(late[4][0], 0.009, 1e-6); near(late[4][1], 0, 0.02);
    await page.waitForTimeout(600);
    // whatever is asked for
    await page.evaluate(() => { for (let i = 0; i < 12; i++) setTimeout(() => __cd.deck.sounds.due('seat', 0), i * 10); }); await page.waitForTimeout(250); all = await heard(a);
    assert.equal(all.length, 12); assert.equal(all.filter((x) => !x.cut).length, 3, 'the oldest makes room');
  }),
  it('whoever wants it quiet has it quiet, on every device and at once', async ({ s, on }) => {
    const ada = await s.member('Ada'); await collection(s, ada, 'MPREb_okcomp');
    const a = await on({ as: ada, at: '/settings' }), { page } = a, sw = page.getByRole('switch', { name: 'Sound effects' }), step = async (b) => { await b.page.keyboard.press(await b.page.evaluate(() => (__cd.S.focus ? 'ArrowLeft' : 'ArrowRight'))); await still(b); return (await heard(b)).map((x) => x.name); };
    await ready(a); await page.evaluate(listen); assert.equal(await sw.isChecked(), true); await sw.click(); await until(async () => (await s.call.as(ada)('/api/home')).data.user.preferences.sounds === false);
    await page.keyboard.press('Escape'); await a.closed(); await awake(a); assert.deepEqual(await step(a), []);
    await page.click('#load'); await a.view('playing'); await a.playing(); assert.deepEqual(await heard(a), [], 'the disc plays all the same');
    const b = await on({ as: ada }); await ready(b); await b.page.evaluate(listen); await awake(b); assert.deepEqual(await step(b), [], 'another device');
    await page.click('#eject'); await a.view('browse'); await still(a); assert.deepEqual(await heard(a), []);
    await page.evaluate(async () => { const { prefer } = await import('/src/lib/preferences.ts'); await prefer({ sounds: true }); }); assert.deepEqual(await step(a), ['tick'], 'and back');
  }),
  it('there is no sound and no complaint before the first press', async ({ s }) => {
    const browser = await launch(); // one that only allows sound after a press, as browsers are
    const visit = async (hasTouch) => {
      const context = await browser.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: 'reduce', hasTouch }), page = await context.newPage(), said = [], errors = [];
      context.on('console', (m) => said.push(m.text())); page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(() => { window.__noDraw = true; }); await page.addInitScript(listen); await page.route(`${home}/api/**`, (route) => { const u = new URL(route.request().url()); return route.continue({ url: s.url + u.pathname + u.search }); });
      // what Playwright asks a page counts as a press, so this asks by itself
      const cdp = await context.newCDPSession(page), ask = async (f) => { const { result, exceptionDetails: wrong } = await cdp.send('Runtime.evaluate', { expression: `(${f})()`, awaitPromise: true, returnByValue: true, userGesture: false }); assert.equal(wrong, undefined, wrong?.exception?.description); return result.value; };
      const about = () => said.filter((t) => /audio|sound|mp3|gesture|autoplay/i.test(t)), rests = () => until(() => ask(() => __cd.S.cursor === __cd.S.focus && __cd.S.part === 0));
      await page.goto(home); await until(() => ask(() => !!window.__cd && document.body.dataset.view === 'browse' && Object.keys(__cd.deck.sounds.ready).length === 9), 45_000);
      await ask(() => { const { collection } = __cd, [kid] = collection.discs; collection.discs.push(...[1, 2, 3].map((i) => ({ ...kid, slug: undefined, id: `copy${i}`, title: `Lost ${i}`, art: '/art/kid-a.jpg' }))); collection.orderBy('title'); __cd.focus(0); }); await rests();
      await page.mouse.move(450, 300); await page.mouse.wheel(0, 100); await until(() => ask(() => __cd.S.focus === 1)); await rests();
      await ask(() => { const { deck } = __cd; deck.browse(); deck.sounds.due('lid', 0); dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); }); await rests(); // a key nobody pressed
      assert.deepEqual(await ask(() => [heard, __cd.S.focus, __cd.deck.ctx ?? null, navigator.userActivation.hasBeenActive]), [[], 2, null, false]); assert.deepEqual(about(), []);
      if (hasTouch) await page.touchscreen.tap(...await ask(() => { const { x, y, width, height } = document.querySelector('#right').getBoundingClientRect(); return [x + width / 2, y + height / 2]; })); else await page.keyboard.press('ArrowRight');
      await until(() => ask(() => __cd.S.focus === 3 && __cd.deck.ctx?.state === 'running')); await rests();
      assert.deepEqual(await ask(() => heard.map((x) => x.name)), ['tick'], 'the first press is heard'); assert.deepEqual([about(), errors], [[], []]);
      const other = await context.newPage(), hush = await context.newCDPSession(other); await other.goto(`${home}/manifest.webmanifest`); await hush.send('Runtime.evaluate', { expression: 'new AudioContext().resume(), 0', userGesture: false }); await until(() => about().length); // this browser does complain
    };
    try { await Promise.all([visit(false), visit(true)]); } finally { await browser.close(); }
  }),
  it('looking through the shelf doesn’t stop what plays elsewhere, and needs no server', async ({ s, on }) => {
    const a = await on(), { page } = a; await shelf(a, 5, 2);
    await page.evaluate(() => { window.plays = 0; const { play } = HTMLMediaElement.prototype; HTMLMediaElement.prototype.play = function () { window.plays++; return play.call(this); }; Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); });
    const claim = () => page.evaluate(() => [navigator.audioSession.type, plays, __cd.deck.el.currentSrc]);
    const flick = async (key) => { await page.keyboard.press(key); await still(a); assert.deepEqual((await heard(a)).map((x) => x.name), ['tick']); };
    await flick('ArrowRight'); await page.click('#left'); await still(a); await page.mouse.move(450, 300); await page.mouse.wheel(0, 100); await page.waitForFunction(() => __cd.S.focus === 3); await still(a); assert.equal((await heard(a)).length, 2);
    assert.deepEqual(await claim(), ['auto', 0, '']);
    await page.click('#load'); await a.view('playing'); await a.playing(); assert.equal((await claim())[0], 'playback', 'music does');
    // the sound is held up, by a call or by the music of another app
    const hold = () => page.evaluate(() => __cd.deck.ctx.suspend());
    await hold(); await page.keyboard.press('x'); await page.waitForFunction(() => __cd.deck.ctx.state === 'running'); assert.equal((await claim())[0], 'playback', 'ours goes on');
    await page.click('#eject'); await a.view('browse'); await still(a); await heard(a);
    await hold(); await page.waitForTimeout(600); await page.evaluate(() => { __cd.deck.sounds.due('lid', 0); __cd.deck.browse(); }); await page.waitForTimeout(50); assert.deepEqual(await heard(a), [], 'nothing waits for its end');
    await flick('ArrowLeft'); assert.equal((await claim())[0], 'auto', 'ours is over, so the other one stays');
    s.process.kill(); await s.gone; await flick('ArrowRight');
  }),
]);
