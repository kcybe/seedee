// For whoever plays records to others: a black slab with a wheel around the disc, a circle of light around the wheel that goes by the music, big square pads, a slider for how fast, and what it says upright at the back.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from '../geo.js';
import { oblong } from './kit.js';

const TOP = 0.26, RIM = 0.33, MARKS = 60, FINE = 5;

export default function booth(k) {
  k.body(oblong(0.86, 0.835, 0.05), { low: 0.075, top: TOP, edge: 0.012, under: 0.02, well: 0.665 }); k.disc = RIM - 0.028;
  k.well({ deep: 0.12, lens: false }); k.feet({ inside: 0.17, r: 0.085, made: 'dark' }); k.hub({ r: 0.592, deep: 0.03, made: 'rubber' });
  // the wheel, which turns with the disc: a finger finds one of its dents wherever it lands
  const dents = 30, ring = (few, r, y, deep = 0) => ({ y, pts: Array.from({ length: few ? 90 : dents * 10 }, (_, i, n = few ? 90 : dents * 10) => { const a = (i / n) * Math.PI * 2, d = r - deep * Math.max(0, Math.cos(a * dents)) ** 1.5; return [Math.cos(a) * d, Math.sin(a) * d]; }) });
  k.add((few) => loft([[0.736, TOP + 0.004], [0.738, TOP + 0.02], [0.736, RIM - 0.035, 0.004], [0.72, RIM - 0.008, 0.016], [0.712, RIM - 0.001, 0.014], [0.70, RIM], [0.66, RIM], [0.652, RIM - 0.004], [0.65, RIM - 0.012], [0.65, 0.2]].map((q) => ring(few, ...q))), k.paint(0x55585f, 'metal'), { on: k.platter, at: [0, -k.disc, 0], shadow: true });
  // the light around it
  const data = new Uint8Array(MARKS * FINE * 4).fill(255), strip = k.keep(new THREE.DataTexture(data, MARKS * FINE, 1)), glow = k.keep(new THREE.MeshStandardMaterial({ color: 0, map: strip, emissive: 0xffffff, emissiveMap: strip }));
  strip.colorSpace = THREE.SRGBColorSpace;
  k.add((few) => new THREE.RingGeometry(0.742, 0.782, few ? 72 : 144, 1).rotateX(-Math.PI / 2), 'black', { at: [0, TOP + 0.001, 0] });
  k.add((few) => { const n = few ? 72 : 144, g = new THREE.RingGeometry(0.752, 0.772, n, 1), { uv } = g.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % (n + 1)) / n, 0.5); return g.rotateX(-Math.PI / 2); }, glow, { at: [0, TOP + 0.002, 0] });
  // what it says, on a wall at the back, behind a glass that goes on where the display's own ends
  const glass = k.keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const foot = [-0.762, TOP - 0.02], head = [-0.8, 0.53], lean = Math.atan2(foot[0] - head[0], head[1] - foot[1]), out = [0, Math.sin(lean), Math.cos(lean)], wall = (y, off = 0) => [0, y + off * out[1], foot[0] - (y - foot[1]) * Math.tan(lean) + off * out[2]];
  k.add(() => { const s = new THREE.Shape([[-foot[0], foot[1]], [-head[0], head[1]], [0.8395, head[1]], [0.8395, 0.085], [-foot[0], 0.085]].map((q) => new THREE.Vector2(...q))), e = 0.01; return new THREE.ExtrudeGeometry(s, { depth: 1.716 - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2 }).translate(0, 0, -0.858 + e).rotateY(Math.PI / 2); }, 'body', { shadow: true, mirrored: true });
  for (const s of [-1, 1]) k.add(() => { const c = new THREE.Shape([[0.79, TOP - 0.02], [0.838, 0.525], [0.8, 0.527], [0.66, TOP + 0.05], [0.5, TOP - 0.004], [0.5, TOP - 0.02]].map((q) => new THREE.Vector2(...q))), e = 0.008; return new THREE.ExtrudeGeometry(c, { depth: 0.045 - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2 }).translate(0, 0, s * 0.8355 - 0.0225 + e).rotateY(Math.PI / 2); }, 'body', { shadow: true, mirrored: true });
  k.grille({ at: [0, 0.3, -0.8402], out: [0, 0, -1], w: 0.9, h: 0.2, slots: 0.1, hole: 0.012, gap: 0.032 });
  k.sheet({ at: wall(0.418, 0.001), out, w: 1.62, h: 0.18, corner: 0.015, made: glass });
  k.display({ at: wall(0.418, 0.0025), out, width: 0.9, glass: true });

  const up = [0, 1, 0], go = k.keep(new THREE.MeshStandardMaterial({ color: 0x1f8a52, emissive: 0x1fe07a, emissiveIntensity: 0.5 })), cue = k.keep(new THREE.MeshStandardMaterial({ color: 0xa85a14, emissive: 0xff8a1e, emissiveIntensity: 0.5 }));
  const pad = (name, x, z, w, h, lit, size) => { if (lit) k.plate(oblong(w / 2 + 0.012, h / 2 + 0.012, 0.022), lit, { low: TOP - 0.01, top: TOP + 0.012, at: [x, 0, z], shadow: false }); else k.plate(oblong(w / 2 + 0.008, h / 2 + 0.008, 0.016), 'black', { low: TOP - 0.01, top: TOP + 0.003, at: [x, 0, z], shadow: false }); k.key(name, { at: [x, TOP + (lit ? 0.01 : 0.002), z], out: up, shape: 'block', w, h, corner: 0.014, high: lit ? 0.022 : 0.018, made: k.paint(0x26272b), sign: { size, colour: 0xe8eaee } }); };
  pad('play', -0.755, 0.74, 0.15, 0.14, go, 1.9); pad('eject', -0.755, 0.555, 0.15, 0.14, cue, 1.7);
  pad('prev', 0.652, 0.765, 0.105, 0.09, null, 1.1); pad('next', 0.78, 0.765, 0.105, 0.09, null, 1.1); pad('shuffle', 0.652, 0.653, 0.105, 0.09, null, 1.1); pad('repeat', 0.78, 0.653, 0.105, 0.09, null, 1.1);
  // how fast
  k.slider({ at: [0.812, TOP, 0.33], out: up, long: 0.46, w: 0.07, much: 0.5, made: 'chrome' });

  k.add(() => mergeGeometries(Array.from({ length: 21 }, (_, i) => new THREE.PlaneGeometry(i % 5 ? 0.012 : 0.02, 0.0035).rotateX(-Math.PI / 2).translate(0.786 - (i % 5 ? 0.006 : 0.01), TOP + 0.001, 0.33 + (i - 10) * 0.0205))), k.player.ink, { smooth: true, fine: true });
  // for the ears
  k.knob({ at: [0.74, 0.168, 0.835], out: [0, 0, 1], r: 0.038, high: 0.022, made: k.paint(0x55585f, 'metal') });
  k.turned([[0.03, 0], [0.03, 0.005], [0.026, 0.008], [0.017, 0.008]], 'chrome', { at: [0.62, 0.168, 0.835], turn: [Math.PI / 2, 0, 0], round: 32 }); k.sheet({ at: [0.62, 0.168, 0.836], w: 0.036, corner: 0.018, made: 'black' });

  k.tick = (dt, { light, speed, bands }) => {
    const n = bands.length, { look, plate } = k.player; glass.color.set(plate); glow.color.set(look.display); glow.emissive.set(look.display);
    for (let i = 0; i < MARKS; i++) { const a = Math.abs(((i + 0.5) / MARKS + 0.25) % 1 * 2 - 1), v = n ? bands[Math.min(n - 1, Math.floor(a * n))] : 0.4, on = Math.min(1, 0.1 + light * (0.15 + v * 0.9)); for (let j = 0; j < FINE; j++) { const at = (i * FINE + j) * 4, much = j ? on : 0.02; data[at] = data[at + 1] = data[at + 2] = Math.round(255 * much ** 0.6); } }
    strip.needsUpdate = true; go.emissiveIntensity = 0.35 + light * 0.9; cue.emissiveIntensity = 0.7 - light * 0.35;
    return n > 0 && speed > 0;
  };
}
