// See everything: thick sheets of clear acrylic on four posts, and between them, tidy as a drawing, all that a player needs.
// What the finish is of is the tray it stands in, the plate of the drive and the keys; the board has a colour that goes with it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { circleLike, inset, loft } from '../geo.js';
import { lamp } from '../materials.js';
import { cut, oblong } from './kit.js';

const BOARDS = { aluminium: 0x0c4a52, black: 0x0f4634, white: 0x1b4fa8, walnut: 0x1d5138, concrete: 0x5a2418, jelly: 0x0d3a4a, piano: 0x7a1424, cobalt: 0x14148c, ivory: 0x1f5a41, grey: 0x7a2f1c, mint: 0x14463a, yellow: 0x1a1a1c, red: 0x141416 };
const HALF = 0.8, SIDE = 0.755; // of the acrylic, and of the board
// The board, drawn from above in units: buses that go around corners at 45°, pads, and the white print on it.
function printed(c, colour) {
  const g = c.getContext('2d'), n = c.width, base = new THREE.Color(colour), css = (by) => `#${base.clone().lerp(new THREE.Color(by > 0 ? 0xffffff : 0x000000), Math.abs(by)).getHexString()}`, copper = css(0.16), gold = '#d9b166', white = '#dfe6e6';
  g.setTransform(n / 2 / SIDE, 0, 0, n / 2 / SIDE, n / 2, n / 2); g.fillStyle = css(0); g.fillRect(-1, -1, 2, 2); g.lineJoin = g.lineCap = 'round';
  const dot = (x, z, r, s = gold, hole = r * 0.45) => { g.fillStyle = s; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); g.fillStyle = '#0a0a0c'; g.beginPath(); g.arc(x, z, hole, 0, 7); g.fill(); };
  const bus = (many, gap, ...pts) => { // each line beside the last, so that they stay as far apart around a corner
    g.strokeStyle = copper; g.lineWidth = 0.0085;
    for (let i = 0; i < many; i++) {
      const off = (i - (many - 1) / 2) * gap, line = pts.map((p, k) => { const a = pts[k - 1] ?? p, b = pts[k + 1] ?? p, u = Math.atan2(p[1] - a[1], p[0] - a[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]), s = k ? u : v, e = k < pts.length - 1 ? v : u, m = (s + e) / 2, l = off / Math.cos((e - s) / 2); return [p[0] - Math.sin(m) * l, p[1] + Math.cos(m) * l]; });
      g.beginPath(); line.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.stroke(); dot(...line[0], 0.0085); dot(...line.at(-1), 0.0085);
    }
  };
  bus(8, 0.02, [-0.42, 0.33], [-0.42, 0.42], [-0.32, 0.52], [-0.32, 0.6]); bus(6, 0.02, [-0.31, 0.2], [-0.12, 0.2], [0.02, 0.34], [0.02, 0.56]); bus(7, 0.02, [-0.42, 0.02], [-0.42, -0.2], [-0.27, -0.35], [-0.27, -0.44]);
  bus(5, 0.022, [-0.55, 0.12], [-0.66, 0.12], [-0.69, 0.09], [-0.69, -0.36], [-0.6, -0.45], [-0.52, -0.45]); bus(6, 0.02, [-0.04, -0.52], [0.14, -0.52], [0.24, -0.42], [0.42, -0.42]); bus(5, 0.024, [0.1, 0.6], [0.1, 0.5], [0.2, 0.4], [0.56, 0.4], [0.64, 0.32], [0.64, 0.05]); bus(4, 0.03, [0.62, -0.3], [0.62, -0.12], [0.56, -0.06], [0.38, -0.06]);
  g.strokeStyle = white; g.lineWidth = 0.007; const box = (x, z, w, h, r = 0.012) => { g.beginPath(); g.roundRect(x - w / 2, z - h / 2, w, h, r); g.stroke(); }, circle = (x, z, r) => { g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); };
  box(-0.42, 0.18, 0.28, 0.28); box(-0.27, -0.52, 0.42, 0.13); box(0.56, -0.42, 0.24, 0.17); circle(0, 0, 0.3); circle(0, 0, 0.62); for (const x of [0.3, 0.42, 0.54]) circle(x, -0.64, 0.054); for (let i = 0; i < 5; i++) box(-0.56 + i * 0.05, -0.64, 0.032, 0.07, 0.004);
  for (const a of [-1, 1]) for (const b of [-1, 1]) dot(a * 0.66, b * 0.66, 0.062, gold, 0.03);
  for (let i = 0; i < 9; i++) dot(-0.66, 0.3 + i * 0.03, 0.009); for (let i = 0; i < 12; i++) dot(0.36 + i * 0.026, 0.62, 0.0085);
}

export default function frame(k) {
  const low = 0.03, tray = 0.095, board = 0.13, top = 0.36, thick = 0.034, sheet = oblong(HALF, HALF, 0.06, 2);
  k.body(sheet, { low, top: tray, under: 0.012, edge: 0.006, well: 0, made: 'body' });
  k.disc = 0.3; k.hole = 0.645; k.hub({ r: 0.13, deep: 0.045 });
  // ---------- the acrylic ----------
  // Its faces are hardly there. What one sees of it is where it was cut and polished: the light it carries comes out there.
  const face = k.clear({ color: 0x2c4648, body: 0.03, edge: 0.3, env: 0.1, veil: 0.02 }), cutEdge = k.keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), bright = k.keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
  const rings = (list) => (few) => { const own = sheet(few), hole = (d, y) => ({ pts: circleLike(own, 0.645 + d), y }), out = (d, y) => ({ pts: inset(own, d), y }); return mergeGeometries(list({ hole, out }).map((r) => loft(r))); };
  k.add(rings(({ hole, out }) => [[out(0.004, top), hole(0.004, top)]]), face, { order: 5.1 });
  k.add(rings(({ hole, out }) => [[out(0, top - thick), out(0, top - 0.004)], [hole(0, top - 0.004), hole(0, top - thick)]]), cutEdge, { order: 5 });
  k.add(rings(({ hole, out }) => [[out(0, top - 0.004), out(0.005, top + 0.0003)], [hole(0.005, top + 0.0003), hole(0, top - 0.004)]]), bright, { order: 5.2 });
  // ---------- the posts ----------
  const P = 0.715, four = (one) => (few) => { const g = one(few); return mergeGeometries([[-P, -P], [P, -P], [P, P], [-P, P]].map(([x, z]) => g.clone().translate(x, 0, z))); }, lathe = (pts) => (few) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), few ? 12 : 40);
  k.add(four(lathe([[0.034, tray - 0.002], [0.034, top - thick - 0.001], [0, top - thick - 0.001]])), 'chrome', { shadow: true, mirrored: true });
  k.add(four(lathe([[0.05, top + 0.0005], [0.05, top + 0.01], [0.045, top + 0.015], [0.026, top + 0.015], [0.024, top + 0.007], [0, top + 0.007]])), 'chrome', { shadow: true });
  // ---------- the board and what is on it ----------
  const c = document.createElement('canvas'); c.width = c.height = 1024; const map = k.keep(new THREE.CanvasTexture(c)); Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  const pcb = k.keep(new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  k.add((few) => { const pts = oblong(SIDE, SIDE, 0.03, 2)(few); return loft([{ pts, y: board - 0.016 }, { pts, y: board - 0.0005 }], { capStart: true }); }, 'dark', { shadow: true });
  k.add(() => new THREE.PlaneGeometry(SIDE * 2, SIDE * 2).rotateX(-Math.PI / 2), pcb, { at: [0, board, 0] }).receiveShadow = true;
  const all = (...parts) => (few) => mergeGeometries(parts.flat().map((p) => { const g = p(few); return g.index ? g.toNonIndexed() : g; })), move = (one, x, y, z) => (few) => one(few).translate(x, y, z);
  const block = (x, z, w, h, d, y = board) => (few) => (few ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, 0.004)).translate(x, y + h / 2, z), can = (x, z, r, h, y = board) => move(lathe([[r * 0.94, 0], [r, 0.006], [r, h - 0.008], [r - 0.008, h], [0, h]]), x, y, z);
  const legs = (x, z, reach, many, gap, aside) => Array.from({ length: many * 2 }, (_, i) => { const o = ((i >> 1) - (many - 1) / 2) * gap, s = (i % 2 ? 1 : -1) * reach; return () => new THREE.BoxGeometry(...(aside ? [0.028, 0.008, 0.01] : [0.01, 0.008, 0.028])).translate(x + (aside ? s : o), board + 0.005, z + (aside ? o : s)); });
  k.add(all(block(-0.42, 0.18, 0.21, 0.026, 0.21), block(-0.27, -0.52, 0.36, 0.04, 0.09), block(0.56, -0.42, 0.16, 0.026, 0.1), block(-0.5, -0.2, 0.05, 0.03, 0.16), ...[0, 1, 2, 3, 4, 5].map((i) => block(0.09 + i * 0.095, 0.7, 0.07, 0.13, 0.05))), 'dark', { shadow: true });
  k.add(all(legs(-0.42, 0.18, 0.112, 9, 0.021), legs(-0.42, 0.18, 0.112, 9, 0.021, true), legs(-0.27, -0.52, 0.052, 13, 0.026), legs(0.56, -0.42, 0.056, 7, 0.021)), 'chrome', { fine: true, smooth: true });
  k.add(all([0.3, 0.42, 0.54].map((x) => can(x, -0.64, 0.046, 0.135)), can(-0.62, -0.02, 0.034, 0.08)), k.paint(0x20283c, 'gloss'), { shadow: true });
  k.add(all([0.3, 0.42, 0.54].map((x) => can(x, -0.64, 0.036, 0.137)), can(-0.62, -0.02, 0.026, 0.082), block(-0.62, 0.46, 0.05, 0.03, 0.11), block(0.56, 0.18, 0.09, 0.05, 0.09)), 'chrome', { shadow: true });
  k.add(all([0, 1, 2, 3, 4].map((i) => block(-0.56 + i * 0.05, -0.64, 0.022, 0.022, 0.056))), k.paint(0xdc7f22));
  // the drive: a motor, and on a plate over it the sled with the eye, on its two rods
  const deck = 0.205;
  k.add(all(can(0, 0, 0.17, 0.12)), 'dark', { shadow: true });
  k.plate(cut([[-0.2, -0.2], [-0.06, -0.3], [0.26, -0.3], [0.46, -0.08], [0.46, 0.3], [0.26, 0.5], [-0.2, 0.5]], 0.03), 'deck', { low: deck - 0.014, top: deck });
  k.sheet({ at: [0, deck + 0.001, 0.335], out: [0, 1, 0], w: 0.2, h: 0.27, corner: 0.02, made: 'dark' });
  const posts = [[-0.15, 0.45], [0.41, 0.27], [0.23, -0.25]];
  k.add(all(posts.map(([x, z]) => can(x, z, 0.02, deck - board - 0.014)), posts.map(([x, z]) => can(x, z, 0.022, 0.012, deck)), [-0.07, 0.07].map((x) => (few) => new THREE.CylinderGeometry(0.009, 0.009, 0.3, few ? 6 : 16).rotateX(Math.PI / 2).translate(x, deck + 0.018, 0.335))), 'chrome', { shadow: true });
  k.add(all(block(0, 0.36, 0.18, 0.03, 0.1, deck + 0.006)), 'dark', { shadow: true });
  k.add(new THREE.SphereGeometry(0.028, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), k.paint(0x20283c, 'gloss'), { at: [0, deck + 0.0355, 0.36], scale: [1, 0.4, 1], fine: true });
  // the flat cable from the drive to the board
  k.add((few) => { const s = new THREE.Shape(), t = 0.004; s.moveTo(-0.17, deck + 0.004); s.bezierCurveTo(-0.32, deck + 0.05, -0.36, deck + 0.02, -0.4, board + 0.04); s.quadraticCurveTo(-0.42, board + 0.015, -0.49, board + 0.02); s.lineTo(-0.49, board + 0.02 + t); s.quadraticCurveTo(-0.425, board + 0.02 + t, -0.404, board + 0.044); s.bezierCurveTo(-0.36, deck + 0.026, -0.32, deck + 0.055, -0.17, deck + 0.004 + t); return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: few ? 4 : 20 }).translate(0, 0, -0.26); }, k.paint(0xdc7f22), { shadow: true });
  // ---------- the front ----------
  // A smaller sheet stands between the front posts. The display is behind it, on a board of its own; the keys go through it.
  const y = 0.226, front = HALF - 0.002, pane = (z0, z1, w = 0.655, h = 0.103, c = 0.02) => (few) => { const own = oblong(w, h, c, 2)(few); return loft([{ pts: own, y: z0 }, { pts: own, y: z1 }]).rotateX(Math.PI / 2); }, mid = tray + 0.008 + 0.103 + 0.006;
  k.add(pane(-0.024, 0), cutEdge, { at: [0, mid, front], order: 5 });
  k.sheet({ at: [0, mid, front], w: 1.31, h: 0.206, corner: 0.02, made: face, order: 5.1 });
  k.box(0.66, 0.15, 0.012, 'dark', { at: [-0.31, board + 0.075, 0.745], r: 0.004 });
  k.display({ at: [-0.31, y, 0.7525], width: 0.58, glass: true });
  k.add(all([-0.62, 0].flatMap((x) => [0.152, 0.264].map((v) => (few) => new THREE.CylinderGeometry(0.011, 0.011, 0.006, few ? 6 : 16).rotateX(Math.PI / 2).translate(x, v, 0.753)))), 'chrome', { fine: true, smooth: true });
  const names = ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'], x = (i) => 0.09 + i * 0.095, along = (pts) => (few) => lathe(pts)(few).rotateX(Math.PI / 2);
  k.add(all(names.map((_, i) => move(along([[0.013, -0.08], [0.013, 0.002]]), x(i), y, front))), 'chrome');
  names.forEach((n, i) => { const r = i === 1 ? 0.046 : 0.035; k.key(n, { at: [x(i), y, front], shape: along([[r - 0.006, 0.006], [r, 0.008], [r, 0.022], [r - 0.003, 0.0255], [0, 0.0245]]), w: r * 2, high: 0.0255, sign: { size: r / 0.036 } }); });
  // ---------- light ----------
  const off = new THREE.Color(), on = new THREE.Color(); let was = '', pale = false;
  k.seam = { inside: 0.03, low: tray - 0.004, top: tray + 0.004 };
  k.dress = ({ finish }) => { printed(c, BOARDS[finish] ?? BOARDS.aluminium); map.needsUpdate = true; };
  k.room = ({ room }) => { const dim = new THREE.Color(room).getHSL({}).l; off.set(0x6ea3a6).multiplyScalar(0.12 + 0.75 * dim * dim); pale = dim > 0.7; was = ''; };
  k.tick = (dt, { light }) => {
    const now = `${light.toFixed(3)} ${lamp.value.getHex()}`; if (now === was) return false;
    was = now; on.copy(lamp.value).convertSRGBToLinear(); if (pale && Math.min(...on.toArray()) > 0.7) on.set(0x4fd0de); // white light in a white room would not be seen
    cutEdge.color.copy(off).lerp(on, light * 0.9); cutEdge.opacity = 0.5 + 0.35 * light; bright.color.copy(off).lerp(on, light).lerp(WHITE, 0.35); return true;
  };
}
const WHITE = new THREE.Color(1, 1, 1);
