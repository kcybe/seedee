// Glowing glass: a heavy chassis with a thick front, four valves in cages of brass along its back, and the disc in a thick ring
// of glass. The filaments come up slowly when it plays, and breathe a little with the bass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { circleLike, inset, loft } from '../geo.js';
import { oblong, round } from './kit.js';

const SPOTS = [[-0.712, -0.7, 1.08], [0.712, -0.7, 1.08], [-0.25, -0.742, 0.78], [0.25, -0.742, 0.78]]; // two big ones at the corners, two smaller ones between them
export default function valve(k) {
  const low = 0.05, top = 0.235, z = 0.8, R = 0.685, brass = k.paint(0xd2a050, 'metal'), glass = k.clear({ color: 0xffffff, body: 0.02, edge: 0.42, env: 0.3 });
  k.body(oblong(0.835, z, 0.03, 2), { low, top, under: 0.008, edge: 0.018 }); k.well(); k.hub();
  k.feet({ r: 0.085, inside: 0.15, made: brass });
  // the front: a thick plate with wide bevels, a little higher and wider than what it is on
  const f = 0.8425, half = 0.86, tall = 0.11, mid = 0.147;
  k.add((few) => { const own = oblong(half, tall, 0.012, 2)(few); return loft([[0.004, -0.045], [0, -0.042], [0, -0.019], [0.0015, -0.0175], [0.0165, -0.0015], [0.018, 0], [0.024, 0]].map(([d, y]) => ({ pts: inset(own, d), y })), { capStart: true, capEnd: true }).rotateX(Math.PI / 2); }, 'deck', { at: [0, mid, f], shadow: true, mirrored: true });
  k.display({ at: [-0.49, mid, f + 0.0015], width: 0.52, glass: true });
  const lathe = (pts, more) => (few) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), few ? 16 : 44).rotateX(more ?? 0);
  k.add(lathe([[0.094, 0], [0.094, 0.004], [0.088, 0.007], [0.084, 0.004]], Math.PI / 2), brass, { at: [0, mid, f], smooth: true });
  k.key('play', { at: [0, mid, f], shape: lathe([[0.08, -0.01], [0.08, 0.006], [0.074, 0.008], [0.074, 0.014], [0.068, 0.018], [0, 0.0155]], Math.PI / 2), w: 0.15, high: 0.0165, sign: { size: 1.5 } });
  ['prev', 'next', 'eject', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: [0.245 + i * 0.122, mid, f], ring: false }));
  k.add((few) => mergeGeometries([0, 1, 2, 3, 4].map((i) => lathe([[0.05, 0], [0.05, 0.003], [0.046, 0.005], [0.041, 0.003]], Math.PI / 2)(few).translate(0.245 + i * 0.122, mid, f))), brass, { smooth: true });
  // the disc lies open in a thick ring of glass; the light goes through it and comes out where it was polished
  const ring = (rings) => (few) => { const pts = round(R)(few); return loft(rings.map(([r, y]) => ({ pts: circleLike(pts, r), y: top + y }))); }, edge = k.keep(new THREE.MeshBasicMaterial({ color: 0xffa552, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  k.add(ring([[R, 0.001], [R, 0.04], [R - 0.008, 0.048], [0.653, 0.048], [0.645, 0.04], [0.645, 0]]), glass, { order: 5 });
  k.add(ring([[R + 0.0008, 0.002], [R + 0.0008, 0.041]]), edge, { order: 5.1, smooth: true }); k.add(ring([[0.6442, 0.041], [0.6442, 0]]), edge, { order: 4.9, smooth: true });
  // the valves
  const all = (one) => (few) => { const g = one(few); return mergeGeometries(SPOTS.map(([x, z, s]) => g.clone().scale(s, s, s).translate(x, top, z))); }, r = 0.082, high = 0.33;
  k.add(all(lathe([[0.122, 0], [0.122, 0.01], [0.116, 0.016], [0.092, 0.016], [0.088, 0.03], [0.07, 0.034], [0, 0.034]])), brass, { shadow: true });
  k.add(all(lathe([[0.05, 0.034], [0.05, 0.06], [0.062, 0.066], [0.062, 0.07], [0.022, 0.07]])), 'dark');
  const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return k.keep(new THREE.CanvasTexture(c)); };
  // the plate around the filament: it glows through its slots, and more at its ends
  const slots = picture(256, 64, (g) => { const s = g.createLinearGradient(0, 0, 0, 64); for (const [t, a] of [[0, 0.9], [0.3, 0.22], [0.6, 0.18], [1, 1]]) s.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64); g.fillStyle = s; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 11, 9, 10, 46); });
  const plate = k.keep(new THREE.MeshStandardMaterial({ color: 0x3a3b40, metalness: 0.7, roughness: 0.5, emissive: 0xff8126, emissiveMap: slots, emissiveIntensity: 0 }));
  k.add(all(lathe([[0.054, 0.08], [0.054, 0.215]])), plate);
  k.add(all(lathe([[0, 0.212], [0.066, 0.213], [0.068, 0.217], [0.066, 0.221], [0, 0.222]])), 'dark');
  k.add(all(lathe([[r * 0.955, 0.24], [r * 0.905, 0.256], [r * 0.67, 0.2875], [r * 0.34, 0.3085], [0, 0.316]])), 'chrome'); // the mirror inside its top, by which one knows a valve
  k.add(all(lathe([[r * 0.8, 0.032], [r, 0.06], [r, 0.22], [r * 0.93, 0.255], [r * 0.7, 0.288], [r * 0.36, 0.31], [r * 0.16, 0.318], [r * 0.1, high], [0, high + 0.003]])), glass, { order: 5.2 });
  const cage = (few) => mergeGeometries([new THREE.TorusGeometry(0.112, 0.0065, few ? 4 : 8, few ? 16 : 44).rotateX(Math.PI / 2).translate(0, 0.215, 0), ...[0.5, 2.6, 4.7].map((t) => new THREE.CylinderGeometry(0.0065, 0.0065, 0.22, few ? 4 : 10).translate(Math.cos(t) * 0.112, 0.12, Math.sin(t) * 0.112))]);
  k.add(all(cage), brass, { shadow: true });
  // what glows: the light in the glass and the light on the chassis
  const dot = picture(64, 64, (g) => { const s = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.35, 0.45], [0.7, 0.1], [1, 0]]) s.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = s; g.fillRect(0, 0, 64, 64); });
  const halo = k.keep(new THREE.MeshBasicMaterial({ map: dot, color: 0xff8a2c, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false }));
  // `fine`, since it is only light: nothing touches it. On the chassis it ends where that ends, or it would lie on nothing.
  k.add(() => mergeGeometries(SPOTS.map(([x, z, s]) => {
    const wide = 0.52 * s, g = new THREE.PlaneGeometry(wide, wide).rotateX(-Math.PI / 2).translate(x, top + 0.0012, z), { position: p, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) { const u = Math.max(-0.825, Math.min(0.825, p.getX(i))), w = Math.max(-0.79, p.getZ(i)); uv.setXY(i, uv.getX(i) + (u - p.getX(i)) / wide, uv.getY(i) - (w - p.getZ(i)) / wide); p.setX(i, u); p.setZ(i, w); }
    return g;
  })), halo, { order: 3, fine: true });
  k.add(all(() => new THREE.PlaneGeometry(0.272, 0.42).rotateX(-0.3).translate(0, 0.15, 0.02)), halo, { order: 5.4, fine: true });
  const grey = plate.color.clone(), red = new THREE.Color(0xc05a1c); let warm, was = -1, dark = 1;
  k.dress = ({ room }) => { dark = 1 - 0.75 * new THREE.Color(room).getHSL({}).l; was = -1; }; // in a light room one sees less of it
  k.tick = (dt, { light, bands }) => {
    warm = warm === undefined ? light : warm + (light - warm) * Math.min(1, dt * 1.4); const much = warm * (0.88 + 0.24 * (bands[0] ?? 0.5));
    if (Math.abs(much - was) < 0.004) return false;
    was = much; plate.color.copy(grey).lerp(red, much); plate.emissiveIntensity = 1.3 * much; halo.opacity = 0.6 * much * dark; edge.opacity = 0.08 + 0.6 * much * dark; return true;
  };
}
