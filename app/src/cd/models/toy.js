// The first one, for small hands: round and thick, with keys like those of a toy piano, each in a colour of its own, and a fat hoop to carry it by.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, circle, curve, skin } from './skin.js';

const LOW = 0.07, TOP = 0.4, base = circle(0.8), turn = (a) => (a * Math.PI) / 180;
const wall = curve([[LOW, 0.86], [0.08, 0.9], [0.1, 0.945], [0.15, 0.985], [0.2, 1], [0.27, 0.99], [0.33, 0.955], [0.37, 0.91], [0.39, 0.875], [TOP, 0.84]]);
const COLOURS = { blue: 0x1c4fd8, yellow: 0xffc60a, green: 0x16a34a, white: 0xf4f1e8, red: 0xd41a14 };

export default function toy(k) {
  Object.assign(k, { outline: circle(0.77), low: LOW, top: TOP, hole: 0.645, sill: 0.012 });
  const paint = Object.fromEntries(Object.entries(COLOURS).map(([n, c]) => [n, k.paint(c, 'gloss')])), worn = [], as = (what, mesh) => { worn.push([what, mesh]); return mesh; };
  k.player.body = k.add((few) => { const o = base(few), ys = few ? [LOW, 0.1, 0.2, 0.33, 0.38, TOP] : [LOW, 0.075, 0.083, 0.095, 0.11, 0.14, 0.18, 0.22, 0.26, 0.3, 0.33, 0.355, 0.375, 0.39, 0.397, TOP], at = (r, y) => o.map(([x, z]) => [x * r, y, z * r]); return skin([at(0.02, LOW), ...ys.map((y) => at(wall(y), y)), ...[[0.66, 0], [0.65, -0.002], [0.645, -0.008], [0.645, -0.02]].map(([r, y]) => at(r / 0.8, TOP + y))]); }, 'body', { shadow: true, mirrored: true });
  for (const a of [45, 135, 225, 315]) as('carry', k.turned([[0.07, 0.001], [0.095, 0.006], [0.112, 0.025], [0.115, 0.05], [0.105, 0.08], [0.08, 0.1]], 'keys', { at: [Math.cos(turn(a)) * 0.63, 0, Math.sin(turn(a)) * 0.63], round: 40, shadow: true, mirrored: true }));
  k.well(); k.hub({ made: paint.white, spindle: 'chrome' });
  k.hinge({ at: [0, TOP + 0.004, -0.69], by: -1.58 }); const lie = { on: k.lid, at: [0, 0, 0.69] };
  as('ring', k.turned([[0.62, 0], [0.68, 0], [0.7, 0.012], [0.706, 0.03], [0.7, 0.048], [0.682, 0.06], [0.655, 0.062], [0.632, 0.052], [0.622, 0.035], [0.62, 0]], 'keys', { ...lie, shadow: true }));
  k.hood(circle(0.626), { at: [0, 0, 0.69], low: 0.03, high: 0.07, edge: 0.035 });

  const tilt = 0.6, spot = (a, r, y) => [Math.sin(turn(a)) * r, y, Math.cos(turn(a)) * r], out = (a, up) => [Math.sin(turn(a)) * Math.cos(up), Math.sin(up), Math.cos(turn(a)) * Math.cos(up)];
  [['eject', -32.5], ['prev', -19.5], ['play', -6.5], ['next', 6.5], ['shuffle', 19.5], ['repeat', 32.5]].forEach(([n, a]) => as(n, k.key(n, { at: spot(a, 0.77, 0.15), out: out(a, tilt), shape: (few) => (few ? new THREE.BoxGeometry(0.168, 0.15, 0.12) : new RoundedBoxGeometry(0.168, 0.15, 0.12, 3, 0.03)), w: 0.168, h: 0.15, high: 0.06, sign: { size: 1.7 } })));
  const lean = 0.42, OUT = [0, Math.sin(lean), Math.cos(lean)], at = (off) => [0, 0.31 + OUT[1] * off, 0.768 + OUT[2] * off];
  k.add(block(0.58, 0.135, 0.067, { low: -0.09, high: 0.02, edge: 0.012, frame: 0.022 }), paint.white, { at: at(0), out: OUT, shadow: true }); k.add(block(0.55, 0.11, 0.05, { high: 0.008 }), 'black', { at: at(0), out: OUT });
  k.display({ at: at(0.01), out: OUT, width: 0.5, glass: true });
  for (const s of [-1, 1]) {
    const a = s * 56, o = out(a, 0.1), p = spot(a, 0.79, 0.225);
    as('ring', k.add((few) => new THREE.LatheGeometry([[0.13, -0.08], [0.13, 0.014], [0.125, 0.024], [0.115, 0.028], [0.105, 0.024], [0.1, 0.012], [0, 0.02]].map((q) => new THREE.Vector2(...q)), few ? 20 : 64).rotateX(Math.PI / 2), 'keys', { at: p, out: o, shadow: true, mirrored: true }));
    k.grille({ at: p.map((v, i) => v + o[i] * 0.0225), out: o, w: 0.2, h: 0.2, hole: 0.017, gap: 0.031, within: (x, y) => Math.hypot(x, y) < 0.088 });
  }
  const pts = [[-0.52, 0.2, -0.46], [-0.565, 0.36, -0.57], [-0.57, 0.47, -0.67], [-0.47, 0.54, -0.76], [-0.25, 0.555, -0.79], [0, 0.557, -0.792]].map((p) => new THREE.Vector3(...p)), hoop = [...pts, ...pts.slice(0, -1).reverse().map((p) => new THREE.Vector3(-p.x, p.y, p.z))];
  as('carry', k.add((few) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoop, false, 'centripetal'), few ? 24 : 64, 0.045, few ? 7 : 16), 'keys', { shadow: true }));
  // Every part has a colour that the body hasn't, and no key that of the one beside it.
  const inks = [0x22252c, 0xffffff].map((color) => k.keep(new THREE.MeshBasicMaterial({ color })));
  k.dress = ({ finish }) => {
    const other = finish === 'red' ? 'white' : 'red', of = { ring: finish === 'yellow' ? 'red' : 'yellow', carry: finish === 'cobalt' ? 'red' : 'blue', eject: other, prev: finish === 'yellow' ? 'white' : 'yellow', play: 'green', next: finish === 'cobalt' ? 'white' : 'blue', shuffle: finish === 'yellow' ? 'white' : 'yellow', repeat: other };
    for (const [what, mesh] of worn) { const c = of[what]; mesh.material = paint[c]; for (const [m] of k.player.signs[what] ?? []) m.material = inks[c === 'yellow' || c === 'white' ? 0 : 1]; }
  };
}
