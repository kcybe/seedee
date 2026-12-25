import * as THREE from 'three';
import { softSquare, squircle, inset, circleLike, loft, fillet, simply } from './geo.js';
import { glass, inRoom, lamp } from './materials.js';
import { DotDisplay } from './dots.js';
import { FINISHES } from './finishes.js';
import { MIRRORED, unmirrored } from './stage.js';
import { watch } from './watch.js';

export const TOP = 0.36, HALF = 0.78, DISC_Y = TOP - 0.052;
const LIFT = 0.03, RECESS = 0.7, WELL = 0.645;

const tri = (x, s) => { const p = new THREE.Shape(); p.moveTo(x - s * 0.5, -s * 0.62); p.lineTo(x + s * 0.62, 0); p.lineTo(x - s * 0.5, s * 0.62); return p; };
const bar = (x, y, w, h) => { const p = new THREE.Shape(); p.moveTo(x - w / 2, y - h / 2); p.lineTo(x + w / 2, y - h / 2); p.lineTo(x + w / 2, y + h / 2); p.lineTo(x - w / 2, y + h / 2); return p; };
// a straight stroke from one point to another, and the head of an arrow that points at `turn`
const stroke = (x0, y0, x1, y1, w = 0.0062) => { const p = new THREE.Shape(), l = Math.hypot(x1 - x0, y1 - y0), dx = (-(y1 - y0) / l) * (w / 2), dy = ((x1 - x0) / l) * (w / 2); p.moveTo(x0 + dx, y0 + dy); p.lineTo(x0 - dx, y0 - dy); p.lineTo(x1 - dx, y1 - dy); p.lineTo(x1 + dx, y1 + dy); return p; };
const head = (x, y, turn, s = 0.0115) => { const p = new THREE.Shape(), at = (r, a) => [x + r * Math.cos(turn + a), y + r * Math.sin(turn + a)]; p.moveTo(...at(s, 0)); p.lineTo(...at(s, 2.3)); p.lineTo(...at(s, -2.3)); return p; };
const loop = (r, w, from, to) => { const p = new THREE.Shape(); p.absarc(0, 0, r + w / 2, from, to, false); p.absarc(0, 0, r - w / 2, to, from, true); return p; };
const GLYPHS = {
  prev: [[tri(-0.006, 0.022), tri(0.013, 0.022)], Math.PI],
  play: [[tri(0, 0.032)], 0],
  pause: [[bar(-0.009, 0, 0.008, 0.032), bar(0.009, 0, 0.008, 0.032)], 0],
  next: [[tri(-0.006, 0.022), tri(0.013, 0.022)], 0],
  eject: [[bar(0, -0.013, 0.034, 0.006)], 0],
  shuffle: [[stroke(-0.02, -0.011, -0.011, -0.011), stroke(-0.012, -0.011, 0.008, 0.011), stroke(0.007, 0.011, 0.013, 0.011), head(0.015, 0.011, 0), stroke(-0.02, 0.011, -0.011, 0.011), stroke(-0.012, 0.011, 0.008, -0.011), stroke(0.007, -0.011, 0.013, -0.011), head(0.015, -0.011, 0)], 0],
  repeat: [[loop(0.0165, 0.0062, Math.PI * 0.62, Math.PI * 2.28), head(Math.cos(Math.PI * 0.28) * 0.0165, Math.sin(Math.PI * 0.28) * 0.0165, Math.PI * 0.8, 0.0125)], 0],
};
// each with its place on the front. Shuffle and repeat are smaller keys, under the others.
const KEYS = [['prev', 0.2], ['play', 0.3], ['next', 0.4], ['eject', 0.5], ['shuffle', 0.3, 0.122, 0.68], ['repeat', 0.4, 0.122, 0.68]];

export class Player {
  constructor() {
    const g = this.group = new THREE.Group(); g.userData.size = new THREE.Box3(new THREE.Vector3(-0.79, 0, -0.79), new THREE.Vector3(0.79, TOP + 0.05, 0.79)); // without the lid, which casts no shadow
    const o = squircle(HALF, 0.3), few = squircle(HALF, 0.3, 2.5, 9, 8);
    const circ = (r, y, of = o) => ({ pts: circleLike(of, r), y });
    const hull = (o, steps) => {
      const rings = [], at = (r, y) => rings.push(circ(r, y, o));
      // underside fillet, wall, top fillet
      for (const [d, y] of fillet(0.035, LIFT + 0.035, -1, steps).reverse()) rings.push({ pts: inset(o, d), y });
      rings.push({ pts: o, y: LIFT + 0.06 }, { pts: o, y: TOP - 0.05 });
      for (const [d, y] of fillet(0.028, TOP - 0.028, 1, steps)) rings.push({ pts: inset(o, d), y });
      const deck = rings.length * o.length * 6;
      rings.push({ pts: inset(o, 0.034), y: TOP });
      // flat deck, then the step the lid drops into, then the disc well
      at(RECESS + 0.012, TOP); at(RECESS + 0.004, TOP); at(RECESS + 0.001, TOP - 0.002); at(RECESS, TOP - 0.006); at(RECESS, TOP - 0.022); at(RECESS - 0.003, TOP - 0.024);
      at(WELL + 0.008, TOP - 0.024); at(WELL + 0.002, TOP - 0.026); at(WELL, TOP - 0.031);
      const g = loft(rings); g.addGroup(0, deck, 0); g.addGroup(deck, Infinity, 1);
      return g;
    };
    const body = this.body = simply(new THREE.Mesh(hull(o, 7)), () => hull(few, 2));
    body.castShadow = body.receiveShadow = true;
    g.add(body);

    const dark = new THREE.MeshPhysicalMaterial({ color: 0x141416, metalness: 0.3, roughness: 0.5 });
    const pit = (rings, o) => loft(rings.map(([r, y]) => circ(r, TOP - y, o)), { capEnd: true });
    const well = simply(new THREE.Mesh(pit([[WELL, 0.031], [WELL, 0.09], [WELL - 0.006, 0.097], [WELL - 0.02, 0.098], [0.3, 0.098], [0.2, 0.098]], o), dark), () => pit([[WELL, 0.031], [WELL, 0.098]], few));
    well.receiveShadow = true;
    g.add(well);

    // laser sled in its slot
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.36), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.3 }));
    slot.rotation.x = -Math.PI / 2; slot.position.set(0.0, TOP - 0.0975, 0.39);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.03, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x24104a, roughness: 0.02, metalness: 0.4, iridescence: 1, iridescenceIOR: 1.9 }));
    lens.scale.y = 0.4; lens.position.set(0, TOP - 0.097, 0.36);
    g.add(slot, lens);

    // everything that turns
    const p = this.platter = new THREE.Group();
    p.position.y = DISC_Y;
    const chrome = inRoom(new THREE.MeshPhysicalMaterial({ color: 0xc9c9cc, metalness: 1, roughness: 0.16 }));
    const turned = (pts, n) => new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), n), lathe = (pts, m) => simply(new THREE.Mesh(turned(pts, 96), m), () => turned(pts, 24));
    p.add(
      lathe([[0, -0.007], [0.17, -0.007], [0.176, -0.012], [0.176, -0.045], [0, -0.045]].reverse(), dark),
      lathe([[0.0, 0.026], [0.05, 0.026], [0.062, 0.022], [0.0715, 0.01], [0.0715, -0.01]].reverse(), chrome),
    );
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 12), chrome);
      const a = (i / 3) * Math.PI * 2; b.position.set(Math.cos(a) * 0.066, 0.012, Math.sin(a) * 0.066); b.userData.smooth = true; p.add(b);
    }
    g.add(p);

    // flush glass lid on a rear hinge
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, TOP - 0.008, -RECESS + 0.012);
    const R = RECESS - 0.006, pane = (o) => loft([circ(R - 0.004, -0.012, o), circ(R, -0.009, o), circ(R, 0.004, o), circ(R - 0.002, 0.007, o), circ(R - 0.006, 0.008, o), circ(R - 0.02, 0.008, o)], { capStart: true, capEnd: true });
    const glassMesh = simply(new THREE.Mesh(pane(o), glass({ color: 0xb8bbc0, body: 0.02, edge: 0.2, roughness: 0.02, env: 0.2, veil: 0.07, along: [0.75, 0, 0.55], shift: 0.42 })), () => pane(few));
    glassMesh.position.z = RECESS - 0.012; glassMesh.renderOrder = 5;
    // the thin polished rim is what the eye reads as "glass"
    const rim = new THREE.Mesh(loft([circ(R - 0.004, 0.0085), circ(R + 0.0005, 0.005), circ(R + 0.0005, -0.009)]), new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.4 }));
    rim.position.z = RECESS - 0.012; rim.renderOrder = 6; rim.userData.smooth = true;
    const tab = this.tab = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.2, 6, 20));
    tab.rotation.z = Math.PI / 2; tab.position.set(0, 0.004, 0);
    this.hinge.add(glassMesh, rim, tab);
    g.add(this.hinge);
    this.lid = 0;

    // front face: hidden display and the keys
    this.display = new DotDisplay(0.6);
    this.display.mesh.position.set(-0.19, 0.2, HALF + 0.001);
    g.add(this.display.mesh); this.display.mesh.userData.smooth = true; // in pixels it is drawn in another way, and so are the keys (pixels.js)
    this.keys = {}; this.hits = []; // the keys, and what the pointer can hit of them
    const ink = this.ink = new THREE.MeshBasicMaterial(); this.caps = [];
    KEYS.forEach(([name, x, y = 0.2, size = 1]) => {
      const k = new THREE.Group(); k.userData.smooth = true;
      k.position.set(x, y, HALF);
      k.scale.set(size, size, 1);
      const ring = lathe([[0.038, 0.0], [0.0395, 0.001], [0.041, 0.0]], dark); ring.rotation.x = Math.PI / 2;
      const cap = lathe([[0, 0.0035], [0.02, 0.004], [0.033, 0.006], [0.0355, 0.005], [0.037, 0.001], [0.037, -0.02]].reverse()); cap.rotation.x = Math.PI / 2; this.caps.push(cap);
      k.add(ring, cap);
      const add = (key) => {
        const [shapes, rot] = GLYPHS[key];
        const m = new THREE.Mesh(new THREE.ShapeGeometry(shapes), ink); m.rotation.z = rot; m.position.z = 0.0066; k.add(m); return m;
      };
      const glyph = add(name);
      if (name === 'play') { this.playGlyph = glyph; this.pauseGlyph = add('pause'); this.pauseGlyph.visible = false; }
      if (name === 'eject') { const t = new THREE.Mesh(new THREE.ShapeGeometry(tri(0, 0.026)), ink); t.rotation.z = Math.PI / 2; t.position.set(0, 0.006, 0.0066); k.add(t); }
      const hit = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ visible: false })); hit.position.z = 0.01; hit.userData.key = name; this.hits.push(hit);
      k.add(hit); this.keys[name] = k; g.add(k);
    });

    // The floor sees the player from below, where it is open, and through it where it is clear, and the shelf would go by in there. So for the floor
    // there is a core in it that can't be seen itself, and is drawn before all but the disc: what is behind it isn't drawn at all.
    const core = new THREE.Mesh(loft([[0.055, 0.002], [0.055, LIFT + 0.012], [0.012, LIFT + 0.012], [0.004, LIFT + 0.038], [0.004, TOP - 0.05], [0.038, TOP - 0.003]].map(([d, y]) => ({ pts: inset(o, d), y })), { capStart: true }), new THREE.MeshBasicMaterial({ colorWrite: false }));
    core.layers.set(MIRRORED); core.renderOrder = -1; g.add(core);

    // light seam under the body
    const strip = (o) => loft([{ pts: inset(o, 0.05), y: 0.002 }, { pts: inset(o, 0.05), y: LIFT + 0.01 }]);
    this.seam = simply(new THREE.Mesh(strip(o), new THREE.MeshBasicMaterial({ color: 0x000000 })), () => strip(few));
    this.seam.material.userData.pixel = { wider: true };
    g.add(this.seam);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), new THREE.MeshBasicMaterial({ map: softSquare(48, 34, 18, '#fff'), transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.glow.rotation.x = -Math.PI / 2; this.glow.position.y = 0.003; this.glow.renderOrder = 0;
    g.add(this.glow);
    this.light = 0; this.speed = 0; this.shine = { value: 0 };
    unmirrored(well, slot, lens, glassMesh, rim, tab, this.glow, ...p.children, ...Object.values(this.keys).flatMap((k) => k.children));
    this.moved = watch();
    // what never moves by itself, so its place is worked out once
    for (const o of [body, well, slot, lens, glassMesh, rim, tab, this.display.mesh, core, this.seam, this.glow, ...p.children, ...Object.values(this.keys).flatMap((k) => k.children)]) { o.updateMatrix(); o.matrixAutoUpdate = false; }
  }

  // Be made of something else. What it was made of is let go.
  wear(look, stir) {
    const { uOn, uPlate } = this.display.mesh.material.uniforms, plate = look.plate && new THREE.Color(look.plate).convertLinearToSRGB(), known = this.look?.finish === look.finish;
    uOn.value.set(look.display).convertLinearToSRGB(); uPlate.value.set(...(plate ? [plate.r, plate.g, plate.b, 1] : [0, 0, 0, 0]));
    this.look = look;
    if (known) return;
    const { body, deck, keys = body, sign, back, inside, made = [] } = FINISHES[look.finish](this.shine, stir);
    this.undress?.();
    this.body.material = deck ? [body, deck] : body;
    for (const m of [body, deck]) if (m) m.userData.pixel = { ...m.userData.pixel, edged: true };
    this.tab.material = deck ?? keys; for (const c of this.caps) c.material = keys;
    this.ink.color.set(sign);
    const extra = [];
    if (back) { const m = new THREE.Mesh(this.body.geometry, back); m.renderOrder = 4; extra.push(m); }
    this.body.renderOrder = back ? 4.5 : 0; this.display.mesh.renderOrder = back ? 4.6 : 0;
    if (inside) extra.push(inside);
    for (const o of extra) this.group.add(o);
    for (const o of extra) o.traverse((m) => unmirrored(m));
    this.undress = () => { for (const m of new Set([body, deck, keys, back, ...made])) m?.dispose(); for (const o of extra) o.removeFromParent(); };
  }

  press(name) { this.keys[name].userData.t = 1; }

  // Says whether any of it moved.
  update(dt) {
    this.hinge.rotation.x = -this.lid * 1.82;
    this.platter.rotation.y -= this.speed * dt;
    let down = 0;
    for (const name in this.keys) { const k = this.keys[name], t = (k.userData.t = Math.max(0, (k.userData.t ?? 0) - dt * 5)); k.position.z = HALF - Math.sin(t * Math.PI) * 0.007; down += t; }
    const { seam = '#ffffff', pool = 0.2 } = this.look;
    if (seam === 'lamp') this.glow.material.color.copy(lamp.value).convertSRGBToLinear(); else this.glow.material.color.set(seam);
    this.seam.material.color.copy(this.glow.material.color).multiplyScalar(this.light);
    this.glow.material.opacity = this.light * pool; this.shine.value = this.light;
    return this.moved(this.lid, this.platter.rotation.y, this.light, down, this.playGlyph.visible);
  }
}
