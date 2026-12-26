// Boho: cane, wool, clay, and everything that grows.
import * as THREE from 'three';
import { Piece, V, cord, ellipse, lathe, noise, pad, rounded } from '../shape.js';
import { FLAT, STEM, between, board, bow, brick, bump, chance, clamp, drawn, leaf, limb, mat, mix, pot, sawn, spread, tipped } from './loud_kit.js';
import { HANGING, KILIM } from './loud_prints.js';
const { PI, sin, cos, abs, max, min, exp, hypot, sqrt } = Math;
const soft = (k, a = 0.12) => [clamp(a + 0.55 * exp(-(1 - min(1, k.s)) * 5)), 0];

// A surface from a function of two numbers between 0 and 1, seen from both sides.
function sheetOf(f, nu, nv) { const pos = [], idx = []; for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { pos.push(...f(j / nu, i / nv)); if (i && j) { const a = (i - 1) * (nu + 1) + j - 1, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const along = (f, n) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// The chair with a tail like a peacock's.
export function peacock() {
  const c = new Piece(), y0 = 4.35, base = [0, 0.1], hoop = (b) => [4.95 * sin(b), 4.95 + 4.75 * cos(b)], F = (u, v) => [u, y0 + v, -2.65 - 0.2 * v + 0.052 * u * u], P = (b, q) => { const [x, y] = hoop(b); return F(base[0] + (x - base[0]) * q, base[1] + (y - base[1]) * q); }, B = 2.78;
  c.solid(5.6, 0.5, 5.6, [0, y0 - 0.2, 0.3], 0.24).solid(3.4, 3.6, 3.4, [0, 1.9, 0.3], 1.2);
  // the hoop: two canes wound together
  c.add('cane', cord(along((t) => P(mix(-B, B, t), 1), 40), 0.17, 6, 56)).add('cane', cord(along((t) => P(mix(-B, B, t), 0.945), 40), 0.09, 5, 48));
  for (let i = 0; i < 27; i++) { const b = mix(-B, B, (i + 0.5) / 27); c.add('cane', cord([P(b, 0.42), P(b, 0.7), P(b, 0.99)], 0.048, 4, 3)); }
  for (const q of [0.56, 0.78]) c.add('cane', cord(along((t) => P(mix(-B, B, t), q), 24), 0.065, 4, 36));
  // the scallops between the rings, and the close weave in the middle
  for (const [lo, hi, n] of [[0.57, 0.68, 11], [0.79, 0.92, 15]]) c.add('cane', cord(along((t) => { const w = abs(sin(t * n * PI)); return P(mix(-B, B, t), lo + (hi - lo) * w ** 0.7); }, n * 10), 0.05, 3, n * 10));
  c.add('weave', sheetOf((u, v) => P(mix(-B, B, u), 0.04 + 0.42 * v), 26, 6)).add('cane', cord(along((t) => P(mix(-B, B, t), 0.46), 20), 0.1, 5, 30));
  // arms that come forward out of the hoop and go down to the front of the seat
  for (const s of [-1, 1]) {
    const from = P(s * 1.98, 1), arm = [from, [s * 4.75, y0 + 3.2, -0.6], [s * 4.35, y0 + 2.85, 1.4], [s * 3.25, y0 + 1.5, 2.65], [s * 2.12, y0 - 0.08, 2.5]], curve = new THREE.CatmullRomCurve3(arm.map((p) => V(...p)));
    c.add('cane', cord(arm, 0.17, 6, 18)); for (let i = 0; i < 8; i++) { const p = curve.getPointAt(0.04 + 0.86 * (i / 7)), a = mix(2.6, 0.7, i / 7); c.add('cane', cord([p.toArray(), [s * 3.05 * sin(a) + s * 0.25, y0 + min(0.7, 0.3 * (p.y - y0)), 0.3 + 3.05 * cos(a)], [s * 3.05 * sin(a), y0, 0.3 + 3.05 * cos(a)]], 0.05, 4, 4)); }
  }
  // the seat, and below it a waist
  c.add('weave', lathe([[0, y0 - 0.02], [3.05, y0 - 0.02]], 32), { at: [0, 0, 0.3] }).add('cane', new THREE.TorusGeometry(3.08, 0.17, 6, 36).rotateX(PI / 2), { at: [0, y0 - 0.05, 0.3] });
  c.add('weave', lathe(new THREE.SplineCurve([[2.85, 0.1], [2.55, 0.8], [1.75, 1.9], [1.7, 2.5], [2.3, 3.5], [2.95, y0 - 0.15]].map((p) => new THREE.Vector2(...p))).getPoints(14).map((p) => [p.x, p.y]), 34), { at: [0, 0, 0.3] });
  for (const [r, y, w] of [[2.88, 0.14, 0.15], [1.76, 2.2, 0.13], [2.42, 0.95, 0.07], [2.36, 3.5, 0.07]]) c.add('cane', new THREE.TorusGeometry(r, w, 5, 30).rotateX(PI / 2), { at: [0, y, 0.3] });
  c.add('cloth', pad(ellipse(2.85, 2.8, 56), 0.9, { r: 0.4, crown: 0.3, open: true, faces: 9, mids: 1, arc: 4, bend(p, k) { if (k.side > 0) p.z += drawn(k, 30, 0.05, 4) - 0.3 * bump(hypot(p.x, p.y), 0.35); }, mark: (p, k) => soft(k) }), { at: [0, y0 + 0.4, 0.35], turn: FLAT });
  return c.done();
}

// Half an egg of cane, on a rope from the ceiling. It is measured from the floor.
export const CEILING = 25;
export function hangingchair() {
  const c = new Piece(), mid = [0, 8.4, 0], R = [4.15, 5.3, 3.9], reach = (f) => { const t = clamp((f + 0.9) / 0.95); return mix(PI, 1.72, t * (1.6 - 0.2 * t - 0.4 * t * t)) - 0.35 * clamp((f - 0.5) / 1.0); }, P = (u, f) => { const b = u * reach(f); return [mid[0] + R[0] * cos(f) * sin(b) * (1 - 0.12 * sin(f)), mid[1] + R[1] * sin(f), mid[2] - R[2] * cos(f) * cos(b) * (1 - 0.12 * sin(f))]; };
  c.solid(4.6, 1.2, 4.2, [0, 4.4, 0], 0.5);
  for (let i = 1; i < 20; i++) { const u = (i / 20) * 2 - 1; c.add('cane', cord(along((t) => P(u, mix(-1.35, 1.5, t)), 12), 0.055, 4, 13)); }
  for (let k = 0; k < 13; k++) { const f = -1.25 + k * 0.2; c.add('cane', cord(along((t) => P(t * 2 - 1, f), 22), k % 4 === 2 ? 0.075 : 0.05, 4, 26)); }
  for (const s of [-1, 1]) c.add('cane', cord(along((t) => P(s, mix(-0.9, 1.5, t)), 14), 0.17, 6, 20)); c.add('cane', cord(along((t) => P(t * 2 - 1, -0.9), 30), 0.13, 5, 36));
  c.add('weave', lathe(along((t) => { const f = mix(-PI / 2, -0.92, t); return [R[0] * cos(f) * (1 - 0.12 * sin(f)), R[1] * sin(f)]; }, 6), 32), { at: mid, scale: [1, 1, R[2] / R[0]] });
  // the knot it hangs by, the rope, and the hook
  const top = mid[1] + R[1]; c.add('rope', limb([[0, top - 0.25, 0], [0, top + 0.2, 0], [0, top + 0.9, 0], [0, top + 1.3, 0]], (t) => 0.27 * tipped(t, 0.2) * (1 + 0.1 * sin(t * 40)), { n: 14, m: 9 })).add('rope', cord([[0, top + 1, 0], [0, 18, 0], [0, CEILING - 0.4, 0]], 0.12, 7, 2)).add('metal', new THREE.TorusGeometry(0.28, 0.06, 6, 16), { at: [0, CEILING - 0.35, 0] }).add('metal', lathe([[0.42, 0], [0.4, -0.08], [0, -0.1]].reverse(), 18), { at: [0, CEILING, 0] });
  c.add('cloth', pad(ellipse(3.15, 2.95, 60), 1.3, { r: 0.55, crown: 0.4, open: true, faces: 10, mids: 1, arc: 4, bend(p, k) { if (k.side > 0) p.z += drawn(k, 32, 0.06, 4) - 0.2 * bump(p.x, 1.3) * bump(p.y, 1.3) + 0.07 * noise(p.x * 0.6, p.y * 0.6, 2); }, mark: (p, k) => soft(k) }), { at: [0, mid[1] - 3.55, 0.1], turn: FLAT });
  c.add('cloth', pad(rounded(4.7, 3.9, [1.3, 1.3, 1.6, 1.6], 66, 2.2), 0.9, { r: 0.42, crown: 0.5, open: true, faces: 9, mids: 1, arc: 3, bend(p, k) { p.z += 0.085 * p.x * p.x + (k.side > 0 ? drawn(k, 26, 0.07, 8) : 0); }, mark: (p, k) => soft(k) }), { at: [0, mid[1] - 1.05, -2.5], turn: [-0.2, 0, 0] });
  return c.done();
}

export function kilim() {
  const c = new Piece(), [w, d] = KILIM.sheet, [a, b] = KILIM.top, r = chance(61);
  c.add('rug', mat(rounded(w, d, [0.1, 0.1, 0.1, 0.1], 120), 0.13), { at: [0, 0.075, 0], turn: FLAT });
  c.add('rug', mat(rounded(a, b, [0.08, 0.08, 0.08, 0.08], 120), 0.11, { mark: () => [0, 0] }), { at: [0, 0.185, 0], turn: [-PI / 2, 0, -KILIM.turn] });
  const X = cos(KILIM.turn), Z = sin(KILIM.turn); for (const s of [-1, 1]) for (let z = -b / 2 + 0.12; z < b / 2 - 0.05; z += 0.25) { const l = 0.62 + 0.2 * r(), q = (r() - 0.5) * 0.26, at = (x, v, y) => [x * X - v * Z, y, x * Z + v * X]; c.add('fringe', cord([at(s * (a / 2 - 0.05), z, 0.21), at(s * (a / 2 + l * 0.5), z + q * 0.3, 0.2), at(s * (a / 2 + l), z + q, 0.165)], 0.05, 4, 2)); }
  return c.done();
}

// Leather, sewn from ten pieces, with a star on top.
export function pouf() {
  const c = new Piece(), N = 10, n = 18, m = N * 7, pos = [], idx = [], marks = []; c.solid(4.2, 2.4, 4.2, [0, 1.6, 0], 1.1);
  const line = new THREE.SplineCurve([[2.15, 0.02], [2.75, 0.35], [3.02, 1.3], [2.95, 2.1], [2.4, 2.95], [1.4, 3.35], [0.5, 3.36]].map((p) => new THREE.Vector2(...p))).getSpacedPoints(n);
  line.forEach((p, i) => { for (let j = 0; j < m; j++) { const g = (j / 7) % 1, e = min(g, 1 - g) * 2, a = (j / m) * 2 * PI, k = 1 - 0.055 * bump(e, 0.3) * clamp(i / 3) + 0.012 * noise(cos(a) * 3, p.y * 2, sin(a) * 3), y = p.y - 0.1 * bump(e, 0.3) * clamp((p.y - 2.2) / 0.8); pos.push(p.x * k * cos(a), y, p.x * k * sin(a)); marks.push(clamp(0.55 * bump(e, 0.45) + 0.3 * bump(p.y - 0.4, 0.5)), clamp(0.6 * bump(p.y - 2.7, 0.6) * (1 - bump(e, 0.3)))); } if (i) for (let j = 0; j < m; j++) { const a = (i - 1) * m + j, b = (i - 1) * m + ((j + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(marks, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('leather', g);
  c.add('leather', lathe([[0.62, 3.3], [0.6, 3.42], [0.4, 3.47], [0, 3.48]], 22), { mark: () => [0.2, 0.3] }).add('cord', new THREE.TorusGeometry(0.62, 0.035, 4, 28).rotateX(PI / 2), { at: [0, 3.39, 0] });
  // the thread: along both sides of every seam, and in points around the top
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = (i / N) * 2 * PI + s * 0.075; c.add('cord', cord(line.slice(3).filter((_, k) => k % 2 === 0).map((p) => [p.x * 0.992 * cos(a), p.y, p.x * 0.992 * sin(a)]), 0.022, 3, 10)); }
  for (const [r0, r1, y0, y1] of [[2.32, 1.1, 2.99, 3.38]]) c.add('cord', cord(along((t) => { const a = t * 2 * PI, k = abs(((t * N) % 1) - 0.5) * 2, r = mix(r0, r1, 1 - k); return [r * cos(a), mix(y0, y1, 1 - k) + 0.05 * (1 - k) * k * 4, r * sin(a)]; }, N * 8), 0.03, 3, N * 8));
  return c.done();
}

// ---------- what grows ----------
const GREENS = ['#2f5a2c', '#3d6b33', '#4c7a3a', '#294f2d', '#5d8440'];
const put = (c, g, at, turn, ink) => c.add('green', g, { at: at.isVector3 ? at.toArray() : at, turn, ink });
const twig = (c, pts, r, ink = '#6b7d45', n = 5) => c.add('green', cord(pts, r, 4, n), { ink, mark: STEM });
const fiddle = (t) => 0.37 * sin(PI * clamp(t, 0.01, 0.992) ** 1.75) ** 0.5 * (1 - 0.16 * bump(t - 0.36, 0.14));

// As high as the picture rail: two trunks, and leaves like violins.
export function figtree() {
  const c = new Piece(), r = chance(2207); pot(c, [[1.5, 0], [1.75, 0.6], [1.95, 1.8], [2.0, 2.9], [2.05, 3.3]], { soil: 0.35 }); c.solid(3.6, 6, 3.6, [0, 11.5, 0], 1.8);
  for (const [pts, n, seed] of [[[[0.25, 2.8, 0], [0.35, 6, 0.1], [0.1, 10, -0.1], [0.35, 13.4, 0], [0.2, 15.7, 0.1]], 27, 0], [[[-0.3, 2.8, 0.15], [-0.65, 5.5, 0.3], [-1.15, 8.5, 0.35], [-1.2, 11.6, 0.5]], 16, 1.4]]) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))); c.add('green', cord(pts, seed ? 0.13 : 0.17, 6, 12), { ink: '#6a5238', mark: STEM });
    for (let i = 0; i < n; i++) { const t = 0.42 + 0.58 * (i / (n - 1)), p = curve.getPointAt(t), a = i * 2.4 + seed + (r() - 0.5) * 0.4, top = (t - 0.42) / 0.58, long = (3.15 - 1.0 * top ** 3) * (0.82 + 0.3 * r()), up = mix(0.35, 1.2, top ** 1.6) + (r() - 0.5) * 0.3;
      const q = p.clone().add(V(cos(a) * 0.35, 0.18, sin(a) * 0.35)); twig(c, [p, q], 0.05, '#7d8a4e', 1);
      put(c, leaf({ long, wide: fiddle, up, droop: 0.75 + 0.75 * r(), cup: 0.16, wave: 0.03, curl: 0.10, twist: (r() - 0.5) * 0.5, n: 9, across: 2, seed: i }), q, [0, -a, 0], top > 0.86 ? between('#6f9a48', '#86ab55', r()) : between('#26502c', '#437438', r())); }
  }
  return c.done();
}

// Three that like each other's company: round leaves, arching ones, and stout ones.
export function pots() {
  const c = new Piece(), r = chance(733);
  { // round leaves, each on a long stalk of its own
    const x = -1.75, z = -0.55; pot(c, [[0.95, 0], [1.2, 0.5], [1.28, 1.3], [1.2, 1.9], [1.22, 2.05]], { at: [x, 0, z], n: 26 });
    for (let i = 0; i < 21; i++) { const a = i * 2.4, k = sqrt((i + 0.5) / 21), out = 1.75 * k * (0.85 + 0.3 * r()), y = 2.1 + 2.7 * (1 - k * k * 0.75) * (0.8 + 0.35 * r()), size = 0.95 * (0.72 + 0.45 * r()), tip = V(x + cos(a) * out, y, z + sin(a) * out); twig(c, [[x + cos(a) * 0.15, 1.7, z + sin(a) * 0.15], [x + cos(a) * out * 0.4, 1.8 + (y - 1.8) * 0.7, z + sin(a) * out * 0.4], tip], 0.032, '#8a9a58', 4); put(c, leaf({ long: size, wide: (t) => 0.52 * sqrt(clamp(1 - (2 * t - 1) ** 2)), up: -0.15 - 0.55 * k + 0.2 * r(), droop: 0.5, cup: -0.12, curl: 0.1, n: 5, across: 2, seed: i }), V(tip.x - cos(a) * size * 0.4, tip.y + 0.05, tip.z - sin(a) * size * 0.4), [0, -a, 0], between('#4d7f3c', '#7ba653', r())); }
  }
  { // a fern
    const x = 1.55, z = -0.75; pot(c, [[0.8, 0], [1.15, 0.6], [1.3, 1.6], [1.05, 2.6], [1.12, 2.8]], { at: [x, 0, z], slot: 'two', n: 26 });
    for (let i = 0; i < 15; i++) { const a = i * 2.4 + r() * 0.3, long = 2.7 + 1.1 * r(), up = 1.35 - 0.75 * (i / 15), n = 13, w = 0.46, pos = [], mark = [], idx = []; let X = 0, Y = 0, b = up; const ink = between(GREENS[1], '#7fa04a', r());
      for (let k = 0; k <= n; k++) { const t = k / n, w1 = w * sin(PI * (0.12 + 0.86 * t)) ** 0.8; if (k) { X += cos(b) * long / n; Y += sin(b) * long / n; b -= 2.3 / n * (0.5 + t); } if (k < 1) continue; for (const s of [-1, 1]) { const q = pos.length / 3, nx = -sin(b), ny = cos(b), h = long / n * 0.40; for (const [d, v, l] of [[-h, 0, 0], [h, 0, 0], [h * 0.9, s * w1 * 0.6, 0.03], [h * 0.3 + 0.08, s * w1, -0.05 - 0.06 * t]]) { pos.push(X + cos(b) * d + nx * l, Y + sin(b) * d + ny * l, v); mark.push(0.5 + s * abs(v) / w * 0.5, -1); } if (s > 0) idx.push(q, q + 2, q + 1, q, q + 3, q + 2); else idx.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); put(c, g, [x + cos(a) * 0.2, 2.45, z + sin(a) * 0.2], [0, -a, 0], ink); }
  }
  { // an aloe
    const x = 0.1, z = 1.35; pot(c, [[0.7, 0], [0.92, 0.35], [1.02, 1.0], [1.05, 1.25]], { at: [x, 0, z], slot: 'three', n: 22 });
    for (let i = 0; i < 13; i++) { const a = i * 2.4, k = i / 13, long = 2.1 - 0.7 * k + 0.3 * r(), out = 0.28 + 1.25 * (1 - k) ** 0.8, R = 0.2 - 0.05 * k; c.add('green', limb([[x + cos(a) * 0.14, 1.0, z + sin(a) * 0.14], [x + cos(a) * out * 0.55, 1.0 + long * 0.45, z + sin(a) * out * 0.55], [x + cos(a) * out, 1.0 + long * (0.72 + 0.3 * k), z + sin(a) * out]], (t) => max(0.004, R * (1 - t) ** 0.75), { n: 5, m: 5 }), { ink: between('#5f8a68', '#8fae7c', r()), mark: STEM }); }
  }
  return c.done();
}

// It lives near the ceiling and lets itself down. What it hangs in stands at nought.
export function trailing() {
  const c = new Piece({ ground: false }), r = chance(402), knot = 5.2; c.solid(2.2, 1.5, 2.2, [0, 0, 0], 0.7);
  c.add('body', lathe(new THREE.SplineCurve([[0.05, -1.0], [0.9, -0.85], [1.4, -0.2], [1.42, 0.45], [1.3, 0.75]].map((p) => new THREE.Vector2(...p))).getPoints(11).map((p) => [p.x, p.y]).concat([[1.2, 0.78], [1.15, 0.6], [1.1, 0.4]]), 34)).add('soil', lathe([[1.14, 0.42], [0.6, 0.5], [0, 0.52]], 18));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * PI + 0.4, X = cos(a), Z = sin(a); c.add('cord', cord([[0, -1.35, 0], [X * 0.95, -0.95, Z * 0.95], [X * 1.5, 0.1, Z * 1.5], [X * 1.36, 0.85, Z * 1.36], [X * 0.5, 3.6, Z * 0.5], [0, knot, 0]], 0.055, 5, 18)).add('cord', new THREE.SphereGeometry(0.13, 7, 5), { at: [X * 1.36, 0.95, Z * 1.36] }); }
  c.add('cord', cord([[0, knot, 0], [0, 9.4, 0]], 0.08, 6, 1)).add('cord', new THREE.SphereGeometry(0.2, 8, 6), { at: [0, knot, 0] }).add('cord', new THREE.SphereGeometry(0.22, 8, 6), { at: [0, -1.35, 0] }); for (let i = 0; i < 12; i++) { const a = i * 2.4; c.add('cord', cord([[0, -1.4, 0], [cos(a) * 0.14, -1.9, sin(a) * 0.14], [cos(a) * 0.2, -2.5 - 0.2 * r(), sin(a) * 0.2]], 0.04, 3, 3)); }
  const heart = (t) => 0.46 * sin(PI * t ** 0.55) ** 0.8;
  for (let v = 0; v < 13; v++) {
    const a = v * 2.4 + 0.3, down = v < 9 ? 2.2 + 4.8 * r() ** 0.8 : -0.4 - r() * 0.7, X = cos(a), Z = sin(a), out = 1.55 + 0.5 * r(), pts = v < 9 ? [[X * 0.6, 0.5, Z * 0.6], [X * 1.25, 1.0, Z * 1.25], [X * out, 0.2, Z * out], [X * (out + 0.1), -down * 0.5, Z * (out + 0.1) + 0.2 * r()], [X * (out - 0.1) + 0.3 * (r() - 0.5), -down, Z * (out - 0.1)]] : [[X * 0.3, 0.4, Z * 0.3], [X * 0.6, 1.1, Z * 0.6], [X * 1.1, 0.9 - down, Z * 1.1]], curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), len = curve.getLength(), n = Math.round(len / 0.52);
    twig(c, pts, 0.035, '#8a9a55', 12);
    for (let i = 1; i <= n; i++) { const p = curve.getPointAt(i / n), b = a + (i % 2 ? 1 : -1) * (0.6 + 0.5 * r()), size = (0.98 - 0.35 * (i / n)) * (0.85 + 0.35 * r()); put(c, leaf({ long: size, wide: heart, up: 0.25 - 0.4 * r(), droop: 1.1 + 0.6 * r(), cup: 0.22, n: 4, across: 1, seed: i + v }), p, [0, -b, 0], between(i > n - 2 ? '#8fb455' : '#3f7136', '#6d9a45', r())); }
  }
  return c.done();
}

// ---------- on the wall ----------
export const STRING = [15.4, 3.6], THROWN = [18.4, 6.6];
const swags = [[-7.3, 1.35], [-2.6, 1.55], [2.4, 1.4], [7.3, 1.6]];
export const bulbsAt = swags.slice(1).flatMap(([x1, y1], i) => { const [x0, y0] = swags[i]; return Array.from({ length: 7 }, (_, k) => { const t = (k + 0.5) / 7; return [mix(x0, x1, t), mix(y0, y1, t) - (2.0 + 0.35 * (i % 2)) * 4 * t * (1 - t) * 0.5 - 0.42]; }); });
export function fairylights() {
  const c = new Piece({ ground: false }); swags.slice(1).forEach(([x1, y1], i) => { const [x0, y0] = swags[i]; c.add('dark', cord(along((t) => [mix(x0, x1, t), mix(y0, y1, t) - (2.0 + 0.35 * (i % 2)) * 2 * t * (1 - t), 0.16 + 0.16 * t * (1 - t) * 4], 8), 0.035, 4, 18)); });
  for (const [x, y] of swags) c.add('metal', cord([[x, y, 0], [x, y, 0.22], [x, y + 0.1, 0.24]], 0.04, 5, 3)); c.add('dark', cord([[7.3, 1.6, 0.16], [7.42, -0.2, 0.08], [7.38, -1.8, 0.05]], 0.03, 4, 6));
  for (const [x, y] of bulbsAt) c.add('dark', lathe([[0.1, 0], [0.105, 0.26], [0.05, 0.34]], 9), { at: [x, y + 0.12, 0.27] }).add('bulb', lathe([[0, -0.24], [0.1, -0.21], [0.17, -0.1], [0.17, 0.0], [0.1, 0.14]], 10), { at: [x, y, 0.27] });
  c.add('fringe', new THREE.PlaneGeometry(...THROWN), { at: [0, 0, 0.012] }); const out = c.done(); spread(out.fringe, ...THROWN); return out;
}
export function weaving() {
  const c = new Piece({ ground: false }), r = chance(18), [w, h] = HANGING, top = 3.1; c.solid(w, h, 0.3, [0, top - 0.3 - h / 2, 0.15], 0.1);
  c.add('wood', cord([[-2.85, top, 0.26], [2.85, top, 0.26]], 0.13, 10, 1)).add('cord', cord([[-2.5, top + 0.1, 0.26], [0, top + 1.3, 0.04], [2.5, top + 0.1, 0.26]], 0.04, 4, 2)); for (const s of [-1, 1]) c.add('wood', new THREE.SphereGeometry(0.2, 12, 8), { at: [s * 2.88, top, 0.26] });
  const g = new THREE.PlaneGeometry(w, h, 12, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * noise(p.getX(i), p.getY(i), 2)); g.computeVertexNormals(); c.add('print', g, { at: [0, 0, 0.2], mark: () => [0, 0] });
  for (let i = 0; i < 19; i++) { const x = (i / 18 - 0.5) * (w - 0.15); c.add('cord', cord([[x, h / 2 - 0.02, 0.2], [x, top + 0.02, 0.42], [x, top + 0.14, 0.26], [x, h / 2 - 0.02, 0.12]], 0.035, 3, 6)); }
  // two rows of thick wool, tied in, and long threads below
  for (const [y, n, l, k] of [[-0.62, 21, 1.15, 0], [-h / 2 + 0.05, 25, 2.5, 1]]) for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (w - 0.2), L = l * (k ? 0.72 + 0.42 * (1 - abs(x) / (w / 2)) : 1 - 0.25 * abs(sin(i * 0.52))) + 0.1 * r(); c.add(k ? 'wool' : 'cord', limb([[x, y + 0.1, 0.26], [x + (r() - 0.5) * 0.05, y - L * 0.35, 0.36], [x + (r() - 0.5) * 0.16, y - L, 0.24 + 0.08 * r()]], (t) => (0.1 + 0.035 * sin(t * 3)) * (t > 0.96 ? 0.5 : 1), { n: 4, m: 5 }), { mark: () => [0, 0] }); if (!k) c.add('cord', new THREE.SphereGeometry(0.14, 6, 4), { at: [x, y + 0.08, 0.3], scale: [1, 0.8, 0.8] }); }
  return c.done();
}

// ---------- to play ----------
export function guitar() {
  const c = new Piece(), lean = -0.19, at = (x, y, z) => { const Y = y - 1.0; return [x, 1.0 + Y * cos(lean) - z * sin(lean), 0.55 + Y * sin(lean) + z * cos(lean)]; }, on = (x, y, z, turn = [0, 0, 0]) => ({ at: at(x, y, z), turn: [lean + turn[0], turn[1], turn[2]] });
  const half = [[0, -2.5], [1.0, -2.42], [1.78, -1.75], [1.92, -0.85], [1.5, 0.05], [1.18, 0.6], [1.32, 1.3], [1.38, 1.85], [0.95, 2.36], [0, 2.46]], o = new THREE.CatmullRomCurve3([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => V(x, y, 0)), true).getSpacedPoints(72).slice(0, 72).map((p) => [p.x, p.y]), mid = 3.55; c.solid(3.4, 4.6, 0.9, at(0, mid, 0), 0.4, [lean, 0, 0]);
  c.add('walnut', pad(o, 0.98, { r: 0.05, rb: 0.12, faces: 2, mids: 1, arc: 2, back: 0.05 }), { ...on(0, mid, 0), axis: 1 });
  c.add('oak', new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x * 0.985, y * 0.988)))), { ...on(0, mid, 0.496), axis: 1 }).add('discs', bow(o, 0.045, { m: 5, closed: true }), { ...on(0, mid, 0.47), ink: '#efe3c8' });
  // the hole, with a ring of inlay; the plate beside it; the bridge
  c.add('discs', new THREE.CircleGeometry(0.56, 28), { ...on(0, mid + 0.62, 0.502), ink: '#160d08' }); for (const [r0, r1, ink] of [[0.57, 0.62, '#efe3c8'], [0.64, 0.74, '#2b1a12'], [0.76, 0.79, '#efe3c8']]) c.add('discs', new THREE.RingGeometry(r0, r1, 32, 1), { ...on(0, mid + 0.62, 0.503), ink });
  c.add('discs', new THREE.ShapeGeometry(sawn([[0.5, 0.15, 0.2], [1.12, -0.2, 0.3], [0.92, -0.95, 0.35], [0.36, -0.32, 0.2]]), 5), { ...on(0, mid + 0.3, 0.504), ink: '#3a1d12' }).add('walnut', brick(1.35, 0.3, 0.1, 0.04), on(0, mid - 1.1, 0.54)).add('discs', brick(0.92, 0.04, 0.09, 0.015), { ...on(0, mid - 1.03, 0.6), ink: '#f2ead6' });
  // neck, frets, head and pegs
  const y0 = mid + 1.25, y1 = 10.05, nut = y1 - 0.02; c.add('walnut', limb([at(0, y0 + 1.0, 0.36), at(0, (y0 + y1) / 2 + 0.5, 0.37), at(0, y1, 0.38)], () => 0.235, { n: 3, m: 10 }), { axis: 1 }).add('dark', brick(0.5, y1 - y0, 0.09, 0.02), on(0, (y0 + y1) / 2, 0.565)).add('walnut', brick(0.5, 0.8, 0.5, 0.12), on(0, mid + 2.65, 0.22));
  const scale = nut - (mid - 1.03); for (let i = 1; i <= 16; i++) { const y = nut - scale * (1 - 2 ** (-i / 12)); if (y > y0) c.add('metal', brick(0.49, 0.022, 0.03, 0.005), on(0, y, 0.615)); if ([3, 5, 7, 9].includes(i)) c.add('discs', new THREE.CircleGeometry(0.045, 10), { ...on(0, y + scale * 0.022, 0.612), ink: '#efe3c8' }); }
  c.add('walnut', board(sawn([[-0.26, 0, 0.02], [0.26, 0, 0.02], [0.42, 0.45, 0.2], [0.4, 1.55, 0.12], [0, 1.68, 0.2], [-0.4, 1.55, 0.12], [-0.42, 0.45, 0.2]]), 0.18, { edge: 0.03, curve: 3 }), { ...on(0, y1, 0.4, [-0.16, 0, 0]), axis: 1 }).add('discs', brick(0.52, 0.06, 0.09, 0.015), { ...on(0, nut, 0.62), ink: '#f2ead6' });
  for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, y = y1 + 0.42 + (i % 3) * 0.42; c.add('metal', lathe([[0.055, 0], [0.055, 0.16], [0, 0.17]], 8), { ...on(s * 0.24, y, 0.42, [PI / 2, 0, 0]) }).add('metal', cord([at(s * 0.36, y, 0.3), at(s * 0.58, y, 0.3)], 0.025, 5, 1)).add('discs', brick(0.13, 0.2, 0.09, 0.04), { ...on(s * 0.64, y, 0.3), ink: '#e9dfc6' });
    const x = (i - 2.5) * 0.075; c.add('metal', cord([at(x * 1.7, mid - 1.03, 0.655), at(x, nut, 0.655)], 0.011, 3, 1)).add('metal', cord([at(x, nut, 0.655), at((i < 3 ? -1 : 1) * 0.24, y1 + 0.42 + (2 - (i < 3 ? i : 5 - i)) * 0.42, 0.52)], 0.011, 3, 1)); }
  // the stand: a tube bent to an A, a cradle of foam, and a leg behind
  for (const s of [-1, 1]) c.add('metal', cord([[s * 0.12, 6.0, -1.15], [s * 0.6, 3.0, -0.62], [s * 1.35, 0.95, -0.3], [s * 1.75, 0.12, 0.2]], 0.075, 7, 12)).add('dark', cord([[s * 1.3, 1.0, -0.32], [s * 1.25, 0.9, 0.5], [s * 1.22, 0.92, 1.12], [s * 1.22, 1.22, 1.22]], 0.13, 7, 10)).add('dark', new THREE.SphereGeometry(0.12, 8, 6), { at: [s * 1.76, 0.12, 0.2] });
  c.add('metal', cord([[0, 5.9, -1.15], [0, 3, -1.55], [0, 0.12, -1.95]], 0.075, 7, 6)).add('metal', cord([[-1.0, 1.9, -0.45], [1.0, 1.9, -0.45]], 0.06, 6, 1)).add('dark', new THREE.SphereGeometry(0.12, 8, 6), { at: [0, 0.12, -1.95] });
  return c.done();
}
