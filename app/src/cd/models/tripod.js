// A machine milled from one block, on three points: a hollow-sided triangle on three spikes, with the disc lying open over it.
// Instead of a lid an arm comes down from the corner at the back and holds the disc with a ring.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inset, loft, simply } from '../geo.js';
import { oblong } from './kit.js';

// A triangle, or whatever else has these corners: each as round as `r`, and its sides curved inwards, so far from the straight line.
const hollowed = (corners, r, dents) => Object.assign((few) => {
  const n = corners.length, mids = corners.map(([x, z], i) => {
    const [u, w] = corners[(i + 1) % n], half = Math.hypot(u - x, w - z) / 2, a = [(w - z) / half / 2, (x - u) / half / 2], R = (half * half + dents[i] ** 2) / 2 / dents[i] - r; // it touches both corners from outside
    const far = Math.sqrt((R + r) ** 2 - half * half); return [(x + u) / 2 + a[0] * far, (z + w) / 2 + a[1] * far, R];
  });
  return corners.flatMap(([x, z], i) => {
    const [ax, az] = mids[(i + n - 1) % n], [bx, bz, R] = mids[i], [u, w] = corners[(i + 1) % n], many = few ? 5 : 20, out = [];
    let from = Math.atan2(az - z, ax - x), to = Math.atan2(bz - z, bx - x); if (to < from) to += Math.PI * 2;
    for (let k = 0; k <= many; k++) { const t = from + (to - from) * k / many; out.push([x + r * Math.cos(t), z + r * Math.sin(t)]); }
    from = Math.atan2(z - bz, x - bx); to = Math.atan2(w - bz, u - bx); if (to > from + Math.PI) to -= Math.PI * 2; if (to < from - Math.PI) to += Math.PI * 2;
    for (let k = 1; k < many; k++) { const t = from + (to - from) * k / many; out.push([bx + R * Math.cos(t), bz + R * Math.sin(t)]); }
    return out;
  });
}, { round: 0.6, fills: 0.7 }); // for its shadow and its light on the floor, which are soft: rather a circle than a square
// Flat faces with crisp edges between them, from [how far in, how high] to the next.
const milled = (shape, profile) => (few) => {
  const own = shape(few), near = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * 0.0015 / l, p[1] + (q[1] - p[1]) * 0.0015 / l]; };
  return loft(profile.flatMap((p, i) => (i && i < profile.length - 1 ? [near(p, profile[i - 1]), near(p, profile[i + 1])] : [p])).map(([d, y]) => ({ pts: inset(own, d), y })), { capStart: true, capEnd: true, off: true });
};

export default function tripod(k) {
  const low = 0.17, top = 0.29, r = 0.15, corners = [[0.71, 0.62], [-0.71, 0.62], [0, -0.69]], [, , [, back]] = corners, shape = hollowed(corners, r, [0.07, 0.09, 0.09]);
  const body = k.body(shape, { low, top, well: 0, made: 'body' }), whole = milled(shape, [[0.05, low], [0.016, low], [0, low + 0.016], [0, top - 0.03], [0.03, top], [0.06, top]]);
  body.geometry.dispose(); body.geometry = whole(); simply(body, () => whole(true)); // the kit's are soft at the edges
  k.disc = 0.35; k.hole = 0.645; k.hub({ r: 0.2, deep: 0.05 });
  k.sheet({ at: [0, top + 0.001, 0.385], out: [0, 1, 0], w: 0.085, h: 0.3, corner: 0.0425, made: 'rubber' });
  k.add(new THREE.SphereGeometry(0.026, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), k.paint(0x24104a, 'gloss'), { at: [0, top + 0.0015, 0.38], scale: [1, 0.4, 1], fine: true });
  const lathe = (pts) => (few) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), few ? 20 : 72), three = (one) => (few) => { const g = one(few); return mergeGeometries(corners.map(([x, z]) => g.clone().translate(x, 0, z))); }, of = { shadow: true, mirrored: true };
  // each foot: a spike on a small plate, a collar, a ring to turn it higher with, and a cap where its thread comes out on top
  k.add(three(lathe([[0, 0], [0.07, 0], [0.07, 0.007], [0.064, 0.01], [0.012, 0.01], [0.07, 0.085], [0.07, 0.1]])), k.paint(0x7d7e83, 'metal'), of);
  k.add(three((few) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 96 }, (_, i) => { const t = i / 96 * Math.PI * 2, R = i % 4 < 2 ? 0.108 : 0.102; return new THREE.Vector2(R * Math.cos(t), R * Math.sin(t)); })), { depth: 0.028, bevelEnabled: !few, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }); return g.rotateX(-Math.PI / 2).translate(0, 0.1, 0); }), 'dark', of);
  k.add(three(lathe([[0.085, 0.12], [0.085, low + 0.002]])), 'chrome', of);
  k.add((few) => mergeGeometries(corners.slice(0, 2).map(([x, z]) => lathe([[0.088, top - 0.002], [0.088, top + 0.014], [0.082, top + 0.02], [0.03, top + 0.02], [0.022, top + 0.012], [0, top + 0.012]])(few).translate(x, 0, z))), 'chrome', of);
  // the box with the display hangs under the front, and looks up a little
  const lean = 0.2, c = [0, 0.135, 0.755], at = (x, v, d) => [c[0] + x, c[1] + v * Math.cos(lean) + d * Math.sin(lean), c[2] - v * Math.sin(lean) + d * Math.cos(lean)], out = [0, Math.sin(lean), Math.cos(lean)];
  k.add(milled(oblong(0.36, 0.1, 0.03), [[0.02, -0.04], [0, -0.04], [0, 0.038], [0.008, 0.046], [0.02, 0.046]]), 'body', { ...of, at: at(0, 0, 0), turn: [Math.PI / 2 - lean, 0, 0] });
  k.sheet({ at: at(0, 0, 0.0475), out, w: 0.69, h: 0.17, corner: 0.022, made: 'black' });
  k.display({ at: at(0, 0.034, 0.049), out, width: 0.56, glass: true });
  [['prev', -0.2425], ['play', -0.13, 0.112], ['next', -0.0175], ['eject', 0.075], ['shuffle', 0.1675], ['repeat', 0.26]].forEach(([n, x, w = 0.074]) => k.key(n, { at: at(x - 0.009, -0.045, 0.0475), out, shape: 'block', w, h: 0.05, corner: 0.025, high: 0.008 }));
  // the arm
  const y = 0.42, high = k.disc - y;
  k.add(lathe([[0.1, top - 0.002], [0.1, top + 0.014], [0.094, top + 0.02], [0.058, top + 0.02], [0.052, top + 0.026], [0.052, y - 0.03], [0.044, y - 0.022], [0, y - 0.022]]), 'chrome', { ...of, at: [0, 0, back] });
  k.hinge({ at: [0, y, back], by: -1.75 });
  k.add((few) => {
    const s = new THREE.Shape(), far = -back; s.moveTo(-0.035, -0.02); s.bezierCurveTo(-0.05, 0.05, 0.1, 0.1, 0.3, 0.09); s.bezierCurveTo(0.5, 0.08, far - 0.1, 0.03, far + 0.03, high + 0.054); s.lineTo(far + 0.03, high + 0.044); s.lineTo(far - 0.03, high + 0.044); s.bezierCurveTo(far - 0.12, 0.012, 0.45, 0.06, 0.3, 0.066); s.bezierCurveTo(0.15, 0.072, 0.05, 0.05, 0.035, -0.02);
    return new THREE.ExtrudeGeometry(s, { depth: 0.038, steps: 1, curveSegments: few ? 5 : 24, bevelEnabled: !few, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 }).translate(0, 0, -0.019).rotateY(-Math.PI / 2);
  }, 'body', { on: k.lid, shadow: true });
  k.turned([[0, -0.034], [0.026, -0.034], [0.026, 0.034], [0, 0.034]], 'chrome', { on: k.lid, turn: [0, 0, Math.PI / 2], round: 40, shadow: true });
  const ring = k.add((few) => {
    const s = new THREE.Shape().absarc(0, 0, 0.215, 0, Math.PI * 2), hole = (x, z, r) => s.holes.push(new THREE.Path().absarc(x, z, r, 0, Math.PI * 2)); hole(0, 0, 0.08); for (let i = 0; i < 12; i++) { const t = i / 6 * Math.PI; hole(Math.cos(t) * 0.158, Math.sin(t) * 0.158, 0.024); }
    return new THREE.ExtrudeGeometry(s, { depth: 0.008, curveSegments: few ? 8 : 32, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.0205, 0);
  }, 'chrome', { on: k.lid, at: [0, high, -back], shadow: true, moves: true });
  k.turned([[0.1, 0.029], [0.1, 0.041], [0.094, 0.047], [0, 0.047]], 'body', { on: k.lid, at: [0, high, -back], shadow: true });
  k.tick = (dt, { speed }) => { ring.rotation.y -= speed * dt; return speed > 0; }; // it lies on the disc, and goes round with it
}
