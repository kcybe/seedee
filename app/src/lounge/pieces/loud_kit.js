// What the loud pieces are made with, beyond shape.js and stuff.js: forms that melt into each other, limbs, leaves with veins,
// corduroy, and light in colours.
import * as THREE from 'three';
import { V, lathe, noise, pad, smooth } from '../shape.js';
import { made } from '../stuff.js';
const { PI, sin, cos, abs, max, min, exp, hypot, sign, sqrt } = Math;

export const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), bump = (x, w) => exp(-(x * x) / (w * w)), mix = (a, b, t) => a + (b - a) * t;
export const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const lazy = (f) => { const kept = {}; return (t) => (kept[t] ??= f(t)); };
export const FLAT = [-PI / 2, 0, 0];
// Little draws where cloth is sewn, as chairs.js has them.
export const drawn = (k, f, much, seed) => { if (k.s > 1.7) return 0; const in_ = 1 - min(k.s, 1), along = k.i * f; return much * (k.s > 1 ? 0.15 : (0.15 + 6 * in_) * exp(-in_ * 9)) * (0.6 * sin(along * 2 * PI + 3 * noise(k.i * 9, seed, 0)) + 0.8 * noise(along * 1.3, seed, 3)); };
// The colour opposite to one, or near it: for pieces of several colours of which only one is chosen.
export const turned = (hex, by, l = 0, s = 0) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h, THREE.SRGBColorSpace); return `#${c.setHSL((h.h + by + 1) % 1, clamp(h.s + s), clamp(h.l + l, 0.06, 0.94), THREE.SRGBColorSpace).getHexString()}`; };

// ---------- forms ----------
export const melted = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
// `hypot` is careful about huge numbers, and slow for it; here it is asked a hundred thousand times
export const far3 = (x, y, z) => sqrt(x * x + y * y + z * z);
export const toCapsule = (x, y, z, a, b, r) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z || 1)); return far3(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - r; };
export const toEgg = (x, y, z, c, r) => { const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2], k = far3(X, Y, Z); return (k - 1) * min(r[0], r[1], r[2]) * 0.6 + (k - 1) * 0.4 * far3(r[0] * X, r[1] * Y, r[2] * Z) / (k || 1); };
// The skin of whatever `far` measures the distance to, between two corners: one point to each cell it goes through, pulled onto it.
export function skin(far, [x0, y0, z0], [x1, y1, z1], step) {
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1, at = (i, j, k) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz), own = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [], E = 0.02;
  // block by block: where the skin is far off, one look is enough for all of a block
  const B = 4, half = (B - 1) / 2, clear = half * step * sqrt(3) * 1.5;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = far(x0 + (i + half) * step, y0 + (j + half) * step, z0 + (k + half) * step), near = abs(d) < clear;
    for (let c = k; c < min(nz, k + B); c++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) v[at(a, b, c)] = near ? far(x0 + a * step, y0 + b * step, z0 + c * step) : d;
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0; const o = at(i, j, k), first = v[o] < 0; let same = true;
    for (let c = 1; c < 8 && same; c++) same = v[o + (c & 1) + nx * ((c >> 1) & 1) + nx * ny * (c >> 2)] < 0 === first;
    if (same) continue;
    for (let a = 0; a < 3; a++) for (let c = 0; c < 4; c++) { const p = [0, 0, 0]; p[(a + 1) % 3] = c & 1; p[(a + 2) % 3] = c >> 1; const q = [...p]; q[a] = 1; const A = v[o + p[0] + nx * p[1] + nx * ny * p[2]], B = v[o + q[0] + nx * q[1] + nx * ny * q[2]]; if (A < 0 === B < 0) continue; const t = A / (A - B); p[a] = t; sx += p[0]; sy += p[1]; sz += p[2]; n++; }
    let x = x0 + (i + sx / n) * step, y = y0 + (j + sy / n) * step, z = z0 + (k + sz / n) * step, gx, gy, gz;
    for (let r = 0; r < 2; r++) { const d = far(x, y, z); gx = far(x + E, y, z) - d; gy = far(x, y + E, z) - d; gz = far(x, y, z + E) - d; const l = far3(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; if (!r) { x -= gx * d; y -= gy * d; z -= gz * d; } }
    own[o] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz);
  }
  const quad = (a, b, c, d, turn) => { if (min(a, b, c, d) < 0) return; if (turn) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), in_ = v[o] < 0, Y = nx, Z = nx * ny;
    if (in_ !== v[o + 1] < 0) quad(own[o - Y - Z], own[o - Z], own[o - Y], own[o], !in_);
    if (in_ !== v[o + Y] < 0) quad(own[o - 1 - Z], own[o - Z], own[o - 1], own[o], in_);
    if (in_ !== v[o + Z] < 0) quad(own[o - 1 - Y], own[o - Y], own[o - 1], own[o], !in_);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// How much light gets to a skin past itself: with the distance at hand there's no need for blocks that stand in for it.
export function shaded(g, far, turn) { const p = g.attributes.position, n = g.attributes.normal, s = g.attributes.shade; for (let i = 0; i < p.count; i++) { let shut = 0; for (const [h, w] of [[0.3, 0.30], [0.8, 0.28], [1.7, 0.26], [3, 0.2]]) { const x = p.getX(i) + n.getX(i) * h, y = p.getY(i) + n.getY(i) * h, z = p.getZ(i) + n.getZ(i) * h, d = min(y, far(x, y, z)); if (d < h) shut += w * min(1, (h - d) / h); } s.setX(i, max(0.08, 1 - 1.1 * shut)); } if (turn) g.applyMatrix4(turn); return g; }
// Fuller towards the middle, whatever the outline is.
export const full = (k, much, soft = 0.7) => (k.s < 1 && k.side > 0 ? much * (1 - k.s ** 2) ** soft : 0);
// A sewn panel, evenly divided so that seams can be pressed into it anywhere: `wide(v)` is half its width at a height from 0 to 1, `up(x, y, e)` how
// far it stands out, with e from 0 at the edge to 1 a little way in.
export function panel(h, wide, up, { nx = 12, ny = 32, edge = 0.3, deep = 0.2 } = {}) {
  const pos = [], mark = [], idx = [], row = nx + 1;
  for (let i = 0; i <= ny; i++) for (let j = 0; j <= nx; j++) { const v = i / ny, u = (j / nx) * 2 - 1, w = wide(v), y = (v - 0.5) * h, x = u * w, near = min(w - abs(x), h / 2 - abs(y)), e = sqrt(clamp(1 - (1 - min(1, near / edge)) ** 2)); pos.push(x, y, up(x, y, e) - deep * (1 - e)); mark.push(0.5 * (1 - e) + 0.05, 0); if (i && j) { const a = (i - 1) * row + j - 1; idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); smooth(g); return g;
}
// Something long along `pts`: `r(t, a)` says how thick it is at each place and side. Where that is nothing at the ends, it is shut there.
// `where` moves the rings along it, to have more of them where it is round.
export function limb(pts, r, { n = 24, m = 16, closed = false, where } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), closed), fine = where ? 64 : n, f = curve.computeFrenetFrames(fine, closed), pos = [], idx = [], p = V();
  for (let i = 0; i <= n; i++) { const t = where ? where(i / n) : i / n, k = Math.round(t * fine); curve.getPointAt(t, p); for (let j = 0; j < m; j++) { const a = (j / m) * 2 * PI, d = r(t, a), N = f.normals[k], B = f.binormals[k]; pos.push(p.x + d * (cos(a) * N.x + sin(a) * B.x), p.y + d * (cos(a) * N.y + sin(a) * B.y), p.z + d * (cos(a) * N.z + sin(a) * B.z)); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m); idx.push(a, b, a + m, b, b + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); smooth(g); return g;
}
export const tipped = (t, much = 0.06) => sqrt(clamp(1 - (1 - min(1, t / much)) ** 2)) * sqrt(clamp(1 - (1 - min(1, (1 - t) / much)) ** 2)); // round at both ends, for limb
export { slab as brick } from '../shape.js';
// A tube bent in one plane, with corners only where there are points.
export function bow(pts, r, { m = 6, closed = false, z = 0 } = {}) {
  const N = pts.length, pos = [], nor = [], idx = [];
  pts.forEach(([x, y], i) => { const a = pts[closed ? (i + N - 1) % N : max(0, i - 1)], b = pts[closed ? (i + 1) % N : min(N - 1, i + 1)], u = [x - a[0], y - a[1]], v = [b[0] - x, b[1] - y], lu = hypot(...u) || 1, lv = hypot(...v) || 1, tx = u[0] / lu + v[0] / lv, ty = u[1] / lu + v[1] / lv, l = hypot(tx, ty) || 1, wide = 1 / max(0.6, l / (hypot(...u) && hypot(...v) ? 2 : 1)); for (let j = 0; j < m; j++) { const q = (j / m) * 2 * PI, c = cos(q), s = sin(q); pos.push(x + (-ty / l) * c * r * wide, y + (tx / l) * c * r * wide, z + s * r); nor.push((-ty / l) * c, (tx / l) * c, s); } });
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m), k = ((i + 1) % N) * m; idx.push(a, b, k + j, b, k + ((j + 1) % m), k + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// A frame's corners, exactly: `n` steps to each.
export const cornered = (w, h, r, n = 5) => [[1, -1, 1.5], [1, 1, 0], [-1, 1, 0.5], [-1, -1, 1]].flatMap(([x, y, q]) => Array.from({ length: n + 1 }, (_, i) => { const a = (q + i / n / 2) * PI; return [x * (w / 2 - r) + r * cos(a), y * (h / 2 - r) + r * sin(a)]; }));
// Corners made round, for boards that are sawn out: `r` for each of them, or one for all.
export function sawn(pts, r = 0.3) { const s = new THREE.Shape(), N = pts.length; pts.forEach((p, i) => { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], q = p[2] ?? r, to = (o) => { const l = hypot(o[0] - p[0], o[1] - p[1]), k = min(q, l / 2) / l; return [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k]; }, f = to(a), t = to(b); if (i) s.lineTo(...f); else s.moveTo(...f); s.quadraticCurveTo(p[0], p[1], ...t); }); s.closePath(); return s; }
export const board = (shape, thick, { edge = 0.05, curve = 5 } = {}) => new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * edge, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge, bevelSegments: 2, curveSegments: curve }).translate(0, 0, -thick / 2 + edge);
// What is lit from a picture needs to know where on it a corner is; a Piece doesn't keep that.
export function spread(g, w, h, x = 0, y = 0) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) - x) / w + 0.5, (p.getY(i) - y) / h + 0.5], i * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
// Something flat that lies on the floor.
export const mat = (o, thick, more = {}) => pad(o, thick, { r: thick * 0.7, rb: 0.02, crown: 0, back: 0, faces: 4, mids: 1, arc: 3, open: true, bend(p, k) { if (k.side >= 0) p.z += 0.03 * noise(p.x * 0.4, p.y * 0.4, 2); if (k.s > 0.9) { p.x += 0.05 * noise(p.y * 0.7, 3, 1); p.y += 0.05 * noise(p.x * 0.6, 7, 1); } }, mark: () => [0, 0], ...more });

// ---------- what grows ----------
// A leaf that starts at nought and goes along `way` (how far out, how steep), hanging by `droop`. `wide(t)` is half its width. The marks say
// where on the leaf one is, so that the veins can be drawn: across from 0 to 1, and along.
export function leaf({ long, wide, droop = 0.5, up = 0, cup = 0.25, wave = 0, twist = 0, curl = 0, n = 8, across = 2, seed = 1 }) {
  const pos = [], mark = [], idx = [], row = across * 2 + 1; let x = 0, y = 0, a = up;
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = wide(t) * long, roll = twist * t; if (i) { x += cos(a) * long / n; y += sin(a) * long / n; a -= droop * (0.4 + 1.2 * t) / n; }
    for (let j = -across; j <= across; j++) {
      const u = j / across, s = u * w, lift = cup * abs(s) * (1 - 0.35 * abs(u)) - curl * s * s / (w || 1) + wave * long * abs(u) * sin(t * 11 + seed * 3 + (u > 0 ? 1.9 : 0)), S = s * cos(roll) - lift * sin(roll), H = s * sin(roll) + lift * cos(roll);
      pos.push(x - sin(a) * H, y + cos(a) * H, S); mark.push(0.5 + 0.5 * u, t);
    }
    if (i) for (let j = 0; j < row - 1; j++) { const p = (i - 1) * row + j; idx.push(p, p + 1, p + row, p + 1, p + row + 1, p + row); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2)); g.setIndex(idx); smooth(g); return g;
}
export const STEM = () => [0.5, -1]; // the mark of what has no veins
export const between = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
// A pot by its outline, from the foot to the rim, and soil in it.
export function pot(c, outline, { at = [0, 0, 0], slot = 'body', wall = 0.12, soil = 0.3, n = 40 } = {}) {
  const [r, h] = outline.at(-1), fat = max(...outline.map((q) => q[0])), pts = outline.length > 3 ? new THREE.SplineCurve(outline.map((q) => new THREE.Vector2(...q))).getPoints(outline.length * 3).map((q) => [q.x, q.y]) : outline;
  c.solid(fat * 1.3, h * 0.96, fat * 1.3, [at[0], h * 0.48 + at[1], at[2]], fat * 0.6);
  c.add(slot, lathe([[0, 0.02], [outline[0][0] * 0.94, 0.02], ...pts, [r - wall * 0.3, h + 0.05], [r - wall * 0.8, h + 0.04], [r - wall, h - 0.06], [r - wall * 1.1, h - soil - 0.25]], n), { at });
  c.add('soil', lathe([[r - wall, h - soil - 0.08], [r * 0.6, h - soil], [0, h - soil + 0.05]], 20), { at });
}

// ---------- materials ----------
// One of stuff.js with something changed in its program, which then needs a name of its own.
const also = (m, name, change) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { was(s, r); change(s); }; m.customProgramCacheKey = () => `${name} ${key}`; return m; };
const physical = (o) => new THREE.MeshPhysicalMaterial(o), lighter = (hex, by) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), by);

// Wide ribs that run from back to front, and along the sides.
export const corduroy = (color) => also(made(physical({ color, roughness: 0.9, specularIntensity: 0.25, sheen: 1, sheenRoughness: 0.45, sheenColor: lighter(color, 0.22) }), { grain: ['clouds', 0.7, 0.05], dirt: 0.12 }), 'corduroy', (s) => {
  s.fragmentShader = s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 rib = vec2(vAt.x, vAt.z) * 33.0, thin = 1.0 - smoothstep(1.1, 2.6, fwidth(rib)); float sideways = smoothstep(0.35, 0.65, sd.x);
      diffuseColor.rgb *= 1.0 - 0.34 * mix(thin.x * pow(0.5 - 0.5 * cos(rib.x), 3.0), thin.y * pow(0.5 - 0.5 * cos(rib.y), 3.0), sideways);`)
    .replace('slope -= dot(slope, on) * on;', 'slope += vec3(-sin(rib.x) * thin.x * (1.0 - sideways), 0.0, -sin(rib.y) * thin.y * sideways) * 0.55; slope -= dot(slope, on) * on;');
});
// Leaves: light comes through them, the veins are paler, and below they are dull. Each leaf has a green of its own (`ink`).
export const foliage = (vein = '#a9c07a', gloss = 0.5) => also(made(physical({ color: '#ffffff', vertexColors: true, roughness: gloss, specularIntensity: 0.45, side: THREE.DoubleSide }), { grain: ['clouds', 1.4, 0.08], dirt: 0.3, rough: 0.25 }), 'foliage', (s) => {
  s.uniforms.uVein = { value: new THREE.Color(vein) };
  s.fragmentShader = s.fragmentShader
    .replace('void main() {', 'uniform vec3 uVein;\nvoid main() {')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float across = abs(vShade.y * 2.0 - 1.0), along = vShade.z, isLeaf = step(0.0, along), rung = along * 9.0 - across * 1.5, fine = 1.0 - smoothstep(0.15, 0.5, fwidth(rung));
      float rib = smoothstep(0.10, 0.02, across * (0.6 + along)) * isLeaf, side_ = smoothstep(0.86, 1.0, abs(fract(rung) * 2.0 - 1.0)) * (1.0 - across) * fine * isLeaf;
      diffuseColor.rgb *= mix(1.0, 0.80 + 0.32 * across * (0.4 + gCloud), isLeaf);
      diffuseColor.rgb = mix(diffuseColor.rgb, uVein, 0.62 * rib + 0.26 * side_);
      if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.50, 0.30), 0.30);`)
    .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n reflectedLight.directDiffuse += saturate( - dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor * vec3( 1.25, 1.1, 0.35 ) ) * 0.6;'));
});
// Red and orange get yellow where they are hottest, blue and violet pale.
const hot = (hex, by) => { const c = new THREE.Color(hex); return c.r > c.b * 1.6 ? c.lerp(new THREE.Color('#ffcf70'), by * 1.3) : c.lerp(new THREE.Color('#ffffff'), by); };
// Glass or plastic with a light in it that keeps its colour, brightest around the bulb.
export const lantern = (color, lit, { bulb = 0, reach = 2, power = 1, core = 0.35 } = {}) => {
  const m = made(physical({ color, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.2, side: THREE.DoubleSide }), { dirt: 0, glow: {
    uniforms: { uLit: lit, uWarm: { value: new THREE.Color(color) }, uCore: { value: hot(color, core) }, uBulb: { value: new THREE.Vector3(bulb, reach, power) } }, pars: 'uniform float uLit; uniform vec3 uWarm, uCore, uBulb;',
    light: '{ float q = (vAt.y - uBulb.x) / uBulb.y, k = 0.34 + 0.8 * exp(-q * q * 1.4), face = abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += mix(uWarm, uCore, k * face * face) * k * (0.62 + 0.38 * face) * uLit * uBulb.z; }' } });
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `lantern ${key}`; return m;
};
export const glass = (color, lit, opacity = 0.3) => new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 0.3 * max(0.5, lit.value), roughness: 0.06, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, depthWrite: false });
// A tube of light: nearly white where one looks into the middle of it, and full of its colour at the sides.
export function tube(color, bright = 1.7) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(bright) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vN, vE;\nvoid main() { vN = normalMatrix * normal; vE = -(modelViewMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vN, vE;\nvoid main() {').replace('#include <map_fragment>', 'float into = abs(dot(normalize(vN), normalize(vE))); diffuseColor.rgb = mix(diffuseColor.rgb * (0.55 + 0.45 * into), vec3(1.5), 0.72 * smoothstep(0.62, 1.0, into));');
  };
  m.customProgramCacheKey = () => 'tube'; return m;
}
export const screen = (map, bright = 1) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(bright, bright, bright) });
// What a sign throws on the wall behind it. In a bright room there's little of it to be seen.
export function halo(map, color, lit, bright = 0.8) {
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(color).multiplyScalar(bright), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false }); // light is added, and covers no more than it is bright: in a small picture without a ground it would be a black board
  m.onBeforeCompile = (s) => { s.uniforms.uLit = lit; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uLit;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= uLit * uLit; diffuseColor.a = min(1.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));'); }; m.customProgramCacheKey = () => 'halo'; return m;
}
// Lacquer: smooth, deep, and without a mark on it.
export const lacquer = (color, roughness = 0.3) => made(physical({ color, roughness, clearcoat: 0.7, clearcoatRoughness: 0.1 }), { rough: 0.08, dirt: 0 });
// Wool in small loops, drawn tight.
export const boucle = (color) => made(physical({ color, roughness: 1, specularIntensity: 0.15, sheen: 0.7, sheenRoughness: 0.7, sheenColor: lighter(color, 0.2) }), { grain: ['wool', 0.95, 0.75], dirt: 0.36 });
// Split cane, woven close.
export const rattan = (color) => made(physical({ color, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5, side: THREE.DoubleSide }), { grain: ['weave', 0.17, 1.2], dirt: 0.6 });
// Long wool. What each corner says of light is told by the thread instead: `shade.y` is the tuft and how far across it, `shade.z` how far along. Between the threads there is nothing.
export function shaggy(color) {
  const m = made(physical({ color, roughness: 1, specularIntensity: 0.12, sheen: 0.5, sheenRoughness: 0.8, sheenColor: lighter(color, 0.12), side: THREE.DoubleSide }), { grain: ['wool', 0.42, 0.25], dirt: 0.1 }), was = m.onBeforeCompile;
  // soft edges without sorting: a thread covers as many samples of a pixel as it is wide there. What is behind it stays as solid as it was
  Object.assign(m, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = (s) => {
    was(s); s.fragmentShader = s.fragmentShader.replace('uniform mat3 normalMatrix;', 'uniform mat3 normalMatrix; float by(float n) { return fract(sin(n * 12.9898) * 43758.5453); }')
      .replace('diffuseColor.rgb *= 0.86 + 0.28 * gCloud;', `{ float tuft = floor(vShade.y * 0.5), along = vShade.z, across = vShade.y - 2.0 * tuft - 0.5, one = by(tuft + 0.31), two = by(tuft + 0.77);
        // the threads of a tuft lean together towards its tip, and none is quite straight
        across = (across + 0.16 * sin(along * (2.0 + 3.0 * one) + two * 6.0) * along) / (1.0 - 0.62 * along * along) + 0.5;
        float at = across * 6.0, n = floor(at), own = by(n * 7.13 + tuft * 1.37), off = abs(fract(at + 0.22 * sin(along * 5.0 + own * 6.0)) - 0.5), wide = 0.56 - 0.34 * along * along, blur = max(fwidth(vShade.y) * 6.0 / (1.0 - 0.62 * along * along), 0.02);
        diffuseColor.a = clamp((wide - off) / blur + 0.5, 0.0, 1.0) * clamp((0.70 + 0.30 * own - along) / max(fwidth(along), 0.02) + 0.5, 0.0, 1.0) * clamp((0.5 - abs(across - 0.5)) * 6.0 / blur + 0.5, 0.0, 1.0);
        if (diffuseColor.a < 0.06) discard;
        diffuseColor.rgb *= mix(0.50, 1.04, smoothstep(0.0, 0.75, along)) * (0.90 + 0.14 * own) * (0.88 + 0.20 * one) * (1.0 - 0.22 * smoothstep(0.4, 1.0, off / wide)); }`)
      .replace(/\* faceDirection;/g, ';'); };
  m.customProgramCacheKey = () => 'shaggy'; return m;
}
// A mirror shows no room of ours, only its light; so that it isn't grey, some of what mirrors do is drawn on it.
export const mirror = (map) => new THREE.MeshStandardMaterial({ map, metalness: 0.75, roughness: 0.16 });
// Parts of several colours that share one material: the slots named in `inks` are drawn into `slot`, each in its own.
export const inked = (c, slot, inks) => { const add = c.add; c.add = (s, g, o = {}) => add.call(c, inks[s] ? slot : s, g, inks[s] ? { ...o, ink: inks[s] } : o); return c; };
// How something that points up has to be turned to point along `n`.
export const facing = (n, up = V(0, 1, 0)) => new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, n.clone().normalize())).toArray().slice(0, 3);
