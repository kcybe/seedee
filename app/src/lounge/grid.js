// How a room looks to versions up to 0.8.0, which know a grid of 2.5 units and nothing between: what doc.js writes down for them is measured by this. It is what they do, so nothing in
// here may change, whatever rooms learn since. For how things are now, see places.js.
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import { SHELLS } from './shells.js';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, BACK = -D / 2, TOP = [5.35, 0.15]; // the last on the sideboard
export const STEP = 2.5;
export const PLACES = { left: ['Back, on the left', -8.3, BACK + 2.6, 0], right: ['Back, on the right', 8.3, BACK + 2.6, 0], west: ['Along the left wall', L + 2.6, -3.75, 2], east: ['Along the right wall', -L - 2.6, -3.75, -2] };

export const boardAt = (doc) => { const [, x, z, turn] = PLACES[doc.board.place]; return { x, z, turn, ry: turn * Math.PI / 4 }; };
const turned = ([x, z], ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
// The places on top of tables where a small thing can stand.
function tops(doc, but) {
  const b = boardAt(doc), [x, z] = turned(TOP, b.ry), out = [{ x: b.x + x, z: b.z + z, y: PIECES.sideboard.top, of: doc.board }];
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
const ledgeBox = (doc) => { const p = PLACES[doc.board.place], rows = Math.ceil(doc.ledge.length / 8); return p[3] || !rows ? null : { x: p[1], y: 11.7 + rows * 1.05, w: 14.2, h: rows * 2.1 + 0.5 }; };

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
