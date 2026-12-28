// What some of the players are made of, close up: the grain of leatherette, the lines of brushed metal, and pale wood. All of it is worked out here once, as a small
// picture that is laid on from the front, the side and the top, and all of it is gone from afar, so that nothing shimmers.
import * as THREE from 'three';

const known = {}, hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
// Noise that goes on where it began, `n` by `m` to the picture.
const noise = (n, m, seed) => (u, v) => { const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), f = (t) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), at = (p, q) => hash(((i + p) % n) + seed, ((j + q) % m) + seed * 7); return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b; };
// A picture from a function of where one is, each from 0 to 1. The numbers are kept, the picture is the model's, whatever finish comes next.
const drawn = (k, name, w, h, paint, srgb) => (k.stock[name] ??= Object.assign(new THREE.DataTexture(known[name] ??= paint(w, h), w, h, THREE.RGBAFormat), {
  wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true, ...(srgb && { colorSpace: THREE.SRGBColorSpace }),
}));
// From how high it is to which way it slants, in red and green, and how light it is in blue.
function slants(w, h, high, light, steep) {
  const all = Float32Array.from({ length: w * h }, (_, i) => high((i % w) / w, Math.floor(i / w) / h)), out = new Uint8Array(w * h * 4), at = (x, y) => all[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set([128 + 127 * Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * steep)), 128 + 127 * Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * steep)), 255 * light(at(x, y), x / w, y / h), 255], (y * w + x) * 4);
  return out;
}
// Lays it on a material that is there already: so many of the picture to the unit, along and across, how deep, and how much lighter and darker.
function laid(m, map, size, deep, tint) {
  if (m.userData.pixel?.scan || m.transparent) return m; // wood, concrete and clear plastic are what they are
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, { uGrain: { value: map }, uFine: { value: new THREE.Vector4(...size, deep, tint) } });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vOn, vUp;\nvoid main() {\nvOn = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uGrain; uniform vec4 uFine; uniform mat3 normalMatrix; varying vec3 vOn, vUp;\nvoid main() {')
      .replace('#include <map_fragment>', `
        vec3 sideOf = pow(abs(normalize(vUp)), vec3(8.0)); sideOf /= sideOf.x + sideOf.y + sideOf.z;
        vec3 gx = texture2D(uGrain, vOn.zy * uFine.xy).rgb - 0.5, gy = texture2D(uGrain, vOn.xz * uFine.xy).rgb - 0.5, gz = texture2D(uGrain, vOn.xy * uFine.xy).rgb - 0.5;
        diffuseColor.rgb *= 1.0 + dot(vec3(gx.b, gy.b, gz.b), sideOf) * uFine.w;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * (vec3(0.0, gx.g, gx.r) * sideOf.x + vec3(gy.r, 0.0, gy.g) * sideOf.y + vec3(gz.rg, 0.0) * sideOf.z) * uFine.z);')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = normal;\n#endif');
  };
  m.customProgramCacheKey = () => `${key} laid`;
  return m;
}

/** The same material without what will be laid on it, for keys and the like. */
export function smooth(m) {
  const own = m.clone(); Object.assign(own, { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey }); own.userData = { ...m.userData };
  return own;
}
/** Leatherette: small pebbles with creases between them. */
export function leather(k, ...materials) {
  const map = drawn(k, 'leather', 96, 96, (w, h) => {
    const n = 11, at = Array.from({ length: n * n }, (_, i) => [0.15 + 0.7 * hash(i % n, i), 0.15 + 0.7 * hash(i % n + 40, i)]);
    return slants(w, h, (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const [c, d] = at[((j + q + n) % n) * n + ((i + p + n) % n)], s = i + p + c - x, t = j + q + d - y, l = s * s + t * t; if (l < a) { b = a; a = l; } else if (l < b) b = l; }
      const t = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 0.4); return t * (2 - t);
    }, (t) => 0.32 + 0.24 * t, 1.6);
  });
  for (const m of new Set(materials)) {
    if (!m.transparent && !m.userData.pixel?.scan) Object.assign(m, { roughness: Math.max(m.roughness, 0.42), clearcoat: Math.min(m.clearcoat, 0.3), clearcoatRoughness: Math.max(m.clearcoatRoughness, 0.4) }); // it is never as glossy as a toy: each pebble would sparkle
    laid(m, map, [13, 13], 0.55, 0.9);
  }
}
/** Brushed along x, or along z on a side. */
export function brushed(k, ...materials) {
  const map = drawn(k, 'brushed', 64, 256, (w, h) => { const rows = [noise(3, 256, 1), noise(2, 64, 5), noise(2, 11, 9)]; return slants(w, h, (u, v) => rows[0](u, v) * 0.6 + rows[1](u, v) * 0.4, (t, u, v) => 0.5 + (rows[1](u, v) - 0.5) * 0.35 + (rows[2](u, v) - 0.5) * 0.3, 0.9); });
  for (const m of new Set(materials)) if (m.metalness === 1) laid(m, map, [0.7, 2.3], 0.16, 0.5);
}
/** Oiled beech or elm: of its own colour, whatever the finish. For what has a uv that goes along the grain first. */
export function timber(k, colour) {
  const map = drawn(k, 'timber', 256, 256, (w, h) => {
    const out = new Uint8Array(w * h * 4), wave = noise(2, 3, 3), sway = noise(3, 7, 4), pores = noise(9, 128, 6), broad = noise(1, 5, 8);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, ring = (v * 9 + wave(u, v) * 3.2 + sway(u, v) * 0.7) % 1, t = 235 - 62 * ring ** 3 * (ring > 0.94 ? (1 - ring) / 0.06 : 1) - 34 * (pores(u, v) > 0.62 ? 1 : pores(u, v)) + 18 * broad(u, v); out.set([Math.min(255, t + 6), t * 0.965, t * 0.9, 255], (y * w + x) * 4); }
    return out;
  }, true);
  return k.keep(new THREE.MeshPhysicalMaterial({ map, color: colour, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 }));
}
