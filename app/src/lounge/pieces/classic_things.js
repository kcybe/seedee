// What stands around the old chairs: a bar on wheels, books, brass lamps, a fire and what belongs to it, marble and gold.
import * as THREE from 'three';
import { Piece, V, cord, larger, lathe, noise, pad, piping, slab, sparing, twos } from '../shape.js';
import { deepen, dome } from './classic_seats.js';
import { YEARS } from './classic_stuff.js';
import { spread } from './loud_kit.js';
const { PI, sin, cos, abs, max, min, exp, hypot, floor, sign, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const UP = [-PI / 2, 0, 0];
const mesh = (pos, idx, mark) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (mark) g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// A net of points, `m` to a row; `turned` shows its other side.
const net = (n, m, at, { turned = false, closed = false } = {}) => { const pos = [], idx = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { pos.push(...at(i / m, j / n)); if (i && j) { const w = m + 1, a = (j - 1) * w + i - 1, b = a + 1, c = a + w, d = c + 1; turned ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); } } const g = mesh(pos, idx); if (closed) { const q = g.attributes.normal; for (let j = 0; j <= n; j++) { const a = j * (m + 1), b = a + m, v = V().fromBufferAttribute(q, a).add(V().fromBufferAttribute(q, b)).normalize(); q.setXYZ(a, v.x, v.y, v.z); q.setXYZ(b, v.x, v.y, v.z); } } return g; };
const tube = (pts, r, sides = 6) => cord(pts, r, sides, 1);
// A moulding around a box, mitred at its corners: `line` lists how far out and how high it goes.
const moulding = (w, d, line) => { const pos = [], idx = [], ring = (o) => [[-w / 2 - o, -d / 2], [-w / 2 - o, d / 2 + o], [w / 2 + o, d / 2 + o], [w / 2 + o, -d / 2]]; for (let s = 0; s < 3; s++) for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], A = ring(a[0]), B = ring(b[0]), o = pos.length / 3; pos.push(A[s][0], a[1], A[s][1], A[s + 1][0], a[1], A[s + 1][1], B[s][0], b[1], B[s][1], B[s + 1][0], b[1], B[s + 1][1]); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } return mesh(pos, idx); };
// Colours that go with a place, for what one colour to a part isn't enough for.
const tinted = (g, f) => { const p = g.attributes.position, col = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) col.set(f(v.fromBufferAttribute(p, i), i), i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); };

// What stands against a wall reaches back to it from the nearest place on the grid.
const toWall = (out, by) => { for (const g of Object.values(out)) { g.translate(0, 0, by); g.computeBoundingBox(); g.computeBoundingSphere(); } return out; };

// ---------- the library ----------
const SPINES = ['#5b1f1a', '#23372b', '#1f2a3f', '#7a5a2e', '#3b2418', '#8a3a28', '#c9b48c', '#41504a', '#6d2f3a', '#a8803e', '#2a2523', '#d8caa8', '#4d5d74', '#7b2620'];
// A book with a round back, its foot at nought.
function volume(w, h, d) {
  const pos = [], nor = [], idx = [], bow = min(0.09, w * 0.3), q = (P, n) => { const o = pos.length / 3; for (const p of P) { pos.push(...p); nor.push(...(n ?? p[3])); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const back = [-1, -0.5, 0.5, 1].map((k) => [k * w / 2, d / 2 - bow * k * k, k * 0.95]);
  for (let i = 0; i < 3; i++) { const [a, b] = [back[i], back[i + 1]], n = (k) => [sin(k), 0, cos(k)], o = pos.length / 3; pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], h, a[1]); nor.push(...n(a[2]), ...n(b[2]), ...n(b[2]), ...n(a[2])); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const f = d / 2 - bow, x = w / 2; q([[x, 0, f], [x, 0, -d / 2], [x, h, -d / 2], [x, h, f]], [1, 0, 0]); q([[-x, 0, -d / 2], [-x, 0, f], [-x, h, f], [-x, h, -d / 2]], [-1, 0, 0]); q([[-x, h, f], [x, h, f], [x, h, -d / 2], [-x, h, -d / 2]], [0, 1, 0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const band = (w, h) => { const bow = min(0.09, w * 0.3); return net(1, 3, (u, v) => { const k = [-1, -0.5, 0.5, 1][Math.round(u * 3)]; return [k * w / 2, v * h, -bow * k * k]; }); };
function shelfOf(c, r, x0, x1, y, z, tall, deep) {
  for (let x = x0, lean = 0; x < x1 - 0.2;) {
    const kind = r();
    if (kind < 0.11 && x1 - x > 2) { let h = 0; for (let k = 0; k < 3 + floor(r() * 2); k++) { const t = 0.2 + 0.16 * r(), w = 1.65 - 0.12 * k * r(); c.add('discs', volume(t, w, deep * 0.78), { at: [x + 0.92 + w / 2, y + h + t / 2, z + 0.1], turn: [0, (r() - 0.5) * 0.12, PI / 2], ink: SPINES[floor(r() * SPINES.length)] }); h += t + 0.005; } x += 2.0; continue; }
    const n = 4 + floor(r() * 7), set = r() < 0.35 ? { ink: SPINES[floor(r() * SPINES.length)], h: tall * (0.68 + 0.18 * r()), w: 0.26 + 0.1 * r() } : null;
    for (let k = 0; k < n && x < x1 - 0.2; k++) {
      const w = min(x1 - x, set?.w ?? 0.17 + 0.25 * r()), h = set?.h ?? tall * (0.62 + 0.27 * r()), d = deep * (0.72 + 0.12 * r()), at = [x + w / 2, y, z + deep / 2 - 0.22 - d / 2 - 0.06 * r()], ink = set?.ink ?? SPINES[floor(r() * SPINES.length)];
      c.add('discs', volume(w, h, d), { at, ink }); if (set || r() < 0.3) for (const t of set ? [0.14, 0.8] : [0.78]) c.add('discs', band(w * 1.01, set ? 0.06 : 0.22), { at: [at[0], y + h * t, at[2] + d / 2 + 0.006], ink: set || r() < 0.6 ? '#c6a052' : '#e2d6b8' });
      x += w + 0.012;
    }
    if (r() < 0.3) x += 0.25 + 0.5 * r();
  }
}
export function bookcase() {
  const c = new Piece(), r = chance(1207), W = 10.2, D = 2.7, H = 20.6, low = 5.6, S = [low + 0.36, 9.15, 12.15, 15.0, 17.65], t = 0.32;
  c.solid(W, H, 0.2, [0, H / 2, -D / 2]).solid(0.35, H, D, [-W / 2, H / 2, 0]).solid(0.35, H, D, [W / 2, H / 2, 0]).solid(W, low, D + 0.6, [0, low / 2, 0.2]).solid(W, 0.7, D, [0, H - 0.35, 0]); for (const y of S) c.solid(W, 0.25, D, [0, y - 0.13, 0]);
  c.add('wood', slab(W - 0.2, H - low, 0.14), { at: [0, (H + low) / 2, -D / 2 + 0.08], axis: 1 });
  for (const s of [-1, 1]) { c.add('wood', slab(t, H - low, D, 0.05), { at: [s * (W / 2 - t / 2), (H + low) / 2, 0], axis: 1 }); c.add('wood', slab(0.16, H - low - 0.6, 0.12, 0.05), { at: [s * (W / 2 - 0.26), (H + low) / 2, D / 2 + 0.03], axis: 1 }); }
  for (const y of S.slice(1)) c.add('wood', slab(W - 2 * t, 0.24, D - 0.15, 0.05), { at: [0, y - 0.12, -0.05], seed: y * 0.17 });
  // below, two doors with raised panels
  c.add('wood', slab(W, low - 0.6, D + 0.4, 0.05), { at: [0, low / 2 + 0.3, 0.2], axis: 1 });
  for (const s of [-1, 1]) {
    const w = W / 2 - 0.35, h = low - 1.1, x = s * (w / 2 + 0.05), z = D / 2 + 0.44;
    for (const k of [-1, 1]) { c.add('wood', slab(0.6, h, 0.16, 0.04), { at: [x + k * (w / 2 - 0.3), low / 2 + 0.32, z], axis: 1, seed: 0.3 + k * 0.2 }); c.add('wood', slab(w - 1.2, 0.6, 0.16, 0.04), { at: [x, low / 2 + 0.32 + k * (h / 2 - 0.3), z], seed: 0.6 + k * 0.1 }); }
    c.add('wood', pad(sparing(w - 1.35, h - 1.35, [0.05, 0.05, 0.05, 0.05], { c: 1, x: 1 }), 0.16, { r: 0.12, rb: 0.01, faces: 1, mids: 1, arc: 2, open: true, bend(p, k) { if (k.s > 1.4) { p.x *= 1.06; p.y *= 1.06; } } }), { at: [x, low / 2 + 0.32, z - 0.05], axis: 1, seed: 0.45 });
    c.add('brass', lathe([[0, 0.24], [0.1, 0.22], [0.13, 0.15], [0.07, 0.07], [0.12, 0]].reverse(), 12), { at: [s * 0.36, low / 2 + 0.6, z + 0.07], turn: [PI / 2, 0, 0] });
  }
  c.add('wood', moulding(W, D + 0.4, [[0.12, 0], [0.12, 0.5], [0.04, 0.62], [0, 0.66]]), { at: [0, 0, 0.2] });
  c.add('wood', slab(W + 0.3, 0.3, D + 0.75, 0.09), { at: [0, low + 0.15, 0.22] });
  c.add('wood', slab(W, 0.6, D, 0.04), { at: [0, H - 0.4, 0] }).add('wood', moulding(W, D, [[0, -0.9], [0.05, -0.8], [0.05, -0.55], [0.14, -0.4], [0.32, -0.22], [0.4, -0.12], [0.4, 0]]), { at: [0, H + 0.1, 0] }).add('wood', slab(W + 0.8, 0.12, D + 0.4, 0.04), { at: [0, H + 0.12, 0.2] });
  const x = W / 2 - t - 0.08; S.forEach((y, i) => { const tall = (S[i + 1] ?? H - 0.75) - y - 0.3; if (i === 1) { shelfOf(c, r, -x, 0.9, y, 0, tall, D); shelfOf(c, r, 3.0, x, y, 0, tall, D); } else if (i === 3) { shelfOf(c, r, -x + 1.9, x, y, 0, tall, D); } else shelfOf(c, r, -x, x, y, 0, tall, D); });
  c.add('clay', lathe([[0, 0], [0.4, 0], [0.42, 0.08], [0.3, 0.3], [0.62, 0.9], [0.58, 1.35], [0.24, 1.75], [0.22, 1.95], [0.34, 2.05]], 20), { at: [1.95, S[1], 0.15] }).add('brass', new THREE.SphereGeometry(0.62, 16, 10), { at: [-x + 0.95, S[3] + 0.98, 0.2] }).add('brass', lathe([[0, 0], [0.45, 0], [0.45, 0.08], [0.12, 0.16], [0.12, 0.4]], 14), { at: [-x + 0.95, S[3], 0.2] });
  return toWall(c.done(), -1.05);
}
const vessel = (c, slot, pts, at, n = 14, more) => c.add(slot, lathe(pts, n), { at, ...more });
export const decanter = (c, x, y, z) => { vessel(c, 'glass', [[0, 0], [0.46, 0], [0.5, 0.06], [0.52, 0.5], [0.46, 0.75], [0.17, 1.0], [0.13, 1.2], [0.2, 1.32]], [x, y, z], 12); vessel(c, 'discs', [[0, 0.05], [0.45, 0.05], [0.465, 0.46], [0, 0.46]], [x, y, z], 12, { ink: '#a8541a' }); vessel(c, 'glass', [[0, 1.2], [0.09, 1.22], [0.09, 1.34], [0.2, 1.48], [0.16, 1.66], [0, 1.72]], [x, y, z], 6); };
const tumbler = (c, x, y, z, some = 0.2) => { vessel(c, 'glass', [[0, 0.05], [0.2, 0.05], [0.2, 0], [0.22, 0], [0.26, 0.55], [0.24, 0.55], [0.21, 0.1]], [x, y, z], 12); if (some) vessel(c, 'discs', [[0, 0.08], [0.2, 0.08], [0.215, some], [0, some]], [x, y, z], 10, { ink: '#b8641f' }); };
const bottle = (c, x, y, z, ink, label, tall = 1) => { const k = tall; vessel(c, 'discs', [[0.27, 0], [0.29, 0.05], [0.29, 1.05 * k], [0.24, 1.2 * k], [0.1, 1.38 * k], [0.1, 1.62 * k]], [x, y, z], 12, { ink }); vessel(c, 'discs', [[0.3, 0.3 * k], [0.3, 0.82 * k]], [x, y, z], 12, { ink: label }); vessel(c, 'discs', [[0.12, 1.5 * k], [0.125, 1.76 * k], [0, 1.78 * k]], [x, y, z], 10, { ink: label === '#e8dcc0' ? '#c39a4a' : '#1f1a18' }); };
export function barcart() {
  const c = new Piece(), W = 6.4, D = 3.4, tiers = [2.05, 5.55], R = 0.95;
  for (const y of tiers) c.solid(W, 0.3, D, [0, y, 0]); c;
  const loop = (y, w, d, r) => piping(sparing(w, d, [0.35, 0.35, 0.35, 0.35], { c: 4, x: 1 }, 2).map(([x, z]) => V(x, y, z)), r, { out: 0, sides: 6 });
  for (const y of tiers) { c.add('wood', slab(W - 0.1, 0.16, D - 0.1, 0.04), { at: [0, y, 0] }); c.add('brass', loop(y, W, D, 0.1)).add('brass', loop(y + 0.62, W, D, 0.055)); for (const x of [-1.6, 0, 1.6]) for (const z of [-1, 1]) c.add('brass', tube([[x, y, z * D / 2], [x, y + 0.62, z * D / 2]], 0.04, 5)); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { c.add('brass', cord([[x * (W / 2 - 0.12), x > 0 ? 0.75 : R, z * (D / 2 - 0.12)], [x * (W / 2 - 0.12), 7.4, z * (D / 2 - 0.12)]], 0.1, 8, 1)); if (x > 0) c.add('brass', dome(0.16, 0.16, 8, 2), { at: [x * (W / 2 - 0.12), 7.4, z * (D / 2 - 0.12)], turn: UP }); }
  // the handle, at the end with the big wheels
  c.add('brass', cord([[-W / 2 + 0.12, 7.3, -D / 2 + 0.12], [-W / 2 - 0.15, 7.75, -D / 2 + 0.16], [-W / 2 - 0.45, 7.95, -D / 2 + 0.5], [-W / 2 - 0.5, 7.98, 0], [-W / 2 - 0.45, 7.95, D / 2 - 0.5], [-W / 2 - 0.15, 7.75, D / 2 - 0.16], [-W / 2 + 0.12, 7.3, D / 2 - 0.12]], 0.1, 8, 24));
  for (const z of [-1, 1]) {
    const x = -W / 2 + 0.12, Z = z * (D / 2 + 0.12); c.add('dark', new THREE.TorusGeometry(R - 0.06, 0.07, 4, 28), { at: [x, R, Z] }).add('brass', new THREE.TorusGeometry(R - 0.15, 0.055, 4, 28), { at: [x, R, Z] }).add('brass', lathe([[0, 0.14], [0.14, 0.12], [0.18, 0], [0.14, -0.12]].reverse(), 12), { at: [x, R, Z], turn: [PI / 2, 0, 0] });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI + 0.1; c.add('brass', tube([[x, R, Z], [x + cos(a) * (R - 0.15), R + sin(a) * (R - 0.15), Z]], 0.03, 4)); }
    c.add('dark', new THREE.CylinderGeometry(0.34, 0.34, 0.16, 16).rotateX(PI / 2), { at: [W / 2 - 0.12, 0.34, z * (D / 2 - 0.12)] }).add('brass', slab(0.2, 0.5, 0.26, 0.05), { at: [W / 2 - 0.12, 0.62, z * (D / 2 - 0.12)] }).add('brass', dome(0.1, 0.05, 8, 1), { at: [W / 2 - 0.12, 0.34, z * (D / 2 - 0.12) + 0.08] });
  }
  const y = tiers[1] + 0.08, l = tiers[0] + 0.08;
  decanter(c, 0.35, y, -0.35); bottle(c, -1.7, y, -0.85, '#1c2c1f', '#e8dcc0', 1.15); bottle(c, -1.05, y, -0.95, '#4d2410', '#c9502e'); bottle(c, -1.95, y, -0.1, '#2a1a12', '#d9b768', 0.95);
  for (const [a, b, s] of [[1.35, 0.35, 0.22], [1.9, -0.2, 0], [0.75, 0.75, 0.26]]) tumbler(c, a, y, b, s);
  vessel(c, 'brass', [[0, 0], [0.42, 0], [0.5, 0.1], [0.56, 0.9], [0.6, 0.94], [0.56, 0.98], [0.5, 0.92], [0.44, 0.12]], [2.2, y, -0.9], 18);
  bottle(c, -1.8, l, 0.3, '#16231a', '#b9b08c', 1.2); bottle(c, -1.1, l, -0.3, '#33160e', '#e8dcc0', 1.2); bottle(c, -0.45, l, 0.25, '#1a1a22', '#a9742e', 1.1); for (const x of [0.9, 1.5, 2.1]) tumbler(c, x, l, x === 1.5 ? 0.45 : -0.25, 0);
  c.add('discs', volume(0.3, 1.7, 1.3), { at: [2.35, l + 0.15, 0.7], turn: [0, 0.2, PI / 2], ink: '#6d2f3a' });
  return c.done();
}
// A horn that opens like a flower, over a box with a crank.
export function gramophone() {
  const c = new Piece(); c.solid(2.5, 1.1, 2.5, [0, 0.55, 0.1], 0.05).solid(2.2, 0.2, 2.2, [0, 1.25, 0.1], 0.1);
  c.add('wood', slab(2.7, 0.2, 2.7, 0.05), { at: [0, 0.1, 0.1] }).add('wood', slab(2.4, 0.72, 2.4, 0.04), { at: [0, 0.52, 0.1] }).add('wood', slab(2.6, 0.2, 2.6, 0.07), { at: [0, 0.95, 0.1] });
  c.add('brass', lathe([[0, 1.12], [0.98, 1.12], [1.0, 1.09], [1.0, 1.05]].reverse(), 28), { at: [0, 0, 0.2] }).add('dark', lathe([[0, 1.16], [0.92, 1.16], [0.94, 1.14], [0.92, 1.12]].reverse(), 28), { at: [0, 0, 0.2] }).add('horn', lathe([[0, 1.18], [0.3, 1.18], [0.31, 1.165]].reverse(), 18), { at: [0, 0, 0.2] }).add('brass', lathe([[0, 1.3], [0.04, 1.28], [0.05, 1.17]].reverse(), 8), { at: [0, 0, 0.2] });
  // the crank
  c.add('brass', cord([[1.2, 0.5, 0.2], [1.62, 0.5, 0.2]], 0.05, 6, 1)).add('brass', cord([[1.6, 0.5, 0.2], [1.6, 0.98, 0.42]], 0.05, 6, 1)).add('wood', lathe([[0, 0], [0.09, 0.02], [0.12, 0.2], [0.08, 0.4], [0, 0.42]], 10), { at: [1.62, 0.98, 0.42], turn: [0, 0, -PI / 2] });
  const line = new THREE.CatmullRomCurve3([[0.62, 1.28, 0.05], [0.62, 1.5, -0.7], [0.4, 1.75, -1.15], [0.05, 2.3, -1.3], [0, 2.95, -0.85], [0, 3.3, -0.1], [0, 3.52, 0.65]].map((p) => V(...p))), n = 13, m = 32, side = V(1, 0, 0), t = V(), u = V(), p = V();
  const at = (inn) => (a, k) => { const s = 0.16 + 0.84 * k ** 0.8; line.getPointAt(s, p); line.getTangentAt(s, t); u.crossVectors(t, side).normalize().negate(); const ang = a * 2 * PI, open = clamp((s - 0.45) / 0.55), petal = abs(sin(ang * 4)) ** 0.6, R = mix(0.09, 0.2, s) + 1.45 * open ** 2.6 * (1 + 0.10 * petal * open) - inn, x = V().crossVectors(u, t), back = -0.10 * open ** 6 * (1 - petal); return [p.x + x.x * cos(ang) * R + u.x * sin(ang) * R + t.x * back, p.y + u.y * sin(ang) * R + x.y * cos(ang) * R + t.y * back, p.z + u.z * sin(ang) * R + x.z * cos(ang) * R + t.z * back]; };
  c.add('horn', net(n, m, at(0), { closed: true, turned: true })).add('horn', net(n, m, at(0.03), { closed: true })).add('brass', cord(Array.from({ length: 48 }, (_, i) => at(0.01)(i / 48, 1)), 0.035, 3, 48, true));
  c.add('brass', cord([[0.62, 1.2, 0.05], [0.62, 1.32, 0.03], [0.62, 1.36, -0.3], [0.62, 1.5, -0.7], [0.4, 1.75, -1.15]], 0.095, 7, 14)).add('brass', lathe([[0, 0.16], [0.24, 0.14], [0.26, 0], [0.24, -0.1]].reverse(), 16), { at: [0.62, 1.32, 0.05] }).add('brass', cord([[0, 1.0, -1.12], [0, 1.9, -1.3], [0, 2.3, -1.28]], 0.07, 6, 6));
  return c.done();
}
export function bankerlamp() {
  const c = new Piece(); c.solid(2.2, 0.3, 1.8, [0, 0.15, 0], 0.1);
  c.add('brass', lathe([[0, 0], [1.12, 0], [1.16, 0.06], [1.14, 0.16], [0.98, 0.22], [0.94, 0.3], [0.5, 0.36], [0.24, 0.5], [0.15, 0.72], [0.2, 0.84], [0.13, 0.96], [0.1, 1.5], [0.1, 3.1], [0.16, 3.2], [0.1, 3.32], [0, 3.34]], 32), { scale: [1, 1, 0.86] });
  c.add('brass', cord([[0, 3.25, 0], [0, 3.6, -0.32], [0, 4.1, -0.42], [0, 4.66, -0.18], [0, 4.86, 0.05]], 0.07, 7, 14)).add('brass', dome(0.17, 0.2, 10, 3), { at: [0, 4.84, 0.05], turn: UP });
  // the shade: half a drop, long and closed at its ends
  const L = 1.85, at = (inn) => (u, v) => { const x = sin((u - 0.5) * PI) * 0.35 + (u * 2 - 1) * 0.65, q = (1 - abs(x) ** 7) ** 0.34, a = mix(-0.32, PI + 0.32, v), z = -cos(a); return [x * (L - inn), 3.86 + (0.96 - inn) * max(-0.35, sin(a)) * mix(0.55, 1, q), 0.08 + z * (0.88 - inn) * q + 0.06]; };
  c.add('shade', net(14, 26, at(0))); c.add('brass', cord([...Array.from({ length: 27 }, (_, i) => at(0)(i / 26, 0)), ...Array.from({ length: 27 }, (_, i) => at(0)(1 - i / 26, 1))], 0.035, 5, 64, true)); c.add('bulb', cord([[-1.1, 4.05, 0.12], [1.1, 4.05, 0.12]], 0.16, 8, 1));
  c.add('brass', cord([[0.62, 4.1, 0.1], [0.62, 2.72, 0.1]], 0.018, 4, 1)).add('brass', dome(0.07, 0.07, 6, 2), { at: [0.62, 2.66, 0.1] }).add('brass', dome(0.07, 0.07, 6, 2), { at: [0.62, 2.66, 0.1], turn: [0, PI, 0] });
  return c.done();
}
// On the wall: two arms of brass with a small shade each.
export function sconce() {
  const c = new Piece({ ground: false }); c.solid(0.9, 2.6, 0.2, [0, -0.2, 0.05], 0.1);
  c.add('brass', lathe([[0, 0.22], [0.3, 0.2], [0.44, 0.12], [0.5, 0.05], [0.5, 0]].reverse(), 28), { at: [0, -0.35, 0], turn: [PI / 2, 0, 0], scale: [1, 1, 2.1] }).add('brass', dome(0.2, 0.2, 12, 3), { at: [0, -0.35, 0.2] });
  for (const s of [-1, 1]) {
    c.add('brass', cord([[0, -0.35, 0.25], [s * 0.35, -0.85, 0.6], [s * 0.85, -1.0, 0.95], [s * 1.12, -0.62, 1.05], [s * 1.12, -0.15, 1.05]], 0.065, 7, 18)).add('brass', lathe([[0, -0.42], [0.1, -0.4], [0.34, -0.2], [0.36, -0.15], [0.13, -0.14], [0.13, 0], [0.1, 0.02]], 16), { at: [s * 1.12, 0, 1.05] });
    c.add('card', lathe([[0.1, -0.1], [0.1, 0.62], [0, 0.64]], 12), { at: [s * 1.12, 0, 1.05] }).add('bulb', new THREE.SphereGeometry(0.13, 10, 7), { at: [s * 1.12, 0.78, 1.05] });
    c.add('shade', lathe([[0.74, 0.35], [0.66, 0.7], [0.56, 1.05], [0.46, 1.45]], 32), { at: [s * 1.12, 0, 1.05] }); for (const [r, y] of [[0.74, 0.35], [0.46, 1.45]]) c.add('brass', new THREE.TorusGeometry(r, 0.022, 4, 32).rotateX(PI / 2), { at: [s * 1.12, y, 1.05] });
  }
  return c.done();
}

// ---------- the cabin ----------
// A stone: a block whose corners aren't quite where they should be.
const stone = (w, h, d, r, bent = 0.09) => { const g = slab(w, h, d, min(0.13, h * 0.2)), p = g.attributes.position, off = Array.from({ length: 24 }, () => (r() - 0.5) * 2 * bent); for (let i = 0; i < p.count; i++) { const k = (p.getX(i) > 0 ? 1 : 0) + (p.getY(i) > 0 ? 2 : 0) + (p.getZ(i) > 0 ? 4 : 0); p.setXYZ(i, p.getX(i) + off[k * 3] * 0.7, p.getY(i) + off[k * 3 + 1] * 0.7, p.getZ(i) + off[k * 3 + 2]); } return g; };
const log = (c, a, b, r, ends = 'end', bark = 'bark', seed = 1) => { const A = V(...a), B = V(...b), g = new THREE.CylinderGeometry(r, r * 1.04, A.distanceTo(B), 11, 3, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + 0.09 * noise(x / r * 1.7 + seed, p.getY(i) * 0.7, z / r * 1.7); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()), e = new THREE.Euler().setFromQuaternion(q), turn = [e.x, e.y, e.z], at = A.clone().add(B).multiplyScalar(0.5).toArray(); c.add(bark, g, { at, turn }); if (ends) for (const [o, s] of [[B, 1], [A, -1]]) c.add(ends, new THREE.CircleGeometry(r * 0.99, 11).rotateX(-s * PI / 2), { at: o.toArray(), turn, axis: 1, seed: seed * 0.31 }); };
export const HEARTH = { top: 10.3 };
export function fireplace() {
  const c = new Piece(), r = chance(4099), W = 11, D = 3.2, H = 9.3, w = 6.0, h = 5.5, z0 = -D / 2, base = 0.55, col = []; // the opening is w wide and h high
  c.solid((W - w) / 2, H, D, [-(W + w) / 4, H / 2, 0]).solid((W - w) / 2, H, D, [(W + w) / 4, H / 2, 0]).solid(W, H - h - base, D, [0, (H + h + base) / 2, 0]).solid(w, h, 0.4, [0, h / 2, z0 + 0.2]).solid(12.2, 0.9, 4.2, [0, HEARTH.top - 0.45, 0.25]).solid(11.4, base, 4.6, [0, base / 2, 0.6]);
  // courses of stone, up the sides and over the opening
  const course = (y, tall, x0, x1) => { for (let x = x0; x < x1 - 0.05;) { let l = 0.95 + 1.25 * r(); if (x1 - x - l < 0.8) l = x1 - x; const slot = r() < 0.42 ? 'stone2' : 'stone'; c.add(slot, stone(l - 0.09, tall - 0.09, D + 0.08 * r(), r), { at: [x + l / 2, y + tall / 2, 0.06 * r()], mark: () => [0, 0] }); x += l; } };
  let y = base; for (const tall of [1.05, 0.85, 1.0, 0.8, 0.95, 0.85]) { course(y, tall, -W / 2, -w / 2); course(y, tall, w / 2, W / 2); y += tall; }
  // the arch: stones stood on end, highest in the middle
  const n = 9; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, tall = 1.72 + 0.16 * (1 - u * u) + (i === 4 ? 0.2 : 0); c.add(i % 3 === 1 ? 'stone2' : 'stone', stone((w + 0.9) / n - 0.08, tall, D + 0.2 + (i === 4 ? 0.16 : 0), r, 0.05), { at: [u * (w + 0.9) / 2, y + tall / 2 - 0.12, 0.08], turn: [0, 0, -u * 0.17] }); }
  for (const [o, tall] of [[0, 0.95], [0.95, 0.85]]) { course(y + o, tall, -W / 2, -w / 2 - 0.5 - o * 0.16); course(y + o, tall, w / 2 + 0.5 + o * 0.16, W / 2); } course(y + 1.8, 0.75, -W / 2, W / 2); course(y + 2.55, H - y - 2.55, -W / 2, W / 2);
  c.add('stone2', slab(W - 0.25, H - y, D - 0.35, 0.05), { at: [0, (H + y) / 2, -0.05] }); for (const s of [-1, 1]) c.add('stone2', slab((W - w) / 2 - 0.2, H - 0.2, D - 0.35, 0.05), { at: [s * (W + w) / 4, H / 2, -0.05] });
  // the hearth, and the mantel: one thick beam
  for (const [x, l] of [[-3.9, 3.5], [-0.1, 4.0], [3.85, 3.7]]) c.add('stone', stone(l, base, 4.5, r, 0.05), { at: [x, base / 2, 0.6] });
  c.add('wood', pad(sparing(12.2, 0.95, [0.1, 0.1, 0.1, 0.1], { c: 1, x: 12, y: 1 }), 4.1, { r: 0.1, faces: 1, mids: 5, arc: 1, bend(p) { p.y += 0.05 * noise(p.x * 0.8, p.z, 1); p.z += 0.03 * noise(p.x * 0.5, 1, 5); } }), { at: [0, HEARTH.top - 0.48, 0.25] });
  for (const s of [-1, 1]) c.add('wood', slab(0.7, 0.75, 0.9, 0.09), { at: [s * 4.4, HEARTH.top - 1.25, D / 2 + 0.25], axis: 2 });
  // inside: soot, a grate, and what burns on it
  c.add('dark', net(1, 1, (u, v) => [mix(-w / 2, w / 2, u), base + v * (h + 0.6), z0 + 0.4])); for (const s of [-1, 1]) c.add('dark', net(1, 1, (u, v) => [s * mix(w / 2, w / 2 - 0.02, u), base + v * (h + 0.4), mix(z0 + 0.4, D / 2, u)], { turned: s > 0 })); c.add('dark', slab(w, 0.1, D - 0.2), { at: [0, base + 0.02, 0] });
  for (let i = 0; i < 6; i++) c.add('dark', cord([[-1.9 + i * 0.76, base + 0.5, -0.85], [-1.9 + i * 0.76, base + 0.5, 0.9], [-1.9 + i * 0.76, base + 0.95, 1.05]], 0.06, 5, 3)); for (const s of [-1, 1]) c.add('dark', cord([[s * 1.95, base, 0.9], [s * 1.95, base + 1.5, 1.05]], 0.09, 6, 1)).add('dark', dome(0.16, 0.2, 8, 2), { at: [s * 1.95, base + 1.5, 1.05], turn: UP });
  log(c, [-1.9, base + 0.85, -0.35], [1.8, base + 0.82, -0.5], 0.36, 'dark', 'dark', 1); log(c, [-1.7, base + 0.85, 0.5], [1.95, base + 0.88, 0.4], 0.33, 'wood', 'dark', 2); log(c, [-1.25, base + 1.35, 0.35], [1.5, base + 1.55, -0.3], 0.31, 'wood', 'dark', 3);
  const glow = [], parts = []; const flame = (x, z, tall, wide, bend, a) => { const g = net(9, 4, (u, v) => { const k = u * 2 - 1, body = sin(PI * min(1, 0.16 + v * 0.84) ** 0.75) ** 0.8, X = k * wide * body + bend * v * v + 0.12 * sin(v * 7 + x * 5) * v; return [x + X * cos(a), base + 0.95 + tall * v, z + X * sin(a)]; }); parts.push([g, (i) => { const j = floor(i / 5), k = (i % 5) / 2 - 1, v = j / 9, e = (1 - k * k) ** 0.8 * (1 - v ** 1.6) * min(1, 0.35 + v * 3); return [1.25 * e, 0.5 * e * (1 - 0.65 * v), 0.09 * e * (1 - v) ** 2]; }]); };
  for (const f of [[-1.15, 0.05, 2.0, 0.42, 0.2, 0.25], [-0.55, 0.3, 2.9, 0.5, -0.25, -0.3], [0.1, -0.1, 3.4, 0.6, 0.2, 0.15], [0.65, 0.25, 2.6, 0.48, 0.3, 0.4], [1.2, -0.05, 1.9, 0.4, -0.2, -0.2], [-0.2, 0.45, 1.9, 0.42, 0.15, 0.6], [0.4, 0.5, 1.6, 0.36, -0.2, -0.5], [-0.85, -0.2, 2.5, 0.45, 0.25, 1.1], [0.9, -0.3, 2.3, 0.42, -0.2, -1.0]]) flame(...f);
  parts.push([net(8, 18, (u, v) => { const x = mix(-1.9, 1.9, u), z = mix(1.0, -0.8, v); return [x, base + 0.42 + 0.22 * noise(x * 3, z * 3, 1) + 0.18 * cos(x * 0.8), z]; }), (i) => { const u = (i % 19) / 18, v = floor(i / 19) / 8, k = clamp(noise(u * 13, v * 6, 3) * 1.6 + 0.35) * (1 - (2 * u - 1) ** 6); return [1.7 * k, 0.42 * k * k, 0.05 * k]; }]);
  for (const [g, f] of parts) { for (let i = 0; i < g.attributes.position.count; i++) glow.push(...f(i)); c.add('bulb', g); }
  const out = c.done(); out.bulb.setAttribute('color', new THREE.Float32BufferAttribute(glow, 3)); return toWall(out, -0.62);
}
export function logbasket() {
  const c = new Piece(), pts = [], r = chance(83); c.solid(4.3, 2.4, 4.3, [0, 1.2, 0], 1); for (let i = 0; i <= 9; i++) { const y = 0.12 + i * 0.27, R = 1.86 + 0.26 * sin(i / 9 * 2.2); for (const [d, k] of [[-0.02, 0], [0.09, 0.07], [0.09, 0.19]]) pts.push([R + d, y + k]); } const top = pts.at(-1)[1] + 0.05;
  c.add('basket', lathe([[0, 0.05], [1.8, 0.05], ...pts], 36)).add('basket', lathe([[2.0, top], [1.75, 1.2], [1.6, 0.3], [0, 0.3]], 24)); const R = 2.03;
  // the rim is plaited: two strands around each other
  for (const s of [0, PI]) c.add('basket', cord(Array.from({ length: 54 }, (_, i) => { const a = (i / 54) * 2 * PI, k = a * 13 + s; return [cos(a) * (R + 0.09 * cos(k)), top + 0.09 * sin(k), sin(a) * (R + 0.09 * cos(k))]; }), 0.10, 4, 90, true));
  for (const s of [-1, 1]) c.add('strap', cord([[s * 2.05, top - 0.5, -0.55], [s * 2.28, top + 0.3, -0.5], [s * 2.32, top + 0.62, 0], [s * 2.28, top + 0.3, 0.5], [s * 2.05, top - 0.5, 0.55]], 0.10, 6, 16));
  for (const [x, z, y, tilt, turn, R2] of [[-0.95, -0.4, 1.5, 0.12, 0.3, 0.52], [0.25, -0.75, 1.7, -0.08, 0.1, 0.56], [1.15, 0.0, 1.5, 0.15, -0.2, 0.48], [-0.4, 0.6, 1.65, 0.05, -0.1, 0.55], [0.75, 0.85, 1.4, -0.12, 0.25, 0.45], [-1.15, 0.65, 1.1, 0.2, 0.0, 0.4]]) { const d = V(sin(turn) * 0.35, 1, -cos(turn) * (0.25 + tilt)).normalize().multiplyScalar(1.55 + r() * 0.35), p = V(x, y, z); log(c, p.clone().sub(d.clone().multiplyScalar(0.6)).toArray(), p.clone().add(d).toArray(), R2, 'endwood', 'bark', x * 3 + 5); }
  return c.done();
}
// A piece of a trunk to put something on. The rings are drawn by colours, one to each ring of points.
export function stump() {
  const c = new Piece(), H = 4.5, n = 34, m = 18, R = (a, y) => 2.0 * (1 + 0.07 * noise(cos(a) * 1.4 + 3, sin(a) * 1.4, 1) + 0.035 * noise(cos(a) * 5, sin(a) * 5, y * 0.25)) * (1 + 0.10 * exp(-y * 1.1)); c.solid(4.1, H, 4.1, [0, H / 2, 0], 1.9);
  // the bark: long ridges that split and run together again
  const cut = 0.93, deep = [], ridge = (a, y) => { const f = (w, s) => 1 - abs(noise(cos(a) * w + s, y * 0.34, sin(a) * w)) * 2.6; return clamp(max(f(5.2, 3), f(6.1, 40)), 0, 1); };
  c.add('bark', net(12, 90, (u, v) => { const a = -u * 2 * PI, y = v * (H - 0.06), k = 1 - ridge(a, y), g = R(a, y) * (1 + 0.075 * k * (1 - 0.6 * v ** 8) - 0.03); deep.push(0.45 + 0.6 * k); return [cos(a) * g, y, sin(a) * g]; }, { closed: true })).add('bark', net(1, n * 2, (u, v) => { const a = -u * 2 * PI, g = R(a, H) * mix(1.02, cut, v); return [cos(a) * g, H - 0.06 + v * 0.02, sin(a) * g]; }));
  c.add('years', net(m, n, (u, v) => { const a = -u * 2 * PI, g = R(a, H) * cut * (1 - v) + 0.002; return [cos(a) * g + 0.1 * v, H - 0.04 + 0.04 * min(1, v * 12), sin(a) * g + 0.08 * v]; }));
  for (let i = 0; i < 3; i++) c.add('foot', lathe([[0, 0], [0.2, 0], [0.24, 0.06], [0.24, 0.12]], 8), { at: [cos(i * 2.1) * 1.4, -0.02, sin(i * 2.1) * 1.4] });
  const out = deepen(c.done(), 'bark', deep), dark = new THREE.Color('#8d5c33'), pale = new THREE.Color('#d9b27c'), heart = new THREE.Color('#a87443'); let i = 0; tinted(out.years, () => { const j = floor(i / (n + 1)), a = i % (n + 1), v = j / m, base = pale.clone().lerp(heart, soft((v - 0.25) * 3)); i++; if (j % 2) base.lerp(dark, 0.45 + 0.25 * noise(j, a * 0.4, 1)); return base.multiplyScalar(1 - 0.35 * exp(-(((a / n - 0.31) * 60) ** 2)) * (v < 0.7 ? 1 : 0)).toArray(); });
  return out;
}
export function lantern() {
  const c = new Piece(), s = 0.92, h = 2.5; c.solid(2, 0.25, 2, [0, 0.12, 0]).solid(1.7, 0.6, 1.7, [0, 3.1, 0], 0.3);
  c.add('metal', slab(2.15, 0.16, 2.15, 0.05), { at: [0, 0.16, 0] }).add('metal', slab(1.95, 0.12, 1.95, 0.05), { at: [0, 0.3, 0] }); for (const x of [-1, 1]) for (const z of [-1, 1]) { c.add('metal', slab(0.14, h, 0.14, 0.03), { at: [x * s, 0.3 + h / 2, z * s] }); c.add('metal', dome(0.12, 0.09, 6, 1), { at: [x * 0.9, 0.0, z * 0.9], turn: [PI / 2, 0, 0] }); }
  for (const k of [0, 1, 2, 3]) { const a = k * PI / 2; c.add('metal', slab(1.8, 0.1, 0.1, 0.02), { at: [sin(a) * s, 0.42, cos(a) * s], turn: [0, a, 0] }).add('metal', slab(1.8, 0.1, 0.1, 0.02), { at: [sin(a) * s, 0.3 + h - 0.06, cos(a) * s], turn: [0, a, 0] }).add('metal', slab(0.05, h, 0.05, 0.01), { at: [sin(a) * s, 0.3 + h / 2, cos(a) * s], turn: [0, a, 0] }).add('glass', new THREE.PlaneGeometry(1.75, h - 0.1), { at: [sin(a) * (s - 0.02), 0.3 + h / 2, cos(a) * (s - 0.02)], turn: [0, a, 0] }); }
  // the roof, with a chimney and a ring to carry it by
  c.add('metal', slab(2.2, 0.12, 2.2, 0.04), { at: [0, h + 0.36, 0] }).add('metal', new THREE.CylinderGeometry(0.5, 1.45, 0.62, 4, 1).rotateY(PI / 4), { at: [0, h + 0.72, 0] }).add('metal', lathe([[0.36, 0], [0.36, 0.28], [0.52, 0.3], [0.5, 0.38], [0.2, 0.52], [0, 0.55]], 16), { at: [0, h + 1.0, 0] });
  c.add('metal', new THREE.TorusGeometry(0.46, 0.055, 6, 24), { at: [0, h + 1.92, 0], turn: [0.25, 0, 0] });
  c.add('wax', lathe([[0, 0.36], [0.44, 0.36], [0.46, 0.4], [0.46, 1.42], [0.42, 1.5], [0.3, 1.46], [0, 1.4]], 20)).add('dark', tube([[0, 1.4, 0], [0.03, 1.6, 0]], 0.03, 4)).add('bulb', lathe([[0, 1.52], [0.09, 1.6], [0.125, 1.74], [0.085, 1.95], [0.03, 2.13], [0, 2.2]], 10));
  return c.done();
}
export function snowshoes() {
  const c = new Piece({ ground: false }), H = 7.4, half = (t) => 1.36 * sin(PI * clamp(t) ** 1.6) ** 0.55; // from the tail up to the round toe
  for (const s of [-1, 1]) {
    const lean = s * 0.36, z = s > 0 ? 0.42 : 0.16, put = (x, y, dz = 0) => { const X = x, Y = y - H / 2; return [X * cos(lean) - Y * sin(lean), X * sin(lean) + Y * cos(lean), z + dz + 0.22 * soft((y / H - 0.75) * 4)]; }, rim = []; c.solid(1.9, H, 0.2, [0, 0, z], 0.1, [0, 0, lean]);
    const up = (i) => sin(i / 26 * PI / 2) ** 1.15; for (let i = 0; i <= 26; i++) rim.push(put(half(up(i)), up(i) * H)); for (let i = 25; i > 0; i--) rim.push(put(-half(up(i)), up(i) * H)); c.add('wood', cord(rim, 0.115, 6, 72, true), { axis: 1 });
    c.add('wood', tube([put(0, 0.1), put(0, -0.75)], 0.12, 7), { axis: 1 }); for (const t of [0.36, 0.72]) c.add('wood', cord([put(-half(t), t * H), put(half(t), t * H)], 0.10, 6, 1));
    // the lacing, in three directions between the bars and wider apart at the ends
    const thread = (x0, y0, dx, dy, lo, hi) => { let from = null, to = null; for (let k = -60; k <= 60; k++) { const x = x0 + dx * k * 0.07, y = y0 + dy * k * 0.07; if (y > lo && y < hi && abs(x) < half(y / H) - 0.02) { from ??= [x, y]; to = [x, y]; } } if (from && hypot(to[0] - from[0], to[1] - from[1]) > 0.2) c.add('gut', cord([put(...from, 0.02), put(...to, 0.02)], 0.022, 3, 1)); };
    for (let y = 0.36 * H + 0.2; y < 0.72 * H; y += 0.3) thread(0, y, 1, 0, 0.36 * H, 0.72 * H); for (let k = -5; k <= 5; k++) for (const d of [-1, 1]) thread(k * 0.34, 0.54 * H, d * 0.5, 0.866, 0.36 * H, 0.72 * H);
    for (let k = -3; k <= 3; k++) for (const d of [-1, 1]) { thread(k * 0.42, 0.85 * H, d * 0.6, 0.8, 0.72 * H, H); thread(k * 0.40, 0.24 * H, d * 0.42, 0.9, 0, 0.36 * H); }
    c.add('strap', net(2, 6, (u, v) => { const x = mix(-0.8, 0.8, u), p = put(x, 0.55 * H + (v - 0.5) * 0.42, 0.06 + 0.16 * (1 - (x / 0.8) ** 4)); return p; }));
  }
  c.add('strap', cord([[-0.35, 0.1, 0.5], [0, 0.34, 0.62], [0.35, 0.1, 0.5]], 0.06, 5, 8));
  return c.done();
}
export function woodround() {
  const c = new Piece({ ground: false }), n = 60, R = YEARS.r, rim = (a) => 1 + 0.05 * noise(cos(a) * 1.3 + 2, sin(a) * 1.3, 4) + 0.025 * noise(cos(a) * 6, sin(a) * 6, 1); c.solid(4.4, 4.4, 0.4, [0, 0, 0.2], 0.2);
  c.add('bark', net(5, n, (u, v) => { const a = u * 2 * PI, k = [1.0, 1.06, 1.075, 1.06, 1.02, 0.985][Math.round(v * 5)] + (v > 0 && v < 1 ? 0.018 * noise(a * 14, v * 5, 2) : 0); return [cos(a) * R * rim(a) * k, sin(a) * R * rim(a) * k, [0.02, 0.1, 0.25, 0.42, 0.5, 0.47][Math.round(v * 5)]]; }, { closed: true }));
  c.add('print', net(2, n, (u, v) => { const a = u * 2 * PI, k = [0.99, 0.5, 0.001][Math.round(v * 2)]; return [cos(a) * R * rim(a) * k, sin(a) * R * rim(a) * k, 0.47]; }), { mark: () => [0, 0] });
  return c.done();
}

// ---------- the hotel bar ----------
export function marbletable() {
  const c = new Piece(), top = 4.75; c.solid(4.8, 0.3, 4.8, [0, top - 0.15, 0], 0.15).solid(2.8, 0.3, 2.8, [0, 0.15, 0], 0.15);
  c.add('marble', lathe([[0, top - 0.34], [2.2, top - 0.34], [2.36, top - 0.28], [2.4, top - 0.18], [2.38, top - 0.06], [2.3, top - 0.01], [2.2, top], [0, top]], 56)).add('brass', lathe([[2.0, top - 0.44], [2.24, top - 0.44], [2.26, top - 0.38], [2.2, top - 0.33]], 40));
  c.add('brass', lathe([[0, 0], [1.42, 0], [1.46, 0.05], [1.44, 0.12], [1.3, 0.17], [1.28, 0.24], [0.95, 0.32], [0.55, 0.52], [0.34, 0.85], [0.26, 1.3], [0.24, 1.8]], 36));
  // a stem with flutes, between two rings, opening again towards the top
  const F = 12; c.add('brass', net(6, F * 4, (u, v) => { const a = -u * 2 * PI, y = mix(1.75, top - 0.4, v), r = 0.25 + 0.05 * v + 1.35 * clamp((v - 0.45) / 0.55) ** 3; const f = (u * F) % 1, k = r * (1 - 0.13 * sqrt(max(0, 1 - (2 * f - 1) ** 2))); return [cos(a) * k, y, sin(a) * k]; }, { closed: true }));
  for (const y of [1.72, 1.9]) c.add('brass', new THREE.TorusGeometry(0.29, 0.06, 5, 20).rotateX(PI / 2), { at: [0, y, 0] });
  return c.done();
}
export const COLUMN = { bulb: 12.1 };
// A fluted column with a bowl of light on it and a globe in the bowl.
export function columnlamp() {
  const c = new Piece(); c.solid(2.8, 0.7, 2.8, [0, 0.35, 0], 0.3).solid(1.2, 9, 1.2, [0, 5, 0], 0.6);
  c.add('marble', lathe([[0, 0], [1.42, 0], [1.46, 0.06], [1.46, 0.4], [1.38, 0.48], [0, 0.48]], 48)).add('brass', lathe([[1.2, 0.48], [1.22, 0.6], [1.1, 0.68], [0.96, 0.74], [0.9, 0.95], [0.72, 1.05], [0.7, 1.2]], 40));
  const F = 14; c.add('column', net(2, F * 5, (u, v) => { const a = -u * 2 * PI, f = (u * F) % 1, k = (0.7 - 0.08 * v) * (1 - 0.17 * sqrt(max(0, 1 - (2 * f - 1) ** 2))); return [cos(a) * k, mix(1.15, 9.6, v), sin(a) * k]; }, { closed: true }));
  c.add('brass', lathe([[0.62, 9.45], [0.7, 9.5], [0.72, 9.62], [0.6, 9.72], [0.62, 9.9], [0.95, 10.1], [1.0, 10.2]], 40));
  // three steps of brass, like the crown of a tower, and the globe
  c.add('brass', lathe([[0, 10.2], [1.0, 10.2], [1.02, 10.34], [0.9, 10.36], [0.9, 10.5], [0.8, 10.52], [0.8, 10.66], [0, 10.7]], 40)); const R = 1.62; c.add('shade', lathe(Array.from({ length: 19 }, (_, i) => { const a = -PI / 2 + 0.42 + (i / 18) * (PI - 0.42); return [max(0, R * cos(a)), COLUMN.bulb + R * sin(a)]; }), 40));
  for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.4; c.add('brass', cord([[cos(a) * 0.86, 10.5, sin(a) * 0.86], [cos(a) * 1.36, 10.95, sin(a) * 1.36], [cos(a) * 1.7, 11.75, sin(a) * 1.7], [cos(a) * 1.72, 12.2, sin(a) * 1.72]], 0.055, 6, 10)); } c.add('brass', new THREE.TorusGeometry(1.7, 0.05, 6, 48).rotateX(PI / 2), { at: [0, COLUMN.bulb, 0] });
  return c.done();
}
// A round mirror with rays around it, long and short by turns.
export function sunburst() {
  const c = new Piece({ ground: false }), n = 40; c.solid(3.4, 3.4, 0.4, [0, 0, 0.3], 0.2);
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, long = i % 4 === 0 ? 3.7 : i % 2 ? 2.65 : 3.15, w = i % 4 === 0 ? 0.2 : 0.15, pos = [], p = (r, x, z) => pos.push(cos(a) * r - sin(a) * x, sin(a) * r + cos(a) * x, z); p(1.5, -w * 0.55, 0.16); p(1.5, 0, 0.27); p(1.5, w * 0.55, 0.16); p(long * 0.86, -w, 0.14); p(long * 0.86, 0, 0.26); p(long * 0.86, w, 0.14); p(long, 0, 0.13); const g = mesh(pos, [0, 3, 1, 3, 4, 1, 3, 6, 4, 1, 4, 2, 4, 5, 2, 4, 6, 5]).toNonIndexed(); g.computeVertexNormals(); g.setIndex([...Array(18).keys()]); c.add('brass', g); }
  c.add('brass', lathe([[1.42, 0.52], [1.5, 0.56], [1.62, 0.5], [1.72, 0.36], [1.74, 0.16], [1.6, 0.05]].reverse(), 60), { turn: [PI / 2, 0, 0] }).add('brass', new THREE.TorusGeometry(1.86, 0.06, 6, 60), { at: [0, 0, 0.3] });
  c.add('mirror', lathe([[0, 1.02], [0.4, 0.98], [0.8, 0.85], [1.15, 0.67], [1.44, 0.45]].reverse(), 48), { turn: [PI / 2, 0, 0] });
  const out = c.done(); spread(out.mirror, 2.9, 2.9); return out;
}
// A tall palm: long bows, each with leaves that hang from it on both sides.
export function kentia() {
  const c = new Piece(), r = chance(517), H = 3.1; c.solid(3.4, H, 3.4, [0, H / 2, 0], 1).solid(5, 3, 5, [0, 12, 0], 2);
  const F = 20; c.add('pot', net(4, F * 4, (u, v) => { const a = -u * 2 * PI, f = (u * F) % 1, R = mix(1.32, 1.72, v ** 0.8) * (1 + 0.035 * sqrt(max(0, 1 - (2 * f - 1) ** 2))); return [cos(a) * R, mix(0.12, H - 0.18, v), sin(a) * R]; }, { closed: true })).add('pot', lathe([[1.7, H - 0.2], [1.86, H - 0.16], [1.88, H - 0.04], [1.78, H], [1.66, H - 0.04], [1.62, H - 0.5]], 40)).add('pot', lathe([[0, 0], [1.36, 0], [1.42, 0.05], [1.36, 0.16], [1.3, 0.18]], 36)).add('soil', lathe([[1.64, H - 0.42], [1.0, H - 0.34], [0, H - 0.3]], 20));
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + 0.5 * (r() - 0.5), t = i / 10, tall = mix(15.6, 9.2, t ** 1.2) + r() * 0.8, out = mix(2.0, 4.3, t) * (0.9 + 0.2 * r()), b = V(cos(a) * 0.3, H - 0.4, sin(a) * 0.3), bow = new THREE.CatmullRomCurve3([b, V(cos(a) * (0.35 + 0.10 * out), mix(H, tall, 0.45), sin(a) * (0.35 + 0.10 * out)), V(cos(a) * out * 0.45, mix(H, tall, 0.88), sin(a) * out * 0.45), V(cos(a) * out * 0.85, tall, sin(a) * out * 0.85), V(cos(a) * out * 1.15, tall - 0.75 - 0.6 * t, sin(a) * out * 1.15)]);
    c.add('stem', new THREE.TubeGeometry(bow, 9, 0.065, 4)); const n = 14, pos = [], idx = [], mark = [], side = V(-sin(a), 0, cos(a));
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
      const q = k / (n - 1), at = bow.getPointAt(0.50 + 0.495 * q), T = bow.getTangentAt(0.50 + 0.495 * q), l = 2.35 * sin(PI * (0.20 + 0.70 * q)) ** 0.8 * (0.9 + 0.2 * r()), w = 0.17 + 0.06 * r(), way = side.clone().multiplyScalar(s * (0.92 - 0.55 * q)).addScaledVector(T, 0.42 + 0.6 * q).normalize(), wide = T.clone().addScaledVector(way, -T.dot(way)).normalize(), o = pos.length / 3, fall = 0.52 + 0.25 * r();
      for (const [f, W] of [[0, 0.25], [0.35, 1], [0.72, 0.72], [1, 0.02]]) { const p = at.clone().addScaledVector(way, l * f); p.y -= l * fall * f * f - 0.10 * f; for (const e of [-1, 0, 1]) { pos.push(p.x + wide.x * w * W * e, p.y + wide.y * w * W * e - (e ? 0.05 * W : 0), p.z + wide.z * w * W * e); mark.push(0, e ? 0.05 : 0.6); } }
      for (let j = 0; j < 3; j++) for (let e = 0; e < 2; e++) { const A = o + j * 3 + e; idx.push(A, A + 1, A + 3, A + 1, A + 4, A + 3); }
    }
    c.add('leaf', mesh(pos, idx, mark));
  }
  return c.done();
}

// ---------- on the floor ----------
export const LAID = { plaid: [15, 10], fanrug: [16, 11], hide: [13.4, 11] };
const laid = ([w, d], o, thick = 0.15) => pad(o, thick, { r: thick * 0.7, rb: 0.02, crown: 0, back: 0, faces: 5, mids: 1, arc: 2, open: true, bend(p, k) { const e = k.s > 0.9 ? 1 : 0; if (k.side >= 0) p.z += 0.03 * noise(p.x * 0.4, p.y * 0.4, 2); p.x += 0.05 * e * noise(p.y * 0.7, 3, 1); p.y += 0.05 * e * noise(p.x * 0.6, 7, 1); }, mark: () => [0, 0] });
export function plaid(by = 1) {
  const c = new Piece(), size = larger(LAID.plaid, by), [w, d] = size, r = chance(9); c.add('rug', laid(size, sparing(w, d, [0.12, 0.12, 0.12, 0.12], { c: 1, x: twos(24 * by), y: twos(16 * by) }), 0.2), { at: [0, 0.11, 0], turn: UP });
  for (const s of [-1, 1]) for (let z = -d / 2 + 0.15; z < d / 2 - 0.05; z += 0.3) { const x = s * w / 2, l = 0.8 + 0.12 * r(), a = (r() - 0.5) * 0.2; c.add('fringe', cord([[x - s * 0.05, 0.12, z], [x + s * l * 0.45, 0.09, z + a * 0.3], [x + s * l, 0.05, z + a]], 0.055, 4, 2)); } // twisted, so there are fewer and thicker ones
  return c.done();
}
export function fanrug(by = 1) { const c = new Piece(), size = larger(LAID.fanrug, by), [w, d] = size; c.add('rug', laid(size, sparing(w, d, [0.2, 0.2, 0.2, 0.2], { c: 2, x: twos(26 * by), y: twos(18 * by) }), 0.2), { at: [0, 0.11, 0], turn: UP }); return c.done(); }
export function hiderug(by = 1) {
  // neck, four legs and a tail, of a skin that was never quite even
  const half = [[0, 5.0], [0.9, 5.25], [1.5, 4.7], [2.1, 4.1], [3.5, 4.15], [4.9, 4.7], [5.7, 4.3], [5.5, 3.2], [4.7, 2.2], [4.4, 0.8], [4.5, -0.8], [4.9, -2.2], [6.0, -3.3], [6.4, -4.4], [5.6, -4.9], [4.1, -4.3], [2.4, -4.35], [1.0, -4.8], [0.25, -5.35]], other = half.slice(1).reverse().map(([x, y]) => [-x * 0.98 - 0.05 * sin(y * 3), y * 1.01 - 0.06]);
  const o = new THREE.CatmullRomCurve3([...half, ...other].reverse().map(([x, y]) => V(x * by, y * by, 0)), true, 'catmullrom', 0.5).getSpacedPoints(120).slice(0, -1).map((p) => [p.x, p.y]), c = new Piece(), g = pad(o, 0.12, { r: 0.08, rb: 0.02, crown: 0, back: 0, faces: 4, mids: 1, arc: 2, open: true, bend(p, k) { if (k.side >= 0) p.z += 0.05 * noise(p.x * 0.55, p.y * 0.55, 2) + 0.03; }, mark: () => [0, 0] });
  c.add('rug', g, { at: [0, 0.07, 0], turn: UP }); return c.done();
}
