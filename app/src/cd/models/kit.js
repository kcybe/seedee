// What players are put together from. A model is a function that is given a Kit, and says with it where things are; what all
// of them have in common, and what others hold on to, is the Player's (player.js). Units: a disc is 1.2 wide, so 1 is 100 mm.
// x goes to the right, y up and z towards us, and the disc always turns around the middle, at x and z 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { circleLike, fillet, inset, loft, rounded, simply, slab, softSquare, squircle } from '../geo.js';
import { glass, inRoom } from '../materials.js';
import { gloss, metal, plastic } from '../finishes.js';
import { unmirrored } from '../stage.js';

export const LIFT = 0.03, TOP = 0.36, SUNK = 0.052, WELL = 0.645; // how high a body stands, how high its deck is, how far below that the disc is, and how wide the hole is that it lies in

// ---------- outlines, seen from above ----------
// Each gives its points, or fewer of them for big pixels (simply). `round`: the corners as an arc, for what is only a soft edge.
const outline = (points, round, more) => Object.assign(points, { round }, more);
// How many points are along a side, and around a corner: a hole in the middle has one wherever the outline has one, so there has to be one every few degrees.
const points = (x, z, corner, few) => { const side = Math.max(Math.atan2(x - corner, z), Math.atan2(z - corner, x)) * 2, turn = (few ? 9 : 2.6) * Math.PI / 180; return [Math.max(1, Math.ceil(side / turn)), Math.max(few ? 3 : 8, Math.ceil((Math.PI / 2 - side) / turn))]; };
export const squared = (half, corner, n = 2.5) => outline((few) => squircle(half, corner, n, ...(corner < half * 0.38 ? points(half, half, corner, few) : few ? [9, 8] : [])), n > 2 ? corner / 1.2 : corner);
export const oblong = (x, z, corner, n = 2.5) => outline((few) => slab(x, z, corner, n, ...points(x, z, corner, few)), n > 2 ? corner / 1.2 : corner);
export const round = (r) => outline((few) => slab(r, r, r, 2, few ? 9 : 10, few ? 8 : 26), r, { r });
/** Any shape without dents, from its corners as [x, z], each as round as `radius` says: one for all, or one for each. */
export const cut = (corners, radius) => outline((few) => rounded(corners, radius, few ? 68 : 144), [].concat(radius)[0]);

// Where a ray from the middle through each of these points meets a shape, so that a ring of one can be bridged to a ring of the other.
const like = (pts, shape) => pts.map(([x, z]) => {
  const l = Math.hypot(x, z), c = x / l, s = z / l; let far = 0;
  shape.forEach(([x0, z0], i) => { const [x1, z1] = shape[(i + 1) % shape.length], a = c * z0 - s * x0, b = c * z1 - s * x1; if (a <= 0 && b > 0) { const t = a / (a - b); far = c * (x0 + (x1 - x0) * t) + s * (z0 + (z1 - z0) * t); } });
  return [c * far, s * far];
});

// ---------- the signs on the keys ----------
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
/** The parts of a sign, each a geometry with how it is turned and how far up it is. */
export const signOf = (name) => { const [shapes, turn] = GLYPHS[name], all = [[new THREE.ShapeGeometry(shapes), turn, 0]]; if (name === 'eject') all.push([new THREE.ShapeGeometry(tri(0, 0.026)), Math.PI / 2, 0.006]); return all; };

// ---------- placing ----------
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), BASIS = new THREE.Matrix4();
/** Puts something at a place, facing `out`, and as upright as that allows. What lies flat has its upper edge at the back. */
export function face(o, at, out = [0, 0, 1], up) {
  Z.set(...out).normalize(); Y.set(...(up ?? (Math.abs(Z.y) > 0.98 ? [0, 0, -Math.sign(Z.y)] : [0, 1, 0]))); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X);
  o.position.set(...at); o.quaternion.setFromRotationMatrix(BASIS.makeBasis(X, Y, Z));
  return o;
}
const lathe = (pts, n) => new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), n);
const CAP = [[0, 0.0035], [0.02, 0.004], [0.033, 0.006], [0.0355, 0.005], [0.037, 0.001], [0.037, -0.02]].reverse(), RING = [[0.038, 0.0], [0.0395, 0.001], [0.041, 0.0]];

export class Kit {
  constructor(player) {
    Object.assign(this, { player, group: player.group, lid: player.hinge, platter: player.platter, low: LIFT, top: TOP, seam: {}, parts: [], worn: [], moving: new Set(), own: new Set(), stock: {} });
    this.lidless = true; this.waits = [0, 0]; this.open = () => {};
  }
  /** Where the disc lies. */
  get disc() { return this.lies ?? this.top - SUNK; }
  set disc(y) { this.lies = y; }

  // ---------- what things are made of ----------
  // By name: of the finish `body`, `deck` (the same as the body, where the finish says nothing else), `keys`, `trim` (the deck's, or else the keys') and `light`, which
  // lights up with the player; and always the same `dark`, `black`, `chrome` and `rubber`. Or a material of the model's own, from paint() or clear().
  #once(name, make) { return (this.stock[name] ??= make()); }
  get dark() { return this.#once('dark', () => new THREE.MeshPhysicalMaterial({ color: 0x141416, metalness: 0.3, roughness: 0.5 })); }
  get black() { return this.#once('black', () => new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.3 })); }
  get chrome() { return this.#once('chrome', () => inRoom(new THREE.MeshPhysicalMaterial({ color: 0xc9c9cc, metalness: 1, roughness: 0.16 }))); }
  get rubber() { return this.#once('rubber', () => new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.85 })); }
  get #rim() { return this.#once('rim', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.4 })); }
  /** A colour that stays whatever the finish is: `satin`, `gloss`, `metal` or `matte`. */
  paint(colour, how = 'satin') { return this.#once(`${colour} ${how}`, () => ({ satin: () => plastic(colour, 0.42), gloss: () => gloss(colour), metal: () => metal(colour, 0.3), matte: () => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85 }) })[how]()); }
  /** Clear plastic, or tinted: materials.js. `body` is how much of it there is to be seen at all. */
  clear(more = {}) { return this.#once(`clear ${JSON.stringify(more)}`, () => glass({ color: 0xb8bbc0, body: 0.02, edge: 0.2, roughness: 0.02, env: 0.2, veil: 0.07, along: [0.75, 0, 0.55], shift: 0.42, ...more })); }
  #wears(mesh, made) {
    if ([made].flat().every((m) => m.isMaterial || m in OWN)) { const all = [made].flat().map((m) => (m.isMaterial ? m : this[m])); mesh.material = Array.isArray(made) ? all : all[0]; } else this.worn.push([mesh, made]);
    return mesh;
  }
  /** Something to be let go of with the model: a texture, or a material it has made itself. */
  keep(thing) { this.own.add(thing); return thing; }
  // The finish, on everything that is made of it.
  wear(made) {
    const of = this.made = (name) => made[name] ?? this[name];
    for (const [mesh, name] of this.worn) { const all = [name].flat().map(of); mesh.material = all.every((m) => m === all[0]) ? all[0] : all; }
  }

  // ---------- parts ----------
  /** Puts something in. `shape` is a geometry, or gives one, with fewer corners when it is asked for few: what is round should. `on`: the lid or the platter, else it is the body's.
   * `shadow`: it casts one, and takes them. `mirrored`: the floor shows it, for what stands out at the side. `smooth`: too small for big pixels. `fine`: and for the other side of the lounge. `moves`: the model moves it by itself. */
  add(shape, made = 'body', { at, turn, out, up, scale, on = this.group, order = 0, shadow = false, mirrored = false, smooth = false, fine = false, moves = false } = {}) {
    const m = new THREE.Mesh(typeof shape === 'function' ? shape() : shape);
    if (typeof shape === 'function') simply(m, () => shape(true));
    if (out) face(m, at ?? [0, 0, 0], out, up); else { if (at) m.position.set(...at); if (turn) m.rotation.set(...turn); } if (scale) m.scale.set(...[scale].flat());
    Object.assign(m, { renderOrder: order, castShadow: shadow, receiveShadow: shadow }); Object.assign(m.userData, { smooth, fine, order });
    if (!mirrored) unmirrored(m);
    if (moves) this.moving.add(m);
    this.#wears(m, made); on.add(m); this.parts.push(m);
    return m;
  }
  // A ring of an outline, so far in. What is round has a point wherever the body has one, so that the two can be bridged.
  #ring(shape, d, few) { return shape.r ? circleLike(this.outline(few), shape.r - d) : shape === this.outline ? inset(shape(few), d) : like(this.outline(few), inset(shape(few), d)); }
  #loft(rings, more) { return (few) => loft(rings(few).map(([shape, d, y]) => ({ pts: this.#ring(shape, d, few), y })), more); }

  /** The body: a wall around an outline, a deck on top, and in it a step for a lid to lie in and the hole for the disc. `step`: an outline as well, or null; `well`: how wide, or 0. */
  body(shape, { low = LIFT, top = TOP, under = 0.035, edge = 0.028, step = null, well = WELL, made = ['body', 'deck'] } = {}) {
    Object.assign(this, { outline: shape, low, top, step, sill: step ? 0.024 : 0, hole: well });
    const make = (few) => {
      const steps = few ? 2 : 7, rings = [];
      for (const [d, y] of fillet(under, low + under, -1, steps).reverse()) rings.push([shape, d, y]);
      if (low + under + 0.025 < top - edge - 0.022) rings.push([shape, 0, low + under + 0.025], [shape, 0, top - edge - 0.022]);
      for (const [d, y] of fillet(edge, top - edge, 1, steps)) rings.push([shape, d, y]);
      const before = rings.length; rings.push([shape, edge + 0.006, top]);
      if (step) rings.push([step, -0.012, top], [step, -0.004, top], [step, -0.001, top - 0.002], [step, 0, top - 0.006], [step, 0, top - 0.022], [step, 0.003, top - 0.024]);
      const hole = round(well), sill = top - this.sill; if (well) rings.push([hole, -0.008, sill], [hole, -0.002, sill - 0.002], [hole, 0, sill - 0.007]);
      const g = this.#loft(() => rings, { capStart: low > LIFT, capEnd: !well })(few), deck = before * shape(few).length * 6;
      if (Array.isArray(made)) { g.addGroup(0, deck, 0); g.addGroup(deck, Infinity, 1); }
      return g;
    };
    return (this.player.body = this.add(make, made, { shadow: true, mirrored: true }));
  }
  /** Another plate or block of any outline, from `low` to `top`. */
  plate(shape, made, { low, top, under = 0.004, edge = 0.008, ...more } = {}) {
    return this.add((few) => { const s = few ? 2 : 4, own = shape(few), at = (d, y) => ({ pts: inset(own, d), y }); return loft([...fillet(under, low + under, -1, s).reverse(), ...fillet(edge, top - edge, 1, s)].map(([d, y]) => at(d, y)), { capStart: true, capEnd: true, off: true }); }, made, { shadow: true, mirrored: true, ...more });
  }
  /** What the disc lies in, from the edge of its hole down, with the eye that reads it. */
  well({ deep = 0.098, made = 'dark', lens = true } = {}) {
    const r = this.hole, from = this.sill + 0.007, y = this.top, at = (d, v) => [round(r), d, y - v], lit = (m) => { m.receiveShadow = true; return m; }; this.floor = y - deep;
    lit(this.add(this.#loft((few) => (few ? [at(0, from), at(0, deep)] : [at(0, from), at(0, deep - 0.008), at(0.006, deep - 0.001), at(0.02, deep), at(r - 0.3, deep), at(r - 0.2, deep)]), { capEnd: true }), made));
    if (lens) this.eye({ y: y - deep });
  }
  /** The eye in its slot. */
  eye({ y, z = 0.36 }) {
    this.add(new THREE.PlaneGeometry(0.13, 0.36), 'black', { at: [0, y + 0.0005, z + 0.03], turn: [-Math.PI / 2, 0, 0] });
    this.add(new THREE.SphereGeometry(0.03, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.#once('eye', () => new THREE.MeshPhysicalMaterial({ color: 0x24104a, roughness: 0.02, metalness: 0.4, iridescence: 1, iridescenceIOR: 1.9 })), { at: [0, y + 0.001, z], scale: [1, 0.4, 1], fine: true });
  }
  /** What turns: a plate under the disc, `r` wide and so deep, and the spindle through its hole. */
  hub({ r = 0.176, deep = 0.045, made = 'dark', spindle = 'chrome' } = {}) {
    const on = this.platter;
    this.turned([[0, -0.007], [r - 0.006, -0.007], [r, -0.012], [r, -deep], [0, -deep]].reverse(), made, { on });
    this.turned([[0.0, 0.026], [0.05, 0.026], [0.062, 0.022], [0.0715, 0.01], [0.0715, -0.01]].reverse(), spindle, { on });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; this.add(new THREE.SphereGeometry(0.009, 16, 12), spindle, { on, at: [Math.cos(a) * 0.066, 0.012, Math.sin(a) * 0.066], smooth: true, fine: true }); }
  }

  // ---------- the lid ----------
  /** Where what is put on `lid` turns, around which axis, and how far when it is open. A model that doesn't say so has none. Or it says itself how it opens: `open(much)`, from 0 to 1.
   * One that turns at its left side (z) stands up where the case passes, so it `waits`: it opens for a disc once the case is past, and shuts after one when that has gone by again. */
  hinge({ at, axis = 'x', by = axis === 'x' ? -1.82 : 1.8, waits = axis === 'x' ? [0, 0] : [1.35, -0.2], open }) { this.lid.position.set(...at); this.lidless = false; this.waits = waits; this.open = open ?? ((much) => { this.lid.rotation[axis] = much * by; }); }
  /** A sheet to lie flush in the step, clear unless it is told to be something else. `at`: where its middle is, from the hinge. */
  pane(shape, { at = [0, 0, 0], low = -0.012, high = 0.008, made = this.clear(), rim = true } = {}) {
    const on = this.lid, clear = made.transparent, m = this.add(this.#loft(() => [[shape, 0.004, low], [shape, 0, low + 0.003], [shape, 0, high - 0.004], [shape, 0.002, high - 0.001], [shape, 0.006, high], [shape, 0.02, high]], { capStart: true, capEnd: true }), made, { on, at, order: clear ? 5 : 0, shadow: !clear });
    // the thin polished rim is what the eye reads as "glass"
    if (rim && clear) this.add(this.#loft(() => [[shape, 0.004, high + 0.0005], [shape, -0.0005, high - 0.003], [shape, -0.0005, low + 0.003]])(), this.#rim, { on, at, order: 6, smooth: true });
    return m;
  }
  /** A hood, open below: from `low` to `high`, over all of its outline. Clear, or not. Its walls are seen from the side, so clear ones are greyer than a pane: they would be white in a light room. */
  hood(shape, { at = [0, 0, 0], low = 0, high, edge = 0.03, on = this.lid, made = this.clear({ color: 0x74787e, body: 0.035, edge: 0.34, env: 0.12 }) } = {}) {
    const clear = made.transparent, line = (d, y, wide) => this.add((few) => { const own = shape(few); return loft([[d, y - wide], [d - 0.0006, y], [d + wide, y + 0.0004]].map(([d, y]) => ({ pts: inset(own, d), y })), { off: true }); }, this.#rim, { on, at, order: 6, smooth: true });
    if (clear) line(0.002, low + 0.004, 0.005);
    return this.add((few) => { const own = shape(few); return loft([[0.002, low], ...fillet(edge, high - edge, 1, few ? 2 : 7), [edge + 0.02, high]].map(([d, y]) => ({ pts: inset(own, d), y })), { capEnd: true, off: true }); }, made, { on, at, order: clear ? 5 : 0, shadow: !clear });
  }

  // ---------- the display and the keys ----------
  /** The display, `width` wide and 11/72 of that high. `glass`: it always needs a plate behind its letters, for where it isn't on the bare metal of the body. */
  display({ at, out, up, width = 0.6, glass = false }) {
    const { mesh } = this.player.display; face(mesh, at, out, up); mesh.scale.setScalar(width / 0.6); this.plated = glass; this.wide = width; this.faces = Z.clone(); this.along = X.clone();
  }
  /** One of the keys: `prev`, `play`, `next`, `eject`, `shuffle`, `repeat`. A model has all six.
   * `shape`: `round`, as big as `size` says; `block`, `w` by `h` with corners of `corner` (a pill, when that is half of `h`) and `high`; or a geometry of its own that looks along z, `high` where its sign is.
   * `sign`: how big it is, where, and its colour, if it isn't the one that goes with the finish. `over`: what is behind the key. */
  key(name, { at, out, up, size = 1, shape = 'round', w = 0.074, h = w, corner = 0.012, high = shape === 'round' ? 0.006 : 0.012, made = 'keys', ring = shape === 'round' && 'dark', deep = 0.007, sign = {}, over } = {}) {
    const { player } = this, k = player.keys[name], lie = [Math.PI / 2, 0, 0], on = k;
    face(k, at, out, up); k.scale.set(size, size, 1); Object.assign(k.userData, { base: k.position.clone(), out: Z.clone(), deep, over, half: shape === 'round' ? [0.037 * size, 0.037 * size] : [(w / 2) * size, (h / 2) * size], high, cap: null });
    if (ring) this.add((few) => lathe(RING, few ? 24 : 96), ring, { on, turn: lie, fine: true });
    const cap = shape === 'round' ? this.add((few) => lathe(CAP, few ? 24 : 96), made, { on, turn: lie })
      : shape === 'block' ? this.add((few) => { const pts = slab(w / 2, h / 2, Math.min(corner, w / 2, h / 2), 2.2, 2, few ? 2 : 6); return loft([[0, -0.02], [0, high - 0.004], [0.0012, high - 0.0012], [0.004, high]].map(([d, y]) => ({ pts: inset(pts, d), y })), { capEnd: true }); }, made, { on, turn: lie })
        : this.add(shape, made, { on });
    k.userData.cap = cap; player.caps.push(cap);
    const { size: big = 1, at: [x, y] = [0, 0], colour } = sign, ink = colour === undefined ? player.ink : this.#once(`ink ${colour}`, () => new THREE.MeshBasicMaterial({ color: colour }));
    for (const [m, up] of player.signs[name]) { m.position.set(x, y + up * big, high + 0.0006); m.scale.setScalar(big); m.material = ink; }
    const hit = player.hits.find((o) => o.userData.key === name); if (shape === 'round') hit.scale.setScalar(1); else hit.scale.set((w / 2 + 0.013) / 0.05, (h / 2 + 0.013) / 0.05, 1); hit.position.z = high + 0.004;
    return cap;
  }

  // ---------- what else there may be on one ----------
  box(w, h, d, made, { r = 0.01, ...more } = {}) { return this.add((few) => (few ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2))), made, { shadow: true, ...more }); }
  /** Turned on a lathe, from [radius, height] upwards. */
  turned(profile, made, { round = 96, ...more } = {}) { return this.add((few) => lathe(profile, few ? 24 : round), made, more); }
  /** A bar or a pipe through these points: a handle, a wire, a post from here to there. */
  pipe(points, r, made, { bent = 0.05, ...more } = {}) {
    const p = points.map((q) => new THREE.Vector3(...q)), path = new THREE.CurvePath();
    let from = p[0]; for (let i = 1; i < p.length - 1; i++) { const a = p[i].clone().lerp(p[i - 1], Math.min(0.5, bent / p[i].distanceTo(p[i - 1]))), b = p[i].clone().lerp(p[i + 1], Math.min(0.5, bent / p[i].distanceTo(p[i + 1]))); path.add(new THREE.LineCurve3(from, a)); path.add(new THREE.QuadraticBezierCurve3(a, p[i], b)); from = b; }
    path.add(new THREE.LineCurve3(from, p.at(-1)));
    return this.add((few) => new THREE.TubeGeometry(path, p.length > 2 ? (few ? 12 : 64) : 1, r, few ? 6 : 20), made, { shadow: true, ...more });
  }
  /** Feet at these places, or at four, so far from the corners. They reach from the floor to the body. */
  feet({ at, inside = 0.16, r = 0.05, made = 'rubber', high = this.low + 0.012 } = {}) {
    const { x, z } = this.foot, all = at ?? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * (x - inside), b * (z - inside)]);
    for (const [x, z] of all) this.turned([[0, 0.001], [r * 0.86, 0.001], [r, 0.008], [r, high]], made, { round: 32, at: [x, 0, z], mirrored: true, shadow: true });
  }
  /** A knob that looks along `out`, with a line on it. Its mesh can be turned around its y. */
  knob({ at, out = [0, 1, 0], r = 0.06, high = 0.05, made = 'trim', mark = 'dark', turn = 0, moves = false }) {
    const g = new THREE.Group(), e = Math.min(0.008, high / 3); face(g, at, out); this.group.add(g); this.parts.push(g);
    const own = this.turned([[r, -0.01], [r, high - e], [r - e * 0.3, high - e * 0.3], [r - e, high], [0, high]], made, { on: g, turn: [Math.PI / 2, turn, 0], round: 64, shadow: true, moves });
    if (mark) this.add(new THREE.BoxGeometry(r * 0.09, 0.002, r * 0.5), mark, { on: own, at: [0, high, -r * 0.6], smooth: true, fine: true });
    return own;
  }
  /** A slider in its slot, `long` along the upright of where it is, `much` of the way up. */
  slider({ at, out, up, long = 0.3, w = 0.05, much = 0.5, made = 'trim' }) {
    const g = face(new THREE.Group(), at, out, up); this.group.add(g); this.parts.push(g);
    this.add(new THREE.PlaneGeometry(0.012, long), 'black', { on: g, at: [0, 0, 0.0008] });
    return this.add((few) => (few ? new THREE.BoxGeometry(w, w * 0.45, 0.03) : new RoundedBoxGeometry(w, w * 0.45, 0.03, 3, 0.006)), made, { on: g, at: [0, (much - 0.5) * (long - w * 0.5), 0.012] });
  }
  /** Holes to hear through: a print on a sheet that lies on whatever is there, since real ones would shimmer and there are hundreds. `w` by `h`; `hole` wide and `gap` from one to the next; `slots`: that long, instead of round.
   * `within(x, y)` says where there may be one, from the middle of the sheet; without it they fill it, with corners of `corner`. */
  grille({ at, out, up, w, h, hole = 0.013, gap = 0.024, slots = 0, corner = 0, colour = '#08080a', within = null, on }) {
    const to = Math.min(900, 1024 / Math.max(w, h)), c = document.createElement('canvas'), g = c.getContext('2d'), r = hole / 2, half = slots / 2; c.width = Math.ceil(w * to); c.height = Math.ceil(h * to);
    const fits = within ?? ((x, y) => { const u = Math.max(0, Math.abs(x) + Math.max(r, half) - w / 2 + corner), v = Math.max(0, Math.abs(y) + r - h / 2 + corner); return corner ? Math.hypot(u, v) <= corner : !u && !v; });
    g.fillStyle = colour; g.setTransform(to, 0, 0, -to, c.width / 2, c.height / 2);
    const across = slots ? slots + gap * 0.7 : gap, down = slots ? gap : gap * 0.866, rows = Math.floor(h / 2 / down), many = Math.ceil(w / 2 / across) + 1;
    for (let i = -rows; i <= rows; i++) for (let n = -many; n <= many; n++) { const x = (n + (i % 2 ? 0.5 : 0)) * across, y = i * down; if (!fits(x, y)) continue; g.beginPath(); if (slots) g.roundRect(x - half, y - r, slots, hole, r); else g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    const map = this.keep(new THREE.CanvasTexture(c)); Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    const m = this.keep(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.userData.pixel = { holes: true };
    return this.add(new THREE.PlaneGeometry(w, h), m, { at, out: out ?? [0, 0, 1], up, order: 4.55, ...(on && { on }) });
  }
  /** Woven stuff, for in front of a speaker. A material: its threads are as wide as `fine`, wherever a geometry's uv says how many units it is across (sheet() does). */
  cloth(colour = 0x2a2a2c, fine = 0.012) {
    return this.#once(`cloth ${colour} ${fine}`, () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const over = (x + y) % 2, s = g.createLinearGradient(...(over ? [0, y * 16, 0, y * 16 + 16] : [x * 16, 0, x * 16 + 16, 0])); for (const [t, v] of [[0, 90], [0.5, over ? 255 : 215], [1, 90]]) s.addColorStop(t, `rgb(${v},${v},${v})`); g.fillStyle = s; g.fillRect(x * 16, y * 16, 16, 16); }
      const map = this.keep(new THREE.CanvasTexture(c)); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.setScalar(1 / (fine * 4)); map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.MeshStandardMaterial({ map, color: colour, roughness: 0.95 }); m.userData.pixel = { woven: true };
      return m;
    });
  }
  /** A flat sheet `w` by `h`, or round, whose uv are units: for cloth, and for windows and inlays of any material. */
  sheet({ at, out, up, w, h = w, corner = 0, made, ...more }) {
    return this.add((few) => new THREE.ShapeGeometry(new THREE.Shape(slab(w / 2, h / 2, Math.min(corner, w / 2, h / 2), 2, 1, few ? 4 : 16).map((q) => new THREE.Vector2(...q))), 1), made, { at, out: out ?? [0, 0, 1], up, ...more });
  }
  /** A glass tube with something in it that glows as the player is lit, on a socket. It stands on `at`. */
  valve({ at, r = 0.06, high = 0.22, socket = 'dark' }) {
    const [x, y, z] = at, put = { at: [x, y, z], round: 32 };
    this.turned([[r * 1.05, 0], [r * 1.05, 0.02], [r * 0.9, 0.028], [0, 0.028]], socket, { ...put, shadow: true });
    this.turned([[0, 0.03], [r * 0.52, 0.03], [r * 0.52, high * 0.68], [0, high * 0.68]], this.paint(0x54565c, 'metal'), put);
    this.turned([[r * 0.56, high * 0.34], [r * 0.56, high * 0.42]], 'light', put);
    this.turned([[r * 0.2, high * 0.68], [r * 0.2, high * 0.76], [0, high * 0.78]], 'light', put);
    return this.turned([[r * 0.88, 0.028], [r * 0.95, 0.05], [r * 0.95, high * 0.7], [r * 0.8, high * 0.85], [r * 0.45, high * 0.95], [r * 0.12, high * 0.98], [0, high]], this.clear({ edge: 0.5, body: 0.05 }), { ...put, order: 5.2 });
  }

  // ---------- once it is together ----------
  /** How far it reaches to the side with all that is on it, [x, z], for every slice of it, the widest first. */
  get reach() {
    const { glow, core } = this.player, far = new Map(), v = new THREE.Vector3();
    if (!this.reached) for (const o of this.all()) if (o.isMesh && o !== glow && o !== core && o.material.visible !== false) {
      const { position } = o.geometry.attributes; o.updateWorldMatrix(true, false);
      for (let i = 0; i < position.count; i++) { const { x, z } = v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld), at = Math.ceil(z * 25) / 25; if (!(far.get(at) >= Math.abs(x))) far.set(at, Math.abs(x)); }
    }
    return (this.reached ??= [...far].map(([z, x]) => [x, z]).sort(([a], [b]) => b - a));
  }

  /** What it stands on: from the middle to its sides, and how round its corners are. `fills`: how much of that an outline with hollow sides covers, for the soft shadow under it. */
  get foot() { const pts = this.outline(true), { round, fills = 1 } = this.outline, far = (k) => pts.reduce((m, p) => Math.max(m, Math.abs(p[k])), 0) * fills; return { x: far(0), z: far(1), round }; }
  // The parts every model has and none has to think of, and then everything that doesn't move by itself is worked out once.
  seal() {
    const { player, low, top, foot, outline: o, seam } = this, { core, glow } = player, wide = 2 * foot.x + 0.59, deep = 2 * foot.z + 0.59, dots = 256 / 2.15;
    const raised = low > LIFT; // on feet, or on a foot of its own, one can look under it
    core.geometry = this.keep(loft([...(raised ? [[0.055, low + 0.004]] : [[0.055, 0.002], [0.055, low + 0.012]]), [0.012, low + 0.012], [0.004, low + 0.038], [0.004, top - 0.05], [0.038, top - 0.003]].map(([d, y]) => ({ pts: inset(o(), d), y })), { capStart: true }));
    player.seam.userData.unmake?.(); player.seam.visible = !!seam;
    const strip = (few) => { const pts = inset(o(few), seam.inside ?? 0.05); return loft([{ pts, y: seam.low ?? (raised ? low - 0.01 : 0.002) }, { pts, y: seam.top ?? low + 0.01 }]); };
    if (seam) { player.seam.geometry = this.keep(strip()); simply(player.seam, () => strip(true)); }
    glow.geometry = this.keep(new THREE.PlaneGeometry(wide, deep)); glow.material.map = this.keep(softSquare(48, (foot.round / 0.25) * 34, 18, '#fff', Math.round(wide * dots), Math.round(deep * dots)));
    player.platter.position.y = this.disc;
    this.size();
    for (const o of this.all()) { o.updateMatrix(); o.matrixAutoUpdate = this.moving.has(o); }
  }
  /** Everything there is of it now, but for what comes and goes with a finish. */
  all() { const { core, seam, glow, display, keys } = this.player, all = new Set([core, seam, glow, display.mesh, ...Object.values(keys).flatMap((k) => k.children)]); for (const p of this.parts) p.traverse((o) => all.add(o)); return [...all]; }
  // How much room it takes, for its shadow: everything that casts one, wherever the lid is. Measured by itself, wherever in a room it stands.
  size() {
    const { group, lid } = this, { parent } = group, at = group.position.clone(), size = group.userData.size ??= new THREE.Box3(), casts = this.parts.filter((o) => o.castShadow), inLid = casts.some((o) => o.parent === lid);
    group.parent = null; group.position.set(0, 0, 0); size.makeEmpty();
    for (let i = 0; i <= (inLid ? 4 : 0); i++) { this.open(i / 4); group.updateMatrixWorld(true); for (const o of casts) size.expandByObject(o); }
    group.parent = parent; group.position.copy(at); this.open(this.player.lid); this.heavy = inLid;
    size.min.x -= 0.01; size.max.x += 0.01; size.min.z -= 0.01; size.max.z += 0.01; size.min.y = 0; size.max.y = Math.max(size.max.y, this.disc + SUNK) + 0.05;
  }
  // Where all there is to be seen of it can be, however it is dressed, and a little more for what moves by itself: while it is shut, and wherever the lid is. Only there edges are smoothed, and only that much
  // is drawn anew for it, together with the light on the floor.
  spans() {
    const { group, player: { glow } } = this, { parent } = group, at = group.position.clone(), round = (steps) => {
      const box = new THREE.Box3(); glow.removeFromParent(); for (let i = 0; i <= steps; i++) { this.open(i / (steps || 1)); group.updateMatrixWorld(true); box.expandByObject(group); }
      group.add(glow); group.updateMatrixWorld(true); return { span: box.expandByScalar(0.06), lit: box.clone().expandByObject(glow) };
    };
    group.parent = null; group.position.set(0, 0, 0); this.span = [round(0), round(this.lidless ? 0 : 6)];
    group.parent = parent; group.position.copy(at); this.open(this.player.lid); this.reaches(this.player.lid);
  }
  reaches(lid) { Object.assign(this.group.userData, this.span[lid ? 1 : 0]); }
  dispose() {
    const all = new Set(this.own); for (const m of Object.values(this.stock)) all.add(m);
    for (const p of this.parts) { p.removeFromParent(); p.traverse((o) => { if (o.isMesh) { all.add(o.geometry); o.userData.unmake?.(); } }); }
    for (const o of all) o.dispose();
  }
}
const OWN = { dark: 1, black: 1, chrome: 1, rubber: 1 };
