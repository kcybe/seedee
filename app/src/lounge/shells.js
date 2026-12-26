// The rooms themselves: floor, walls, window and the light in them. Each is as wide and deep as the others, so that whatever stands in
// one can stand in another.
import * as THREE from 'three';
import { SCANNED, surface } from '../cd/surfaces.js';
import { ROOMS, leaves, HASH } from '../cd/rooms.js';
import { THEMES } from '../lib/looks.ts';
import { box } from './shape.js';
import { FLAT, paintInto, target, tile } from './tiles.js';
import { FLOOR_SHADE, ROOM, made, stuff, under } from './stuff.js';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, R = W / 2, BACK = -D / 2, NEAR = 46;

export const SHELLS = {
  parlour: {
    name: 'Evening', look: 'walnut', wall: '#83604a', trim: '#3a2115', floor: 'boards', ceiling: '#4b2e20', lit: 1,
    env: { walls: ['#1d140f', '#6d5a49'], boxes: [[10, 5, [6, 12, 6], 2.6, '#ffe2bd'], [3, 9, [-12, 5, 4], 1.6, '#ffc58a'], [14, 2.4, [0, 6, 13], 1.3, '#ffe9d2'], [4, 4, [10, 5, -8], 2.2, '#ffcf98']], power: 0.42 },
    key: { from: [17, 30, 26], to: [-1, 2, -3], angle: 0.52, power: 3600, colour: '#fff2e4', blur: 9 }, fill: { at: [-4, 15, 12], power: 90, colour: '#ffe2c4' },
    view: { az: -7, el: 9.5 }, places: ['left', 'right', 'west'], ink: '#fdf4e4', room: '#2b170d', dark: true,
  },
  daylight: {
    name: 'Daylight', look: 'daylight', wall: '#f0ede6', trim: '#f4f2ed', floor: 'herringbone', ceiling: '#f4f2ee', lit: 0.35, leaves: true,
    window: { side: 'left', from: -10.6, to: -0.6, low: 5.2, high: 20.6, across: 2, down: 3 },
    env: { walls: ['#b9b4aa', '#f2f1ee'], boxes: [[9, 12, [-13, 7, 2], 4.2, '#f3f6ff'], [14, 6, [2, 12, 0], 1.0, '#ffffff'], [16, 3, [0, 5, 13], 0.8, '#fff8ee']], power: 0.86 },
    key: { from: [-58, 47, 29], to: [2, 1.5, -8], angle: 0.17, power: 31000, colour: '#fff1da', blur: 4, sun: true }, fill: { at: [-9, 13, -4], power: 130, colour: '#eaf1ff' },
    view: { az: 13, el: 9 }, places: ['right', 'left', 'east'], ink: '#26241f', room: '#e6e2da', dark: false,
  },
  city: {
    name: 'Rain', look: 'rain', wall: '#5f6c79', trim: '#1c2024', floor: 'dark', ceiling: '#1b2025', lit: 1, alive: true, shine: 0.55,
    window: { side: 'back', from: -0.2, to: 15.4, low: 3.2, high: 21.6, across: 3, down: 1 },
    env: { walls: ['#0a0a0c', '#23262d'], boxes: [[12, 9, [5, 5, -12], 1.6, '#93a9c2'], [1, 7, [-12, 3, -3], 3, '#ffb27c'], [10, 1.4, [0, 9, 10], 1.4, '#f3e6d6'], [4, 4, [11, 6, 6], 2.0, '#ffdcb4']], power: 1.5 },
    key: { from: [16, 27, -40], to: [1, 0, 1], angle: 0.42, power: 3000, colour: '#a9c4e8', blur: 9, pane: true }, fill: { at: [-5, 14, 11], power: 760, colour: '#ffe6cf' }, close: 2.2,
    view: { az: 4, el: 8 }, places: ['left', 'west', 'east'], ink: '#edf2f6', room: '#0b1118', dark: true,
  },
  studio: {
    name: 'Studio', look: 'studio', wall: '#dcdad6', trim: '#e8e6e2', floor: 'concrete', ceiling: '#e6e6e7', lit: 0.6,
    env: { walls: ['#97979b', '#e6e6e9'], boxes: [[12, 8, [-3, 12, 3], 3.2, '#ffffff'], [4, 10, [-12, 5, 5], 2.4, '#ffffff'], [16, 2, [0, 5, 13], 1.2, '#ffffff']], power: 0.78 },
    key: { from: [-22, 34, 24], to: [0, 1, -4], angle: 0.5, power: 4300, colour: '#ffffff', blur: 10 }, fill: { at: [6, 16, 8], power: 190, colour: '#ffffff' },
    view: { az: -6, el: 10 }, places: ['left', 'right', 'west'], ink: '#1d1d1f', room: '#cfcfd2', dark: false,
  },
};

const srgb = (hex) => new THREE.Color(hex);
// Boards, laid in different ways: gives the colour, how rough, and the joints.
const FLOORS = {
  boards: { scan: 'walnut', tone: '#6b412a', rough: 0.42, coat: 0.25, size: 'vec2(1.55, 15.0)', turned: true, strong: 0.95 },
  dark: { scan: 'walnut', tone: '#2e2620', rough: 0.24, coat: 0.6, size: 'vec2(2.1, 19.0)', turned: true, strong: 0.8 },
  herringbone: { scan: 'walnut', tone: '#d6b88f', rough: 0.55, coat: 0.12, strong: 0.36 },
  concrete: { scan: 'concrete', tone: '#aaa7a2', rough: 0.62, coat: 0.15, strong: 0.8 },
};
function floorMaterial(kind, mirror, shine = 0) {
  const f = FLOORS[kind], herring = kind === 'herringbone', m = new THREE.MeshPhysicalMaterial({ color: f.tone, roughness: f.rough, clearcoat: f.coat, clearcoatRoughness: f.rough * 0.6 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uScan: surface(f.scan, () => floorMaterial.stir?.()), uUnder: under, uClouds: tile.clouds, uMirror: mirror.map, uMirrored: mirror.matrix, uShine: { value: shine } });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWorld; varying vec4 vMirror; uniform mat4 uMirrored;\nvoid main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; vMirror = uMirrored * vec4(vWorld, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', /* glsl */`
      varying vec3 vWorld; varying vec4 vMirror; uniform sampler2D uScan, uClouds, uMirror; uniform float uShine; ${SCANNED} ${FLOOR_SHADE}
      float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float gJoint, gShade;
      // the board below a point: how far from its edge, along it and across, and a number of its own
      vec4 board(vec2 p) {
        ${kind === 'herringbone' ? `
        const float w = 1.35, n = 5.0; vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.70711 / w, i = floor(q); float k = mod(i.x - i.y, 2.0 * n);
        bool flat_ = k < n; vec2 f = fract(q); float along = flat_ ? k + f.x : (2.0 * n - 1.0 - k) + f.y, across = flat_ ? f.y : f.x;
        vec2 id = flat_ ? vec2(i.x - k, i.y) : vec2(i.x, i.y - (2.0 * n - 1.0 - k) + 0.5);
        return vec4(min(min(along, n - along), min(across, 1.0 - across)) * w, along * w, across * w, hash1(id));` : kind === 'concrete' ? `
        vec2 c = vec2(9.0, 9.0), q = mod(p + 4.5, c), e = min(q, c - q); return vec4(min(e.x, e.y), p.x, p.y, hash1(floor((p + 4.5) / c)));` : `
        vec2 b = ${f.size}; float row = floor(p.x / b.x), at = p.y / b.y + hash1(vec2(row, 7.0)), i = floor(at); vec2 r = vec2(fract(p.x / b.x) * b.x, fract(at) * b.y);
        return vec4(min(min(r.x, b.x - r.x), min(r.y, b.y - r.y)), r.y, r.x, hash1(vec2(row, i)));`}
      }
      void main() {`)
      .replace('#include <map_fragment>', /* glsl */`
        vec4 bd = board(vWorld.xz); float px = fwidth(vWorld.x) + fwidth(vWorld.z);
        gJoint = 1.0 - smoothstep(0.012, 0.03 + px * 0.7, bd.x); gShade = floorShade(vWorld.xz);
        float fig = ${kind === 'concrete' ? 'mix(scanned(uScan, vWorld.xz * 0.11), scanned(uScan, vWorld.zx * 0.031 + 0.3), 0.6)' : 'scanned(uScan, vec2(bd.y * 0.115 + bd.w * 5.0, bd.z * 0.15 + bd.w * 9.0))'};
        diffuseColor.rgb *= mix(vec3(1.0), vec3(fig, pow(fig, 1.1), pow(fig, 1.2)), ${f.strong.toFixed(2)}) * (${kind === 'concrete' ? '0.95 + 0.08' : '0.80 + 0.36'} * bd.w);
        diffuseColor.rgb *= 1.0 - ${kind === 'concrete' ? '0.4' : herring ? '0.42' : '0.72'} * gJoint;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.22 * (texture2D(uClouds, vWorld.xz * 0.05).b - 0.5) + 0.3 * gJoint + 0.08 * (bd.w - 0.5), 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec2 tilt = (vec2(bd.w, fract(bd.w * 7.3)) - 0.5) * ${kind === 'concrete' ? '0.002' : '0.012'} + (texture2D(uClouds, vWorld.xz * 0.12).rg - 0.5) * 0.03; normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        float edge = 1.0 - 0.34 * exp(-(vWorld.z - ${BACK.toFixed(2)}) * 0.55) - 0.28 * exp(-(vWorld.x - ${L.toFixed(2)}) * 0.55) - 0.28 * exp(-(${R.toFixed(2)} - vWorld.x) * 0.55);
        float dim = gShade * saturate(edge);
        reflectedLight.indirectDiffuse *= dim; reflectedLight.directDiffuse *= mix(0.62, 1.0, gShade); reflectedLight.indirectSpecular *= dim; clearcoatSpecularIndirect *= dim * ${shine ? '0.15' : '1.0'};`)
      .replace('#include <opaque_fragment>', /* glsl */`
        if (uShine > 0.0) { vec2 at = vMirror.xy / vMirror.w + (texture2D(uClouds, vWorld.xz * 0.12).rg - 0.5) * 0.012; vec3 back = vec3(0.0); for (float i = 0.0; i < 8.0; i++) { float a = i * 2.39996, r = sqrt((i + 0.5) / 8.0); back += textureLod(uMirror, at + vec2(cos(a), sin(a) * 2.2) * r * 0.007, 1.6).rgb; }
          float face = saturate(dot(normalize(vViewPosition), normal)), fres = 0.08 + 0.92 * pow(1.0 - face, 4.0); outgoingLight += back / 8.0 * uShine * fres * (1.0 - 0.7 * gJoint) * mix(0.5, 1.0, gShade); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `floor ${kind} ${shine}`; return m;
}
// Paint on plaster. Darker into the corners, and where something stands close to it.
export const wallShade = { value: null };
function wallMaterial(colour, side) {
  const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.93, specularIntensity: 0.3 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClouds: tile.clouds, uBehind: wallShade });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWorld;\nvoid main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vWorld; uniform sampler2D uClouds, uBehind;\nvoid main() {')
      .replace('#include <map_fragment>', `vec2 on = ${side === 'back' ? 'vWorld.xy' : side === 'top' ? 'vWorld.xz' : 'vWorld.zy'}; vec3 c1 = texture2D(uClouds, on * 0.045).rgb, c2 = texture2D(uClouds, on * 0.21 + 0.4).rgb; diffuseColor.rgb *= 0.93 + 0.10 * c1.b + 0.04 * c2.b;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec2 g = (c1.rg - 0.5) * 0.012 + (c2.rg - 0.5) * 0.02 + (texture2D(uClouds, on * 0.9).rg - 0.5) * 0.03; normal = normalize(normal + (viewMatrix * vec4(${side === 'back' ? 'g, 0.0' : side === 'top' ? 'g.x, 0.0, g.y' : '0.0, g.y, g.x'}, 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        float e = 1.0; ${side !== 'back' ? `e -= 0.30 * exp(-(vWorld.z - ${BACK.toFixed(2)}) * 0.42);` : ''} ${side !== 'top' ? `e -= 0.34 * exp(-vWorld.y * 0.5) + 0.22 * exp(-(${H.toFixed(1)} - vWorld.y) * 0.4);` : ''} ${side === 'back' || side === 'top' ? `e -= 0.26 * exp(-(vWorld.x - ${L.toFixed(2)}) * 0.42) + 0.26 * exp(-(${R.toFixed(2)} - vWorld.x) * 0.42);` : ''}
        ${side === 'back' ? `vec2 k = texture2D(uBehind, vec2(vWorld.x / ${W.toFixed(1)} + 0.5, vWorld.y / ${H.toFixed(1)})).rg; e *= (1.0 - 0.62 * k.r) * (1.0 - 0.5 * k.g); reflectedLight.directDiffuse *= 1.0 - 0.25 * k.r;` : ''}
        reflectedLight.indirectDiffuse *= saturate(e); reflectedLight.indirectSpecular *= saturate(e);`);
  };
  m.customProgramCacheKey = () => `wall ${side}`; return m;
}
function plane(a, b, c, d) { // corners, against the clock as it is seen
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}

// The city from high up. Towers with lights on in them, out of focus, in the haze of the rain; the cars are from the look.
const CITY = /* glsl */`
  varying vec2 u; uniform float uTime; ${HASH}
  float lights(vec2 p, vec2 n, float id, float share, out float hue) { vec2 q = p * n, i = floor(q), f = fract(q); float h = hash(i + id * 7.0); hue = hash(i.yx + id); float on = step(1.0 - share, h) * (0.35 + 0.65 * hash(i + 3.0)); return on * smoothstep(0.12, 0.26, f.x) * smoothstep(0.88, 0.74, f.x) * smoothstep(0.18, 0.36, f.y) * smoothstep(0.86, 0.68, f.y); }
  void main() {
    vec2 p = vec2(u.x * 2.0, u.y); vec3 c = mix(vec3(0.060, 0.068, 0.090), vec3(0.012, 0.020, 0.038), smoothstep(0.12, 0.95, u.y)) + vec3(0.085, 0.045, 0.022) * exp(-pow((u.y - 0.26) / 0.17, 2.0));
    for (float k = 0.0; k < 3.0; k++) {
      float n = 9.0 - 2.0 * k, x = p.x * n * 0.5 + k * 0.37 + 0.2, i = floor(x), f = fract(x), a = hash(vec2(i, k + 1.0)), b = hash(vec2(i, k + 9.0)), wide = 0.60 + 0.34 * b;
      float top = 0.30 + (0.52 - 0.10 * k) * a * (0.6 + 0.4 * b) - 0.05 * k + step(0.7, b) * step(0.35, f / wide) * step(f / wide, 0.65) * 0.05;
      float in_ = smoothstep(0.0, 0.012, f) * smoothstep(wide, wide - 0.012, f) * smoothstep(top + 0.004, top - 0.004, u.y);
      vec3 body = mix(vec3(0.040, 0.048, 0.066), vec3(0.010, 0.014, 0.022), k * 0.5) + vec3(0.03, 0.017, 0.009) * exp(-u.y * 6.0);
      float hue, l = lights(vec2(f, u.y), vec2((9.0 + 5.0 * a) * (1.0 - 0.18 * k), 58.0 - 12.0 * k), i + 31.0 * k, 0.30 + 0.24 * b, hue); vec3 warm = hue < 0.66 ? vec3(1.0, 0.68, 0.34) : hue < 0.88 ? vec3(1.0, 0.88, 0.70) : vec3(0.55, 0.80, 1.0);
      float blink = b > 0.82 ? smoothstep(0.012, 0.0, length(vec2((f - wide * 0.5) * 0.24, u.y - top - 0.012))) * (0.55 + 0.45 * sin(uTime * 1.3 + i)) : 0.0;
      c = mix(c, body + warm * l * (0.34 + 0.40 * k * 0.6), in_) + vec3(1.0, 0.12, 0.06) * blink;
    }
    for (float i = 0.0; i < 22.0; i++) { float a = hash(vec2(i, 1.0)), b = hash(vec2(i, 2.0)), way = i < 11.0 ? 1.0 : -1.0; vec2 at = vec2(fract(a + way * uTime * (0.004 + 0.003 * b)) * 2.2 - 0.1, 0.085 + 0.030 * way + 0.018 * b); float d = length((p - at) * vec2(0.78, 1.0)) / (0.019 + 0.008 * b); c += (way > 0.0 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.12, 0.06)) * (1.0 - smoothstep(0.8, 1.05, d)) * 0.5; }
    for (float i = 0.0; i < 13.0; i++) { float a = hash(vec2(i, 5.0)), b = hash(vec2(i, 6.0)), n = hash(vec2(i, 7.0)); vec2 at = vec2(2.0 * fract(a + i * 0.618), 0.10 + 0.30 * b); float d = length((p - at) * vec2(0.78, 1.0)) / (0.030 + 0.030 * n); if (d < 1.2) c += (n < 0.55 ? vec3(1.0, 0.55, 0.22) : n < 0.8 ? vec3(0.24, 0.62, 0.70) : vec3(0.92, 0.22, 0.16)) * (1.0 - smoothstep(0.86, 1.06, d)) * (0.62 + 0.38 * smoothstep(0.3, 0.95, d)) * 0.26; }
    gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
  }`;

// Builds one. What it gives: `scene` with walls and floor, `pane` with what is behind the window (a scene of its own, drawn over the rest, so
// that rain can fall without anything else being drawn again), and what moves in it.
export function buildShell(name, wallColour, renderer, mirror) {
  const S = SHELLS[name], group = new THREE.Group(), pane = new THREE.Scene(), made_ = [], time = { value: 0 };
  const mesh = (g, m, cast = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; group.add(o); return o; };
  const paint = { back: wallMaterial(wallColour ?? S.wall, 'back'), side: wallMaterial(wallColour ?? S.wall, 'side'), top: wallMaterial(S.ceiling, 'top') };
  const trim = stuff.painted(S.trim, 0.5), dark = stuff.painted('#0b0d10', 0.4), q = S.window;
  const wall = (side, from, to, low, high) => { // a piece of a wall, along z on the sides and along x at the back
    if (to - from < 0.01 || high - low < 0.01) return; const n = side === 'back' ? 1 : 1;
    mesh(side === 'back' ? plane([from, low, BACK], [to, low, BACK], [to, high, BACK], [from, high, BACK]) : side === 'left' ? plane([L, low, to], [L, low, from], [L, high, from], [L, high, to]) : plane([R, low, from], [R, low, to], [R, high, to], [R, high, from]), side === 'back' ? paint.back : paint.side);
  };
  const span = { back: [L, R], left: [BACK, NEAR], right: [BACK, NEAR] };
  for (const side of ['back', 'left', 'right']) { const [a, b] = span[side]; if (q?.side !== side) wall(side, a, b, 0, H); else { wall(side, a, q.from, 0, H); wall(side, q.to, b, 0, H); wall(side, q.from, q.to, 0, q.low); wall(side, q.from, q.to, q.high, H); } }
  mesh(plane([-60, H, BACK], [60, H, BACK], [60, H, NEAR], [-60, H, NEAR]), paint.top);
  const floor = mesh(new THREE.PlaneGeometry(120, D / 2 + NEAR).rotateX(-Math.PI / 2).translate(0, 0, (NEAR + BACK) / 2), floorMaterial(S.floor, mirror, S.shine ?? 0));
  // skirting
  const lines = [box(W, 1.0, 0.22, 0.04).translate(0, 0.5, BACK + 0.11), box(0.22, 1.0, D / 2 + NEAR, 0.04).translate(L + 0.11, 0.5, (NEAR + BACK) / 2), box(0.22, 1.0, D / 2 + NEAR, 0.04).translate(R - 0.11, 0.5, (NEAR + BACK) / 2)];
  for (const g of lines) { shaded(g); mesh(g, trim); }

  let live = null, sun = null;
  if (q) {
    const back = q.side === 'back', deep = 0.9, wide = q.to - q.from, tall = q.high - q.low, mid = (q.from + q.to) / 2, my = (q.low + q.high) / 2;
    const put = (g, along, y, out) => { if (back) g.translate(along, y, BACK + out); else g.rotateY(Math.PI / 2).translate(L + out, y, along); shaded(g); return mesh(g, back ? dark : trim, false); };
    // the reveal, a sill, and the bars
    const t = back ? 0.16 : 0.3;
    for (const y of [q.low, q.high]) put(box(wide + 0.2, 0.2, deep, 0.03), mid, y, -deep / 2 + 0.06);
    for (const x of [q.from, q.to]) put(box(0.2, tall, deep, 0.03), x, my, -deep / 2 + 0.06);
    put(box(wide + 1.0, 0.24, 1.2, 0.05), mid, q.low - 0.06, 0.25);
    for (let i = 0; i <= q.across; i++) put(box(t, tall, 0.28, 0.03), q.from + (wide * i) / q.across, my, -deep + 0.3);
    for (let i = 0; i <= q.down; i++) put(box(wide, t, 0.28, 0.03), mid, q.low + (tall * i) / q.down, -deep + 0.3);
    const glass = back ? plane([q.from, q.low, BACK - deep], [q.to, q.low, BACK - deep], [q.to, q.high, BACK - deep], [q.from, q.high, BACK - deep]) : plane([L - deep, q.low, q.to], [L - deep, q.low, q.from], [L - deep, q.high, q.from], [L - deep, q.high, q.to]);
    if (S.alive) {
      // the glass and the drops on it are the look's own; only the city is another
      const rt = target(1024, 512, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }), lights = new THREE.ShaderMaterial({ uniforms: { uTime: time }, depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: CITY });
      const own = ROOMS.city.draw, drops = own.slice(own.indexOf('// Drops that sit'), own.indexOf('// dark and polished')).replace('0.4, wet)', '4.4, wet)');
      const m = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uLive: { value: rt.texture } }, toneMapped: false,
        vertexShader: 'varying vec2 vOn; varying vec2 u; void main() { vOn = position.xy; u = vec2(0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vOn; varying vec2 u; uniform float uTime; uniform sampler2D uLive; ${HASH} vec3 light(vec3 c) { return pow(c, vec3(2.2)); } float under(float most) { return 1.0; }
          vec3 city(vec2 q, float blur) { return light(textureLod(uLive, vec2(q.x / 0.72 * 0.125 + 0.5, (q.y / 0.72 + 1.7) * 0.25), blur - 0.7).rgb); }
          ${drops}
          void main() { vec2 q = (vOn - vec2(${mid.toFixed(2)}, ${q.low.toFixed(2)})) / vec2(${(wide / 8).toFixed(3)}, ${(tall / 4).toFixed(3)}); q = vec2(q.x, q.y - 1.7); vec3 c = pane(q * 0.72); float e = min(min(vOn.x - ${q.from.toFixed(2)}, ${q.to.toFixed(2)} - vOn.x), min(vOn.y - ${q.low.toFixed(2)}, ${q.high.toFixed(2)} - vOn.y));
            c *= 0.75 + 0.25 * smoothstep(0.0, 1.2, e); gl_FragColor = vec4(pow(max(c, 0.0) * 1.35, vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0); }`,
      });
      pane.add(new THREE.Mesh(glass, m)); made_.push(rt, lights, m, glass); live = () => paintInto(renderer, rt, lights);
    } else {
      const rt = leaves(renderer), m = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uMap: { value: rt.texture } }, toneMapped: false, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 p; uniform float uTime; uniform sampler2D uMap; void main() { vec2 q = p.zy; vec2 wind = vec2(sin(uTime * 0.31), 0.6 * sin(uTime * 0.23 + 1.0)); float a = textureLod(uMap, q * 0.05 + wind * 0.002, 3.2).r, b = textureLod(uMap, q.yx * vec2(-0.09, 0.09) + 0.37 + wind.yx * 0.002, 2.6).r, up = smoothstep(4.0, 21.0, p.y);
          vec3 sky = mix(vec3(0.96, 0.97, 0.94), vec3(0.86, 0.93, 0.99), up), leaf = mix(vec3(0.62, 0.72, 0.50), vec3(0.42, 0.55, 0.36), b); vec3 c = mix(leaf, sky, saturate(0.25 + a * 0.55 + b * 0.35)); c = mix(c, vec3(1.0, 0.99, 0.95), 0.42); gl_FragColor = vec4(c, 1.0); }`.replace('void main', 'float saturate(float v) { return clamp(v, 0.0, 1.0); } void main'),
      });
      pane.add(new THREE.Mesh(glass, m)); made_.push(rt, m, glass); sun = rt;
    }
  }
  // What the key light shines through: the window with a tree before it, or nothing
  const cookie = target(1024, 1024, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const mask = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: FLAT, uniforms: { uBack: { value: new THREE.Matrix4() }, uTime: time, uMap: { value: sun?.texture ?? null } },
    fragmentShader: !q ? 'varying vec2 u; void main() { gl_FragColor = vec4(vec3(1.0 - smoothstep(0.30, 0.5, length(u - 0.5))), 1.0); }' : /* glsl */`
      varying vec2 u; uniform mat4 uBack; uniform float uTime; uniform sampler2D uMap;
      float soft(float a, float b, float s, float x) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      float bars(float x, float gap, float blur, float w) { float d = abs(fract(x / gap + 0.5) - 0.5) * gap; return smoothstep(w - blur, w + blur, d); }
      ${sun ? `float tree(vec2 q, float blur) { vec2 wind = vec2(sin(uTime * 0.31) + 0.5 * sin(uTime * 0.83 + q.y), 0.6 * sin(uTime * 0.23 + 1.0) + 0.35 * sin(uTime * 0.71 + q.x)); float near = textureLod(uMap, q * 0.15 + wind * 0.0032, blur).r, far = textureLod(uMap, q.yx * vec2(-0.12, 0.12) + 0.37 + wind.yx * 0.002, blur + 1.2).r; float edge = q.y - 0.75 * q.x - 3.2 + 0.7 * sin(q.x * 1.3 + 0.6) + 0.35 * sin(q.x * 3.1); return mix(1.0, near * mix(1.0, far, 0.65), smoothstep(-0.5, 1.6, edge)); }` : ''}
      void main() { vec4 a = uBack * vec4(u * 2.0 - 1.0, -1.0, 1.0), b = uBack * vec4(u * 2.0 - 1.0, 1.0, 1.0); vec3 p = a.xyz / a.w, d = b.xyz / b.w - p;
        ${q.side === 'back' ? `vec2 at = (p + d * ((${(BACK - 0.4).toFixed(2)} - p.z) / d.z)).xy;` : `vec2 at = (p + d * ((${(L - 0.4).toFixed(2)} - p.x) / d.x)).zy;`}
        float s = ${S.key.sun ? '0.10' : '0.55'}, k = soft(${q.from.toFixed(2)}, ${q.to.toFixed(2)}, s, at.x) * soft(${q.low.toFixed(2)}, ${q.high.toFixed(2)}, s, at.y) * bars(at.x - ${q.from.toFixed(2)}, ${((q.to - q.from) / q.across).toFixed(3)}, s, ${S.key.sun ? '0.19' : '0.05'}) * ${S.key.sun ? `bars(at.y - ${q.low.toFixed(2)}, ${((q.high - q.low) / q.down).toFixed(3)}, s, 0.19)` : '1.0'};
        ${sun ? `k *= mix(1.0, tree((at - vec2(${q.from.toFixed(2)}, ${q.low.toFixed(2)})) * vec2(0.62, 0.52), 1.4), 0.92);` : ''} gl_FragColor = vec4(vec3(k), 1.0); }`,
  });
  made_.push(cookie, mask, ...Object.values(paint), trim, dark, floor.material);
  return {
    S, name, group, pane, time, cookie, floor, paint,
    shine(light) { light.shadow.updateMatrices(light); mask.uniforms.uBack.value.multiplyMatrices(light.shadow.camera.projectionMatrix, light.shadow.camera.matrixWorldInverse).invert(); paintInto(renderer, cookie, mask); },
    live: () => live?.(), alive: S.alive ? 'pane' : S.leaves ? 'sun' : null,
    dispose() { group.traverse((o) => o.geometry?.dispose()); for (const m of made_) m.dispose(); },
  };
}
// Joinery that isn't a Piece still has to say that light gets to it.
export function shaded(g, v = [1, 0, 0.3]) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(v, i * 3); g.setAttribute('shade', new THREE.BufferAttribute(a, 3)); return g; }
export { L, R, BACK };
