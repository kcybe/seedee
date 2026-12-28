// The player in a room is a twin of the one on the shelf: it has no sound, no clock and no queue, and shows from picture to picture what that one is doing by now (`seen` in
// cd/engine.js). So it can't say anything else, whenever somebody comes in, presses something in the middle, or goes. Only the case has another way: behind the player of
// the shelf there is room for it, and here the other discs stand there, so it goes back to its place among them once the disc is out.
import * as THREE from 'three';
import { Case } from '../cd/case.js';
import { casing, cover, flip, hand, landing, LIFTED, SEATED, travel, UNPACKED } from '../cd/moves.js';
import { watch } from '../cd/watch.js';

// On the same clock as an unpacking on the shelf: the case is in front by then, sets off to its place among the others, and is there.
const SET = 1.2, GOES = 2.35, HOME = UNPACKED;
const SIDE = [4.4, 1.5, 1.2, 0, -0.5]; // one that isn't of this shelf comes from here, and goes there
const part = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a))), turned = new THREE.Euler(0, 0, 0, 'YXZ');
/** Where a case is, whose disc has been unpacked for so long, `k` of the way out of the shelf. `r` is its place there, `d` discs from the front, or none if it has no place. */
export function way(t, k, r, d, out = []) {
  const to = casing(t), much = t > SET ? 1 - hand(part(t, GOES, HOME)) : k; // by SET it is in front, or it was never on its way there
  return r ? travel(r, d, to, much, out) : SIDE.map((v, i) => v + (to[i] - v) * much);
}
export const isOut = (c) => c.k > 0 && c.t < HOME;
const idOf = (a) => a.id ?? a.slug;

// A case that is on its way. It wears the prints of the shelf's, which are on the graphics card already, so nothing has to be drawn or handed over in the middle of a move.
class Porter extends Case {
  constructor() {
    const dot = Object.assign(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
    super({ title: '', artist: '', room: '#ffffff', tracks: [] }, () => {}); this.dot = dot; this.of = null;
    this.build(); this.front.material.map = dot; this.prints.cover = this.prints.booklet = dot; this.unpack(); this.group.visible = false;
  }
  wear(c) { this.of = c; const { cover, spine, booklet, page } = c?.prints ?? {}, { dot } = this; this.front.material.map = cover ?? dot; this.spines.material.map = spine ?? dot; this.inside.material.map = booklet ?? page ?? dot; }
  strip() { if (this.group) { this.wear(null); this.prints.spine?.dispose(); this.prints = { dot: this.dot }; } super.strip(); }
}

export class Twin {
  constructor(player, row) {
    Object.assign(this, { player, row, porters: [new Porter(), new Porter()], heard: watch(), acts: watch(), is: watch(), plays: false, close: false });
    const [{ disc }, other] = this.porters; this.disc = disc; other.disc.group.removeFromParent(); for (const p of this.porters) row.group.add(p.group); // there is never more than one disc on its way
  }
  // Says 2 if something has happened that is to be seen at once, 1 if it only goes on turning and counting, 0 if all is as it was. With `plain` nothing flies, and there is only what comes of it.
  follow({ player: p, place, level, bands, on, out }, now, plain, dt = 0) {
    const { player, row, porters } = this, { display } = player, { cols, over, lamps, mode, t0, text } = p.display;
    Object.assign(player, { lid: plain ? 0 : p.lid, light: p.light, speed: 0 }); player.platter.rotation.y = p.platter.rotation.y; for (const k in p.keys) player.keys[k].userData.t = p.keys[k].userData.t;
    this.plays = p.pauseGlyph.visible; this.sign();
    if (this.heard(cols, over, lamps, mode)) Object.assign(display, { cols, lamps, mode, t0, text, over: over?.until > now ? over : null, stale: true });
    const flying = plain ? [] : out.filter(isOut).slice(-porters.length); let moved = false;
    for (const o of porters) if (o.of && !flying.includes(o.of)) { o.wear(null); o.group.visible = false; moved = true; }
    for (const c of flying) {
      const o = porters.find((o) => o.of === c) ?? porters.find((o) => !o.of); o.wear(c); o.group.visible = true;
      const i = row.cases.findIndex((r) => r.album.id === idOf(c.album)), to = i < 0 ? null : row.stands(i), [x, y, z, lean, ry] = way(c.t, Math.min(1, c.k), to, i - row.cursor); [o.open] = cover(c.t); o.at = i;
      if (o.place(x, y, z, turned.set(lean, ry, 0))) moved = true;
    }
    for (const [i, c] of row.cases.entries()) if (c.group) c.group.visible = c.near && !porters.some((o) => o.of && o.at === i);
    if (this.lay(on, p, plain)) moved = true;
    const turns = player.update(dt, plain ? undefined : { level, bands }), counts = display.update(now, place, bands), acts = this.acts(player.lid, this.plays, on?.disc && this.disc.mat.map, !display.over, display.mode);
    this.casts = moved || player.shades; return moved || acts || Object.values(player.keys).some((k) => k.userData.t) ? 2 : turns || counts ? 1 : 0;
  }
  // The disc, where it is by now. Says whether it moved, other than by turning with the player.
  lay(on, shelf, plain) {
    const { disc: { group: g, mat }, player, row, porters } = this, { slot } = on ?? {}, t = on?.t ?? 0, d = on?.disc, o = porters.find((o) => o.of === on), at = !d ? null : t >= SEATED ? player.platter : plain ? null : t >= LIFTED ? row.group : o?.open ? o.slot : null;
    g.visible = !!at; if (at) {
      if (g.parent !== at) at.attach(g); g.position.set(0, 0, 0);
      if (d.mat.map !== mat.map) { mat.userData.reprint(d.mat.map); mat.userData.reprint(d.mat.map).value = 1; } // the label is the shelf's own
      const from = d.group.parent, still = from === shelf.platter; // that one may be a picture behind or ahead with where it lies
      if (at === row.group) { const [x, y, z] = landing(t, player.disc); g.position.set(x, y, z); if (from === slot) g.quaternion.setFromEuler(turned.set(flip(0), 0, 0)); }
      if (at === o?.slot) g.quaternion.identity(); else if (at === player.platter ? still : !still && from !== slot) g.quaternion.copy(d.group.quaternion); // however far the player had turned it
    }
    return this.is(at, at === row.group && t);
  }
  // Of the play key's two signs there is one, and from far away none.
  sign(near = this.close) { this.close = near; const { playGlyph, pauseGlyph } = this.player; playGlyph.visible = near && !this.plays; pauseGlyph.visible = near && this.plays; }
  dispose() { const { mat, group } = this.disc; group.removeFromParent(); mat.map = null; for (const o of this.porters) { o.group?.removeFromParent(); o.disc?.mat.dispose(); o.strip(); o.dot.dispose(); } }
}
