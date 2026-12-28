// The little case one took to a party in 1962: leatherette in two colours, piping, metal corners, two clasps and a handle folded down. Its lid is the lid of the case, with a window in it.
import * as THREE from 'three';
import { circleLike, fillet, inset, loft } from '../geo.js';
import { leather, smooth } from './grain.js';
import { oblong, round } from './kit.js';
import { block, together } from './shapes.js';

const EYE = 0.572, ROUND = 0.11; // how wide the window is, and how round the corners are
// A metal cap for each of the four corners of the case: a round patch that lies on it, bent over an edge that is `soft`. `y` is how high that edge is, and `way` where it looks, up or down.
const caps = (x, z, y, way, soft, rivets) => {
  const turn = Math.PI / 2 * soft, spot = (a, b, off) => { // so far around the corner and over the edge, and so far out of it
    const t = b + turn / 2, bow = Math.min(Math.max(t, 0), turn) / soft, d = soft * (1 - Math.cos(bow)) + Math.max(0, t - turn) - off * Math.cos(bow), h = soft * Math.sin(bow) + Math.min(0, t) + off * Math.sin(bow);
    const arc = Math.PI / 4 * ROUND, phi = Math.PI / 4 + Math.min(arc, Math.max(-arc, a)) / ROUND, on = a - Math.min(arc, Math.max(-arc, a)), r = ROUND - d;
    return [x - ROUND + r * Math.cos(phi) - on * Math.sin(phi), y + way * (h - soft), z - ROUND + r * Math.sin(phi) + on * Math.cos(phi)];
  };
  const rings = [[1, -0.002], [1, 0.003], [0.96, 0.006], [0.7, 0.006], [0.35, 0.006]], N = 26, at = [spot(0, 0, 0.006)], index = [];
  for (const [s, off] of rings) for (let i = 0; i < N; i++) { const p = (i / N) * Math.PI * 2, e = (v) => Math.sign(v) * Math.abs(v) ** 0.8; at.push(spot(e(Math.cos(p)) * 0.115 * s, e(Math.sin(p)) * 0.075 * s, off)); }
  rings.forEach((_, n) => { for (let i = 0; i < N; i++) { const a = 1 + n * N + i, b = 1 + n * N + (i + 1) % N; if (n === rings.length - 1) index.push(0, a, b); else index.push(a, b, a + N, a + N, b, b + N); } });
  const one = new THREE.BufferGeometry(); one.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); one.setIndex(index); one.computeVertexNormals();
  const p = one.attributes.position, n = one.attributes.normal; if ((n.getX(0) + n.getZ(0)) < 0) { one.setIndex(index.map((_, i) => index[i - i % 3 + 2 - i % 3])); one.computeVertexNormals(); }
  const corner = together([one], ...rivets.map(([a, b]) => [new THREE.SphereGeometry(0.0075, 10, 6), spot(a, b, 0.004)]));
  return together(...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
    const g = corner.clone().scale(sx, 1, sz); if (sx * sz < 0) for (const { array: v } of Object.values(g.attributes)) for (let m = 0; m < v.length; m += 9) for (let c = 0; c < 3; c++) [v[m + c], v[m + 3 + c]] = [v[m + 3 + c], v[m + c]]; // mirrored, it would be inside out
    return [g];
  }));
};

export default function suitcase(k) {
  const x = 0.852, z = 0.7, seam = 0.25, h = 0.135, inner = 0.29, shape = oblong(x, z, ROUND, 2), ivory = k.keep(new THREE.MeshPhysicalMaterial({ roughness: 0.5 })), brass = k.paint(0xd6bd88, 'metal');
  k.disc = 0.332; k.ivory = ivory; // so that pixel mode knows what is behind the keys
  const ringed = (rings) => (few) => { const own = shape(few); return loft(rings.map(([d, y, r]) => ({ pts: r ? circleLike(own, r) : inset(own, d), y }))); };
  const bead = (d, y, r, made, more) => k.add((few) => loft(Array.from({ length: few ? 5 : 6 }, (_, i) => { const a = (i / (few ? 4 : 5)) * Math.PI * 2; return { pts: inset(shape(few), d - Math.cos(a) * r), y: y + Math.sin(a) * r }; })), made, { mirrored: true, ...more });

  k.body(shape, { low: 0.03, top: seam - 0.002, under: 0.03, edge: 0.006 }); k.feet({ inside: 0.14, r: 0.04 });
  bead(0.002, seam - 0.012, 0.0075, ivory);
  // inside there is a deck of its own, that reaches up into the lid
  k.add(ringed([[0.04, seam - 0.01], [0.04, inner - 0.008], [0.043, inner - 0.002], [0.05, inner], [0, inner, 0.646], [0, inner - 0.004, 0.642], [0, 0.2, 0.642], [0, 0.2, 0.3]]), ivory, { shadow: true }); k.hub({ r: 0.57, deep: 0.1, made: 'dark' });

  // the lid, from the outside over its padded top and through the window to its lining
  k.hinge({ at: [0, seam, -z], by: -1.6 }); const put = { on: k.lid, at: [0, 0, z] };
  k.add(ringed([[0.004, 0.002], [0, 0.006], [0, 0.03], [0, h - 0.07], ...fillet(0.045, h - 0.045, 1, 5), [0.06, h], [0.075, h]]), 'body', { ...put, shadow: true });
  k.add(ringed([[0.07, h - 0.004], [0.078, h + 0.002], [0.095, h + 0.006], [0, h + 0.008, EYE + 0.05], [0, h + 0.004, EYE]]), ivory, { ...put, shadow: true });
  k.add(ringed([[0, h, EYE], [0, h - 0.018, EYE], [0.05, h - 0.018], [0.026, h - 0.04], [0.022, 0.004], [0.004, 0.002]]), ivory, put);
  bead(0.07, h + 0.001, 0.0075, 'body', put);
  k.turned([[EYE + 0.035, h + 0.004], [EYE + 0.035, h + 0.012], [EYE + 0.03, h + 0.016], [EYE + 0.004, h + 0.016], [EYE - 0.004, h + 0.01], [EYE - 0.004, h - 0.019]], brass, { ...put, shadow: true });
  k.pane(round(EYE), { at: [0, h, z], low: -0.004, high: 0.007, rim: false });

  const studs = [[-0.07, 0.03], [0.07, 0.03], [0, -0.055]];
  k.add(() => caps(x, z, h, 1, 0.045, studs), brass, { ...put, mirrored: true }); k.add(() => caps(x, z, 0.03, -1, 0.03, studs), brass, { mirrored: true });
  // what is in front, between the arms of the handle
  k.box(0.735, 0.176, 0.014, ivory, { at: [0, 0.15, z], r: 0.006 });
  k.display({ at: [0, 0.194, z + 0.0085], width: 0.5, glass: true });
  ['shuffle', 'prev', 'play', 'next', 'eject', 'repeat'].forEach((n, i) => k.key(n, { at: [(i - 2.5) * 0.112, 0.103, z + 0.007], shape: 'block', w: 0.094, h: 0.052, corner: 0.026, over: 'ivory' }));
  k.pipe([[-0.402, 0.215, z - 0.01], [-0.402, 0.2, z + 0.05], [-0.39, 0.052, z + 0.068], [0.39, 0.052, z + 0.068], [0.402, 0.2, z + 0.05], [0.402, 0.215, z - 0.01]], 0.011, brass, { bent: 0.045, mirrored: true });
  k.pipe([[-0.3, 0.052, z + 0.068], [0.3, 0.052, z + 0.068]], 0.024, 'body');
  const both = (...things) => [-1, 1].flatMap((s) => things.map(([g, [a, ...at]]) => [g.clone(), [s * a, ...at]]));
  k.add(together(...both([block(0.24, 0.15, 0.012), [0.632, 0.138, z]])), ivory); for (const s of [-1, 1]) k.sheet({ at: [s * 0.632, 0.138, z + 0.0075], w: 0.216, h: 0.126, corner: 0.01, made: k.cloth(0xb29a70, 0.009) });
  k.add(together(...both([block(0.07, 0.06, 0.012), [0.47, 0.2, z + 0.002]], [block(0.044, 0.082, 0.014), [0.47, 0.232, z + 0.014]])), brass, { shadow: true }); k.add(together(...both([block(0.07, 0.034, 0.012), [0.47, 0.03, 2 * z + 0.002]])), brass, { on: k.lid });
  // The second colour is ivory, or tan where the first is as pale. The keys are of the first, but smooth
  let plain; k.dress = ({ finish }) => {
    ivory.color.set(finish === 'white' || finish === 'ivory' ? 0xb98d5e : 0xefe3c8);
    const m = k.made('body'), { caps } = k.player; if (plain) { k.own.delete(plain); plain.dispose(); plain = null; }
    if (k.made('keys') === m && !m.transparent) { plain = k.keep(smooth(m)); for (const c of caps) c.material = plain; }
    leather(k, m);
  };
}
