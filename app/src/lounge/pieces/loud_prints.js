// What is drawn for the loud pieces. All of it the first time somebody wants it.
import * as THREE from 'three';
import { larger, twos } from '../shape.js';
const { PI, sin, cos, abs, max, min, hypot, floor } = Math;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hash = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - floor(n); };
export const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); };
// Knot by knot, as in prints.js: no two of a colour are quite alike.
export function woven(w, h, at, uneven = 0.10, size = 4) {
  const c = document.createElement('canvas'); c.width = w * size; c.height = h * size; const g = c.getContext('2d'), d = g.createImageData(c.width, c.height), known = {};
  for (let y = 0; y < h; y++) { const row = 1 + 0.08 * (hash(floor(y / 7), 3) - 0.5); for (let x = 0; x < w; x++) { const n = at(x, y), k = (known[n] ??= rgb(n)), v = row * (1 + uneven * (hash(x, y) - 0.5) * 2); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const e = (i === size - 1 ? 0.88 : 1) * (j === size - 1 ? 0.83 : 1) * v, o = ((y * size + j) * c.width + x * size + i) * 4; d.data[o] = k[0] * e; d.data[o + 1] = k[1] * e; d.data[o + 2] = k[2] * e; d.data[o + 3] = 255; } } }
  g.putImageData(d, 0, 0); return c;
}
const cloth = (c) => Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });

// Checks that have started to swim, with a border.
export const checks = ([a, b, edge], by = 1) => { const W = twos(192 * by), H = twos(132 * by); return cloth(woven(W, H, (x, y) => {
  const e = min(x, y, W - 1 - x, H - 1 - y); if (e < 5) return edge;
  const u = x + 3.2 * sin(y / 17 + 0.6) + 1.2 * sin(y / 7), v = y + 3.2 * sin(x / 19 + 1.9) + 1.0 * sin(x / 8 + 2); return (floor(u / 20 + 0.2) + floor(v / 20 + 0.15)) % 2 ? a : b;
}, 0.12, 4)); };

// ---------- what is lit ----------
// A picture out of the machine's own game, and above it its name.
export const game = lazyOnce(() => sheet(416, 992, (g) => {
  const at = (y) => (17.4 - y) * 80, X = (x) => 208 + x * 80; // from the units of the piece
  g.fillStyle = '#05040c'; g.fillRect(0, 0, 416, 992);
  // the sign
  let k = g.createLinearGradient(0, at(16.9), 0, at(14.6)); k.addColorStop(0, '#2a1466'); k.addColorStop(0.55, '#b02a86'); k.addColorStop(1, '#ff8a4a'); g.fillStyle = k; g.fillRect(0, at(16.95), 416, 200);
  g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(208, at(15.6), 66, 0, 7); g.fill(); g.fillStyle = '#b02a86'; for (let i = 0; i < 5; i++) g.fillRect(130, at(15.62) + i * 13, 156, 2 + i * 1.6);
  g.textAlign = 'center'; g.font = 'italic 800 53px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '-2px'; g.lineWidth = 12; g.strokeStyle = '#1a0b3e'; g.lineJoin = 'round'; g.strokeText('LAST TRACK', 208, at(15.5)); g.fillStyle = '#fff4d8'; g.fillText('LAST TRACK', 208, at(15.5));
  // the screen: a road that is a record's groove, a low sun, and somebody ahead
  const top = at(13.2), low = at(9.1), mid = at(11.35); g.save(); g.beginPath(); g.rect(0, top, 416, low - top); g.clip();
  k = g.createLinearGradient(0, top, 0, mid); k.addColorStop(0, '#0d0830'); k.addColorStop(0.6, '#5a1a7c'); k.addColorStop(1, '#ff5f7a'); g.fillStyle = k; g.fillRect(0, top, 416, mid - top);
  g.fillStyle = '#ffe9b0'; for (let i = 0; i < 40; i++) g.fillRect(hash(i, 2) * 416, top + hash(i, 5) * 80, 2, 2);
  g.fillStyle = '#ffc94d'; g.beginPath(); g.arc(208, mid - 14, 52, 0, 7); g.fill(); g.fillStyle = '#c03c80'; for (let i = 0; i < 4; i++) g.fillRect(150, mid - 40 + i * 11, 120, 2 + i);
  g.fillStyle = '#250e4e'; g.beginPath(); g.moveTo(0, mid); for (let x = 0; x <= 416; x += 26) g.lineTo(x, mid - 8 - 34 * hash(x, 9) * (abs(x - 208) / 208)); g.lineTo(416, mid); g.fill();
  g.fillStyle = '#12082c'; g.fillRect(0, mid, 416, low - mid); g.strokeStyle = '#28d0d8'; g.lineWidth = 2; for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(208 + i * 9, mid); g.lineTo(208 + i * 84, low); g.stroke(); } for (let i = 0; i < 9; i++) { const y = mid + (low - mid) * (i / 9) ** 2.1; g.beginPath(); g.moveTo(0, y); g.lineTo(416, y); g.stroke(); }
  g.fillStyle = '#1c0f3a'; g.beginPath(); g.moveTo(196, mid); g.lineTo(220, mid); g.lineTo(330, low); g.lineTo(86, low); g.fill(); g.fillStyle = '#ffe37a'; for (let i = 0; i < 6; i++) { const a = (i / 6) ** 1.8, b = ((i + 0.5) / 6) ** 1.8, y = (t) => mid + (low - mid) * t; g.beginPath(); g.moveTo(208 - 1 - 7 * a, y(a)); g.lineTo(208 + 1 + 7 * a, y(a)); g.lineTo(208 + 1 + 7 * b, y(b)); g.lineTo(208 - 1 - 7 * b, y(b)); g.fill(); }
  g.fillStyle = '#ff3d6e'; g.beginPath(); g.roundRect(172, low - 92, 72, 26, 8); g.fill(); g.fillStyle = '#ff8aa4'; g.beginPath(); g.roundRect(184, low - 108, 48, 22, 7); g.fill(); g.fillStyle = '#fff2c0'; g.fillRect(177, low - 84, 13, 6); g.fillRect(226, low - 84, 13, 6); g.fillStyle = '#0a0614'; g.fillRect(176, low - 68, 15, 9); g.fillRect(225, low - 68, 15, 9);
  g.font = '700 21px "Instrument Sans Variable", monospace'; g.letterSpacing = '1px'; g.textAlign = 'left'; g.fillStyle = '#7ff5f0'; g.fillText('SIDE B', X(-2.0), at(12.72)); g.textAlign = 'right'; g.fillText('074 210', X(2.0), at(12.72)); g.fillStyle = '#ffe37a'; g.textAlign = 'center'; g.fillText('03:33', 208, at(12.72));
  g.fillStyle = 'rgba(0,0,0,0.20)'; for (let y = top; y < low; y += 4) g.fillRect(0, y, 416, 1.6); k = g.createRadialGradient(208, (top + low) / 2, 110, 208, (top + low) / 2, 260); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = k; g.fillRect(0, top, 416, low - top); g.restore();
}));
export const scope = lazyOnce(() => sheet(256, 92, (g) => { g.fillStyle = '#06201f'; g.fillRect(0, 0, 256, 92); g.fillStyle = '#7ff0d8'; g.font = '600 22px "Instrument Sans Variable", sans-serif'; g.fillText('04 Slow tide', 12, 28); g.strokeStyle = '#7ff0d8'; g.lineWidth = 3; g.beginPath(); for (let x = 10; x <= 246; x += 3) g.lineTo(x, 60 + 18 * sin(x / 13) * cos(x / 60)); g.stroke(); }));
// The glow of a sign: its own lines, over and over, each time wider and fainter.
export function glowOf({ one, two, size: [w, h] }) {
  const px = 256, H = Math.round((px * h) / w), k = px / (w * 2.2); return sheet(px, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, px, H); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
    for (const line of [...one, ...two]) for (let i = 0; i < 26; i++) { const r = 0.12 + 3.2 * (i / 25) ** 1.6; g.strokeStyle = `rgba(255,255,255,${0.017 * (1 - i / 27)})`; g.lineWidth = r * k * 2; g.beginPath(); for (const [x, y] of line) g.lineTo(px / 2 + x * k, H / 2 - y * k); g.stroke(); }
  });
}
export const fade = ([a, b, c]) => sheet(4, 256, (g) => { const k = g.createLinearGradient(0, 0, 0, 256); k.addColorStop(0, a); k.addColorStop(0.5, b); k.addColorStop(1, c); g.fillStyle = k; g.fillRect(0, 0, 4, 256); });
function lazyOnce(f) { let kept; return () => (kept ??= f()); }
export const shine = lazyOnce(() => sheet(256, 384, (g, w, h) => {
  const k = g.createLinearGradient(0, 0, w * 0.4, h); k.addColorStop(0, '#c3d2d8'); k.addColorStop(0.5, '#7d909b'); k.addColorStop(1, '#b9b4b8'); g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.filter = 'blur(5px)'; g.fillStyle = 'rgba(255,255,255,0.42)'; for (const [x, b] of [[60, 74], [164, 20]]) { g.beginPath(); g.moveTo(x + 150, -10); g.lineTo(x + 150 + b, -10); g.lineTo(x - 110 + b, h + 10); g.lineTo(x - 110, h + 10); g.fill(); }
}));
// Nothing on at this hour.
export const testcard = lazyOnce(() => sheet(344, 264, (g, w, h) => {
  g.fillStyle = '#5b6a6a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9dccf'; g.lineWidth = 2; for (let x = 4; x < w; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 6; y < h; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.save(); g.beginPath(); g.arc(w / 2, h / 2, 112, 0, 7); g.clip(); g.fillStyle = '#e9e4d2'; g.fillRect(0, 0, w, h); ['#d8cf4e', '#5cc3c0', '#5aae52', '#c05aa6', '#c8463a', '#3a52a8'].forEach((k, i) => { g.fillStyle = k; g.fillRect(w / 2 - 112 + i * 37.4, 62, 38, 62); }); for (let i = 0; i < 6; i++) { const v = i * 46; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(w / 2 - 112 + i * 37.4, 150, 38, 34); }
  g.fillStyle = '#17181a'; g.fillRect(0, 122, w, 28); g.fillStyle = '#e9e4d2'; g.textAlign = 'center'; g.font = '700 20px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '3px'; g.fillText('SIDE TWO', w / 2, 143); g.fillStyle = '#17181a'; g.font = '600 14px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '0px'; g.fillText('back in the morning', w / 2, 204); g.font = '600 17px "Instrument Sans Variable", sans-serif'; g.fillText('33⅓', w / 2, 48); g.restore();
  g.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1.2); const k = g.createRadialGradient(w / 2, h / 2, 90, w / 2, h / 2, 220); k.addColorStop(0, 'rgba(10,20,30,0)'); k.addColorStop(1, 'rgba(10,20,30,0.75)'); g.fillStyle = k; g.fillRect(0, 0, w, h);
}));

// ---------- what is woven ----------
export const KILIM = { sheet: [17, 12.2], top: [13.2, 8.2], turn: 0.085 };
// A flat rug on top of a bigger one of straw, not quite straight: both are drawn on one sheet.
export function kilim({ field, dark, light, two, three }, by = 1) {
  const W = twos(176 * by), H = twos(110 * by), many = Math.round((W - 54) / 40.7), wide = 3 * floor((W - 54) / many / 3), from = floor((W - many * wide) / 2), c = woven(W, H, (x, y) => {
    const X = abs(x - W / 2 + 0.5), Y = abs(y - H / 2 + 0.5), e = min(x, y, W - 1 - x, H - 1 - y), end = W / 2 - X; if (end < 4) return dark; if (end < 7) return light;
    if (end < 21) { const k = (y + 5) % 20, d = abs(k - 9.5) + abs(end - 14) * 1.4; return d < 3 ? light : d < 6.5 ? three : d < 9.5 ? dark : two; } if (end < 24) return light; if (end < 27) return dark;
    if (e < 3) return dark; if (e < 9) return floor((x + (e > 5 ? 3 : 0)) / 6) % 2 ? light : three; if (e < 11) return dark;
    // three stepped lozenges, one inside the other, and hooks between them
    const step = (v) => floor(v / 3) * 3, u = step(by === 1 ? ((x - 27) % 40.7) - 20.3 : ((x - from + wide) % wide) - wide / 2), m = abs(u) * 1.15 + step(Y); if (m < 5) return dark; if (m < 11) return light; if (m < 18) return two; if (m < 22) return dark; if (m < 28) return three; if (m < 31) return light;
    const q = m % 22; return q < 3 ? dark : q > 11 && q < 14 ? light : field;
  }, 0.14, 4);
  const [w, h] = larger(KILIM.sheet, by), px = 74, straw = woven(twos(170 * by), twos(122 * by), (x, y) => ((x + y * 2) % 6 < 3 ? '#b99a68' : '#a68657'), 0.2, 5);
  return sheet(w * px, h * px, (g, Wd, Ht) => { g.drawImage(straw, 0, 0, Wd, Ht); g.translate(Wd / 2, Ht / 2); g.rotate(KILIM.turn); const [a, b] = larger(KILIM.top, by); g.fillStyle = 'rgba(30,18,8,0.30)'; for (let i = 1; i < 7; i++) { g.globalAlpha = 0.25; g.fillRect((-a / 2) * px - i * 2, (-b / 2) * px - i * 2, a * px + i * 4, b * px + i * 4); } g.globalAlpha = 1; g.drawImage(c, (-a / 2) * px, (-b / 2) * px, a * px, b * px); });
}
export const HANGING = [4.6, 4.4];
// Hills, and a moon over them, in thick wool.
export const hills = ([sky, moon, far, near, low]) => cloth(woven(124, 118, (x, y) => {
  if (y > 96 + 5 * sin(x / 13 + 1)) return low; if (y > 74 + 9 * sin(x / 21 + 2.4)) return near; if (y > 52 + 8 * sin(x / 17 + 0.3)) return far; const r = hypot(x - 78, y - 32); return r < 19 ? (r > 15 && r < 16.5 ? sky : moon) : (y % 17 === 3 && (x + y) % 5 < 3 ? moon : sky);
}, 0.16, 4));
export const spots = (at, [w, h], size) => sheet(512, Math.round((512 * h) / w), (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; const k = W / w; for (const [x, y] of at) { const X = W / 2 + x * k, Y = H / 2 - y * k, r = size * k, q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(0.25, 'rgba(255,255,255,0.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(X - r, Y - r, r * 2, r * 2); } });
