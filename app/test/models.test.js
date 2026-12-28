// The players somebody can choose from (cd/models): whatever they look like, each can be used like any other, fits where it stands, and can be made of anything.
import assert from 'node:assert/strict';
import { FINISHES, MODELS, MODEL_IDS, THEMES, THEME_IDS } from '../src/lib/looks.ts';
import { suite } from './device.js';
import { fillUp, somebody } from './steps.js';

const seen = (a, job, arg) => a.page.evaluate(job, arg);
// In the page: what lies over the player beside which it should be, by where every point of it is drawn.
const measure = () => {
  window.beside = async (what) => {
    const { stage, player } = __cd, v = stage.camera.position.clone(), wrong = []; let left = Infinity, right = 0;
    for (let n = 0, was; n < 100; n++) { const at = `${stage.view.w} ${stage.view.az}`; if (at === was) break; was = at; await new Promise((r) => setTimeout(r, 60)); } // the camera may be on its way
    stage.frame(); stage.scene.updateMatrixWorld(true);
    for (const o of player.kit.all()) if (o.isMesh && o !== player.glow && o !== player.core && o.material.visible !== false) { const { position } = o.geometry.attributes; for (let i = 0; i < position.count; i++) { const x = (v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).project(stage.camera).x + 1) / 2 * innerWidth; left = Math.min(left, x); right = Math.max(right, x); } }
    const title = document.querySelector('.title').getBoundingClientRect(), buttons = [...document.querySelectorAll('.pick button')].map((b) => b.getBoundingClientRect()), rows = new Set(buttons.map((r) => Math.round(r.top + r.height / 2)));
    if (title.right > left + 1) wrong.push(`${what}: the title ends at ${Math.round(title.right)}, the player begins at ${Math.round(left)}`);
    const arrow = buttons[0].left + (buttons[0].width - 18) / 2; if (arrow < right - 1) wrong.push(`${what}: the player ends at ${Math.round(right)}, the arrow is at ${Math.round(arrow)}`);
    if (rows.size > 1) wrong.push(`${what}: the buttons are in ${rows.size} rows`);
    return wrong;
  };
};

suite('models', (it) => [
  it('every one has its keys and its display, stays where nothing passes by, and can be made of anything', async ({ on }) => {
    const a = await on(), wrong = await seen(a, async ([models, finishes]) => {
      const { player, camera = __cd.stage.camera, stage } = __cd, { readLook, codeOf } = await import('/src/lib/looks.ts'), v = camera.position.clone(), out = v.clone(), wrong = [], ray = new (await import('/node_modules/three/build/three.module.js').then((m) => m.Raycaster))();
      for (const model of models) {
        const no = (what) => wrong.push(`${model}: ${what}`);
        for (const finish of finishes) {
          player.wear(readLook(codeOf('studio', { model, finish })) , () => {}); player.update(0); stage.scene.updateMatrixWorld(true);
          player.group.traverse((o) => { if (o.isMesh && (!o.material || [].concat(o.material).some((m) => !m?.isMaterial))) no(`something of it isn’t made of anything in ${finish}`); });
        }
        if (player.model !== model) no(`it is the ${player.model}`);
        const { kit, keys, hits, caps, display, disc } = player, box = { x: [0, 0], y: [0, 0], z: [0, 0] };
        for (const o of kit.all()) if (o.isMesh && o !== player.glow && o.material.visible !== false) { const { position } = o.geometry.attributes; for (let i = 0; i < position.count; i++) { player.group.worldToLocal(v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)); for (const k in box) { box[k][0] = Math.min(box[k][0], v[k]); box[k][1] = Math.max(box[k][1], v[k]); } } }
        if (box.x[0] < -0.861 || box.x[1] > 0.861 || box.z[0] < -0.841 || box.z[1] > 0.861 || box.y[0] < -0.001) no(`it is too big: ${JSON.stringify(box)}`);
        // nor does its lid go farther back, or higher, than a room keeps free for it (KEPT in lounge/places.js, the way of a case in lounge/twin.js)
        kit.open(1); player.group.updateMatrixWorld(true); let back = 0, high = 0; player.hinge.traverse((o) => { if (!o.isMesh || o.material.visible === false) return; const { position } = o.geometry.attributes; for (let i = 0; i < position.count; i++) { player.group.worldToLocal(v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)); back = Math.min(back, v.z); high = Math.max(high, v.y); } }); kit.open(player.lid); player.group.updateMatrixWorld(true);
        if (back < -1.06 || high > 1.84) no(`its lid opens to ${back.toFixed(2)}, ${high.toFixed(2)}`);
        if (!(disc >= 0.17 && disc <= 0.4)) no(`its disc lies at ${disc}`);
        if (Object.keys(keys).sort().join() !== 'eject,next,play,prev,repeat,shuffle' || caps.length !== 6) no(`it has ${caps.length} keys`);
        // a finger that comes straight at a key meets that key, and nothing that is in front of it
        const solid = []; player.group.traverseVisible((o) => { if (o.isMesh && (hits.includes(o) || !o.material.transparent) && o !== player.glow && o !== player.core) solid.push(o); }); ray.layers.enableAll();
        for (const h of hits) { const k = keys[h.userData.key]; if (!k.userData.base) { no(`no place for ${h.userData.key}`); continue; } h.getWorldPosition(v); out.copy(k.userData.out); ray.set(v.addScaledVector(out, 0.4), out.negate()); const met = ray.intersectObjects(solid, false)[0]; if (met?.object !== h) no(`${h.userData.key} can’t be pressed`); }
        const faces = kit.faces.clone(); display.mesh.getWorldPosition(v); ray.set(v.addScaledVector(faces, 0.4), faces.negate()); if (ray.intersectObjects([...solid, display.mesh], false)[0]?.object !== display.mesh) no('something is in front of its display');
        if (kit.wide < 0.3) no(`nobody can read a display that is ${kit.wide} wide`);
      }
      return wrong;
    }, [MODEL_IDS, Object.keys(FINISHES)]);
    assert.deepEqual(wrong, []);
  }),
  it('changing it over and over leaves nothing behind, and what others hold on to stays', async ({ on }) => {
    const a = await on(), out = await seen(a, async (models) => {
      const { player } = __cd, { readLook, codeOf } = await import('/src/lib/looks.ts'), { BUILD } = await import('/src/cd/models/index.js'), { default: classic } = await import('/src/cd/models/classic.js');
      const other = (k) => { classic(k); k.feet({ high: 0.03 }); k.grille({ at: [0, 0.2, -0.782], out: [0, 0, -1], w: 0.4, h: 0.1 }); k.valve({ at: [0.7, 0.36, 0.7] }); k.cloth(); k.knob({ at: [-0.7, 0.36, 0.7] }); }; BUILD.other = other; // one with more on it
      const held = [player.group, player.platter, player.hinge, player.display, player.hits, player.caps, player.ink, player.playGlyph, player.pauseGlyph, ...Object.values(player.keys)], now = () => [player.group, player.platter, player.hinge, player.display, player.hits, player.caps, player.ink, player.playGlyph, player.pauseGlyph, ...Object.values(player.keys)];
      const open = new Set(), all = () => { const s = new Set(); player.group.traverse((o) => { if (!o.isMesh) return; for (const x of [o.geometry, o.userData.simple?.(), ...[].concat(o.material)]) if (x?.addEventListener) { s.add(x); if (x.map) s.add(x.map); } }); return s; }, count = () => { let n = 0; player.group.traverse(() => n++); return n; };
      const note = () => { for (const x of all()) if (!open.has(x)) { open.add(x); x.addEventListener('dispose', () => open.delete(x)); } };
      const disc = player.group.clone(false); player.platter.add(disc); player.pauseGlyph.visible = true; player.playGlyph.visible = false; const wear = (model, finish) => { player.wear({ ...readLook(codeOf('studio', { finish })), model }, () => {}); player.update(0); note(); };
      wear(models[0], 'jelly'); const first = count(), looks = [...models, 'other'];
      for (let i = 0; i < 50; i++) wear(looks[i % looks.length], ['walnut', 'jelly', 'red'][i % 3]);
      wear(models[0], 'jelly'); const last = all(), left = [...open].filter((x) => !last.has(x)).length, same = now().every((o, i) => o === held[i]), lies = disc.parent === player.platter, shown = player.pauseGlyph.visible && !player.playGlyph.visible; delete BUILD.other;
      return { left, more: count() - first, same, lies, shown };
    }, MODEL_IDS);
    assert.deepEqual(out, { left: 0, more: 0, same: true, lies: true, shown: true });
  }),
  it('in another room it looks as if it had been put together there', async ({ on }) => {
    const a = await on(), other = await seen(a, async (models) => {
      const { player } = __cd, { readLook, codeOf } = await import('/src/lib/looks.ts'), was = player.look, light = player.light, other = [];
      const all = () => { const out = []; player.group.traverse((o) => { if (o.isMesh && player.kit.parts.includes(o)) for (const m of [o.material].flat()) out.push([m.color?.getHexString(), m.opacity?.toFixed(3), m.emissive?.getHexString(), m.emissiveIntensity?.toFixed(3)].join()); }); return out.join(' '); };
      const at = (theme, model, finish) => { player.wear({ ...readLook(codeOf(theme, { finish })), model, finish }, () => {}); for (let i = 0; i < 90; i++) player.update(0.1); };
      player.light = 1; for (const model of models) for (const [from, to] of [['night', 'studio'], ['studio', 'night']]) { at(from, model, 'walnut'); at(to, model, 'walnut'); const changed = all(); at(to, 'classic' === model ? 'fan' : 'classic', 'walnut'); at(to, model, 'walnut'); if (all() !== changed) other.push(`${model}, ${from} to ${to}`); }
      player.wear(was, () => {}); player.light = light; return other;
    }, MODEL_IDS);
    assert.deepEqual(other, []);
  }),
  it('on the shelf nothing is written over it, however wide it is and whatever shape the window has', async ({ s, on }) => {
    const { person } = await somebody(s), a = await on({ as: person }), wrong = []; await fillUp(a, 30); await a.page.locator('.slide').waitFor();
    await a.page.evaluate(measure);
    for (const [width, height] of [[740, 400], [900, 640], [1024, 700], [1440, 900]]) {
      await a.page.setViewportSize({ width, height });
      wrong.push(...await seen(a, async (codes) => {
        const { stage, player } = __cd, { readLook } = await import('/src/lib/looks.ts'), { tryOn } = await import('/src/lib/look.ts'), wrong = [], title = document.querySelector('#b-title'), load = document.querySelector('#load');
        for (const code of codes) {
          const look = readLook(code); tryOn(look);
          for (let n = 0; n < 200 && (stage.look !== look || player.model !== look.model); n++) await new Promise((r) => setTimeout(r, 20));
          if (innerWidth > 740) dispatchEvent(new Event('resize')); // the camera is there at once, which otherwise takes its time
          title.textContent = 'A long title goes on until there is no more room for it'; load.textContent = 'Back to player'; // so both are as wide as they may be
          wrong.push(...await beside(code));
          for (const word of ['Superunknown', 'Communication']) { title.textContent = word; if (title.scrollWidth > title.clientWidth + 1) wrong.push(`${code}: ${word} is cut off`); }
        }
        tryOn(null); return wrong;
      }, ['studio', 'night', 'daylight', 'walnut', 'bubblegum', 'studio-puck']).then((all) => all.map((w) => `${width}x${height} ${w}`)));
    }
    assert.deepEqual(wrong, []);
  }),
  it('nor when it was chosen on a page, where its picture was taken first', async ({ s, on }) => {
    const ada = await s.member('Ada'), a = await on({ as: ada, at: '/settings', viewport: { width: 1024, height: 700 } }), { page } = a; await page.evaluate(measure);
    await page.click('text=Make your own'); await page.getByRole('radio', { name: 'Booth', exact: true }).check(); await page.locator('.making canvas[data-on]').waitFor();
    await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByRole('radio', { name: 'Your Studio' }).waitFor(); await page.click('#store-home'); await a.closed();
    assert.deepEqual(await page.evaluate(() => { document.querySelector('#b-title').textContent = 'A long title goes on until there is no more room for it'; return beside(__cd.player.model); }), []);
  }),
  it('its name and what it is at its best in are known, and every look has one', async () => {
    for (const [id, { name, finish }] of Object.entries(MODELS)) { assert.match(id, /^[a-z]{3,12}$/); assert.ok(name && Object.hasOwn(FINISHES, finish), id); assert.ok(!Object.hasOwn(FINISHES, id) && !Object.hasOwn(THEMES, id) && !/^[rd][0-9a-f]{6}$|^dark$|^light$/.test(id), `${id} could be taken for something else`); }
    for (const id of THEME_IDS) assert.ok(Object.hasOwn(MODELS, THEMES[id].model), id);
  }),
]);
