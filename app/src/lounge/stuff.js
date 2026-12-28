// What the furniture is made of. Everything is laid on from three sides, as the app does with its scans, so nothing needs to be
// unfolded. Each corner of a shape also says how much light gets to it, how creased it is there, and how worn.
import * as THREE from 'three';
import { SCANNED, letGo, surface } from '../cd/surfaces.js';
import { tile } from './tiles.js';

// How dark it is on the floor below and beside things: room.js draws it whenever something was moved. The floor is so wide and so deep.
export const ROOM = { w: 32.5, d: 27.5, h: 25 };
export const under = { value: null };
// Seconds, for whatever burns (a piece says so itself with `burns`). At nought it stands still, and so it does for who wants no movement. A lamp that burns is as bright as `flicker` says.
export const clock = { value: 0 };
export const flicker = (t) => 1 + Math.min(1, t) * (0.07 * Math.sin(t * 6.1) + 0.05 * Math.sin(t * 10.7 + 1.3) + 0.03 * Math.sin(t * 17.9 + 0.7));
export const FLOOR_SHADE = `uniform sampler2D uUnder; float floorShade(vec2 p) { vec2 at = p / vec2(${ROOM.w.toFixed(1)}, ${ROOM.d.toFixed(1)}) + 0.5; vec2 k = texture2D(uUnder, clamp(at, 0.002, 0.998)).rg; return (1.0 - 0.80 * k.r) * (1.0 - 0.62 * k.g); }`;
let stir = () => {};
export const whenScanned = (f) => { stir = f; };
export const redraw = () => stir(); // for what has changed by itself in a room that stands still
const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

// `grain`: [tile, to the unit, how deep], `folds`: the same where it is creased, `worn`: the colour where it is rubbed.
// `wood`: how strong the drawing of the scan is, along the axis a part says.
export function made(m, { grain, folds, worn, wood, woodSize = 0.2, dirt = 0.25, rough = 0, glow, print, deep = 0 } = {}) {
  const key = JSON.stringify([grain, folds, !!worn, wood, woodSize, dirt, rough, !!glow, !!print, print?.lies, deep, !!m.vertexColors]);
  let scan = null; if (wood) m.addEventListener('dispose', () => { if (scan) letGo(scan); scan = null; });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGrain: tile[grain?.[0] ?? 'clouds'], uFolds: tile[folds?.[0] ?? 'folds'], uClouds: tile.clouds });
    if (worn) s.uniforms.uWorn = { value: new THREE.Color(worn) };
    if (wood) s.uniforms.uScan = scan ??= surface('walnut', () => stir());
    if (glow) Object.assign(s.uniforms, glow.uniforms);
    if (print?.lies) s.uniforms.uUnder = under;
    if (print) Object.assign(s.uniforms, { uPrint: { get value() { return print.map; } }, uSheet: { value: new THREE.Vector2(...print.size) } });
    s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec3 shade; varying vec3 vAt, vOut, vShade;${print?.lies ? ' varying vec3 vWorld;' : ''}\nvoid main() { vAt = position; vOut = normal; vShade = shade; ${print?.lies ? 'vWorld = (modelMatrix * vec4(position, 1.0)).xyz;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', /* glsl */`
        uniform sampler2D uGrain, uFolds, uClouds; ${worn ? 'uniform vec3 uWorn;' : ''} ${wood ? `uniform sampler2D uScan; ${SCANNED}` : ''} ${glow ? glow.pars : ''} ${print ? 'uniform sampler2D uPrint; uniform vec2 uSheet;' : ''} ${print?.lies ? `varying vec3 vWorld; ${FLOOR_SHADE}` : ''}
        uniform mat3 normalMatrix;
        varying vec3 vAt, vOut, vShade;
        vec3 sides() { vec3 s = pow(abs(normalize(vOut)), vec3(5.0)); return s / (s.x + s.y + s.z); }
        // How steep it is, and how high, from all three sides. Most places look towards one of them, and the others needn't be looked up there.
        vec4 relief(sampler2D t, vec3 p, vec3 s) {
          vec3 k = max(s - 0.04, 0.0), dx = dFdx(p), dy = dFdy(p), x = vec3(0.0), y = x, z = x; k /= k.x + k.y + k.z;
          if (k.x > 0.0) { x = textureGrad(t, p.zy, dx.zy, dy.zy).xyz; x.xy = x.xy * 2.0 - 1.0; }
          if (k.y > 0.0) { y = textureGrad(t, p.xz + 0.31, dx.xz, dy.xz).xyz; y.xy = y.xy * 2.0 - 1.0; }
          if (k.z > 0.0) { z = textureGrad(t, p.xy + 0.67, dx.xy, dy.xy).xyz; z.xy = z.xy * 2.0 - 1.0; }
          return vec4(k.x * vec3(0.0, x.y, x.x) + k.y * vec3(y.x, 0.0, y.y) + k.z * vec3(z.xy, 0.0), k.x * x.z + k.y * y.z + k.z * z.z);
        }
        vec4 gGrain, gFolds; float gCloud;
        void main() {`)
      .replace('#include <map_fragment>', /* glsl */`
        vec3 sd = sides();
        gCloud = relief(uClouds, vAt * 0.085, sd).w * 0.6 + relief(uClouds, vAt * 0.31 + 0.4, sd).w * 0.4;
        gGrain = ${grain ? `relief(uGrain, vAt * ${f(grain[1])}, sd)` : 'vec4(0.0, 0.0, 0.0, 1.0)'};
        gFolds = ${folds ? `relief(uFolds, vAt * ${f(folds[1])}, sd)` : 'vec4(0.0, 0.0, 0.0, 1.0)'};
        ${wood ? `
        float axis = vShade.y; vec3 wp = axis < 0.5 ? vAt : axis < 1.5 ? vAt.yxz : vAt.zyx, ws = axis < 0.5 ? sd : axis < 1.5 ? sd.yxz : sd.zyx;
        wp = wp * ${f(woodSize)} + vShade.z * vec3(3.7, 5.3, 1.9);
        // end grain: the drawing is cut across, and shows as fine rings
        float fig = scanned(uScan, wp.xy) * ws.z + scanned(uScan, wp.xz + 0.4) * ws.y + scanned(uScan, vec2(wp.z * 0.25, wp.y * 1.6)) * ws.x;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(pow(fig, 1.0), pow(fig, 1.12), pow(fig, 1.25)), ${f(wood)}) * (0.92 + 0.16 * hashed(vShade.z));` : ''}
        ${print ? `diffuseColor.rgb *= texture2D(uPrint, ${print.lies ? 'vec2(vAt.x, -vAt.z)' : 'vAt.xy'} / uSheet + 0.5).rgb;` : ''}
        ${worn ? 'float rub = saturate(vShade.z * (0.35 + 1.3 * gCloud)); diffuseColor.rgb = mix(diffuseColor.rgb, uWorn, rub * 0.75);' : ''}
        ${grain ? `diffuseColor.rgb *= mix(1.0 - ${f(dirt)}, 1.0, gGrain.w);` : ''}
        ${folds ? 'diffuseColor.rgb *= mix(1.0, 0.6 + 0.4 * gFolds.w, saturate(vShade.y));' : ''}
        diffuseColor.rgb *= 0.86 + 0.28 * gCloud;
        ${glow?.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + ${f(rough)} * (gCloud - 0.5) ${grain ? '+ 0.10 * (1.0 - gGrain.w)' : ''} ${worn ? '- 0.10 * vShade.z' : ''}, 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        ${grain || folds ? `
        vec3 on = normalize(vOut), slope = ${grain ? `gGrain.xyz * ${f(grain[2])}` : 'vec3(0.0)'} ${folds ? `+ gFolds.xyz * ${f(folds[2])} * saturate(vShade.y)` : ''};
        slope -= dot(slope, on) * on;
        normal = normalize(normalMatrix * normalize(on - slope)) * faceDirection;` : ''}`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.7));\n#endif')
      .replace('#include <emissivemap_fragment>', glow?.light ?? '')
      .replace('#include <aomap_fragment>', /* glsl */`
        ${glow ? 'reflectedLight.directDiffuse *= 1.0 - 0.93 * uLit; reflectedLight.directSpecular *= 1.0 - uLit;' : ''}
        float open = saturate(vShade.x) ${print?.lies ? '* floorShade(vWorld.xz)' : ''};
        reflectedLight.indirectDiffuse *= mix(vec3(open), vec3(1.0), 0.25 * diffuseColor.rgb * open);
        reflectedLight.directDiffuse *= 0.45 + 0.55 * open; reflectedLight.directSpecular *= open;
        float shut = saturate(pow(saturate(dot(normal, normalize(vViewPosition))) + open, 1.6) - 1.0 + open);
        reflectedLight.indirectSpecular *= shut;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= shut; clearcoatSpecularDirect *= open;
        #endif
        #ifdef USE_SHEEN
          sheenSpecularIndirect *= open * open; sheenSpecularDirect *= open;
        #endif`);
    if (wood) s.fragmentShader = s.fragmentShader.replace('varying vec3 vAt, vOut, vShade;', 'varying vec3 vAt, vOut, vShade; float hashed(float n) { return fract(sin(n * 91.7) * 4375.5); }');
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const physical = (o) => new THREE.MeshPhysicalMaterial(o);
// a colour, some light or dark steps from it
export const shift = (hex, l, s = 0) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.min(1, Math.max(0, h.s + s)), Math.min(1, Math.max(0, h.l + l))); };

export const stuff = {
  leather: (color, worn) => made(physical({ color, roughness: 0.44, clearcoat: 0.3, clearcoatRoughness: 0.34, specularIntensity: 0.8 }), { grain: ['leather', 0.42, 0.26], folds: ['folds', 0.13, 0.2], worn: worn ?? `#${shift(color, 0.13, -0.05).getHexString()}`, dirt: 0.3, rough: 0.28 }),
  cord: (color) => made(physical({ color, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 }), { dirt: 0.2, rough: 0.2 }),
  velvet: (color) => made(physical({ color, roughness: 0.85, specularIntensity: 0.3, sheen: 1, sheenRoughness: 0.35, sheenColor: shift(color, 0.22) }), { grain: ['clouds', 0.7, 0.05], folds: ['folds', 0.10, 0.10], dirt: 0.12 }),
  linen: (color) => made(physical({ color, roughness: 0.92, specularIntensity: 0.25, sheen: 0.4, sheenRoughness: 0.7, sheenColor: shift(color, 0.1) }), { grain: ['weave', 0.42, 0.5], folds: ['folds', 0.10, 0.10], dirt: 0.28 }),
  wool: (color) => made(physical({ color, roughness: 1, specularIntensity: 0.15, sheen: 0.6, sheenRoughness: 0.8, sheenColor: shift(color, 0.12) }), { grain: ['wool', 0.42, 0.9], dirt: 0.42 }),
  walnut: (color = '#7d5236', gloss = 0.35) => made(physical({ color, roughness: 0.5, clearcoat: gloss, clearcoatRoughness: 0.3 }), { wood: 1, rough: 0.12 }),
  oak: (color = '#d3b083') => made(physical({ color, roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.5 }), { wood: 0.42, woodSize: 0.24, rough: 0.1 }),
  painted: (color, roughness = 0.5) => made(physical({ color, roughness, clearcoat: 0.2, clearcoatRoughness: 0.4 }), { grain: ['clouds', 0.8, 0.03], dirt: 0.04 }),
  brass: (color = '#c79a55') => made(physical({ color, metalness: 1, roughness: 0.28 }), { rough: 0.25, dirt: 0 }),
  steel: (color = '#2a2b2e') => made(physical({ color, metalness: 0.85, roughness: 0.42 }), { rough: 0.2, dirt: 0 }),
  clay: (color) => made(physical({ color, roughness: 0.78, specularIntensity: 0.5 }), { grain: ['clouds', 1.1, 0.12], dirt: 0.18, rough: 0.2 }),
  glazed: (color) => made(physical({ color, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12 }), { grain: ['clouds', 0.5, 0.05], dirt: 0.12 }),
  print: (map, size, lies) => made(physical({ color: '#ffffff', roughness: 0.6, specularIntensity: 0.4 }), { print: { map, size, lies }, dirt: 0 }),
  rug: (map, size, thick) => made(physical({ color: '#ffffff', roughness: 1, specularIntensity: 0.1, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color('#c9b8a0') }), { print: { map, size, lies: true }, grain: thick ? ['wool', 0.5, 2.2] : ['wool', 0.75, 0.9], dirt: thick ? 0.6 : 0.4 }),
  leaf: (color, light) => made(physical({ color, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35, specularIntensity: 0.5, side: THREE.DoubleSide }), { worn: light, grain: ['clouds', 1.4, 0.05], dirt: 0.25 }),
  inked: () => made(physical({ color: '#ffffff', roughness: 0.55, vertexColors: true }), { dirt: 0 }),
  // cloth or paper with a lamp in it: brightest where the bulb is, and with the weave to be seen against it
  shade: (color, lit, { bulb = 0, reach = 2, power = 1.5, warm = '#ffb765', ribs = false } = {}) => made(physical({ color, roughness: 0.95, specularIntensity: 0.1, side: THREE.DoubleSide }), { grain: ribs ? ['clouds', 0.9, 0.05] : ['weave', 0.5, 0.35], dirt: 0.16, glow: {
    uniforms: { uLit: lit, uWarm: { value: new THREE.Color(warm) }, uBulb: { value: new THREE.Vector3(bulb, reach, power) } }, pars: 'uniform float uLit; uniform vec3 uWarm, uBulb;',
    light: `{ float q = (vAt.y - uBulb.x) / uBulb.y, k = 0.30 + 0.95 * exp(-q * q * 1.6); vec3 face = normalize(vViewPosition); k *= 0.72 + 0.28 * abs(dot(normal, face)); ${ribs ? 'k *= 0.80 + 0.32 * gCloud;' : 'k *= 0.80 + 0.25 * gGrain.w;'} if (!gl_FrontFacing) k *= 1.25; totalEmissiveRadiance += mix(uWarm, vec3(1.0, 0.93, 0.80), saturate(k * 0.62)) * k * uLit * uBulb.z; }` } }),
  soil: () => made(physical({ color: '#2a1c13', roughness: 1 }), { grain: ['wool', 0.9, 1.6], dirt: 0.7 }),
};
