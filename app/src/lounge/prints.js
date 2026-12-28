// What is woven, and what is printed, that isn't a record.
import * as THREE from 'three';
import { twos } from './shape.js';
const { PI, sin, cos, abs, max, min, hypot, floor, round } = Math;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hash = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - floor(n); };
const texture = (c, near) => Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, magFilter: near ? THREE.LinearFilter : THREE.LinearFilter });

// A print for each colour and size. The last few are kept; those before them leave the graphics card, for a big one is a few megabytes. Whoever still wears one just brings it back.
export const kept = (f, most = 6) => { const all = new Map(); return (t, by = 1) => { const key = `${t} ${by}`, p = all.get(key) ?? f(t, by); all.delete(key); all.set(key, p); if (all.size > most) { const [old, q] = all.entries().next().value; all.delete(old); q.dispose(); } return p; }; };

// Knot by knot: `at` says which colour is where, and no two knots of a colour are quite alike.
export function woven(w, h, at, uneven = 0.10, size = 4) {
  const c = document.createElement('canvas'); c.width = w * size; c.height = h * size; const g = c.getContext('2d'), d = g.createImageData(c.width, c.height);
  const row = Array.from({ length: h }, (_, y) => 1 + 0.10 * (hash(floor(y / 7), 3) - 0.5)); // wool of another batch
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = rgb(at(x, y)), v = row[y] * (1 + uneven * (hash(x, y) - 0.5) * 2); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const e = (i === size - 1 ? 0.86 : 1) * (j === size - 1 ? 0.80 : 1), o = ((y * size + j) * c.width + x * size + i) * 4; d.data[o] = k[0] * v * e; d.data[o + 1] = k[1] * v * e; d.data[o + 2] = k[2] * v * e; d.data[o + 3] = 255; } }
  g.putImageData(d, 0, 0); return texture(c);
}
const WOOLS = {
  madder: { field: '#7a2620', dark: '#1f2536', light: '#d9c39a', two: '#2f4a5c', three: '#b5652f', four: '#54684c' },
  indigo: { field: '#22304a', dark: '#171a26', light: '#d8c9a8', two: '#8a3a2c', three: '#b98a4a', four: '#5d7886' },
  moss: { field: '#4c5540', dark: '#22271f', light: '#d6c8a2', two: '#8a4a30', three: '#b98f4c', four: '#2f3f46' },
};
// In a bigger one there's more field and a bigger medallion (`p` and `q` times as wide and as high), and as many more flowers. The border and all lines are as wide as ever.
export function persian(tint, by = 1) {
  const C = WOOLS[tint] ?? WOOLS.madder, W = twos(252 * by), H = twos(170 * by), cx = (W - 1) / 2, cy = (H - 1) / 2, p = (W / 2 - 35) / 91, q = (H / 2 - 35) / 50, big = Math.min(p, q);
  const star = (x, y, r) => { const a = abs(x), b = abs(y); return max(a, b) <= r * 0.72 || a + b <= r; };
  const flower = (x, y, a, b, c) => { const p = abs(round(x)), q = abs(round(y)); if (p + q <= 1) return c; if ((p === 0 && q <= 4) || (q === 0 && p <= 4)) return a; if (p === q && p <= 3) return b; if (p + q === 5 && p && q) return a; return null; };
  return woven(W, H, (x, y) => {
    const X = x - cx, Y = y - cy, e = min(x, y, W - 1 - x, H - 1 - y), alongX = min(y, H - 1 - y) <= min(x, W - 1 - x), s = alongX ? X : Y;
    if (e < 3) return C.dark; if (e < 5) return C.light;
    if (e < 10) { const k = ((s % 10) + 10) % 10; return abs(k - 5) + abs(e - 7) < 3 ? C.three : C.two; }
    if (e < 11) return C.light;
    if (e < 29) { // the wide border: rosettes and leaves by turns
      const p = 24, k = floor(s / p + 0.5), u = s - k * p, v = e - 20; if (k % 2) { if (star(u, v, 7)) return star(u, v, 2.4) ? C.dark : star(u, v, 5) ? C.light : C.three; } else { const l = flower(u, v, C.light, C.four, C.three); if (l) return l; if (abs(abs(u) - 7) + abs(v) < 4) return C.four; }
      return abs(v - 4 * sin(s * PI / p)) < 1 ? C.three : C.dark;
    }
    if (e < 30) return C.light; if (e < 34) return ((floor(s / 3) % 2) + 2) % 2 ? C.three : C.field; if (e < 35) return C.light;
    const a = abs(X), b = abs(Y), step = (v, n) => floor(v / n) * n, m = 1 - (1 - step(a, 3) / (74 * p) - step(b, 3) / (46 * q)) * big;
    // corners, medallion, and what is strewn between them
    const corner = step(W / 2 - 35 - a, 3) / (46 * p) + step(H / 2 - 35 - b, 3) / (30 * q);
    if (corner < 1) { if (corner > 1 - 0.07 / big) return C.light; const l = flower(((a + 6) % 13) - 6, ((b + 3) % 13) - 6, C.light, C.three, C.field); return l ?? C.two; }
    if (m < 1) {
      if (m > 0.95) return C.light; if (m > 0.80) return ((a + b) % 6 < 2 ? C.three : C.dark); if (m > 0.75) return C.light;
      const heart = 1 - 0.58 * big; if (m > heart) { const l = flower(((a + 5) % 14) - 7, ((b + 7) % 14) - 7, C.light, C.three, C.dark); return l ?? C.two; }
      if (m > heart - 0.04) return C.light; if (star(X, Y, 9 * big)) return star(X, Y, 4 * big) ? C.dark : C.light; return (a + b) % 9 < 2 ? C.dark : C.three;
    }
    const o = a - round(74 * p); if (o > 0 && o < 16 && b < 9) return star(o - 6, b, 6) ? (star(o - 6, b, 3) ? C.dark : C.light) : o + b < 18 ? C.three : C.field;
    const l = flower(((a + 9) % 18) - 9, ((b + 9) % 18) - 9, C.light, C.four, C.three); if (l) return l;
    return ((a + 0) % 18 === 9 && b % 18 > 5 && b % 18 < 13) || (b % 18 === 9 && a % 18 > 5 && a % 18 < 13) ? C.four : C.field;
  }, 0.12, 4);
}
const FLATS = { chalk: ['#ddd5c4', '#8f7f69', '#b98a5e'], clay: ['#c98d6b', '#efe3cf', '#7c3d2a'], slate: ['#69767c', '#d9dcd8', '#2f3a40'] };
export function stripes(tint, by = 1) {
  const [base, one, two] = FLATS[tint] ?? FLATS.chalk, W = twos(220 * by), H = twos(142 * by);
  return woven(W, H, (x, y) => { const s = min(x, W - 1 - x); if (s < 5) return base; const k = s % 26; if (s < 60) { if (k < 2 || (k > 5 && k < 7)) return one; if (k > 11 && k < 20) { const d = abs(((y + 0.5) % 14) - 7) + abs(k - 15.5); return d < 3 ? two : d < 5 ? base : one; } } else if (s % 9 === 0 && s < W / 2 - 10) return one; return base; }, 0.10, 4);
}
const SHAGS = { cream: ['#e4dac8', '#d3c6b0'], ink: ['#2c3644', '#222a36'], rust: ['#a4552f', '#8d4526'] };
export function round_(tint, by = 1) {
  const [a, b] = SHAGS[tint] ?? SHAGS.cream, W = twos(240 * by), rings = round(7.5 * by - 0.5) + 0.5; return woven(W, W, (x, y) => { const r = hypot(x - W / 2, y - W / 2) / (W / 2); return floor(r * rings) % 2 ? b : a; }, 0.16, 3);
}

// Three posters, for whoever has bare walls.
const POSTERS = {
  shapes(g) { g.fillStyle = '#efe6d5'; g.fillRect(0, 0, 720, 1000); g.fillStyle = '#d4552f'; g.beginPath(); g.arc(250, 330, 190, 0, 7); g.fill(); g.fillStyle = '#23405a'; g.fillRect(330, 330, 270, 420); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#e8b04a'; g.beginPath(); g.moveTo(90, 760); g.lineTo(480, 760); g.lineTo(480, 470); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#1d1d1f'; g.font = '700 54px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '-2px'; g.fillText('Side A', 62, 880); g.font = '500 24px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '0px'; g.fillText('Eleven evenings of listening', 64, 922); },
  waves(g) { g.fillStyle = '#16324a'; g.fillRect(0, 0, 720, 1000); for (let k = 0; k < 15; k++) { g.strokeStyle = k % 4 === 1 ? '#f2b65a' : '#e8e0cf'; g.lineWidth = 9; g.beginPath(); for (let x = -10; x <= 730; x += 6) { const e = Math.exp(-(((x - 360) / 170) ** 2)); g.lineTo(x, 190 + k * 38 + 66 * e * sin(x / 34 + k * 0.42)); } g.stroke(); } g.fillStyle = '#e8e0cf'; g.font = '600 30px "Instrument Sans Variable", sans-serif'; g.fillText('Quiet room, loud record', 56, 912); },
  sun(g) { g.fillStyle = '#f2d9b8'; g.fillRect(0, 0, 720, 1000); for (let k = 0; k < 9; k++) { g.fillStyle = `rgb(${[232 - k * 7, 128 - k * 9, 74 - k * 3]})`; g.fillRect(110, 250 + k * 54, 500, 54 - k * 5); } g.globalCompositeOperation = 'destination-in'; g.fillRect(0, 0, 720, 1000); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#f2d9b8'; g.lineWidth = 400; g.beginPath(); g.arc(360, 480, 450, 0, 7); g.stroke(); g.fillStyle = '#3a2017'; g.font = '700 74px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '-3px'; g.fillText('Sunday', 58, 880); g.font = '500 26px "Instrument Sans Variable", sans-serif'; g.letterSpacing = '0px'; g.fillText('no plans, both sides', 62, 926); },
};
export function posterTexture(tint) { const c = document.createElement('canvas'); c.width = 720; c.height = 1000; (POSTERS[tint] ?? POSTERS.shapes)(c.getContext('2d')); return texture(c); }
