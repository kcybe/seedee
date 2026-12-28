// The grey box under the television: flat and wide, with fins along its sides, a lid that stands proud, and front corners that slope down to a cross and two round buttons, each over a socket.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { oblong, round } from './kit.js';

const TOP = 0.285, BITE = 0.722, IN = 0.5, OUT = 0.86, BACK = -0.76, BEND = 0.505, FRONT = 0.81, FOOT = 0.165; // the lid lies in a round bite out of all the pieces; from BEND to FRONT the corners go down to FOOT
const tilt = Math.atan2(TOP - FOOT, FRONT - BEND), UP = [0, Math.cos(tilt), Math.sin(tilt)], on = (x, z, off = 0) => [x, TOP - (z - BEND) * Math.tan(tilt) + off * UP[1], z + off * UP[2]]; // a place on the slope, or above it

// A block with an outline of its own, dents and all: seen from above ([x, z]), or, `lying`, from the side ([z, y]) and along x.
const block = (path, from, to, { lying, e = 0.012 } = {}) => (few) => {
  const s = new THREE.Shape(); path(s, (a, b) => [lying ? -a : a, lying ? b : -b]);
  const g = new THREE.ExtrudeGeometry(s, { depth: to - from - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: few ? 1 : 3, curveSegments: few ? 8 : 36 }).translate(0, 0, from + e);
  if (lying) g.rotateY(Math.PI / 2); else g.rotateX(-Math.PI / 2);
  if (few) return g;
  const plain = g.attributes.normal.clone(), out = toCreasedNormals(g, 0.6), n = out.attributes.normal; // round where it is round, and flat where it is: a wide face must not lean towards its edges
  for (let i = 0; i < n.count; i++) if (Math.max(Math.abs(plain.getX(i)), Math.abs(plain.getY(i)), Math.abs(plain.getZ(i))) > 0.9999 || Math.abs(plain.getY(i) - UP[1]) < 1e-3) n.setXYZ(i, plain.getX(i), plain.getY(i), plain.getZ(i));
  return out;
};
const poly = (pts) => (s, p) => pts.forEach((q, i) => (i ? s.lineTo(...p(...q)) : s.moveTo(...p(...q))));

export default function console(k) {
  k.body(oblong(OUT - 0.02, 0.785, 0.03), { top: 0.15, edge: 0.01, well: 0, made: 'body' }); Object.assign(k, { top: TOP, hole: 0.665, sill: 0.026 });
  k.well(); k.hub();
  const a = Math.acos(IN / BITE), z0 = BITE * Math.sin(a), gap = 0.004, big = { shadow: true, mirrored: true }, bar = (z, x0, x1, low, top, w = 0.034) => block(poly([[z - w / 2, low], [z + w / 2, low], [z + w / 2, top], [z - w / 2, top]]), x0, x1, { lying: true, e: 0.006 })(true);
  for (const s of [-1, 1]) {
    const x = (v) => s * v, from = Math.min(x(IN + gap), x(OUT)), to = Math.max(x(IN + gap), x(OUT));
    // a wing, with fins across it and down its side, and the slope in front of it
    k.add(block((g, p) => { poly([[x(IN + gap), z0], [x(IN + gap), BEND], [x(OUT - 0.012), BEND], [x(OUT - 0.012), BACK], [x(IN + gap), BACK], [x(IN + gap), -z0]])(g, p); g.absarc(0, 0, BITE, s > 0 ? a : Math.PI - a, s > 0 ? -a : Math.PI + a, s > 0); }, 0.05, TOP - 0.024), 'body', big);
    k.add(block(poly([[BEND + gap, 0.05], [FRONT, 0.05], [FRONT, FOOT], [BEND + gap, TOP - 0.002]]), from, to, { lying: true }), 'body', big);
    k.add(() => mergeGeometries(Array.from({ length: 17 }, (_, i) => { const z = BACK + 0.035 + i * 0.0745, x0 = Math.max(IN + 0.012, Math.sqrt(Math.max(0, (BITE + 0.012) ** 2 - z * z))); return bar(z, Math.min(x(x0), x(OUT)), Math.max(x(x0), x(OUT)), 0.09, TOP); })), 'body', big);
    // the middle, before the lid and behind it
    k.add(block((g, p) => { poly([[-IN, s * z0], [-IN, s > 0 ? FRONT - 0.012 : BACK - 0.012], [IN, s > 0 ? FRONT - 0.012 : BACK - 0.012], [IN, s * z0]])(g, p); g.absarc(0, 0, BITE, s > 0 ? -a : a, s > 0 ? -Math.PI + a : Math.PI - a, s > 0); }, 0.05, TOP), 'body', big);
    // a socket below each hand
    k.sheet({ at: [x(0.68), 0.105, FRONT + 0.001], w: 0.25, h: 0.07, corner: 0.02, made: 'black' });
    k.box(0.2, 0.03, 0.008, 'dark', { at: [x(0.68), 0.108, FRONT + 0.003], shadow: false });
    k.add(() => mergeGeometries(Array.from({ length: 8 }, (_, i) => new THREE.BoxGeometry(0.01, 0.014, 0.004).translate(x(0.68) + (i - 3.5) * 0.022, 0.108, FRONT + 0.0085))), k.paint(0xcaa24e, 'metal'), { smooth: true, fine: true });
    // and where one keeps what one has reached
    k.sheet({ at: [x(0.15), 0.085, FRONT - 0.011], w: 0.25, h: 0.03, corner: 0.006, made: 'black' }); k.box(0.23, 0.014, 0.006, 'dark', { at: [x(0.15), 0.089, FRONT - 0.011], shadow: false });
  }
  k.grille({ at: [0, 0.2, BACK + 0.0115 - 0.0245], out: [0, 0, -1], w: 0.8, h: 0.1, slots: 0.06, hole: 0.012, gap: 0.028 });
  k.display({ at: [0, 0.185, FRONT - 0.0105], width: 0.62, glass: true });

  k.hinge({ at: [0, TOP + 0.002, -0.68], by: -1.65 });
  const lid = { on: k.lid, at: [0, 0, 0.68] }, R = 0.708, eye = 0.55;
  k.turned([[eye - 0.005, 0], [R - 0.03, 0], [R - 0.012, -0.028], [R - 0.003, -0.028], [R, -0.024], [R, 0.03], [R - 0.003, 0.037], [R - 0.012, 0.041], [0.652, 0.041], [0.648, 0.0375], [0.642, 0.0375], [0.638, 0.041], [eye + 0.03, 0.041], [eye + 0.008, 0.028], [eye - 0.005, 0.02], [eye - 0.005, 0]], 'body', { ...lid, shadow: true });
  k.pane(round(eye), { at: [0, 0.008, 0.68], low: 0, high: 0.014, rim: false });
  k.box(0.26, 0.035, 0.07, 'body', { on: k.lid, at: [0, 0.018, -0.03] });

  const ink = { colour: 0xe4e4e8 }, grey = k.paint(0x3b3c42), out = UP;
  const [cx, cz] = [-0.685, 0.657], round2 = (r, h, w = 0.004) => [[r, 0], [r, h - w], [r - w * 0.3, h - w * 0.3], [r - w, h], [0, h]];
  const flat = (p) => (few) => new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), few ? 20 : 64).rotateX(Math.PI / 2);
  k.add(flat(round2(0.135, 0.005)), 'dark', { at: on(cx, cz, -0.001), out });
  for (const [name, x, y] of [['prev', -1, 0], ['next', 1, 0], ['shuffle', 0, 1], ['repeat', 0, -1]]) { const d = 0.075; k.key(name, { at: on(cx + x * d, cz - y * d * Math.cos(tilt), 0.004), out, shape: 'block', w: 0.074, h: 0.074, corner: 0.01, high: 0.022, made: grey, sign: { ...ink, size: 0.95 }, over: 'dark' }); }
  k.box(0.076, 0.076, 0.03, grey, { at: on(cx, cz, 0.008), out }); for (const [w, h] of [[0.21, 0.066], [0.066, 0.21]]) k.box(w, h, 0.02, grey, { at: on(cx, cz, 0.004), out, shadow: false }); // the cross itself, which is all there is of the keys in big pixels
  for (const [name, x, z, r, made] of [['play', 0.722, 0.635, 0.09, k.paint(0xd8503a)], ['eject', 0.572, 0.725, 0.052, 'keys']]) {
    k.add(flat([[r + 0.016, 0], [r + 0.014, 0.005], [r, 0.005], [0, 0.004]]), 'dark', { at: on(x, z, -0.001), out }); k.add(flat([[r - 0.012, 0], [r - 0.012, 0.012], [0, 0.012]]), made, { at: on(x, z, -0.001), out });
    k.key(name, { at: on(x, z, 0.002), out, shape: flat([[r - 0.003, -0.01], [r - 0.003, 0.02], [r - 0.006, 0.026], [r - 0.014, 0.0285], [0, 0.0285]]), w: 2 * r, high: 0.0285, made, sign: name === 'play' ? { colour: 0xfff4ea, size: 2 } : { size: 1.2 }, over: 'dark' });
  }
}
