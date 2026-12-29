// What is left out of a picture can't be seen in it, and what is left as it was hasn't changed.
import assert from 'node:assert/strict';
import { suite } from './device.js';
import { room, settled } from './motion.js';

const SMALL = { width: 320, height: 240 };
suite('drawing', (it) => [
  it('shadows are drawn anew whenever something moved that casts them, and not otherwise', async (on) => {
    const a = await settled(on);
    const [late, idle] = await a.page.evaluate(async () => {
      const { stage, scene, hold, S } = __cd, { shadowMap } = stage.renderer, was = new Map(), late = []; let idle = 0;
      const casts = (o, out = []) => { if (o.visible) { if (o.isMesh && o.castShadow) out.push(o); o.children.forEach((c) => casts(c, out)); } return out; };
      const spins = (o) => { for (; o; o = o.parent) if (o === __cd.player.platter) return true; return false; };
      const look = (what) => () => {
        scene.updateMatrixWorld(); let moved = false;
        for (const o of casts(scene)) { if (spins(o)) continue; const now = o.matrixWorld.elements.join(); if (was.get(o) !== now) moved = true; was.set(o, now); }
        if (moved && !shadowMap.needsUpdate) late.push(`${what} at ${hold.time().toFixed(2)} s`);
        if (what === 'rest' && shadowMap.needsUpdate) idle++;
        shadowMap.needsUpdate = false; return false;
      };
      const film = (what, s) => hold.go(s, look(what));
      film('before', 0.2); film('rest', 1);
      __cd.load(3); await hold.ready(); film('in', 8); if (S.busy) late.push('still busy'); film('rest', 1);
      __cd.openShelf(); film('to the shelf', 3); __cd.focus(1); film('along the shelf', 3); __cd.openPlayer(); film('back', 3);
      __cd.eject(); film('out', 8); film('rest', 1);
      return [late, idle];
    });
    assert.deepEqual(late, []); assert.equal(idle, 0);
  }),
  // While the music plays the camera sways a little beside the player. What waits then is only that: anything else that moves or looks different is drawn in the same step, what turns by itself.
  it('while the camera only sways a picture of it all waits until it would be more than half a pixel off, or 50 ms, and for nothing else', async (on) => {
    const a = await settled(on), { page } = a;
    await page.evaluate(async () => {
      const { stage, scene, player, hold, deck } = __cd, { camera, bg } = stage, { render, turn } = stage, P = bg.uEye.value.clone(), Q = P.clone(), wants = camera.clone(), turned = new Set();
      const { tryOn } = await import('/src/lib/look.ts'), { readLook } = await import('/src/lib/looks.ts'); let drew = '', was = null, stood = null, fresh = 0, wait = 0;
      window.plays = (yes) => { delete deck.playing; Object.defineProperty(deck, 'playing', { value: yes, writable: true, configurable: true }); }; // however long the song is
      stage.turn = (o) => { turned.add(o); turn.call(stage, o); };
      stage.render = () => {
        const now = hold.time(), at = `${stage.sway.x} ${stage.sway.y}`; if (at === stood) fresh = now; // until now the picture showed it as it is
        if (!render.call(stage)) return false;
        if (stage.behind) return !!(drew = 'part');
        wait = wait === null ? 0 : Math.max(wait, now - fresh); fresh = now; stood = at; return !!(drew = 'all');
      };
      const looks = () => { // all there is to see but where it is seen from
        const { view, w, h, block, gone } = stage, all = new Map([[scene, [Object.values(view), w, h, block, gone.value, bg.uR.value, bg.uPulse.value, bg.uA.value.getHex(), bg.uB.value.getHex()].join()]]); scene.updateMatrixWorld();
        scene.traverseVisible((o) => { if (!o.isMesh) return; const out = [o.matrixWorld.elements.join(), o === player.display.mesh && player.display.tex.version]; for (const { color, opacity, map } of [o.material].flat()) out.push(color?.getHex(), opacity, map?.uuid, map?.version); all.set(o, out.join()); });
        return all;
      };
      // whether anything is other than before, but for what is in these
      const other = (a, b, but) => { const has = (o) => { for (; o; o = o.parent) if (but.has(o)) return true; return false; }; for (const o of new Set([...a.keys(), ...b.keys()])) if (a.get(o) !== b.get(o) && !has(o)) return true; return false; };
      // how far the farthest thing in sight is from where it was in the last picture
      const off = () => {
        const { h, w } = stage, wall = !['paper', 'acrylic', 'fizz'].includes(stage.look.scene); let most = 0; // a room is taken to have one until it is said here that it hasn't
        stage.aim(wants); const at = () => { Q.copy(P).project(wants); if (Math.abs(Q.x) > 1 || Math.abs(Q.y) > 1 || Q.z > 1) return; P.project(camera); most = Math.max(most, Math.hypot((P.x - Q.x) * w, (P.y - Q.y) * h) * stage.dpr / 2); };
        scene.traverseVisible((o) => { const p = o.isMesh && o.geometry.attributes.position; if (!p || o.geometry.type === 'PlaneGeometry') return; for (let i = 0; i < p.count; i += 1 + (p.count >> 5)) { P.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); at(); } });
        if (wall) for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) { // the floor and the wall behind each place on the screen
          P.set(x, y, 0.5).unproject(wants).sub(wants.position); const f = P.y < 0 ? -wants.position.y / P.y : Infinity, b = P.z < 0 ? (-4.4 - wants.position.z) / P.z : Infinity; P.multiplyScalar(Math.min(f, b)).add(wants.position); at();
        }
        return most;
      };
      window.film = (what, seconds) => { // what is done between two of them counts for the first step. Never do seven steps in a row wait, so looking at each seventh sees all there are of a row
        was ||= looks(); let steps = 0, pictures = 0, parts = 0, waits = 0, far = 0; const late = [];
        hold.go(seconds, () => {
          const now = looks(); steps++; if (drew === 'all') pictures++; else { if (drew) parts++; else turned.clear(); if (other(now, was, turned)) late.push(hold.time().toFixed(2)); else if (++waits % 7 === 0) far = Math.max(far, off()); }
          drew = ''; turned.clear(); was = now; return false;
        });
        return { what, steps, pictures, parts, far, late };
      };
      // The longest that a picture was looked at while the camera went on, in ms by the clock the app is given, where a picture of the screen takes so many steps. Counted from the first one, for the one before fell in between them.
      window.longest = (seconds, frames) => { wait = null; hold.unevenly(seconds, frames); return Math.round(wait * 1000); };
      window.look = (code) => tryOn(readLook(code)); window.point = (x, y) => document.querySelector('#stage').dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
    });
    const film = (what, seconds) => page.evaluate(([what, seconds]) => film(what, seconds), [what, seconds]), films = [], see = async (...how) => { films.push(await film(...how)); return films.at(-1); }, does = (job, arg) => page.evaluate(job, arg);
    await see('the shelf', 0.5);
    await does(() => point(900, 300)); await see('a pointer comes', 4); await does(() => point(500, 500)); await see('and goes on', 4);
    const short = await does(() => [510, 530, 560, 600, 650, 710].filter((x) => { point(x, 500); __cd.hold.go(3); const { late, drawn, sway } = __cd.stage; return late || drawn.x !== sway.x || drawn.y !== sway.y; }));
    assert.deepEqual(short, [], 'where it comes to rest it is drawn'); // more than one, for the 50 ms can be over just there
    assert.ok((await see('at rest', 1)).pictures < 5); // a print may still come
    await does(async () => { __cd.load(3); await __cd.hold.ready(); }); await see('a disc goes in', 9); await a.playing(); await does(() => plays(true)); const turns = await see('it turns', 1); assert.equal(turns.pictures + turns.parts, turns.steps, 'a disc that turns'); assert.ok(turns.parts > turns.steps * 0.7, `${turns.parts} of ${turns.steps} are only of that`);
    for (const look of ['studio', 'concrete', 'walnut', 'soda']) { // some with a wall, and some without
      await does((look) => window.look(look), look); await see(`${look} comes`, 3); const { pictures, steps, far } = await see(`in ${look}`, 6);
      assert.ok(pictures < steps * 0.7 && pictures > 40, `${look}: ${pictures} of ${steps}`); assert.ok(far > 0.03, `${look}: ${far}`);
    }
    // Soda is alive, and has pictures that nobody waited for. The floor is told to be drawn, but nothing is.
    const floor = await does(() => {
      const { stage, hold } = __cd, r = stage.renderer, { mirror, render } = stage, real = r.render, at = () => `${stage.sway.x} ${stage.sway.y}`; let shown = '', pictures = 0, between = 0, behind = 0;
      r.render = () => {}; stage.mirror = () => { shown = at(); }; window.__noDraw = false; stage.stir();
      stage.render = () => { const waits = stage.late && !stage.due; if (!render.call(stage) || stage.behind) return false; pictures++; if (waits) between++; if (shown !== at()) behind++; return true; };
      hold.go(8); window.__noDraw = true; Object.assign(stage, { mirror, render }); r.render = real; return { pictures, between, behind };
    });
    assert.ok(floor.between > 20, `${floor.between} of ${floor.pictures}`); assert.equal(floor.behind, 0, 'what the floor shows sways too');
    await does(() => __cd.stage.pixelate(4, __cd.player)); await see('in pixels', 3); await does(() => point(520, 500)); const art = await see('a pointer goes a little way', 1); assert.equal(art.pictures, art.steps, 'in pixels nothing waits'); await does(() => __cd.stage.pixelate(1));
    await does(() => window.look('studio')); await see('studio again', 3); // where it waits longest, and once in 17 s the camera turns round
    for (const [frames, most] of [[[2], 50], [[4], 67], [[3, 1, 7], 92]]) assert.equal(await page.evaluate(([frames]) => longest(17, frames), [frames]), most, `${frames} steps to a picture`);
    await does(() => { __cd.player.display.flash('HELLO'); }); await see('it says something', 1);
    const { swung } = await does(() => ({ swung: __cd.stage.sway.x })); await does(() => new Promise((ok) => { plays(true); const { deck } = __cd, stops = () => { if (deck.playing) return; deck.removeEventListener('state', stops); ok(); }; deck.addEventListener('state', stops); __cd.press('play'); })); /* it fades out first, by another clock */ await see('it is paused', 5); // the camera comes to rest where it is, and the disc
    const still = await see('and rests', 3); assert.deepEqual([still.pictures, still.parts], [0, 0], 'nothing moves'); assert.ok(Math.abs(await does(() => __cd.stage.sway.x) - swung) < 1.5, 'it did not go back'); await does(() => plays(true)); await see('it goes on', 3); await does(() => { __cd.stage.dpr = 2; __cd.stage.resize(900, 700); }); await see('on a sharp screen', 3); await does(() => dispatchEvent(new Event('resize'))); await see('another size', 1);
    await page.setViewportSize({ width: 1600, height: 400 }); await page.waitForFunction(() => __cd.stage.w === 1600); await does(() => { __cd.stage.dpr = 1; __cd.stage.resize(1600, 400); window.look('concrete'); }); await see('a very wide window', 3); const wide = await see('in it', 5); assert.ok(wide.pictures < 420 && wide.far > 0.03, `${wide.pictures} pictures, ${wide.far}`); // there the corners go much further
    await does(() => __cd.openShelf()); await see('to the shelf', 3); await does(() => __cd.focus(1)); await see('along the shelf', 3); await does(() => { __cd.openPlayer(); }); await see('back', 3); await does(() => __cd.eject()); await see('out', 8);
    for (const { what, late, far } of films) { assert.deepEqual(late, [], `${what}: something else waited`); assert.ok(far <= 0.6001, `${what}: ${far} of a pixel off`); }
  }),
  // Here it really is drawn, by the processor, which at single pixels lets through a glint of what is right behind an edge.
  it('a picture looks as if everything in it had been drawn', async (on) => {
    const a = await room(on, 8, { viewport: SMALL });
    const wrong = await a.page.evaluate(async () => {
      const { stage, cases, hold } = __cd, r = stage.renderer, gl = r.getContext(), wrong = [];
      const grab = () => { const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); stage.stir(); r.shadowMap.needsUpdate = true; window.__noDraw = false; stage.render(); window.__noDraw = true; gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const all = () => { // draws everything there is
        const trays = cases.filter((c) => c.tray).map((c) => c.tray), hooks = trays.map((t) => t.onBeforeRender); trays.forEach((t) => { t.onBeforeRender = () => {}; });
        const { shaded } = stage; stage.shaded = null;
        const b = grab(); stage.shaded = shaded; trays.forEach((t, i) => { t.onBeforeRender = hooks[i]; }); return b;
      };
      const shade = () => { const { map } = stage.key.shadow, b = new Float32Array(map.width * map.height * 4); r.setRenderTarget(map); gl.readPixels(0, 0, map.width, map.height, gl.RGBA, gl.FLOAT, b); r.setRenderTarget(null); return b; };
      const same = (what) => {
        const x = grab(), sx = shade(), y = all(), sy = shade(); let off = 0, lit = 0, dark = 0;
        for (let i = 0; i < x.length; i++) { if (Math.abs(x[i] - y[i]) > 8) off++; if (x[i] > 60) lit++; }
        for (let i = 0; i < sx.length; i++) if (sx[i] !== sy[i]) dark++;
        if (dark) wrong.push(`${what}: ${dark} of the shadows differ`);
        if (off > 100 || lit < 1000) wrong.push(`${what}: ${off} differ, ${lit} are lit`);
      };
      hold.go(4); same('the shelf'); __cd.focus(6); hold.go(0.4); same('along the shelf');
      __cd.load(3); await hold.ready(); for (let i = 0; i < 4; i++) { hold.go(0.65); grab(); } same('a disc on its way'); hold.go(6); same('playing');
      __cd.openShelf(); hold.go(3); stage.sway.x = 3; stage.sway.y = -1.4; stage.frame(); same('from the side'); stage.sway.x = 70; stage.frame(); same('from far to the side');
      return wrong;
    });
    assert.deepEqual(wrong, []);
  }),
  it('a case that has no cover yet looks as if it had none, and needs no program of its own', async (on) => {
    const a = await room(on, 8, { viewport: SMALL });
    const wrong = await a.page.evaluate(async () => {
      const { stage, cases, hold } = __cd, r = stage.renderer, gl = r.getContext(), wrong = [], { material } = cases[3].front, fresh = new cases[3].constructor(cases[3].album, () => {});
      const grab = () => { const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); stage.stir(); r.shadowMap.needsUpdate = true; window.__noDraw = false; stage.render(); window.__noDraw = true; gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const off = (x, y) => x.reduce((n, v, i) => n + (v !== y[i]), 0);
      fresh.build(); __cd.focus(3); hold.go(4); const now = performance.now(); performance.now = () => now; // in pixels a text that is too long for the display goes by with it
      for (const step of [1, 3]) {
        stage.pixelate(step, __cd.player); stage.frame(); material.map = cases[3].prints.cover; material.color.set(0xffffff); const covered = grab(), before = r.info.programs.length;
        material.map = fresh.front.material.map; material.color.copy(fresh.front.material.color); material.needsUpdate = true; const bare = grab(); if (step === 1 && r.info.programs.length !== before) wrong.push('another program');
        material.map = null; material.needsUpdate = true; const none = grab(); material.needsUpdate = true;
        if (off(bare, none)) wrong.push(`${off(bare, none)} differ in pixels of ${step}`); if (off(bare, covered) < 1000) wrong.push('the cover can’t be seen');
      }
      return wrong;
    });
    assert.deepEqual(wrong, []);
  }),
], 180_000);
