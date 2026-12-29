// Surfaces that repeat, painted once by the graphics card: how leather is grained and creased, how cloth is woven. Red and green
// say how steep it is there, blue how high it lies.
import * as THREE from 'three';

const COMMON = /* glsl */`
  varying vec2 u;
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float value(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, n), b = mod(i + 1.0, n); return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y); }
  float fbm(vec2 p, float n) { return 0.5 * value(p * n, n) + 0.27 * value(p * n * 2.0 + 3.7, n * 2.0) + 0.15 * value(p * n * 4.0 + 1.3, n * 4.0) + 0.08 * value(p * n * 8.0, n * 8.0); }
  // how far from the line between two cells, and which cell it is
  vec2 cells(vec2 p, float n, float loose) {
    vec2 q = p * n, i = floor(q), near = vec2(9.0); float d1 = 9.0, id = 0.0;
    for (float y = -1.0; y < 2.0; y++) for (float x = -1.0; x < 2.0; x++) {
      vec2 c = i + vec2(x, y), w = mod(c, n), o = c + 0.5 + loose * (vec2(hash(w), hash(w + 57.3)) - 0.5) - q; float d = dot(o, o);
      if (d < d1) { d1 = d; near = o; id = hash(w + 11.9); }
    }
    float edge = 9.0;
    for (float y = -2.0; y < 3.0; y++) for (float x = -2.0; x < 3.0; x++) {
      vec2 c = i + vec2(x, y), w = mod(c, n), o = c + 0.5 + loose * (vec2(hash(w), hash(w + 57.3)) - 0.5) - q;
      if (dot(o - near, o - near) > 0.0001) edge = min(edge, dot(0.5 * (o + near), normalize(o - near)));
    }
    return vec2(edge, id);
  }
  vec2 warp(vec2 p, float n, float much) { return p + much * (vec2(fbm(p + 0.13, n), fbm(p.yx + 0.61, n)) - 0.5); }`;
const HEIGHTS = {
  // pebbles, as in the hide of a cow
  leather: 'float height(vec2 p) { vec2 q = warp(p, 24.0, 0.035), c = cells(q, 46.0, 0.95), s = cells(q + 0.37, 92.0, 0.9); return smoothstep(0.0, 0.26, c.x) * (0.72 + 0.28 * c.y) * 0.8 + 0.2 * smoothstep(0.0, 0.3, s.x); }',
  // the lines it gets where it is sat on and drawn together
  folds: `float ridge(vec2 p, float n, float w) { float v = abs(fbm(p, n) - 0.5); float k = 1.0 - smoothstep(0.0, w, v); return k * k; }
    float height(vec2 p) {
      vec2 q = p + 0.05 * (vec2(fbm(p + 0.13, 7.0), fbm(p.yx + 0.61, 7.0)) - 0.5);
      float a = ridge(q, 5.0, 0.05) * smoothstep(0.46, 0.66, fbm(p + 0.2, 5.0)), b = ridge(q.yx + 0.3, 9.0, 0.06) * smoothstep(0.44, 0.64, fbm(p + 0.7, 8.0)), c = ridge(q + 0.55, 15.0, 0.09) * smoothstep(0.42, 0.62, fbm(p.yx + 0.4, 11.0));
      return 1.0 - 0.62 * a - 0.42 * b - 0.26 * c;
    }`,
  weave: 'float height(vec2 p) { vec2 q = p * 56.0 + 0.10 * (vec2(fbm(p, 16.0), fbm(p.yx, 16.0)) - 0.5) * 14.0 * 0.4, i = floor(q), f = fract(q) - 0.5; float up = mod(i.x + i.y, 2.0), a = cos(f.x * 3.14159) * (0.55 + 0.45 * cos(f.y * 3.14159)), b = cos(f.y * 3.14159) * (0.55 + 0.45 * cos(f.x * 3.14159)); return mix(a, b, up) * (0.75 + 0.25 * hash(mod(i, 56.0))); }',
  // curled wool, for whatever is thick and soft
  wool: 'float height(vec2 p) { vec2 q = warp(p, 20.0, 0.06), c = cells(q, 26.0, 1.0), s = cells(q + 0.21, 58.0, 1.0); return 0.7 * smoothstep(0.0, 0.42, c.x) * (0.55 + 0.45 * c.y) + 0.3 * smoothstep(0.0, 0.4, s.x); }',
  clouds: 'float height(vec2 p) { return fbm(p, 6.0); }',
};
const STEEP = { leather: 0.028, folds: 0.05, weave: 0.022, wool: 0.05, clouds: 0.3 };

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), alone = new THREE.Scene(), still = new THREE.Camera();
quad.frustumCulled = false; alone.add(quad);
export const FLAT = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// With `over` what is there stays under it.
export function paintInto(renderer, rt, material, over = false) {
  const was = renderer.getRenderTarget(), tone = renderer.toneMapping, clear = renderer.autoClear;
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = !over;
  quad.material = material; renderer.setRenderTarget(rt); renderer.render(alone, still); renderer.setRenderTarget(was);
  renderer.toneMapping = tone; renderer.autoClear = clear;
}
export const target = (w, h, more) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, ...more });

export const tile = Object.fromEntries(Object.keys(HEIGHTS).map((k) => [k, { value: null }]));
const kept = {};
export function paintTiles(renderer) {
  for (const [name, height] of Object.entries(HEIGHTS)) {
    const size = name === 'clouds' || name === 'weave' ? 512 : 1024, rt = kept[name] ??= target(size, size);
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: `${COMMON}\n${height}\nvoid main() { float e = ${(1 / size).toFixed(6)}, h = height(u); vec2 d = vec2(height(u + vec2(e, 0.0)) - h, height(u + vec2(0.0, e)) - h) / e; gl_FragColor = vec4(clamp(d * ${STEEP[name]} * 0.5 + 0.5, 0.0, 1.0), h, 1.0); }` });
    paintInto(renderer, rt, m); m.dispose(); tile[name].value = rt.texture;
  }
}

// ---------- drawings ----------
// What wallpapers and terrazzo show, for three inks: red, green and blue say how much of each there is. They repeat too, and each is drawn the first time a wall is of it.
const TAU = Math.PI * 2, INK = ['#ff0000', '#00ff00', '#0000ff'];
function sheet(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, size, size); g.lineCap = g.lineJoin = 'round';
  for (const x of draw.whole ? [0] : [-1, 0, 1]) for (const y of draw.whole ? [0] : [-1, 0, 1]) { g.save(); g.translate(x * size, y * size); g.scale(size, size); draw(g); g.restore(); }
  return Object.assign(new THREE.CanvasTexture(c), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
}
// A leaf from a point, so long and so wide, with its rib.
function leaf(g, x, y, turn, long, wide, ink, rib) {
  g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = INK[ink]; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(long * 0.25, -wide, long * 0.75, -wide * 0.8, long, 0); g.bezierCurveTo(long * 0.75, wide * 0.8, long * 0.25, wide, 0, 0); g.fill();
  g.strokeStyle = rib; g.lineWidth = 0.0035; g.beginPath(); g.moveTo(0, 0); g.lineTo(long * 0.86, 0); for (let i = 1; i < 5; i++) for (const s of [-1, 1]) { g.moveTo(long * i * 0.17, 0); g.lineTo(long * (i * 0.17 + 0.13), s * wide * 0.52 * Math.sin(Math.PI * (i * 0.17 + 0.1))); } g.stroke(); g.restore();
}
const DRAWN = {
  // Two branches that wind upwards beside each other, with leaves, buds and berries.
  paper: (g) => {
    for (const [at, k, by] of [[0.25, 0, 1], [0.75, 1, -1]]) {
      const x = (t) => at + by * 0.085 * Math.sin(t * TAU + k * 1.3), y = (t) => 1 - t, way = (t) => Math.atan2(-1, by * 0.085 * TAU * Math.cos(t * TAU + k * 1.3));
      for (let i = 0; i < 8; i++) { const t = (i + 0.5 * k) / 8, side = i % 2 ? 1 : -1, a = way(t); leaf(g, x(t), y(t), a + side * 1.02, 0.235 + 0.03 * Math.sin(i * 2.1), 0.072, 0, INK[1]); leaf(g, x(t + 0.05), y(t + 0.05), a - side * 0.72, 0.15, 0.044, 1, INK[0]); }
      g.strokeStyle = INK[1]; g.lineWidth = 0.0095; g.beginPath(); for (let i = 0; i <= 60; i++) g[i ? 'lineTo' : 'moveTo'](x(i / 60), y(i / 60)); g.stroke();
      for (let i = 0; i < 4; i++) { const t = (i * 2 + 1.35 + 0.5 * k) / 8, a = way(t) + (i % 2 ? 0.5 : -0.5) * 1.5, X = x(t) + Math.cos(a) * 0.085, Y = y(t) + Math.sin(a) * 0.085; g.strokeStyle = INK[1]; g.lineWidth = 0.004; g.beginPath(); g.moveTo(x(t), y(t)); g.quadraticCurveTo(x(t) + Math.cos(a) * 0.05, y(t) + Math.sin(a) * 0.02, X, Y); g.stroke(); g.fillStyle = INK[2]; for (const [dx, dy, r] of [[0, 0, 0.0155], [0.026, -0.016, 0.013], [-0.007, -0.031, 0.012]]) { g.beginPath(); g.arc(X + dx, Y + dy, r, 0, TAU); g.fill(); } }
    }
  },
  // Scales one over the other, as in the picture houses of the twenties.
  fans: Object.assign((g) => {
    const R = 0.25; for (let row = 0; row < 11; row++) for (let i = 0; i < 4; i++) {
      const x = i * 0.5 - (row % 2 ? 0.25 : 0), y = row * 0.125; g.save(); g.beginPath(); g.arc(x, y, R, Math.PI, 0); g.closePath(); g.clip(); g.fillStyle = '#000'; g.fillRect(x - R, y - R, 2 * R, R); g.fillStyle = INK[1]; g.beginPath(); g.arc(x, y, R * 0.92, 0, TAU); g.fill();
      for (let k = 0; k < 9; k++) if (k % 2 === 0) { g.fillStyle = INK[0]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R * 0.80, Math.PI + (k * Math.PI) / 9, Math.PI + ((k + 1) * Math.PI) / 9); g.fill(); }
      g.strokeStyle = g.fillStyle = INK[2]; g.lineWidth = 0.009; g.beginPath(); g.arc(x, y, R * 0.965, 0, TAU); g.stroke(); g.lineWidth = 0.005; g.beginPath(); g.arc(x, y, R * 0.80, 0, TAU); g.stroke(); for (let k = 1; k < 9; k++) { const a = Math.PI + (k * Math.PI) / 9; g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.24, y + Math.sin(a) * R * 0.24); g.lineTo(x + Math.cos(a) * R * 0.80, y + Math.sin(a) * R * 0.80); g.stroke(); } g.beginPath(); g.arc(x, y, R * 0.2, 0, TAU); g.fill(); g.restore();
    }
  }, { whole: true }),
  stripes: (g) => { g.fillStyle = INK[0]; g.fillRect(0.25, 0, 0.5, 1); g.fillStyle = INK[2]; for (const x of [0.205, 0.785]) g.fillRect(x, 0, 0.010, 1); },
  // Arches in arches, from the seventies.
  arches: (g) => {
    for (const [x, y] of [[0.25, 0.5], [0.75, 0.5], [0, 1], [0.5, 1]]) for (const [r, ink] of [[0.236, 2], [0.196, 1], [0.150, 0], [0.104, 2], [0.066, 1], [0.030, 0]]) { g.fillStyle = INK[ink]; g.beginPath(); g.arc(x, y - 0.25, r, Math.PI, 0); g.lineTo(x + r, y); g.lineTo(x - r, y); g.fill(); }
  },
};
// Chips of stone: three sizes of cells that don't fill their place, the large ones on top.
const CHIPS = `vec4 chip(vec2 p, float n, float share, float gap, float salt) { vec2 c = cells(warp(p, 24.0, 0.012) + salt, n, 1.0); float id = c.y, k = step(1.0 - share, fract(id * 7.31 + salt)) * smoothstep(gap, gap + 0.035, c.x), w = fract(id * 23.7); return vec4(w < 0.45 ? 1.0 : 0.0, w >= 0.45 && w < 0.68 ? 1.0 : 0.0, w >= 0.68 ? 1.0 : 0.0, k); }
  void main() { vec3 c = vec3(0.0); vec4 k = chip(u, 78.0, 0.5, 0.20, 0.13); c = mix(c, k.rgb, k.a); k = chip(u, 42.0, 0.36, 0.17, 0.41); c = mix(c, k.rgb, k.a); k = chip(u, 22.0, 0.34, 0.15, 0.73); c = mix(c, k.rgb, k.a); gl_FragColor = vec4(c, 1.0); }`;
const drawn = {}; let chips = null;
export function drawing(name, renderer) {
  if (drawn[name]) return drawn[name];
  if (name !== 'chips') return (drawn[name] = { value: sheet(1024, DRAWN[name]) });
  const rt = chips = target(1024, 1024), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: `${COMMON}\n${CHIPS}` }); paintInto(renderer, rt, m); m.dispose(); return (drawn[name] = { value: rt.texture });
}
// Nobody is in a lounge any more: the graphics card gets its memory back. All of it is painted anew for the next one.
export function letTilesGo() { for (const rt of Object.values(kept)) rt.dispose(); for (const [name, { value }] of Object.entries(drawn)) { (chips && value === chips.texture ? chips : value).dispose(); delete drawn[name]; } chips = null; }
