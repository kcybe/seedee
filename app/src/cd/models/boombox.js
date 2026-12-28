// An egg with two loudspeakers: they look out of its front corners, their cones go along with the bass, and its handle lies back around it.
import * as THREE from 'three';
import { oblong } from './kit.js';
import { circleLike } from '../geo.js';
import { block, circle, curve, skin } from './skin.js';

const LOW = 0.03, TOP = 0.4, base = oblong(0.8, 0.74, 0.6, 2.2);
const wall = curve([[LOW, 0.8, 0.86], [0.05, 0.88, 0.92], [0.1, 0.96, 0.98], [0.18, 1, 1], [0.25, 0.995, 0.995], [0.32, 0.965, 0.975], [0.37, 0.92, 0.95], [0.392, 0.885, 0.93], [TOP, 0.85, 0.915]]);

export default function boombox(k) {
  Object.assign(k, { outline: Object.assign((few) => base(few).map(([x, z]) => [x * 0.95, z * 0.95]), { round: 0.5 }), low: LOW, top: TOP, hole: 0.645, sill: 0.012 });
  // where the speakers are, and the hollow the body has for each
  const speakers = [-1, 1].map((s) => [new THREE.Vector3(s * 0.575, 0.208, 0.655), new THREE.Vector3(s * 0.5, 0.2, 0.84).normalize()]), p = new THREE.Vector3(), hollow = (q) => { for (const [mid, out] of speakers) { p.set(...q).sub(mid); const t = p.dot(out); if (t > -0.09 && p.addScaledVector(out, -t).length() < 0.166) return p.add(mid).addScaledVector(out, -0.09).toArray(); } return q; };
  k.player.body = k.add((few) => {
    const o = base(few), hole = (r, y) => circleLike(o, r).map(([x, z]) => [x, y, z]), ys = few ? [LOW, 0.06, 0.18, 0.32, 0.38, TOP] : [LOW, 0.036, 0.05, 0.075, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.33, 0.355, 0.375, 0.39, 0.398, TOP];
    const g = skin([hole(0.02, LOW), ...ys.map((y) => o.map(([x, z]) => [x * wall(y, 1), y, z * wall(y, 2)])), hole(0.66, TOP + 0.001), hole(0.65, TOP - 0.001), hole(0.645, TOP - 0.008), hole(0.645, TOP - 0.02)]), { position } = g.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...hollow([position.getX(i), position.getY(i), position.getZ(i)])); // it shines as if it had none, so there is no dent around the speakers
    return g;
  }, 'body', { shadow: true, mirrored: true });
  k.well(); k.hub();

  // the speakers
  const cones = [], soft = k.paint(0x34363b), silver = k.paint(0xc4c7cc, 'metal'), cap = 0.052;
  for (const [mid, out] of speakers) {
    const g = new THREE.Group(); g.position.copy(mid); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out); k.group.add(g); k.parts.push(g);
    const lie = { on: g, turn: [Math.PI / 2, 0, 0], round: 72 };
    k.turned([[0.18, -0.09], [0.196, -0.06], [0.203, -0.03], [0.205, 0.0], [0.203, 0.012], [0.196, 0.02], [0.186, 0.022], [0.18, 0.018], [0.178, 0.0]], 'body', { ...lie, shadow: true, mirrored: true });
    k.turned([[0.18, -0.02], [0.18, 0.006], [0.176, 0.01], [0.168, 0.01], [0.164, 0.004], [0.164, -0.02]], 'dark', lie);
    const cone = k.turned([[0.166, -0.012], [0.162, 0.0], [0.152, 0.005], [0.142, 0.0], [0.138, -0.006], [0.118, -0.018], [0.114, -0.0245], [0.094, -0.034], [0.09, -0.0405], [cap, -0.056], [0.0, -0.08]], soft, { ...lie, moves: true });
    k.turned([[cap, -0.058], [cap * 0.94, -0.046], [cap * 0.75, -0.034], [cap * 0.4, -0.026], [0, -0.0235]], silver, { on: cone, round: 40 }); cones.push(cone);
  }
  let push = 0, out = 0; // where the bass wants them, and where they are: they only move by what can be seen
  k.tick = (dt, { bands, level }) => { push += ((level > 0 ? Math.min(1, ((bands[0] ?? 0) + (bands[1] ?? 0)) / 2) : 0) - push) * Math.min(1, dt * 18); if (Math.abs(push - out) < (push < 0.05 ? 0.02 : 0.06)) return false; out = push; for (const c of cones) c.position.z = out * 0.014; return true; };

  // the lid
  k.hinge({ at: [0, TOP + 0.004, -0.68], by: -1.6 });
  const lie = { on: k.lid, at: [0, 0, 0.68] };
  k.hood(circle(0.672), { at: lie.at, low: 0.012, high: 0.07, edge: 0.055 });
  k.turned([[0.652, 0], [0.684, 0], [0.69, 0.005], [0.69, 0.014], [0.684, 0.02], [0.67, 0.021], [0.652, 0.012], [0.652, 0]], 'dark', { ...lie, shadow: true });

  // the panel between them
  const lean = 0.2, OUT = [0, Math.sin(lean), Math.cos(lean)], at = (x, y, off = 0) => [x, y + OUT[1] * off, 0.755 - (y - 0.2) * Math.tan(lean) + OUT[2] * off];
  const slate = k.keep(new THREE.MeshPhysicalMaterial({ metalness: 0.3, roughness: 0.5 })); k.dress = ({ finish }) => slate.color.set(finish === 'black' || finish === 'piano' ? 0x4b4e55 : 0x141416); // dark keys want something lighter around them
  k.add(block(0.74, 0.285, 0.06, { low: -0.06, high: 0.02, edge: 0.01 }), slate, { at: at(0, 0.21), out: OUT, shadow: true });
  k.display({ at: at(0, 0.288, 0.022), out: OUT, width: 0.56, glass: true });
  ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: at([-0.285, -0.16, -0.035, 0.085, 0.19, 0.295][i], 0.142, 0.02), out: OUT, ring: 'chrome', size: n === 'play' ? 1.6 : 1.12, over: 'dark' }));

  // the handle, and what it turns on
  for (const s of [-1, 1]) k.turned([[0.058, 0], [0.058, 0.07], [0.052, 0.076], [0.024, 0.076], [0.02, 0.072], [0, 0.072]], 'dark', { at: [s * 0.78, 0.3, -0.12], turn: [0, 0, -s * Math.PI / 2], round: 40, shadow: true, mirrored: true });
  const pts = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI, c = Math.cos(a), s = Math.sin(a); pts.push([Math.sign(c) * Math.abs(c) ** 0.6 * 0.822, 0.3 + 0.12 * s, -0.12 - 0.68 * s ** 0.6]); }
  k.add((few) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), few ? 24 : 64, 0.03, few ? 6 : 12), 'dark', { shadow: true, mirrored: true });
}
