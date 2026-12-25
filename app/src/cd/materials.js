import * as THREE from 'three';

// Clear plastic / glass without a transmission pass: the body is nearly
// invisible, edges thicken with fresnel, and the softbox shows as a hard-edged
// streak that slides as the surface or the camera turns.
export function glass({ color = 0xffffff, body = 0.05, edge = 0.35, roughness = 0.04, env = 0.2, veil = 0.1, along = [0.8, 0.6, 0], shift = 0.3 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0, transparent: true, depthWrite: false, premultipliedAlpha: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBody = { value: body };
    s.uniforms.uEdge = { value: edge };
    s.uniforms.uEnv = { value: env };
    s.uniforms.uVeil = { value: veil };
    s.uniforms.uAlong = { value: new THREE.Vector3(...along) };
    s.uniforms.uShift = { value: shift };
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vLoc;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float uBody, uEdge, uEnv, uVeil, uShift; uniform vec3 uAlong; varying vec3 vLoc;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        vec3 rdir = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float sv = dot(vLoc, uAlong) + uShift + rdir.x * 1.6;
        float streak = smoothstep(0.0, 0.02, sv) * (1.0 - smoothstep(0.30, 0.32, sv)) + 0.55 * smoothstep(0.36, 0.375, sv) * (1.0 - smoothstep(0.42, 0.435, sv));
        vec3 glassSpec = min((reflectedLight.directSpecular + reflectedLight.indirectSpecular) * uEnv, vec3(0.5)) * mix(uVeil, 1.0, streak);
        float rim = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);
        float ga = saturate(uBody + uEdge * rim);
        gl_FragColor = vec4((reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * ga + glassSpec, ga);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.userData.pixel = { glass: { along, shift } };
  m.customProgramCacheKey = () => `glass`;
  return m;
}

// Metal in a coloured room: reflections that point at the floor come back in the
// colour of the paper it stands on.
export const roomTint = { value: new THREE.Color(1, 1, 1) };
// The colour of the room itself, as an amount of light.
export const air = { value: new THREE.Color(1, 1, 1) };
// The colour of what gives light in the room, or shines through the player, as a screen writes it.
export const lamp = { value: new THREE.Color(1, 1, 1) };
export function inRoom(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uRoom = roomTint;
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec3 uRoom;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        vec3 rd = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        outgoingLight *= mix(uRoom, vec3(1.0), smoothstep(-0.75, 0.55, rd.y));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'in-room';
  return m;
}

// Paper that loses its colour and fades into the room as `gone` goes to 1. Paler would do in a bright room, but in a dark one that is what stands out.
export function fading(m, gone) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGone: gone, uAir: air });
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float uGone; uniform vec3 uAir;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        vec3 faint = mix(vec3(luminance(outgoingLight)), outgoingLight, 0.08) * 0.3 + uAir * 0.5;
        outgoingLight = mix(outgoingLight, faint, uGone);
        #include <opaque_fragment>`);
  };
  m.userData.pixel = { gone };
  m.customProgramCacheKey = () => 'fading';
  return m;
}

// A CD is a circular diffraction grating with a 1.6 micron pitch. For each studio
// light, colour comes from the path difference across the grooves and brightness
// falls off along them, which gives the radial rainbow wedges.
const DIFFRACT = /* glsl */`
  varying vec3 vW; varying vec3 vRad; varying vec2 vDisc;
  uniform float uShine;
  uniform vec3 uLamps[6];
  vec3 bump3(vec3 x, vec3 y) { return saturate(1.0 - x * x - y); }
  vec3 spectrum(float nm) {
    float x = (nm - 400.0) / 300.0;
    if (x < 0.0 || x > 1.0) return vec3(0.0);
    return bump3(vec3(3.54585104, 2.93225262, 2.41593945) * (x - vec3(0.69549072, 0.49228336, 0.27699880)), vec3(0.02312639, 0.15225084, 0.52607955))
         + bump3(vec3(3.90307140, 3.21182957, 3.96587128) * (x - vec3(0.11748627, 0.86755042, 0.66077860)), vec3(0.84897130, 0.88445281, 0.73949448));
  }
  vec3 diffraction(vec3 N) {
    float r = length(vDisc);
    float band = smoothstep(0.225, 0.235, r) * (1.0 - smoothstep(0.578, 0.585, r));
    if (band <= 0.0) return vec3(0.0);
    vec3 V = normalize(cameraPosition - vW), R = normalize(vRad), T = normalize(cross(N, R));
    vec3 c = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      vec3 L = normalize(uLamps[i] - vW), H = L + V;
      float facing = saturate(dot(N, L) * 1.6) * saturate(dot(N, V) * 3.0);
      float a = dot(H, T);
      float w = exp(-a * a * 20.0) * facing;
      if (w < 0.0005) continue; // most of the disc is out of reach of most lamps
      float u = abs(dot(H, R)) * 1600.0;
      for (int n = 1; n <= 5; n++) c += spectrum(u / float(n)) * w / (0.6 + 0.4 * float(n));
    }
    return c * band;
  }`;

export const LAMPS = [new THREE.Vector3(-3.5, 5, 3), new THREE.Vector3(4, 4.5, 1.5), new THREE.Vector3(0.6, 6, -3.5), new THREE.Vector3(1.5, 1.2, 7), new THREE.Vector3(-3, -2.5, 5), new THREE.Vector3(3.2, -1.4, 4.5)];

export function discMaterial({ map = null, shine = 1, side = 1 }) {
  const m = new THREE.MeshPhysicalMaterial(map
    ? { map, color: 0xd2d2d2, roughness: 0.5, metalness: 0.0, clearcoat: 0.28, clearcoatRoughness: 0.2 }
    : { color: 0xb9babf, roughness: 0.13, metalness: 1 });
  // a new print fades in over the old one
  const old = { value: map }, fade = { value: 1 };
  m.userData.reprint = (tex) => { old.value = m.map; m.map = tex; fade.value = 0; return fade; };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uOld: old, uFade: fade });
    if (map) s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uOld; uniform float uFade;\nvoid main() {')
      .replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(uOld, vMapUv), texture2D(map, vMapUv), uFade);');
    s.uniforms.uShine = { value: shine };
    s.uniforms.uLamps = { value: LAMPS };
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 vW; varying vec3 vRad; varying vec2 vDisc;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vDisc = position.xy; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRad = mat3(modelMatrix) * vec3(position.xy, 0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${DIFFRACT}\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', `
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        ${map ? `
        // bare silver on a printed disc still diffracts; ink mostly hides it
        float lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float silver = (1.0 - smoothstep(0.02, 0.16, hi - lo)) * smoothstep(0.10, 0.3, hi) * (1.0 - smoothstep(0.55, 0.8, lo));
        totalEmissiveRadiance += diffraction(wn) * uShine * (0.10 + 0.5 * silver);
        metalnessFactor = 0.55 * silver;` : `
        totalEmissiveRadiance += diffraction(wn) * uShine;`}`);
  };
  m.userData.pixel = { disc: true };
  m.customProgramCacheKey = () => (map ? 'disc-label' : 'disc-mirror');
  return m;
}
