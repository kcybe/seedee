// A house of the fifties: bent plywood, thin legs that lean, and lamps like stars.
import * as THREE from 'three';
import { Piece, V, box, larger, noise } from '../shape.js';
import { FLAT, bends, blade, bump, chance, clamp, grained, pad, pipe, piping, ring, rounded, sheet, sweep, turned } from './modern_shape.js';
const { PI, sin, cos, abs, max, min, exp } = Math;

// An arch of plywood that stands on its two ends.
const arch = (c, x, pts, half, seed) => { const s = sheet({ path: bends(pts, 1.1, 8), half, corner: [0.16, 0.16], thick: 0.26, nu: 4, gap: 1.2 }); grained(c, 'wood', s.face, { at: [x, 0, 0], seed }); c.add('woodedge', s.edge, { at: [x, 0, 0], axis: 2, seed }); };
const soft = (w, h, thick, seed, { crown = 0.3, n = 92, faces = 10, corners = 0.55, deep = 0.12 } = {}) => pad(rounded(w, h, [corners, corners, corners, corners], n, 2.5), thick, { r: thick * 0.42, crown, back: 0, belly: 0.04, faces, mids: 1, arc: 3, open: true, bend(p, k) {
  const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); p.z += f * (0.07 * noise(p.x * 0.7, p.y * 0.7, seed) * min(1, e * 4) - deep * bump(p.y - 0.2, h * 0.24) * bump(p.x, w * 0.24));
  for (const [x, y, a, l] of [[-w * 0.33, -h * 0.28, 0.9, 1], [w * 0.33, -h * 0.26, -0.9, 0.9], [-w * 0.3, h * 0.3, -0.7, 0.8], [w * 0.31, h * 0.3, 0.7, 0.7]]) { const u = (p.x - x) * cos(a) + (p.y - y) * sin(a), v = -(p.x - x) * sin(a) + (p.y - y) * cos(a) + 0.12 * noise(u * 1.4, x, seed); p.z -= f * 0.07 * l * bump(v, 0.16) * bump(u, 0.9) * min(1, e * 5); }
}, mark: (p, k) => { const e = 1 - min(1, k.s); return [clamp(0.22 + 0.6 * exp(-e * 4)), clamp(0.45 * bump(k.s - 1.1, 0.4) + 0.3 * bump(p.y, h * 0.3) * bump(p.x, w * 0.3))]; } });

// A long shell slung between two arches, which are its legs and its arms at once.
export function lounger() {
  const c = new Piece();
  c.solid(6, 0.8, 5.6, [0, 3.2, 0.6], 0.3, [0.13, 0, 0]).solid(6, 5.6, 0.8, [0, 5.6, -3.0], 0.3, [-0.42, 0, 0]); for (const s of [-1, 1]) c.solid(1, 0.3, 5, [s * 3.75, 5.2, 0], 0.1);
  for (const s of [-1, 1]) arch(c, s * 3.72, [[0, 0.13, 3.75], [0, 5.55, 2.75, 1.3], [0, 4.95, -2.75, 1.3], [0, 0.13, -4.3]], (t) => 0.42 + 0.2 * bump(t - 0.42, 0.2), 0.3 + s * 0.2);
  const line = bends([[0, 3.45, 3.75], [0, 3.62, 3.3, 0.5], [0, 2.72, -2.0, 1.7], [0, 8.4, -4.55, 5], [0, 9.0, -4.7]], 1, 9);
  const s = sheet({ path: line, half: (t) => 3.12 - 0.16 * bump(t - 0.45, 0.2), corner: [0.9, 1.3], thick: 0.24, nu: 10, gap: 0.8, cup: (u, t) => 0.34 * u * u * bump(t - 0.55, 0.34) });
  grained(c, 'wood', s.face, { seed: 0.7 }); c.add('woodedge', s.edge, { axis: 2, seed: 0.7 });
  // two rods carry it, one below its lip and one behind its back
  for (const [y, z] of [[3.32, 3.14], [4.05, -3.0]]) c.add('metal', pipe([[-3.75, y, z], [3.75, y, z]], 0.13, { sides: 10 }));
  const lay = (g, put) => { c.add('leather', g, put).add('cord', piping(g.userData.seam.front, 0.05, { out: 0.4, sides: 5 }), put); };
  lay(soft(5.6, 5.0, 0.95, 4), { at: [0, 3.86, 0.85], turn: [-PI / 2 + 0.17, 0, 0] });
  lay(soft(5.5, 4.3, 0.85, 8, { crown: 0.34 }), { at: [0, 5.5, -2.52], turn: [-0.42, 0, 0] });
  lay(soft(5.0, 1.75, 0.8, 12, { crown: 0.26, n: 80, faces: 8, corners: 0.6, deep: 0.05 }), { at: [0, 8.18, -3.68], turn: [-0.36, 0, 0] });
  return c.done();
}
export function footstool() {
  const c = new Piece(); c.solid(5.2, 0.7, 3.9, [0, 3.2, 0], 0.3);
  for (const s of [-1, 1]) arch(c, s * 1.75, [[0, 0.13, 2.15], [0, 2.6, 1.6, 0.8], [0, 2.6, -1.6, 0.8], [0, 0.13, -2.15]], () => 0.42, 0.3 + s * 0.2);
  const s = sheet({ path: Array.from({ length: 13 }, (_, i) => { const z = 2.1 - i * 0.35; return [z, 2.84 + 0.05 * z * z]; }), half: 2.75, corner: [0.8, 0.8], thick: 0.22, nu: 8, gap: 0.7, cup: (u) => 0.14 * u * u });
  c.add('wood', s.face, { seed: 0.7 }).add('woodedge', s.edge, { seed: 0.7 });
  const g = soft(5.0, 3.75, 0.85, 21, { n: 92, crown: 0.34 }), put = { at: [0, 3.42, 0], turn: FLAT }; c.add('leather', g, put).add('cord', piping(g.userData.seam.front, 0.05, { out: 0.4, sides: 5 }), put);
  return c.done();
}

// A top like a surfboard, and rods below it for the papers.
export function coffeetable() {
  const c = new Piece(), W = 13, D = 5.8, H = 4.1, n = 84, o = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI, x = cos(a), y = sin(a); return [W / 2 * Math.sign(x) * abs(x) ** 0.72, D / 2 * Math.sign(y) * abs(y) ** 0.72 * (1 - 0.10 * cos(a))]; });
  c.solid(W - 1.5, 0.36, D - 0.6, [0, H - 0.18, 0], 0.15);
  c.add('wood', pad(o, 0.42, { r: 0.06, rb: 0.34, faces: 2, mids: 1, arc: 5 }), { at: [0, H - 0.21, 0], turn: FLAT, seed: 0.44 });
  const y = 1.75;
  for (const x of [-1, 1]) {
    c.add('wood', box(0.4, 0.3, 3.3, 0.08, 2), { at: [x * 4.0, H - 0.52, 0], axis: 2, seed: 0.6 });
    for (const z of [-1, 1]) {
      const top = V(x * 4.0, H - 0.5, z * 1.4), foot = V(x * 5.1, 0, z * 2.25), at = (t) => top.clone().lerp(foot, t);
      c.add('wood', sweep([at(0), at(0.12), at(0.5), at(0.86)], ring(0.23, 14), { size: (t) => 1 - 0.42 * t }), { axis: 1, seed: 0.2 + z * 0.1 }).add('brass', sweep([at(0.86), foot], ring(0.138, 14), { size: (t) => 1 - 0.14 * t })); c.solid(0.35, 0.35, 0.35, [foot.x, 0.15, foot.z]);
    }
    const t = (H - 0.5 - y) / (H - 0.5); c.add('wood', sweep([[x * (4 + 1.1 * t), y, -(1.4 + 0.85 * t)], [x * (4 + 1.1 * t), y, 1.4 + 0.85 * t]], ring(0.13, 10)), { axis: 2, seed: 0.8 });
  }
  for (let i = 0; i < 8; i++) c.add('brass', sweep([[-4.62, y, -1.4 + i * 0.4], [4.62, y, -1.4 + i * 0.4]], ring(0.055, 6)));
  // two magazines left there
  c.add('discs', box(2.1, 0.07, 2.8, 0.015, 1), { at: [-1.7, y + 0.1, 0], turn: [0, 0.12, 0], ink: '#d9b04a' }).add('discs', box(2.1, 0.06, 2.8, 0.015, 1), { at: [-1.62, y + 0.17, 0.05], turn: [0, -0.1, 0], ink: '#2f5d6b' }); c.solid(2, 0.2, 2.6, [-1.65, y + 0.1, 0]);
  return c.done();
}

// Rods in all directions from one ball. Its middle is at nought.
export function starlamp() {
  const c = new Piece({ ground: false }), n = 16;
  c.add('brass', new THREE.SphereGeometry(0.62, 24, 16)).add('brass', turned([[0, 0.5], [0.16, 0.52], [0.16, 1.0], [0.06, 1.1], [0.06, 9.5]], 12)).add('brass', turned([[0, 6.9], [0.7, 6.95], [0.62, 7.12, 0.08], [0, 7.2]], 20)); c.solid(1.1, 1.1, 1.1, [0, 0, 0], 0.55);
  for (let i = 0; i < n; i++) {
    const v = 0.86 - 1.8 * (i + 0.5) / n, a = i * 2.39996 + 0.4, s = Math.sqrt(max(0, 1 - v * v)), way = V(cos(a) * s, v, sin(a) * s), L = i % 2 ? 3.15 : 2.45, at = (d) => way.clone().multiplyScalar(d), up = abs(v) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    c.add('brass', sweep([at(0.55), at(L - 0.2)], ring(0.045, 5), { up, caps: false })).add('dark', sweep([at(L - 0.42), at(L - 0.36), at(L - 0.1), at(L - 0.02)], ring(0.15, 8), { up, size: (t) => 0.55 + 0.55 * min(1, t * 2) }));
    c.add('bulb', new THREE.SphereGeometry(i % 2 ? 0.29 : 0.24, 12, 9), { at: at(L + 0.18).toArray() });
  }
  return c.done();
}

// Ten past ten, as in the window of the shop.
export const STAR = 6.6;
export function starclock() {
  const c = new Piece({ ground: false });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * PI, turn = [0, 0, -a], long = i % 3 ? 2.75 : 3.2, d = [sin(a), cos(a)];
    const w = 0.21, g = new THREE.BufferGeometry(), pts = [[0, 0.95, 0.03], [-w * 0.55, 1.1, 0.12], [0, 1.1, 0.2], [w * 0.55, 1.1, 0.12], [-w, long * 0.72, 0.12], [0, long * 0.72, 0.26], [w, long * 0.72, 0.12], [0, long, 0.12], [0, long * 0.72, 0.02], [0, 1.1, 0.02]].map((p) => V(...p)), tri = [[0, 2, 1], [0, 3, 2], [1, 5, 4], [1, 2, 5], [2, 6, 5], [2, 3, 6], [4, 5, 7], [5, 6, 7], [1, 4, 8], [1, 8, 9], [3, 8, 6], [3, 9, 8], [4, 7, 8], [6, 8, 7]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat().flatMap((k) => pts[k].toArray()), 3)); g.setIndex(tri.flat().map((_, k) => k)); g.computeVertexNormals(); c.add('wood', g, { turn, axis: 1, seed: (i * 0.29) % 1 });
    const b = a + PI / 12, far = 2.45; c.add('brass', sweep([[sin(b) * 0.9, cos(b) * 0.9, 0.13], [sin(b) * far, cos(b) * far, 0.13]], ring(0.032, 6), { up: [0, 0, 1] })).add('brass', new THREE.SphereGeometry(0.12, 10, 7), { at: [sin(b) * far, cos(b) * far, 0.13] }).add('brass', box(0.05, i % 3 ? 0.13 : 0.22, 0.03, 0.01, 1), { at: [d[0] * 0.83, d[1] * 0.83, 0.375], turn });
  }
  c.solid(2.1, 2.1, 0.3, [0, 0, 0.17], 0.1);
  c.add('brass', turned([[0, 0], [1.1, 0], [1.13, 0.34, 0.05], [1.02, 0.42, 0.04], [0.98, 0.35], [0, 0.35]], 48), { turn: [PI / 2, 0, 0] }).add('face', turned([[0, 0.34], [0.985, 0.34], [0.985, 0.36], [0, 0.36]], 40), { turn: [PI / 2, 0, 0] });
  for (const [a, l, w] of [[-0.97, 0.5, 0.075], [PI / 3, 0.74, 0.05]]) c.add('dark', box(w, l + 0.14, 0.03, 0.012, 1), { at: [sin(a) * (l / 2 - 0.07), cos(a) * (l / 2 - 0.07), 0.42], turn: [0, 0, -a] });
  c.add('brass', turned([[0, 0.38], [0.07, 0.38], [0.07, 0.47], [0, 0.48]], 12), { turn: [PI / 2, 0, 0] });
  return c.done();
}

export const ATOM = [16.4, 11.2];
export function atomrug(by = 1) {
  const c = new Piece(), [w, d] = larger(ATOM, by), n = 132, o = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI, x = cos(a), y = sin(a), e = 0.42; return [w / 2 * Math.sign(x) * abs(x) ** e, d / 2 * Math.sign(y) * abs(y) ** e]; });
  c.add('rug', pad(o, 0.36, { r: 0.24, rb: 0.02, faces: 5, mids: 1, arc: 3, open: true, bend(p, k) { if (k.side >= 0) p.z += 0.03 * noise(p.x * 0.4, p.y * 0.4, 2); } }), { at: [0, 0.19, 0], turn: FLAT, mark: () => [0, 0] });
  return c.done();
}

// Big leaves which shine, one above the other, in a pot that has a stand of its own.
export function rubberplant() {
  const c = new Piece(), r = chance(277), H = 3.5; c.solid(3.2, 2.9, 3.2, [0, 2.3, 0], 1.1).solid(3.2, 5, 3.2, [0, 8, 0], 1.6);
  c.add('body', turned([[0, 0.95], [1.32, 0.95], [1.5, 1.1, 0.12], [1.55, H, 0.04], [1.42, H, 0.04], [1.4, H - 0.4], [0, H - 0.4]], 44)).add('soil', turned([[1.41, H - 0.36], [0.8, H - 0.28], [0, H - 0.24]], 24));
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; c.add('wood', sweep([[cos(a) * 1.72, 2.6, sin(a) * 1.72], [cos(a) * 1.72, 1.2, sin(a) * 1.72], [cos(a) * 1.8, 0, sin(a) * 1.8]], ring(0.15, 10), { up: [1, 0, 0], size: (t) => 1 - 0.25 * t }), { axis: 1, seed: i * 0.2 }); }
  for (const a of [PI / 4, -PI / 4]) c.add('wood', box(3.4, 0.24, 0.24, 0.05, 1), { at: [0, a > 0 ? 0.82 : 0.8, 0], turn: [0, a, 0] });
  for (const [x, z, high, lean, from] of [[0.1, 0.1, 9.4, 0.5, 0.4], [-0.35, 0.25, 6.9, -0.9, 2.2], [0.3, -0.35, 5.2, 0.9, 4.0]]) {
    const line = new THREE.CatmullRomCurve3([V(x, H - 0.4, z), V(x + lean * 0.1, H + high * 0.35, z + 0.12), V(x + lean * 0.75, H - 0.4 + high * 0.75, z * 1.6), V(x + lean, H - 0.4 + high, z * 1.8)]); c.add('leaf', new THREE.TubeGeometry(line, 12, 0.085, 6)); const n = Math.round(high * 1.55);
    for (let i = 0; i < n; i++) {
      const t = 0.13 + 0.85 * (i + 0.5) / n, p = line.getPointAt(t), a = from + i * 2.39996 + 0.3 * r(), up = 0.42 + 0.6 * t ** 3 + 0.25 * (r() - 0.5), L = (3.0 - 0.95 * t) * (0.85 + 0.25 * r());
      c.add('leaf', sweep([p, p.clone().add(V(cos(a) * 0.34, 0.24, sin(a) * 0.34))], ring(0.045, 5), { caps: false }));
      c.add('leaf', blade({ long: L, wide: L * 0.56, n: 9, across: 2, droop: 0.42 - 0.2 * t, fold: 0.32, curl: 0.12, shape: (s) => min(1, s * 14) * sin(PI * min(1, 0.06 + 0.94 * s) ** 0.92) ** 0.62 * (s > 0.93 ? 0.55 : 1) }), { at: [p.x + cos(a) * 0.32, p.y + 0.22, p.z + sin(a) * 0.32], turn: [0, -a, up] });
    }
    const tip = line.getPointAt(1); c.add('bud', sweep([tip, tip.clone().add(V(0.04, 0.45, 0)), tip.clone().add(V(0.14, 0.95, 0.02))], ring(0.085, 6), { size: (t) => 1 - 0.9 * t }));
  }
  return c.done();
}
