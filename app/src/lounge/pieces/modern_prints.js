// What is woven or shown on a screen in the modern rooms. Drawn the first time it is wanted.
import * as THREE from 'three';
import { kept } from '../prints.js';
import { twos } from '../shape.js';
const { PI, sin, cos, floor } = Math;
const hash = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - floor(n); };
const paper = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); };
export const lazy = (f) => { const kept = {}; return (t) => (kept[t] ??= f(t)); };

// Hills in the morning, one behind the other. Only the upper half is on the screen.
export const hills = lazy(() => paper(1024, 1024, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h * 0.36); s.addColorStop(0, '#6f8fb0'); s.addColorStop(0.6, '#e2b9a2'); s.addColorStop(1, '#f6dcc0'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(w * 0.66, h * 0.2, 34, 0, 7); g.fill();
  ['#c9a9a4', '#9a8d9c', '#6c7488', '#435569', '#253746'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.235 + k * 0.042) - 30 * sin(x / (170 - k * 14) + k * 2.1) - 14 * sin(x / 61 + k * 4.3)); g.lineTo(w, h); g.fill(); });
}));

// Mats of rush, bound with cloth along their long sides. Three of them on one sheet, or as many as a rug of that size is made of: beside each other, and in rows.
export const matsOf = (by) => [Math.round(3 * by), Math.round(by)];
const RUSH = { green: ['#b9b083', '#2f3d33'], straw: ['#cdb27c', '#3a2c22'], ash: ['#b8b1a1', '#24282d'] };
export const mats = kept((tint, by) => paper(twos(1092 * by), twos(726 * by), (g, w, h) => {
  const [rush, edge] = RUSH[tint] ?? RUSH.green, k = [1, 3, 5].map((i) => parseInt(rush.slice(i, i + 2), 16)), d = g.createImageData(w, h), n = matsOf(by)[0], m = w / n;
  let first = 0, piece = NaN, on = NaN, look = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const mat = floor(x / m), stalk = floor(y / 2); if (!x) { first = 9 * hash(stalk, 5); piece = NaN; } const part = floor(x / 40 + first); if (part !== piece || mat !== on) { piece = part; on = mat; look = 0.90 + 0.13 * hash(stalk, mat) + 0.05 * hash(part, stalk); } const v = look * (y % 2 ? 0.9 : 1.03) * (floor(x - mat * m) % 13 === 0 ? 0.93 : 1) * (0.97 + 0.05 * sin(mat * 2.4)), o = (y * w + x) * 4; for (let i = 0; i < 3; i++) d.data[o + i] = k[i] * v; d.data[o + 3] = 255; }
  g.putImageData(d, 0, 0);
  for (let i = 0; i < n; i++) for (const x of [i * m, (i + 1) * m - 22]) { g.fillStyle = edge; g.fillRect(x, 0, 22, h); g.fillStyle = 'rgba(255,255,255,0.10)'; for (let y = 4; y < h; y += 12) for (const s of [5, 15]) { g.beginPath(); g.arc(x + s + (floor(y / 12) % 2 ? 2 : -1), y, 1.7, 0, 7); g.fill(); } }
}));

// Wool with the shapes of the fifties on it: boomerangs, kidneys, and lines with a ball at each end. Drawn large, then knotted.
const WOOL = { mustard: ['#e3dac5', '#c98f2b', '#2f4a4d', '#b4512f', '#23262a'], teal: ['#2d5558', '#e2d6bd', '#d49a36', '#7fa39b', '#e2d6bd'], charcoal: ['#34363a', '#d8cfbd', '#b9563a', '#c99a3d', '#8a9496'] };
// It's the size of the shapes that makes it one of the fifties: a small rug has them a little smaller, on a big one there are four times as many, every other lot upside down.
export const atoms = kept((tint, by) => {
  const [ground, a, b, c, line] = WOOL[tint] ?? WOOL.mustard, W = twos(336 * by), H = twos(230 * by), lots = by > 1.2 ? 2 : 1;
  const small = document.createElement('canvas'); small.width = W; small.height = H; const g = small.getContext('2d', { willReadFrequently: true }), blob = (x, y, s, turn, colour, pts) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s); g.fillStyle = colour; g.beginPath(); pts.forEach((p, i) => { const n = pts[(i + 1) % pts.length], m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; if (!i) { const l = pts.at(-1); g.moveTo((l[0] + p[0]) / 2, (l[1] + p[1]) / 2); } g.quadraticCurveTo(p[0], p[1], m[0], m[1]); }); g.fill(); g.restore(); };
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  for (let lot = 0; lot < lots * lots; lot++) {
    const i = lot % lots, j = lot >> 1; g.setTransform(W / 336 / lots, 0, 0, H / 230 / lots, i * W / lots, j * H / lots); if (i !== j) { g.translate(336, 230); g.rotate(PI); }
    const wing = [[-44, 26], [-50, 6], [-26, -22], [0, -34], [26, -22], [50, 6], [44, 26], [18, 2], [0, -4], [-18, 2]], kidney = [[-46, 0], [-34, -30], [4, -30], [40, -26], [50, 6], [24, 28], [2, 10], [-26, 26]];
    blob(96, 74, 1.18, -0.5, a, kidney); blob(242, 156, 1.22, 2.6, b, kidney); blob(204, 62, 0.92, 0.35, c, wing); blob(92, 178, 0.92, 2.9, b, wing); blob(288, 58, 0.6, 1.2, a, kidney); blob(36, 136, 0.44, 0.2, c, kidney);
    g.strokeStyle = g.fillStyle = line; g.lineWidth = 2.6;
    for (const [x, y, n, r, t] of [[154, 122, 4, 29, 0.3], [302, 110, 3, 17, 0.9], [36, 34, 3, 17, 0.1], [166, 197, 3, 18, 0.6]]) for (let i = 0; i < n; i++) { const k = t + (i / n) * PI, X = cos(k) * r, Y = sin(k) * r; g.beginPath(); g.moveTo(x - X, y - Y); g.lineTo(x + X, y + Y); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * X, y + s * Y, 3.6, 0, 7); g.fill(); } }
  }
  const from = g.getImageData(0, 0, W, H).data;
  return paper(W * 4, H * 4, (big, w, h) => { const d = big.createImageData(w, h), knot = new Float64Array(W); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x >> 2, Y = y >> 2, k = (Y * W + X) * 4; if (y % 4 === 0 && x % 4 === 0) knot[X] = (1 + 0.16 * (hash(X, Y) - 0.5) * 2) * (1 + 0.06 * (hash(floor(Y / 6), 3) - 0.5)); const v = knot[X] * (x % 4 === 3 ? 0.88 : 1) * (y % 4 === 3 ? 0.84 : 1), o = (y * w + x) * 4; for (let i = 0; i < 3; i++) d.data[o + i] = from[k + i] * v; d.data[o + 3] = 255; } big.putImageData(d, 0, 0); });
});
