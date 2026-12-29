// An instrument for work outside: a block of aluminium on a grid, a bar to carry it by, a wheel with a grip in the corner that is cut out for it, and small flat keys, one of them orange.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { cut, round } from './kit.js';

const TOP = 0.33, L = -0.75, R = 0.85, Z = 0.8, WX = 0.685, WZ = 0.635, BITE = 0.19; // its sides, and where the wheel is
const box = (x0, x1, z0, z1, r) => cut([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], r);
// A block with an outline of its own, dents and holes and all.
const block = (path, low, top, e = 0.01, holes = []) => (few) => {
  const s = new THREE.Shape(); path(s); for (const r of holes) s.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true));
  const g = new THREE.ExtrudeGeometry(s, { depth: top - low - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: few ? 1 : 3, curveSegments: few ? 20 : 48 }).translate(0, 0, low + e).rotateX(-Math.PI / 2);
  if (few) return g;
  const plain = g.attributes.normal.clone(), out = toCreasedNormals(g, 0.6), n = out.attributes.normal; // round where it is round, and flat where it is: a wide face must not lean towards its edges
  for (let i = 0; i < n.count; i++) if (Math.max(Math.abs(plain.getX(i)), Math.abs(plain.getY(i)), Math.abs(plain.getZ(i))) > 0.9999) n.setXYZ(i, plain.getX(i), plain.getY(i), plain.getZ(i));
  return out;
};

export default function field(k) {
  k.body(box(L, R, -Z, Z, 0.035), { low: 0.055, top: 0.125, edge: 0.004, under: 0.012, well: 0 }); Object.assign(k, { top: TOP, hole: 0.645 });
  k.well(); k.hub(); k.feet({ at: [[-0.6, -0.65], [0.7, -0.65], [0.7, 0.65], [-0.6, 0.65]], r: 0.06 });
  // a corner of a lid or a block that makes room for the wheel, and the rest as round as `r`; the shape goes round from there
  const around = (x0, x1, z0, z1, r) => (s) => { const b = Math.acos((z1 - WZ) / BITE), a = Math.acos((x1 - WX) / BITE); s.moveTo(WX - Math.sin(b) * BITE, -z1); s.absarc(WX, -WZ, BITE, -Math.PI / 2 - b, a, true); s.lineTo(x1, -z0 - r); s.absarc(x1 - r, -z0 - r, r, 0, Math.PI / 2); s.lineTo(x0 + r, -z0); s.absarc(x0 + r, -z0 - r, r, Math.PI / 2, Math.PI); s.lineTo(x0, -z1 + r); s.absarc(x0 + r, -z1 + r, r, Math.PI, Math.PI * 1.5); };
  // the block, with a round bite out of its corner
  k.add(block(around(L, R, -Z, Z, 0.03), 0.133, TOP, 0.008, [0.655]), 'body', { shadow: true, mirrored: true });
  // the wheel
  const wheel = k.add((few) => { const n = few ? 24 : 72, r = 0.152, g = new THREE.CylinderGeometry(r, r, 0.18, n * 2, 1, true).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), j = Math.round(a / Math.PI * n), d = j % 2 ? r - 0.006 : r; p.setX(i, Math.sin(a) * d); p.setZ(i, Math.cos(a) * d); } g.computeVertexNormals(); return g; }, k.paint(0x2c2e33), { at: [WX, 0.25, WZ], shadow: true, mirrored: true, moves: true });
  k.turned([[0.1535, -0.088], [0.1535, -0.076], [0.146, -0.074]], 'trim', { on: wheel }); k.turned([[0.146, 0.074], [0.1535, 0.076], [0.1535, 0.09], [0.147, 0.097], [0.122, 0.097], [0.117, 0.092], [0, 0.092]], 'trim', { on: wheel, shadow: true });
  k.turned([[0.02, 0], [0.02, 0.003], [0, 0.003]], 'dark', { on: wheel, at: [0.08, 0.092, 0], round: 24 });
  // the bar
  k.pipe([[-0.74, 0.215, 0.5], [-0.815, 0.215, 0.5], [-0.815, 0.48, 0.5], [-0.815, 0.48, -0.5], [-0.815, 0.215, -0.5], [-0.74, 0.215, -0.5]], 0.03, 'body', { bent: 0.1, mirrored: true });
  for (const z of [-0.5, 0.5]) k.turned([[0.048, -0.01], [0.048, 0.012], [0.044, 0.016], [0, 0.016]], 'dark', { at: [L, 0.215, z], turn: [0, 0, Math.PI / 2], round: 32 });
  // the lid: a plate with a window, held by screws
  k.hinge({ at: [0, TOP + 0.002, -0.665], by: -1.62 });
  const lid = { on: k.lid, at: [0, 0, 0.665] }, h = 0.665, orange = k.paint(0xf26a1b);
  k.add(block(around(-h, h, -h, h, 0.045), 0, 0.022, 0.004, [0.575]), 'deck', { ...lid, shadow: true });
  k.pane(round(0.577), { at: [0, 0.006, 0.665], low: 0, high: 0.01, rim: false });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1]]) { k.turned([[0.026, 0], [0.026, 0.004], [0.022, 0.006], [0, 0.006]], 'chrome', { on: k.lid, at: [x * 0.585, 0.022, 0.665 + z * 0.585], round: 32, smooth: true }); k.box(0.03, 0.002, 0.006, 'black', { on: k.lid, at: [x * 0.585, 0.0285, 0.665 + z * 0.585], turn: [0, x * z * 0.7, 0], shadow: false, smooth: true }); }
  k.add(() => mergeGeometries(Array.from({ length: 60 }, (_, i) => new THREE.PlaneGeometry(0.004, i % 5 ? 0.014 : 0.028).rotateX(-Math.PI / 2).translate(0, 0.0228, -0.606 - (i % 5 ? 0 : 0.007)).rotateY(i / 60 * Math.PI * 2))), k.player.ink, { ...lid, smooth: true, fine: true });
  k.box(0.16, 0.02, 0.05, orange, { on: k.lid, at: [0, 0.0135, 0.665 + 0.67] });
  // the front, on a grid of 0.105
  k.display({ at: [-0.25, 0.235, Z + 0.0015], width: 0.52, glass: true });
  k.grille({ at: [-0.61, 0.232, Z + 0.001], w: 0.17, h: 0.17, hole: 0.013, gap: 0.021, within: (x, y) => Math.hypot(x, y) < 0.078 });
  k.grille({ at: [0.05, 0.232, -Z - 0.0008], out: [0, 0, -1], w: 0.7, h: 0.1, hole: 0.013, gap: 0.021 });
  const pale = k.paint(0xcfd0d2), mid = k.paint(0x6f7176);
  [['play', 0, 0, orange, 0xffffff], ['prev', 1, 0, pale], ['next', 2, 0, pale], ['eject', 0, 1, mid, 0xffffff], ['shuffle', 1, 1, mid, 0xffffff], ['repeat', 2, 1, mid, 0xffffff]].forEach(([n, i, j, made, colour = 0x1b1c1e]) => k.key(n, { at: [0.11 + i * 0.105, 0.279 - j * 0.092, Z], shape: 'block', w: 0.094, h: 0.082, corner: 0.01, high: 0.014, made, sign: { colour, size: 1.15 } }));
  // what is left of them in big pixels, where the keys are only their signs
  for (const [made, row, all] of [[orange, 0, [0]], [pale, 0, [1, 2]], [mid, 1, [0, 1, 2]]]) k.add(() => mergeGeometries(all.map((i) => new THREE.BoxGeometry(0.08, 0.068, 0.012).translate(0.11 + i * 0.105, 0.279 - row * 0.092, Z + 0.001))), made);
  k.tick = (dt, { speed, bands }) => { if (bands.length) wheel.rotation.y -= dt * speed * 0.12; return !!bands.length && speed > 0; };
}
