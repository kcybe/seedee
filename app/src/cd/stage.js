import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { air, lamp, roomTint } from './materials.js';
import { buildRoom } from './rooms.js';
import { softSquare } from './geo.js';
import { Pixels, block } from './pixels.js';
import { STEPS } from '../lib/pixels.ts';
import { Sheet } from './sheet.js';
import { watch } from './watch.js';

const DEG = Math.PI / 180, SOON = 48; // milliseconds: 50, but a clock that runs a hair fast mustn't cost another picture of the screen
const FAR = 0.6, LOUDER = 0.25; // pixels, and how much of the loudest
const blind = () => import.meta.env.DEV && window.__noDraw; // lets tests run the clock without a GPU
const WHITE = new THREE.Color(1, 1, 1);

// How wide the picture in the floor is. It is only ever seen blurred.
const MIRROR = 512;
// What the floor can't show: things that lie on it, that are inside something, or too high up.
const UNMIRRORED = 1;
export const unmirrored = (...objects) => { for (const o of objects) o.layers.set(UNMIRRORED); };
// What only the floor looks at.
export const MIRRORED = 2;
// The floor itself, and the wall, or whatever is behind everything: no more than this is to be seen where nothing stands.
export const FLOOR = 3;
const WALL = 4;

// Softboxes, black flags and a wall around them: what the metal and plastic reflect.
const tone = (v) => (typeof v === 'number' ? new THREE.Color(v, v, v) : new THREE.Color(v));
// Who makes several gives what makes them, since getting that ready is most of the work.
export function surroundings(renderer, { walls: [low, high], boxes }, by) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { low: { value: tone(low) }, high: { value: tone(high) } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 p; uniform vec3 low, high; void main(){ float h = p.y * 0.5 + 0.5; gl_FragColor = vec4(mix(low, high, smoothstep(0.12, 0.8, h)), 1.0); }',
  })));
  for (const [w, h, pos, k, colour = '#ffffff'] of boxes) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: tone(colour).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  }
  const g = by ?? new THREE.PMREMGenerator(renderer), around = g.fromScene(s, 0.02);
  if (!by) g.dispose(); for (const m of s.children) { m.geometry.dispose(); m.material.dispose(); }
  return around;
}
const SHADOWS = 1024;
const LIT = { x: 3.4, top: 3.2, bottom: 2.4 }; // how far around the player there are shadows
const box = new THREE.Box3(), there = new THREE.Matrix4(), spot = new THREE.Vector4();
const meets = (a, b) => !a || !b || (a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]);

export class Stage {
  constructor(canvas, look) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: import.meta.env.DEV });
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.VSMShadowMap;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    // from front to back, so that what is hidden is never painted; three.js goes by material first
    r.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.maxDpr;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    this.camera.layers.enable(UNMIRRORED);

    const key = this.key = new THREE.DirectionalLight();
    key.castShadow = true;
    // blurred this much, a finer map would look the same and take four times the work with every move
    key.shadow.mapSize.set(SHADOWS, SHADOWS);
    key.shadow.blurSamples = 8;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
    for (const layer of [UNMIRRORED, FLOOR]) key.shadow.camera.layers.enable(layer); key.layers.enable(FLOOR);
    this.scene.add(key, key.target);

    this.sheet = Sheet.of(r);
    this.#backdrop();
    this.#floor();
    this.view = { x: 0, y: 0, z: 0, az: 0, el: 0, h: 3, w: 3, sx: 0, sy: 0 };
    this.sway = { x: 0, y: 0 };
    this.moved = watch(); this.swayed = watch(); this.due = true; this.block = 1; this.pulse = 0;
    this.turned = new Set(); this.behind = false; // what has moved in its place since the last picture, and whether there was one of that alone
    this.late = false; this.drawn = { x: 0, y: 0 }; // the camera swayed since the last picture, too little to see, and how it stood in that one
    this.now = this.at = 0; // the time, by the clock the frames come with, and when that picture was drawn
    this.wear(look);
  }
  // Something changed that isn't a number frame() looks at: a print, the size, a glyph.
  stir() { this.due = true; this.wake?.(); }
  // Nothing changed but this, and that where it stands.
  turn(object) { this.turned.add(object); }

  // Become another room. What the last one had on the graphics card is let go.
  wear(look) {
    const { sun, floor } = look, { key } = this, { shadow } = key, known = this.look?.theme === look.theme;
    this.look = look; this.stir();
    if (known) return; // somebody's own version of a theme has other colours, but the same light
    this.renderer.setClearColor(0x000000, 0); // where nothing stands the floor has nothing to show
    key.position.set(...sun.from); key.intensity = sun.power; key.color.set(sun.colour ?? '#ffffff');
    shadow.radius = sun.blur; this.shaded = null;
    const reach = sun.reach ?? 1;
    Object.assign(shadow.camera, { left: -LIT.x * reach, right: LIT.x * reach, top: LIT.top * reach, bottom: -LIT.bottom * reach, near: 1, far: 14 }); shadow.camera.updateProjectionMatrix();
    this.shade.opacity = sun.shade; this.shade.color.set(sun.shadow && sun.shadow !== 'lamp' ? sun.shadow : '#000000');
    this.reflector.material.uniforms.uK.value = floor.shine; this.reflector.material.uniforms.uBlur.value = floor.blur;
    this.around?.dispose(); this.around = this.scene.environment = null;
    this.room?.dispose(); this.room = buildRoom(this.renderer, look.scene, this.bg, () => this.stir()); this.wall.material = this.back.material = this.room.material;
    this.bg.uSun.value.set(...sun.from);
  }
  // What metal and plastic reflect. In pixels nothing does, so it is only made for the first picture that needs it.
  #reflect() { this.around ??= surroundings(this.renderer, this.look); this.scene.environment = this.around.texture; }
  // Keep a picture of the room as it is now. The next one comes out from the player over it, while the caller moves `gone` from 0 to 2.1.
  keep() {
    if (this.was || blind()) return;
    this.stir(); this.render();
    let t; if (this.art) { const { x, y } = this.art.size; this.renderer.copyFramebufferToTexture(t = new THREE.FramebufferTexture(x, y)); } else t = this.sheet.copy();
    this.was = this.look; this.old.material.uniforms.uWas.value = t; this.gone.value = 0;
  }
  forget() { const { uWas } = this.old.material.uniforms; uWas.value?.dispose(); uWas.value = this.was = null; this.gone.value = 2.1; this.stir(); }
  // Time goes by in the room and nothing else moves. What the floor shows can stay as it is.
  breathe(dt) { this.bg.uTime.value += dt; this.airs = true; }

  #backdrop() {
    this.bg = {
      uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uR: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.4) }, uAspect: { value: 1 }, uPulse: { value: 0 },
      // for the rooms that have a floor and a wall: where the eye is, and what is behind each corner of the screen
      uEye: { value: new THREE.Vector3() }, uBack: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3() }, uLamp: lamp, uTime: { value: 0 },
    };
    this.lampA = new THREE.Color(); this.lampB = new THREE.Color();
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.wall.frustumCulled = false;
    this.bgScene = new THREE.Scene(); this.bgScene.add(this.wall);
    // the same once more among the things, after all that is before it, so that what is hidden isn't painted
    this.back = new THREE.Mesh(this.wall.geometry); Object.assign(this.back, { frustumCulled: false, renderOrder: 1000 }); this.back.layers.set(WALL); this.scene.add(this.back);
    this.bgCam = new THREE.Camera();
    this.gone = { value: 2.1 };
    this.old = new THREE.Mesh(this.wall.geometry, new THREE.ShaderMaterial({
      uniforms: { uWas: { value: null }, uGone: this.gone, uC: this.bg.uC, uAspect: this.bg.uAspect }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 u; uniform sampler2D uWas; uniform float uGone, uAspect; uniform vec2 uC; void main() { gl_FragColor = vec4(texture2D(uWas, u).rgb, smoothstep(uGone - 0.45 * min(uGone, 1.0), uGone + 0.0001, length((u - uC) * vec2(uAspect, 1.0)))); }',
    }));
    this.old.frustumCulled = false; this.oldScene = new THREE.Scene(); this.oldScene.add(this.old);
  }
  static srgb(hex, out) { const n = parseInt(hex.slice(1), 16); return out.setRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, THREE.LinearSRGBColorSpace); }
  setRoom(tones) { this.nextRoom(tones); this.nextRoom(tones); this.bg.uR.value = 2.1; this.stir(); }
  // Prepare a flood from the current colour to another; the caller animates bg.uR from 0 to 2.1.
  nextRoom({ room, lamp }) { this.bg.uA.value.copy(this.bg.uB.value); Stage.srgb(room, this.bg.uB.value); this.lampA.copy(this.lampB); Stage.srgb(lamp, this.lampB); this.bg.uR.value = 0; }

  #floor() {
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), this.shade = new THREE.ShadowMaterial());
    shadow.rotation.x = -Math.PI / 2; shadow.receiveShadow = true; shadow.renderOrder = -2; shadow.userData.smooth = true;
    this.scene.add(shadow); shadow.layers.set(FLOOR);

    const refl = this.reflector = new Reflector(new THREE.PlaneGeometry(14, 9), {
      textureWidth: MIRROR, textureHeight: MIRROR * 9 / 16, multisample: 4, clipBias: 0.001,
      shader: {
        name: 'SoftFloor',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uK: { value: 0 }, uBlur: { value: 0 }, uFoot: { value: new THREE.Vector3(0.53, 0.53, 0.25) } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 p; varying vec3 w; void main(){ p = textureMatrix * vec4(position,1.0); w = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */`
          uniform sampler2D tDiffuse; uniform float uK, uBlur; uniform vec3 uFoot; varying vec4 p; varying vec3 w;
          void main() {
            vec2 uv = p.xy / p.w;
            // What stands on the floor behind this point: the player, which has round corners, or else the shelf. Where a corner makes way, and below
            // the player, it is the shelf: whatever goes by there would otherwise be as sharp as what stands right here, and cut off at the player.
            vec2 dir = normalize(w.xz - cameraPosition.xz), q = max(abs(w.xz) - uFoot.xy, 0.0);
            float gap = length(q) - uFoot.z, ahead = -dot(sign(w.xz) * q, dir) / (gap + uFoot.z + 0.001), near = max(gap, 0.0) / max(ahead, 0.01), far = max(0.0, w.z + 2.15) * 0.8;
            float inside = uFoot.x * abs(dir.y) + uFoot.y * abs(dir.x) + uFoot.z - abs(dir.x * w.z - dir.y * w.x); // how far from the edge of the player it is that this looks at
            float hit = step(0.0, ahead) * smoothstep(0.02, 0.07 + 0.1 * near, inside);
            float lod = uBlur + clamp(mix(far, near, hit) * 5.0, 0.0, 3.0);
            float k = uK * mix(exp(-far * 2.6), exp(-near * 2.6), hit) * (1.0 - smoothstep(3.5, 6.0, abs(w.x)));
            if (k < 0.001) discard; // most of the floor is too far from anything to show it
            float s = exp2(lod) / 1024.0;
            lod -= ${Math.log2(1024 / MIRROR).toFixed(1)};
            vec4 c = vec4(0.0);
            for (int i = 0; i < 12; i++) {
              float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0);
              c += textureLod(tDiffuse, uv + vec2(cos(a), sin(a) * 1.78) * r * s, lod);
            }
            c /= 12.0;
            gl_FragColor = vec4(c.rgb / max(c.a, 0.001), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor = vec4(gl_FragColor.rgb, 1.0) * c.a * k;
          }`,
      },
    });
    const rt = refl.getRenderTarget();
    rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    refl.material.transparent = true; refl.material.depthWrite = false;
    refl.material.blending = THREE.CustomBlending;
    refl.material.blendSrc = THREE.OneFactor; refl.material.blendDst = THREE.OneMinusSrcAlphaFactor;
    refl.rotation.x = -Math.PI / 2; refl.position.y = 0.0005; refl.renderOrder = -3; refl.userData.smooth = true; // in pixels there is no floor to shine or to take a soft shadow (pixels.js)
    this.scene.add(refl); refl.layers.set(FLOOR); refl.updateMatrixWorld();
    const { layers } = refl.getReflectionCamera(this.camera); layers.set(0); layers.enable(MIRRORED);
    // Reflector draws its picture in the middle of drawing the main one. three.js then takes all materials for
    // changed, twice in every frame, and works out their programs again. So it is drawn first, by render().
    const mirror = refl.onBeforeRender.bind(refl);
    this.mirror = () => mirror(this.renderer, this.scene, this.camera);
    refl.onBeforeRender = () => {};
    this.scene.matrixWorldAutoUpdate = false; // once is enough for both
  }

  // Shadows are drawn and blurred only where something stands, or stood when they were last: all around that the floor is as light as it was. Each thing says how big it is.
  #cast() {
    const { shadow } = this.key, was = this.shaded, now = this.shaded = new THREE.Box3(), wide = Math.ceil(shadow.radius) + 1;
    shadow.updateMatrices(this.key);
    for (const { visible, matrixWorld, userData: { size } } of this.scene.children) if (visible && size) now.union(box.copy(size).applyMatrix4(there.multiplyMatrices(shadow.matrix, matrixWorld)));
    if (was) box.copy(now).union(was); else { box.min.setScalar(0); box.max.setScalar(1); } // all of it in another light, and the first time, when there are no maps yet
    // The floor is in the map too, and the blur looks a little further than it is drawn. So what it is made from is drawn a little further out.
    [shadow.mapPass, shadow.map].forEach((map, n) => {
      if (!map) return;
      const on = (v, by) => Math.min(SHADOWS, Math.max(0, Math.round(v * SHADOWS) + by * (2 + n) * wide)), l = on(box.min.x, -1), b = on(box.min.y, -1);
      map.scissorTest = true; map.scissor.set(l, b, on(box.max.x, 1) - l, on(box.max.y, 1) - b);
    });
  }

  // What stands in the middle: how far it goes to its sides, and how round its corners are. The floor shows it, and there is a soft dark patch where it nearly touches.
  stand({ x, z, round }) {
    this.reflector.material.uniforms.uFoot.value.set(x - round, z - round, round);
    const wide = 2 * x + 0.32, deep = 2 * z + 0.32, dots = 256 / 1.88, was = this.patch;
    const mesh = this.patch = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep), new THREE.MeshBasicMaterial({ map: softSquare(0.16 * dots + 6, (round / 0.25) * 46, 16, '#000', Math.round(wide * dots), Math.round(deep * dots)), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.001; mesh.renderOrder = -1; mesh.layers.set(FLOOR); mesh.userData.smooth = true;
    mesh.geometry.computeBoundingBox(); mesh.userData.span = mesh.geometry.boundingBox; // it isn't quite nothing at its rim, which is an edge as well
    if (was) { was.removeFromParent(); was.geometry.dispose(); was.material.map.dispose(); was.material.dispose(); }
    this.scene.add(mesh); this.stir();
  }

  resize(w, h) {
    this.w = w; this.h = h;
    const { style } = this.renderer.domElement;
    if (this.art && !this.lent) {
      const { x, y, w, h } = this.#grid();
      this.renderer.setPixelRatio(1); this.renderer.setSize(x, y, false); this.art.resize(x, y); this.sheet.drop(); // pixels are drawn on the canvas alone
      Object.assign(style, { width: `${w}px`, height: `${h}px`, imageRendering: 'pixelated' });
    } else { this.#fit(this.lent || this.dpr); Object.assign(style, { width: '', height: '', imageRendering: '' }); }
    this.camera.aspect = w / h;
    this.bg.uAspect.value = w / h;
    this.blank = true; this.stir(); // that empties the canvas
  }

  // A card takes only so many dots across, and then a browser makes the canvas smaller by itself without a word. So it gets as many as there is room for. (None at all: the card has lost everything, and will say when it is back.)
  #fit(ratio) {
    const { renderer: r, w, h } = this, { canvas: c, drawingBufferWidth: x, drawingBufferHeight: y } = (r.setPixelRatio(ratio), r.setSize(w, h, false), r.getContext()), k = Math.min(x / c.width, y / c.height);
    if (k > 0 && k < 1 && !blind()) { r.setPixelRatio(ratio * k); r.setSize(w, h, false); if (this.lent) this.lent = ratio * k; }
  }

  // Somebody else draws on the canvas for a while, with so many pixels for each of the page's, and never in large ones. With 0 it is the shelf's again.
  lend(dpr) { const size = () => (this.lent ? this.lent : this.art ? 0 : this.dpr), was = size(); this.lent = dpr; if (size() !== was && this.w) this.resize(this.w, this.h); this.stir(); }

  // Draw in pixels of this size, or as ever with 1. The canvas is then a small one, which the browser shows larger. Each of its pixels has to be a whole number of
  // the screen's own, so it may reach a little beyond the window at the right and below.
  pixelate(step, player) {
    this.step = step;
    if (step > 1) this.art ??= new Pixels(this, player); else { this.art?.dispose(); this.art = null; this.block = 1; }
    this.key.visible = !this.art; // no light, no shadows to draw
    if (this.w) this.resize(this.w, this.h);
  }
  // Does it as if there were no pixels.
  smoothly(job) {
    const { art } = this;
    this.art = null; this.key.visible = true;
    try { return job(); } finally { this.art = art; this.key.visible = !art; }
  }
  // The key on the player that is drawn where a pointer is.
  keyAt({ x, y }) { const { w, h, block } = this, k = (window.devicePixelRatio || 1) / block; return this.art.key((x + 1) / 2 * w * k, this.art.size.y - (1 - y) / 2 * h * k); }
  #grid() {
    const { w, h } = this, ratio = window.devicePixelRatio || 1, b = this.block = block(this.step, w, h, ratio, STEPS), x = Math.ceil((w * ratio) / b), y = Math.ceil((h * ratio) / b);
    return { x, y, w: (x * b) / ratio, h: (y * b) / ratio };
  }

  // The view is described by what must fit (h by w world units around a point),
  // so the same shot works in landscape and portrait. Nothing to do while it stays the same; says whether it did.
  frame(now = this.now) {
    const v = this.view, { uR } = this.bg, { sway } = this; this.now = now;
    const moved = this.moved(v.x, v.y, v.z, v.az, v.el, v.h, v.w, v.sx, v.sy, this.w, this.h, uR.value, this.gone.value, this.block), swayed = this.swayed(sway.x, sway.y, this.pulse);
    if (!moved && !swayed) { if (this.late && !this.due) { this.stir(); this.#place(); } return false; } // where it comes to rest it is always drawn
    this.late = true;
    if (moved || this.art || this.#strayed(this.#distance(v)) > FAR || Math.abs(this.pulse - this.bg.uPulse.value) > LOUDER || now - this.at >= SOON) { this.stir(); this.#place(); }
    return true;
  }
  // The camera goes where it is wanted, for the next picture of all there is. Until then it stays where it was for the last one, so that a part can be drawn into that.
  #place() {
    const c = this.camera; this.aim(c);
    this.bg.uEye.value.copy(c.position); this.bg.uBack.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.bg.uPulse.value = this.pulse;
  }
  aim(c) {
    const v = this.view, { sway } = this, dist = this.#distance(v), az = (v.az + sway.x) * DEG, el = (v.el + sway.y) * DEG, shown = this.art ? this.#grid() : this;
    c.position.set(v.x + dist * Math.sin(az) * Math.cos(el), v.y + dist * Math.sin(el), v.z + dist * Math.cos(az) * Math.cos(el));
    c.lookAt(v.x, v.y, v.z); c.setViewOffset(this.w, this.h, v.sx * this.w, v.sy * this.h, shown.w, shown.h); c.updateMatrixWorld();
  }
  // While the camera only sways, slowly, and the light goes with the music, the next picture of the whole window can wait until something in it is more than half a pixel from where it was, but not for longer than SOON:
  // it goes so slowly that nobody sees it take these steps. What turns in the player is drawn all the while.
  // This is how far that is by now, at most, next to what is infinitely far away. Where there is a wall and a floor, the corners go furthest, and the further the wider the window is. Elsewhere nothing goes further than something about 1.8 units before the middle, for which 2.5 / dist is enough.
  #strayed(dist) { const { sway, drawn, w, h } = this; return Math.hypot(sway.x - drawn.x, sway.y - drawn.y) * DEG * (h * this.dpr) / (2 * Math.tan((this.camera.fov / 2) * DEG)) * (this.room.wall ? Math.max(0.65, 0.47 * w / h) : 2.5 / dist); }
  #distance({ h, w }) { const t = 2 * Math.tan((this.camera.fov / 2) * DEG); return Math.max(h / t, w / (t * this.w / this.h)); }
  // How many pixels something is tall in a view, if it stands `behind` what the view looks at.
  pixels(view, tall, behind) { return (tall * this.h * this.maxDpr) / (2 * Math.tan((this.camera.fov / 2) * DEG) * (this.#distance(view) + behind)); }
  // Give the graphics card what it needs to draw an object, which takes a while the first time: for the
  // picture itself, and for the one in the floor.
  async ready(object) {
    if (blind()) return;
    const r = this.renderer;
    object.traverse((o) => { if (o.material?.map) r.initTexture(o.material.map); });
    if (this.art) return this.art.ready(object);
    this.#reflect();
    r.setRenderTarget(this.reflector.getRenderTarget()); r.compile(object, this.camera, this.scene);
    r.setRenderTarget(null); await Promise.all([r.compileAsync(object, this.camera, this.scene), r.compileAsync(this.bgScene, this.bgCam)]);
  }
  toScreen(vec) { const p = vec.clone().project(this.camera); return [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5]; }

  // Where in the picture these are, in pixels from the lower left, as [x, y, w, h]. Null: anywhere. Each thing says how much room it takes, whatever it does there; and `lit`, together with the light it throws on the floor.
  #where(things, light = false) {
    const { width: W, height: H } = this.sheet, all = [W, H, 0, 0];
    for (const { matrixWorld, userData: { lit, span, size } } of things) {
      const { min, max } = (light && lit) || (span ?? size ?? {}), on = [Infinity, Infinity, -Infinity, -Infinity]; if (!min) return null;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        spot.set(x, y, z, 1).applyMatrix4(matrixWorld).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix); if (spot.w < 0.1) return null; // beside the camera, or behind it
        const u = (spot.x / spot.w * 0.5 + 0.5) * W, v = (spot.y / spot.w * 0.5 + 0.5) * H; on[0] = Math.min(on[0], u); on[1] = Math.min(on[1], v); on[2] = Math.max(on[2], u); on[3] = Math.max(on[3], v);
      }
      const [l, b, r, t] = [Math.max(0, Math.floor(on[0]) - 2), Math.max(0, Math.floor(on[1]) - 2), Math.min(W, Math.ceil(on[2]) + 2), Math.min(H, Math.ceil(on[3]) + 2)];
      if (l < r && b < t) all.splice(0, 4, Math.min(all[0], l), Math.min(all[1], b), Math.max(all[2], r), Math.max(all[3], t)); // or else it is beyond the edge
    }
    return all[2] ? [all[0], all[1], all[2] - all[0], all[3] - all[1]] : [0, 0, 0, 0];
  }
  // A picture that isn't to stay is drawn all in one go. In one that is, only where something stands each edge is smoothed: wall and floor are as smooth as they get, so all around they are put down plainly. A part is only that much of what stands there.
  #paint(part) {
    const { renderer: r, scene, camera: { layers }, sheet, sheet: { width: W, height: H } } = this, { mask } = layers, bare = (1 << FLOOR) | (1 << WALL), on = part ?? (sheet.by && this.#where(scene.children.filter((o) => o.visible && (o.isGroup || o === this.patch || (o.isMesh && o.layers.test(layers))))));
    const draw = (fine, at) => { if (at && !(at[2] > 0 && at[3] > 0)) return; sheet.draw(fine, at); r.clear(); r.render(scene, this.camera); };
    const beside = part ? scene.children.filter((o) => o.isGroup && o.visible && !meets(this.#where([o]), part)) : []; for (const o of beside) o.visible = false;
    try {
      if (!part && on) { const [x, y, w, h] = on; layers.mask = bare; for (const at of [[0, 0, W, y], [0, y + h, W, H - y - h], [0, y, x, h], [x + w, y, W - x - w, h]]) draw(false, at); }
      layers.mask = mask | bare; draw(true, on);
    } finally { layers.mask = mask; for (const o of beside) o.visible = true; }
  }

  // Draw the picture, if it isn't the one that is there already. Says whether it did.
  render() {
    const turned = [...this.turned]; this.turned.clear();
    if (!this.due && !this.airs && !turned.length && !this.behind) return false;
    const all = this.due || this.airs || !turned.length || !!this.art || !!this.was || this.now - this.at >= SOON || !(blind() || this.sheet.holds(this));
    if (!all) { this.behind = true; for (const o of turned) o.updateMatrixWorld(); if (!blind()) { this.#paint(this.#where(turned, true)); this.sheet.show(); } return true; }
    const due = this.due || this.late || this.behind || !!turned.length; // what the floor shows sways too
    if (this.late) this.#place();
    this.due = this.airs = this.late = this.behind = false; this.at = this.now; Object.assign(this.drawn, this.sway);
    this.scene.updateMatrixWorld();
    if (blind()) return true;
    const r = this.renderer, b = this.bg;
    // the metal turns with the paper, slightly after the flood passes under it
    const over = Math.min(1, b.uR.value * 1.6);
    air.value.copy(b.uA.value).lerp(b.uB.value, over).convertSRGBToLinear();
    lamp.value.copy(this.lampA).lerp(this.lampB, over);
    if (this.look.sun.shadow === 'lamp') this.shade.color.copy(lamp.value).convertSRGBToLinear();
    const peak = Math.max(air.value.r, air.value.g, air.value.b);
    roomTint.value.copy(air.value).multiplyScalar(0.92 / Math.max(peak, 0.35)).lerp(WHITE, 0.12);
    this.room.refresh?.(!!this.art);
    if (this.art) { this.art.render(); if (this.was) r.render(this.oldScene, this.bgCam); return true; }
    this.#reflect(); this.sheet.open(this);
    if (r.shadowMap.needsUpdate) this.#cast();
    if (due) this.mirror();
    this.#paint(null);
    if (this.was) { this.sheet.draw(false); r.render(this.oldScene, this.bgCam); }
    this.sheet.show();
    return true;
  }
}
