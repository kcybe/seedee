// Seats of the old kind: buttoned leather, wings, a sheepskin, a shell of velvet.
import * as THREE from 'three';
import { Piece, V, cord, lathe, leg, noise, pad, piping, slab, sparing } from '../shape.js';
const { PI, sin, cos, abs, max, min, exp, hypot, round, sign } = Math;
const bump = (x, w) => exp(-(x * x) / (w * w)), clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const FLAT = [-PI / 2, 0, 0], FRONT = V(0, 0, 1);
const facing = (n) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FRONT, n.clone().normalize())); return [e.x, e.y, e.z]; };

// The head of a nail, or a button: a few triangles that take the light as if they were round.
export function dome(r, h, n = 6, rings = 1) {
  const pos = [0, 0, h], nor = [0, 0, 1], idx = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, t = (k / rings) * PI / 2; pos.push(cos(a) * r * sin(t), sin(a) * r * sin(t), h * cos(t)); nor.push(cos(a) * sin(t) * 0.9, sin(a) * sin(t) * 0.9, cos(t) + 0.25); const j = (i + 1) % n, o = 1 + (k - 1) * n; if (k === 1) idx.push(0, 1 + i, 1 + j); else idx.push(o - n + i, o + i, o - n + j, o - n + j, o + i, o + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.normalizeNormals(); return g;
}
// Nails in a row, `by` apart, along a line of points; `way` is where they look.
export function nails(c, line, by = 0.3, way = V(0, 0, 1), r = 0.085) {
  const turn = facing(way); let left = by / 2;
  for (let i = 1; i < line.length; i++) { const a = V(...line[i - 1]), b = V(...line[i]), l = a.distanceTo(b); while (left <= l) { const p = a.clone().lerp(b, left / l); c.add('brass', dome(r, r * 0.6), { at: p.toArray(), turn }); left += by; } left -= l; }
}

// ---------- buttoned leather ----------
// Leather over a profile, drawn along a line. The profile lists how far out (`d`) and how high (`y`) it goes, which way it looks (`nd`, `ny`), and
// where on the lattice of buttons it is (`v`): there is a button wherever u + v is even, and between them the hide folds. `at(u, d, y)` says where that is.
const N = 4, full = (f) => 1 - (1 - f) ** 2.6, off = (x) => abs(x - round(x)) * 2;
// `plain`: over how much of the lattice at either end it goes over into smooth leather.
function buttoned(units, rows, at, { deep = 0.34, last = 3, from = 0, plain = [0, 0] } = {}) {
  const cols = units * N, pos = [], mark = [], idx = [], dim = [], w = cols + 1, flip = [];
  const fold = (u, v) => { if (v == null) return [0, 0]; const t = clamp((v - last) / 2.4), V_ = min(v, last), a = (u + V_) / 2, b = (u - V_) / 2, h = full(off(a)) * full(off(b)), k = v < from ? 0 : 1 - soft(t); let pit = 0; if (v <= last + 0.6 && v >= from) { const j = round(v), i = round(u); if ((i + j) % 2 === 0) pit = bump(hypot(u - i, v - j), 0.3); } return [h * k + (1 - k) * 0.72, pit]; };
  rows.forEach((r, j) => { for (let i = 0; i <= cols; i++) {
    const u = i / N, [h, pit] = fold(u, r.v), calm = r.v == null ? 0 : (plain[0] ? soft(u / plain[0]) : 1) * (plain[1] ? soft((units - u) / plain[1]) : 1), up = r.v == null ? 0 : calm * (deep * (h - 0.72) - 0.13 * pit); pos.push(...at(u / units, r.d + r.nd * up, r.y + r.ny * up));
    dim.push(r.v == null ? 1 : clamp(0.30 + 0.85 * h ** 0.7 - 0.25 * pit)); mark.push(r.v == null ? 0.1 : clamp(0.65 * (1 - h) + 0.12), r.v == null ? 0 : clamp(0.55 * h * h * (0.35 + 0.65 * max(0, r.ny))));
    if (i && j) { const a = (j - 1) * w + i - 1, b = a + 1, c = a + w, d = c + 1, uc = (i - 0.5) / N, vc = (rows[j - 1].v != null && r.v != null) ? min(last, (rows[j - 1].v + r.v) / 2) : 0; off((uc + vc) / 2) < off((uc - vc) / 2) ? idx.push(a, b, c, b, d, c) : idx.push(a, b, d, a, d, c); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx);
  // seen from the side the profile looks to
  const p = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), r0 = rows[1], out = V(...at(0.5, r0.d + r0.nd, r0.y + r0.ny)).sub(V(...at(0.5, r0.d, r0.y))), m = w + round(cols / 2);
  if (p(m + 1).sub(p(m)).cross(p(m + w).sub(p(m))).dot(out) < 0) for (let i = 0; i < idx.length; i += 3) flip.push(idx[i], idx[i + 2], idx[i + 1]);
  if (flip.length) g.setIndex(flip); g.computeVertexNormals(); g.userData.dim = dim; return g;
}
function buttons(c, slot, units, rows, at, first, last, r = 0.13) {
  for (const row of rows) if (row.v != null && Number.isInteger(row.v) && row.v >= first && row.v <= last) for (let u = 1; u < units; u++) if ((u + row.v) % 2 === 0) { const s = 0.72 * 0.34 + 0.12, p = V(...at(u / units, row.d - row.nd * s, row.y - row.ny * s)), q = V(...at(u / units, row.d + row.nd, row.y + row.ny)); c.add(slot, dome(r, r * 0.62, 7, 2), { at: p.toArray(), turn: facing(q.sub(p)), mark: () => [0, 0.35] }); }
}
// What lies deep in a fold gets less light than Piece can know of. These parts have to be the first of their material.
export function deepen(out, slot, dims) { const s = out[slot].attributes.shade; dims.flat().forEach((k, i) => s.setX(i, min(1, s.getX(i) * k))); return out; }
// Straight up from `low` to `high`, leaning out by `lean`, then over a roll and down again on the outside.
function rolled({ low, first, step, last, lean, r, hang = -60, back, foot, turns = 9 }) {
  const y1 = first + step * last, top = y1 - low, out = (y) => lean * ((y - low) / top) ** 1.5, rows = [{ d: 0, y: low, v: 0 }], n = hypot(1, lean / top);
  for (let k = 0; k <= last * N; k++) { const y = first + (step * k) / N; rows.push({ d: out(y), y, v: k / N, nd: -1 / n, ny: lean / top / n }); } Object.assign(rows[0], { nd: -1, ny: 0 });
  const cd = lean + r * 0.985, cy = y1 + r * 0.17; for (let i = 1; i <= turns; i++) { const a = mix(170, hang, i / turns) * PI / 180; rows.push({ d: cd + r * cos(a), y: cy + r * sin(a), nd: cos(a), ny: sin(a), v: last + (170 - mix(170, hang, i / turns)) / 60 }); }
  rows.push({ d: back, y: cy - r * 1.12, nd: 1, ny: 0, v: null }, { d: back, y: cy - r * 1.3, nd: 1, ny: 0, v: null }, { d: back + 0.03, y: foot, nd: 1, ny: 0, v: null }); return rows;
}
const outlineOf = (rows, low) => { const p = rows.filter((r) => r.v == null || r.v === round(r.v * N) / N || r.v > 3 || r.v === 0).map((r) => [r.d, r.y]); p[0][1] = low; p.at(-1)[1] = low; return p; };
// The end of an arm: the same profile, closed, with nails around it.
function scroll(c, rows, side, x, z, low, thick, by) {
  const line = outlineOf(rows, low), cx = 0.95, cy = (low + max(...line.map((p) => p[1]))) / 2, neck = [line.at(-2)[0] * 0.55 - cx, line.at(-2)[1] - 0.15 - cy];
  let o = line.map(([d, y]) => [side * (d - cx) * 1.03, (y - cy) * 1.006]); if (side > 0) o = o.reverse();
  // along the lower edge and the straight sides it needs a few more points
  o = o.flatMap((p, i) => { const q = o[(i + 1) % o.length], l = hypot(q[0] - p[0], q[1] - p[1]), n = max(1, round(l / 0.7)); return Array.from({ length: n }, (_, k) => [mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)]); });
  c.add('leather', pad(o, thick, { r: 0.16, rb: 0.05, crown: 0.07, faces: 4, hind: 1, mids: 1, arc: 3, middle: [side * neck[0], neck[1]], open: true, mark: (p, k) => [0.2 + 0.3 * exp(-abs(1 - min(1, k.s)) * 4), 0.2 * soft((p.y - 1) / 1)] }), { at: [x + side * cx, cy, z] });
  const mid = [side * neck[0], neck[1]], at = [...o, o[0]].map(([X, Y]) => { const l = hypot(X - mid[0], Y - mid[1]); return [x + side * cx + mix(X, mid[0], min(0.4, 0.2 / l)), cy + mix(Y, mid[1], min(0.4, 0.2 / l)), z + thick / 2 + 0.015]; });
  nails(c, at.filter((p) => p[1] > low + 0.1), by);
}
const sat = (c, w, d, h, at, { points = { c: 4, x: 7, y: 8 }, crown = 0.34, seed = 1, slot = 'leather', faces = 9, radii = [0.52, 0.52, 0.5, 0.5], sink = 0.14 } = {}) => {
  const g = pad(sparing(w, d, radii, points, 2.6), h, { r: h * 0.28, crown, back: 0, faces, mids: 1, arc: 3, open: true, belly: 0.05, bend(p, k) {
    const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); p.z += f * min(1, e * 4) * (0.09 * noise(p.x * 0.6 + seed * 4, p.y * 0.6, seed) - sink * bump(p.y - 0.3, d * 0.25) * bump(p.x, w * 0.26));
    for (const [x, y, a, l] of [[-0.3, -0.12, 1.1, 0.07], [0.31, -0.06, -1.15, 0.07], [-0.2, 0.26, 0.6, 0.055], [0.22, 0.28, -0.7, 0.05]]) { const X = p.x - x * w, Y = p.y - y * d, u = X * cos(a) + Y * sin(a), v = -X * sin(a) + Y * cos(a) + 0.16 * noise(u * 1.3, x * 9, seed); p.z -= f * l * bump(v, 0.2) * bump(u, 1.2) * min(1, e * 5); }
  }, mark: (p, k) => { const e = 1 - min(1, k.s); return [clamp(0.3 + 0.6 * exp(-e * 3.4)), clamp(0.5 * bump(k.s - 1.1, 0.4) + 0.4 * bump(p.y, d * 0.3) * bump(p.x, w * 0.35))]; } });
  const { front, back } = g.userData.seam, put = { at, turn: FLAT }; c.add(slot, g, put).add('cord', piping(front, 0.058, { out: 0.7, sides: 4 }), put).add('cord', piping(back, 0.058, { out: 0.7, sides: 4 }), put);
};
// Turned feet, with a castor or without.
const FOOT = [[0, 0], [0.22, 0], [0.27, 0.12], [0.2, 0.3], [0.38, 0.5], [0.4, 0.8], [0.26, 0.98], [0.34, 1.06], [0.34, 1.16]];

export function chesterfield() {
  const c = new Piece(), X = 7.85, B = -2.55, F = 4.1, dims = [];
  c.solid(16, 5.2, 1.5, [0, 3.8, B - 0.9], 0.5).solid(19.8, 1.5, 1.7, [0, 6.35, B - 1.15], 0.75).solid(16.2, 2.2, 7, [0, 2.7, 0.6], 0.3).solid(15.8, 0.8, 6.2, [0, 3.7, 0.75], 0.35);
  for (const s of [-1, 1]) c.solid(1.5, 5.2, 7.6, [s * (X + 0.9), 3.8, 0.2], 0.5).solid(1.7, 1.5, 7.9, [s * (X + 1.15), 6.35, 0.1], 0.75);
  const rows = rolled({ low: 2.9, first: 3.55, step: 0.8, last: 3, lean: 0.34, r: 0.95, back: 1.5, foot: 1.25, turns: 8 });
  const back = (u, d, y) => [mix(-(X + d), X + d, u), y, B - d], arm = (s) => (u, d, y) => [s * (X + d), y, mix(F, B - d, u)];
  for (const [n, at] of [[16, back], [6, arm(-1)], [6, arm(1)]]) { const g = buttoned(n, rows, at, { plain: [n === 6 ? 0.9 : 0, 0] }); dims.push(g.userData.dim); c.add('leather', g); }
  for (const [n, at] of [[16, back], [6, arm(-1)], [6, arm(1)]]) buttons(c, 'leather', n, rows, at, 1, 3);
  for (const s of [-1, 1]) scroll(c, rows, s, s * X, F + 0.12, 1.2, 0.5, 0.34);
  for (const i of [-1, 0, 1]) sat(c, 5.2, 6.4, 1.5, [i * 5.23, 3.32, 0.95], { seed: i + 2, points: { c: 3, x: 5, y: 6 }, faces: 6 });
  c.add('leather', pad(sparing(15.8, 1.6, [0.1, 0.1, 0.1, 0.1], { c: 1, x: 12, y: 2 }), 0.7, { r: 0.18, crown: 0.06, faces: 3, mids: 1, arc: 2, open: true, mark: (p, k) => [0.2 + 0.3 * exp(-abs(1 - min(1, k.s)) * 4), 0.1] }), { at: [0, 2.0, F - 0.3] });
  nails(c, [[-7.8, 1.36, F + 0.09], [7.8, 1.36, F + 0.09]], 0.34);
  c.add('dark', slab(18.2, 0.2, 7.4, 0.05), { at: [0, 1.16, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', lathe(FOOT, 10), { at: [x * 8.7, 0, z > 0 ? F - 0.45 : B - 0.75], axis: 1 });
  return deepen(c.done(), 'leather', dims);
}

export function wingchair() {
  const c = new Piece(), X = 2.75, B = -2.15, F = 3.35, dims = [];
  c.solid(5.8, 8.3, 1.2, [0, 6.6, B - 1], 0.5, [-0.13, 0, 0]).solid(5.6, 2.4, 6, [0, 2.9, 0.5], 0.3).solid(5.4, 0.9, 5.8, [0, 4.0, 0.7], 0.4);
  for (const s of [-1, 1]) c.solid(1.1, 3, 5.6, [s * (X + 0.6), 3.4, 0.5], 0.4).solid(1.2, 1.1, 5.7, [s * (X + 0.75), 5.2, 0.5], 0.5).solid(0.7, 4.6, 2.9, [s * 3.15, 8, -1.8], 0.3, [0, s * -0.16, 0]);
  // the back: buttoned all the way up, arched on top
  const low = 3.4, lean = 1.0, top = 9.95, rows = [], n = 7, step = 0.86, first = top - n * step, lie = (y) => lean * (y - low) / (top - low), k = hypot(1, lean / (top - low));
  rows.push({ d: 0, y: low, v: 0, nd: -1, ny: 0 }); for (let j = 0; j <= n * N; j++) { const y = first + (step * j) / N; rows.push({ d: lie(y), y, v: j / N, nd: -1 / k, ny: lean / (top - low) / k }); }
  for (let i = 1; i <= 7; i++) { const a = PI - (i / 7) * PI; rows.push({ d: lean + 0.55 + 0.55 * cos(a), y: top + 0.62 * sin(a), nd: cos(a), ny: sin(a), v: n + i * 0.32 }); }
  const at = (u, d, y) => { const x = u * 2 - 1, t = clamp((y - low) / (top - low)); return [x * mix(X + 0.05, X - 0.02, t), y + 0.42 * soft((y - 7.5) / 2.6) * (1 - x * x), B - d + 0.12 * x * x * t]; };
  { const g = buttoned(6, rows, at, { last: n, deep: 0.36, plain: [0.5, 0.5] }); dims.push(g.userData.dim); c.add('leather', g); buttons(c, 'leather', 6, rows, at, 1, n); }
  // what the buttons are sewn to: it closes the chair behind and at the sides
  c.add('leather', pad(sparing(6.9, 8.75, [0.1, 0.1, 0.8, 0.8], { c: 4, x: 5, y: 4 }), 1.05, { r: 0.35, rb: 0.3, crown: 0, back: 0.08, faces: 1, hind: 4, mids: 1, arc: 3, bend(p) { p.y += 0.36 * soft((p.y - 1) / 3) * (1 - (p.x / 3.45) ** 2); }, mark: (p, k) => [clamp(0.15 + (k.side < 0 ? 0.35 * exp(-(1 - min(1, k.s)) * 4) : 0)), clamp(k.s > 1 ? 0.5 * soft((p.y - 2) / 2) : 0.05)] }), { at: [0, 6.02, B - 1.34], turn: [-0.151, 0, 0] });
  // arms with a small roll, falling a little to the front
  const prof = rolled({ low: 3, first: 3.3, step: 0.62, last: 3, lean: 0.12, r: 0.6, back: 0.82, foot: 1.75, turns: 7 }).filter((r, i) => r.v == null || r.v > 3 || i % 4 === 1).map((r) => ({ ...r, plain: 1 }));
  for (const s of [-1, 1]) {
    const cols = 7, pos = [], idx = [], mark = [];
    prof.forEach((r, j) => { for (let i = 0; i <= cols; i++) { const u = min(1, i / (cols - 1)), up = clamp((r.y - 3) / 2); if (i === cols) pos.push(s * (X + 0.5), 4.6, B - 1.16); else pos.push(s * (X + r.d + 0.10 * up * sin(u * PI)), r.y + up * (0.12 * sin(u * PI) - 0.10 * bump(u - 0.4, 0.2)), mix(F, B - 1.15, u)); mark.push(0.15 + 0.4 * up * bump(u - 0.8, 0.2), up * max(0, r.ny) * 0.8 * bump(u - 0.25, 0.4)); if (i && j) { const w = cols + 1, a = (j - 1) * w + i - 1, b = a + 1, e = a + w, f = e + 1; s > 0 ? idx.push(a, e, b, b, e, f) : idx.push(a, b, e, b, f, e); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('leather', g);
    scroll(c, prof, s, s * X, F + 0.1, 1.7, 0.42, 0.26);
    // a wing: forward at the height of a head, and swept back down to the arm
    const wing = new THREE.CatmullRomCurve3([[-2.1, -3.2], [0.1, -3.2], [0.75, -2.3], [1.2, -0.8], [1.7, 0.5], [1.68, 1.6], [1.05, 2.3], [-0.2, 2.62], [-2.4, 2.62], [-2.72, 1.9], [-2.45, 0], [-2.2, -1.8]].map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.5).getSpacedPoints(36).slice(0, -1).map((p) => [-s * p.x, p.y]);
    const w = pad(s < 0 ? wing : wing.reverse(), 0.78, { r: 0.34, rb: 0.3, crown: 0.16, back: 0.05, faces: 5, hind: 3, mids: 1, arc: 3, bend(p, q) { p.x += -s * 0.12 * soft((p.y - 1) / 2); if (q.side > 0) p.z += 0.05 * noise(p.x, p.y, s) * (1 - min(1, q.s)); }, mark: (p, q) => [clamp(0.2 + 0.5 * exp(-(1 - min(1, q.s)) * 4)), clamp(q.s > 1 ? 0.6 * soft((p.y + 1) / 3) : 0.1)] });
    const put = { at: [s * 3.13, 7.9, -1.5], turn: [0, -s * (PI / 2 - 0.16), 0] }; c.add('cord', piping(w.userData.seam.front, 0.05, { out: 0.6, sides: 4 }), put).add('leather', w, put);
  }
  sat(c, 5.45, 5.7, 1.4, [0, 3.62, 0.7], { seed: 3, crown: 0.36 });
  c.add('leather', pad(sparing(5.6, 1.35, [0.1, 0.1, 0.1, 0.1], { c: 1, x: 10, y: 2 }), 0.7, { r: 0.18, crown: 0.06, faces: 3, mids: 1, arc: 2, open: true, mark: () => [0.25, 0.1] }), { at: [0, 2.35, F - 0.25] }); nails(c, [[-2.75, 1.85, F + 0.12], [2.75, 1.85, F + 0.12]], 0.26);
  c.add('dark', slab(7, 0.2, 6, 0.05), { at: [0, 1.62, 0.2] });
  for (const s of [-1, 1]) {
    c.add('wood', lathe([[0.1, 0.32], [0.13, 0.36], [0.17, 0.9], [0.24, 1.28], [0.18, 1.36], [0.28, 1.46], [0.28, 1.7]], 14), { at: [s * 3.05, 0, F - 0.4], axis: 1 }).add('brass', lathe([[0, 0], [0.14, 0], [0.18, 0.08], [0.18, 0.2], [0.13, 0.3], [0.15, 0.42]], 12), { at: [s * 3.05, 0, F - 0.4] });
    c.add('wood', leg([s * 2.6, 1.7, B - 0.5], [s * 2.75, 0, B - 1.15], 0.26, 0.17, 10, 3), { axis: 1 });
  }
  return deepen(c.done(), 'leather', dims);
}

// Buttoned on top, to go with either.
export function footstool() {
  const c = new Piece(), W = 6.2, D = 4.4, r = 0.75, top = 3.95, un = 6, vn = 4, pos = [], mark = [], idx = [], dim = [], cols = un * N + 6, rows = vn * N + 6;
  c.solid(W, 1.5, D, [0, 2.9, 0], 0.4);
  const lay = (k, n, half) => { const inner = half - 0.35, m = n * N; return k < 3 ? [-half - 0.02, -half + 0.04, -half + 0.16][k] : k > m + 3 ? -[-half + 0.16, -half + 0.04, -half - 0.02][k - m - 4] : -inner + (2 * inner * (k - 3)) / m; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = lay(i, un, W / 2), z = lay(j, vn, D / 2), u = (i - 3) / N, v = (j - 3) / N, a = (u + v) / 2, b = (u - v) / 2, ex = max(0, abs(x) - W / 2 + r), ez = max(0, abs(z) - D / 2 + r), e = min(1, hypot(ex, ez) / r), in_ = 1 - soft((e - 0.35) / 0.65);
    const iu = round(u), iv = round(v), pit = (iu + iv) % 2 === 0 && iu > 0 && iu < un && iv > 0 && iv < vn ? bump(hypot(u - iu, v - iv), 0.3) : 0, h = full(off(a)) * full(off(b)), k = hypot(ex, ez) > r ? r / hypot(ex, ez) : 1;
    const X = sign(x) * (abs(x) - ex + ex * k), Z = sign(z) * (abs(z) - ez + ez * k); pos.push(X, top - 0.4 + 0.3 * (1 - (x / W * 2) ** 2 * 0.5 - (z / D * 2) ** 2 * 0.5) - 1.15 * (1 - Math.sqrt(max(0, 1 - e * e))) + in_ * (0.34 * (h - 0.6) - 0.13 * pit), Z);
    dim.push(mix(1, clamp(0.3 + 0.85 * h ** 0.7 - 0.25 * pit), in_)); mark.push(clamp(0.15 + 0.6 * (1 - h) * in_), 0.45 * h * h * in_ + 0.3 * bump(e - 0.6, 0.25));
    if (i && j) { const q = cols + 1, A = (j - 1) * q + i - 1, B = A + 1, C = A + q, E = C + 1, uc = u - 0.5 / N, vc = v - 0.5 / N; off((uc + vc) / 2) < off((uc - vc) / 2) ? idx.push(A, C, B, B, C, E) : idx.push(A, C, E, A, E, B); }
    if (pit === 1) c.pits = [...(c.pits ?? []), [X, pos.at(-2) - 0.02, Z]];
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('leather', g);
  c.add('cord', cord(sparing(W + 0.05, D + 0.05, [r, r, r, r], { c: 5, x: 2, y: 2 }).map(([x, z]) => [x, 2.52, z]), 0.075, 5, 56, true));
  for (const p of c.pits) c.add('leather', dome(0.13, 0.08, 7, 2), { at: p, turn: FLAT, mark: () => [0, 0.3] });
  c.add('leather', pad(sparing(W, D, [r, r, r, r], { c: 5, x: 3, y: 2 }), 1.1, { r: 0.05, faces: 1, mids: 3, arc: 1, open: true, belly: 0.04, mark: () => [0.15, 0.05] }), { at: [0, 1.95, 0], turn: FLAT });
  for (const s of [-1, 1]) { nails(c, [[-W / 2 + r, 1.62, s * (D / 2 + 0.03)], [W / 2 - r, 1.62, s * (D / 2 + 0.03)]], 0.3, V(0, 0, s)); nails(c, [[s * (W / 2 + 0.03), 1.62, -D / 2 + r], [s * (W / 2 + 0.03), 1.62, D / 2 - r]], 0.3, V(s, 0, 0)); }
  c.add('dark', slab(W - 0.4, 0.1, D - 0.4), { at: [0, 1.4, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', lathe(FOOT.map(([a, b]) => [a * 0.85, b * 1.22]), 14), { at: [x * (W / 2 - 0.65), 0, z * (D / 2 - 0.65)], axis: 1 });
  return deepen(c.done(), 'leather', [dim]);
}

// ---------- by the fire ----------
// A low frame of wood with two cushions of hide, and a sheepskin over it.
export function fleecechair() {
  const c = new Piece(); c.solid(5.4, 0.9, 5.4, [0, 3.0, 0.4], 0.3, [0.12, 0, 0]).solid(5.2, 4.8, 0.9, [0, 5.3, -2.75], 0.3, [-0.38, 0, 0]);
  for (const s of [-1, 1]) {
    c.solid(0.5, 0.4, 6.4, [s * 3.25, 4.95, 0], 0.15);
    c.add('wood', leg([s * 3.2, 4.9, 2.55], [s * 3.3, 0, 3.05], 0.2, 0.14, 12, 4), { axis: 1 }).add('wood', leg([s * 3.2, 4.95, -2.35], [s * 3.3, 0, -3.5], 0.2, 0.14, 12, 4), { axis: 1 });
    // the arm: broad in front and thin behind
    const arm = pad([[-3.1, -0.16], [-1, -0.19], [1.5, -0.34], [2.9, -0.42], [3.35, -0.22], [3.42, 0], [3.35, 0.22], [2.9, 0.42], [1.5, 0.34], [-1, 0.19], [-3.1, 0.16], [-3.25, 0]], 0.3, { r: 0.13, faces: 1, mids: 1, arc: 3, bend(p) { p.z += 0.14 * soft((p.x - 0.5) / 3) - 0.10 * soft((-p.x - 1) / 2); } }); c.add('wood', arm, { at: [s * 3.25, 5.02, 0], turn: [-PI / 2, 0, -PI / 2], axis: 2 });
    c.add('wood', slab(0.32, 0.62, 5.9, 0.08), { at: [s * 2.95, 2.62, -0.1], turn: [0.12, 0, 0], axis: 2 });
  }
  c.add('wood', cord([[-3.1, 2.15, 2.75], [3.1, 2.15, 2.75]], 0.15, 8, 1)).add('wood', cord([[-3.1, 1.7, -2.95], [3.1, 1.7, -2.95]], 0.15, 8, 1));
  for (const y of [0, 1]) c.add('wood', slab(5.9, 0.5, 0.24, 0.08), { at: [0, 4.4 + y * 2.9, -2.95 - y * 1.16], turn: [-0.38, 0, 0] });
  for (const s of [-1, 1]) c.add('wood', leg([s * 2.75, 7.75, -4.2], [s * 2.75, 2.2, -2.05], 0.17, 0.17, 10, 1), { axis: 1 });
  const cushion = (w, h, put, seed) => { const g = pad(sparing(w, h, [0.3, 0.3, 0.3, 0.3], { c: 3, x: 6 }), 0.95, { r: 0.32, crown: 0.24, back: 0.1, faces: 5, hind: 2, mids: 1, arc: 3, bend(p, k) { p.z += 0.06 * k.side * noise(p.x * 0.7, p.y * 0.7, seed); }, mark: (p, k) => [clamp(0.25 + 0.5 * exp(-(1 - min(1, k.s)) * 4)), 0.3 * bump(k.s - 1.1, 0.4)] }); c.add('leather', g, put).add('cord', piping(g.userData.seam.front, 0.05, { out: 0.6, sides: 4 }), put); };
  cushion(5.3, 5.5, { at: [0, 3.05, 0.35], turn: [-PI / 2 + 0.12, 0, 0] }, 1); cushion(5.2, 4.9, { at: [0, 5.55, -2.75], turn: [-0.38, 0, 0] }, 4);
  // the skin: over the top, down the back, along the seat and over the front edge
  const line = new THREE.CatmullRomCurve3([[5.6, -3.95], [7.3, -4.55], [8.13, -4.35], [8.08, -3.72], [7.0, -3.02], [5.4, -2.32], [4.2, -1.6], [3.72, -0.7], [3.72, 0.8], [3.9, 2.3], [3.86, 3.02], [3.35, 3.42], [2.55, 3.4]].map(([y, z]) => V(0, y, z))), n = 54, m = 22, pos = [], idx = [], mark = [], t = V(), p = V();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
    const k = j / n, u = (i / m) * 2 - 1, end = min(1, k * 7, (1 - k) * 8), half = 2.15 * (0.45 + 0.55 * Math.sqrt(1 - (1 - end) ** 2)) * (1 + 0.07 * sin(k * 17 + (u > 0 ? 1 : 2.4)) + 0.10 * noise(k * 9, u > 0 ? 3 : 8, 1)), edge = 1 - max(abs(u), 1 - end * 1.2) ** 5;
    line.getPointAt(k, p); line.getTangentAt(k, t); const a = u * half, up = 0.62 * edge ** 0.5 - 0.02 + (0.10 * noise(a * 1.9, k * 22, 2) + 0.15 * noise(a * 3.6, k * 42, 5)) * edge ** 0.4 - 0.10 * bump(k - 0.52, 0.06);
    pos.push(a + 0.05 * noise(k * 40, u * 3, 9), p.y + t.z * up, p.z - t.y * up); mark.push(0, 0);
    if (i && j) { const w = m + 1, A = (j - 1) * w + i - 1, B = A + 1, C = A + w, D = C + 1; idx.push(A, C, B, B, C, D); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('fleece', g);
  return c.done();
}

// ---------- in the hotel bar ----------
// A shell: nine flutes that open upwards and close around whoever sits in it.
export function shellchair() {
  const c = new Piece(), F = 9, S = 6, cols = F * S, up = 9, R = 2.95, wide = 1.95;
  c.solid(6.2, 1.9, 5.8, [0, 1.9, 0.3], 0.9).solid(5.4, 1.1, 5, [0, 3.35, 0.5], 0.5).solid(5.4, 4.6, 0.8, [0, 5.6, -3.0], 0.4, [-0.2, 0, 0]);
  for (const s of [-1, 1]) c.solid(0.8, 2.6, 4, [s * 3.2, 4.2, -0.6], 0.4, [0, 0, s * -0.2]);
  const high = (u) => 4.7 + 4.0 * cos(u * PI / 2) ** 1.25, at = (u, v, out) => {
    const f = (u + 1) / 2 * F, g = f - Math.floor(f), swell = Math.sqrt(max(0, 1 - (2 * g - 1) ** 2)), a = u * wide, tall = high(u), rim = 0.34 * swell * (v > 0.5 ? (v - 0.5) * 2 : 0) ** 2, y = 1.1 + (tall - 1.1) * v + rim;
    const flare = 1.25 * v ** 1.7 * (0.45 + 0.55 * cos(a / 1.3)), th = 0.26 * (1 - 0.35 * v), r = R + 0.15 + flare + (out ? th + 0.10 * swell : -th - 0.34 * swell * (0.35 + 0.65 * v)); return [sin(a) * r * 1.03, y, -cos(a) * r + 0.45, swell];
  };
  for (const out of [0, 1]) {
    const pos = [], mark = [], idx = [], dim = [], low = out ? 0 : 1, w = cols + 1;
    for (let j = low; j <= up + 2; j++) for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1, v = min(1, j / up), q = at(u, v, out), over = j - up; let [x, y, z, s] = q;
      if (over > 0) { const o = at(u, 1, 1 - out), t = over === 1 ? 0.2 : 0.5; x = mix(x, o[0], t); z = mix(z, o[2], t); y += over === 1 ? 0.16 : 0.24; }
      pos.push(x, y, z); mark.push(0.25 + 0.5 * (1 - s), 0.3 * s); dim.push(clamp(0.35 + 0.75 * s)); if (i && j > low) { const A = (j - low - 1) * w + i - 1, B = A + 1, C = A + w, D = C + 1; out ? idx.push(A, C, B, B, C, D) : idx.push(A, B, C, B, D, C); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('cloth', g); (c.dims ??= []).push(dim);
  }
  // the two ends of the shell, in front
  for (const s of [-1, 1]) { const pts = []; for (let j = 0; j <= up; j++) { const a = at(s * 0.9999, j / up, 0), b = at(s * 0.9999, j / up, 1); pts.push([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2 + 0.02]); } pts.push([pts.at(-1)[0], pts.at(-1)[1] + 0.12, pts.at(-1)[2]]); c.add('cloth', cord(pts, 0.27, 8, 12), { mark: () => [0.2, 0.2] }); c.add('cloth', dome(0.27, 0.22, 8, 2), { at: pts.at(-1), turn: FLAT, mark: () => [0.2, 0.3] }); }
  // seat: a round loose cushion on a drum
  const seat = Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * 2 * PI, s = sin(a); return [2.72 * cos(a), s < 0 ? 2.9 * s : 2.6 * s]; });
  const g = pad(seat, 1.35, { r: 0.5, crown: 0.36, back: 0, faces: 10, mids: 1, arc: 4, open: true, bend(p, k) { const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); p.z += f * (0.09 * noise(p.x * 0.8, p.y * 0.8, 2) * min(1, e * 4) - 0.12 * bump(p.x, 1.4) * bump(p.y, 1.3)); }, mark: (p, k) => [clamp(0.25 + 0.5 * exp(-(1 - min(1, k.s)) * 4)), 0.3 * bump(k.s - 1.1, 0.4)] }), put = { at: [0, 3.3, 0.7], turn: FLAT };
  c.add('cloth', g, put).add('cord', piping(g.userData.seam.front, 0.055, { out: 0.6, sides: 4 }), put);
  c.add('cloth', lathe([[0, 1.1], [2.95, 1.1], [3.02, 1.2], [3.02, 2.55], [2.9, 2.7], [0, 2.75]], 40), { at: [0, 0, 0.45], mark: () => [0.15, 0] });
  c.add('brass', lathe([[2.98, 0.82], [3.12, 0.86], [3.14, 0.98], [3.12, 1.1], [2.98, 1.14]], 48), { at: [0, 0, 0.45] }).add('dark', lathe([[0, 0.84], [3, 0.84]].reverse(), 24), { at: [0, 0, 0.45] });
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; c.add('brass', lathe([[0, 0], [0.2, 0.02], [0.34, 0.16], [0.4, 0.4], [0.33, 0.66], [0.18, 0.84]], 14), { at: [cos(a) * 2.3, 0, 0.45 + sin(a) * 2.3] }); }
  return deepen(c.done(), 'cloth', c.dims);
}
