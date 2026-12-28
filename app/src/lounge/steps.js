// How things are moved about for now: from cell to cell of the old grid, a small thing always to the middle of a table, and with nothing that couldn't be done before. A thing that was put
// somewhere by this, or was read without a true place, has its `cell`. Whoever moves things freely (`nearest` and `carry` in places.js) needs none of this.
import { ROOM } from './stuff.js';
import { PIECES } from './pieces.js';
import * as old from './grid.js';
import { SPOT, carry, firstTrouble, radians, riders, round, sizeOf, trouble } from './places.js';

const { STEP, PLACES } = old, { w: W, d: D } = ROOM, L = -W / 2, BACK = -D / 2, clamp = (v, most) => Math.min(most, Math.max(0, v));
// The nearest place on the grid to a point of the room.
export const cellAt = (x, z) => [clamp(Math.round((x - L) / STEP), 13), clamp(Math.round((z - BACK) / STEP), 11)];
export const hookAt = (x, y) => [clamp(Math.round(x - L), 32), clamp(Math.round(y), 24)];
export const cellOf = (t) => t.cell ?? (t.side ? hookAt(t.at[0] + L, t.at[1]) : cellAt(t.at[0] + L, t.at[1] + BACK));
const boards = Object.entries(PLACES).map(([name, [, x, z, turn]]) => [name, { at: [round(x + W / 2), round(z + D / 2)], deg: (turn * 45 + 360) % 360 }]);
/** Which of the four places the sideboard stands at, or null if it is anywhere else. @type {(board: any) => string | null} */
export const placeOf = ({ at: [x, z], deg }) => boards.find(([, b]) => b.deg === deg && Math.abs(b.at[0] - x) < 0.005 && Math.abs(b.at[1] - z) < 0.005)?.[0] ?? null;

const topOf = ({ at: [x, z], deg }) => { const a = radians(deg), [u, v] = SPOT.top; return [round(x + u * Math.cos(a) + v * Math.sin(a)), round(z - u * Math.sin(a) + v * Math.cos(a))]; };
const middles = (room, t) => [[room.board, topOf(room.board)], ...room.things.filter((o) => o !== t && PIECES[o.is].top).map((o) => [o, o.at])];
function land(room, t, cell) { // the place that a cell means, and what is there to stand on
  if (t.side) return { at: [...cell] }; const [x, z] = cell.map((v) => v * STEP); let best = { at: [x, z] }, near = 2.3;
  if (PIECES[t.is].tops) for (const [of, [a, b]] of middles(room, t)) { const d = Math.hypot(a - x, b - z); if (d < near) { near = d; best = { at: [a, b], of }; } }
  return best;
}
/** What stands on it. While a table is held over another one, what is in the middle of it is its own. */
export function riding(room, t) { if (!PIECES[t.is].top) return []; const free = riders(room, t); return room.things.filter((o) => o !== t && (o.cell ? land(room, o, o.cell).of === t : free.includes(o))); }
/** Small things on a cell find what is under them anew. Where tables come and go, that is another one, or none. */
export function rest(room) { for (const o of room.things) if (o.cell && PIECES[o.is].tops) { const { at, of } = land(room, o, o.cell); o.at = at; if (of) delete o.low; } }
/** Puts a thing on a cell, or the sideboard at a place, and along with it `all` that stands on it. */
export function put(room, t, to, all = riding(room, t)) {
  const board = t === room.board, on = all.filter((o) => o.cell);
  carry(room, t, board ? boards.find(([name]) => name === to)[1] : { at: land(room, t, to).at }, all.filter((o) => !o.cell)); if (!board) t.cell = [...to];
  const under = board ? cellAt(topOf(t)[0] + L, topOf(t)[1] + BACK) : to; for (const o of on) o.cell = [...under];
  rest(room);
}
/** Turns a thing where it is. What is in the middle of it stays as it is. */
export function turn(room, t, deg) { const { cell } = t; carry(room, t, { deg }, riders(room, t).filter((o) => !o.cell)); if (cell) t.cell = cell; }
// The room as the old rules know it, if all in it is as they do: every thing on a cell, and nothing of what is new. `t` may be one that isn't in it.
function asOld(room, t) {
  const all = t === room.board || room.things.includes(t) ? room.things : [...room.things, t], place = placeOf(room.board), seen = new Map([[room.board, { is: 'sideboard', place }]]);
  if (!place || room.windows || room.shelf || all.some((o) => o.size || (o.side ? o.side !== 'back' || !o.at.every(Number.isInteger) : !o.cell || o.deg % 45))) return null;
  for (const o of all) seen.set(o, o.side ? { is: o.is, at: o.at } : { is: o.is, at: o.cell, turn: o.deg / 45 }); const of = (hung) => room.things.filter((o) => !!o.side === hung).map((o) => seen.get(o));
  return { doc: { shell: room.shell, board: seen.get(room.board), things: of(false), wall: of(true), ledge: room.ledge }, of: seen.get(t) };
}
/** Why a thing can't be there. As long as a room has nothing new in it, that is what it has always been. */
export function wrong(room, t) { const was = t !== room.board && asOld(room, t); return was ? old.trouble(was.doc, was.of) : trouble(room, t); }
/** The first thing that can't be where it is, and why, for when the sideboard or the light changes. */
export function firstWrong(room) { for (const t of room.things) { const why = wrong(room, t); if (why) return [t, why]; } return asOld(room, room.board) ? null : firstTrouble(room); }
/** The nearest cell to where one would like it, going round in rings. */
export function findCell(room, t) {
  const [cx, cy] = cellOf(t), tries = []; if (t.side) { for (let x = 2; x <= 31; x++) for (let y = 4; y <= 21; y++) tries.push([x, y]); } else for (let x = 0; x <= 13; x++) for (let y = 0; y <= 11; y++) tries.push([x, y]);
  tries.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  for (const cell of tries) { const n = { ...t, at: land(room, t, cell).at, cell }; if (!wrong(room, n)) return cell; }
  return null;
}
// The same cell, or if it is too close to a wall the nearest one that isn't, so that something can be pushed along a wall.
const INWARDS = [0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3, 4].map((j) => [i, j])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
export function indoors(t, cell) {
  const [x, z] = cell.map((v, i) => (v < (i ? 5.5 : 6.5) ? 1 : -1)), [w, d] = sizeOf(t).map((v) => v / 2), a = radians(t.deg), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), [ex, ez] = PIECES[t.is].round ? [w, w] : [w * c + d * s, w * s + d * c];
  for (const [i, j] of INWARDS) { const n = [cell[0] + i * x, cell[1] + j * z], X = L + n[0] * STEP, Z = BACK + n[1] * STEP; if (X - ex > L - 0.05 && X + ex < -L + 0.05 && Z - ez > BACK - 0.05 && Z + ez < -BACK + 1.3) return n; }
  return cell;
}
