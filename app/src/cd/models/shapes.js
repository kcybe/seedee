// Shapes that more than one player needs: a sheet of clear plastic, bent warm along straight lines, and many small things as one.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from '../geo.js';

const upright = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
// The path from its corners as [z, y], from the back over the top to the front, and so far inside of that.
const along = (path, r, d, steps) => {
  const ways = path.slice(1).map(([z, y], i) => { const [a, b] = path[i], l = Math.hypot(z - a, y - b); return [(z - a) / l, (y - b) / l]; }), inside = ([z, y]) => [y, -z], off = (p, way) => { const [a, b] = inside(way); return [p[0] + a * d, p[1] + b * d]; };
  // and nowhere further than that from one point to the next: what lies aslant is taken for as thick as it goes down between two of them (test/solids.js)
  const close = (pts) => pts.flatMap((p, i) => { const q = pts[i + 1], n = q ? Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.1) : 1; return Array.from({ length: n }, (_, m) => (m ? p.map((v, c) => v + (q[c] - v) * m / n) : p)); });
  return close([off(path[0], ways[0]), ...path.slice(1, -1).flatMap((p, i) => {
    const [u, v] = [ways[i], ways[i + 1]], [a, b] = [inside(u), inside(v)], far = r / (1 + u[0] * v[0] + u[1] * v[1]), mid = [p[0] + (a[0] + b[0]) * far, p[1] + (a[1] + b[1]) * far], from = Math.atan2(-a[1], -a[0]); let turn = Math.atan2(-b[1], -b[0]) - from; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    return Array.from({ length: steps + 1 }, (_, n) => { const t = from + (turn * n) / steps; return [mid[0] + Math.cos(t) * (r - d), mid[1] + Math.sin(t) * (r - d)]; });
  }), off(path.at(-1), ways.at(-1))]);
};
/** The sheet, `half` to each side of the middle, and what of it shines: its cut edges. */
export function bent(path, { half, thick = 0.012, r = 0.035 }) {
  const both = (few) => [0, thick].map((d) => along(path, r, d, few ? 2 : 8));
  return {
    sheet: (few) => { const [out, own] = both(few), pts = [...own, ...out.reverse()]; return loft([-half, half].map((y) => ({ pts, y })), { off: true }).applyMatrix4(upright); },
    edges: () => {
      const [out, own] = both(false), at = [], quad = (a, b, c, d) => at.push(...a, ...b, ...c, ...c, ...b, ...d), e = 0.0006;
      for (const s of [-1, 1]) for (let i = 1; i < out.length; i++) { const p = ([z, y]) => [s * (half + e), y, z], q = [p(out[i - 1]), p(out[i]), p(own[i - 1]), p(own[i])]; quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]])); }
      const [a, b] = [out.at(-1), own.at(-1)], [c, d] = [out.at(-2), own.at(-2)], on = ([z, y], [u, v]) => { const l = Math.hypot(u - z, v - y); return [z - ((u - z) / l) * e, y - ((v - y) / l) * e]; }, [f, g] = [on(a, c), on(b, d)];
      quad([-half, f[1], f[0]], [-half, g[1], g[0]], [half, f[1], f[0]], [half, g[1], g[0]]);
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.computeVertexNormals(); return geometry;
    },
  };
}
/** What such an edge is made of: it gathers the light of the whole sheet. */
export const cutEdge = (k, color = 0xeef6f8, opacity = 0.75) => k.keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, metalness: 0.1, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));

/** Things of one material that stay as they are to each other, drawn in one go: each a geometry, where it is and how it is turned. */
export const together = (...things) => mergeGeometries(things.map(([g, at = [0, 0, 0], turn = [0, 0, 0]]) => { const own = g.index ? g.toNonIndexed() : g; for (const name in own.attributes) if (name !== 'position' && name !== 'normal') own.deleteAttribute(name); return own.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at)); }));
export const block = (w, h, d, r = 0.005) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
export const lathe = (profile, round = 48) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), round);
