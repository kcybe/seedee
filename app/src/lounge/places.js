// Where the things in a room are, and where they may be. A room is what `readRoom` gives (doc.js):
//   board      { is: 'sideboard', at: [x, z], deg, tint }
//   things     all there is in it, in one list: { is, at: [x, z], deg, tint, size? }, or on a wall { is, side, at: [along, up], tint, size?, disc? }. `size` is 's', 'l' or 'xl'
//   windows    [{ is, side, at: [along, up], size: [w, h], tint? }], or null: that of its light (windows.js)
//   shelf      { side, at: [along, up] } where the records hang, or null: over the sideboard
//   shell, look, finish, ledge
// A place is the middle of a thing, in units of 10 cm: on the floor from the back left corner, on a wall ('back', 'left' or 'right') from its left end as one looks at it, and from the floor. Only
// the shelf is held by the middle of its lowest board, because it grows upwards. `deg` turns to the left, seen from above.
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import { windowsOf } from './windows.js';

const { w: W, d: D, h: H } = ROOM, L = -W / 2, BACK = -D / 2, EPS = 1e-9;
export const LONG = { back: W, left: D, right: D }; // the walls. There is no fourth
export const SIZES = { s: 0.7, m: 1, l: 1.4, xl: 1.75 }, sizesOf = (is) => (PIECES[is].lies ? ['s', 'm', 'l', 'xl'] : PIECES[is].wall ? ['s', 'm', 'l'] : ['m']);
export const ON_TOP = 8, DEEP = 3; // so many things on one table, and so many rugs on each other
// On the sideboard: where the player and the rack stand, and what is kept for them, from where to where along it.
export const SPOT = { player: [0, 0.75], rack: -5.6, kept: [[-2.3, 2.3, 'The player is in the way'], [-7.8, -3.4, 'Your records are in the way']] };
const FRONT = 1.3;  // where the floor ends towards us there is no wall, and things may stand over it by so much
const SKIRTING = 1; // how high it is
const SLACK = 0.05; // so much of a thing doesn't count, because sizes are a little generous. What is put somewhere by `nearest` keeps clear by all of it wherever it can.

export const round = (v) => Math.round(v * 100) / 100 + 0; // as fine as places are written down, and never -0
export const radians = (deg) => (deg / 45) * (Math.PI / 4);
const turned = ([x, z], ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
export const sizeOf = (t) => (Array.isArray(t.size) ? t.size : PIECES[t.is].size.map((v) => v * SIZES[t.size ?? 'm']));
const low = (t) => PIECES[t.is].name.toLowerCase(), blocks = (t) => `The ${low(t)} is in the way`;

// ---------- shapes ----------
const shape = (x, z, deg, [w, d], round, less = 0) => { const a = radians(deg); return { x, z, w: Math.max(0, w / 2 - less), d: Math.max(0, d / 2 - less), c: Math.cos(a), s: Math.sin(a), round }; };
const shapeOf = (t, less) => shape(t.at[0], t.at[1], t.deg ?? 0, sizeOf(t), PIECES[t.is].round, less);
// How far it goes from its middle in a direction.
const reach = (o, x, z) => (o.round ? o.w : o.w * Math.abs(o.c * x - o.s * z) + o.d * Math.abs(o.s * x + o.c * z));
function apart(a, b) {
  const X = b.x - a.x, Z = b.z - a.z; if (a.round && b.round) return Math.hypot(X, Z) >= a.w + b.w - EPS;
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
  const all = lines.filter((o) => Math.hypot(o.x - x, o.z - z) - o.far < far);
  for (const { parts } of all) for (const p of parts) {
    if (p.r) { const l = Math.hypot(x - p.x, z - p.z), k = p.r / l; p.off = Math.abs(l - p.r); if (l > EPS) see(p.x + (x - p.x) * k, p.z + (z - p.z) * k); else for (const [X, Z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) see(p.x + X * p.r, p.z + Z * p.r); }
    else { const X = p.X - p.x, Z = p.Z - p.z, k = Math.min(1, Math.max(0, ((x - p.x) * X + (z - p.z) * Z) / (X * X + Z * Z || 1))), a = p.x + X * k, b = p.z + Z * k; p.off = Math.hypot(a - x, b - z); see(a, b); }
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (Math.hypot(a.x - b.x, a.z - b.z) > a.far + b.far) continue;
    for (const p of a.parts) if (p.off < near) for (const q of b.parts) if (q.off < near) crossings(p, q, see);
  }
  return best;
}

// ---------- where things are ----------
/** A place on a wall as one in the room, `out` units before it. */
export function onWall(side, [along, up], out = 0.01) { return side === 'back' ? { x: L + along, y: up, z: BACK + out, ry: 0 } : side === 'left' ? { x: L + out, y: up, z: -BACK - along, ry: Math.PI / 2 } : { x: -L - out, y: up, z: BACK + along, ry: -Math.PI / 2 }; }
export const boardAt = (room) => { const { at: [x, z], deg } = room.board; return { x: L + x, z: BACK + z, ry: radians(deg > 180 ? deg - 360 : deg) }; };
/** Where the records hang: where somebody put them, or over the sideboard, on the wall it has its back to. */
export function shelfOf(room) {
  if (room.shelf) return room.shelf; const { at: [x, z], deg } = room.board, side = ['back', 'left', 'back', 'right'][Math.round(deg / 90) % 4], along = side === 'back' ? x : side === 'left' ? D - z : z;
  return { side, at: [round(Math.min(LONG[side] - SHELF / 2, Math.max(SHELF / 2, along))), 11.7] };
}
const SHELF = 14.2, rows = (room) => Math.ceil(room.ledge.length / 8);
const tops = (room) => [room.board, ...room.things.filter((t) => PIECES[t.is].top)].map((of) => ({ of, shape: shapeOf(of) }));
const topAt = (all, [x, z]) => all.find((o) => within(o.shape, x, z));
function rugsUnder(room, t) { // whoever comes later in the list lies on top
  const on = []; for (const o of room.things) if (PIECES[o.is].lies) { const s = shapeOf(o, SLACK), n = on.reduce((n, [p, m]) => (m >= n && !apart(s, p) ? m + 1 : n), 0); if (o === t) return n; on.push([s, n]); }
  return 0;
}
/** Where a thing is in the room as it is drawn, whose middle is the middle of its floor. `of`: what it stands on, if that isn't the floor. `under`: how many rugs a rug lies on. */
export function standing(room, t) {
  const def = PIECES[t.is]; if (def.wall) return onWall(t.side, t.at);
  const x = L + t.at[0], z = BACK + t.at[1], ry = radians(t.deg); if (def.hangs) return { x, y: def.hangs, z, ry };
  if (def.lies) return { x, y: 0, z, ry, under: rugsUnder(room, t) };
  const top = def.tops && topAt(tops(room), t.at); return top ? { x, y: PIECES[top.of.is].top, z, ry, of: top.of } : { x, y: 0, z, ry };
}
/** What stands on it, and goes wherever it goes. */
export const riders = (room, t) => { if (!PIECES[t.is].top) return []; const all = tops(room); return room.things.filter((o) => PIECES[o.is].tops && topAt(all, o.at)?.of === t); };
/** Puts a thing somewhere else, with all that stands on it. Whether it may be there isn't asked: that is for `trouble` before. If it's held over others meanwhile, `on` is what stood on it when it was taken. */
export function carry(room, t, { at = t.at, deg = t.deg }, on = riders(room, t)) {
  const [x, z] = t.at, by = deg - t.deg, turn = (d) => ((d % 360) + 360) % 360;
  for (const o of on) { const [u, v] = turned([o.at[0] - x, o.at[1] - z], radians(by)); o.at = [at[0] + u, at[1] + v]; o.deg = turn(o.deg + by); delete o.cell; }
  t.at = [...at]; if (!t.side) t.deg = turn(deg); delete t.cell;
}

// ---------- where they may be ----------
// A field is where the middle of a thing may go: `why` says what is against a place, if anything is, and `lines` are where that begins. `less` of everything doesn't count.
function floor(room, t, to, less, all) {
  const def = PIECES[t.is], size = sizeOf(to), whole = shape(0, 0, to.deg, size, def.round), m = shape(0, 0, to.deg, size, def.round, less), ex = reach(whole, 1, 0), ez = reach(whole, 0, 1);
  let x0 = ex, x1 = W - ex, z0 = ez, z1 = D + FRONT - ez; if (def.over) { const [x, z] = turned(def.over, radians(to.deg)), r = def.over[2]; x0 = Math.max(x0, r - x); x1 = Math.min(x1, W - r - x); z0 = Math.max(z0, r - z); z1 = Math.min(z1, D + FRONT - r - z); }
  x0 -= less; x1 += less; z0 -= less; z1 = Math.min(D, z1 + less); const out = (x, z) => x < x0 - EPS || x > x1 + EPS || z < z0 - EPS || z > z1 + EPS, wall = def.lies && (x0 > x1 || z0 > z1) ? 'It’s too long to lie that way' : 'The wall is in the way';
  const others = room.things.filter((o) => { const d = PIECES[o.is]; return o !== t && !d.wall && !d.lies === !def.lies && !d.hangs === !def.hangs && !(d.tops && topAt(all, o.at)); }); if (!def.lies && !def.hangs && t !== room.board) others.push(room.board);
  const shapes = others.map((o) => shapeOf(o, less)), hit = (x, z) => { m.x = x; m.z = z; return shapes.findIndex((o) => !apart(m, o)); };
  // As many rugs lie on each other as there are of which each lies on every other.
  const heap = (x, z) => { m.x = x; m.z = z; const on = shapes.filter((o) => !apart(m, o)), more = (n, from) => n >= DEEP || from.some((o, i) => more(n + 1, from.slice(i + 1).filter((p) => !apart(o, p)))); return more(0, on); };
  return { lines: x0 > x1 || z0 > z1 ? [] : [frame(x0, x1, z0, z1), ...shapes.map((o) => around(o, m))], why: (x, z) => { if (out(x, z)) return wall; if (def.lies) return heap(x, z) ? `Only ${DEEP} rugs can lie on each other` : null; const i = hit(x, z); return i < 0 ? null : blocks(others[i]); } };
}
// A tray that is turned has always been a little in the wall with one corner, on the sideboard and on a small table beside it. So `trouble` lets more of that pass than elsewhere.
function surface(room, t, to, less, all, { of, shape: top }) {
  const size = sizeOf(to), def = PIECES[t.is], whole = shape(0, 0, to.deg, size, def.round), m = shape(0, 0, to.deg, size, def.round, less), far = (e) => e / 2 - less / 2; // it may stand over the edge by a quarter of itself
  const w = Math.max(0, top.w - far(top.round ? Math.max(whole.w, whole.d) : reach(whole, top.c, -top.s))), d = Math.max(0, top.d - far(reach(whole, top.s, top.c))), edge = { ...top, w, d }, name = low(of);
  const ex = reach(whole, 1, 0) - less * 7, ez = reach(whole, 0, 1) - less * 7, out = (x, z) => x < ex - EPS || x > W - ex + EPS || z < ez - EPS || z > D + FRONT - ez + EPS;
  const others = room.things.filter((o) => o !== t && PIECES[o.is].tops && topAt(all, o.at)?.of === of), says = others.map(blocks), shapes = others.map((o) => shapeOf(o, less));
  if (of === room.board) for (const [a, b, say] of SPOT.kept) { const [x, z] = turned([(a + b) / 2, 0], radians(of.deg)); shapes.push(shape(top.x + x, top.z + z, of.deg, [b - a, top.d * 2], false, less)); says.push(say); }
  const full = others.length >= ON_TOP && `No more fits on the ${name}`;
  return { lines: full ? [] : [frame(ex, W - ex, ez, D + FRONT - ez), around(edge, { round: true, w: 0 }), ...shapes.map((o) => around(o, m))],
    why: (x, z) => { if (full) return full; if (!within(edge, x, z)) return `It doesn’t fit on the ${name} there`; if (out(x, z)) return 'The wall is in the way'; m.x = x; m.z = z; const i = shapes.findIndex((o) => !apart(m, o)); return i < 0 ? null : says[i]; } };
}
// On a wall everything is a rectangle, and `gap` is how far others keep off, to the sides and up and down.
const isWindow = (t) => Array.isArray(t.size), isShelf = (t) => !t.is, onSide = (t) => !!t.side;
const shelfBox = (room) => { const { side, at: [x, y] } = shelfOf(room), n = rows(room); return n ? { side, at: [x, y + n * 1.05], size: [SHELF, n * 2.1 + 0.5] } : null; };
function wall(room, t, to, less) {
  const n = rows(room) || 1, glass = isWindow(t), [w, h] = isShelf(t) ? [SHELF, n * 2.1 + 0.5] : sizeOf(to), up = isShelf(t) ? n * 1.05 : 0, side = glass ? 0.8 : 0, m = shape(0, 0, 0, [w, h], false, less);
  const x0 = w / 2 + side - less, x1 = LONG[to.side] - x0, y0 = SKIRTING + h / 2 - less, y1 = H - h / 2 + less, others = [], add = (o, x, y, say) => { if (o !== t && o.side === to.side) { const [a, b] = sizeOf(o); others.push([shape(o.at[0], o.at[1], 0, [a + x * 2, b + y * 2], false, less), say]); } };
  for (const o of windowsOf(room)) add(o, glass ? 0.8 : 0.4, glass ? 0.8 : 0.3, glass ? 'The other window is too close' : 'That’s the window'); const l = !isShelf(t) && shelfBox(room); if (l) add(l, glass ? 0.4 : 0, glass ? 0.3 : 0, 'Your records are in the way');
  for (const o of room.things) if (onSide(o)) add(o, glass ? 0.4 : 0, glass ? 0.3 : 0, blocks(o));
  return { up, lines: x0 > x1 || y0 > y1 ? [] : [frame(x0, x1, y0, y1), ...others.map(([o]) => around(o, m))], why: (x, y) => { if (x < x0 - EPS || x > x1 + EPS || y < y0 - EPS || y > y1 + EPS) return 'It doesn’t fit on the wall there'; m.x = x; m.z = y; return others.find(([o]) => !apart(m, o))?.[1] ?? null; } };
}

/** Why a thing can't be where it is, in words, or null if it can. It may be one that isn't in the room, a window, the sideboard or the shelf; and with `to` ({ at, deg, size, side }) it is about being there instead. */
export function trouble(room, t, to) {
  to = to ? { ...t, ...to } : t; const [x, z] = to.at; if (isShelf(t) && !rows(room)) return null; if (onSide(to)) { const f = wall(room, t, to, SLACK / 2); return f.why(x, z + f.up); }
  const all = tops(room), top = PIECES[t.is].tops && topAt(all, to.at); return (top ? surface(room, t, to, SLACK, all, top) : floor(room, t, to, SLACK, all)).why(x, z);
}
/** The first thing that can't be where it is, and why. */
export function firstTrouble(room) { for (const t of [...room.things, ...room.windows ?? [], ...room.shelf ? [room.shelf] : [], room.board]) { const why = trouble(room, t); if (why) return [t, why]; } return null; }

/**
 * The nearest place to a wanted one (`to`, as for `trouble`) where a thing may be, or null if there is none within `far` units. What is in its way pushes it out by the shortest way, so along a
 * wall it slides, and past the middle of what it can't go through it is on the other side. It touches the others and no more, and only uses what `trouble` lets pass where that takes it a good deal nearer, such as into a gap.
 */
export function nearest(room, t, to, far = 5) {
  to = { ...t, ...to }; const hung = onSide(to), all = hung ? null : tops(room); let best = null;
  const fields = (less) => {
    if (hung) return [wall(room, t, to, less / 2)]; const out = [floor(room, t, to, less, all)];
    if (PIECES[t.is].tops) for (const o of all) if (o.of !== t && Math.hypot(o.shape.x - to.at[0], o.shape.z - to.at[1]) < far + Math.hypot(o.shape.w, o.shape.d)) out.push(surface(room, t, to, less, all, o));
    return out;
  }, loose = fields(SLACK), under = (x, z) => (PIECES[t.is].tops && !hung ? topAt(all, [x, z])?.of : null);
  for (const less of [0, SLACK]) for (const [i, f] of (less ? loose : fields(0)).entries()) {
    const up = f.up ?? 0, ok = loose[i], on = i ? under : null, most = best ? best.off - (less ? 0.25 : 0) : far + 0.005; if (most <= 0) continue;
    const p = closest(to.at[0], to.at[1] + up, most, f.lines, (x, z) => !f.why(x, z) && (i > 0 || hung || !under(x, z))); if (!p) continue;
    // written down it is a hair beside that, and has to be right there too
    let at = null, near = Infinity; for (const a of [0, -0.01, 0.01]) for (const b of [0, -0.01, 0.01]) { const x = round(p.x + a), z = round(p.z - up + b), off = Math.hypot(x - p.x, z + up - p.z); if (off < near && !ok.why(x, z + up) && (hung || (x >= 0 && z >= 0 && x <= W && z <= D && !!under(x, z) === i > 0))) { near = off; at = [x, z]; } }
    if (at) best = { at, off: p.off };
  }
  return best && best.at;
}
/** A place for a thing as near to its own as there is one, or null in a room that is too full. */
export const findPlace = (room, t) => nearest(room, t, t, Infinity);
export const lampsIn = (room) => room.things.filter((t) => PIECES[t.is].lamp).length;

/**
 * What a thing could catch on, for whoever moves it: along both directions the places of its middle where it meets a wall or another thing with its edge, or stands in line with the middle of either.
 * Each is { at, how: 'edge' | 'middle', of }, and `of` is null for the walls. Whether it may be there is for `trouble` to say.
 */
export function lines(room, t, to) {
  to = { ...t, ...to }; const out = [[], []], hung = onSide(to), long = hung ? [LONG[to.side], H] : [W, D], box = (o) => { if (onSide(o)) return sizeOf(o).map((v) => v / 2); const s = shapeOf(o); return [reach(s, 1, 0), reach(s, 0, 1)]; }, own = box(to);
  const others = (hung ? [...windowsOf(room), ...room.things.filter(onSide)].filter((o) => o.side === to.side) : [room.board, ...room.things.filter((o) => !onSide(o) && !PIECES[o.is].hangs)]).filter((o) => o !== t);
  for (const i of [0, 1]) {
    out[i].push({ at: own[i] + (hung && i ? SKIRTING : 0), how: 'edge', of: null }, { at: long[i] / 2, how: 'middle', of: null }, { at: long[i] - own[i], how: 'edge', of: null });
    for (const o of others) { const e = box(o)[i] + own[i]; out[i].push({ at: o.at[i] - e, how: 'edge', of: o }, { at: o.at[i], how: 'middle', of: o }, { at: o.at[i] + e, how: 'edge', of: o }); }
  }
  return out;
}
