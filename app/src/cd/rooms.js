// The rooms the player can stand in, drawn behind everything else by one shader each. `lib/looks.ts` says
// which room a look has and in which colours.
import * as THREE from 'three';
import { SCANNED, letGo, surface } from './surfaces.js';

export const HASH = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
// The colour of the room. A new one floods in from the player: uA is what it was, uB what it becomes, uR how far it got.
const PAINT = 'float d = length((u - uC) * vec2(uAspect, 1.0)); vec3 base = mix(uA, uB, 1.0 - smoothstep(uR - 0.45 * min(uR, 1.0), uR + 0.0001, d));';

// The shadow of a tree, out of focus: how much sun comes through. Drawn once, when a look needs it, and then only
// looked up. It repeats, so that it can be laid side by side.
const LEAVES = /* glsl */`
    float hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    void main() {
      vec2 p = u; float shade = 0.0;
      for (float k = 0.0; k < 5.0; k++) {
        float n = 5.0 + 2.0 * k; vec2 q = p * n, i = floor(q);
        for (float y = -1.0; y < 2.0; y++) for (float x = -1.0; x < 2.0; x++) {
          vec2 c = i + vec2(x, y), id = mod(c, n) + 11.0 * k;
          if (hash2(id * 1.3 + 2.0) < 0.42 - 0.03 * k) continue;
          vec2 o = q - c - vec2(hash2(id), hash2(id + 4.2));
          float a = -0.9 + 1.5 * hash2(id + 8.8), l = 0.42 + 0.34 * hash2(id + 6.1);
          o = vec2(cos(a) * o.x + sin(a) * o.y, cos(a) * o.y - sin(a) * o.x) / l;
          float w = 0.30 * (1.0 - o.x * o.x) * (1.0 + 0.35 * o.x); // a leaf: pointed at both ends
          shade = max(shade, abs(o.x) < 1.0 ? 1.0 - smoothstep(w * 0.75, w * 1.05 + 0.02, abs(o.y)) : 0.0);
        }
      }
      gl_FragColor = vec4(1.0 - shade, 0.0, 0.0, 1.0);
    }`;
const flat = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function leaves(renderer) {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  paintInto(renderer, rt, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: flat, fragmentShader: `varying vec2 u; ${LEAVES}` }));
  return rt;
}
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), alone = new THREE.Scene(), still = new THREE.Camera();
quad.frustumCulled = false; alone.add(quad);
function paintInto(renderer, rt, material, keep = false) {
  const was = renderer.getRenderTarget();
  quad.material = material;
  renderer.setRenderTarget(rt); renderer.render(alone, still); renderer.setRenderTarget(was);
  if (!keep) material.dispose();
}

const PLACE = /* glsl */`
  varying vec2 u; varying vec3 vFar;
  uniform vec3 uA, uB, uLamp, uEye, uSun; uniform vec2 uC; uniform float uR, uAspect, uPulse, uTime; uniform sampler2D uMap, uLive; uniform float uLess;
  ${HASH} ${SCANNED}
  const float WALL = -4.4;
  vec3 light(vec3 c) { return pow(c, vec3(2.2)); } // from how a screen writes colours to amounts of light
  vec3 paint() { ${PAINT} return light(base); }
  // What stands behind this pixel: the wall, or the floor in front of it, which goes as far as end. Gives how much of it is floor.
  float meet(float end, out vec3 p) {
    vec3 d = normalize(vFar - uEye);
    float w = (WALL - uEye.z) / min(d.z, -0.001), f = -uEye.y / min(d.y, -0.0001), y = -(uEye.z + d.z * f - end), s = fwidth(y);
    float ground = d.y < 0.0 ? 1.0 - smoothstep(-s, s, y) : 0.0;
    p = uEye + d * (ground > 0.5 ? f : w);
    return ground;
  }
  // Light things are darker towards the top of the screen, where there is something to read on them.
  float under(float most) { return 1.0 - most * smoothstep(0.72, 0.91, u.y); }
  float soft(float a, float b, float s, float x) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }`;

export const ROOMS = {
  // Seamless paper with a pool of light on it: how Seedee comes.
  paper: { draw: null },

  // A black table under one lamp.
  lamp: {
    draw: /* glsl */`
    vec3 room() {
      vec3 p; float ground = meet(WALL, p);
      vec3 base = paint();
      float d = length((p.xz - vec2(0.0, -0.25)) * vec2(0.84, 1.0));
      float pool = 1.0 / (1.0 + pow(d / 1.35, 4.2)) * (1.0 + 0.10 * uPulse), haze = exp(-d * 0.42);
      vec3 table = base * (0.55 + 1.6 * haze) + light(uLamp) * pool * 0.26;
      float h = exp(-length(vec2(p.x * 0.34, p.y - 0.6)) * 0.9);
      vec3 wall = base * (0.30 + 1.2 * h) + light(uLamp) * 0.02 * h;
      return mix(wall, table, ground);
    }`,
  },

  // White walls, and the sun through a tall window somewhere on the left, with a tree in front of it.
  window: {
    leaves: true, alive: true,
    draw: /* glsl */`
    float tree(vec2 q, float blur) {
      vec2 wind = vec2(sin(uTime * 0.31) + 0.5 * sin(uTime * 0.83 + q.y), 0.6 * sin(uTime * 0.23 + 1.0) + 0.35 * sin(uTime * 0.71 + q.x));
      float near = textureLod(uMap, q * 0.15 + wind * 0.0032, blur).r, far = textureLod(uMap, q.yx * vec2(-0.12, 0.12) + 0.37 + wind.yx * 0.002, blur + 1.2).r;
      float edge = q.y - 0.95 * q.x - 4.2 + 0.7 * sin(q.x * 1.3 + 0.6) + 0.35 * sin(q.x * 3.1);
      return mix(1.0, near * mix(1.0, far, 0.65), smoothstep(-0.5, 1.6, edge));
    }
    // the bars of a window, so far apart
    float bars(float x, float gap, float blur) { float d = abs(fract(x / gap + 0.5) - 0.5) * gap; return smoothstep(0.07 - blur, 0.07 + blur, d); }
    vec3 room() {
      vec3 p; float ground = meet(WALL, p);
      vec3 wall = paint(), boards = mix(vec3(0.80, 0.79, 0.77), wall, 0.12), l = normalize(uSun);
      float t = (p.x + 9.0) / -l.x, blur = 0.010 + t * 0.0038;
      vec2 q = vec2(p.z + l.z * t, p.y + l.y * t);
      float sun = soft(-2.4, 7.1, blur, q.x) * soft(1.7, 10.0, blur, q.y) * bars(q.x + 2.4, 2.375, blur) * bars(q.y - 1.7, 2.766, blur) * tree(q, 1.7);
      vec3 shade = vec3(0.625, 0.655, 0.705), lit = vec3(1.02, 1.0, 0.95);
      float corner = exp(-abs(ground > 0.5 ? p.z - WALL : p.y) * 1.8);
      vec3 c = mix(wall, boards, ground) * mix(shade, lit, sun);
      return c * (1.0 - 0.16 * corner) * (1.0 + 0.02 * uPulse);
    }`,
  },

  // A painted wall in the evening, and the top of a sideboard.
  parlour: {
    scan: 'walnut',
    draw: /* glsl */`
    vec3 room() {
      vec3 p; float ground = meet(WALL, p);
      vec3 wall = paint();
      float h = length((p.xy - vec2(1.1, 1.5)) * vec2(0.36, 0.62));
      wall *= 0.30 + 1.10 * exp(-h * h * 1.6);
      vec3 top = vec3(0.082, 0.0345, 0.0155) * scanned(uMap, p.xz * vec2(0.21, 0.24) + vec2(0.52, 0.31));
      float d = length((p.xz - vec2(0.7, -0.4)) * vec2(0.55, 0.75));
      top *= 0.42 + 0.95 * exp(-d * d * 0.55);
      float corner = exp(-abs(ground > 0.5 ? p.z - WALL : p.y) * 2.6);
      return mix(wall, top, ground) * (1.0 - 0.5 * corner) * (1.0 + 0.05 * uPulse);
    }`,
  },

  // Frosted white, with light coming through it from below.
  acrylic: {
    draw: /* glsl */`
    vec3 room() {
      vec3 base = paint();
      vec2 q = (u - vec2(0.5, 0.52)) * vec2(uAspect * 0.62, 1.0);
      float pool = exp(-dot(q, q) * 3.2), low = smoothstep(0.62, 0.0, u.y);
      vec3 c = mix(base, vec3(1.0), 0.62 * pool);
      c = mix(c, light(uLamp), 0.10 * low + 0.04 * uPulse * pool);
      return c;
    }`,
  },

  // Cast concrete, with light falling down the wall from an opening in the ceiling.
  concrete: {
    scan: 'concrete',
    draw: /* glsl */`
    vec3 room() {
      vec3 p; float ground = meet(WALL, p);
      vec3 base = paint();
      vec2 at = ground > 0.5 ? p.xz + 1.7 : p.xy;
      float skin = mix(1.0, scanned(uMap, at * 0.55), 0.5) * mix(1.0, pow(textureLod(uMap, at.yx * 0.06 + 0.4, 5.5).r * 2.0, 2.2), 0.9); // close up, and as soft stains on the whole wall
      vec2 cell = vec2(2.9, 2.2), q = mod(p.xy + vec2(1.45, 0.0), cell); vec2 e = min(q, cell - q);
      float w = fwidth(p.x) + 0.004, joint = 1.0 - smoothstep(0.008, 0.008 + 2.0 * w, min(e.x, e.y));
      float tie = length(vec2(e.x - 0.5, q.y - 0.72)), hole = 1.0 - smoothstep(0.045, 0.045 + w, tie), ring = 1.0 - smoothstep(0.045, 0.09, tie);
      float panel = hash(floor((p.xy + vec2(1.45, 0.0)) / cell) + 3.0);
      float wall = skin * (0.94 + 0.12 * panel) * (1.0 - 0.5 * joint) * (1.0 - 0.7 * hole) * (1.0 - 0.12 * ring);
      // a slab of light through an opening in the ceiling: down the wall, over the floor, and around the player. In front it is weak, because names are written there
      float z = ground > 0.5 ? p.z : WALL, x = p.x - 0.05 * p.y * (1.0 - ground), s = 0.02 + 0.025 * (z - WALL);
      float slab = soft(-2.05 + 0.205 * (z - WALL), 1.55 - 0.12 * (z - WALL), s, x) * (1.0 - smoothstep(0.93 - s, 0.93 + s, z));
      float near = exp(-pow(length((p.xz - vec2(-0.1, -1.6)) * vec2(0.42, 0.26)), 2.0));
      vec3 beam = light(uLamp) * (1.0 + 0.10 * uPulse);
      vec3 onWall = base * wall * under(0.5) * (0.50 + 0.10 * p.y + beam * slab * 5.4 * under(0.66) + beam * 0.60 * exp(-abs(p.x) * 0.5));
      vec3 onFloor = base * skin * 0.92 * under(0.5) * (0.54 + beam * slab * mix(4.6, 0.7, smoothstep(-1.8, 0.2, p.z)) + beam * 0.46 * near);
      float corner = exp(-abs(ground > 0.5 ? p.z - WALL : p.y) * 5.0);
      return mix(onWall, onFloor, ground) * (1.0 - 0.45 * corner);
    }`,
  },

  // A flat printed poster, with bubbles rising through it: round and crisp, in three sizes, and nowhere much is written.
  fizz: {
    alive: true,
    draw: /* glsl */`
    // where each is across the screen, how far up it has come, and how big it is
    const vec3 FIZZ[18] = vec3[18](
      vec3(0.085, 0.64, 0.036), vec3(0.128, 0.55, 0.011), vec3(0.052, 0.47, 0.020), vec3(0.185, 0.80, 0.020), vec3(0.030, 0.17, 0.011), vec3(0.225, 0.33, 0.011),
      vec3(0.150, 0.14, 0.020), vec3(0.310, 0.90, 0.011), vec3(0.385, 0.76, 0.020), vec3(0.560, 0.91, 0.011), vec3(0.645, 0.70, 0.036), vec3(0.610, 0.62, 0.011),
      vec3(0.665, 0.90, 0.020), vec3(0.980, 0.63, 0.020), vec3(0.986, 0.53, 0.011), vec3(0.990, 0.28, 0.036), vec3(0.975, 0.19, 0.011), vec3(0.640, 0.12, 0.011));
    vec3 room() {
      vec3 base = paint() * mix(vec3(0.975, 0.93, 0.85), vec3(1.0), smoothstep(0.0, 0.6, u.y)); // a little deeper at the foot
      float px = fwidth(u.y), on = 0.0;
      for (int i = 0; i < 18; i++) {
        vec3 b = FIZZ[i];
        float up = fract(b.y + uTime * (0.003 + 0.18 * b.z)); // the bigger, the quicker
        float r = b.z * (1.0 + 0.16 * uPulse) * smoothstep(0.0, 0.08, up) * (1.0 - smoothstep(0.95, 1.0, up)); // it comes out of nothing, and bursts
        float y = 0.04 + 0.92 * up, x = mix(b.x, step(0.5, b.x), step(uAspect, 1.0) * 0.85 * (1.0 - smoothstep(0.5, 0.75, y))); // held upright, the words are low down: there they keep to the sides
        vec2 o = vec2((u.x - x) * uAspect + 0.006 * sin(uTime * 0.5 + 40.0 * b.x), u.y - y);
        on = max(on, step(0.001, r) * clamp((r - length(o)) / px + 0.5, 0.0, 1.0));
      }
      return mix(base, mix(base, vec3(1.0), 0.4), on);
    }`,
  },

  // High up at night, with rain on the window and the city out of focus behind it.
  city: {
    alive: true,
    // the lights themselves, small and soft, so that the glass can look them up as often as it wants
    live: /* glsl */`
    varying vec2 u; uniform float uTime; uniform vec3 uLamp;
    ${HASH}
    vec3 kind(float h) { return h < 0.42 ? vec3(1.0, 0.52, 0.20) : h < 0.70 ? vec3(0.95, 0.80, 0.62) : h < 0.84 ? vec3(0.24, 0.62, 0.70) : h < 0.94 ? vec3(0.90, 0.16, 0.10) : vec3(0.36, 0.44, 0.95); }
    void main() {
      vec2 p = vec2(u.x * 2.27, u.y); vec3 c = vec3(0.012, 0.018, 0.034) * (0.6 + 1.2 * u.y);
      for (float i = 0.0; i < 38.0; i++) {
        float a = hash(vec2(i, 1.0)), b = hash(vec2(i, 2.0)), k = hash(vec2(i, 3.0)), n = hash(vec2(i, 4.0));
        bool car = i < 10.0;
        float way = i < 5.0 ? 1.0 : -1.0;
        vec2 at = car ? vec2(fract(a + way * uTime * (0.0035 + 0.0025 * b)) * 2.6 - 0.16, 0.19 + 0.05 * way + 0.03 * b) : vec2(2.27 * fract(a + i * 0.618), 0.32 + 0.64 * b);
        float r = car ? 0.040 + 0.015 * n : 0.032 + 0.062 * n * n;
        float d = length(p - at) / r;
        if (d > 1.2) continue;
        float disc = (1.0 - smoothstep(0.86, 1.06, d)) * (0.62 + 0.38 * smoothstep(0.3, 0.95, d));
        vec3 own = car ? (way > 0.0 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.12, 0.06)) : kind(k);
        float glint = car ? 0.55 : 0.30 + 0.45 * n + 0.10 * sin(uTime * (0.2 + 0.5 * b) + 6.3 * a);
        c += mix(own, uLamp * dot(own, vec3(0.5)) * 1.6, 0.62) * disc * glint;
      }
      gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
    }`,
    draw: /* glsl */`
    vec3 city(vec2 q, float blur) { return light(textureLod(uLive, vec2(q.x * 0.11 + 0.5, (q.y + 1.7) * 0.25), blur - uLess).rgb); }
    // Drops that sit on the glass and drops that run down. xy: how far they bend what is behind them; z: where the glass is wet.
    vec3 drops(vec2 p, float n, float share) {
      vec2 q = p * n, i = floor(q), f = fract(q) - 0.5; float h = hash(i + n);
      vec2 o = f - 0.5 * (vec2(hash(i + 2.3), hash(i + 5.1)) - 0.5); float r = 0.10 + 0.22 * hash(i + 7.9) * hash(i + 1.1), life = fract(h * 7.0 + uTime * 0.012);
      r *= smoothstep(0.0, 0.25, life) * (1.0 - smoothstep(0.9, 1.0, life)); o.y *= 0.86;
      float d = length(o) / max(r, 0.001);
      return step(1.0 - share, h) * step(d, 1.0) * vec3(o / max(r, 0.001) * (0.5 + 0.5 * d), 1.0 - smoothstep(0.7, 1.0, d));
    }
    vec4 runs(vec2 p) {
      float n = 2.6, col = floor(p.x * n), h = hash(vec2(col, 3.0)), x = fract(p.x * n) - 0.5;
      float t = uTime * (0.020 + 0.035 * hash(vec2(col, 8.0))) + h * 9.0, turn = floor(t), y = 2.9 - 4.2 * fract(t);
      x -= 0.24 * sin(p.y * 2.3 + h * 40.0 + turn) * hash(vec2(col, turn)) + 0.06 * sin(p.y * 9.0 + h * 9.0);
      float on = step(0.45, hash(vec2(col, turn + 5.0))), r = 0.030;
      vec2 o = vec2(x / n, (p.y - y) * 0.72) / r; float d = length(o);
      float trail = (1.0 - smoothstep(0.010, 0.026, abs(x / n))) * smoothstep(y, y + 0.05, p.y) * (1.0 - smoothstep(y + 0.3, y + 1.7, p.y));
      return on * vec4(step(d, 1.0) * o * (0.5 + 0.5 * d), step(d, 1.0) * (1.0 - smoothstep(0.75, 1.0, d)), trail);
    }
    vec3 pane(vec2 q) {
      vec3 a = drops(q, 5.0, 0.42), b = drops(q + 3.7, 11.0, 0.38); vec4 r = runs(q);
      a *= 1.0 - r.w; b *= 1.0 - r.w;
      vec2 bend = a.xy * 0.95 + b.xy * 0.75 + r.xy; float wet = max(max(a.z, b.z), r.z);
      return city(q - bend * wet, mix(mix(2.4, 0.6, r.w), 0.4, wet)) * (1.0 + 0.35 * wet) * under(0.86) + 0.006 * wet;
    }
    // dark and polished: it shows the window, drawn out towards us
    vec3 table(vec3 p, vec3 base) {
      vec3 d = normalize(vFar - uEye), e = vec3(d.x, -d.y, d.z), shine = vec3(0.0); vec2 back = (p + e * (WALL - p.z) / e.z).xy;
      for (float i = 0.0; i < 5.0; i++) shine += city(vec2(back.x, back.y * (0.5 + 0.22 * i)), 3.0 + 0.3 * i);
      float fres = 0.05 + 0.55 * pow(1.0 + d.y, 5.0), near = exp((WALL - p.z) * 0.16), edge = exp(-max(p.z + 3.15, 0.0) * 26.0); // which catches some light
      return base * 0.55 + shine * 0.2 * fres * near + (base * 0.9 + shine * 0.05) * edge;
    }
    vec3 room() {
      vec3 p; float ground = meet(-3.15, p); // the table stands free, and the window goes on below it
      vec3 base = paint(), c = vec3(0.0);
      if (ground < 1.0) c = pane(p.xy) + base * 0.35;
      if (ground > 0.0) c = mix(c, table(p, base), ground);
      return c * (1.0 + 0.08 * uPulse);
    }`,
  },
};

// Which scans a look needs, for its room and for the player.
export const scansOf = ({ scene, finish }) => [...new Set([ROOMS[scene].scan, ROOMS.parlour.scan === finish || ROOMS.concrete.scan === finish ? finish : null])].filter(Boolean);

// The room of a look, for the stage: its material, and what it takes to keep it going.
export function buildRoom(renderer, name, shared, stir) {
  const { draw, scan, live, alive, ...room } = ROOMS[name], made = [], uniforms = { ...shared };
  if (scan) { const s = uniforms.uMap = surface(scan, stir); made.push({ dispose: () => letGo(s) }); }
  if (room.leaves) { const rt = leaves(renderer); made.push(rt); uniforms.uMap = { value: rt.texture }; }
  const material = new THREE.ShaderMaterial({
    uniforms, depthWrite: false, toneMapped: false, // as far away as can be
    vertexShader: draw ? 'uniform mat4 uBack; varying vec2 u; varying vec3 vFar; void main() { u = uv; vec4 f = uBack * vec4(position.xy, 1.0, 1.0); vFar = f.xyz / f.w; gl_Position = vec4(position.xy, 1.0, 1.0); }' : 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: draw ? `${PLACE} ${draw} void main() { gl_FragColor = vec4(pow(max(room(), 0.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0); }` : /* glsl */`
        varying vec2 u; uniform vec3 uA, uB; uniform float uR, uAspect, uPulse; uniform vec2 uC;
        ${HASH}
        void main() {
          ${PAINT}
          float pool = exp(-dot((u - vec2(0.5, 0.56)) * vec2(uAspect * 0.62, 1.0), (u - vec2(0.5, 0.56)) * vec2(uAspect * 0.62, 1.0)) * 2.6);
          vec3 c = base * mix(0.84, 1.06 + uPulse * 0.05, pool);
          c += (1.0 - base) * 0.05 * pool;
          gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
        }`,
  });
  made.push(material);
  let refresh = null;
  if (live) {
    const rt = new THREE.WebGLRenderTarget(512, 224, { depthBuffer: false, wrapS: THREE.MirroredRepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const lights = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: flat, fragmentShader: live });
    const less = material.uniforms.uLess = { value: 0 };
    made.push(rt, lights); material.uniforms.uLive = { value: rt.texture };
    refresh = (few) => { const [w, h] = few ? [128, 56] : [512, 224]; if (rt.width !== w) rt.setSize(w, h); less.value = few ? 2 : 0; paintInto(renderer, rt, lights, true); }; // big pixels show no more than a small one has
  }
  return { material, refresh, alive: !!alive, wall: !!draw?.includes('meet('), dispose() { for (const m of made) m.dispose(); } };
}
