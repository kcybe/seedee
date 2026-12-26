// How a lounge is written down, and what may stand where. Such a document may come from anybody, so it is read strictly: whatever
// isn't as it should be is no room at all, but a thing this version doesn't know is only left out.
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import { SHELLS } from './shells.js';
import { byId } from './records.js';
import { isColour, tintFor } from './tints.js';
import { FLOORS, WALLS } from './finishes.js';
import { readLook } from '../lib/looks.ts';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, BACK = -D / 2;
export const STEP = 2.5, MOST = 60, LAMPS = 4, LEDGE = 24;
export const PLACES = { left: ['Back, on the left', -8.3, BACK + 2.6, 0], right: ['Back, on the right', 8.3, BACK + 2.6, 0], west: ['Along the left wall', L + 2.6, -3.75, 2], east: ['Along the right wall', -L - 2.6, -3.75, -2] };
export const SPOT = { player: [0, 0.75], rack: -5.6, top: [5.35, 0.15] }; // on the sideboard

const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export function readRoom(o) {
  if (typeof o === 'string') { if (o.length > 20000) return null; try { o = JSON.parse(o); } catch { return null; } }
  if (!o || o.v !== 1 || !own(SHELLS, o.shell) || !readLook(o.look) || !Array.isArray(o.things) || !Array.isArray(o.wall) || !Array.isArray(o.ledge) || o.things.length + o.wall.length > MOST || o.ledge.length > LEDGE) return null;
  const pair = (a, x, y) => Array.isArray(a) && a.length === 2 && whole(a[0], 0, x) && whole(a[1], 0, y);
  const board = { is: 'sideboard', place: SHELLS[o.shell].places.includes(o.board?.place) ? o.board.place : SHELLS[o.shell].places[0], tint: tintFor(PIECES.sideboard, o.board?.tint) };
  const out = { v: 1, look: o.look, shell: o.shell, board, things: [], wall: [], ledge: [...new Set(o.ledge)].filter((id) => typeof id === 'string' && own(byId, id)) };
  for (const t of o.things) { if (!t || !own(PIECES, t.is) || !PIECES[t.is].floor || PIECES[t.is].fixed) continue; if (!pair(t.at, 13, 11) || !whole(t.turn ?? 0, 0, 7)) return null; out.things.push({ is: t.is, at: [...t.at], turn: t.turn ?? 0, tint: tintFor(PIECES[t.is], t.tint) }); }
  for (const t of o.wall) { if (!t || !own(PIECES, t.is) || !PIECES[t.is].wall) continue; if (!pair(t.at, 32, 25)) return null; const n = { is: t.is, at: [...t.at], tint: tintFor(PIECES[t.is], t.tint) }; if (PIECES[t.is].holds) n.disc = typeof t.disc === 'string' && own(byId, t.disc) ? t.disc : null; out.wall.push(n); }
  const finish = {}; for (const [side, kinds] of [['wall', WALLS], ['floor', FLOORS]]) { const f = o.finish?.[side]; if (Array.isArray(f) && own(kinds, f[0])) finish[side] = [f[0], isColour(f[1]) ? f[1] : kinds[f[0]][1]]; }
  if (Object.keys(finish).length) out.finish = finish; // without it, walls and floor are as the shell has them
  return out;
}
/** Whether all there is in a room is known here. Whoever saved one that isn't would throw away what a newer version put there. */
export function known(o) {
  const r = readRoom(structuredClone(o)); return !!r && r.things.length === o.things.length && r.wall.length === o.wall.length && Object.keys(r.finish ?? {}).length === Object.keys(o.finish ?? {}).length;
}

// ---------- where something is ----------
export const boardAt = (doc) => { const [, x, z, turn] = PLACES[doc.board.place]; return { x, z, turn, ry: turn * Math.PI / 4 }; };
const turned = ([x, z], ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
// The places on top of tables where a small thing can stand.
function tops(doc, but) {
  const b = boardAt(doc), [x, z] = turned(SPOT.top, b.ry), out = [{ x: b.x + x, z: b.z + z, y: PIECES.sideboard.top, of: doc.board }];
  for (const t of doc.things) if (t !== but && PIECES[t.is].top) out.push({ x: L + t.at[0] * STEP, z: BACK + t.at[1] * STEP, y: PIECES[t.is].top, of: t });
  return out;
}
export function standing(doc, t) {
  const def = PIECES[t.is];
  if (def.wall) return { x: L + t.at[0], y: t.at[1], z: BACK + 0.01, ry: 0 };
  const x = L + t.at[0] * STEP, z = BACK + t.at[1] * STEP, ry = (t.turn ?? 0) * Math.PI / 4;
  if (def.hangs) return { x, y: def.hangs, z, ry };
  if (def.tops) { let best = null, near = 2.3; for (const s of tops(doc, t)) { const d = Math.hypot(s.x - x, s.z - z); if (d < near) { near = d; best = s; } } if (best) return { ...best, ry }; }
  return { x, y: 0, z, ry };
}
// The nearest place on the grid to a point of the room.
export const cellAt = (x, z) => [Math.round((x - L) / STEP), Math.round((z - BACK) / STEP)].map((v, i) => Math.min(i ? 11 : 13, Math.max(0, v)));
export const hookAt = (x, y) => [Math.min(32, Math.max(0, Math.round(x - L))), Math.min(24, Math.max(0, Math.round(y)))];

const shape = (x, z, ry, [w, d], round) => ({ x, z, w: w / 2, d: d / 2, c: Math.cos(ry), s: Math.sin(ry), round });
const shapeOf = (doc, t) => { const p = standing(doc, t); return shape(p.x, p.z, p.ry, PIECES[t.is].size, PIECES[t.is].round); };
function apart(a, b, by = 0.1) {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.z - b.z) >= a.w + b.w - by;
  if (a.round || b.round) { const [o, r] = a.round ? [a, b] : [b, a], X = o.x - r.x, Z = o.z - r.z, u = Math.abs(X * r.c - Z * r.s), v = Math.abs(X * r.s + Z * r.c); return Math.hypot(Math.max(0, u - r.w), Math.max(0, v - r.d)) >= o.w - by; }
  const X = b.x - a.x, Z = b.z - a.z;
  for (const s of [a, b]) for (const [ax, az] of [[s.c, -s.s], [s.s, s.c]]) { const reach = (o) => o.w * Math.abs(o.c * ax - o.s * az) + o.d * Math.abs(o.s * ax + o.c * az); if (Math.abs(X * ax + Z * az) >= reach(a) + reach(b) - by) return true; }
  return false;
}
function inside(s) { const ex = s.round ? s.w : Math.abs(s.w * s.c) + Math.abs(s.d * s.s), ez = s.round ? s.w : Math.abs(s.w * s.s) + Math.abs(s.d * s.c); return s.x - ex > L - 0.05 && s.x + ex < -L + 0.05 && s.z - ez > BACK - 0.05 && s.z + ez < -BACK + 1.3; }

// The same place, or if it is too close to a wall the nearest one that isn't, so that something can be pushed along a wall.
const INWARDS = [0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3, 4].map((j) => [i, j])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
export function indoors(t, at) {
  const def = PIECES[t.is], [x, z] = at.map((v, i) => (v < (i ? 5.5 : 6.5) ? 1 : -1));
  for (const [i, j] of INWARDS) { const n = [at[0] + i * x, at[1] + j * z]; if (inside(shape(L + n[0] * STEP, BACK + n[1] * STEP, (t.turn ?? 0) * Math.PI / 4, def.size, def.round))) return n; }
  return at;
}

export const ledgeBox = (doc) => { const p = PLACES[doc.board.place]; if (p[3] || !doc.ledge.length) return null; return { x: p[1], y: 11.7 + Math.ceil(doc.ledge.length / 8) * 1.05, w: 14.2, h: Math.ceil(doc.ledge.length / 8) * 2.1 + 0.5 }; };
// Why something can't be where it is, or null if it can.
export function trouble(doc, t) {
  const def = PIECES[t.is];
  if (def.wall) {
    const [w, h] = def.size, x = L + t.at[0], y = t.at[1], hit = (o) => Math.abs(o.x - x) < (o.w + w) / 2 - 0.05 && Math.abs(o.y - y) < (o.h + h) / 2 - 0.05;
    if (x - w / 2 < L + 0.2 || x + w / 2 > -L - 0.2 || y - h / 2 < 1.1 || y + h / 2 > H - 0.4) return 'It doesn’t fit on the wall there';
    const q = SHELLS[doc.shell].window; if (q?.side === 'back' && hit({ x: (q.from + q.to) / 2, y: (q.low + q.high) / 2, w: q.to - q.from + 0.8, h: q.high - q.low + 0.6 })) return 'That’s the window';
    const l = ledgeBox(doc); if (l && hit(l)) return 'Your records are in the way';
    for (const o of doc.wall) if (o !== t && hit({ x: L + o.at[0], y: o.at[1], w: PIECES[o.is].size[0], h: PIECES[o.is].size[1] })) return `The ${PIECES[o.is].name.toLowerCase()} is in the way`;
    return null;
  }
  const at = standing(doc, t), s = shapeOf(doc, t);
  if (at.of) { for (const o of doc.things) if (o !== t && PIECES[o.is].tops && standing(doc, o).of === at.of) return `There’s something on the ${PIECES[at.of.is].name.toLowerCase()} already`; return null; }
  if (!inside(s)) return 'The wall is in the way';
  if (def.over) { const [x, z] = turned(def.over, at.ry); if (!inside({ x: s.x + x, z: s.z + z, w: def.over[2], round: true })) return 'The wall is in the way'; }
  for (const o of doc.things) {
    if (o === t) continue; const d = PIECES[o.is];
    if (!!d.lies !== !!def.lies || !!d.hangs !== !!def.hangs || standing(doc, o).of) continue;
    if (!apart(s, shapeOf(doc, o))) return d.lies ? 'Two rugs can’t lie on each other' : `The ${d.name.toLowerCase()} is in the way`;
  }
  if (!def.lies && !def.hangs) { const b = boardAt(doc); if (!apart(s, shape(b.x, b.z, b.ry, PIECES.sideboard.size))) return 'The sideboard is in the way'; }
  return null;
}
// Whether the whole room is all right, for when the sideboard moves.
export function firstTrouble(doc) { for (const t of [...doc.things, ...doc.wall]) { const why = trouble(doc, t); if (why) return [t, why]; } return null; }
export const lampsIn = (doc) => [...doc.things, ...doc.wall].filter((t) => PIECES[t.is].lamp).length;
// The nearest place to where one would like it, going round in rings.
export function findPlace(doc, t) {
  const def = PIECES[t.is], [cx, cy] = t.at, tries = [];
  if (def.wall) { for (let x = 2; x <= 31; x++) for (let y = 4; y <= 21; y++) tries.push([x, y]); } else for (let x = 0; x <= 13; x++) for (let y = 0; y <= 11; y++) tries.push([x, y]);
  tries.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  for (const at of tries) { const n = { ...t, at }; if (!trouble(doc, n)) return at; }
  return null;
}
