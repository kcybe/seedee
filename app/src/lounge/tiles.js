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
export function paintInto(renderer, rt, material) {
  const was = renderer.getRenderTarget(), tone = renderer.toneMapping, clear = renderer.autoClear;
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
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
