// The scene and everything that draws it.
import * as THREE from 'three';
import './lamps.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { surroundings } from '../cd/stage.js';
import { Player } from '../cd/player.js';
import { air, lamp as lampTint, roomTint } from '../cd/materials.js';
import { readLook } from '../lib/looks.ts';
import { FLAT, paintInto, paintTiles, target } from './tiles.js';
import { ROOM, under, whenScanned } from './stuff.js';
import { PIECES, build } from './pieces.js';
import { L, R, BACK, SHELLS, buildShell, wallShade } from './shells.js';
import { PLACES, SPOT, STEP, boardAt, standing } from './doc.js';
import { Row, buildLedge, buildRack, clearMaterials, sheets } from './discs.js';
import { byId, coverCanvas } from './records.js';
import { print } from '../cd/case.js';

const DEG = Math.PI / 180, { w: W, d: D, h: H } = ROOM, TAN = 2 * Math.tan(12 * DEG), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHUT = 4; // the layer of what keeps light from floor and walls

export class World {
  constructor(canvas, { calm = false } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, failIfMajorPerformanceCaveat: false, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap; r.autoClear = false; r.info.autoReset = false;
    r.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
    this.calm = calm; this.dpr = Math.min(window.devicePixelRatio || 1, 2); this.canvas = canvas;
    paintTiles(r); whenScanned(() => this.stir(true));
    const s = this.scene = new THREE.Scene(); s.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(24, 1, 1, 160); this.camera.layers.enable(1);
    this.view = { x: 0, y: 7.2, z: -3, az: 0, el: 9, h: 20 }; this.look = { az: 0, el: 0, x: 0, near: 0, deco: 0 }; this.aim = { ...this.look }; this.close = 0;
    this.lights(); this.occlusion();
    this.furniture = new Map(); this.stuffed = new THREE.Group(); s.add(this.stuffed);
    this.board = new THREE.Group(); s.add(this.board); this.top = new THREE.Group(); this.board.add(this.top);
    this.player = new Player(); this.player.group.position.set(SPOT.player[0], PIECES.sideboard.top, SPOT.player[1]); this.board.add(this.player.group); this.player.display.idle('INSERT DISC');
    this.player.group.traverse((o) => { if (o.isMesh && o.layers.mask !== 4) o.layers.enable(0); });
    for (const o of [this.player.body]) o.layers.enable(SHUT);
    this.row = new Row(() => this.stir(true), (c) => this.dress(c.group)); this.row.group.position.set(SPOT.player[0], PIECES.sideboard.top, SPOT.player[1]); this.board.add(this.row.group);
    this.mark(); this.lit = { value: 1 }; this.slow = 0; this.last = 0; this.frames = [];
    sheets(() => this.stir());
  }
  stir(shadows = false) { this.due = true; if (shadows) this.shade = true; this.wake?.(); }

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
    this.shades = [[floor, W, D, 7, under], [wall, W, H, 5.5, wallShade]].map(([cam, w, h, far, uniform]) => { const px = 14, a = rt(Math.round(w * px), Math.round(h * px), { depthBuffer: true, samples: 0 }), b = rt(a.width, a.height), c = rt(a.width, a.height); uniform.value = c.texture; return { cam, w, h, far, a, b, c }; });
  }
  drawShades() {
    const r = this.renderer, s = this.scene, bg = s.background; s.overrideMaterial = this.depth; s.background = null; const auto = r.shadowMap.enabled; r.shadowMap.enabled = false;
    for (const { cam, w, h, far, a, b, c } of this.shades) {
      cam.updateMatrixWorld(); this.depth.uniforms.uFar.value = far; r.setRenderTarget(a); r.setClearColor(0, 1); r.clear(); r.render(s, cam);
      const near = 0.055, wide = 0.24; this.blur.uniforms.t.value = a.texture; this.blur.uniforms.by.value.set(near / w, 0, wide / w, 0); s.overrideMaterial = null; paintInto(r, b, this.blur); this.blur.uniforms.t.value = b.texture; this.blur.uniforms.by.value.set(0, near / h, 0, wide / h); paintInto(r, c, this.blur); s.overrideMaterial = this.depth;
    }
    s.overrideMaterial = null; r.shadowMap.enabled = auto; r.setRenderTarget(null);
  }

  // ---------- a room ----------
  show(doc, ids) {
    const look = readLook(doc.look), known = this.shell?.name === doc.shell && this.lookCode === doc.look, r = this.renderer;
    const finish = JSON.stringify(doc.finish), wall = () => { const c = new THREE.Color(doc.finish?.wall?.[1] ?? look.changes.room ?? this.shell.S.wall); air.value.copy(c); const peak = Math.max(c.r, c.g, c.b); roomTint.value.copy(c).multiplyScalar(0.92 / Math.max(peak, 0.35)).lerp(new THREE.Color(1, 1, 1), 0.12); this.key.color.set(this.shell.S.key.colour); this.fill.color.set(this.shell.S.fill.colour); };
    this.doc = doc; if (known && this.finish !== finish) { this.shell.wear(doc.finish); wall(); } this.finish = finish;
    if (!known) {
      this.shell?.dispose(); if (this.shell) this.scene.remove(this.shell.group);
      this.mirror ??= this.makeMirror();
      const shell = this.shell = buildShell(doc.shell, look, r, this.mirror, doc.finish, () => this.stir()); this.scene.add(shell.group); this.lookCode = doc.look;
      const S = shell.S; this.around?.dispose(); this.studio?.dispose();
      this.around = surroundings(r, S.env); this.studio = surroundings(r, look); this.scene.environment = this.around.texture; this.scene.environmentIntensity = S.env.power;
      const k = S.key; this.key.position.set(...k.from); this.key.target.position.set(...k.to); this.key.angle = k.angle; this.key.penumbra = 0.4; this.key.color.set(k.colour); this.keyPower = k.power; this.key.intensity = k.power; this.key.shadow.radius = k.blur; this.key.map = shell.cookie.texture;
      const far = this.key.position.length(); this.key.shadow.camera.near = Math.max(4, far - 30); this.key.shadow.camera.far = far + 34;
      this.key.updateMatrixWorld(); this.key.target.updateMatrixWorld(); shell.shine(this.key); shell.live();
      this.fill.position.set(...S.fill.at); this.fill.intensity = S.fill.power; this.fill.color.set(S.fill.colour);
      this.near.color.set(look.sun.colour ?? '#ffffff'); this.near.shadow.radius = look.sun.blur; this.sun = look.sun;
      wall(); lampTint.value.set(look.lamp).convertLinearToSRGB();
      this.player.wear(look, () => this.stir()); this.player.update(0); this.dress(this.player.group); for (const m of clearMaterials()) { m.envMap = this.studio.texture; m.envMapIntensity = 0.8; } this.row.group.traverse((o) => o.isMesh && this.envOf(o)); this.board.userData.known = null;
    }
    this.lit.value = 1; this.ids = ids;
    this.place(); this.stir(true);
  }
  envOf(o) { for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && m.envMap !== this.studio.texture) { m.envMap = this.studio.texture; m.needsUpdate = true; } }
  dress(group) { group.traverse((o) => { if (o.isMesh) this.envOf(o); }); }

  // Put everything where the document says. What was there already is only moved.
  place(but) {
    const { doc } = this, seen = new Set(), b = boardAt(doc);
    const key = `${doc.board.tint} ${doc.ledge.join()} ${this.ids.join()}`;
    if (this.board.userData.known !== key) {
      this.board.userData.known = key; for (const o of [this.body, this.ledge, this.rack]) if (o) { o.removeFromParent(); o.userData.dispose?.(); }
      const on = new Set(doc.ledge), rest = this.ids.filter((id) => !on.has(id)); this.order = this.hold ?? [...doc.ledge, ...rest];
      this.body = build('sideboard', doc.board.tint); const wood = this.body.children.find((m) => m.name === 'wood').material;
      this.ledge = buildLedge(doc.ledge, wood); this.rack = buildRack(rest, wood); this.rack.position.set(SPOT.rack, PIECES.sideboard.top, 0.1);
      this.board.add(this.body, this.ledge, this.rack); this.small(this.body); this.row.fill(this.order);
      for (const o of [this.body, this.rack, this.ledge]) o.traverse((m) => m.layers.enable(SHUT));
      this.body.userData.thing = this.ledge.userData.thing = this.rack.userData.thing = doc.board;
    }
    this.board.position.set(b.x, 0, b.z); this.board.rotation.y = b.ry; this.ledge.position.z = b.turn ? L - b.x * (b.turn > 0 ? 1 : -1) : BACK - b.z; if (b.turn) this.ledge.position.z = -(Math.abs(L) - Math.abs(b.x));
    for (const t of [...doc.things, ...doc.wall]) {
      seen.add(t); let o = this.furniture.get(t); const id = `${t.is} ${t.tint} ${t.disc ?? ''}`;
      if (o && o.userData.id !== id) { this.drop(t, o); o = null; }
      if (!o) { o = build(t.is, t.tint, { lit: this.lit, map: t.disc ? this.printOf(t.disc) : null }); o.userData.id = id; o.userData.thing = t; this.furniture.set(t, o); this.stuffed.add(o); this.small(o); o.traverse((m) => { if (m.isMesh && !['rug', 'fringe'].includes(m.name) && !PIECES[t.is].hangs) m.layers.enable(SHUT); }); }
      const p = standing(doc, t); o.position.set(p.x, p.y + (t === but?.thing ? but.lift : 0), p.z); o.rotation.y = p.ry;
      // rugs lie a hair apart, so that they never fight over who is on top
      if (PIECES[t.is].lies) o.position.y = 0.004;
    }
    for (const [t, o] of this.furniture) if (!seen.has(t)) this.drop(t, o);
    this.setLamps(); this.stir(true);
  }
  // Little parts aren't worth drawing a second time in the shine of the floor.
  small(o) { o.traverse((m) => { if (['bulb', 'metal', 'brass', 'cord', 'dark', 'soil', 'discs', 'clay', 'stem', 'fringe', 'card'].includes(m.name)) { m.layers.disable(0); m.layers.enable(1); } }); }
  drop(t, o) { o.removeFromParent(); o.userData.dispose(); this.furniture.delete(t); }
  printOf(id) { const kept = (this.prints ??= {}); return (kept[id] ??= Object.assign(new THREE.CanvasTexture(coverCanvas(byId[id], 512)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })); }
  setLamps() {
    const S = this.shell.S, all = [...this.doc.things, ...this.doc.wall].filter((t) => PIECES[t.is].lamp).sort((a, b) => PIECES[b.is].lamp.power - PIECES[a.is].lamp.power), lit = S.lit, v = new THREE.Vector3();
    this.lit.value = Math.max(0.35, lit);
    // a dark room with hardly a lamp in it is a little lighter all over
    const bare = S.dark && !S.neon && !S.dusk ? clamp(1 - all.reduce((n, t) => n + PIECES[t.is].lamp.power, 0) / 160, 0, 1) : 0; this.fill.intensity = S.fill.power + 420 * bare; this.scene.environmentIntensity = S.env.power + Math.max(0, 0.9 - S.env.power) * bare;
    this.lamps.forEach((l, i) => {
      const t = all[i]; if (!t) { l.intensity = 0; if (!i) this.main.intensity = 0; return; }
      const { at, power, up, down, warm: own } = PIECES[t.is].lamp, p = standing(this.doc, t); v.set(...at).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.ry).add(p);
      const warm = (typeof own === 'function' ? own(t.tint) : own) ?? { rust: '#ffbf94', honey: '#ffd09c', olive: '#f2d8a0' }[t.tint] ?? (S.window?.side === 'back' ? '#ffcb98' : '#ffdcb6'); l.color.set(warm); l.position.copy(v); l.intensity = power * lit * (up < 0 ? 0.62 : 1); l.distance = up; l.decay = up < 0 ? 2 : down;
      if (!i) { const m = this.main; m.color.set(warm); m.position.copy(v); m.target.position.set(v.x, 0, v.z); const cone = up < 0 ? 0.36 : down; m.angle = Math.acos(cone) + 0.05; m.intensity = power * lit * (up < 0 ? 0.62 : 1.05); m.penumbra = up < 0 ? 0.35 : 0.2; l.decay = up < 0 ? cone : 2; m.shadow.camera.near = up < 0 ? 3.4 : 2.2; }
    });
  }

  makeMirror() {
    const refl = new Reflector(new THREE.PlaneGeometry(200, 200), { textureWidth: 1024, textureHeight: 640, multisample: 0, clipBias: 0.003 }), rt = refl.getRenderTarget(), matrix = { value: new THREE.Matrix4() };
    rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; refl.rotation.x = -Math.PI / 2; refl.position.y = 0.002; refl.updateMatrixWorld(); const back = refl.matrixWorld.clone().invert(), draw = refl.onBeforeRender.bind(refl), cam = refl.getReflectionCamera(this.camera); cam.layers.set(0);
    return { map: { value: rt.texture }, matrix, draw: () => {
      const r = this.renderer, hid = [this.shell.floor, this.player.group, this.ledge, this.rack, ...[...this.furniture.values()].filter((o) => PIECES[o.userData.thing.is].wall), ...[...this.furniture.values()].filter((o) => PIECES[o.userData.thing.is].lies)]; for (const o of hid) o.visible = false; const auto = r.shadowMap.autoUpdate; r.autoClear = true; r.setClearColor(0x05070a, 1);
      draw(r, this.scene, this.camera); matrix.value.multiplyMatrices(refl.material.uniforms.textureMatrix.value, back); r.autoClear = false; r.shadowMap.autoUpdate = auto;
      const m = this.shell.pane.children[0]?.material; if (m) { r.setRenderTarget(rt); r.render(this.shell.pane, cam); r.setRenderTarget(null); } for (const o of hid) o.visible = true;
    } };
  }

  // A ring on the floor, or a frame on the wall, around what is chosen.
  mark() {
    const m = this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uSize: { value: new THREE.Vector3() }, uInk: { value: new THREE.Color() }, uBad: { value: 0 } }, vertexShader: 'varying vec2 p; uniform vec3 uSize; void main() { p = position.xy * (uSize.xy + 2.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, position.z, 1.0); }',
      fragmentShader: 'varying vec2 p; uniform vec3 uSize, uInk; uniform float uBad; void main() { vec2 h = uSize.xy * 0.5 + 0.25; float r = uSize.z > 0.5 ? min(h.x, h.y) : 0.7; vec2 q = abs(p) - h + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r, w = fwidth(d); float line = smoothstep(0.07 + w, 0.07, abs(d)), in_ = smoothstep(w, -w, d); vec3 c = mix(uInk, vec3(0.93, 0.25, 0.20), uBad); float a = max(line * 0.95, in_ * (0.08 + 0.26 * uBad)); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }' }));
    m.visible = false; m.renderOrder = 9; this.scene.add(m);
  }
  choose(t, bad = false) {
    const m = this.ring; this.bad(t, bad); if (!t) { if (m.visible) this.stir(); m.visible = false; return; }
    const def = PIECES[t.is], u = m.material.uniforms, p = t === this.doc.board ? { ...boardAt(this.doc), y: 0 } : standing(this.doc, t);
    u.uSize.value.set(def.size[0], def.size[1], def.round ? 1 : 0); u.uInk.value.set(this.shell.S.dark ? '#ffffff' : '#1d1d1f'); u.uBad.value = bad ? 1 : 0;
    if (def.wall) { m.position.set(p.x, p.y, BACK + 0.06); m.rotation.set(0, 0, 0); } else { m.position.set(p.x, p.y + (p.y ? 0.03 : def.lies ? 0.24 : 0.2), p.z); if (def.hangs) m.position.y = 0.2; m.rotation.set(-Math.PI / 2, 0, p.ry, 'YXZ'); m.rotation.set(-Math.PI / 2, 0, 0); m.rotation.z = p.ry; }
    m.visible = true; this.stir();
  }
  bad(t, bad) {
    if (this.redden && (this.redden !== t || !bad)) { this.furniture.get(this.redden)?.traverse((o) => { if (o.material?.emissive) o.material.emissive.set(0); }); this.redden = null; }
    if (t && bad) { this.furniture.get(t)?.traverse((o) => { if (o.material?.emissive) { o.material.emissive.set('#8a1a10'); o.material.emissiveIntensity = 0.55; } }); this.redden = t; }
  }

  // ---------- the eye ----------
  resize(w, h) { this.w = w; this.h = h; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.stir(); if (this.doc) this.draw(); }
  // How the room is looked at, and how the shelf is.
  roomView() {
    const a = this.w / this.h, S = this.shell.S.view, tall = a < 0.95, h = Math.max(21.2, (tall ? 20 : 30) / a), l = this.look, loose = clamp((32 - h * a) / 2, 0, 9), up = (tall ? -3.4 : -2.5) * l.deco;
    const near = (1 - 0.42 * l.near) * (1 + (tall ? 0 : 0.12) * l.deco), focus = { west: -2.2, east: 2.2 }[this.doc.board.place] ?? 0;
    return { x: clamp(l.x, -loose - 7 * l.near, loose + 7 * l.near) + focus * (tall ? 1.4 : 1), y: (tall ? 8.8 : 8.3) + up - 1.2 * l.near, z: -3, az: S.az * (tall ? 0.5 : 1) + l.az, el: S.el + l.el, h: h * near };
  }
  // Look round by so much of the picture, and come nearer.
  turn(dx, dy) {
    const v = this.roomView(), wide = v.h * this.w / this.h, loose = clamp((32 - wide) / 2, 0, 9) + 7 * this.aim.near, a = this.aim, k = loose > 1 ? 0.35 : 1;
    a.az = clamp(a.az - dx * 34 * k, -13, 13); a.el = clamp(a.el + dy * 16, -5, 8); a.x = clamp(a.x - dx * wide * 0.9, -loose, loose); this.wake?.();
  }
  nearer(by) { this.aim.near = clamp(this.aim.near + by, 0, 1); this.turn(0, 0); }
  shelfView() {
    const tall = this.w < this.h * 0.95, b = boardAt(this.doc), v = tall ? { y: 0.62, z: -0.9, el: 16, h: 4.3, w: 2.15 } : { y: 0.40, z: -0.9, el: 15.5, h: 3.3, w: 3.7 }, c = Math.cos(b.ry), s = Math.sin(b.ry), px = SPOT.player[0], pz = SPOT.player[1] + v.z;
    return { x: b.x + px * c + pz * s, y: PIECES.sideboard.top + v.y, z: b.z - px * s + pz * c, az: b.ry / DEG + this.look.az * 0.12, el: v.el + this.look.el * 0.1, h: Math.max(v.h, v.w / (this.w / this.h)) };
  }
  see() {
    const a = this.roomView(), b = this.shelfView(), k = this.close, c = this.camera, h = a.h * (b.h / a.h) ** k, t = clamp((a.h - h) / Math.max(0.001, a.h - b.h), 0, 1), m = (p, q, s) => p + (q - p) * s;
    // what is looked at gets to its place as quickly as the distance shrinks, so it's a straight way in
    const turn = k * k * (3 - 2 * k), v = { x: m(a.x, b.x, t), y: m(a.y, b.y, t), z: m(a.z, b.z, t), az: m(a.az, b.az, turn), el: m(a.el, b.el, turn), h }, dist = h / TAN, az = v.az * DEG, el = v.el * DEG;
    c.position.set(v.x + dist * Math.sin(az) * Math.cos(el), v.y + dist * Math.sin(el), v.z + dist * Math.cos(az) * Math.cos(el)); c.lookAt(v.x, v.y, v.z); c.near = Math.max(0.3, dist * 0.12); c.far = dist + 60; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.dist = dist;
    // nothing may stand between the eye and the shelf
    const from = c.position, to = new THREE.Vector3(v.x, v.y, v.z), d = to.clone().sub(from), n = d.length(); d.normalize(); const q = new THREE.Vector3();
    for (const [t, o] of this.furniture) { const def = PIECES[t.is]; if (def.wall || def.lies) continue; q.copy(o.position).sub(from); const along = q.dot(d), off = Math.hypot(q.x - d.x * along, q.z - d.z * along), big = Math.max(...def.size) / 2; const hide = k > 0.25 && along < n - 1 && off < big + h * this.w / this.h / 2 * clamp(along / n, 0, 1) + 0.4 && standing(this.doc, t).of !== this.doc.board; if (o.visible === hide) { o.visible = !hide; this.shade = true; } }
  }
  far() { // little of the player can be seen from the other side of the room
    const all = this.close > 0.12, p = this.player; if (this.fine === all) return; this.fine = all;
    p.group.traverse((o) => { if (o.isMesh && (o.geometry.type === 'SphereGeometry' || o.geometry.type === 'CircleGeometry')) o.visible = all; });
    for (const k of Object.values(p.keys)) k.children.forEach((o, i) => { o.visible = all || i === 1; }); p.pauseGlyph.visible = false; p.glow.visible = p.seam.visible = false;
  }

  tick(now) {
    const dt = Math.min(0.2, (now - this.last) / 1000 || 0.016); this.last = now; let moved = false;
    for (const k of ['az', 'el', 'x', 'near', 'deco']) { const to = this.aim[k], v = this.look[k], n = this.calm ? to : Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - 0.0009 ** dt); if (n !== v) { this.look[k] = n; moved = true; } }
    if (this.row.out > 0 || this.row.group.children.length || this.row.cursor !== this.row.aim) if (this.row.update(dt, this.calm)) { moved = true; this.shadeNear = true; }
    if (this.player.display.update(now, 0, [])) moved = moved || this.close > 0.1;
    if (moved) this.due = true;
    // the rain and the leaves: gently, and not at all for who wants no movement
    let airs = false; if (this.shell?.alive && !this.calm && !this.still) { const every = this.shell.alive === 'pane' ? 45 : 90; if (now - (this.blew ?? 0) > every) { this.shell.time.value += Math.min(0.12, (now - (this.blew ?? now)) / 1000); this.blew = now; if (this.shell.alive === 'pane') { if (this.close < 0.5) airs = true; } else { this.shell.shine(this.key); this.due = true; } } }
    const drew = this.due; if (this.due) this.draw(); else if (airs) this.drawPane();
    return drew;
  }
  draw() {
    const r = this.renderer, s = this.scene, t0 = performance.now(); this.due = false; r.info.reset();
    this.see(); this.far();
    const c = this.close, look = this.sun; this.near.intensity = look ? look.power * 0.85 * (this.shell.S.close ?? 1) * c * c : 0; this.key.intensity = this.keyPower * (1 - 0.55 * c); 
    if (look) { const b = this.board, at = new THREE.Vector3(SPOT.player[0], PIECES.sideboard.top, SPOT.player[1]); b.updateMatrixWorld(); this.near.target.position.copy(b.localToWorld(at.clone())); this.near.position.copy(b.localToWorld(at.add(new THREE.Vector3(...look.from)))); }
    s.updateMatrixWorld();
    this.wasShaded = !!this.shade; if (this.shade) { this.key.shadow.needsUpdate = this.main.shadow.needsUpdate = true; this.nearDue = true; this.drawShades(); this.shade = false; }
    if ((this.shadeNear || this.nearDue) && c > 0.02) { this.near.shadow.needsUpdate = true; this.shadeNear = this.nearDue = false; }
    if (this.shell.S.shine && this.close < 0.6) this.mirror.draw();
    this.shell.live?.(); r.setRenderTarget(null); r.setClearColor(this.shell.S.room, 1); r.clear(); r.render(s, this.camera); if (this.shell.pane.children.length) r.render(this.shell.pane, this.camera);
    this.count = { shaded: this.wasShaded, calls: r.info.render.calls, triangles: r.info.render.triangles, ms: performance.now() - t0 }; this.drawn = (this.drawn ?? 0) + 1;
  }
  drawPane() { const r = this.renderer; this.shell.live(); r.setRenderTarget(null); r.render(this.shell.pane, this.camera); }

  // ---------- what is under a finger ----------
  ray(x, y) { const c = (this.caster ??= new THREE.Raycaster()); c.layers.enableAll(); c.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera); return c; }
  onFloor(x, y) { const { ray } = this.ray(x, y), t = -ray.origin.y / ray.direction.y; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  onHeight(x, y, h) { const { ray } = this.ray(x, y), t = (h - ray.origin.y) / ray.direction.y; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  onWall(x, y) { const { ray } = this.ray(x, y), t = (BACK - ray.origin.z) / ray.direction.z; return t > 0 ? ray.at(t, new THREE.Vector3()) : null; }
  // Gives what is there: a thing, or the part of the shelf it is.
  pick(x, y) {
    const c = this.ray(x, y), box = (this.box ??= new THREE.Box3()), at = new THREE.Vector3(); let best = null, near = Infinity;
    const hits = c.intersectObjects([this.board, this.stuffed].filter(Boolean), true).filter((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return h.object.layers.mask !== 4; });
    for (const h of hits) { if (h.distance >= near) continue; let o = h.object; while (o && !o.userData.thing && o !== this.board) o = o.parent; near = h.distance; if (o === this.ledge) best = { part: 'ledge', disc: h.instanceId !== undefined ? this.ledge.userData.ids[h.instanceId] : null, thing: this.doc.board }; else if (o === this.rack) best = { part: 'rack', disc: h.instanceId !== undefined ? this.rack.userData.ids[h.instanceId] : null, thing: this.doc.board }; else if (o === this.body || o === this.board) best = { part: 'board', thing: this.doc.board }; else if (o) best = { thing: o.userData.thing }; }
    // small and thin things are hard to hit, so what is around them counts too
    if (this.deco && (!best || PIECES[best.thing.is].lies)) for (const o of this.stuffed.children) { if (PIECES[o.userData.thing.is].lies) continue; box.setFromObject(o); if (c.ray.intersectBox(box, at) && at.distanceTo(c.ray.origin) < near) { near = at.distanceTo(c.ray.origin); best = { thing: o.userData.thing }; } }
    return best;
  }
  pickCase(x, y) { const c = this.ray(x, y); let best = -1, near = Infinity; this.row.cases.forEach((k, i) => { if (!k.group?.parent) return; const [h] = c.intersectObject(k.hit, false); if (h && h.distance < near) { near = h.distance; best = i; } }); return best; }
  screen(v) { const p = v.clone().project(this.camera); return [(p.x * 0.5 + 0.5) * this.w, (0.5 - p.y * 0.5) * this.h]; }
}
export { SHELLS, PLACES, STEP };
