// The room as a small box that stands on a page: cut open towards us, with walls as thick as walls are. The room itself goes on far behind whoever stands in
// it, and here it ends where its floor does. `cut` moves that end, and at 46 there is no box any more, only the room.
// The walls can only be seen from inside, and the ceiling from below. So of a box seen from above and from its right, the ceiling and the wall on the right aren't
// there by themselves, and they come in edge on, unseen, when the eye passes them on its way in. Only what hangs on that wall has to be told.
import * as THREE from 'three';
import { BACK, L, R } from './shells.js';
import { ROOM } from './stuff.js';

const { d: D, h: H } = ROOM, NEAR = 46, THICK = 1.25, BASE = 1.35, WIDE = 60; // floor and ceiling go so far to both sides
export const END = D / 2, AWAY = NEAR;

// Its cut edges, in the order of how much light they get: up, to the front, to the side.
function edges() {
  const at = [], tone = [], cutAt = [];
  const quad = (light, ...four) => { for (const i of [0, 1, 2, 0, 2, 3]) { at.push(...four[i].slice(0, 3)); tone.push(light); cutAt.push(four[i][3] ? 1 : 0); } };
  const up = 1, front = 0.86, side = 0.72, o = L - THICK, b = BACK - THICK, lo = -BASE;
  quad(up, [o, H, 0, 1], [L, H, 0, 1], [L, H, BACK], [o, H, b]); quad(up, [L, H, BACK], [R, H, BACK], [R, H, b], [o, H, b]);
  quad(front, [o, lo, 0, 1], [L, lo, 0, 1], [L, H, 0, 1], [o, H, 0, 1]); quad(front, [L, lo, 0, 1], [R, lo, 0, 1], [R, 0, 0, 1], [L, 0, 0, 1]);
  quad(side, [R, lo, BACK], [R, lo, b], [R, H, b], [R, H, BACK]); quad(side, [R, lo, 0, 1], [R, lo, BACK], [R, 0, BACK], [R, 0, 0, 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1)); g.setAttribute('ends', new THREE.Float32BufferAttribute(cutAt, 1)); return g;
}

export class Cube {
  constructor() {
    const g = this.group = new THREE.Group(), end = this.end = { value: END }; this.ink = { value: new THREE.Color() }; this.dusk = { value: 0.3 }; this.up = { value: 0 };
    this.edges = new THREE.Mesh(edges(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uEnd: end, uInk: this.ink }, vertexShader: 'attribute float tone, ends; uniform float uEnd; varying float vTone; varying vec3 vAt; void main() { vTone = tone; vAt = position; vAt.z += ends * uEnd; gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0); }', fragmentShader: 'uniform vec3 uInk; varying float vTone; void main() { gl_FragColor = vec4(uInk * vTone, 1.0); }' }));
    // What it stands on is the page, so its shadow is all there is of a floor: dark and narrow where it stands, light and wide around that. It gets wider when it is lifted.
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uDusk: this.dusk, uUp: this.up }, vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uDusk, uUp; varying vec2 p; float box(vec2 q, vec2 h, float r) { vec2 d = abs(q) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
        void main() { float near = box(p, vec2(16.9, 14.4), 1.0), wide = box(p - vec2(-1.5, 2.0), vec2(16.0, 13.6), 4.0), a = 0.62 * smoothstep(2.6 + uUp * 2.0, -1.2, near) + 0.42 * pow(smoothstep(9.5 + uUp * 3.0, -8.0, wide), 2.0); a = min(a, 0.9) * uDusk * (1.0 - 0.3 * uUp); if (a < 0.0015) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` }));
    // Past the edge of the wall that comes in one would look at the backs of its windows. This is drawn before them, without a colour, and hides them.
    this.behind = new THREE.Mesh(new THREE.PlaneGeometry(1.6, H).translate(R + 0.8, H / 2, 0), new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.behind.frustumCulled = false; this.shut = new THREE.Scene().add(this.behind); this.hides = false;
    this.shadow.renderOrder = -1; g.add(this.edges, this.shadow); for (const o of g.children) { o.frustumCulled = false; o.layers.set(1); } // the floor needn't show them
  }
  // Another room, or another colour of its walls. `page` is the colour of what it stands on.
  wear(shell, wall, page) {
    this.shell = shell; const light = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11, w = new THREE.Color(wall).convertLinearToSRGB(), p = new THREE.Color(page).convertLinearToSRGB(), dark = light(p) < 0.4;
    // It is cut through plaster: the colour of the wall, a good deal lighter, but always to be told from the page
    this.ink.value.copy(w).lerp(new THREE.Color(1, 1, 1), dark ? 0.12 : 0.42); if (dark && light(this.ink.value) < light(p) + 0.16) this.ink.value.lerp(new THREE.Color(1, 1, 1), 0.18);
    this.dusk.value = dark ? 0.62 : 0.34;
    this.long = shell.group.children.filter((o) => { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); return o.userData.part !== 'front' && o.geometry.boundingBox.max.z > END + 1; }); this.at = null;
  }
  // `z`: where the room ends, `side`: 1 if it is seen from the right, -1 from the left, `lift`: how far it is off the page
  cut(z, side, lift = 0) {
    this.end.value = z; this.group.scale.x = side; this.group.visible = z < NEAR; this.up.value = lift; this.shadow.position.y = -BASE - 0.02 - lift * 1.5;
    if (this.at === z) return; this.at = z;
    for (const o of this.long) { const { min, max } = o.geometry.boundingBox, k = (z - min.z) / (max.z - min.z); o.scale.z = k; o.position.z = min.z * (1 - k); if (max.x > WIDE - 1) o.scale.x = R / WIDE; }
  }
  // What hangs on the wall that is cut away isn't there either, until the eye is in the room.
  look(eye) {
    const { behind: b, group: g, end } = this; this.hides = g.visible && Math.abs(eye.x) < R && eye.z > end.value; b.scale.x = g.scale.x; b.position.z = end.value;
    for (const o of this.shell.group.children) { const { part, side, on: hung } = o.userData, on = part ?? hung ?? (side && side === this.shell.S.window?.side ? side : null); if (on === 'left' || on === 'right') o.visible = on === 'left' ? eye.x > L : eye.x < R; }
  }
  dispose() { for (const o of [...this.group.children, this.behind]) { o.geometry.dispose(); o.material.dispose(); } }
}
