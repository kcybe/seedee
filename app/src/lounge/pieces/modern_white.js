// The white studio: thin edges, soft corners, and nothing that isn't needed.
import * as THREE from 'three';
import { Piece, V, box, noise } from '../shape.js';
import { FLAT, bends, blade, books, bump, chance, clamp, curve, geometry, pad, pipe, piping, ring, rounded, sheet, square, sweep, turned } from './modern_shape.js';
const { PI, sin, cos, abs, max, min, exp } = Math;

// ---------- to work at ----------
export function desk() {
  const c = new Piece(), W = 14, D = 6.8, H = 7.3;
  c.solid(W, 0.3, D, [0, H - 0.15, 0], 0.1).solid(7.6, 0.85, 5.4, [2.7, H - 0.85, -0.2], 0.05);
  c.add('wood', pad(rounded(W, D, [0.28, 0.28, 0.28, 0.28], 72), 0.3, { r: 0.07, faces: 2, mids: 1, arc: 2 }), { at: [0, H - 0.15, 0], turn: FLAT });
  // two loops of square tube
  for (const s of [-1, 1]) { c.add('metal', sweep(bends([[s * 6.45, H - 0.42, 2.85], [s * 6.45, H - 0.42, -2.85], [s * 6.45, 0.13, -2.85], [s * 6.45, 0.13, 2.85]], 0.42, 5, true), square(0.26), { closed: true, up: [1, 0, 0] })); c.solid(0.26, 0.26, 6, [s * 6.45, 0.13, 0], 0.05).solid(0.26, H, 0.26, [s * 6.45, H / 2, 2.85], 0.05).solid(0.26, H, 0.26, [s * 6.45, H / 2, -2.85], 0.05); }
  c.add('metal', box(12.7, 0.26, 0.26, 0.04, 1), { at: [0, H - 0.42, -2.85] });
  // two flat drawers side by side; one opens them by the gap below
  c.add('wood', box(7.6, 0.8, 5.4, 0.03, 1), { at: [2.7, H - 0.76, -0.35] });
  for (const s of [-1, 1]) c.add('wood', box(3.74, 0.74, 0.22, 0.05, 2), { at: [2.7 + s * 1.9, H - 0.75, 2.5], seed: 0.4 });
  c.add('dark', box(7.5, 0.7, 0.05, 0.01, 1), { at: [2.7, H - 0.75, 2.36] });
  return c.done();
}

export function taskchair() {
  const c = new Piece();
  c.solid(4.8, 0.7, 4.7, [0, 4.35, 0.1], 0.3).solid(4.4, 5, 0.4, [0, 7.4, -2.45], 0.2, [-0.12, 0, 0]).solid(0.6, 3, 0.6, [0, 2.4, 0], 0.3).solid(5, 0.5, 5, [0, 0.8, 0], 0.25);
  // five feet, each on a pair of wheels
  c.add('frame', turned([[0, 0.66], [0.42, 0.66], [0.46, 1.18, 0.1], [0.3, 1.34], [0, 1.34]], 24));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * PI + 0.3, x = cos(a), z = sin(a), way = i * 1.7 + 0.4, at = [x * 2.85, 0.31, z * 2.85];
    c.add('frame', sweep([[x * 0.3, 1.0, z * 0.3], [x * 1.2, 1.04, z * 1.2], [x * 2.3, 0.9, z * 2.3], [x * 3.1, 0.76, z * 3.1]], square(0.46, 0.34, 0.1), { size: (t) => [1 - 0.42 * t, 1 - 0.35 * t] }));
    c.add('dark', box(0.2, 0.36, 0.3, 0.06, 1), { at: [at[0], 0.52, at[2]], turn: [0, -way, 0] });
    for (const s of [-1, 1]) c.add('dark', turned([[0, -0.08], [0.31, -0.08], [0.31, 0.08], [0, 0.08]], 12, 0.05), { at: [at[0] + cos(way) * s * 0.17, at[1], at[2] + sin(way) * s * 0.17], turn: [0, -way, PI / 2] });
  }
  c.add('metal', turned([[0.17, 1.3], [0.17, 2.7]], 14)).add('dark', turned([[0.27, 1.3], [0.27, 2.15], [0.17, 2.2]], 16));
  c.add('frame', box(1.9, 0.42, 2.3, 0.14, 2), { at: [0, 3.62, -0.3] }).add('dark', turned([[0.24, 2.65], [0.24, 3.5]], 14)).add('metal', pipe([[0.8, 3.55, 0.2], [2.1, 3.5, 0.25]], 0.06, { sides: 6 })).add('dark', box(0.6, 0.1, 0.26, 0.04, 1), { at: [2.2, 3.5, 0.26] });
  // the seat falls away in front, so that nothing presses under the knees
  {
    const fall = (p) => { const f = clamp((-p.y - 0.9) / 1.5); p.z += -0.62 * f * f + 0.10 * (p.x / 2.4) ** 2; };
    c.add('cloth', pad(rounded(4.85, 4.75, [1.25, 1.25, 0.95, 0.95], 84, 2.4), 0.62, { r: 0.26, rb: 0.1, crown: 0.12, back: 0, open: true, faces: 9, mids: 1, arc: 3, bend(p, k) { fall(p); if (k.side > 0) p.z -= 0.05 * bump(p.y - 0.4, 1.4); }, mark: (p, k) => [0.12 + 0.3 * exp(-(1 - min(1, k.s)) * 9), 0] }), { at: [0, 4.42, 0.15], turn: FLAT });
    c.add('frame', pad(rounded(4.7, 4.6, [1.2, 1.2, 0.95, 0.95], 72, 2.4), 0.2, { r: 0.1, faces: 3, mids: 1, arc: 2, bend: fall }), { at: [0, 4.05, 0.15], turn: FLAT });
  }
  // the back holds the small of it, and comes round a little
  const back = (p) => { p.z += 0.055 * p.x * p.x + 0.26 * bump(p.y + 1.35, 1.25) - 0.035 * max(0, p.y) ** 2; }, put = { at: [0, 7.55, -2.5], turn: [-0.10, 0, 0] };
  c.add('cloth', pad(rounded(4.5, 5.0, [0.85, 0.85, 1.05, 1.05], 84, 2.5), 0.4, { r: 0.17, rb: 0.06, crown: 0.06, back: 0, open: true, faces: 10, mids: 1, arc: 3, bend: back, mark: (p, k) => [0.1 + 0.3 * exp(-(1 - min(1, k.s)) * 9), 0] }), put);
  c.add('frame', pad(rounded(4.62, 5.12, [0.9, 0.9, 1.1, 1.1], 80, 2.5), 0.16, { r: 0.07, faces: 6, mids: 1, arc: 2, bend: back }), { at: [0, 7.52, -2.74], turn: put.turn });
  c.add('frame', sweep(bends([[0, 3.6, -0.9], [0, 3.62, -3.15], [0, 7.2, -3.0]], 0.8, 7), square(0.9, 0.26, 0.09), { up: [0, 1, 0], size: (t) => [1 - 0.35 * t, 1] }));
  for (const s of [-1, 1]) {
    c.add('frame', sweep(bends([[s * 0.8, 3.68, -0.3], [s * 2.85, 3.68, -0.3], [s * 3.0, 6.25, -0.35]], 0.55, 6), square(0.24, 0.62, 0.08), { up: [0, 0, 1] }));
    c.add('dark', pad(rounded(0.88, 2.7, [0.42, 0.42, 0.42, 0.42], 40), 0.26, { r: 0.1, faces: 3, mids: 1, arc: 2, crown: 0.02 }), { at: [s * 3.0, 6.36, -0.1], turn: FLAT }); c.solid(0.9, 0.3, 2.7, [s * 3, 6.36, -0.1], 0.1);
  }
  return c.done();
}

// One piece, seat and back, on four round legs.
export function shellchair() {
  const c = new Piece();
  c.solid(4.4, 0.4, 4.2, [0, 4.2, 0.1], 0.2).solid(4.2, 4, 0.4, [0, 6.5, -2.35], 0.2, [-0.2, 0, 0]);
  const line = new THREE.CatmullRomCurve3([[2.38, 4.05], [2.05, 4.28], [1.3, 4.36], [0.1, 4.2], [-0.95, 4.16], [-1.75, 4.6], [-2.18, 5.5], [-2.5, 6.6], [-2.82, 7.9], [-2.98, 8.5]].map(([z, y]) => V(0, y, z))).getSpacedPoints(26);
  const s_ = sheet({ path: line, nu: 12, gap: 0.5, thick: 0.13, corner: [1.35, 1.75], half: (s) => 2.4 - 0.34 * bump(s - 0.55, 0.24) - 0.1 * clamp((s - 0.6) * 2.5), cup: (u, s) => { const a = abs(u); return 0.58 * a ** 2.6 * (0.55 + 0.9 * bump(s - 0.52, 0.22)) + 0.10 * a ** 8; } });
  c.add('shell', s_.face).add('shell', s_.edge);
  // the legs meet under a plate, and thin steel holds them apart
  c.add('metal', box(2.3, 0.1, 2.1, 0.04, 1), { at: [0, 4.0, -0.2] });
  const top = (x, z) => [x * 1.0, 3.98, -0.2 + z * 0.9], foot = (x, z) => [x * 2.25, 0, z > 0 ? 1.95 : -2.35], on = (x, z, t) => top(x, z).map((v, i) => v + (foot(x, z)[i] - v) * t);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { c.add('wood', sweep([top(x, z), on(x, z, 0.25), on(x, z, 0.6), on(x, z, 0.985)], ring(0.17, 12), { size: (t) => 0.86 + 0.24 * sin(PI * min(1, t * 1.15) ** 0.8) - 0.15 * t }), { axis: 1 }).add('dark', sweep([on(x, z, 0.985), foot(x, z)], ring(0.13, 10))).add('metal', sweep([on(x, z, 0.02), on(x, z, 0.09)], ring(0.185, 12))); c.solid(0.3, 0.3, 0.3, foot(x, z)); }
  for (const x of [-1, 1]) c.add('metal', pipe([on(x, 1, 0.42), on(x, -1, 0.42)], 0.045, { sides: 6 })).add('metal', pipe([on(x, 1, 0.42), on(-x, -1, 0.42)], 0.045, { sides: 6 }));
  return c.done();
}

// Three blocks pushed together: one has no back, so one can lie on it or sit there from either side.
export function modular() {
  const c = new Piece(), w = 6.5, D = 8.6;
  c.solid(w * 3, 2.5, D, [0, 2.0, 0], 0.5).solid(w * 2, 3.2, 2.1, [w / 2, 4.9, -3.15], 0.7).solid(1.7, 1.9, 6.4, [w * 1.5 - 0.95, 4.1, 1.0], 0.6);
  for (let i = -1; i <= 1; i++) {
    const sat = [0.5, 1, 0.8][i + 1];
    const g = pad(rounded(w - 0.05, D, [0.95, 0.95, 0.95, 0.95], 72, 2.3), 2.75, { r: 0.55, rb: 0.25, crown: 0.22, back: 0, belly: 0.07, faces: 10, mids: 3, arc: 4, open: true, bend(p, k) { const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); p.z += f * (0.09 * noise(p.x * 0.5 + i * 5, p.y * 0.5, 2) * min(1, e * 4) - 0.16 * sat * bump(p.y + 1.1, 2) * bump(p.x - i * 0.3, 1.9)); if (k.s > 1) { p.x += 0.03 * noise(p.y * 0.8, p.z, i); p.y += 0.03 * noise(p.x * 0.8, p.z, i + 7); } }, mark: (p, k) => [0.1 + 0.3 * exp(-(1 - min(1, k.s)) * 6), 0] });
    const put = { at: [i * w, 2.05, 0], turn: FLAT }; c.add('cloth', g, put).add('cord', piping(g.userData.seam.front, 0.06, { out: 0.6, sides: 5 }), put);
  }
  for (const i of [0, 1]) {
    const g = pad(rounded(w - 0.12, 2.15, [0.72, 0.72, 0.85, 0.85], 64, 2.1), 3.3, { r: 0.5, rb: 0.2, crown: 0.16, belly: 0.10, faces: 5, mids: 3, arc: 4, open: true, bend(p, k) { const up = clamp((p.z + 1.6) / 3.2); p.y -= 0.34 * up; p.z += up * (0.07 * noise(p.x * 0.6, i * 5, 3) - 0.10 * bump(p.x, 1.8)); if (k.s > 1) p.y += 0.04 * noise(p.x * 0.7, p.z * 0.7, i); }, mark: (p, k) => [0.12 + 0.25 * exp(-abs(1 - k.s) * 4), 0] });
    c.add('cloth', g, { at: [i * w, 4.95, -3.12], turn: [-PI / 2, 0, 0] });
  }
  { // a low arm at one end
    const g = pad(rounded(1.8, 6.3, [0.68, 0.68, 0.68, 0.68], 52, 2.1), 2.0, { r: 0.46, rb: 0.2, crown: 0.10, belly: 0.06, faces: 5, mids: 2, arc: 4, open: true, bend(p) { p.z += 0.05 * noise(p.y * 0.5, 1, 1) * clamp(p.z); }, mark: (p, k) => [0.12 + 0.25 * exp(-abs(1 - k.s) * 4), 0] });
    c.add('cloth', g, { at: [w * 1.5 - 0.98, 4.2, 1.1], turn: FLAT });
  }
  const g = pad(rounded(3.9, 3.9, [0.4, 0.4, 0.4, 0.4], 60, 2.6), 0.45, { r: 0.2, crown: 0.72, back: 0.6, faces: 8, mids: 1, arc: 2, bend(p, k) { const e = 1 - min(1, k.s); p.z += k.side * 0.12 * noise(p.x, p.y, 3) * min(1, e * 4); const a = 1 - 0.07 * (1 - (p.x / 1.95) ** 2), b = 1 - 0.07 * (1 - (p.y / 1.95) ** 2); p.y *= a; p.x *= b; }, mark: () => [0.35, 0] });
  c.add('pillow', g, { at: [1.2, 5.35, -1.0], turn: [-0.42, 0.2, 0.05] });
  c.add('dark', box(w * 3 - 1.2, 0.8, D - 1.2, 0.05, 1), { at: [0, 0.42, 0] });
  return c.done();
}

// ---------- on the wall ----------
export const SHELF = [11, 5.4];
export function wallshelf() {
  const c = new Piece({ ground: false }), t = 0.16, d = 2.2, r = chance(17);
  // two folded sheets which hold on to each other
  const plank = (w, x, y) => { c.add('wood', box(w, t, d, 0.03, 2), { at: [x, y, d / 2 + 0.02] }).add('wood', box(w, 0.62, 0.1, 0.03, 1), { at: [x, y + 0.3, 0.07] }); c.solid(w, t, d, [x, y, d / 2], 0.05); };
  plank(10.8, 0, -2.45); plank(7.0, 1.9, 0.35);
  for (const x of [-1.52, 2.6]) { c.add('wood', box(t, 2.7, d - 0.02, 0.03, 1), { at: [x, -1.05, d / 2 + 0.02], axis: 1 }); c.solid(t, 2.7, d, [x, -1.05, d / 2], 0.05); }
  const put = (g, o) => c.add('discs', g, o);
  books(put, { from: -1.4, to: 1.0, y: -2.37, z: 0.95, tall: 1.9, deep: 1.45, inks: ['#e9e6df', '#c7ccd0', '#2f3338', '#d9d4c8', '#e4683c', '#f2f0ea', '#9aa5a8'], seed: 21 }); c.solid(2.2, 1.7, 1.4, [-0.2, -1.5, 0.95], 0.05);
  put(box(1.75, 0.22, 1.35, 0.02, 1), { at: [-3.6, -2.26, 1.1], turn: [0, 0.1, 0], ink: '#e8e5de' }).add('discs', box(1.6, 0.17, 1.25, 0.02, 1), { at: [-3.62, -2.06, 1.1], turn: [0, -0.06, 0], ink: '#3a3f45' });
  c.add('clay', new THREE.SphereGeometry(0.5, 24, 16), { at: [-3.6, -1.48, 1.1] }); c.solid(1, 1, 1, [-3.6, -1.48, 1.1], 0.5).solid(1.7, 0.4, 1.3, [-3.6, -2.15, 1.1]);
  put(box(1.6, 1.0, 1.4, 0.04, 2), { at: [4.0, -1.86, 1.05], ink: '#c9cdcf' }); c.solid(1.6, 1, 1.4, [4, -1.86, 1.05]);
  // a bottle, and a plant that has begun to climb down
  c.add('clay', turned([[0, 0], ...curve([[0.4, 0], [0.56, 0.35], [0.5, 0.8], [0.2, 1.15], [0.13, 1.7]], 10), [0.17, 1.76], [0.1, 1.76], [0.08, 1.5]], 24), { at: [3.6, 0.43, 1.1] });
  const px = -0.4, py = 0.43; c.add('clay', turned([[0, 0], [0.5, 0], [0.62, 0.95], [0.56, 0.95], [0.52, 0.8], [0, 0.8]], 28), { at: [px, py, 1.15] }); c.solid(1.2, 0.95, 1.2, [px, py + 0.45, 1.15], 0.5);
  for (let v = 0; v < 6; v++) {
    const a = v * 0.7 - 0.15, down = [1.3, 0.2, 2.5, 0.4, 1.9, 0.5][v], out = 0.75 + 0.35 * r(), x = cos(a) * out, z = max(-0.2, sin(a) * out), vine = [V(px + cos(a) * 0.2, py + 0.8, 1.15 + sin(a) * 0.2), V(px + x * 0.75, py + 1.25, 1.15 + z * 0.75), V(px + x, py + 0.9 - down * 0.3, 1.15 + z), V(px + x * 1.05 - 0.12, py + 0.6 - down, 1.15 + z * 1.02)], line = new THREE.CatmullRomCurve3(vine);
    c.add('leaf', new THREE.TubeGeometry(line, 7, 0.024, 4)); const n = 3 + Math.round(down * 1.7);
    for (let i = 0; i < n; i++) { const p = line.getPointAt((i + 1) / n), w = a + (i % 2 ? 1 : -1) * 0.9 + (r() - 0.5) * 0.5, L = 0.62 + 0.24 * r(); c.add('leaf', blade({ long: L, wide: L * 0.78, n: 5, across: 1, droop: 0.7, fold: 0.3, shape: (t) => sin(PI * (0.22 + 0.78 * t)) ** 0.9 }), { at: [p.x, p.y, max(0.35, p.z)], turn: [0, -w, 0.1 + 0.4 * r()] }); }
  }
  return c.done();
}

// ---------- light ----------
export const ARC = [8.6, 0, 1.9]; // how far out its shade hangs, and how big it is
export function arclamp() {
  const c = new Piece(), [x] = ARC, y = 13.2;
  c.solid(3.2, 1.1, 3.2, [0, 0.55, 0], 0.3);
  c.add('stone', turned([[0, 0], [1.55, 0], [1.55, 1.15, 0.08], [0, 1.15]], 56));
  c.add('metal', turned([[0.3, 1.14], [0.3, 1.5], [0.17, 1.6]], 20));
  const line = new THREE.CatmullRomCurve3([[0, 1.2], [0.02, 5], [0.38, 9.4], [1.7, 13.4], [4.1, 16.0], [6.7, 16.7], [8.1, 16.2], [x - 0.02, 15.5], [x, 14.9]].map(([a, b]) => V(a, b, 0))), P = line.getSpacedPoints(60);
  // it is pushed together out of three lengths
  for (const [a, b, r] of [[0, 25, 0.155], [24, 45, 0.125], [44, 60, 0.095]]) c.add('metal', sweep(P.slice(a, b + 1).map((p) => p.clone()), ring(r, 10)));
  for (const [i, r] of [[24, 0.2], [44, 0.165]]) c.add('metal', sweep([P[i], P[i].clone().lerp(P[i + 1], 0.8)], ring(r, 12)));
  const dome = (r) => Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 1.5; return [r * cos(a), r * 0.92 * sin(a), 0]; });
  c.add('metal', turned(dome(1.9), 48), { at: [x, y - 0.55, 0] });
  c.add('shade', turned(dome(1.86).map(([a, b]) => [a, b - 0.02, 0]), 40), { at: [x, y - 0.55, 0] }).add('metal', new THREE.TorusGeometry(1.88, 0.035, 5, 48).rotateX(PI / 2), { at: [x, y - 0.55, 0] });
  c.add('metal', turned([[0, 0], [0.32, 0], [0.32, 0.4, 0.06], [0.14, 0.62], [0.1, 0.85], [0, 0.85]].map(([a, b, e]) => [a, b + 1.62, e]), 20), { at: [x, y - 0.55, 0] });
  c.add('bulb', new THREE.SphereGeometry(0.42, 16, 12), { at: [x, y - 0.05, 0] });
  return c.done();
}

// ---------- to look at ----------
// A ring of plaster that turns over once on its way round, on a block.
export function plinth() {
  const c = new Piece(), H = 7.4, w = 3.2; c.solid(w, H, w, [0, H / 2, 0], 0.05).solid(2.9, 2.9, 0.8, [0, H + 1.75, 0], 0.4);
  c.add('body', box(w, H - 0.25, w, 0.035, 2), { at: [0, H / 2 + 0.125, 0] }).add('dark', box(w - 0.4, 0.3, w - 0.4, 0.01, 1), { at: [0, 0.15, 0] });
  const n = 84, m = 16, pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI, R = 1.18 + 0.06 * cos(a * 2), turn = a / 2 + 0.6, wide = 0.62 + 0.13 * cos(a + 0.7), thin = 0.24 + 0.05 * sin(a);
    for (let j = 0; j < m; j++) { const b = (j / m) * 2 * PI, u = wide * cos(b), v = thin * sin(b), p = u * cos(turn) - v * sin(turn), q = u * sin(turn) + v * cos(turn); pos.push((R + p) * sin(a), 1.66 - (R + p) * cos(a) * 0.98, q); }
    if (i) for (let j = 0; j < m; j++) { const e = (i - 1) * m + j, f = (i - 1) * m + ((j + 1) % m); idx.push(e, e + m, f, f, e + m, f + m); }
  }
  const g = geometry(pos, idx), N = g.attributes.normal; for (let j = 0; j < m; j++) { const k = n * m + j, o = (j + m / 2) % m, v = V().fromBufferAttribute(N, k).add(V().fromBufferAttribute(N, o)).normalize(); N.setXYZ(k, v.x, v.y, v.z); N.setXYZ(o, v.x, v.y, v.z); }
  c.add('object', g, { at: [0, H, 0], turn: [0, 0.5, 0] });
  return c.done();
}

export const SCREEN = [3.3, 4.6]; // the picture is in its upper half, because a print is laid on around the middle of a piece
export function laptop() {
  const c = new Piece(), w = 3.3, d = 2.25, lean = 0.3; c.solid(w, 0.16, d, [0, 0.1, 0.2], 0.05).solid(w, 2.15, 0.1, [0, 1.2, -1.25], 0.04, [-lean, 0, 0]);
  c.add('metal', pad(rounded(w, d, [0.18, 0.18, 0.18, 0.18], 56), 0.15, { r: 0.05, faces: 2, mids: 1, arc: 2 }), { at: [0, 0.1, 0.2], turn: FLAT });
  c.add('dark', box(2.86, 0.02, 1.08, 0.008, 1), { at: [0, 0.172, -0.16] });
  for (let row = 0; row < 5; row++) { const keys = row === 4 ? [0.2, 0.2, 0.2, 1.1, 0.2, 0.2, 0.2] : Array(13).fill(0.178); let x = -1.4; const gap = (2.8 - keys.reduce((a, b) => a + b, 0)) / (keys.length - 1); for (const k of keys) { c.add('keys', new THREE.BoxGeometry(k, 0.025, 0.168), { at: [x + k / 2, 0.19, -0.58 + row * 0.21] }); x += k + gap; } }
  c.add('keys', box(1.15, 0.012, 0.68, 0.005, 1), { at: [0, 0.175, 0.88] });
  const up = { at: [0, 0.18 + 1.05 * cos(lean), -0.95 - 1.05 * sin(lean)], turn: [-lean, 0, 0] };
  c.add('metal', pad(rounded(w, 2.12, [0.1, 0.1, 0.18, 0.18], 56), 0.1, { r: 0.045, faces: 2, mids: 1, arc: 2 }), up);
  const at = V(0, 0, 0.056).applyEuler(new THREE.Euler(-lean, 0, 0)); c.add('dark', box(w - 0.08, 2.03, 0.012, 0.005, 1), { at: up.at.map((v, i) => v + at.getComponent(i)), turn: up.turn });
  const on = V(0, 0.02, 0.066).applyEuler(new THREE.Euler(-lean, 0, 0)); c.add('print', new THREE.PlaneGeometry(w - 0.3, 1.8), { at: up.at.map((v, i) => v + on.getComponent(i)), turn: up.turn, mark: () => [0, 0] });
  return c.done();
}
