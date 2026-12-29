import * as THREE from 'three';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { discMaterial, fading, glass } from './materials.js';
import { simply } from './geo.js';
import { MIRRORED, unmirrored } from './stage.js';
import { watch } from './watch.js';
import { inkFor } from '../lib/colour.ts';

export const W = 1.42, H = 1.25, T = 0.104;
const CX = 0.055, RIBS = -W / 2 + 0.07, HINGE = -W / 2 + 0.012, R = 0.6;
export const SLOT = [CX, 0.0095]; // where the disc lies: how far to the right, and to the front

const at = (g, x, y, z) => { const n = g.index ? g.toNonIndexed() : g; n.translate(x, y, z); return n; };
const rbox = (w, h, d, x, y, z, r = 0.005) => at(new RoundedBoxGeometry(w, h, d, 2, r), x, y, z);
// Put together, with each corner in it once: the graphics card works them out one by one.
const weld = (parts) => mergeVertices(mergeGeometries(parts));

// The printed side of a disc.
function label(around, rings) {
  const g = new THREE.RingGeometry(0.076, R - 0.004, around, rings), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5);
  return g.translate(0, 0, 0.0062);
}

// Much of a tray is where nobody can look while the case is shut: the hub and what is around it are under the cover, and its ribs go into the plate. So its triangles are listed
// three times, and each picture takes the list it needs: `all`, those that can be `seen`, or those for the floor, which shows no more than the lowest ribs.
// The numbers here and in facing() go by the tray, by how deep a case is, and by the cover page: where it lies (T / 2 - 0.02) and how big it is (1.206). Change one, and look at them again.
function sorted(g) {
  const p = g.attributes.position, all = [...g.index.array], seen = [], floor = [];
  for (let i = 0; i < all.length; i += 3) {
    const three = all.slice(i, i + 3), every = (is) => three.every((n) => is(p.getX(n), p.getY(n), p.getZ(n))), rib = (x) => x > RIBS - 0.043 && x < RIBS + 0.043;
    if (every((x, y) => Math.abs(x - CX) < 0.47 && Math.abs(y) < 0.555) || every((x, y, z) => z < -0.0219) || every((x, y, z) => rib(x) && z > 0.0104 && z < 0.01201)) continue;
    seen.push(...three);
    if (!every((x, y, z) => rib(x) && y > -0.43 && z > 0.0104)) floor.push(...three);
  }
  g.setIndex([...all, ...seen, ...floor]);
  g.userData = { all: [0, all.length], seen: [all.length, seen.length], floor: [all.length + seen.length, floor.length] };
  g.setDrawRange(...g.userData.all);
  return g;
}
// Is this seen from in front, and not from so far to the side that one could look in under the cover?
function facing(o, camera) {
  const m = o.matrixWorld.elements, c = camera.matrixWorld.elements, x = c[12] - m[12], y = c[13] - m[13], z = c[14] - m[14], along = (i) => x * m[i] + y * m[i + 1] + z * m[i + 2];
  return Math.abs(along(0)) + 0.71 < 2.4 * along(8) && Math.abs(along(4)) + 0.63 < 0.85 * along(8);
}

// The cover of a case that has none yet, one white pixel. Without any, the card would need another program for it, and make that only once the shelf goes past such a case.
const bare = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); Object.assign(bare, { colorSpace: THREE.SRGBColorSpace, needsUpdate: true }); bare.userData.bare = true;

const box = (x, y, z) => new THREE.Box3(new THREE.Vector3(-x, -y, -z), new THREE.Vector3(x, y, z));
let kit;
export const shapes = () => void parts(); // made beforehand, as that takes a while
function parts() {
  if (kit) return kit;
  const wall = 0.014;
  const lid = weld([
    rbox(W, H, wall, W / 2 - 0.012, 0, T / 2 - wall / 2),
    rbox(W - 0.18, wall, 0.04, W / 2 + 0.07, H / 2 - wall / 2, T / 2 - 0.03),
    rbox(W - 0.18, wall, 0.04, W / 2 + 0.07, -H / 2 + wall / 2, T / 2 - 0.03),
  ]);
  const base = weld([
    rbox(W, H, wall, 0, 0, -T / 2 + wall / 2),
    rbox(wall, H, 0.058, -W / 2 + wall / 2, 0, -T / 2 + 0.03),
    rbox(wall, H, 0.058, W / 2 - wall / 2, 0, -T / 2 + 0.03),
  ]);
  const s = new THREE.Shape();
  const hw = W / 2 - 0.02, hh = H / 2 - 0.008;
  s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh);
  const hole = new THREE.Path(); hole.absarc(CX, 0, 0.606, 0, Math.PI * 2, true); s.holes.push(hole);
  const plate = new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 72 });
  const hub = (r, z0, z1) => { const c = new THREE.CylinderGeometry(r, r, z1 - z0, 64); c.rotateX(Math.PI / 2); return at(c, CX, 0, (z0 + z1) / 2); };
  const ribs = [], rib = rbox(0.085, 0.011, 0.007, RIBS, 0, 0.014, 0.003);
  for (const sgn of [1, -1]) for (let i = 0; i < 8; i++) ribs.push(rib.clone().translate(0, sgn * (0.3 + i * 0.038), 0));
  const tray = mergeGeometries([
    at(plate, 0, 0, -0.018),
    at(new THREE.CircleGeometry(0.609, 72), CX, 0, -0.012),
    hub(0.17, -0.02, 0.002), hub(0.071, -0.01, 0.022),
    ...ribs,
  ].map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  // A tray scan is printed across the whole case footprint, so give the tray plain 0..1 UVs.
  {
    const p = tray.attributes.position, uv = tray.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + W / 2) / W, (p.getY(i) + H / 2) / H);
    uv.needsUpdate = true;
  }
  const side = (s) => { const g = new THREE.PlaneGeometry(T * 0.6, H * 0.975); g.rotateY(s * Math.PI / 2); return at(g, s * (W / 2 + 0.0008), 0, -0.012); };

  kit = {
    lid, base, tray: sorted(mergeVertices(tray)), spines: weld([side(-1), side(1)]),
    // the same for big pixels (pixels.js): a shut case is a block and a pane, and a disc is flat
    block: at(new THREE.BoxGeometry(W, H, T - 0.022), 0, 0, -0.011), pane: at(new THREE.PlaneGeometry(W, H), W / 2 - 0.012, 0, T / 2),
    page: new THREE.PlaneGeometry(1.206, 1.206), whole: new THREE.BoxGeometry(W, H, T), unseen: new THREE.MeshBasicMaterial({ visible: false }),
    clear: glass({ color: 0xa6a9ae, body: 0.05, edge: 0.3, roughness: 0.07, env: 0.16, veil: 0.12, along: [0.75, 0.42, 0], shift: -0.3 }),
    trayMat: new THREE.MeshPhysicalMaterial({ color: 0x17181a, roughness: 0.38, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3, shadowSide: THREE.DoubleSide }),
    // how big each is at most, for its shadow (stage.js)
    sizes: { shut: box(W / 2 + 0.01, H / 2 + 0.01, T / 2 + 0.01), open: box(3 * W / 2 + 0.01, H / 2 + 0.01, W + T), disc: box(R, R, 0.03) },
  };
  kit.trayMat.userData.pixel = { plain: true };
  return kit;
}
// Those of a disc, which is only seen once a case opens.
let round;
function disc() {
  if (round) return round;
  const prof = [[0.075, 0.006], [0.075, -0.006], [R - 0.003, -0.006], [R, -0.003], [R, 0.003], [R - 0.004, 0.006]].map((q) => new THREE.Vector2(...q));
  const mirror = new THREE.LatheGeometry(prof, 128); mirror.rotateX(Math.PI / 2);
  // hard creases, so the flat side stays optically flat
  const m2 = mirror.toNonIndexed(); m2.computeVertexNormals();
  return round = { label: label(128, 4), mirror: mergeVertices(m2), mirrorMat: discMaterial({ shine: 0.85 }) };
}

// A print, ready for the graphics card, from a canvas or from the pixels of a picture. `again` makes it anew:
// what was drawn or decoded for it is let go once the card has it, and the card can lose it.
export function print(image, again) {
  const t = image.data ? new THREE.DataTexture(image.data, image.width, image.height) : new THREE.CanvasTexture(image);
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  t.userData.again = again;
  t.onUpdate = () => {
    t.onUpdate = null;
    if (image.data) { image.data.buffer.transfer?.(0); t.image.data = image.data = null; } // moved into nothing, its memory is free at once
    else image.width = image.height = 0;
  };
  return t;
}
// Put a print on the card, no bigger than `px` needs. The card keeps ever smaller copies of a picture to draw
// it small with. When the big ones wouldn't be looked at they are left out, so it looks the same for less.
export function upload(renderer, t, px) {
  const { width, height } = t.image, skip = Math.max(0, Math.floor(Math.log2(Math.max(width, height) / px))), w = width >> skip, h = height >> skip;
  renderer.initTexture(t);
  if (!skip) return t;
  const small = new THREE.FramebufferTexture(w, h);
  Object.assign(small, { colorSpace: t.colorSpace, anisotropy: t.anisotropy, userData: t.userData, generateMipmaps: true, minFilter: t.minFilter, magFilter: t.magFilter });
  renderer.copyTextureToTexture(t, small, new THREE.Box2(new THREE.Vector2(), new THREE.Vector2(w, h)), null, skip);
  t.dispose();
  return small;
}
const font = (weight, px) => `${weight} ${px}px "Instrument Sans Variable", sans-serif`;
// Paper in the colour of the record's room, for the parts we print ourselves.
function paper(a, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = a.room; g.fillRect(0, 0, w, h);
  g.fillStyle = inkFor(a.room);
  draw(g);
  return print(c, async () => paper(a, w, h, draw));
}
function title(g, text, x, y, w, px) {
  do { px -= 4; g.font = font(600, px); } while (g.measureText(text).width > w && px > 32);
  g.fillText(text, x, y, w);
}

const spineTexture = (a) => paper(a, 64, 1280, (g) => {
  g.translate(32, 0); g.rotate(Math.PI / 2); g.textBaseline = 'middle';
  g.font = font(600, 34); g.fillText(a.artist, 60, 2);
  const x = 60 + g.measureText(a.artist).width + 34;
  g.font = font(500, 34); g.globalAlpha = 0.72; g.fillText(a.title, x, 2, 1220 - x);
});

// The page facing you when the case opens.
const pageTexture = (a) => paper(a, 1024, 1024, (g) => {
  g.letterSpacing = '-2px'; title(g, a.title, 70, 130, 880, 84);
  g.letterSpacing = '0px'; g.font = font(500, 30); g.globalAlpha = 0.75; g.fillText(a.artist, 72, 182, 780);
  if (a.year) { g.textAlign = 'right'; g.fillText(a.year, 954, 182); g.textAlign = 'left'; }
  const n = a.tracks.length, step = Math.min(50, 690 / n), y0 = 954 - (n - 1) * step;
  g.font = font(500, Math.min(29, step * 0.66));
  a.tracks.forEach((t, i) => { g.globalAlpha = 0.6; g.fillText(i + 1, 72, y0 + i * step); g.globalAlpha = 1; g.fillText(t.title, 130, y0 + i * step, 824); });
});

// Stands in for a cover that is still on its way.
export const coverTexture = (a) => paper(a, 1024, 1024, (g) => {
  title(g, a.title, 80, 780, 860, 92);
  g.font = font(500, 36); g.globalAlpha = 0.78; g.fillText(a.artist, 82, 842, 840);
});

export class Disc {
  constructor(tex) {
    const k = disc();
    this.group = new THREE.Group(); this.group.userData.size = parts().sizes.disc;
    this.mat = discMaterial({ map: tex, shine: 0.9 });
    const top = fixed(simply(new THREE.Mesh(k.label, this.mat), () => (k.simple ??= label(40, 1)))), under = fixed(new THREE.Mesh(k.mirror, k.mirrorMat));
    top.castShadow = under.castShadow = true; top.receiveShadow = true;
    this.group.add(top, under); unmirrored(top); under.renderOrder = -2; // the underside glints below the player, so it comes before the core of that
  }
}

// It stays where it is in its group, so its place there is worked out once.
const fixed = (o) => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };

// A record on the shelf. Most of a big collection is out of sight, so what there is to see of a case is
// only there between build() and strip(); how it stands is always known.
export class Case {
  // `changed` is called when it looks different.
  constructor(album, changed) {
    this.album = album; this.changed = changed; this.moved = watch();
    this.start = undefined; // the track somebody chose, to begin with next time
    this.gone = { value: 0 }; // 1 when it can't be played now
    this.hero = null; // the place it goes to when it is taken off the shelf
    this.side = 1; // where it makes way to when the shelf opens: -1 is to the left
    this.#bare();
  }
  #bare() {
    this.group = this.disc = this.inside = null;
    this.prints = {};
    this.covered = null; // the cover's download, once it was asked for
    this.px = 0;         // how big a cover that was
    this.pending = null; // the same for the scan of the disc that comes with the app
    this.scans = null;   // addresses of the scans, once they were asked for
    this.open = 0; this.lift = 0;
    this.k = this.was = this.pace = 0; // how far it is out of the shelf, a moment ago too, and so how fast that changes
    this.away = 0;                     // how far a visitor is on its way out by the side
    this.above = this.fall = 0;        // how far above its place it is, and how fast that changes
    this.slip = this.drift = 0;        // how far it is from its place on the shelf, in discs, and how fast that changes
  }
  build() {
    if (this.group) return this.group;
    const k = parts(), { album } = this, g = this.group = new THREE.Group();
    this.lidGroup = new THREE.Group(); this.lidGroup.position.set(HINGE, 0, 0);
    const shell = fixed(new THREE.Mesh(k.lid, k.clear)); shell.renderOrder = 3;
    const shut = (geometry) => () => (this.open ? null : geometry);
    const front = this.front = new THREE.Mesh(k.page, fading(new THREE.MeshStandardMaterial({ map: bare, color: album.room, roughness: 0.62, shadowSide: THREE.DoubleSide }), this.gone));
    front.position.set(CX - HINGE, 0, T / 2 - 0.02); front.castShadow = true;
    this.lidGroup.add(shell, fixed(front));
    const base = fixed(new THREE.Mesh(k.base, k.clear)); base.renderOrder = 2;
    const tray = this.tray = fixed(new THREE.Mesh(k.tray, k.trayMat)); tray.receiveShadow = tray.castShadow = true;
    tray.renderOrder = 1; // the cover hides most of it
    tray.onBeforeRender = (renderer, scene, camera) => { if (!this.open && facing(tray, camera)) k.tray.setDrawRange(...k.tray.userData[camera.layers.isEnabled(MIRRORED) ? 'floor' : 'seen']); };
    tray.onAfterRender = () => k.tray.setDrawRange(...k.tray.userData.all); // as it is for the shadows
    tray.userData.simple = shut(k.block); shell.userData.simple = shut(k.pane); base.userData.simple = shut(false);
    this.spines = fixed(new THREE.Mesh(k.spines, fading(new THREE.MeshStandardMaterial({ roughness: 0.6 }), this.gone)));
    this.spines.material.userData.pixel.thin = true;
    this.slot = new THREE.Group(); this.slot.position.set(CX, 0, SLOT[1]);
    g.add(tray, base, this.lidGroup, fixed(this.slot), this.spines);
    // what the pointer hits stands where the case does, but is nothing to draw
    this.hit = new THREE.Mesh(k.whole, k.unseen); this.hit.userData.case = this; this.hit.matrixWorld = g.matrixWorld;
    this.print('spine', spineTexture(album));
    return g;
  }
  // What only shows once the case is open is made then.
  unpack() {
    if (!this.inside) {
      const inside = this.inside = new THREE.Mesh(kit.page, new THREE.MeshStandardMaterial({ roughness: 0.7 }));
      inside.position.set(CX - HINGE, 0, T / 2 - 0.023); inside.rotation.y = Math.PI; this.lidGroup.add(fixed(inside));
      if (this.prints.booklet) this.#paste(inside.material, this.prints.booklet); else this.print('page', pageTexture(this.album));
    }
    if (!this.disc) { this.disc = new Disc(this.prints.disc ?? this.prints.cover); this.disc.group.visible = false; this.slot.add(this.disc.group); }
    return this.disc.group;
  }
  // The disc says something else now. A case that isn't built yet will say it when it is.
  reprint() {
    if (!this.group) return;
    this.print('spine', spineTexture(this.album));
    if (this.inside && !this.prints.booklet) this.print('page', pageTexture(this.album));
  }
  #paste(material, tex) { const first = !material.map; material.map = tex; material.color.set(0xffffff); if (first) material.needsUpdate = true; }
  // It isn't here, or it is again.
  fade(gone) { if (gone === !!this.gone.value) return; this.gone.value = Number(gone); this.changed(); }
  // Put a print where it belongs: spine, cover, page, or a scan (disc, tray or booklet) in place of the stand-in.
  print(part, tex) {
    const old = this.prints[part], worn = this.disc?.mat.map === old;
    this.prints[part] = tex;
    this.changed();
    if (part === 'spine') this.#paste(this.spines.material, tex);
    if (part === 'cover') this.#paste(this.front.material, tex);
    if ((part === 'booklet' || part === 'page') && this.inside) this.#paste(this.inside.material, tex);
    if (part === 'booklet') { this.prints.page?.dispose(); delete this.prints.page; }
    if (part === 'tray') { if (this.tray.material === kit.trayMat) this.tray.material = kit.trayMat.clone(); this.#paste(this.tray.material, tex); this.tray.material.roughness = 0.55; }
    if (!this.disc || !(part === 'disc' || (part === 'cover' && !this.prints.disc))) return void old?.dispose();
    gsap.to(this.disc.mat.userData.reprint(tex), { value: 1, duration: 1.2, ease: 'power1.inOut', onUpdate: this.changed, onComplete: () => { if (worn) old?.dispose(); } });
    if (!worn) old?.dispose();
  }
  // The graphics card lost the prints: make them again.
  renew() {
    return Object.entries(this.prints).map(([part, t]) => {
      t.version = 0; // there is nothing left of it to hand over once more
      return t.userData.again().then((n) => { if (n && this.prints[part] === t) this.print(part, n); else n?.dispose(); }, () => {});
    });
  }
  // Hand the graphics memory back. The shared shapes stay.
  strip() {
    if (!this.group) return;
    this.group.removeFromParent(); this.disc?.group.removeFromParent();
    for (const m of [this.front, this.spines, this.tray, this.inside]) if (m && m.material !== kit.trayMat) m.material.dispose();
    this.disc?.mat.dispose();
    for (const t of Object.values(this.prints)) t.dispose();
    this.#bare(); this.moved = watch();
  }
  // Stand there, turned this way. Says whether it stood any other way before.
  place(x, y, z, turn) {
    if (!this.moved(x, y, z, turn.x, turn.y, turn.z, this.open)) return false;
    this.group.position.set(x, y, z); this.group.quaternion.setFromEuler(turn);
    this.lidGroup.rotation.y = -this.open * 2.86; this.group.userData.size = kit.sizes[this.open ? 'open' : 'shut'];
    return true;
  }
}
