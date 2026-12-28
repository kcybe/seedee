// The player in a room is a twin of the one on the shelf: it has no sound, no clock and no queue, and shows from picture to picture what that one is doing by now (`seen` in
// cd/engine.js). So it can't say anything else, whenever somebody comes in, presses something in the middle, or goes. Only the case has another way: behind the player of
// the shelf there is room for it, and here the other discs stand there, so it goes back to its place among them once the disc is out.
import * as THREE from 'three';
import { Case } from '../cd/case.js';
import { casing, cover, flip, hand, landing, LIFTED, SEATED, track, UNPACKED } from '../cd/moves.js';
import { watch } from '../cd/watch.js';

// Things of one's own stand to both sides of the player and before it (KEPT in places.js), so a case keeps to a narrow lane: it is lifted out of the row, goes along above it, and comes
// down over the player. Once the disc is out it turns its edge to the front, slips back right beside the player, and is let down into its place from above. All on the same clock as on the shelf.
const TURNS = 1.25, OVER = 1.96, HOME = UNPACKED; // from here on it is another way than on the shelf; how high its middle is above the row, clear of the ones that stand there
const back = track([TURNS, 0.62, 1.2, 0.75, -0.05, 0], [1.7, 0.74, 1.24, 0.55, -0.03, -0.62], [2.2, 1.04, 1.4, 0, 0, -1.45], [2.8, 1.08, 1.72, -0.85, 0, -1.55], [3.3, 1.02, OVER, -2.25, 0, -1.45], [HOME, 0.9, OVER, -2.65, 0, -1.2]);
const shuts = track([1.5, 1], [2.3, 0]);
const AWAY = 6; // one that isn't of this shelf comes from up there, and goes there: to the sides anything may stand
const part = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a))), mix = (a, b, k) => a + (b - a) * k, turned = new THREE.Euler(0, 0, 0, 'YXZ');
/** Where a case is, whose disc has been unpacked for so long, `k` of the way out of the shelf. `r` is its place there, or none if it has no place. */
export function way(t, k, r, out = []) {
  if (t > TURNS) {
    const at = back(t), over = hand(part(t, 3.1, 4.05)), down = hand(part(t, 3.8, HOME)); if (!r) { at[1] += (AWAY - at[1]) * hand(part(t, 2.5, HOME)); return at; }
    out[0] = mix(at[0], r.x, over); out[1] = mix(at[1], r.y, down); out[2] = mix(at[2], r.z, over); out[3] = at[3]; out[4] = mix(at[4], r.ry, over); return out;
  }
  const to = casing(t); if (!r) { to[1] += (AWAY - to[1]) * (1 - k); return to; }
  const up = hand(part(k, 0, 0.42)), along = hand(part(k, 0.2, 0.7)), on = hand(part(k, 0.42, 1)), low = hand(part(k, 0.56, 1));
  out[0] = mix(r.x, to[0], along); out[1] = mix(r.y, OVER, up) + (to[1] - OVER) * low; out[2] = mix(r.z, to[2], on); out[3] = to[3] * low; out[4] = mix(r.ry, to[4], along); return out;
}
/** How far its cover is open. */
export const opens = (t) => (t > TURNS ? shuts(t) : cover(t))[0];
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
      const i = row.cases.findIndex((r) => r.album.id === idOf(c.album)), to = i < 0 ? null : row.stands(i), [x, y, z, lean, ry] = way(c.t, Math.min(1, c.k), to); o.open = opens(c.t); o.at = i;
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
