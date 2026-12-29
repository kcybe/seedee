import * as THREE from 'three';

// 5x7 column font, space to ']'
const F = '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0008070300 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080703000 0808080808 0000606000 2010080402 3E5149453E 00427F4000 7249494946 2141494D33 1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43 007F414141 0204081020 004141417F'
  .split(' ').map((h) => h.match(/../g).map((x) => parseInt(x, 16)));

export function columns(text) {
  const out = [];
  const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').toUpperCase();
  for (const ch of clean) {
    const g = F[ch.charCodeAt(0) - 32] ?? F[31];
    if (ch === ' ') { out.push(0, 0, 0); continue; }
    let a = 0, b = 4;
    while (!g[a]) a++;
    while (!g[b]) b--;
    for (let i = a; i <= b; i++) out.push(g[i]);
    out.push(0);
  }
  return out;
}

export const COLS = 72, ROWS = 11;
const BARS = 15, FEWER = 8; // and fewer where something else is lit beside them
// What stays lit beside the time: capitals three dots wide and five high, a row of them a digit.
const SMALL = { S: '74717', H: '55755', U: '55557', F: '74644', R: '65655', E: '74647', P: '75744', L: '44447', D: '65556', I: '72227', C: '74447', O: '75557', N: '65555', G: '74557', 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', ':': '02020' };

// Light through perforated aluminium.
export class DotDisplay {
  constructor(width) {
    this.data = new Uint8Array(COLS * ROWS);
    this.tex = new THREE.DataTexture(this.data, COLS, ROWS, THREE.RedFormat);
    this.tex.unpackAlignment = 1;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * ROWS) / COLS), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { t: { value: this.tex }, g: { value: new THREE.Vector2(COLS, ROWS) }, lit: { value: 1 }, uOn: { value: new THREE.Color(1, 1, 1) }, uPlate: { value: new THREE.Vector4() } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 u; uniform sampler2D t; uniform vec2 g; uniform float lit; uniform vec3 uOn; uniform vec4 uPlate;
        void main() {
          vec2 p = u * g, c = floor(p), f = fract(p) - 0.5;
          float on = texelFetch(t, ivec2(c), 0).r * lit, d = length(f), w = max(fwidth(p.x), fwidth(p.y));
          float hole = 1.0 - smoothstep(0.24 - w * 0.5, 0.24 + w * 0.5, d);
          float dotm = 1.0 - smoothstep(0.42 - w * 0.6, 0.42 + w * 0.6, d);
          float far = smoothstep(0.45, 0.9, w);
          hole = mix(hole, 0.18, far); dotm = mix(dotm, 0.72, far);
          float a = mix(hole * 0.34, dotm, on);
          gl_FragColor = vec4(mix(vec3(0.05), uOn, on), a);
          if (uPlate.a > 0.0) gl_FragColor = vec4(mix(uPlate.rgb, uOn, max(on * dotm, 0.07 * hole)), max(a, uPlate.a)); // on glass instead of through holes
        }`,
    }));
    this.heights = new Uint8Array(BARS);
    this.lamps = [];
    this.idle('');
  }
  idle(text) { this.mode = 'text'; this.set(text); }
  set(text) { this.text = text; this.cols = columns(text); this.t0 = performance.now(); this.stale = true; this.over = null; }
  // said for a moment over whatever is there, which goes on meanwhile
  flash(text) { this.over = { text, cols: columns(text), until: performance.now() + 1500 }; this.stale = true; }
  // What is switched on is shown beside the time, one above the other, as players like this did.
  modes(shuffle, repeat) { this.lamps = [shuffle && 'SHUF', repeat !== 'off' && (repeat === 'one' ? 'REP 1' : 'REP'), this.lamps[2]]; this.stale = true; }
  // And that it ends by itself, with how much is left: beside the time as well, or where the bars are if there is something else.
  sleep(left) { this.lamps = [this.lamps[0], this.lamps[1], left]; this.stale = true; }
  // scroll the title once, then settle on elapsed time and a spectrum
  track(text) { this.mode = 'track'; this.set(text); }

  // Light the dots for this moment. Says whether that made a difference.
  update(now, time, bands) {
    if (this.over && now >= this.over.until) { this.over = null; this.stale = true; }
    if (this.over) {
      if (!this.stale) return false;
      this.stale = false; this.data.fill(0);
      this.#text(this.over.cols, (COLS - this.over.cols.length) >> 1);
      return this.tex.needsUpdate = true;
    }
    const el = (now - this.t0) / 1000, n = this.cols.length, still = this.mode === 'text' && n <= COLS;
    let x = (COLS - n) >> 1, second = -1, changed = this.stale;
    if (this.mode === 'track') { x = Math.round(COLS - el * 34); if (el * 34 >= COLS + n) { x = COLS; second = Math.floor(time); } }
    else if (!still) x = Math.round(COLS - ((el * 28) % (COLS + n)));
    const [shuffle, repeat, sleep] = this.lamps, both = !!sleep && !!(shuffle || repeat), lit = !!(shuffle || repeat || sleep), bars = both ? 0 : lit ? FEWER : BARS;
    if (second >= 0) for (let b = 0; b < bars; b++) { const loud = lit ? Math.max(bands[2 * b], bands[2 * b + 1] ?? 0) : bands[b], h = Math.max(1, Math.round(loud * 9)); if (h !== this.heights[b]) { this.heights[b] = h; changed = true; } }
    if (x !== this.x) { this.x = x; changed = true; }
    if (second !== this.second) { this.second = second; this.clock = second < 0 ? [] : columns(`${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`); changed = true; }
    if (!changed) return false;
    this.stale = false;
    this.data.fill(0);
    if (second < 0) this.#text(this.cols, x);
    else {
      this.#text(this.clock, 1);
      this.heights.subarray(0, bars).forEach((h, b) => { for (let r = 0; r < h; r++) { const o = (1 + r) * COLS + (lit ? 49 : 27) + b * 3; this.data[o] = this.data[o + 1] = 255; } });
      [shuffle, repeat].forEach((word, i) => word && this.#small(word, 29, i ? 4 : ROWS - 1));
      if (sleep) { this.#small('SLEEP', both ? 51 : 29, ROWS - 1); this.#small(sleep, both ? 51 : 29, 4); }
    }
    return this.tex.needsUpdate = true;
  }
  #small(word, x, top) {
    for (const ch of word) {
      for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (((SMALL[ch]?.[r] ?? 0) >> (2 - b)) & 1) this.data[(top - r) * COLS + x + b] = 255;
      x += SMALL[ch] ? 4 : 2;
    }
  }
  #text(cols, x0) { for (let i = Math.max(0, -x0); i < cols.length && x0 + i < COLS; i++) for (let r = 0; r < 7; r++) if ((cols[i] >> r) & 1) this.data[(ROWS - 3 - r) * COLS + x0 + i] = 255; }
}
