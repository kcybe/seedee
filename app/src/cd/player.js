import * as THREE from 'three';
import { lamp } from './materials.js';
import { DotDisplay } from './dots.js';
import { FINISHES } from './finishes.js';
import { BUILD } from './models/index.js';
import { Kit, SUNK, TOP, signOf } from './models/kit.js';
import { FLOOR, MIRRORED, unmirrored } from './stage.js';
import { watch } from './watch.js';

export { TOP };
export const HALF = 0.78, DISC_Y = TOP - SUNK; // the first model's, which the moves were made for
const KEYS = ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'], SILENT = { level: 0, bands: [] };

// What everybody holds on to stays as long as there is a player, whatever it looks like: a disc may lie on its platter while it changes. What there is to be seen of it is
// put together by a model (models/) and made of a finish (finishes.js), and both can become another one.
export class Player {
  constructor() {
    const g = this.group = new THREE.Group(), p = this.platter = new THREE.Group(); // the platter is everything that turns
    this.hinge = new THREE.Group(); this.lid = 0;
    g.add(p, this.hinge);
    this.display = new DotDisplay(0.6); g.add(this.display.mesh); this.display.mesh.userData.smooth = true; // in pixels it is drawn in another way, and so are the keys (pixels.js)
    this.keys = {}; this.hits = []; this.caps = []; this.signs = {}; // the keys, what the pointer can hit of them, what they are made of, and what is on them
    const ink = this.ink = new THREE.MeshBasicMaterial();
    for (const name of KEYS) {
      const k = this.keys[name] = new THREE.Group(); k.userData.smooth = true; g.add(k);
      const sign = (key) => signOf(key).map(([geometry, turn, up]) => { const m = new THREE.Mesh(geometry, ink); m.rotation.z = turn; m.userData.smooth = m.userData.fine = true; unmirrored(m); k.add(m); return [m, up]; });
      this.signs[name] = sign(name);
      if (name === 'play') { this.signs.play.push(...sign('pause')); [[this.playGlyph], [this.pauseGlyph]] = this.signs.play; this.pauseGlyph.visible = false; }
      const hit = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.key = name; hit.userData.fine = true; unmirrored(hit); k.add(hit); this.hits.push(hit);
    }
    // The floor sees the player from below, where it is open, and through it where it is clear, and the shelf would go by in there. So for the floor
    // there is a core in it that can't be seen itself, and is drawn before all but the disc: what is behind it isn't drawn at all.
    const core = this.core = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ colorWrite: false })); core.layers.set(MIRRORED); core.renderOrder = -1;
    // light seam under the body
    this.seam = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ color: 0x000000 })); this.seam.material.userData.pixel = { wider: true };
    this.glow = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.glow.rotation.x = -Math.PI / 2; this.glow.position.y = 0.003; unmirrored(this.glow); this.glow.layers.enable(FLOOR); // it lies on it
    g.add(core, this.seam, this.glow);
    this.light = 0; this.speed = 0; this.shine = { value: 0 }; this.moved = watch(); this.turned = watch();
    p.userData.span = new THREE.Box3(new THREE.Vector3(-0.62, -0.06, -0.62), new THREE.Vector3(0.62, 0.06, 0.62)); // where a disc on it is, however it is turned
    this.display.mesh.userData.span = new THREE.Box3(new THREE.Vector3(-0.32, -0.07, -0.02), new THREE.Vector3(0.32, 0.07, 0.02));
  }
  /** Where the disc lies, how high the deck is, what it stands on, and whether it has a lid at all. */
  get disc() { return this.kit.disc; }
  get top() { return this.kit.top; }
  get foot() { return this.kit.foot; }
  get lidless() { return this.kit.lidless; }
  /** How much later than others its lid opens for a disc, and how much sooner it shuts after one. */
  get waits() { return this.kit.waits; }

  // Be another model. What there was of the last one is let go.
  #become(model) {
    this.kit?.dispose(); this.caps.length = 0; for (const k of Object.values(this.keys)) k.userData.smooth = true; this.hinge.rotation.set(0, 0, 0); this.hinge.position.set(0, 0, 0);
    const k = this.kit = new Kit(this); BUILD[model](k); k.seal();
  }

  // Be made of something else, or another model. What it was made of is let go, once the new is there: the two may have a scan in common.
  wear(look, stir) {
    const { model = 'classic' } = look, known = this.model === model, same = known && this.look.finish === look.finish;
    const { body, deck = body, keys = body, trim = deck === body ? keys : deck, sign, back, inside, made = [] } = same ? {} : FINISHES[look.finish](this.shine, stir);
    if (!same) this.undress?.();
    if (!known) { this.#become(model); this.model = model; }
    const { kit, display: { mesh } } = this, { uOn, uPlate } = mesh.material.uniforms, plate = this.plate = look.plate ?? (kit.plated ? '#101113' : null), p = plate && new THREE.Color(plate).convertLinearToSRGB();
    uOn.value.set(look.display).convertLinearToSRGB(); uPlate.value.set(...(p ? [p.r, p.g, p.b, 1] : [0, 0, 0, 0]));
    this.look = look;
    if (same) return void kit.room?.(look);
    for (const m of [body, deck]) m.userData.pixel = { ...m.userData.pixel, edged: true };
    kit.wear({ body, deck, keys, trim, light: this.seam.material }); kit.dress?.(look); kit.room?.(look); // `dress` is for what goes by what it is made of, `room` for what goes by the light where it stands, which changes alone as well
    this.ink.color.set(sign);
    const extra = [], hulls = kit.worn.flatMap(([m, of]) => ([of].flat().includes('body') ? [m] : []));
    if (back) for (const o of hulls) { const m = new THREE.Mesh(o.geometry, back); m.renderOrder = 4; m.matrixAutoUpdate = false; o.add(m); extra.push(m); }
    for (const o of hulls) o.renderOrder = back ? 4.5 : o.userData.order;
    mesh.renderOrder = back ? 4.6 : 0;
    if (inside) { const o = inside(kit); this.group.add(o); extra.push(o); made.push(...all(o)); }
    for (const o of extra) o.traverse((m) => unmirrored(m));
    kit.spans();
    this.undress = () => { for (const m of new Set([body, deck, keys, trim, back, ...made])) m?.dispose(); for (const o of extra) o.removeFromParent(); this.undress = null; };
  }

  press(name) { this.keys[name].userData.t = 1; }

  // Says how much of it moved: nothing (0), only what lies on the platter (1), or more (2). `heard`: how loud the music is, from 0 to 1, as a whole and in bands, for the models that have something that goes by it.
  update(dt, { level, bands } = SILENT) {
    const { kit, lid, speed, light } = this;
    kit.open(lid);
    this.platter.rotation.y -= speed * dt;
    let down = 0;
    for (const name in this.keys) { const k = this.keys[name], { base, out, deep } = k.userData, t = (k.userData.t = Math.max(0, (k.userData.t ?? 0) - dt * 5)); k.position.copy(base).addScaledVector(out, -Math.sin(t * Math.PI) * deep); down += t; }
    const { seam = '#ffffff', pool = 0.2 } = this.look;
    if (seam === 'lamp') this.glow.material.color.copy(lamp.value).convertSRGBToLinear(); else this.glow.material.color.set(seam);
    this.seam.material.color.copy(this.glow.material.color).multiplyScalar(light);
    this.glow.material.opacity = light * pool; this.shine.value = light;
    this.shades = kit.heavy && lid !== this.was; this.was = lid; // a lid that isn't clear takes its shadow along
    const more = kit.tick?.(dt, { lid, speed, light, level, bands });
    const turned = this.turned(this.platter.rotation.y); this.kit.reaches(lid);
    return this.moved(lid, light, down, this.playGlyph.visible) || more ? 2 : Number(turned);
  }

  dispose() {
    this.undress?.(); this.kit?.dispose(); this.display.tex.dispose(); this.display.mesh.geometry.dispose(); this.display.mesh.material.dispose(); this.ink.dispose();
    for (const m of [...Object.values(this.signs).flat().map(([m]) => m), ...this.hits]) m.geometry.dispose(); for (const m of [...this.hits, this.core, this.seam, this.glow]) m.material.dispose();
  }
}
const all = (o) => { const out = new Set(); o.traverse((m) => { if (m.isMesh) out.add(m.geometry).add(m.material); }); return [...out]; };
