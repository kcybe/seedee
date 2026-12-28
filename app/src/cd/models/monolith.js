// Cast, not assembled: a block as buildings of the 1960s have them, with one corner cut away, a long slit across its front
// with the display deep in it, keys in round pits, and a slab with a round eye for a lid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { circleLike, inset, loft } from '../geo.js';
import { round } from './kit.js';

// An outline with sharp corners: a point at each, or rather two, so that the light finds an edge there.
const sharp = (corners, e) => Object.assign((few) => corners.flatMap(([x, z], i) => {
  const [u, w] = corners[(i + 1) % corners.length], l = Math.hypot(u - x, w - z), many = few ? 6 : 24;
  return Array.from({ length: many }, (_, n) => { const t = (e + (l - 2 * e) * n / (many - 1)) / l; return [x + (u - x) * t, z + (w - z) * t]; });
}), { round: 0.02 });
const block = (x0, x1, z0, z1, c, e = 0.006) => sharp([[x1, z0], [x1, c - x1], [c - z1, z1], [x0, z1], [x0, z0]], e); // the corner at the front right is cut off where x and z together are more than c

export default function monolith(k) {
  const sill = 0.126, lintel = 0.246, top = 0.34, f = 0.86, front = 0.81, deep = 0.77, c = 1.06, wall = block(-f, f, -0.84, front, c);
  k.body(wall, { low: lintel, top, under: 0.004, edge: 0.005 }); k.well({ deep: 0.078 }); k.hub({ deep: 0.05 });
  const ring = (own, d, y) => ({ pts: inset(own, d), y }), cast = (shape, rings) => (few) => { const own = shape(few); return loft(rings.map(([d, y]) => ring(own, d, y)), { capStart: true }); };
  k.disc = top - 0.03;
  // under the slit, what is behind it, which is dark, and the pier it ends at
  k.add(cast(block(-f, f, -0.84, deep, c), [[0.004, 0], [0, 0.003], [0, sill - 0.0015], [0.0015, sill], [0.004, sill], [0.06, sill]]), 'body', { shadow: true, mirrored: true });
  k.add(cast(block(-f, f, -0.84, deep - 0.015, c - 0.08), [[0.004, sill - 0.004], [0, sill - 0.002], [0, lintel + 0.008], [0.004, lintel + 0.01]]), 'body', { shadow: true, mirrored: true });
  const to = c - 0.06 - deep; // where the slit goes around the corner
  k.add(() => new THREE.ExtrudeGeometry(new THREE.Shape([[-f + 0.05, deep], [to, deep], [f - 0.02, to + deep - f + 0.02], [f - 0.02, to + deep - f - 0.01], [to - 0.01, deep - 0.02], [-f + 0.05, deep - 0.02]].map(([x, z]) => new THREE.Vector2(x, -z))), { depth: lintel - sill + 0.01, bevelEnabled: false }).rotateX(-Math.PI / 2), 'dark', { at: [0, sill - 0.004, 0] });
  k.box(0.1, lintel - sill + 0.004, 0.09, 'body', { at: [-f + 0.05, (sill + lintel) / 2, front - 0.045], r: 0.001 });
  // the front of the lower part has real holes: the pits of the keys
  const keys = [['prev', -0.71], ['play', -0.55, 0.04], ['next', -0.39], ['eject', -0.22], ['shuffle', -0.055], ['repeat', 0.11]], y = 0.064, brass = k.keep(new THREE.MeshPhysicalMaterial({ color: 0xe9c27c, metalness: 0.55, roughness: 0.4 })); // where, and by how much longer than round
  k.add((few) => {
    const s = new THREE.Shape([[-f, 0.002], [c - front, 0.002], [c - front, sill], [-f, sill]].map((p) => new THREE.Vector2(...p)));
    for (const [, x, long = 0] of keys) s.holes.push(new THREE.Path().absarc(x + long, y, 0.0465, -Math.PI / 2, Math.PI / 2).absarc(x - long, y, 0.0465, Math.PI / 2, Math.PI * 1.5));
    const g = new THREE.ExtrudeGeometry(s, { depth: front - deep, bevelEnabled: false, curveSegments: few ? 8 : 40 }).translate(0, 0, deep), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < deep + 0.01 && p.getX(i) > c - front - 0.001) p.setX(i, c - deep); // it goes around the corner
    g.computeVertexNormals(); return g;
  }, 'body', { shadow: true, mirrored: true });
  for (const [n, x, long = 0] of keys) { k.sheet({ at: [x, y, deep + 0.001], w: 0.099 + 2 * long, h: 0.099, corner: 0.0495, made: 'dark' }); k.key(n, { at: [x, y, deep + 0.028], shape: 'block', w: 0.083 + 2 * long, h: 0.083, corner: 0.0415, high: 0.007, made: brass, sign: { colour: 0x2a1c08, size: 1.15 } }); }
  k.display({ at: [-0.26, 0.182, deep + 0.002], width: 0.64, glass: true });
  k.seam = { inside: 0.035, low: lintel - 0.007, top: lintel + 0.01 };
  // the lid
  const back = -0.74, slab = block(-0.74, 0.74, back, 0.67, 0.95), eye = 0.555;
  k.hinge({ at: [0, top + 0.001, back], by: -1.6 });
  k.add((few) => { const own = slab(few), hole = (d, y) => ({ pts: circleLike(own, eye + d), y }); return loft([hole(0, 0), hole(0.004, 0), ring(own, 0.004, 0), ring(own, 0, 0.003), ring(own, 0, 0.056), ring(own, 0.004, 0.06), ring(own, 0.01, 0.06), hole(0.05, 0.06), hole(0.043, 0.06), hole(0.041, 0.058), hole(0.001, 0.018), hole(0, 0.016), hole(0, 0)]); }, 'body', { on: k.lid, at: [0, 0, -back], shadow: true });
  k.add(() => mergeGeometries([[-0.655, -0.655], [0.655, -0.655], [-0.655, 0.575]].map(([x, z]) => new THREE.CircleGeometry(0.02, 24).rotateX(-Math.PI / 2).translate(x, 0.061, z))), 'black', { on: k.lid, at: [0, 0, -back] }); // where the bolts of the mould went through
  k.pane(round(eye + 0.002), { at: [0, 0, -back], low: 0.002, high: 0.014 });
  k.outline = block(-f, f, -0.84, front, c, 0.06); // what is inside goes by this one: with corners as sharp as the wall's it would cross itself there
}
