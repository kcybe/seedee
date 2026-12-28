// The discs and the player: nothing goes through anything and nothing jumps (motion.js).
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { MODEL_IDS } from '../src/lib/looks.ts';
import { JOLT, TALL, WIDE, first, room, see, settled } from './motion.js';

const FEW = 4, some = Array.from({ length: Math.ceil(MODEL_IDS.length / FEW) }, (_, i) => MODEL_IDS.slice(i * FEW, (i + 1) * FEW)); // so many players to a page, that several can be tried side by side

suite('motion', (it) => [
  it('what is solid is as big as what is drawn, and one thing in another is noticed', async (on) => {
    const a = await settled(on);
    const out = await a.page.evaluate(async () => {
      await does.load(3); const { SOLIDS } = await import('/test/solids.js'), { cases, player, camera = __cd.stage.camera } = __cd, c = cases[3], v = camera.position.clone(), out = [];
      const within = (kind, root, but) => { root.updateWorldMatrix(true, true); (function every(o) { // not what is only light or shadow
        if (but.includes(o)) return; o.children.forEach(every); if (!o.isMesh || o.material.visible === false || o === player.glow || !o.visible) return;
        const { position } = o.geometry.attributes; let far = 0; for (let i = 0; i < position.count; i++) { root.worldToLocal(v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)); far = Math.max(far, SOLIDS[kind].far(v.x, v.y, v.z)); }
        if (far > 0.002) out.push(`${kind}: ${o.material.type} sticks out ${far.toFixed(4)}`);
      })(root); };
      within('disc', c.disc.group, []); within('cover', c.lidGroup, []); within('base', c.group, [c.lidGroup, c.slot]); within('glass', player.hinge, []); within('player', player.group, [player.hinge, player.platter]); within('player', player.platter, [c.disc.group]);
      return out;
    });
    assert.deepEqual(out, []);
    await see(a, () => {});
    const hits = await a.page.evaluate(() => { const { S, cases, player, hold } = __cd, found = (f) => { f(); hold.go(0.01); return hold.cut().hits.map((h) => `${h.pair} ${h.space.toFixed(2)}`); }, c = cases[S.loaded]; return [
      found(() => { c.hero = [0.36, 0.9, -0.6, 0, 0]; player.lid = 0.6; }), found(() => { player.lid = 0; c.hero = [0, 0.3, -1.95, 0, 0]; }), found(() => { c.disc.group.position.y = 0.05; })]; });
    assert.match(hits[0].join(), /the glass lid and the tray of Dune record -0\.\d/); assert.match(hits[1].join(), /the tray of Dune record and the floor -0\.3/); assert.match(hits[2].join(), /the glass lid and the disc of Dune record -0/);
  }),
  it('the room comes in, also when a disc is asked for by then', async (on) => {
    const a = await room(on); await see(a, async () => { does.go(0.4); __cd.focus(5); does.go(0.3); await does.load(5); does.cut('a disc at once'); does.eject(); });
  }),
  it('the first, a middle and the last of 8 discs go in and come out, seen from the player and from the shelf', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      for (const [i, front] of [[0, 1], [4, 4], [7, 0]]) {
        await does.load(i); does.cut(`disc ${i + 1} goes in`); does.eject(); does.cut(`disc ${i + 1} comes out`);
        await does.load(i); __cd.openShelf(); does.go(1.8); __cd.focus(front); does.go(0.8); does.cut(`disc ${i + 1}, to the shelf`); does.eject(); does.cut(`disc ${i + 1} comes out from the shelf, with ${front + 1} in front`);
      }
    });
  }),
  it('on a phone, where the camera is somewhere else', async (on) => {
    const a = await settled(on, { viewport: TALL });
    await see(a, async () => {
      await does.load(3); does.cut('disc 4 goes in'); __cd.openShelf(); does.go(2); __cd.openPlayer(); does.go(2); does.cut('to the shelf and back'); await does.load(6, 12); does.cut('disc 7 instead');
      await does.visit('one', 12); does.cut('a visitor'); __cd.openShelf(); does.go(1); does.eject(); does.cut('which leaves from the shelf'); await does.load(0); does.eject(); does.cut('disc 1');
    });
  }),
  ...some.flatMap((models) => [['', WIDE], [' on a phone', TALL]].map(([where, viewport]) => it(`a disc goes into every player and comes out of it${where}: ${models.join(', ')}`, async (on) => {
    const a = await settled(on, { viewport }, 3);
    await see(a, async (models) => { for (const m of models) { await does.wears(m); does.cut(`${m} is put there`); await does.load(1); does.cut(`${m}, a disc goes in`); does.eject(); does.cut(`${m}, it comes out`); } }, models);
  }))),
  it('one disc, and two', async (on) => {
    for (const n of [1, 2]) { const a = await settled({ ...on, s: { ...on.s, member: async () => on.ada ??= await on.s.member('Ada') } }, {}, n); await see(a, async (n) => { for (let i = 0; i < n; i++) { await does.load(i); does.cut(`disc ${i + 1} of ${n} goes in`); if (n > 1 && !i) { await does.load(1, 12); does.cut('the other one instead'); } does.eject(); does.cut(`disc ${i + 1} of ${n} comes out`); } }, n); }
  }),
  it('another disc instead, from the player and from the shelf', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      await does.load(2); does.cut('disc 3 goes in');
      for (const i of [3, 0, 7]) { await does.load(i, 12); does.cut(`disc ${i + 1} instead, from the player`); }
      for (const i of [6, 1, 2]) { __cd.openShelf(); does.go(1.8); __cd.focus(i); does.go(0.9); await does.load(i, 12); does.cut(`disc ${i + 1} instead, from the shelf`); }
    });
  }),
  it('to the shelf and back, also turned round halfway, and from another place on the shelf', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      const shelf = (s) => { __cd.openShelf(); does.go(s); }, player = (s) => { __cd.openPlayer(); does.go(s); };
      await does.load(1); does.cut('disc 2 goes in'); shelf(2.2); does.cut('to the shelf'); player(2.2); does.cut('and back');
      shelf(0.6); player(0.5); shelf(0.3); player(0.2); shelf(2.2); does.cut('turned round halfway');
      for (const i of [0, 2, 5, 7]) { __cd.focus(i); does.go(i % 2 ? 0.25 : 1.5); player(2.2); does.cut(`back with disc ${i + 1} in front`); shelf(i % 2 ? 1 : 2.2); does.cut('to the shelf again'); }
      for (const s of [0.9, 1, 1.1]) { player(s); shelf(2.2); shelf(0.1); player(2.2); shelf(s); player(2.2); shelf(2.2); } does.cut('turned round at the last moment');
      __cd.focus(6); does.go(0.3); player(0.4); await does.load(6, 12); does.cut('another disc, on the way back');
    });
  }),
  it('the same with frames that take now shorter, now longer', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      const { hold, openShelf, openPlayer } = __cd, turn = () => (document.body.dataset.view === 'playing' ? openShelf() : openPlayer());
      await does.load(3); does.cut('disc 4 goes in');
      for (const [name, frames] of [['60 a second, now and then half as many', [2, 2, 2, 2, 4]], ['60 to 20 a second', [2, 4, 2, 6, 2, 2, 4]], ['now and then a tenth of a second', [2, 2, 2, 2, 2, 12, 2, 2, 2]]]) { for (let i = 0; i < 12; i++) { turn(); hold.unevenly(0.3 + (i * 7 % 10) / 14, frames); } hold.unevenly(2, frames); does.cut(name); }
      for (const [at, long] of [[0.35, 18], [0.6, 6], [0.6, 12], [0.6, 18], [0.6, 36]]) for (let i = 0; i < 2; i++) { turn(); hold.unevenly(at, [2]); hold.unevenly(long / 120, [long]); turn(); hold.unevenly(2, [2]); turn(); hold.unevenly(2, [2]); does.cut(`${long / 120} s without a frame, ${at} s after it set off, and round again`); }
      if (document.body.dataset.view === 'browse') openPlayer(); does.go(2); __cd.eject(); hold.unevenly(3, [2, 4, 2, 6, 2, 2, 4]); does.ends(5); does.cut('and it comes out');
    }, null, null);
  }),
  it('a phone that is turned halfway', async (on) => {
    const a = await settled(on, { viewport: TALL }), { page } = a;
    let wide = false; const turn = async () => { wide = !wide; await page.setViewportSize(wide ? { width: 844, height: 390 } : TALL); await page.waitForFunction((w) => __cd.stage.w === w, wide ? 844 : 390); };
    for (const [into, out] of [[0.5, 0.5], [2, 2], [4, 3.4], [6.4, 4.2], [7, 1]]) {
      await see(a, async (s) => { __cd.load(3); await __cd.hold.ready(); does.go(s); }, into, null); await turn(); await see(a, (s) => { does.ends(8); does.cut(`turned ${s} s after it went in`); }, into, null);
      await see(a, (s) => { __cd.eject(); does.go(s); }, out, null); await turn(); await see(a, (s) => { does.ends(5.4); does.cut(`turned ${s} s after it came out`); }, out, null);
    }
  }),
  it('somebody in a hurry, and somebody who doesn’t like to see things move', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      const { load, hold, eject } = __cd;
      for (const at of [0.1, 1.5, 4]) { load(2); await hold.ready(); does.go(at); does.key(' '); does.ends(6); does.cut(`hurried ${at} s after it went in`); eject(); does.go(at / 2); does.key(' '); does.ends(4); does.cut(`hurried ${at / 2} s after it came out`); }
      await does.load(2); load(5); await hold.ready(); does.go(1); does.key(' '); does.ends(9); does.cut('hurried, another disc instead'); does.eject();
    }, null, null);
    const b = await on.on({ context: a.context, first }); await b.page.waitForFunction(() => window.__cd?.hold); // `reduce` is asked for by the page itself here
    await b.page.emulateMedia({ reducedMotion: 'reduce' }); await b.page.reload(); await b.page.waitForFunction(() => window.__cd?.hold && document.body.dataset.view === 'browse');
    await see(b, async () => { does.go(1); await does.load(2, 3); does.cut('it goes in at once'); await does.load(6, 5); does.cut('another one'); __cd.openShelf(); does.go(2); does.eject(2); does.cut('and comes out'); }, null, null);
  }),
  ...[['wide', WIDE], ['on a phone', TALL], ['with less motion', WIDE, true]].map(([name, viewport, calm]) => it(`in a hurry there is room for the words by the time they come, ${name}`, async (on) => {
    const a = await settled(on, { viewport }, 2), { page } = a;
    if (calm) { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForFunction(() => window.__cd?.hold && document.body.dataset.view === 'browse'); }
    for (const at of calm ? [9] : [0.1, 4, 6.4]) await see(a, async (at) => {
      const { load, hold, stage, cases, S } = __cd, { H, T, W } = await import('/src/cd/case.js'), v = stage.camera.position.clone(), ends = [-0.5, 0.5], there = () => document.body.dataset.view === 'playing';
      const over = () => { const b = document.querySelector('.sleeve').getBoundingClientRect(), g = cases[S.hero].group; g.updateWorldMatrix(true, false); return ends.some((x) => ends.some((y) => ends.some((z) => { const [u, w] = stage.toScreen(v.set(x * W, y * H, z * T).applyMatrix4(g.matrixWorld)); return u * innerWidth > b.left && (1 - w) * innerHeight > b.top; }))); };
      load(1); await hold.ready(); hold.go(at, there); does.key(' '); hold.go(9, there); const from = hold.time(); let last = from; hold.go(3, () => { if (over()) last = hold.time(); });
      if (last - from > 0.1) does.films.push({ name: `hurried ${at} s after it went in`, wrong: `the case is behind the words for ${(last - from).toFixed(2)} s` });
      does.cut(`hurried ${at} s after it went in`); __cd.eject(); hold.go(0.5); does.key(' '); does.ends(4);
    }, at, { camera: JOLT.camera * 3.2 ** 2 }); // the same way in so much less time
  })),
  // What nobody thought of. It is the same every time: change the numbers to try something else.
  ...[[1, WIDE], [2, TALL]].map(([seed, viewport]) => it(`seventy things at any moment, ${seed}`, async (on) => {
    const a = await settled(on, { viewport });
    await see(a, async (seed) => {
      const { S, cases, hold, collection, load, eject, focus, openShelf, openPlayer } = __cd, view = () => document.body.dataset.view, away = []; let x = seed * 7919, visits = 0;
      const chance = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, any = (list) => list[Math.floor(chance() * list.length)], { play } = await import('/src/lib/player.ts');
      const things = {
        wait: () => does.go(chance() * 2), turn: () => view() === 'browse' && focus(Math.floor(chance() * cases.length)), step: () => does.key(any(['ArrowLeft', 'ArrowRight'])), hurry: () => S.busy && does.key(' '),
        load: () => load(chance() < 0.5 ? S.focus : Math.floor(chance() * cases.length)), eject, shelf: () => view() === 'playing' && openShelf(), player: () => view() === 'browse' && S.loaded !== null && !S.busy && openPlayer(),
        visit: () => S.busy || play(collection.lend({ ...collection.discs.find((a) => a.id), id: `v${++visits}`, title: `Visitor ${visits}` }, cases[S.focus]?.album, cases[S.loaded]?.album), 0),
        async remove() { if (collection.discs.length > 3) { away.push(any(collection.discs)); await collection.remove(away.at(-1)); } }, async add() { if (away.length) await collection.add(away.pop()); }, sort: () => collection.orderBy(any(['artist', 'title', 'year', 'added', 'played'])), show: () => collection.see({ show: any(['all', 'favourites']) }), heart: () => { const d = any(collection.discs); return collection.favourite(d, !collection.isFavourite(d)); },
      };
      const names = Object.keys(things), last = [];
      for (let n = 0; n < 70; n++) { const what = any(names); last.push(what); await things[what](); await hold.ready(); does.go(chance() * 1.5); does.cut(`${n}: ${last.slice(-4).join(', ')}`); }
      does.go(3); does.ends(13);
    }, seed, null);
  })),
], 300_000); // two to three minutes, and more on a busy computer
