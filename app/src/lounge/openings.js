// The holes that windows are in a wall: what shape each has, how it is divided, and what light comes in through all of them. Nothing is drawn here: the joinery is in frames.js, and what is to be seen through
// the glass, and what the sun throws through it, in outside.js. Which windows a room has, windows.js says.
import { ROOM } from './stuff.js';

const { w: W, d: D } = ROOM, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// ---------- what shape they have ----------
/** How much of the height of a tall one is its arch. */
export const arch = ({ is, size: [w, h] }) => (is === 'tall' ? Math.min(w / 2, h * 0.3) : 0);
/** Its opening in the wall, once round against the clock from the lower right, as [x, y] from its middle; `less` of it on all sides. The way ends where it began. */
export function outline(q, less = 0, n = 12) {
  const w = q.size[0] / 2 - less, h = q.size[1] / 2 - less, turn = (from, to, x, y, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (from + ((to - from) * i) / n) * Math.PI; return [x + a * Math.cos(t), y + b * Math.sin(t)]; });
  if (q.is === 'round') return turn(0, 2, 0, 0, w, h, n * 4).slice(0, -1);
  const up = arch(q); return up ? [[w, -h], ...turn(0, 1, 0, h + less - up, w, up - less, n * 2), [-w, -h]] : [[w, -h], [w, h], [-w, h], [-w, -h]];
}
/** Whether a place on its wall is within it. */
export function within({ is, at, size, ...q }, [along, up]) {
  const x = Math.abs(along - at[0]) / (size[0] / 2), y = up - at[1], h = size[1] / 2; if (is === 'round') return Math.hypot(x, y / h) <= 1;
  const a = arch({ is, size, ...q }), over = y - (h - a); return x <= 1 && Math.abs(y) <= h && (!a || over <= 0 || Math.hypot(x, over / a) <= 1);
}
export const areaOf = (q) => q.size[0] * q.size[1] * (q.is === 'round' ? Math.PI / 4 : 1) - (q.is === 'tall' ? arch(q) * q.size[0] * (1 - Math.PI / 4) : 0);
/**
 * How it is divided: so many panes across and down. A sash window has `down` in each of its two halves, and a tall one over its whole width and up to its arch, with so many spokes in that. In a wide picture
 * window two posts stand `post` from its middle, and in a round one there are `spokes`, and a ring round the middle if it is large enough. A plain one has a grid, that gets calmer the wider it is, and one of steel
 * only has uprights: both as in the walls that a light comes with (shells.js).
 */
export function panes({ is, size: [w, h], ...q }) {
  const fit = (long, one, most) => clamp(Math.round(long / one), 1, most);
  if (is === 'sash') return { across: fit(w, 3.1, 7), down: fit(h / 2, 3.6, 4) }; if (is === 'picture') return { post: w >= 14 && w > h ? w * 0.27 : 0 };
  if (is === 'tall') { const across = 2 * fit(w / 2, 2.7, 5); return { across, down: fit(h - arch({ is, size: [w, h], ...q }), 3.7, 6), spokes: across < 4 ? 2 : 4 }; }
  if (is === 'plain') return { across: fit(w, 4.7, 6), down: fit(h, w > 12 ? 8.5 : 5.1, 4) }; if (is === 'steel') return { across: fit(w, 4.9, 6), down: 1 };
  const d = Math.min(w, h); return { spokes: d < 8.5 ? 4 : 8, ring: d < 6 ? 0 : d < 8.5 ? 0.3 : 0.36 };
}

// ---------- the one a light comes with ----------
/** The window that belongs to a kind of light, written as any other: this is what it turns into once somebody takes it. shells.js counts from the middle of the room, and along the left wall to the front. */
export function ownOf({ window: q }) {
  if (!q) return null; const mid = (q.from + q.to) / 2, tidy = (list) => list.map((v) => Math.round(v * 1000) / 1000);
  return { is: q.down > 1 ? 'plain' : 'steel', side: q.side, at: tidy([q.side === 'back' ? W / 2 + mid : D / 2 + (q.side === 'left' ? -mid : mid), (q.low + q.high) / 2]), size: tidy([q.to - q.from, q.high - q.low]), ...(q.down < 2 && { tint: '#0b0d10' }) };
}
const NEAR = 4;
/** How much this is still that window, from 1 to 0: where it was, the light and what one sees through it are as they always were, and they become those of the others on the first steps away from there. So nobody
 * who only touches it sees the room change. */
export function stillOwn(S, q) { const o = ownOf(S); return !o || o.is !== q.is || o.side !== q.side ? 0 : clamp(1 - Math.hypot(...[0, 1].flatMap((i) => [o.at[i] - q.at[i], o.size[i] - q.size[i]])) / NEAR, 0, 1); }
// From one light to another. What isn't a number can't be mixed, and is that of the nearer one.
const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i] ?? v, v, k)) : b && typeof b === 'object' ? Object.fromEntries(Object.entries(b).map(([n, v]) => [n, mix(a[n] ?? v, v, k)])) : k < 0.5 ? a : b);

// ---------- what light comes in ----------
export const DEEP = 1.05; // from the wall to the glass
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0), sub = (a, b) => a.map((v, i) => v - b[i]), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
/** Where it is in the room: x to the right, y up and z to us from the middle of the floor, `out` units before its wall. */
export const inRoom = (side, along, up, out = 0) => (side === 'back' ? [along - W / 2, up, out - D / 2] : side === 'left' ? [out - W / 2, up, D / 2 - along] : [W / 2 - out, up, along - D / 2]);
/** The other way round: where on that wall a place in the room is. */
export const onSide = (side, [x, y, z]) => [side === 'back' ? x + W / 2 : side === 'left' ? D / 2 - z : z + D / 2, y];
/** Which wall one looks at from `o` in the direction `d`, where on it, and how far away. */
export function wallFrom(o, d) {
  let best = null; for (const [side, t] of [['back', (-D / 2 - o[2]) / d[2]], ['left', d[0] < 0 ? (-W / 2 - o[0]) / d[0] : -1], ['right', d[0] > 0 ? (W / 2 - o[0]) / d[0] : -1]]) if (t > 0 && (!best || t < best.far)) best = { side, far: t };
  return best && { ...best, at: onSide(best.side, o.map((v, i) => v + d[i] * best.far)) };
}
/** Whether light from there comes in through that wall. */
export const shines = (side, [x, , z]) => (side === 'back' ? z < -D / 2 - DEEP : side === 'left' ? x < -W / 2 - DEEP : x > W / 2 + DEEP);
/** How much window there is on each wall. */
export const areas = (windows) => windows.reduce((sum, q) => { sum[q.side] += areaOf(q); return sum; }, { back: 0, left: 0, right: 0 });
/**
 * The light of a room with these windows, as shells.js has it for one without a word about them: `key`, `fill` and `env`. There is one sun for the whole room, so it stands where most of them see it. With windows only
 * on one side it comes from the front, as it always has, and on the right that is the same in a mirror. Those at the back only get any of it from behind, and then it stands behind that side which has more window.
 * `through` says whether it comes in by the windows: without any, and where the light of the room is its own, it is a lamp somewhere over us.
 */
export function lightOf(S, windows) {
  const own = windows.length === 1 && S.window ? stillOwn(S, windows[0]) : 0, now = lightBy(S, windows); if (!own) return now; const { key, fill, env } = S, was = { key: { penumbra: 0.4, ...key }, fill, env };
  return { ...now, ...(own === 1 ? was : mix({ key: now.key, fill: now.fill, env: now.env }, was, own)) };
}
function lightBy(S, windows) {
  const a = areas(windows), all = a.back + a.left + a.right, east = a.right > a.left || (a.right === a.left && !!S.key.pane), to = east ? 1 : -1, open = S.outside.light && all > 0;
  if (!open) return { key: S.bare?.key ?? S.key, fill: fillOf(S, windows, all), env: envOf(S, windows, all), through: false, east };
  const { side, behind, corner = behind } = S.outside.light, [x, y, z] = !a.back ? side : a.left || a.right ? corner : behind, from = [to * x, y, z], lit = windows.filter((q) => shines(q.side, from));
  // The light is only as wide as the windows it comes in by, seen from where it is, but no narrower than it was: what is wider has a coarser shadow.
  const corners = lit.flatMap((q) => [-1, 1].flatMap((x) => [-1, 1].map((y) => unit(sub(inRoom(q.side, q.at[0] + (x * q.size[0]) / 2, q.at[1] + (y * q.size[1]) / 2, -DEEP), from))))), way = unit(corners.reduce((n, c) => n.map((v, i) => v + c[i]), [0, 0, 0]));
  const need = Math.max(...corners.map((c) => Math.acos(Math.min(1, dot(c, way))))) + 0.012, angle = Math.max(S.key.angle, need), far = Math.hypot(...from);
  return { key: { ...S.key, from, to: from.map((v, i) => v + way[i] * far), angle, penumbra: 0.04, blur: S.key.blur * Math.tan(S.key.angle) / Math.tan(angle) }, fill: fillOf(S, windows, all), env: envOf(S, windows, all), through: true, east, sun: sunOf(from, windows, S.view.az) };
}
/** How far away the outside is painted, on the walls of a large room around this one. */
export const FAR = 30;
// Where the sun is to be seen on those walls, counted from the middle of the one at the back and on round the corner. With windows at the sides only it is where its light comes from. That is so far to the side that nobody
// would ever see it through a window at the back, so there it is put for the looks: into the largest of those, on that side of it the light does come from, as seen from where one usually stands.
const STAND = 50; // so far is the eye from the middle of the room (World.roomView)
function sunOf([x, , z], windows, az) {
  const s = Math.sign(x), back = windows.filter((q) => q.side === 'back').sort((a, b) => areaOf(b) - areaOf(a))[0]; if (!back) return s * (W / 2 + FAR + D / 2 + FAR + (z * (W / 2 + FAR)) / Math.abs(x));
  const eye = [STAND * Math.sin(az * Math.PI / 180), STAND * Math.cos(az * Math.PI / 180) - 3], at = back.at[0] - W / 2 + s * back.size[0] * 0.17; return eye[0] + ((at - eye[0]) * (D / 2 + FAR + eye[1])) / (D / 2 + DEEP + eye[1]);
}
// What comes from the sky rather than from the sun goes everywhere: brighter the more window there is, from the middle of all of them. `usual`: how much of it the light of this room was made for.
const SOME = 0.5, MOST = 1.6;
export const bright = (S, area) => clamp(area / S.outside.usual, SOME, MOST);
function fillOf(S, windows, all) {
  const { fill } = S; if (!all) return S.bare?.fill ?? fill; if (!S.outside.sky) return fill;
  const mid = windows.reduce((n, q) => { const p = inRoom(q.side, ...q.at, 7), k = areaOf(q) / all; return n.map((v, i) => v + p[i] * k); }, [0, 0, 0]); return { ...fill, at: [mid[0], clamp(mid[1], 9, 15), mid[2]], power: fill.power * bright(S, all), colour: S.outside.colour ?? fill.colour };
}
// What mirrors itself in leather, brass and lacquer: a bright box for each window, where it is, instead of the one there was. All of them together don't get brighter than the sky.
function envOf(S, windows, all) {
  const { env } = S, { box, glow } = S.outside, rest = box ? env.boxes.slice(1) : env.boxes; if (!all) return S.bare?.env ?? env; const k = Math.min(1, (S.outside.usual * MOST) / all);
  return { ...env, boxes: [...windows.map((q) => { const [x, y, z] = inRoom(q.side, ...q.at); return [q.size[0] * 0.85, q.size[1] * 0.8, [x * 0.8, (y - 5.5) * 0.9, z * 0.85], (box ? env.boxes[0][3] : glow[0]) * k, box ? env.boxes[0][4] : glow[1]]; }), ...rest] };
}
