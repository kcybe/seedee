// Shapes for furniture. Nearly all of it is upholstery or joinery, so there are two tools: `pad`, an outline with a thickness, soft edges
// and a belly, and `turned`/`bar` for what is made of wood and metal. A Piece puts them together, one mesh to a material, and works
// out for every corner how much light gets there past the other parts and the floor.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, cos, sin, abs, max, min, hypot, exp, floor } = Math;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = (x, y, z) => { const n = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - floor(n); };
export function noise(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z), l = (p, q, t) => p + (q - p) * t;
  const h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), a), l(h(0, 1, 0), h(1, 1, 0), a), b), l(l(h(0, 0, 1), h(1, 0, 1), a), l(h(0, 1, 1), h(1, 1, 1), a), b), c) * 2 - 1;
}

// ---------- outlines, all the way round and evenly spaced ----------
function even(pts, n) {
  const P = [...pts, pts[0]], len = [0];
  for (let i = 1; i < P.length; i++) len.push(len[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const out = []; let k = 0;
  for (let i = 0; i < n; i++) { const at = (i / n) * len.at(-1); while (len[k + 1] < at) k++; const t = (at - len[k]) / (len[k + 1] - len[k] || 1); out.push([P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t]); }
  return out;
}
// corners from the lower left, against the clock; `soft` is how square a corner is (2 is a circle)
export function rounded(w, h, [bl, br, tr, tl], n = 120, soft = 2.3) {
  n = Math.max(16, Math.round(n * 0.72 / 4) * 4);
  const pts = [], corner = (cx, cy, r, from) => { for (let i = 0; i <= 12; i++) { const a = from + (i / 12) * PI / 2, c = cos(a), s = sin(a); pts.push([cx + r * Math.sign(c) * abs(c) ** (2 / soft), cy + r * Math.sign(s) * abs(s) ** (2 / soft)]); } };
  corner(-w / 2 + bl, -h / 2 + bl, bl, PI); corner(w / 2 - br, -h / 2 + br, br, 1.5 * PI); corner(w / 2 - tr, h / 2 - tr, tr, 0); corner(-w / 2 + tl, h / 2 - tl, tl, PI / 2);
  return even(pts, n);
}
export const ellipse = (a, b, n = 64) => Array.from({ length: n }, (_, i) => [a * cos((i / n) * 2 * PI), b * sin((i / n) * 2 * PI)]);
function inset(pts, d) {
  const N = pts.length;
  return pts.map((p, i) => { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [p[0] - (y / l) * d, p[1] + (x / l) * d]; });
}

// An outline in x and y with a thickness along z: rounded by `r` (front) and `rb` (back), and swollen by `crown` in the middle of each side.
// `bend(p, k)` may move each point; k.s goes from 0 in the middle of a face to 1 at its edge, k.side is 1 on the front, -1 on the back, 0 between.
export function pad(outline, depth, { r = 0.3, rb = r, crown = 0, back = crown * 0.4, belly = 0, faces = 12, mids = 4, arc = 5, bend, mark, middle = [0, 0], open = false } = {}) {
  faces = faces > 7 ? Math.round(faces * 0.76) : faces; const N = outline.length, rings = [], d2 = depth / 2, wide = max(...outline.map((q) => abs(q[0]))), high = max(...outline.map((q) => abs(q[1])));
  const full = (x, y, e) => (max(0, 1 - (x / wide) ** 2) * max(0, 1 - (y / high) ** 2)) ** 0.62 * (1 - e ** 10); // no ridges to the corners, as a pyramid has
  const face = (side, rad) => {
    const rim = inset(outline, rad), c = side > 0 ? crown : back;
    for (let i = open && side < 0 ? faces : 0; i <= faces; i++) { const s = (i || 0.004) / faces, e = s ** 0.8; rings.push({ s: e, side, pts: rim.map(([x, y]) => { const X = middle[0] + (x - middle[0]) * e, Y = middle[1] + (y - middle[1]) * e; return [X, Y, side * (d2 + c * full(X, Y, e))]; }) }); }
  };
  const edge = (side, rad) => { for (let i = 1; i <= arc; i++) { const a = (i / arc) * PI / 2; rings.push({ s: 1 + i / arc, side: side * (1 - i / arc), edge: i, pts: inset(outline, rad * (1 - sin(a))).map(([x, y]) => [x, y, side * (d2 - rad * (1 - cos(a)))]) }); } };
  face(-1, rb); edge(-1, rb);
  const from = -d2 + rb, to = d2 - r;
  for (let i = 1; i < mids; i++) { const t = i / mids; rings.push({ s: 2, side: 0, pts: inset(outline, -belly * sin(t * PI)).map(([x, y]) => [x, y, from + (to - from) * t]) }); }
  const turn = rings.length; edge(1, r); rings.push(...rings.splice(turn).reverse()); const f0 = rings.length; face(1, r); rings.push(...rings.splice(f0).reverse());
  const pos = [], idx = [], marks = [], p = V(), seam = {};
  rings.forEach((ring, k) => {
    const loop = [];
    ring.pts.forEach(([x, y, z], i) => {
      p.set(x, y, z); const info = { s: ring.s, side: ring.side, i: i / N, x, y, z, edge: ring.edge };
      bend?.(p, info); pos.push(p.x, p.y, p.z); const m = mark?.(p, info); marks.push(m?.[0] ?? 0.35 * exp(-abs(1 - ring.s) * 5), m?.[1] ?? 0); loop.push(p.clone());
    });
    if (ring.edge === Math.ceil(arc / 2)) seam[ring.pts[0][2] > 0 ? 'front' : 'back'] = loop;
    if (k) for (let i = 0; i < N; i++) { const a = (k - 1) * N + i, b = (k - 1) * N + ((i + 1) % N), c = a + N, e = b + N; idx.push(a, b, c, b, e, c); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(marks, 2)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.seam = seam; return g;
}
// The cord sewn into a seam: along a loop of points, a little outside of it.
export function piping(loop, r = 0.055, { out = 0.6, every = 1, sides = 5, closed = true } = {}) {
  const c = loop.reduce((a, p) => a.add(p), V()).divideScalar(loop.length), pts = loop.filter((_, i) => i % every === 0);
  const curve = new THREE.CatmullRomCurve3(pts, closed), g = new THREE.TubeGeometry(curve, pts.length, r, sides, closed);
  // push it out by what of the direction from the middle is across the cord
  const p = g.attributes.position, n = pts.length + 1, q = V(), t = V();
  for (let k = 0; k < n; k++) { const at = pts[k % pts.length]; curve.getTangent((k / pts.length) % 1, t); q.copy(at).sub(c); q.addScaledVector(t, -q.dot(t)).normalize().multiplyScalar(r * out); for (let j = 0; j <= sides; j++) { const i = k * (sides + 1) + j; if (i < p.count) p.setXYZ(i, p.getX(i) + q.x, p.getY(i) + q.y, p.getZ(i) + q.z); } }
  return g;
}
export const cord = (pts, r, sides = 7, n = pts.length * 4, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), closed), n, r, sides, closed);
export const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
export const box = (w, h, d, r = 0.05, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, min(r, w / 2.01, h / 2.01, d / 2.01));
// A leg that gets thinner downwards and leans: from `top` to `foot`.
export function leg(top, foot, r0, r1, n = 14, rows = 5) {
  const g = new THREE.CylinderGeometry(r0, r1, 1, n, rows), a = V(...top), b = V(...foot), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i); p.setXYZ(i, p.getX(i) + a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, p.getZ(i) + a.z + (b.z - a.z) * t); }
  g.computeVertexNormals(); return g;
}

// ---------- how far it is to a part, for the light that doesn't get anywhere ----------
export const block = (w, h, d, at = [0, 0, 0], r = 0.1, turn) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(turn ?? [0, 0, 0]))).setPosition(...at); return { m, back: m.clone().invert().elements, half: [w / 2, h / 2, d / 2], r: min(r, w / 2, h / 2, d / 2) }; };
function distance({ back: e, half: [a, b, c], r }, x, y, z) {
  const qx = abs(e[0] * x + e[4] * y + e[8] * z + e[12]) - a + r, qy = abs(e[1] * x + e[5] * y + e[9] * z + e[13]) - b + r, qz = abs(e[2] * x + e[6] * y + e[10] * z + e[14]) - c + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
}
const STEPS = [[0.12, 0.30], [0.35, 0.26], [0.9, 0.22], [2, 0.18]];
export function openness(solids, x, y, z, nx, ny, nz, ground = true) {
  let shut = 0;
  for (const [h, w] of STEPS) {
    const X = x + nx * h, Y = y + ny * h, Z = z + nz * h; let d = ground ? Y : 9;
    for (const s of solids) { const v = distance(s, X, Y, Z); if (v < d) d = v; }
    if (d < h) shut += w * min(1, (h - d) / h);
  }
  return max(0.06, 1 - 1.12 * shut);
}

export class Piece {
  constructor({ ground = true } = {}) { this.parts = []; this.solids = []; this.ground = ground; }
  solid(...a) { this.solids.push(block(...a)); return this; }
  // `slot` names the material. `axis`: which way the grain of wood goes. `mark(p, n)` says how creased and how worn a corner is.
  add(slot, g, { at, turn, scale, axis = 0, seed = this.parts.length * 0.37, mark, ink } = {}) {
    let s = g; const had = s.attributes.mark;
    if (at || turn || scale) s = s.applyMatrix4(new THREE.Matrix4().compose(V(...(at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn ?? [0, 0, 0]))), V(...(scale ?? [1, 1, 1]))));
    this.parts.push({ slot, g: s, axis, seed: seed % 1, mark, had, ink }); return this;
  }
  done() {
    const out = {};
    for (const slot of new Set(this.parts.map((p) => p.slot))) {
      const parts = this.parts.filter((p) => p.slot === slot), wood = /wood|oak|walnut/.test(slot);
      const count = parts.reduce((n, p) => n + p.g.attributes.position.count, 0), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), shade = new Float32Array(count * 3), idx = [], inks = parts.some((p) => p.ink) && new Float32Array(count * 3);
      let o = 0; const p = V(), n = V();
      for (const { g, axis, seed, mark, had, ink } of parts) {
        const paint = ink && new THREE.Color(ink).toArray();
        const P = g.attributes.position, M = g.attributes.normal;
        for (let i = 0; i < P.count; i++) {
          p.fromBufferAttribute(P, i); n.fromBufferAttribute(M, i); const k = (o + i) * 3;
          pos.set([p.x, p.y, p.z], k); nor.set([n.x, n.y, n.z], k);
          const m = wood ? [axis, seed] : mark?.(p, n) ?? (had ? [had.getX(i), had.getY(i)] : [0, 0]);
          if (inks) inks.set(paint ?? [1, 1, 1], k);
          shade.set([openness(this.solids, p.x, p.y, p.z, n.x, n.y, n.z, this.ground), m[0], m[1]], k);
        }
        if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < P.count; i++) idx.push(i + o);
        o += P.count; g.dispose();
      }
      const g = out[slot] = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('shade', new THREE.BufferAttribute(shade, 3)); g.setIndex(idx); if (inks) g.setAttribute('color', new THREE.BufferAttribute(inks, 3));
      g.computeBoundingSphere(); g.computeBoundingBox();
    }
    return out;
  }
}
