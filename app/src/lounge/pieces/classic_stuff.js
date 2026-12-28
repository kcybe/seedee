// What only these pieces are made of: glass, marble, a mirror and a fire. And what is woven or cut for them.
import * as THREE from 'three';
import { clock, made } from '../stuff.js';
import { noise, twos } from '../shape.js';
import { woven } from '../prints.js';
const { PI, sin, cos, abs, max, min, hypot, floor, atan2 } = Math;

// Clear but for what shines in it and for its edges.
export function glass(color = '#dfeae6', alpha = 0.12) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.04, transparent: true, opacity: alpha, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    { vec3 sh = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5); gl_FragColor.a = saturate(opacity + 1.6 * max(sh.r, max(sh.g, sh.b)) + 0.5 * edge); }`); };
  m.customProgramCacheKey = () => 'glass'; return m;
}
// Clouds, and through them veins that all run one way, but never straight, with finer ones across.
export function marble(color, vein) {
  const m = made(new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.08 }), { dirt: 0 }), was = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    was(s); s.uniforms.uVein = { value: new THREE.Color(vein) };
    s.fragmentShader = s.fragmentShader.replace('uniform mat3 normalMatrix;', 'uniform mat3 normalMatrix; uniform vec3 uVein;')
      .replace('diffuseColor.rgb *= 0.86 + 0.28 * gCloud;', `{ vec3 q = vAt; float a = relief(uClouds, q * 0.045 + 0.13, sd).w - 0.5, b = relief(uClouds, q.zyx * 0.13 + 0.57, sd).w - 0.5;
        float one = abs(sin(dot(q, vec3(1.15, 0.60, 0.80)) + 6.0 * a + 2.5 * b)), two = abs(sin(dot(q, vec3(-0.95, 1.1, 1.30)) + 6.0 * a + 4.0 * b + 1.3));
        float v = (1.0 - smoothstep(0.0, mix(0.03, 0.20, smoothstep(-0.10, 0.12, b)), one)) * smoothstep(-0.16, 0.02, b) + 0.5 * (1.0 - smoothstep(0.0, 0.05, two)) * smoothstep(0.05, -0.08, b);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.90 + 0.18 * gCloud), uVein, saturate(v * 0.8 + 0.14 * (1.0 - smoothstep(0.0, 0.7, one)))); }`);
  };
  m.customProgramCacheKey = () => 'marble'; return m;
}
// Only the lamps shine in a bare mirror, the rest of it is black. So the room it bulges at is drawn on it: a pale wall, the floor that rises like a bowl, a window drawn long.
let round; const bulging = () => round ??= canvas(256, 256, (g) => {
  const k = g.createLinearGradient(0, 0, 0, 256); for (const [t, c] of [[0, '#8f9296'], [0.3, '#ccd0d2'], [0.6, '#dcd9d2'], [0.7, '#a39c93'], [1, '#6b635b']]) k.addColorStop(t, c); g.fillStyle = k; g.fillRect(0, 0, 256, 256);
  g.filter = 'blur(3px)'; g.fillStyle = '#7d756c'; g.beginPath(); g.moveTo(0, 262); g.lineTo(0, 150); g.bezierCurveTo(70, 206, 186, 206, 256, 150); g.lineTo(256, 262); g.fill();
  g.fillStyle = 'rgba(92,86,82,0.55)'; g.beginPath(); g.ellipse(170, 176, 30, 17, -0.2, 0, 7); g.ellipse(108, 186, 20, 11, 0.1, 0, 7); g.fill();
  g.filter = 'blur(1.5px)'; g.fillStyle = 'rgba(255,255,255,0.9)'; for (const [a, b] of [[3.55, 3.86], [3.91, 4.22]]) for (const [r, q] of [[70, 86], [89, 104]]) { g.beginPath(); g.arc(128, 128, q, a, b); g.arc(128, 128, r, b, a, true); g.fill(); }
  g.filter = 'none'; const e = g.createRadialGradient(128, 128, 92, 128, 128, 130); e.addColorStop(0, 'rgba(40,36,34,0)'); e.addColorStop(1, 'rgba(40,36,34,0.75)'); g.fillStyle = e; g.fillRect(0, 0, 256, 256);
});
export const mirror = () => new THREE.MeshStandardMaterial({ map: bulging(), metalness: 0.4, roughness: 0.12 });
// Light itself, with a colour to every corner; what is black isn't there.
export function fire(lit) { const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); m.userData.lit = lit; return burning(m, 0.95, 0.15); }
// Moves with the clock: it sways the more the higher above `foot` it is, and is brighter and darker. Every flame for itself, by where it stands.
export function burning(m, foot, sway = 0) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(), num = (v) => v.toFixed(3);
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r); s.uniforms.uClock = clock;
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uClock; varying float vBurn;\nvoid main() { { float t = uClock; vBurn = 1.0 + min(1.0, t) * (0.07 * sin(t * 6.1) + 0.05 * sin(t * 10.7 + 1.3) + 0.03 * sin(t * 17.9 + 0.7)); }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n { float up = max(0.0, position.y - ${num(foot)}), t = uClock, k = position.x * 0.45; transformed.x += min(1.0, t) * ${num(sway)} * up * (0.5 * sin(t * 3.1 - up * 1.7 + k) + 0.3 * sin(t * 7.3 - up * 2.9 + k * 1.7)); transformed.y += min(1.0, t) * ${num(sway * 0.6)} * up * sin(t * 5.3 + k * 2.3); }`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vBurn;\nvoid main() {').replace('#include <opaque_fragment>', 'outgoingLight *= vBurn;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `${key} burns ${foot} ${sway}`; return m;
}

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); };
const toward = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(THREE.SRGBColorSpace)}`;

// ---------- woven ----------
const TARTANS = { red: ['#7d1d1a', '#1b2a26', '#d9b45c', '#e8dec8'], green: ['#27432f', '#16222b', '#b9462f', '#d9c48a'], grey: ['#5c5e60', '#26282b', '#b5482f', '#d9d6ce'], oat: ['#cdbb9a', '#5d4634', '#8c3a2a', '#f0e8d6'] };
export const tartan = (t, by = 1) => {
  const [base, dark, line, pale] = TARTANS[t] ?? [t, toward(t, '#0c1014', 0.72), toward(t, '#ffffff', 0.35), '#ece2cd'], sett = [];
  for (const [k, n] of [[base, 13], [pale, 1], [base, 13], [dark, 4], [base, 2], [dark, 12], [line, 2], [dark, 12], [base, 2], [dark, 4]]) for (let i = 0; i < n; i++) sett.push(k);
  return woven(twos(270 * by), twos(180 * by), (x, y) => ((x + y) % 4 < 2 ? sett[x % sett.length] : sett[y % sett.length]), 0.10, 4);
};
// Fans that lie over each other like the scales of a fish, drawn in gold.
const FANS = { midnight: ['#1c2a5c', '#cda257'], emerald: ['#0f3a32', '#cfa659'], black: ['#141314', '#c9a562'], blush: ['#c79a8a', '#f3e6d2'] };
export const fans = (t, by = 1) => { const [field, gold] = FANS[t] ?? [t, '#d3ab62'], alt = toward(field, '#000000', 0.3), W = twos(1280 * by), H = twos(880 * by); return canvas(W, H, (g) => {
  // as many whole fans as go into the other sizes; the first one there was keeps its sliver of an eighth
  g.fillStyle = field; g.fillRect(0, 0, W, H); const R = by === 1 ? 80 : (W - 124) / 2 / Math.round((W - 124) / 160); g.save(); g.beginPath(); g.rect(62, 62, W - 124, H - 124); g.clip();
  for (let j = 0, y = 20; y < H + 80; j++, y += R / 2) for (let x = 62 - (j % 2 ? R : 0) + 0.3; x < W + 50; x += 2 * R) {
    g.beginPath(); g.arc(x, y, R, 0, 2 * PI); g.fillStyle = field; g.fill(); g.strokeStyle = gold; g.lineWidth = 5; g.stroke(); g.beginPath(); g.arc(x, y, R * 0.86, 0, 2 * PI); g.lineWidth = 1.8; g.stroke();
    g.beginPath(); g.arc(x, y, R * 0.80, 0, 2 * PI); g.fillStyle = alt; g.fill(); g.lineWidth = 2.6; for (let i = 0; i <= 8; i++) { const a = -PI / 2 + (i / 8 - 0.5) * PI * 0.94; g.beginPath(); g.moveTo(x + cos(a) * R * 0.3, y + sin(a) * R * 0.3); g.lineTo(x + cos(a) * R * 0.79, y + sin(a) * R * 0.79); g.stroke(); }
    g.beginPath(); g.arc(x, y, R * 0.3, 0, 2 * PI); g.fillStyle = gold; g.fill();
  }
  g.restore(); g.strokeStyle = gold; g.lineWidth = 7; g.strokeRect(58, 58, W - 116, H - 116); g.lineWidth = 2.5; g.strokeRect(44, 44, W - 88, H - 88); g.fillStyle = alt; for (const [x, y, w, h] of [[0, 0, W, 26], [0, H - 26, W, 26], [0, 0, 26, H], [W - 26, 0, 26, H]]) g.fillRect(x, y, w, h);
  const d = g.getImageData(0, 0, W, H), p = d.data, wool = new Float64Array((W >> 2) + 1); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (y % 4 === 0 && x % 4 === 0) wool[x >> 2] = 0.94 + 0.12 * abs(sin((x >> 2) * 12.9898 + (y >> 2) * 78.233) * 43758.5453 % 1); const o = (y * W + x) * 4, k = (x % 4 === 3 ? 0.90 : 1) * (y % 4 === 3 ? 0.86 : 1) * wool[x >> 2]; p[o] *= k; p[o + 1] *= k; p[o + 2] *= k; } g.putImageData(d, 0, 0);
}); };
// The hide of a cow: patches with soft, hairy edges.
const COWS = { brown: ['#5d3620', '#e6d9c3'], black: ['#1c1a1a', '#e9e4da'], tan: ['#b98b5c', '#efe4cf'], plain: ['#7a5a3e', '#6a4a30'] };
export const cow = (t, by = 1) => { const fine = by > 1 ? 0.75 : 1, W = twos(448 * by * fine), H = twos(392 * by * fine); /* hair is soft, and slow to draw */ const [a, b] = (COWS[t] ?? [t, '#e9e0d0']).map((h) => new THREE.Color(h).convertLinearToSRGB().toArray()); return canvas(W, H, (g) => { const d = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const X = x / W - 0.5, Y = y / H - 0.5, x_ = x / fine, y_ = y / fine, hair = 0.10 * noise(x_ * 0.5, y_ * 0.07, 4), n = noise(X * 5.2, Y * 4.6, 7.3) + 0.45 * noise(X * 11, Y * 10, 2) + hair - 0.55 * (1 - min(1, abs(X) * 7)) + 0.02, k = min(1, max(0, n * 6 + 0.5)), v = 0.90 + 0.10 * noise(x_ * 0.7, y_ * 0.13, 1) - 0.16 * max(0, 1 - abs(X) * 30), o = (y * W + x) * 4; for (let i = 0; i < 3; i++) d.data[o + i] = 255 * v * (a[i] * (1 - k) + b[i] * k); d.data[o + 3] = 255; } g.putImageData(d, 0, 0); }); };
// A tree, sawn through: a ring for each year, wide in good ones, and the cracks it got when it dried.
export const YEARS = { r: 2.36 };
export const rings = (heart = '#a5703f', sap = '#dcb988') => canvas(512, 512, (g) => {
  const n = 512, d = g.createImageData(n, n), A = new THREE.Color(heart).convertLinearToSRGB().toArray(), B = new THREE.Color(sap).convertLinearToSRGB().toArray(), T = 1024, late = new Float32Array(T), wave = new Float32Array(T), wander = new Float32Array(T), split = [[0.9, 0.012, 0.05], [2.7, 0.007, 0.35], [4.6, 0.009, 0.25], [-1.2, 0.006, 0.45]];
  // what only goes with how far out it is, and what only goes with the direction, is worked out beforehand
  for (let i = 0, r = 0, from = 0; i < T; i++) { const q = (i / T) * 1.3; if (q > r) { from = r; r += 0.016 + 0.016 * (0.5 + 0.5 * noise(i * 0.05, 3, 1)); } late[i] = max(0, 1 - ((r - q) / (r - from)) * 2.6); const a = (i / T) * 2 * PI; wave[i] = 1 + 0.05 * noise(cos(a) * 1.6 + 5, sin(a) * 1.6, 1) + 0.012 * noise(cos(a) * 7, sin(a) * 7, 2); wander[i] = 0.05 * noise(q * 9, 0.9, 1); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x - n * 0.48) / (n / 2), Y = (y - n * 0.52) / (n / 2), a = atan2(Y, X), q = hypot(X, Y) * wave[floor((a / (2 * PI) + 1) * T) % T], i = min(T - 1, floor(q / 1.3 * T)), c = min(1, max(0, (q - 0.62) * 7)), o = (y * n + x) * 4; let k = 1 - 0.36 * late[i] - 0.05 * abs(sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1);
    for (const [at, w, from] of split) if (q > from) { let e = abs(a - at - wander[i]); if (e > PI) e = abs(2 * PI - e); if (e * q < w * (q - from + 0.2)) k *= 0.32; }
    for (let j = 0; j < 3; j++) d.data[o + j] = 255 * k * (A[j] * (1 - c) + B[j] * c); d.data[o + 3] = 255;
  } g.putImageData(d, 0, 0);
});
