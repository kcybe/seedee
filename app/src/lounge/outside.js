// What is to be seen through the windows of a room, and what the light throws through them. All of them look at the same outside, painted on a large room around this one: so it goes on round the corner, and
// moves against the frame when one looks from somewhere else. All the glass is one mesh, and drawn before everything else, so that what is clear, such as a case, is seen before it.
import * as THREE from 'three';
import { ROOMS, leaves, HASH } from '../cd/rooms.js';
import { FLAT, paintInto, target, tile } from './tiles.js';
import { ROOM } from './stuff.js';
import { DEEP, FAR, arch, inRoom, outline, panes, stillOwn } from './openings.js';
import { PANES } from './places.js';

const { w: W, d: D, h: H } = ROOM, f = (v) => v.toFixed(3), EYE = 8.5, SOFT = 0.3; // from where one looks at it. Of how much higher one is only so much counts: from far above, as a small box, a window would only show the street
const VERTEX = 'attribute vec4 on; attribute float still; varying vec3 vP; varying vec4 vOn; varying float vStill; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; vOn = on; vStill = still; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); '
  + `if (abs(vP.z) < ${f(D / 2 + DEEP / 2)} && cameraPosition.x * sign(vP.x) > ${f(W / 2)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`; // the wall it is in is cut away as long as one is behind it
const BEYOND = /* glsl */`
  varying vec3 vP; varying vec4 vOn; // where on the glass, from its middle, and half of how large that is
  varying float vStill; // how much it is still the window its light came with, which has all this painted on its glass (shells.js)
  uniform float uTime; uniform vec3 uRoom;
  const vec2 AWAY = vec2(${f(W / 2 + FAR)}, ${f(D / 2 + FAR)});
  // Where one looks at behind this point: along the walls of that large room, from the middle of the one at the back, and up. And how far that is.
  vec3 beyond() {
    vec3 d = normalize(vP - cameraPosition); float s = d.x < 0.0 ? -1.0 : 1.0; vec2 t = vec2((AWAY.x - s * vP.x) / max(abs(d.x), 1e-5), (AWAY.y + vP.z) / max(-d.z, 1e-5)); float k = min(t.x, t.y); vec3 p = vP + d * k;
    return vec3(t.y <= t.x ? p.x : s * (AWAY.x + p.z + AWAY.y), vP.y + (vP.y - mix(${f(EYE)}, cameraPosition.y, ${f(SOFT)})) * k / length(vP - cameraPosition), k);
  }
  // Glass: darker towards the frame, and the flatter one looks at it the more of the room is in it.
  vec3 glass(vec3 c) {
    vec3 d = normalize(vP - cameraPosition); float face = abs(vP.z) > ${f(D / 2 + DEEP / 2)} ? abs(d.z) : abs(d.x); vec2 e = vOn.zw - abs(vOn.xy);
    return mix(c * (0.72 + 0.28 * smoothstep(0.1, 1.3, min(e.x, e.y))), uRoom, 0.03 + 0.7 * pow(1.0 - face, 5.0));
  }`;
// Houses across the street at night, a few floors high, with some of their windows lit. Painted once. With `signs` there are neon ones between them, in the two colours of the room.
const STREET = /* glsl */`
  varying vec2 u; uniform vec3 uTubeA, uTubeB; uniform float uSigns; ${HASH}
  float box(vec2 p, vec2 a, vec2 b, float s) { return smoothstep(a.x - s, a.x + s, p.x) * smoothstep(b.x + s, b.x - s, p.x) * smoothstep(a.y - s, a.y + s, p.y) * smoothstep(b.y + s, b.y - s, p.y); }
  void main() {
    vec2 p = vec2(u.x * 60.0, u.y * 30.0); // in units
    vec3 c = mix(vec3(0.070, 0.066, 0.100), vec3(0.022, 0.030, 0.066), smoothstep(8.0, 32.0, p.y)) + vec3(0.095, 0.050, 0.030) * exp(-max(p.y - 6.0, 0.0) * 0.085);
    vec2 m = p - vec2(41.0, 25.2); float moon = length(m); c += vec3(0.80, 0.80, 0.72) * (1.0 - smoothstep(0.80, 0.90, moon)) * (0.80 + 0.2 * smoothstep(-0.5, 0.6, m.x + m.y)) + vec3(0.05, 0.055, 0.07) * exp(-moon * 0.45);
    vec2 st = floor(p * 2.2); float star = hash(st + 4.0); if (star > 0.965) c += vec3(0.35, 0.38, 0.45) * smoothstep(0.16, 0.02, length(fract(p * 2.2) - 0.5)) * smoothstep(12.0, 20.0, p.y);
    // five houses to a sheet, each of its own width, height and colour, and two so high that a small window under the ceiling has something to show
    float x0 = 0.0, x1 = 0.0, id = 0.0; for (float i = 0.0; i < 5.0; i++) { x0 = x1; x1 = i > 3.5 ? 60.0 : x1 + 9.5 + 5.0 * hash(vec2(i, 2.0)); id = i; if (p.x < x1) break; }
    float h = hash(vec2(id, 5.0)), wide = x1 - x0, floors = 4.0 + floor(2.0 * hash(vec2(id, 9.0))) + (mod(id, 3.0) == 1.0 ? 3.0 : 0.0), high = 3.3, foot = 4.4, top = foot + (floors - 1.0) * high + 0.6; vec2 q = vec2(p.x - x0, p.y);
    float stack = max(box(q, vec2(1.0, top), vec2(2.2, top + 2.1), 0.04), box(q, vec2(wide - 2.4, top), vec2(wide - 1.4, top + 1.5), 0.04)); c = mix(c, vec3(0.013, 0.012, 0.017), stack);
    if (p.y < top) {
      vec3 brick = mix(vec3(0.046, 0.027, 0.022), vec3(0.036, 0.034, 0.040), h) * (0.7 + 0.6 * hash(vec2(id, 1.0))); float row = floor(p.y / 0.32); brick *= 0.90 + 0.2 * hash(vec2(floor(q.x / 0.7 + 0.5 * mod(row, 2.0)), row));
      vec3 wall = brick * (0.55 + 1.2 * exp(-p.y * 0.12)); wall *= 1.0 + 0.9 * box(q, vec2(0.0, top - 0.55), vec2(wide, top), 0.03); wall *= 1.0 - 0.6 * box(q, vec2(0.0, top - 0.75), vec2(wide, top - 0.58), 0.04); wall *= 1.0 - 0.5 * smoothstep(0.12, 0.0, min(q.x, wide - q.x));
      float cols = floor(wide / 3.0), gap = wide / cols, col = floor(q.x / gap), fl = floor((p.y - foot) / high); vec2 w = vec2(q.x - (col + 0.5) * gap, p.y - foot - (fl + 0.5) * high); float k = hash(vec2(col + id * 7.0, fl + 3.0));
      if (fl >= 0.0 && fl < floors - 1.0) {
        float in_ = box(w, vec2(-0.72, -1.05), vec2(0.72, 1.05), 0.025), rim = box(w, vec2(-0.92, -1.28), vec2(0.92, 1.28), 0.03); wall = mix(wall, brick * 2.1 + 0.012, rim);
        vec3 pane = vec3(0.010, 0.013, 0.022) + vec3(0.020, 0.024, 0.034) * smoothstep(-1.0, 1.0, w.y); float lit = step(0.56, k), hang = smoothstep(0.03, -0.03, 0.42 + 0.10 * abs(w.y) - abs(w.x)) * step(0.5, fract(k * 17.0));
        vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.80, 0.52), fract(k * 31.0)); if (fract(k * 53.0) > 0.86) warm = vec3(0.42, 0.62, 1.0); pane = mix(pane, warm * (0.42 + 0.35 * exp(-dot(w - vec2(0.2, 0.1), w - vec2(0.2, 0.1)) * 1.4)) * (1.0 - 0.45 * hang) * (0.6 + 0.6 * fract(k * 7.0)), lit);
        pane *= 1.0 - 0.75 * max(smoothstep(0.06, 0.03, abs(w.x)), smoothstep(0.06, 0.03, abs(w.y))); wall = mix(wall, pane, in_);
      } else if (fl < 0.0) { // shops, and doors
        float in_ = box(vec2(w.x, p.y), vec2(-gap * 0.40, 0.5), vec2(gap * 0.40, 3.2), 0.03), lit = step(0.45, k); wall = mix(wall, mix(vec3(0.016, 0.017, 0.022), mix(vec3(1.0, 0.70, 0.36), vec3(0.75, 0.86, 1.0), step(0.8, fract(k * 9.0))) * (0.30 + 0.25 * smoothstep(0.5, 3.0, p.y)), lit), in_);
        wall = mix(wall, mix(vec3(0.09, 0.03, 0.025), vec3(0.02, 0.05, 0.05), h), box(vec2(w.x, p.y), vec2(-gap * 0.46, 3.25), vec2(gap * 0.46, 4.0), 0.03));
      }
      c = wall;
    }
    c = mix(c, vec3(0.020, 0.019, 0.022) + vec3(0.05, 0.03, 0.016) * exp(-abs(fract(p.x / 15.0) - 0.5) * 9.0), smoothstep(0.55, 0.45, p.y));
    if (uSigns > 0.5) for (float i = 0.0; i < 7.0; i++) {
      float a = hash(vec2(i, 21.0)), b = hash(vec2(i, 22.0)); vec2 at = vec2(4.5 + i * 8.4 + 3.0 * a, 5.6 + 8.5 * b), s = a > 0.45 ? vec2(0.42, 1.5 + 1.2 * b) : vec2(1.7, 0.5), e = abs(p - at) - s; float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
      vec3 ink = mod(i, 2.0) < 0.5 ? uTubeA : uTubeB; c = mix(c, vec3(0.012), step(d, 0.12)); float bits = a > 0.45 ? step(0.32, fract((p.y - at.y) / 0.72)) * step(abs(p.x - at.x), 0.22) : step(0.3, fract((p.x - at.x) / 0.62)) * step(abs(p.y - at.y), 0.28); c += mix(ink, vec3(1.0), 0.18) * (0.75 * smoothstep(0.07, 0.02, abs(d)) + 0.55 * bits * step(d, -0.1)) + ink * 0.16 * exp(-max(d, 0.0) * 0.9);
    }
    for (float i = 0.0; i < 4.0; i++) { vec2 at = vec2(7.5 + 15.0 * i, 5.2); float d = length(p - at); c = mix(c, vec3(0.008), box(p, vec2(at.x - 0.07, 0.4), vec2(at.x + 0.07, 5.0), 0.02)); c += vec3(1.0, 0.72, 0.40) * (0.9 * (1.0 - smoothstep(0.26, 0.38, d)) + 0.22 * exp(-d * 0.75)); }
    gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0);
  }`;
// A garden in the sun, far out of focus: trees, a hedge with something in bloom, and twigs of what is close, all of it round spots of light, as a lens makes them. Painted once.
const GARDEN = /* glsl */`
  varying vec2 u; ${HASH}
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
  float trees(vec2 p) { return max(smoothstep(3.0, -3.0, p.y - 8.0 - 9.0 * noise(vec2(p.x * 0.13, 3.0)) - 2.5 * noise(p * 0.45)), 0.85 * smoothstep(0.0, 6.0, p.y - 25.0 + 11.0 * noise(vec2(p.x * 0.17, 11.0)))); }
  void main() {
    vec2 p = vec2(u.x * 60.0, u.y * 30.0); vec3 c = mix(vec3(0.985, 0.985, 0.95), vec3(0.79, 0.89, 0.975), smoothstep(6.0, 24.0, p.y));
    c = mix(c, mix(vec3(0.55, 0.68, 0.45), vec3(0.76, 0.84, 0.60), noise(p * 0.22 + 5.0)), 0.9 * trees(p)); float low = smoothstep(6.5, 3.5, p.y + 1.6 * noise(vec2(p.x * 0.3, 7.0))); c = mix(c, mix(vec3(0.34, 0.48, 0.30), vec3(0.50, 0.63, 0.38), noise(p * 0.4)), 0.85 * low);
    for (float l = 0.0; l < 4.0; l++) {
      float r = 1.15 - 0.2 * l, gap = r * 1.25; vec2 at = p / gap + l * 17.3, id = floor(at);
      for (float x = -1.0; x < 1.5; x++) for (float y = -1.0; y < 1.5; y++) {
        vec2 k = id + vec2(x, y); float a = hash(k + 0.7 * l), b = hash(k + 31.0); vec2 mid = (k + vec2(a, b) - l * 17.3) * gap; float s = r * (0.55 + 0.45 * hash(k + 57.0)), d = length(p - mid), on = smoothstep(s, s * 0.86, d) * (0.82 + 0.18 * smoothstep(s * 0.5, s, d)), t = trees(mid), h = smoothstep(5.8, 4.0, mid.y); if (on <= 0.0) continue;
        vec3 ink = b < 0.36 ? vec3(0.45, 0.60, 0.35) : b < 0.72 ? vec3(0.67, 0.79, 0.47) : b < 0.9 ? vec3(0.88, 0.92, 0.63) : vec3(0.99, 0.985, 0.90); ink = mix(ink, a < 0.10 ? vec3(0.97, 0.74, 0.78) : a < 0.17 ? vec3(0.99, 0.95, 0.90) : ink * 0.72, h);
        c = mix(c, ink, on * max(t * 0.42 * step(0.3, a), h * 0.45));
      }
    }
    gl_FragColor = vec4(mix(c, vec3(1.0, 0.99, 0.94), 0.16), 1.0);
  }`;
// The leaves behind the window that Daylight comes with, at a place `p` of the room: in there (shells.js), and here as long as it hangs where it did.
export const LEAFY = /* glsl */`vec2 q = p.zy; vec2 wind = vec2(sin(uTime * 0.31), 0.6 * sin(uTime * 0.23 + 1.0)); float a = textureLod(uMap, q * 0.05 + wind * 0.002, 3.2).r, b = textureLod(uMap, q.yx * vec2(-0.09, 0.09) + 0.37 + wind.yx * 0.002, 2.6).r, up = smoothstep(4.0, 21.0, p.y);
          vec3 sky = mix(vec3(0.96, 0.97, 0.94), vec3(0.86, 0.93, 0.99), up), leaf = mix(vec3(0.62, 0.72, 0.50), vec3(0.42, 0.55, 0.36), b); vec3 c = mix(leaf, sky, saturate(0.25 + a * 0.55 + b * 0.35)); c = mix(c, vec3(1.0, 0.99, 0.95), 0.42);`;
const LIGHT = 'vec3 light(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); } vec3 shown(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 160.0; }';

// Each says how its glass is painted, out of `o`, where one looks at, in screen colours. `map` is what it needs painted before, and `live` paints that anew for each picture.
const KINDS = {
  // The city from high up, in the rain: the drops, and what they do to the lights, are those of the look (cd/rooms.js), only as large on every window, and on glass that doesn't move with what is behind.
  city: ({ renderer, time, city, own: its }) => {
    const rt = target(1024, 512, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }), lights = new THREE.ShaderMaterial({ uniforms: { uTime: time }, depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: city });
    const own = ROOMS.city.draw, drops = own.slice(own.indexOf('// Drops that sit'), own.indexOf('// dark and polished')).replace('0.4, wet)', '4.4, wet)');
    return { rt, made: [lights], live: () => paintInto(renderer, rt, lights), pars: /* glsl */`varying vec2 u; ${HASH} ${LIGHT} vec2 gFar; float under(float most) { return 1.0; }
      vec3 city(vec2 q, float blur) { q += gFar; vec2 t = vec2(q.x / 0.72 * 0.125 + 0.5, (q.y / 0.72 + 1.7) * 0.25); float high = max(t.y - 0.45, 0.0) * (1.0 - vStill); t.y -= high * 0.35; float low = smoothstep(0.0, -0.22, t.y); return light(textureLod(uMap, vec2(t.x, abs(t.y)), blur - 0.7 + 2.5 * low).rgb) * mix(1.0, 0.10, low) + vec3(0.012, 0.015, 0.024) * smoothstep(0.2, 0.7, high); } // below is the wet street, with the lights in it, and above the towers are drawn out a little, and the clouds have some of their light
      ${drops}`, paint: /* glsl */`vec2 q = vec2(on / 1.95, (vP.y - 3.2) / 3.4 - 1.7) * 0.72, e = vOn.zw + 0.35 - abs(vOn.xy); gFar = (vec2((o.x - 2.0) / 4.6, (o.y - 0.7) / 6.1 - 1.7) * 0.72 - q) * (1.0 - vStill);
      q = mix(q, vec2((on - ${f((its.from + its.to) / 2)}) / ${f((its.to - its.from) / 8)}, (vP.y - ${f(its.low)}) / ${f((its.high - its.low) / 4)} - 1.7) * 0.72, vStill); vec3 c = pane(q) * 1.35; gl_FragColor = vec4(shown(mix(glass(c), c * (0.75 + 0.25 * smoothstep(0.0, 1.2, min(e.x, e.y))), vStill)), 1.0);` };
  },
  dusk: () => ({ pars: `${HASH} ${LIGHT} uniform sampler2D uClouds; uniform float uSun; float hill(float x, float a, float b) { return a * sin(x * 0.31 + b) + 0.5 * a * sin(x * 0.83 + b * 2.1) + 0.12 * a * sin(x * 3.1 + b); }`, uniforms: { uClouds: tile.clouds }, paint: /* glsl */`
      float x = mix((o.x - uSun) * 0.72 + 3.4, -vP.z, vStill), y = mix(8.6 + (o.y - 8.6) * 0.72, vP.y, vStill), up = clamp((y - 6.0) / 15.0, 0.0, 1.0); vec3 c = mix(vec3(1.0, 0.66, 0.33), mix(vec3(0.96, 0.52, 0.42), vec3(0.46, 0.40, 0.60), smoothstep(0.35, 1.0, up)), smoothstep(0.0, 0.45, up));
      float cl = texture2D(uClouds, vec2(x * 0.010, y * 0.055)).b * 0.65 + texture2D(uClouds, vec2(x * 0.031 + 0.3, y * 0.14)).b * 0.35; c = mix(c, vec3(1.0, 0.80, 0.58), smoothstep(0.52, 0.66, cl) * 0.55 * (1.0 - 0.4 * up));
      float d = length(vec2(x - 3.4, y - 8.6)); c += vec3(1.0, 0.62, 0.26) * 0.55 * exp(-d * 0.28); c = mix(c, vec3(1.0, 0.95, 0.80), 1.0 - smoothstep(1.25, 1.38, d));
      c = mix(c, vec3(0.62, 0.36, 0.38), smoothstep(0.03, -0.03, y - 7.3 - hill(x, 0.55, 1.2))); c = mix(c, vec3(0.36, 0.21, 0.27), smoothstep(0.03, -0.03, y - 6.0 - hill(x, 0.7, 4.0))); c = mix(c, vec3(0.17, 0.10, 0.15), smoothstep(0.03, -0.03, y - 4.5 - hill(x, 0.5, 2.6)));
      c = light(min(c, 1.0)); gl_FragColor = vec4(shown(mix(glass(c), c, vStill)), 1.0);` }),
  // The leaves whose shade is in the sun move a little, and so do those in the garden.
  garden: ({ renderer }) => {
    const rt = leaves(renderer), far = target(1024, 512, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: GARDEN });
    return { rt, leaves: true, made: [far, m], once: () => paintInto(renderer, far, m), uniforms: { uGarden: { value: far.texture } }, pars: `${HASH} ${LIGHT} uniform sampler2D uGarden; float saturate(float v) { return clamp(v, 0.0, 1.0); } vec3 leafy(vec3 p) { ${LEAFY} return c; }`, paint: /* glsl */`
      vec2 wind = vec2(sin(uTime * 0.31 + o.x * 0.2), 0.6 * sin(uTime * 0.23 + 1.0 + o.x * 0.13)) * smoothstep(2.0, 16.0, o.y) * 0.12; float y = o.y * 0.8 + wind.y + 2.0; if (y < 0.0) y = abs(mod(y + 4.0, 8.0) - 4.0); // all the way down it is the hedge, to and fro
      vec3 c = glass(light(textureLod(uGarden, vec2((o.x * 0.8 + wind.x + 30.0) / 60.0, y / 30.0), 0.0).rgb)); if (vStill > 0.0) c = mix(c, light(leafy(vP)), vStill); gl_FragColor = vec4(shown(c), 1.0);` };
  },
  street: ({ renderer, tubes, signs }) => {
    const rt = target(2048, 1024, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }), m = new THREE.ShaderMaterial({ uniforms: { uTubeA: tubes[0], uTubeB: tubes[1], uSigns: { value: signs ? 1 : 0 } }, depthTest: false, depthWrite: false, vertexShader: FLAT, fragmentShader: STREET });
    return { rt, made: [m], once: () => paintInto(renderer, rt, m), pars: `${HASH} ${LIGHT}`, paint: 'vec3 c = light(textureLod(uMap, vec2((o.x * 0.9 + 30.0) / 60.0, (o.y * 0.9 + 1.5) / 30.0), 0.9).rgb); c *= mix(0.42, 1.25, smoothstep(0.03, 0.30, max(c.r, max(c.g, c.b)))) * (0.25 + 0.75 * smoothstep(-8.0, -1.6, o.y)); gl_FragColor = vec4(shown(glass(c)), 1.0);' };
  },
  sky: () => ({ pars: `${HASH} ${LIGHT} uniform sampler2D uClouds;`, uniforms: { uClouds: tile.clouds }, paint: /* glsl */`
      float up = clamp(o.y / 24.0, 0.0, 1.0), cl = texture2D(uClouds, vec2(o.x * 0.006, o.y * 0.017)).b * 0.6 + texture2D(uClouds, vec2(o.x * 0.019 + 0.4, o.y * 0.05)).b * 0.4; vec3 c = mix(vec3(0.95, 0.965, 0.975), vec3(0.73, 0.845, 0.955), smoothstep(0.1, 1.0, up)); c = mix(c, vec3(1.0), smoothstep(0.44, 0.66, cl) * 0.75);
      gl_FragColor = vec4(shown(glass(light(c))), 1.0);` }),
};

// ---------- what the light throws ----------
// The light is followed back from each point of its picture to every window, and the brightest of them counts, for none of them stands in the light of another. The bars are those of frames.js.
const MASK = (tree, usual) => /* glsl */`
  varying vec2 u; uniform mat4 uBack; uniform float uTime, uSoft; uniform int uMany; uniform vec4 uAt[${PANES}], uHow[${PANES}], uMore[${PANES}]; ${tree ? 'uniform sampler2D uMap;' : ''}
  float bar(float d, float w) { return smoothstep(w - uSoft, w + uSoft, abs(d)); }
  float rows(float x, float gap) { return (fract(x / gap + 0.5) - 0.5) * gap; }
  // \`p\` from the middle, \`h\` half of its size, \`k\`: its wall, its kind and its panes, \`m\`: its arch, its posts, its ring
  float opening(vec2 p, vec2 h, vec4 k, vec4 m) {
    float d; vec2 a = vec2(h.x, max(m.x, 0.001)), q = vec2(p.x, p.y - h.y + m.x); if (k.y > 2.5 && k.y < 3.5) d = (length(p / h) - 1.0) * min(h.x, h.y); else d = m.x > 0.0 && q.y > 0.0 ? (length(q / a) - 1.0) * min(a.x, a.y) : max(abs(p.x) - h.x, abs(p.y) - h.y);
    float s = uSoft, c = 1.0 - smoothstep(-s, s, d + (k.y > 3.5 ? 0.0 : 0.35)); if (c <= 0.0) return 0.0;
    if (k.y < 0.5) c *= bar(rows(p.x + h.x, 2.0 * h.x / k.z), 0.07) * bar(rows(p.y + h.y, h.y / k.w), 0.07) * bar(p.y, 0.19);
    else if (k.y < 1.5) c *= m.y > 0.0 ? bar(abs(p.x) - m.y, 0.26) : 1.0;
    else if (k.y < 2.5) { float n = m.z + 1.0; c *= bar(q.y, 0.16) * bar(p.y + h.y, 1.9); c *= q.y < 0.0 ? bar(rows(p.x + h.x, 2.0 * h.x / k.z), 0.06) * bar(rows(q.y, (2.0 * h.y - m.x - 2.1) / k.w), 0.06) * bar(p.x, 0.17) : bar(length(q / a) - 0.42, 0.1 / a.y) * mix(1.0, bar(length(q) * sin(rows(atan(q.y / a.y, q.x / a.x), 3.14159 / n)), 0.06), step(0.42, length(q / a))); }
    else if (k.y > 3.5) c *= bar(rows(p.x + h.x, 2.0 * h.x / k.z), k.y < 4.5 ? 0.19 : 0.05) * (k.w > 1.5 ? bar(rows(p.y + h.y, 2.0 * h.y / k.w), 0.19) : 1.0);
    else { float r = length(p); c *= bar(r * sin(rows(atan(p.y, p.x), 6.28318 / k.z)), 0.08) * (m.w > 0.0 ? bar(r - m.w, 0.08) : 1.0); }
    return c;
  }
  ${tree ? `float tree(vec2 q, vec2 e) { vec2 wind = vec2(sin(uTime * 0.31) + 0.5 * sin(uTime * 0.83 + q.y), 0.6 * sin(uTime * 0.23 + 1.0) + 0.35 * sin(uTime * 0.71 + q.x)); float near = textureLod(uMap, q * 0.15 + wind * 0.0032, 3.1).r, far = textureLod(uMap, q.yx * vec2(-0.12, 0.12) + 0.37 + wind.yx * 0.002, 4.3).r; float edge = e.y - 0.75 * e.x - 3.2 + 0.7 * sin(q.x * 1.3 + 0.6) + 0.35 * sin(q.x * 3.1); return mix(1.0, near * mix(1.0, far, 0.65), smoothstep(-0.5, 1.6, edge)); }` : ''}
  void main() {
    if (uMany == 0) { gl_FragColor = vec4(vec3(1.0 - smoothstep(0.30, 0.5, length(u - 0.5))), 1.0); return; } // a lamp
    vec4 a = uBack * vec4(u * 2.0 - 1.0, -1.0, 1.0), b = uBack * vec4(u * 2.0 - 1.0, 1.0, 1.0); vec3 p = a.xyz / a.w, d = b.xyz / b.w - p; float most = 0.0;
    for (int i = 0; i < ${PANES}; i++) {
      if (i >= uMany) break; vec4 w = uAt[i], k = uHow[i]; vec2 at; float way = k.x < 0.5 ? d.z : k.x < 1.5 ? d.x : -d.x; if (way <= 0.0) continue; float deep = k.y > 3.5 ? 0.4 : ${f(DEEP)}; // where its bars are
      if (k.x < 0.5) { vec3 q = p + d * ((${f(-D / 2)} - deep - p.z) / d.z); at = vec2(q.x + ${f(W / 2)}, q.y); } else { vec3 q = p + d * (((k.x < 1.5 ? ${f(-W / 2)} - deep : ${f(W / 2)} + deep) - p.x) / d.x); at = vec2(${f(D / 2)} + (k.x < 1.5 ? -q.z : q.z), q.y); }
      at -= w.xy; if (abs(at.x) > w.z + 0.5 || abs(at.y) > w.w + 0.5) continue; float c = opening(at, w.zw, k, uMore[i]);
      ${tree ? `if (c > 0.0) { bool left = k.x > 0.5 && k.x < 1.5; vec2 q = vec2(left ? -at.x : at.x, at.y) + w.zw; c *= mix(1.0, tree(q * vec2(0.62, 0.52) + ((left ? ${f(D)} - w.x : w.x) - ${f(usual)}) * 0.37, q / w.zw * vec2(3.1, 4.0)), 0.92); }` : ''} most = max(most, c);
    }
    gl_FragColor = vec4(vec3(most), 1.0);
  }`;
const SIDES = ['back', 'left', 'right'], IS = ['sash', 'picture', 'tall', 'round', 'plain', 'steel'];

/** The outside of a room of this light. `glaze` gives it other windows, and only that costs anything: what is painted, and how, is made once. */
export class Outside {
  constructor(renderer, S, { time, city, tubes }) {
    const { kind, signs } = S.outside, k = KINDS[kind]({ renderer, time, city, tubes, signs, own: S.window }); this.S = S; this.renderer = renderer; this.k = k; this.scene = new THREE.Scene(); this.live = k.live; k.once?.();
    this.uniforms = { uTime: time, uMap: { value: k.rt?.texture ?? null }, uRoom: { value: new THREE.Color() }, uSun: { value: 0 }, ...k.uniforms };
    // It leaves no depth behind: where it can be seen in the room is found out by drawing it once more (World.drawPane), and whether that is as far away as before would be up to the rounding.
    this.glass = new THREE.ShaderMaterial({ toneMapped: false, depthWrite: false, uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: `uniform sampler2D uMap; ${BEYOND} ${k.pars} void main() { vec3 o = beyond(); float on = abs(vP.z) > ${f(D / 2 + DEEP / 2)} ? vP.x : sign(vP.x) * (${f((W + D) / 2)} + vP.z); ${k.paint} }` });
    const all = () => Array.from({ length: PANES }, () => new THREE.Vector4()), tree = !!k.leaves;
    this.mask = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FLAT, uniforms: { uBack: { value: new THREE.Matrix4() }, uTime: time, uMap: this.uniforms.uMap, uSoft: { value: S.key.sun ? 0.1 : 0.55 }, uMany: { value: 0 }, uAt: { value: all() }, uHow: { value: all() }, uMore: { value: all() } }, fragmentShader: MASK(tree, S.window ? D / 2 + (S.window.from + S.window.to) / 2 : 0) });
  }
  /** Where the glass is. Without any, there is nothing to draw. */
  glaze(windows) {
    const pos = [], on = [], still = [], idx = []; for (const q of windows) {
      const way = outline(q, 0.1), o = pos.length / 3, put = (x, y) => { pos.push(...inRoom(q.side, q.at[0] + x, q.at[1] + y, -DEEP)); on.push(x, y, q.size[0] / 2 - 0.35, q.size[1] / 2 - 0.35); still.push(own); }, own = stillOwn(this.S, q); put(0, 0); for (const [x, y] of way) put(x, y); way.forEach((_, i) => idx.push(o, o + 1 + i, o + 1 + ((i + 1) % way.length)));
    }
    const was = this.scene.children[0]; was?.geometry.dispose(); if (!windows.length) { was?.removeFromParent(); return; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('on', new THREE.Float32BufferAttribute(on, 4)); g.setAttribute('still', new THREE.Float32BufferAttribute(still, 1)); g.setIndex(idx); g.computeBoundingSphere(); if (was) was.geometry = g; else this.scene.add(new THREE.Mesh(g, this.glass));
  }
  /** What the light comes in by, or nothing if it is a lamp. */
  shade(windows) {
    const { uMany, uAt, uHow, uMore } = this.mask.uniforms; uMany.value = windows.length;
    windows.forEach((q, i) => { const { across = 1, down = 1, post = 0, spokes = 0, ring = 0 } = panes(q), [w, h] = q.size, is = IS.indexOf(q.is); uAt.value[i].set(...q.at, w / 2, h / 2); uHow.value[i].set(SIDES.indexOf(q.side), is, is === 3 ? spokes : across, down); uMore.value[i].set(is === 2 ? arch(q) : 0, post, spokes, is === 3 ? ring * (Math.min(w, h) / 2 - 0.44) : 0); });
  }
  dispose() { this.scene.children[0]?.geometry.dispose(); for (const o of [this.glass, this.mask, this.k.rt, ...this.k.made ?? []]) o?.dispose(); }
}
