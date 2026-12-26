// The records in a room: covers on the ledge and spines in the rack, each one drawing, and the row of real cases for close by.
import * as THREE from 'three';
import { Case, H, T, W, print } from '../cd/case.js';
import { row } from '../cd/moves.js';
import { ease } from '../cd/watch.js';
import { RECORDS, byId, coverCanvas, drawCover } from './records.js';
import { Piece, box } from './shape.js';
import { shaded } from './shells.js';

// ---------- all covers and all spines, on a sheet each ----------
const COLS = 8, ROWS = 6, SIZE = 256, SPINE = [32, 512];
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); Object.assign(t, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, flipY: false }); return { c, g: c.getContext('2d'), t }; };
let covers, spines;
export const coverSheet = () => covers.c;
export function sheets(stir) {
  if (covers) return;
  covers = sheet(COLS * SIZE, ROWS * SIZE); spines = sheet(RECORDS.length * SPINE[0], SPINE[1]);
  RECORDS.forEach((a, i) => {
    covers.g.fillStyle = a.room; covers.g.fillRect((i % COLS) * SIZE, Math.floor(i / COLS) * SIZE, SIZE, SIZE);
    const g = spines.g, [w, h] = SPINE; g.save(); g.fillStyle = a.room; g.fillRect(i * w, 0, w, h); g.translate(i * w + w / 2, 0); g.rotate(Math.PI / 2); g.textBaseline = 'middle';
    const [r, gg, b] = [1, 3, 5].map((k) => parseInt(a.room.slice(k, k + 2), 16)); g.fillStyle = r * 0.3 + gg * 0.59 + b * 0.11 > 140 ? '#1d1d1f' : '#fff'; g.font = '600 17px "Instrument Sans Variable", sans-serif'; g.fillText(a.artist, 24, 1); const x = 24 + g.measureText(a.artist).width + 14; g.globalAlpha = 0.75; g.font = '500 17px "Instrument Sans Variable", sans-serif'; g.fillText(a.title, x, 1, h - x - 14); g.restore();
  });
  const ready = () => { covers.t.needsUpdate = spines.t.needsUpdate = true; stir(); };
  RECORDS.forEach((a, i) => drawCover(covers.g, a, (i % COLS) * SIZE, Math.floor(i / COLS) * SIZE, SIZE)); ready();
}
const cellOf = (kind, n) => (kind === 'cover' ? [(n % COLS) / COLS, Math.floor(n / COLS) / ROWS, 1 / COLS, 1 / ROWS] : [n / RECORDS.length, 0, 1 / RECORDS.length, 1]);
const mats = {};
function sheetMaterial(kind) {
  if (mats[kind]) return mats[kind];
  const m = mats[kind] = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.5, map: kind === 'cover' ? covers.t : spines.t });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 cell;\nvoid main() {').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = cell.xy + vec2(uv.x, 1.0 - uv.y) * cell.zw;'); };
  m.customProgramCacheKey = () => 'sheet'; return m;
}
function many(geometry, material, kind, ids, place) {
  const g = geometry.clone(); if (kind) { const a = new Float32Array(ids.length * 4); ids.forEach((id, i) => a.set(cellOf(kind, byId[id].n), i * 4)); g.setAttribute('cell', new THREE.InstancedBufferAttribute(a, 4)); }
  const m = new THREE.InstancedMesh(g, material, ids.length), o = new THREE.Object3D(); ids.forEach((_, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); place(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); return m;
}
// The shapes of the genuine case, for where it is small.
let kit;
function parts() {
  if (kit) return kit;
  const c = new Case({ ...RECORDS[0] }, () => {}); c.build(); const [shell] = c.lidGroup.children, hinge = c.lidGroup.position.x;
  kit = { block: c.tray.userData.simple(), pane: shell.userData.simple().clone().translate(hinge, 0, 0), clear: shell.material, page: new THREE.PlaneGeometry(1.206, 1.206).translate(0.055, 0, T / 2 - 0.02), side: new THREE.PlaneGeometry(T * 0.86, H * 0.985).rotateY(-Math.PI / 2).translate(-W / 2 - 0.001, 0, 0), black: new THREE.MeshPhysicalMaterial({ color: 0x17181a, roughness: 0.38, clearcoat: 0.3 }) };
  c.strip(); return kit;
}
export const clearMaterials = () => [parts().clear, parts().black];

// ---------- the ledge: eight to a board, each leaning on the wall ----------
export const LEDGE = { gap: 1.68, up: 2.1, low: 11.7 };
export function buildLedge(ids, wood) {
  const g = new THREE.Group(), k = parts(), rows = Math.ceil(ids.length / 8), lean = -0.11;
  if (!rows) return g;
  const p = new Piece({ ground: false });
  for (let r = 0; r < rows; r++) { const y = LEDGE.low + r * LEDGE.up, w = LEDGE.gap * 8 + 0.5; p.solid(w, 0.16, 0.92, [0, y - 0.08, 0.48]); p.add('wood', box(w, 0.16, 0.92, 0.035, 2), { at: [0, y - 0.08, 0.47], seed: 0.2 + r * 0.31 }); p.add('wood', box(w, 0.2, 0.09, 0.03, 2), { at: [0, y + 0.02, 0.9], seed: 0.7 + r * 0.2 }); }
  const boards = new THREE.Mesh(p.done().wood, wood); boards.castShadow = boards.receiveShadow = true;
  const put = (o, i) => { o.position.set((i % 8 - 3.5) * LEDGE.gap, LEDGE.low + Math.floor(i / 8) * LEDGE.up + H / 2 * Math.cos(lean) + 0.012, 0.40); o.rotation.x = lean; };
  const trays = many(k.block, k.black, null, ids, put), pages = many(k.page, sheetMaterial('cover'), 'cover', ids, put), panes = many(k.pane, k.clear, null, ids, put);
  trays.castShadow = true; panes.renderOrder = 3; pages.receiveShadow = true;
  g.add(boards, trays, pages, panes); g.userData = { pages, ids, dispose() { boards.geometry.dispose(); for (const m of [trays, pages, panes]) { m.geometry.dispose(); m.dispose(); } } }; return g;
}

// ---------- the rack: the rest, with their spines to the front ----------
export function buildRack(ids, wood) {
  const g = new THREE.Group(), k = parts(), rows = ids.length > 22 ? 2 : 1, per = Math.max(12, Math.ceil(ids.length / rows)), step = T + 0.012, w = per * step + 0.34, h = rows * (H + 0.24) + 0.14;
  const p = new Piece(); p.solid(w, h, 0.1, [0, h / 2, -0.75]).solid(w, 0.12, 1.5, [0, 0.07, 0]);
  for (let r = 0; r <= rows; r++) p.add('wood', box(w, 0.11, 1.56, 0.03, 2), { at: [0, 0.075 + r * (H + 0.24), 0], seed: 0.15 + r * 0.22 });
  for (const s of [-1, 1]) p.add('wood', box(0.12, h, 1.6, 0.035, 2), { at: [s * (w / 2), h / 2, 0], axis: 1, seed: 0.5 + s * 0.2 });
  p.add('wood', box(w, h, 0.07, 0.02, 1), { at: [0, h / 2, -0.76] });
  const body = new THREE.Mesh(p.done().wood, wood); body.castShadow = body.receiveShadow = true; g.add(body); g.userData = { ids, w, h, dispose() { body.geometry.dispose(); } };
  if (ids.length) {
    const put = (o, i) => { const r = Math.floor(i / per), n = i % per, last = i === ids.length - 1 && n > 2 && n < per - 2; o.position.set(-w / 2 + 0.2 + (n + 0.5) * step + (last ? 0.12 : 0), 0.14 + (rows - 1 - r) * (H + 0.24) + H / 2, 0.02 + 0.03 * Math.sin(i * 7.3)); o.rotation.set(0, Math.PI / 2, 0); if (last) { o.rotation.order = 'ZYX'; o.rotation.z = 0.16; } };
    const boxes = many(k.block, k.black, null, ids, put), backs = many(k.side, sheetMaterial('spine'), 'spine', ids, put); boxes.castShadow = true; g.add(boxes, backs);
    g.userData.spines = backs; const own = g.userData.dispose; g.userData.dispose = () => { own(); for (const m of [boxes, backs]) { m.geometry.dispose(); m.dispose(); } };
  }
  return g;
}

// ---------- the row, of real cases ----------
const SIDE = 5, turned = new THREE.Euler(0, 0, 0, 'YXZ'), at = {};
export class Row {
  constructor(stir, dress) { this.group = new THREE.Group(); this.cases = []; this.cursor = this.aim = 0; this.out = 0; this.stir = stir; this.dress = dress; }
  fill(ids) { const keep = new Map(this.cases.map((c) => [c.album.id, c])); this.cases = ids.map((id) => { const c = keep.get(id); keep.delete(id); return c ?? new Case(byId[id], this.stir); }); for (const c of keep.values()) c.strip(); this.aim = this.cursor = Math.min(this.cursor, Math.max(0, ids.length - 1)); }
  go(to) { this.aim = Math.min(this.cases.length - 1, Math.max(0, to)); this.stir(); }
  get front() { return this.cases[Math.round(this.aim)]?.album ?? null; }
  // `out`: how far they are out of the rack, from 0 to 1. They come from its side, one after the other. Says whether anything moved.
  update(dt, calm) {
    const was = this.cursor; this.cursor = calm ? this.aim : ease(this.cursor, this.aim, 0.13, dt, 0.0008); let moved = was !== this.cursor;
    if (this.out > 0.001) { const next = this.cases.map((c, i) => [c, Math.abs(i - this.aim)]).filter(([c, d]) => c.group && !c.drawn && d < SIDE + 1).sort((a, b) => a[1] - b[1])[0]; if (next) { const [c] = next, a = c.album; c.print('cover', print(coverCanvas(a, 640), async () => print(coverCanvas(a, 640)))); c.drawn = true; this.dress(c); moved = true; } }
    this.cases.forEach((c, i) => {
      const d = i - this.cursor, near = Math.abs(d) < SIDE + 0.6 && this.out > 0.001;
      if (!near) { if (c.group?.parent) { c.group.removeFromParent(); moved = true; } if (c.group && Math.abs(d) > SIDE + 5) c.strip(); return; }
      if (!c.build().parent) { this.group.add(c.group); this.dress(c); moved = true; }
      row(d, at); const late = Math.min(1, Math.max(0, this.out * 1.9 - (d + SIDE) * 0.085)), k = 1 - (1 - late) ** 3;
      if (c.place(at.x + (-5.4 - at.x) * (1 - k), at.y + 0.9 * Math.sin(k * Math.PI) * (1 - k * 0.4), at.z + (0.5 - at.z) * (1 - k) * 0.4, turned.set(0, at.ry + (Math.PI / 2 - at.ry) * (1 - k), 0))) moved = true;
      c.group.visible = k > 0.02;
    });
    for (const c of this.cases) if (!c.group) c.drawn = false;
    return moved || this.cursor !== this.aim;
  }
  dispose() { for (const c of this.cases) c.strip(); this.cases = []; }
}
export { shaded };
