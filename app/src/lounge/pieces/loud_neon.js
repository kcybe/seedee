// Neon: for whoever lives at night, plays, and makes noise of their own.
import * as THREE from 'three';
import { Piece, V, cord, ellipse, lathe, leg, noise, pad, piping, rounded } from '../shape.js';
import { FLAT, board, bow, brick, bump, clamp, drawn, inked, limb, panel, sawn, spread, tipped } from './loud_kit.js';
const { PI, sin, cos, abs, max, min, exp, hypot, atan2 } = Math;
const plain = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------- the machine ----------
export const GAME = { w: 5.2, h: 12.4, y: 11.2 }; // the sheet that screen and sign are cut from, and where its middle is
export function arcade() {
  const c = inked(new Piece(), 'body', { dark: '#131317', metal: '#8f9095' }), W = 6.3, w = W - 0.7;
  const side = [[-3.3, 0.25, 0.1], [2.7, 0.25, 0.1], [2.95, 6.3, 0.5], [3.95, 7.0, 0.35], [3.75, 8.15, 0.3], [1.75, 8.85, 0.4], [0.55, 13.5, 0.5], [2.35, 14.5, 0.35], [2.2, 17.0, 0.5], [-2.6, 17.2, 0.7], [-3.3, 14.6, 1.0]];
  c.solid(w, 6.4, 5.6, [0, 3.4, -0.3]).solid(w, 1.3, 3.4, [0, 7.3, 1.6]).solid(w, 9, 3.2, [0, 12, -1.7]).solid(w, 2.6, 4.6, [0, 15.8, -0.4]);
  for (const s of [-1, 1]) {
    c.solid(0.35, 17, 5, [s * (W / 2 - 0.17), 8.6, -0.4]);
    const shape = sawn(side); c.add('side', board(shape, 0.36, { edge: 0.03, curve: 3 }), { at: [s * (W / 2 - 0.18), 0, 0], turn: [0, -PI / 2, 0] });
    const line = shape.getPoints(3).slice(0, -1).map((p) => [p.x, p.y]); c.add('trim', bow(line.filter((p, i) => !i || hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.02), 0.13, { closed: true, m: 5 }), { at: [s * (W / 2 - 0.18), 0, 0], turn: [0, -PI / 2, 0] });
    // stripes that go up the side
    for (const [k, slot] of [[0, 'trim'], [1, 'two'], [2, 'trim']]) c.add(slot, new THREE.ShapeGeometry(sawn([[-3.2, 1.6 + k * 1.05, 0.02], [-0.6 + k * 0.1, 5.2 + k * 0.85, 0.7], [2.6, 5.2 + k * 0.85, 0.02], [2.63, 4.72 + k * 0.85, 0.02], [-0.42 + k * 0.1, 4.72 + k * 0.85, 0.7], [-3.2, 0.95 + k * 1.05, 0.02]].map(([z, y, r]) => [z * -s, y, r]), 0), 4), { at: [s * (W / 2 + 0.012), 0, 0], turn: [0, s * PI / 2, 0] });
  }
  // the front, with the door the coins go behind
  c.add('dark', brick(w, 5.9, 0.3, 0.04), { at: [0, 3.35, 2.45] }).add('dark', brick(w, 0.9, 0.3, 0.04), { at: [0, 0.6, 2.2] });
  c.add('metal', brick(2.9, 3.0, 0.14, 0.08), { at: [0, 3.0, 2.63] }).add('dark', brick(2.6, 2.7, 0.14, 0.05), { at: [0, 3.0, 2.66] });
  for (const x of [-0.62, 0.62]) { c.add('metal', brick(0.78, 1.15, 0.12, 0.07), { at: [x, 3.45, 2.74] }).add('dark', brick(0.09, 0.62, 0.06, 0.02), { at: [x, 3.55, 2.8] }).add('trim', brick(0.5, 0.2, 0.08, 0.03), { at: [x, 3.08, 2.8] }).add('metal', brick(0.7, 0.62, 0.1, 0.07), { at: [x, 2.2, 2.74] }).add('dark', brick(0.48, 0.4, 0.06, 0.05), { at: [x, 2.18, 2.79] }); }
  // the deck to play at
  const slope = atan2(8.75 - 8.05, 2.0), on = (x, z, up = 0) => [x, 8.38 + up * cos(slope) - z * sin(slope), 2.75 + z * cos(slope) + up * sin(slope)], put = (x, z, up) => ({ at: on(x, z, up), turn: [slope, 0, 0] });
  c.add('dark', brick(w, 0.2, 2.25, 0.05), put(0, 0, -0.1)).add('dark', brick(w, 1.6, 0.25, 0.05), { at: [0, 7.35, 3.62], turn: [-0.16, 0, 0] }).add('dark', brick(w, 0.25, 1.1, 0.05), { at: [0, 6.6, 3.2], turn: [0.62, 0, 0] });
  for (const x of [-1.95, 0.75]) {
    c.add('metal', lathe([[0, 0], [0.42, 0], [0.42, 0.03], [0.3, 0.05], [0, 0.05]], 16), put(x, 0.1, 0.01)).add('metal', cord([on(x, 0.1, 0), on(x + 0.05, 0.02, 0.85)], 0.075, 6, 1)).add('trim', new THREE.SphereGeometry(0.27, 10, 6), { at: on(x + 0.055, 0.0, 0.98) });
    for (let i = 0; i < 6; i++) { const bx = x + 0.75 + (i % 3) * 0.5, bz = (i < 3 ? -0.2 : 0.32) - (i % 3 === 1 ? 0.1 : 0) + 0.02; c.add('metal', lathe([[0.21, 0], [0.21, 0.04], [0.16, 0.06]], 9), put(bx, bz, 0)).add(i < 3 ? 'trim' : 'two', lathe([[0.155, 0], [0.155, 0.1], [0, 0.125]], 9), put(bx, bz, 0.02)); }
  }
  for (const x of [-0.45, 0.45]) c.add('two', lathe([[0, 0], [0.13, 0], [0.13, 0.06], [0, 0.07]].slice(1), 9), put(x - 0.1, -0.72, 0));
  // the screen, deep in its frame; then the speaker, and the sign with its light
  const tilt = -atan2(1.2, 4.65), sy = 11.15, sz = 0.72;
  c.add('dark', brick(w, 5.0, 0.2, 0.02), { at: [0, sy, sz - 0.62], turn: [tilt, 0, 0] });
  for (const s of [-1, 1]) c.add('dark', brick(0.72, 4.75, 0.5, 0.1), { at: [s * (w / 2 - 0.34), sy, sz - 0.28], turn: [tilt, s * -0.35, 0] });
  for (const s of [-1, 1]) c.add('dark', brick(w, 0.6, 0.5, 0.1), { at: [0, sy + s * 2.15 * cos(tilt), sz - 0.28 + s * 2.15 * sin(tilt)], turn: [tilt + s * 0.4, 0, 0] });
  c.add('screen', pad(rounded(4.5, 3.9, [0.35, 0.35, 0.35, 0.35], 40), 0.1, { r: 0.04, crown: 0.16, faces: 5, mids: 1, arc: 1, open: true }), { at: [0, sy, sz - 0.46], turn: [tilt, 0, 0] });
  c.add('dark', brick(w, 0.2, 2.2, 0.03), { at: [0, 13.95, 1.25], turn: [-0.5, 0, 0] });
  for (const x of [-1.5, 1.5]) for (let i = 0; i < 4; i++) c.add('metal', brick(1.5, 0.05, 0.05, 0.02), { at: [x, 13.72 + i * 0.1, 0.92 + i * 0.19], turn: [-0.5, 0, 0] });
  c.add('screen', plain(w, 2.05, 0.1), { at: [0, 15.75, 2.12], turn: [-0.06, 0, 0] });
  for (const y of [14.65, 16.85]) c.add('metal', brick(w, 0.14, 0.2, 0.03), { at: [0, y, 2.18 - (y - 15.75) * 0.06] });
  c.add('dark', brick(w, 0.2, 4.7, 0.03), { at: [0, 17.0, -0.25], turn: [0.04, 0, 0] }).add('dark', brick(w, 14.4, 0.2, 0.03), { at: [0, 7.6, -3.1] }).add('dark', brick(w, 2.7, 0.2, 0.03), { at: [0, 15.7, -2.85], turn: [0.26, 0, 0] });
  const out = c.done(); spread(out.screen, GAME.w, GAME.h, 0, GAME.y); return out;
}

// ---------- signs; what is drawn is also what they throw on the wall ----------
const round = (x, y, a, b, from = 0, to = 2 * PI, n = 40, lean = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = from + (i / n) * (to - from), X = a * cos(t), Y = b * sin(t); return [x + X * cos(lean) - Y * sin(lean), y + X * sin(lean) + Y * cos(lean)]; });
const heart = (k, up = 0) => Array.from({ length: 65 }, (_, i) => { const t = PI + 0.06 + (i / 64) * (2 * PI - 0.12); return [k * 16 * sin(t) ** 3 / 16, up + k * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 16]; });
// Straight pieces with the corners bent as glass is bent.
const bentAt = (pts, r = 0.22) => { const out = []; pts.forEach((p, i) => { const a = pts[i - 1], b = pts[i + 1]; if (!a || !b) return void out.push(p); const to = (o) => { const l = hypot(o[0] - p[0], o[1] - p[1]), k = min(r, l / 2) / l; return [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k]; }, f = to(a), t = to(b); for (let j = 0; j <= 4; j++) { const u = j / 4; out.push([(1 - u) ** 2 * f[0] + 2 * u * (1 - u) * p[0] + u * u * t[0], (1 - u) ** 2 * f[1] + 2 * u * (1 - u) * p[1] + u * u * t[1]]); } }); return out; };
// Each: the lines in its own colour, those in the second, and how big it is.
export const SIGNS = {
  note: { size: [5.2, 5.8], one: [round(-1.35, -1.75, 0.72, 0.5, 0.35, 2 * PI + 0.1, 30, 0.35), round(1.35, -1.25, 0.72, 0.5, 0.35, 2 * PI + 0.1, 30, 0.35), bentAt([[-0.66, -1.5], [-0.66, 1.75], [2.04, 2.3], [2.04, -1.0]], 0.3)], two: [[[-0.4, 1.12], [1.78, 1.56]]] },
  heart: { size: [5.4, 5.2], one: [heart(2.2, 0.15)], two: [heart(1.55, 0.2).slice(6, 30)] },
  disc: { size: [5.6, 5.6], one: [round(0, 0, 2.35, 2.35, 0.12, 2 * PI - 0.02, 52), round(0, 0, 0.42, 0.42, 0.3, 2 * PI, 22)], two: [round(0, 0, 1.75, 1.75, 0.35, 1.2, 14), round(0, 0, 1.25, 1.25, 0.35, 1.2, 12), round(0, 0, 1.75, 1.75, PI + 0.35, PI + 1.2, 14), round(0, 0, 1.25, 1.25, PI + 0.35, PI + 1.2, 12)] },
  bolt: { size: [4.0, 6.2], one: [bentAt([[0.5, 2.6], [-1.35, -0.25], [-0.15, -0.25], [-0.75, -2.65], [1.45, 0.65], [0.2, 0.65], [1.25, 2.6], [0.62, 2.6]], 0.16)], two: [] },
};
const sign = (kind) => () => {
  const c = new Piece({ ground: false }), { one, two, size: [w, h] } = SIGNS[kind], z = 0.52;
  for (const [lines, slot] of [[one, 'bulb'], [two, 'shade']]) for (const l of lines) {
    c.add(slot, bow(l, 0.088, { m: 7, z }));
    // where a tube ends it is painted black and goes back to the wall; in between it is held by clips
    const ends = [[l[0], l[1]], [l.at(-1), l.at(-2)]]; for (const [p, q] of ends) { const d = hypot(q[0] - p[0], q[1] - p[1]), k = 0.16 / d; c.add('dark', cord([[p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, z], [p[0], p[1], z], [p[0], p[1], 0.02]], 0.1, 6, 6)); }
    if (l.length > 24) for (const t of kind === 'bolt' ? [] : [0.27, 0.5, 0.76]) { const p = l[Math.round(l.length * t)]; c.add('metal', cord([[p[0], p[1], 0], [p[0], p[1], z - 0.06]], 0.035, 5, 1)).add('metal', new THREE.TorusGeometry(0.1, 0.022, 4, 8), { at: [p[0], p[1], z] }); }
  }
  // the flex, down to a little box
  c.add('dark', brick(1.2, 0.34, 0.26, 0.06), { at: [0, -h / 2 + 0.05, 0.14] }).add('dark', cord([[0.4, -h / 2 + 0.05, 0.1], [0.9, -h / 2 - 0.2, 0.06], [1.1, -h / 2 - 0.55, 0.04]], 0.03, 4, 8));
  c.add('fringe', new THREE.PlaneGeometry(w * 2.2, h * 2.2), { at: [0, 0, 0.012] });
  const out = c.done(); spread(out.fringe, w * 2.2, h * 2.2); return out;
};
export const note = sign('note'), love = sign('heart'), disc = sign('disc'), bolt = sign('bolt');

// Three bars of light on one foot, as high as each likes.
export const BARS = { high: 14 };
export function lightbars() {
  const c = new Piece(); c.solid(3.4, 0.4, 2, [0, 0.2, 0], 0.15);
  c.add('dark', brick(3.6, 0.34, 2.0, 0.12), { at: [0, 0.17, 0] });
  for (const [x, z, h] of [[-1.05, 0.12, 11.2], [0.05, -0.2, 13.8], [1.1, 0.2, 8.6]]) {
    c.solid(0.4, h, 0.4, [x, h / 2, z - 0.1]);
    c.add('metal', brick(0.52, h, 0.2, 0.05), { at: [x, 0.3 + h / 2, z - 0.16] }).add('bulb', lathe([[0, 0.45], [0.2, 0.45], ...Array.from({ length: 10 }, (_, i) => [0.2, 0.5 + (h - 0.5) * (i / 9)]), [0.17, h + 0.12], [0.1, h + 0.19], [0, h + 0.21]], 14), { at: [x, 0, z + 0.03] });
    c.add('metal', brick(0.56, 0.3, 0.5, 0.05), { at: [x, 0.42, z] });
  }
  c.add('dark', cord([[1.5, 0.1, -0.9], [2.0, 0.06, -1.3], [1.4, 0.05, -1.9]], 0.05, 5, 10));
  const out = c.done(); spread(out.bulb, 4, BARS.high, 0, BARS.high / 2); return out;
}

// ---------- to sit on ----------
export function gamingchair() {
  const c = new Piece();
  c.solid(5.2, 1.4, 5.4, [0, 5.0, 0.4], 0.5).solid(5.6, 8.4, 1.3, [0, 9.8, -2.75], 0.6, [-0.2, 0, 0]).solid(2, 1, 2, [0, 3.7, 0], 0.4);
  // five legs on castors
  c.add('metal', lathe([[0, 1.0], [0.62, 1.0], [0.66, 1.1], [0.62, 1.5], [0.4, 1.62], [0.36, 2.9], [0.2, 2.95], [0.2, 4.1]], 24));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * PI + 0.3, x = cos(a), z = sin(a); c.add('dark', leg([x * 0.4, 1.32, z * 0.4], [x * 3.2, 0.95, z * 3.2], 0.36, 0.2, 10, 1)).add('metal', cord([[x * 3.1, 0.9, z * 3.1], [x * 3.1, 0.5, z * 3.1]], 0.08, 6, 1));
    for (const s of [-1, 1]) c.add('dark', lathe([[0, 0.1], [0.28, 0.09], [0.36, 0], [0.28, -0.09], [0, -0.1]].reverse(), 14), { at: [x * 3.1 - s * z * 0.17, 0.37, z * 3.1 + s * x * 0.17], turn: [PI / 2, 0, a] });
  }
  c.add('dark', brick(2.6, 0.35, 3.0, 0.1), { at: [0, 4.15, 0.1] });
  // the seat: a middle to sit on, and walls beside it
  c.add('one', pad(rounded(6.0, 6.0, [1.0, 1.0, 1.1, 1.1], 80, 2.4), 1.3, { r: 0.5, crown: 0, back: 0, open: true, faces: 9, mids: 1, arc: 4, bend(p, k) { const e = clamp((abs(p.x) - 1.7) / 1.2); p.z += (k.side > 0 ? 1 : 0) * (0.62 * e * e * (3 - 2 * e) + drawn(k, 34, 0.03, 2)); p.z -= (k.side > 0 ? 1 : 0) * 0.25 * clamp((-p.y - 1.9) / 1.1); }, mark: (p, k) => [clamp(0.1 + 0.6 * exp(-(1 - min(1, k.s)) * 5)), clamp(0.5 * bump(k.s - 1.1, 0.4) + 0.4 * clamp((abs(p.x) - 2.2) * 2))] }), { at: [0, 4.92, 0.45], turn: FLAT });
  const press = (y, by) => { const q = abs(((y / by) % 1 + 1.5) % 1 - 0.5) * by; return 0.11 * bump(q, 0.09); };
  c.add('two', panel(5.3, () => 1.62, (x, y, e) => 0.12 + e * (0.10 * (1 - (x / 1.7) ** 2) - press(y + 0.1, 0.9)), { ny: 42, nx: 8 }), { at: [0, 5.6, 0.5], turn: FLAT });
  // the back, cut like a shield: wide where the shoulders are, narrow at the neck
  const half = [[0, -4.2], [1.9, -4.15], [2.65, -3.5], [2.55, -1.6], [2.75, -0.2], [3.35, 1.0], [3.3, 2.0], [2.35, 2.75], [1.95, 3.5], [1.7, 4.2], [0.9, 4.6]], curve = new THREE.CatmullRomCurve3([...half, [0, 4.65], ...half.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => V(x, y, 0)), true), o = curve.getSpacedPoints(88).slice(0, 88).map((p) => [p.x, p.y]);
  const put = { at: [0, 9.75, -2.6], turn: [-0.2, 0, 0] }, wings = (p) => 0.095 * p.x * p.x * clamp(1.1 - abs(p.y - 0.8) / 7);
  const g = pad(o, 1.15, { r: 0.42, rb: 0.5, crown: 0, back: 0.1, faces: 7, mids: 1, arc: 3, bend(p, k) { p.z += wings(p) + (k.side > 0 ? drawn(k, 40, 0.03, 8) : 0); }, mark: (p, k) => [clamp(0.1 + 0.55 * exp(-(1 - min(1, k.s)) * 6)), clamp(0.55 * bump(k.s - 1.1, 0.4))] });
  c.add('cord', piping(g.userData.seam.front, 0.06, { out: 0.4, sides: 4 }), put).add('one', g, put);
  const broad = new THREE.SplineCurve([[0, 1.3], [0.12, 1.42], [0.35, 1.5], [0.6, 1.62], [0.8, 1.9], [0.93, 1.75], [1, 1.35]].map((q) => new THREE.Vector2(...q))), widths = broad.getPoints(60), wide = (v) => { let i = 1; while (i < 60 && widths[i].x < v) i++; const a = widths[i - 1], b = widths[i]; return a.y + (b.y - a.y) * clamp((v - a.x) / (b.x - a.x)); };
  c.add('two', panel(5.9, wide, (x, y, e) => wings({ x, y: y - 0.7 }) + 0.1 + e * (0.10 * (1 - (x / 2) ** 2) - press(y - 0.35 * abs(x), 0.95)), { ny: 46, nx: 8 }), { at: [0, 9.2, -1.86], turn: [-0.2, 0, 0] });
  // the two holes a belt would go through
  for (const s of [-1, 1]) c.add('dark', pad(ellipse(0.52, 0.27, 28), 0.16, { r: 0.05, faces: 2, mids: 1, arc: 2, open: true }), { at: [s * 1.2, 12.65, -2.62], turn: [-0.2, s * 0.24, -s * 0.5] });
  // cushions for the neck and for the small of the back, on their straps
  for (const [w, h, y, z, t] of [[3.1, 1.5, 13.15, -2.35, 0.75], [4.0, 1.9, 7.35, -1.35, 0.8]]) c.add('one', pad(rounded(w, h, [0.6, 0.6, 0.6, 0.6], 52, 2.4), t, { r: 0.35, crown: 0.24, open: true, faces: 7, mids: 1, arc: 3, bend(p, k) { p.z += (k.side > 0 ? drawn(k, 24, 0.05, y) : 0) + 0.05 * p.x * p.x; }, mark: (p, k) => [clamp(0.15 + 0.6 * exp(-(1 - min(1, k.s)) * 5)), 0.2] }), { at: [0, y, z], turn: [-0.2, 0, 0] });
  for (const s of [-1, 1]) { // arm rests
    c.add('metal', cord([[s * 2.2, 4.15, 0], [s * 3.25, 4.15, 0], [s * 3.5, 4.5, 0], [s * 3.5, 7.0, 0]], 0.2, 10, 16)).add('dark', brick(0.62, 1.5, 0.75, 0.12), { at: [s * 3.5, 5.7, 0] });
    c.add('dark', pad(rounded(1.15, 3.0, [0.45, 0.45, 0.45, 0.45], 36, 2.4), 0.42, { open: true, r: 0.17, crown: 0.05, faces: 4, mids: 1, arc: 3 }), { at: [s * 3.5, 7.2, 0.2], turn: FLAT }); c.solid(1, 0.4, 2.8, [s * 3.5, 7.2, 0.2], 0.15);
  }
  return c.done();
}
export function beanbag() {
  const c = new Piece(), n = 34, m = 60, pos = [], idx = [], marks = []; c.solid(4.6, 1.8, 4.6, [0, 1.3, 0.2], 0.9);
  const line = new THREE.SplineCurve([[2.7, 0.03], [3.75, 0.45], [4.12, 1.4], [3.95, 2.7], [3.3, 4.0], [2.2, 4.9], [0.9, 5.35], [0.02, 5.44]].map((q) => new THREE.Vector2(...q))).getSpacedPoints(120);
  const at = (t, a) => {
    const q = t * 119.99, k = Math.floor(q), r = line[k].x + (line[k + 1].x - line[k].x) * (q - k), h = line[k].y + (line[k + 1].y - line[k].y) * (q - k), gore = abs(((a / (2 * PI)) * 6 + 0.5) % 1 - 0.5) * 2, seam = bump((1 - gore) * 5, 1), up = clamp((h - 0.6) / 4.6);
    let x = r * sin(a), z = r * cos(a), y = h; const low = clamp((z + 2.4) / 5);
    y -= up * (1.55 * low * low * (3 - 2 * low) + 0.95 * bump(x, 1.9) * bump(z - 0.6, 1.8)); z -= 1.2 * up * up; y += 0.25 * up * noise(x * 0.6, z * 0.6, 4);
    const n1 = 1 - 0.03 * seam * (1 - 0.4 * up) + 0.03 * noise(x * 0.7, y * 0.8, z * 0.7) * clamp(y) + 0.022 * noise(x * 1.7, y * 1.3, z * 1.7) * bump(y - 1.1, 1.3); return [x * n1, y, z * n1, seam, y];
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const p = at(i / n, (j / m) * 2 * PI); pos.push(p[0], max(0.02, p[1]), p[2]); marks.push(clamp(0.5 * bump(p[4] - 0.9, 0.9) + 0.4 * p[3] + 0.5 * bump(i / n - 1, 0.14) + 0.45 * bump(p[0], 2.6) * bump(p[2] - 0.2, 2) * clamp(p[1] - 2)), clamp(0.35 * p[3])); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m); idx.push(a, b, a + m, b, b + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(marks, 2)); g.setIndex(idx); g.computeVertexNormals(); c.add('one', g);
  for (let s = 0; s < 6; s++) { const l = []; for (let i = 0; i <= 26; i++) { const p = at(0.04 + 0.94 * (i / 26), (s / 6) * 2 * PI); l.push([p[0], max(0.05, p[1]), p[2]]); } c.add('cord', cord(l, 0.05, 4, 34)); }
  const [tx, ty, tz] = at(1, 0), t2 = at(0.93, PI), up = [tx, ty, tz]; c.add('one', lathe([[0.62, -0.1], [0.6, 0.02], [0.42, 0.11], [0, 0.14]], 18), { at: up, turn: [Math.atan2(ty - t2[1], tz - t2[2]) * -1, 0, 0].map((v) => clamp(v, -0.3, 0.3)), mark: () => [0, 0] });
  c.add('cord', cord([[-0.5, t2[1] - 0.05, t2[2] - 0.1], [-0.4, t2[1] + 0.45, t2[2] - 0.35], [0.4, t2[1] + 0.45, t2[2] - 0.35], [0.5, t2[1] - 0.05, t2[2] - 0.1]], 0.09, 6, 12));
  return c.done();
}
export function glowcube() {
  const c = new Piece(); c.add('shade', pad(rounded(4.2, 4.2, [0.8, 0.8, 0.8, 0.8], 72, 2.3), 4.2, { r: 0.5, crown: 0.04, back: 0.04, faces: 5, mids: 6, arc: 5, mark: () => [0, 0] }), { at: [0, 2.28, 0] });
  c.add('dark', brick(3.5, 0.24, 3.5, 0.08), { at: [0, 0.12, 0] }); return c.done();
}

// ---------- to play ----------
export function synth() {
  const c = inked(new Piece(), 'discs', { dark: '#121214' }), W = 10.6, D = 3.5, y = 8.2, low = [-3.6, 3.6];
  c.solid(W, 0.8, D, [0, y + 0.35, 0], 0.1);
  // the stand: two crosses, joined
  for (const z of [-1.15, 1.15]) { c.add('metal', cord([[low[0], 0.15, z], [3.0, y - 0.15, z]], 0.17, 10, 1)).add('metal', cord([[low[1], 0.15, z + 0.34 * Math.sign(z) * -1], [-3.0, y - 0.15, z - 0.34 * Math.sign(z)]], 0.17, 10, 1)); }
  for (const x of [-1, 1]) { c.add('metal', cord([[x * 3.0, y - 0.12, -1.6], [x * 3.0, y - 0.12, 1.6]], 0.17, 10, 1)).add('metal', cord([[x * 3.6, 0.17, -1.75], [x * 3.6, 0.17, 1.75]], 0.17, 10, 1)); for (const z of [-1, 1]) c.add('dark', cord([[x * 3.6, 0.17, z * 1.45], [x * 3.6, 0.17, z * 1.85]], 0.2, 10, 1)).add('dark', cord([[x * 3.0, y - 0.12, z * 1.25], [x * 3.0, y - 0.12, z * 1.68]], 0.2, 10, 1)); }
  c.add('dark', lathe([[0, -0.9], [0.34, -0.9], [0.4, -0.8], [0.4, 0.8], [0.34, 0.9], [0, 0.9]], 18), { at: [0, y / 2 + 0.05, 0], turn: [PI / 2, 0, 0] });
  // the body: low in front where the keys are, higher behind, and a cheek of wood on each side
  const deck = 0.95, lean = 0.32, Z = -0.78, on = (x, z, up = 0) => [x, y + deck + (-z) * sin(lean) + up * cos(lean), Z + z * cos(lean) + up * sin(lean)];
  c.add('body', brick(W - 0.5, 0.42, D - 0.1, 0.06), { at: [0, y + 0.23, 0] }).add('body', brick(W - 0.5, 0.24, 1.86, 0.05), { at: on(0, 0, -0.12), turn: [lean, 0, 0] }).add('body', brick(W - 0.5, 1.15, 0.25, 0.05), { at: [0, y + 0.72, -D / 2 + 0.17] });
  for (const s of [-1, 1]) c.add('wood', board(sawn([[-D / 2, 0, 0.06], [D / 2 + 0.05, 0, 0.16], [D / 2 + 0.05, 0.72, 0.22], [0.12, 0.86, 0.3], [-D / 2, 1.5, 0.14]]), 0.32, { edge: 0.04 }), { at: [s * (W / 2 - 0.16), y, 0], turn: [0, -PI / 2, 0], axis: 2 });
  // four octaves; black ones where they belong
  const n = 29, k = (W - 2.1) / n, x0 = -W / 2 + 1.55; for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * k; c.add('discs', brick(k - 0.022, 0.2, 1.62, 0.03), { at: [x, y + 0.53, 0.94], ink: '#efece4' }); if ([0, 1, 3, 4, 5].includes(i % 7) && i < n - 1) c.add('discs', brick(k * 0.56, 0.22, 1.02, 0.04), { at: [x + k / 2, y + 0.70, 0.62], ink: '#17171a' }); }
  for (const x of [0.52, 0.92]) c.add('discs', lathe([[0, -0.07], [0.34, -0.07], [0.36, 0], [0.34, 0.07], [0, 0.07]], 18), { at: [-W / 2 + x, y + 0.42, 0.95], turn: [0, 0, PI / 2], ink: '#2b2b30' });
  // knobs in groups, sliders, buttons, and a small window that is lit
  const knob = (x, z, r, ink) => { c.add('discs', lathe([[0, 0], [r, 0], [r * 0.82, 0.2], [0, 0.23]].slice(1), 12), { at: on(x, z, 0), turn: [lean, 0, 0], ink }); c.add('discs', plain(0.025, 0.012, r * 0.75), { at: on(x, z - r * 0.4, 0.235), turn: [lean, 0, 0], ink: '#f4efe2' }); };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) knob(-4.45 + i * 0.52, -0.42 + j * 0.66, 0.15, i === 4 ? '#e0643a' : '#1f1f24');
  knob(-1.15, -0.1, 0.27, '#1f1f24');
  for (let i = 0; i < 8; i++) { const x = 1.55 + i * 0.3, z = 0.42 * sin(i * 1.7 + 0.4); c.add('discs', plain(0.05, 0.012, 1.15), { at: on(x, 0, 0.006), turn: [lean, 0, 0], ink: '#121215' }).add('discs', brick(0.19, 0.16, 0.12, 0.03), { at: on(x, z * 0.9, 0.08), turn: [lean, 0, 0], ink: i % 4 === 1 ? '#e0643a' : '#efece4' }); }
  for (let i = 0; i < 8; i++) c.add('discs', brick(0.26, 0.07, 0.17, 0.025), { at: on(-0.55 + (i % 4) * 0.4 + 0.1, 0.42 + Math.floor(i / 4) * 0.27, 0.03), turn: [lean, 0, 0], ink: ['#efece4', '#efece4', '#7fc0b8', '#efece4', '#efece4', '#e8b84a', '#efece4', '#efece4'][i] });
  for (let i = 0; i < 2; i++) for (const z of [-0.42, 0.24]) knob(4.2 + i * 0.5, z, 0.15, '#1f1f24');
  c.add('dark', brick(1.72, 0.05, 0.72, 0.03), { at: on(0.15, -0.35, 0.01), turn: [lean, 0, 0] }).add('screen', plain(1.56, 0.02, 0.56), { at: on(0.15, -0.35, 0.035), turn: [lean, 0, 0] });
  const out = c.done(), p = out.screen.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const z = (p.getZ(i) - on(0, -0.35)[2]) / cos(lean); uv.set([(p.getX(i) - 0.15) / 1.56 + 0.5, 0.5 - z / 0.56], i * 2); } out.screen.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
