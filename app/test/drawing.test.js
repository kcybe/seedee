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
