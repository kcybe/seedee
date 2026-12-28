// How a lounge is written down, and what is left of it when it's read. Such a document may come from anybody, and from a version yet to come, so nothing is taken for granted, but nothing that
// isn't understood takes the rest along: only that one thing, or value, is left out, and the room isn't `known` then, so that nobody saves over what is missing.
// What isn't given at all, such as a missing `tint` or a finish without its colour, means the first one there is, and for good: such a room is `known`, so no later version may let it mean anything else.
// In the app a room has one shape (places.js), and only here is it known that written down it has another:
//   v: 1, look, shell, board: { is, place, tint }, things: [{ is, at, turn, tint }], wall: [{ is, at, tint, disc? }], ledge, finish?: { wall?, floor? }
// That is all that versions up to 0.8.0 know, with their grid and four places for the sideboard (grid.js). They show an empty room if any of it isn't as they expect, so it stays what it
// is, and holds the nearest thing they can show. What is new stands beside it, and only where something is new:
//   exact      beside `at` and `place`: where it is truly, [x, z], [x, z, deg] or on the wall [along, up]. Without it, it is where those versions show it
//   size       's', 'l' or 'xl' of a rug or a picture
//   more       what those versions have no place for: [{ is, exact: [x, z, deg], tint, size? } or { is, side, exact: [along, up], tint, disc?, size? }]
//   shelf      { side, exact }: where the records hang
//   windows    [{ is, side, at: [along, up], size: [w, h], tint? }]
//   finish.needs  the level of what is new in here. Those versions count what is in `finish`, and so they know that this one isn't theirs to change
import { PIECES } from './pieces.js';
import { SHELLS } from './shells.js';
import { byId } from './records.js';
import { isColour, tintFor } from './tints.js';
import { FLOORS, WALLS } from './finishes.js';
import { WINDOWS } from './windows.js';
import { ROOM } from './stuff.js';
import * as old from './grid.js';
import { LONG, MOST, PANES, degrees, round, sizesOf, standing, topOver } from './places.js';
import { readLook } from '../lib/looks.ts';
export * from './places.js';

const { w: W, d: D, h: H } = ROOM, { STEP } = old, NEEDS = 2, ANY = Object.keys(SHELLS)[0];
export const LAMPS = 4, LEDGE = 24; // lamps in a room, records on the wall

const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), given = (v) => v !== undefined, record = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const cell = (a, x, y) => Array.isArray(a) && a.length === 2 && whole(a[0], 0, x) && whole(a[1], 0, y), spot = (a, x, y) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite) && a[0] >= 0 && a[0] <= x && a[1] >= 0 && a[1] <= y;
const stand = (a) => Array.isArray(a) && a.length === 3 && Number.isFinite(a[2]) && spot(a.slice(0, 2), W, D), hook = (side, a) => own(LONG, side) && spot(a, LONG[side], H);
const fine = ([x, y]) => [round(x), round(y)], same = (a, b) => Math.abs(a[0] - b[0]) < 0.005 && Math.abs(a[1] - b[1]) < 0.005;
// Where the old ones show a thing, or the sideboard, in the numbers of now.
const oldSpot = (doc, t) => { if (PIECES[t.is].wall) return t.at; const p = old.standing(doc, t); return fine([p.x + W / 2, p.z + D / 2]); };
export const oldBoard = (place) => { const [, x, z, turn] = old.PLACES[place]; return { at: fine([x + W / 2, z + D / 2]), deg: (turn * 45 + 360) % 360 }; };
// A window is cut out of its wall, so all of it has to be on that: where it would be, in hundredths, if it were pushed in.
const cut = (side, at, size) => at.map((v, i) => { const half = Math.ceil(size[i] * 50 - 1e-6) / 100, most = Math.floor(((i ? H : LONG[side]) - half) * 100 + 1e-6) / 100; return round(Math.min(most, Math.max(half, v))); });
const cross = (a, b) => a.side === b.side && [0, 1].every((i) => Math.abs(a.at[i] - b.at[i]) < (a.size[i] + b.size[i]) / 2 - 1e-6);

// ---------- reading ----------
const KEYS = Object.fromEntries(Object.entries({ room: 'v look shell board things wall ledge finish shelf more windows', board: 'is place tint exact', things: 'is at turn tint exact size', wall: 'is at tint disc exact size', stands: 'is exact tint disc size', hangs: 'is side exact tint disc size', windows: 'is side at size tint', shelf: 'side exact', finish: 'wall floor needs' }).map(([k, v]) => [k, v.split(' ')]));
// The room, and whether all that was given is in it as it was given.
function read(o, here) {
  if (typeof o === 'string') { if (o.length > 20000) return null; try { o = JSON.parse(o); } catch { return null; } }
  if (!record(o) || o.v !== 1 || typeof o.shell !== 'string' || typeof o.look !== 'string' || ![o.things, o.wall, o.ledge].every(Array.isArray)) return null;
  let all = true; const lost = (v = null) => { all = false; return v; }, only = (o, keys) => { if (!Object.keys(o).every((k) => KEYS[keys].includes(k))) lost(); }, list = (k) => (o[k] === undefined ? [] : Array.isArray(o[k]) ? o[k] : lost([]));
  only(o, 'room'); const shell = own(SHELLS, o.shell) ? o.shell : lost(ANY), look = readLook(o.look) ? o.look : lost(SHELLS[shell].look), { places } = SHELLS[shell];
  const tinted = (def, t) => { const tint = tintFor(def, t); return !given(t) || t === tint ? tint : lost(tint); }, exactly = (v, n) => (v === n ? n : lost(n)), placed = (a) => { const n = fine(a); a.forEach((v, i) => i < 2 && exactly(v, n[i])); return n; }, turned = (v) => exactly(v, degrees(v));

  const b = record(o.board) ? o.board : lost({}), exact = b.exact === undefined || stand(b.exact) ? b.exact : lost(undefined), place = places.includes(b.place) ? b.place : given(b.place) || !exact ? lost(places[0]) : places[0]; only(b, 'board'); if (given(b.is) && b.is !== 'sideboard') lost();
  const board = { is: 'sideboard', ...(exact ? { at: placed(exact), deg: turned(exact[2]) } : oldBoard(place)), tint: tinted(PIECES.sideboard, b.tint) }, was = { board: { is: 'sideboard', place }, things: [] };

  // There is a piece of that kind, it may be there, and it has a size it can have. The rest of it has something to fall back on.
  let n = 0; const fits = (t, on, ok) => record(t) && own(PIECES, t.is) && !!PIECES[t.is][on] && !PIECES[t.is].fixed && (t.size === undefined || (t.size !== 'm' && typeof t.size === 'string' && sizesOf(t.is).includes(t.size))) && ok(t) && n++ < MOST || lost(false);
  const made = (t, keys, more) => { only(t, keys); const def = PIECES[t.is], disc = typeof t.disc === 'string' ? (here(t.disc) ? t.disc : null) : given(t.disc) && t.disc !== null ? lost() : null; if (given(t.disc) && !def.holds) lost(); return { is: t.is, ...more, tint: tinted(def, t.tint), ...(t.size && { size: t.size }), ...(def.holds && { disc }) }; };
  // What has no true place is where the old ones show it, and for something small that depends on the tables, so all of it is looked at before.
  const floor = o.things.filter((t) => fits(t, 'floor', (t) => cell(t.at, 13, 11) && (t.turn === undefined || whole(t.turn, 0, 7)) && (t.exact === undefined || stand(t.exact) || spot(t.exact, W, D)))).map((t) => [t, { is: t.is, at: t.at.map((v) => v + 0), turn: (t.turn ?? 0) + 0 }]); was.things = floor.map(([, n]) => n);
  const things = floor.map(([t, n]) => made(t, 'things', { at: t.exact ? placed(t.exact) : oldSpot(was, n), deg: t.exact?.length === 3 ? turned(t.exact[2]) : n.turn * 45, ...(!t.exact && { cell: n.at }) }));
  const wall = o.wall.filter((t) => fits(t, 'wall', (t) => cell(t.at, 32, 25) && (t.exact === undefined || spot(t.exact, W, H)))).map((t) => made(t, 'wall', { side: 'back', at: placed(t.exact ?? t.at), ...(!t.exact && { cell: t.at.map((v) => v + 0) }) }));
  for (const t of list('more')) {
    if (record(t) && own(PIECES, t.is) && PIECES[t.is].wall) { if (fits(t, 'wall', (t) => hook(t.side, t.exact))) wall.push(made(t, 'hangs', { side: t.side, at: placed(t.exact) })); }
    else if (fits(t, 'floor', (t) => stand(t.exact) && t.side === undefined)) things.push(made(t, 'stands', { at: placed(t.exact), deg: turned(t.exact[2]) }));
  }
  let windows = null; if (Array.isArray(o.windows)) { windows = []; for (const q of o.windows) {
    if (!record(q) || windows.length >= PANES || !own(WINDOWS, q.is) || !hook(q.side, q.at) || !spot(q.size, LONG[q.side], H)) { lost(); continue; }
    const size = placed(q.size), at = placed(q.at), n = { is: q.is, side: q.side, at: cut(q.side, at, size), size }; if (size.some((v) => v < 2) || at.some((v, i) => Math.abs(v - n.at[i]) > 0.055) || windows.some((o) => cross(o, n))) { lost(); continue; } // a hair over the edge is pushed in
    only(q, 'windows'); if (isColour(q.tint)) n.tint = q.tint; else if (given(q.tint)) lost(); windows.push(n);
  } } else list('windows');
  let shelf = null; if (o.shelf !== undefined) { if (record(o.shelf) && hook(o.shelf.side, o.shelf.exact)) { only(o.shelf, 'shelf'); shelf = { side: o.shelf.side, at: placed(o.shelf.exact) }; } else lost(); }
  const ledge = []; for (const id of o.ledge) { if (typeof id !== 'string' || ledge.includes(id) || ledge.length >= LEDGE) lost(); else if (here(id)) ledge.push(id); }

  const out = { look, shell, board, things: [...things, ...wall], ledge, windows, shelf }, f = record(o.finish) ? o.finish : given(o.finish) ? lost({}) : {}, finish = {}; only(f, 'finish'); if (given(f.needs) && !whole(f.needs, 1, NEEDS)) lost();
  for (const [side, kinds] of [['wall', WALLS], ['floor', FLOORS]]) { const v = f[side]; if (!given(v)) continue; if (!Array.isArray(v) || !own(kinds, v[0])) { lost(); continue; } finish[side] = [v[0], isColour(v[1]) ? v[1] : kinds[v[0]][1]]; if (v.length > 2 || given(v[1]) && !isColour(v[1])) lost(); }
  if (Object.keys(finish).length) out.finish = finish; // without it, walls and floor are as the shell has them
  // Versions up to 0.8.0 could leave something small on the floor inside the sideboard, or in a table. It isn't lifted onto it for that.
  for (const t of things) if (t.cell && PIECES[t.is].tops && !old.standing(was, { is: t.is, at: t.cell, turn: 0 }).of && topOver(out, t.at)) t.low = true;
  return { room: out, all };
}
const byHere = (id) => own(byId, id);
/** What is written down, as a room of this app (places.js), or null if it is none. `here` says which discs there are; others stay out of it. */
export const readRoom = (o, here = byHere) => read(o, here)?.room ?? null;
/** Whether all there is in a room is understood here, and would be written again as it was. Whoever saved one that isn't would throw away what a newer version put there. A disc that is missing doesn't count: the server takes those out. */
export const known = (o) => !!read(o, byHere)?.all;

// ---------- writing ----------
const cells = (x, y) => Array.from({ length: (x + 1) * (y + 1) }, (_, i) => [i % (x + 1), Math.floor(i / (x + 1))]), FLOOR = cells(13, 11), WALL = cells(32, 25);
const FAR = 3.6; // units: an old version may show something so far from where it truly is
const GHOST = ['The sideboard is in the way', 'Your records are in the way']; // what the old rules say of a sideboard, which may not be there at all
/**
 * A room of this app as it is written down. What any version wrote comes out again to the letter, as long as nothing is changed. What is written after a change does so too, but for one case: something small
 * that an old version left on the floor inside a table (`low`) stands on that table when it's read again, if the sideboard was moved freely and the old ones would still show it where that thing is.
 */
export function writeRoom(room) {
  const { board: b, shelf, windows } = room, things = [...room.things.filter((t) => !t.side), ...room.things.filter((t) => t.side)], { places } = SHELLS[room.shell], put = ([x, y], w = W, h = D) => [Math.min(w, Math.max(0, round(x))), Math.min(h, Math.max(0, round(y)))], hung = (t) => put(t.at, LONG[t.side], H);
  const off = (p) => { const o = oldBoard(p); return Math.hypot(o.at[0] - b.at[0], o.at[1] - b.at[1]); }, place = places.reduce((a, p) => (off(p) < off(a) ? p : a)), right = oldBoard(place).deg === degrees(b.deg) && same(oldBoard(place).at, b.at);
  const doc = { v: 1, look: room.look, shell: room.shell, board: { is: 'sideboard', place, tint: b.tint, ...(!right && { exact: [...put(b.at), degrees(b.deg)] }) }, things: [], wall: [], ledge: [...room.ledge] };
  // Every thing gets a place that the old ones have nothing against: with `truly` only the very one it has, or else the nearest. A thing on a table has to be on the same one for them.
  // What still has its `cell` stays there, whatever is in its way: it was there before anybody wrote it down. Only the sideboard the old ones show is no reason, if there is none in truth.
  const shown = new Map([[b, doc.board]]), show = (t, truly) => {
    const top = PIECES[t.is].tops ? standing(room, t).of : undefined, by = t.side ? 1 : STEP, [x, y] = fine(t.at), deg = t.side ? 0 : degrees(t.deg), n = { is: t.is, at: null, ...(!t.side && { turn: Math.round(deg / 45) % 8 }) }; if (top && !shown.has(top) || truly && ((t.size ?? 'm') !== 'm' || deg % 45)) return false;
    const near = (t.side ? WALL : FLOOR).map((at) => [Math.hypot(at[0] * by - x, at[1] * by - y), at]).filter(([d]) => d <= FAR || top).sort((p, q) => p[0] - q[0]).map(([, at]) => at);
    for (const at of truly && t.cell ? [t.cell, ...near] : near) {
      n.at = [...at]; if (truly && !same(oldSpot(doc, n), [x, y]) || !t.side && old.standing(doc, n).of !== shown.get(top)) continue; const no = old.trouble(doc, n);
      if (no && !(truly && at === t.cell && (right || !GHOST.includes(no)))) continue; shown.set(t, n); (t.side ? doc.wall : doc.things).push(n); return true;
    }
    return false;
  };
  // Those that are right as they are come first, tables before what stands on them. From the first rug that lies on another all later ones are left out, or the wrong one would be on top.
  const def = (t) => PIECES[t.is]; let heap = false; for (const t of things.filter((t) => def(t).lies)) heap ||= !show(t, true) && !show(t, false);
  for (const kind of [(t) => def(t).floor && !def(t).lies && !def(t).tops, (t) => def(t).tops, (t) => t.side === 'back']) for (const t of things.filter(kind).filter((t) => !show(t, true))) show(t, false);
  const written = (t) => {
    const n = shown.get(t), at = t.side ? hung(t) : put(t.at), rest = { tint: t.tint, ...(def(t).holds && { disc: t.disc ?? null }) }, size = (t.size ?? 'm') !== 'm' && { size: t.size }; if (!n) return { is: t.is, ...(t.side && { side: t.side }), exact: t.side ? at : [...at, degrees(t.deg)], ...rest, ...size };
    const turned = !t.side && n.turn * 45 !== degrees(t.deg); return { ...n, ...rest, ...((turned || !same(oldSpot(doc, n), at)) && { exact: turned ? [...at, degrees(t.deg)] : at }), ...size };
  }, all = things.map((t) => [t, written(t)]);
  doc.things = all.filter(([t]) => shown.has(t) && !t.side).map(([, n]) => n); doc.wall = all.filter(([t]) => shown.has(t) && t.side).map(([, n]) => n); if (room.finish) doc.finish = structuredClone(room.finish);
  if (shelf) doc.shelf = { side: shelf.side, exact: hung(shelf) }; if (all.length > shown.size - 1) doc.more = all.filter(([t]) => !shown.has(t)).map(([, n]) => n);
  if (windows) doc.windows = windows.map(({ is, side, at, size, tint }) => ({ is, side, at: cut(side, fine(at), fine(size)), size: fine(size), ...(tint && { tint }) }));
  if (!right || shelf || doc.more || windows || all.some(([, n]) => n.exact || n.size)) doc.finish = { ...doc.finish, needs: NEEDS };
  return doc;
}
