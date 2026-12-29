// The scene and everything that draws it: the room as whoever stands in it sees it, the shelf from close by, the room as a small box on a page, and every way between them.
// In the app it is drawn by the renderer of the shelf (stage.js), which is there already with all it has on the graphics card. So whatever a room needs otherwise is
// put back after each of its pictures (borrow).
import * as THREE from 'three';
import { lamplit } from './lamps.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { surroundings } from '../cd/stage.js';
import { Player } from '../cd/player.js';
import { Sheet } from '../cd/sheet.js';
import { air, lamp as lampTint, roomTint } from '../cd/materials.js';
import { readLook } from '../lib/looks.ts';
import { FLAT, letTilesGo, paintInto, paintTiles, target } from './tiles.js';
import { ROOM, clock, flicker, under, whenScanned } from './stuff.js';
import { PIECES, build, letShapesGo } from './pieces.js';
import { BOARD } from './pieces/things.js';
import { L, R, BACK, SHELLS, buildShell, sideShade, sided, wallShade } from './shells.js';
import { WINDOWS, windowsOf } from './windows.js';
import { inRoom, wallFrom, within } from './openings.js';
import { SIZES, SPOT, beneath, boardAt, onWall, riders, shelfBox, shelfOf, sizeOf, standing } from './places.js';
import { PLACES, STEP } from './grid.js';
import { AWAY, Cube, END } from './cube.js';
import { HOLDS, LEDGE, Row, buildLedge, buildRack, clearMaterials, letKitGo } from './discs.js';
import { byId, coverCanvas, drawCover } from './records.js';
import { MOVE, fit } from './rest.js';
import { Twin } from './twin.js';

export const blind = () => import.meta.env.DEV && window.__noDraw; // as in cd/stage.js: tests run the clock without drawing
const DOWN = 5, ASIDE = 7; // while one decorates: how far one can look down, and in a tall picture farther to the sides than otherwise
const DEG = Math.PI / 180, { w: W, d: D, h: H } = ROOM, TAN = 2 * Math.tan(12 * DEG), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHUT = 4; // the layer of what keeps light from floor and walls
const BOX = { az: 35, el: 24, wide: 53, x: 0.4, y: 10.6, z: 0 }; // how the room is looked at as a box, and how much there is to be seen of the page around it
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, local = new THREE.Box3();
// Where a piece is, all of it.
function boxOf(o) { o.updateMatrix(); const all = o.userData.size ??= o.children.reduce((b, m) => { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); return b.union(m.geometry.boundingBox); }, new THREE.Box3()); return o.userData.box = local.copy(all).applyMatrix4(o.matrix).clone(); }
// Draw into this part of it and leave the rest as it is, or, without one, into all of it. `by` pixels more to each side.
function only(rt, at, by) { rt.scissorTest = !!at; if (!at) return; const { width: w, height: h } = rt, on = (v, n, more) => Math.min(n, Math.max(0, Math.round(v * n) + more)), l = on(at[0], w, -by), b = on(at[1], h, -by); rt.scissor.set(l, b, on(at[2], w, by) - l, on(at[3], h, by) - b); }
// The blur of a shadow map reads how deep it was. three.js clears that right after, so where only a part is drawn anew the edge of it would have nothing to blur with: here it stays.
function deep(r, shadow, job) {
  const { clear, renderBufferDirect: direct } = r; let blurs = false;
  r.clear = (...a) => clear.apply(r, blurs && r.getRenderTarget() === shadow.map ? [true, false, false] : a);
  r.renderBufferDirect = (c, s, g, m, ...more) => { if (!m.uniforms?.shadow_pass) return direct.call(r, c, s, g, m, ...more); blurs = true; const was = m.depthTest; m.depthTest = false; direct.call(r, c, s, g, m, ...more); m.depthTest = was; };
  try { job(); } finally { r.clear = clear; r.renderBufferDirect = direct; }
}
const OUT = new THREE.Matrix4().makeTranslation(0, H / 2, 0).scale(new THREE.Vector3(1 + 0.6 / W, 1 + 0.6 / H, 1 + 0.6 / D)).multiply(new THREE.Matrix4().makeTranslation(0, -H / 2, 0)), IN = OUT.clone().invert();
const FADES = 260; // milliseconds in which the light of a window that was moved comes
const SLICE = 8; // milliseconds of getting ready between two pictures of the page
const LIVES = { pane: 45, sun: 90, thing: 80, song: 80, rest: 50 }, SLOW = 2000; // milliseconds between two pictures of rain, of leaves in the sun, of a fire, of a disc that turns on the other side of the room, and of one that is there for hours (rest); and between two of the player from close by where the processor draws

// The windows somebody has put in, as far as they are known, or null where a room has the one of its light.
const isWindow = (q) => Array.isArray(q?.size) && Object.hasOwn(WINDOWS, q.is), windowsIn = (doc) => (Array.isArray(doc.windows) && !doc.own ? doc.windows.filter(isWindow) : null); // `own`: whoever decorates has the window of the light at hand, but nobody has touched it
const glassOf = (windows) => JSON.stringify(windows, (k, v) => (k === 'tint' ? undefined : v)); // all but the paint

function rendererOf(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, failIfMajorPerformanceCaveat: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false;
  r.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id); return r;
}

// From one way of looking to another: `k` is how far, and all of it gets there as quickly as the distance changes, so it's a straight way. `turn` is the same for the angles.
const mixed = (p, q, s) => p + (q - p) * s;
function between(a, b, k, turn = k) { const h = a.h * (b.h / a.h) ** k, t = Math.abs(b.h - a.h) < a.h * 0.01 ? k : (h - a.h) / (b.h - a.h), m = mixed; return { x: m(a.x, b.x, t), y: m(a.y, b.y, t), z: m(a.z, b.z, t), az: m(a.az, b.az, turn), el: m(a.el, b.el, turn), h, tan: m(a.tan, b.tan, turn), sx: m(a.sx ?? 0, b.sx ?? 0, t), sy: m(a.sy ?? 0, b.sy ?? 0, t) }; }

export class World {
  // `on` is the renderer of the app, or a canvas to make one for.
  constructor(on, { calm = false } = {}) {
    const r = this.renderer = on.isWebGLRenderer ? on : rendererOf(on); this.own = r !== on; this.canvas = r.domElement; this.sheet = Sheet.of(r);
    this.calm = calm; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.open = 1; this.lean = { az: 0, el: 0, up: 0 }; this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.page = new THREE.Color(1, 1, 1); this.f = { x: 0, y: 0, w: 1, h: 1, round: 0 }; this.W = this.H = 1;
    paintTiles(r); whenScanned(() => this.stir(true));
    const s = this.scene = new THREE.Scene(); s.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(24, 1, 1, 160); this.camera.layers.enable(1);
    this.view = { x: 0, y: 7.2, z: -3, az: 0, el: 9, h: 20 }; this.look = { az: 0, el: 0, x: 0, near: 0, deco: 0, sway: 0, rise: 0, sx: 0, sy: 0, up: 0, along: 0, into: 0, zoom: 0 }; this.clear = { top: 0, bottom: 0 }; this.aim = { ...this.look }; this.close = 0; this.closer = 0; // how near the shelf the eye is, and the same by how large all of it is by now
    this.start = null; this.stand = { from: null, to: null, t: 1 }; this.fits = new Map(); // of the room somebody starts with: { by, apart, whole, cover }, and where the eye rests in it (rest.js)
    this.lights(); this.occlusion(); this.cube = new Cube(); s.add(this.cube.group);
    this.furniture = new Map(); this.stuffed = new THREE.Group(); s.add(this.stuffed);
    this.board = new THREE.Group(); s.add(this.board); this.top = new THREE.Group(); this.board.add(this.top);
    this.player = new Player(); this.player.group.position.set(SPOT.player[0], PIECES.sideboard.top, SPOT.player[1]); this.board.add(this.player.group); this.player.display.idle('INSERT DISC');
    this.row = new Row(() => this.stir()); this.row.group.position.set(SPOT.player[0], PIECES.sideboard.top, SPOT.player[1]); this.board.add(this.row.group); this.twin = new Twin(this.player, this.row);
    this.mark(); this.lit = { value: 1 }; this.last = 0; this.touched = new THREE.Box3(); this.owed = { key: new THREE.Box3(), main: new THREE.Box3() };
  }
  // Something looks different. With `shadows` all of them are drawn anew; `touch` says that only what stands in this box does.
  stir(shadows = false) { this.due = true; if (shadows) this.shade = true; this.wake?.(); }
  touch(box) { this.touched.union(box); this.stir(); }

  lights() {
    const s = this.scene, spot = (size) => { const l = new THREE.SpotLight(0xffffff, 0, 0, 0.5, 0.5, 2); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.blurSamples = 16; l.shadow.autoUpdate = false; l.shadow.camera.layers.enable(1); s.add(l, l.target); return l; };
    this.key = spot(2048); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.06;
    this.main = spot(1024); this.main.penumbra = 0.18; this.main.shadow.radius = 5; this.main.shadow.camera.near = 1.0; this.main.shadow.camera.far = 46; this.main.shadow.normalBias = 0.07; this.main.shadow.bias = -0.0006;
    this.lamps = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffb469, 0, 2, 2); s.add(l); return l; });
    this.fill = new THREE.PointLight(0xffffff, 0, -1, 2); s.add(this.fill);
    // the light of the look, over the sideboard, for when one is close by
    const n = this.near = new THREE.DirectionalLight(0xffffff, 0); n.castShadow = true; n.shadow.mapSize.set(1024, 1024); n.shadow.blurSamples = 8; n.shadow.bias = -0.0004; n.shadow.normalBias = 0.012; n.shadow.autoUpdate = false; n.shadow.camera.layers.enable(1);
    Object.assign(n.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -3.2, near: 1, far: 14 }); n.shadow.camera.updateProjectionMatrix(); s.add(n, n.target);
  }

  // How dark it is below and behind things: what is close to the floor and to the back wall, seen from there and blurred, a little and a lot.
  occlusion() {
    const cam = (l, r, t, b, far) => { const c = new THREE.OrthographicCamera(l, r, t, b, 0.02, far); c.layers.set(SHUT); return c; };
    const floor = cam(-W / 2, W / 2, D / 2, -D / 2, 7); floor.position.set(0, 0, 0); floor.up.set(0, 0, 1); floor.lookAt(0, 1, 0);
    const wall = cam(W / 2, -W / 2, H / 2, -H / 2, 5.5); wall.position.set(0, H / 2, BACK); wall.lookAt(0, H / 2, 0);
    this.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uFar: { value: 1 } }, vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}', fragmentShader: 'uniform float uFar; void main() { float h = gl_FragCoord.z * uFar; gl_FragColor = vec4(exp(-h * 1.5), exp(-h * 0.42), 0.0, 1.0); }' });
    const rt = (w, h, more) => target(w, h, { generateMipmaps: false, minFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, ...more }), B = 0.0;
    const blur = this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, by: { value: new THREE.Vector4() } }, vertexShader: FLAT, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec4 by; void main() { vec2 c = vec2(0.0); float n = 0.0; for (float i = -9.0; i < 9.5; i++) { float w = exp(-i * i / 32.0); c += w * vec2(texture2D(t, u + by.xy * i).r, texture2D(t, u + by.zw * i).g); n += w; } gl_FragColor = vec4(c / n, 0.0, 1.0); }' });
    const make = ([cam, w, h, far, uniform]) => { const px = 14, a = rt(Math.round(w * px), Math.round(h * px), { depthBuffer: true, samples: 0 }), b = rt(a.width, a.height), c = rt(a.width, a.height); uniform.value = c.texture; return { cam, w, h, far, a, b, c }; }; this.shades = [[floor, W, D, 7, under], [wall, W, H, 5.5, wallShade]].map(make);
    // The walls on the left and right are only looked at where a room has something on them that it could not have before, and then for good.
    this.aside = () => { if (this.shades.length > 2) return; for (const [i, x, l] of [[0, L, -D / 2], [1, R, D / 2]]) { const c = cam(l, -l, H / 2, -H / 2, 5.5); c.position.set(x, H / 2, 0); c.lookAt(0, H / 2, 0); this.shades.push(make([c, D, H, 5.5, sideShade[i]])); } };
  }
  // `box`: only what is there has changed.
  drawShades(box) {
    const r = this.renderer, s = this.scene, bg = s.background; s.overrideMaterial = this.depth; s.background = null; const auto = r.shadowMap.enabled; r.shadowMap.enabled = false;
    this.shades.forEach(({ cam, w, h, far, a, b, c }, wall) => {
      if (wall > 1 && !sided.value.getComponent(wall - 2)) return; const u = wall > 1 ? 'z' : 'x', on = ({ min, max }) => (wall ? [min[u] / w + 0.5, min.y / h, max[u] / w + 0.5, max.y / h] : [min.x / w + 0.5, min.z / h + 0.5, max.x / w + 0.5, max.z / h + 0.5]), at = box && on(box);
      if (at && (Math.max(at[0], at[1]) > 1.1 || Math.min(at[2], at[3]) < -0.1 || (wall === 1 && box.min.z > BACK + 5.5) || (wall === 2 && box.min.x > L + 5.5) || (wall === 3 && box.max.x < R - 5.5))) return;
      only(a, at, 2); only(b, at, 34); only(c, at, 34); // the wide blur reaches 2.2 units, of 14 pixels each
      cam.updateMatrixWorld(); this.depth.uniforms.uFar.value = far; r.setRenderTarget(a); r.setClearColor(0, 1); r.clear();
      this.among(at && ((b) => { const o = on(b); return o[0] <= at[2] + 0.05 && o[2] >= at[0] - 0.05 && o[1] <= at[3] + 0.05 && o[3] >= at[1] - 0.05; }), () => r.render(s, cam));
      const near = 0.055, wide = 0.24; this.blur.uniforms.t.value = a.texture; this.blur.uniforms.by.value.set(near / w, 0, wide / w, 0); s.overrideMaterial = null; paintInto(r, b, this.blur); this.blur.uniforms.t.value = b.texture; this.blur.uniforms.by.value.set(0, near / h, 0, wide / h); paintInto(r, c, this.blur); s.overrideMaterial = this.depth;
    });
    s.overrideMaterial = null; r.shadowMap.enabled = auto; r.setRenderTarget(null);
  }

  // ---------- a room ----------
  show(doc, ids) {
    const windows = windowsIn(doc), look = readLook(doc.look), known = this.shell?.name === doc.shell && this.lookCode === doc.look && (windows || !this.shell.theirs), r = this.renderer;
    const finish = JSON.stringify(doc.finish), wall = this.paper = () => { this.wall = new THREE.Color(this.doc.finish?.wall?.[1] ?? look.changes.room ?? this.shell.S.wall); this.cube.wear(this.shell, this.wall, this.page); this.key.color.set(this.shell.S.key.colour); this.fill.color.set(this.shell.S.fill.colour); };
    this.doc = doc; const worn = known && this.finish !== finish; if (worn) { this.shell.wear(doc.finish); wall(); } this.finish = finish;
    if (known && (worn && windows || this.glazed !== JSON.stringify(windows))) this.glaze(worn);
    if (!known) {
      this.shell?.dispose(); if (this.shell) this.scene.remove(this.shell.group);
      this.mirror ??= this.makeMirror();
      const shell = this.shell = buildShell(doc.shell, look, r, this.mirror, doc.finish, () => this.stir(), windows); this.scene.add(shell.group); this.glazed = JSON.stringify(windows); this.letKept(); this.lookCode = doc.look;
      this.studio?.dispose(); this.byRough ??= new THREE.PMREMGenerator(r); this.studio = surroundings(r, look, this.byRough); this.shine();
      this.near.color.set(look.sun.colour ?? '#ffffff'); this.near.shadow.radius = look.sun.blur; this.sun = look.sun;
      shell.group.traverse((o) => { o.renderOrder = 1; }); // it is behind everything, so it is drawn when most of it is covered already
      wall(); this.lamp = new THREE.Color(look.lamp).convertLinearToSRGB(); this.dress(look); this.board.userData.known = null;
    }
    this.lit.value = 1; this.ids = ids; this.fits.clear();
    this.place(); this.stir(true);
  }
  // The player is of this look. If it is another model, all of it shows in this room, its body keeps the light in or out, and what can be seen of it from far away is found anew.
  dress(look) {
    const p = this.player, was = p.model; p.wear(look, () => this.stir()); p.update(0); if (p.model === was) return;
    for (const o of p.kit.all()) if (o.isMesh && o.layers.mask !== 4) o.layers.enable(0);
    p.body.layers.enable(SHUT); this.fine = null;
  }
  // All the light that comes from outside, or from over us: from where, what it leaves dark, and what mirrors itself in things.
  shine() {
    const { shell, renderer: r, key, fill } = this, { S } = shell, k = S.key; this.around?.dispose(); this.around = surroundings(r, S.env, this.byRough); this.scene.environment = this.around.texture; this.scene.environmentIntensity = S.env.power;
    key.position.set(...k.from); key.target.position.set(...k.to); key.angle = k.angle; key.penumbra = k.penumbra ?? 0.4; key.color.set(k.colour); this.keyPower = k.power; key.intensity = k.power; key.shadow.radius = k.blur; key.map = shell.cookie.texture;
    const far = key.position.length(); key.shadow.camera.near = Math.max(4, far - 30); key.shadow.camera.far = far + 34;
    key.updateMatrixWorld(); key.target.updateMatrixWorld(); shell.shine(key); shell.live(); this.lived = shell.time.value;
    fill.position.set(...S.fill.at); fill.intensity = S.fill.power; fill.color.set(S.fill.colour);
  }

  // ---------- windows ----------
  // While a window is moved, for every move of the pointer: the hole goes along with it, and the glass and the frame. Where it can't be (`bad`) there is no hole, and its frame is held before the wall. It may be one that isn't in
  // the document yet; in a room without a word about windows the one of its light stays where it is. The light stays as it was.
  slide(q, bad = false) {
    const all = windowsIn(this.doc) ?? windowsOf(this.doc), own = !this.shell.theirs; this.unfade(); this.shell.hang(all.includes(q) || !isWindow(q) ? all : [...all, q], bad ? q : null); this.letKept(); if (own) this.paper(); this.slid = true; this.choose(q, bad);
  }
  // When it is let go, and whenever else the windows are others than before: holes, light, shadows and what mirrors itself, all as the document has it now. Where that has no word about windows, all is built as it was.
  // Nothing is done for windows that are as they were, and little if only their paint is another, but for `anew`.
  glaze(anew = false) {
    const windows = windowsIn(this.doc), now = JSON.stringify(windows), was = this.glazed; if (!anew && !this.slid && now === was) return; const { slid } = this; this.slid = false; if (!windows) { if (this.shell.theirs) this.show(this.doc, this.ids); return; }
    this.shell.hang(windows); if (!anew && was !== 'null' && glassOf(windows) === glassOf(JSON.parse(was))) { this.glazed = now; this.letKept(); this.stir(); return; } if (slid) this.fade(); this.shell.light(windows); this.glazed = now; this.letKept(); this.shine(); this.paper(); const b = boardAt(this.doc); this.dim = this.lack(b); this.off = this.apart(b); this.setLamps(); this.stir(true);
  }
  // A window that was moved is where it is already, and then all of a wall is of another colour at once. So the picture in the old light goes away over the one in the new light, and as soon as the eye moves it is gone.
  fade() {
    this.unfade(); if (this.calm || this.slow || blind() || this.open < 1) return; this.draw(); const map = this.sheet.copy(), { width: x, height: y } = this.canvas; this.veil ??= new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, k: { value: 1 } }, vertexShader: FLAT, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float k; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, k); }' });
    this.veil.uniforms.t.value = map; this.veil.uniforms.k.value = 1; this.fades = { map, x, y, since: 0 };
  }
  unfade() { const f = this.fades; if (!f) return; f.map.dispose(); this.fades = null; }
  // Where a wall is under a finger, as the document has places on it, and which window is there: with `behind` also if something stands before it.
  wallAt(x, y) {
    const { origin: o, direction: d } = this.ray(x, y).ray; return wallFrom(o.toArray(), d.toArray());
  }
  // Which one is looked at in the room, also by somebody who is only on the way back from the sideboard.
  get facingWall() { const { close } = this, at = () => this.wallAt(this.w / 2, this.h * 0.4); if (!close) return at(); this.close = 0; this.see(false); const w = at(); this.close = close; this.see(false); return w; }
  windowAt(x, y, behind = false) {
    const w = this.wallAt(x, y), q = (w && windowsOf(this.doc).find((o) => isWindow(o) && o.side === w.side && within(o, w.at))) ?? null; if (!q || behind) return q;
    return this.caster.intersectObjects([this.board, this.stuffed], true).some((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return h.distance < w.far - 0.5 && h.object.layers.mask !== 4; }) ? null : q;
  }

  // The colour of the page it lies on.
  on(colour) { const was = this.page.getHex(); this.page.set(colour); if (this.page.getHex() !== was && this.wall) this.cube.wear(this.shell, this.wall, this.page); }
  // What one looks along, such as a floor, is kept sharp by a graphics card in passing. A processor that draws takes up to three hundred times as long for a floor that way (llvmpipe, half
  // a minute for one picture), so there it is done without, for what is there already and for all that comes.
  blunt() {
    const { capabilities, extensions, properties, state } = this.renderer, gl = this.renderer.getContext(), by = extensions.get('EXT_texture_filter_anisotropic'), seen = new Set(); capabilities.getMaxAnisotropy = () => 1; if (!by) return;
    this.scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) for (const { value } of Object.values(properties.get(m).uniforms ?? {})) for (const t of [].concat(value)) if (t?.isTexture && t.anisotropy > 1 && !seen.has(t)) {
      seen.add(t); const { __webglTexture: made } = properties.get(t); if (made) { state.bindTexture(gl.TEXTURE_2D, made); gl.texParameterf(gl.TEXTURE_2D, by.TEXTURE_MAX_ANISOTROPY_EXT, 1); }
    } });
  }
  // For as long as a room is drawn the renderer is as it needs it: its own lamps, the colours of its walls for what mirrors them, and the studio of its look around the
  // player and the cases. Some of those materials are the shelf's too.
  borrow(job) {
    const r = this.renderer, { autoClear, shadowMap: sm, info } = r, was = { colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), due: sm.needsUpdate, reset: info.autoReset }, worn = new Map();
    const wear = (m, power) => { if (m.isMeshStandardMaterial && !worn.has(m)) { worn.set(m, [m.envMap, m.envMapIntensity]); m.envMap = this.studio?.texture ?? null; if (power) m.envMapIntensity = power; } };
    for (const m of clearMaterials()) wear(m, 0.8); for (const g of [this.player.group, this.row.group]) g.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) wear(m); });
    if (this.wall) { const c = this.wall; air.value.copy(c); lampTint.value.copy(this.lamp); roomTint.value.copy(c).multiplyScalar(0.92 / Math.max(c.r, c.g, c.b, 0.35)).lerp(new THREE.Color(1, 1, 1), 0.12); }
    sm.needsUpdate = false; info.autoReset = false; r.autoClear = false;
    // three.js puts walls and floor into the shadow maps too, and the blur mixes one wall with the next, which drew a dotted line down every corner. In the maps they are a little further out.
    // The wall in front, which nobody sees from there, isn't in them: what comes in at the back would end before it, in a hard line across the floor.
    const { render } = sm, shell = this.shell?.group.children ?? [], front = shell.filter((o) => o.userData.part === 'front'), put = (by) => { for (const o of shell) o.matrixWorld.premultiply(by); };
    sm.render = (lights, scene, camera) => {
      if (!sm.needsUpdate) return; put(OUT);
      for (const l of lights) if (l.shadow.needsUpdate) { // a lamp somewhere over us may be beyond a wall, but no window is in its way
        const hid = [...(l === this.key && l.position.z < 0 ? front : []), ...(l === this.key && !this.shell.S.through ? this.shell.frames : [])].filter((o) => o.visible); for (const o of hid) o.visible = false; const { at } = l.userData, m = l.shadow.matrix; sm.needsUpdate = true; this.among(at && ((b) => { const { min, max } = local.copy(b).applyMatrix4(m); return min.x <= at[2] && max.x >= at[0] && min.y <= at[3] && max.y >= at[1]; }), () => deep(r, l.shadow, () => render.call(sm, [l], scene, camera))); for (const o of hid) o.visible = true;
      }
      sm.needsUpdate = false; put(IN);
    };
    try { return lamplit(job); } finally { sm.render = render; for (const [m, [map, power]] of worn) { m.envMap = map; m.envMapIntensity = power; } sm.needsUpdate = was.due; info.autoReset = was.reset; r.autoClear = autoClear; r.setClearColor(was.colour, was.alpha); }
  }

  // Does something with only those pieces there whose box is `here`. Where one small thing has moved, few others are near its shadow.
  among(here, job) {
    if (!here) return job(); const hid = [...this.furniture.values()].filter((o) => o.visible && o.userData.box && !here(o.userData.box));
    if (!this.close && this.body) { const b = this.boardBox ??= new THREE.Box3().setFromObject(this.board); if (!here(b)) hid.push(this.board); }
    for (const o of hid) o.visible = false; try { job(); } finally { for (const o of hid) o.visible = true; }
  }

  // Put everything where the document says. What was there already is only moved.
  place(but) {
    if (!but) this.facing();
    const { doc } = this, seen = new Set(), b = boardAt(doc); this.air = !!but?.lift; this.boardBox = null; this.sides();
    const key = `${doc.board.tint} ${doc.ledge.join()} ${this.ids.join()}`;
    if (this.board.userData.known !== key) {
      this.board.userData.known = key; for (const o of [this.body, this.ledge, this.rack]) if (o) { o.removeFromParent(); o.userData.dispose?.(); }
      const on = new Set(doc.ledge), rest = this.ids.filter((id) => !on.has(id)); this.order = this.hold ?? [...doc.ledge, ...rest]; this.shade = true;
      this.body = build('sideboard', doc.board.tint); const wood = this.body.children.find((m) => m.name === 'wood').material;
      this.ledge = buildLedge(doc.ledge, wood); this.rack = buildRack(rest.slice(0, HOLDS), wood); this.rack.position.set(SPOT.rack, PIECES.sideboard.top, 0.1);
      this.board.add(this.body, this.ledge, this.rack); this.small(this.body); this.row.fill(this.order);
      for (const o of [this.body, this.rack, this.ledge]) o.traverse((m) => m.layers.enable(SHUT));
      this.body.userData.thing = this.ledge.userData.thing = this.rack.userData.thing = doc.board;
    }
    // The records hang on their wall, but go wherever the sideboard goes, of which they are a part. Their lowest board is made at the height where it has always been.
    const { side, at } = shelfOf(doc), w = onWall(side, at, 0), c = Math.cos(b.ry), s = Math.sin(b.ry), x = w.x - b.x, z = w.z - b.z, to = [x * c - z * s, w.y - LEDGE.low, x * s + z * c], ry = w.ry - b.ry;
    if (this.board.position.x !== b.x || this.board.position.z !== b.z || this.board.rotation.y !== b.ry || this.ledge.rotation.y !== ry || this.ledge.position.toArray().some((v, i) => v !== to[i])) this.shade = true;
    this.board.position.set(b.x, 0, b.z); this.board.rotation.y = b.ry; this.ledge.position.set(...to); this.ledge.rotation.y = ry;
    for (const t of doc.things) {
      seen.add(t); let o = this.furniture.get(t); const id = `${t.is} ${t.tint} ${t.size ?? ''} ${t.disc ?? ''}`;
      if (o && o.userData.id !== id) { this.drop(t, o); o = null; }
      if (!o) { o = build(t.is, t.tint, { lit: this.lit, by: SIZES[t.size ?? 'm'], map: t.disc ? this.printOf(t.disc) : null }); if (PIECES[t.is].hangs) this.trim(o, H - PIECES[t.is].hangs); o.userData.id = id; o.userData.thing = t; this.furniture.set(t, o); this.stuffed.add(o); this.small(o); o.traverse((m) => { if (m.isMesh && !['rug', 'fringe'].includes(m.name) && !PIECES[t.is].hangs) m.layers.enable(SHUT); }); }
      const p = standing(doc, t), had = o.userData.box; o.position.set(p.x, p.y + (t === but?.thing ? but.lift : 0), p.z); o.rotation.y = p.ry;
      if (PIECES[t.is].lies) this.lay(t, o);
      // what it throws a shadow on is where it was and where it is
      const box = boxOf(o); if (!had?.equals(box)) { if (had) this.touched.union(had); this.touched.union(box); if (PIECES[t.is].lamp) this.moved = true; }
    }
    for (const [t, o] of this.furniture) if (!seen.has(t)) this.drop(t, o);
    this.burns = [...this.furniture.values()].some((o) => PIECES[o.userData.is].burns);
    // how far to both sides of the player one has to see for what stands near it, and if little of the light of the room gets there, there is more of the look's
    this.beside = Math.max(0, ...riders(doc, doc.board).map((t) => { const [u, z] = this.onBoard(standing(doc, t)), r = Math.max(...sizeOf(t)) / 2; return Math.abs(u) - r < 2.6 ? (Math.abs(u) + r) / (1 - (z + 0.25) * TAN / 3.3) + 0.1 : 0; /* what is nearer to us is larger */ }));
    this.fore = riders(doc, doc.board).some((t) => { const [u, v] = this.onBoard(standing(doc, t)); return Math.abs(u) < 2 && v > 1.5; }) ? 1 : 0; // the name of the disc in front is written where that would be
    this.dim = this.lack(b); this.off = this.apart(b);
    this.setLamps(); this.stir();
  }
  // How much less light the front of the sideboard gets from the window or the large lamp than at the worst of the four places it had before it could stand anywhere: from 0 to 1.
  lack(b) {
    const { from, to, angle } = this.shell.S.key, at = new THREE.Vector3(), k = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(k).normalize();
    const lit = ({ x, z, ry }) => { at.set(x, PIECES.sideboard.top + 0.6, z).sub(k).normalize(); return smooth(Math.cos(angle * 1.1), Math.cos(angle * 0.7), at.dot(way)) * clamp(-(at.x * Math.sin(ry) + at.z * Math.cos(ry)) * 0.8 - at.y * 0.6, 0, 1); };
    return clamp(Math.min(...this.shell.S.places.map((p) => { const [, x, z, turn] = PLACES[p]; return lit({ x, z, ry: turn * Math.PI / 4 }); })) - lit(b), 0, 1);
  }
  // The lamp for all of the room has a place in it, and a sideboard may stand right below that now, where it would make a disc pale. How far it is moved away from close by, to be no nearer than it was to any of those places.
  apart(b) {
    const at = ({ x, z }) => new THREE.Vector3(x, PIECES.sideboard.top, z), lamp = new THREE.Vector3(...SHELLS[this.shell.name].fill.at), least = Math.min(...this.shell.S.places.map((p) => at({ x: PLACES[p][1], z: PLACES[p][2] }).distanceTo(lamp))), off = lamp.set(...this.shell.S.fill.at).sub(at(b));
    return off.multiplyScalar(Math.max(0, least / off.length() - 1));
  }
  // A rug on others: its top is over all of theirs, by enough for the waves in both, or one would see through it in places. No higher than that, for what stands on rugs stands on the floor. Its fringe has to come up more, it's thinner.
  lay(t, o) {
    const top = (o) => (o.userData.top ??= Math.max(...o.children.map(({ geometry: g }) => { g.boundingBox ?? g.computeBoundingBox(); return g.boundingBox.max.y; }))), on = beneath(this.doc, t).map((r) => this.furniture.get(r)).filter(Boolean), y = Math.max(0.004, ...on.map((r) => r.position.y + Math.max(0.03, top(r) + 0.07 - top(o))));
    o.position.y = y; const fringe = o.children.find((m) => m.name === 'fringe'); if (fringe && t.is !== 'shagrug') fringe.position.y = on.length ? Math.max(0, ...on.map((r) => r.position.y + top(r) + 0.01 - y)) : 0;
  }
  // One looks a little to the side where the records are, but not before what one holds is put down.
  facing() { this.facesTo = { left: -2.2, right: 2.2 }[shelfOf(this.doc).side] ?? 0; if (!this.deco || this.faces === undefined) this.faces = this.facesTo; }
  // Which walls at the side have a soft shade behind what is before them. Rooms that have nothing there but what they always could stay as they are.
  sides() { const { doc } = this, on = (side) => (doc.windows || doc.shelf?.side === side || doc.things.some((t) => PIECES[t.is].wall && t.side === side) ? 1 : 0), l = on('left'), r = on('right'), was = sided.value; if (l || r) this.aside(); if (was.x === l && was.y === r) return; was.set(l, r); this.shade = true; }
  // What hangs from the ceiling ends there. As a small box the room has none, and a cord would go on into the page.
  trim(o, top) { for (const { geometry: g } of o.children) { const p = g.attributes.position; if (g.userData.trimmed) continue; g.userData.trimmed = true; for (let i = 0; i < p.count; i++) if (p.getY(i) > top) p.setY(i, top); p.needsUpdate = true; g.boundingBox = null; g.computeBoundingSphere(); } }
  // Little parts aren't worth drawing a second time in the shine of the floor.
  small(o) { o.traverse((m) => { if (['bulb', 'metal', 'brass', 'cord', 'dark', 'soil', 'discs', 'clay', 'stem', 'fringe', 'card'].includes(m.name)) { m.layers.disable(0); m.layers.enable(1); } }); }
  drop(t, o) { if (o.userData.box) this.touched.union(o.userData.box); if (PIECES[o.userData.is].lamp) this.moved = true; o.removeFromParent(); o.userData.dispose(); this.furniture.delete(t); }
  printOf(id) { const kept = (this.prints ??= {}); return (kept[id] ??= Object.assign(new THREE.CanvasTexture(coverCanvas(byId[id], 512)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })); }
  // The picture of a record is there now, or a better one.
  printed(id) {
    for (const g of [this.ledge, this.rack]) if (g?.userData.again?.(id)) this.stir();
    const t = this.prints?.[id]; if (t) { drawCover(t.image.getContext('2d'), byId[id], 0, 0, t.image.width); t.needsUpdate = true; this.stir(); }
    this.row.again(id);
  }
  setLamps() {
    const S = this.shell.S, all = this.doc.things.filter((t) => PIECES[t.is].lamp).sort((a, b) => PIECES[b.is].lamp.power - PIECES[a.is].lamp.power), lit = S.lit, v = new THREE.Vector3();
    this.lit.value = Math.max(0.35, lit);
    // a dark room with hardly a lamp in it is a little lighter all over
    const bare = S.dark && !S.neon && !S.dusk ? clamp(1 - all.reduce((n, t) => n + PIECES[t.is].lamp.power, 0) / 160, 0, 1) : 0; this.fill.intensity = S.fill.power + 420 * bare; this.scene.environmentIntensity = S.env.power + Math.max(0, 0.9 - S.env.power) * bare;
    this.flames = [];
    this.lamps.forEach((l, i) => {
      const t = all[i]; if (!t) { l.intensity = 0; if (!i) this.main.intensity = 0; return; }
      const { at, power, up, down, warm: own } = PIECES[t.is].lamp, p = standing(this.doc, t); v.set(...at).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.ry).add(p);
      const warm = (typeof own === 'function' ? own(t.tint) : own) ?? { rust: '#ffbf94', honey: '#ffd09c', olive: '#f2d8a0' }[t.tint] ?? (S.window?.side === 'back' ? '#ffcb98' : '#ffdcb6'); l.color.set(warm); l.position.copy(v); l.intensity = power * lit * (up < 0 ? 0.62 : 1); l.distance = up; l.decay = up < 0 ? 2 : down;
      if (!i) { const m = this.main; m.color.set(warm); m.position.copy(v); m.target.position.set(v.x, 0, v.z); const cone = up < 0 ? 0.36 : down; m.angle = Math.acos(cone) + 0.05; m.intensity = power * lit * (up < 0 ? 0.62 : 1.05); m.penumbra = up < 0 ? 0.35 : 0.2; l.decay = up < 0 ? cone : 2; m.shadow.camera.near = up < 0 ? 3.4 : 2.2; }
      if (PIECES[t.is].burns) for (const on of i ? [l] : [l, this.main]) this.flames.push([on, on.intensity]);
    });
    this.flicker();
  }
  flicker() { for (const [on, power] of this.flames) on.intensity = power * flicker(clock.value); }

  makeMirror() {
    const refl = new Reflector(new THREE.PlaneGeometry(200, 200), { textureWidth: 640, textureHeight: 400, multisample: 0, clipBias: 0.003 }), rt = refl.getRenderTarget(), matrix = { value: new THREE.Matrix4() };
    rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; refl.rotation.x = -Math.PI / 2; refl.position.y = 0.002; refl.updateMatrixWorld(); const back = refl.matrixWorld.clone().invert(), draw = refl.onBeforeRender.bind(refl), cam = refl.getReflectionCamera(this.camera); cam.layers.set(0);
    // only ever seen blurred, and stretched by the boards: this many pixels are enough
    return { map: { value: rt.texture }, matrix, rt, dispose() { refl.dispose(); refl.geometry.dispose(); refl.material.dispose(); }, draw: () => {
      const r = this.renderer, hid = [this.shell.floor, this.player.group, this.ledge, this.rack, ...[...this.furniture.values()].filter((o) => PIECES[o.userData.thing.is].wall), ...[...this.furniture.values()].filter((o) => PIECES[o.userData.thing.is].lies)].filter((o) => o.visible); for (const o of hid) o.visible = false; r.autoClear = true; r.setClearColor(0x05070a, 1);
      draw(r, this.scene, this.camera); matrix.value.multiplyMatrices(refl.material.uniforms.textureMatrix.value, back); r.autoClear = false;
      const m = this.shell.pane.children[0]?.material; if (m) { r.setRenderTarget(rt); r.render(this.shell.pane, cam); r.setRenderTarget(null); } for (const o of hid) o.visible = true;
    } };
  }

  // A ring on the floor, or a frame on the wall, around what is chosen.
  mark() {
    const m = this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uSize: { value: new THREE.Vector3() }, uInk: { value: new THREE.Color() }, uBad: { value: 0 }, uFine: { value: 1 } }, vertexShader: 'varying vec2 p; uniform vec3 uSize; void main() { p = position.xy * (uSize.xy + 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, position.z, 1.0); }',
      fragmentShader: 'varying vec2 p; uniform vec3 uSize, uInk; uniform float uBad, uFine; void main() { vec2 h = uSize.xy * 0.5 + 0.25 * uFine; float r = uSize.z > 0.5 ? min(h.x, h.y) : 0.7 * uFine; vec2 q = abs(p) - h + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r, w = fwidth(d); float t = 0.07 * uFine, line = smoothstep(t + w, t, abs(d)), in_ = smoothstep(w, -w, d); vec3 c = mix(uInk, vec3(0.93, 0.25, 0.20), uBad); float a = max(line * 0.95, in_ * (0.08 + 0.26 * uBad)); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }' }));
    m.visible = false; m.renderOrder = 9; this.scene.add(m);
  }
  choose(t, bad = false) {
    // whoever looked up for a picture, or down for what stands in front, looks straight on again once it's about something else
    if (t !== this.chosen) { const { up } = this.aim; if (up && (!t || (t.side ? up < 0 : up > 0))) { this.aim.up = 0; this.wake?.(); } this.chosen = t; }
    const m = this.ring; this.bad(t, bad); if (!t) { if (m.visible) this.stir(); m.visible = false; return; }
    if (isWindow(t)) { const u = m.material.uniforms, [x, y, z] = inRoom(t.side, ...t.at, bad || t.side === 'back' ? 0.75 : 0.1); u.uSize.value.set(t.size[0] + 1, t.size[1] + 1, t.is === 'round' ? 1 : 0); u.uInk.value.set(this.shell.S.dark ? '#ffffff' : '#1d1d1f'); u.uBad.value = bad ? 1 : 0; m.position.set(x, y, z); m.rotation.set(0, { back: 0, left: 90, right: -90 }[t.side] * DEG, 0); m.visible = true; this.stir(); return; }
    const q = t.is ? t : shelfBox(this.doc); if (!q) { m.visible = false; return; } // the records on the wall are one thing, and there may be none
    const def = PIECES[t.is] ?? { wall: true }, u = m.material.uniforms, p = def.wall ? null : t === this.doc.board ? { ...boardAt(this.doc), y: 0 } : standing(this.doc, t);
    u.uSize.value.set(...sizeOf(q), def.round ? 1 : 0); u.uInk.value.set(this.shell.S.dark ? '#ffffff' : '#1d1d1f'); u.uBad.value = bad ? 1 : 0;
    if (def.wall) { const at = onWall(q.side, q.at, t.is ? 0.06 : 1.7); m.position.set(at.x, at.y, at.z); m.rotation.set(0, at.ry, 0); } else { m.position.set(p.x, p.y + (p.y ? 0.03 : def.lies ? this.furniture.get(t).userData.box.max.y + 0.05 : 0.2), p.z); if (def.hangs) m.position.y = 0.2; m.rotation.set(-Math.PI / 2, 0, p.ry, 'YXZ'); m.rotation.set(-Math.PI / 2, 0, 0); m.rotation.z = p.ry; }
    m.visible = true; this.stir();
  }
  bad(t, bad) {
    if (this.redden && (this.redden !== t || !bad)) { this.furniture.get(this.redden)?.traverse((o) => { if (o.material?.emissive) o.material.emissive.set(0); }); this.redden = null; }
    if (t && bad) { this.furniture.get(t)?.traverse((o) => { if (o.material?.emissive) { o.material.emissive.set('#8a1a10'); o.material.emissiveIntensity = 0.55; } }); this.redden = t; }
  }

  // ---------- the eye ----------
  // The room is drawn in this part of a window of `W` by `H`, with its corners cut round. All places in the room are counted from its corner.
  frame(f, W, H) { this.f = f; this.W = W; this.H = H; this.w = f.w; this.h = f.h; this.camera.aspect = f.w / f.h; this.stir(); }
  resize(w, h) { this.frame({ x: 0, y: 0, w, h, round: 0 }, w, h); if (this.own) { this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false); if (this.doc) this.draw(); } } // the app's has its size already
  // How the room is looked at, and how the shelf is.
  roomView() {
    const a = this.w / this.h, S = this.shell.S.view, tall = a < 0.95, h = Math.max(21.2, (tall ? 20 : 30) / a), l = this.look, loose = clamp((32 - h * a) / 2, 0, 9), up = (tall ? -3.4 : -2.5) * l.deco;
    const near = (1 - 0.42 * l.near) * (1 + (tall ? 0 : 0.12) * l.deco), focus = this.faces;
    // A tall picture ends before the side walls do. Who decorates can go on to them, and the eye turns to the one it comes to.
    const free = loose + 7 * l.near, on = tall ? ASIDE * l.deco : 0, at = clamp(l.x, -free - on, free + on), past = at - clamp(at, -free, free), x = at + focus * (tall ? 1.4 : 1), flat = (tall ? 8.8 : 8.3) + up - 1.2 * l.near, top = Math.max(0, H + 1 - flat - h * near * (0.5 - this.clear.top / this.h)), y = flat + clamp(l.up, -DOWN, top), most = (room) => Math.asin(clamp(room / dist, 0, 1)) / DEG;
    // In a tall picture the wall would end before the picture does, so the eye is wide open and closer, until there is ceiling all the way up.
    let tan = TAN, dist = (h * near) / tan; const over = () => { const eye = y + Math.min(H - 0.6 - y, dist * Math.sin((S.el + 8) * DEG)); return dist > AWAY + 3 && eye + (y + h * near / 2 - eye) * (dist - AWAY - 3) / dist > H - 0.3; }; while (tan < 1.1 && over()) dist = (h * near) / (tan += 0.02);
    // the eye stays between the walls and under the ceiling
    return { x, y, z: -3, az: clamp(S.az * (tall ? 0.5 : 1) + l.az + l.sway - past * 2.2, -most(-L - 0.8 + x), most(-L - 0.8 - x)), el: Math.min(S.el + l.el + l.rise, most(H - 0.6 - y)), h: h * near, tan, top, aside: free + on };
  }
  // Look round by so much of the picture, and come nearer.
  turn(dx, dy) {
    if (this.nigh) return this.glide(dx, dy); const v = this.roomView(), wide = v.h * this.w / this.h, loose = clamp((32 - wide) / 2, 0, 9) + 7 * this.aim.near, far = this.deco ? Math.max(loose, v.aside) : loose, a = this.aim, k = loose > 1 ? 0.35 : 1;
    a.az = clamp(a.az - dx * 34 * k, -13, 13); a.el = clamp(a.el + (this.deco ? this.#nod(dy, v) : dy) * 16, -5, 8); a.x = clamp(a.x - dx * wide * 0.9, -far, far); this.wake?.();
  }
  // While one decorates one can look up as far as the walls go, and down to the front of the floor. Something for a wall lets one do that at once; otherwise the eye goes higher or lower first, as ever.
  // What is left of `dy` is for that.
  #nod(dy, v) {
    const a = this.aim, go = (by, from, to) => { const up = clamp(a.up + by * v.h, from, to), left = by - (up - a.up) / v.h; a.up = up; return left; };
    if (a.up * dy < 0) dy = a.up > 0 ? go(dy, 0, v.top) : go(dy, -DOWN, 0); if (dy > 0 && this.chosen?.side) return go(dy, 0, v.top), 0;
    const most = (dy > 0 ? 8 - a.el : -5 - a.el) / 16; if (Math.abs(dy) <= Math.abs(most)) return dy; go(dy - most, -DOWN, v.top); return most;
  }
  // The same for something that is held at the edge of the picture: along the walls for what hangs, and over the floor for all else.
  // What hangs is on its way round the corner there, so the eye goes to the other side, from where the next wall is more than a line, but not so far that it sees where the walls end.
  drift(dx, dy) { if (this.nigh) return this.glide(dx, dy); const v = this.roomView(), a = this.aim, { az } = a; if (dx) this.turn(dx, 0); if (dx && this.chosen?.side) { const own = this.shell.S.view.az; a.az = clamp(az + dx * 34, Math.min(az, -15 - own), Math.max(az, 15 - own)); } a.up = this.chosen?.side ? clamp(a.up + dy * v.h, 0, v.top) : clamp(a.up + dy * v.h, -DOWN, Math.max(0, a.up)); this.wake?.(); }
  // How it is looked at right now. Whatever goes by places in the picture has to be asked again when this is another.
  get sight() { const l = this.look; return [l.az, l.el, l.x, l.near, l.up, l.along, l.into, l.zoom, l.deco, l.sway, l.rise, this.close, this.faces, this.w, this.h, this.stand.t].join(); }
  #boxOf(t) {
    if (isWindow(t)) return new THREE.Box3().setFromPoints([-1, 1].flatMap((i) => [-1, 1].map((j) => new THREE.Vector3(...inRoom(t.side, t.at[0] + i * t.size[0] / 2, t.at[1] + j * t.size[1] / 2)))));
    const o = t === this.doc.board ? this.board : t.is ? this.furniture.get(t) : this.ledge, def = PIECES[t.is]; if (!o) return null; const b = new THREE.Box3().setFromObject(o);
    if (def?.wall && t.side === 'back') { const [w, h] = sizeOf(t); b.min.set(o.position.x - w / 2, o.position.y - h / 2, BACK); b.max.set(b.min.x + w, b.min.y + h, BACK + 1); } else if (def?.hangs) b.max.y = Math.min(b.max.y, def.hangs + def.high / 2); // without what it throws on the wall, or hangs by
    return b;
  }
  #corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
  // What a thing takes up of the picture: left, top, right, bottom.
  outline(t) { const b = this.#boxOf(t); if (!b || b.isEmpty()) return null; const at = this.#corners(b).map((c) => this.screen(c)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
  // Turns the eye as little as it takes for a thing to be in sight, or as near the middle as it gets, and steps back if one had come too close for that. Gives how much of it can be seen then.
  // As long as so much of it is in sight as `enough` says, the eye stays.
  seek(t, middle = false, enough = 0.97) {
    if (this.nigh) return this.#beside(t, enough); const o = t === this.doc.board ? this.board : t.is ? this.furniture.get(t) : this.ledge, b = this.#boxOf(t); if (!b) return 0; const { look, aim, clear, close } = this; this.close = 0; const was = { ...look }, from = { ...aim };
    const corners = this.#corners(b), wall = { left: L, right: R }[t.side]; let best = null;
    const face = () => (wall === undefined ? 1 : clamp(Math.abs(this.camera.position.x - wall) / this.camera.position.distanceTo(b.getCenter(new THREE.Vector3())) / 0.28, 0, 1)); // on a side wall it is hardly seen from along that
    const part = (at, start, end) => { const a = (Math.min(...at) - start) / (end - start), b = (Math.max(...at) - start) / (end - start); return clamp((Math.min(b, 0.98) - Math.max(a, 0.02)) / Math.min(0.96, Math.max(0.001, b - a)), 0, 1); }; // how much of it is within the picture, and not under what lies over that
    const test = (to) => {
      Object.assign(look, aim, to); this.see(false); const at = corners.map((c) => this.screen(c)), xs = at.map((p) => p[0]), all = part(xs, 0, this.w) * part(at.map((p) => p[1]), clear.top, this.h - clear.bottom) * face(), off = Math.abs(Math.min(...xs) + Math.max(...xs) - this.w) / this.w;
      const cost = Math.max(0, 0.97 - all) * 100 + (middle ? off * 3 : 0) + (Math.abs(to.x - from.x) + Math.abs(to.up - from.up)) * 0.05 + (Math.abs(to.az - from.az) + Math.abs(to.el - from.el)) * 0.03; if (!best || cost < best.cost) best = { cost, all, to };
    };
    for (const near of from.near ? [from.near, from.near / 2, 0] : [0]) {
      look.near = near; test({ ...from, near }); if (best.all >= enough && !middle) break; const v = this.roomView(), wide = v.aside, turns = [];
      for (const az of [from.az, -12, -6, 0, 6, 12]) for (const k of [-1, -0.67, -0.33, 0, 0.33, 0.67, 1]) turns.push({ x: wide * k, az });
      for (const el of [from.el, 0, 6]) for (const to of turns) test({ ...to, el, near, up: from.up });
      if (best.all < 0.97 && this.deco) for (const up of t.side ? [0, v.top / 2, v.top] : [0, -DOWN / 2, -DOWN]) for (const to of turns) test({ ...to, el: from.el, near, up });
      if (best.all >= 0.97) break;
    }
    Object.assign(aim, best.to, { sway: 0, rise: 0 }); Object.assign(look, aim); this.see(false); const free = this.free(o, b); Object.assign(look, was); this.close = close; this.see(false); this.stir(); return best.all * free;
  }
  // How much of what fills the box `b` nothing stands in front of, going by the boxes of the others.
  free(o, b) {
    const eye = this.camera.position, others = [...this.furniture].filter(([t, f]) => f !== o && !PIECES[t.is].lies && !PIECES[t.is].wall).map(([, f]) => f.userData.box); if (o !== this.board) others.push(new THREE.Box3().setFromObject(this.body));
    const ray = new THREE.Ray(eye), at = new THREE.Vector3(), hit = new THREE.Vector3(); let n = 0;
    for (const x of [0.15, 0.5, 0.85]) for (const y of [0.3, 0.6, 0.95]) { at.set(b.min.x + (b.max.x - b.min.x) * x, b.min.y + (b.max.y - b.min.y) * y, (b.min.z + b.max.z) / 2); const far = eye.distanceTo(at); ray.lookAt(at); if (!others.some((k) => ray.intersectBox(k, hit) && hit.distanceTo(eye) < far - 0.5)) n++; }
    return n / 9;
  }
  // Close by there is nothing to turn. Whoever furnishes goes along the sideboard and over it, and comes nearer or steps back until there is all of it.
  glide(dx, dy) {
    if (!this.deco) return; const a = this.aim, v = this.shelfView(a), wide = v.h * this.w / this.h, deep = v.h / Math.max(0.3, Math.sin(v.el * DEG)), most = (size, seen) => Math.max(0, (size - seen) / 2 + 1.5); // no farther than one sees its end well
    a.along = clamp(a.along - dx * wide, -most(BOARD.w, wide), most(BOARD.w, wide)); a.into = clamp(a.into - dy * deep, -most(BOARD.d, deep), most(BOARD.d, deep)); this.wake?.();
  }
  /** Whether one is close to it, or on the way there. */
  get nigh() { return (this.way?.to ?? this.close) > 0.5; }
  /** How far to both sides of the middle of the picture one sees of it. */
  get wide() { return this.shelfView({ ...this.aim, along: 0 }).h * this.w / this.h / 2; }
  // Goes along until something that stands on it is in the picture, unless as much of it is as `enough` says.
  #beside(t, enough) {
    const { look, aim, clear, close, w, h } = this, was = { ...look }, bottom = h - clear.bottom, off = (a, b, from, to) => (b - a > to - from ? (from + to - a - b) / 2 : Math.max(0, from - a) - Math.max(0, b - to)); this.close = 1; let all = 0;
    // what stands nearer to us goes by faster, so it takes a few times to be right
    for (let i = 0; i < 6; i++) {
      Object.assign(look, aim); this.see(false); const at = this.outline(t); if (!at) break; const [l, u, r, d] = at, part = (a, b, from, to) => clamp((Math.min(b, to) - Math.max(a, from)) / Math.max(1, b - a), 0, 1); all = part(l, r, 0, w) * part(u, d, clear.top, bottom);
      if (!i && all >= enough) break; const dx = off(l, r, w * 0.03, w * 0.97), dy = off(u, d, clear.top, bottom); if (Math.abs(dx) + Math.abs(dy) < 1) break; this.glide(dx / w, dy / h);
    }
    Object.assign(look, was); this.close = close; this.see(false); this.stir(); return all;
  }
  // As seen from the middle of the sideboard, and turned as it is: along it, and to the front.
  onBoard({ x, z }) { const b = boardAt(this.doc), c = Math.cos(b.ry), s = Math.sin(b.ry); return [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c]; }
  nearer(by) {
    if (this.nigh) { if (this.deco) { const a = this.aim, one = this.shelfView({ ...a, zoom: 0 }).h, all = (BOARD.w + 1) / (this.w / this.h); a.zoom = clamp(a.zoom + by * 1.6, Math.min(0, Math.max(-1.6, Math.log2(one / all))), 1); this.glide(0, 0); } return; }
    this.aim.near = clamp(this.aim.near + by, 0, 1); this.turn(0, 0); }
  get tall() { return this.w < this.h * 0.95; }
  shelfView(l = this.look) {
    const { tall } = this, b = boardAt(this.doc), v = tall ? { y: 0.62, z: -0.9, el: 16, h: 4.3, w: 2.15, most: 3.6, all: 5.1 } : { y: 0.40, z: -0.9, el: 15.5, h: 3.3, w: 3.7, most: 7.2, all: 7.2 }, c = Math.cos(b.ry), s = Math.sin(b.ry), px = SPOT.player[0] + l.along, pz = SPOT.player[1] + v.z + l.into + 0.5 * l.deco, a = this.w / this.h;
    // It takes in what somebody has put beside the player, but the names on the discs have to stay readable. While one furnishes one looks down on it a little more, to see what stands before what.
    const beside = Math.max(v.w, Math.min(v.most, this.beside * 2)), wide = beside + (v.all - beside) * l.deco, h = Math.max(v.h, wide / a) * 2 ** -l.zoom;
    return { x: b.x + px * c + pz * s, y: PIECES.sideboard.top + v.y - 0.2 * l.deco - 0.13 * h * this.fore * (1 - l.deco), z: b.z - px * s + pz * c, az: b.ry / DEG + l.az * 0.12 + l.sway, el: v.el + l.el * 0.1 + l.rise * 0.6 + 9 * l.deco, h, tan: TAN };
  }
  // How it is looked at as a box on the page. That it stands somewhere beside the middle of the window only moves the picture, so it looks the same wherever it is.
  boxView() {
    const { rect: q, lean, f } = this, side = this.side;
    return { x: BOX.x * side, y: BOX.y, z: BOX.z, az: BOX.az * side + lean.az, el: BOX.el + lean.el, h: BOX.wide * (1 - 0.035 * lean.up) * this.h / q.w, tan: TAN, sx: q.x - f.x + (q.w - this.w) / 2, sy: q.y - f.y + (q.h - this.h) / 2 - 0.012 * q.w * lean.up };
  }
  // What is drawn on the way: the frame, and at first also where the cube stands, should that be beyond it, but never under the bar.
  get region() {
    const { f, rect: q, open } = this; if (open === 1) return f; const t = smooth(0, 0.6, open), r = this.dpr, on = (v) => Math.round(v * r) / r, out = (a, b) => on(a + (b - a) * t);
    const x = out(Math.min(f.x, Math.max(0, q.x)), f.x), y = out(Math.max(f.y, this.under ?? 0), f.y); return { x, y, w: out(Math.max(f.x + f.w, Math.min(this.W, q.x + q.w)), f.x + f.w) - x, h: out(Math.max(f.y + f.h, Math.min(this.H, q.y + q.h)), f.y + f.h) - y, round: f.round };
  }
  // Draws in that part of the picture and nowhere else, or in only a part of that.
  within(view, job, { part = view, fine = true } = {}) { const k = this.renderer.getPixelRatio(), on = ({ x, y, w, h }) => [x, this.H - y - h, w, h].map((v) => Math.round(v * k)); this.sheet.draw(fine, on(part), on(view)); try { job(); } finally { this.renderer.setRenderTarget(null); } }
  // The four corners of the frame, in the colour of the page.
  corners(at, fine = false) {
    const { w, h, round } = at;
    if (!round) return; let c = this.nooks;
    if (!c) {
      const to = [], in_ = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { to.push(x, y, 0); in_.push(u, v); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(to, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(in_, 2));
      c = this.nooks = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { by: { value: new THREE.Vector2() }, px: { value: 1 }, ink: { value: new THREE.Color() } },
        vertexShader: 'uniform vec2 by; varying vec2 u; void main() { u = 1.0 - uv; gl_Position = vec4(position.xy * (1.0 - uv * by), 0.0, 1.0); }', fragmentShader: 'uniform float px; uniform vec3 ink; varying vec2 u; void main() { gl_FragColor = vec4(ink, clamp((length(u) - 1.0) * px + 0.5, 0.0, 1.0)); }' })); c.frustumCulled = false;
    }
    const { by, px, ink } = c.material.uniforms; by.value.set(2 * round / w, 2 * round / h); px.value = round * this.renderer.getPixelRatio(); ink.value.copy(this.page).convertLinearToSRGB(); this.within(at, () => this.renderer.render(c, this.camera), { fine }); // they are smooth by themselves
  }
  // The two walls that are left are the one at the back and the one the shelf stands at.
  get side() { return shelfOf(this.doc).side === 'right' ? -1 : 1; }
  // The room as it is looked at while nobody is at the shelf: from where one stands in it, or where the eye rests if it is the one somebody starts with, and on the way between those.
  stands() {
    const { from, to, t } = this.stand, at = (f) => (f ? f.h && f.tan ? f : this.rested(f) : this.roomView()), v = t < 1 ? between(at(from), at(to), t * t * (3 - 2 * t)) : at(to);
    return this.start && !this.start.whole ? { ...v, most: this.rested(this.fitted(false)).h } : v;
  }
  fitted(by) { const { cover } = this.start, key = [by, this.w, this.h, cover.right, cover.below, this.player.model].join(); const f = this.fits.get(key) ?? fit(this, by, cover); this.fits.delete(key); this.fits.set(key, f); if (this.fits.size > 8) this.fits.delete(this.fits.keys().next().value); return f; }
  /** Whether the eye is on the player, and not on all of the room. */
  get attends() { return this.close >= 0.5 || !!(this.start && !this.start.whole && this.stand.to?.by); }
  // Whether it is on its way to where it should rest now. That can be another place because a disc plays, or something else lies over the picture; if only the window is another one, it is there at once.
  rests(dt, now = this.calm) {
    const { start: o, stand: s } = this; if (this.way?.to === 1 && !now) return false; const to = o && !o.whole ? this.fitted(o.by && !o.apart) : null; let moved = false;
    if (to !== s.to) { const size = `${this.w} ${this.h}`, there = now || this.close > 0.9 || (s.size !== size && !!to === !!s.to); if (!there) Object.assign(s, { from: s.t < 1 ? this.stands() : s.to, t: 0 }); else if (s.size === size || now) s.t = 1; Object.assign(s, { to, size }); moved = true; }
    if (s.t < 1) { s.t = Math.min(1, s.t + dt * 1000 / MOVE); moved = true; } return moved;
  }
  // How it is looked at from there. `still`: by itself, without what a pointer or a finger adds.
  rested(f, still = false) {
    const l = still ? this.none ??= { ...this.look, az: 0, el: 0, x: 0, near: 0, sway: 0, rise: 0 } : this.look, near = 1 - 0.42 * l.near, h = f.h * near, free = h / f.all, { sx, sy } = f;
    if (f.by) { const { x, z, ry } = f.b, c = Math.cos(ry), s = Math.sin(ry), px = SPOT.player[0] + f.along, pz = SPOT.player[1] - 0.9; return { x: x + px * c + pz * s, y: PIECES.sideboard.top + f.up * free, z: z - px * s + pz * c, az: ry / DEG + l.az * 0.5 + l.sway, el: 11 + l.el * 0.5 + l.rise, h, tan: TAN, sx, sy }; }
    const S = this.shell.S.view, wide = free * (this.w - 2 * sx) / (this.h - 2 * sy), y = f.y - 1.2 * l.near, x = f.x + l.x, most = (room) => Math.asin(clamp(room / dist, 0, 1)) / DEG;
    let tan = TAN, dist = h / tan; const over = () => { const eye = y + Math.min(H - 0.6 - y, dist * Math.sin((S.el + 8) * DEG)); return dist > AWAY + 3 && eye + (y + free / 2 - eye) * (dist - AWAY - 3) / dist > H - 0.3; }; while (tan < 1.1 && over()) dist = h / (tan += 0.02);
    return { x, y, z: -3, az: clamp(S.az * smooth(14, 30, wide) + l.az + l.sway, -most(-L - 0.8 + x), most(-L - 0.8 - x)), el: Math.min(S.el + l.el + l.rise, most(H - 0.6 - y)), h, tan, sx, sy };
  }
  look_(v) { this.gaze(v, false, 0, 0, 1); }
  // Points the camera that way. Where something lies over a side of the picture, what is looked at is in the middle of the rest of it. Gives which way that is.
  gaze(v, part, x = 0, y = 0, p = this.open) {
    const c = this.camera, dist = v.h / v.tan, az = v.az * DEG, el = v.el * DEG, { sx = 0, sy = 0 } = v, of = part ? this.rect : this.region;
    c.position.set(v.x + dist * Math.sin(az) * Math.cos(el), v.y + dist * Math.sin(el), v.z + dist * Math.cos(az) * Math.cos(el)); c.lookAt(v.x, v.y, v.z); c.near = Math.max(0.3, dist * 0.12); c.far = dist + 60; c.fov = 2 * Math.atan(v.tan / 2) / DEG; this.dist = dist;
    if (part || p < 1) c.setViewOffset(this.w, this.h, of.x - this.f.x - x + sx * p, of.y - this.f.y - y + sy * p, of.w, of.h); else if (sx || sy) c.setViewOffset(this.w, this.h, sx, sy, this.w, this.h); else if (c.view?.enabled) c.clearViewOffset(); else c.updateProjectionMatrix();
    c.updateMatrixWorld(); return new THREE.Vector3(v.x, v.y, v.z).sub(c.position).normalize();
  }
  see(part) {
    const a = this.stands(), b = { ...this.shelfView(), sx: this.look.sx, sy: this.look.sy }, k = this.close, c = this.camera;
    let v = between(a, b, k, k * k * (3 - 2 * k)), x = 0, y = 0; const p = this.open;
    if (p < 1) { const from = this.boxView(), room = v.h; const { sx, sy } = v; v = { ...between(from, v, p, p), sx, sy }; const u = clamp((1 / v.h - 1 / from.h) / (1 / room - 1 / from.h), 0, 1); x = from.sx * (1 - u); y = from.sy * (1 - u); } // on the screen it grows evenly to all sides out of where it was
    // On the way the eye is wide open and gets low and close, so what stands in front comes near, and one feels how deep the room is.
    if (p < 1) { const b = 6.75 * p * p * (1 - p); v.tan *= 1 + 2.1 * b; v.az += 12 * b * this.side; v.el -= 9 * b; }
    this.closer = p < 1 || !a.most ? k : clamp(Math.log(a.most / v.h) / Math.log(a.most / b.h), 0, 1);
    const d = this.gaze(v, part, x, y), from = c.position, n = this.dist;
    this.cube.cut(END + (AWAY - END) * smooth(0.5, 1, p), this.side, this.lean.up * (1 - p)); this.cube.look(c.position);
    // From close by one may be behind a wall, which is clear from there, but what hangs on it isn't, nor the frame of its window.
    const rests = this.start && !this.start.whole && k <= 0.25, by = k > 0.25 || (rests && this.stand.to?.by), past = { left: by && c.position.x < L, right: by && c.position.x > R, back: by && c.position.z < BACK };
    for (const o of this.shell.group.children) { const { side, on, part, trim } = o.userData, at = side ?? on ?? (trim && part); if (at) o.visible = !past[at] && (o.visible || at === 'back' || !(part ?? on ?? at === this.shell.S.window?.side)); /* those at the sides cube.js has just seen to, all but the tubes of neon */ } this.ledge.visible = !past[shelfOf(this.doc).side];
    this.ring.material.uniforms.uFine.value = 1 - 0.84 * k;
    // nothing may stand between the eye and the shelf
    const q = new THREE.Vector3(), { h } = v, eye = rests && this.closer > 0.25 && new THREE.Ray(from, this.player.group.getWorldPosition(new THREE.Vector3()).sub(from).normalize());
    for (const [t, o] of this.furniture) { const def = PIECES[t.is]; if (def.wall) { const seen = t.side === 'left' ? c.position.x > L : t.side === 'right' ? c.position.x < R : !past.back; if (o.visible !== seen) { o.visible = seen; this.touched.union(o.userData.box); } continue; } if (def.lies) continue; q.copy(o.position).sub(from); const along = q.dot(d), off = Math.hypot(q.x - d.x * along, q.z - d.z * along), big = Math.max(...def.size) / 2; const hide = rests ? !!eye && this.covers(eye, o, n) : k > 0.25 && along < n - 1 && off < big + h * this.w / this.h / 2 * clamp(along / n, 0, 1) + 0.4 && standing(this.doc, t).of !== this.doc.board; if (o.visible === hide) { o.visible = !hide; this.touched.union(o.userData.box); } }
  }
  // From where the eye rests only what covers the player itself is left out, or a room would be half empty all day.
  covers(eye, o, n) { const hit = eye.intersectBox(local.copy(o.userData.box).expandByScalar(0.7), new THREE.Vector3()); return !!hit && hit.distanceTo(eye.origin) < n - 2 && standing(this.doc, o.userData.thing).of !== this.doc.board; }
  far() { // little of the player can be seen from the other side of the room
    const all = this.closer > 0.12, p = this.player; p.seam.visible = all && !!p.kit.seam; p.glow.visible = all && p.light > 0; if (this.fine === all) return; this.fine = all;
    p.group.traverse((o) => { if (o.userData.fine) o.visible = all; }); this.twin.sign(all);
  }

  tick(now) {
    const dt = Math.min(0.2, (now - this.last) / 1000 || 0.016); this.last = now; let moved = false;
    this.before?.(); // whoever holds something in the room moves it now, once for a picture
    for (const k of ['az', 'el', 'x', 'near', 'deco', 'sway', 'rise', 'sx', 'sy', 'up', 'along', 'into', 'zoom']) { const to = this.aim[k], v = this.look[k], n = this.calm ? to : Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - 0.0009 ** dt); if (n !== v) { this.look[k] = n; moved = true; } }
    if (this.rests(dt)) moved = true; if (this.fades) { const f = this.fades, k = moved ? 1 : (now - (f.since ||= now)) / FADES; if (k < 1) this.veil.uniforms.k.value = 1 - k * k * (3 - 2 * k); else this.unfade(); this.stir(); }
    if (this.faces !== this.facesTo) { const to = this.facesTo, off = to - this.faces; this.faces = this.calm || Math.abs(off) < 0.01 ? to : this.faces + off * (1 - 0.0009 ** dt); moved = true; }
    if (this.row.busy && this.row.update(dt, this.calm)) { moved = true; this.shadeNear = true; }
    const news = this.shows ? this.twin.follow(this.shows(), now, this.calm, dt) : this.player.display.update(now, 0, []) ? 1 : 0;
    if (news > 1) { moved = true; if (this.twin.casts) this.shadeNear = true; }
    if (news === 1) this.owes = true; // also what comes too soon after the last picture is drawn, once its time has come
    const sings = this.owes && news < 2 && now - (this.sang ?? 0) >= (this.slow ? this.close > 0.5 ? SLOW : Infinity : this.closer > 0.12 ? (this.start && this.closer < 0.9 && !this.twin.casts ? LIVES.rest : 0) : LIVES.song); if (sings) { this.sang = now; this.owes = false; } this.sings = news > 0;
    if (this.way) { const w = this.way, t = w.t = Math.min(1, w.t + (dt * 1000) / w.ms), k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; this.close = w.from + (w.to - w.from) * k; this.row.out = w.to === 1 ? Math.max(0.002, clamp((k - 0.35) / 0.65, 0, 1) * (1 - w.out) + w.out) : w.out * clamp(1 - k * 1.7, 0, 1); moved = true; if (t === 1) { this.way = null; w.then?.(); } }
    if (moved) this.due = true;
    // The rain and the leaves: gently, and not at all for who wants no movement. What the sun throws through leaves is drawn anew for each picture, so that waits until the room stands still around us.
    let airs = false; const { shell, burns } = this, pane = shell?.alive === 'pane', every = burns && !pane ? LIVES.thing : LIVES[shell?.alive], since = now - (this.blew ?? 0), both = pane && this.attends && this.close < 0.5; // rain around a player that isn't close by: one picture for the two of them
    if (every && !this.calm && (this.open === 1 || pane) && (since > every || (both && sings))) {
      const by = Math.min(0.12, since / 1000); shell.time.value += by; clock.value += by; this.blew = now;
      if (shell.alive === 'sun') this.borrow(() => shell.shine(this.key));
      if (burns && this.open === 1) { this.flicker(); this.due = true; } else if (pane) { airs = true; if (both && this.owes) { this.sang = now; this.owes = false; } } else this.due = true;
    }
    // Both keep the room as it is without what they draw, so where there is rain it is drawn anew for the disc.
    // In a slow room the display is only drawn close by, so from further off what it owes keeps nobody busy.
    const drew = this.due; if (sings && pane && !this.attends && this.kept?.glass) { this.kept.now = false; airs = true; }
    this.quiet = !(moved || this.due || (this.owes && !(this.slow && this.close <= 0.5)) || sings || airs || (every && !this.calm) || this.way || this.fades);
    if (this.due) this.draw(); else if (airs && !this.attends && !blind()) this.borrow(() => this.drawPane()); else if (sings || airs) this.drawPlayer();
    if (drew) this.after?.(); return drew;
  }
  // To the shelf (1) or back into the room (0).
  reach(to, ms, then) { Object.assign(this.aim, { along: 0, into: 0, zoom: 0 }); if (this.calm) { this.close = to; this.row.out = to === 1 ? 1 : 0; this.stir(); then?.(); } else { this.way = { from: this.close, out: this.row.out, to, t: 0, ms, then }; this.stir(); } }

  // Draws it. A `part` of it is only what is there of it as a box on the page, and that goes into the lower left corner of the canvas, so many times as large.
  draw(part = false) { if (part && this.shows) this.twin.follow(this.shows(), performance.now(), true); if (blind()) { this.due = this.owes = false; this.see(part); this.far(); this.scene.updateMatrixWorld(); return; } this.borrow(() => { try { this.paint(part); } finally { this.scene.matrixWorldAutoUpdate = true; } }); }
  paint(part) {
    const r = this.renderer, s = this.scene, t0 = performance.now(), { shell, sun: look } = this; this.due = this.owes = false; r.info.reset();
    if (clock.value > this.open && this.open < 1) { clock.value = this.open; this.flicker(); } // as a small box it is a still picture, and on the way there what burns comes to rest
    this.see(part); this.far(); const c = this.closer;
    this.near.intensity = look ? look.power * 0.85 * (shell.S.close ?? 1) * (1 + 1.1 * this.dim) * c * c : 0; this.key.intensity = this.keyPower * (1 - 0.55 * c); this.fill.position.set(...shell.S.fill.at).addScaledVector(this.off, c);
    if (look) { const b = this.board, at = new THREE.Vector3(SPOT.player[0] + this.look.along, PIECES.sideboard.top, SPOT.player[1]); b.updateMatrixWorld(); if (this.lights_ !== this.look.along) { this.lights_ = this.look.along; this.nearDue = true; } this.near.target.position.copy(b.localToWorld(at.clone())); this.near.position.copy(b.localToWorld(at.add(new THREE.Vector3(...look.from)))); }
    s.updateMatrixWorld(); s.matrixWorldAutoUpdate = false; // once for all that is drawn of it now
    // While a piece is in the air its two shadows take turns, a picture each, and the last picture has them both.
    const all = this.shade, { owed } = this, due = all || !this.touched.isEmpty() || !owed.key.isEmpty() || !owed.main.isEmpty();
    if (due) {
      for (const k in owed) owed[k].union(this.touched); const turn = this.air && !all ? (this.odd = !this.odd) : null;
      if (turn !== false) { this.cast(this.key, all ? null : owed.key); owed.key.makeEmpty(); } if (turn !== true) { this.cast(this.main, all || this.moved ? null : owed.main); this.drawShades(all ? null : owed.main); this.moved = false; owed.main.makeEmpty(); }
      this.nearDue = true; this.shade = false; this.touched.makeEmpty(); if (!owed.key.isEmpty() || !owed.main.isEmpty()) this.stir();
    }
    if ((this.shadeNear || this.nearDue) && c > 0.02) { this.near.shadow.needsUpdate = true; this.shadeNear = this.nearDue = false; }
    if (shell.S.shine && c < 0.6) this.mirror.draw();
    if (this.lived !== shell.time.value) { this.lived = shell.time.value; shell.live(); }
    const k = part || 1, at = part ? { x: 0, y: this.H - this.rect.h * k, w: this.rect.w * k, h: this.rect.h * k } : this.region; this.sheet.open(this, { stays: this.slow && this.open === 1, part: !!part }); r.setClearColor(this.page, 1); if (!part) { this.sheet.draw(true); r.clear(); }
    // Whatever is clear, such as the cases of the discs, is to be seen before the windows that somebody has put in, so there the outside comes first.
    const outside = () => { if (shell.pane.children.length) r.render(shell.pane, this.camera); };
    this.within(at, () => { if (part) r.clear(); if (shell.theirs) { if (this.cube.hides) r.render(this.cube.shut, this.camera); outside(); } r.shadowMap.needsUpdate = true; /* of all lights, only those that are due are drawn */ r.render(s, this.camera); if (!shell.theirs) outside(); }); if (!part) this.corners(at, true);
    if (this.kept) this.kept.now = false; this.sheet.show();
    if (this.fades && !part) { if (this.fades.x === this.canvas.width && this.fades.y === this.canvas.height) paintInto(r, null, this.veil, true); else this.unfade(); }
    this.count = { shaded: due, calls: r.info.render.calls, triangles: r.info.render.triangles, ms: performance.now() - t0 }; this.drawn = (this.drawn ?? 0) + 1;
  }
  // The shadows of one lamp, all of them or those of what stands in the `box`. What throws a shadow is in the same place of its map as the shadow is.
  cast(light, box) {
    const { shadow } = light; shadow.needsUpdate = true; light.userData.at = null; if (!shadow.map || box?.isEmpty()) return;
    let at = null; if (box) { const { min, max } = local.copy(box).applyMatrix4(shadow.matrix); const by = (Math.ceil(shadow.radius) + 3) / shadow.map.width; at = [min.x, min.y, max.x, max.y]; light.userData.at = [min.x - by, min.y - by, max.x + by, max.y + by]; }
    for (const rt of [shadow.map, shadow.mapPass]) only(rt, at, Math.ceil(shadow.radius) + 3);
  }
  // Only what is behind the window is another picture now. A browser throws away what is on the canvas once it has shown it, so the room is kept as it was, with
  // where the window can be seen in it, and the two are put together again.
  drawPane(shows = true) {
    const r = this.renderer, { pane, time } = this.shell, k = this.store(pane);
    if (!k.glass) {
      const [glass] = pane.children, m = glass.material, mask = { value: null }; Object.assign(k, { mask, white: new THREE.MeshBasicMaterial({ toneMapped: false }), scene: new THREE.Scene() });
      k.glass = new THREE.ShaderMaterial({ uniforms: { ...m.uniforms, uSeen: mask }, vertexShader: m.vertexShader, fragmentShader: `uniform sampler2D uSeen; ${m.fragmentShader.replace(/\}\s*$/, 'gl_FragColor.a = texelFetch(uSeen, ivec2(gl_FragCoord.xy), 0).r; }')}`, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
      const o = new THREE.Mesh(glass.geometry, k.glass); o.frustumCulled = false; k.scene.add(o); k.now = false; // the room may have been kept for the player before, without where the window is
    }
    if (!k.now) {
      this.paint(false); this.scene.matrixWorldAutoUpdate = true; k.room = this.sheet.copy(k.room ?? undefined); k.whole.uniforms.t.value = k.room; k.now = true; r.setClearColor(0, 1);
      this.within(this.f, () => { r.clear(true, false, false); pane.overrideMaterial = k.white; r.render(pane, this.camera); pane.overrideMaterial = null; if (this.shell.theirs) this.clearOnes(() => r.render(this.scene, this.camera)); }); k.mask.value = this.sheet.copy(k.mask.value ?? undefined);
    }
    if (this.lived !== time.value) { this.lived = time.value; this.shell.live(); } this.sheet.over(k.whole); this.within(this.f, () => r.render(k.scene, this.camera), { fine: false }); this.corners(this.f); if (shows) this.sheet.show();
  }
  // A disc that turns, and a display that counts: of a room that stands still otherwise only the part of the picture with the player in it is drawn anew.
  // The rain on a window behind it goes on all around it, so close by the two are drawn anew together.
  drawPlayer() {
    this.sung = (this.sung ?? 0) + 1; if (blind()) return;
    this.borrow(() => {
      const r = this.renderer, s = this.scene, { pane, theirs, alive } = this.shell, rains = alive === 'pane' && !this.calm;
      if (rains) this.drawPane(false); else if (!this.sheet.holds(this)) { this.paint(false); s.matrixWorldAutoUpdate = true; return; }
      const { x, y, w, h } = this.playerAt(); if (w <= 0 || h <= 0) return; this.far(); s.updateMatrixWorld();
      const outside = () => { if (pane.children.length) r.render(pane, this.camera); };
      this.within(this.f, () => { r.setClearColor(this.page, 1); r.clear(); if (theirs) outside(); r.render(s, this.camera); if (!theirs) outside(); }, { part: { x, y, w, h } }); this.sheet.show();
    });
  }
  // Where in the window the player is, with the light it throws on what it stands on.
  playerAt() {
    const { f, player: { group, foot } } = this, { min, max } = group.userData.size, wide = Math.max(1, foot.x + 0.3, max.x, -min.x), deep = Math.max(1, foot.z + 0.3, max.z, -min.z), at = new THREE.Vector3(), box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const x of [-wide, wide]) for (const y of [0, Math.max(0.62, max.y)]) for (const z of [-deep, deep]) { const [u, v] = this.screen(group.localToWorld(at.set(x, y, z))); box[0] = Math.min(box[0], u); box[1] = Math.min(box[1], v); box[2] = Math.max(box[2], u); box[3] = Math.max(box[3], v); }
    const [l, t, r, b] = [Math.max(0, Math.floor(box[0])), Math.max(0, Math.floor(box[1])), Math.min(f.w, Math.ceil(box[2])), Math.min(f.h, Math.ceil(box[3]))]; return { x: f.x + l, y: f.y + t, w: r - l, h: b - t };
  }
  // The room without what is behind the window, until it is drawn again. `of`: which window.
  store(of) {
    const { width: x, height: y } = this.canvas, k = this.kept; if (k && k.x === x && k.y === y && k.of === of) return k; this.letKept();
    return (this.kept = { x, y, of, room: null, now: false, whole: new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: FLAT, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, 1.0); }' }) });
  }
  // Only what is clear, and all black: the outside must not be drawn over it.
  clearOnes(job) { const s = this.scene, was = new Map(); s.traverseVisible((o) => { if (o.isMesh && ![].concat(o.material).some((m) => m.transparent)) was.set(o, o.layers.mask); }); for (const o of was.keys()) o.layers.mask = 0; s.overrideMaterial = this.black ??= new THREE.MeshBasicMaterial({ color: 0, toneMapped: false }); try { job(); } finally { s.overrideMaterial = null; for (const [o, mask] of was) o.layers.mask = mask; } }
  letKept() { const k = this.kept; if (!k) return; for (const o of [k.room, k.mask?.value, k.white, k.whole, k.glass]) o?.dispose(); this.kept = null; }

  // Everything it needs of the graphics card, before anybody sees any of it.
  async ready() {
    const r = this.renderer, { scene, shell } = this, both = () => this.borrow(() => [r.compileAsync(scene, this.camera), shell.pane.children.length && r.compileAsync(shell.pane, this.camera)]);
    const shown = []; scene.traverse((o) => { if (!o.visible && o !== this.ring) { o.visible = true; shown.push(o); } }); // also what is only there from close by
    if (shell.S.shine) { r.setRenderTarget(this.mirror.rt); r.compile(scene, this.camera); }
    const all = both(); for (const o of shown) o.visible = false; await Promise.all(all);
  }
  // A Mac gets a program ready for good only when something is first drawn with it, and that takes longer than a picture may. For a whole room these were seconds in which the page stood
  // still. So one thing of each kind is drawn by itself before, onto a single pixel that nobody sees, and after whatever took a while the page has its turn: once it is drawn, and once the
  // card is done with it, which holds up the page too. `rest` waits for that and says whether there is still a point to this.
  async warm(rest) {
    if (blind()) return true;
    const r = this.renderer, gl = r.getContext(), px = new Uint8Array(4), kinds = new Map(), { scene, camera, shell } = this, spot = { x: 0, y: this.H - 1, w: 1, h: 1 };
    for (const of of [scene, shell.pane]) of.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const kind = r.properties.get(m).currentProgram; if (kind && !kinds.has(kind)) kinds.set(kind, [of, o]); } });
    let since = performance.now(); const turn = async () => { if (performance.now() - since < SLICE) return true; const on = await rest(); since = performance.now(); return on; };
    this.see(true); this.sheet.open(this, { part: true });
    for (const [of, one] of kinds.values()) {
      const jobs = [() => this.within(spot, () => r.render(of, camera))]; if (of === scene && shell.S.shine) jobs.push(() => this.mirror.draw());
      for (const job of jobs) {
        this.alone(of, one, () => this.borrow(job)); gl.flush(); if (!await turn()) return false;
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (!await turn()) return false;
      }
    }
    return true;
  }
  // Does something while there is only this one thing in the scene, wherever it is and whether or not it is there just now.
  alone(scene, one, job) {
    const was = new Map(), put = (o, seen) => { if (!was.has(o)) was.set(o, o.visible); o.visible = seen; }, culled = one.frustumCulled;
    scene.traverse((o) => { if (o.isMesh) put(o, false); }); for (let o = one; o; o = o.parent) put(o, true); one.frustumCulled = false;
    try { job(); } finally { for (const [o, seen] of was) o.visible = seen; one.frustumCulled = culled; }
  }
  // Nobody is here any more. Whatever it made is let go, on the graphics card too.
  dispose() {
    const r = this.renderer, prints = new Set(); this.gone = true;
    this.stuffed.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const u = r.properties.get(m).uniforms; for (const k of ['uPrint']) if (u?.[k]?.value?.isTexture) prints.add(u[k].value); } });
    for (const t of [...prints, ...Object.values(this.prints ?? {})]) t.dispose(); for (const [t, o] of [...this.furniture]) this.drop(t, o);
    for (const o of [this.body, this.ledge, this.rack]) o?.userData.dispose?.(); this.row.dispose(); this.letKept(); this.unfade(); this.veil?.dispose(); this.shell?.dispose(); this.cube.dispose(); this.mirror?.dispose(); this.around?.dispose(); this.studio?.dispose(); this.byRough?.dispose(); this.black?.dispose();
    this.twin.dispose(); this.player.dispose();
    for (const l of [this.key, this.main, this.near]) l.dispose(); for (const { a, b, c } of this.shades) for (const rt of [a, b, c]) rt.dispose(); this.depth.dispose(); this.blur.dispose(); this.nooks?.geometry.dispose(); this.nooks?.material.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose();
    letKitGo(); letShapesGo(); letTilesGo(); whenScanned(() => {}); if (this.own) r.dispose();
  }

  // ---------- what is under a finger ----------
  ray(x, y) { const c = (this.caster ??= new THREE.Raycaster()); c.layers.enableAll(); c.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera); return c; }
  onFloor(x, y) { const { ray } = this.ray(x, y), t = -ray.origin.y / ray.direction.y; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  onHeight(x, y, h) { const { ray } = this.ray(x, y), t = (h - ray.origin.y) / ray.direction.y; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  onWall(x, y) { const { ray } = this.ray(x, y), t = (BACK - ray.origin.z) / ray.direction.z; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  // The same for lounge/moving.js, in numbers from the back left corner of the floor.
  get eye() {
    return this.seer ??= { ray: (x, y) => { const { origin: o, direction: d } = this.ray(x, y).ray; return [[o.x + W / 2, o.y, o.z + D / 2], [d.x, d.y, d.z]]; }, spot: ([x, y, z]) => this.screen(new THREE.Vector3(x - W / 2, y, z - D / 2)) };
  }
  // Gives what is there: a thing, or the part of the shelf it is.
  pick(x, y) { return this.picks(x, y)[0] ?? null; }
  // All that is there, the nearest first.
  picks(x, y) {
    const c = this.ray(x, y), box = (this.box ??= new THREE.Box3()), at = new THREE.Vector3(), out = []; let near = Infinity;
    const hits = c.intersectObjects([this.board, this.stuffed].filter(Boolean), true).filter((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return h.object.layers.mask !== 4; });
    for (const h of hits) {
      let o = h.object, best = null; while (o && !o.userData.thing && o !== this.board) o = o.parent;
      if (o === this.ledge) best = { part: 'ledge', disc: h.instanceId !== undefined ? this.ledge.userData.ids[h.instanceId] : null, thing: this.doc.board }; else if (o === this.rack) best = { part: 'rack', disc: h.instanceId !== undefined ? this.rack.userData.ids[h.instanceId] : null, thing: this.doc.board }; else if (o === this.body || o === this.board) best = { part: 'board', thing: this.doc.board }; else if (o) best = { thing: o.userData.thing };
      if (best && !out.some((k) => k.thing === best.thing && (k.part === 'ledge') === (best.part === 'ledge'))) out.push(best); if (out.length === 1 && near === Infinity) near = h.distance;
    }
    // small and thin things are hard to hit, so what is around them counts too
    if (this.deco && (!out.length || PIECES[out[0].thing.is].lies)) { let best = null; for (const o of this.stuffed.children) { if (!o.visible || PIECES[o.userData.thing.is].lies) continue; box.setFromObject(o); if (c.ray.intersectBox(box, at) && at.distanceTo(c.ray.origin) < near) { near = at.distanceTo(c.ray.origin); best = { thing: o.userData.thing }; } } if (best) return [best, ...out.filter((k) => k.thing !== best.thing)]; }
    return out;
  }
  // How far away the first of one's own things on the sideboard is. What is behind that can't be pressed.
  #mine(c) { const [h] = c.intersectObjects(riders(this.doc, this.doc.board).map((t) => this.furniture.get(t)).filter(Boolean), true).filter((h) => h.object.visible && h.object.layers.mask !== 4); return h?.distance ?? Infinity; }
  pickCase(x, y) { const c = this.ray(x, y); let best = -1, near = this.#mine(c); this.row.cases.forEach((k, i) => { if (!k.group?.parent) return; const [h] = c.intersectObject(k.hit, false); if (h && h.distance < near) { near = h.distance; best = i; } }); return best; }
  // The key there. Those that can be missed by `by` pixels are the ones that do no harm: the others are small and beside them, so for these it says false if one of them was nearly hit.
  pickKey(x, y, by) {
    const { hits } = this.player, c = this.ray(x, y), [on] = c.intersectObjects(hits, false), mine = this.#mine(c); if (on) return mine > on.distance && on.object.userData.key; if (!by) return null;
    const [near] = hits.map((h) => { const [u, v] = this.screen(h.getWorldPosition(new THREE.Vector3())); return [Math.hypot(u - x, v - y), h.userData.key, h]; }).sort((a, b) => a[0] - b[0]); return near[0] >= by || mine < c.ray.origin.distanceTo(near[2].getWorldPosition(new THREE.Vector3())) ? null : ['prev', 'play', 'next'].includes(near[1]) && near[1];
  }
  screen(v) { const p = v.clone().project(this.camera); return [(p.x * 0.5 + 0.5) * this.w, (0.5 - p.y * 0.5) * this.h]; }
}
export { SHELLS, PLACES, STEP };
