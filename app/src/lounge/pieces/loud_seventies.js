// The seventies: low, round and brown, with orange wherever there was room for it.
import * as THREE from 'three';
import { Piece, V, cord, ellipse, larger, lathe, leg, noise, pad, rounded } from '../shape.js';
import { FLAT, cornered, brick, bump, chance, clamp, drawn, limb, mix, spread, tipped } from './loud_kit.js';
const { PI, sin, cos, abs, max, min, exp, hypot, sqrt } = Math;

// Three blocks pushed together, on the floor itself. One has no back: that is where the feet go.
export function cordsofa() {
  const c = new Piece(), w = 5.0; c.solid(14.6, 2.6, 7.6, [0, 1.35, 0], 0.7).solid(9.6, 3.2, 1.6, [-2.5, 4.3, -2.95], 0.7, [-0.1, 0, 0]).solid(1.5, 1.7, 5.4, [-6.5, 3.6, 0.7], 0.7);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * w, back = i < 2;
    c.add('cloth', pad(rounded(w, 8.5, [1.4, 1.4, 1.4, 1.4], 80, 2.4), 2.95, { r: 0.85, rb: 0.6, crown: 0.22, open: true, faces: 9, mids: 2, arc: 4, belly: 0.1, bend(p, k) {
      const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); p.z += f * (0.08 * noise(p.x * 0.5 + i * 7, p.y * 0.5, 2) * min(1, e * 4) - 0.2 * bump(p.y + 0.6 - i * 0.4, 1.6) * bump(p.x - 0.4 + i * 0.5, 1.5) + drawn(k, 26, 0.05, i + 2)); p.x += 0.05 * noise(p.y * 0.5, p.z, i * 5);
    }, mark: (p, k) => [clamp(0.05 + 0.6 * exp(-(1 - min(1, k.s)) * 6)), 0] }), { at: [x, 1.5, 0], turn: FLAT });
    if (!back) continue;
    // the back: a roll as thick as an arm is long, folded over once
    c.add('cloth', pad(rounded(w - 0.05, 3.7, [1.4, 1.4, 1.75, 1.75], 60, 2.2), 2.35, { r: 0.95, rb: 0.8, crown: 0.14, back: 0.1, faces: 6, mids: 1, arc: 4, bend(p, k) { const f = k.side > 0 ? 1 : 0; p.z += f * drawn(k, 24, 0.05, i + 9) - f * 0.1 * bump(p.y - 0.4, 0.7) * bump(p.x + (i - 0.5) * 0.8, 1.6); p.y -= 0.12 * clamp(p.y) * bump(p.x - 0.3 + i, 1.6); }, mark: (p, k) => [clamp(0.05 + 0.6 * exp(-(1 - min(1, k.s)) * 6)), 0] }), { at: [x, 4.25, -2.95], turn: [-0.12, 0, 0] });
  }
  // an arm, laid along the end of it
  c.add('cloth', pad(rounded(6.1, 1.9, [0.94, 0.94, 0.94, 0.94], 56, 2.1), 1.9, { r: 0.7, rb: 0.7, crown: 0.06, back: 0.06, faces: 4, mids: 1, arc: 4, bend(p) { p.y -= 0.1 * clamp(p.y) * bump(p.x + 0.6, 1.4); }, mark: (p, k) => [clamp(0.05 + 0.5 * exp(-abs(1 - min(1, k.s)) * 5)), 0] }), { at: [-6.53, 3.75, 0.95], turn: [0, PI / 2, 0] });
  // two cushions somebody left
  for (const [x, y, z, t, slot] of [[-4.35, 4.6, -1.05, [-0.38, 0.35, 0.2], 'pillow'], [1.0, 4.45, -1.15, [-0.42, -0.25, -0.12], 'pillow']]) c.add(slot, pad(rounded(3.5, 3.5, [0.35, 0.35, 0.35, 0.35], 56, 2.6), 0.5, { r: 0.24, crown: 0.66, back: 0.3, faces: 7, mids: 1, arc: 2, bend(p, k) { const e = 1 - min(1, k.s); p.z += k.side * 0.12 * noise(p.x, p.y, 3 + x) * min(1, e * 4) + k.side * drawn(k, 22, 0.08, 31); p.y *= 1 - 0.07 * (1 - (p.x / 1.75) ** 2); p.x *= 1 - 0.07 * (1 - (p.y / 1.75) ** 2); }, mark: () => [0.3, 0] }), { at: [x, y, z], turn: t });
  return c.done();
}

// A ball to climb into, on one foot. Quiet in there.
export function globechair() {
  const c = new Piece({ ground: true }), R = 4.65, mid = [0, 6.35, 0], tilt = 1.12, cut = 0.98, pts = [], in_ = [], n = 20, t = 0.3;
  for (let i = 0; i <= n; i++) { const a = -PI / 2 + (i / n) * (PI - cut); pts.push([R * cos(a), R * sin(a)]); }
  const e = PI / 2 - cut, lip = (q, r) => { const m = R - t / 2; return [m * cos(e) + r * cos(q) * cos(e) - r * sin(q) * -sin(e) * -1, m * sin(e) + r * cos(q) * sin(e) + r * sin(q) * cos(e)]; };
  for (let i = 1; i <= 5; i++) pts.push(lip((i / 5) * PI, t / 2 + 0.02));
  for (let i = 0; i <= 14; i++) { const a = e - (i / 14) * (e + PI / 2); in_.push([(R - t) * cos(a), (R - t) * sin(a)]); }
  const put = { at: mid, turn: [tilt, 0, 0] };
  c.add('shell', lathe(pts, 56), put).add('cloth', lathe(in_, 48), { ...put, mark: () => [0.15, 0] });
  // the seat, and what one leans on, both cut to fit
  const down = (y) => sqrt(max(0, (R - t - 0.1) ** 2 - y * y));
  c.add('cloth', pad(ellipse(down(2.75), down(2.75), 60), 1.6, { r: 0.6, crown: 0.3, open: true, faces: 9, mids: 1, arc: 4, bend(p, k) { if (k.side > 0) p.z += drawn(k, 34, 0.05, 3) + 0.07 * noise(p.x * 0.6, p.y * 0.6, 1) - 0.15 * bump(p.x, 1.6) * bump(p.y + 0.3, 1.6); }, mark: (p, k) => [clamp(0.15 + 0.5 * exp(-(1 - min(1, k.s)) * 5)), 0] }), { at: [0, mid[1] - 2.0, 0.1], turn: [-PI / 2 + 0.06, 0, 0] });
  c.add('pillow', pad(rounded(5.2, 3.7, [1.1, 1.1, 1.6, 1.6], 72, 2.2), 1.0, { r: 0.45, crown: 0.45, open: true, faces: 8, mids: 1, arc: 3, bend(p, k) { p.z += 0.075 * p.x * p.x + (k.side > 0 ? drawn(k, 26, 0.06, 5) : 0); }, mark: (p, k) => [clamp(0.15 + 0.5 * exp(-(1 - min(1, k.s)) * 5)), 0] }), { at: [0, mid[1] + 0.35, -2.75], turn: [-0.36, 0, 0] });
  c.add('foot', lathe(new THREE.SplineCurve([[3.05, 0.05], [3.0, 0.14], [2.3, 0.3], [1.1, 0.62], [0.55, 1.2], [0.5, 1.7], [0.85, 2.05]].map((p) => new THREE.Vector2(...p))).getPoints(18).reduce((a, p) => [...a, [p.x, p.y]], [[0, 0], [3.02, 0]]), 48));
  const out = c.done();
  // it gets darker the further one looks in
  for (const slot of ['cloth', 'pillow', 'shell']) { const p = out[slot].attributes.position, N = out[slot].attributes.normal, s = out[slot].attributes.shade, o = V(0, cos(tilt), sin(tilt)), q = V(), m = V(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).sub(V(...mid)); m.fromBufferAttribute(N, i); const deep = R * sin(e) - q.dot(o), side = q.dot(m) < 0 || slot !== 'shell'; s.setX(i, side ? clamp(0.98 - 0.085 * deep * (0.75 + 0.25 * (1 - m.dot(o))), 0.16, 1) : clamp(0.35 + 0.16 * (p.getY(i) + 0.4 + 3 * (m.y + 1) / 2), 0.2, 1)); } }
  return out;
}

export const SHAG = [14.4, 10.2];
export const TUFTS = 1350;
// Long wool: tufts that lie over one another, each cut into its threads by the stuff they are made of. Along the edge they fall outwards.
export function shagrug(by = 1) {
  const c = new Piece(), [w, d] = larger(SHAG, by), r = chance(311), o = rounded(w - 1.7, d - 1.7, [2.3, 2.3, 2.3, 2.3], 44, 2.2);
  c.add('rug', pad(o, 0.2, { r: 0.15, rb: 0.02, faces: 3, mids: 1, arc: 2, open: true, mark: () => [0, 0] }), { at: [0, 0.11, 0], turn: FLAT });
  // a big one is seen from further off: its tufts are a little wider, and there are fewer to a piece of floor
  const N = Math.round(TUFTS * by ** 1.6), broad = by ** 0.2, pos = new Float32Array(N * 18), nor = new Float32Array(N * 18), at = new Float32Array(N * 18), idx = [], a2 = (w - 1.5) / 2, b2 = (d - 1.5) / 2, R = 2.4;
  for (let i = 0; i < N; i++) {
    let x, z, edge; do { x = (r() * 2 - 1) * a2; z = (r() * 2 - 1) * b2; const X = abs(x) - a2 + R, Z = abs(z) - b2 + R; edge = R - (X > 0 && Z > 0 ? hypot(X, Z) : max(X, Z)); } while (edge < 0);
    const out = clamp(1 - edge / 0.8), way = out > 0.2 ? Math.atan2(z / b2 ** 2, x / a2 ** 2) + (r() - 0.5) * 0.9 : noise(x * 0.22, z * 0.22, 5) * 5 + (r() - 0.5) * 2.2, long = 1.0 + 0.45 * r(), rise = mix(0.42 + 0.22 * r(), 0.16, out), lx = cos(way), lz = sin(way), wide = (0.5 + 0.16 * r()) * broad;
    [[-0.1, 0.14, 0.8], [0.45, 0.16 + rise, 1], [1, 0.12 + rise * 0.45, 1.1]].forEach(([t, y, k], row) => { for (const s of [0, 1]) { const q = (i * 6 + row * 2 + s) * 3, X = (s * 2 - 1) * wide * k; pos.set([x + lx * long * t - lz * X, y, z + lz * long * t + lx * X], q); nor.set([lx * (t - 0.3) * 0.7 - lz * (s - 0.5) * 0.5, 0.9, lz * (t - 0.3) * 0.7 + lx * (s - 0.5) * 0.5], q); at.set([1, i * 2 + s, row / 2], q); } });
    for (const q of [i * 6, i * 6 + 2]) idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); c.add('fringe', g, { mark: () => [0, 0] });
  const done = c.done(); done.fringe.attributes.shade.array.set(at); const under = done.rug.attributes.shade; for (let i = 0; i < under.count; i++) under.setX(i, 0.5); return done;
}

export function lavalamp() {
  const c = new Piece(); c.solid(1.4, 1.2, 1.4, [0, 0.6, 0], 0.5);
  c.add('metal', lathe([[0, 0], [0.88, 0], [0.94, 0.05], [0.93, 0.14], [0.62, 1.0], [0.6, 1.12], [0.66, 1.28], [0.76, 1.62], [0.79, 1.74], [0.74, 1.76], [0.7, 1.7], [0, 1.62]], 30));
  c.add('metal', lathe([[0.44, 4.18], [0.47, 4.22], [0.45, 4.36], [0.33, 4.98], [0.29, 5.04], [0, 5.05]], 26));
  c.add('shade', lathe([[0.68, 1.68], [0.74, 1.9], [0.72, 2.3], [0.42, 4.24]], 28));
  // what rises, and what has just let go
  const r = (seed, x, y, z) => 1 + 0.12 * noise(x * 2.4 + seed, y * 2, z * 2.4);
  for (const [x, y, z, a, b, s] of [[0, 1.86, 0, 0.62, 0.34, 1], [0.08, 2.42, 0.02, 0.36, 0.52, 2], [-0.12, 3.18, 0.05, 0.27, 0.32, 3], [0.14, 3.62, -0.05, 0.17, 0.2, 4], [-0.03, 4.05, 0, 0.32, 0.17, 5], [-0.28, 2.5, 0.18, 0.13, 0.15, 6]]) { const g = new THREE.SphereGeometry(1, 14, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = r(s, p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) * a * k, p.getY(i) * b * k, p.getZ(i) * a * k); } g.computeVertexNormals(); c.add('lava', g, { at: [x, y, z] }); }
  c.add('dark', cord([[-0.7, 0.05, -0.6], [-1.1, 0.04, -0.9], [-1.0, 0.04, -1.3]], 0.035, 4, 8)); return c.done();
}
// Two bells of plastic, one looking down on the other.
export function domelamp() {
  const c = new Piece(); c.solid(1.9, 0.6, 1.9, [0, 0.4, 0], 0.3);
  c.add('body', lathe(new THREE.SplineCurve([[1.62, 0.05], [1.62, 0.32], [1.46, 0.62], [1.05, 0.9], [0.74, 1.25], [0.68, 1.75], [0.76, 2.1]].map((p) => new THREE.Vector2(...p))).getPoints(11).reduce((a, p) => [...a, [p.x, p.y]], [[0, 0], [1.56, 0]]), 40));
  const hood = [[0.74, 2.05]]; for (let i = 0; i <= 5; i++) { const t = i / 5; hood.push([0.8 + 1.25 * t, 2.5 - 0.38 * t ** 2.4]); } for (let i = 1; i <= 3; i++) { const a = -PI / 2 + (i / 3) * PI; hood.push([2.05 + 0.1 * cos(a), 2.22 + 0.1 * sin(a)]); } for (let i = 1; i <= 7; i++) { const a = (i / 7) * PI / 2; hood.push([2.1 * cos(a) ** 0.62, 2.32 + 1.12 * sin(a)]); }
  c.add('shade', lathe(hood, 40)).add('body', lathe([[0.3, 0], [0.28, 0.1], [0.12, 0.17], [0, 0.18]], 20), { at: [0, 3.42, 0] });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * PI + 0.4; c.add('bulb', new THREE.SphereGeometry(0.2, 8, 5), { at: [cos(a) * 1.35, 2.16, sin(a) * 1.35] }); }
  c.add('dark', cord([[-1.2, 0.06, -1.0], [-1.7, 0.04, -1.3], [-1.6, 0.04, -1.8]], 0.04, 4, 8)); return c.done();
}

// Paint, straight onto the wall: it comes up from the skirting, goes round, and leaves at the side.
export const BANDS = [15.2, 16.4];
export function bands() {
  const c = new Piece({ ground: false }), [W, H] = BANDS, wide = 1.5, cx = 0.75, cy = -0.15, R = 8.35;
  ['one', 'two', 'three', 'four', 'five'].forEach((slot, i) => {
    const r1 = R - i * wide, r0 = r1 - wide - (i < 4 ? 0.04 : 0), pos = [], idx = [], p = [[[cx - r1, -H / 2], [cx - r0, -H / 2]]];
    for (let k = 0; k <= 28; k++) { const a = PI - (k / 28) * PI / 2; p.push([[cx + r1 * cos(a), cy + r1 * sin(a)], [cx + r0 * cos(a), cy + r0 * sin(a)]]); } p.push([[W / 2, cy + r1], [W / 2, cy + r0]]);
    for (const [a, b] of p) pos.push(...a, 0, ...b, 0); for (let k = 0; k < p.length - 1; k++) { const q = k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); c.add(slot, g, { at: [0, 0, 0.02 + (4 - i) * 0.004], mark: () => [0, 0] });
  });
  return c.done();
}

export const TUBE = { w: 4.3, h: 3.3, y: 5.55, x: -0.85 };
export function tvset() {
  const c = new Piece(), W = 7.4, H = 4.7, D = 3.6, low = 3.2, y = low + H / 2; c.solid(W, H, D, [0, y, -0.1], 0.2);
  // the case: four boards with round corners around it all
  const o = cornered(W, H, 0.5), i = cornered(W - 0.44, H - 0.44, 0.3), N = o.length, pos = [], idx = [];
  const rows = [[o, -D / 2], [o, D / 2 - 0.05], [o.map(([x, z]) => [x * 0.993, z * 0.99]), D / 2], [i, D / 2], [i, D / 2 - 0.5]]; rows.forEach(([l, z], k) => { for (const [x, v] of l) pos.push(x, v, z); if (k) for (let j = 0; j < N; j++) { const a = (k - 1) * N + j, b = (k - 1) * N + ((j + 1) % N); idx.push(a, b, a + N, b, b + N, a + N); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); { const p = flat.attributes.position, n = flat.attributes.normal; for (let k = 0; k < p.count; k++) if (abs(n.getZ(k)) < 0.3 && abs(p.getX(k)) > W / 2 - 0.52 && abs(p.getY(k)) > H / 2 - 0.52) { const X = p.getX(k) - Math.sign(p.getX(k)) * (W / 2 - 0.5), Y = p.getY(k) - Math.sign(p.getY(k)) * (H / 2 - 0.5), l = hypot(X, Y) || 1, s = Math.sign(n.getX(k) * X + n.getY(k) * Y); n.setXYZ(k, s * X / l, s * Y / l, 0); } }
  c.add('wood', flat, { at: [0, y, 0] }).add('dark', new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, v]) => new THREE.Vector2(x, v)))), { at: [0, y, -D / 2 + 0.004], turn: [0, PI, 0] }).add('dark', brick(W - 0.4, H - 0.4, 0.1), { at: [0, y, D / 2 - 0.42] });
  c.add('dark', lathe([[1.5, 0], [1.4, 0.5], [0.8, 0.75], [0, 0.8]], 20), { at: [TUBE.x, y, -D / 2], turn: [-PI / 2, 0, 0], scale: [1, 1, 0.85] });
  // the tube, rounder than it is wide, in its mask
  const mask = cornered(TUBE.w + 0.62, TUBE.h + 0.5, 0.75, 7), hole = cornered(TUBE.w - 0.12, TUBE.h - 0.12, 0.7, 7), n = mask.length, mp = [], mi = []; [[mask, -0.05], [mask.map(([x, v]) => [x * 0.985, v * 0.98]), 0.06], [hole, -0.12]].forEach(([l, z], k) => { for (const [x, v] of l) mp.push(x, v, z); if (k) for (let j = 0; j < n; j++) { const a = (k - 1) * n + j, b = (k - 1) * n + ((j + 1) % n); mi.push(a, b, a + n, b, b + n, a + n); } });
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); m.setIndex(mi); m.computeVertexNormals(); c.add('body', m, { at: [TUBE.x, y, D / 2 - 0.28] });
  c.add('screen', pad(rounded(TUBE.w, TUBE.h, [0.7, 0.7, 0.7, 0.7], 44, 2.2), 0.1, { r: 0.04, crown: 0.24, faces: 6, mids: 1, arc: 1, open: true }), { at: [TUBE.x, y, D / 2 - 0.46] });
  // knobs, and the cloth the voice comes through
  const px = W / 2 - 1.05; c.add('body', brick(1.45, H - 0.75, 0.12, 0.05), { at: [px, y, D / 2 - 0.34] });
  for (const [v, r] of [[1.3, 0.44], [0.25, 0.34]]) { c.add('metal', lathe([[r, 0], [r, 0.05], [r * 0.9, 0.08], [r * 0.6, 0.08]], 24), { at: [px, y + v, D / 2 - 0.28], turn: [PI / 2, 0, 0] }).add('dark', lathe([[r * 0.62, 0], [r * 0.56, 0.24], [r * 0.48, 0.28], [0, 0.28]], 18), { at: [px, y + v, D / 2 - 0.22], turn: [PI / 2, 0, 0] }).add('metal', brick(0.05, r * 0.5, 0.03, 0.01), { at: [px, y + v + r * 0.25, D / 2 + 0.065] }); }
  for (let k = 0; k < 8; k++) c.add('dark', brick(1.1, 0.07, 0.06, 0.02), { at: [px, y - 0.55 - k * 0.165, D / 2 - 0.27] });
  // legs that stand apart, and two ears
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', leg([x * 2.7, low + 0.05, z * 1.05], [x * 3.4, 0, z * 1.6], 0.2, 0.12, 12, 1), { axis: 1 });
  c.add('wood', brick(5.8, 0.24, 2.5, 0.05), { at: [0, low - 0.08, 0] });
  const top = low + H; c.add('dark', lathe([[0.62, 0], [0.62, 0.06], [0.42, 0.34], [0.2, 0.42], [0, 0.42]], 22), { at: [0.9, top, -0.6] });
  for (const s of [-1, 1]) c.add('metal', cord([[0.9 + s * 0.12, top + 0.36, -0.6], [0.9 + s * 2.0, top + 4.0, -0.75]], 0.035, 5, 1)).add('metal', new THREE.SphereGeometry(0.075, 8, 6), { at: [0.9 + s * 2.0, top + 4.0, -0.75] });
  const out = c.done(); spread(out.screen, TUBE.w, TUBE.h, TUBE.x, y); return out;
}

// Knots, and nothing else: cords that cross, are tied, and hang down as long as they please.
export function macrame() {
  const c = new Piece({ ground: false }), r = chance(77), n = 17, w = 4.9, top = 2.75, x = (i) => (i / (n - 1) - 0.5) * w, step = 0.78, rows = 6;
  c.add('wood', limb([[-3.1, top, 0.3], [-1, top + 0.08, 0.3], [1.2, top - 0.02, 0.3], [3.1, top + 0.05, 0.3]], (t) => 0.14 * (1 + 0.12 * noise(t * 9, 1, 1)) * tipped(t, 0.02), { n: 18, m: 9 }), { axis: 0 });
  c.add('cord', cord([[-2.75, top + 0.1, 0.3], [0, top + 1.85, 0.05], [2.75, top + 0.1, 0.3]], 0.05, 5, 2));
  for (let i = 0; i < n; i++) c.add('cord', new THREE.TorusGeometry(0.19, 0.065, 4, 7), { at: [x(i), top + 0.02, 0.3], turn: [0, PI / 2 + 0.3, 0] });
  // the net: a point downwards
  const deep = (i) => rows - 0.75 * abs(i - (n - 1) / 2);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const pts = [[x(i), top - 0.15, 0.32]]; let at = i, way = s; for (let k = 0; k < rows; k++) { let to = at + way; if (to < 0 || to > n - 1) { to = at; } const y = top - 0.35 - (k + 1) * step; if (k + 0.4 > deep((at + to) / 2) + 0.6) break; pts.push([x((at + to) / 2), y + step * 0.5, 0.36 + 0.05 * s], [x(to), y, 0.34]); at = to; if ((k + i) % 2) way = -way; } if (pts.length > 1) c.add('cord', cord(pts, 0.054, 3, pts.length + 1)); }
  for (let k = 0; k < rows; k++) for (let i = k % 2; i < n; i += 2) { if (k > deep(i)) continue; c.add('cord', new THREE.SphereGeometry(1, 6, 4), { at: [x(i), top - 0.35 - (k + 1) * step, 0.38], scale: [0.125, 0.15, 0.11] }); }
  // what is left of each cord, longest in the middle and at both sides
  for (let i = 0; i < n * 3; i++) { const u = i / 3 + (r() - 0.5) * 0.3, X = (u / (n - 1) - 0.5) * w * 0.99, d = max(0, min(rows, deep(u))), y = top - 0.3 - (Math.floor(d) + 0.6) * step, m = abs(u - (n - 1) / 2) / ((n - 1) / 2), long = 1.0 + 1.5 * (1 - m) + 2.2 * m ** 3 + r() * 0.2; c.add('cord', cord([[X, y, 0.33], [X + (r() - 0.5) * 0.08, y - long * 0.5, 0.3 + r() * 0.08], [X + (r() - 0.5) * 0.16, y - long, 0.24 + r() * 0.12]], 0.052, 4, 3)); }
  return c.done();
}
