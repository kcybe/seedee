// How a lounge is written down, and what is left of it when it's read. Such a document may come from anybody, so it is read strictly: whatever isn't as it should be is no room at all, but a
// thing this version doesn't know is only left out. In the app a room has one shape (places.js), and only here is it known that written down it has another:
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
import { LONG, round, sizesOf, standing, trouble } from './places.js';
import { readLook } from '../lib/looks.ts';
export * from './places.js';

const { w: W, d: D, h: H } = ROOM, { STEP } = old, NEEDS = 2;
export const MOST = 60, LAMPS = 4, LEDGE = 24, PANES = 6; // things in all, lamps, records on the wall, windows

const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), list = (a, most) => Array.isArray(a) && a.length <= most, given = (o, k) => o[k] !== undefined;
const cell = (a, x, y) => Array.isArray(a) && a.length === 2 && whole(a[0], 0, x) && whole(a[1], 0, y), spot = (a, x, y) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite) && a[0] >= 0 && a[0] <= x && a[1] >= 0 && a[1] <= y;
const stand = (a) => Array.isArray(a) && a.length === 3 && spot(a.slice(0, 2), W, D) && whole(a[2], 0, 359), hook = (side, a) => own(LONG, side) && spot(a, LONG[side], H);
const fine = ([x, y]) => [round(x), round(y)], same = (a, b) => Math.abs(a[0] - b[0]) < 0.005 && Math.abs(a[1] - b[1]) < 0.005;
// Where the old ones show a thing, or the sideboard, in the numbers of now.
const oldSpot = (doc, t) => { if (PIECES[t.is].wall) return t.at; const p = old.standing(doc, t); return fine([p.x + W / 2, p.z + D / 2]); };
const oldBoard = (place) => { const [, x, z, turn] = old.PLACES[place]; return { at: fine([x + W / 2, z + D / 2]), deg: (turn * 45 + 360) % 360 }; };

// ---------- reading ----------
/** What is written down, as a room of this app (places.js), or null. `here` says which discs there are; others stay out of it. */
export function readRoom(o, here = (id) => own(byId, id)) {
  if (typeof o === 'string') { if (o.length > 20000) return null; try { o = JSON.parse(o); } catch { return null; } }
  if (!o || o.v !== 1 || !own(SHELLS, o.shell) || !readLook(o.look) || !Array.isArray(o.things) || !Array.isArray(o.wall) || !list(o.ledge, LEDGE) || given(o, 'more') && !list(o.more, MOST) || o.things.length + o.wall.length + (o.more?.length ?? 0) > MOST) return null;
  if (given(o, 'windows') && !list(o.windows, PANES) || given(o, 'shelf') && !hook(o.shelf?.side, o.shelf?.exact) || o.board && given(o.board, 'exact') && !stand(o.board.exact)) return null;
  const { places } = SHELLS[o.shell], place = places.includes(o.board?.place) ? o.board.place : places[0], at = o.board?.exact;
  const board = { is: 'sideboard', ...(at ? { at: fine(at), deg: at[2] + 0 } : oldBoard(place)), tint: tintFor(PIECES.sideboard, o.board?.tint) }, was = { board: { is: 'sideboard', place }, things: [] };
  const knows = (t, on) => !!t && own(PIECES, t.is) && !!PIECES[t.is][on] && !PIECES[t.is].fixed, sized = (t) => !given(t, 'size') || (t.size !== 'm' && typeof t.size === 'string' && sizesOf(t.is).includes(t.size));
  const made = (t, more) => ({ is: t.is, ...more, tint: tintFor(PIECES[t.is], t.tint), ...(t.size && { size: t.size }), ...(PIECES[t.is].holds && { disc: typeof t.disc === 'string' && here(t.disc) ? t.disc : null }) });
  // What has no true place is where the old ones show it, and for something small that depends on the tables, so all of it is looked at before.
  const floor = [], wall = []; for (const t of o.things) { if (!knows(t, 'floor')) continue; if (!cell(t.at, 13, 11) || !whole(t.turn ?? 0, 0, 7) || !sized(t) || given(t, 'exact') && !stand(t.exact) && !spot(t.exact, W, D)) return null; const n = { is: t.is, at: t.at.map((v) => v + 0), turn: (t.turn ?? 0) + 0 }; was.things.push(n); floor.push([t, n]); }
  const things = floor.map(([t, n]) => made(t, { at: t.exact ? fine(t.exact) : oldSpot(was, n), deg: (t.exact?.[2] ?? n.turn * 45) + 0, ...(!t.exact && { cell: n.at }) }));
  for (const t of o.wall) { if (!knows(t, 'wall')) continue; if (!cell(t.at, 32, 25) || !sized(t) || given(t, 'exact') && !spot(t.exact, W, H)) return null; wall.push(made(t, { side: 'back', at: fine(t.exact ?? t.at) })); }
  for (const t of o.more ?? []) {
    if (knows(t, 'floor')) { if (!stand(t.exact) || !sized(t) || given(t, 'side')) return null; things.push(made(t, { at: fine(t.exact), deg: t.exact[2] + 0 })); }
    else if (knows(t, 'wall')) { if (!hook(t.side, t.exact) || !sized(t)) return null; wall.push(made(t, { side: t.side, at: fine(t.exact) })); }
  }
  const windows = o.windows ? [] : null; for (const q of o.windows ?? []) {
    if (!q || !own(WINDOWS, q.is)) continue; if (!hook(q.side, q.at) || !spot(q.size, W, H)) return null; const [[x, y], [w, h]] = [fine(q.at), fine(q.size)];
    if (w < 2 || h < 2 || x < w / 2 || x + w / 2 > LONG[q.side] || y < h / 2 || y + h / 2 > H) return null; windows.push({ is: q.is, side: q.side, at: [x, y], size: [w, h], ...(isColour(q.tint) && { tint: q.tint }) }); // it has to be cut out of the wall
  }
  const out = { look: o.look, shell: o.shell, board, things: [...things, ...wall], ledge: [...new Set(o.ledge)].filter((id) => typeof id === 'string' && here(id)), windows, shelf: o.shelf ? { side: o.shelf.side, at: fine(o.shelf.exact) } : null };
  const finish = {}; for (const [side, kinds] of [['wall', WALLS], ['floor', FLOORS]]) { const f = o.finish?.[side]; if (Array.isArray(f) && own(kinds, f[0])) finish[side] = [f[0], isColour(f[1]) ? f[1] : kinds[f[0]][1]]; }
  if (Object.keys(finish).length) out.finish = finish; // without it, walls and floor are as the shell has them
  return out;
}

const KEYS = { room: 'v look shell board things wall ledge finish shelf more windows', board: 'is place tint exact', things: 'is at turn tint exact size', wall: 'is at tint disc exact size', more: 'is side exact tint disc size', windows: 'is side at size tint', shelf: 'side exact', finish: 'wall floor needs' };
/** Whether all there is in a room is known here. Whoever saved one that isn't would throw away what a newer version put there. A disc that is missing doesn't count: the server takes those out. */
export function known(o) {
  const r = readRoom(structuredClone(o)), only = (o, keys) => Object.keys(o ?? {}).every((k) => KEYS[keys].split(' ').includes(k)); if (!r) return false; const { finish = {}, more = [], windows = [] } = o, { needs = 1 } = finish ?? {};
  return whole(needs, 1, NEEDS) && r.things.length === o.things.length + o.wall.length + more.length && (r.windows?.length ?? 0) === windows.length && ['wall', 'floor'].every((k) => !own(finish ?? {}, k) || r.finish?.[k])
    && only(o, 'room') && ['board', 'finish', 'shelf'].every((k) => only(o[k], k)) && ['things', 'wall', 'more', 'windows'].every((k) => (o[k] ?? []).every((t) => only(t, k)));
}

// ---------- writing ----------
const cells = (x, y) => Array.from({ length: (x + 1) * (y + 1) }, (_, i) => [i % (x + 1), Math.floor(i / (x + 1))]), FLOOR = cells(13, 11), WALL = cells(32, 25);
const FAR = 3.6; // units: an old version may show something so far from where it truly is
/** A room of this app as it is written down. What it was read from comes out again, to the letter. */
export function writeRoom(room) {
  const { board: b, shelf, windows } = room, things = [...room.things.filter((t) => !t.side), ...room.things.filter((t) => t.side)], { places } = SHELLS[room.shell], put = ([x, y], w = W, h = D) => [Math.min(w, Math.max(0, round(x))), Math.min(h, Math.max(0, round(y)))], hung = (t) => put(t.at, LONG[t.side], H);
  const off = (p) => { const o = oldBoard(p); return Math.hypot(o.at[0] - b.at[0], o.at[1] - b.at[1]); }, place = places.reduce((a, p) => (off(p) < off(a) ? p : a)), right = oldBoard(place).deg === b.deg && same(oldBoard(place).at, b.at);
  const doc = { v: 1, look: room.look, shell: room.shell, board: { is: 'sideboard', place, tint: b.tint, ...(!right && { exact: [...put(b.at), b.deg] }) }, things: [], wall: [], ledge: [...room.ledge] };
  // Every thing gets a place that the old ones have nothing against: with `truly` only the very one it has, or else the nearest. What was in the way of something before anybody wrote it down
  // stays there. A thing on a table has to be on the same one for them, and `cell` counts first, because two of theirs can mean one place on the sideboard.
  const shown = new Map([[b, doc.board]]), show = (t, truly) => {
    const top = PIECES[t.is].tops ? standing(room, t).of : undefined, by = t.side ? 1 : STEP, n = { is: t.is, at: null, ...(!t.side && { turn: Math.round(t.deg / 45) % 8 }) }; if (top && !shown.has(top) || truly && ((t.size ?? 'm') !== 'm' || !t.side && t.deg % 45)) return false;
    const near = (t.side ? WALL : FLOOR).map((at) => [Math.hypot(at[0] * by - t.at[0], at[1] * by - t.at[1]), at]).filter(([d]) => d <= FAR || top).sort((p, q) => p[0] - q[0]).map(([, at]) => at);
    for (const at of truly && t.cell ? [t.cell, ...near] : near) {
      n.at = [...at]; if (truly && !same(oldSpot(doc, n), fine(t.at)) || !t.side && old.standing(doc, n).of !== shown.get(top) || old.trouble(doc, n) && !(truly && trouble(room, t))) continue;
      shown.set(t, n); (t.side ? doc.wall : doc.things).push(n); return true;
    }
    return false;
  };
  // Those that are right as they are come first, tables before what stands on them. From the first rug that lies on another all later ones are left out, or the wrong one would be on top.
  const def = (t) => PIECES[t.is]; let heap = false; for (const t of things.filter((t) => def(t).lies)) heap ||= !show(t, true) && !show(t, false);
  for (const kind of [(t) => def(t).floor && !def(t).lies && !def(t).tops, (t) => def(t).tops, (t) => t.side === 'back']) for (const t of things.filter(kind).filter((t) => !show(t, true))) show(t, false);
  const written = (t) => {
    const n = shown.get(t), at = t.side ? hung(t) : put(t.at), rest = { tint: t.tint, ...(def(t).holds && { disc: t.disc ?? null }) }, size = (t.size ?? 'm') !== 'm' && { size: t.size }; if (!n) return { is: t.is, ...(t.side && { side: t.side }), exact: t.side ? at : [...at, t.deg], ...rest, ...size };
    const turned = !t.side && n.turn * 45 !== t.deg; return { ...n, ...rest, ...((turned || !same(oldSpot(doc, n), at)) && { exact: turned ? [...at, t.deg] : at }), ...size };
  }, all = things.map((t) => [t, written(t)]);
  doc.things = all.filter(([t]) => shown.has(t) && !t.side).map(([, n]) => n); doc.wall = all.filter(([t]) => shown.has(t) && t.side).map(([, n]) => n); if (room.finish) doc.finish = structuredClone(room.finish);
  if (shelf) doc.shelf = { side: shelf.side, exact: hung(shelf) }; if (all.length > shown.size - 1) doc.more = all.filter(([t]) => !shown.has(t)).map(([, n]) => n);
  if (windows) doc.windows = windows.map(({ is, side, at, size, tint }) => ({ is, side, at: fine(at), size: fine(size), ...(tint && { tint }) }));
  if (!right || shelf || doc.more || windows || all.some(([, n]) => n.exact || n.size)) doc.finish = { ...doc.finish, needs: NEEDS };
  return doc;
}
