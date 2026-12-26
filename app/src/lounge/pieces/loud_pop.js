// Pop: few forms, all of them round, in colours that don't ask first.
import * as THREE from 'three';
import { Piece, V, box, cord, ellipse, lathe, noise, pad, piping, rounded } from '../shape.js';
import { FLAT, bump, chance, clamp, drawn, facing, full, limb, mat, melted, pot, shaded, skin, spread, tipped, toCapsule, toEgg } from './loud_kit.js';
const { PI, sin, cos, abs, max, min, exp, hypot, atan2 } = Math;

// All of one piece, as if it had been poured: a wall that goes round the back and comes down to be the arms, a seat, four feet.
export function blobchair() {
  const c = new Piece(), R = 3.25, end = 2.02;
  const far = (x, y, z) => {
    const Z = z + 0.1, a = max(-end, min(end, atan2(x, -Z))), t = abs(a) / end, back = 1 - t * t * (3 - 2 * t), top = 3.75 + 2.45 * back, r = 1.12 + 0.12 * back, lean = 0.10 * clamp((y - 2) / 4) * back;
    const X = x - (R + lean * 4) * sin(a), W = Z + (R + lean * 5) * cos(a), Y = y - max(2.0, min(top, y));
    let d = hypot(X, Y, W) - r;
    d = melted(d, toEgg(x, y, z, [0, 2.35, 0.55], [3.8, 1.55, 3.85]), 0.55);
    const u = abs(x), foot = toCapsule(u, y, z, [2.45, 1.4, 2.0], [2.5, 0.5, 2.1], 1.05), heel = toCapsule(u, y, z, [2.3, 1.4, -2.2], [2.35, 0.5, -2.3], 1.05);
    return -melted(-melted(d, min(foot, heel), 0.7), y - 0.02, 0.35);
  };
  const g = skin(far, [-4.9, -0.1, -5.1], [4.9, 8.1, 4.8], 0.28);
  c.add('cloth', g, { mark: () => [0, 0] });
  // where the two halves of the cover are sewn together: over the wall, all the way round, and down in front of the arms
  const seam = [], find = (x, y, z, dx, dy, dz) => { for (let k = 0; k < 16; k++) { const d = far(x, y, z) * 0.9; x += dx * d; y += dy * d; z += dz * d; } return [x - dx * 0.005, y - dy * 0.005, z - dz * 0.005]; };
  const front = (s) => [0.35, 0.8, 1.2, 1.45].map((a) => find(s * R * sin(end) + 3 * sin(a) * s * cos(end), 3.75 + 3 * cos(a), -0.1 - R * cos(end) + 3 * sin(a) * sin(end), -s * sin(a) * cos(end), -cos(a), -sin(a) * sin(end)));
  for (let i = 0; i <= 30; i++) { const a = -end + (i / 30) * 2 * end, t = abs(a) / end, back = 1 - t * t * (3 - 2 * t); seam.push(find((R + 0.4 * back) * sin(a), 8, -0.1 - (R + 0.5 * back) * cos(a), 0, -1, 0)); }
  c.add('cord', cord([...front(-1).reverse(), ...seam, ...front(1)], 0.05, 5, 90));
  const out = c.done(); shaded(out.cloth, far); for (const g of Object.values(out)) { g.translate(0, 0, 0.35); g.computeBoundingBox(); } return out;
}

// A tube of lacquer that couldn't keep straight, around a mirror.
export function wavymirror() {
  const c = new Piece({ ground: false }), base = rounded(4.5, 7.3, [2.0, 2.0, 2.0, 2.0], 450), N = base.length, waves = 15, loop = base.map(([x, y], i) => {
    const a = base[(i + N - 1) % N], b = base[(i + 1) % N], l = hypot(b[0] - a[0], b[1] - a[1]), d = 0.30 * sin((i / N) * waves * 2 * PI); return [x + ((b[1] - a[1]) / l) * d, y - ((b[0] - a[0]) / l) * d, 0];
  });
  const every = loop.filter((_, i) => i % 2 === 0), g = limb(every, () => 0.43, { n: 225, m: 10, closed: true });
  c.solid(5, 0.9, 0.7, [0, 3.7, 0.3], 0.4).solid(5, 0.9, 0.7, [0, -3.7, 0.3], 0.4).solid(0.9, 7, 0.7, [2.3, 0, 0.3], 0.4).solid(0.9, 7, 0.7, [-2.3, 0, 0.3], 0.4);
  c.add('frame', g, { at: [0, 0, 0.34], scale: [1, 1, 0.8] });
  const s = new THREE.Shape(loop.filter((_, i) => i % 3 === 0).map(([x, y]) => new THREE.Vector2(x, y))); c.add('mirror', new THREE.ShapeGeometry(s), { at: [0, 0, 0.24], mark: () => [0, 0] });
  const out = c.done(); spread(out.mirror, 5.2, 8.0); return out;
}

// Three shells for the back, one long seat, and two rolls for arms. Each part has a colour of its own.
export function popsofa() {
  const c = new Piece(), W = 10.1;
  c.solid(W, 1.4, 7, [0, 1.1, 0], 0.3).solid(W, 1.9, 6.6, [0, 2.75, 0.7], 0.7).solid(W, 5, 1.7, [0, 4.4, -2.7], 0.8, [-0.16, 0, 0]);
  for (const s of [-1, 1]) c.solid(3.4, 3.4, 7.8, [s * 5.75, 3.05, 0.1], 1.6);
  c.add('three', pad(rounded(W, 6.6, [0.5, 0.5, 0.5, 0.5], 56), 1.35, { open: true, r: 0.25, faces: 2, mids: 1, arc: 3, mark: () => [0, 0] }), { at: [0, 0.98, -0.05], turn: FLAT });
  // the seat
  { const g = pad(rounded(W - 0.35, 7.0, [0.9, 0.9, 0.9, 0.9], 108, 2.6), 2.1, { r: 0.85, rb: 0.5, crown: 0.26, back: 0, open: true, faces: 12, mids: 1, arc: 4, belly: 0.06, bend(p, k) {
    const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s); for (const x of [-1.62, 1.62]) p.z -= clamp(f + (k.s > 1 ? 0.7 : 0)) * 0.13 * bump(p.x - x, 0.16); p.z += f * (0.07 * noise(p.x * 0.5, p.y * 0.5, 2) * min(1, e * 4) - 0.14 * bump(p.y - 0.2, 1.7) * (bump(p.x + 3.1, 1.4) + 0.6 * bump(p.x - 0.3, 1.3))) + f * drawn(k, 40, 0.045, 4);
  }, mark: (p, k) => [clamp(0.06 + 0.5 * exp(-(1 - min(1, k.s)) * 6)), 0] });
    const put = { at: [0, 2.72, 0.55], turn: FLAT }; c.add('one', g, put); }
  // the shells: round at the top, full, drawn in at their foot
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 3.32, g = pad(rounded(3.42, 5.7, [0.7, 0.7, 1.69, 1.69], 68, 2.05), 1.75, { r: 0.8, rb: 0.6, crown: 0, back: 0.12, faces: 7, mids: 1, arc: 3, middle: [0, 0.3], bend(p, k) { const f = k.side > 0 ? 1 : 0; p.z += full(k, 0.5) + f * drawn(k, 26, 0.05, i * 3 + 2) + f * 0.05 * noise(p.x * 0.8 + i * 5, p.y * 0.7, 3); }, mark: (p, k) => [clamp(0.04 + 0.6 * exp(-(1 - min(1, k.s)) * 6)), 0] });
    const put = { at: [x, 4.75, -2.55], turn: [-0.17, 0, 0] };
    c.add(i % 2 ? 'one' : 'two', g, put);
  }
  // the arms
  for (const s of [-1, 1]) {
    const g = pad(ellipse(1.74, 1.74, 42), 7.9, { r: 0.42, crown: 0.16, back: 0.16, faces: 4, mids: 4, arc: 3, belly: 0.05, bend(p, k) { if (k.side > 0) p.z += drawn(k, 22, 0.03, s); p.y -= 0.10 * bump(p.z - 0.6, 2) * clamp(p.y); }, mark: (p, k) => [clamp(0.04 + 0.5 * exp(-abs(1 - min(1, k.s)) * 6)), 0] }), put = { at: [s * 5.75, 3.0, 0.15] }, seam = g.userData.seam;
    c.add('two', g, put).add('cord', piping(seam.front, 0.055, { out: 0.45, sides: 4 }), put);
    c.add('cord', lathe([[0, 0.14], [0.2, 0.12], [0.3, 0.03], [0.3, -0.06]].reverse(), 18), { at: [s * 5.75, 3.0, 4.24], turn: [PI / 2, 0, 0] });
    for (const z of [-1, 1]) c.add('three', lathe([[0, 0], [0.62, 0], [0.7, 0.08], [0.7, 0.3], [0.5, 1.5]].slice(1), 16), { at: [s * 5.75, 0, z * 2.5] });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('three', lathe([[0, 0], [0.5, 0], [0.58, 0.08], [0.58, 0.5]].slice(1), 12), { at: [x * 3.4, 0, z * 2.5] });
  return c.done();
}

export const CHECKS = [16, 11];
export function checkrug() {
  const c = new Piece(); c.add('rug', mat(rounded(CHECKS[0], CHECKS[1], [0.9, 0.9, 0.9, 0.9], 160), 0.4), { at: [0, 0.21, 0], turn: FLAT }); return c.done();
}

// A cone, a ball, a cube, and a plate on top.
export function stacktable() {
  const c = new Piece();
  c.solid(2.6, 1.5, 2.6, [0, 0.7, 0], 0.7).solid(1.9, 1.9, 1.9, [0, 2.25, 0], 0.94).solid(1.5, 1.4, 1.5, [0, 3.7, 0], 0.1, [0, 0.35, 0]).solid(4.3, 0.4, 4.3, [0, 4.55, 0], 0.18);
  const dome = []; for (let i = 0; i <= 5; i++) { const a = (i / 5) * PI / 2; dome.push([0.42 + 0.2 * cos(a) - 0.05, 1.42 + 0.2 * sin(a)]); }
  c.add('one', lathe([[0, 0], [1.72, 0], [1.84, 0.04], [1.9, 0.14], [1.88, 0.26], ...dome, [0, 1.62]], 56));
  c.add('two', new THREE.SphereGeometry(0.92, 40, 24), { at: [0, 2.28, 0] });
  c.add('three', box(1.46, 1.46, 1.46, 0.13, 3), { at: [0, 3.68, 0], turn: [0, 0.42, 0] });
  c.add('four', lathe([[0, 4.36], [1.95, 4.36], [2.1, 4.4], [2.2, 4.5], [2.2, 4.62], [2.1, 4.7], [1.95, 4.73], [0, 4.73]], 72));
  return c.done();
}

// A toadstool as high as a child, with the light under its hat.
export function mushroomlamp() {
  const c = new Piece(), y = 5.5; c.solid(1.3, 5.4, 1.3, [0, 2.7, 0], 0.6).solid(5, 1.8, 5, [0, y + 1.2, 0], 0.9);
  c.add('stem', lathe(new THREE.SplineCurve([[1.36, 0.06], [1.52, 0.5], [1.46, 1.1], [1.02, 2.3], [0.76, 3.6], [0.74, 4.8], [0.95, 5.7], [0.9, 6.3]].map((p) => new THREE.Vector2(...p))).getPoints(16).reduce((a, p) => [...a, [p.x, p.y]], [[0, 0], [1.24, 0]]), 36));
  const cap = [], R = 3.3; // out and over the top, and back in below, where it is hollow
  for (let i = 0; i <= 7; i++) { const t = i / 7; cap.push([0.85 + (R - 1.05) * t, y + 0.85 - 0.95 * t ** 1.7]); }
  for (let i = 1; i <= 5; i++) { const a = -PI / 2 + (i / 5) * PI / 2; cap.push([R - 0.2 + 0.2 * cos(a), y + 0.1 + 0.2 * sin(a)]); }
  for (let i = 1; i <= 16; i++) { const a = (i / 16) * PI / 2; cap.push([R * cos(a) ** 0.86, y + 0.1 + 2.65 * sin(a) ** 0.94]); }
  const g = lathe(cap, 50), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = hypot(x, z) / R, a = atan2(z, x); p.setY(i, p.getY(i) + 0.13 * r * r * sin(a * 2 + 0.7) + 0.07 * r * noise(x * 0.5, z * 0.5, 3)); } g.computeVertexNormals();
  c.add('shade', g);
  // the spots, each lying on the hat like a drop
  const r = chance(12); for (const [a, up, size] of [[0.3, 1.22, 0.62], [1.35, 0.78, 0.7], [2.2, 0.42, 0.46], [2.75, 0.98, 0.5], [3.7, 0.62, 0.74], [4.5, 1.1, 0.44], [4.95, 0.45, 0.6], [5.75, 0.7, 0.52], [0.55, 0.38, 0.5], [1.7, 0.2, 0.34], [3.05, 0.25, 0.42], [4.3, 0.18, 0.36], [6.05, 0.2, 0.4]]) {
    const at = (u) => [R * cos(u) ** 0.86, y + 0.1 + 2.65 * sin(u) ** 0.94], [q, h] = at(up), [q1, h1] = at(up + 0.02), slope = atan2(h1 - h, q - q1);
    c.add('spots', lathe([[1, -0.12], [0.98, 0.0], [0.85, 0.09], [0.5, 0.15], [0, 0.17]].map(([x, z]) => [x * size, z]), 13), { at: [q * cos(a), h + 0.13 * (q / R) ** 2 * sin(a * 2 + 0.7), q * sin(a)], turn: facing(V(sin(slope) * cos(a), cos(slope), sin(slope) * sin(a))) });
  }
  c.add('bulb', new THREE.SphereGeometry(0.4, 14, 10), { at: [0, y + 1.2, 0] });
  return c.done();
}

// It is glad that you're here.
export function smile() {
  const c = new Piece({ ground: false }), R = 3.5, top = (x, y) => 1.0 + 0.66 * (max(0, 1 - (x / R) ** 2) * max(0, 1 - (y / R) ** 2)) ** 0.62;
  c.add('one', pad(ellipse(R, R, 76), 1.0, { open: true, r: 0.46, rb: 0.2, crown: 0.7, back: 0, faces: 14, mids: 1, arc: 4, bend(p, k) { if (k.side > 0) { const m = hypot(p.x, p.y + 0.1), a = atan2(-(p.y + 0.1), p.x); if (a > 0.3 && a < PI - 0.3) p.z -= 0.16 * bump(m - 2.05, 0.4); p.z += drawn(k, 44, 0.02, 6); } }, mark: (p, k) => [clamp(0.04 + 0.6 * exp(-abs(1 - min(1, k.s)) * 8)), 0] }), { at: [0, 0, 0.5] });
  const arc = []; for (let i = 0; i <= 12; i++) { const a = PI + 0.32 + (i / 12) * (PI - 0.64), x = 2.05 * cos(a), y = 2.05 * sin(a) - 0.1; arc.push([x, y, top(x, y) + 0.02]); }
  c.add('two', limb(arc, (t) => 0.235 * tipped(t, 0.05), { n: 28, m: 9 }));
  for (const s of [-1, 1]) { c.add('two', new THREE.SphereGeometry(1, 16, 10), { at: [s * 1.12, 1.05, top(1.12, 1.05) - 0.02], scale: [0.34, 0.62, 0.22], turn: [-0.12, s * 0.14, 0] }); const e = 0.32, x = s * 2.05 * cos(e), y = -2.05 * sin(e) - 0.1; c.add('two', limb([-0.42, -0.14, 0.14, 0.42].map((d) => { const X = x + s * d * cos(e), Y = y - d * sin(e) + 0.5 * d * d; return [X, Y, top(X, Y) + 0.03]; }), (t) => 0.15 * tipped(t, 0.25), { n: 10, m: 8 })); }
  c.solid(R * 1.9, R * 1.9, 1.0, [0, 0, 0.45], 0.5);
  return c.done();
}

// Taller than whoever owns it, stuffed, and with stitches for thorns.
export function cactus() {
  const c = new Piece(), r = chance(91), ribs = 9;
  pot(c, [[1.35, 0], [1.62, 0.5], [1.86, 1.5], [1.95, 2.4], [1.95, 2.7]], { soil: 0.35 });
  c.solid(1.9, 10.5, 1.9, [0, 7.4, 0], 0.95).solid(1.1, 4.4, 1.1, [2.6, 8.4, 0], 0.55).solid(1.0, 3.4, 1.0, [-2.35, 9.7, 0.2], 0.5);
  const arm = (pts, R, n, first = 0, round = 0.14) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), rib = (a) => 0.88 + 0.17 * abs(cos(a * ribs / 2)) ** 0.75, thick = (t) => R * (t > 1 - round ? Math.sqrt(clamp(1 - ((t - 1 + round) / round) ** 2)) : 1) * (0.94 + 0.10 * sin(t * PI));
    c.add('body2', limb(pts, (t, a) => thick(t) * rib(a), { n, m: ribs * 4 }), { mark: () => [0, 0] });
    const f = curve.computeFrenetFrames(n), len = curve.getLength(), p = new THREE.Vector3();
    for (let i = 0; i < ribs; i++) { const a = (i / ribs) * 2 * PI; for (let s = first + 0.5 + 0.35 * (i % 2); s < len - 0.25; s += 0.95) { const t = s / len, k = min(n - 1, Math.floor(t * n)), u = t * n - k; curve.getPointAt(t, p); const N = f.normals[k].clone().lerp(f.normals[k + 1], u), B = f.binormals[k].clone().lerp(f.binormals[k + 1], u), o = N.multiplyScalar(cos(a)).addScaledVector(B, sin(a)).normalize(), T = f.tangents[k], S = new THREE.Vector3().crossVectors(T, o), at = p.clone().addScaledVector(o, thick(t) * 1.04);
      for (const q of [-1, 1]) c.add('cord', new THREE.ConeGeometry(0.032, 0.3, 3, 1, true), { at: at.clone().addScaledVector(S, q * 0.07).addScaledVector(o, 0.06).toArray(), turn: facing(o.clone().addScaledVector(S, q * 0.9).addScaledVector(T, 0.3)) }); } }
    return curve.getPointAt(1);
  };
  const top = arm([[0, 2.0, 0], [0.05, 6, 0.03], [-0.05, 10, 0], [0, 13.2, 0]], 1.22, 20, 0.6, 0.11);
  arm([[0.3, 6.08, 0], [2.0, 6.25, 0.05], [2.66, 7.1, 0.05], [2.7, 8.8, 0.02], [2.66, 10.7, 0]], 0.74, 16, 1.0);
  arm([[-0.3, 7.78, 0.08], [-1.75, 7.95, 0.2], [-2.35, 8.7, 0.2], [-2.38, 10.0, 0.2], [-2.34, 11.5, 0.2]], 0.66, 15, 0.9);
  // the flowers
  for (const [p, size] of [[top, 1], [new THREE.Vector3(2.66, 10.68, 0), 0.62]]) for (const [n, out, tilt] of [[9, 0.95, 0.35], [7, 0.62, 0.95]]) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI + tilt + r() * 0.1; c.add('flower', new THREE.SphereGeometry(1, 7, 4), { at: [p.x + cos(a) * out * 0.52 * size, p.y + (0.02 + 0.35 * tilt) * size, p.z + sin(a) * out * 0.52 * size], scale: [out * 0.62 * size, 0.07 * size, 0.25 * size], turn: [0, -a, tilt * 0.8] }); }
  return c.done();
}
