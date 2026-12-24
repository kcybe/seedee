// The shelf: going along it, however far, and what comes, goes and is sorted. Nothing goes through anything and nothing jumps (motion.js).
import { suite } from './device.js';
import { JOLT, TALL, WIDE, room, see, settled } from './motion.js';
import { fillUp } from './steps.js';

suite('the shelf in motion', (it) => [
  it('leafing with the keys, the wheel and a finger, slowly and fast, and a disc that is asked for before the shelf is there', async (on) => {
    const a = await settled(on), { page } = a, go = (s) => page.evaluate((s) => does.go(s), s);
    for (const [key, pause] of [['ArrowLeft', 0.6], ['ArrowRight', 0.12], ['ArrowLeft', 0.05]]) for (let n = 0; n < 7; n++) { await page.keyboard.press(key); await go(pause); }
    await page.mouse.move(640, 300); for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, 60); await go(n < 3 ? 0.08 : 0.5); }
    await see(a, () => does.cut('keys and wheel'));
    for (const [step, pause] of [[14, 0.033], [-60, 0.016], [35, 0.016]]) { await page.mouse.move(640, 300); await page.mouse.down(); for (let n = 1; n < 10; n++) { await page.mouse.move(640 + n * step, 300); await go(pause); } await page.mouse.up(); await go(1.5); }
    await see(a, () => does.cut('a finger'), null, null); // which is as sudden as it likes
    for (const x of [500, 640, 820, 1000, 640]) { await page.mouse.move(x, 330); await go(0.3); }
    await see(a, async () => { does.cut('the pointer goes over them'); __cd.focus(0); does.go(2); for (const [to, i] of [[7, 6], [2, 3], [5, 5]]) { __cd.focus(to); does.go(0.25); await does.load(i); does.cut(`disc ${i + 1}, on the way to ${to + 1}`); does.eject(); __cd.focus(0); does.go(0.5); } });
  }),
  // What is out of sight may be anywhere, so here everything in sight is followed by itself.
  ...[WIDE, TALL].map((viewport) => it(`a long way along the shelf, with the slider and with letters, ${viewport.width} wide`, async (on) => {
    const a = await settled(on, { viewport }, 1), { page } = a;
    await page.evaluate(() => { window.goes = setInterval(() => does.go(1 / 120), 5); }); await fillUp(a, 120); await page.evaluate(() => { clearInterval(goes); does.go(1); __cd.hold.cut(); });
    await see(a, async () => {
      const { S, cases, hold, leaf, pull, release, inSight } = __cd, wrong = (what) => does.films.push({ name: 'a long way', wrong: what });
      // Steps on until the shelf is there. What is in sight goes along with it, one case after another: none appears, none is gone, and none changes for another.
      const go = (name, hand, seconds, ends = false) => {
        let was = null, there = 0; const begin = hold.time();
        for (let t = 0; t < seconds + 3; t += 1 / 120) {
          if (t < seconds) hand?.(t); hold.go(1 / 120);
          const now = cases.filter((c) => c.group?.parent && c.k === 0).map((c) => [c, (S.stand ? [...S.stand].find(([, o]) => o === c)[0] : cases.indexOf(c)) - S.cursor]).filter(([, d]) => Math.abs(d) < inSight() - 0.6).sort((a, b) => a[1] - b[1]);
          now.forEach(([c, d], i) => { if (i && Math.abs(d - now[i - 1][1] - 1) > 1e-6 && !ends) wrong(`${name}: a gap at ${d.toFixed(1)}, ${t.toFixed(2)} s`); if (was && Math.abs(d) < inSight() - 0.9 && !(Math.abs(was.get(c) - d) < 0.3)) wrong(`${name}: ${c.album.title} appears at ${d.toFixed(1)}, ${t.toFixed(2)} s`); });
          was = new Map(now); if (Math.abs(S.vel) > 24.1) wrong(`${name}: ${S.vel} discs a second`);
          if (t >= seconds && S.cursor === (S.held ?? S.focus) && !S.stand) { there = t - seconds; break; }
        }
        if (S.cursor !== (S.held ?? S.focus)) wrong(`${name}: it never gets there`); if (there > 1.5) wrong(`${name}: it takes ${there.toFixed(2)} s`); does.cut(name);
      };
      for (const to of [119, 60, 72, 0]) { leaf(to); go(`to disc ${to + 1}`, null, 0); }
      go('all along it in half a second', (t) => pull(Math.min(1, t * 2) * 119), 0.6); go('a little back', (t) => pull(119 - t * 60), 0.2); go('to and fro', (t) => pull(60 + 45 * Math.sin(t * 9)), 1.5); go('slowly', (t) => pull(60 + t * 6), 0.7); go('between two', () => pull(80.4), 0.1); release(); go('let go', null, 0);
      let x = 7919; const chance = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let n = 0; n < 4; n++) { let next = 0, at = chance() * 119; go(`a wild hand, ${n}`, (t) => { if (t >= next) { next = t + chance() * 0.25; at = chance() < 0.5 ? chance() * 119 : at + (chance() - 0.5) * 24; } pull(at); }, chance(), true); }
      go('to and fro where the shelf ends, which may be seen to end', (t) => pull(119 - 12 * Math.sin(t * 12) ** 2), 1.5, true);
      release(); go('let go again', null, 0);
      leaf(0); does.go(0.2); await does.load(100); does.cut('a disc that is far away'); __cd.openShelf(); does.go(2); leaf(4); does.go(0.3); __cd.eject(); does.ends(5.4); if (S.cursor !== 100) wrong(`the shelf is at ${S.cursor}`); does.cut('it comes out while the shelf is elsewhere');
      await does.load(8); does.cut('one near the beginning'); __cd.openShelf(); does.go(0.4); pull(110); does.go(2); if (S.cursor !== 110) wrong('the shelf has to be there before it goes far'); release(); does.cut('at once on the way to the shelf'); await does.load(60, 12); does.cut('another one instead'); does.eject();
    }, null, { camera: 1 });
  })),
  it('a disc from the store comes for a visit and leaves again', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      await does.visit('one'); does.cut('it comes'); does.eject(); does.cut('it leaves');
      __cd.focus(0); does.go(1); await does.visit('two'); does.cut('it comes before the first'); await does.visit('three', 12); does.cut('another one instead'); __cd.openShelf(); does.go(2); does.eject(); does.cut('that leaves from the shelf');
      await does.load(4); await does.visit('four', 12); does.cut('it comes instead of a disc'); await does.load(7, 12); does.cut('and a disc instead of it'); does.eject();
      __cd.focus(7); does.go(1.2); __cd.openShelf(); await does.visit('five'); does.eject(); does.cut('at the end of the shelf');
    });
  }),
  it('discs are added, taken away and sorted, also while one plays or is on its way', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      const { collection, cases, S, load, hold } = __cd, named = (t) => collection.discs.find((d) => d.title.startsWith(t)), take = async (t) => { const d = named(t); await collection.remove(d); return d; }, add = (d) => collection.add(d);
      const kid = await take('Kid'); does.go(1.5); does.cut('one is taken away'); await add(kid); does.go(2.5); does.cut('and is there again');
      const [amber, birch] = [await take('Amber'), await take('Birch')]; does.go(0.2); await add(amber); does.go(0.2); await add(birch); does.go(2.5); does.cut('several at once');
      collection.orderBy('title'); does.go(2.5); collection.orderBy('artist'); does.go(2.5); does.cut('sorted another way');
      const next = named('Birch'); await does.visit('one'); load(cases.findIndex((c) => c.album === next)); await hold.ready(); does.go(1.5); await collection.remove(next); does.ends(0.1); does.cut('the one that is waiting for a visitor to leave'); await add(next); does.go(2.5);
      await does.load(3); const fjord = await take('Fjord'); does.go(1); does.cut('another one while a disc plays'); __cd.openShelf(); does.go(0.5); await add(fjord); does.go(2.5); does.cut('on the way to the shelf');
      __cd.openPlayer(); does.go(2); await collection.remove(cases[S.loaded].album); does.go(2.5); does.cut('the one that plays'); does.ends(0.1);
      await does.load(1); for (const from of ['the player', 'the shelf']) { if (from === 'the shelf') { __cd.openShelf(); does.go(2.5); } const c = cases.find((c, i) => i !== S.loaded), gone = c.album, { mode } = __cd.player.display; let ready; c.pending = new Promise((ok) => { ready = ok; }); load(cases.indexOf(c)); await collection.remove(gone); ready(); while (S.busy) await new Promise((ok) => setTimeout(ok, 15)); does.go(1); does.ends(0.1); if (__cd.player.display.mode !== mode) throw Error('the display has lost its song'); does.cut(`one that is asked for from ${from} and taken away at once`); await add(gone); does.go(2.5); }
    }, null, null);
    for (const at of [0.7, 2, 3.5, 6]) await see(a, async (at) => {
      const { collection, cases, load, hold } = __cd; load(1); await hold.ready(); does.go(at); let other = cases[4].album; await collection.remove(other); does.go(0.1); other = await collection.add(other); does.ends(0.1); does.cut(`another one, ${at} s after a disc went in`);
      __cd.eject(); does.go(at / 2); await collection.remove(other); does.ends(0.1); other = await collection.add(other); does.go(2.5); does.cut(`another one, ${at / 2} s after it came out`);
    }, at, null);
  }),
  it('the shelf makes way for others, or another order, and can be turned round at any moment', async (on) => {
    for (const viewport of [WIDE, TALL]) {
      const a = await settled({ ...on, s: { ...on.s, member: async (name) => on.s.member(name + viewport.width) } }, { viewport });
      await see(a, async () => {
        const { S, cases, collection, catalog, hold, load, openShelf, openPlayer, eject } = __cd, still = (what) => { does.go(3); does.ends(0.1); if (cases.some((c, i) => c.album !== catalog[i])) throw Error(`${what}: the cases are not where they belong`); does.cut(what); };
        for (const i of [1, 4, 6]) await collection.favourite(collection.discs[i], true);
        collection.see({ order: 'title' }); still('by title'); __cd.focus(3); does.go(1.5); collection.see({ show: 'favourites' }); still('only favourites'); collection.see({ show: 'all', order: 'year' }); still('all of them, by year');
        for (const s of [0.1, 0.3, 0.48, 0.6, 0.9, 1.2]) { collection.see({ order: 'artist' }); does.go(s); collection.see({ show: s % 0.2 ? 'favourites' : 'all', order: 'title' }); does.go(s / 2); collection.see({ show: 'all' }); still(`changed again after ${s} s`); }
        collection.see({ order: 'artist' }); for (let n = 0; n < 6; n++) { does.go(0.25); does.key(n % 3 ? 'ArrowRight' : 'ArrowLeft'); } still('leafing meanwhile');
        for (const s of [0, 0.3, 0.7, 1.1]) { collection.see({ order: s ? 'title' : 'artist' }); does.go(s); const c = cases[2]; load(2); does.go(1.5); await hold.ready(); does.ends(8); if (cases[S.loaded] !== c) throw Error('another disc plays'); does.cut(`a disc that is asked for ${s} s after`); openShelf(); does.go(2); collection.see({ show: 'favourites' }); does.go(s); openPlayer(); does.go(4); does.cut('back to the player'); openShelf(); does.go(2); collection.see({ show: 'all' }); does.go(s); eject(); does.go(1.5); does.ends(7); does.cut('and ejected'); }
      }, undefined, { ...JOLT, camera: 1.5 }); // how far the room has swayed by the time the player is in front depends on the clock
    }
  }),
  it('a visitor that is added while somebody looks goes to its place, and one that isn’t shown leaves by the side', async (on) => {
    const a = await settled(on);
    await see(a, async () => {
      const { S, cases, collection, catalog, openShelf } = __cd, title = () => cases[S.loaded].album.title;
      __cd.focus(2); does.go(2); const disc = { ...collection.discs[0], id: 'MPREb_damnce', title: 'DAMN. COLLECTORS EDITION.', artist: 'Kendrick Lamar' }, { play } = await import('/src/lib/player.ts');
      await play(collection.lend(disc, cases[S.focus].album, null), 0); await __cd.hold.ready(); does.ends(7.9); does.cut('it comes'); openShelf(); does.go(2); const was = S.loaded, c = cases[was];
      await collection.favourite(disc, true); if (cases[was] !== c || catalog[was] === c.album) throw Error('it jumped, or has nowhere to go'); does.go(3); does.ends(0.1); if (cases.some((c, i) => c.album !== catalog[i]) || S.focus !== S.loaded) throw Error('it is somewhere else'); does.cut('it is loved, and goes to its place');
      collection.see({ show: 'favourites' }); does.go(3); does.cut('with the other favourites'); __cd.eject(); does.ends(5.4); does.cut('it stays');
      collection.see({ show: 'all' }); does.go(3); await does.load(3); openShelf(); does.go(2); const name = title(); collection.see({ show: 'favourites' }); does.go(3); if (title() !== name || cases.length !== 2) throw Error('the disc in the player is hidden'); does.cut('what plays stays'); __cd.eject(); does.ends(5.4); if (cases.length !== 1) throw Error('it is still there'); does.cut('and leaves');
    });
  }),
  ...[WIDE, TALL].map((viewport) => it(`others are shown while the slider is held or the shelf goes a long way, ${viewport.width} wide`, async (on) => {
    const a = await settled(on, { viewport }, 1), { page } = a;
    await page.evaluate(() => { window.goes = setInterval(() => does.go(1 / 120), 5); }); await fillUp(a, 90); await page.evaluate(() => { clearInterval(goes); does.go(1); __cd.hold.cut(); });
    await see(a, async () => {
      const { S, cases, catalog, collection, leaf, pull, release, stage } = __cd, wrong = (name, what) => does.films.push({ name, wrong: what }), stands = () => cases.length === catalog.length && cases.every((c, i) => c.album === catalog[i]);
      for (let i = 0; i < 90; i += 3) await collection.favourite(collection.discs[i], true);
      does.go(1); does.cut('hearts'); const views = [{ show: 'favourites' }, { show: 'all', order: 'title' }, { show: 'favourites', order: 'artist' }, { show: 'all' }]; let n = 0;
      // What was in sight is where it was until it has gone out to the sides, and the hand is where it is among what comes back.
      // Where the middle of every case is that is seen well within the picture. Those neither come out of nothing nor are elsewhere all at once.
      const seen = () => new Map(cases.filter((c) => c.group?.parent).map((c) => [c, c.group.position.clone()]).filter(([, p]) => Math.abs(stage.toScreen(p)[0] - 0.5) < 0.42));
      const other = (name, meanwhile, disc) => {
        let was = seen();
        const at = S.cursor; let far = 0; collection.see(views[n++ % 4]);
        for (let t = 0; t < 3; t += 1 / 120) { if (!stands()) far = Math.max(far, Math.abs(S.cursor - at)); meanwhile?.(t); const there = new Set(cases.filter((c) => c.group?.parent)); does.go(1 / 120); const now = seen(); for (const [c, p] of now) if (!there.has(c) || (was.has(c) && was.get(c).distanceTo(p) > 0.4)) wrong(name, `${c.album.title} ${there.has(c) ? 'jumps' : 'comes out of nothing'}, ${t.toFixed(2)} s`); was = now; }
        if (!stands() || S.stand) wrong(name, 'the cases are not where they belong'); const to = disc(); if (S.cursor !== to || S.focus !== Math.round(to)) wrong(name, `the shelf is at ${S.cursor}, and not at ${to}`); does.cut(name); return far;
      };
      for (const s of [0, 0.15, 0.4]) {
        const last = () => catalog.length - 1; leaf(0); does.go(2);
        for (let t = 0; t < s; t += 1 / 120) { pull(t * 150); does.go(1 / 120); } pull(20); const far = other(`held after ${s} s`, null, () => 20); if (far > 3) wrong(`held after ${s} s`, `it went on for ${far} discs`);
        other(`the hand goes on, ${s}`, (t) => pull(20 + Math.min(1, t * 2) * (last() - 20)), last); pull(5);
        does.go(s); other(`let go meanwhile, ${s}`, (t) => { if (t > s && S.held !== null) release(); }, () => 5);
        leaf(S.cursor > 15 ? 0 : last()); does.go(s); const goal = cases[S.focus].album; other(`on a long way, ${s}`, null, () => catalog.includes(goal) ? catalog.indexOf(goal) : S.focus);
        let to; other(`a letter meanwhile, ${s}`, (t) => { if (!to && t >= s) { to = catalog[12]; leaf(12); } }, () => 12);
        pull(10); does.go(s); collection.see(views[n++ % 4]); does.go(s + 0.2); other(`turned round, ${s}`, null, () => 10); release(); does.go(1); does.cut('let go');
      }
      does.ends(0.1);
    }, null, { camera: 1 });
  })),
], 180_000);
