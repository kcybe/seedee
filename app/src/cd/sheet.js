import * as THREE from 'three';
import { paintInto } from '../lounge/tiles.js';

// What the pictures are drawn on. A canvas that smooths its edges itself takes only whole ones, and forgets them. So the canvas is a plain one, and beside it there is what smooths: four samples for each
// pixel, which is laid on the canvas once a picture is done. That is what a browser does for a canvas too, at the same price. But where only something small goes on in a picture that stays, it lies on a sheet
// of its own, a part of it can be drawn anew by itself, and what smooths is made only as large as that part needs, which more than pays for the sheet.
// three.js takes all of them for the canvas (`isXRRenderTarget`), so the colours come out the same.
const SAMPLES = 4, LONG = 3000, kept = new WeakMap(), size = new THREE.Vector2(); // LONG: the milliseconds after which what isn't needed any more is let go
const like = { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

// Four samples for each pixel, for three.js something that is drawn on and no more: when they become one is up to the sheet. Otherwise it would do that after each thing that is drawn.
function fineOf(renderer, w, h) {
  const gl = renderer.getContext(), { state } = renderer, on = gl.createFramebuffer(), [ink, depth] = [gl.RGBA8, gl.DEPTH_COMPONENT24].map((kind) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, kind, w, h); return b; });
  gl.bindRenderbuffer(gl.RENDERBUFFER, null); state.bindFramebuffer(gl.FRAMEBUFFER, on); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ink); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  return Object.assign(plainOf(renderer, w, h, on), { on, dispose() { state.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(on); gl.deleteRenderbuffer(ink); gl.deleteRenderbuffer(depth); } });
}
// The canvas itself, or something made elsewhere.
function plainOf(renderer, w, h, on = null) { const to = new THREE.WebGLRenderTarget(w, h, like); to.isXRRenderTarget = true; renderer.setRenderTargetFramebuffer(to, on); return to; }

export class Sheet {
  /** There is one for each renderer, whoever draws with it. */
  static of(renderer) { return kept.get(renderer) ?? new Sheet(renderer); }
  constructor(renderer) {
    kept.set(renderer, this); this.renderer = renderer; this.width = this.height = this.last = this.since = 0; this.most = [0, 0];
    /** What is drawn plainly goes to `plain`: the canvas, or the sheet, whose last whole picture is that of `by`. */
    this.fine = this.flat = this.canvas = this.plain = this.by = this.owed = this.wants = null;
    /** All that is there, as a material for something that fills the picture. */
    this.all = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }' });
    this.direct = this.#tried(); renderer.domElement.addEventListener('webglcontextrestored', () => this.drop());
  }
  // Whether the canvas takes what was smoothed, and only where it is told to. Any browser should do that. If one doesn't, each picture goes by way of the sheet.
  #tried() {
    const { renderer: r } = this, gl = r.getContext(), px = new Uint8Array(4), at = (x) => { gl.readPixels(x, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px[2]; };
    r.setRenderTarget(null); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); at(0);
    this.fine = fineOf(r, 2, 2); this.plain = this.canvas = plainOf(r, 2, 2); r.setRenderTarget(this.fine); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 1, 1]); this.owed = [0, 0, 1, 1]; this.#settle(); r.setRenderTarget(null);
    const takes = at(0) === 255 && at(1) === 0; gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); this.drop(); return takes;
  }
  /** Nobody draws on it for now, so the graphics card has its memory back. */
  drop() { this.fine?.dispose(); this.flat?.dispose(); this.fine = this.flat = this.canvas = this.plain = this.by = this.owed = null; this.width = this.height = 0; }

  /** Whether the last picture is still there, and was theirs, so that they can draw into it. If not, the next one stays. */
  holds(by) { this.wants = by; const { x, y } = this.renderer.getDrawingBufferSize(size); return this.by === by && this.width === x && this.height === y; }
  /** Here begins a whole picture, or with `part` one of which only a part counts. It stays if somebody has asked for that since the last one, or `stays`. */
  open(by, { stays = false, part = false } = {}) {
    const { renderer: r } = this, { x, y } = r.getDrawingBufferSize(size), now = performance.now(); if (this.width !== x || this.height !== y) { this.drop(); this.width = x; this.height = y; }
    stays = !part && (stays || this.wants === by); this.wants = null; this.by = stays ? by : null; if (stays) this.last = now;
    if (stays || !this.direct) { if (!this.flat) { this.flat = new THREE.WebGLRenderTarget(x, y, like); this.flat.isXRRenderTarget = true; r.initRenderTarget(this.flat); this.all.uniforms.t.value = this.flat.texture; } this.plain = this.flat; return; }
    if (this.flat && now - this.last > LONG) { this.flat.dispose(); this.flat = null; } this.plain = this.canvas ??= plainOf(r, x, y);
  }
  /** From here on it is drawn on. `fine`: with smooth edges, for what has any; else plainly, on what is there. `part`: only here, [x, y, w, h] in pixels from the lower left. `view`: what the camera sees fills this, or else all of it. */
  draw(fine, part = null, view = null) {
    if (!this.plain) this.open(null);
    const whole = [0, 0, this.width, this.height], [x, y, w, h] = part ?? whole; if (fine) { this.#enough(x + w, y + h, !!part); const o = this.owed ?? [x, y, w, h], l = Math.min(o[0], x), b = Math.min(o[1], y); this.owed = [l, b, Math.max(o[0] + o[2], x + w) - l, Math.max(o[1] + o[3], y + h) - b]; } else this.#settle();
    const to = fine ? this.fine : this.plain; to.scissorTest = !!part; to.scissor.set(x, y, w, h); to.viewport.set(...(view ?? whole)); this.renderer.setRenderTarget(to);
  }
  // What smooths has to begin at the lower left, as each pixel of it can only go to its own place. It grows at once, and shrinks when for a while less of it would have done.
  #enough(w, h, more) {
    const { fine, most } = this, now = performance.now(); if (fine && fine.width >= w && fine.height >= h) {
      most[0] = Math.max(most[0], w); most[1] = Math.max(most[1], h); if (this.owed || now - this.since < LONG) return;
      this.since = now; [w, h] = most.splice(0, 2, 0, 0); more = true;
    }
    const by = more ? 1 / 32 : 0, W = Math.min(this.width, Math.ceil(w + this.width * by)), H = Math.min(this.height, Math.ceil(h + this.height * by)); // the camera sways, and what is drawn with it
    if (fine && fine.width >= w && fine.height >= h && W * H > 0.9 * fine.width * fine.height) return; // it isn't worth it
    this.#settle(); this.since = now; most.fill(0); fine?.dispose(); this.fine = fineOf(this.renderer, W, H);
  }
  // What was smoothed is put where it belongs.
  #settle() {
    const part = this.owed; if (!part) return; this.owed = null; const { renderer: r, fine, plain } = this, { state } = r, gl = r.getContext(), [x, y, w, h] = part, puts = (from, to) => to > from && gl.blitFramebuffer(from, y, to, y + h, from, y, to, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (!(w > 0 && h > 0)) return;
    state.setScissorTest(false); state.bindFramebuffer(gl.READ_FRAMEBUFFER, fine.on); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, plain === this.canvas ? null : r.properties.get(plain).__webglFramebuffer);
    // Of a part that is just what was drawn, the driver that does without a graphics card (SwiftShader) puts down all of `fine`, with whatever is around it. Not of half a part.
    const half = w * h < fine.width * fine.height ? x + (w >> 1) : x; puts(x, half); puts(half, x + w);
  }
  /** Puts something over all that is there. */
  over(material, blends = false) { this.draw(false); paintInto(this.renderer, this.plain, material, blends); }
  /** What is there now, by itself. */
  copy(to = new THREE.FramebufferTexture(this.width, this.height)) { this.draw(false); this.renderer.copyFramebufferToTexture(to); this.renderer.setRenderTarget(null); return to; }
  /** Shows it. */
  show() { this.#settle(); this.renderer.setRenderTarget(null); if (this.plain !== this.canvas) paintInto(this.renderer, null, this.all); }
}
