// How a thing is moved: a pointer goes in, or an arrow, and out comes where the thing is then. Where it may be is for places.js to say; this is about how it feels on the way there. It knows no
// page and draws nothing, and nothing in the room is changed by it: whoever asks does that with `carry`.
// A place is as in places.js. A point has three numbers, counted from the back left corner of the floor: to the right, up, and towards us. Whoever draws the room gives an `eye`:
//   ray(x, y)  where one looks through this place of the picture: [from, way], a point and a direction
//   spot(p)    where a point is in the picture: [x, y], in pixels
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import { GLASS, SILL, idOf, isWindow } from './windows.js';
import { LONG, SPOT, bare, degrees, lines, nearest, radians, riders, round, sizeOf, standing, topOver, trouble } from './places.js';

/** All that says how moving feels. It is in one place so that it can be tried otherwise; the app itself never changes it. */
export const FEEL = {
  mouse: 8, finger: 12, // pixels to each side of a line within which a thing is caught by it
  most: 0.7,            // units: what lies deep in the room is seen so flat that eight pixels are a metre, so a catch never takes more than this
  middles: true,        // also catches in line with the middle of a neighbour, and not only at edges and in the middle of a wall or a table
  past: 'over',         // what is in the way: 'over', it slides along it and jumps once the pointer is past the middle; 'along', it only slides; 'through', it floats until it is let go
  far: 10,              // units from the pointer to look for a place. Half of the largest sofa and half of what goes round it
  held: 2.5,            // units from the pointer from which on it is worth saying what is in the way
  near: 0.8,            // the same from close by
  step: 0.5, stride: 2.5,        // units an arrow goes, and with Shift
  small: 0.1, more: 0.5,         // the same from close by
  quarter: 45, little: 5,        // degrees for R, and for , and .
  eighth: 4,                     // degrees to each side of every 45 within which turning is caught
  slip: 7,                       // units a thing may be pushed so that it can be turned, or be larger: a sofa at a wall needs 6 to stand askew
  edge: 48, wait: 250, drift: 0.45, // pixels from the edge of the picture within which the view goes along with what is held, after so many milliseconds, by so much of the picture in a second
  above: 40, covered: 90,        // pixels: a finger holds a thing by so much below it, if the finger would cover a thing of so much
};

const { w: W, d: D, h: H } = ROOM, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), isShelf = (t) => !t.is, defOf = (t) => (isShelf(t) ? {} : isWindow(t) ? GLASS[idOf(t)] : PIECES[t.is]);
const long = (side) => [LONG[side], H];
/** A place on a wall, or on the floor at this height, as a point of the room. */
export const pointOf = ({ at: [a, b], side }, y = 0) => (!side ? [a, y, b] : side === 'back' ? [a, b, 0] : side === 'left' ? [0, b, D - a] : [W, b, a]);
/** The point by which a thing is held: the middle of where it stands or hangs. */
export const footOf = (room, t) => pointOf(t, t.side ? 0 : standing(room, t).y);
// Where a ray is at this height, or at this wall, if that is before the eye.
const cut = ([from, way], i, v) => { const k = (v - from[i]) / way[i]; return k > 0 && k < 1e4 ? from.map((f, j) => f + way[j] * k) : null; };
// How far a thing reaches from its middle in a direction, and to the right and into the room, or on a wall along it and up.
const SHELF = [14.2, 2], reach = (t, x, z) => { const [w, d] = (isShelf(t) ? SHELF : sizeOf(t)).map((v) => v / 2); if (defOf(t).round && !t.side) return w; const a = t.side ? 0 : radians(t.deg), c = Math.cos(a), s = Math.sin(a); return w * Math.abs(c * x - s * z) + d * Math.abs(s * x + c * z); };
const reaches = (t) => [reach(t, 1, 0), reach(t, 0, 1)];
const inOf = (o, x, z) => { const a = radians(o.deg), c = Math.cos(a), s = Math.sin(a), X = x - o.at[0], Z = z - o.at[1]; return [X * c - Z * s, X * s + Z * c]; }; // as seen from its middle, and turned as it is
const outOf = (o, u, v) => { const a = radians(o.deg), c = Math.cos(a), s = Math.sin(a); return [o.at[0] + u * c + v * s, o.at[1] - u * s + v * c]; };

// ---------- what a pointer means ----------
// The floor, or the height at which something hangs. Over the top of it one looks at the back wall, and then it is meant to be there.
function flat(ray, y) { const p = cut(ray, 1, y); if (p && p[2] >= 0) return [p[0], p[2]]; const q = cut(ray, 2, 0); return q ? [q[0], 0] : null; }
// Where the way from a to b, both as seen from the middle of a thing, is over it: from which part of it to which, or null.
function over([x, z], b, [w, d], round) {
  const g = [b[0] - x, b[1] - z]; let lo = 0, hi = 1;
  if (round) { const A = g[0] ** 2 + g[1] ** 2, B = x * g[0] + z * g[1], q = B * B - A * (x * x + z * z - w * w); if (q < 0 || !A) return null; lo = Math.max(0, (-B - Math.sqrt(q)) / A); hi = Math.min(1, (-B + Math.sqrt(q)) / A); }
  else for (const [a, g_, r] of [[x, g[0], w], [z, g[1], d]]) { if (Math.abs(g_) < 1e-9) { if (Math.abs(a) > r) return null; continue; } const s = [(-r - a) / g_, (r - a) / g_].sort((p, q) => p - q); lo = Math.max(lo, s[0]); hi = Math.min(hi, s[1]); }
  return lo <= hi ? [lo, hi] : null;
}
// Something small goes onto the table one points at. Before the front of a table it is the edge of it that is meant, or the floor before it, whichever is nearer. And whoever points at a sofa means the
// floor before it: behind it nobody would find the thing again. If that floor is hidden too, it is the table before it that is meant.
function under(room, t, ray, again = false) {
  const down = cut(ray, 1, 0) ?? cut(ray, 2, 0); let best = null; if (!down) return null; const [from] = ray, off = (p) => Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]), at = (p, k) => p.map((v, i) => v + (down[i] - v) * k);
  const x = down[0] - from[0], z = down[2] - from[2], far = Math.hypot(x, z) || 1, half = Math.max(...sizeOf(t)) / 2, before = (q, by) => [q[0] + x * by / far, q[2] + z * by / far], take = (q, to, solid) => { if (!best || off(q) < best.off) best = { off: off(q), at: to, solid }; };
  for (const o of [room.board, ...room.things]) {
    const { top, round, high } = PIECES[o.is], half_ = sizeOf(o).map((v) => v / 2); if (o === t || o.side) continue; const b = inOf(o, down[0], down[2]);
    if (!top) { const k = large(o) && !defOf(o).lies && over(inOf(o, from[0], from[2]), b, half_, round); if (k && k[0] > 0 && at(from, k[1])[1] <= high) take(at(from, k[0] + (k[1] - k[0]) * clamp((at(from, k[0])[1] - high) / (at(from, k[0])[1] - at(from, k[1])[1] || 1), 0, 1)), before(at(from, k[0]), -half), true); continue; }
    const p = cut(ray, 1, top); if (!p) continue; const k = over(inOf(o, p[0], p[2]), b, half_, round); if (!k) continue; // from over it down to the floor: where that goes in under the top
    if (k[0] <= 0) take(p, [p[0], p[2]]); else { const q = at(p, k[0]); take(q, before(q, q[1] > top / 2 ? 0.02 : -half)); }
  }
  if (!best?.solid || again) return best?.at ?? flat(ray, 0);
  const q = under(room, t, [from, [best.at[0] - from[0], -from[1], best.at[1] - from[2]]], true), o = q && topOver(room, q); if (!o || o === t) return q;
  const [w, d] = sizeOf(o), to = q.map((v, i) => v + (best.at[i] - v) * 9), [, k] = over(inOf(o, ...q), inOf(o, ...to), [w / 2, d / 2], PIECES[o.is].round) ?? [0, 0]; return q.map((v, i) => v + (to[i] - v) * k * 0.999); // at the far edge, which is the nearest to where one points
}
// The place on this table that one points at, or the one at its edge that is nearest to it.
function across(o, ray) { const p = cut(ray, 1, PIECES[o.is].top); if (!p) return null; const [w, d] = sizeOf(o).map((v) => v / 2), [u, v] = inOf(o, p[0], p[2]); return outOf(o, clamp(u, -w, w), clamp(v, -d, d)); }
// The wall one points at. It stays the one it is until another is clearly meant.
const onto = { back: (ray) => { const p = cut(ray, 2, 0); return p && [p[0], p[1]]; }, left: (ray) => { const p = cut(ray, 0, 0); return p && [D - p[2], p[1]]; }, right: (ray) => { const p = cut(ray, 0, W); return p && [p[2], p[1]]; } };
function hung(ray, side, sides) {
  const is = (s, by) => { const p = onto[s](ray); return p && p.every((v, i) => v >= by && v <= long(s)[i] - by) ? { side: s, at: p } : null; }, stay = is(side, 0) ?? sides.filter((s) => s !== side).map((s) => is(s, 0.5)).find(Boolean); if (stay) return stay;
  const p = onto[side](ray); return p && { side, at: p };
}

// ---------- catching ----------
// Near a line a thing is on it, and on the way to it it runs ahead of the pointer, twice as fast. So it never jumps, and between two lines there is no place that a pointer can't lead it to.
export function pull(v, all, r) {
  let a = null, b = null; for (const l of all) if (l.at <= v ? !a || l.at > a.at : !b || l.at < b.at) { if (l.at <= v) a = l; else b = l; }
  const l = !a || b && b.at - v < v - a.at ? b : a; if (!l) return [v, []]; const off = Math.abs(v - l.at), end = Math.min(2 * r, a && b ? (b.at - a.at) / 2 : Infinity), on = end / 2;
  return off >= end ? [v, []] : off <= on ? [l.at, all.filter((o) => Math.abs(o.at - l.at) < 0.006)] : [l.at + Math.sign(v - l.at) * (off - on) * 2, []];
}
/** Turning by hand is caught by every eighth. */
export const pullTurn = (deg, feel = FEEL) => degrees(pull(deg, [Math.floor(deg / 45), Math.ceil(deg / 45)].map((n) => ({ at: n * 45 })), feel.eighth)[0]);

const large = (o) => { const d = defOf(o); return !!(d.lies || d.top || d.fixed || d.kind === 'seat' || d.kind === 'storage'); };
// The lines for a thing that is wished to be here, out of all there are: those of what is beside it, or in line with it and not too far.
function linesFor(room, t, to, all, tables, feel) {
  const wall = !!to.side, def = defOf(t), mine = reaches(to), table = def.tops ? topOver(room, to.at) : undefined, gap = (o, i) => Math.abs(to.at[i] - o.at[i]) - reaches(o)[i] - mine[i];
  const near = (l, i) => {
    const o = l.of; if (!o) return !table; if (wall) return l.how === 'edge' ? gap(o, 1 - i) < 1.5 : feel.middles && gap(o, 1 - i) < (i ? 14 : 8); const d = PIECES[o.is], on = tables.get(o);
    if (table) return o === table ? l.how === 'middle' : on === table && (l.how === 'edge' ? gap(o, 1 - i) < 0.6 : feel.middles && gap(o, 1 - i) < 3); if (on) return false;
    return l.how === 'edge' ? !d.lies === !def.lies && gap(o, 1 - i) < 1.5 : feel.middles && large(o) && gap(o, 1 - i) < 10;
  };
  const out = all.slice(0, 2).map((ls, i) => ls.filter((l) => near(l, i))), askew = all[2].filter((l) => l.of === table || near(l, 0) && near(l, 1));
  if (table && !PIECES[table.is].round && table.deg % 90 === 0) { const r = reaches(table); for (const i of [0, 1]) { const by = r[i] - mine[i]; if (by > 0) for (const s of [-1, 1]) out[i].push({ at: table.at[i] + s * by, how: 'edge', of: table }); } }
  // A picture is mostly meant for the wall over something.
  if (wall && feel.middles) for (const o of [room.board, ...room.things]) { const b = !tables.get(o) && below(room, o, to.side); if (b) out[0].push({ at: b.at, how: 'middle', of: o }); }
  // Windows are lined up: with their foot or their head at the height of another one, wherever in the room that is, or with an edge over that of what stands below. New ones have their sills at one height.
  if (isWindow(t) && feel.middles) {
    const [w, h] = t.size, level = (i, line, half, of) => out[i].push({ at: line + half, line, how: 'level', of }); level(1, SILL, h / 2, null);
    for (const o of room.windows ?? []) if (o !== t) for (const s of [-1, 1]) { level(1, o.at[1] + s * o.size[1] / 2, -s * h / 2, o); if (o.side === to.side) level(0, o.at[0] + s * o.size[0] / 2, -s * w / 2, o); }
    for (const o of [room.board, ...room.things]) { const b = below(room, o, to.side); if (b) for (const s of [-1, 1]) level(0, b.at + s * b.by, -s * w / 2, o); }
  }
  return [...out, askew];
}
// What large thing stands at this wall: where its middle is along it, and how far it reaches to each side.
function below(room, o, side) { if (o.side || !large(o) || defOf(o).lies) return null; const r = reaches(o), [x, z] = o.at, [off, at, by] = side === 'back' ? [z - r[1], x, r[0]] : side === 'left' ? [x - r[0], D - z, r[1]] : [W - x - r[0], z, r[1]]; return off < 3 ? { at, by } : null; }

// ---------- held by a pointer ----------
/**
 * A thing that a pointer holds, from here on: `to` says where it is for every place of the pointer, and wants to be asked once for a picture. The room isn't changed by it, but whoever holds the thing may move
 * it along (`carry`), it is asked for all the same. `only`: the table on which it stays, as one looks at that from close by, and points at its top. `off`: how far the point it stands on is from the pointer, in pixels; without it, as far as it is now. `sides`: the walls it may go to.
 */
export class Hold {
  constructor(room, t, eye, [x, y], { finger = false, off, isNew = false, sides = t.side ? [t.side] : [], only = null, feel = FEEL } = {}) {
    Object.assign(this, { room, free: isWindow(t) ? bare(room) : room, t, eye, finger, isNew, sides, only, feel, x, y, on: isShelf(t) ? [] : riders(room, t), from: { at: [...t.at], deg: t.deg, side: t.side }, is: null, far: 0, all: new Map() });
    const s = off ? null : eye.spot(footOf(room, t)); this.off = off ?? [s[0] - x, s[1] - y]; if (!isNew) this.is = this.from;
    this.tables = new Map(); for (const o of room.things) if (!o.side && PIECES[o.is].tops && o !== t) { const { of } = standing(room, o); if (of) this.tables.set(o, of); }
    // what a finger covers is shown over it
    const p = isNew ? (only ? pointOf(only, PIECES[only.is].top) : [W / 2, 0, D / 2]) : footOf(room, t), w = isShelf(t) ? 14 : sizeOf(t)[0]; this.above = finger && w * this.#px(p, [1, 0, 0]) < feel.covered ? feel.above : 0;
  }
  #px(p, way) { const [a, b] = [-0.5, 0.5].map((k) => this.eye.spot(p.map((v, i) => v + way[i] * k))); return Math.max(0.01, between(a, b)); }
  #lines(to) { const key = `${to.side} ${to.deg} ${to.size ?? ''}`; let all = this.all.get(key); if (!all) this.all.set(key, all = lines(this.room, this.t, to)); return all; }
  /** Where the pointer wishes it to be, whatever is there. */
  wish(x, y) {
    const { room, t } = this; this.far = Math.max(this.far, Math.hypot(x - this.x, y - this.y)); const ray = this.eye.ray(x + this.off[0], y + this.off[1] - Math.min(this.above, this.isNew ? Infinity : this.far));
    if (this.only) { const at = across(this.only, ray); return at && { at, deg: t.deg }; }
    if (t.side) return hung(ray, (this.is ?? t).side, this.sides); const { hangs, tops } = PIECES[t.is], at = tops ? under(room, t, ray) : flat(ray, hangs ?? 0); return at && { at, deg: t.deg };
  }
  // Within the room, and onto whatever lines are near.
  #caught(to, free) {
    const { t, feel } = this, all = this.#lines({ ...t, ...to }), at = to.at.map((v, i) => { const [a, , b] = all[i]; return a.at > b.at ? v : clamp(v, a.at, b.at); }), whole = { ...t, ...to, at }; if (free) return [at, []];
    const near = linesFor(this.room, t, whole, all, this.tables, feel), p = pointOf(whole, t.side ? 0 : defOf(t).tops && topOver(this.room, at) ? PIECES[topOver(this.room, at).is].top : defOf(t).hangs ?? 0), r = (way) => Math.min(feel.most, (this.finger ? feel.finger : feel.mouse) / this.#px(p, way));
    const ways = !t.side ? [[1, 0, 0], [0, 0, 1]] : [to.side === 'back' ? [1, 0, 0] : [0, 0, 1], [0, 1, 0]], got = [[], []]; let askew = null;
    // beside what stands askew it goes along that, and not along the walls
    for (const o of new Set(near[2].map((l) => l.of))) {
      const its = near[2].filter((l) => l.of === o), [u, v] = [its[0].dir, its.find((l) => l.dir !== its[0].dir && Math.abs(l.dir[0] * its[0].dir[0] + l.dir[1] * its[0].dir[1]) < 0.01)?.dir]; if (!v) continue;
      const [[a, on], [b, too]] = [u, v].map((dir) => pull(at[0] * dir[0] + at[1] * dir[1], its.filter((l) => l.dir[0] === dir[0] && l.dir[1] === dir[1]), r([dir[0], 0, dir[1]]))), q = [a * u[0] + b * v[0], a * u[1] + b * v[1]], off = between(q, at);
      if (on.length + too.length && [...on, ...too].some((l) => l.how === 'edge' || on.length && too.length) && (!askew || off < askew.off)) askew = { off, at: q, on: [...on, ...too] };
    }
    if (askew) return [askew.at, askew.on]; const out = at.map((v, i) => { const [n, on] = pull(v, near[i], r(ways[i])); got[i] = on.map((l) => ({ ...l, i })); return n; }); return [out, got.flat()];
  }
  /**
   * The pointer is here. Gives { at, deg, side } where the thing is then, `on` which lines it was caught ([{ at, how, of, i or dir }]), and `why` if something keeps it from where the pointer is. `bad`: it can't be here, or
   * there is no place near, and it stays where it was last.
   */
  to(x, y, { free = false } = {}) {
    const w = this.wish(x, y); if (!w) return this.last ?? null; const { free: room, t, feel, on, only } = this, [at, caught] = this.#caught(w, free), to = { ...w, at }, is = this.is; let got = null;
    if (feel.past === 'through') { const why = trouble(room, t, to, on, only); this.goal = to; return this.last = { ...to, at: at.map(round), on: why ? [] : caught, why, bad: !!why }; }
    if (feel.past === 'along' && is && is.side === to.side) got = this.#along(is, to);
    else { // where it is it may be, so no place that is farther away than that is of any use
      const off = is && is.side === to.side ? between(is.at, at) + 0.02 : Infinity; got = nearest(room, t, to, Math.min(feel.far, off), on, only) ?? (off < feel.far ? is.at : null);
    }
    if (!got) return this.last = { ...(is ?? to), on: [], why: trouble(room, t, to, on, only) ?? 'There’s no room for it there', bad: true };
    const why = between(got, at) > (only ? feel.near : feel.held) ? trouble(room, t, to, on, only) : null, still = caught.filter((l) => Math.abs((l.dir ? got[0] * l.dir[0] + got[1] * l.dir[1] : got[l.i]) - l.at) < 0.02);
    this.is = { ...to, at: got }; return this.last = { ...this.is, on: still, why, bad: false };
  }
  // Only ever a little on from where it is, so that it never gets past anything.
  #along(is, to) { let at = is.at; for (let i = 0; i < 40; i++) { const off = between(at, to.at), k = Math.min(1, 0.8 / (off || 1)), next = nearest(this.free, this.t, { ...to, at: at.map((v, j) => v + (to.at[j] - v) * k) }, 0.8, this.on, this.only); if (!next || between(next, to.at) > off - 0.02) return next && off < 0.8 ? next : at; at = next; } return at; }
  /** It is let go here. Gives where it stays, or null if it goes back to where it came from. */
  drop() { const { last, free: room, t, on, only, feel } = this; if (!last) return null; if (feel.past !== 'through' || !last.bad) return this.is ?? (last.bad ? null : last); const at = nearest(room, t, this.goal, feel.far, on, only); return at && { ...this.goal, at }; }
}

// ---------- without a pointer ----------
/**
 * One step of an arrow, `by` so much to the right and towards us, or on a wall along it and down. It stops where it touches something, says in `why` what that is, and isn't caught by anything. `past`: it was
 * stopped there before, and now goes on behind that, and at the end of a wall round the corner: then there is a `side` too.
 */
export function nudge(room, t, by, { past = false, on = isShelf(t) ? [] : riders(room, t), only = /** @type {any} */ (null) } = {}) {
  const way = t.side ? [by[0], -by[1]] : by, far = Math.hypot(...way), at = (k) => t.at.map((v, i) => v + (way[i] / far) * k), no = (k) => trouble(room, t, { at: at(k).map(round) }, on, only), touch = (k) => nearest(room, t, { at: at(k) }, 0.3, on, only) ?? at(k).map(round);
  const edge = (a, b) => { while (Math.abs(b - a) > 0.004) { const m = (a + b) / 2; if (no(m)) b = m; else a = m; } return a; }, STEP = 0.2; let good = 0, why = null, bad = 0;
  for (let k = Math.min(STEP, far); ; k = Math.min(far, k + STEP)) { why = no(k); if (why) { bad = k; break; } good = k; if (k === far) break; }
  if (!why) return { at: touch(good), why: null, went: true }; const stop = touch(edge(good, bad)), went = (stop[0] - t.at[0]) * way[0] + (stop[1] - t.at[1]) * way[1] > 0.005 * far; if (went || !past) return { at: went ? stop : [...t.at], why, went };
  const most = (t.side ? long(t.side) : [W, D]).reduce((n, v) => n + v, 0); for (let k = bad + STEP; k < most; k += STEP) if (!no(k)) return { at: touch(edge(k, k - STEP)), why: null, went: true };
  const [side, along] = t.side && way[0] ? CORNER[t.side][way[0] > 0 ? 1 : 0] : [], next = side && nearest(room, t, { side, at: [along, t.at[1]] }, 25, on); return next ? { at: next, side, why: null, went: true } : { at: [...t.at], why, went: false };
}
// Which wall comes after the end of one, on the left and on the right, and where on it one comes in.
const CORNER = { back: [['left', D], ['right', 0]], left: [[], ['back', 0]], right: [['back', W], []] };
/** Turned to this, and pushed out of what is in the way then, but no more than a little. `at`: where it stood before it was pushed, so that it comes back there when it's turned on. */
export function turnTo(room, t, deg, { at = t.at, on = riders(room, t), only = /** @type {any} */ (null), feel = FEEL } = {}) { deg = degrees(deg); const to = nearest(room, t, { at, deg }, feel.slip, on, only); return to ? { at: to, deg, why: null } : { at: [...t.at], deg: t.deg, why: trouble(room, t, { at, deg }, on, only) ?? 'There’s no room to turn it' }; }
/** To the next eighth, to the left (1) or to the right (-1), and over those at which it can't stand. From close by they are those of what it stands on. */
export function eighth(room, t, way, how = {}) { const { quarter } = how.feel ?? FEEL, base = how.only?.deg ?? 0, is = (t.deg - base) / quarter, first = way > 0 ? Math.floor(is + 1e-6) + 1 : Math.ceil(is - 1e-6) - 1; let not = null; for (let i = 0; i < 360 / quarter; i++) { const got = turnTo(room, t, base + (first + way * i) * quarter, how); if (!got.why) { if (got.deg !== degrees(t.deg)) return got; break; } not ??= got; } return not ?? { at: [...t.at], deg: t.deg, why: 'There’s no room to turn it' }; }
/** The angle at which a pointer is, seen from the middle of a thing, for turning it by hand. */
export function angleAt(room, t, eye, [x, y]) { const p = cut(eye.ray(x, y), 1, standing(room, t).y); return p && Math.atan2(t.at[1] - p[2], p[0] - t.at[0]) * (180 / Math.PI); }

// ---------- to be seen and heard ----------
/** The lines that caught it, from where to where: pairs of points. */
export function marks(room, t, on) {
  // the height of a window that is on another wall is shown on this one, from corner to corner
  const y = t.side ? 0 : standing(room, t).y + 0.25, end = t.side ? long(t.side) : [W, D];
  return on.map(({ i, at, how, line, of: o, dir = i ? [0, 1] : [1, 0] }) => {
    const [u, v] = dir, along = ([a, b]) => b * u - a * v, put = (a, b) => pointOf({ side: t.side, at: [a * u - b * v, a * v + b * u] }, y), here = along(t.at); if (how === 'level') { const far = !i ? [0, t.at[1] + t.size[1] / 2] : !o ? [t.at[0] - t.size[0] / 2, t.at[0] + t.size[0] / 2] : o.side === t.side ? [t, o].flatMap((w) => [w.at[0] - w.size[0] / 2, w.at[0] + w.size[0] / 2]) : [0, long(t.side)[0]]; return [Math.min(...far), Math.max(...far)].map((v) => pointOf({ side: t.side, at: i ? [v, line] : [line, v] })); }
    if (how === 'middle') return [put(at, here), put(at, o && (o.side || !t.side) ? along(o.at) : 0)];
    const c = o ? o.at[0] * u + o.at[1] * v : end[i] / 2, e = at + Math.sign(c - at) * (o ? 1 : -1) * (o && !t.side && topOver(room, t.at) === o ? -1 : 1) * reach(t, u, v), wide = reach(t, -v, u); return [put(e, here - wide), put(e, here + wide)];
  });
}

// What stands on the sideboard is somewhere about the player.
function besides(room, t) { const [u, v] = inOf(room.board, ...t.at), [x, z] = SPOT.player; return Math.abs(u - x) < 0.9 ? v > z ? ', before the player' : ', behind the player' : u < x ? Math.abs(u) < 3.4 ? ', to the left of the player' : ', on the left' : Math.abs(u) < 3.4 ? ', to the right of the player' : ', on the right'; }
const nameOf = (o) => (isShelf(o) ? 'records' : PIECES[o.is].name.toLowerCase());
/** Where a thing is, in words, for whoever doesn't see it. */
export function whereIs(room, t) {
  if (t.side) {
    const [x, y] = t.at, k = x / LONG[t.side], over = [room.board, ...room.things].find((o) => { const b = below(room, o, t.side); return b && Math.abs(b.at - x) < b.by; });
    return `On the ${t.side} wall, ${over ? `over the ${nameOf(over)}` : k < 0.36 ? 'on the left' : k > 0.64 ? 'on the right' : 'in the middle'}${y > 16 ? ', high up' : y < 7 ? ', low down' : ''}`;
  }
  const { of } = standing(room, t); if (of) return `On the ${nameOf(of)}${of === room.board ? besides(room, t) : ''}`; const [x, z] = t.at, r = reaches(t), by = [x - r[0] < 0.3 && 'left', W - x - r[0] < 0.3 && 'right'].find(Boolean), back = z - r[1] < 0.3;
  const place = back && by ? `In the back ${by} corner` : back ? 'Against the back wall' : by ? `Against the ${by} wall` : null, across = x < W * 0.36 ? 'on the left' : x > W * 0.64 ? 'on the right' : null, deep = z < D * 0.36 ? 'at the back' : z > D * 0.64 ? 'in front' : null;
  const [near] = PIECES[t.is].lies ? [] : [room.board, ...room.things].filter((o) => o !== t && !o.side && !defOf(o).lies && !defOf(o).hangs && !standing(room, o).of).map((o) => { const q = reaches(o); return [Math.hypot(...[0, 1].map((i) => Math.max(0, Math.abs(o.at[i] - t.at[i]) - q[i] - r[i]))), o]; }).filter(([d]) => d < 1.5).sort((a, b) => a[0] - b[0]);
  const next = (o) => { const gap = Math.abs(z - o.at[1]) - r[1] - reaches(o)[1]; return gap < 0 ? 'beside' : z > o.at[1] ? 'before' : 'behind'; }; // as one sees it from where one looks in
  const main = place ? [place, back && !by ? across : !back ? deep : null] : [deep ? deep[0].toUpperCase() + deep.slice(1) : across ? across[0].toUpperCase() + across.slice(1) : 'In the middle of the room', deep ? across : null]; return [...main, near && `${next(near[1])} the ${nameOf(near[1])}`].filter(Boolean).join(', ');
}
