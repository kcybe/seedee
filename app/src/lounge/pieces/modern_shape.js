// Three more tools, for furniture that is mostly edges: bent tube, bent plywood, and turned parts with a true corner.
import * as THREE from 'three';
import { V, box, pad as padded } from '../shape.js';
const { PI, sin, cos, abs, max, min, exp, hypot, sqrt } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const bump = (x, w) => exp(-(x * x) / (w * w));
export const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const FLAT = [-PI / 2, 0, 0]; // a pad lies down: what was up in its outline goes to the back
export const geometry = (pos, idx, marks) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (marks) g.setAttribute('mark', new THREE.Float32BufferAttribute(marks, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// The outline of shape.js has its points evenly all the way round. Here most of them are in the corners, where they are seen.
export function rounded(w, h, r, n = 100, soft = 2.3) {
  const N = max(16, Math.round(n * 0.72 / 4) * 4), k = N >= 44 ? 6 : N >= 28 ? 4 : 2, [bl, br, tr, tl] = r, out = [], long = w * 2 + h * 2 - 2 * (bl + br + tr + tl), left = N - 4 * (k + 1), steps = (l) => max(1, Math.round(left * l / long) + 1);
  const corner = (cx, cy, q, from) => { for (let i = 0; i <= k; i++) { const a = from + (i / k) * PI / 2, c = cos(a), s = sin(a); out.push([cx + q * Math.sign(c) * abs(c) ** (2 / soft), cy + q * Math.sign(s) * abs(s) ** (2 / soft)]); } }, side = (x, y, l) => { const from = out.at(-1), m = steps(l); for (let i = 1; i < m; i++) out.push([from[0] + (x - from[0]) * i / m, from[1] + (y - from[1]) * i / m]); };
  corner(-w / 2 + bl, -h / 2 + bl, bl, PI); side(w / 2 - br, -h / 2, w - bl - br); corner(w / 2 - br, -h / 2 + br, br, 1.5 * PI); side(w / 2, h / 2 - tr, h - br - tr); corner(w / 2 - tr, h / 2 - tr, tr, 0); side(-w / 2 + tl, h / 2, w - tl - tr); corner(-w / 2 + tl, h / 2 - tl, tl, PI / 2); side(-w / 2, -h / 2 + bl, h - tl - bl);
  return out;
}
// `pad` leaves a pinhole in the middle of a face, which a thin flat thing can't hide, and with `open` the whole of its back.
export function pad(outline, depth, o) {
  const g = padded(outline, depth, o), N = outline.length, last = g.attributes.position.count - N, idx = [...g.index.array];
  for (let j = 1; j < N - 1; j++) { idx.push(last, last + j, last + j + 1); idx.push(0, j + 1, j); }
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// The corners which lie on each other get the same normal, so that a seam can't be seen.
function sew(g, pairs) { const n = g.attributes.normal, a = V(), b = V(); for (const [i, j] of pairs) { a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z); } return g; }

// A line through points, bent round by `r` at each corner, in `k` steps. A fourth number in a point is a radius of its own.
export function bends(points, r = 0.4, k = 5, closed = false) {
  const P = points.map((p) => V(p[0], p[1], p[2])), out = [], n = P.length;
  P.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) { out.push(p.clone()); return; }
    const a = P[(i + n - 1) % n].clone().sub(p), b = P[(i + 1) % n].clone().sub(p), la = a.length(), lb = b.length(); a.normalize(); b.normalize();
    const half = a.angleTo(b) / 2, want = points[i][3] ?? r, cut = min(want / Math.tan(half), la * 0.49, lb * 0.49), rad = cut * Math.tan(half);
    if (half > 1.55 || rad < 1e-3) { out.push(p.clone()); return; }
    const mid = a.clone().add(b).normalize(), c = p.clone().addScaledVector(mid, rad / sin(half)), from = p.clone().addScaledVector(a, cut).sub(c), to = p.clone().addScaledVector(b, cut).sub(c), all = from.angleTo(to);
    for (let j = 0; j <= k; j++) { const t = j / k; out.push(c.clone().addScaledVector(from, sin((1 - t) * all) / sin(all)).addScaledVector(to, sin(t * all) / sin(all))); }
  });
  return out;
}
export const ring = (r, n = 8) => Array.from({ length: n }, (_, i) => [r * cos((i / n) * 2 * PI), r * sin((i / n) * 2 * PI)]);
// The section of a square tube, with its edges broken.
export const square = (w, h = w, e = min(w, h) * 0.16) => { const a = w / 2, b = h / 2; return [[a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e], [-a + e, -b], [a - e, -b]]; };
// Draws a section along a line. `up` is where the second direction of the section points at the start; `size(t)` lets it get thinner.
export function sweep(path, section, { closed = false, up = [0, 1, 0], size, caps = true } = {}) {
  const P = path.map((p) => (p.isVector3 ? p : V(...p))), n = P.length, m = section.length, pos = [], idx = [], t = V(), was = V(), b = V(...up), a = V(), q = new THREE.Quaternion();
  const way = (i, out) => { const p = P[closed ? (i + n - 1) % n : max(0, i - 1)], s = P[closed ? (i + 1) % n : min(n - 1, i + 1)]; const x = P[i].clone().sub(p).normalize(), y = s.clone().sub(P[i]).normalize(); return out.copy(x).add(y).normalize(); };
  for (let i = 0; i < n; i++) {
    way(i, t); if (!i && abs(b.dot(t)) > 0.99) b.set(abs(t.x) > 0.9 ? 0 : 1, abs(t.x) > 0.9 ? 1 : 0, 0); if (i) { q.setFromUnitVectors(was, t); b.applyQuaternion(q); } b.addScaledVector(t, -b.dot(t)).normalize(); a.crossVectors(b, t); was.copy(t);
    const s = size?.(i / (n - 1)) ?? 1, [sa, sb] = Array.isArray(s) ? s : [s, s];
    for (const [x, y] of section) pos.push(P[i].x + a.x * x * sa + b.x * y * sb, P[i].y + a.y * x * sa + b.y * y * sb, P[i].z + a.z * x * sa + b.z * y * sb);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) { const c = i * m + j, d = i * m + ((j + 1) % m), e = ((i + 1) % n) * m + j, f = ((i + 1) % n) * m + ((j + 1) % m); idx.push(c, d, e, d, f, e); }
  if (!closed && caps) for (const [row, turn] of [[0, 1], [n - 1, 0]]) { const from = pos.length / 3; for (let j = 0; j < m; j++) pos.push(...pos.slice((row * m + j) * 3, (row * m + j) * 3 + 3)); for (let j = 1; j < m - 1; j++) idx.push(from, ...(turn ? [from + j + 1, from + j] : [from + j, from + j + 1])); }
  return geometry(pos, idx);
}
// The cord in a seam. The one of shape.js takes even steps and would cut the corners of `rounded`; this one goes through every point.
export const piping = (loop, r = 0.055, { out = 0.5, sides = 5 } = {}) => sweep(loop.map((p, i) => { const a = loop.at(i - 1), b = loop[(i + 1) % loop.length], t = V(b.y - a.y, a.x - b.x, 0).normalize(); t.z = 0.6; return p.clone().addScaledVector(t.normalize(), r * out); }), ring(r, sides), { closed: true, up: [0, 0, 1] });
export const pipe = (points, r, { bend = 0.4, k = 5, sides = 8, ...more } = {}) => sweep(bends(points, bend, k, more.closed), ring(r, sides), more);

// Turned on a lathe, from the middle of the foot outwards and up. Corners are broken by `e`, and flat stays flat right up to them.
export function turned(pts, n = 32, e = 0.03) {
  const P = [];
  pts.forEach((p, i) => {
    const a = pts[i - 1], b = pts[i + 1], r = p[2] ?? e; if (!a || !b || !r) { P.push(p); return; }
    const la = hypot(a[0] - p[0], a[1] - p[1]), lb = hypot(b[0] - p[0], b[1] - p[1]), ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], c = min(r, la * 0.45, lb * 0.45);
    if (ua[0] * ub[0] + ua[1] * ub[1] < -0.94) { P.push(p); return; }
    const A = [p[0] + ua[0] * c, p[1] + ua[1] * c], B = [p[0] + ub[0] * c, p[1] + ub[1] * c], steps = c > 0.12 ? 4 : 1;
    for (let k = 0; k <= steps; k++) { const t = k / steps, s = 1 - t; P.push(steps === 1 ? (k ? B : A) : [s * s * A[0] + 2 * s * t * p[0] + t * t * B[0], s * s * A[1] + 2 * s * t * p[1] + t * t * B[1]]); }
  });
  const pos = [], idx = [], m = P.length;
  for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI; for (const [x, y] of P) pos.push(max(0, x) * sin(a), y, max(0, x) * cos(a)); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; if (P[j][0] > 1e-4) idx.push(a, b, a + 1); if (P[j + 1][0] > 1e-4) idx.push(b, b + 1, a + 1); }
  const g = sew(geometry(pos, idx), P.map((_, j) => [j, n * m + j]));
  // the middle is one point, and looks straight up or down
  const N = g.attributes.normal; P.forEach(([x], j) => { if (x < 1e-4) { const way = j ? 1 : -1; for (let i = 0; i <= n; i++) N.setXYZ(i * m + j, 0, way, 0); } });
  return g;
}
// A smooth line through a few points, for the belly of a pot.
export const curve = (pts, n = 14) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q) => [q.x, q.y, 0]);

// A sheet bent along `path` ([z, y] each): moulded plywood, or a shell of plastic. It is as wide as `half` says on each side, its ends have corners of radius
// `corner`, and `cup(u, s)` lifts it off the line, `u` from -1 to 1 across and `s` from 0 to 1 along. Gives both faces, and the edge by itself, which in plywood has another colour.
export function sheet({ path, half, corner = [0.5, 0.5], thick = 0.14, nu = 10, gap = 0.6, cup, flare }) {
  const P = path.map((p) => [p.z ?? p[0], p.y ?? p[1]]), len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const all = len.at(-1), wide = typeof half === 'function' ? half : () => half, rows = new Set(len), ways = P.map((_, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  for (let k = 0; k <= 8; k++) { const d = 1 - cos((k / 8) * PI / 2); rows.add(corner[0] * d); rows.add(all - corner[1] * d); }
  let list = [...rows].sort((a, b) => a - b).filter((d, i, l) => !i || d - l[i - 1] > 1e-3); list = list.filter((d, i) => i === 0 || i === list.length - 1 || !(d - list[i - 1] < 0.03 && d > corner[0] && d < all - corner[1]));
  const D = []; list.forEach((d, i) => { if (i) { const n = Math.ceil((d - list[i - 1]) / gap); for (let k = 1; k < n; k++) D.push(list[i - 1] + (d - list[i - 1]) * k / n); } D.push(d); });
  const N = D.length, m = nu + 1, mid = [], up = [];
  let k = 0;
  for (const d of D) {
    while (k < P.length - 2 && len[k + 1] < d) k++; const t = (d - len[k]) / (len[k + 1] - len[k] || 1), z = P[k][0] + (P[k + 1][0] - P[k][0]) * t, y = P[k][1] + (P[k + 1][1] - P[k][1]) * t, w = [ways[k][0] + (ways[k + 1][0] - ways[k][0]) * t, ways[k][1] + (ways[k + 1][1] - ways[k][1]) * t], l = hypot(...w), nz = w[1] / l, ny = -w[0] / l;
    const s = d / all, near = d < corner[0] ? [corner[0], d] : all - d < corner[1] ? [corner[1], all - d] : null, H = wide(s), h = near ? H - near[0] + sqrt(max(0, near[0] ** 2 - (near[0] - near[1]) ** 2)) : H;
    for (let j = 0; j <= nu; j++) { const u = (j / nu) * 2 - 1, x = u * h, c = cup?.(x / H, s) ?? 0; mid.push(V(x + (flare?.(x / H, s) ?? 0), y + ny * c, z + nz * c)); }
  }
  const at = (i, j) => mid[clamp(i, 0, N - 1) * m + clamp(j, 0, nu)];
  for (let i = 0; i < N; i++) for (let j = 0; j < m; j++) up.push(at(i, j + 1).clone().sub(at(i, j - 1)).cross(at(i + 1, j).clone().sub(at(i - 1, j))).normalize());
  const pos = [], idx = [], h = thick / 2;
  for (const side of [1, -1]) mid.forEach((p, i) => pos.push(p.x + up[i].x * h * side, p.y + up[i].y * h * side, p.z + up[i].z * h * side));
  for (const under of [0, 1]) for (let i = 0; i < N - 1; i++) for (let j = 0; j < nu; j++) { const a = under * N * m + i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(...(under ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  // once round the outside, with a half round edge
  const loop = []; for (let j = 0; j < nu; j++) loop.push(j); for (let i = 0; i < N - 1; i++) loop.push(i * m + nu); for (let j = nu; j > 0; j--) loop.push((N - 1) * m + j); for (let i = N - 1; i > 0; i--) loop.push(i * m);
  const ep = [], ei = [], L = loop.length, S = 3, w = V(), out = V();
  loop.forEach((v, i) => { w.copy(mid[loop[(i + 1) % L]]).sub(mid[loop[(i + L - 1) % L]]).normalize(); out.crossVectors(w, up[v]).normalize(); for (let q = 0; q <= S; q++) { const a = (q / S - 0.5) * PI, x = h * sin(a), y = h * cos(a); ep.push(mid[v].x + up[v].x * x + out.x * y, mid[v].y + up[v].y * x + out.y * y, mid[v].z + up[v].z * x + out.z * y); } });
  for (let i = 0; i < L; i++) for (let q = 0; q < S; q++) { const a = i * (S + 1) + q, b = ((i + 1) % L) * (S + 1) + q; ei.push(a, b, a + 1, b, b + 1, a + 1); }
  return { face: geometry(pos, idx), edge: geometry(ep, ei) };
}

// Wood is drawn along one of three directions. What is bent from lying to standing is parted in the middle of the bend, so that its grain goes round with it.
export function grained(c, slot, g, o = {}) {
  const P = g.attributes.position, N = g.attributes.normal, all = g.index.array, parts = [[], []];
  for (let i = 0; i < all.length; i += 3) { const flat = abs(N.getY(all[i]) + N.getY(all[i + 1]) + N.getY(all[i + 2])) > 2.1; parts[flat ? 0 : 1].push(all[i], all[i + 1], all[i + 2]); }
  parts.forEach((idx, k) => {
    if (!idx.length) return; const at = new Map(), pos = [], nor = []; const now = idx.map((i) => { if (!at.has(i)) { at.set(i, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); } return at.get(i); });
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); h.setIndex(now); c.add(slot, h, { ...o, axis: k ? 1 : 2 });
  });
}

// A leaf along x that hangs by `droop` and is folded along its middle.
export function blade({ long, wide, droop = 0.3, fold = 0.2, n = 9, across = 2, curl = 0, shape = (t) => sin(PI * t ** 0.8) ** 0.75 }) {
  const pos = [], mark = [], idx = [], row = across * 2 + 1;
  for (let i = 0; i <= n; i++) { const t = i / n, w = shape(t) * wide / 2, b = droop * t * t; for (let j = -across; j <= across; j++) { const u = j / across, a = abs(u); pos.push(long * (t - 0.2 * b * t), -long * b * 0.6 + fold * a * w * (1 - 0.6 * a) - curl * a * a * w, u * w); mark.push(0, exp(-a * 7) * 0.9 + (a > 0.95 ? 0.2 : 0)); } if (i) for (let j = 0; j < row - 1; j++) { const p = (i - 1) * row + j, q = p + row; idx.push(p, p + 1, q, p + 1, q + 1, q); } }
  return geometry(pos, idx, mark);
}
// A few books in a row on a board, one or two of them leaning; `add` puts each where it belongs.
export function books(add, { from, to, y, z, tall = 1.5, deep = 1.3, inks, seed = 3, lean = true }) {
  const r = chance(seed); let x = from, i = Math.floor(r() * inks.length);
  while (x < to) { const b = 0.14 + r() * 0.26, h = tall * (0.78 + 0.3 * r()), last = lean && x + b + 0.45 > to, a = last ? 0.16 : 0; if (x + b > to + 0.05) break; add(new THREE.BoxGeometry(b, h, deep * (0.86 + 0.2 * r())), { at: [x + b / 2 + (last ? h * 0.08 + 0.02 : 0), y + h / 2 * cos(a) + b / 2 * sin(a), z], turn: [0, 0, a], ink: inks[i++ % inks.length] }); x += b + 0.012; }
}
