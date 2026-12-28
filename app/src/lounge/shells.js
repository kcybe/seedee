// The rooms themselves: floor, walls, window and the light in them. Each is as wide and deep as the others, so that whatever stands in
// one can stand in another.
import * as THREE from 'three';
import { SCANNED, letGo, surface } from '../cd/surfaces.js';
import { ROOMS, leaves, HASH } from '../cd/rooms.js';
import { box } from './shape.js';
import { FLAT, drawing, paintInto, target, tile } from './tiles.js';
import { FLOORS as FLOOR_KINDS } from './finishes.js';
import { FLOOR_SHADE, ROOM, made, stuff, under } from './stuff.js';
import { frameOf, letFramesGo } from './frames.js';
import { DEEP, inRoom, lightOf, outline } from './openings.js';
import { Outside } from './outside.js';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, R = W / 2, BACK = -D / 2, NEAR = 46, AHEAD = D / 2 + 3, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Each kind of light. `outside` is what there is behind windows that somebody puts in (outside.js, and openings.js for the light that comes in by them): how much window its fill was made for (`usual`), whether that is
// the sky's (`sky`), whether the first box of `env` is a window (`box`) or how bright one is and in which colour (`glow`), and from where the light comes, with windows on one side, only at the back (`behind`), and both
// (`corner`). `bare` is what is another in a room that lives of its windows, for when it has none.
export const SHELLS = {
  parlour: {
    name: 'Evening', look: 'walnut', wall: '#83604a', trim: '#3a2115', floor: 'boards', ceiling: '#4b2e20', lit: 1,
    env: { walls: ['#1d140f', '#6d5a49'], boxes: [[10, 5, [6, 12, 6], 2.6, '#ffe2bd'], [3, 9, [-12, 5, 4], 1.6, '#ffc58a'], [14, 2.4, [0, 6, 13], 1.3, '#ffe9d2'], [4, 4, [10, 5, -8], 2.2, '#ffcf98']], power: 0.42 },
    key: { from: [17, 30, 26], to: [-1, 2, -3], angle: 0.52, power: 3600, colour: '#fff2e4', blur: 9 }, fill: { at: [-4, 15, 12], power: 90, colour: '#ffe2c4' },
    view: { az: -7, el: 9.5 }, places: ['left', 'right', 'west'], ink: '#fdf4e4', room: '#2b170d', dark: true,
    outside: { kind: 'street', usual: 160, glow: [0.5, '#8294b8'] },
  },
  daylight: {
    name: 'Daylight', look: 'daylight', wall: '#f0ede6', trim: '#f4f2ed', floor: 'herringbone', ceiling: '#f4f2ee', lit: 0.35, leaves: true,
    window: { side: 'left', from: -10.6, to: -0.6, low: 5.2, high: 20.6, across: 2, down: 3 },
    env: { walls: ['#b9b4aa', '#f2f1ee'], boxes: [[9, 12, [-13, 7, 2], 4.2, '#f3f6ff'], [14, 6, [2, 12, 0], 1.0, '#ffffff'], [16, 3, [0, 5, 13], 0.8, '#fff8ee']], power: 0.86 },
    key: { from: [-58, 47, 29], to: [2, 1.5, -8], angle: 0.17, power: 31000, colour: '#fff1da', blur: 12, sun: true }, fill: { at: [-9, 13, -4], power: 130, colour: '#eaf1ff' },
    view: { az: 13, el: 9 }, places: ['right', 'left', 'east'], ink: '#26241f', room: '#e6e2da', dark: false,
    outside: { kind: 'garden', usual: 154, sky: true, box: true, light: { side: [58, 47, 29], behind: [52, 47, -38] } },
    bare: { key: { from: [-20, 34, 24], to: [0, 1, -4], angle: 0.46, power: 5200, colour: '#ffefd6', blur: 9 }, fill: { at: [6, 16, 8], power: 110, colour: '#fff6ea' }, env: { walls: ['#a9a49a', '#efece4'], boxes: [[14, 6, [2, 12, 0], 1.6, '#fffaf0'], [16, 3, [0, 5, 13], 1.0, '#fff8ee']], power: 0.68 } },
  },
  city: {
    name: 'Rain', look: 'rain', wall: '#5f6c79', trim: '#1c2024', floor: 'dark', ceiling: '#1b2025', lit: 1, alive: true, shine: 0.55,
    window: { side: 'back', from: -0.2, to: 15.4, low: 3.2, high: 21.6, across: 3, down: 1 },
    env: { walls: ['#0a0a0c', '#23262d'], boxes: [[12, 9, [5, 5, -12], 1.6, '#93a9c2'], [1, 7, [-12, 3, -3], 3, '#ffb27c'], [10, 1.4, [0, 9, 10], 1.4, '#f3e6d6'], [4, 4, [11, 6, 6], 2.0, '#ffdcb4']], power: 1.5 },
    key: { from: [16, 27, -40], to: [1, 0, 1], angle: 0.42, power: 3000, colour: '#a9c4e8', blur: 9, pane: true }, fill: { at: [-5, 14, 11], power: 760, colour: '#ffe6cf' }, close: 2.2,
    view: { az: 4, el: 8 }, places: ['left', 'west', 'east'], ink: '#edf2f6', room: '#0b1118', dark: true,
    outside: { kind: 'city', usual: 287, box: true, light: { side: [44, 27, 16], behind: [16, 27, -40], corner: [38, 27, -32] } },
    bare: { key: { from: [17, 30, 26], to: [-1, 2, -3], angle: 0.52, power: 2400, colour: '#ffeeda', blur: 9 } },
  },
  studio: {
    name: 'Studio', look: 'studio', wall: '#dcdad6', trim: '#e8e6e2', floor: 'concrete', ceiling: '#e6e6e7', lit: 0.6,
    env: { walls: ['#97979b', '#e6e6e9'], boxes: [[12, 8, [-3, 12, 3], 3.2, '#ffffff'], [4, 10, [-12, 5, 5], 2.4, '#ffffff'], [16, 2, [0, 5, 13], 1.2, '#ffffff']], power: 0.78 },
    key: { from: [-22, 34, 24], to: [0, 1, -4], angle: 0.5, power: 4300, colour: '#ffffff', blur: 10 }, fill: { at: [6, 16, 8], power: 190, colour: '#ffffff' },
    view: { az: -6, el: 10 }, places: ['left', 'right', 'west'], ink: '#1d1d1f', room: '#cfcfd2', dark: false,
    outside: { kind: 'sky', usual: 160, sky: true, glow: [3.4, '#f4f8ff'] },
  },
  sunset: {
    name: 'Sunset', look: 'walnut', wall: '#e0bd9c', trim: '#f0e0cc', floor: 'boards', tone: '#9a6440', ceiling: '#d9bda2', lit: 0.8, dusk: true,
    window: { side: 'left', from: -11.2, to: 2.2, low: 3.4, high: 20.4, across: 3, down: 2 },
    env: { walls: ['#4a3540', '#c79a86'], boxes: [[10, 9, [-13, 5, 3], 3.4, '#ff9a55'], [14, 6, [2, 12, 0], 0.7, '#c9a9c4'], [16, 3, [0, 5, 13], 0.7, '#e8c0b0']], power: 0.62 },
    key: { from: [-62, 20.5, 21], to: [3, 5.6, -11], angle: 0.19, power: 31000, colour: '#ff9c56', blur: 10, sun: true }, fill: { at: [-8, 14, 6], power: 210, colour: '#e3b6c0' },
    view: { az: 9, el: 9 }, places: ['right', 'left', 'east'], ink: '#fff3e2', room: '#7a4a38', dark: true,
    outside: { kind: 'dusk', usual: 228, sky: true, box: true, light: { side: [62, 20.5, 21], behind: [56, 20.5, -34] } },
    bare: { key: { from: [-20, 32, 24], to: [0, 1, -4], angle: 0.5, power: 3100, colour: '#ffd9b0', blur: 10 }, fill: { at: [6, 15, 8], power: 230, colour: '#ffd3b0' } },
  },
  neon: {
    name: 'Neon', look: 'studio', wall: '#57506a', trim: '#1b1923', floor: 'concrete', tone: '#4d4a58', ceiling: '#17151e', lit: 0.45, night: true, neon: true,
    env: { walls: ['#08070c', '#2b2738'], boxes: [[2, 9, [-12, 5, 4], 2.4, '#d8d0ff'], [2, 9, [12, 5, 4], 2.4, '#d8d0ff'], [12, 2, [0, 8, 12], 0.8, '#ffffff']], power: 0.5 },
    key: { from: [-26, 22, 20], to: [2, 3, -6], angle: 0.5, power: 5200, colour: '#ffffff', blur: 9 }, fill: { at: [14, 9, 6], power: 420, colour: '#ffffff' }, close: 1.4,
    view: { az: -4, el: 8.5 }, places: ['left', 'right', 'west'], ink: '#f6f2ff', room: '#0b0912', dark: true,
    outside: { kind: 'street', signs: true, usual: 160, glow: [0.6, '#8f86c8'] },
  },
  gallery: {
    name: 'Gallery', look: 'studio', wall: '#f1f0ec', trim: '#f4f3f0', floor: 'boards', tone: '#c9ab84', ceiling: '#fbfaf8', lit: 0.3, wash: true,
    env: { walls: ['#a9a6a0', '#efeeea'], boxes: [[16, 14, [0, 13, 1], 1.8, '#ffffff'], [14, 5, [0, 6, 13], 1.0, '#ffffff']], power: 0.72 },
    key: { from: [-6, 44, 26], to: [0, 1, -5], angle: 0.44, power: 3400, colour: '#fffaf2', blur: 12 }, fill: { at: [5, 17, 8], power: 160, colour: '#ffffff' },
    view: { az: 5, el: 9 }, places: ['left', 'right', 'east'], ink: '#1d1d1f', room: '#dedcd7', dark: false,
    outside: { kind: 'sky', usual: 160, sky: true, glow: [2.6, '#f6f9ff'] },
  },
};
// The two colours of neon: one like the wall, if that has one, or like the look, and one from across.
function tubes(...colours) {
  const c = colours.find((c) => { if (!c) return false; const { s, l } = hsl(c); return s > 0.3 && l > 0.12 && l < 0.9; }), h = c ? hsl(c).h : 0.915;
  return [from(h, 1, 0.56), from(h + (h > 0.12 && h < 0.45 ? 0.5 : -0.40), 1, 0.54)];
}
const GLOW = { neon: [{ value: new THREE.Color() }, { value: new THREE.Color() }] };
// Light that no lamp of three.js gives: neon that stands in the two corners at the back, or the spots of a gallery along the back wall.
const glowing = (S, side) => (S.neon ? { key: 'neon', pars: 'uniform vec3 uTubeA, uTubeB; float along(float d) { return 1.9 * exp(-d * 0.6) + 0.62 * exp(-d * 0.12); }' + (side === 'floor' ? ` // a tube as the floor shows it: a streak towards us, broader the further off it stands
 vec3 seen(vec3 c, float at) { vec3 d = normalize(vWorld - cameraPosition); vec2 to = vec2(at * ${(R - 0.42).toFixed(2)}, ${(BACK + 0.42).toFixed(2)}) - vWorld.xz, way = normalize(d.xz + (texture2D(uClouds, vWorld.xz * 0.16).rg - 0.5) * 0.05); float far = dot(to, way), off = abs(to.x * way.y - to.y * way.x), high = far * -d.y / max(length(d.xz), 0.001), w = 0.16 + 0.05 * far; return c * 1.5 * step(0.0, far) * exp(-off * off / (w * w)) * smoothstep(0.6, 2.2, high) * smoothstep(${(H - 1).toFixed(1)}, ${(H - 7).toFixed(1)}, high) * (0.2 + 0.8 * pow(1.0 + d.y, 3.0)); }` : ''), add: `{ vec3 glow = ${side === 'back' ? `uTubeA * along(vWorld.x - ${L.toFixed(2)}) + uTubeB * along(${R.toFixed(2)} - vWorld.x)` : side === 'side' ? `(vWorld.x < 0.0 ? uTubeA : uTubeB) * along(vWorld.z - ${BACK.toFixed(2)})` : `uTubeA * 0.6 * along(length(vWorld.xz - vec2(${L.toFixed(2)}, ${BACK.toFixed(2)}))) + uTubeB * 0.6 * along(length(vWorld.xz - vec2(${R.toFixed(2)}, ${BACK.toFixed(2)})))`}; reflectedLight.indirectDiffuse += diffuseColor.rgb * glow * LIT; ${side === 'floor' ? 'reflectedLight.indirectSpecular += (seen(uTubeA, -1.0) + seen(uTubeB, 1.0)) * smoothstep(0.35, 0.9, LIT) * (1.0 - 0.6 * gJoint) * (1.0 - 0.8 * roughnessFactor);' : ''} }` }
  : S.wash && side === 'back' ? { key: 'wash', pars: '', add: `{ float x = (fract((vWorld.x - ${L.toFixed(2)}) / ${(W / 5).toFixed(3)}) - 0.5) * ${(W / 5).toFixed(3)}, y = ${H.toFixed(1)} - vWorld.y, w = 0.7 + 0.21 * y; reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.96, 0.89) * 0.52 * exp(-x * x / (w * w)) * smoothstep(0.0, 3.0, y) * exp(-y * 0.09) * LIT; }` } : { key: '', pars: '', add: '' });

// ---------- what walls and floors are of ----------
const hsl = (hex) => new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace), from = (h, s, l) => new THREE.Color().setHSL(((h % 1) + 1) % 1, clamp(s, 0, 1), clamp(l, 0, 1), THREE.SRGBColorSpace);
const mix = (a, b, k) => { const A = new THREE.Color(a).convertLinearToSRGB(), B = new THREE.Color(b).convertLinearToSRGB(); return A.lerp(B, k).convertSRGBToLinear(); };
// Brown is wood, whatever else is paint.
const wooden = (hex) => { const { h, s, l } = hsl(hex); return h > 0.02 && h < 0.125 && s > 0.14 && l < 0.78; };
// What goes with a colour, so that one colour is enough for a whole wall: the skirting, the ceiling, the lower part, and three inks.
function suits(kind, colour, S) {
  const { h, s, l } = hsl(colour), pale = l > 0.62, white = mix('#f4f1ea', colour, 0.12), deep = from(h, s * 0.95, l * 0.62), gold = pale ? from(0.1, 0.42, 0.5) : from(0.112, 0.5, 0.6);
  const below = kind === 'wainscot' ? new THREE.Color(l < 0.32 ? '#43281a' : '#ece7dc') : new THREE.Color(colour);
  const inks = {
    paper: pale ? [from(h, s * 0.8, l - 0.11), from(h, s, l - 0.24), gold] : [from(h, s * 0.85, l + 0.10), from(h, s * 0.7, l + 0.24), gold],
    fans: pale ? [from(h, s, l - 0.05), from(h, s, l - 0.12), gold] : [from(h, s * 0.9, l + 0.09), from(h, s, l + 0.02), gold],
    stripes: pale ? [from(h, s, l - 0.16), from(h, s, l - 0.16), gold] : [mix('#f3ecdd', colour, 0.06), mix('#f3ecdd', colour, 0.06), gold],
    arches: [from(h + 0.055, s * 1.05, l + (pale ? -0.16 : 0.14)), from(h - 0.05, s, l * 0.6), new THREE.Color('#f1e4cb')],
  }[kind] ?? [below, below, below];
  if (kind === 'wainscot') inks[0] = below;
  const wood = kind === 'panels' ? wooden(colour) : l < 0.32;
  return { inks, wood: wood && (kind === 'panels' || kind === 'wainscot'), trim: kind === 'panels' || kind === 'wainscot' ? below : kind === 'concrete' || kind === 'brick' ? (pale ? white : mix(deep, '#26231f', 0.55)) : pale ? white : deep, ceiling: S.night ? new THREE.Color(S.ceiling) : pale ? white : mix(deep, S.dark ? '#000000' : white, S.dark ? 0.12 : 0.75) };
}
const NOISE = 'float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
// What stands out of a wall, or is sunk into it: `high` says by how much at a point, in units, `p` being along the wall from its corner and up from the
// floor. The light, and the dark in the corners, follow from it. `paint` changes the colour `c`, how `rough` it is, and with `every` what repeats is
// told how large it is, to be calm where it gets smaller than a dot of the screen.
const PANELS = /* glsl */`
  const float P = ${(W / 7).toFixed(4)};
  float line(float a, float b, float s, float x) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
  float inPanel(vec2 p, float low, float up) { float x = mod(p.x, P); return min(min(x - 0.52, P - 0.52 - x), min(p.y - low, up - p.y)); }
  float panel(float d) { return 0.13 * line(0.0, 0.30, 0.09, d) - 0.11 * smoothstep(0.24, 0.42, d) + 0.12 * smoothstep(0.80, 1.35, d); }
  float rail(float y) { return 0.10 * line(8.35, 9.25, 0.06, y) + 0.13 * line(8.75, 9.15, 0.10, y); }`;
const WALL = {
  brick: { every: 0.75, rough: 0.9, gloss: 0.3, pars: /* glsl */`
      vec4 brick(vec2 p) { p += (texture2D(uClouds, p * 0.31).rg - 0.5) * 0.07; const vec2 b = vec2(${(W / 14).toFixed(4)}, 0.7576); float row = floor(p.y / b.y), x = p.x / b.x + 0.5 * mod(row, 2.0); vec2 i = vec2(floor(x), row), f = vec2(fract(x), fract(p.y / b.y)) * b, e = min(f, b - f); return vec4(length(max(0.16 - e, 0.0)), min(e.x, e.y), hash1(i), hash1(i + 17.3)); }
      float high(vec2 p) { vec4 k = brick(p); return 0.075 * (1.0 - smoothstep(0.05, 0.15, k.x)) * (0.75 + 0.5 * k.z) + 0.016 * texture2D(uClouds, p * 0.55).b; }`,
    paint: /* glsl */`vec4 k = brick(at); float joint = smoothstep(0.085, 0.125 + px, k.x) * calm; vec3 burnt = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.22 + 0.25 * k.w) * mix(vec3(0.60, 0.56, 0.60), vec3(1.25, 1.20, 1.15), k.z); burnt = mix(burnt, burnt * vec3(0.55, 0.52, 0.55), step(0.90, k.w) * uRaw);
      c = mix(c * (0.90 + 0.16 * k.z), burnt, uRaw) * (0.80 + 0.40 * texture2D(uClouds, at * 0.42 + k.zw).b); c = mix(c, uInk0, joint);` },
  tiles: { every: 1.48, rough: 0.12, gloss: 1, coat: 0, pars: /* glsl */`
      vec4 tile(vec2 p) { const float b = ${(W / 22).toFixed(4)}; vec2 i = floor(p / b), f = fract(p / b) * b, e = min(f, b - f); return vec4(length(max(0.12 - e, 0.0)), min(e.x, e.y), hash1(i), hash1(i + 5.1)); }
      float high(vec2 p) { vec4 k = tile(p); return 0.05 * (1.0 - smoothstep(0.02, 0.115, k.x)) + 0.045 * texture2D(uClouds, p * 0.12 + k.zw).b + (vec2(k.z, k.w) - 0.5).x * 0.02 * p.x * 0.0; }`,
    paint: /* glsl */`vec4 k = tile(at); float joint = smoothstep(0.075, 0.09 + px, k.x) * calm; c *= mix(0.80, 1.14, k.z) * (0.90 + 0.20 * texture2D(uClouds, at * 0.16 + k.zw).b); c = mix(c, uInk0, joint); rough = mix(rough + 0.10 * k.w, 0.9, joint); lean = (k.wz - 0.5) * 0.05 * calm;` },
  slats: { every: 0.75, rough: 0.55, gloss: 0.5, scan: 'walnut', deep: true, pars: /* glsl */`
      const float P = ${(W / 44).toFixed(4)}, S = 0.47;
      float high(vec2 p) { float x = mod(p.x, P); return 0.05 * smoothstep(0.0, 0.05, x) * smoothstep(S, S - 0.05, x); }`,
    // Between two slats one looks at the side of one of them, or at the felt behind.
    paint: /* glsl */`float x = mod(at.x, P), id = floor(at.x / P), lit = smoothstep(0.0, px, x) * smoothstep(S + px * 0.5, S - px * 0.5, x), gap = P - S, f = x - S, way = ${'uLean'};
      float in_ = way > 0.0 ? f / way : (f - gap) / way, side = step(in_, 0.34); id = f > 0.0 && way < 0.0 ? id + 1.0 : id;
      float fig = scanned(uScan, vec2(at.y * 0.105 + hash1(vec2(id, 3.0)) * 5.0, at.x * 0.19 + hash1(vec2(id, 8.0)) * 9.0));
      vec3 wood = c * mix(vec3(1.0), vec3(fig, pow(fig, 1.1), pow(fig, 1.2)), uRaw * 0.75 + 0.12) * (0.84 + 0.32 * hash1(vec2(id, 1.0)));
      vec3 between = mix(vec3(0.012, 0.011, 0.010) + 0.02 * c, wood * mix(0.42, 0.10, saturate(in_ / 0.34)), side); c = mix(c * 0.62, mix(between, wood, lit), calm); hidden = mix(1.0, 0.45, (1.0 - lit) * calm);` },
  concrete: { every: 0.6, rough: 0.72, gloss: 0.5, scan: 'concrete', pars: /* glsl */`
      const vec2 B = vec2(${(W / 4).toFixed(4)}, 6.25);
      float hole(vec2 p) { vec2 q = mod(p, B), e = abs(abs(q - B * 0.5) - B * vec2(0.29, 0.26)); return length(e); }
      float high(vec2 p) { vec2 q = mod(p, B), e = min(q, B - q); return -0.05 * (1.0 - smoothstep(0.015, 0.06, min(e.x, e.y))) - 0.14 * (1.0 - smoothstep(0.12, 0.20, hole(p))) + 0.02 * texture2D(uClouds, p * 0.25).b; }`,
    paint: /* glsl */`vec2 i = floor(at / B), q = mod(at, B), e = min(q, B - q); float fig = mix(scanned(uScan, at * 0.10 + hash1(i) * 3.0), scanned(uScan, at.yx * 0.033 + 0.3), 0.55); c *= mix(1.0, fig, 0.75) * (0.92 + 0.15 * hash1(i + 3.0)); c *= 1.0 - 0.45 * (1.0 - smoothstep(0.015, 0.05 + px, min(e.x, e.y))) * calm; c *= 1.0 - 0.72 * (1.0 - smoothstep(0.11, 0.17 + px * 0.5, hole(at)));` },
  panels: { every: 0.3, rough: 0.5, gloss: 0.6, scan: 'walnut', pars: /* glsl */`${PANELS}
      float high(vec2 p) { float d = p.y < 8.8 ? inPanel(p, 1.75, 7.75) : inPanel(p, 9.9, 22.7); return panel(d) + rail(p.y) + 0.16 * smoothstep(23.35, 23.55, p.y) + 0.22 * smoothstep(23.95, 24.6, p.y); }`,
    paint: /* glsl */`float d = at.y < 8.8 ? inPanel(at, 1.75, 7.75) : inPanel(at, 9.9, 22.7); bool lies = d < 0.0 && (at.y > 22.7 || at.y < 1.75 || (at.y > 7.75 && at.y < 9.9)); float x = mod(at.x, P), id = floor(at.x / P + (d < 0.0 && x > P * 0.5 ? 0.5 : 0.0)) + (d > 0.0 ? 40.0 : 0.0) + (at.y < 8.8 ? 0.0 : 9.0);
      vec2 g = lies ? at.xy : at.yx; float fig = scanned(uScan, vec2(g.x * 0.085 + hash1(vec2(id, 3.0)) * 5.0, g.y * 0.12 + hash1(vec2(id, 8.0)) * 9.0)); c *= mix(vec3(1.0), vec3(fig, pow(fig, 1.12), pow(fig, 1.25)) * (0.88 + 0.24 * hash1(vec2(id, 1.0))), uRaw);` },
  wainscot: { every: 0.3, rough: 0.5, gloss: 0.6, scan: 'walnut', pars: /* glsl */`${PANELS}
      float high(vec2 p) { return p.y > 9.3 ? 0.0 : panel(inPanel(p, 1.75, 7.75)) + rail(p.y); }`,
    paint: /* glsl */`float d = inPanel(at, 1.75, 7.75), up = smoothstep(9.24, 9.24 + px, at.y); bool lies = d < 0.0 && (at.y < 1.75 || at.y > 7.75); float x = mod(at.x, P), id = floor(at.x / P + (d < 0.0 && x > P * 0.5 ? 0.5 : 0.0)) + (d > 0.0 ? 40.0 : 0.0);
      vec2 g = lies ? at.xy : at.yx; float fig = scanned(uScan, vec2(g.x * 0.085 + hash1(vec2(id, 3.0)) * 5.0, g.y * 0.12 + hash1(vec2(id, 8.0)) * 9.0)); c = mix(uInk0 * mix(vec3(1.0), vec3(fig, pow(fig, 1.12), pow(fig, 1.25)) * (0.88 + 0.24 * hash1(vec2(id, 1.0))), uRaw), c, up); rough = mix(rough, 0.93, up); c *= 1.0 - 0.35 * up * exp(-(at.y - 9.24) * 3.0);` },
};
// Wallpapers are all one and the same but for their drawing.
const PAPERS = { paper: W / 5, fans: W / 6, stripes: W / 10, arches: W / 6 };
const PAPER = { every: 0.2, rough: 0.82, gloss: 0.35, ink: true, pars: 'uniform sampler2D uDrawn; uniform float uSize; float high(vec2 p) { return 0.0; }',
  paint: 'vec3 k = texture2D(uDrawn, at / uSize).rgb; c = mix(mix(mix(c, uInk0, k.r), uInk1, k.g), uInk2, k.b); rough = mix(rough, 0.42, k.b); rough -= 0.12 * (k.r + k.g) * 0.5;' };

// Boards, laid in different ways, and what else there is to stand on: gives the colour, how rough, and the joints.
const FLOORS = {
  boards: { scan: 'walnut', tone: '#6b412a', rough: 0.42, coat: 0.25, size: 'vec2(1.55, 15.0)', turned: true, strong: 0.95 },
  dark: { scan: 'walnut', tone: '#2e2620', rough: 0.24, coat: 0.6, size: 'vec2(2.1, 19.0)', turned: true, strong: 0.8 },
  herringbone: { scan: 'walnut', tone: '#d6b88f', rough: 0.55, coat: 0.12, strong: 0.36 },
  concrete: { scan: 'concrete', tone: '#aaa7a2', rough: 0.62, coat: 0.15, strong: 0.8 },
  checks: { rough: 0.16, coat: 0.4, strong: 1, square: W / 12, joint: 0.35 },
  tiles: { rough: 0.34, coat: 0.2, strong: 1, square: W / 13, joint: 0 },
  terrazzo: { rough: 0.2, coat: 0.45, strong: 1, square: W / 4, joint: 0.25, drawn: 'chips' },
  carpet: { rough: 1, coat: 0, strong: 1, square: 90, joint: 0 },
};
function floorInks(kind, colour) {
  const { h, s, l } = hsl(colour);
  if (kind === 'checks') return [1, 2, 3].map(() => new THREE.Color(l > (s > 0.3 ? 0.72 : 0.5) ? '#26231f' : '#ece5d6'));
  if (kind === 'terrazzo') return [from(h, s * 0.6, l > 0.5 ? l * 0.42 : l + 0.42), from(h + (s > 0.25 ? 0.5 : 0) + (s > 0.25 ? 0 : 0.02 - h + 0.03), 0.42, 0.52), l > 0.5 ? mix('#ffffff', colour, 0.2) : from(h, s, l * 0.5)];
  const grout = l > 0.55 ? mix(colour, '#8b857a', 0.45) : mix(colour, '#0d0c0b', 0.5); return [grout, grout, grout];
}
// How a floor is laid that has squares.
const SQUARES = {
  checks: /* glsl */`float two = mix(mod(floor(bd.y) + floor(bd.z), 2.0), 0.5, 1.0 - smoothstep(0.0, px * 0.45, bd.x)); vec2 vp = vWorld.xz * 0.045 + bd.w * 7.0; float v1 = texture2D(uClouds, vp + (texture2D(uClouds, vp * 1.7).rg - 0.5) * 0.5).b, vein = (1.0 - smoothstep(0.0, 0.035, abs(v1 - 0.5))) * smoothstep(0.35, 0.7, texture2D(uClouds, vp * 0.7 + 0.4).b);
      vec3 stone = mix(diffuseColor.rgb, uInk0, two); float pale = smoothstep(0.1, 0.5, dot(stone, vec3(0.33))); diffuseColor.rgb = stone * (0.88 + 0.2 * bd.w) * (0.90 + 0.2 * v1); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.50, 0.48, 0.45), vec3(0.42, 0.40, 0.36), pale), vein * mix(0.16, 0.34, pale));`,
  tiles: /* glsl */`diffuseColor.rgb *= mix(0.80, 1.12, bd.w) * (0.86 + 0.28 * texture2D(uClouds, vWorld.xz * 0.15 + bd.w * 3.0).b); gJoint = 1.0 - smoothstep(0.045, 0.06 + px * 0.6, bd.x); diffuseColor.rgb = mix(diffuseColor.rgb, uInk0, gJoint);`,
  terrazzo: /* glsl */`vec3 k = texture2D(uDrawn, vWorld.xz / 9.0).rgb; diffuseColor.rgb *= 0.94 + 0.12 * texture2D(uClouds, vWorld.xz * 0.08).b; diffuseColor.rgb = mix(mix(mix(diffuseColor.rgb, uInk0, k.r), uInk1, k.g), uInk2, k.b);`,
  carpet: /* glsl */`vec4 pile = vec4(texture2D(uWool, vWorld.xz * 0.30).rgb, texture2D(uClouds, vWorld.xz * vec2(0.035, 0.012)).b); diffuseColor.rgb *= mix(0.52, 1.12, pile.b) * (0.84 + 0.32 * pile.w);`,
};
function floorMaterial(kind, mirror, S, tone, renderer, stir) {
  const shine = S.shine, glow = glowing(S, 'floor'), f = FLOORS[kind], herring = kind === 'herringbone', square = !!f.square, colour = tone ?? f.tone ?? FLOOR_KINDS[kind][1], strong = { value: 0 }, inks = [0, 1, 2].map(() => ({ value: new THREE.Color() }));
  const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness: f.rough, clearcoat: f.coat, clearcoatRoughness: f.rough * 0.6 }), scan = f.scan && surface(f.scan, stir);
  if (scan) m.addEventListener('dispose', () => letGo(scan));
  m.userData = { kind, tint(c) { m.color.set(c); strong.value = f.strong * (f.scan === 'walnut' && !wooden(c) ? 0.5 : 1); if (square) floorInks(kind, c).forEach((k, i) => inks[i].value.copy(k)); } }; m.userData.tint(colour); if (!tone) strong.value = f.strong;
  if (square) m.specularIntensity = kind === 'carpet' ? 0.12 : 0.6;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uUnder: under, uClouds: tile.clouds, uMirror: mirror.map, uMirrored: mirror.matrix, uShine: { value: shine }, uStrong: strong, uInk0: inks[0], uInk1: inks[1], uInk2: inks[2] }, scan && { uScan: scan }, f.drawn && { uDrawn: drawing(f.drawn, renderer) }, kind === 'carpet' && { uWool: tile.wool }, S.neon && { uTubeA: GLOW.neon[0], uTubeB: GLOW.neon[1] });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWorld; varying vec4 vMirror; uniform mat4 uMirrored;\nvoid main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; vMirror = uMirrored * vec4(vWorld, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', /* glsl */`
      varying vec3 vWorld; varying vec4 vMirror; uniform sampler2D uClouds, uMirror${scan ? ', uScan' : ''}${f.drawn ? ', uDrawn' : ''}${kind === 'carpet' ? ', uWool' : ''}; uniform float uShine, uStrong; uniform vec3 uInk0, uInk1, uInk2; ${SCANNED} ${FLOOR_SHADE}
      ${NOISE} ${glow.pars}
      float gJoint, gShade;
      // the board below a point: how far from its edge, along it and across, and a number of its own
      vec4 board(vec2 p) {
        ${herring ? `
        const float w = 1.35, n = 5.0; vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.70711 / w, i = floor(q); float k = mod(i.x - i.y, 2.0 * n);
        bool flat_ = k < n; vec2 f = fract(q); float along = flat_ ? k + f.x : (2.0 * n - 1.0 - k) + f.y, across = flat_ ? f.y : f.x;
        vec2 id = flat_ ? vec2(i.x - k, i.y) : vec2(i.x, i.y - (2.0 * n - 1.0 - k) + 0.5);
        return vec4(min(min(along, n - along), min(across, 1.0 - across)) * w, along * w, across * w, hash1(id));` : kind === 'concrete' ? `
        vec2 c = vec2(9.0, 9.0), q = mod(p + 4.5, c), e = min(q, c - q); return vec4(min(e.x, e.y), p.x, p.y, hash1(floor((p + 4.5) / c)));` : square ? `
        const float b = ${(f.square ?? 1).toFixed(4)}; vec2 q = (p - vec2(${L.toFixed(3)}, ${BACK.toFixed(3)})) / b, r = fract(q) * b, e = min(r, b - r); return vec4(min(e.x, e.y), q, hash1(floor(q)));` : `
        vec2 b = ${f.size}; float row = floor(p.x / b.x), at = p.y / b.y + hash1(vec2(row, 7.0)), i = floor(at); vec2 r = vec2(fract(p.x / b.x) * b.x, fract(at) * b.y);
        return vec4(min(min(r.x, b.x - r.x), min(r.y, b.y - r.y)), r.y, r.x, hash1(vec2(row, i)));`}
      }
      void main() {`)
      .replace('#include <map_fragment>', /* glsl */`
        vec4 bd = board(vWorld.xz); float px = fwidth(vWorld.x) + fwidth(vWorld.z);
        gJoint = 1.0 - smoothstep(0.012, 0.03 + px * 0.7, bd.x); gShade = floorShade(vWorld.xz);
        ${square ? `${SQUARES[kind]} ${f.joint ? `diffuseColor.rgb *= 1.0 - ${f.joint.toFixed(2)} * gJoint;` : ''}` : `
        float fig = ${kind === 'concrete' ? 'mix(scanned(uScan, vWorld.xz * 0.11), scanned(uScan, vWorld.zx * 0.031 + 0.3), 0.6)' : 'scanned(uScan, vec2(bd.y * 0.115 + bd.w * 5.0, bd.z * 0.15 + bd.w * 9.0))'};
        diffuseColor.rgb *= mix(vec3(1.0), vec3(fig, pow(fig, 1.1), pow(fig, 1.2)), uStrong) * (${kind === 'concrete' ? '0.95 + 0.08' : '0.80 + 0.36'} * bd.w);
        diffuseColor.rgb *= 1.0 - ${kind === 'concrete' ? '0.4' : herring ? '0.42' : '0.72'} * gJoint;`}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.22 * (texture2D(uClouds, vWorld.xz * 0.05).b - 0.5) + 0.3 * gJoint + 0.08 * (bd.w - 0.5), 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec2 tilt = (vec2(bd.w, fract(bd.w * 7.3)) - 0.5) * ${kind === 'concrete' || square ? '0.002' : '0.012'} + (texture2D(uClouds, vWorld.xz * 0.12).rg - 0.5) * ${square ? '0.015' : '0.03'}; ${kind === 'carpet' ? 'tilt += (pile.rg - 0.5) * -0.9;' : ''} normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        float edge = 1.0 - 0.34 * exp(-(vWorld.z - ${BACK.toFixed(2)}) * 0.55) - 0.28 * exp(-(vWorld.x - ${L.toFixed(2)}) * 0.55) - 0.28 * exp(-(${R.toFixed(2)} - vWorld.x) * 0.55);
        float dim = gShade * saturate(edge);
        reflectedLight.indirectDiffuse *= dim; reflectedLight.directDiffuse *= mix(0.62, 1.0, gShade); reflectedLight.indirectSpecular *= dim;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= dim * ${shine ? '0.15' : '1.0'};
        #endif
        ${glow.add.replaceAll('LIT', 'gShade')}`)
      .replace('#include <opaque_fragment>', /* glsl */`
        if (uShine > 0.0) { vec2 at = vMirror.xy / vMirror.w + (texture2D(uClouds, vWorld.xz * 0.12).rg - 0.5) * 0.012; vec3 back = vec3(0.0); for (float i = 0.0; i < 8.0; i++) { float a = i * 2.39996, r = sqrt((i + 0.5) / 8.0); back += textureLod(uMirror, at + vec2(cos(a), sin(a) * 2.2) * r * 0.007, 1.6).rgb; }
          float face = saturate(dot(normalize(vViewPosition), normal)), fres = 0.08 + 0.92 * pow(1.0 - face, 4.0); outgoingLight += back / 8.0 * uShine * fres * (1.0 - 0.7 * gJoint) * mix(0.5, 1.0, gShade); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `floor ${kind} ${shine} ${glow.key}`; return m;
}
// Paint on plaster, or whatever else a wall is of. Darker into the corners, and where something stands close to it.
export const wallShade = { value: null }, sideShade = [{ value: null }, { value: null }], sided = { value: new THREE.Vector2() }; // the walls on the left and right have theirs only where something hangs on them (World.occlusion)
function wallMaterial(kind, colour, side, S, renderer, stir) {
  const glow = glowing(S, side), aside = side !== 'back' && side !== 'top', paper = PAPERS[kind], F = paper ? PAPER : WALL[kind], back = side === 'back', inks = [0, 1, 2].map(() => ({ value: new THREE.Color() })), raw = { value: 0 }, scan = F?.scan && surface(F.scan, stir);
  const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness: F?.rough ?? 0.93, specularIntensity: F?.gloss ?? 0.3 });
  if (scan) m.addEventListener('dispose', () => letGo(scan));
  m.userData = { kind, tint(c) {
    m.color.set(c); if (!F) return; const { s, l } = hsl(c), g = suits(kind, `#${new THREE.Color(c).getHexString()}`, S); g.inks.forEach((k, i) => inks[i].value.copy(k));
    raw.value = kind === 'brick' ? (wooden(c) || (s > 0.25 && l < 0.62 && l > 0.2) ? 1 : 0) : kind === 'slats' ? (wooden(c) ? 1 : 0) : g.wood ? 1 : 0;
    if (kind === 'brick') inks[0].value.copy(raw.value ? mix(c, '#b9ada0', 0.72) : mix(c, '#000000', 0.12)); if (kind === 'tiles') inks[0].value.copy(l > 0.5 ? mix(c, '#b8b2a6', 0.6) : mix(c, '#d8d2c4', 0.35));
  } }; m.userData.tint(colour);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClouds: tile.clouds, uBehind: wallShade }, side === 'side' && { uLeft: sideShade[0], uRight: sideShade[1], uSided: sided }, F && { uInk0: inks[0], uInk1: inks[1], uInk2: inks[2], uRaw: raw }, scan && { uScan: scan }, paper && { uDrawn: drawing(kind, renderer), uSize: { value: paper } }, S.neon && { uTubeA: GLOW.neon[0], uTubeB: GLOW.neon[1] });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWorld;\nvoid main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vWorld; uniform sampler2D uClouds, uBehind; ${side === 'side' ? 'uniform sampler2D uLeft, uRight; uniform vec2 uSided;' : ''} ${F ? `uniform vec3 uInk0, uInk1, uInk2; uniform float uRaw; ${scan ? `uniform sampler2D uScan; ${SCANNED}` : ''} ${NOISE} ${F.pars}` : ''} ${glow.pars}\nvoid main() {`)
      .replace('#include <map_fragment>', `${aside ? `bool ahead = abs(vWorld.z - ${AHEAD.toFixed(3)}) < 0.001;` : ''} vec2 on = ${back ? 'vWorld.xy' : side === 'top' ? 'vWorld.xz' : `ahead ? vec2(${(R + BACK).toFixed(3)} - vWorld.x, vWorld.y) : vWorld.zy`}; vec3 c1 = texture2D(uClouds, on * 0.045).rgb, c2 = texture2D(uClouds, on * 0.21 + 0.4).rgb; ${!F ? 'diffuseColor.rgb *= 0.93 + 0.10 * c1.b + 0.04 * c2.b;' : /* glsl */`
        vec2 at = on - vec2(${back ? L.toFixed(3) : BACK.toFixed(3)}, 0.0), wide = fwidth(at), lean = vec2(0.0); float px = max(wide.x, wide.y), calm = 1.0 - smoothstep(0.25, 0.75, px / ${F.every.toFixed(2)}), rough = roughness, hidden = 1.0;
        ${F.deep ? `vec3 eye = cameraPosition - vWorld; float uLean = ${back ? 'eye.x / eye.z' : 'ahead ? eye.x / eye.z : eye.z / abs(eye.x)'}; uLean = abs(uLean) < 0.001 ? 0.001 : uLean;` : ''}
        { vec3 c = diffuseColor.rgb; ${F.paint} diffuseColor.rgb = c * (0.95 + 0.07 * c1.b + 0.03 * c2.b); }
        ${paper ? '' : 'vec2 e = max(vec2(0.045), wide * 0.75); float h0 = high(at), hr = high(at + vec2(e.x, 0.0)), hl = high(at - vec2(e.x, 0.0)), hu = high(at + vec2(0.0, e.y)), hd = high(at - vec2(0.0, e.y)); lean += vec2(hr - hl, hu - hd) / (2.0 * e) * calm; hidden *= 1.0 - saturate(((hr + hl + hu + hd) * 0.25 - h0) * 13.0) * 0.75 * calm;'}`}`)
      .replace('#include <roughnessmap_fragment>', F ? 'float roughnessFactor = clamp(rough + 0.12 * (c1.b - 0.5), 0.04, 1.0);' : '#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec2 g = ${F && !paper ? '(c1.rg - 0.5) * 0.010 - lean' : '(c1.rg - 0.5) * 0.012 + (c2.rg - 0.5) * 0.02 + (texture2D(uClouds, on * 0.9).rg - 0.5) * 0.03'}; normal = normalize(normal + (viewMatrix * vec4(${back ? 'g, 0.0' : side === 'top' ? 'g.x, 0.0, g.y' : 'ahead ? vec3(-g.x, g.y, 0.0) : vec3(0.0, g.y, g.x)'}, 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        float e${F ? '_' : ''} = 1.0; ${side !== 'back' ? `E -= 0.30 * exp(-(vWorld.z - ${BACK.toFixed(2)}) * 0.42);` : ''} ${side !== 'top' ? `E -= 0.34 * exp(-vWorld.y * 0.5) + 0.22 * exp(-(${H.toFixed(1)} - vWorld.y) * 0.4);` : ''} ${back || side === 'top' ? `E -= 0.26 * exp(-(vWorld.x - ${L.toFixed(2)}) * 0.42) + 0.26 * exp(-(${R.toFixed(2)} - vWorld.x) * 0.42);` : ''}
        ${back ? `vec2 k = texture2D(uBehind, vec2(vWorld.x / ${W.toFixed(1)} + 0.5, vWorld.y / ${H.toFixed(1)})).rg; E *= (1.0 - 0.62 * k.r) * (1.0 - 0.5 * k.g); reflectedLight.directDiffuse *= 1.0 - 0.25 * k.r;` : side === 'side' ? `if ((vWorld.x < 0.0 ? uSided.x : uSided.y) > 0.5) { vec2 to = vec2(vWorld.z / ${D.toFixed(1)} + 0.5, vWorld.y / ${H.toFixed(1)}), k = (vWorld.x < 0.0 ? texture2D(uLeft, to).rg : texture2D(uRight, to).rg) * smoothstep(${(D / 2).toFixed(2)}, ${(D / 2 - 1.5).toFixed(2)}, vWorld.z); E *= (1.0 - 0.62 * k.r) * (1.0 - 0.5 * k.g); reflectedLight.directDiffuse *= 1.0 - 0.25 * k.r; }` : ''}
        ${F ? 'E = saturate(E) * hidden; reflectedLight.directDiffuse *= mix(1.0, hidden, 0.8); reflectedLight.directSpecular *= hidden;' : ''}
        reflectedLight.indirectDiffuse *= saturate(E); reflectedLight.indirectSpecular *= saturate(E); ${glow.add.replaceAll('LIT', 'saturate(E)')}`.replace(/\bE\b/g, F ? 'e_' : 'e'));
  };
  m.customProgramCacheKey = () => `wall ${paper ? 'paper' : F ? kind : ''} ${side} ${glow.key}`; return m;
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
// `finish` is the document's, and `wear` puts another on. `stir` is called when a scan came that something is of. `windows` are the document's too: null for the one that belongs to this light, which is built in here and
// stays as it always was, and `glaze` puts others in.
export function buildShell(name, look, renderer, mirror, finish, stir = () => {}, windows = null) {
  const S = { ...SHELLS[name], through: !!SHELLS[name].window }, wallColour = look.changes.room, group = new THREE.Group(), pane = new THREE.Scene(), made_ = [], time = { value: 0 };
  // `part`: which side of the room it is, for who wants to look in from outside
  const mesh = (g, m, part, cast = false) => { const o = new THREE.Mesh(g, m); o.userData.part = part; o.receiveShadow = true; o.castShadow = cast; group.add(o); return o; };
  const paint = {}, worn = {}, dark = stuff.painted('#0b0d10', 0.4), q = S.window;
  const wall = (side, from, to, low, high) => { // a piece of a wall, along z on the sides and along x at the back
    if (to - from < 0.01 || high - low < 0.01) return; const n = side === 'back' ? 1 : 1;
    mesh(side === 'back' ? plane([from, low, BACK], [to, low, BACK], [to, high, BACK], [from, high, BACK]) : side === 'left' ? plane([L, low, to], [L, low, from], [L, high, from], [L, high, to]) : plane([R, low, from], [R, low, to], [R, high, to], [R, high, from]), null, side);
  };
  const span = { back: [L, R], left: [BACK, NEAR], right: [BACK, NEAR] };
  const ownWalls = () => { for (const side of ['back', 'left', 'right']) { const [a, b] = span[side]; if (q?.side !== side) wall(side, a, b, 0, H); else { wall(side, a, q.from, 0, H); wall(side, q.to, b, 0, H); wall(side, q.from, q.to, 0, q.low); wall(side, q.from, q.to, q.high, H); } } };
  let own = [], ownPane = []; const mine = (build) => { const n = group.children.length, m = made_.length; build(); own.push(...group.children.slice(n)); ownPane.push(...made_.slice(m)); }; if (!windows) mine(ownWalls);
  // The room is open towards us, but from close by a sideboard that has its back to there one looks that way. This wall can only be seen from inside, so it is never in the way of anybody else.
  mesh(plane([R, 0, AHEAD], [L, 0, AHEAD], [L, H, AHEAD], [R, H, AHEAD]), null, 'front'); mesh(shaded(plane([R, 0, AHEAD - 0.22], [L, 0, AHEAD - 0.22], [L, 1, AHEAD - 0.22], [R, 1, AHEAD - 0.22]), [1, 0, 0.3]), null, 'front').userData.trim = true;
  mesh(plane([-60, H, BACK], [60, H, BACK], [60, H, NEAR], [-60, H, NEAR]), null, 'top');
  const floor = mesh(new THREE.PlaneGeometry(120, D / 2 + NEAR).rotateX(-Math.PI / 2).translate(0, 0, (NEAR + BACK) / 2), null, 'floor');
  // skirting
  for (const [g, side] of [[box(W, 1.0, 0.22, 0.04).translate(0, 0.5, BACK + 0.11), 'back'], [box(0.22, 1.0, D / 2 + NEAR, 0.04).translate(L + 0.11, 0.5, (NEAR + BACK) / 2), 'left'], [box(0.22, 1.0, D / 2 + NEAR, 0.04).translate(R - 0.11, 0.5, (NEAR + BACK) / 2), 'right']]) mesh(shaded(g, [1, side === 'back' ? 0 : 2, 0.3]), null, side).userData.trim = true;
  // Walls and floor are dressed when it's built, and whenever others are wanted. A new colour alone is only mixed anew.
  const put_ = (key, kind, build) => { if (worn[key] === kind) return false; worn[key] = kind; paint[key]?.dispose(); paint[key] = build(); return true; };
  const dress = () => { for (const o of group.children) { const { part, trim } = o.userData; if (part) o.material = trim ? paint.trim : paint[['left', 'right', 'front'].includes(part) ? 'side' : part]; else if (o.userData.plain) o.material = paint.trim; } };
  function wear(finish) {
    const [wall, colour = wallColour ?? S.wall] = finish?.wall ?? ['plaster'], [kind, tone] = finish?.floor ?? [S.floor, S.tone], own = !finish?.wall, g = own ? { trim: S.trim, ceiling: S.ceiling } : suits(wall, colour, S);
    S.shine = kind === 'carpet' ? 0 : SHELLS[name].shine ?? 0;
    for (const side of ['back', 'side']) if (!put_(side, wall, () => wallMaterial(wall, colour, side, S, renderer, stir))) paint[side].userData.tint(colour);
    if (!put_('top', 'plaster', () => wallMaterial('plaster', g.ceiling, 'top', S))) paint.top.color.set(g.ceiling);
    if (!put_('floor', kind, () => floorMaterial(kind, mirror, S, tone, renderer, stir))) paint.floor.userData.tint(tone ?? FLOORS[kind].tone ?? FLOOR_KINDS[kind][1]);
    if (!put_('trim', !!g.wood, () => (g.wood ? stuff.walnut(g.trim, 0.3) : stuff.painted(g.trim, 0.5)))) paint.trim.color.set(g.trim);
    if (S.neon) { const two = tubes(finish?.wall?.[1], wallColour, look.room, look.lamp); two.forEach((c, i) => { GLOW.neon[i].value.copy(c); if (tube[i]) tube[i].color.copy(c).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(1.5); }); S.key = { ...S.key, colour: mix(two[0], '#ffffff', 0.12) }; S.fill = { ...S.fill, colour: mix(two[1], '#ffffff', 0.12) }; }
    dress();
  }

  const tube = [];
  if (S.neon) for (const [x, side] of [[L + 0.42, 'left'], [R - 0.42, 'right']]) { const m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), o = mesh(new THREE.CylinderGeometry(0.11, 0.11, H - 3.2, 10).translate(x, H / 2 + 0.2, BACK + 0.42), m, null); o.userData.side = side; tube.push(m); made_.push(m); }

  let live = null, sun = null;
  const ownWindow = () => {
    const back = q.side === 'back', deep = 0.9, wide = q.to - q.from, tall = q.high - q.low, mid = (q.from + q.to) / 2, my = (q.low + q.high) / 2;
    const put = (g, along, y, out) => { if (back) g.translate(along, y, BACK + out); else g.rotateY(Math.PI / 2).translate(L + out, y, along); shaded(g); const o = mesh(g, back ? dark : null, q.side); o.userData.trim = !back; if (back) o.userData.part = null; o.userData.side = q.side; return o; };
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
        uniforms: { uTime: time, uLive: { value: rt.texture } }, toneMapped: false, depthWrite: false, // as in outside.js
        vertexShader: 'varying vec2 vOn; varying vec2 u; void main() { vOn = position.xy; u = vec2(0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vOn; varying vec2 u; uniform float uTime; uniform sampler2D uLive; ${HASH} vec3 light(vec3 c) { return pow(c, vec3(2.2)); } float under(float most) { return 1.0; }
          vec3 city(vec2 q, float blur) { return light(textureLod(uLive, vec2(q.x / 0.72 * 0.125 + 0.5, (q.y / 0.72 + 1.7) * 0.25), blur - 0.7).rgb); }
          ${drops}
          void main() { vec2 q = (vOn - vec2(${mid.toFixed(2)}, ${q.low.toFixed(2)})) / vec2(${(wide / 8).toFixed(3)}, ${(tall / 4).toFixed(3)}); q = vec2(q.x, q.y - 1.7); vec3 c = pane(q * 0.72); float e = min(min(vOn.x - ${q.from.toFixed(2)}, ${q.to.toFixed(2)} - vOn.x), min(vOn.y - ${q.low.toFixed(2)}, ${q.high.toFixed(2)} - vOn.y));
            c *= 0.75 + 0.25 * smoothstep(0.0, 1.2, e); gl_FragColor = vec4(pow(max(c, 0.0) * 1.35, vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0); }`,
      });
      pane.add(new THREE.Mesh(glass, m)); made_.push(rt, lights, m, glass); live = () => paintInto(renderer, rt, lights);
    } else if (S.dusk) {
      const m = new THREE.ShaderMaterial({ toneMapped: false, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 p; uniform sampler2D uClouds; float hill(float x, float a, float b) { return a * sin(x * 0.31 + b) + 0.5 * a * sin(x * 0.83 + b * 2.1) + 0.12 * a * sin(x * 3.1 + b); }
          void main() { float x = -p.z, y = p.y, up = clamp((y - 6.0) / 15.0, 0.0, 1.0); vec3 c = mix(vec3(1.0, 0.66, 0.33), mix(vec3(0.96, 0.52, 0.42), vec3(0.46, 0.40, 0.60), smoothstep(0.35, 1.0, up)), smoothstep(0.0, 0.45, up));
            float cl = texture2D(uClouds, vec2(x * 0.010, y * 0.055)).b * 0.65 + texture2D(uClouds, vec2(x * 0.031 + 0.3, y * 0.14)).b * 0.35; c = mix(c, vec3(1.0, 0.80, 0.58), smoothstep(0.52, 0.66, cl) * 0.55 * (1.0 - 0.4 * up));
            float d = length(vec2(x - 3.4, y - 8.6)); c += vec3(1.0, 0.62, 0.26) * 0.55 * exp(-d * 0.28); c = mix(c, vec3(1.0, 0.95, 0.80), 1.0 - smoothstep(1.25, 1.38, d));
            c = mix(c, vec3(0.62, 0.36, 0.38), smoothstep(0.03, -0.03, y - 7.3 - hill(x, 0.55, 1.2))); c = mix(c, vec3(0.36, 0.21, 0.27), smoothstep(0.03, -0.03, y - 6.0 - hill(x, 0.7, 4.0))); c = mix(c, vec3(0.17, 0.10, 0.15), smoothstep(0.03, -0.03, y - 4.5 - hill(x, 0.5, 2.6)));
            gl_FragColor = vec4(min(c, 1.0), 1.0); }`, uniforms: { uClouds: tile.clouds } });
      pane.add(new THREE.Mesh(glass, m)); made_.push(m, glass);
    } else {
      const rt = leaves(renderer), m = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uMap: { value: rt.texture } }, toneMapped: false, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 p; uniform float uTime; uniform sampler2D uMap; void main() { vec2 q = p.zy; vec2 wind = vec2(sin(uTime * 0.31), 0.6 * sin(uTime * 0.23 + 1.0)); float a = textureLod(uMap, q * 0.05 + wind * 0.002, 3.2).r, b = textureLod(uMap, q.yx * vec2(-0.09, 0.09) + 0.37 + wind.yx * 0.002, 2.6).r, up = smoothstep(4.0, 21.0, p.y);
          vec3 sky = mix(vec3(0.96, 0.97, 0.94), vec3(0.86, 0.93, 0.99), up), leaf = mix(vec3(0.62, 0.72, 0.50), vec3(0.42, 0.55, 0.36), b); vec3 c = mix(leaf, sky, saturate(0.25 + a * 0.55 + b * 0.35)); c = mix(c, vec3(1.0, 0.99, 0.95), 0.42); gl_FragColor = vec4(c, 1.0); }`.replace('void main', 'float saturate(float v) { return clamp(v, 0.0, 1.0); } void main'),
      });
      pane.add(new THREE.Mesh(glass, m)); made_.push(rt, m, glass); sun = rt;
    }
  }; if (q && !windows) mine(ownWindow);
  // What the key light shines through: the window with a tree before it, or nothing
  const cookie = target(1024, 1024, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const maskOf = () => new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: FLAT, uniforms: { uBack: { value: new THREE.Matrix4() }, uTime: time, uMap: { value: sun?.texture ?? null } },
    fragmentShader: !q ? 'varying vec2 u; void main() { gl_FragColor = vec4(vec3(1.0 - smoothstep(0.30, 0.5, length(u - 0.5))), 1.0); }' : /* glsl */`
      varying vec2 u; uniform mat4 uBack; uniform float uTime; uniform sampler2D uMap;
      float soft(float a, float b, float s, float x) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      float bars(float x, float gap, float blur, float w) { float d = abs(fract(x / gap + 0.5) - 0.5) * gap; return smoothstep(w - blur, w + blur, d); }
      ${sun ? `float tree(vec2 q, float blur) { vec2 wind = vec2(sin(uTime * 0.31) + 0.5 * sin(uTime * 0.83 + q.y), 0.6 * sin(uTime * 0.23 + 1.0) + 0.35 * sin(uTime * 0.71 + q.x)); float near = textureLod(uMap, q * 0.15 + wind * 0.0032, blur).r, far = textureLod(uMap, q.yx * vec2(-0.12, 0.12) + 0.37 + wind.yx * 0.002, blur + 1.2).r; float edge = q.y - 0.75 * q.x - 3.2 + 0.7 * sin(q.x * 1.3 + 0.6) + 0.35 * sin(q.x * 3.1); return mix(1.0, near * mix(1.0, far, 0.65), smoothstep(-0.5, 1.6, edge)); }` : ''}
      void main() { vec4 a = uBack * vec4(u * 2.0 - 1.0, -1.0, 1.0), b = uBack * vec4(u * 2.0 - 1.0, 1.0, 1.0); vec3 p = a.xyz / a.w, d = b.xyz / b.w - p;
        ${q.side === 'back' ? `vec2 at = (p + d * ((${(BACK - 0.4).toFixed(2)} - p.z) / d.z)).xy;` : `vec2 at = (p + d * ((${(L - 0.4).toFixed(2)} - p.x) / d.x)).zy;`}
        float s = ${S.key.sun ? '0.10' : '0.55'}, k = soft(${q.from.toFixed(2)}, ${q.to.toFixed(2)}, s, at.x) * soft(${q.low.toFixed(2)}, ${q.high.toFixed(2)}, s, at.y) * bars(at.x - ${q.from.toFixed(2)}, ${((q.to - q.from) / q.across).toFixed(3)}, s, ${S.key.sun ? '0.19' : '0.05'}) * ${S.key.sun ? `bars(at.y - ${q.low.toFixed(2)}, ${((q.high - q.low) / q.down).toFixed(3)}, s, 0.19)` : '1.0'};
        ${sun ? `k *= mix(1.0, tree((at - vec2(${q.from.toFixed(2)}, ${q.low.toFixed(2)})) * vec2(0.62, 0.52), 3.1), 0.92);` : ''} gl_FragColor = vec4(vec3(k), 1.0); }`,
  });
  let mask = null; made_.push(cookie, dark);

  // Windows that somebody has put in. The walls have holes where they are; those at the side go only as far as the floor of the small box does, and the rest of them, which that cuts away, is a piece of its own.
  let outside = null, told = false, finishOf = finish, walls = null, frames = [], brass = null; const paints = new Map(), HOLED = ['back', 'left', 'right'];
  const holed = (side, windows) => {
    const long = side === 'back' ? W : D, s = new THREE.Shape([[0, 0], [long, 0], [long, H], [0, H]].map((p) => new THREE.Vector2(...p))); s.holes = windows.filter((o) => o.side === side).map((o) => new THREE.Path(outline(o).map(([x, y]) => new THREE.Vector2(x + o.at[0], y + o.at[1]))));
    const g = new THREE.ShapeGeometry(s); if (side === 'back') g.translate(L, 0, BACK); else if (side === 'left') g.rotateY(Math.PI / 2).translate(L, 0, -BACK); else g.rotateY(-Math.PI / 2).translate(R, 0, BACK); return g;
  };
  const paintOf = (o) => { const hex = o.tint ?? (o.is === 'tall' ? '#1d2023' : null); if (!hex) return paint.trim; let m = paints.get(hex); if (!m) paints.set(hex, m = wooden(hex) ? stuff.walnut(hex, 0.3) : stuff.painted(hex, 0.42)); return m; };
  const add = (o, more) => { Object.assign(o.userData, more); o.renderOrder = 1; return o; }, away = (o) => { o.removeFromParent(); o.geometry.dispose(); };
  // Puts them where they are now: the holes, the glass and the joinery. One that is `loose` is only held before the wall. This is quick, and what light they give is for `light`.
  function hang(windows, loose) {
    if (!outside) { outside = new Outside(renderer, SHELLS[name], { time, city: CITY, tubes: GLOW.neon }); for (const o of own) away(o); for (const o of ownPane) o.dispose(); pane.clear(); own = []; ownPane = []; live = sun = mask = null; walls = HOLED.map((side) => add(mesh(new THREE.BufferGeometry(), null, side), {})); for (const side of ['left', 'right']) { wall(side, D / 2, NEAR, 0, H); own.push(add(group.children.at(-1), {})); } dress(); tell(lightOf(SHELLS[name], windows)); }
    const cut = windows.filter((o) => o !== loose); walls.forEach((o, i) => { const key = JSON.stringify(cut.filter((q) => q.side === HOLED[i])); if (o.userData.key === key) return; o.geometry.dispose(); o.geometry = holed(HOLED[i], cut); o.userData.key = key; }); outside.glaze(cut);
    brass ??= stuff.brass('#b8935a'); const old = frames; frames = [];
    for (const q of windows) for (const [slot, g] of Object.entries(frameOf(q))) {
      const at = old.findIndex((o) => o.geometry === g), o = at < 0 ? mesh(g, null, null) : old.splice(at, 1)[0]; frames.push(add(o, { hung: q, plain: slot === 'wood' && !q.tint && q.is !== 'tall', side: null, on: q.side })); o.material = slot === 'metal' ? brass : paintOf(q); if (slot === 'metal') o.layers.set(1);
      const [x, y, z] = inRoom(q.side, ...q.at, q === loose ? DEEP : 0); o.position.set(x, y, z); o.rotation.y = q.side === 'left' ? Math.PI / 2 : q.side === 'right' ? -Math.PI / 2 : 0;
    }
    for (const o of old) o.removeFromParent(); for (const [hex, m] of paints) if (!frames.some((o) => o.material === m)) { m.dispose(); paints.delete(hex); }
  }
  // What light there is. The colours of neon come from the look, and stay.
  function light(windows) {
    const from = SHELLS[name], now = windows ? lightOf(from, windows) : from, neon = (o, was) => (S.neon ? { ...o, colour: was.colour } : o); S.key = neon(now.key, S.key); S.fill = neon(now.fill, S.fill); S.env = now.env; S.through = windows ? now.through : !!q;
    if (windows) { told = true; outside.shade(S.through ? windows : []); tell(now); }
  }
  // What the outside has to know of the light, and the glass of the room.
  function tell({ sun = 0 }) {
    const { uSun, uRoom } = outside.uniforms; uSun.value = sun; uRoom.value.copy(new THREE.Color(finishOf?.wall?.[1] ?? wallColour ?? S.wall)).multiplyScalar(S.dark ? 0.12 : 0.5);
  }
  wear(finish); if (windows) { hang(windows); light(windows); }
  return {
    S, name, group, time, cookie, floor, paint, hang, light, wear(finish) { finishOf = finish; wear(finish); },
    get pane() { return outside ? outside.scene : pane; }, get theirs() { return !!outside; }, get frames() { return frames; },
    shine(light) { light.shadow.updateMatrices(light); const mask_ = outside ? outside.mask : mask ??= maskOf(); mask_.uniforms.uBack.value.multiplyMatrices(light.shadow.camera.projectionMatrix, light.shadow.camera.matrixWorldInverse).invert(); paintInto(renderer, cookie, mask_); },
    live: () => (outside ? outside.live?.() : live?.()),
    // What moves: the rain on the glass, or the leaves in the sun. While the first window is only tried the light is still the one there was, and what the sun throws must not be drawn anew.
    get alive() { return !S.through ? null : S.alive ? (outside && !outside.scene.children.length ? null : 'pane') : S.leaves && (!outside || told) ? 'sun' : null; },
    dispose() { group.traverse((o) => o.geometry?.dispose()); outside?.dispose(); letFramesGo(); for (const m of [...made_, ...Object.values(paint), ...paints.values(), brass, mask]) m?.dispose(); },
  };
}
// Joinery that isn't a Piece still has to say that light gets to it.
export function shaded(g, v = [1, 0, 0.3]) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(v, i * 3); g.setAttribute('shade', new THREE.BufferAttribute(a, 3)); return g; }
export { L, R, BACK };
