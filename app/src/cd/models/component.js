// The first one anybody had at home, in 1982: a low wedge of brushed metal, and a smoked window that is bent down over its front edge, with a row of fifteen lamps behind it.
import * as THREE from 'three';
import { circleLike, inset, loft, slab } from '../geo.js';
import { bent, cutEdge } from './shapes.js';
import { brushed, smooth } from './grain.js';
import { oblong } from './kit.js';

export default function component(k) {
  const x = 0.86, back = -0.76, edge = 0.665, wide = 0.665, slope = 0.08, plane = (z) => 0.252 - (z - edge) * slope; // the top slants a little, and from its edge on a lot
  const [dz, dy] = [0.747, -0.665], out = [0, dz, -dy], down = (s, off = 0) => [plane(edge) + dy * s + dz * off, edge + dz * s - dy * off], on = (at, s, off = 0) => [at, ...down(s, off)]; // so far down from there, and so far in front of it
  k.disc = 0.19;
  k.body(oblong(0.81, 0.74, 0.03), { low: 0.03, top: 0.092, under: 0.004, edge: 0.004, made: 'dark' }); k.eye({ y: 0.093 }); k.hub();

  // Every ring is a rectangle, from the back to where the front is at that height.
  const wedge = (few) => {
    const rect = (d, z) => slab(x - d, (z - back) / 2 - d, 0.012, 2, ...(few ? [12, 2] : [40, 6])).map(([a, b]) => [a, b + (z + back) / 2]), ring = (d, z, y) => ({ pts: rect(d, z), y }), top = (d) => ring(d, edge, (_, z) => plane(z)), hole = (y) => { const pts = circleLike(rect(0.02, edge), 0.646); return { pts, y }; }, [low, foot] = down(0.25);
    const g = loft([ring(0.02, foot - 0.01, low - 0.03), ring(0.002, foot, low - 0.03), ring(0, foot, low - 0.027), ring(0, foot, low - 0.006), ring(0, foot - 0.0015, low - 0.002), ring(0, down(0.244)[1], low + 0.004), ring(0, down(0.225)[1], low + 0.016), ring(0, down(0.02)[1], (_, z) => plane(z) - 0.0135), ring(0, down(0.005)[1], (_, z) => plane(z) - 0.0035), ring(0.0012, edge + 0.001, (_, z) => plane(z) - 0.001), top(0.004), top(0.02), hole((_, z) => plane(z)), hole((_, z) => plane(z) - 0.02)]);
    // its sides are of what the body is made of, and what one looks down on is the deck
    const { position: p } = g.attributes, i = [...g.index.array], sides = [], face = [], front = [], [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let n = 0; n < i.length; n += 3) { [a, b, c].forEach((v, m) => v.fromBufferAttribute(p, i[n + m])); b.sub(a); c.sub(a); a.crossVectors(b, c).normalize(); (a.y < 0.3 && a.z < 0.6 ? sides : a.z > 0.4 ? front : face).push(i[n], i[n + 1], i[n + 2]); }
    g.setIndex([...sides, ...face, ...front]); g.addGroup(0, sides.length, 0); g.addGroup(sides.length, face.length, 1); g.addGroup(sides.length + face.length, front.length, 2);
    return g;
  };
  const shell = k.add(wedge, ['body', 'deck', 'deck'], { shadow: true, mirrored: true });
  // what is under the window is black, and so is what is behind it in front
  const night = k.paint(0x17181a, 'matte'), strip = 0.112;
  k.add((few) => { const pts = slab(wide - 0.004, 0.677, 0.004, 2, ...(few ? [12, 2] : [40, 4])).map(([a, b]) => [a, b - 0.014]), at = (r, y) => ({ pts: circleLike(pts, r), y }), up = (d) => (_, z) => plane(z) + d; return loft([{ pts, y: up(-0.004) }, { pts, y: up(0.002) }, { pts: inset(pts, 0.006), y: up(0.0021) }, at(0.65, up(0.0021)), at(0.6425, up(0.002)), at(0.642, up(0)), at(0.642, up(-0.01)), at(0.642, 0.105), at(0.64, 0.094), at(0.63, 0.0925), at(0.4, 0.0925)], { capEnd: true }); }, night);
  k.box(2 * wide - 0.008, strip, 0.006, night, { at: on(0, strip / 2 + 0.001, -0.0005), out, r: 0.001, shadow: false });

  // the window
  const hinge = [0, plane(back + 0.07) + 0.003, back + 0.07];
  // It goes back a little while it comes up, or its bent edge would meet the case that stands open in front
  k.hinge({ at: hinge, open: (much) => { const up = much * 1.74, t = Math.min(1, up / 0.28); k.lid.rotation.x = -up; k.lid.position.z = hinge[2] - 0.08 * t * t * (3 - 2 * t); } });
  const own = ([, y, z], up = 0.016) => [z - hinge[2], y - hinge[1] + up], { sheet, edges } = bent([[0, 0.013], own(on(0, 0), 0.016), own(on(0, strip + 0.004, 0.012), 0)], { half: wide, thick: 0.01, r: 0.03 });
  k.add(sheet, k.clear({ color: 0x24262b, body: 0.11, edge: 0.5, env: 0.3, veil: 0.1 }), { on: k.lid, order: 5 }); k.add(edges, cutEdge(k, 0x9a9da4, 0.55), { on: k.lid, order: 6, smooth: true });

  // a lamp for every song there has been on this disc, up to the one that plays. Discs with more than fifteen begin again
  const LAMPS = 15, lit = new Uint8Array(LAMPS * 4), lamps = k.keep(new THREE.DataTexture(lit, LAMPS, 1)), { display } = k.player; lamps.colorSpace = THREE.SRGBColorSpace;
  const row = new THREE.BufferGeometry(), pos = [], uv = []; for (let i = 0; i < LAMPS; i++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { pos.push(i * 0.037 + a * 0.027, b * 0.015, 0); uv.push((i + 0.5) / LAMPS, 0.5); }
  row.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); row.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); row.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 2)), 3));
  k.add(row, k.keep(new THREE.MeshBasicMaterial({ map: lamps, color: 0xff7038, toneMapped: false })), { at: on(0.075, 0.05, 0.0045), out });
  let shown = null;
  const light = (n) => { if (n === shown) return false; shown = n; for (let i = 0; i < LAMPS; i++) lit.fill(i < n - 1 ? 200 : i === n - 1 ? 255 : 105, i * 4, i * 4 + 4); return lamps.needsUpdate = true; };
  light(0); k.tick = () => { const n = display.mode === 'track' ? parseInt(display.text) || 0 : 0; return light(n && ((n - 1) % LAMPS) + 1); };

  k.display({ at: on(-0.34, 0.056, 0.0045), out, width: 0.58, glass: true });
  for (const [at, w] of [[-0.61, 0.1], [0.105, 0.22], [0.455, 0.38]]) k.sheet({ at: on(at, 0.18, 0.0008), out, w: w + 0.024, h: 0.086, corner: 0.01, made: night }); // each group in a hollow of its own
  for (const [name, at, w = 0.104] of [['eject', -0.61], ['shuffle', 0.049], ['repeat', 0.161], ['prev', 0.319], ['play', 0.455, 0.148], ['next', 0.591]]) k.key(name, { at: on(at, 0.18), out, shape: 'block', w, h: 0.062, corner: 0.006, high: 0.012, over: 'dark' });
  for (const s of [-1, 1]) k.grille({ at: [s * 0.765, plane(-0.36) + 0.0012, -0.36], out: [0, 1, slope], w: 0.13, h: 0.6, slots: 0.1, hole: 0.008, gap: 0.026, within: (u, v) => Math.abs(u) < 0.01 });
  // so much light falls on what slants to the front that metal would be white there: that is of a darker one
  let front; k.dress = () => {
    const body = k.made('body'), deck = k.made('deck'); if (front) { k.own.delete(front); front.dispose(); front = null; }
    if (deck.metalness === 1 && deck.color.r > 0.3) { front = k.keep(smooth(deck)); front.color.multiplyScalar(deck === body ? 0.3 : 0.17); front.roughness = 0.42; shell.material = [body, deck, front]; }
    brushed(k, body, deck, front ?? deck);
  };
}
