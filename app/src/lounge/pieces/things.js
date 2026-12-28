// The rest of a room: lamps, tables, plants, what hangs on the wall and what lies on the floor.
import * as THREE from 'three';
import { Piece, V, cord, ellipse, larger, lathe, leg, noise, pad, slab, sparing, twos } from '../shape.js';
const { PI, sin, cos, abs, max, min, exp, hypot, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------- lamps ----------
// An open drum of cloth on a wire: seen from both sides.
const drum = (r0, r1, h, y) => { const p = []; for (let i = 0; i <= 3; i++) p.push([r0 + (r1 - r0) * (i / 3), y + (h * i) / 3]); return lathe(p, 60); };
const wires = (c, r0, r1, y0, y1, hub) => { for (const [r, y] of [[r0, y0], [r1, y1]]) c.add('metal', new THREE.TorusGeometry(r, 0.035, 4, 48).rotateX(PI / 2), { at: [0, y, 0] }); for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI; c.add('metal', cord([[0, hub, 0], [cos(a) * r1, y1, sin(a) * r1]], 0.025, 5, 1)); } };

export function floorlamp() {
  const c = new Piece(), apex = [0, 10.9, 0];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI + 0.5, foot = [cos(a) * 2.35, 0, sin(a) * 2.35], up = [cos(a) * 0.26, 11.2, sin(a) * 0.26]; c.solid(0.3, 0.3, 0.3, foot); c.add('wood', leg(up, foot, 0.15, 0.13, 14, 6), { axis: 1 }).add('brass', leg(foot.map((v, k) => v + (up[k] - v) * 0.045), foot, 0.155, 0.145, 14, 1)); }
  c.add('brass', lathe([[0, 11.75], [0.12, 11.7], [0.14, 11.4], [0.42, 11.3], [0.46, 11.1], [0.42, 10.75], [0.1, 10.6], [0, 10.6]].reverse(), 28)).add('brass', cord([[0, 11.6, 0], [0, 13.2, 0]], 0.07, 8, 1));
  c.add('shade', drum(2.55, 2.15, 3.5, 12.0)); wires(c, 2.55, 2.15, 12.0, 15.5, 15.1);
  c.add('bulb', new THREE.SphereGeometry(0.34, 12, 8), { at: [0, 13.6, 0] });
  // the flex, down one leg and away
  c.add('dark', cord([[0.1, 10.7, 0.1], [0.5, 6, 0.4], [1.2, 1.2, 0.8], [1.6, 0.08, 1.1], [0.6, 0.05, -0.4], [-0.9, 0.05, -1.7]], 0.04, 5, 40));
  return c.done();
}
export function tablelamp() {
  const c = new Piece(); c.solid(1.5, 1.9, 1.5, [0, 1, 0], 0.7);
  c.add('body', lathe([[0, 0], [0.72, 0], [0.77, 0.04], ...new THREE.SplineCurve([[0.79, 0.12], [0.98, 0.5], [1.06, 0.95], [0.97, 1.4], [0.68, 1.8], [0.38, 2.05], [0.25, 2.25], [0.22, 2.5]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(13).map((q) => [q.x, q.y]), [0, 2.5]], 40));
  c.add('brass', lathe([[0.24, 2.46], [0.27, 2.5], [0.27, 2.62], [0.12, 2.68], [0.08, 2.9], [0.08, 3.6]], 24));
  c.add('shade', drum(1.72, 1.12, 2.1, 2.95)); wires(c, 1.72, 1.12, 2.95, 5.05, 4.85);
  c.add('bulb', new THREE.SphereGeometry(0.24, 10, 7), { at: [0, 3.9, 0] });
  return c.done();
}
// A lantern of paper over split bamboo. It hangs from the ceiling, so its middle is what stands at nought.
export function hanginglamp() {
  const c = new Piece({ ground: false }), pts = [], R = 3.1, n = 34;
  for (let i = 0; i <= n; i++) { const a = -PI / 2 + 0.24 + (i / n) * (PI - 0.48), rib = 1 - 0.022 * abs(cos(i / n * 17 * PI)) ** 0.7; pts.push([R * cos(a) * rib, R * 0.86 * sin(a)]); }
  c.add('shade', lathe(pts, 34));
  for (const y of [-1, 1]) c.add('metal', new THREE.TorusGeometry(R * cos(PI / 2 - 0.24), 0.05, 4, 28).rotateX(PI / 2), { at: [0, y * R * 0.86 * sin(PI / 2 - 0.24), 0] });
  c.add('bulb', new THREE.SphereGeometry(0.4, 12, 8)).add('dark', cord([[0, 0.4, 0], [0, 14, 0]], 0.045, 6, 1));
  return c.done();
}

// ---------- tables, boxes ----------
export function sidetable() {
  const c = new Piece(); c.solid(4.3, 0.4, 4.3, [0, 4.45, 0], 0.19);
  c.add('wood', lathe([[0, 4.26], [1.9, 4.26], [2.12, 4.32], [2.24, 4.44], [2.27, 4.55], [2.24, 4.64], [2.16, 4.68], [2.08, 4.665], [2.0, 4.62], [0, 4.62]], 72));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI + PI / 6; c.add('wood', leg([cos(a) * 1.25, 4.3, sin(a) * 1.25], [cos(a) * 1.85, 0, sin(a) * 1.85], 0.2, 0.13, 16, 6), { axis: 1 }); }
  c.add('wood', lathe([[0, 1.42], [1.25, 1.42], [1.36, 1.48], [1.36, 1.54], [1.25, 1.6], [0, 1.6]], 56), { seed: 0.6 }); c.solid(2.6, 0.2, 2.6, [0, 1.5, 0], 0.1);
  return c.done();
}
export function crate() {
  const c = new Piece(), r = chance(77), W = 3.9, D = 5.2, H = 2.3;
  c.solid(W, 0.2, D, [0, 0.12, 0]).solid(0.2, H, D, [-W / 2, H / 2, 0]).solid(0.2, H, D, [W / 2, H / 2, 0]).solid(W, H, 0.2, [0, H / 2, D / 2]).solid(W, H, 0.2, [0, H / 2, -D / 2]).solid(W - 0.4, 1.35, D * 0.8, [0, 0.8, -0.4]);
  c.add('wood', slab(W, 0.14, D, 0.03), { at: [0, 0.12, 0], axis: 2 });
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
    c.add('wood', slab(0.16, 0.96, D, 0.035), { at: [s * (W / 2 - 0.08), 0.6 + k * 1.08, 0], axis: 2, seed: r() });
    if (k || s) c.add('wood', slab(W - 0.02, 0.96, 0.17, 0.035), { at: [0, 0.6 + k * 1.08 - (s > 0 && k ? 0.12 : 0), s * (D / 2 + 0.085)], seed: r() });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', slab(0.28, H - 0.1, 0.28, 0.03), { at: [x * (W / 2 - 0.3), H / 2 + 0.06, z * (D / 2 - 0.16)], axis: 1, seed: r() });
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.35, 0.85, 1.45, 1.92]) c.add('metal', new THREE.SphereGeometry(0.035, 5, 3), { at: [x * (W / 2 - 0.3), y, z * (D / 2 + 0.17)] });
  // two rows of cases in it, each leaning a little on the next
  const inks = ['#d9563a', '#2f5d6b', '#e6c069', '#efe7d6', '#1f2430', '#7f9a7a', '#c2543f', '#3b4a8a', '#e9a2a0', '#4b2f27', '#8fb4c4', '#d7d2c6'];
  for (const x of [-0.8, 0.8]) for (let z = -D / 2 + 0.5, lean = 0; z < D / 2 - 0.55 - (x > 0 ? 0.9 : 0); z += 0.125 + r() * 0.05) { lean = clamp(lean + (r() - 0.5) * 0.09, -0.02, 0.24); c.add('discs', new THREE.BoxGeometry(1.42, 1.25, 0.104), { at: [x + (r() - 0.5) * 0.06, 0.84 + (r() < 0.12 ? 0.1 : 0), z], turn: [-lean, 0, 0], ink: inks[Math.floor(r() * inks.length)] }); }
  return c.done();
}

// ---------- plants ----------
// A leaf along x, `long` and `wide`, bent down by `droop`. `cuts` are the slits between its fingers.
function leaf({ long, wide, droop = 0.5, fold = 0.25, cuts = 0, rows, across = [0, 0.14, 0.4, 1], wave = 0, seed = 1, shape = (t) => sin(PI * t ** 0.62) ** 0.8 }) {
  const pos = [], mark = [], idx = [], n = rows.length - 1, most = across.length - 1, row = most * 2 + 1;
  for (let i = 0; i <= n; i++) {
    const t = rows[i], w = shape(t) * wide / 2;
    const slit = cuts && t > 0.16 && t < 0.9 ? clamp((cos((t - 0.16) / 0.74 * cuts * 2 * PI) - 0.55) * 4) : 0;
    const bend = droop * t * t, x = long * (t - 0.22 * bend * t), y = -long * bend * 0.62;
    for (let j = -most; j <= most; j++) {
      const u = Math.sign(j) * across[abs(j)], a = abs(u), reach = a * w * (1 - 0.62 * slit * clamp((a - 0.3) * 3)), ahead = a * wide * 0.16 * (1 - t);
      pos.push(x + ahead, y + fold * reach * (1 - 0.7 * a) + wave * wide * a * sin(t * 13 + seed + (u > 0 ? 1.5 : 0)), Math.sign(u) * reach);
      mark.push(0, clamp(exp(-a * 9) + 0.35 * clamp(1 - abs(sin((t + a * 0.12) * PI * (cuts || 7))) * 5) * (1 - a)));
    }
    if (i) for (let j = 0; j < row - 1; j++) { const a = (i - 1) * row + j, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const pot = (c, r, h, foot = 0.82) => { c.solid(r * 2, h, r * 2, [0, h / 2, 0], r * 0.7); c.add('body', lathe([[0, 0.02], [r * foot * 0.94, 0.02], [r * foot, 0.1], [r * (foot + 0.1), h * 0.4], [r * 0.985, h * 0.86], [r, h - 0.08], [r * 0.985, h], [r * 0.92, h], [r * 0.9, h - 0.1], [r * 0.88, h - 0.5]], 40)); c.add('soil', lathe([[r * 0.89, h - 0.42], [r * 0.6, h - 0.34], [0, h - 0.3]], 24)); };

// Where a leaf needs its corners: at the edges of each slit, and where it is roundest.
const SLIT = [0, 0.03, 0.08, 0.155, ...[0, 1, 2, 3, 4, 5].flatMap((k) => [-0.157, -0.102, 0.102, 0.157].map((d) => k + d)).filter((k) => k > 0 && k < 5).map((k) => 0.16 + 0.74 * k / 5), 0.905, 0.96, 1];
// Big, with holes in its leaves.
export function monstera() {
  const c = new Piece(), r = chance(4211); pot(c, 1.75, 3.0);
  c.solid(3.5, 3, 3.5, [0, 7, 0], 1.7);
  for (let i = 0; i < 17; i++) {
    const t = i / 16, a = i * 2.4 + 0.5 * (r() - 0.5), high = 4.0 + 7.4 * t ** 0.9 + r() * 0.5, out = (2.7 - 1.5 * t) * (0.8 + 0.4 * r()), size = (3.3 - 0.9 * t) * (0.85 + 0.3 * r());
    const from = V(cos(a) * 0.35, 2.7, sin(a) * 0.35), tip = V(cos(a) * out, high, sin(a) * out), mid = V(cos(a) * out * 0.35, 2.7 + (high - 2.7) * 0.66, sin(a) * out * 0.35);
    c.add('stem', cord([from, mid, tip], 0.062, 4, 7));
    c.add('leaf', leaf({ long: size, wide: size * 0.95, droop: 0.42 + 0.4 * r(), fold: 0.28, cuts: 5, rows: SLIT, across: i < 10 ? [0, 0.3, 1] : undefined, wave: 0.02, seed: i, shape: (s) => (s < 0.06 ? 0.55 + 6 * s : sin(PI * (0.30 + 0.70 * s)) ** 0.85) }), { at: [tip.x, tip.y, tip.z], turn: [0, -a + (r() - 0.5) * 0.5, 0.35 - 0.75 * (1 - t) * 0.4 - 0.25 * r()], mark: null });
  }
  return c.done();
}
// Small, upright blades.
export function snakeplant() {
  const c = new Piece(), r = chance(991); pot(c, 1.05, 1.7, 0.9); c.solid(1.2, 3, 1.2, [0, 3, 0], 0.6);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996, d = 0.12 + 0.5 * Math.sqrt(i / 13), h = (4.4 - 2.0 * (i / 13)) * (0.85 + 0.3 * r()), w = 0.62 + 0.14 * r(), lean = 0.10 + 0.24 * (i / 13) + 0.06 * r(), twist = (r() - 0.5) * 1.6, pos = [], mark = [], idx = [], n = 14;
    for (let k = 0; k <= n; k++) { const t = k / n, half = w / 2 * (0.62 + 0.55 * sin(PI * min(1, t * 1.02) ** 0.8)) * (t > 0.86 ? max(0.02, (1 - t) / 0.14) ** 0.6 : 1), b = a + PI / 2 + twist * t; for (let j = -2; j <= 2; j++) { const u = j / 2; pos.push(cos(a) * (d + lean * h * t * t) + cos(b) * u * half - cos(b + PI / 2) * 0.16 * (1 - u * u) * half * 2, 1.35 + h * t, sin(a) * (d + lean * h * t * t) + sin(b) * u * half - sin(b + PI / 2) * 0.16 * (1 - u * u) * half * 2); mark.push(0.2 + 0.7 * clamp(noise(t * 15 + i * 7, u * 1.4, i) * 1.6 + 0.3), abs(u) > 0.9 ? 1 : 0); } if (k) for (let j = 0; j < 4; j++) { const p = (k - 1) * 5 + j; idx.push(p, p + 5, p + 1, p + 1, p + 5, p + 6); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('blade', g);
  }
  return c.done();
}

// ---------- on the wall; they hang with their middle at nought and their back at z = 0 ----------
export const FRAME = 4.2, POSTER = [5.2, 7.2];
export function frame() {
  const c = new Piece({ ground: false }), w = FRAME, t = 0.26;
  for (const s of [-1, 1]) { c.add('wood', slab(w, t, 0.34, 0.03), { at: [0, s * (w - t) / 2, 0.19] }); c.add('wood', slab(t, w - 2 * t, 0.34, 0.03), { at: [s * (w - t) / 2, 0, 0.19], axis: 1 }); }
  c.solid(w, t, 0.3, [0, (w - t) / 2, 0.18]).solid(w, t, 0.3, [0, -(w - t) / 2, 0.18]).solid(t, w, 0.3, [(w - t) / 2, 0, 0.18]).solid(t, w, 0.3, [-(w - t) / 2, 0, 0.18]);
  const m = 0.62, o = w - 2 * t + 0.02, i = o - 2 * m, d = 0.1; // the card around the picture
  for (const s of [-1, 1]) { c.add('card', slab(o, m, 0.05, 0.004), { at: [0, s * (o - m) / 2, d] }); c.add('card', slab(m, i, 0.05, 0.004), { at: [s * (o - m) / 2, 0, d] }); }
  c.add('print', new THREE.PlaneGeometry(i + 0.02, i + 0.02, 1, 1), { at: [0, 0, d - 0.01], mark: () => [0, 0] });
  return c.done();
}
export const PRINTED = FRAME - 0.5 - 1.24;
export function poster() {
  const c = new Piece({ ground: false }), [w, h] = POSTER, g = new THREE.PlaneGeometry(w, h, 12, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h + 0.5; p.setZ(i, 0.10 + 0.10 * sin(y * PI) * (0.6 + 0.4 * cos(p.getX(i) * 1.1 + 0.4))); }
  g.computeVertexNormals(); c.add('print', g, { mark: () => [0, 0] });
  for (const s of [-1, 1]) { c.add('wood', slab(w + 0.35, 0.26, 0.2, 0.05), { at: [0, s * h / 2, 0.1] }); c.solid(w + 0.3, 0.26, 0.2, [0, s * h / 2, 0.1]); }
  c.add('dark', cord([[-w / 2 + 0.3, h / 2 + 0.12, 0.08], [0, h / 2 + 1.05, 0.05], [w / 2 - 0.3, h / 2 + 0.12, 0.08]], 0.022, 5, 2));
  return c.done();
}

// ---------- on the floor ----------
export const RUGS = { persian: [17, 11.4], stripes: [15.5, 10], round: [12, 12] };
function flat(kind, by = 1) {
  const c = new Piece(), [w, d] = larger(RUGS[kind], by), thick = kind === 'round' ? 0.42 : 0.15, o = kind === 'round' ? ellipse(w / 2, d / 2, twos(72 * sqrt(by))) : sparing(w, d, [0.12, 0.12, 0.12, 0.12], { c: 1, x: twos(26 * by), y: twos(18 * by) });
  const g = pad(o, thick, { r: thick * 0.7, rb: 0.02, crown: 0, back: 0, faces: 5, mids: 1, arc: 3, open: true, bend(p, k) { const e = k.s > 0.9 ? 1 : 0; p.z += (k.side >= 0 ? 0.03 * noise(p.x * 0.4, p.y * 0.4, 2) : 0); p.x += 0.05 * e * noise(p.y * 0.7, 3, 1); p.y += 0.05 * e * noise(p.x * 0.6, 7, 1); }, mark: () => [0, 0] });
  c.add('rug', g, { at: [0, thick / 2 + 0.01, 0], turn: [-PI / 2, 0, 0] });
  if (kind !== 'round') { const r = chance(5); for (const s of [-1, 1]) for (let z = -d / 2 + 0.12; z < d / 2 - 0.05; z += 0.17) { const x = s * w / 2, l = 0.62 + 0.14 * r(), a = (r() - 0.5) * 0.24; c.add('fringe', cord([[x - s * 0.05, 0.1, z], [x + s * l * 0.5, 0.07, z + a * 0.3], [x + s * l, 0.03, z + a]], 0.032, 4, 2)); } }
  return c.done();
}
export const persian = (by) => flat('persian', by), stripes = (by) => flat('stripes', by), round = (by) => flat('round', by);

// ---------- the sideboard, which carries the player ----------
// Round in front, and with a back nobody sees.
const slat = (w, h, d) => new THREE.CylinderGeometry(w / 2, w / 2, h, 6, 1, true, -PI / 2, PI).scale(1, 1, 0.1 / (w / 2)).translate(0, 0, d / 2 - 0.1);
export const BOARD = { w: 15.4, d: 4.7, top: 6.3 };
export function sideboard() {
  const c = new Piece(), { w, d, top } = BOARD, low = 1.75, h = top - low, t = 0.3;
  c.solid(w, h, d - 0.3, [0, low + h / 2, -0.1], 0.1);
  c.add('wood', slab(w, 0.36, d, 0.09), { at: [0, top - 0.18, 0], seed: 0.52 });
  c.add('wood', slab(w - 0.1, t, d - 0.25, 0.05), { at: [0, low + t / 2, -0.05] });
  for (const s of [-1, 1]) c.add('wood', slab(t, h - 0.4, d - 0.2, 0.06), { at: [s * (w / 2 - 0.2), low + h / 2 - 0.1, -0.05], axis: 1 });
  c.add('wood', slab(w - 0.5, h - 0.4, 0.1, 0.02), { at: [0, low + h / 2, -d / 2 + 0.2] });
  // two doors of thin slats that slide, and an open middle with a board in it
  const bay = 4.7, side = (w - 0.8 - bay) / 2, n = 21;
  for (const s of [-1, 1]) {
    c.add('wood', slab(0.22, h - 0.5, d - 0.5, 0.04), { at: [s * (bay / 2 + 0.11), low + h / 2 - 0.05, -0.12], axis: 1 });
    for (let i = 0; i < n; i++) { const x = s * (bay / 2 + 0.22 + (side - 0.12) * ((i + 0.5) / n)); c.add('wood', slat(side / n - 0.035, h - 0.72, 0.22), { at: [x, low + h / 2 - 0.05, d / 2 - 0.34], axis: 1, seed: 0.13 + i * 0.043 }); }
    c.add('dark', slab(side, h - 0.5, 0.06, 0.01), { at: [s * (bay / 2 + 0.2 + side / 2), low + h / 2 - 0.05, d / 2 - 0.47] });
    c.add('brass', lathe([[0, 0.1], [0.13, 0.1], [0.15, 0.07], [0.13, 0], [0.1, -0.05]].reverse(), 16), { at: [s * (bay / 2 + 0.62), low + h / 2, d / 2 - 0.2], turn: [PI / 2, 0, 0] });
  }
  c.add('wood', slab(bay, 0.2, d - 0.8, 0.04), { at: [0, low + h * 0.5, -0.2] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('wood', leg([x * (w / 2 - 1.5), low + 0.1, z * (d / 2 - 0.75)], [x * (w / 2 - 1.05), 0, z * (d / 2 - 0.5)], 0.27, 0.15, 14, 2), { axis: 1 });
  for (const z of [-1, 1]) c.add('wood', slab(w - 2.6, 0.22, 0.3, 0.05), { at: [0, low - 0.12, z * (d / 2 - 0.75)] });
  // a few books and a bowl, so that the open part isn't bare
  const r = chance(31), inks = ['#8c3b2a', '#26343d', '#c9b48f', '#e8e0cf', '#5e6b52', '#b98438', '#33262a'];
  let x = -bay / 2 + 0.25; for (let i = 0; i < 8; i++) { const b = 0.2 + r() * 0.28, tall = 1.25 + r() * 0.4; c.add('discs', slab(b, tall, 1.6 + r() * 0.5, 0.03), { at: [x + b / 2, low + t + tall / 2, 0.35], ink: inks[i % inks.length] }); x += b + 0.015; }
  c.add('discs', slab(1.9, 0.3, 1.5, 0.03), { at: [1.05, low + t + 0.15, 0.3], turn: [0, 0.12, 0], ink: '#d8cdb6' }).add('discs', slab(1.6, 0.24, 1.3, 0.03), { at: [1.1, low + t + 0.42, 0.3], turn: [0, -0.1, 0], ink: '#4a5a55' });
  c.add('clay', lathe([[0, 0], [0.42, 0], [0.5, 0.05], [0.86, 0.42], [0.98, 0.72], [0.93, 0.74], [0.78, 0.46], [0.3, 0.12], [0, 0.1]], 28), { at: [-0.9, low + h * 0.5 + 0.1, 0.4] });
  return c.done();
}
