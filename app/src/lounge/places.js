// Where the things in a room are, and where they may be. A room is what `readRoom` gives (doc.js):
//   board      { is: 'sideboard', at: [x, z], deg, tint }
//   things     all there is in it, in one list: { is, at: [x, z], deg, tint, size? }, or on a wall { is, side, at: [along, up], tint, size?, disc? }. `size` is 's', 'l' or 'xl'.
//              `cell` and `low` are only there where something is as versions up to 0.8.0 left it: `low` stands on the floor, although there is a table over it
//   windows    [{ is, side, at: [along, up], size: [w, h], tint? }], or null: that of its light (windows.js)
//   shelf      { side, at: [along, up] } where the records hang, or null: over the sideboard
//   shell, look, finish, ledge
// A place is the middle of a thing, in units of 10 cm: on the floor from the back left corner, on a wall ('back', 'left' or 'right') from its left end as one looks at it, and from the floor. Only
// the shelf is held by the middle of its lowest board, because it grows upwards. `deg` turns to the left, seen from above.
// Whatever is asked here is answered as it would be written down: to 0.01, and in whole degrees.
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import { isWindow, windowsOf } from './windows.js';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, BACK = -D / 2, EPS = 1e-9;
export const LONG = { back: W, left: D, right: D }; // the walls. There is no fourth
export const SIZES = { s: 0.7, m: 1, l: 1.4, xl: 1.75 }, sizesOf = (is) => (PIECES[is].lies ? ['s', 'm', 'l', 'xl'] : PIECES[is].wall ? ['s', 'm', 'l'] : ['m']);
export const MOST = 60, PANES = 6, ON_TOP = 8, DEEP = 3; // things in all, windows, things on one table, rugs on each other
// On the sideboard: where the player and the rack stand, and the spot in the rooms of before for something small.
export const SPOT = { player: [0, 0.75], rack: -5.6, top: [5.35, 0.15] };
// What is kept there, as seen from its middle: from where to where along it and to the front, from which height on, and why. All else is for whatever one likes to put there, also right beside the player. It is
// as much as any of the players takes with its lid open, the row when it is leafed through, and a case on its way (twin.js). test/lane.test.js measures them against this, so run it after changing a number.
const TIGHT = 'It’s too high there: the discs go past';
export const KEPT = [[-0.9, 0.9, -0.35, 1.65, 0, 'The player is in the way'], [-7.8, -3.4, -9, 0.95, 0, 'Your records are in the way'], [-3.7, 2.9, -9, -0.9, 0, 'Your records are in the way'], [2.9, 3.4, -9, -1.4, 0, 'Your records are in the way'],
  [-0.95, 1.4, -0.9, 0.85, 0.58, TIGHT], [-1.55, 1.4, 0.85, 9, 0.55, TIGHT]];
const FRONT = 1.3;  // where the floor ends towards us there is no wall, and things may stand over it by so much
const SKIRTING = 1; // how high it is
const SLACK = 0.05; // so much of a thing doesn't count, because sizes are a little generous. What is put somewhere by `nearest` keeps clear by all of it wherever it can,
const LOOSE = 0.04; // and never uses it up, so that there is something left for when places are rounded, also of what goes along. Only for rugs, or it would find heaps where `trouble` finds none
const LEAN = 0.35;  // a tray that is turned has always been a little in the wall with one corner, on the sideboard and on a small table beside it. `trouble` lets that pass, `nearest` puts nothing there
const HAIR = 0.02;  // what stands on a table that was turned is written down to 0.01 again, and may then be so much nearer to the next one. For what is there already that is no trouble
const RISE = 0.2;   // things that are over each other by no more than that don't meet: one table is a hair higher than what stands on the next

export const round = (v) => Math.round(v * 100) / 100 + 0; // as fine as places are written down, and never -0
export const degrees = (v) => ((Math.round(v) % 360) + 360) % 360 || 0;
export const radians = (deg) => (deg / 45) * (Math.PI / 4);
const turned = ([x, z], ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
const isShelf = (t) => !t.is, onSide = (t) => !!t.side, NONE = {}, defOf = (t) => (isWindow(t) || isShelf(t) ? NONE : PIECES[t.is]); // a window may be called like a piece
export const sizeOf = (t) => (Array.isArray(t.size) ? t.size : PIECES[t.is].size.map((v) => v * SIZES[t.size ?? 'm']));
const low = (t) => PIECES[t.is].name.toLowerCase(), blocks = (t) => `The ${low(t)} is in the way`;

// ---------- shapes ----------
const shape = (x, z, deg, [wide, deep], round, less = 0) => { const a = radians(deg), w = Math.max(0, wide / 2 - less), d = Math.max(0, deep / 2 - less); return { x, z, w, d, c: Math.cos(a), s: Math.sin(a), round, all: round ? w : Math.hypot(w, d) }; };
const shapeOf = (t, less) => shape(round(t.at[0]), round(t.at[1]), degrees(t.deg ?? 0), sizeOf(t), PIECES[t.is].round, less);
// How far it goes from its middle in a direction.
const reach = (o, x, z) => (o.round ? o.w : o.w * Math.abs(o.c * x - o.s * z) + o.d * Math.abs(o.s * x + o.c * z));
function apart(a, b) {
  const X = b.x - a.x, Z = b.z - a.z, r = a.all + b.all; if (X * X + Z * Z >= r * r) return true; if (a.round && b.round) return Math.hypot(X, Z) >= r - EPS;
  if (a.round || b.round) { const [o, r] = a.round ? [a, b] : [b, a], u = Math.abs(X * r.c - Z * r.s), v = Math.abs(X * r.s + Z * r.c); return Math.hypot(Math.max(0, u - r.w), Math.max(0, v - r.d)) >= o.w - EPS; }
  const between = (x, z) => Math.abs(X * x + Z * z) >= reach(a, x, z) + reach(b, x, z) - EPS;
  return between(a.c, -a.s) || between(a.s, a.c) || between(b.c, -b.s) || between(b.s, b.c);
}
const within = (o, x, z) => { const X = x - o.x, Z = z - o.z; return o.round ? Math.hypot(X, Z) <= o.w + EPS : Math.abs(X * o.c - Z * o.s) <= o.w + EPS && Math.abs(X * o.s + Z * o.c) <= o.d + EPS; };
// The line on which the middle of `m` moves when it goes once round `o` and always touches it: straight ways, and circles, of which only a part counts.
function around(o, m) {
  const r = (o.round ? o.w : 0) + (m.round ? m.w : 0), ways = []; for (const b of [o, m]) if (!b.round) ways.push([b.w * b.c, -b.w * b.s], [b.d * b.s, b.d * b.c]);
  for (const g of ways) if (g[1] < 0 || (g[1] === 0 && g[0] < 0)) { g[0] = -g[0]; g[1] = -g[1]; }
  const turn = (g) => g[0] / (Math.abs(g[0]) + g[1] || 1); ways.sort((a, b) => turn(b) - turn(a)); // from the right round to the left
  let x = o.x, z = o.z, far = r; for (const g of ways) { x -= g[0]; z -= g[1]; far += Math.hypot(...g); }
  const parts = r ? [{ x, z, r }] : []; for (const by of [2, -2]) for (const g of ways) { const X = x + by * g[0], Z = z + by * g[1], l = Math.hypot(X - x, Z - z); if (l < EPS) continue; const nx = ((Z - z) / l) * r, nz = (-(X - x) / l) * r; parts.push({ x: x + nx, z: z + nz, X: X + nx, Z: Z + nz }); x = X; z = Z; if (r) parts.push({ x, z, r }); }
  return { x: o.x, z: o.z, far, parts };
}
const frame = (x0, x1, z0, z1) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, far: Math.hypot(x1 - x0, z1 - z0) / 2, parts: [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]].map(([x, z, X, Z]) => ({ x, z, X, Z })) });

// Where two of these parts cross.
function crossings(a, b, f) {
  if (a.r && b.r) {
    const X = b.x - a.x, Z = b.z - a.z, l = Math.hypot(X, Z); if (l < EPS || l > a.r + b.r || l < Math.abs(a.r - b.r)) return;
    const k = (l * l + a.r * a.r - b.r * b.r) / (2 * l), h = Math.sqrt(Math.max(0, a.r * a.r - k * k)), x = a.x + (X * k) / l, z = a.z + (Z * k) / l; f(x - (Z * h) / l, z + (X * h) / l); f(x + (Z * h) / l, z - (X * h) / l); return;
  }
  if (a.r) [a, b] = [b, a]; const X = a.X - a.x, Z = a.Z - a.z;
  if (b.r) { const A = X * X + Z * Z, x = a.x - b.x, z = a.z - b.z, B = x * X + z * Z, q = B * B - A * (x * x + z * z - b.r * b.r); if (q < 0) return; for (const k of [(-B - Math.sqrt(q)) / A, (-B + Math.sqrt(q)) / A]) if (k > -EPS && k < 1 + EPS) f(a.x + X * k, a.z + Z * k); return; }
  const U = b.X - b.x, V = b.Z - b.z, n = X * V - Z * U; if (Math.abs(n) < EPS) return;
  const k = ((b.x - a.x) * V - (b.z - a.z) * U) / n, j = ((b.x - a.x) * Z - (b.z - a.z) * X) / n; if (k > -EPS && k < 1 + EPS && j > -EPS && j < 1 + EPS) f(a.x + X * k, a.z + Z * k);
}
// The nearest place to a point that is free, and nearer than `far`. Such a place is the point itself, or lies where one of the lines comes closest to it, or where two of them cross: there is no
// other way of being pushed out of something. So nothing is tried out, and none that is nearer is ever missed.
function closest(x, z, far, lines, free) {
  if (free(x, z)) return { x, z, off: 0 }; let best = null, near = far;
  const see = (X, Z) => { const off = Math.hypot(X - x, Z - z); if (off < near - EPS && free(X, Z)) { near = off; best = { x: X, z: Z, off }; } };
  const all = []; for (const o of lines) if (Math.hypot(o.x - x, o.z - z) - o.far < far) for (const p of o.parts) {
    if (p.r) { const l = Math.hypot(x - p.x, z - p.z), k = p.r / l; p.off = Math.abs(l - p.r); if (l > EPS) see(p.x + (x - p.x) * k, p.z + (z - p.z) * k); else for (const [X, Z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) see(p.x + X * p.r, p.z + Z * p.r); }
    else { const X = p.X - p.x, Z = p.Z - p.z, k = Math.min(1, Math.max(0, ((x - p.x) * X + (z - p.z) * Z) / (X * X + Z * Z || 1))), a = p.x + X * k, b = p.z + Z * k; p.off = Math.hypot(a - x, b - z); see(a, b); }
    if (p.off < near) { p.of = o; if (p.r) { p.a = p.x; p.b = p.z; p.l = p.r; } else { p.a = (p.x + p.X) / 2; p.b = (p.z + p.Z) / 2; p.l = Math.hypot(p.X - p.x, p.Z - p.z) / 2; } all.push(p); }
  }
  // Nothing is nearer where two of them cross than the farther of the two, so once that is too far away, so are all that follow.
  all.sort((p, q) => p.off - q.off); for (let j = 1; j < all.length; j++) { const q = all[j], { of, a, b, l } = q; for (let i = 0; i < j; i++) {
    if (q.off >= near) return best; const p = all[i], A = p.a - a, B = p.b - b, r = p.l + l + EPS; if (p.of !== of && A * A + B * B <= r * r) crossings(p, q, see);
  } }
  return best;
}

// ---------- where things are ----------
/** A place on a wall as one in the room, `out` units before it. */
export function onWall(side, [along, up], out = 0.01) { return side === 'back' ? { x: L + along, y: up, z: BACK + out, ry: 0 } : side === 'left' ? { x: L + out, y: up, z: -BACK - along, ry: Math.PI / 2 } : { x: -L - out, y: up, z: BACK + along, ry: -Math.PI / 2 }; }
export const boardAt = (room) => { const { at: [x, z], deg } = room.board; return { x: L + x, z: BACK + z, ry: radians(deg > 180 ? deg - 360 : deg) }; };
/** Where the records hang: where somebody put them, or over the sideboard, on the wall it has its back to. */
export function shelfOf(room) {
  if (room.shelf) return room.shelf; const { at, deg } = room.board, side = behind(deg);
  return { side, at: [round(Math.min(LONG[side] - SHELF / 2, Math.max(SHELF / 2, along(side, ...at)))), HOOK] };
}
const SHELF = 14.2, HOOK = 11.7, rows = (room) => Math.ceil(room.ledge.length / 8), behind = (deg) => ['back', 'left', 'back', 'right'][Math.round(degrees(deg) / 90) % 4], along = (side, x, z) => (side === 'back' ? x : side === 'left' ? D - z : z);
const tops = (room, but) => [room.board, ...room.things.filter((t) => PIECES[t.is].top)].filter((t) => t !== but).map((of) => ({ of, shape: shapeOf(of) }));
// Where two of them are in each other, it is the one whose middle is nearer.
function topAt(all, at) {
  const x = round(at[0]), z = round(at[1]); let best, near; for (const o of all) if (within(o.shape, x, z)) {
    if (!best) { best = o; continue; } const off = ({ of, shape: s }) => { const [u, v] = PIECES[of.is].fixed ? turned(SPOT.top, radians(of.deg)) : [0, 0]; return Math.hypot(x - s.x - u, z - s.z - v); };
    near ??= off(best); const d = off(o); if (d < near) { near = d; best = o; }
  }
  return best;
}
/** The table a place is over, or the sideboard. */
export const topOver = (room, at) => topAt(tops(room), at)?.of;
// Whoever comes later in the list lies on top. More than may lie on each other can only have been written down by hand: they stay in order, but the heap grows no higher than by one.
function rugsUnder(room, t) {
  const on = []; for (const o of room.things) if (PIECES[o.is].lies) { const s = shapeOf(o, SLACK), n = on.reduce((n, [p, m]) => (m >= n && !apart(s, p) ? m + 1 : n), 0); if (o === t) return n < DEEP ? n : DEEP - 1 / (n - DEEP + 2); on.push([s, n]); }
  return 0;
}
/** The rugs that a rug lies on, all or with a corner. */
export function beneath(room, t) { const s = shapeOf(t, SLACK), on = []; for (const o of room.things) { if (o === t) break; if (PIECES[o.is].lies && !apart(s, shapeOf(o, SLACK))) on.push(o); } return on; }
/** Where a thing is in the room as it is drawn, whose middle is the middle of its floor. `of`: what it stands on, if that isn't the floor. `under`: how many rugs a rug lies on, and always less than DEEP. */
export function standing(room, t) {
  if (onSide(t)) return onWall(t.side, t.at); const def = PIECES[t.is];
  const x = L + t.at[0], z = BACK + t.at[1], ry = radians(t.deg); if (def.hangs) return { x, y: def.hangs, z, ry };
  if (def.lies) return { x, y: 0, z, ry, under: rugsUnder(room, t) };
  const top = def.tops && !t.low && topAt(tops(room), t.at); return top ? { x, y: PIECES[top.of.is].top, z, ry, of: top.of } : { x, y: 0, z, ry };
}
/** What stands on it, and goes wherever it goes. */
export const riders = (room, t) => { if (!defOf(t).top) return []; const all = tops(room); return room.things.filter((o) => PIECES[o.is].tops && !o.low && topAt(all, o.at)?.of === t); };
const beside = (t, o, by) => turned([o.at[0] - t.at[0], o.at[1] - t.at[1]], radians(by)); // where it is from the middle of what it stands on, once that is turned
/**
 * Puts a thing somewhere else, with all that stands on it, or gives it another size. Whether it may be there isn't asked: that is for `trouble` before. If it's held over others meanwhile, `on` is what stood on it when
 * it was taken. Records that hung over the sideboard hang where they are put from then on.
 */
export function carry(room, t, { at = t.at, deg = t.deg, side = t.side, size = t.size }, on = riders(room, t)) {
  if (isShelf(t)) room.shelf = t; const by = side ? 0 : degrees(deg) - degrees(t.deg);
  for (const o of on) { const [u, v] = beside(t, o, by); o.at = [at[0] + u, at[1] + v]; o.deg = degrees(o.deg + by); delete o.cell; delete o.low; }
  t.at = [...at]; if (side) t.side = side; else t.deg = degrees(deg); if (Array.isArray(size)) t.size = [...size]; else if (size && size !== 'm') t.size = size; else delete t.size; delete t.cell; delete t.low;
}

// ---------- where they may be ----------
// A field is where the middle of a thing may go: `why` says what is against a place, if anything is, and `lines` are where that begins. `less` of everything doesn't count.
// What stands in the room, on what (`of`), and from where to where it goes up, but for `t`, which is about to move.
function look(room, t) {
  const all = tops(room, t); return { all, stands: [room.board, ...room.things].filter((o) => { const d = PIECES[o.is]; return o !== t && !d.wall && !d.lies && !d.hangs; }).map((o) => {
    const of = PIECES[o.is].tops && !o.low ? topAt(all, o.at)?.of : undefined, y = of ? PIECES[of.is].top : 0; return { t: o, of, y, top: y + PIECES[o.is].high };
  }) };
}
// Whether `t` could touch it at all where it is looked for, which `nearest` says and nobody else.
const reaches = ({ seek }, m, s) => !seek || Math.hypot(s.x - seek.x, s.z - seek.z) < seek.far + m.all + s.all + 0.1;
// The first that is in the way of a place. For one search it asks what was in the way of the last place before the others, since mostly it still is.
const first = (all, blocks) => { let last; return (x, z) => (last && blocks(last, x, z) ? last : (last = all.find((o) => blocks(o, x, z)))); };
const meet = (a, b) => a.top > b.y + RISE && b.top > a.y + RISE;
// What stands on a thing goes with it, so it is a part of it here: it mustn't be in the wall either, nor in something high beside the table, and neither may the records over the sideboard be in a picture.
function floor(room, t, to, less, see, on, lean, along = on) {
  const def = PIECES[t.is], deg = degrees(to.deg), part = (o, deg, x, z, y, lean) => { const { round, high } = PIECES[o.is], size = sizeOf(o), whole = shape(0, 0, deg, size, round); return { m: shape(0, 0, deg, size, round, less), x, z, y, top: y + high, ex: reach(whole, 1, 0) - lean, ez: reach(whole, 0, 1) - lean }; };
  const by = deg - degrees(t.deg), parts = [part(to, deg, 0, 0, 0, less), ...along.map((o) => part(o, degrees(o.deg + by), ...beside(t, o, by).map(round), def.top, lean))];
  let x0 = 0, x1 = W, z0 = 0, z1 = D; for (const { x, z, ex, ez } of parts) { x0 = Math.max(x0, ex - x); x1 = Math.min(x1, W - ex - x); z0 = Math.max(z0, ez - z); z1 = Math.min(z1, D - z, D + FRONT - ez - z); }
  if (def.over) { const [x, z] = turned(def.over, radians(deg)), r = def.over[2] - less; x0 = Math.max(x0, r - x); x1 = Math.min(x1, W - r - x); z0 = Math.max(z0, r - z); z1 = Math.min(z1, D + FRONT - r - z); }
  const none = x0 > x1 || z0 > z1, out = (x, z) => !(x >= x0 - EPS && x <= x1 + EPS && z >= z0 - EPS && z <= z1 + EPS), wall = def.lies && none ? 'It’s too long to lie that way' : 'The wall is in the way', m = parts[0].m;
  const mine = def.lies || def.hangs ? room.things.filter((o) => { const d = PIECES[o.is]; return o !== t && !d.wall && !d.lies === !def.lies && !d.hangs === !def.hangs; }).map((o) => ({ p: parts[0], o, s: shapeOf(o, less) }))
    : see.stands.filter((s) => !on.includes(s.t)).flatMap((s) => parts.filter((p) => meet(p, s)).map((p) => { const o = shapeOf(s.t, less); return { p, o: s.t, s: { ...o, x: o.x - p.x, z: o.z - p.z } }; }).filter(({ p, s }) => reaches(see, p.m, s)));
  const hit = first(mine, ({ p, s }, x, z) => { p.m.x = x; p.m.z = z; return !apart(p.m, s); }), rail = t === room.board && !room.shelf && rows(room) > 0 && over(room, deg, less);
  // As many rugs lie on each other as there are of which each lies on every other.
  const heap = (x, z) => { m.x = x; m.z = z; const on = mine.map((o) => o.s).filter((s) => !apart(m, s)), more = (n, from) => n >= DEEP || from.some((o, i) => more(n + 1, from.slice(i + 1).filter((p) => !apart(o, p)))); return more(0, on); };
  return { box: [x0, x1, z0, z1], m, lines: none ? [] : [frame(x0, x1, z0, z1), ...mine.map(({ p, s }) => around(s, p.m)), ...(rail ? rail.lines : [])],
    why: (x, z) => { if (out(x, z)) return wall; if (def.lies) return heap(x, z) ? `Only ${DEEP} rugs can lie on each other` : null; const h = hit(x, z); return h ? blocks(h.o) : rail ? rail.why(x, z) : null; } };
}
// Records that nobody has put anywhere come along with the sideboard. In their way is what they would hang in on the wall behind it.
function over(room, deg, less) {
  const side = behind(deg), f = wall(room, { side }, { side, at: [0, HOOK] }, less / 2), y = HOOK + f.up, lo = SHELF / 2, hi = LONG[side] - lo, far = W + D;
  const at = (a) => (side === 'back' ? { x: a, z: 0, X: a, Z: D } : { x: 0, z: side === 'left' ? D - a : a, X: W, Z: side === 'left' ? D - a : a });
  const lines = f.others.filter(({ s }) => Math.abs(s.z - y) < s.d + f.m.d).flatMap(({ s }) => [s.x - s.w - f.m.w, s.x + s.w + f.m.w]).filter((a) => a > lo && a < hi).map((a) => { const p = at(a); return { x: (p.x + p.X) / 2, z: (p.z + p.Z) / 2, far, parts: [p] }; });
  return { lines, why: (x, z) => f.why(Math.min(hi, Math.max(lo, along(side, x, z))), y) };
}
function surface(room, t, to, less, see, lean, { of, shape: top }) {
  const size = sizeOf(to), def = PIECES[t.is], deg = degrees(to.deg), whole = shape(0, 0, deg, size, def.round), m = shape(0, 0, deg, size, def.round, less), far = (e) => e / 2 - less, y = PIECES[of.is].top, me = { y, top: y + def.high }; // it may stand over the edge by a quarter of itself
  const w = Math.max(0, top.w - far(top.round ? Math.max(whole.w, whole.d) : reach(whole, top.c, -top.s))), d = Math.max(0, top.d - far(reach(whole, top.s, top.c))), edge = { ...top, w, d }, name = low(of);
  const ex = reach(whole, 1, 0) - lean, ez = reach(whole, 0, 1) - lean, x0 = Math.max(0, ex), z0 = Math.max(0, ez), x1 = W - x0, z1 = Math.min(D, D + FRONT - ez), out = (x, z) => !(x >= x0 - EPS && x <= x1 + EPS && z >= z0 - EPS && z <= z1 + EPS);
  // in its way is what stands there too, and what is higher than this table, beside it or on another one
  const same = see.stands.filter((s) => s.of === of), others = [...same, ...see.stands.filter((s) => s.of !== of && s.t !== of && meet(me, s))].filter((s) => reaches(see, m, (s.s = shapeOf(s.t, less)))), says = others.map((s) => blocks(s.t)), shapes = others.map((s) => s.s);
  if (of === room.board) for (const [a, b, c, d, from, say] of KEPT) if (def.high > from) { const by = radians(degrees(of.deg)), z0 = Math.max(c, -top.d - 1), z1 = Math.min(d, top.d + 1), [x, z] = turned([(a + b) / 2, (z0 + z1) / 2], by); shapes.push(shape(top.x + x, top.z + z, degrees(of.deg), [b - a, z1 - z0], false, less)); says.push(say); }
  const full = same.length >= ON_TOP && `No more fits on the ${name}`, hit = first(shapes, (o, x, z) => { m.x = x; m.z = z; return !apart(m, o); });
  return { lines: full ? [] : [frame(x0, x1, z0, z1), around(edge, { round: true, w: 0 }), ...shapes.map((o) => around(o, m))],
    why: (x, z) => { if (full) return full; if (!within(edge, x, z)) return `It doesn’t fit on the ${name} there`; if (out(x, z)) return 'The wall is in the way'; const o = hit(x, z); return o ? says[shapes.indexOf(o)] : null; } };
}
// On a wall everything is a rectangle, and `gap` is how far others keep off, to the sides and up and down. A window has to be cut out of the wall, so none of it may be beside that.
/** The records on the wall as one thing in the way, with the middle of them; null if there are none. */
export const shelfBox = (room) => { const shelf = shelfOf(room), n = rows(room); return n ? { of: shelf, side: shelf.side, at: [shelf.at[0], shelf.at[1] + n * 1.05], size: [SHELF, n * 2.1 + 0.5] } : null; };
function wall(room, t, to, less) {
  const n = rows(room) || 1, glass = isWindow(t), [w, h] = isShelf(t) ? [SHELF, n * 2.1 + 0.5] : sizeOf(to), up = isShelf(t) ? n * 1.05 : 0, side = glass ? 0.8 : 0, m = shape(0, 0, 0, [w, h], false, less), edge = glass ? 0 : less;
  const x0 = w / 2 + side - edge, x1 = LONG[to.side] - x0, y0 = SKIRTING + h / 2 - edge, y1 = H - h / 2 + edge, others = [], add = (o, x, y, say) => { if (o !== t && o.side === to.side) { const [a, b] = sizeOf(o); others.push({ of: o.of ?? o, s: shape(o.at[0], o.at[1], 0, [a + x * 2, b + y * 2], false, less), say }); } };
  for (const o of windowsOf(room)) add(o, glass ? 0.8 : 0.4, glass ? 0.8 : 0.3, glass ? 'The other window is too close' : 'That’s the window'); const l = !isShelf(t) && shelfBox(room); if (l) add(l, glass ? 0.4 : 0, glass ? 0.3 : 0, 'Your records are in the way');
  for (const o of room.things) if (onSide(o)) add(o, glass ? 0.4 : 0, glass ? 0.3 : 0, blocks(o));
  return { up, m, others, box: [x0, x1, y0 - up, y1 - up], lines: x0 > x1 || y0 > y1 ? [] : [frame(x0, x1, y0, y1), ...others.map(({ s }) => around(s, m))],
    why: (x, y) => { if (!(x >= x0 - EPS && x <= x1 + EPS && y >= y0 - EPS && y <= y1 + EPS)) return 'It doesn’t fit on the wall there'; m.x = x; m.z = y; return others.find(({ s }) => !apart(m, s))?.say ?? null; } };
}
const full = (room, t) => (isShelf(t) || t === room.board ? null : isWindow(t) ? (room.windows?.length >= PANES && !room.windows.includes(t) ? `A room holds ${PANES} windows` : null) : room.things.length >= MOST && !room.things.includes(t) ? `A room holds ${MOST} things` : null);

/**
 * Why a thing can't be where it is, in words, or null if it can. It may be one that isn't in the room, a window, the sideboard or the shelf; and with `to` ({ at, deg, size, side }) it is about being there instead.
 * The answer is for all that goes along: what stands on it (`on`, as for `carry`), and the records over the sideboard. `only`: the table it has to stand on.
 */
export function trouble(room, t, to, on = riders(room, t), only) { return ask(room, t, to, on, on, SLACK, only); }
function ask(room, t, to, on, along, less = SLACK, only) {
  if (isShelf(t) && !to && !rows(room)) return null; // a shelf without records isn't seen, so it's in nobody's way, but it's put where the first of them will fit
  const down = !to && t.low; to = to ? { ...t, ...to } : t; const [x, z] = to.at.map(round), no = full(room, t); if (no) return no; if (onSide(to)) { const f = wall(room, t, to, less / 2); return f.why(x, z + f.up); }
  const see = look(room, t), top = only ? see.all.find((o) => o.of === only) : PIECES[t.is].tops && !down && topAt(see.all, [x, z]); return (top ? surface(room, t, to, less, see, LEAN, top) : floor(room, t, to, less, see, on, LEAN, along)).why(x, z);
}
/** The first thing that can't be where it is, and why. Each answers for itself. */
export function firstTrouble(room) { for (const t of [...room.things, ...room.windows ?? [], ...room.shelf ? [room.shelf] : [], room.board]) { const why = ask(room, t, undefined, riders(room, t), [], SLACK + HAIR); if (why) return [t, why]; } return null; }

/**
 * The nearest place to a wanted one (`to`, `on` and `only`, as for `trouble`) where a thing may be, or null if there is none within `far` units. What is in its way pushes it out by the shortest way, so along a
 * wall it slides, and past the middle of what it can't go through it is on the other side. It touches the others and no more, and only uses what `trouble` lets pass where that takes it a good deal nearer, such as into a gap.
 * What is in the room can always stay: asked for the very place it has, this gives that, or one less than 2.5 cm beside it, if `trouble` lets it pass.
 */
export function nearest(room, t, to, far = 5, on = riders(room, t), only) {
  to = { ...t, ...to }; if (full(room, t)) return null; const hung = onSide(to), see = hung ? null : { ...look(room, t), seek: { x: to.at[0], z: to.at[1], far } }; let best = null;
  const near = hung || !PIECES[t.is].tops ? [] : see.all.filter((o) => (!only || o.of === only) && Math.hypot(o.shape.x - to.at[0], o.shape.z - to.at[1]) < far + Math.hypot(o.shape.w, o.shape.d)), under = (x, z) => (near.length ? topAt(see.all, [x, z])?.of : null);
  const field = (i, less, lean = less) => (hung ? wall(room, t, to, less / 2) : i ? surface(room, t, to, less, see, lean, near[i - 1]) : floor(room, t, to, less, see, on, lean)), sure = [];
  for (const less of [0, defOf(t).lies ? SLACK : LOOSE]) for (let i = only ? 1 : 0; i <= near.length; i++) {
    const most = best ? best.off - (less ? 0.25 : 0) : far + 0.005; if (most <= 0) continue; const f = field(i, less), up = f.up ?? 0;
    const p = closest(to.at[0], to.at[1] + up, most, f.lines, (x, z) => !f.why(x, z) && (i > 0 ? !only || under(x, z) === only : hung || !under(x, z))); if (!p) continue; const ok = sure[i] ??= field(i, SLACK, LEAN);
    // written down it is a hair beside that, and has to be right there too. Only in a sharp corner between two rugs the first such place is farther away
    let at = null, least = Infinity; for (let k = 1; k <= 8 && !at; k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) { if (k > 1 && Math.max(Math.abs(a), Math.abs(b)) < k) continue; const x = round(p.x + a / 100), z = round(p.z - up + b / 100), off = Math.hypot(x - p.x, z + up - p.z); if (off < least && !ok.why(x, z + up) && (hung || (x >= 0 && z >= 0 && x <= W && z <= D && !!under(x, z) === i > 0))) { least = off; at = [x, z]; } }
    if (at) best = { at, off: p.off };
  }
  return (!best || best.off >= 0.25) && stays(room, t, to) && !trouble(room, t, to, on, only) ? to.at.map(round) : best && best.at;
}
const alike = (a, b) => (Array.isArray(a) ? a.every((v, i) => round(v) === round(b[i])) : (a ?? 'm') === (b ?? 'm'));
// Whether that is where a thing of the room is already, as it is.
const stays = (room, t, to) => (isShelf(t) || t === room.board || room.things.includes(t) || !!room.windows?.includes(t)) && t.side === to.side && degrees(t.deg ?? 0) === degrees(to.deg ?? 0) && alike(t.at, to.at) && alike(t.size, to.size);
/** A place for a thing as near to its own as there is one, or null in a room that is too full. */
export const findPlace = (room, t) => nearest(room, t, t, Infinity);

// ---------- a window comes to where something hangs ----------
/** The room without what hangs on its walls, but with its windows: where a window may be, if all of that goes out of its way. */
export const bare = (room) => ({ ...room, things: room.things.filter((t) => !onSide(t)), ledge: [] });
/**
 * What hangs where this window is now, and where each of it goes: [[thing, { side, at }]], to be carried there. It stays on its wall if it can, and nothing but itself has to move for it. Null if there is no place left for one of them.
 * Below the top of the sideboard nobody would find it again, so it only goes there if it was as low before, or if there is no other place at all.
 */
export function makeWay(room, q) {
  const f = wall(room, q, q, SLACK / 2), way = { ...f.m, x: q.at[0], z: q.at[1] }, big = (t) => (isShelf(t) ? Infinity : sizeOf(t)[0] * sizeOf(t)[1]), hit = f.others.filter(({ of, s }) => !isWindow(of) && !apart(way, s)).map(({ of }) => of).sort((a, b) => (big(a) < big(b) ? 1 : -1));
  const out = []; let rest = { ...room, things: room.things.filter((t) => !hit.includes(t)), ...(hit.some(isShelf) && { ledge: [] }) };
  for (const t of hit) {
    if (isShelf(t)) rest = { ...rest, ledge: room.ledge }; let to = null;
    for (const [side, x] of [[t.side, t.at[0]], ...[0.5, 0.2, 0.8].map((k) => [t.side, LONG[t.side] * k]), ...Object.keys(LONG).filter((s) => s !== t.side).map((s) => [s, LONG[s] / 2])]) { const at = nearest(rest, t, { side, at: [x, t.at[1]] }, Infinity); if (!at) continue; const seen = at[1] >= Math.min(t.at[1], PIECES.sideboard.top); if (seen || !to) to = { side, at }; if (seen) break; }
    if (!to) return null; out.push([t, to]); rest = isShelf(t) ? { ...rest, shelf: to } : { ...rest, things: [...rest.things, { ...t, ...to }] };
  }
  return out;
}
export const lampsIn = (room) => room.things.filter((t) => PIECES[t.is].lamp).length;

/**
 * What a thing could catch on, for whoever moves it: the lines on which its middle is where it meets a wall or another thing edge to edge, or is in line with the middle of either. Three lists: along the room
 * (on a wall: along it) and into it (up), each { at, how: 'edge' | 'middle', of }, and those that run askew, because the thing beside is turned: { dir, at, how, of }, on which x * dir[0] + z * dir[1] = at.
 * `of` is null for the walls. Edges are only there where they lie flat on each other, and are where `nearest` stops too. Whether it may be there is for `trouble` to say.
 */
export function lines(room, t, to) {
  to = { ...t, ...to }; const out = [[], [], []], hung = onSide(to), on = hung ? [] : riders(room, t), f = hung ? wall(room, t, to, 0) : floor(room, t, to, 0, look(room, t), on, 0), up = f.up ?? 0, long = hung ? [LONG[to.side], H] : [W, D];
  for (const i of [0, 1]) out[i].push({ at: f.box[i * 2], how: 'edge', of: null }, { at: long[i] / 2 - i * up, how: 'middle', of: null }, { at: f.box[i * 2 + 1], how: 'edge', of: null });
  const add = (list, mid, by, of, more) => { if (by !== null) list.push({ ...more, at: mid - by, how: 'edge', of }, { ...more, at: mid + by, how: 'edge', of }); list.push({ ...more, at: mid, how: 'middle', of }); };
  if (hung) { for (const { of, s } of f.others) { add(out[0], s.x, s.w + f.m.w, of); add(out[1], s.z - up, s.d + f.m.d, of); } return out; }
  const deg = degrees(to.deg); for (const o of [room.board, ...room.things]) {
    const { hangs } = PIECES[o.is]; if (o === t || on.includes(o) || onSide(o) || hangs && !PIECES[t.is].hangs) continue; const s = shapeOf(o), turn = s.round ? (f.m.round ? 0 : deg) : degrees(o.deg), flat = !hangs === !PIECES[t.is].hangs && (s.round || f.m.round || (turn - deg) % 90 === 0), straight = turn % 90 === 0;
    for (const i of [0, 1]) { const dir = i ? [0, 1] : [1, 0]; add(out[i], i ? s.z : s.x, flat && straight ? reach(s, ...dir) + reach(f.m, ...dir) : null, o); }
    if (flat && !straight) { const a = radians(turn), c = Math.cos(a), n = Math.sin(a); for (const dir of [[c, -n], [n, c]]) add(out[2], s.x * dir[0] + s.z * dir[1], reach(s, ...dir) + reach(f.m, ...dir), o, { dir }); }
  }
  return out;
}
