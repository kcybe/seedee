// Shapes for players that bulge, which outlines on top of each other (kit.js) don't give.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inset, loft, slab } from '../geo.js';

export const ease = (from, to, v) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
/** What a list of [where, how much, …] says for a place in between, as a soft curve through all of them. */
export function curve(list) {
  const n = list.length, slope = (i, k) => { const a = list[Math.max(0, i - 1)], b = list[Math.min(n - 1, i + 1)]; return (b[k] - a[k]) / (b[0] - a[0]); };
  return (v, k = 1) => {
    if (v <= list[0][0]) return list[0][k]; if (v >= list[n - 1][0]) return list[n - 1][k];
    const i = list.findIndex((p) => p[0] > v) - 1, [a, b] = [list[i], list[i + 1]], w = b[0] - a[0], t = (v - a[0]) / w;
    return a[k] * (1 + 2 * t) * (1 - t) ** 2 + b[k] * t * t * (3 - 2 * t) + w * (slope(i, k) * t * (1 - t) ** 2 - slope(i + 1, k) * t * t * (1 - t));
  };
}
/** A round outline whose points are all as far apart: one of kit.js has several in the same place, which are lost when it is made smaller. */
export const circle = (r) => Object.assign((few) => Array.from({ length: few ? 72 : 160 }, (_, i, n = few ? 72 : 160) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]), { round: r, r });
/** Rings of points [x, y, z] skinned over, the first one below or outside. Unlike a loft's, each of a ring's points has a height of its own. */
export function skin(rings) {
  const g = loft(rings.map((r) => ({ pts: r.map(([x, , z]) => [x, z]), y: 0 }))), { position } = g.attributes;
  rings.flat().forEach(([, y], i) => position.setY(i, y)); g.computeVertexNormals();
  return g;
}
/** A piece of a surface: `at(u, v)` gives a point, u from 0 to 1 to the right, v upwards. */
export function patch(across, up, at) {
  const g = new THREE.PlaneGeometry(1, 1, across, up), { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...at(uv.getX(i), uv.getY(i)));
  g.computeVertexNormals();
  return g;
}
/** A block that looks along z, `w` by `h` with round corners, from `low` to `high`, and as soft around its front as `edge` says. `hole`: how wide a frame it is, if it is one. */
export const block = (w, h, corner, { low = -0.02, high = 0.012, edge = 0.004, frame = 0 } = {}) => (few) => {
  const pts = slab(w / 2, h / 2, Math.min(corner, w / 2 - 0.002, h / 2 - 0.002), 2.2, 2, few ? 3 : 10), s = few ? 1 : 5, round = (from, way) => Array.from({ length: s + 1 }, (_, i) => { const t = (way > 0 ? i : s - i) / s * Math.PI / 2; return [from + way * edge * (1 - Math.cos(t)), high - edge + edge * Math.sin(t)]; });
  const rings = [[0, low], ...round(0, 1), ...(frame ? [...round(frame, -1), [frame, low]] : [])];
  return loft(rings.map(([d, y]) => ({ pts: inset(pts, d), y })), { capEnd: !frame }).rotateX(Math.PI / 2);
};
/** Many of one thing as a single thing: `list` of [geometry, matrix or place]. */
export const many = (list) => { const all = list.map(([g, at]) => (at.isMatrix4 ? g.clone().applyMatrix4(at) : g.clone().translate(...at))), one = mergeGeometries(all); for (const g of [...all, ...list.map(([g]) => g)]) g.dispose(); return one; };
