// What one sits on.
import { Piece, V, block, cord, ellipse, lathe, leg, noise, openness, pad, piping, slab, sparing } from '../shape.js';
const { PI, sin, cos, abs, max, min, exp, hypot } = Math;
const bump = (x, w) => exp(-(x * x) / (w * w));
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));

// Lies flat: what was up in the outline goes to the back, and its thickness goes up.
const FLAT = [-PI / 2, 0, 0];
// Little draws in the leather where a cushion is sewn: across the seam, fading inwards.
const drawn = (p, k, f, much, seed) => { if (k.s > 1.7) return 0; const in_ = 1 - min(k.s, 1), along = k.i * f; return much * (k.s > 1 ? 0.15 : (0.15 + 6 * in_) * exp(-in_ * 9)) * (0.6 * sin(along * 2 * PI + 3 * noise(k.i * 9, seed, 0)) + 0.8 * noise(along * 1.3, seed, 3)); };

export function armchair() {
  const c = new Piece();
  // what light has to get past
  c.solid(1.9, 4.5, 7.9, [-3.42, 3.45, 0.05], 0.8).solid(1.9, 4.5, 7.9, [3.42, 3.45, 0.05], 0.8);
  c.solid(8.2, 6.7, 1.7, [0, 4.55, -3.55], 0.8, [-0.15, 0, 0]).solid(4.7, 1.45, 6, [0, 3.35, 0.95], 0.5).solid(4.6, 4.1, 1.2, [0, 5.75, -2.15], 0.6, [-0.2, 0, 0]).solid(5.2, 1.5, 7, [0, 1.95, 0.2], 0.1);

  // arms: an arch, long and a little fuller in front, lower towards the back
  for (const side of [-1, 1]) {
    const arch = sparing(2.05, 4.65, [0.16, 0.16, 1.0, 1.0], { c: 6, x: 2, y: 5 }, 2.15);
    const bend = (p, k) => {
      const t = p.z / 4, up = clamp((p.y + 2.3) / 4.6);
      p.y += up * (0.30 * t * t * Math.sign(t) * 0.7 + 0.07 * noise(p.z * 0.45, side * 3, 1));       // it rises a touch to the front
      p.x += side * up * up * 0.20 + 0.055 * up * noise(p.z * 0.7, p.y * 0.6, side * 5);               // leans outwards
      p.x *= 1 + 0.05 * sin(clamp((p.y + 2.3) / 3.2) * PI);
      // where the elbow lies it has given way, and the hide has drawn up in a few long folds
      const top = clamp((p.y - 1.2) / 0.9), elbow = bump(p.z - 0.6, 2.1);
      p.y -= 0.10 * top * elbow;
      for (const [z, w, d] of [[-2.2, 0.13, 0.05], [-1.65, 0.16, 0.065], [2.55, 0.14, 0.035]]) p.y -= top * d * bump(p.z - z - 0.22 * noise(p.x * 1.4, z, side) - 0.25 * p.x * side, w) * (0.6 + 0.4 * noise(p.x * 2, z, 4));
      if (k.side > 0.5) p.z += drawn(p, k, 34, 0.028, side * 7);
    };
    const mark = (p, k) => { const top = clamp((p.y - 1.0) / 1.2), front = k.side > 0; return [clamp((front ? 0.25 + 0.5 * exp(-abs(1 - min(1, k.s)) * 4) : 0.12) + 0.75 * top * (bump(p.z + 2, 1.4) * 0.9 + 0.3) + 0.2 * (1 - top) * bump(p.y + 2, 0.7)), clamp(0.95 * top * (0.35 + 0.65 * bump(p.z - 1.6, 2.4)) + (k.s > 1 && k.s < 2 && p.z > 0 ? 0.55 * top : 0))]; };
    const g = pad(arch, 7.8, { r: 0.24, rb: 0.5, crown: 0.13, back: 0.05, faces: 4, hind: 2, mids: 12, arc: 3, bend, mark, middle: [0, -0.2] });
    const seam = g.userData.seam.front, put = { at: [side * 3.42, 3.5, 0.1] };
    c.add('leather', g, put).add('cord', piping(seam, 0.062, { out: 0.6, sides: 4 }), put);
  }

  // back: a thick slab with round shoulders
  {
    const o = sparing(8.45, 6.95, [0.3, 0.3, 1.55, 1.55], { c: 6, x: 10, y: 6 }, 2.25);
    const g = pad(o, 1.9, { r: 0.85, rb: 0.6, crown: 0.10, back: 0.16, faces: 2, hind: 5, mids: 2, arc: 4, bend(p, k) {
      const up = clamp((p.y + 3.4) / 6.9);
      p.z += -0.10 * (p.x / 4) ** 2 * -1 * up + 0.05 * noise(p.x * 0.6, p.y * 0.6, 2); p.y += 0.12 * up * up * (1 - (p.x / 4.2) ** 2) + 0.05 * up * noise(p.x * 0.9, 1, 7);
      if (k.side < -0.5) p.z += drawn(p, k, 40, 0.03, 3);
    }, mark: (p, k) => { const up = clamp((p.y - 1.8) / 1.4); return [clamp(0.25 + 0.45 * up * bump(abs(p.x) - 3.2, 1.3) + (k.side < 0 ? 0.3 * exp(-abs(1 - min(1, k.s)) * 4) : 0)), clamp(0.85 * up * (k.s > 1 ? 1 : 0.4))]; } });
    const seam = g.userData.seam.back, put = { at: [0, 4.62, -3.62], turn: [-0.15, 0, 0] };
    c.add('leather', g, put).add('cord', piping(seam, 0.06, { out: 0.5, sides: 4 }), put);
  }

  // the cushion for the back: full, a little sunk where shoulders go, and gathered in the lower corners
  {
    const o = sparing(4.95, 4.5, [0.55, 0.55, 0.75, 0.75], { c: 5, x: 10, y: 9 }, 2.6);
    const g = pad(o, 1.35, { r: 0.42, crown: 0.62, back: 0.1, faces: 13, mids: 2, arc: 3, open: true, belly: 0.05, bend(p, k) {
      const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s);
      p.z += f * (0.10 * noise(p.x * 0.7, p.y * 0.7, 9) * min(1, e * 4) - 0.16 * bump(p.y - 0.7, 1.1) * bump(p.x, 1.6)) + f * drawn(p, k, 30, 0.05, 11);
      // the long soft folds that run up from the corners and across below the shoulders
      for (const [x, y, a, w, d] of [[-1.5, -1.5, 0.9, 0.17, 0.085], [1.45, -1.55, -0.85, 0.16, 0.08], [-1.0, -1.85, 0.6, 0.13, 0.06], [1.05, -1.8, -0.62, 0.14, 0.06], [0.1, -0.55, 0.05, 0.24, 0.07], [-0.5, 1.4, -0.12, 0.2, 0.045]]) { const u = (p.x - x) * cos(a) + (p.y - y) * sin(a), v = -(p.x - x) * sin(a) + (p.y - y) * cos(a) + 0.12 * noise(u * 1.5, x, y); p.z -= f * d * bump(v, w) * bump(u, 1.15) * min(1, e * 5 + 0.25); }
    }, mark: (p, k) => { const e = 1 - min(1, k.s); return [clamp(0.35 + 0.65 * exp(-e * 3.2) + 0.35 * bump(p.y + 1.4, 0.9)), clamp(0.5 * bump(k.s - 1.1, 0.35) + 0.42 * bump(p.y - 0.8, 1.3) * bump(p.x, 1.8))]; } });
    const { front } = g.userData.seam, put = { at: [0, 5.92, -2.12], turn: [-0.21, 0, 0] };
    c.add('leather', g, put).add('cord', piping(front, 0.058, { out: 0.7, sides: 4 }), put);
  }

  // the seat: a loose cushion, highest in the middle, which has been sat on
  {
    const o = sparing(4.92, 6.05, [0.5, 0.5, 0.35, 0.35], { c: 5, x: 10, y: 12 }, 2.6);
    const g = pad(o, 1.45, { r: 0.4, crown: 0.42, back: 0.05, faces: 15, mids: 2, arc: 3, open: true, belly: 0.07, bend(p, k) {
      const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s), in_ = min(1, e * 4);
      p.z += f * (0.09 * noise(p.x * 0.65 + 4, p.y * 0.65, 1) * in_ - 0.13 * bump(p.y - 0.5, 1.5) * bump(p.x - 0.15, 1.3)) + f * drawn(p, k, 34, 0.045, 17);
      for (const [x, y, a, w, d] of [[-1.7, -0.6, 1.25, 0.18, 0.07], [1.75, -0.2, -1.2, 0.17, 0.07], [-1.2, 1.5, 0.7, 0.16, 0.06], [1.3, 1.6, -0.8, 0.16, 0.055], [0.2, -1.9, 0.08, 0.2, 0.05], [-0.4, -1.45, -0.1, 0.16, 0.04]]) { const u = (p.x - x) * cos(a) + (p.y - y) * sin(a), v = -(p.x - x) * sin(a) + (p.y - y) * cos(a) + 0.14 * noise(u * 1.4, x, y); p.z -= f * d * bump(v, w) * bump(u, 1.1) * min(1, e * 5 + 0.2); }
      p.z -= 0.10 * clamp((-p.y - 1.8) / 1.4) * f; // softer in front
    }, mark: (p, k) => { const e = 1 - min(1, k.s); return [clamp(0.3 + 0.65 * exp(-e * 3.2) + 0.3 * bump(p.y, 2)), clamp(0.75 * (p.y < -2.3 ? 1 : 0.25) * bump(k.s - 1.1, 0.4) + 0.4 * bump(p.y + 0.3, 1.9) * bump(p.x, 1.7))]; } });
    const { front, back } = g.userData.seam, put = { at: [0, 3.42, 0.98], turn: FLAT };
    c.add('leather', g, put).add('cord', piping(front, 0.06, { out: 0.7, sides: 4 }), put).add('cord', piping(back, 0.06, { out: 0.7, sides: 4 }), put);
  }

  // the rail below the seat, drawn tight
  {
    const g = pad(sparing(5.1, 1.62, [0.1, 0.1, 0.12, 0.12], { c: 1, x: 16, y: 3 }), 0.9, { r: 0.2, crown: 0.10, faces: 4, mids: 1, arc: 2, open: true, bend: (p, k) => { if (k.side > 0) p.z += drawn(p, k, 26, 0.02, 23); }, mark: (p, k) => [0.25 + 0.4 * exp(-abs(1 - min(1, k.s)) * 4), 0.1] });
    c.add('leather', g, { at: [0, 1.98, 3.28] });
  }
  // underside, and a cord along the lower edge
  c.add('dark', slab(8, 0.2, 7.4, 0.05), { at: [0, 1.22, -0.1] });
  // turned feet, with a shoe of brass
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const top = [x * 3.35, 1.25, z > 0 ? 3.35 : -3.3], foot = [x * 3.55, 0, z > 0 ? 3.5 : -3.75];
    c.add('wood', leg(top, foot, 0.3, 0.17, 14, 2), { axis: 1 });
    const t = 0.78, mid = top.map((v, i) => v + (foot[i] - v) * t);
    c.add('brass', leg(mid, foot, 0.205, 0.178, 14, 1));
  }
  return c.done();
}

// Three to sit on it. Low and long, on thin steel; the cushions lie loose.
export function sofa() {
  const c = new Piece(), W = 19.2;
  c.solid(W, 2.0, 8.2, [0, 2.0, 0], 0.3).solid(W, 5.2, 1.9, [0, 4.6, -3.5], 0.6, [-0.1, 0, 0]);
  for (const x of [-1, 1]) c.solid(1.7, 4.3, 8.2, [x * 8.9, 3.3, 0], 0.5).solid(7.9, 1.5, 6.3, [x * 4.0, 3.6, 0.9], 0.5).solid(7.8, 4.0, 1.7, [x * 4.0, 6.0, -1.9], 0.7, [-0.24, 0, 0]);
  // the frame
  c.add('cloth', pad(sparing(W - 0.1, 1.7, [0.2, 0.2, 0.2, 0.2], { c: 2, x: 8, y: 1 }), 8.1, { r: 0.25, crown: 0.05, faces: 2, mids: 3, arc: 3, mark: () => [0.12, 0] }), { at: [0, 1.95, 0] });
  for (const s of [-1, 1]) {
    const g = pad(sparing(1.75, 4.5, [0.2, 0.2, 0.55, 0.55], { c: 4, x: 3, y: 4 }), 8.2, { r: 0.3, rb: 0.4, crown: 0.08, faces: 2, hind: 2, mids: 6, arc: 3, bend(p) { const up = clamp((p.y + 2.2) / 4.4); p.x += s * 0.16 * up * up + 0.04 * up * noise(p.z * 0.6, s, 4); p.y += up * 0.06 * noise(p.z * 0.5, s, 8) - up * 0.06 * bump(p.z - 0.8, 2); }, mark: (p, k) => { const up = clamp((p.y - 1.2) / 0.9); return [clamp(0.1 + 0.5 * up * bump(p.z + 1.8, 1.4) + (k.side > 0 ? 0.35 * exp(-abs(1 - min(1, k.s)) * 5) : 0)), 0.6 * up]; } });
    const put = { at: [s * 8.85, 3.4, 0] }, seam = g.userData.seam.front; c.add('cloth', g, put).add('cord', piping(seam, 0.05, { out: 0.6, sides: 4 }), put);
  }
  c.add('cloth', pad(sparing(W - 0.3, 5.4, [0.2, 0.2, 0.8, 0.8], { c: 4, x: 8, y: 3 }), 1.8, { r: 0.7, rb: 0.5, crown: 0.05, faces: 2, mids: 2, arc: 4, bend(p) { const up = clamp((p.y + 2.7) / 5.4); p.y += up * 0.06 * noise(p.x * 0.5, 2, 2); }, mark: (p) => [0.15, clamp((p.y - 1.8) / 1.2) * 0.5] }), { at: [0, 4.55, -3.35], turn: [-0.12, 0, 0] });
  for (const s of [-1, 1]) {
    const sat = s < 0 ? 1 : 0.55;
    {
      const g = pad(sparing(7.88, 6.5, [0.5, 0.5, 0.35, 0.35], { c: 4, x: 11, y: 8 }, 2.6), 1.5, { r: 0.48, crown: 0.36, back: 0.05, faces: 10, mids: 1, arc: 3, open: true, belly: 0.06, bend(p, k) {
        const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s);
        p.z += f * (0.10 * noise(p.x * 0.5 + s * 4, p.y * 0.5, 1) * min(1, e * 4) - 0.20 * sat * bump(p.y - 0.4, 1.6) * bump(p.x - s * 0.5, 1.8)) + f * drawn(p, k, 34, 0.06, 5 + s);
        for (const [x, y, a, w, d] of [[-2.6, -0.8, 1.1, 0.22, 0.09], [2.5, -0.4, -1.15, 0.2, 0.08], [-1.8, 1.7, 0.5, 0.2, 0.07], [1.9, 1.8, -0.6, 0.2, 0.06], [0.3, -2.0, 0.1, 0.24, 0.06]]) { const u = (p.x - x) * cos(a) + (p.y - y) * sin(a), v = -(p.x - x) * sin(a) + (p.y - y) * cos(a) + 0.2 * noise(u * 1.2, x, y); p.z -= f * d * bump(v, w) * bump(u, 1.4) * min(1, e * 5 + 0.2); }
      }, mark: (p, k) => [clamp(0.3 + 0.6 * exp(-(1 - min(1, k.s)) * 4)), 0.3 * bump(k.s - 1.1, 0.4)] });
      const put = { at: [s * 3.98, 3.62, 0.95], turn: FLAT }, { front, back } = g.userData.seam;
      c.add('cloth', g, put).add('cord', piping(front, 0.052, { out: 0.7, sides: 4 }), put).add('cord', piping(back, 0.052, { out: 0.7, sides: 4 }), put);
    }
    {
      const g = pad(sparing(7.8, 4.3, [0.7, 0.7, 0.85, 0.85], { c: 4, x: 11, y: 6 }, 2.5), 1.5, { r: 0.5, crown: 0.66, back: 0.1, faces: 9, mids: 1, arc: 3, open: true, belly: 0.05, bend(p, k) {
        const f = k.side > 0 ? 1 : 0, e = 1 - min(1, k.s), up = clamp((p.y + 2.1) / 4.2);
        p.z += f * (0.12 * noise(p.x * 0.55, p.y * 0.6, 6 + s) * min(1, e * 4) - 0.2 * sat * bump(p.y - 0.5, 1.1) * bump(p.x - s * 0.4, 1.8)) + f * drawn(p, k, 30, 0.07, 9 + s);
        p.y += -0.16 * up * bump(p.x - s * 0.5, 1.6) + 0.08 * up * noise(p.x * 0.7, s, 5);      // soft along the top
        for (const [x, y, a, w, d] of [[-2.6, -1.2, 0.75, 0.24, 0.11], [2.6, -1.25, -0.7, 0.24, 0.10], [0.2, -0.7, 0.04, 0.3, 0.08], [-1.9, 1.2, -0.6, 0.2, 0.07], [2.1, 1.1, 0.55, 0.2, 0.06]]) { const u = (p.x - x) * cos(a) + (p.y - y) * sin(a), v = -(p.x - x) * sin(a) + (p.y - y) * cos(a) + 0.2 * noise(u * 1.2, x, y); p.z -= f * d * bump(v, w) * bump(u, 1.4) * min(1, e * 5 + 0.2); }
      }, mark: (p, k) => [clamp(0.3 + 0.6 * exp(-(1 - min(1, k.s)) * 4)), 0.25 * bump(k.s - 1.1, 0.4)] });
      const put = { at: [s * 3.98, 6.15, -1.85], turn: [-0.24, 0, 0] }; c.add('cloth', g, put).add('cord', piping(g.userData.seam.front, 0.052, { out: 0.7, sides: 4 }), put);
    }
  }
  // a small one in another cloth, that somebody dropped into the corner
  { const g = pad(sparing(4.1, 4.1, [0.35, 0.35, 0.35, 0.35], { c: 3, x: 9 }, 2.6), 0.5, { r: 0.24, crown: 0.72, back: 0.7, faces: 7, hind: 2, mids: 1, arc: 2, bend(p, k) { const e = 1 - min(1, k.s); p.z += k.side * 0.12 * noise(p.x, p.y, 3) * min(1, e * 4) + k.side * drawn(p, k, 24, 0.09, 31); const pull = 1 - 0.07 * (1 - (p.x / 2.05) ** 2), pull2 = 1 - 0.07 * (1 - (p.y / 2.05) ** 2); p.y *= pull; p.x *= pull2; }, mark: () => [0.4, 0] });
    c.add('pillow', g, { at: [6.05, 5.95, 0.15], turn: [-0.36, -0.5, 0.12] }); }
  c.add('dark', slab(W - 1, 0.15, 7.4, 0.05), { at: [0, 1.08, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.add('metal', leg([x * 8.3, 1.2, z * 3.3], [x * 8.5, 0, z * 3.5], 0.16, 0.12, 12, 1));
  for (const x of [-1, 1]) c.add('metal', cord([[x * 8.4, 1.05, -3.3], [x * 8.4, 1.05, 3.3]], 0.09, 6, 1));
  return c.done();
}

// Three boards on two trestles, and a flat cushion on one end.
export function bench() {
  const c = new Piece();
  c.solid(12, 0.5, 3.7, [0, 4.05, 0], 0.15).solid(4.4, 0.8, 3.3, [-3.4, 4.7, 0], 0.3);
  for (const z of [-1.24, 0, 1.24]) c.add('wood', slab(12, 0.42, 1.16, 0.1), { at: [0, 4.05, z], seed: 0.21 + z * 0.3 });
  for (const x of [-1, 1]) {
    c.add('wood', slab(0.55, 0.42, 3.5, 0.09), { at: [x * 4.4, 3.64, 0], axis: 2 }); c.solid(0.5, 3.6, 0.6, [x * 4.6, 1.8, 1.4]).solid(0.5, 3.6, 0.6, [x * 4.6, 1.8, -1.4]);
    for (const z of [-1, 1]) c.add('wood', leg([x * 4.4, 3.6, z * 1.35], [x * 4.85, 0, z * 1.6], 0.27, 0.17, 14, 3), { axis: 1 });
    c.add('wood', cord([[x * 4.62, 1.55, -1.45], [x * 4.62, 1.55, 1.45]], 0.12, 10, 3), { axis: 2 });
  }
  c.add('wood', cord([[-4.6, 1.55, 0], [4.6, 1.55, 0]], 0.13, 10, 4));
  const g = pad(sparing(4.3, 3.3, [0.35, 0.35, 0.35, 0.35], { c: 4, x: 11, y: 9 }, 2.6), 0.62, { r: 0.26, crown: 0.16, back: 0, faces: 10, mids: 1, arc: 3, open: true, bend(p, k) { const f = k.side > 0 ? 1 : 0; p.z += f * drawn(p, k, 26, 0.05, 3); for (const [x, y] of [[-1.05, -0.75], [1.05, -0.75], [-1.05, 0.75], [1.05, 0.75]]) p.z -= f * 0.2 * exp(-hypot(p.x - x, p.y - y) * 3.2); }, mark: (p, k) => [clamp(0.2 + 0.5 * exp(-(1 - min(1, k.s)) * 5)), 0] });
  const seam = g.userData.seam, put = { at: [-3.45, 4.57, 0], turn: FLAT }; c.add('cloth', g, put).add('cord', piping(seam.front, 0.045, { out: 0.7, sides: 4 }), put);
  return c.done();
}

export function cushion() {
  const c = new Piece(); c.solid(5.6, 1.7, 5.6, [0, 0.95, 0], 0.9);
  const g = pad(sparing(5.9, 5.9, [1.5, 1.5, 1.5, 1.5], { c: 7, x: 6 }, 2.5), 1.7, { r: 0.7, rb: 0.7, crown: 0.34, back: 0, faces: 12, mids: 1, arc: 5, open: true, belly: 0.05, bend(p, k) {
    const f = k.side > 0 ? 1 : 0, r = hypot(p.x, p.y); p.z += f * (drawn(p, k, 36, 0.07, 2) + 0.08 * noise(p.x * 0.7, p.y * 0.7, 3)) - f * 0.55 * exp(-r * 2.4) - f * 0.05 * bump(r - 1, 0.8) * cos(Math.atan2(p.y, p.x) * 9 + 2 * noise(r, 1, 1));
  }, mark: (p, k) => [clamp(0.35 + 0.5 * exp(-(1 - min(1, k.s)) * 4) + 0.5 * exp(-hypot(p.x, p.y))), 0] });
  const seam = g.userData.seam, put = { at: [0, 0.98, 0], turn: FLAT };
  c.add('cloth', g, put).add('cord', piping(seam.front, 0.06, { out: 0.6, sides: 4 }), put).add('cloth', lathe([[0, 0.12], [0.16, 0.1], [0.24, 0.02], [0.24, -0.06]].reverse(), 12), { at: [0, 1.64, 0], mark: () => [0, 0] });
  return c.done();
}
