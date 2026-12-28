// The joinery of windows: what stands round the hole in the wall, lines it, and holds the glass. Each is made for its size, so that a large one gets more panes and not thicker bars, and lies around the middle of its window,
// with the wall at 0 and the room before it. The hole is as large as the window: the frame reaches 0.3 beyond it, where nothing else may hang (places.js), and a little into it.
import * as THREE from 'three';
import { DEEP, arch, outline, panes } from './openings.js';
import { Piece, lathe, slab } from './shape.js';

// A moulding slopes down to the wall: a side that stands square on it is thinner than a dot from the other end of the room, and then a broken line.
const { PI, cos, sin, hypot, abs, min } = Math, OVER = 0.3, IN = 0.2; // how far the frame lies on the wall, and in the hole
// A moulding along a way: `profile` is its cut, as [inwards, out of the wall], with its body on the left. Where the way bends a little it goes round, and at a corner it is mitred.
function moulding(way, profile, { closed = true, open = false } = {}) {
  const n = way.length, m = profile.length, pos = [], nor = [], idx = [], dir = (i) => { const a = way[(i + n) % n], b = way[(i + 1 + n) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const at = way.map(([x, y], i) => { const b = dir(closed ? i : min(i, n - 2)), a = closed || i ? dir(i - 1) : b, d = 1 + a[0] * b[0] + a[1] * b[1]; return { x, y, a, b, u: (a[0] + b[0]) / d, v: (a[1] + b[1]) / d, soft: d > 1.8 }; });
  for (let j = 0; j < (open ? m - 1 : m); j++) {
    const [d0, z0] = profile[j], [d1, z1] = profile[(j + 1) % m], l = hypot(d1 - d0, z1 - z0) || 1, out = (z1 - z0) / l, up = -(d1 - d0) / l; // which way this side of the cut looks
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = at[i], q = at[(i + 1) % n], o = pos.length / 3, face = (s, w) => { const N = s.soft ? [s.u, s.v] : w, k = hypot(...N); return [(N[0] / k) * out, (N[1] / k) * out, up]; };
      for (const [s, w] of [[p, p.b], [q, q.a]]) for (const [d, z] of [[d0, z0], [d1, z1]]) { pos.push(s.x + s.u * d, s.y + s.v * d, z); nor.push(...face(s, w)); }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const E = 0.03; // how much of an edge is broken
// The cut of a plain batten with its edges broken, from `a` to `b` inwards and from `back` to `front`.
const batten = (a, b, back, front, e = E) => [[a, back], [b, back], [b, front - e], [b - e, front], [a + e, front], [a, front - e]];
const rect = (x0, y0, x1, y1) => [[x1, y0], [x1, y1], [x0, y1], [x0, y0]];

class Frame extends Piece {
  constructor(q) { super({ ground: false }); this.q = q; [this.w, this.h] = q.size; }
  run(way, profile, o, slot = 'wood') { return this.add(slot, moulding(way, profile, o), { seed: 0.37, axis: 1, ...o }); }
  // A bar from one place to another, so wide and deep, with its front at `z`.
  bar([x0, y0], [x1, y1], wide, deep, z, { slot = 'wood', r = 0.035, ...o } = {}) { const l = hypot(x1 - x0, y1 - y0); return this.add(slot, slab(l, wide, deep, r), { at: [(x0 + x1) / 2, (y0 + y1) / 2, z - deep / 2], turn: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ...o }); }
  // What lines the hole, all the way to the glass, and what keeps light from its corners.
  line(front = 0.05, over = null) {
    const way = outline(this.q), in_ = over ?? IN; this.run(way, [[in_, -DEEP - 0.1], [in_, front], ...(over ? [[-over, front], [-over - 0.14, 0]] : [])], { open: true });
    const n = way.length, by = Math.max(1, Math.round(n / 12)); for (let i = 0; i < n; i += by) { const [x0, y0] = way[i], [x1, y1] = way[(i + by) % n], l = hypot(x1 - x0, y1 - y0); if (l < 0.05) continue; const X = (x0 + x1) / 2 + ((y1 - y0) / l) * (0.5 - IN), Y = (y0 + y1) / 2 - ((x1 - x0) / l) * (0.5 - IN); this.solid(l, 1, DEEP, [X, Y, -DEEP / 2], 0.02, [0, 0, Math.atan2(y1 - y0, x1 - x0)]); }
    return this;
  }
  // The board one leans on, and what is under it.
  sill(out = 0.62, thick = 0.2, apron = true) {
    const { w, h } = this, y = -h / 2; this.add('wood', slab(w + 2 * OVER, thick, out + 0.55, 0.07), { at: [0, y + 0.02 + thick / 2, (out - 0.55) / 2], seed: 0.61 }).solid(w + 2 * OVER, thick, out + 0.5, [0, y + thick / 2, (out - 0.5) / 2]);
    if (apron) this.add('wood', slab(w + 0.24, OVER - 0.02, 0.13, 0.05), { at: [0, y - OVER / 2 + 0.02, 0.065], seed: 0.23 }); return this;
  }
  // Something of metal, turned: `cut` is [how far from its axis, how far out].
  knob(x, y, z, cut) { return this.add('metal', lathe(cut, 14), { at: [x, y, z], turn: [PI / 2, 0, 0] }); }
}
const ROSE = [[0, 0.001], [0.15, 0], [0.15, 0.03], [0.12, 0.055], [0.05, 0.06], [0.05, 0.2]];

const MAKE = {
  // Two sashes, one before the other, that slide up and down. They meet in the middle, where the catch is.
  sash(f) {
    const { w, h, q } = f, { across, down } = panes(q), y0 = -h / 2 + 0.18, x = w / 2 - IN, y = h / 2 - IN, mid = (y0 + y) / 2;
    f.line().run([[w / 2, -h / 2 + 0.2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2 + 0.2]], [[-OVER, 0], [-0.25, 0.15], [-0.22, 0.2], [-0.19, 0.2], [-0.16, 0.16], [-0.12, 0.115], [0.09, 0.1], [0.12, 0.14], [0.18, 0.14], [0.22, 0.1], [0.22, 0]].reverse(), { closed: false, open: true });
    f.sill(); for (const s of [-1, 1]) { f.bar([s * (x - 0.05), y0], [s * (x - 0.05), y], 0.12, 0.12, -0.26); f.bar([s * (x - 0.05), y0], [s * (x - 0.05), y], 0.1, 0.1, -0.56); } f.bar([-x, y - 0.05], [x, y - 0.05], 0.12, 0.12, -0.26);
    for (const [from, to, z] of [[y0, mid + 0.14, -0.3], [mid - 0.14, y, -0.6]]) {
      const low = from === y0, foot = low ? 0.5 : 0.28, head = low ? 0.28 : 0.38, side = 0.36, a = x - side, b0 = from + foot, b1 = to - head;
      f.run(rect(-x, from, x, to), batten(0, 0.24, z - 0.26, z)); f.run([[a, b0], [a, b1], [-a, b1], [-a, b0]], [[-0.13, z - 0.2], [-0.13, z - 0.012], [-0.05, z - 0.03], [-0.015, z - 0.09], [0, z - 0.1], [0, z - 0.2]].reverse());
      for (const [at, wide] of [[from + foot / 2, foot], [to - head / 2, head]]) f.bar([-x, at], [x, at], wide, 0.24, z - 0.006);
      for (let i = 1; i < across; i++) { const X = -a + (2 * a * i) / across; f.bar([X, b0], [X, b1], 0.1, 0.16, z - 0.05, { r: 0.045, axis: 0 }); }
      for (let i = 1; i < down; i++) { const Y = b0 + ((b1 - b0) * i) / down; f.bar([-a, Y], [a, Y], 0.1, 0.155, z - 0.052, { r: 0.045 }); }
    }
    f.knob(0, mid + 0.14, -0.42, [[0.13, 0], [0.13, 0.03], [0, 0.04]]); f.add('metal', slab(0.44, 0.09, 0.2, 0.03), { at: [0, mid + 0.2, -0.42] }); f.add('metal', lathe([[0, 0], [0.09, 0.01], [0.1, 0.05], [0.05, 0.09], [0, 0.1]], 12), { at: [0.13, mid + 0.24, -0.38] });
    for (const s of w > 7 ? [-1, 1] : [0]) f.add('metal', slab(0.46, 0.07, 0.17, 0.03), { at: [s * w * 0.24, y0 + 0.24, -0.23] }).add('metal', slab(0.46, 0.2, 0.04, 0.02), { at: [s * w * 0.24, y0 + 0.28, -0.29] });
  },
  // One large pane in a box of boards that stands out of the wall a little. A wide one has two narrow wings that open.
  picture(f) {
    const { w, h, q } = f, { post } = panes(q), x = w / 2 - 0.1, y = h / 2 - 0.1, z = -0.62;
    f.line(0.2).run(outline(q), [[-OVER, 0], [-0.21, 0.27], [-0.16, 0.34], [IN - 0.03, 0.34], [IN, 0.31], [IN, 0]].reverse(), { open: true });
    f.add('wood', slab(w - 2 * IN + 0.02, 0.14, 1.3, 0.05), { at: [0, -h / 2 + IN + 0.05, -0.1], seed: 0.61 });
    f.run(rect(-x, -y, x, y), batten(0, 0.34, z - 0.4, z, 0.05)); f.run(rect(-x + 0.34, -y + 0.34, x - 0.34, y - 0.34), [[-0.02, z - 0.3], [-0.02, z - 0.1], [0.07, z - 0.16], [0.07, z - 0.3]].reverse());
    if (!post) return; for (const s of [-1, 1]) {
      f.bar([s * post, -y], [s * post, y], 0.3, 0.4, z, { r: 0.05 }); const a = min(s * (post + 0.15), s * (x - 0.3)), b = Math.max(s * (post + 0.15), s * (x - 0.3)); f.run(rect(a, -y + 0.3, b, y - 0.3), batten(0, 0.24, z - 0.24, z + 0.05, 0.05));
      const X = s * (post + 0.27), Y = -h * 0.08; f.knob(X, Y, z + 0.05, ROSE).add('metal', slab(0.09, 0.66, 0.08, 0.035), { at: [X, Y - 0.26, z + 0.24] }); for (const k of [-1, 1]) f.add('metal', lathe([[0, -0.22], [0.05, -0.22], [0.05, 0.22], [0, 0.22]], 8), { at: [s * (x - 0.31), k * h * 0.32, z + 0.05] });
    }
  },
  // Down to the skirting, under an arch: two leaves of thin iron with a sheet of it at their feet, and a fan of spokes over them.
  tall(f) {
    const { w, h, q } = f, { across, down, spokes } = panes(q), up = arch(q), x = w / 2 - IN, y0 = -h / 2 + 0.16, ys = h / 2 - up, z = -0.66, kick = min(2.1, (ys - y0) * 0.2), rise = up - IN;
    const way = outline(q, 0, 16), over = way.slice(1, -1); f.line();
    f.run([[w / 2, -h / 2], ...over, [-w / 2, -h / 2]], [[-OVER, 0], [-0.25, 0.13], [-0.21, 0.16], [-0.18, 0.16], [-0.17, 0.1], [-0.05, 0.085], [0.0, 0.13], [0.05, 0.21], [0.17, 0.21], [0.22, 0.17], [0.22, 0]].reverse(), { closed: false, open: true });
    for (const s of [-1, 1]) f.add('wood', slab(0.62, 0.75, 0.27, 0.05), { at: [s * (w / 2 + 0.02), -h / 2 + 0.375, 0.135], seed: 0.4 }); f.add('wood', slab(w, 0.18, 1.25, 0.05), { at: [0, -h / 2 + 0.09, -0.4], seed: 0.61 });
    f.run(outline(q, 0.16, 16), batten(0, 0.22, z - 0.3, z)); f.bar([-x, ys], [x, ys], 0.26, 0.34, z + 0.03);
    for (const s of [-1, 1]) {
      const a = s < 0 ? -x + 0.16 : 0.02, b = s < 0 ? -0.02 : x - 0.16, top = ys - 0.11, foot = y0 + 0.06, half = across / 2; f.run(rect(a, foot, b, top), batten(0, 0.17, z - 0.24, z + 0.02));
      f.add('wood', slab(b - a - 0.2, kick, 0.1, 0.02), { at: [(a + b) / 2, foot + kick / 2, z - 0.14] }); f.run(rect(a + 0.42, foot + 0.4, b - 0.42, foot + kick - 0.28), [[0, z - 0.1], [0.03, z - 0.045], [0.1, z - 0.045], [0.13, z - 0.1]].reverse()); f.bar([a, foot + kick], [b, foot + kick], 0.17, 0.2, z - 0.01);
      for (let i = 1; i < half; i++) { const X = a + 0.085 + ((b - a - 0.17) * i) / half; f.bar([X, foot + kick], [X, top], 0.085, 0.14, z - 0.05, { r: 0.03, axis: 0 }); }
      for (let i = 1; i < down; i++) { const Y = foot + kick + ((top - foot - kick) * i) / down; f.bar([a, Y], [b, Y], 0.085, 0.135, z - 0.052, { r: 0.03 }); }
    }
    f.bar([0, y0 + 0.06], [0, ys - 0.1], 0.13, 0.08, z + 0.08, { r: 0.03 });
    if (rise > 0.8) { const k = 0.42, n = spokes + 1; for (let i = 1; i < n; i++) { const t = (i * PI) / n, c = cos(t), s = sin(t); f.bar([c * x * k, ys + s * rise * k], [c * (x - 0.05), ys + s * (rise - 0.05)], 0.085, 0.14, z - 0.05, { r: 0.03 }); } const ring = Array.from({ length: 17 }, (_, i) => [cos((i / 16) * PI) * x * k, ys + sin((i / 16) * PI) * rise * k]); f.run(ring, batten(-0.045, 0.045, z - 0.2, z - 0.045, 0.02), { closed: false }); }
    // the bolt, with its knobs, and the handle
    if (ys - y0 < 7) return; const at = min(-h / 2 + 9.4, (y0 + ys) / 2 + 1); f.add('metal', lathe([[0, y0 + 0.5], [0.045, y0 + 0.5], [0.045, ys - 0.5], [0, ys - 0.5]], 8), { at: [0, 0, z + 0.16] }); for (const Y of [y0 + 0.9, at + 2.6, ys - 0.9]) f.add('metal', slab(0.2, 0.13, 0.13, 0.03), { at: [0, Y, z + 0.14] });
    f.add('metal', slab(0.24, 1.0, 0.05, 0.025), { at: [0, at, z + 0.11] }).knob(0, at, z + 0.1, ROSE).add('metal', slab(0.82, 0.11, 0.09, 0.04), { at: [0.33, at, z + 0.34] });
  },
  // Straight bars and a plain board under them, as in the walls that a light comes with (shells.js), so that nobody sees much of a change when they take that window.
  plain(f, t = 0.3) {
    const { w, h, q } = f, { across, down } = panes(q); f.line(0.06, 0.1); f.add('wood', slab(w + 0.78, 0.24, 1.2, 0.05), { at: [0, -h / 2 - 0.06, 0.25], seed: 0.61 }).solid(w + 0.78, 0.24, 0.85, [0, -h / 2 - 0.06, 0.42]);
    for (let i = 0; i <= across; i++) { const x = -w / 2 + (w * i) / across; f.bar([x, -h / 2], [x, h / 2], t, 0.28, -0.46, { r: 0.03, axis: 0 }); }
    for (let i = 0; i <= down; i++) { const y = -h / 2 + (h * i) / down; f.bar([-w / 2, y], [w / 2, y], t, 0.276, -0.462, { r: 0.03 }); }
  },
  steel(f) { MAKE.plain(f, 0.16); },
  // A ring, turned in steps, and in it a wheel.
  round(f) {
    const { w, h, q } = f, { spokes, ring } = panes(q), z = -0.56, a = w / 2 - 0.44, b = h / 2 - 0.44, way = outline(q, 0, 12), hub = min(a, b) * ring;
    f.line().run(way, [[-OVER, 0], [-0.25, 0.14], [-0.21, 0.19], [-0.17, 0.2], [-0.13, 0.18], [-0.1, 0.13], [-0.04, 0.13], [0, 0.22], [0.05, 0.29], [0.12, 0.31], [0.18, 0.29], [0.22, 0.22], [0.22, 0]].reverse(), { open: true });
    f.run(way, [[0.18, z - 0.34], [0.18, z - 0.04], [0.21, z], [0.36, z], [0.4, z - 0.03], [0.46, z - 0.13], [0.46, z - 0.34]].reverse());
    const wide = min(w, h) > 6 ? 0.13 : 0.12; for (let i = 0; i < spokes / 2; i++) { const t = (i / spokes) * 2 * PI, c = cos(t), s = sin(t); if (!hub) f.bar([-c * a, -s * b], [c * a, s * b], wide, 0.2, z - 0.06 - i * 0.002, { r: 0.05 }); else for (const k of [-1, 1]) f.bar([k * c * hub, k * s * hub], [k * c * a, k * s * b], wide, 0.2, z - 0.06, { r: 0.05 }); }
    if (hub) f.run(Array.from({ length: 32 }, (_, i) => [cos((i / 16) * PI) * hub, sin((i / 16) * PI) * hub]), batten(-0.08, 0.08, z - 0.26, z - 0.04, 0.045)); else f.knob(0, 0, z - 0.07, [[0, 0.1], [0.12, 0.08], [0.2, 0.02], [0.2, 0]].reverse());
    for (const s of [-1, 1]) f.knob(s * (w / 2 - 0.3), 0, z, [[0, 0.001], [0.13, 0], [0.13, 0.05], [0.07, 0.09], [0.07, 0.16], [0.11, 0.22], [0.08, 0.29], [0, 0.31]]);
  },
};

const made = new Map(), KEPT = 24;
/** The shape of a window like this, made once for each size, so that nothing is made while one is moved. */
export function frameOf(q) {
  const key = `${q.is} ${q.size}`; let g = made.get(key); if (g) return g; const f = new Frame(q); MAKE[q.is](f); if (made.size >= KEPT) letFramesGo();
  made.set(key, g = f.done()); if (q.is === 'plain' || q.is === 'steel') for (const { attributes: { shade } } of Object.values(g)) for (let i = 0; i < shade.count; i++) shade.setX(i, 1); /* those of the light have no shade in their corners */ return g;
}
/** Nobody needs them any more, or there are too many. What is still shown is only handed to the graphics card once more. */
export function letFramesGo() { for (const s of made.values()) for (const g of Object.values(s)) g.dispose(); made.clear(); }
