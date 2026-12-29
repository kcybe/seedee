import * as THREE from 'three';
import { paintInto } from '../lounge/tiles.js';

// What the pictures are drawn on. The canvas itself would only take whole ones, and smooth every edge in the whole of it, over and over, which on a large screen is more work than
// all there is to see. So the canvas is a plain one, and what it shows lies here: it stays from one picture to the next, a part of it can be drawn anew by itself, and only where
// there are edges four samples are taken for each pixel, as the canvas would. three.js takes both targets for the canvas (`isXRRenderTarget`), so all colours come out the same.
const SAMPLES = 4, kept = new WeakMap(), size = new THREE.Vector2();
const like = { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

// Whether a part can be smoothed into a picture that stays as it is all around. Any browser should, but the one that draws by the processor (SwiftShader) wipes the rest of it, and there may be others.
// So it is tried once, on eight pixels by eight, before anything else is drawn.
function partly(gl) {
  const N = 8, box = gl.getParameter(gl.SCISSOR_BOX), t = gl.createTexture(), b = gl.createRenderbuffer(), [flat, fine] = [0, 0].map(() => gl.createFramebuffer()), px = new Uint8Array(4), on = (f) => gl.bindFramebuffer(gl.FRAMEBUFFER, f), red = () => { on(flat); gl.readPixels(N - 1, N - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px[0] === 255; };
  on(flat); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearBufferfv(gl.COLOR, 0, [1, 0, 0, 1]); red(); // it only goes wrong with what is there for good
  on(fine); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, gl.RGBA8, N, N); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, N / 2, N / 2); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 1, 1]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat); gl.blitFramebuffer(0, 0, N, N, 0, 0, N, N, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.SCISSOR_TEST);
  const stays = red(); on(null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); if (box) gl.scissor(...box); gl.deleteFramebuffer(flat); gl.deleteFramebuffer(fine); gl.deleteRenderbuffer(b); gl.deleteTexture(t); return stays;
}

export class Sheet {
  /** There is one for each renderer, whoever draws with it. */
  static of(renderer) { return kept.get(renderer) ?? new Sheet(renderer); }
  constructor(renderer) {
    kept.set(renderer, this); this.renderer = renderer; this.by = this.owed = null; this.apart = !partly(renderer.getContext());
    const see = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }' });
    /** All that is there, as a material for something that fills the picture. */
    this.all = see(); this.smoothed = see();
    renderer.domElement.addEventListener('webglcontextrestored', () => this.#drop());
  }
  #drop() { this.fine?.dispose(); this.flat?.dispose(); this.fine = this.flat = this.by = this.owed = null; }

  /** As large as the canvas, for whoever draws now. Says whether what they drew last is still there. */
  ready(by) {
    const { renderer: r } = this, { x, y } = r.getDrawingBufferSize(size), same = this.by === by && this.fine.width === x && this.fine.height === y; if (same) return true;
    if (this.fine?.width !== x || this.fine.height !== y) {
      this.#drop(); this.fine = new THREE.WebGLRenderTarget(x, y, { ...like, samples: SAMPLES, resolveDepthBuffer: false }); this.flat = new THREE.WebGLRenderTarget(x, y, { ...like, depthBuffer: false });
      if (!this.apart) { this.flat.texture.dispose(); this.flat.texture = this.fine.texture; } // what is drawn on the one is on the other once it is smoothed
      this.all.uniforms.t.value = this.flat.texture; this.smoothed.uniforms.t.value = this.fine.texture;
      for (const one of [this.fine, this.flat]) { one.isXRRenderTarget = true; r.initRenderTarget(one); }
    }
    this.by = by; return false;
  }
  /** From here on it is drawn on. `fine`: with smooth edges, for what has any; else plainly, on what is there. `part`: only here, [x, y, w, h] in pixels from the lower left. `view`: what the camera sees fills this, or else all of it. */
  draw(fine, part, view) {
    this.#settle(); const to = fine ? this.fine : this.flat; if (fine && this.apart) this.owed = part ?? [0, 0, to.width, to.height]; to.scissorTest = !!part; if (part) to.scissor.set(...part);
    to.viewport.set(...(view ?? [0, 0, to.width, to.height])); this.renderer.setRenderTarget(to);
  }
  // Where the two are apart, what was smoothed is put where it belongs, before anything else happens.
  #settle() { const part = this.owed; if (!part) return; this.owed = null; this.draw(false, part); paintInto(this.renderer, this.flat, this.smoothed); }
  /** Puts something over all that is there. */
  over(material, blends = false) { this.draw(false); paintInto(this.renderer, this.flat, material, blends); }
  /** What is there now, by itself. */
  copy(to = new THREE.FramebufferTexture(this.flat.width, this.flat.height)) { this.draw(false); this.renderer.copyFramebufferToTexture(to); this.renderer.setRenderTarget(null); return to; }
  /** Shows it. */
  show() { this.#settle(); this.renderer.setRenderTarget(null); paintInto(this.renderer, null, this.all); }
}
