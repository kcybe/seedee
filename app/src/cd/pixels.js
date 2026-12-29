// The room as pixel art, for computers without a graphics card and for whoever likes it. Few big pixels alone would neither
// look right nor be quick enough, so everything is drawn in another way: each thing in a handful of tones of its own colour,
// without lights, reflections or soft shadows, and the display and the keys dot by dot, so that they can be read.
import * as THREE from 'three';
import { columns } from './dots.js';
import { LAMPS, air, lamp, roomTint } from './materials.js';
import { SCANNED } from './surfaces.js';
import { watch } from './watch.js';

// How many pixels of the screen one drawn pixel is, across and down. The steps are for a window in which the player is as big as in one of
// 1280 by 820; where it is bigger or smaller its pixels are too, so a step looks the same everywhere and costs about the same.
const USUAL = 295; // pixels to the unit there
export function block(step, w, h, dpr, steps) {
  const size = (w < h ? Math.min(h / 4.4, w / 2.1) : Math.min(h / 2.78, w / 3.4)) / USUAL;
  let b = 1;
  for (const s of steps) { b = Math.max(b + 1, Math.round(s * size * dpr)); if (s === step) break; } // and each is bigger than the one before
  return b;
}

const FLOOR = 255, SHADE = 254; // what the fourth channel says of a pixel: the room, the room in shadow, or else which thing is there. The higher is the nearer
const BAYER = 'float bayer(vec2 p) { ivec2 i = ivec2(p) & 3; return (float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0)[i.x + i.y * 4] + 0.5) / 16.0; }';
const KEEP = { blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // see-through things leave that channel alone
const flat = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ---------- what things are made of ----------
const VERTEX = /* glsl */`
  varying vec3 vN, vP, vW, vR; varying vec2 vU; uniform float uDot;
  void main() {
    vP = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; vR = mat3(modelMatrix) * vec3(position.xy, 0.0);
    vU = vec2(0.0);
    #ifdef WIDER
      vW.xz += normalize(vN.xz) * uDot; // a line of light that is never thinner than a pixel
    #endif
    #ifdef MAP
      vU = uv;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const FRAGMENT = /* glsl */`
  varying vec3 vN, vP, vW, vR; varying vec2 vU;
  uniform vec3 uBase, uSun, uRoom, uAir, uTint; uniform vec3 uLit; uniform float uId, uGone, uGlow, uSize; uniform vec3 uAlong; uniform float uShift; uniform vec2 uStep; uniform vec3 uLamps[6];
  uniform sampler2D uMap, uScan;
  ${BAYER} ${SCANNED}
  vec3 shown(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
  // the next step, or this one still, in a pattern where they meet
  float band(float x, float soft) { float f = fract(x); return floor(x) + step(bayer(gl_FragCoord.xy), soft > 0.0 ? clamp((f - 0.5) / soft + 0.5, 0.0, 1.0) : step(0.5, f)); }
  // a colour in five tones, the way they are mixed by hand: the darker ones go to blue, or to the colour of the room
  vec3 tones(vec3 c, float n) {
    vec3 cool = mix(vec3(0.86, 0.90, 1.0), uRoom, 0.6);
    return n < 0.5 ? c * 0.40 * cool : n < 1.5 ? c * 0.60 * cool : n < 2.5 ? c * 0.78 * mix(cool, vec3(1.0), 0.5) : n < 3.5 ? c : min(c * 1.3 + 0.09, 1.0);
  }
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vN : -vN), v = normalize(cameraPosition - vW), base = uBase; float a = 1.0;
    #ifdef GLASS
      // clear plastic is only its shine: a broad stripe and a narrow one
      vec3 r = reflect(-v, n); float s = dot(vP, uAlong) + uShift + r.x * 1.6;
      float on = step(0.0, s) * step(s, 0.31) + step(0.37, s) * step(s, 0.43);
      if (on < 0.5 || abs(dot(n, v)) < 0.25) discard;
      gl_FragColor = vec4(uLit, 0.13); return;
    #endif
    #ifdef PLAIN
      gl_FragColor = vec4(shown(uBase), uId); return;
    #endif
    #ifdef THIN
      if (abs(dot(n, v)) < 0.12) discard; // seen from the edge there would be a bit of it here and there
    #endif
    #if defined(MAP) || defined(DISC)
      #ifdef HOLES
        if (texture(uMap, vU).a < bayer(gl_FragCoord.xy)) discard; // as many of the pixels as there are holes
      #endif
      // a print: fewer colours, and what lies between two of them is a pattern of both
      #ifdef MAP
        vec3 c = shown(texture(uMap, vU, -0.7).rgb * uBase);
      #else
        if (length(vP.xy) > 0.592) discard; // the edge of the disc would only glint here and there
        vec3 c = vec3(0.70, 0.71, 0.75);
      #endif
      c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))) * 0.35 + shown(uAir) * 0.5, c, 0.1), uGone);
      #ifdef DISC
        vec3 R = normalize(vR), T = normalize(cross(n, R)); float at = length(vP.xy);
        for (int i = 0; i < 3; i++) {
          vec3 L = normalize(uLamps[i] - vW) + v; float w = band(exp(-pow(dot(L, T), 2.0) * 26.0) * 2.0, 0.5) / 2.0;
          float hue = floor(fract(abs(dot(L, R)) * 1.7 + at) * 7.0) / 7.0;
          c = mix(c, 0.35 + 0.5 * clamp(abs(fract(hue + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), w * 0.34 * step(0.23, at));
        }
      #endif
      c *= uLit * (abs(n.y) < 0.5 && n.z < 0.93 ? 0.9 : 1.0);
      float y = dot(c, vec3(0.3, 0.59, 0.11)); vec3 hue = floor((c - y) * 18.0 + 0.5) / 18.0; // how light it is and which colour are counted apart, or greys would come out yellow and pink
      gl_FragColor = vec4(hue + band(y * 12.0, 0.2) / 12.0, uId); return;
    #endif
    #ifdef SCAN
      vec3 side = step(0.6, abs(n)), q = vP * uSize + 0.37;
      float g = scanned(uScan, side.y > 0.5 ? q.xz : side.x > 0.5 ? q.zy + 0.3 : q.xy); base *= g < 0.86 ? 0.70 : g < 1.08 ? 1.0 : 1.30;
    #endif
    float round = step(0.02, length(fwidth(n))), x = clamp(0.32 + 0.60 * dot(n, uSun), 0.05, 0.94) * 4.0;
    #ifdef METAL
      x -= (1.0 - smoothstep(-0.1, 0.5, n.y)) * 0.55; // it mirrors the floor
    #endif
    float t = band(x, 0.6 * round);
    #ifndef METAL
      t = min(t, 3.0);
    #endif
    #ifdef EDGED
      if (n.y > 0.25 && n.y < 0.93) t = max(t + 1.0, 3.0); // light catches the edge
      if (length(vP.xz) < uStep.x && vP.y > uStep.y) t = 2.0; // and the step the lid lies in is one ring
    #endif
    #ifdef JELLY
      base = mix(uTint, vec3(1.0), 0.15) * (1.0 + 0.25 * uGlow); a = JELLY;
    #endif
    gl_FragColor = vec4(tones(shown(base), clamp(t, 0.0, 4.0)) * uLit, uId);
    #ifdef BASED
      gl_FragColor.rgb = tones(base, clamp(t, 0.0, 4.0)) * uLit;
    #endif
  }`;

// ---------- the front of the player ----------
// Letters five dots high for where those of the display don't fit: from ! to ], each a column at a time.
const TINY = 'n 303 avava iv9 p4j alag 3 eh he a4a 4e4 g8 44 g o43 ehe 2v pli hla 74v nl9 ult 1t3 vlv nlf a ga 4ah aaa ha4 1l2 fhn u5u vla ehh vhe vlh v51 eht v4v v 8gf v4r vgg v242v v24v vhv v57 vhvg v5q il9 1v1 vgv fgf v848v r4r 3s3 plj vh 34o hv'.split(' ').map((g) => [...g].map((c) => parseInt(c, 32)));
export function tiny(text) {
  const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').toUpperCase();
  return [...clean].flatMap((ch) => (ch === ' ' ? [0, 0] : [...(TINY[ch.charCodeAt(0) - 33] ?? TINY[30]), 0]));
}
// What it says where there isn't room for all of it.
const SHORT = { 'INSERT DISC': 'NO DISC', 'GETTING READY': 'WAIT', 'SHUFFLE OFF': 'SHUF OFF', SHUFFLE: 'SHUF', 'REPEAT OFF': 'REP OFF', 'REPEAT 1': 'REP 1', REPEAT: 'REP', 'SLEEP SONG': 'ZZ SONG', 'SLEEP DISC': 'ZZ DISC', 'SLEEP OFF': 'ZZ OFF' };
const WIDE = 160, TALL = 16;

// The display again, as many dots wide as there are pixels for it.
class Small {
  constructor(display) {
    this.of = display; this.wide = 0; this.now = -1;
    this.data = new Uint8Array(WIDE * TALL); this.tex = new THREE.DataTexture(this.data, WIDE, TALL, THREE.RedFormat); this.tex.unpackAlignment = 1;
    this.changed = watch();
  }
  // Is there room for the big letters?
  get big() { return this.wide >= 58; }
  get rows() { return this.big ? 7 : 5; }
  // Once it had to be short it stays so, or it would change to and fro while the camera moves.
  #set(text) {
    const set = this.big ? columns : tiny, whole = set(text);
    if (text !== this.said) this.short = false;
    this.short ||= text in SHORT && whole.length - 1 > this.wide - 2;
    return this.short ? set(SHORT[text]) : whole;
  }
  update(now, time, bands) {
    const { of, wide } = this;
    if (of.over && now >= of.over.until) of.over = null;
    const text = of.over?.text ?? of.text, cols = this.cols = text === this.said && wide === this.was ? this.cols : this.#set(text), n = cols.length - 1;
    this.said = text; this.was = wide;
    const el = (now - of.t0) / 1000, pace = 15 /* one with every picture (engine.js) */, fits = n <= wide;
    let x = (wide - n) >> 1, second = -1;
    if (!of.over && of.mode === 'track') { x = Math.round(wide - el * pace); if (el * pace >= wide + n) { x = wide; second = Math.floor(time); } }
    else if (!fits) x = Math.round(wide - ((el * pace) % (wide + n)));
    const clock = second < 0 ? [] : (this.big ? columns : tiny)(`${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`), from = clock.length + 3, bars = second < 0 ? 0 : Math.max(0, Math.floor((wide - 1 - from) / 3)), tops = this.rows;
    const heights = Array.from({ length: bars }, (_, b) => Math.max(1, Math.round((bands[Math.floor((b * bands.length) / bars)] ?? 0) * tops)));
    if (!this.changed(text, x, second, wide, ...heights)) return false;
    this.data.fill(0); for (let i = 0; i < wide; i++) this.data[(TALL - 1) * WIDE + i] = i;
    if (second < 0) this.#text(cols, x);
    else { this.#text(clock, 1); heights.forEach((h, b) => { for (let r = 0; r < h; r++) { const o = r * WIDE + wide - 1 - (bars - b) * 3 + 1; this.data[o] = this.data[o + 1] = 255; } }); this.data.fill(Math.round((clock.length + wide) / 2), (TALL - 1) * WIDE + clock.length + 1, (TALL - 1) * WIDE + wide); }
    return this.tex.needsUpdate = true;
  }
  // In the top row is written, for each column, where the middle of its letter is.
  #text(cols, x0) {
    const { rows, wide, data } = this;
    for (let i = 0, from = 0; i <= cols.length; i++) if (!cols[i]) { const mid = Math.max(0, Math.min(wide - 1, x0 + ((from + i - 1) >> 1))); for (let n = from; n < i; n++) if (x0 + n >= 0 && x0 + n < wide) data[(TALL - 1) * WIDE + x0 + n] = mid; from = i + 1; }
    for (let i = Math.max(0, -x0); i < cols.length && x0 + i < wide; i++) for (let r = 0; r < rows; r++) if ((cols[i] >> r) & 1) data[(rows - 1 - r) * WIDE + x0 + i] = 255;
  }
}

// The signs on the keys, drawn at two sizes.
const SIGNS = {
  prev: ['...#..#|..##.##|.######|..##.##|...#..#', '#..#|#.##|####|#.##|#..#'],
  play: ['##...|####.|#####|####.|##...', '#..|##.|###|##.|#..'],
  pause: ['##.##|##.##|##.##|##.##|##.##', '#.#|#.#|#.#|#.#|#.#'],
  next: ['#..#...|##.##..|######.|##.##..|#..#...', '#..#|##.#|####|##.#|#..#'],
  eject: ['...#...|..###..|.#####.|.......|.#####.', '..#..|.###.|#####|.....|#####'],
  shuffle: ['##..###|..#..##|...#..#|..#..##|##..###', '#..##|.#.##|..#..|.#.##|#..##'],
  repeat: ['..###.#|.#...##|#...###|#......|#.....#|.#...#.|..###..', '.##.#|#..##|#.###|#....|.###.'],
};
const CELL = 8, NAMES = Object.keys(SIGNS);
// Which keys are drawn, from all of them to those that still say what this is. The others are on the page as well.
const ROWS = [[['prev', 'play', 'next', 'eject'], ['shuffle', 'repeat']], [['prev', 'play', 'next', 'eject'], []], [['prev', 'play', 'next'], []], [['play', 'eject'], []]];
function signs() {
  const wide = CELL * NAMES.length, data = new Uint8Array(wide * CELL * 2);
  NAMES.forEach((name, i) => SIGNS[name].forEach((art, size) => { const rows = art.split('|'); rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') data[(size * CELL + rows.length - 1 - y) * wide + i * CELL + x] = 255; })); }));
  const t = new THREE.DataTexture(data, wide, CELL * 2, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
const sizeOf = (name, size) => { const rows = SIGNS[name][size].split('|'); return [rows[0].length, rows.length]; };

const printed = (m) => (m.map && !m.map.userData.bare ? m.map : null); // a case that has no cover yet is as good as unprinted (case.js)
const light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const srgb = (c) => c.clone().convertLinearToSRGB();

export class Pixels {
  constructor(stage, player) {
    Object.assign(this, { stage, player });
    this.size = new THREE.Vector2(1, 1);
    this.pic = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, samples: 0 });
    this.shared = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uRoom: { value: new THREE.Color(1, 1, 1) }, uAir: air, uTint: lamp, uLit: { value: new THREE.Color(1, 1, 1) }, uLamps: { value: LAMPS }, uDot: { value: 0 }, uStep: { value: new THREE.Vector2() } };
    this.twins = new Map(); this.swapped = []; this.hidden = []; this.hits = []; this.fewer = 0;
    this.none = new THREE.MeshBasicMaterial({ visible: false });
    // A shadow is the thing itself, laid flat on the floor away from the light.
    this.shadow = new THREE.ShaderMaterial({
      uniforms: { uSun: this.shared.uSun }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
      vertexShader: 'uniform vec3 uSun; void main() { vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; p -= uSun * max(p.y, 0.0) / uSun.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      fragmentShader: `void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, ${SHADE}.0 / 255.0); }`,
    });
    this.#front(); this.#last();
  }

  // The keys and the display lie on the grid of the pixels, wherever the player stands.
  #front() {
    const { player } = this, tSigns = { value: signs() }, uRes = { value: this.size }, uId = this.bodyId = { value: 0 }, uLit = this.shared.uLit;
    this.small = new Small(player.display);
    this.front = new THREE.Group(); this.keys = {};
    const quad = this.quad = new THREE.PlaneGeometry(2, 2), add = (uniforms, vertexShader, fragmentShader) => { const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { uRes, uId, uLit, ...uniforms }, vertexShader, fragmentShader })); m.frustumCulled = false; m.renderOrder = 4.7; this.front.add(m); return m; };
    for (const name in player.keys) this.keys[name] = add({ uAt: { value: new THREE.Vector4() }, uCap: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uR: { value: 0 }, uFrom: { value: new THREE.Vector4() }, uDown: { value: 0 }, tSigns },
      'uniform vec4 uAt; uniform vec2 uRes; void main() { gl_Position = vec4((uAt.xy + 0.5 + position.xy * 10.0) / uRes * 2.0 - 1.0, uAt.z, 1.0); }', /* glsl */`
      uniform vec4 uAt, uFrom; uniform vec3 uCap, uInk; uniform vec3 uLit; uniform float uR, uDown, uId; uniform sampler2D tSigns;
      void main() {
        vec2 d = floor(gl_FragCoord.xy) - uAt.xy; float l = length(d);
        vec2 q = d + floor(uFrom.zw * 0.5) + vec2(0.0, uDown); // the sign is in the middle of the key, and goes down with it
        float on = q.x >= 0.0 && q.y >= 0.0 && q.x < uFrom.z && q.y < uFrom.w ? texelFetch(tSigns, ivec2(uFrom.xy + q), 0).r : 0.0;
        if (on < 0.5 && l > uR + 0.4) discard;
        bool rim = max(max(length(d + vec2(1.0, 0.0)), length(d - vec2(1.0, 0.0))), max(length(d + vec2(0.0, 1.0)), length(d - vec2(0.0, 1.0)))) > uR + 0.4;
        vec3 c = uCap * (rim && d.y < 0.0 ? 0.62 : uDown > 0.5 ? 0.78 : 1.0);
        gl_FragColor = vec4((on > 0.5 ? uInk : c) * uLit, uId);
      }`);
    this.screen = add({ uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uTall: { value: 9 }, uRows: { value: 7 }, uOn: { value: new THREE.Color() }, uPlate: { value: new THREE.Color() }, t: { value: this.small.tex } }, /* glsl */`
      uniform vec3 uA, uB; uniform float uTall; uniform vec2 uRes;
      void main() { vec3 p = position.x < 0.0 ? uA : uB; p.y += position.y * (uTall * 0.5 + 2.0) + 0.5; gl_Position = vec4(p.xy / uRes * 2.0 - 1.0, p.z, 1.0); }`, /* glsl */`
      uniform vec3 uA, uB, uOn, uPlate; uniform vec3 uLit; uniform float uTall, uRows, uId; uniform sampler2D t;
      void main() {
        // where the front of the player slants, the plate goes up a pixel at a time, and each letter as a whole
        vec2 at = floor(gl_FragCoord.xy); float x = at.x - uA.x, y = at.y - floor(mix(uA.y, uB.y, x / (uB.x - uA.x)) + 0.5) + floor(uTall * 0.5);
        if (x < 0.0 || at.x >= uB.x || y < 0.0 || y >= uTall) discard;
        float own = texelFetch(t, ivec2(x, ${TALL - 1}), 0).r * 255.0, r = at.y - floor(mix(uA.y, uB.y, own / (uB.x - uA.x)) + 0.5) + floor(uRows * 0.5), on = r >= 0.0 && r < uRows ? texelFetch(t, ivec2(x, r), 0).r : 0.0;
        gl_FragColor = vec4(on > 0.5 ? uOn : uPlate * (y >= uTall - 1.0 ? 0.6 : 1.0) * uLit, uId);
      }`);
  }

  // From what was drawn to what is shown: the shadow, the colours of the room in steps, and a dark line around things.
  #last() {
    this.end = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({
      uniforms: { tPic: { value: this.pic.texture }, uShade: { value: new THREE.Color() }, uDark: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tPic; uniform vec3 uShade; uniform float uDark; ${BAYER}
        vec4 see(ivec2 p) { vec4 c = texelFetch(tPic, clamp(p, ivec2(0), textureSize(tPic, 0) - 1), 0); c.a = floor(c.a * 255.0 + 0.5); return c; }
        float thing(float a) { return a > ${SHADE - 1}.5 ? 0.0 : a; }
        void main() {
          ivec2 at = ivec2(gl_FragCoord.xy); vec4 c = see(at); float own = thing(c.a);
          if (own == 0.0) {
            if (c.a < ${SHADE}.5) c.rgb = mix(c.rgb, uShade, uDark);
            float v = max(dot(c.rgb, vec3(0.3, 0.59, 0.11)), 0.001), x = v * 22.0, f = fract(x);
            c.rgb *= (floor(x) + step(bayer(gl_FragCoord.xy), clamp((f - 0.5) / 0.3 + 0.5, 0.0, 1.0)) + 0.25) / 22.0 / v;
          }
          vec4 top = vec4(0.0); float most = own;
          for (int i = 0; i < 4; i++) { vec4 o = see(at + ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1))[i]); float a = thing(o.a); if (a > most) { most = a; top = o; } }
          if (most > own) c.rgb = top.rgb * 0.28;
          gl_FragColor = vec4(c.rgb, 1.0);
        }`,
    }));
    this.end.frustumCulled = false; this.endScene = new THREE.Scene(); this.endScene.add(this.end);
  }

  resize(w, h) { this.size.set(w, h); this.pic.setSize(w, h); }

  // The same thing in tones instead of light.
  #twin(m) {
    let t = this.twins.get(m); const map = printed(m);
    if (t && t.map === map) return t.made;
    if (t) t.made.dispose();
    const px = m.userData.pixel ?? {}, basic = m.isMeshBasicMaterial, defines = {}, uniforms = { ...this.shared, uId: { value: 0 }, uBase: { value: m.color }, uGone: px.gone ?? { value: 0 } }, more = {};
    if (basic && map) { // the light under the player
      const made = new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uBase: { value: m.color } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; uniform sampler2D uMap; uniform vec3 uBase; uniform float uK; void main() { gl_FragColor = vec4(pow(uBase, vec3(1.0 / 2.2)) * texture(uMap, u).a * uK, 0.0); }', transparent: true, depthWrite: false, ...KEEP, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      made.uniforms.uK = { get value() { return m.opacity; } };
      return this.#keep(m, made);
    }
    if (px.glass) { defines.GLASS = ''; uniforms.uAlong = { value: new THREE.Vector3(...px.glass.along) }; uniforms.uShift = { value: px.glass.shift }; Object.assign(more, { transparent: true, depthWrite: false, ...KEEP, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); }
    else if (basic || (px.plain && !map)) { defines.PLAIN = ''; if (px.wider) defines.WIDER = ''; }
    else if (map && !px.woven) { defines.MAP = ''; if (px.holes) { defines.HOLES = ''; const { polygonOffset, polygonOffsetFactor, polygonOffsetUnits } = m; Object.assign(more, { polygonOffset, polygonOffsetFactor, polygonOffsetUnits }); } uniforms.uMap = { value: map }; if (px.disc) defines.DISC = ''; if (px.thin) defines.THIN = ''; }
    else if (px.disc) defines.DISC = '';
    else {
      if (m.metalness > 0.5) defines.METAL = '';
      if (px.edged) defines.EDGED = '';
      if (px.scan) { defines.SCAN = ''; uniforms.uScan = px.scan; uniforms.uSize = { value: px.size }; }
      if (px.jelly) { defines.JELLY = '0.6'; defines.BASED = ''; uniforms.uGlow = px.jelly; Object.assign(more, { blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, blendAlpha: 0.62, transparent: true, depthWrite: m.depthWrite }); }
    }
    return this.#keep(m, new THREE.ShaderMaterial({ defines, uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: m.side, ...more }));
  }
  #keep(m, made) {
    if (!this.twins.has(m)) m.addEventListener('dispose', this.drop ??= ({ target }) => { this.twins.get(target)?.made.dispose(); this.twins.delete(target); });
    this.twins.set(m, { made, map: printed(m) });
    return made;
  }

  // Everything in the scene changes clothes for the picture, and back after it.
  #dress(o, id, how) {
    if (o.userData.smooth) { if (o.visible) { o.visible = false; this.hidden.push(o); } return; }
    if (!o.visible) return;
    if (o.isMesh) {
      const m = o.material, simple = o.userData.simple?.();
      this.swapped.push(o, m, o.geometry, o.onBeforeRender); o.material = simple === false ? this.none : how(o, m); if (simple) o.geometry = simple;
      o.userData.id = id / 255; o.onBeforeRender = mark;
    }
    for (const c of o.children) this.#dress(c, id, how);
  }
  #undress() {
    const { swapped, hidden } = this;
    for (let i = 0; i < swapped.length; i += 4) { swapped[i].material = swapped[i + 1]; swapped[i].geometry = swapped[i + 2]; swapped[i].onBeforeRender = swapped[i + 3]; }
    for (const o of hidden) o.visible = true;
    swapped.length = hidden.length = 0;
  }

  render() {
    const { stage, pic, shared } = this, { renderer: r, scene, camera, look } = stage;
    shared.uSun.value.copy(stage.key.position).normalize(); shared.uRoom.value.copy(roomTint.value).convertLinearToSRGB();
    shared.uLit.value.set(look.sun.colour ?? '#ffffff').lerp(white, 0.4).convertLinearToSRGB().multiplyScalar(look.dark ? 0.82 : 1); // the light is dimmer in a dark room, and has a colour
    // what is nearer is drawn over the line around what is farther
    const things = scene.children.filter((o) => o.isGroup && o.visible && o !== this.front), far = new Map(things.map((o) => [o, near.setFromMatrixPosition(o.matrixWorld).distanceTo(camera.position)]));
    things.sort((a, b) => far.get(b) - far.get(a));
    const ids = new Map(things.map((o, i) => [o, 8 + 4 * Math.min(i, 58)]));
    this.bodyId.value = ids.get(this.player.group) / 255;
    this.#place();
    r.setRenderTarget(pic); r.clear(); r.render(stage.bgScene, stage.bgCam);
    for (const o of scene.children) if (o.userData.smooth) this.#dress(o);
    const bare = this.hidden.splice(0); // for both
    for (const o of things) this.#dress(o, ids.get(o), (o) => (o.castShadow ? this.shadow : this.none));
    r.render(scene, camera); this.#undress();
    r.clearDepth(); scene.add(this.front);
    for (const o of things) this.#dress(o, ids.get(o), (o, m) => (Array.isArray(m) ? m.map((m) => this.#twin(m)) : m.visible ? this.#twin(m) : m));
    r.render(scene, camera); this.#undress();
    this.front.removeFromParent(); for (const o of bare) o.visible = true;
    const { sun } = look, u = this.end.material.uniforms;
    u.uDark.value = Math.min(0.62, sun.shade * 0.9 + 0.12); if (sun.shadow === 'lamp') u.uShade.value.copy(lamp.value).multiplyScalar(0.8); else u.uShade.value.copy(srgb(new THREE.Color(sun.shadow ?? '#0a0d18')));
    r.setRenderTarget(null); r.render(this.endScene, stage.bgCam);
  }

  // Where the front of the player is on the grid, and what fits there.
  #at(x, y, z) { const { camera } = this.stage; near.set(x, y, z).applyMatrix4(this.player.group.matrixWorld); near.addScaledVector(toward.copy(camera.position).sub(near).normalize(), 0.06).project(camera); return [(near.x * 0.5 + 0.5) * this.size.x, (near.y * 0.5 + 0.5) * this.size.y, near.z]; }
  #place() {
    const { player, small } = this, { kit: { step, top }, look, plate } = player, body = srgb([].concat(player.body.material)[0].color), s = this.screen.material.uniforms;
    if (look.finish === 'jelly') body.copy(lamp.value);
    this.shared.uStep.value.set(step?.r ? step.r + 0.016 : 0, top - 0.06);
    const [a, b, near, dot] = player.model === 'classic' ? this.#rows(body) : this.#where(body), wide = small.wide;
    small.update(performance.now(), this.time ?? 0, this.bands ?? []);
    s.uA.value.set(Math.round(a[0]), a[1], near ? Math.min(a[2], b[2]) : a[2]); s.uB.value.set(Math.round(a[0]) + wide, a[1] + ((b[1] - a[1]) * wide) / (b[0] - a[0]), near ? Math.min(a[2], b[2]) : b[2]);
    s.uRows.value = small.rows; s.uTall.value = small.rows + 4;
    s.uOn.value.copy(srgb(new THREE.Color(look.display))); if (plate) s.uPlate.value.copy(srgb(new THREE.Color(plate))); else s.uPlate.value.copy(body).multiplyScalar(0.28);
    this.shared.uDot.value = dot;
  }
  // The first player has two rows of keys at the right of its front, and as many of them are drawn as fit there.
  #rows(body) {
    const { player, small } = this, { keys } = player, front = 0.781;
    this.screen.visible = true;
    const cap = srgb(player.caps[0].material.color), ink = srgb(player.ink.color);
    // The keys: signs of five dots at the least, each with room around it. So where the pixels are big the keys stand a little further apart than they are, and where that isn't enough there are fewer.
    const [p, q] = [0.3, 0.4].map((x) => this.#at(x, 0.2, front)), pitch = Math.hypot(q[0] - p[0], q[1] - p[1]), at = {};
    for (const name in keys) {
      const k = keys[name], lower = k.scale.x < 1, shown = name === 'play' && player.pauseGlyph.visible ? 'pause' : name, r = Math.floor(Math.min((pitch - 3) / 2, 0.41 * pitch) * (lower ? 0.8 : 1)), size = r >= 5 ? 0 : 1, [x, y, z] = this.#at(k.position.x, k.position.y, front);
      at[name] = { name, shown, size, of: sizeOf(shown, size), x, y, z, r: r >= (lower ? 5 : 4) ? r : -1 };
    }
    const all = at.eject.x - at.prev.x + 4.5, apart = Math.max(0, (at.play.size ? 6.5 : 0) - (at.play.y - at.shuffle.y)) / 2, foot = this.#at(0.35, 0.02, front)[1];
    const fits = ([upper, lower], i) => { const need = upper.reduce((n, name) => n + at[name].of[0] + 1, -1), more = i < this.fewer ? 1 : 0; return (i > 1 ? need + upper.length - 1 : need + 2) + more <= all && (!lower.length || at.shuffle.y - apart - 4 - more >= foot); };
    const found = ROWS.findIndex(fits), rows = ROWS[this.fewer = found < 0 ? ROWS.length - 1 : found]; // once there are fewer it takes a little more room to have them back, or they would come and go while the camera moves
    let first = 0; this.hits = [];
    for (const name in keys) this.keys[name].visible = rows.some((row) => row.includes(name));
    rows.forEach((names, lower) => {
      const row = names.map((name) => at[name]); if (!row.length) return;
      if (this.fewer > 1) { // over the room there is for all of them
        const gap = Math.min(4, Math.floor((all - row.reduce((n, k) => n + k.of[0], 0)) / (row.length - 1))), wide = row.reduce((n, k) => n + k.of[0] + gap, -gap);
        let x = at.prev.x - 2 + (all - wide) / 2; for (const k of row) { k.x = x + k.of[0] / 2; x += k.of[0] + gap; }
      }
      const left = row.map((k) => Math.round(k.x - k.of[0] / 2)); for (let i = 1; i < row.length; i++) left[i] = Math.max(left[i], left[i - 1] + row[i - 1].of[0] + 1);
      const back = Math.max(0, Math.floor(left.at(-1) + row.at(-1).of[0] / 2 - row.at(-1).x)); // to the left, because the front ends at the right
      if (!lower) first = left[0] - back;
      row.forEach(({ name, shown, size, of: [w, h], y, z, r }, i) => {
        const u = this.keys[name].material.uniforms, mid = left[i] - back + Math.floor(w / 2), up = Math.floor(y + (!rows[1].length ? 0 : lower ? -apart : apart));
        u.uAt.value.set(mid, up, z, 0); u.uFrom.value.set(NAMES.indexOf(shown) * CELL, size * CELL, w, h);
        u.uR.value = r; u.uDown.value = keys[name].userData.t > 0.1 ? 1 : 0;
        u.uCap.value.copy(cap); u.uInk.value.copy(r < 0 && Math.abs(light(ink) - light(body)) < 0.25 ? cap : ink);
        this.hits.push({ name, x: mid + 0.5, y: up + 0.5, w: Math.max(r, w / 2 + 1), h: Math.max(r, h / 2 + 1) });
      });
    });
    const a = this.#at(-0.49, 0.2, front), b = this.#at(0.11, 0.2, front);
    small.wide = Math.min(WIDE, Math.max(8, Math.min(Math.round(b[0] - a[0]), first - 2 - Math.round(a[0]))));
    return [a, b, false, pitch ? 0.1 / pitch : 0];
  }
  // Any other: its signs and its display are where its own keys and its own display are. The keys that matter less make way, two by two, where they would touch.
  #where(body) {
    const { player, small, size: { x: most } } = this, { kit, keys, display: { mesh } } = player, spot = new THREE.Vector3(), at = (p, along, by) => { spot.copy(p); if (along) spot.addScaledVector(along, by); return this.#at(spot.x, spot.y, spot.z); };
    const facing = (p, out) => { spot.copy(p).applyMatrix4(player.group.matrixWorld); return toward.copy(this.stage.camera.position).sub(spot).normalize().dot(out); };
    let [a, b] = [-0.5, 0.5].map((k) => at(mesh.position, kit.along, k * kit.wide)); if (a[0] > b[0]) [a, b] = [b, a];
    const long = Math.max(1, b[0] - a[0]), wide = small.wide = Math.min(WIDE, Math.max(26, Math.round(long))), mid = (a[0] + b[0]) / 2, steep = (b[1] - a[1]) / long; // a small one is drawn larger, or nothing could be read on it
    this.screen.visible = facing(mesh.position, kit.faces) > 0.08;
    const from = Math.round(mid - wide / 2), taken = this.screen.visible ? [[from - 1, (a[1] + b[1]) / 2 - small.rows / 2 - 3 - Math.abs(steep * wide) / 2, from + wide + 1, (a[1] + b[1]) / 2 + small.rows / 2 + 3 + Math.abs(steep * wide) / 2]] : [];
    this.hits = []; this.kept ??= {};
    const free = (box) => taken.every((o) => box[2] <= o[0] || box[0] >= o[2] || box[3] <= o[1] || box[1] >= o[3]);
    for (const names of [['play'], ['eject'], ['next', 'prev'], ['shuffle', 'repeat']]) {
      const row = names.map((name) => {
        const k = keys[name], { out, half, high, cap, over } = k.userData, shown = name === 'play' && player.pauseGlyph.visible ? 'pause' : name, [x, y, z] = at(k.position, out, high), side = (v, by) => { const p = at(k.position, v.applyQuaternion(k.quaternion), by); return Math.hypot(p[0] - x, p[1] - y); };
        const r = [side(new THREE.Vector3(1, 0, 0), half[0]), side(new THREE.Vector3(0, 1, 0), half[1])], big = 2 * r[0] >= 8 && 2 * r[1] >= 6 ? 0 : 1, [w, h] = sizeOf(shown, big), holds = 2 * r[0] >= (big ? 8 : 10) && 2 * r[1] >= (big ? 7 : 9); // is there some of the key to be seen around a sign? If not there is only the sign
        const left = Math.round(x - w / 2), low = Math.round(y - h / 2), was = this.kept[name], more = was ? 0 : 1; k.userData.smooth = false; this.keys[name].visible = false;
        if (facing(k.position, out) < 0.1 || left < 0 || left + w > most) return null;
        const step = [was, [0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [2, 0], [-2, 0], [0, -2], [0, 2], [3, 0], [-3, 0], [0, -3], [0, 3]].find((d) => d && (!holds || Math.abs(d[0]) + Math.abs(d[1]) < 2) && free([left + d[0] - 1 - more, low + d[1] - 1 - more, left + d[0] + w + 1 + more, low + d[1] + h + 1 + more]));
        if (!step) return null;
        const box = [left + step[0] - 1, low + step[1] - 1, left + step[0] + w + 1, low + step[1] + h + 1]; taken.push(box);
        return { name, shown, big, step, box, k, w, h, z, r, holds, cap, behind: over ?? (out.y > 0.5 ? 'deck' : 'body') };
      });
      if (row.some((o) => !o)) { for (const [i, name] of names.entries()) { if (row[i]) taken.splice(taken.indexOf(row[i].box), 1); this.kept[name] = null; } continue; }
      for (const { name, shown, big, step, box, k, w, h, z, r, holds, cap, behind } of row) {
        const u = this.keys[name].material.uniforms, x = box[0] + 1 + Math.floor(w / 2), y = box[1] + 1 + Math.floor(h / 2), of = srgb([].concat(cap.material)[0].color ?? white), sign = srgb(player.signs[name][0][0].material.color), on = holds ? of : behind === 'body' ? body : srgb([].concat(kit.made(behind) ?? kit.made('body'))[0].color);
        const told = (c) => Math.abs(light(c) - light(on)) >= 0.25;
        this.kept[name] = step; k.userData.smooth = !holds; this.keys[name].visible = true;
        u.uAt.value.set(x, y, z, 0); u.uFrom.value.set(NAMES.indexOf(shown) * CELL, big * CELL, w, h); u.uR.value = -1; u.uDown.value = k.userData.t > 0.1 ? 1 : 0;
        u.uInk.value.copy(told(sign) ? sign : !holds && told(of) ? of : light(on) > 0.5 ? BLACK : white);
        this.hits.push({ name, x: x + 0.5, y: y + 0.5, w: Math.max(holds ? r[0] : 0, w / 2 + 1), h: Math.max(holds ? r[1] : 0, h / 2 + 1) });
      }
    }
    return [[from, (a[1] + b[1]) / 2 - (steep * wide) / 2, a[2]], [from + wide, (a[1] + b[1]) / 2 + (steep * wide) / 2, b[2]], true, kit.wide / Math.hypot(b[0] - a[0], b[1] - a[1])];
  }
  // The key that is drawn there, counted from the lower left corner. Where two are close it is the nearer one.
  key(x, y) {
    const near = this.hits.map((k) => ({ name: k.name, far: Math.max(Math.abs(x - k.x) / k.w, Math.abs(y - k.y) / k.h) })).sort((a, b) => a.far - b.far)[0];
    return near?.far <= 1 ? near.name : null;
  }
  // What an object needs to be drawn, ahead of the moment.
  async ready(object) {
    const { renderer: r, camera, scene } = this.stage, was = r.getRenderTarget();
    this.#dress(object, 8, (o, m) => (Array.isArray(m) ? m.map((m) => this.#twin(m)) : m.visible ? this.#twin(m) : m));
    r.setRenderTarget(this.pic); const done = r.compileAsync(object, camera, scene);
    r.setRenderTarget(was); this.#undress(); await done;
  }
  // Says whether the display shows something else than it did.
  tick(now, time, bands) { this.time = time; this.bands = bands; return this.small.update(now, time, bands); }

  dispose() {
    for (const [m, { made }] of this.twins) { m.removeEventListener('dispose', this.drop); made.dispose(); }
    this.twins.clear(); this.pic.dispose(); this.small.tex.dispose(); this.quad.dispose(); this.shadow.dispose(); this.none.dispose(); this.end.material.dispose();
    this.keys.prev.material.uniforms.tSigns.value.dispose(); for (const m of this.front.children) m.material.dispose();
  }
}
const white = new THREE.Color(1, 1, 1), BLACK = new THREE.Color(0.1, 0.1, 0.11), near = new THREE.Vector3(), toward = new THREE.Vector3();
function mark(renderer, scene, camera, geometry, material) { if (material.uniforms?.uId) { material.uniforms.uId.value = this.userData.id; material.uniformsNeedUpdate = true; } }
