// Where the eye rests in the room somebody starts with. Controls lie over a part of the picture there, so both views are made for what is left of it: all of the room, or the player
// with what stands beside it. Which way shows most, and cuts nothing in two, is found by trying, as everybody's room is another one.
import * as THREE from 'three';
import { AWAY } from './cube.js';
import { inRoom } from './openings.js';
import { PIECES } from './pieces.js';
import { SPOT, boardAt, standing } from './places.js';
import { ROOM } from './stuff.js';
import { isWindow } from './windows.js';

const TOP = 50; // so far down reach the buttons at the top
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DEG = Math.PI / 180;
const at = new THREE.Vector3();
// How much of it is to be seen, from side to side and from top to bottom, and where. `w` by `h` pixels are free, and it is cut as soon as it comes nearer to the `edge` than that.
function seen(world, { min, max }, w, h, edge = 0) {
  const e = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < 8; i++) { const [x, y] = world.screen(at.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)); e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], y); }
  const part = (a, b, from, to) => clamp((Math.min(b, to) - Math.max(a, from)) / Math.max(1, b - a), 0, 1); return { x: part(e[0], e[2], edge, w - edge), y: part(e[1], e[3], TOP, h), side: Math.min(e[0] + e[2], 2 * w - e[0] - e[2]) / 2 / w, on: [e[0], e[2]] };
}
const cut = (v) => Math.min(v, 1 - v) * 2; // half of a thing is worse than none of it
// The widest part of the picture with nothing before the wall.
function bare(spans, w) { let to = 0, most = 0; for (const [a, b] of [...spans.sort((a, b) => a[0] - b[0]), [w, w]]) { most = Math.max(most, Math.min(a, w) - to); to = Math.max(to, b); } return most / w; }
const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

/** What `world.rested` takes: for all of the room, or `by` the player, with so many pixels covered on the right and below. */
export function fit(world, by, { right, below }) {
  const w = Math.max(1, world.w - right), h = Math.max(1, world.h - below), a = w / h, all = world.h / h, own = { sx: right / 2, sy: below / 2, by, all }; let best; world.board.updateWorldMatrix(true, true);
  const see = (to) => world.look_(world.rested({ ...own, ...to }, true)), test = (to, cost) => { see(to); const c = cost(); if (!best || c < best.c) best = { c, to }; }, high = (x, y, z) => world.screen(at.set(x, y, z))[1];
  const things = [...world.furniture].map(([t, o]) => ({ t, def: PIECES[t.is], box: o.userData.box })).filter((o) => o.box), board = new THREE.Box3().setFromObject(world.body), player = new THREE.Box3().setFromObject(world.player.group); // `side`: how far its middle is from the nearer side
  if (!by) {
    const panes = world.doc.own ? [] : (world.doc.windows ?? []).filter(isWindow).map(({ side, at: [x, y], size: [p, q] }) => ({ box: new THREE.Box3().setFromPoints([-1, 1].map((i) => new THREE.Vector3(...inRoom(side, x + i * p / 2, y + i * q / 2)))) })), stand = [...things.filter((o) => !o.def.lies), ...panes]; // a window somebody has put in is something to see, as a picture is
    if (a > 1.3) best = { to: { x: world.facesTo, y: 8.3, h: Math.max(21.2, 30 / a) * all } }; // there is room for all of it
    else for (const wide of range(20, 30, 6)) for (const x of range(-8, 8, 17)) test({ x, y: 8.4, h: Math.max(21.2, wide / a) * all }, () => {
      const p = seen(world, player, w, h), b = seen(world, board, w, h), spans = [b.on]; let c = Math.max(0, 0.12 - p.side) * 90 + (1 - b.x) * 4 + (wide - 20) * 0.13;
      for (const o of stand) { const v = seen(world, o.box, w, h); spans.push(v.on); c += (cut(v.x) * 0.5 + (1 - v.x) * 0.6) * 1; } return c + Math.max(0, bare(spans, w) - 0.3) * 20;
    });
    // Before the room there is nothing. Where much of the picture is covered one would see that, and rather sees a little less of the room, with some to spare for looking about.
    for (let i = 0, { to } = best; i < 24; i++) { see(to); if (high(to.x, 0, AWAY) >= world.h * 1.06) break; best.to = to = { x: to.x, y: to.y - 0.12, h: to.h * 0.955 }; }
  } else {
    const b = boardAt(world.doc), near = things.filter(({ t }) => standing(world.doc, t).of === world.doc.board), rack = new THREE.Box3().setFromObject(world.rack), wall = new THREE.Box3().setFromObject(world.ledge), hung = world.doc.ledge.length && wall.distanceToPoint(at.set(b.x, wall.min.y, b.z)) < 4 ? wall : null; // unless they hang somewhere else
    const top = [b.x - 1.2 * Math.sin(b.ry), b.z - 1.2 * Math.cos(b.ry)]; // on the wall behind it, above which there is nothing
    const one = (wide, along, up) => test({ along, up, b, h: (wide / a) * all, wide }, () => {
      const v = seen(world, player, w, h); let c = (1 - Math.min(v.x, v.y)) * 40 + Math.max(0, (a > 1.3 ? 0.31 : 0.2) - v.side) * 25 + Math.log(Math.min(wide, wide / a * 1.25) / 5) * 1.5 + Math.abs(along) * 0.12 + Math.abs(up - 0.1) * 0.5 + Math.max(0, high(top[0], ROOM.h, top[1]) + 2) * 0.1 + Math.max(0, 70 - w / wide * 1.9) * 0.06;
      const r = seen(world, rack, w, h, 8); c += cut(r.x) * 0.9 + (1 - r.x) * 0.3; if (hung) { const s = seen(world, hung, w, h, 8); c += cut(s.x * s.y) * 1.8 + (1 - s.x * s.y) * 2.6; }
      for (const o of near) { const s = seen(world, o.box, w, h, 8), v = s.x * s.y; c += cut(s.x) * 1.6 + (s.x > 0 ? (1 - s.y) * 9 : 0) + (1 - v) * 1.1; } return c;
    });
    const from = Math.min(8, 5.2 + a * 1.6), to = Math.max(16, a * 12.5), step = (to - from) / 12; for (const wide of range(from, to, 13)) for (const along of range(-4, 4, 13)) for (const up of [-0.06, 0.02, 0.1, 0.18, 0.26, 0.34, 0.42]) one(wide, along, up);
    for (const by of [0.5, 0.25]) { const { wide, along, up } = best.to; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) one(wide + i * step * by, along + j * 0.66 * by, up + k * 0.08 * by); } // and then more exactly around that
  }
  return { ...own, ...best.to };
}
export const MOVE = 1300; // milliseconds from one to the other
