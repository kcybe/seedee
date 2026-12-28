// The tearoom: low, of oak and paper, and with room between things.
import * as THREE from 'three';
import { Piece, V, box, noise } from '../shape.js';
import { matsOf } from './modern_prints.js';
import { FLAT, bends, bump, chance, clamp, curve, geometry, grained, pad, piping, ring, rounded, sheet, square, sweep, turned } from './modern_shape.js';
const { PI, sin, cos, min, exp, hypot } = Math;

// The legs go through the top, and their ends can be seen in it.
export function lowtable() {
  const c = new Piece(), W = 12.4, D = 7, H = 3.4;
  c.solid(W, 0.44, D, [0, H - 0.22, 0], 0.2);
  c.add('wood', pad(rounded(W, D, [1.5, 1.5, 1.5, 1.5], 100, 2.8), 0.44, { r: 0.14, rb: 0.3, faces: 2, mids: 1, arc: 4 }), { at: [0, H - 0.22, 0], turn: FLAT, seed: 0.31 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const at = [x * (W / 2 - 1.35), z * (D / 2 - 1.2)]; c.solid(0.6, H, 0.6, [at[0], H / 2, at[1]], 0.3);
    c.add('wood', turned([[0, 0], [0.27, 0], [0.36, 1.6, 0], [0.36, H - 0.62, 0], [0.5, H - 0.42, 0.1], [0, H - 0.42]], 20, 0.05), { at: [at[0], 0, at[1]], axis: 1, seed: 0.2 + x * 0.1 + z * 0.3 });
    c.add('wood', turned([[0, 0], [0.3, 0], [0.3, 0.035], [0, 0.035]], 24, 0.012), { at: [at[0], H - 0.012, at[1]], axis: 1, seed: 0.77 }).add('wedge', box(0.52, 0.02, 0.06, 0.005, 1), { at: [at[0], H + 0.022, at[1]], turn: [0, x * z * 0.5, 0] });
  }
  for (const z of [-1, 1]) c.add('wood', box(W - 2.9, 0.5, 0.26, 0.06, 1), { at: [0, H - 0.72, z * (D / 2 - 1.2)], seed: 0.5 });
  for (const x of [-1, 1]) c.add('wood', box(0.26, 0.5, D - 2.6, 0.06, 1), { at: [x * (W / 2 - 1.35), H - 0.72, 0], axis: 2, seed: 0.9 });
  return c.done();
}

// A chair without legs: one bent board, and a cushion.
export function floorchair() {
  const c = new Piece(); c.solid(4.3, 0.2, 4.4, [0, 0.15, 0.3], 0.08).solid(4.2, 4.2, 0.2, [0, 2.6, -2.6], 0.08, [-0.28, 0, 0]).solid(4, 0.8, 3.9, [0, 0.75, 0.35], 0.35);
  const line = bends([[0, 0.12, 2.75], [0, 0.12, -1.95, 1.0], [0, 2.4, -2.45, 3], [0, 4.9, -3.4]], 1, 7), s = sheet({ path: line, half: (t) => 2.2 - 0.12 * clamp((t - 0.5) * 2), corner: [0.7, 1.0], thick: 0.2, nu: 8, gap: 0.7, cup: (u, t) => 0.32 * u * u * clamp((t - 0.62) * 4) * clamp((1 - t) * 6) });
  grained(c, 'wood', s.face); c.add('woodedge', s.edge, { axis: 2, seed: 0.6 });
  const g = pad(rounded(4.0, 3.95, [0.5, 0.5, 0.5, 0.5], 92, 2.6), 0.62, { r: 0.28, crown: 0.26, back: 0, faces: 11, mids: 1, arc: 3, bend(p, k) { const f = k.side > 0 ? 1 : 0; p.z += f * (0.06 * noise(p.x, p.y, 4) - 0.10 * bump(p.y, 1.1) * bump(p.x, 1.1)) - f * 0.26 * exp(-hypot(p.x, p.y) * 4); }, mark: (p, k) => [clamp(0.2 + 0.4 * exp(-(1 - min(1, k.s)) * 5) + 0.5 * exp(-hypot(p.x, p.y) * 2)), 0] });
  const put = { at: [0, 0.6, 0.45], turn: FLAT }; c.add('cloth', g, put).add('cloth', piping(g.userData.seam.front, 0.045, { out: 0.4, sides: 5 }), put);
  return c.done();
}

export const MATS = [18.2, 12.1];
// A bigger one is of more mats, not of bigger ones: a mat is about twice as long as it's wide.
export function tatami(by = 1) {
  const c = new Piece(), [n, rows] = matsOf(by), gap = 0.045, w = (18.18 * by - (n - 1) * gap) / n, d = (MATS[1] * by - (rows - 1) * gap) / rows;
  for (let j = 0; j < rows; j++) for (let i = (1 - n) / 2; i < n / 2; i++) c.add('rug', pad(rounded(w, d, [0.14, 0.14, 0.14, 0.14], 72), 0.3, { r: 0.09, rb: 0.02, faces: 3, mids: 1, arc: 2, open: true, bend(p, k) { if (k.side > 0) p.z += 0.012 * noise(p.x * 0.8 + i * 9, p.y * 0.8, 1); } }), { at: [i * (w + gap), 0.16, (j - (rows - 1) / 2) * (d + gap)], turn: FLAT, mark: () => [0, 0] });
  return c.done();
}

// A lantern that stands: paper behind a few thin bars.
export function andon() {
  const c = new Piece(), w = 3.0, H = 8.6, low = 0.95;
  c.solid(w, 0.3, w, [0, low, 0], 0.05).solid(w, 0.24, w, [0, H - 0.3, 0], 0.05);
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', sweep([[x * w / 2, H, z * w / 2], [x * w / 2, 3, z * w / 2], [x * (w / 2 + 0.05), 0, z * (w / 2 + 0.05)]], square(0.24, 0.24, 0.04), { up: [0, 0, 1], size: (t) => 1 - 0.18 * t }), { axis: 1, seed: 0.3 + x * 0.2 + z * 0.1 });
  for (const s of [-1, 1]) for (const [y, h] of [[H - 0.32, 0.26], [low, 0.34]]) { c.add('wood', box(w - 0.2, h, 0.16, 0.03, 1), { at: [0, y, s * w / 2], seed: 0.4 + s * 0.2 }).add('wood', box(0.16, h, w - 0.2, 0.03, 1), { at: [s * w / 2, y, 0], axis: 2, seed: 0.7 + s * 0.2 }); }
  // the paper is a hand's breadth narrower, so the bars stand out against it
  const top = H - 0.42, foot = low + 0.12;
  c.add('shade', (() => { const o = rounded(w - 0.3, w - 0.3, [0.16, 0.16, 0.16, 0.16], 48), pos = [], idx = [], N = o.length, rows = 10; for (let k = 0; k <= rows; k++) for (let j = 0; j <= N; j++) { const [x, z] = o[j % N]; pos.push(x, foot + (top - foot) * k / rows, -z); } for (let k = 0; k < rows; k++) for (let j = 0; j < N; j++) { const a = k * (N + 1) + j, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } return geometry(pos, idx); })());
  for (const s of [-1, 1]) { for (const y of [3.1, 5.0, 6.9]) c.add('wood', box(w - 0.22, 0.09, 0.09, 0.015, 1), { at: [0, y, s * (w / 2 - 0.07)] }).add('wood', box(0.09, 0.09, w - 0.22, 0.015, 1), { at: [s * (w / 2 - 0.07), y, 0], axis: 2 }); c.add('wood', box(0.09, top - foot, 0.09, 0.015, 1), { at: [-0.5, (top + foot) / 2, s * (w / 2 - 0.08)], axis: 1 }).add('wood', box(0.09, top - foot, 0.09, 0.015, 1), { at: [s * (w / 2 - 0.08), (top + foot) / 2, 0.5], axis: 1 }); }
  c.add('wood', box(w - 0.2, 0.1, w - 0.2, 0.02, 1), { at: [0, low - 0.06, 0], seed: 0.15 }).add('bulb', new THREE.SphereGeometry(0.3, 12, 8), { at: [0, 4.4, 0] });
  return c.done();
}

// Three leaves of thin upright slats.
export function screen() {
  const c = new Piece(), w = 4.9, H = 15.4, a = 0.32, n = 12;
  for (const i of [-1, 0, 1]) {
    const ry = i ? a : -a, x0 = i * w * cos(a), z0 = 0, on = (x, y, z) => [x0 + x * cos(ry) + z * sin(ry), y, z0 - x * sin(ry) + z * cos(ry)], turn = [0, ry, 0];
    c.solid(w, H - 0.8, 0.12, on(0, H / 2, 0), 0.05, turn);
    for (const s of [-1, 1]) c.add('wood', box(0.3, H, 0.42, 0.05, 1), { at: on(s * (w / 2 - 0.17), H / 2 + 0.02, 0), turn, axis: 1, seed: 0.3 + i * 0.21 + s * 0.09 });
    for (const [y, h] of [[H - 0.35, 0.36], [H * 0.36, 0.26], [0.85, 0.5]]) c.add('wood', box(w - 0.62, h, 0.3, 0.04, 1), { at: on(0, y, 0), turn, seed: 0.5 + y * 0.03 + i * 0.11 });
    for (let k = 0; k < n; k++) c.add('wood', box(0.15, H - 1.4, 0.24, 0.02, 1), { at: on((k - (n - 1) / 2) * (w - 0.86) / (n - 0.4), H / 2 + 0.2, 0.0), turn, axis: 1, seed: (k * 0.37 + i * 0.19 + 1) % 1 });
    if (i < 1) for (const y of [2.6, H - 2.4]) c.add('brass', turned([[0, 0], [0.09, 0], [0.09, 0.9], [0, 0.9]], 10, 0.02), { at: [(i + 0.5) * w * cos(a), y - 0.45, (i ? -1 : 1) * (w / 2 * sin(a) + 0.2)] });
  }
  return c.done();
}

// Old, small, and leaning into a wind that isn't there.
export function bonsai() {
  const c = new Piece(), r = chance(613);
  c.solid(3.2, 0.7, 2.1, [0, 0.42, 0], 0.3);
  c.add('body', pad(rounded(3.3, 2.2, [0.62, 0.62, 0.62, 0.62], 56, 2.4), 0.66, { r: 0.05, rb: 0.22, faces: 1, mids: 1, arc: 2, bend(p, k) { const t = clamp((p.z + 0.33) / 0.66); p.x *= 0.9 + 0.1 * t; p.y *= 0.88 + 0.12 * t; if (k.side > 0 && k.s < 0.9) p.z -= 0.14; } }), { at: [0, 0.47, 0], turn: FLAT });
  for (const x of [-1, 1]) c.add('body', box(0.5, 0.18, 1.6, 0.05, 1), { at: [x * 1.0, 0.09, 0] });
  c.add('soil', pad(rounded(3.0, 1.9, [0.55, 0.55, 0.55, 0.55], 32, 2.4), 0.12, { r: 0.05, crown: 0.24, faces: 4, mids: 1, arc: 1, open: true }), { at: [0, 0.72, 0], turn: FLAT });
  const line = new THREE.CatmullRomCurve3([[-0.62, 0.8, 0.1], [-0.66, 1.25, 0.05], [-0.1, 1.95, -0.12], [0.55, 2.55, 0.08], [0.42, 3.2, 0.2], [-0.1, 3.75, 0.05], [-0.05, 4.3, -0.05]].map((p) => V(...p)));
  const P = line.getSpacedPoints(28), trunk = sweep(P, ring(1, 9), { size: (t) => (0.36 * (1 - t) ** 0.8 + 0.07) * (1 + 0.7 * exp(-t * 16)) }), q = trunk.attributes.position;
  for (let i = 0; i < q.count; i++) { const p = V().fromBufferAttribute(q, i), at = P[min(28, Math.floor(i / 9))], k = 1 + 0.16 * noise(p.x * 5, p.y * 1.6, p.z * 5); q.setXYZ(i, at.x + (p.x - at.x) * k, p.y, at.z + (p.z - at.z) * k); }
  trunk.computeVertexNormals(); c.add('bark', trunk);
  // the clouds it is cut into: a dark heart, and small leaves all over it
  const pos = [], idx = [], mark = [];
  for (const [t, x, y, z, w, h] of [[0.36, -1.5, 2.35, 0.25, 0.86, 0.34], [0.5, 1.72, 2.72, 0.1, 0.92, 0.36], [0.62, -0.85, 3.25, -0.45, 0.78, 0.32], [0.7, 1.25, 3.72, -0.15, 0.74, 0.32], [0.82, -0.95, 4.1, 0.25, 0.7, 0.3], [1, 0.05, 4.62, 0, 0.86, 0.42]]) {
    const from = line.getPointAt(min(t, 0.99)); c.add('bark', sweep([from, from.clone().lerp(V(x, y - 0.12, z), 0.55).add(V(0, -0.10, 0)), V(x, y, z)], ring(0.1, 6), { size: (s) => 1 - 0.6 * s })); c.solid(w * 1.7, h * 1.3, w * 1.4, [x, y + 0.1, z], h * 0.6);
    const heart = new THREE.IcosahedronGeometry(1, 1), hp = heart.attributes.position; for (let k = 0; k < hp.count; k++) { const v = V().fromBufferAttribute(hp, k), m = 1 + 0.22 * noise(v.x * 2.6 + x * 5, v.y * 2.6 + y, v.z * 2.6); hp.setXYZ(k, v.x * m, v.y * m, v.z * m); }
    c.add('heart', heart, { at: [x, y + 0.08, z], scale: [w * 0.92, h * 0.88, w * 0.74] });
    for (let k = 0, n = Math.round(118 * w); k < n; k++) {
      const u = k * 2.39996, v = 1 - 1.35 * (k + 0.5) / n, s = Math.sqrt(1 - v * v), out = V(cos(u) * s, v, sin(u) * s), m = 1 + 0.22 * noise(out.x * 2.6 + x * 5, out.y * 2.6 + y, out.z * 2.6), at = V(x + out.x * w * 0.93 * m, y + 0.08 + out.y * h * 0.92 * m, z + out.z * w * 0.76 * m), way = V(out.x + r() - 0.5, 0.25 + 0.5 * r(), out.z + r() - 0.5).normalize().multiplyScalar(0.13 + 0.05 * r()), side = way.clone().cross(out).normalize().multiplyScalar(0.05), o = pos.length / 3;
      pos.push(at.x - side.x, at.y - side.y, at.z - side.z, at.x + side.x, at.y + side.y, at.z + side.z, at.x + way.x, at.y + way.y, at.z + way.z); const l = 0.1 + 0.6 * r() * clamp(0.6 + v); mark.push(0, l, 0, l, 0, min(1, l + 0.3)); idx.push(o, o + 1, o + 2);
    }
  }
  const g = geometry(pos, idx, mark); { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } c.add('leaf', g);
  return c.done();
}

export function teaset() {
  const c = new Piece(); c.solid(4.4, 0.16, 3.2, [0, 0.1, 0], 0.05).solid(1.3, 1.1, 1.3, [-0.75, 0.75, -0.2], 0.5);
  // the tray: a flat board with a lip all round
  c.add('wood', pad(rounded(4.5, 3.2, [0.5, 0.5, 0.5, 0.5], 48, 2.5), 0.12, { r: 0.04, open: true, faces: 1, mids: 1, arc: 1 }), { at: [0, 0.08, 0], turn: FLAT });
  { const o = rounded(4.42, 3.12, [0.48, 0.48, 0.48, 0.48], 56, 2.5).map(([x, y]) => [x, 0.22, -y]); c.add('wood', sweep(o, [[0.05, -0.15], [0.05, 0.12], [0.02, 0.15], [-0.02, 0.15], [-0.05, 0.12], [-0.05, -0.15]], { closed: true, up: [0, 1, 0] })); }
  const x = -0.8, z = -0.2, y = 0.14;
  c.add('clay', turned([[0, 0], [0.42, 0], [0.45, 0.04], ...curve([[0.5, 0.08], [0.76, 0.42], [0.72, 0.78], [0.4, 0.98]], 8), [0.36, 0.98]], 24), { at: [x, y, z] });
  c.add('clay', turned([[0.42, 0.97], [0.42, 1.02], [0.2, 1.1, 0.06], [0.07, 1.12], [0.07, 1.18], [0.14, 1.24, 0.05], [0.12, 1.33, 0.04], [0, 1.35]], 17, 0.015), { at: [x, y, z] });
  c.add('clay', sweep([[x - 0.45, y + 0.42, z + 0.32], [x - 0.72, y + 0.55, z + 0.5], [x - 0.92, y + 0.82, z + 0.63], [x - 1.05, y + 0.92, z + 0.7]], ring(0.13, 10), { size: (t) => 1.25 - 0.6 * t }));
  c.add('clay', sweep([[x + 0.3, y + 0.62, z + 0.5], [x + 0.55, y + 0.72, z + 0.95], [x + 0.78, y + 0.84, z + 1.35]], ring(0.1, 10), { size: (t) => 1 + 0.35 * t }));
  for (const [a, b] of [[1.05, 0.75], [1.45, -0.35], [0.75, -0.85]]) { c.solid(0.6, 0.5, 0.6, [a, 0.4, b], 0.2); c.add('cup', turned([[0, 0], [0.2, 0], [0.22, 0.05], [0.33, 0.3, 0.1], [0.35, 0.52], [0.31, 0.52], [0.28, 0.32], [0, 0.32]], 16, 0.012), { at: [a, y, b] }).add('tea', new THREE.CircleGeometry(0.295, 20).rotateX(-PI / 2), { at: [a, y + 0.4, b] }); }
  return c.done();
}
