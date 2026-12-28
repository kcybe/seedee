// The radio in a kitchen of 1939: deep gloss, louvres around one corner, steps down the other side, a lit dial and two turned knobs.
import * as THREE from 'three';
import { inset, loft } from '../geo.js';
import { cut, oblong, round } from './kit.js';

export default function wireless(k) {
  const z = 0.82, top = 0.39, R = 0.668, right = 0.79, amber = k.paint(0xd98a1c, 'gloss'), gold = k.paint(0xd9b266, 'metal');
  k.body(cut([[-0.834, -0.8], [right, -0.8], [right, z], [-0.834, z]], [0.16, 0.12, 0.1, 0.4]), { top, under: 0.012, edge: 0.1, step: round(R) }); k.well(); k.hub();
  for (const [out, high] of [[0.827, 0.265], [0.86, 0.14]]) k.plate(cut([[0.4, -0.78], [out, -0.78], [out, z - 0.012], [0.4, z - 0.012]], [0.01, 0.12, 0.12, 0.01]), 'body', { low: 0.03, top: high, edge: 0.05 });
  k.hinge({ at: [0, top - 0.008, -R + 0.012] }); k.pane(round(R - 0.006), { at: [0, 0, R - 0.012] });
  k.turned([[0.654, 0.0085], [0.636, 0.0085], [0.6385, 0.0125], [0.645, 0.0145], [0.6515, 0.0125], [0.654, 0.0085]].reverse(), gold, { on: k.lid, at: [0, 0, R - 0.012] });

  // The louvres go around the corner, one over the other, in front of the dark: each is a strip along the body, from `path`.
  const pts = k.outline(), path = pts.filter(([x, z]) => z > 0.05 && x < -0.09).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  const strips = (sections) => {
    const pos = [], index = [];
    for (const section of sections) path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l, n = section.length, end = Math.min(1, Math.min(i, path.length - 1 - i) / 2 + 0.35);
      for (const [d, y] of section) { if (i) { const u = pos.length / 3; if (d !== section.at(-1)[0] || y !== section.at(-1)[1]) index.push(u - n, u - n + 1, u, u - n + 1, u + 1, u); } pos.push(p[0] + nx * d * end, y, p[1] + nz * d * end); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
  };
  k.add(strips([[[0.001, 0.055], [0.001, 0.302]]]), 'black');
  k.add(strips(Array.from({ length: 5 }, (_, i) => [[-0.004, -0.013], [0.012, -0.0125], [0.022, -0.008], [0.026, 0], [0.022, 0.008], [0.012, 0.0125], [-0.004, 0.013]].map(([d, y]) => [d, y + 0.082 + i * 0.0485]))), amber, { shadow: true, mirrored: true });

  // The dial: a lit card with a scale on it, the display above that, and a needle that wanders.
  const w = 0.58, h = 0.176, x = 0.34, y = 0.24, c = document.createElement('canvas'), d = c.getContext('2d'); c.width = 1160; c.height = 352;
  d.fillStyle = '#f3dfae'; d.fillRect(0, 0, 1160, 352); d.fillStyle = '#4a2a12'; d.fillRect(70, 322, 1020, 4);
  for (let i = 0; i <= 50; i++) { const long = i % 10 === 0 ? 52 : i % 5 === 0 ? 36 : 20; d.fillRect(70 + i * 20.4 - (i % 10 ? 2 : 3.5), 322 - long, i % 10 ? 4 : 7, long); }
  const map = k.keep(new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const lit = k.keep(new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: 0xffc870, emissiveMap: map, emissiveIntensity: 0 }));
  k.add(new THREE.PlaneGeometry(w, h), lit, { at: [x, y, z + 0.0015] });
  const ring = oblong(w / 2 + 0.012, h / 2 + 0.012, 0.03); k.add((few) => { const own = ring(few), up = (d, y) => ({ pts: inset(own, d), y }); return loft([up(0, -0.03), up(0, 0.004), up(0.004, 0.009), up(0.01, 0.009), up(0.0145, 0.002)]); }, gold, { at: [x, y, z], turn: [Math.PI / 2, 0, 0] });
  k.display({ at: [x, y + 0.038, z + 0.003], width: 0.52, glass: true });
  const needle = k.box(0.0055, 0.066, 0.003, k.paint(0xc4200e), { at: [x, y - 0.046, z + 0.005], r: 0.001, shadow: false, moves: true });

  const knob = (few) => { const n = few ? 24 : 160, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = 0.042 + (few ? 0 : 0.0011 * Math.cos(a * 20)); return [r * Math.cos(a), r * Math.sin(a)]; }); return loft([[0, -0.01], [0, 0.024], [0.003, 0.03], [0.01, 0.033], [0.012, 0.0325]].map(([d, y]) => ({ pts: inset(pts, d), y })), { capEnd: true }).rotateX(Math.PI / 2); };
  for (const [name, at] of [['play', 0.08], ['eject', 0.6]]) k.key(name, { at: [at, 0.09, z], shape: knob, high: 0.033, w: 0.088, made: amber, sign: { size: 1.1, colour: 0x2a1606 }, over: 'body' });
  ['prev', 'next', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: [0.2 + i * 0.0935, 0.09, z], size: 0.86 }));
  let at = 0.2;
  k.tick = (dt, { speed, light, level, bands }) => {
    lit.emissiveIntensity = light * 0.75; if (!bands.length) return false;
    at = (at + dt * speed * 0.002) % 2; const was = needle.position.x;
    needle.position.x = x + (Math.abs(1 - at) - 0.5) * 0.49 + (level - 0.5) * 0.012 * Math.min(1, level * 8); // up the scale and down again in a few minutes, and it trembles a little
    return Math.abs(needle.position.x - was) > 1e-4;
  };
}
