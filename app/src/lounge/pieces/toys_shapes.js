// The shapes of the small things on tables. One looks at these from as close as at the player, so they have edges that catch the light, and faces.
import * as THREE from 'three';
import { Piece, V, cord, lathe, pad, slab, smooth } from '../shape.js';
import { bow, chance, clamp, limb, melted, mix, skin, tipped, toCapsule, toEgg } from './loud_kit.js';
import { LETTERS } from '../../lib/wordmark.ts';
const { PI, sin, cos, abs, max, min, hypot, sqrt, round } = Math;

// ---------- tools ----------
const ball = (r, n = 14, m = 9) => new THREE.SphereGeometry(r, n, m);
// The part of a ball around its top, as far down as `to`.
const cap = (r, to = PI / 2, n = 16, m = 4) => new THREE.SphereGeometry(r, n, m, 0, 2 * PI, 0, to);
const atEnds = (t) => (1 - cos(t * PI)) / 2; // more rings where a limb is round
const FRONT = [PI / 2, 0, 0]; // what points up points to the front
const mesh = (pos, nor, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return nor ? g : smooth(g); };
// Turned on a lathe, with edges: at a corner of the outline both sides stay flat right up to it. With `r` the light goes round a narrow bevel between them,
// which costs as much as another ring. The outline goes from the bottom outside up. `from` and `to`: only a part of the way round.
export function spun(pts, n = 24, { r = 0, from = 0, to = 2 * PI } = {}) {
  const dir = pts.slice(1).map((p, i) => { const l = hypot(p[0] - pts[i][0], p[1] - pts[i][1]) || 1; return [(p[0] - pts[i][0]) / l, (p[1] - pts[i][1]) / l, l]; }), out = ([x, y]) => [y, -x], rows = [];
  pts.forEach(([x, y], i) => {
    const a = dir[i - 1], b = dir[i]; if (!a || !b) { const N = out(a ?? b); rows.push([x, y, ...(x < 1e-4 ? [0, Math.sign(N[1]) || 1] : N)]); return; }
    if (a[0] * b[0] + a[1] * b[1] > 0.8) { const N = [a[1] + b[1], -a[0] - b[0]], l = hypot(...N); rows.push([x, y, N[0] / l, N[1] / l]); return; }
    const p = min(r, a[2] / 3), q = min(r, b[2] / 3); rows.push([x - a[0] * p, y - a[1] * p, ...out(a)], [x + b[0] * q, y + b[1] * q, ...out(b), !r]);
  });
  const pos = [], nor = [], idx = [], w = n + 1; for (const [x, y, nx, ny] of rows) for (let j = 0; j <= n; j++) { const a = from + (j / n) * (to - from); pos.push(x * cos(a), y, -x * sin(a)); nor.push(nx * cos(a), ny, -nx * sin(a)); }
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n && !rows[i][4]; j++) { const a = (i - 1) * w + j, c = a + w; if (rows[i - 1][0] > 1e-4) idx.push(a, a + 1, c); if (rows[i][0] > 1e-4) idx.push(a + 1, c + 1, c); }
  return mesh(pos, nor, idx);
}
// A round bar from one point to another.
export function rod(a, b, r, n = 8, r2 = r) { const A = V(...a), d = V(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r2, r, l, n, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(...A.addScaledVector(d, l / 2).toArray()); }
const plate = (w, h, d) => new THREE.BoxGeometry(w, h, d); // too thin for its edges to be seen
// How far it is to a bar that gets thinner.
const toCone = (x, y, z, a, b, ra, rb) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z)); return sqrt((x - a[0] - X * t) ** 2 + (y - a[1] - Y * t) ** 2 + (z - a[2] - Z * t) ** 2) - ra - (rb - ra) * t; };
// Something painted or stuck on: an outline, seen from outside and against the clock, laid onto a surface that `at` gives a point of for each x and y.
export function sticker(outline, at, n = 2) {
  const N = outline.length, c = outline.reduce((s, p) => [s[0] + p[0] / N, s[1] + p[1] / N], [0, 0]), pos = [...at(...c)], idx = [];
  for (let k = 1; k <= n; k++) for (let i = 0; i < N; i++) { const t = k / n, [x, y] = outline[i]; pos.push(...at(c[0] + (x - c[0]) * t, c[1] + (y - c[1]) * t)); const a = 1 + (k - 1) * N + i, b = 1 + (k - 1) * N + (i + 1) % N; if (k === 1) idx.push(0, a, b); else idx.push(a - N, a, b, a - N, b, b - N); }
  return mesh(pos, null, idx);
}
export const oval = (x, y, a, b = a, n = 14, turn = 0) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * PI, u = a * cos(t), v = b * sin(t); return [x + u * cos(turn) - v * sin(turn), y + u * sin(turn) + v * cos(turn)]; });
// Where a ray meets the skin of what `far` measures, and a hair in front of it.
export function hit(far, o, d, off = 0.008) { let t = 0; const l = hypot(...d); d = d.map((v) => v / l); for (let i = 0; i < 40; i++) { const h = far(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (h < 0.0008 || t > 9) break; t += h * 0.9; } return o.map((v, i) => v + d[i] * (t - off)); }
export const before = (far, off) => (x, y) => hit(far, [x, y, 4], [0, 0, -1], off); // looked at from the front
// The same on the skin as it is drawn. Its triangles cut corners, so at a tight bend, like a toe or a paw, it lies further in than what it was made from.
function seen(g, off) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); return (x, y) => { ray.set(V(x, y, 4), V(0, 0, -1)); return [x, y, ray.intersectObject(m)[0].point.z + off]; }; }
// Drawn paths of the logo, in its own points: M, C, L and Z are all there is.
function path(d, bends = 1) {
  const out = []; let now;
  for (const [, c, nums] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const v = nums.trim().split(/[\s,]+/).map(Number); if (c === 'M') { out.push(now = [[v[0], v[1]]]); continue; } if (c === 'L') { now.push([v[0], v[1]]); continue; }
    for (let i = 0; c === 'C' && i < v.length; i += 6) { const a = now.at(-1); for (let k = 1; k <= bends; k++) { const t = k / bends, u = 1 - t; now.push([0, 1].map((j) => u ** 3 * a[j] + 3 * u * u * t * v[i + j] + 3 * u * t * t * v[i + 2 + j] + t ** 3 * v[i + 4 + j])); } }
  }
  return out.map((p) => (hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.5 ? p.slice(0, -1) : p));
}
// An outline carried from the back to the front: for each step how far in it is, across and up, and where. Its ends are flat.
function carried(outline, [mx, my], steps) {
  const N = outline.length, W = max(...outline.map((p) => abs(p[0] - mx))), H = max(...outline.map((p) => abs(p[1] - my))), pos = [], idx = [];
  for (const [d, z] of steps) for (const [x, y] of outline) pos.push(mx + (x - mx) * (1 - d / W), my + (y - my) * (1 - d / H), z);
  for (let k = 1; k < steps.length; k++) for (let i = 0; i < N; i++) { const a = (k - 1) * N + i, b = (k - 1) * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); }
  const e = pos.length / 3; pos.push(mx, my, steps[0][1], mx, my, steps.at(-1)[1]); for (let i = 0; i < N; i++) { idx.push(e, (i + 1) % N, i); const o = (steps.length - 1) * N; idx.push(e + 1, o + i, o + (i + 1) % N); }
  return mesh(pos, null, idx);
}
// Paint is one material for everything here, with a colour at every corner: white where a tint says it.
function painted(c) { const out = c.done(); for (const g of Object.values(out)) if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return out; }
// Tipped back by `lean`, made `k` times as big and put by `at`: so that it stands in the middle of its place, whatever sticks out of it.
export function moved(parts, at, k = 1, lean = 0) { for (const g of Object.values(parts)) { g.rotateX(lean).scale(k, k, k).translate(...at); g.computeBoundingBox(); g.computeBoundingSphere(); } return parts; }
const vec = (p) => p.map(([x, y]) => new THREE.Vector2(x, y));

// ---------- Seedee itself ----------
// The logo (brand/logo.svg) as it would be if it stood there: `put` takes its points to ours.
export function figure() {
  const c = new Piece(), S = 250, foot = 0.685, put = ([x, y]) => [(x - 332) / S, foot + (392 - y) / S], face = 0.46, lean = 0.38;
  const outline = path('M62 128C150 96 514 96 602 128C640 142 646 200 644 260C642 330 634 366 596 376C500 398 164 398 68 376C30 366 22 330 20 260C18 200 24 142 62 128Z', 5)[0].map(put).reverse(), mid = foot + 0.57, round_ = [0, 1, 2, 3].map((i) => i / 3 * PI / 2).map((a) => [0.2 * (1 - sin(a)), face - 0.2 * (1 - cos(a))]);
  c.solid(2.2, 0.95, 0.8, [0, mid, 0], 0.3).solid(0.4, 0.7, 0.4, [-0.52, 0.3, 0], 0.2).solid(0.4, 0.7, 0.4, [0.52, 0.3, 0], 0.2);
  c.add('body', carried(outline, [0, mid], [[0.26, -face], ...round_.map(([d, z]) => [d, -z]), ...round_.toReversed(), [0.26, face]]));
  for (const s of [-1, 1]) {
    const [x, y] = put([332 + s * 114, 104]), z = 0.27;
    c.add('body', ball(0.256, 24, 10), { at: [x, y, z] }).add('inks', cap(0.19, 1.5, 24, 3), { at: [x, y + 0.008, z + 0.105], turn: FRONT, ink: '#ffffff' });
    c.add('body', cap(0.206, 1.5, 26, 4), { at: [x, y + 0.03, z + 0.1], turn: [-0.02, 0, -s * 0.14] }); // the lid, lower towards the outside
    c.add('inks', ball(0.083, 14, 6), { at: [x + 0.036, y - 0.05, z + 0.262], turn: [0.1, 0.18, 0], scale: [1, 1.1, 0.5], ink: '#0a0a0a' }).add('inks', ball(0.026, 8, 4), { at: [x + 0.069, y - 0.012, z + 0.296], ink: '#ffffff' });
    c.add('body', cap(0.33, 1.85, 18, 5), { at: [s * 0.5, 0.07, 0.1], scale: [0.86, 0.78, 1.12] }).add('body', rod([s * 0.5, 0.2, 0], [s * 0.5, foot + 0.12, 0], 0.17, 16));
  }
  const holes = path(LETTERS), front = ([x, y]) => [...put([x, y])]; const shape = (p, h = []) => new THREE.ShapeGeometry(Object.assign(new THREE.Shape(vec(p.map(front))), { holes: h.map((q) => new THREE.Path(vec(q.map(front)))) }));
  holes.forEach((p, i) => { if (p.length > 8 && !(i === 4)) c.add('disc', shape(p, i === 3 ? [holes[4]] : []), { at: [0, -0.02, face + 0.004] }); });
  // the disc comes out where the mouth is, and hangs a little to the front
  c.add('line', cord([[150, 334], [214, 346], [332, 351], [450, 346], [514, 334]].map((p) => [...put(p), face]), 0.022, 5, 10));
  const at = [0, foot - 0.13, face - 0.02 + 0.27 * sin(lean)], turn = [PI / 2 - lean, 0, 0], R = (v) => v / S, k = 0.045;
  const put_ = (slot, g, ink) => c.add(slot, g, { at, turn, ink });
  put_('inks', spun([[R(150) - 0.02, -k], [R(150), -k + 0.02], [R(150), k - 0.02], [R(150) - 0.02, k], [R(130), k]], 48), '#0a0a0a'); put_('inks', spun([[0, -k], [R(150) - 0.02, -k]].reverse(), 48), '#0a0a0a');
  put_('disc', spun([[R(130), k - 0.008], [R(45), k - 0.008]], 48)); put_('inks', spun([[R(45), k], [R(22), k]], 32), '#0a0a0a'); put_('glint', spun([[R(22), k - 0.004], [0, k - 0.004]], 24));
  for (const a of [9, 189]) put_('glint', spun([[R(130), k - 0.003], [R(45), k - 0.003]], 6, { from: a * PI / 180, to: (a + 22) * PI / 180 }));
  return moved(painted(c), [0, 0, -0.13]);
}

// ---------- the fifties ----------
// A coil of tin, bent: rings on a string.
const hose = (pts, r, n = 8, m = 10) => limb(pts, (t) => r * (0.82 + 0.18 * cos(t * n * 2 * PI)), { n: n * 2, m });
export function robot() {
  const c = new Piece(), red = '#c8392b', cream = '#efe4c8', dark = '#1d1f24', yellow = '#e9b83a';
  c.solid(1.0, 1.0, 0.7, [0, 1.18, 0]).solid(0.7, 0.55, 0.55, [0, 2.0, 0]).solid(0.36, 0.7, 0.5, [-0.26, 0.35, 0]).solid(0.36, 0.7, 0.5, [0.26, 0.35, 0]);
  c.add('body', slab(1.04, 0.98, 0.7, 0.07), { at: [0, 1.17, 0] }).add('metal', slab(1.1, 0.07, 0.76, 0.03), { at: [0, 0.7, 0] }).add('metal', slab(1.1, 0.06, 0.76, 0.03), { at: [0, 1.66, 0] });
  c.add('body', slab(0.78, 0.54, 0.58, 0.07), { at: [0, 2.04, 0] }).add('metal', spun([[0.2, 0], [0.2, 0.12]], 14), { at: [0, 1.67, 0] });
  // the face
  for (const s of [-1, 1]) {
    c.add('metal', spun([[0.155, 0], [0.155, 0.05], [0.115, 0.07]], 24), { at: [s * 0.19, 2.12, 0.28], turn: FRONT }).add('inks', cap(0.125, 1.2, 20, 3), { at: [s * 0.19, 2.12, 0.275], turn: FRONT, ink: yellow }).add('inks', cap(0.055, 1.5, 14, 2), { at: [s * 0.17, 2.12, 0.368], turn: FRONT, scale: [1, 0.6, 1], ink: dark });
    c.add('inks', spun([[0.13, 0], [0.13, 0.07], [0.07, 0.1], [0.07, 0.17], [0, 0.19]], 10), { at: [s * 0.38, 2.04, 0], turn: [0, 0, -s * PI / 2], ink: red });
    // arms of coiled tin, and hands to hold on to things
    c.add('metal', spun([[0.19, 0], [0.19, 0.06], [0.1, 0.12]], 12), { at: [s * 0.51, 1.42, 0], turn: [0, 0, -s * PI / 2] }).add('metal', hose([[s * 0.58, 1.42, 0], [s * 0.76, 1.36, 0.02], [s * 0.8, 1.12, 0.1], [s * 0.78, 0.94, 0.24]], 0.1, 8, 8));
    c.add('inks', new THREE.TorusGeometry(0.115, 0.04, 5, 8, 1.5 * PI), { at: [s * 0.77, 0.84, 0.33], turn: [0.5, 0, -0.25 * PI], ink: red });
    // one foot before the other
    const z = s * 0.09; c.add('metal', slab(0.34, 0.44, 0.4, 0.05), { at: [s * 0.27, 0.46, z * 0.5] }).add('body', slab(0.42, 0.26, 0.66, 0.07), { at: [s * 0.27, 0.13, 0.07 + z] });
    for (const y of [0.4, 0.52]) c.add('inks', plate(0.35, 0.025, 0.41), { at: [s * 0.27, y, z * 0.5], ink: dark });
  }
  c.add('inks', slab(0.4, 0.13, 0.03, 0.012), { at: [0, 1.88, 0.292], ink: dark }); for (let i = 0; i < 5; i++) c.add('metal', plate(0.03, 0.12, 0.03), { at: [(i - 2) * 0.075, 1.88, 0.3] });
  c.add('metal', cord(Array.from({ length: 25 }, (_, i) => { const a = i / 6 * 2 * PI; return [0.055 * cos(a), 2.31 + i * 0.0076, 0.055 * sin(a)]; }), 0.013, 3, 26)).add('inks', ball(0.075, 12, 7), { at: [0, 2.54, 0], ink: red });
  // what is printed on its chest: a dial, lamps, and air holes
  c.add('inks', slab(0.8, 0.66, 0.03, 0.012), { at: [0, 1.2, 0.35], ink: cream }).add('metal', spun([[0.185, 0], [0.185, 0.04], [0.155, 0.05]], 32), { at: [-0.17, 1.29, 0.36], turn: FRONT }).add('inks', spun([[0.16, 0], [0, 0]], 32), { at: [-0.17, 1.29, 0.385], turn: FRONT, ink: '#fbf6e8' });
  for (let i = 0; i < 7; i++) { const a = PI * (1 - i / 6); c.add('inks', plate(0.014, 0.035, 0.008), { at: [-0.17 + 0.125 * cos(a), 1.26 + 0.125 * sin(a), 0.388], turn: [0, 0, a - PI / 2], ink: i > 4 ? red : dark }); }
  c.add('inks', plate(0.018, 0.14, 0.01), { at: [-0.135, 1.31, 0.392], turn: [0, 0, -0.6], ink: red }).add('inks', cap(0.02, 1.5, 8, 2), { at: [-0.17, 1.26, 0.39], turn: FRONT, ink: dark });
  [red, yellow, '#3f8f86'].forEach((ink, i) => c.add('inks', cap(0.055, 1.5, 14, 2), { at: [0.24, 1.42 - i * 0.145, 0.362], turn: FRONT, ink })); for (let i = 0; i < 3; i++) c.add('inks', plate(0.62, 0.025, 0.01), { at: [0, 0.99 - i * 0.05 + 0.02, 0.367], ink: dark });
  for (const x of [-1, 1]) for (const y of [0.76, 1.58]) c.add('metal', cap(0.028, 1.5, 6, 2), { at: [x * 0.46, y, 0.35], turn: FRONT });
  // the key it is wound up with
  c.add('brass', rod([0.5, 1.05, -0.12], [0.86, 1.05, -0.12], 0.035, 8)); for (const s of [-1, 1]) c.add('brass', new THREE.TorusGeometry(0.105, 0.03, 4, 12), { at: [0.9, 1.05 + s * 0.12, -0.12], scale: [1, 1.05, 1.2] });
  return painted(c);
}
// A racing car of wood with a peg at the wheel.
export function racer() {
  const c = new Piece(), y0 = 0.42; c.solid(0.5, 0.45, 2.0, [0, 0.45, 0], 0.2); for (const z of [-0.66, 0.66]) c.solid(1.1, 0.5, 0.5, [0, 0.33, z], 0.25);
  // from the tail to the nose; what is cut away for the driver is hidden by the padding around the hole
  const wide = (t) => 0.335 * sqrt(clamp(1 - (1 - min(1, t / 0.62)) ** 2.4)) * (t > 0.62 ? 1 - 0.34 * ((t - 0.62) / 0.38) ** 2 : 1) * (t > 0.97 ? sqrt(clamp(1 - ((t - 0.97) / 0.0301) ** 2)) * 0.25 + 0.75 : 1), n = 20, m = 16, pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const t = i > n - 4 ? 1 - [0, 0.006, 0.016, 0.034][n - i] : 0.95 * (i / (n - 3)) ** 1.12, w = max(0.001, wide(t)), h = w * (1.05 + 0.22 * sin(min(1, t / 0.8) * PI)); for (let j = 0; j < m; j++) { const a = (j / m) * 2 * PI, k = 2 / 2.6, x = Math.sign(cos(a)) * abs(cos(a)) ** k, y = Math.sign(sin(a)) * abs(sin(a)) ** k; pos.push(w * x, y0 + 0.05 + h * y * (y > 0 ? 1.0 : 0.62), -1.2 + 2.4 * t); if (i) { const p = (i - 1) * m + j, q = (i - 1) * m + (j + 1) % m; idx.push(p, q, p + m, q, q + m, p + m); } } }
  idx.push(...Array.from({ length: m - 2 }, (_, j) => [n * m, n * m + j + 1, n * m + j + 2]).flat()); c.add('body', mesh(pos, null, idx));
  c.add('inks', spun([[0.29, 0], [0.27, 0.05], [0.235, 0.06], [0.215, 0.03], [0.2, -0.02], [0, -0.02]], 18), { at: [0, 0.845, -0.2], scale: [0.84, 1, 1.15], ink: '#2a1a12' });
  // the driver
  c.add('wood', spun([[0.15, -0.1], [0.165, 0.1], [0.1, 0.2]], 14), { at: [0, 0.82, -0.24], axis: 1 }).add('wood', ball(0.185, 14, 8), { at: [0, 1.17, -0.24], axis: 1 }).add('inks', cap(0.2, 1.5, 16, 4), { at: [0, 1.185, -0.25], turn: [-0.28, 0, 0], ink: '#f2ead8' }).add('inks', new THREE.TorusGeometry(0.193, 0.02, 3, 16).rotateX(PI / 2), { at: [0, 1.19, -0.25], turn: [-0.28, 0, 0], ink: '#2a2320' });
  for (const s of [-1, 1]) c.add('inks', cap(0.058, 1.3, 10, 2), { at: [s * 0.064, 1.2, -0.085], turn: [PI / 2 - 0.1, 0, -s * 0.3], ink: '#2a2320' });
  // wheels, with tyres and pins
  for (const [z, r] of [[-0.68, 0.36], [0.7, 0.31]]) {
    c.add('metal', rod([-0.56, r, z], [0.56, r, z], 0.035, 8));
    for (const s of [-1, 1]) { const turn = [0, 0, -s * PI / 2], at = [s * 0.4, r, z]; c.add('inks', spun([[r * 0.7, -0.02], [r - 0.05, -0.02], [r - 0.01, 0.01], [r, 0.09], [r - 0.01, 0.17], [r - 0.05, 0.2], [r * 0.72, 0.2]], 17), { at, turn, ink: '#26211f' }).add('wood', spun([[r * 0.73, 0.185], [r * 0.55, 0.205], [r * 0.5, 0.17], [0, 0.17]], 16), { at, turn, axis: 1, seed: z + s }).add('metal', cap(0.05, 1.5, 7, 2), { at: [s * 0.572, r, z], turn }).add('inks', spun([[0, -0.02], [r * 0.7, -0.02]].reverse(), 14), { at, turn, ink: '#26211f' }); }
  }
  // its number, on the bonnet and on both sides
  const over = (x, z) => { const t = (z + 1.2) / 2.4, w = wide(t), h = w * (1.05 + 0.22 * sin(min(1, t / 0.8) * PI)), k = 2.6; return y0 + 0.05 + h * (1 - min(1, abs(x) / w) ** k) ** (1 / k); }, lie = (x, y) => [x, over(x, 0.42 - y) + 0.006, 0.42 - y], lie2 = (x, y) => [x, over(x, 0.42 - y) + 0.012, 0.42 - y];
  c.add('inks', sticker(oval(0, 0, 0.19, 0.19, 20), lie, 3), { ink: '#f2ead8' }); for (const p of [[[-0.09, 0.07], [0.09, 0.07], [0.09, 0.11], [-0.09, 0.11]], [[-0.045, -0.12], [0.0, -0.12], [0.09, 0.075], [0.04, 0.075]]]) c.add('inks', sticker(p, lie2, 1), { ink: '#26211f' });
  // a windscreen, and air for an engine it hasn't got
  c.add('inks', pad([[-0.15, -0.09], [0.15, -0.09], [0.13, 0.05], [0.07, 0.1], [-0.07, 0.1], [-0.13, 0.05]], 0.022, { r: 0.008, faces: 1, mids: 1, arc: 1 }), { at: [0, 0.93, 0.11], turn: [-0.42, 0, 0], ink: '#d5e4e2' }); c.add('inks', sticker(oval(0, 0.49, 0.135, 0.085, 12), (x, y) => [x, y, 1.204], 1), { ink: '#26211f' }); for (let i = 0; i < 5; i++) c.add('metal', plate(0.014, [0.09, 0.14, 0.155, 0.14, 0.09][i], 0.014), { at: [(i - 2) * 0.05, 0.49, 1.208] });
  return painted(c);
}
// A humming top of tin, that has run out and leans on its side.
export function top() {
  const c = new Piece({ ground: false }), R = 0.92, prof = (v) => { const a = v * PI / 2; return [0.09 + (R - 0.09) * sin(a) ** 0.8, 0.30 + 0.46 * (1 - cos(a))]; }, up = (v) => { const a = v * PI / 2; return [0.12 + (R - 0.12) * cos(a) ** 0.7, 0.86 + 0.42 * sin(a)]; };
  const low = Array.from({ length: 8 }, (_, i) => prof(i / 7)), P = Array.from({ length: 10 }, (_, i) => up(i / 9)), put = (slot, g, ink) => c.add(slot, g, { ink });
  put('body', spun([...low, [R + 0.03, 0.77], [R + 0.03, 0.85], P[0]], 36)); c.add('metal', new THREE.TorusGeometry(R + 0.03, 0.022, 4, 40).rotateX(PI / 2), { at: [0, 0.81, 0] });
  // bands around its shoulder: rays, a line, and little squares
  put('inks', spun([P[0], P[1], P[2]], 36), '#f4ead2'); put('body', spun([P[2], P[3], P[4], P[5], P[6]], 36)); put('inks', spun([P[6], P[7]], 30), '#f4ead2'); put('body', spun([P[7], P[8], P[9]], 24));
  const on = (v, a, off = 0.013) => { const [x, y] = up(v); return [(x + off) * cos(a), y + off, -(x + off) * sin(a)]; };
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, w = PI / 12, ink = ['#e2a72e', '#2f7f86', '#f4ead2'][i % 3]; const p = [...on(0.23, a - w), ...on(0.23, a), ...on(0.23, a + w), ...on(0.42, a - w * 0.62), ...on(0.42, a + w * 0.62), ...on(0.62, a)]; c.add('inks', mesh(p, null, [0, 1, 3, 1, 4, 3, 1, 2, 4, 3, 4, 5]), { ink }); }
  for (let i = 0; i < 24; i += 2) { const a = (i / 24) * 2 * PI, w = PI / 24; c.add('inks', mesh([...on(0.035, a - w), ...on(0.035, a + w), ...on(0.2, a - w), ...on(0.2, a + w), ...on(0.11, a - w), ...on(0.11, a + w)], null, [0, 1, 4, 1, 5, 4, 4, 5, 2, 5, 3, 2]), { ink: '#26282e' }); }
  put('metal', spun([[0, 0], [0.03, 0.02], [0.05, 0.16], [0.13, 0.2], [0.14, 0.32]], 14)); put('metal', spun([[0.17, 1.24], [0.17, 1.3], [0.1, 1.34], [0.055, 1.36], [0.055, 1.86]], 14)); for (let i = 0; i < 5; i++) c.add('metal', new THREE.TorusGeometry(0.056, 0.014, 3, 10).rotateX(PI / 2 + 0.2), { at: [0, 1.44 + i * 0.08, 0] });
  c.add('wood', ball(0.185, 20, 12), { at: [0, 2.0, 0], scale: [1, 0.94, 1] });
  // it lies on its tip and on the lowest of its belly
  return moved(painted(c), [0, 0, -0.62], 1, min(...low.map(([x, y]) => Math.atan2(y, x))));
}

// ---------- dolls and animals ----------
// Nesting dolls: three sisters.
const DOLL = [[0, 0], [0.62, 0], [0.7, 0.03], [0.8, 0.3], [0.99, 0.82], [1, 1.1], [0.93, 1.42], [0.76, 1.72], [0.7, 1.86], [0.73, 2.05], [0.74, 2.24], [0.66, 2.48], [0.48, 2.68], [0.22, 2.79], [0, 2.81]];
export function dolls() {
  const c = new Piece();
  [[-0.36, -0.12, 0.62, 0.1], [0.52, 0.14, 0.47, -0.12], [-0.02, 0.66, 0.31, 0.05]].forEach(([x, z, k, ry], n) => {
    c.solid(1.5 * k, 2.7 * k, 1.5 * k, [x, 1.35 * k, z], 0.7 * k);
    const line = new THREE.SplineCurve(vec(DOLL.slice(2))).getPoints([15, 13, 11][n]).map((p) => [max(0, p.x), p.y]), radius = (y) => { let i = 1; while (i < line.length - 1 && line[i][1] < y) i++; const [a, b] = [line[i - 1], line[i]], t = clamp((y - a[1]) / (b[1] - a[1] || 1)); return mix(a[0], b[0], t); };
    const o = (more = {}) => ({ at: [x, 0, z], turn: [0, ry, 0], scale: [k, k, k], ...more }), on = (off) => (u, v) => { const r = radius(v) + off, a = u / max(0.3, r); return [r * sin(a), v, r * cos(a)]; };
    const cut = 1.42, low = line.filter((p) => p[1] < cut), high = line.filter((p) => p[1] >= cut), R = radius(cut), N = [22, 18, 16][n];
    c.add('body', spun([[0, 0], [0.6, 0], [0.68, 0.04], ...low.slice(1), [R, cut - 0.015]], N), o()).add('scarf', spun([[R, cut + 0.015], ...high.slice(1)], N), o()).add('inks', spun([[R - 0.02, cut - 0.016], [R - 0.02, cut + 0.016]], N), o({ ink: '#5a3a20' }));
    // a face, hair with a parting, cheeks
    const put = (p, off, ink, m = 2) => c.add('inks', sticker(p, on(off), m), o({ ink })); put(oval(0, 2.17, 0.46, 0.415, 16), 0.03, '#5a3320', 3); put(oval(0, 2.13, 0.41, 0.36, 14), 0.042, '#f3d3b0');
    for (const s of [-1, 1]) { put(oval(s * 0.19, 2.35, 0.25, 0.13, 10, -s * 0.5), 0.06, '#5a3320'); put(oval(s * 0.26, 2.06, 0.085, 0.07, 7), 0.054, '#e58a76', 1); put(oval(s * 0.145, 2.15, 0.036, 0.05, 6), 0.058, '#1f1a1c', 1); }
    put([[-0.085, 1.975], [-0.045, 1.935], [0, 1.922], [0.045, 1.935], [0.085, 1.975], [0, 1.955]], 0.058, '#b8322c', 1);
    // the apron with a flower on it
    put(oval(0, 0.78, 0.56, 0.56, 18), 0.018, '#f3e6c8'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + 0.3; put(oval(0.17 * cos(a), 0.86 + 0.17 * sin(a), 0.12, 0.085, 7, a), 0.042 + (i % 2) * 0.006, ['#c8372d', '#dd6a3f'][i % 2], 1); } put(oval(0, 0.86, 0.075, 0.075, 7), 0.058, '#eebb45', 1);
    for (const s of [-1, 1]) { put(oval(s * 0.2, 0.52, 0.15, 0.06, 7, s * 0.6), 0.042, '#3f7a4c', 1); }
    for (const s of [-1, 1]) c.add('scarf', ball(0.1, 6, 3), { at: [x + k * (s * 0.12 * cos(ry) + 0.8 * sin(ry)), 1.6 * k, z + k * 0.8 * cos(ry)], scale: [k * 1.35, k * 0.75, k * 0.6], turn: [0, 0, s * 0.45] });
  });
  return painted(c);
}
// A duck for the bath, that would rather listen.
export function duck() {
  const c = new Piece(), H = [0, 1.33, 0.34];
  const far = (x, y, z) => { const body = toEgg(x, y, z, [0, 0.56, -0.06], [0.72, 0.52, 0.88]), chest = toEgg(x, y, z, [0, 0.66, 0.32], [0.56, 0.5, 0.5]), tail = toEgg(x, y * 0.86 + z * 0.5, z * 0.86 - y * 0.5, [0, 0.15, -1.04], [0.34, 0.2, 0.4]), head = toEgg(x, y, z, H, [0.5, 0.47, 0.49]); return max(0.02 - y, melted(melted(melted(body, chest, 0.2), tail, 0.3), head, 0.2)); };
  c.solid(1.1, 0.8, 1.3, [0, 0.5, 0], 0.4); c.add('body', skin(far, [-1.0, -0.2, -1.6], [1.0, 2.1, 1.1], 0.138)); for (const s of [-1, 1]) c.add('body', ball(1, 10, 6), { at: [s * 0.62, 0.68, -0.2], turn: [0.24, -s * 0.1, -s * 0.12], scale: [0.14, 0.23, 0.46] });
  // the beak: two lips, a little open at the front
  const lip = (y, w, l, h, up) => { const g = ball(1, 12, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), f = max(0, z); p.setXYZ(i, p.getX(i) * w, p.getY(i) * h + up * f * f, z * l); } g.computeVertexNormals(); return g.translate(0, y, 0); };
  c.add('inks', lip(1.27, 0.235, 0.34, 0.075, 0.07), { at: [0, 0, 0.74], ink: '#ea7a1e' }).add('inks', lip(1.17, 0.2, 0.27, 0.065, -0.01), { at: [0, 0, 0.74], ink: '#d9651a' });
  for (const s of [-1, 1]) { const p = hit(far, [s * 0.235, 1.46, 3], [0, 0, -1], 0); c.add('inks', ball(0.075, 12, 8), { at: p, turn: [0, s * 0.5, 0], scale: [0.85, 1.15, 0.5], ink: '#17130f' }).add('inks', ball(0.02, 6, 4), { at: [p[0] - 0.01 * s + 0.018, p[1] + 0.035, p[2] + 0.036], ink: '#ffffff' }); }
  // its headphones
  const band = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * PI; return [0.545 * cos(a), 1.38 + 0.505 * sin(a), 0.3 - 0.03 * sin(a)]; }); c.add('set', cord(band, 0.045, 6, 18)).add('inks', cord(band.slice(3, 10).map(([x, y, z]) => [x * 0.94, 1.38 + (y - 1.38) * 0.94, z]), 0.05, 5, 10), { ink: '#26262b' });
  for (const s of [-1, 1]) c.add('inks', spun([[0.12, 0], [0.2, 0.02], [0.215, 0.06], [0.2, 0.1]], 16), { at: [s * 0.46, 1.36, 0.3], turn: [0, 0, -s * PI / 2], ink: '#26262b' }).add('set', spun([[0.19, 0], [0.19, 0.06], [0.13, 0.1], [0, 0.11]], 16), { at: [s * 0.55, 1.36, 0.3], turn: [0, 0, -s * PI / 2] });
  return moved(painted(c), [0, -0.035, 0.06]);
}
// A dinosaur with a long neck, and rather pleased.
export function dinosaur() {
  const c = new Piece(), neck = [[0, 1.0, 0.42], [0, 1.42, 0.74], [0, 1.95, 0.78]], tail = [[0, 0.85, -0.5], [0, 0.5, -1.02], [0, 0.36, -1.4], [0, 0.5, -1.62]];
  const far = (x, y, z) => {
    let d = toEgg(x, y, z, [0, 0.88, -0.04], [0.52, 0.5, 0.74]); const X = abs(x);
    d = melted(d, min(toCone(x, y, z, neck[0], neck[1], 0.34, 0.225), toCone(x, y, z, neck[1], neck[2], 0.225, 0.2)), 0.22);
    d = melted(d, min(toCone(x, y, z, tail[0], tail[1], 0.33, 0.18), toCone(x, y, z, tail[1], tail[2], 0.18, 0.1), toCone(x, y, z, tail[2], tail[3], 0.1, 0.045)), 0.2);
    d = melted(d, min(toCone(X, y, z, [0.32, 0.7, 0.36], [0.35, 0.21, 0.4], 0.2, 0.21), toCone(X, y, z, [0.33, 0.7, -0.42], [0.37, 0.22, -0.42], 0.24, 0.22)), 0.12);
    d = melted(d, melted(toEgg(x, y, z, [0, 2.06, 0.82], [0.29, 0.27, 0.32]), toEgg(x, y, z, [0, 1.98, 1.1], [0.235, 0.19, 0.27]), 0.12), 0.12);
    return max(0.02 - y, d);
  };
  c.solid(0.7, 0.8, 1.2, [0, 0.95, 0], 0.4); c.add('body', skin(far, [-0.8, -0.2, -1.9], [0.8, 2.5, 1.55], 0.134));
  for (const s of [-1, 1]) {
    const e = hit(far, [s * 2, 2.12, 0.96], [-s, 0, 0], 0); c.add('inks', ball(0.066, 10, 6), { at: e, scale: [0.6, 1.1, 0.9], ink: '#17171a' }).add('inks', ball(0.02, 6, 4), { at: [e[0] + s * 0.034, e[1] + 0.03, e[2] + 0.018], ink: '#ffffff' });
    c.add('inks', ball(0.02, 6, 4), { at: hit(far, [s * 0.075, 2.06, 3], [0, 0, -1], 0), scale: [1, 1, 0.5], ink: '#2b2f2a' });
    c.add('inks', sticker(oval(-s * 0.9, 1.97, 0.07, 0.05, 9), (z, y) => hit(far, [s * 2, y, -s * z], [-s, 0, 0], 0.01), 1), { ink: '#e8897c' });
    for (const [z, x] of [[0.4, 0.35], [-0.42, 0.37]]) for (const a of [-0.5, 0, 0.5]) { const o = z > 0 ? 0.185 : 0.2; c.add('inks', cap(0.055, 1.5, 7, 2), { at: [s * x + o * sin(a), 0.075, z + o * cos(a)], turn: [PI / 2 - 0.5, 0, -a], ink: '#f1e6cd' }); }
  }
  // the smile, from ear to ear; and its back in points, high in the middle
  c.add('inks', cord(Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 2.5; return hit(far, [2 * sin(a), 1.93 + 0.07 * (abs(i - 5) / 5) ** 2, 1.02 + 2 * cos(a)], [-sin(a), 0, -cos(a)], -0.004); }), 0.013, 3, 16), { ink: '#2b2f2a' });
  const ridge = [[1.98, 0.48], [1.78, 0.44], [1.6, 0.32], [1.5, 0.1], [1.48, -0.14], [1.38, -0.4], [1.16, -0.66], [0.9, -0.9], [0.68, -1.12], [0.54, -1.32]];
  ridge.forEach(([y, z], i) => { const from = V(0, y + 0.5, z - 0.35), to = V(0, i < 2 ? y - 0.1 : 0.9 - 0.3 * max(0, i - 5) / 4, i < 2 ? 0.9 : max(-1.3, z * 0.95)), d = to.clone().sub(from).normalize(), p = hit(far, from.toArray(), d.toArray(), -0.03), h = 0.1 + 0.11 * sin((i + 0.6) / 10.4 * PI), g = new THREE.ConeGeometry(h * 0.62, h * 1.5, 6, 1); g.scale(0.4, 1, 1).translate(0, h * 0.62, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().negate())); c.add('spots', g, { at: p }); });
  for (const s of [-1, 1]) for (const [y, z, r] of [[1.12, 0.1, 0.13], [1.02, -0.3, 0.1], [0.84, 0.0, 0.075], [0.86, -0.62, 0.075], [1.36, 0.62, 0.07], [1.62, 0.74, 0.055]]) c.add('spots', sticker(oval(z * -s, y, r, r, 12), (w, v) => hit(far, [s * 2, v, -s * w], [-s, 0, 0], 0.012), 2));
  return moved(painted(c), [0, -0.02, 0.14]);
}

// ---------- the cabin and the library ----------
// A hut in the snow, under glass.
export function snowglobe() {
  const c = new Piece(), Y = 1.2, R = 0.88; c.solid(1.4, 0.5, 1.4, [0, 0.25, 0], 0.6).solid(0.5, 0.35, 0.4, [-0.12, 0.92, 0], 0.03);
  c.add('wood', spun([[0, 0], [0.82, 0], [0.86, 0.05], [0.86, 0.14], [0.78, 0.2], [0.72, 0.3], [0.72, 0.42], [0.76, 0.47], [0.76, 0.54], [0.64, 0.56]], 32)).add('brass', new THREE.TorusGeometry(0.72, 0.024, 4, 36).rotateX(PI / 2), { at: [0, 0.56, 0] });
  c.add('glass', cap(R, 2.42, 32, 16), { at: [0, Y, 0] });
  const lie = (x, z) => 0.56 + 0.24 * (1 - (x * x + z * z) / 0.5) + 0.035 * sin(x * 7 + 1) * cos(z * 6); c.add('inks', sticker(oval(0, 0, 0.635, 0.635, 24), (x, y) => [x, lie(x, -y), -y], 4), { ink: '#f3f6fa' });
  // the hut: logs, a door, a window with a light in it, and snow on the roof
  const h = (slot, g, at, ink, turn) => c.add(slot, g, { at: [at[0] - 0.12, at[1] + 0.76, at[2]], ink, turn }); for (let i = 0; i < 3; i++) { for (const z of [-0.15, 0.15]) h('inks', rod([-0.27, 0, 0], [0.27, 0, 0], 0.045, 6), [0, 0.03 + i * 0.085, z], '#6d4227'); for (const x of [-0.22, 0.22]) h('inks', rod([0, 0, -0.2], [0, 0, 0.2], 0.045, 6), [x, 0.03 + i * 0.085, 0], '#7a4c2d'); }
  h('inks', mesh([-0.25, 0, 0.17, 0.25, 0, 0.17, 0, 0.23, 0.17, 0.25, 0, -0.17, -0.25, 0, -0.17, 0, 0.23, -0.17], null, [0, 1, 2, 3, 4, 5]), [0, 0.24, 0], '#7a4c2d');
  for (const s of [-1, 1]) h('inks', slab(0.42, 0.06, 0.52, 0.025), [s * 0.165, 0.375, 0], '#f7f9fc', [0, 0, -s * 0.72]); h('inks', plate(0.09, 0.2, 0.09), [0.14, 0.48, -0.06], '#8a3d2c'); h('inks', slab(0.12, 0.04, 0.12, 0.015), [0.14, 0.59, -0.06], '#f7f9fc');
  h('inks', plate(0.12, 0.2, 0.02), [-0.1, 0.11, 0.2], '#b5402c'); h('inks', plate(0.13, 0.1, 0.02), [0.1, 0.14, 0.2], '#ffd35c'); h('inks', plate(0.014, 0.1, 0.025), [0.1, 0.14, 0.2], '#4a2c1a'); h('inks', plate(0.13, 0.014, 0.025), [0.1, 0.14, 0.2], '#4a2c1a');
  // firs
  for (const [x, z, k] of [[0.38, 0.06, 1], [0.27, -0.33, 1.2], [-0.42, -0.24, 0.8]]) for (let i = 0; i < 3; i++) for (const snow of [0, 1]) c.add('inks', spun(snow ? [[(0.1 - i * 0.025) * k, 0.13 * k], [0, 0.29 * k]] : [[(0.2 - i * 0.045) * k, 0], [0, 0.27 * k]], 9), { at: [x, lie(x, z) + (0.05 + i * 0.16) * k, z], ink: snow ? '#f3f6fa' : '#2c5b3f' });
  const r = chance(77); for (let i = 0; i < 34; i++) { const a = r() * 2 * PI, q = 0.74 * sqrt(r()), y = 0.2 + r() * 0.62, x = q * sqrt(1 - (y * 0.8) ** 2); c.add('inks', new THREE.TetrahedronGeometry(0.014 + 0.012 * r()), { at: [x * cos(a), 1.0 + y, x * sin(a)], turn: [r() * 3, r() * 3, 0], ink: '#ffffff' }); }
  return painted(c);
}
// A knight sawn out of a board, rounded, and set on a turned foot.
export function knight() {
  const c = new Piece(), F = 0.56; c.solid(1.1, 0.5, 1.1, [0, 0.25, 0], 0.5);
  c.add('wood', spun([[0, 0.02], [0.6, 0.02], [0.63, 0.06], [0.63, 0.17], [0.57, 0.23], [0.47, 0.27], [0.4, 0.36], [0.39, 0.42], [0.45, 0.46], [0.46, 0.51], [0.42, 0.56], [0, 0.57]], 32), { axis: 1 }).add('felt', spun([[0, 0], [0.57, 0], [0.57, 0.03]], 24));
  // neck, head and jaw, melted into each other and pressed flat
  const far = (x, y, z) => {
    const Z = z * (1.28 + 0.5 * clamp((x - 0.05) / 0.5)); y -= F; let d = melted(toCone(x, y, Z, [-0.02, 0.12, 0], [-0.1, 0.62, 0], 0.4, 0.33), toCone(x, y, Z, [-0.1, 0.62, 0], [0.02, 1.12, 0], 0.33, 0.25), 0.1);
    d = melted(d, toCone(x, y, Z, [0.08, 1.1, 0], [0.56, 0.7, 0], 0.24, 0.145), 0.09); d = melted(d, toEgg(x, y, Z, [0.2, 0.83, 0], [0.2, 0.19, 0.25]), 0.06); d = melted(d, toEgg(x, y, Z, [0.6, 0.68, 0], [0.13, 0.14, 0.19]), 0.06);
    return max(d, -toCapsule(x, y, Z, [0.36, 0.5, 0], [0.62, 0.3, 0], 0.12)) * 0.8; // the throat is cut out from below
  }, side = (x, y, s, off) => hit(far, [x, F + y, s * 2], [0, 0, -s], off);
  c.add('wood', skin(far, [-0.62, F - 0.5, -0.5], [0.85, F + 1.6, 0.5], 0.108), { axis: 1, seed: 0.3 });
  // its mane is one ridge from between the ears down the neck, carved into locks that fall to the back
  c.add('wood', limb([[0.17, 1.33], [0.02, 1.36], [-0.17, 1.24], [-0.33, 1.02], [-0.4, 0.76], [-0.42, 0.5], [-0.4, 0.2]].map(([x, y]) => [x, F + y, 0]), (t, q) => { const lock = (t * 8 + 0.55 * abs(cos(q))) % 1; return tipped(t, 0.07) * (0.8 + 0.2 * sin(lock * PI) ** 0.5) / sqrt((cos(q) / 0.13) ** 2 + (sin(q) / 0.17) ** 2); }, { n: 38, m: 9 }), { axis: 1, seed: 0.55 });
  for (const s of [-1, 1]) {
    c.add('wood', spun([[0.09, -0.06], [0.1, 0.04], [0.075, 0.14], [0.03, 0.22], [0, 0.235]], 8), { at: [0.13, F + 1.3, s * 0.11], turn: [s * 0.22, 0, -0.12], scale: [1, 1, 0.6], axis: 1, seed: 0.3 });
    c.add('wood', ball(0.085, 9, 6), { at: side(0.25, 1.08, s, -0.02), scale: [1.15, 0.85, 0.5], turn: [0, 0, -0.5], axis: 1, seed: 0.3 }).add('inks', ball(0.045, 9, 6), { at: side(0.262, 1.075, s, 0.018), scale: [1.1, 0.95, 0.6], ink: '#15100c' }).add('inks', ball(0.028, 7, 5), { at: side(0.63, 0.74, s, 0.012), scale: [1.3, 0.8, 0.4], turn: [0, 0, 0.5], ink: '#15100c' });
    c.add('inks', cord([0.68, 0.6, 0.51, 0.42].map((x, i) => side(x, [0.63, 0.615, 0.635, 0.68][i], s, 0.004)), 0.012, 4, 8), { ink: '#15100c' });
  }
  return painted(c);
}
// Four boards that lean together, as deep at the top as they are wide; `w` and `d` below and above.
function tower(w0, d0, w1, d1, h, bevel = 0.05) {
  const ring = (w, d, y) => [[-w / 2 + bevel, d / 2], [w / 2 - bevel, d / 2], [w / 2, d / 2 - bevel], [w / 2, -d / 2 + bevel], [w / 2 - bevel, -d / 2], [-w / 2 + bevel, -d / 2], [-w / 2, -d / 2 + bevel], [-w / 2, d / 2 - bevel]].map(([x, z]) => [x, y, z]), a = ring(w0, d0, 0), b = ring(w1, d1, h), pos = [], nor = [], idx = [], lean = [(w0 - w1) / 2 / h, (d0 - d1) / 2 / h], N = [[0, lean[1], 1], [1, lean[0], 0], [0, lean[1], -1], [-1, lean[0], 0]];
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, o = pos.length / 3, n = i % 2 ? [N[(i - 1) / 2], N[((i + 1) / 2) % 4]] : [N[i / 2], N[i / 2]]; pos.push(...a[i], ...a[j], ...b[i], ...b[j]); for (const q of [n[0], n[1], n[0], n[1]]) { const l = hypot(...q); nor.push(...q.map((v) => v / l)); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  return mesh(pos, nor, idx);
}
// It keeps time beside a player that has no need of it.
export function metronome() {
  const c = new Piece(), h = 2.0, y0 = 0.24, front = (y) => mix(0.52, 0.215, (y - y0) / h); c.solid(1.2, 0.24, 1.1, [0, 0.12, 0]).solid(0.8, 1.6, 0.7, [0, 1.1, -0.05], 0.2);
  c.add('wood', slab(1.36, 0.1, 1.24, 0.03), { at: [0, 0.11, 0] }).add('wood', slab(1.26, 0.1, 1.14, 0.045), { at: [0, 0.2, 0] }).add('wood', tower(1.14, 1.04, 0.5, 0.43, h), { at: [0, y0, 0], axis: 1 }).add('wood', slab(0.58, 0.07, 0.51, 0.03), { at: [0, y0 + h + 0.03, 0] }).add('wood', tower(0.46, 0.4, 0.2, 0.17, 0.12, 0.03), { at: [0, y0 + h + 0.06, 0] }).add('wood', plate(0.2, 0.01, 0.17), { at: [0, y0 + h + 0.18, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('brass', cap(0.09, 1.7, 10, 3), { at: [x * 0.54, 0.0, z * 0.48], scale: [1, 0.8, 1] });
  // what is behind the front: dark wood, and the scale
  const lean = Math.atan2(0.305, h), on = (slot, g, x, y, out, ink, roll = 0) => c.add(slot, g, { at: [x, y, front(y) + out], turn: [-lean, 0, 0], ink, axis: 1, ...(roll && { turn: [-lean, 0, roll] }) });
  const trap = (w0, w1, y1, y2) => [[-w0, y1], [w0, y1], [w1, y2], [-w1, y2]], lay = (p, off) => sticker(p, (x, y) => [x, y, front(y) + off], 1);
  c.add('inks', lay(trap(0.38, 0.17, 0.42, 2.08), 0.004), { ink: '#1c110b' }); for (const s of [-1, 1]) c.add('brass', rod([s * 0.38, 0.42, front(0.42) + 0.008], [s * 0.17, 2.08, front(2.08) + 0.008], 0.014, 5)); c.add('brass', rod([-0.38, 0.42, front(0.42) + 0.008], [0.38, 0.42, front(0.42) + 0.008], 0.014, 5)).add('brass', rod([-0.17, 2.08, front(2.08) + 0.008], [0.17, 2.08, front(2.08) + 0.008], 0.014, 5));
  c.add('inks', lay(trap(0.15, 0.105, 0.78, 2.03), 0.014), { ink: '#efe3c6' }); for (let i = 0; i < 15; i++) { const y = 0.88 + i * 0.077, w = i % 2 ? 0.05 : 0.085; on('inks', plate(w, 0.011, 0.004), (i % 2 ? -1 : 1) * (0.035 + w / 2), y, 0.018, i % 7 === 0 ? '#a8321f' : '#2a211b'); }
  // the pendulum, out to one side
  const a = -0.17, foot = V(0, 0.6, front(0.6) + 0.05), dir = V(-sin(a) * -1, cos(a), 0).applyAxisAngle(V(1, 0, 0), -lean), at = (l) => foot.clone().addScaledVector(dir, l).toArray(); c.add('brass', rod(at(-0.06), at(1.56), 0.017, 6)).add('brass', cap(0.075, 1.5, 12, 3), { at: foot.toArray(), turn: [PI / 2 - lean, 0, 0] });
  const bob = pad([[-0.075, -0.1], [0.075, -0.1], [0.125, 0.1], [-0.125, 0.1]], 0.1, { r: 0.02, faces: 1, mids: 1, arc: 1 }); c.add('brass', bob, { at: at(1.02), turn: [-lean, 0, a] });
  // the key, on its right
  c.add('brass', rod([0.45, 0.62, 0], [0.66, 0.62, 0], 0.03, 7)).add('brass', pad(oval(0, 0, 0.13, 0.085, 14), 0.045, { r: 0.02, faces: 1, mids: 1, arc: 2 }), { at: [0.72, 0.62, 0], turn: [0.5, 0, 0] });
  return moved(painted(c), [-0.085, 0, 0]);
}

// ---------- Art deco and the white studio ----------
// A lacquered box, open: a cylinder with pins, and the comb it plays.
export function musicbox() {
  const c = new Piece(), r = chance(5), W = 1.9, D = 1.3, H = 0.62, t = 0.09, z0 = 0.18; c.solid(W, 0.2, D, [0, 0.1, z0]); for (const s of [-1, 1]) c.solid(t, H, D, [s * (W - t) / 2, H / 2, z0]).solid(W, H, t - 0.06, [0, H / 2, z0 + s * (D - t) / 2]);
  c.add('body', slab(W + 0.08, 0.09, D + 0.08, 0.03), { at: [0, 0.045, z0] }); for (const s of [-1, 1]) c.add('body', slab(t, H, D, 0.025), { at: [s * (W - t) / 2, H / 2 + 0.05, z0] }).add('body', slab(W, H, t, 0.025), { at: [0, H / 2 + 0.05, z0 + s * (D - t) / 2] });
  // gold: feet, fans in the corners and a line around the front
  for (const x of [-1, 1]) { for (const z of [-1, 1]) c.add('brass', ball(0.075, 8, 6), { at: [x * (W / 2 - 0.1), 0.02, z0 + z * (D / 2 - 0.1)] }); c.add('brass', plate(0.02, 0.37, 0.012), { at: [x * 0.82, 0.37, z0 + D / 2] }); }
  for (const y of [0.19, 0.55]) c.add('brass', plate(1.66, 0.02, 0.012), { at: [0, y, z0 + D / 2] }); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.33; c.add('brass', plate(0.022, 0.22, 0.012), { at: [0.19 * sin(a), 0.2 + 0.19 * cos(a), z0 + D / 2 + 0.002], turn: [0, 0, -a] }); }
  c.add('cloth', plate(W - 2 * t, 0.02, D - 2 * t), { at: [0, 0.33, z0] });
  // the works
  const y = 0.53; c.add('brass', slab(1.42, 0.04, 0.72, 0.012), { at: [0, 0.36, z0] }).add('brass', rod([-0.5, y, z0 - 0.14], [0.5, y, z0 - 0.14], 0.145, 24)); for (const x of [-0.56, 0.56]) c.add('metal', slab(0.05, 0.3, 0.34, 0.015), { at: [x, 0.5, z0 - 0.14] }).add('brass', cap(0.05, 1.5, 9, 2), { at: [x * 1.045, y, z0 - 0.14], turn: [0, 0, -Math.sign(x) * PI / 2] });
  for (let i = 0; i < 90; i++) { const x = (floor_(r() * 18) + 0.5) / 18 * 0.94 - 0.47, a = r() * 2 * PI; c.add('metal', new THREE.TetrahedronGeometry(0.013), { at: [x, y + 0.15 * sin(a), z0 - 0.14 + 0.15 * cos(a)] }); }
  c.add('metal', slab(1.0, 0.05, 0.2, 0.012), { at: [0, y - 0.02, z0 + 0.32] }); for (let i = 0; i < 18; i++) c.add('metal', plate(0.034, 0.014, 0.24), { at: [(i + 0.5) / 18 * 0.94 - 0.47, y + 0.004, z0 + 0.125] }); for (const x of [-0.36, 0, 0.36]) c.add('brass', cap(0.032, 1.5, 8, 2), { at: [x, y + 0.005, z0 + 0.33] });
  c.add('metal', spun([[0.12, 0], [0.12, 0.03], [0, 0.03]], 18), { at: [0.66, 0.53, z0 + 0.2], turn: [0, 0, -PI / 2] });
  // the lid stands open, lined with velvet
  const open = -1.86, hinge = [0, H + 0.06, z0 - D / 2 + 0.02], lid = (slot, g, x, up, out, turn = 0) => { g.translate(x, up, out).rotateX(open + PI / 2); c.add(slot, g, { at: hinge, ...(turn && { turn: [0, 0, turn] }) }); };
  lid('body', slab(W, D, 0.12, 0.03), 0, D / 2, -0.03); lid('brass', slab(W - 0.22, D - 0.22, 0.02, 0.008), 0, D / 2, 0.035); lid('cloth', pad(sparing4(W - 0.28, D - 0.28), 0.05, { r: 0.04, faces: 5, mids: 1, arc: 1, open: true, crown: 0.03 }), 0, D / 2, 0.05);
  for (const s of [-1, 1]) c.add('brass', rod([s * 0.6 - 0.09, hinge[1], hinge[2] - 0.03], [s * 0.6 + 0.09, hinge[1], hinge[2] - 0.03], 0.03, 8));
  // it is wound up at the side
  c.add('brass', rod([W / 2, 0.36, z0], [W / 2 + 0.13, 0.36, z0], 0.025, 7)).add('brass', pad(oval(0, 0, 0.06, 0.15, 14), 0.035, { r: 0.015, faces: 1, mids: 1, arc: 1 }), { at: [W / 2 + 0.17, 0.36, z0], turn: [0.6, 0, 0] });
  return moved(painted(c), [-0.095, 0.055, 0]);
}
const floor_ = Math.floor, sparing4 = (w, h) => Array.from({ length: 28 }, (_, i) => { const k = floor_(i / 7), t = (i % 7) / 7, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = P[k], b = P[(k + 1) % 4]; return [mix(a[0], b[0], t) * w / 2, mix(a[1], b[1], t) * h / 2]; });
// Two dice of days over a bar with the month. What is on their fronts is one print (see toys.js), as wide and as high as `SHEET` says, around the middle of the foot.
export const SHEET = [1.5, 2.5];
export function calendar() {
  const c = new Piece(), k = 0.7, bar = 0.32, y0 = 0.17; c.solid(1.5, 1.1, 0.64, [0, 0.65, 0]).solid(1.9, 0.15, 0.95, [0, 0.08, 0]);
  c.add('wood', slab(1.9, 0.16, 1.02, 0.035), { at: [0, 0.08, -0.02] }); for (const s of [-1, 1]) c.add('wood', slab(0.13, 1.06, 0.72, 0.035), { at: [s * 0.82, 0.68, -0.08], axis: 1, seed: s }); c.add('wood', slab(1.6, 0.5, 0.06, 0.02), { at: [0, 0.42, -0.43] });
  c.add('body', slab(1.42, bar, 0.6, 0.03), { at: [0, y0 + bar / 2, 0] }); for (const s of [-1, 1]) c.add('body', slab(k, k, k, 0.045), { at: [s * 0.356, y0 + bar + k / 2 + 0.005, -0.04], turn: [0, s > 0 ? -0.05 : 0.03, 0] });
  const face = (x, y, w, h, Z, ry = 0) => c.add('print', new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, Z)); face(0, y0 + bar / 2, 1.34, bar - 0.07, 0.302); face(-0.346, y0 + bar + k / 2 + 0.005, k - 0.1, k - 0.1, 0.314, 0.03); face(0.34, y0 + bar + k / 2 + 0.005, k - 0.1, k - 0.1, 0.314, -0.05);
  return painted(c);
}
// Five balls on strings: the quietest way to pass time.
export function cradle() {
  const c = new Piece(), W = 1.7, D = 1.0, H = 1.62, R = 0.155, y = 0.52; c.solid(W, 0.16, D + 0.1, [0, 0.08, 0]);
  c.add('body', slab(W + 0.14, 0.16, D + 0.2, 0.04), { at: [0, 0.1, 0] }); for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('dark', spun([[0.1, 0], [0.1, 0.03]], 10), { at: [x * 0.72, 0, z * 0.46] });
  for (const z of [-1, 1]) { const q = 0.16, x = W / 2 - 0.08, bend = (s) => Array.from({ length: 5 }, (_, i) => { const a = i / 4 * PI / 2; return [s * (x - q + q * cos(a)), H - q + q * sin(a)]; }), line = [[x, 0.17], ...bend(1), ...bend(-1).reverse(), [-x, 0.17]]; c.add('metal', bow(line, 0.04, { m: 8, z: z * D / 2 })); for (const s of [-1, 1]) c.add('metal', spun([[0.075, 0.18], [0.075, 0.2], [0.045, 0.215]], 12), { at: [s * x, 0, z * D / 2] }); }
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 2.005 * R; c.add('metal', ball(R, 16, 11), { at: [x, y, 0] }).add('metal', rod([x, y + R - 0.01, 0], [x, y + R + 0.045, 0], 0.024, 7)); for (const z of [-1, 1]) c.add('dark', rod([x, y + R + 0.03, 0], [x, H, z * D / 2], 0.007, 3)).add('dark', rod([x - 0.012, H, z * D / 2], [x + 0.012, H, z * D / 2], 0.048, 7)); }
  return painted(c);
}

// ---------- the tearoom ----------
// A cat that waves good luck in, and minds a disc.
export function luckycat() {
  const c = new Piece(), H = [0, 1.62, 0.04]; c.solid(0.9, 1.1, 0.8, [0, 0.6, 0], 0.4);
  const far = (x, y, z) => {
    const X = abs(x); let d = melted(toEgg(x, y, z, [0, 0.52, -0.02], [0.64, 0.62, 0.56]), toEgg(x, y, z, [0, 0.98, -0.02], [0.46, 0.42, 0.42]), 0.2);
    d = melted(d, toEgg(X, y, z, [0.33, 0.16, 0.42], [0.2, 0.18, 0.27]), 0.08);
    return max(0.02 - y, melted(d, toEgg(x, y, z, H, [0.62, 0.49, 0.5]), 0.05));
  };
  const fur = skin(far, [-0.9, -0.2, -0.85], [0.9, 2.3, 0.95], 0.16), claw = seen(fur, 0.005); c.add('body', fur);
  // what is thinner than that is made by itself: the paw it waves with, the arm around the disc, its tail and its ears
  const arm = limb([[-0.3, 0.92, 0.06], [-0.5, 1.12, 0.14], [-0.7, 1.4, 0.2], [-0.73, 1.68, 0.24], [-0.73, 1.96, 0.27]], (t) => (0.15 + 0.045 * clamp((t - 0.45) / 0.3)) * tipped(t, 0.17), { n: 16, m: 12, where: atEnds }), paw = seen(arm, 0.016);
  c.add('body', arm).add('body', limb([[0.36, 1.05, 0.02], [0.52, 0.86, 0.24], [0.4, 0.68, 0.5], [0.14, 0.6, 0.62]], (t) => 0.135 * tipped(t, 0.18), { n: 9, m: 9, where: atEnds })).add('body', limb([[0.1, 0.2, -0.45], [0.38, 0.14, -0.62], [0.66, 0.2, -0.5], [0.76, 0.42, -0.38], [0.7, 0.58, -0.34]], (t) => 0.105 * tipped(t, 0.11), { n: 15, m: 8, where: atEnds }));
  for (const s of [-1, 1]) c.add('body', spun([[0.21, -0.1], [0.17, 0.08], [0.115, 0.22], [0.045, 0.32], [0, 0.335]], 10), { at: [s * 0.37, 1.93, 0.02], turn: [0.06, 0, -s * 0.3], scale: [1, 1, 0.55] }).add('inks', mesh([-0.1, 0, 0, 0.1, 0, 0, 0, 0.21, 0], null, [0, 1, 2]), { at: [s * 0.385, 1.985, 0.122], turn: [-0.18, 0, -s * 0.3], ink: '#e8867c' });
  const at = before(far, 0.012), put = (p, ink, slot = 'inks', n = 1) => c.add(slot, sticker(p, at, n), { ink });
  for (const s of [-1, 1]) {
    c.add('inks', cord(Array.from({ length: 6 }, (_, i) => { const a = (0.12 + 0.76 * i / 5) * PI; return at(s * 0.24 + 0.1 * cos(a), 1.62 + 0.075 * sin(a)); }), 0.019, 4, 8), { ink: '#1f1a1c' }); put(oval(s * 0.36, 1.5, 0.075, 0.05, 8), '#eb9c92');
    for (const k of [-1, 0, 1]) c.add('inks', cord([at(s * 0.4, 1.545 + k * 0.045 - 0.02), at(s * 0.52, 1.55 + k * 0.075 - 0.02)], 0.008, 3, 2), { ink: '#1f1a1c' });
    c.add('inks', cord(Array.from({ length: 5 }, (_, i) => { const a = -(0.1 + 0.8 * i / 4) * PI; return at(s * 0.055 + 0.055 * cos(a), 1.485 + 0.045 * sin(a)); }), 0.013, 3, 6), { ink: '#1f1a1c' });
    for (const k of [-1, 1]) c.add('inks', cord([0.2, 0.15, 0.1].map((y) => claw(s * 0.33 + k * 0.06, y)), 0.01, 3, 2), { ink: '#1f1a1c' });
  }
  put(oval(0, 1.525, 0.04, 0.028, 7), '#d8584f'); for (const [x, y, k] of [[-0.73, 1.68, 0.072], [-0.83, 1.79, 0.03], [-0.73, 1.825, 0.03], [-0.63, 1.79, 0.03]]) c.add('inks', sticker(oval(x, y, k, k * 0.95, 8), paw, 1), { ink: '#eb9c92' });
  // a collar with a bell, and the disc
  c.add('inks', cord(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * PI; return hit(far, [2 * sin(a), 1.19 + 0.03 * cos(a), 2 * cos(a) - 0.02], [-sin(a), 0, -cos(a)], 0.01); }), 0.055, 5, 23, true), { ink: '#c2342a' }).add('brass', ball(0.1, 10, 7), { at: [0, 1.1, 0.5] }).add('inks', plate(0.11, 0.014, 0.02), { at: [0, 1.075, 0.595], ink: '#3a2412' });
  const D = { at: [-0.06, 0.6, 0.66], turn: [PI / 2 - 0.12, 0, 0.12] }; c.add('brass', spun([[0, -0.02], [0.35, -0.02], [0.36, 0], [0.35, 0.025], [0.3, 0.025], [0.29, 0.015], [0.13, 0.015], [0.12, 0.03], [0.05, 0.03]], 24), D).add('inks', spun([[0.05, 0.031], [0, 0.031]], 12), { ...D, ink: '#3a2412' });
  return moved(painted(c), [0.03, -0.02, 0]);
}
// ---------- the loft, neon and the seventies ----------
export function headphones() {
  const c = new Piece(), top = 2.5, R = 0.66, y0 = 1.28; c.solid(1.0, 0.12, 0.9, [0, 0.06, 0], 0.4);
  c.add('wood', spun([[0, 0], [0.62, 0], [0.64, 0.03], [0.64, 0.1], [0.6, 0.14], [0, 0.14]], 28)).add('metal', rod([0, 0.12, 0], [0, top - 0.16, 0], 0.05, 12)).add('metal', spun([[0.12, 0.14], [0.12, 0.17], [0.05, 0.2]], 16)).add('wood', pad(oval(0, 0, 0.3, 0.11, 16), 0.34, { r: 0.05, faces: 1, mids: 1, arc: 2 }), { at: [0, top - 0.17, 0] });
  // over the stand: a band of steel, padded where the head would be
  const arc = (r, from, to, n) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (n - 1); return [r * cos(a), y0 + 0.45 + (r + 0.05) * sin(a), 0]; }), strip = (a, b) => (t, q) => 1 / sqrt((cos(q) / a) ** 2 + (sin(q) / b) ** 2);
  c.add('metal', limb(arc(R + 0.03, -0.15, PI + 0.15, 9), strip(0.02, 0.085), { n: 20, m: 8 })).add('pad', limb(arc(R - 0.045, 0.45, PI - 0.45, 7), (t, q) => strip(0.052, 0.15)(t, q) * tipped(t, 0.09), { n: 16, m: 10, where: atEnds }));
  for (const s of [-1, 1]) {
    const x = s * (R + 0.02), at = (dx) => [x + s * dx, y0, 0], turn = [0, 0, -s * PI / 2 + s * 0.09];
    c.add('body', spun([[0.3, -0.02], [0.35, 0], [0.36, 0.06], [0.33, 0.14], [0.24, 0.18], [0.23, 0.165], [0, 0.165]], 22), { at: at(0), turn, scale: [1.16, 1, 1] }).add('metal', spun([[0.075, 0.16], [0.075, 0.185], [0, 0.19]], 14), { at: at(0), turn });
    c.add('pad', new THREE.TorusGeometry(0.245, 0.105, 8, 18).rotateX(PI / 2), { at: at(-0.08), turn, scale: [1.16, 1, 1] }).add('pad', spun([[0.24, -0.09], [0, -0.09]].reverse(), 16), { at: at(0.03), turn });
    // the fork that holds the cup
    c.add('metal', new THREE.TorusGeometry(0.4, 0.024, 4, 14, PI).rotateY(PI / 2), { at: [x + s * 0.05, y0, 0], turn: [0, 0, s * 0.09], scale: [1, 1.14, 1] }).add('metal', slab(0.05, 0.3, 0.1, 0.015), { at: [s * (R + 0.035), y0 + 0.56, 0] });
  }
  // the cable, down and round the foot
  c.add('pad', cord([[-R - 0.08, y0 - 0.38, 0], [-R - 0.1, 0.55, 0.06], [-R - 0.06, 0.12, 0.2], [-0.62, 0.035, 0.52], [-0.1, 0.03, 0.76], [0.5, 0.03, 0.62], [0.82, 0.03, 0.2]], 0.026, 4, 28)); c.add('metal', rod([0.815, 0.035, 0.21], [0.87, 0.035, 0.08], 0.04, 8)).add('metal', rod([0.87, 0.035, 0.08], [0.905, 0.035, -0.02], 0.018, 6));
  return painted(c);
}
// No make of camera, but of the time when they were metal and leather.
export function camera() {
  const c = new Piece(), W = 1.76, D = 0.52; c.solid(W, 1.0, D, [0, 0.5, 0]).solid(0.7, 0.7, 0.5, [0.04, 0.5, 0.45], 0.33);
  const plan = (w, d) => rounded_(w, d, 0.2), upright = [-PI / 2, 0, 0], part = (slot, y, h, w = W, d = D) => c.add(slot, pad(plan(w, d), h, { r: 0.035, faces: 1, mids: 1, arc: 2 }), { at: [0, y + h / 2, 0], turn: upright });
  part('metal', 0, 0.12); part('leather', 0.1, 0.62, W - 0.02, D - 0.02); part('metal', 0.7, 0.26); c.add('metal', pad(rounded_(0.62, 0.4, 0.08), 0.18, { r: 0.045, faces: 1, mids: 1, arc: 2 }), { at: [0.04, 1.03, 0], turn: upright });
  // the lens: rings with ribs, and deep glass
  const L = { at: [0.04, 0.45, D / 2 - 0.02], turn: FRONT }; c.add('metal', spun([[0.38, 0], [0.38, 0.09], [0.33, 0.11], [0.33, 0.16]], 26), L).add('inks', spun([[0.31, 0.15], [0.34, 0.16], [0.34, 0.27], [0.31, 0.28]], 24), { ...L, ink: '#17181b' }).add('metal', spun([[0.3, 0.27], [0.3, 0.4], [0.285, 0.415], [0.255, 0.41], [0.25, 0.36]], 26), L).add('inks', spun([[0.25, 0.37], [0.15, 0.32]], 20), { ...L, ink: '#0d0e10' }).add('inks', cap(0.21, 0.82, 16, 3), { at: [0.04, 0.45, D / 2 + 0.17], turn: FRONT, ink: '#1c2b55' }).add('inks', cap(0.02, 1.5, 6, 2), { at: [0.35, 0.72, D / 2 + 0.0], turn: FRONT, ink: '#c2342a' });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * PI; c.add('inks', plate(0.03, 0.02, 0.09), { at: [0.04 + 0.343 * cos(a), 0.45 + 0.343 * sin(a), D / 2 + 0.195], turn: [0, 0, a - PI / 2], ink: '#2a2c30' }); }
  // windows to look through, a flash of light in the middle one
  for (const [x, w] of [[-0.55, 0.2], [0.04, 0.34], [0.62, 0.15]]) c.add('inks', slab(w + 0.06, 0.17, 0.03, 0.01), { at: [x, x === 0.04 ? 1.03 : 0.84, x === 0.04 ? 0.2 : D / 2], ink: '#17181b' }).add('inks', plate(w, 0.11, 0.01), { at: [x, x === 0.04 ? 1.03 : 0.84, (x === 0.04 ? 0.2 : D / 2) + 0.016], ink: x === 0.04 ? '#8fb3c4' : '#54707e' });
  // on top: a dial, the button, and what winds the film on
  c.add('metal', spun([[0.15, 0.94], [0.15, 1.04], [0.135, 1.06], [0, 1.06]], 16), { at: [-0.6, 0, 0] }).add('inks', spun([[0.1, 1.063], [0, 1.063]], 14), { at: [-0.6, 0, 0], ink: '#17181b' }).add('metal', spun([[0.09, 0.94], [0.09, 1.0], [0.05, 1.0], [0.05, 1.07], [0, 1.075]], 14), { at: [0.48, 0, 0.06] }).add('metal', spun([[0.12, 0.94], [0.12, 1.02], [0, 1.03]], 16), { at: [0.71, 0, -0.04] }).add('metal', slab(0.34, 0.035, 0.07, 0.012), { at: [0.72, 1.04, -0.15], turn: [0, 0.5, 0] });
  // the strap has fallen down behind it
  for (const s of [-1, 1]) c.add('metal', new THREE.TorusGeometry(0.05, 0.013, 4, 10), { at: [s * (W / 2 + 0.03), 0.82, 0], turn: [0, s * 0.3, 0] });
  c.add('strap', limb([[-W / 2 - 0.05, 0.78, 0], [-W / 2 - 0.16, 0.5, -0.06], [-W / 2 - 0.12, 0.12, -0.2], [-0.72, 0.04, -0.52], [0, 0.04, -0.66], [0.75, 0.04, -0.5], [W / 2 + 0.13, 0.13, -0.18], [W / 2 + 0.16, 0.5, -0.06], [W / 2 + 0.05, 0.78, 0]], (t, a) => 1 / sqrt((cos(a) / 0.018) ** 2 + (sin(a) / 0.018) ** 2) * 1.6, { n: 28, m: 5 }));
  return painted(c);
}
const rounded_ = (w, h, r) => [[1, -1, 1.5], [1, 1, 0], [-1, 1, 0.5], [-1, -1, 1]].flatMap(([x, y, q]) => Array.from({ length: 5 }, (_, i) => { const a = (q + i / 8) * PI; return [x * (w / 2 - r) + r * cos(a), y * (h / 2 - r) + r * sin(a)]; }));
export function cassettes() {
  const c = new Piece(), W = 1.42, H = 0.9, T = 0.17;
  const tape = (body, inkOf, at, turn, whole = true) => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at), add = (slot, g, x, y, z, ink) => c.add(slot, g.translate(x, y, z).applyMatrix4(m), { ink }), [shell, paper, one, two] = inkOf;
    add(body, slab(W, H, T, 0.03), 0, 0, 0, shell); if (!whole) { add('inks', plate(W * 0.88, 0.02, T * 0.62), 0, H / 2 - 0.002, 0, paper); add('inks', plate(W * 0.88, 0.024, T * 0.16), 0, H / 2 - 0.002, 0, one); return; }
    const z = T / 2; add('inks', slab(W * 0.9, H * 0.66, 0.02, 0.008), 0, 0.09, z, paper); for (const [i, k] of [one, two, one].entries()) add('inks', plate(W * 0.9 - 0.02, 0.052, 0.006), 0, -0.075 - i * 0.054 + 0.012, z + 0.01, k); add('inks', plate(W * 0.72, 0.012, 0.006), 0, 0.3, z + 0.009, '#6a655c'); add('inks', plate(W * 0.72, 0.012, 0.006), 0, 0.225, z + 0.009, '#6a655c');
    // two wheels behind a window
    add('inks', pad(rounded_(0.78, 0.23, 0.11), 0.03, { r: 0.008, faces: 1, mids: 1, arc: 1, open: true }), 0, 0.055, z + 0.008, '#1b1a1d'); add('inks', plate(0.2, 0.15, 0.01), 0, 0.055, z + 0.022, '#5b4a44');
    for (const s of [-1, 1]) { add('inks', spun([[0.09, 0], [0.09, 0.02], [0.055, 0.02]], 16).rotateX(PI / 2), s * 0.24, 0.055, z + 0.013, '#f3efe6'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; add('inks', plate(0.03, 0.014, 0.012).rotateZ(a), s * 0.24 + 0.05 * cos(a), 0.055 + 0.05 * sin(a), z + 0.026, '#f3efe6'); } for (const y of [-1, 1]) add('metal', cap(0.024, 1.2, 7, 1).rotateX(PI / 2), s * (W / 2 - 0.05), y * (H / 2 - 0.06), z - 0.006); }
    add(body, pad([[-0.5, -0.09], [0.5, -0.09], [0.45, 0.09], [-0.45, 0.09]], 0.06, { r: 0.015, faces: 1, mids: 1, arc: 1, open: true }), 0, -H / 2 + 0.1, z, shell); for (const x of [-0.32, -0.12, 0.12, 0.32]) add('inks', spun([[0.026, 0], [0, 0]], 8).rotateX(PI / 2), x, -H / 2 + 0.1, z + 0.032, '#0f0f11');
  };
  const FLAT = -PI / 2; c.solid(W, 0.4, H, [0, 0.2, -0.24]);
  tape('inks', ['#26262b', '#efe7d4', '#2f7f86', '#e2a72e'], [0.02, T / 2, -0.24], [FLAT, 0, 0.06], false); tape('inks', ['#e9e2d2', '#f7f3ea', '#c2342a', '#26262b'], [-0.03, T * 1.5 + 0.006, -0.26], [FLAT, 0, -0.09], false); tape('inks', ['#35353c', '#f1e8d3', '#e2752e', '#7a3b6b'], [0.03, T * 2.5 + 0.012, -0.25], [FLAT, 0, 0.13]);
  tape('body', [undefined, '#f7f3ea', '#ff5a8c', '#3fb5c4'], [-0.1, 0.432, 0.43], [-0.42, 0, 0]);
  return painted(c);
}
export function radio() {
  const c = new Piece(), W = 1.9, H = 1.16, D = 0.5, y = H / 2 + 0.05, z = D / 2; c.solid(W, H, D, [0, y, 0], 0.1);
  c.add('body', pad(rounded_(W, H, 0.2), D, { r: 0.08, faces: 1, mids: 1, arc: 3 }), { at: [0, y, 0] }).add('metal', pad(rounded_(W - 0.16, H - 0.16, 0.13), 0.05, { r: 0.015, faces: 1, mids: 1, arc: 1, open: true }), { at: [0, y, z] }).add('inks', pad(rounded_(W - 0.2, H - 0.2, 0.115), 0.05, { r: 0.012, faces: 1, mids: 1, arc: 1, open: true }), { at: [0, y, z + 0.008], ink: '#efe6d0' });
  for (const x of [-0.6, 0.6]) c.add('inks', plate(0.3, 0.06, 0.34), { at: [x, 0.03, 0], ink: '#1d1c1e' });
  // holes for the sound
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const u = i - 4, v = j - 4; if (u * u + v * v > 18) continue; c.add('inks', spun([[0.027, 0], [0, 0]], 7), { at: [-0.4 + u * 0.088, y + v * 0.088, z + 0.036], turn: FRONT, ink: '#2a2523' }); }
  // the dial, with a hand, and a wheel for how loud
  const at = [0.46, y + 0.13, z + 0.03], turn = FRONT; c.add('metal', spun([[0.3, 0], [0.3, 0.05], [0.275, 0.06], [0.265, 0.03]], 28), { at, turn }).add('inks', spun([[0.27, 0.03], [0, 0.03]], 24), { at, turn, ink: '#2a2523' });
  for (let i = 0; i < 13; i++) { const a = PI * (1.2 - 1.4 * i / 12), l = i % 3 ? 0.035 : 0.065; c.add('inks', plate(0.011, l, 0.006), { at: [at[0] + (0.235 - l / 2) * cos(a), at[1] + (0.235 - l / 2) * sin(a), at[2] + 0.034], turn: [0, 0, a - PI / 2], ink: i % 3 ? '#cfc6b2' : '#f7efdc' }); }
  c.add('inks', plate(0.016, 0.2, 0.008), { at: [at[0] + 0.05, at[1] + 0.085, at[2] + 0.042], turn: [0, 0, -0.53], ink: '#e2552e' }).add('metal', spun([[0.09, 0.03], [0.09, 0.09], [0.08, 0.1], [0, 0.1]], 20), { at, turn }).add('inks', slab(0.34, 0.045, 0.03, 0.012), { at: [0.46, y - 0.33, z + 0.035], ink: '#2a2523' }).add('metal', spun([[0.055, 0], [0.055, 0.05], [0, 0.055]], 14), { at: [0.55, y - 0.33, z + 0.03], turn });
  // a strap to carry it by, and the aerial, pulled out
  for (const s of [-1, 1]) c.add('metal', spun([[0.07, 0], [0.07, 0.035], [0, 0.05]], 12), { at: [s * (W / 2 - 0.02), y + 0.3, 0], turn: [0, 0, -s * PI / 2] });
  c.add('strap', limb([[-W / 2 - 0.025, y + 0.26, 0], [-W / 2 - 0.02, H + 0.1, 0], [-W / 2 + 0.32, H + 0.36, 0], [0, H + 0.42, 0], [W / 2 - 0.32, H + 0.36, 0], [W / 2 + 0.02, H + 0.1, 0], [W / 2 + 0.025, y + 0.26, 0]], (t, a) => 1 / sqrt((cos(a) / 0.022) ** 2 + (sin(a) / 0.09) ** 2) * (t < 0.001 || t > 0.999 ? 0.05 : 1), { n: 30, m: 8 }));
  const foot = V(0.74, H, -0.17), dir = V(0.26, 1, -0.06).normalize(), p = (l) => foot.clone().addScaledVector(dir, l).toArray(); [[-0.1, 0.42, 0.028], [0.42, 0.85, 0.021], [0.85, 1.22, 0.014]].forEach(([a, b, r]) => c.add('metal', rod(p(a), p(b), r, 7))); c.add('metal', ball(0.036, 8, 6), { at: p(1.24) });
  return painted(c);
}

// ---------- the fifties once more, and boho ----------
export function rocket() {
  const c = new Piece(), line = new THREE.SplineCurve(vec([[0.27, 0.5], [0.4, 0.85], [0.475, 1.3], [0.44, 1.8], [0.3, 2.28], [0.13, 2.66], [0.0, 2.86]])).getPoints(14).map((p) => [max(0, p.x), p.y]), cut = (a, b) => line.filter((p) => p[1] >= a - 1e-6 && p[1] <= b + 1e-6), R = (y) => { let i = 1; while (i < line.length - 1 && line[i][1] < y) i++; const [a, b] = [line[i - 1], line[i]]; return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])); };
  c.solid(0.7, 1.6, 0.7, [0, 1.4, 0], 0.34); const nose = 2.12, piece = (a, b) => [[R(a), a], ...cut(a + 0.02, b - 0.02), [R(b), b]];
  c.add('shell', spun(piece(0.5, nose), 26)).add('body', spun([[R(nose), nose], ...cut(nose + 0.02, 3)], 24)).add('metal', new THREE.TorusGeometry(R(nose) + 0.004, 0.022, 3, 24).rotateX(PI / 2), { at: [0, nose, 0] }).add('metal', spun([[0.022, 2.8], [0.012, 3.0], [0, 3.0]], 7));
  const band = (y, h) => c.add('body', spun([[R(y) + 0.006, y], [R(y + h) + 0.006, y + h]], 26)); band(0.78, 0.09); band(0.92, 0.035); c.add('metal', spun([[0.2, 0.3], [0.27, 0.32], [0.29, 0.36], [0.235, 0.5], [0.28, 0.52]], 18)).add('inks', spun([[0.21, 0.34], [0, 0.42]], 14), { ink: '#26211f' });
  // three fins to stand on, with round feet
  const fin = [[0.28, 0.72], [0.5, 0.5], [0.66, 0.22], [0.72, 0.03], [0.88, 0.03], [0.9, 0.36], [0.8, 0.78], [0.62, 1.12], [0.4, 1.38], [0.4, 1.0]], shape = new THREE.CatmullRomCurve3(fin.map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.4).getPoints(24).slice(0, -1).map((p) => [p.x, max(0.02, p.y)]);
  for (let i = 0; i < 3; i++) { const a = PI / 2 + i * 2 * PI / 3 + 0.35; c.add('body', pad(shape, 0.1, { r: 0.04, faces: 1, mids: 1, arc: 1, middle: [0.62, 0.72] }), { turn: [0, a, 0] }).add('metal', ball(0.085, 9, 6), { at: [0.8 * cos(a), 0.085, -0.8 * sin(a)] }); }
  // a round window in the front, a smaller one above, and rivets
  for (const [y, r] of [[1.56, 0.17], [1.16, 0.1]]) { const at = [0, y, R(y) - 0.03], turn = [PI / 2 - (y > 1.3 ? 0.13 : -0.12), 0, 0]; c.add('metal', new THREE.TorusGeometry(r, 0.035, 5, 18).rotateX(PI / 2), { at: [0, y, R(y) - 0.005], turn }).add('inks', cap(r * 1.25, 0.95, 14, 2), { at: [0, y + (y > 1.3 ? -0.01 : 0.01), at[2] - r * 0.62], turn, ink: '#2b6f92' }).add('inks', ball(0.026, 6, 4), { at: [-r * 0.35, y + r * 0.4, R(y) + 0.03], scale: [1.3, 0.8, 0.4], ink: '#eaf6fa' }); }
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * PI, y = nose - 0.09; c.add('metal', cap(0.018, 1.5, 5, 1), { at: [(R(y) - 0.002) * cos(a), y, -(R(y) - 0.002) * sin(a)], turn: [0, a, -PI / 2] }); }
  return painted(c);
}
// Two little ones that share a cup.
export function cupcactus() {
  const c = new Piece(), r = chance(12), R = 0.5, H = 0.72; c.solid(0.8, 0.6, 0.8, [0, 0.34, 0], 0.38);
  c.add('body', spun([[0, 0], [0.3, 0], [0.33, 0.02], [0.42, 0.1], [0.485, 0.24], [R, 0.42], [R, H - 0.02], [R - 0.02, H], [R - 0.045, H - 0.01], [R - 0.05, H - 0.16]], 32)); c.add('body', limb([[R - 0.03, 0.56, 0], [R + 0.13, 0.6, 0], [R + 0.25, 0.47, 0], [R + 0.2, 0.29, 0], [R - 0.05, 0.21, 0]], () => 0.05, { n: 14, m: 8 }));
  c.add('soil', sticker(oval(0, 0, R - 0.045, R - 0.045, 18), (x, y) => [x, H - 0.1 + 0.02 * sin(x * 9) * cos(y * 8), -y], 2)); for (let i = 0; i < 5; i++) { const a = r() * 2 * PI, q = 0.33 + 0.09 * r(); c.add('inks', ball(0.034 + 0.02 * r(), 6, 4), { at: [q * cos(a), H - 0.075, q * sin(a)], turn: [r() * 3, r() * 3, 0], scale: [1.2, 0.7, 1], ink: ['#d8cfc0', '#a89a86', '#efe9dd'][i % 3] }); }
  const plant = (x, z, w, h, ribs, n, seed, lean = 0) => {
    const y0 = H - 0.12, top = (t) => sqrt(clamp(1 - (1 - min(1, t / 0.4)) ** 2)) * (t < 0.4 ? 0.9 + 0.1 * t / 0.4 : 1) * (t > 0.45 ? sqrt(clamp(1 - ((t - 0.45) / 0.552) ** 2.3)) : 1), at = (t, a, off = 0) => { const q = w * top(t) * (1 + 0.1 * cos(a * ribs)) + off, up = h * t - 0.05 * exp_(-((1 - t) ** 2) / 0.004); return [x + q * cos(a) + lean * up, y0 + up, z - q * sin(a)]; };
    const N = ribs * 3, pos = [], idx = []; for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) { pos.push(...at(0.12 + 0.88 * sin(i / n * PI / 2) ** 0.95, (j / N) * 2 * PI)); if (i) { const a = (i - 1) * N + j, b = (i - 1) * N + (j + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } } const up = h - 0.05; pos.push(x + lean * up, y0 + up, z); for (let j = 0; j < N; j++) idx.push((n - 1) * N + j, (n - 1) * N + (j + 1) % N, n * N); // all ribs meet in one point
    c.add('plant', mesh(pos, null, idx));
    for (let k = 0; k < ribs; k++) for (let i = 0; i < seed; i++) { const a = (k / ribs) * 2 * PI, t = 0.3 + 0.62 * (i + (k % 2) * 0.5) / seed, p = V(...at(t, a, 0.0)), n_ = V(cos(a), (t - 0.45) * 1.7, -sin(a)).normalize(), s = V(-sin(a), 0, -cos(a)), u = V().crossVectors(n_, s), tri = [], ids = []; for (let q = 0; q < 4; q++) { const g = q / 4 * 2 * PI + 0.4, d = n_.clone().multiplyScalar(0.075).addScaledVector(s, 0.06 * cos(g)).addScaledVector(u, 0.06 * sin(g)), e = s.clone().multiplyScalar(0.006).addScaledVector(u, 0.004), o = tri.length / 3; tri.push(...p.clone().sub(e).toArray(), ...p.clone().add(e).toArray(), ...p.clone().add(d).toArray()); ids.push(o, o + 1, o + 2, o, o + 2, o + 1); } c.add('inks', mesh(tri, Array.from({ length: tri.length / 3 }, () => n_.toArray()).flat(), ids), { ink: '#f4ecd4' }); }
    return (t, a, off) => at(t, a, off);
  };
  const a = plant(-0.07, -0.05, 0.33, 0.86, 11, 11, 4); plant(0.23, 0.2, 0.17, 0.4, 8, 7, 3, 0.12);
  // it is in flower; petals let light through, so they are as bright outside as inside
  const f = a(0.98, 0, -0.16), petal = (g, tilt, l, ink) => { const p = sticker(oval(l * 0.52, 0, l * 0.5, l * 0.25, 9), (x, y) => [x, 0.9 * x * x - 1.6 * y * y, -y], 1), back = p.clone(); back.index.array.reverse(); back.translate(0, -0.012, 0); for (const q of [p, back]) c.add('inks', q.rotateZ(tilt).rotateY(g).rotateX(0.16), { at: [f[0], f[1], f[2]], ink: q === p ? ink : '#f7a3bf' }); };
  for (let i = 0; i < 8; i++) petal(i / 8 * 2 * PI, 0.62, 0.21, '#e7648f'); for (let i = 0; i < 5; i++) petal(i / 5 * 2 * PI + 0.3, 1.0, 0.16, '#f08db0'); c.add('inks', ball(0.055, 9, 6), { at: [f[0], f[1] + 0.055, f[2] + 0.01], ink: '#f3cf4d' }).add('plant', cap(0.06, 1.5, 9, 3), { at: [f[0], f[1] - 0.03, f[2]] });
  return moved(painted(c), [-0.145, 0, 0]);
}
const exp_ = Math.exp;
