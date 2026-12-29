// Saturday night: an arch of coloured light with bubbles rising in it, which lies around the disc and comes down over the front corners, chrome bands, and white keys under a lit strip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from '../geo.js';
import { cut, round } from './kit.js';

const TOP = 0.326, X = 0.768, DEEP = 0.735, FRONT = 0.79, V = THREE.Vector3;
const rise = (z) => 0.125 * Math.min(1, Math.max(0, (0.35 - z) / 1.12)) ** 4.5; // how much higher the arch is towards the back

// The way the arch goes: up the left front corner, back along the side, around, and down the right one. For each point where it is, and which way is sideways.
const WAY = (() => {
  const half = [], y = TOP + 0.005, bend = 0.13;
  for (let i = 0; i < 6; i++) half.push([X, 0.055 + (y - bend - 0.055) * i / 6, FRONT]);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI / 2; half.push([X, y - bend + Math.sin(a) * bend, FRONT - bend + Math.cos(a) * bend]); }
  for (let i = 0; i < 16; i++) { const z = (FRONT - bend) * (1 - i / 16); half.push([X, y + rise(z), z]); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI / 2, z = -Math.sin(a) * DEEP; half.push([Math.cos(a) * X, y + rise(z), z]); }
  const all = [...half.map(([x, y, z]) => [-x, y, z]), [0, y + rise(-DEEP), -DEEP], ...half.reverse()].map((p) => new V(...p)), far = [0];
  all.forEach((p, i) => { if (i) far.push(far[i - 1] + p.distanceTo(all[i - 1])); });
  return { all, far: far.map((d) => d / far.at(-1)), long: far.at(-1) };
})();
const T = new V(), S = new V(), N = new V();
const spot = (t) => { const { all, far } = WAY, i = t >= 1 ? far.length - 2 : Math.max(0, far.findIndex((d) => d > t) - 1), u = (t - far[i]) / (far[i + 1] - far[i]), p = all[i].clone().lerp(all[i + 1], u); T.subVectors(all[Math.min(all.length - 1, i + 2)], all[Math.max(0, i - 1)]).normalize(); if (p.z > 0) S.set(Math.sign(p.x), 0, 0); else S.set(p.x, 0, p.z).normalize(); N.crossVectors(T, S).normalize(); return p; };
// Something drawn along it from one place to another, `wide` to each side and `high` above and below; either may go by how far along it is, from 0 to 1.
const along = (from, to, wide, high, { many = 120, around = 16, up = 0 } = {}) => {
  const pos = [], uv = [], idx = [], of = (v, u) => (typeof v === 'function' ? v(u) : v);
  for (let i = 0; i <= many; i++) { const u = i / many, t = from + (to - from) * u, p = spot(t).addScaledVector(N, up); for (let j = 0; j <= around; j++) { const a = j / around * Math.PI * 2, c = Math.cos(a) * of(wide, u), s = Math.sin(a) * of(high, u); pos.push(p.x + S.x * c + N.x * s, p.y + S.y * c + N.y * s, p.z + S.z * c + N.z * s); uv.push(t, j / around); } }
  const w = around + 1; for (let i = 0; i < many; i++) for (let j = 0; j < around; j++) { const a = i * w + j; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
const LIGHT = [0.078, 0.056], LONG = WAY.long;
// A ring of chrome around it, round itself, `r` proud of the light at its sides and `up` above it, with its middle at `t`.
const ring = (t, w, r, up = Math.max(r, 0.0125)) => (few) => { const line = (v, r) => (u) => v - 0.006 + (r + 0.006) * Math.sin(Math.acos(Math.min(1, Math.abs(u * 2 - 1)))); return along(t - w / 2 / LONG, t + w / 2 / LONG, line(LIGHT[0], r), line(LIGHT[1], up), few ? { many: 2, around: 8 } : { many: 6, around: 30 }); };

export default function jukebox(k) {
  const outline = cut([[-0.84, FRONT], [0.84, FRONT], [0.84, -0.835], [-0.84, -0.835]], [0.05, 0.05, 0.835, 0.835]);
  const chrome = k.keep(new THREE.MeshPhysicalMaterial({ color: 0xd9d9dd, metalness: 0.92, roughness: 0.2, emissive: 0x26262a })); // a little lighter than it would be: in a dark room it had nothing to mirror
  const ivory = k.keep(new THREE.MeshPhysicalMaterial({ color: 0xf4efe2, emissive: 0xffe2b0, roughness: 0.4, clearcoat: 0.3 })); // the keys, lit from behind, and the bubbles
  k.body(outline, { top: TOP - 0.01, well: 0.65 }); k.well(); k.hub({ spindle: chrome });
  k.disc = k.disc; k.top -= 0.06; // the disc stays where it lies (it goes by the top as long as nobody says); what can be seen inside of a clear one ends below the hole, which its posts are close to
  // the rim, which the arch lies on
  k.add((few) => { const own = outline(few), at = (d, y, up = 1) => ({ pts: own.map(([x, z]) => [x * (1 - d / 0.84), z * (1 - d / 0.84)]), y: (x, z) => TOP + y + up * rise(z) }); return loft([at(0.003, -0.05, 0), at(0.003, -0.03), at(0.015, -0.018), at(0.12, -0.018), at(0.142, -0.026), at(0.158, -0.05, 0)]); }, 'body', { shadow: true });
  const strip = new Uint8Array(64 * 4).fill(255), map = k.keep(new THREE.DataTexture(strip, 64, 1)); Object.assign(map, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter });
  const lit = k.keep(new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, color: 0xb8b8b8, emissive: 0xffffff, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }));
  k.add((few) => along(0.004, 0.996, ...LIGHT, few ? { many: 48, around: 8 } : { many: 130, around: 18 }), lit, { shadow: true, mirrored: true });
  // on it a thinner one, of glass, and what bubbles in it
  const up = 0.036, B = 36;
  k.add((few) => along(0.02, 0.98, 0.03, 0.03, { up, ...(few ? { many: 48, around: 6 } : { many: 110, around: 10 }) }), k.clear({ color: 0xffe2b8, body: 0.05, edge: 0.5, env: 0.35, veil: 0.5 }), { order: 5 });
  const track = Array.from({ length: 129 }, (_, i) => { const p = spot(0.025 + i / 128 * 0.95).addScaledVector(N, up); return [p.x, p.y, p.z, S.x, S.y, S.z, N.x, N.y, N.z]; }), ball = new THREE.IcosahedronGeometry(1, 1).attributes.position, balls = Array.from({ length: B }, (_, i) => ({ at: (i * 0.618) % 1, side: i % 2, r: 0.006 + 0.006 * ((i * 0.37) % 1), a: 0.5 + 2.1 * ((i * 0.71) % 1), pace: 0.05 + 0.045 * ((i * 0.53) % 1) }));
  const foam = k.keep(new THREE.BufferGeometry()); foam.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B * ball.count * 3), 3)); foam.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array.from({ length: B }, () => [...ball.array]).flat()), 3));
  const place = () => {
    const { array } = foam.attributes.position; let o = 0;
    for (const { at, side, r, a } of balls) { const f = (side ? 1 - at / 2 : at / 2) * 128, i = Math.min(127, Math.floor(f)), u = f - i, q = track[i], w = track[i + 1], v = (n) => q[n] + (w[n] - q[n]) * u, c = Math.cos(a) * 0.018, s = Math.sin(a) * 0.018, x = v(0) + v(3) * c + v(6) * s, y = v(1) + v(4) * c + v(7) * s, z = v(2) + v(5) * c + v(8) * s; for (let j = 0; j < ball.count; j++) { array[o++] = x + ball.getX(j) * r; array[o++] = y + ball.getY(j) * r; array[o++] = z + ball.getZ(j) * r; } }
    foam.attributes.position.needsUpdate = true;
  };
  place(); foam.computeBoundingSphere(); foam.boundingSphere.radius += 0.05;
  k.add(foam, ivory);
  // chrome: shoes, a clasp at each shoulder, and a crown
  const at = (d) => d / LONG, rings = [[at(0.02), 0.045, 0.012], [at(0.062), 0.03, 0.007], ...[-1, 0, 1].map((i) => [at(0.475 + i * 0.052), i ? 0.034 : 0.044, i ? 0.008 : 0.014])];
  k.add((few) => mergeGeometries([...rings, ...rings.map(([t, ...q]) => [1 - t, ...q]), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => [0.5 + at(i * 0.043), 0.05, 0.007 - Math.abs(i) * 0.001, 0.032 - Math.abs(i) * 0.005])].map((q) => ring(...q)(few))), chrome, { shadow: true, mirrored: true });

  k.hinge({ at: [0, TOP - 0.004, -0.642], by: -1.6 }); k.pane(round(0.663), { at: [0, 0, 0.642] });
  // the front
  const red = k.keep(new THREE.MeshStandardMaterial({ color: 0x6d120c, emissive: 0xff3a16, roughness: 0.6 })), z = FRONT;
  k.box(0.68, 0.128, 0.03, chrome, { at: [0, 0.245, z - 0.007], r: 0.012 });
  k.display({ at: [0, 0.245, z + 0.0095], width: 0.63, glass: true });
  ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: [(i - 2.5) * 0.114, 0.118, z], shape: 'block', w: 0.096, h: 0.086, corner: 0.012, high: 0.02, made: ivory, sign: { colour: 0x33241a, size: 1.1 } }));
  k.box(1.36, 0.018, 0.02, chrome, { at: [0, 0.05, z] });
  for (const s of [-1, 1]) {
    k.sheet({ at: [s * 0.52, 0.19, z + 0.001], w: 0.268, h: 0.24, corner: 0.02, made: red });
    k.add(() => mergeGeometries(Array.from({ length: 7 }, (_, i) => new THREE.CapsuleGeometry(0.0125, 0.215, 3, 10).translate(s * 0.52 + (i - 3) * 0.038, 0.19, z + 0.002))), chrome, { shadow: true });
  }

  k.grille({ at: [0, 0.2, -0.8358], out: [0, 0, -1], w: 0.5, h: 0.12, slots: 0.08, hole: 0.012, gap: 0.03 });

  let time = 0; const colour = new THREE.Color();
  k.tick = (dt, { light, speed, bands }) => {
    const runs = bands.length > 0; if (runs) time += dt * light;
    if (runs && speed) { for (const b of balls) b.at = (b.at + dt * b.pace * Math.min(1, speed)) % 1; place(); }
    for (let i = 0; i < 64; i++) { const a = 1 - Math.abs(i / 63 * 2 - 1); colour.setHSL((0.955 + a * 0.225 + 0.035 * Math.sin(time * 0.5 + i * 0.1)) % 1, 1, 0.44 + 0.04 * a); strip.set([colour.r, colour.g, colour.b].map((v) => Math.round(255 * Math.max(0, v) ** (1 / 2.2))), i * 4); }
    map.needsUpdate = true; lit.emissiveIntensity = 0.12 + light * 0.5; ivory.emissiveIntensity = 0.03 + light * 0.22; red.emissiveIntensity = 0.05 + light * 0.4;
    return runs && speed > 0;
  };
}
