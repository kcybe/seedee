// Rooms furnished at random, but the same ones every time, for whatever has to hold in any room.
import { LONG, MOST, nearest, readRoom, sizesOf } from '../src/lounge/doc.js'; import { PIECES } from '../src/lounge/pieces.js'; import { SHELLS } from '../src/lounge/shells.js'; import { WINDOWS } from '../src/lounge/windows.js';

export function dice(seed) { const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (n) => Math.floor(next() * n); return { up: (n) => next() * n, int, pick: (a) => a[int(a.length)], chance: (p) => next() < p }; }
const KINDS = Object.keys(PIECES).filter((is) => !PIECES[is].fixed), of = (f) => KINDS.filter((is) => f(PIECES[is])), RUGS = of((d) => d.lies), SMALL = of((d) => d.tops), TABLES = of((d) => d.top), HUNG = of((d) => d.wall), STANDS = of((d) => d.floor && !d.lies && !d.tops);
/** A thing of any kind anywhere, whether or not it may be there. */
export function anything(d, is = d.pick([RUGS, SMALL, TABLES, HUNG, STANDS, STANDS].map((k) => d.pick(k)))) {
  const def = PIECES[is], side = def.wall && d.pick(Object.keys(LONG)), size = d.chance(0.3) && d.pick(sizesOf(is)), tint = d.pick(Object.keys(def.tints));
  return { is, ...(side ? { side, at: [d.up(LONG[side]), d.up(25)] } : { at: [d.up(32.5), d.up(27.5)], deg: d.chance(0.3) ? 45 * d.int(8) : d.int(360) }), tint, ...(size && size !== 'm' && { size }), ...(def.holds && { disc: null }) };
}
/** A room with up to so many things, each as near as it can be to where it was thrown. */
export function furnished(d, most = MOST, { ledge = [] } = {}) {
  const shell = d.pick(Object.keys(SHELLS)), room = readRoom({ v: 1, look: SHELLS[shell].look, shell, board: { place: d.pick(SHELLS[shell].places), tint: 'oak' }, things: [], wall: [], ledge }), n = 1 + d.int(most), put = (t, into) => { const at = nearest(room, t, t, 8); if (at) into.push(Object.assign(t, { at })); };
  if (d.chance(0.5)) { const at = [d.up(32.5), d.up(27.5)], deg = d.int(360), to = nearest(room, room.board, { at, deg }, 30); if (to) Object.assign(room.board, { at: to, deg }); }
  if (d.chance(0.4)) { room.windows = []; for (let i = d.int(7); i > 0; i--) { const is = d.pick(Object.keys(WINDOWS)), side = d.pick(Object.keys(LONG)); put({ is, side, at: [d.up(LONG[side]), d.up(25)], size: d.pick(Object.values(WINDOWS[is][1])) }, room.windows); } }
  if (d.chance(0.3)) { const side = d.pick(Object.keys(LONG)), shelf = { side, at: [d.up(LONG[side]), 5 + d.up(12)] }, at = nearest(room, shelf, shelf, 30); if (at) room.shelf = { side, at }; }
  for (let i = 0; i < n * 2 && room.things.length < n; i++) { const t = anything(d), top = PIECES[t.is].tops && d.chance(0.8) && d.pick([room.board, ...room.things.filter((o) => PIECES[o.is].top)]); if (top) t.at = top.at.map((v) => v + d.up(4) - 2); put(t, room.things); }
  return room;
}
