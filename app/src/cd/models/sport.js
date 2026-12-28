// For the beach: a coloured shell in thick rubber that comes up at the corners, a latch over the edge of the lid, and a round window that is screwed on.
import * as THREE from 'three';
import { round } from './kit.js';
import { circleLike, slab, squircle } from '../geo.js';
import { block, curve, ease, many, skin } from './skin.js';

const LOW = 0.03, TOP = 0.365, base = (few) => slab(0.84, 0.84, 0.27, 2.5, few ? 8 : 24, few ? 6 : 18);
// how far out its side, its front and its back are, from the floor up
const wall = curve([[LOW, 0.9, 0.89, 0.92], [0.06, 0.965, 0.932, 0.955], [0.12, 0.995, 0.952, 0.97], [0.18, 1, 0.944, 0.97], [0.26, 0.985, 0.914, 0.955], [0.322, 0.95, 0.882, 0.93], [0.35, 0.915, 0.862, 0.9], [TOP, 0.87, 0.838, 0.86]]);
const on = ([x, z], y, out = 0) => { const l = Math.hypot(x, z), w = 1 + out / l; return [x * wall(y, 1) * w, y, z * wall(y, z > 0 ? 2 : 3) * w]; };
const LEAN = Math.atan2(0.84 * (wall(0.12, 2) - wall(0.28, 2)), 0.16), OUT = [0, Math.sin(LEAN), Math.cos(LEAN)];
const front = (x, y, off = 0) => [x, y + OUT[1] * off, 0.84 * wall(y, 2) + OUT[2] * off];

export default function sport(k) {
  const grip = k.keep(new THREE.MeshPhysicalMaterial({ color: 0x24262a, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 0x5a5f68 }));
  k.dress = ({ finish }) => grip.color.set(finish === 'black' || finish === 'piano' ? 0x3f4248 : 0x24262a); // dark keys want something lighter around them
  Object.assign(k, { outline: (few) => base(few).map(([x, z]) => [x * 0.95, z * 0.93]), low: LOW, top: TOP, hole: 0.645, sill: 0.012 }); k.outline.round = 0.2;
  // the shell, and the rubber around it: low at the sides, and over the edge at the corners
  const heights = (few) => (few ? [0.03, 0.08, 0.2, 0.29, 0.34, TOP] : [0.03, 0.06, 0.1, 0.15, 0.2, 0.25, 0.29, 0.32, 0.338, 0.351, 0.36, TOP]);
  const shell = (few) => { const o = base(few), hole = (r, y) => circleLike(o, r).map(([x, z]) => [x, y, z]); return skin([...heights(few).map((y) => o.map((p) => on(p, y))), hole(0.7, TOP + 0.002), hole(0.655, TOP), hole(0.645, TOP - 0.01), hole(0.645, TOP - 0.02)]); };
  k.player.body = k.add(shell, 'body', { shadow: true, mirrored: true });
  const corner = ([x, z]) => ease(0.3, 0.98, Math.abs(Math.sin(2 * Math.atan2(z, x)))), rise = (p) => { const c = corner(p), front = p[1] > 0 ? ease(0.35, 0.62, p[1]) : 0; return 0.115 + (0.34 - 0.115) * (1 - (1 - c) * (1 - 0.78 * front)); }, fat = ([x, z]) => 0.016 + 0.024 * ease(0.69, 0.77, Math.min(Math.abs(x), Math.abs(z)));
  k.add((few) => { const o = base(few), n = few ? 5 : 14; return skin([o.map((p) => on(p, LOW, -0.1)), ...Array.from({ length: n + 1 }, (_, i) => o.map((p) => on(p, LOW + (rise(p) - LOW) * i / n, fat(p)))), ...(few ? [] : [[0.003, 0.8], [0.004, 0.4]]).map(([up, much]) => o.map((p) => on(p, rise(p) + up, fat(p) * much))), o.map((p) => on(p, rise(p) + 0.002, -0.01))]); }, grip, { shadow: true, mirrored: true });
  // ribs to hold it by
  const o = base(true), at = (a, y, out) => { const c = Math.cos(a), s = Math.sin(a), n = o.length, i = o.findIndex((p, i) => { const q = o[(i + 1) % n]; return p[0] * s - p[1] * c >= 0 && q[0] * s - q[1] * c < 0 && p[0] * c + p[1] * s > 0; }), [p, q] = [o[i], o[(i + 1) % n]], u = p[0] * s - p[1] * c, w = q[0] * s - q[1] * c, t = u / (u - w), r = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return on(r, y, fat(r) + out); };
  k.add((few) => many([45, 135, 225, 315].flatMap((mid) => Array.from({ length: few ? 3 : 5 }, (_, i) => {
    const a = (mid + (i - (few ? 1 : 2)) * (few ? 6 : 3.1)) * Math.PI / 180, path = new THREE.CatmullRomCurve3([0.07, 0.12, 0.17, 0.21, 0.25, 0.28].map((y) => new THREE.Vector3(...at(a, y, y > 0.27 || y < 0.08 ? -0.012 : -0.001)))); path.arcLengthDivisions = 12;
    return [new THREE.TubeGeometry(path, few ? 4 : 9, 0.014, few ? 4 : 7), [0, 0, 0]];
  }))), grip, { shadow: true });
  k.well(); k.hub();

  // the lid: a coloured plate, wider at its corners, with a window in rubber on it. It waits for the latch, and starts gently
  const back = 0.69, latch = new THREE.Group(), by = -1.66;
  k.hinge({ at: [0, TOP + 0.004, -back], open: (much) => { const t = Math.max(0, (much - 0.03) / 0.97); k.lid.rotation.x = by * 1.2 * t * t / (t + 0.2); latch.rotation.x = 1.15 * ease(0, 0.12, much); } });
  const plate = (few) => { const o = squircle(0.69, 0.69, 2.75, few ? 9 : 10, few ? 8 : 26), at = (d, y) => o.map(([x, z]) => { const l = Math.hypot(x, z), m = (l - d) / l; return [x * m, y, z * m]; }), hole = (r, y) => circleLike(o, r).map(([x, z]) => [x, y, z]); return skin([hole(0.57, 0), at(0.03, 0), at(0.006, 0.001), at(0, 0.006), at(0, 0.016), at(0.004, 0.027), at(0.013, 0.036), at(0.026, 0.041), hole(0.64, 0.046), hole(0.57, 0.047), hole(0.565, 0.044), hole(0.565, 0)]); };
  k.add(plate, 'body', { on: k.lid, at: [0, 0, back], shadow: true });
  k.turned([[0.618, 0.04], [0.618, 0.052], [0.612, 0.059], [0.6, 0.063], [0.568, 0.063], [0.557, 0.059], [0.552, 0.052], [0.55, 0.002]], grip, { on: k.lid, at: [0, 0, back], shadow: true });
  k.turned([[0.65, 0.002], [0.65, -0.006], [0.64, -0.009], [0.6, -0.009], [0.59, -0.006], [0.59, 0.002]].reverse(), grip, { on: k.lid, at: [0, 0, back] });
  k.pane(round(0.556), { at: [0, 0.04, back], low: -0.008, high: 0.006, rim: false });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((p) => p.map((v) => v * 0.482))) {
    k.turned([[0.03, 0], [0.03, 0.006], [0.026, 0.01], [0, 0.011]], 'chrome', { on: k.lid, at: [x, 0.045, back + z], round: 32 });
    k.add(new THREE.BoxGeometry(0.036, 0.003, 0.007), 'black', { on: k.lid, at: [x, 0.0555, back + z], turn: [0, 0.6 + x * 2, 0], smooth: true, fine: true });
  }

  // the latch turns down around its foot, and lets go of the lid: a strap that is bent over the edge, with ribs for a thumb
  const foot = front(0, 0.08, 0.034), strap = [[0.004, -0.022], [0.012, 0], [front(0, 0.31, 0.046)[2] - foot[2], 0.31 - foot[1]], [front(0, 0.35, 0.05)[2] - foot[2], 0.38 - foot[1]], [0.705 - foot[2], 0.426 - foot[1]], [0.65 - foot[2], 0.43 - foot[1]]];
  const line = new THREE.CatmullRomCurve3(strap.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal'), along = (t) => { const p = line.getPoint(t), d = line.getTangent(t); return [p, new THREE.Vector3(0, -d.z, d.y)]; };
  latch.position.set(...foot); k.group.add(latch); k.parts.push(latch); k.moving.add(latch);
  k.add((few) => {
    const n = few ? 6 : 40, side = (off) => Array.from({ length: n + 1 }, (_, i) => { const [p, out] = along(i / n); p.addScaledVector(out, off); return new THREE.Vector2(p.z, p.y); });
    return new THREE.ExtrudeGeometry(new THREE.Shape([...side(0.004), ...side(-0.014).reverse()]), { depth: 0.18, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: few ? 1 : 3, curveSegments: 1 }).translate(0, 0, -0.09).rotateY(-Math.PI / 2);
  }, 'keys', { on: latch, shadow: true });
  k.add((few) => many([0.5, 0.56, 0.62, 0.68].map((t) => { const [p, out] = along(t); return [new THREE.CapsuleGeometry(0.0075, 0.105, few ? 1 : 4, few ? 4 : 10).rotateZ(Math.PI / 2), p.addScaledVector(out, 0.0105).toArray()]; })), grip, { on: latch, shadow: true });
  for (const s of [-1, 1]) k.add(block(0.034, 0.08, 0.017, { high: 0.04, edge: 0.012 }), grip, { at: front(s * 0.118, 0.085, 0.012), out: OUT, shadow: true });

  // the display, in a frame like a pair of goggles
  const X = -0.415, Y = 0.19;
  k.display({ at: front(X, Y, 0.0265), out: OUT, width: 0.45, glass: true });
  k.add(block(0.535, 0.15, 0.05, { high: 0.036, edge: 0.01, frame: 0.032 }), 'keys', { at: front(X, Y), out: OUT, shadow: true });
  k.add(block(0.5, 0.11, 0.03, { high: 0.025 }), 'black', { at: front(X, Y), out: OUT });
  [['prev', 0], ['play', 1], ['next', 2], ['eject', 0, 1], ['shuffle', 1, 1], ['repeat', 2, 1]].forEach(([n, i, low = 0]) => k.key(n, { at: front(0.26 + i * 0.145, 0.236 - low * 0.095, 0.014), out: OUT, shape: 'block', w: 0.125, h: 0.07, corner: 0.035, high: 0.022, sign: { size: 1.1 }, over: 'dark' }));
}
