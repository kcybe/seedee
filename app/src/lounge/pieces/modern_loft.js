// The loft: leather that has been through something, steel, and what was once in a workshop.
import * as THREE from 'three';
import { Piece, V, box, noise } from '../shape.js';
import { FLAT, bends, blade, books, bump, chance, clamp, curve, pad, pipe, piping, ring, rounded, square, sweep, turned } from './modern_shape.js';
const { PI, sin, cos, abs, min, exp } = Math;

// Leather that lies in a frame of square tube, held by straps.
export function sofa() {
  const c = new Piece(), W = 19, D = 8.6, X = W / 2 - 0.17, arm = 5.7;
  c.solid(W - 0.8, 1.7, 7, [0, 3.0, 0.4], 0.5).solid(W - 0.8, 4, 1.8, [0, 5.4, -2.75], 0.7, [-0.2, 0, 0]);
  for (const s of [-1, 1]) { c.add('metal', sweep(bends([[s * X, arm, D / 2 - 0.2], [s * X, arm, -D / 2 + 0.2], [s * X, 0.17, -D / 2 + 0.2], [s * X, 0.17, D / 2 - 0.2]], 0.3, 4, true), square(0.34, 0.34, 0.05), { closed: true, up: [1, 0, 0] })); c.solid(0.34, 0.34, D, [s * X, arm, 0], 0.05).solid(0.34, 0.34, D, [s * X, 0.17, 0], 0.05); }
  for (const [y, z] of [[1.75, D / 2 - 0.7], [1.75, -D / 2 + 0.75], [arm - 0.5, -D / 2 + 0.2]]) c.add('metal', box(W - 0.5, 0.34, 0.34, 0.05, 1), { at: [0, y, z] });
  for (const x of [-4.6, 0, 4.6]) c.add('strap', box(0.7, 0.07, D - 1.3, 0.02, 1), { at: [x, 1.95, 0] });
  const hide = (w, h, thick, seed, sat, { crown = 0.32, faces = 11, n = 94 } = {}) => {
    const drawn = Array.from({ length: 9 }, (_, i) => { const x = noise(i * 3.1, seed, 1) * 0.43 * w, y = noise(i * 2.3, 4, seed) * 0.49 * h, a = Math.atan2(y, x) + 1.4 * noise(i, seed, 6); return [x, y, cos(a), sin(a)]; });
    return pad(rounded(w, h, [0.72, 0.72, 0.72, 0.72], n, 2.4), thick, { r: thick * 0.32, crown, back: 0, belly: 0.09, faces, mids: 2, arc: 4, open: true, bend(p, k) {
    const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s), in_ = min(1, e * 4); p.z += f * (0.13 * noise(p.x * 0.5, p.y * 0.5, seed) * in_ - 0.26 * sat * bump(p.y - 0.3, h * 0.26) * bump(p.x - 0.4, w * 0.24));
    if (f) for (const [x, y, ca, sa] of drawn) { const u = (p.x - x) * ca + (p.y - y) * sa; if (abs(u) > 3) continue; const v = -(p.x - x) * sa + (p.y - y) * ca + 0.2 * noise(u * 1.2, x, y); p.z -= f * 0.08 * bump(v, 0.2) * bump(u, 1.2) * min(1, e * 5 + 0.15); }
    if (k.s > 1) p.z += 0.03 * noise(p.x * 0.9, p.y * 0.9, seed);
  }, mark: (p, k) => { const e = 1 - min(1, k.s); return [clamp(0.35 + 0.6 * exp(-e * 3.4) + 0.25 * noise(p.x * 0.4, p.y * 0.4, seed)), clamp(0.75 * bump(k.s - 1.15, 0.5) + 0.62 * bump(p.y - 0.2, h * 0.3) * bump(p.x - 0.4, w * 0.3) + 0.2 * noise(p.x, p.y, seed + 3))]; } });
  };
  for (const s of [-1, 1]) {
    const a = hide(8.95, 7.0, 1.5, 3 + s, s < 0 ? 1 : 0.6), pa = { at: [s * 4.5, 2.72, 0.6], turn: FLAT }; c.add('leather', a, pa).add('cord', piping(a.userData.seam.front, 0.055, { out: 0.4, sides: 4 }), pa);
    const b = hide(8.9, 4.5, 1.5, 11 + s, s < 0 ? 0.8 : 0.5, { crown: 0.5, faces: 9, n: 84 }), pb = { at: [s * 4.5, 5.45, -2.72], turn: [-0.24, 0, 0] }; c.add('leather', b, pb).add('cord', piping(b.userData.seam.front, 0.055, { out: 0.4, sides: 4 }), pb);
    // a sling between the bars of each side, and over the upper one, where a hand lies
    c.add('leather', box(0.12, 3.2, D - 2.4, 0.05, 1), { at: [s * (X - 0.02), 4.0, 0.2], mark: (p) => [0.4, 0.25 * clamp(p.y - 4.5)] });
    c.add('leather', pad(rounded(0.62, 0.52, [0.16, 0.16, 0.2, 0.2], 36), D - 2.4, { r: 0.05, faces: 1, mids: 2, arc: 1, bend(p) { p.y += 0.02 * noise(p.z * 1.2, s, 1); }, mark: (p) => [0.35, clamp(p.y * 3) * 0.9] }), { at: [s * X, arm + 0.02, 0.2] });
  }
  return c.done();
}

// Boards that carried bricks before, on gas pipe.
export function shelves() {
  const c = new Piece(), W = 12, D = 3.3, X = 5.1, Z = 1.15, at = [1.4, 5.6, 9.8, 14.0], H = 17.6;
  for (const x of [-X, X]) for (const z of [-Z, Z]) {
    const top = z < 0 ? H : 14.9; c.add('metal', turned([[0, 0], [0.42, 0], [0.42, 0.12], [0.24, 0.16], [0.24, 0.5], [0.15, 0.52], [0.15, top], [0, top]], 9, 0), { at: [x, 0, z] }); c.solid(0.3, H, 0.3, [x, H / 2, z], 0.15);
    for (const y of at) c.add('metal', turned([[0.15, y - 0.72], [0.25, y - 0.7], [0.25, y - 0.24], [0.15, y - 0.22]], 8, 0), { at: [x, 0, z] });
    if (z > 0) c.add('metal', turned([[0, 14.65], [0.24, 14.65], [0.24, 15.0], [0, 15.08]], 12, 0.04), { at: [x, 0, z] });
  }
  for (const y of at) for (const x of [-X, X]) c.add('metal', sweep([[x, y - 0.42, -Z], [x, y - 0.42, Z]], ring(0.14, 8), { caps: false }));
  c.add('metal', pipe([[-X, H - 0.1, -Z], [-X, H + 0.25, -Z], [X, H + 0.25, -Z], [X, H - 0.1, -Z]], 0.15, { bend: 0.3, k: 3, sides: 8 }));
  at.forEach((y, i) => { for (const s of [-1, 1]) c.add('wood', box(W - 0.1 * i, 0.42, D / 2 - 0.02, 0.05, 1), { at: [(i % 2) * 0.05, y, s * D / 4], seed: 0.17 + i * 0.23 + s * 0.05 }); c.solid(W, 0.42, D, [0, y, 0], 0.05); });
  const put = (g, o) => c.add('discs', g, o), inks = ['#8c3b2a', '#26343d', '#c9b48f', '#e8e0cf', '#5e6b52', '#b98438', '#33262a', '#9aa39a'], on = (i) => at[i] + 0.21;
  books(put, { from: -4.8, to: -0.6, y: on(2), z: 0, tall: 2.2, deep: 1.7, inks, seed: 5 }); c.solid(4, 2, 1.7, [-2.7, on(2) + 1, 0]);
  books(put, { from: 1.6, to: 4.75, y: on(1), z: 0, tall: 2.4, deep: 1.8, inks, seed: 11 }); c.solid(3, 2.2, 1.7, [3.2, on(1) + 1.1, 0]);
  // records below, where the weight belongs
  { const r = chance(9); let x = -4.7, lean = 0; while (x < 1.2) { lean = clamp(lean + (r() - 0.45) * 0.03, 0, 0.09); put(new THREE.BoxGeometry(0.07 + 0.03 * r(), 2.9, 2.85), { at: [x, on(0) + 1.46, 0.02 + (r() - 0.5) * 0.1], turn: [0, 0, -lean], ink: inks[Math.floor(r() * inks.length)] }); x += 0.16; } c.solid(5.9, 2.9, 2.8, [-1.7, on(0) + 1.45, 0]); }
  // a tin box, an enamel jug, a pile of books with a stone on it, and something green
  put(box(3.0, 1.6, 2.3, 0.1, 2), { at: [3.1, on(0) + 0.8, 0], ink: '#4d5a55' }).add('metal', box(0.7, 0.2, 0.08, 0.03, 1), { at: [3.1, on(0) + 1.15, 1.18] }); c.solid(3, 1.6, 2.3, [3.1, on(0) + 0.8, 0]);
  c.add('clay', turned([[0, 0], [0.62, 0, 0.1], ...curve([[0.68, 0.3], [0.66, 0.9], [0.46, 1.4], [0.42, 1.65]], 5), [0.5, 1.9], [0.44, 1.9], [0.36, 1.6]], 18), { at: [-3.6, on(1), 0.1] }).add('clay', pipe([[-3.02, on(1) + 0.5, 0.1], [-2.55, on(1) + 0.65, 0.1], [-2.6, on(1) + 1.55, 0.1], [-3.15, on(1) + 1.6, 0.1]], 0.08, { bend: 0.4, sides: 6 })); c.solid(1.3, 1.8, 1.3, [-3.6, on(1) + 0.9, 0.1], 0.6);
  for (const [k, w, h, ink] of [[0, 2.2, 0.32, '#26343d'], [1, 2.0, 0.24, '#d8cdb6'], [2, 1.7, 0.3, '#8c3b2a']]) put(box(w, h, 1.6 - k * 0.1, 0.02, 1), { at: [-0.8, on(1) + [0.16, 0.44, 0.71][k], 0.1], turn: [0, 0.14 - k * 0.12, 0], ink }); c.solid(2.1, 0.86, 1.5, [-0.8, on(1) + 0.43, 0.1]);
  c.add('clay', turned([[0, 0], [0.75, 0], [0.95, 1.35, 0.04], [0.85, 1.35], [0.8, 1.15], [0, 1.15]], 18), { at: [2.6, on(2), 0.1] }); c.solid(1.8, 1.3, 1.8, [2.6, on(2) + 0.65, 0.1], 0.7);
  const r = chance(71); for (let i = 0; i < 18; i++) { const a = i * 2.39996, u = 0.35 + 0.65 * (i / 18), L = 1.5 + 0.9 * r(); c.add('leaf', blade({ long: L, wide: 0.3, n: 6, across: 1, droop: 0.5 + 1.5 * u, fold: 0.3, shape: (t) => min(1, 0.5 + t * 3) * (1 - t ** 3) + 0.02 }), { at: [2.6 + cos(a) * 0.15, on(2) + 1.15, 0.1 + sin(a) * 0.15], turn: [0, -a, 1.25 - 0.75 * u] }); }
  put(box(3.4, 1.5, 2.1, 0.06, 2), { at: [-2.6, on(3) + 0.75, 0], ink: '#8a6a48' }).add('discs', box(2.4, 1.2, 1.9, 0.06, 2), { at: [1.4, on(3) + 0.6, 0], turn: [0, 0.16, 0], ink: '#b5aa92' }); c.solid(3.4, 1.5, 2.1, [-2.6, on(3) + 0.75, 0]).solid(2.4, 1.2, 1.9, [1.4, on(3) + 0.6, 0]);
  return c.done();
}

// Pressed out of sheet, all of it.
export function stool() {
  const c = new Piece(), H = 6.5; c.solid(3.0, 0.4, 3.0, [0, H - 0.2, 0], 0.2);
  c.add('paint', turned([[1.49, H - 0.44], [1.55, H - 0.46], [1.58, H - 0.16, 0.04], [1.52, H - 0.02, 0.05], [1.38, H], [1.2, H - 0.06], [0.62, H - 0.1], [0.55, H - 0.13], [0.48, H - 0.1], [0, H - 0.1]], 44, 0.02)).add('paint', turned([[0, H - 0.24], [1.5, H - 0.2]], 32, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4, d = V(cos(a), 0, sin(a)), p = (r, y) => [d.x * r, y, d.z * r];
    // each leg is folded lengthwise, which makes thin steel stiff
    c.add('paint', sweep([p(1.32, H - 0.2), p(1.42, H - 1.0), p(1.68, 3), p(1.93, 0.12)], [[-0.3, -0.05], [-0.06, 0.09], [0.06, 0.09], [0.3, -0.05], [0.27, -0.11], [0, 0.02], [-0.27, -0.11]], { up: [d.x, 0, d.z], size: (t) => 1.12 - 0.42 * t })).add('dark', turned([[0, 0], [0.2, 0], [0.18, 0.2], [0, 0.2]], 10), { at: p(1.93, 0) }); c.solid(0.4, H, 0.2, p(1.63, H / 2), 0.05, [0, -a + PI / 2, 0]);
  }
  c.add('metal', new THREE.TorusGeometry(1.64, 0.085, 7, 44).rotateX(PI / 2), { at: [0, 2.15, 0] });
  for (const a of [PI / 4, -PI / 4]) c.add('paint', box(2.96, 0.24, 0.07, 0.02, 1), { at: [0, 4.4, 0], turn: [0, a, 0] });
  return c.done();
}

// ---------- light ----------
export function tripod() {
  const c = new Piece(), y = 11, tilt = 0.34, hub = 8.7;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * PI + PI / 2, d = [cos(a), sin(a)], at = (t) => [d[0] * (0.42 + 2.35 * t), hub * (1 - t), d[1] * (0.42 + 2.35 * t)]; c.solid(0.4, 0.4, 0.4, at(0.99));
    // two rails above, one that slides out below
    for (const s of [-1, 1]) { const o = [-d[1] * 0.17 * s, 0, d[0] * 0.17 * s]; c.add('wood', sweep([at(0.02), at(0.56)].map((p) => p.map((v, k) => v + o[k])), square(0.15, 0.3, 0.03), { up: [d[0], 0, d[1]] }), { axis: 1, seed: 0.2 * i + 0.1 * s + 0.2 }); }
    c.add('wood', sweep([at(0.34), at(0.965)], square(0.16, 0.26, 0.03), { up: [d[0], 0, d[1]] }), { axis: 1, seed: 0.31 * i }).add('metal', sweep([at(0.965), at(1)], ring(0.12, 8), { size: (t) => 1 - 0.7 * t }));
    for (const [t0, t1] of [[0.52, 0.57], [0.335, 0.36]]) c.add('dark', sweep([at(t0), at(t1)], square(0.56, 0.38, 0.05), { up: [d[0], 0, d[1]] })); c.add('metal', turned([[0, 0], [0.13, 0], [0.13, 0.14], [0, 0.14]], 10), { at: at(0.545).map((v, k) => v + [d[0] * 0.2, 0, d[1] * 0.2][k]) });
  }
  c.add('dark', turned([[0, hub - 0.35], [0.55, hub - 0.3], [0.6, hub + 0.12, 0.05], [0.22, hub + 0.2], [0.2, hub + 0.75], [0, hub + 0.75]], 22));
  // the fork, and the housing that nods in it
  c.add('dark', sweep(bends([[-1.72, y, 0], [-1.72, y - 1.72, 0], [1.72, y - 1.72, 0], [1.72, y, 0]], 0.35, 4), square(0.36, 0.13, 0.03), { up: [1, 0, 0] })); for (const s of [-1, 1]) c.add('dark', turned([[0, 0], [0.34, 0], [0.34, 0.1], [0.24, 0.32], [0, 0.32]], 14, 0.03), { at: [s * 1.76, y, 0], turn: [0, 0, -s * PI / 2] });
  const lie = new THREE.Matrix4().makeRotationX(PI / 2 + tilt).setPosition(0, y, 0), head = (g) => g.applyMatrix4(lie);
  c.add('paint', head(turned([[0, -1.55], [0.75, -1.5, 0.1], [1.05, -1.15, 0.1], [1.32, -0.95, 0.06], [1.32, 0.95], [1.5, 1.0, 0.03], [1.5, 1.45, 0.03], [1.34, 1.45], [1.3, 1.1]], 36))); for (const z of [-0.6, -0.36, -0.12]) c.add('dark', head(new THREE.TorusGeometry(1.325, 0.045, 5, 36).rotateX(PI / 2).translate(0, z, 0)));
  // the lens is thick in the middle and stepped
  c.add('shade', head(turned([[1.36, 1.05], [1.3, 1.16], [1.1, 1.24], [1.08, 1.16], [0.86, 1.3], [0.84, 1.22], [0.5, 1.4], [0, 1.46]], 36, 0)));
  for (let i = 0; i < 4; i++) { const bar = box(3.2, 0.14, 0.1, 0.03, 1); bar.translate(0, 1.42, 1.55); bar.rotateY(i * PI / 2); c.add('dark', head(bar)); const g = box(i % 2 ? 2.0 : 2.9, 0.05, 1.5, 0.02, 1), q = g.attributes.position; for (let k = 0; k < q.count; k++) q.setX(k, q.getX(k) * (1 - 0.14 * (q.getZ(k) + 0.75))); g.translate(0, 0, 0.78); g.rotateX(-1.0); g.translate(0, 0, 1.5); g.rotateY(i * PI / 2); g.translate(0, 1.45, 0); c.add('dark', head(g)); }
  return c.done();
}

export function factorylamp() {
  const c = new Piece({ ground: false }), side = curve([[2.32, -1.0], [2.28, -0.84], [2.1, -0.52], [1.78, -0.12], [1.32, 0.3], [0.86, 0.62], [0.56, 0.9]], 11);
  c.add('paint', turned([[2.36, -1.06], [2.4, -1.0], ...side.slice(1).map(([x, y]) => [x + 0.05, y + 0.05, 0]), [0.6, 1.25, 0.05], [0.5, 1.6, 0.08], [0.2, 1.75], [0, 1.75]], 44, 0.03)).add('shade', turned([...side.map(([x, y]) => [x, y, 0]), [0, 0.86]], 36));
  c.add('metal', turned([[0.58, 1.2], [0.66, 1.22], [0.66, 1.34], [0.58, 1.36]], 28, 0.02)).add('metal', turned([[0, 1.7], [0.24, 1.72], [0.2, 2.1, 0.05], [0, 2.15]], 16)).add('metal', new THREE.TorusGeometry(0.17, 0.045, 6, 18), { at: [0, 2.28, 0] });
  c.add('bulb', new THREE.SphereGeometry(0.42, 18, 14), { at: [0, -0.25, 0] }).add('metal', turned([[0, 0.1], [0.24, 0.1], [0.24, 0.8], [0, 0.8]], 14));
  // a cage, because things used to fly about
  for (let i = 0; i < 3; i++) { const a = i * PI / 3; c.add('metal', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => { const b = PI * k / 8; return V(cos(b) * 0.8 * cos(a), -0.1 - sin(b) * 1.05, cos(b) * 0.8 * sin(a)); })), 16, 0.025, 4)); }
  for (const [y, r] of [[-0.1, 0.8], [-0.72, 0.64]]) c.add('metal', new THREE.TorusGeometry(r, 0.025, 4, 28).rotateX(PI / 2), { at: [0, y, 0] });
  // a chain to hold it, the flex wound round
  for (let y = 2.5, i = 0; y < 11; y += 0.32, i++) c.add('metal', new THREE.TorusGeometry(0.11, 0.03, 3, 6), { at: [0, y, 0], turn: [0, i % 2 ? PI / 2 : 0, 0], scale: [0.72, 1.75, 1] });
  c.add('dark', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, i) => V(0.12 * cos(i * 1.9), 2.0 + i * 0.53, 0.12 * sin(i * 1.9)))), 36, 0.045, 4));
  return c.done();
}

// ---------- the bicycle, hung up by its top tube ----------
export const BIKE = [16.2, 9.4];
export function bicycle() {
  const c = new Piece({ ground: false }), z = 1.95, R = 3.35, y0 = -1.55, rear = [-4.95, y0], front = [4.95, y0], bb = [-0.95, y0 - 0.65], sa = 1.274, seat = [bb[0] - 5.5 * cos(sa), bb[1] + 5.5 * sin(sa)], top = [seat[0] + 0.12, seat[1] - 0.3];
  const headLow = [3.72, y0 + 3.95], headTop = [headLow[0] - 1.35 * cos(sa), headLow[1] + 1.35 * sin(sa)], P = ([x, y], d = 0) => [x, y, z + d], tube = (a, b, r, slot = 'paint', sides = 9, size) => c.add(slot, sweep([a, b], ring(r, sides), { up: [0, 0, 1], size }));
  const headAt = (t) => [headLow[0] + (headTop[0] - headLow[0]) * t, headLow[1] + (headTop[1] - headLow[1]) * t];
  tube(P(bb), P([seat[0] - 0.05, seat[1] + 0.15]), 0.15); tube(P(top), P(headAt(0.8)), 0.135); tube(P([bb[0], bb[1]]), P(headAt(0.18)), 0.165); tube(P([headLow[0] + 0.03, headLow[1] - 0.12]), P([headTop[0] - 0.03, headTop[1] + 0.12]), 0.2);
  for (const s of [-1, 1]) { tube(P([bb[0] - 0.25, bb[1]], s * 0.24), P(rear, s * 0.62), 0.09, 'paint', 7); tube(P([seat[0] + 0.08, seat[1] - 0.35], s * 0.16), P(rear, s * 0.62), 0.075, 'paint', 7); c.add('paint', sweep(new THREE.CatmullRomCurve3([P(headLow, s * 0.3), P([4.12, y0 + 2.6], s * 0.42), P([4.5, y0 + 1.1], s * 0.5), P(front, s * 0.52)].map((p) => V(...p))).getSpacedPoints(8), ring(0.1, 7), { up: [0, 0, 1], size: (t) => 1.1 - 0.4 * t })); }
  c.add('paint', box(0.5, 0.26, 0.95, 0.1, 2), { at: P([headLow[0] + 0.04, headLow[1] - 0.22]), turn: [0, 0, sa - PI / 2] }).add('paint', turned([[0, -0.36], [0.24, -0.36], [0.24, 0.36], [0, 0.36]], 14), { at: P(bb), turn: [PI / 2, 0, 0] });
  // wheels: tyre, rim, spokes that miss the middle, as they do
  for (const [x, y] of [rear, front]) {
    c.add('dark', new THREE.TorusGeometry(R, 0.135, 5, 48), { at: [x, y, z] }).add('metal', sweep(Array.from({ length: 48 }, (_, i) => [x + (R - 0.18) * cos(i / 48 * 2 * PI), y + (R - 0.18) * sin(i / 48 * 2 * PI), z]), ring(0.13, 4), { closed: true, up: [0, 0, 1] })).add('metal', turned([[0, -0.6], [0.05, -0.6], [0.05, -0.36], [0.2, -0.33], [0.2, -0.27], [0.09, -0.24], [0.09, 0.24], [0.2, 0.27], [0.2, 0.33], [0.05, 0.36], [0.05, 0.6], [0, 0.6]], 8, 0), { at: [x, y, z], turn: [PI / 2, 0, 0] });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 1.2 : -1.2); c.add('metal', sweep([[x + 0.18 * cos(b), y + 0.18 * sin(b), z + s * 0.3], [x + (R - 0.26) * cos(a), y + (R - 0.26) * sin(a), z]], ring(0.013, 3), { up: [0, 0, 1], caps: false })); }
  }
  // chain wheel, cranks, pedals, chain
  { const g = new THREE.RingGeometry(0.62, 0.86, 32, 1), d = 0.5; c.add('metal', g, { at: P(bb, d) }); for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5; c.add('metal', new THREE.BoxGeometry(0.7, 0.14, 0.05), { at: P([bb[0] + cos(a) * 0.36, bb[1] + sin(a) * 0.36], d), turn: [0, 0, a] }); }
    for (const [s, a] of [[1, -0.35], [-1, PI - 0.35]]) { const e = [bb[0] + 1.7 * cos(a), bb[1] + 1.7 * sin(a)]; c.add('metal', sweep([P(bb, s * 0.62), P(e, s * 0.72)], square(0.12, 0.24, 0.03), { up: [0, 0, 1], size: (t) => 1.15 - 0.3 * t })).add('metal', box(0.62, 0.14, 0.75, 0.04, 1), { at: P(e, s * 1.14) }); }
    c.add('dark', sweep([P([bb[0] + 0.05, bb[1] + 0.85], d), P([rear[0], rear[1] + 0.33], d)], square(0.05, 0.09, 0.01), { up: [0, 0, 1] })).add('dark', sweep([P([bb[0] - 0.05, bb[1] - 0.85], d), P([rear[0], rear[1] - 0.33], d)], square(0.05, 0.09, 0.01), { up: [0, 0, 1] })).add('dark', turned([[0, -0.03], [0.34, -0.03], [0.34, 0.03], [0, 0.03]], 18, 0), { at: P(rear, d), turn: [PI / 2, 0, 0] }); }
  // saddle and bars
  const up = [seat[0] - 1.05 * cos(sa), seat[1] + 1.05 * sin(sa)]; tube(P(seat), P(up), 0.12, 'metal');
  c.add('leather', pad(rounded(2.6, 1.42, [0.6, 0.18, 0.18, 0.6], 52, 2.2), 0.34, { r: 0.13, rb: 0.03, crown: 0.06, faces: 4, mids: 1, arc: 2, bend(p) { const t = clamp((p.x + 1.3) / 2.6); p.y *= 1 - 0.78 * clamp(t * 1.5) ** 1.2; p.z -= 0.3 * p.y * p.y + 0.12 * bump(t - 0.45, 0.25) - 0.1 * (1 - t); }, mark: (p, k) => [0.2, clamp(0.7 * bump(k.s - 1, 0.5) + 0.2)] }), { at: P([up[0] + 0.22, up[1] + 0.2]), turn: FLAT });
  const stem = [headTop[0] - 0.55 * cos(sa), headTop[1] + 0.55 * sin(sa)], bar = [stem[0] + 0.95, stem[1] + 0.12]; tube(P(headTop), P(stem), 0.11, 'metal'); tube(P(stem), P(bar), 0.115, 'metal'); c.add('metal', new THREE.SphereGeometry(0.15, 10, 8), { at: P(stem) }).add('metal', turned([[0, -0.16], [0.16, -0.16], [0.16, 0.16], [0, 0.16]], 12, 0.02), { at: P(bar), turn: [PI / 2, 0, 0] });
  c.add('metal', sweep([P(bar, -1.0), P(bar, 1.0)], ring(0.095, 8)));
  for (const s of [-1, 1]) c.add('leather', sweep(bends([P(bar, s * 0.95), P(bar, s * 1.62), P([bar[0] + 0.95, bar[1] + 0.02], s * 1.7), P([bar[0] + 0.78, bar[1] - 1.12], s * 1.74), P([bar[0] - 0.25, bar[1] - 1.18], s * 1.76)], 0.44, 4), ring(0.12, 7)), { mark: () => [0.1, 0.1] });
  // two pegs in the wall, below the top tube
  for (const x of [-1.2, 2.0]) { const y = top[1] + (headAt(0.8)[1] - top[1]) * ((x - top[0]) / (headAt(0.8)[0] - top[0])) - 0.26; c.add('dark', sweep(bends([[x, y, 0], [x, y, z + 0.3], [x, y + 0.42, z + 0.42]], 0.18, 3), ring(0.12, 8), { up: [1, 0, 0] })).add('dark', box(0.5, 1.1, 0.12, 0.05, 1), { at: [x, y, 0.06] }); c.solid(0.5, 1.1, 0.1, [x, y, 0.05]); }
  const all = c.done(); for (const g of Object.values(all)) { g.translate(0, 0.25, 0).scale(0.96, 0.96, 0.96); g.computeBoundingBox(); g.computeBoundingSphere(); } return all;
}

// ---------- what makes the noise ----------
export function speaker() {
  const c = new Piece(), W = 3.3, H = 6.4, D = 3.5, y0 = 4.4, f = D / 2;
  c.solid(W, H, D, [0, y0 + H / 2, 0], 0.08).solid(3.6, 0.2, 3.8, [0, 0.2, 0], 0.05);
  c.add('metal', box(3.5, 0.18, 3.7, 0.05, 2), { at: [0, 0.27, 0] }).add('metal', box(2.6, 0.14, 2.8, 0.04, 2), { at: [0, y0 - 0.12, 0] }); for (const s of [-1, 1]) { c.add('metal', turned([[0.24, 0.3], [0.24, y0 - 0.15]], 18, 0), { at: [s * 0.72, 0, -0.3] }); c.solid(0.48, 4, 0.48, [s * 0.72, 2.2, -0.3], 0.24); for (const z of [-1, 1]) c.add('brass', turned([[0, 0], [0.12, 0.18], [0.12, 0.42], [0, 0.44]], 10, 0.01), { at: [s * 1.5, 0, z * 1.6] }); }
  for (const s of [-1, 1]) for (const z of [-0.8, 0.8]) c.add('dark', turned([[0, 0], [0.14, 0], [0.14, 0.08], [0, 0.08]], 10, 0.01), { at: [s * 1.0, y0 - 0.06, z] });
  // the box goes round the front, which sits a little back
  for (const s of [-1, 1]) c.add('wood', box(0.24, H, D, 0.06, 2), { at: [s * (W / 2 - 0.12), y0 + H / 2, 0], axis: 1, seed: 0.35 + s * 0.12 }).add('wood', box(W - 0.44, 0.24, D, 0.06, 2), { at: [0, y0 + H / 2 + s * (H / 2 - 0.12), 0], seed: 0.6 + s * 0.1 });
  c.add('wood', box(W - 0.4, H - 0.4, 0.1, 0.02, 1), { at: [0, y0 + H / 2, -f + 0.1], axis: 1 }).add('dark', box(W - 0.44, H - 0.44, 0.14, 0.03, 1), { at: [0, y0 + H / 2, f - 0.2] });
  const face = f - 0.13, on = (y, x = 0) => ({ at: [x, y, face + 0.13], turn: [PI / 2, 0, 0] }), driver = (y, r, n, cap, x = 0) => {
    c.add('metal', turned([[r * 0.98, -0.02], [r * 0.98, 0.07], [r * 1.16, 0.07], [r * 1.18, -0.14]].reverse(), n, 0.02), on(y, x));
    c.add('dark', turned([[r, 0.03], [r * 0.95, 0.1, 0.05], [r * 0.86, 0.1, 0.05], [r * 0.82, 0.0]], n, 0.03), on(y, x)).add('cone', turned([[r * 0.83, 0.01], [r * 0.62, -0.03], [r * 0.34, -0.10], [0, -0.12]], n, 0), on(y, x));
    c.add(cap, turned([[r * 0.36, -0.1], [r * 0.3, 0.02, 0.05], [r * 0.16, 0.07], [0, 0.085]], 20, 0.02), on(y, x)); for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.5; c.add('brass', turned([[0.04, 0.06], [0.03, 0.085], [0, 0.09]], 8, 0), on(y + sin(a) * r * 1.08, x + cos(a) * r * 1.08)); }
  };
  driver(y0 + 1.72, 1.16, 40, 'cone'); driver(y0 + 3.95, 0.58, 28, 'cone');
  // the smallest is a dome in a shallow horn
  c.add('metal', turned([[0.52, -0.14], [0.5, 0.07], [0.42, 0.07], [0.2, 0.0]], 28, 0.02), on(y0 + 5.42)).add('brass', turned([[0.2, 0], [0.17, 0.07], [0.09, 0.12], [0, 0.135]], 20, 0.02), on(y0 + 5.42));
  c.add('dark', turned([[0.36, -0.14], [0.34, -0.04], [0.26, -0.03], [0.22, -0.09], [0, -0.1]], 20, 0.02), on(y0 + 5.35, 1.02)).add('brass', box(0.7, 0.13, 0.03, 0.01, 1), { at: [-0.95, y0 + 0.36, face + 0.02] });
  return c.done();
}
