// What the player can be made of. Each gives the material of its body, of the deck on top and of its keys (the same
// as the body where it says nothing else), and the colour of the signs on the keys.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { inRoom, lamp } from './materials.js';
import { SCANNED, letGo, surface } from './surfaces.js';

const plastic = (color, roughness) => inRoom(new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
const metal = (color, roughness) => inRoom(new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness }));

// Glossy coloured plastic, like a toy or a can. Of what it mirrors the lamps stay bright and the walls are turned down, or they would
// wash its colour out to lilac; and a little of the colour is its own light, so that it is nowhere black.
function gloss(color) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, emissive: color, emissiveIntensity: 0.1 });
  const lamps = (v) => `${v} *= mix(0.25, 1.0, smoothstep(0.7, 2.2, luminance(${v})));`;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lamps('radiance')} ${lamps('clearcoatRadiance')}`); };
  m.customProgramCacheKey = () => 'gloss';
  return m;
}

// Made of a surface there is a scan of, `size` to the unit, laid on from the front, the side and the top.
function scanned(m, scan, size) {
  const room = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    room(s, r);
    Object.assign(s.uniforms, { uScan: scan, uSize: { value: size } });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vAt, vOut;\nvoid main() {\nvAt = position; vOut = normal;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uScan; uniform float uSize; varying vec3 vAt, vOut; ${SCANNED}\nvoid main() {`)
      .replace('#include <map_fragment>', `
        vec3 side = pow(abs(normalize(vOut)), vec3(6.0)), at = vAt * uSize + 0.37; side /= side.x + side.y + side.z;
        diffuseColor.rgb *= scanned(uScan, at.xy) * side.z + scanned(uScan, at.zy + 0.3) * side.x + scanned(uScan, at.xz) * side.y;`);
  };
  m.userData.pixel = { scan, size };
  m.customProgramCacheKey = () => `scanned ${size}`;
  return m;
}

// Coloured plastic you can look into. It has the colour of the lamp, and lights up from inside with the player.
function jelly(glow, back) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, transparent: true, side: back ? THREE.BackSide : THREE.FrontSide, depthWrite: !back });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = lamp; s.uniforms.uGlow = glow;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uTint; uniform float uGlow;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        float face = saturate(abs(dot(normal, normalize(vViewPosition)))), rim = pow(1.0 - face, 2.2);
        vec3 tint = pow(uTint, vec3(2.2)), body = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        vec3 deep = tint * mix(vec3(1.0), tint, 0.55 * (1.0 - rim));
        outgoingLight = deep * body * ${back ? '0.75' : '(0.90 + 0.5 * rim)'} + tint * uGlow * ${back ? '0.55' : '0.16'};
        ${back ? '' : 'outgoingLight += min(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.9)) * 0.9;'}
        diffuseColor.a = ${back ? '0.86' : 'saturate(0.50 + 0.42 * rim + dot(reflectedLight.indirectSpecular, vec3(0.25)))'};
        #include <opaque_fragment>`);
  };
  m.userData.pixel = { jelly: glow };
  m.customProgramCacheKey = () => (back ? 'jelly-back' : 'jelly');
  return m;
}
// What can be seen inside of it.
function works() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.35 }), board = new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: 0.6 }), chip = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5 });
  const add = (geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); g.add(m); return m; };
  const post = new THREE.CylinderGeometry(0.026, 0.034, 0.27, 20), box = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, 0.008);
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) add(post, steel, x, 0.185, z);
  add(box(1.3, 0.016, 1.3), board, 0, 0.062, 0);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 48), steel, 0, 0.13, 0);
  add(box(0.2, 0.03, 0.14), chip, -0.4, 0.085, 0.6); add(box(0.1, 0.02, 0.1), chip, 0.02, 0.08, 0.6);
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 20), steel, 0.24 + i * 0.07, 0.095, 0.62);
  return g;
}
const all = (o) => { const out = new Set(); o.traverse((m) => { if (m.isMesh) out.add(m.geometry).add(m.material); }); return [...out]; };

export const FINISHES = {
  aluminium: () => ({ body: metal(0xd3d3d6, 0.3), sign: 0x2a2b2e }),
  black: () => ({ body: metal(0x2b2c30, 0.36), sign: 0xb9bbc0 }),
  white: () => ({ body: inRoom(new THREE.MeshPhysicalMaterial({ color: 0xf0efec, roughness: 0.46, clearcoat: 0.18, clearcoatRoughness: 0.35 })), sign: 0x4a4b4e }),
  piano: () => ({ body: new THREE.MeshPhysicalMaterial({ color: 0x08090b, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), sign: 0xc3c8cf }),
  cobalt: () => ({ body: gloss(0x1d1ff2), sign: 0xfede2d }),
  walnut(glow, stir) {
    const scan = surface('walnut', stir);
    return { body: scanned(new THREE.MeshPhysicalMaterial({ color: 0x7d5236, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.32 }), scan, 0.42), deck: metal(0xe6dac4, 0.34), keys: plastic(0xe9dcc2, 0.45), sign: 0x33271b, made: [{ dispose: () => letGo(scan) }] };
  },
  concrete(glow, stir) {
    const scan = surface('concrete', stir);
    return { body: scanned(inRoom(new THREE.MeshPhysicalMaterial({ color: 0xa9a8a4, roughness: 0.86 })), scan, 0.8), keys: plastic(0xdcdad5, 0.5), sign: 0x26272a, made: [{ dispose: () => letGo(scan) }] };
  },
  jelly(glow) { const inside = works(); return { body: jelly(glow, false), back: jelly(glow, true), keys: metal(0xe3e5ea, 0.2), sign: 0x3a3c42, inside, made: all(inside) }; },
};
