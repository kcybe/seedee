// Where things may be in a room that is furnished freely, the nearest place to a wanted one, and how all of it is written down so that older versions can still show it. Nothing is drawn here.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEEP, LAMPS, LONG, MOST, ON_TOP, PANES, SIZES, carry, firstTrouble, known, lines, nearest, onWall, readRoom, riders, shelfOf, sizeOf, sizesOf, standing, trouble, writeRoom } from '../src/lounge/doc.js'; import { bare as spare, makeWay } from '../src/lounge/places.js';
import * as old from '../src/lounge/grid.js'; import { PIECES } from '../src/lounge/pieces.js'; import { stock } from '../src/lounge/records.js'; import { ROOMS, begin } from '../src/lounge/rooms.js'; import { SHELLS } from '../src/lounge/shells.js'; import { WINDOWS, windowsOf } from '../src/lounge/windows.js'; import { anything, dice, furnished } from './freely.js';

const ids = Array.from({ length: 30 }, (_, i) => `disc-${i}`); stock(ids.map((id) => ({ id, title: id, artist: 'Nobody', theme: {} })), () => {});
const W = 32.5, D = 27.5, bytes = (room) => JSON.stringify(writeRoom(room)), written = (more = {}) => ({ v: 1, look: SHELLS.studio.look, shell: 'studio', board: { is: 'sideboard', place: 'left', tint: 'oak' }, things: [], wall: [], ledge: [], ...more });
const empty = (more = {}) => ({ ...readRoom(written()), ...more }), piece = (is, at, deg = 0, more = {}) => ({ is, at, deg, tint: Object.keys(PIECES[is].tints)[0], ...more }), hung = (is, side, at, more = {}) => ({ is, side, at, tint: Object.keys(PIECES[is].tints)[0], ...more });
const into = (room, ...things) => { room.things.push(...things); return room; }, chair = { is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }, away = { is: 'sideboard', at: [16.25, 13.75], deg: 0, tint: 'oak' }, off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const floors = Object.keys(PIECES).filter((is) => PIECES[is].floor && !PIECES[is].fixed);

// ---------- written down ----------
test('a room with nothing new in it is written as it always was', () => {
  const names = Object.keys(ROOMS).filter((name) => !ROOMS[name].room.finish?.needs); assert.ok(names.length > 10); for (const name of names) {
    const was = begin(name, ids), now = writeRoom(readRoom(structuredClone(was))), text = JSON.stringify(now); assert.ok(!/"(exact|size|more|shelf|windows|needs)":/.test(text), name); assert.equal(bytes(readRoom(text)), text, name);
    assert.deepEqual([...now.things, ...now.wall].map((t) => [t.is, t.at, t.turn ?? 0]), [...was.things, ...was.wall].map((t) => [t.is, t.at, t.turn ?? 0]), name); assert.equal(now.board.place, was.board.place); assert.ok(known(now), name);
  }
});
test('any free room comes back as it was, and older versions find it in order', () => {
  let more = 0, seen = 0; for (let i = 0; i < 320; i++) {
    const d = dice(1000 + i * 77), room = furnished(d, MOST, { ledge: ids.slice(0, d.int(25)) }), doc = writeRoom(room), text = JSON.stringify(doc), back = readRoom(text), sorted = [...room.things.filter((t) => !t.side), ...room.things.filter((t) => t.side)]; assert.equal(firstTrouble(room), null, `${i}`); assert.ok(back, `${i}`);
    assert.equal(bytes(back), text, `${i}: the same bytes`); assert.ok(known(doc)); assert.equal(firstTrouble(back), null); assert.ok(text.length < 20000);
    const key = (t) => JSON.stringify([t.is, t.side, t.at, t.deg, t.tint, t.size, t.disc]); assert.deepEqual(back.things.map(key).sort(), sorted.map(key).sort(), `${i}: nothing is lost`); assert.deepEqual([back.board.at, back.board.deg, back.windows, back.shelf], [room.board.at, room.board.deg, room.windows, room.shelf]);
    const rugs = (r) => r.things.filter((t) => PIECES[t.is].lies).map(key); assert.deepEqual(rugs(back), rugs(room), `${i}: which rug is on top`);
    for (const t of [...doc.things, ...doc.wall]) {
      assert.equal(old.trouble(doc, t), null, `${i}: ${t.is} is in the way of something in an old version`); assert.ok(t.at.every(Number.isInteger)); const p = old.standing(doc, t), at = t.exact ?? [p.x + W / 2, p.z + D / 2]; // what is on a table is where that is
      if (!p.of) assert.ok((t.turn === undefined ? off(t.at, t.exact ?? t.at) : off([p.x + W / 2, p.z + D / 2], at)) <= 3.61, `${i}: ${t.is} is shown far from where it is`);
    } seen += doc.things.length + doc.wall.length; more += doc.more?.length ?? 0;
  }
  assert.ok(seen > more, `${seen} of them can be seen in an old version, ${more} can’t`);
});
test('only what is new is written beside the old', () => {
  const doc = writeRoom(readRoom(written({ things: [chair, { ...chair, at: [3, 8], turn: 0 }] }))); assert.deepEqual(doc.things[0], chair); assert.ok(!('finish' in doc));
  const a = readRoom(doc); carry(a, a.things[1], { at: [7.61, 20.02], deg: 30 }); const now = writeRoom(a); assert.deepEqual(now.things, [chair, { is: 'armchair', at: [3, 8], turn: 1, tint: 'cognac', exact: [7.61, 20.02, 30] }]); assert.deepEqual(now.finish, { needs: 2 });
  carry(a, a.things[1], { at: [7.5, 20], deg: 0 }); assert.equal(bytes(a), JSON.stringify(doc), 'back in its place it is as if nothing had been');
  assert.deepEqual(writeRoom(into(empty(), hung('poster', 'left', [9, 14]))).more, [{ is: 'poster', side: 'left', exact: [9, 14], tint: Object.keys(PIECES.poster.tints)[0] }]);
});
// Read again as it was written, with all that is in it, and nobody is kept from changing it.
const back = (room, what) => { const text = bytes(room), again = readRoom(text); assert.ok(again, `${what}: no room any more`); assert.ok(known(text), `${what}: locked`); assert.deepEqual([again.things.length, again.windows?.length, !!again.shelf], [room.things.length, room.windows?.length, !!room.shelf], `${what}: something is gone`); assert.ok(bytes(again) === text, `${what}: not the same bytes`); return again; };
test('strictly read, and one bad thing takes nothing along', () => {
  const T = (o) => written({ things: [{ ...chair, ...o }] }), P = (o) => written({ wall: [{ is: 'poster', at: [20, 14], ...o }] }), M = (o) => written({ more: [{ is: 'armchair', exact: [20, 14, 30], ...o }] }), Q = (o) => written({ windows: [{ is: 'sash', side: 'back', at: [16, 12], size: [6, 8], ...o }] }), S = (shelf) => written({ shelf }), B = (exact) => written({ board: { place: 'left', exact } });
  for (const good of [T({ exact: [20, 14, 30] }), T({ exact: [20, 14] }), P({ exact: [20.5, 14] }), P({ size: 's' }), M(), M({ is: 'poster', side: 'left', exact: [9, 14] }), Q(), S({ side: 'left', exact: [9, 11.7] }), B([16, 14, 359])]) { assert.ok(readRoom(good), JSON.stringify(good)); assert.ok(known(good), JSON.stringify(good)); }
  const bad = [], numbers = [NaN, Infinity, -Infinity, -1, 99, '5', null, undefined, [], {}, true];
  for (const v of numbers) bad.push(T({ exact: [v, 14, 30] }), T({ exact: [20, v, 30] }), T({ exact: [v, 14] }), P({ exact: [20, v] }), M({ exact: [v, 14, 30] }), Q({ at: [v, 12] }), Q({ size: [6, v] }), S({ side: 'left', exact: [v, 11] }), B([v, 14, 0]));
  for (const v of [NaN, Infinity, '0', null]) bad.push(T({ exact: [20, 14, v] }), M({ exact: [20, 14, v] }), B([16, 14, v]));
  for (const v of ['m', 'xxl', 'S', '__proto__', 'constructor', 1, null, ['s'], {}]) bad.push(T({ size: v }), P({ size: v })); bad.push(T({ size: 's' }), P({ size: 'xl' }));
  for (const v of ['front', '__proto__', 'constructor', undefined, null, 1, ['left']]) bad.push(M({ is: 'poster', side: v, exact: [9, 14] }), Q({ side: v }), S({ side: v, exact: [9, 11] }));
  for (const v of [null, 'x', 1, {}, { length: 1 }, [null], [7], Array(MOST + 1).fill(null)]) bad.push(written({ more: v }), written({ windows: v })); bad.push(M({ side: 'left' }), M({ exact: [20, 14] }), M({ is: 'throne', exact: 'x' }), Q({ at: [1, 12] }), Q({ size: [1, 1] }), Q({ size: [40, 8] }), S(null), S('left'), T({ exact: null }), T({ exact: '1,2' }), T({ exact: { 0: 1, 1: 2, length: 2 } }));
  const lamp = piece('floorlamp', [5, 20]); for (const o of bad) { // by itself, and with a lamp beside it that has nothing to do with it
    const what = JSON.stringify(o).slice(0, 200), a = readRoom(o); assert.ok(a, what); assert.deepEqual([a.things, a.shelf, a.windows ?? [], a.board.at], [[], null, [], [7.95, 2.6]], what); assert.equal(known(o), false, what);
    const more = Array.isArray(o.more) || !('more' in o) ? [{ is: 'floorlamp', exact: [5, 20, 0], tint: lamp.tint }, ...o.more ?? []] : null; if (more && more.length <= MOST) assert.deepEqual(readRoom({ ...o, more }).things, [lamp], what); back(a, what);
  }
  const half = readRoom(T({ exact: [20, 14, 30.5] })); assert.equal(half.things[0].deg, 31, 'half a degree is a whole one'); for (const o of [T({ exact: [20, 14, 30.5] }), T({ exact: [20, 14, 360] }), M({ exact: [20, 14, -1] }), B([16, 14, 12.5]), T({ exact: [20.123456, 14.987654, 30] })]) { assert.equal(known(o), false, JSON.stringify(o)); back(readRoom(o), JSON.stringify(o)); }
  assert.deepEqual(readRoom(T({ exact: [20.123456, 14.987654, 30] })).things[0].at, [20.12, 14.99]);
  const all = written({ things: Array(30).fill(chair), more: Array(31).fill(M().more[0]) }); assert.equal(readRoom(all).things.length, MOST); assert.equal(known(all), false); assert.equal(readRoom(JSON.stringify(T()).replace('"turn":1', '"turn":1,"exact":[1e999,1]')).things.length, 0);
  const zero = readRoom(JSON.stringify(T()).replace('"turn":1', '"turn":-0,"exact":[-0,-0,-0]')); assert.ok(!Object.is(zero.things[0].at[0], -0) && !Object.is(zero.things[0].deg, -0)); back(zero, 'zero');
  const proto = readRoom(JSON.stringify(T({ exact: [20, 14, 30] })).replace('"is":"armchair"', '"is":"armchair","__proto__":{"size":"xl"}')); assert.equal(proto.things[0].size, undefined); assert.equal({}.size, undefined);
});
test('windows are cut out of a wall, so they are on it, and not on each other', () => {
  const Q = (...all) => written({ windows: all.map(([side, at, size = [6, 8]]) => ({ is: 'sash', side, at, size })) }), seven = Array.from({ length: PANES + 1 }, (_, i) => ['back', [2 + i * 4, 12], [3, 8]]);
  const over = readRoom(Q(['left', [2.96, 21.05]])); assert.deepEqual(over.windows[0].at, [3, 21], 'a hair over the edge is pushed in'); assert.ok(known(Q(['left', [2.96, 21.05]]))); assert.deepEqual(readRoom(Q(['left', [2.9, 12]])).windows, []);
  const two = Q(['back', [9, 12]], ['back', [14.9, 12]], ['left', [9, 12]]); assert.deepEqual(readRoom(two).windows.map((q) => q.side), ['back', 'left']); assert.equal(known(two), false); assert.equal(readRoom(Q(['back', [9, 12]], ['back', [15, 12]])).windows.length, 2);
  assert.equal(readRoom(Q(...seven)).windows.length, PANES); assert.equal(known(Q(...seven)), false); const room = readRoom(Q(...seven)); assert.match(trouble(room, { is: 'sash', side: 'left', at: [9, 12], size: [6, 8] }), /holds 6 windows/); assert.equal(trouble(room, room.windows[0], { side: 'left', at: [9, 12] }), null);
  const wide = (w, side = 'left', x = 13.75) => Q([side, [x, 12], [w, 10]]), left = (o) => [readRoom(o).windows.length, known(o)]; for (const side of ['left', 'right']) { assert.deepEqual(left(wide(27.5, side)), [1, true], side); for (const w of [27.51, 32]) assert.deepEqual(left(wide(w, side)), [0, false], `${w} on the ${side}`); }
  assert.deepEqual(left(wide(32, 'left', 11.5)), [0, false], 'it fits on the back wall, but not on that one'); assert.deepEqual(left(wide(32, 'back', 16.25)), [1, true]);
});
test('what a newer version put there isn’t saved over', () => {
  const poster = Object.keys(PIECES.poster.tints)[0], full = written({ things: [{ ...chair, exact: [20, 14, 30] }], wall: [{ is: 'poster', at: [9, 14], tint: poster, size: 's' }], more: [{ is: 'persian', exact: [9, 9, 9], size: 'xl' }], windows: [{ is: 'sash', side: 'left', at: [9, 12], size: [6, 8], tint: '#ffffff' }], ledge: ['disc-1'], shelf: { side: 'left', exact: [20, 11.7] }, finish: { wall: ['brick', '#a0523c'], needs: 2 } }); assert.ok(known(full)); assert.ok(known(JSON.stringify(full))); assert.ok(known(written({ ledge: ['gone'], wall: [{ is: 'frame', at: [9, 14], disc: 'gone' }] })), 'a disc that is missing is the server’s doing');
  const change = (f) => { const o = structuredClone(full); f(o); return o; };
  for (const [what, f] of Object.entries({
    'a level above ours': (o) => { o.finish.needs = 3; }, 'no level': (o) => { o.finish.needs = 'x'; }, 'something in the room': (o) => { o.ceiling = 1; }, 'in the sideboard': (o) => { o.board.open = true; }, 'in a thing': (o) => { o.things[0].glow = 1; }, 'in a picture': (o) => { o.wall[0].tilt = 3; }, 'in what is beside': (o) => { o.more[0].fold = 1; }, 'in a window': (o) => { o.windows[0].blind = 1; }, 'in the shelf': (o) => { o.shelf.long = 1; }, 'in the finish': (o) => { o.finish.ceiling = ['x', '#ffffff']; },
    'a kind of wall': (o) => { o.finish.wall[0] = 'gold'; }, 'a piece': (o) => { o.more[0].is = 'throne'; }, 'a window': (o) => { o.windows[0].is = 'oriel'; }, 'the colour of a piece': (o) => { o.things[0].tint = 'emerald'; }, 'of a picture': (o) => { o.wall[0].tint = 'emerald'; }, 'of what is beside': (o) => { o.more[0].tint = 'emerald'; }, 'no colour': (o) => { o.things[0].tint = null; }, 'of the sideboard': (o) => { o.board.tint = 'emerald'; }, 'of a window': (o) => { o.windows[0].tint = 'white'; }, 'of a wall': (o) => { o.finish.wall[1] = 'red'; },
    'a place for the sideboard': (o) => { o.board.place = 'middle'; }, 'that beside a true one': (o) => { Object.assign(o.board, { place: 'middle', exact: [16, 14, 0] }); }, 'another sideboard': (o) => { o.board.is = 'credenza'; }, 'a third value of a wall': (o) => { o.finish.wall.push(0.5); }, 'a disc of another kind': (o) => { o.wall.push({ is: 'frame', at: [20, 14], disc: { id: 1 } }); }, 'a disc where there is none': (o) => { o.wall[0].disc = 'disc-1'; }, 'the same record twice': (o) => { o.ledge.push('disc-1'); }, 'a record of another kind': (o) => { o.ledge.push(7); }, 'a light': (o) => { o.shell = 'cellar'; }, 'a look': (o) => { o.look = 'nobody’s'; },
  })) { const o = change(f); assert.equal(known(o), false, what); assert.ok(readRoom(o).things.length >= 2, `${what}: the rest is there`); }
});
test('what is written is as fine as it is read, and an old version sees nothing in a sideboard that isn’t there', () => {
  const room = into(empty({ windows: [{ is: 'sash', side: 'left', at: [9, 20.995], size: [6, 8.01] }] }), piece('armchair', [20, 14], 30.5)); room.board.deg = 359.6; room.things[0].at = [20.123456, 14]; const doc = writeRoom(room); assert.deepEqual([doc.board.exact ?? room.board.at.length, doc.things[0].exact, doc.windows[0].at], [2, [20.12, 14, 31], [9, 20.99]]); back(room, 'by hand'); room.board.deg = 12.5; assert.equal(back(room, 'the sideboard too').board.deg, 13);
  const gone = readRoom(written({ things: [{ ...chair, at: [3, 2], turn: 0 }] })); carry(gone, gone.board, { at: [16, 22], deg: 0 }); assert.equal(firstTrouble(gone), null); const now = writeRoom(gone); assert.match(old.trouble({ ...now, things: [] }, { ...chair, at: [3, 2], turn: 0 }), /sideboard/); assert.equal(old.trouble(now, now.things[0]), null, 'it makes way for the one that is shown there'); assert.deepEqual(now.things[0].exact, [7.5, 5]);
});
test('what was left somewhere before stays there, whatever is in its way', () => {
  const tint = (is) => Object.keys(PIECES[is].tints)[0], T = (is, at, turn = 0) => ({ is, at, turn, tint: tint(is) }), same = (o, what) => { assert.equal(bytes(readRoom(o)), JSON.stringify(o), what); assert.ok(known(o)); return readRoom(o); };
  same(written({ things: [T('bonsai', [7, 6]), T('lantern', [8, 7], 1)] }), 'a table went from under one of them'); same(written({ wall: [{ is: 'fairylights', at: [9, 23], tint: tint('fairylights') }] }), 'too high for the old rules');
  let spots = 0; for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) { const a = same(written({ things: [T('tablelamp', [x, y])] }), `lamp at ${x}, ${y}`); spots += standing(a, a.things[0]).of === a.board; } assert.ok(spots > 1, 'more than one cell means the same place on the sideboard, and it is the one that was written');
  const inside = readRoom(written({ things: [T('tablelamp', [1, 1])] })), t = inside.things[0]; assert.deepEqual([standing(inside, t).y, standing(inside, t).of], [0, undefined], 'on the floor inside the sideboard'); assert.deepEqual(riders(inside, inside.board), []); assert.match(trouble(inside, t), /sideboard is in the way/); carry(inside, t, { at: inside.board.at.map((v, i) => v + (i ? 0 : 5.35)) }); assert.equal(standing(inside, t).of, inside.board);
  for (let i = 0; i < 150; i++) { const d = dice(31 + i * 53), things = []; for (let k = 0; k < 25; k++) { const is = d.pick(floors); things.push({ ...T(is, [d.int(14), d.int(12)], d.int(8)) }); } const o = written({ things }), a = same(o, `${i}`); a.things.forEach((t, k) => { const p = old.standing(o, things[k]), q = standing(a, t); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01 && p.y === q.y, `${i}: ${t.is} stands elsewhere`); }); }
});
test('whatever is let pass can be written down and read again, and is still in order', () => {
  let things = 0, windows = 0, moved = 0; for (let i = 0; i < 260; i++) {
    const d = dice(900 + i * 131), room = furnished(d, i % 4 ? 25 : MOST, { ledge: ids.slice(0, d.int(25)), windows: 0 }), sides = Object.keys(LONG), place = (side) => (side ? [d.up(LONG[side] + 1) - 0.5, d.up(26) - 0.5] : [d.up(W), d.up(D)]); room.windows ??= [];
    const hard = (at, half, long) => at.map((v, k) => (d.chance(0.5) ? d.pick([half[k], long[k] - half[k]]) + d.up(0.12) - 0.06 : v)); // right at the edge, where a hair counts
    for (let k = 0; k < 40; k++) { const is = d.pick(Object.keys(WINDOWS)), side = d.pick(sides), size = d.pick(Object.values(WINDOWS[is][1])), q = { is, side, at: hard(place(side), size.map((v) => v / 2), [LONG[side], 25]), size }; if (!trouble(room, q)) room.windows.push(q); }
    for (let k = 0; k < 40; k++) { const t = anything(d); if (t.side) t.at = hard(t.at, sizeOf(t).map((v) => v / 2), [LONG[t.side], 25]); else t.deg += d.up(1); if (!trouble(room, t)) room.things.push(t); }
    for (let k = 0; k < 12; k++) { const t = d.pick([room.board, room.board, ...room.things, ...room.windows, shelfOf(room)]), side = t.side && d.pick(sides), to = { at: place(side), ...(side ? { side } : { deg: d.up(720) - 360 }) }, at = d.chance(0.5) ? to.at : nearest(room, t, to); if (at && !trouble(room, t, { ...to, at })) { carry(room, t, { ...to, at }); moved++; } }
    assert.ok(room.things.length <= MOST && room.windows.length <= PANES); assert.equal(firstTrouble(back(room, `${i}`)), null, `${i}`); things += room.things.length; windows += room.windows.length;
  }
  assert.ok(things > 4000 && windows > 300 && moved > 500, `${things} things, ${windows} windows, ${moved} moves`);
});

test('rounding spoils nothing: not a table that is turned with as much on it as may be, nor a sharp corner between rugs', () => {
  let tried = 0; for (let deg = 0; deg < 360; deg += 7) for (const by of [23, 101]) {
    const room = empty({ board: { ...away, at: [16.25, 3] } }), table = piece('desk', [16, 16], deg), a = deg * Math.PI / 180, on = (u, v) => [16 + u * Math.cos(a) + v * Math.sin(a), 16 - u * Math.sin(a) + v * Math.cos(a)]; into(room, table); const [w] = sizeOf(piece('lavalamp', [0, 0]));
    for (let u = -2; u <= 2; u++) { let x = u * (w - 0.1), t; do t = piece('lavalamp', on(x, 0)); while (trouble(room, t) && (x += 0.001) < 9); into(room, t); }
    const to = { at: [16.004, 15.006], deg: deg + by }; if (trouble(room, table, to)) continue; tried++; carry(room, table, to); assert.equal(firstTrouble(back(room, `${deg}`)), null, `${deg} and ${by}`);
  }
  assert.ok(tried > 60, `${tried} turned`);
  // into a gap it goes with a little to spare, not where the next rounding would leave it stuck
  const [cw] = sizeOf(piece('bookcase', [0, 0])), [fw] = sizeOf(piece('footstool', [0, 0])); for (const [less, goes] of [[0.14, true], [0.18, false], [0.22, false]]) { const e = (cw + fw - less) / 2, q = into(empty(), piece('bookcase', [16 - e, 16]), piece('bookcase', [16 + e, 16])), f = piece('footstool', [16, 16]); assert.equal(trouble(q, f) === null, less < 0.2, `${less}`); const p = nearest(q, f, f, 9); assert.equal(off(p, f.at) < 0.02, goes, `${less}: ${p}`); }
  const rugs = into(empty(), piece('checkrug', [9.31, 18.66], 162), piece('hiderug', [10.72, 17.65], 70), piece('kilim', [10.21, 18.43], 157), piece('shagrug', [23.7, 8.49], 39), piece('hiderug', [24.54, 21.67], 196), piece('round', [7.09, 5.95], 45), piece('round', [22.69, 22.8], 90), piece('shagrug', [21.68, 8.87], 44)), rug = piece('atomrug', [16.7274, 10.7278], 152), at = nearest(rugs, rug);
  assert.ok(at && off(at, rug.at) < 2.55, `${at}`); assert.equal(trouble(rugs, rug, { at }), null);
});

// ---------- where things may be ----------
test('to every wall and into every corner', () => {
  const rooms = [empty({ board: { ...away, at: [16.25, 25] } }), empty({ board: { ...away, at: [16.25, 3] } })];
  for (const is of floors) for (const size of sizesOf(is)) for (const deg of [0, 30, 45, 90]) {
    const t = piece(is, [16, 14], deg, size === 'm' ? {} : { size }), def = PIECES[is], [w, d] = sizeOf(t), a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), ex = def.round ? w / 2 : (w * c + d * s) / 2, ez = def.round ? w / 2 : (w * s + d * c) / 2; if (ex * 2 > W || ez * 2 > D + 1.3) continue;
    let lo = [ex, ez], hi = [W - ex, D + 1.3 - ez]; if (def.over) { const [u, v, r] = def.over, x = u * c + v * s, z = -u * s + v * c; lo = [Math.max(ex, r - x), Math.max(ez, r - z)]; hi = [Math.min(W - ex, W - r - x), Math.min(D + 1.3 - ez, D + 1.3 - r - z)]; } hi[1] = Math.min(D, hi[1]);
    for (const [x, z] of [[-9, -9], [45, -9], [-9, 14], [45, 14], [16.25, -9], [-9, 45], [45, 45], [16.25, 45]]) {
      const want = [Math.min(hi[0], Math.max(lo[0], x)), Math.min(hi[1], Math.max(lo[1], z))], room = rooms[z > 20 ? 1 : 0], at = nearest(room, t, { at: [x, z] }, Infinity); if (!def.lies && !def.hangs && trouble(room, t, { at: want })) continue; // a long one can reach the sideboard from there
      assert.ok(at && Math.abs(at[0] - want[0]) <= 0.0101 && Math.abs(at[1] - want[1]) <= 0.0101, `${is} ${size} at ${deg}° to ${x}, ${z}: ${at}, not ${want}`); assert.equal(trouble(room, t, { at }), null);
    }
  }
});
test('the nearest place is one where it may be, and none is nearer by more than what may stand in each other', () => {
  // but for gaps and corners that are only free to the last bit, which `nearest` leaves alone: it has to know all others, in which a thing could be moved by 4 mm to any side
  const tight = (room, t, to, [x, z]) => Array.from({ length: 16 }, (_, k) => k * Math.PI / 8).some((a) => trouble(room, t, { ...to, at: [x + 0.04 * Math.cos(a), z + 0.04 * Math.sin(a)] }));
  // What is on a table is let pass a little in the wall, because it always was, but it isn't put there.
  const leans = (room, t, to, [x, z]) => !to.side && [[t, x, z, to.deg], ...riders(room, t).map((o) => { const by = (to.deg - t.deg) * Math.PI / 180, u = o.at[0] - t.at[0], v = o.at[1] - t.at[1]; return [o, x + u * Math.cos(by) + v * Math.sin(by), z - u * Math.sin(by) + v * Math.cos(by), o.deg + to.deg - t.deg]; })].some(([o, x, z, deg]) => { const [w, d] = sizeOf(o).map((v) => v / 2), a = deg * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a)), [ex, ez] = PIECES[o.is].round ? [w, w] : [w * c + d * n, w * n + d * c]; return x < ex - 0.03 || x > W - ex + 0.03 || z < ez - 0.03 || z > D + 1.3 - ez + 0.03; });
  let none = 0, tries = 0, hairs = 0; for (let i = 0; i < 60; i++) {
    const d = dice(5 + i * 991), room = furnished(d, MOST, { ledge: ids.slice(0, d.int(25)) }), all = [...room.things, room.board, ...room.windows ?? []];
    for (let k = 0; k < 12; k++) {
      const t = d.chance(0.6) ? d.pick(all) : anything(d), side = t.side && d.pick(Object.keys(LONG)), to = { at: side ? [d.up(LONG[side]), d.up(25)] : [d.up(W), d.up(D)], ...(side ? { side } : { deg: d.int(360) }) }, far = 5, at = nearest(room, t, to, far), most = at ? off(at, to.at) : far; tries++;
      if (at) { assert.equal(trouble(room, t, { ...to, at }), null, `${i}.${k} ${t.is}`); assert.ok(most <= far + 0.02); assert.ok(at.every((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)); } else none++;
      for (let n = 0; n < 60; n++) { const r = Math.sqrt(d.up(1)) * (most - 0.27), a = d.up(7), p = [to.at[0] + r * Math.cos(a), to.at[1] + r * Math.sin(a)]; if (r > 0 && p[0] >= 0 && p[1] >= 0 && p[0] <= (side ? LONG[side] : W) && p[1] <= (side ? 25 : D) && !trouble(room, t, { ...to, at: p }) && !leans(room, t, to, p)) { hairs++; assert.ok(tight(room, t, to, p), `${i}.${k} ${t.is}: ${p} is nearer to ${to.at} than ${at}`); } }
    }
  }
  assert.ok(none > 5 && none < tries / 2, `${none} of ${tries} without a place`); assert.ok(hairs < tries / 50, `${hairs} hairs`);
});
test('what may be where it is can stay there', () => {
  // the last bit of what may stand in each other is used up on both sides, where nothing new would be put
  const [cw] = sizeOf(piece('bookcase', [0, 0])), [fw] = sizeOf(piece('footstool', [0, 0])), e = (cw + fw - 0.18) / 2, room = into(empty(), piece('bookcase', [16 - e, 16]), piece('bookcase', [16 + e, 16])), f = piece('footstool', [16, 16]); assert.ok(off(nearest(room, f, f, 9), f.at) > 0.25, 'one that is new'); into(room, f);
  assert.equal(trouble(room, f), null); assert.deepEqual(nearest(room, f, {}, 9), [16, 16]); assert.deepEqual(nearest(room, f, { at: [16, 16], deg: 360 }, 0.1), [16, 16]); assert.notDeepEqual(nearest(room, f, { at: [16, 16.01] }, 9), [16, 16.01], 'only there'); assert.equal(trouble(room, f, { deg: 180 }), null); assert.ok(off(nearest(room, f, { deg: 180 }, 9), f.at) > 0.25, 'and only as it is');
  let asked = 0; for (let i = 0; i < 60; i++) { const d = dice(3 + i * 419), q = furnished(d, MOST, { ledge: ids.slice(0, d.int(25)) }); for (const t of [q.board, ...q.things, ...q.windows ?? [], shelfOf(q)]) if (!trouble(q, t, {})) { asked++; const at = nearest(q, t, {}, 10); assert.ok(at && off(at, t.at) < 0.27, `${i} ${t.is}: ${at} for ${t.at}`); } }
  assert.ok(asked > 1000, `${asked}`);
});
test('against each other: round, oblong and turned', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 25] } }), piece('armchair', [8, 12], 30)), [w, d] = PIECES.armchair.size, a = Math.PI / 6;
  for (const along of [-0.5, 0, 0.5]) { const side = [8 + (d / 2) * Math.sin(a) + along * Math.cos(a), 12 + (d / 2) * Math.cos(a) - along * Math.sin(a)], t = piece('cushion', side), at = nearest(room, t, t), r = sizeOf(t)[0] / 2; assert.ok(PIECES.cushion.round); assert.ok(Math.abs(off(at, side) - r) < 0.02, `it touches the front of the chair: ${off(at, side)}, ${r}`); assert.equal(trouble(room, t, { at }), null); }
  const beside = piece('armchair', [8 + w * Math.cos(a), 12 - w * Math.sin(a)], 30); assert.equal(trouble(room, beside), null, 'side by side'); assert.match(trouble(room, beside, { at: [8 + (w - 0.2) * Math.cos(a), 12 - (w - 0.2) * Math.sin(a)] }), /armchair is in the way/); assert.match(trouble(room, piece('armchair', [16, 24])), /sideboard is in the way/);
});
test('the sideboard stands anywhere, and the player and the rack keep their places on it', () => {
  for (const deg of [0, 45, 90, 137, 180, 270]) {
    const room = empty({ board: { ...away, deg } }), a = deg * Math.PI / 180, on = (u, v = 0) => [16.25 + u * Math.cos(a) + v * Math.sin(a), 13.75 - u * Math.sin(a) + v * Math.cos(a)], lamp = piece('tablelamp', on(5.35)); assert.equal(trouble(room, room.board), null); assert.equal(trouble(room, lamp), null); assert.equal(standing(room, lamp).of, room.board);
    assert.match(trouble(room, lamp, { at: on(0) }), /player is in the way/); assert.match(trouble(room, lamp, { at: on(-5.6) }), /records are in the way/); const at = nearest(room, lamp, { at: on(1) }); assert.equal(standing(room, { ...lamp, at }).of, room.board, `at ${deg}°`); assert.ok(off(at, on(1.4 + sizeOf(lamp)[0] / 2, sizeOf(lamp)[1] / 2 - 0.9)) < 0.02, `${at}`); // right beside the player, and before the row
    const toy = (is, u, v) => trouble(room, piece(is, on(u, v), deg)); for (const [u, v] of [[-1.45, 0.4], [-2.4, 0], [1.9, 0.4], [2.9, 1.6], [-3, 1.6]]) assert.equal(toy('robot', u, v), null, `a robot at ${u}, ${v}`); assert.equal(toy('camera', 0, 2), null, 'something low before the player'); assert.match(toy('robot', 0, 2), /too high/); assert.match(toy('camera', 2.6, -1.4), /records are in the way/);
    into(room, lamp); lamp.deg = 10; carry(room, room.board, { at: [10, 14], deg: 90 }); assert.ok(off(lamp.at, [10, 14 - 5.35]) < 0.01, `${lamp.at}`); assert.equal(lamp.deg, (100 - deg + 360) % 360, 'it turns with it'); assert.deepEqual(riders(room, room.board), [lamp]);
  }
});
test('several things on one table, over its edge by a quarter', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 3] } }), piece('lowtable', [16, 16])), table = room.things[0], [w] = sizeOf(table), t = piece('teaset', [16, 16]), [tw] = sizeOf(t), edge = PIECES.lowtable.round ? null : 16 + w / 2 - tw / 4;
  if (edge) { assert.equal(trouble(room, t, { at: [edge - 0.01, 16] }), null); assert.match(trouble(room, t, { at: [edge + 0.1, 16] }), /doesn’t fit on the/); }
  let n = 0; for (let i = 0; i < 30; i++) { const s = piece('tablelamp', [16, 16]), at = nearest(room, s, s, 4); if (at && standing(room, { ...s, at }).of === table) { s.at = at; into(room, s); n++; } else break; } assert.ok(n > 1 && n <= ON_TOP, `${n} lamps`); assert.equal(firstTrouble(room), null); assert.equal(riders(room, table).length, n);
  const crowd = into(empty({ board: { ...away, at: [16.25, 3] } }), piece('desk', [16, 16]), ...Array.from({ length: ON_TOP }, (_, i) => piece('lavalamp', [10.5 + (i % 4) * 2.2, i < 4 ? 14.5 : 17]))), last = piece('lavalamp', [20.5, 16]); assert.equal(firstTrouble(crowd), null); assert.match(trouble(crowd, last), /No more fits on the/); assert.notEqual(standing(crowd, { ...last, at: nearest(crowd, last, last, 20) }).of, crowd.things[0]); crowd.things.pop(); assert.equal(trouble(crowd, last), null, `${ON_TOP} are not too many`);
  const was = room.things.slice(1).map((o) => off(o.at, table.at)); carry(room, table, { at: [12, 18], deg: 77 }); assert.deepEqual(room.things.slice(1).map((o) => off(o.at, table.at).toFixed(6)), was.map((v) => v.toFixed(6))); assert.ok(LAMPS > 0);
});
test('on the walls: windows, pictures and records keep out of each other’s way', () => {
  const room = empty({ windows: [{ is: 'sash', side: 'left', at: [10, 12], size: [6, 8] }], ledge: ids.slice(0, 9) }), t = hung('poster', 'left', [10, 12]), [w, h] = sizeOf(t); assert.equal(windowsOf(room)[0].side, 'left'); assert.match(trouble(room, t), /window/); assert.equal(trouble(room, t, { side: 'right' }), null); assert.match(trouble(room, t, { side: 'right', at: [0.2, 12] }), /doesn’t fit on the wall/);
  const at = nearest(room, t, t, 20); assert.equal(trouble(room, t, { at }), null); assert.ok(Math.abs(Math.abs(at[0] - 10) - (3.4 + w / 2)) < 0.02 || Math.abs(Math.abs(at[1] - 12) - (4.3 + h / 2)) < 0.02, `${at}`);
  const { side, at: hook } = shelfOf(room); assert.equal(side, 'back'); assert.match(trouble(room, hung('poster', 'back', [hook[0], 13])), /records are in the way/); assert.match(trouble(room, room.windows[0], { side: 'back', at: [hook[0], 14] }), /records are in the way/);
  room.shelf = { side: 'right', at: [14, 11.7] }; assert.equal(trouble(room, hung('poster', 'back', [hook[0], 13])), null); assert.match(trouble(room, hung('poster', 'right', [14, 13])), /records are in the way/); assert.match(trouble(room, { is: 'round', side: 'left', at: [10, 12], size: [3, 3] }), /other window/);
  // a window is cut out of the wall, so there not even a hair is let pass. A shelf without records is in nobody’s way, but isn’t put where the first of them would stick out
  const pane = { is: 'sash', side: 'back', at: [16, 21], size: [6, 8] }, bare = empty(); for (const at of [[16, 21.01], [3.79, 21], [28.71, 21], [16, 4.99]]) assert.match(trouble(bare, pane, { at }) ?? '', /doesn’t fit on the wall/, `${at}`); for (const at of [[3.8, 21], [28.7, 21], [16, 5]]) assert.equal(trouble(bare, pane, { at }), null, `${at}`);
  const hook0 = { side: 'left', at: [26, 11.7] }; assert.match(trouble(bare, hook0, { at: [26, 11.7] }), /doesn’t fit on the wall/); assert.deepEqual(nearest(bare, hook0, {}, 9), [20.4, 11.7]); bare.shelf = hook0; assert.equal(firstTrouble(bare), null);
  // from the left end as one looks at it: of the left wall that is the one in front, of the right wall the one at the back
  const at0 = (s) => { const { x, z, ry } = onWall(s, [1, 9], 0); return [x, z, ry]; }; assert.deepEqual([at0('back'), at0('left'), at0('right')], [[1 - W / 2, -D / 2, 0], [-W / 2, D / 2 - 1, Math.PI / 2], [W / 2, 1 - D / 2, -Math.PI / 2]]);
  for (const [place, side, x] of [['west', 'left', 0], ['east', 'right', W], ['left', 'back', 7.95]]) { const r = readRoom({ ...written(), shell: place === 'east' ? 'daylight' : 'studio', board: { place } }), s = shelfOf(r), p = onWall(s.side, s.at, 0); assert.equal(s.side, side, place); assert.ok(Math.abs(p.x + W / 2 - x) < 0.01, `${place}: the records hang over the sideboard`); if (side !== 'back') assert.ok(Math.abs(p.z + D / 2 - r.board.at[1]) < 0.01, `${place}: beside it, not across the room`); }
  for (const s of Object.keys(LONG)) { const p = onWall(s, [LONG[s] / 2, 9], 0); assert.ok(Math.abs(Math.abs(p.x) - (s === 'back' ? 0 : W / 2)) < 1e-9 && Math.abs(p.z - (s === 'back' ? -D / 2 : 0)) < 1e-9, s); }
});
test(`rugs have sizes and lie on each other, ${DEEP} deep`, () => {
  assert.deepEqual(Object.values(SIZES), [0.7, 1, 1.4, 1.75]); const rug = (at, more) => piece('persian', at, 0, more); assert.deepEqual(sizeOf(rug([9, 9], { size: 's' })), PIECES.persian.size.map((v) => v * 0.7)); assert.deepEqual(sizesOf('armchair'), ['m']);
  const room = into(empty(), rug([14, 14]), rug([15, 14]), rug([16, 14])); assert.equal(firstTrouble(room), null); assert.deepEqual(room.things.map((t) => standing(room, t).under), [0, 1, 2]); assert.match(trouble(room, rug([15, 15])), /Only 3 rugs/); assert.equal(nearest(room, rug([15, 15]), {}, 20), null, 'there is no place for a fourth of that size'); into(room, ...Array.from({ length: 50 }, () => rug([14, 14]))); const high = room.things.map((t) => standing(room, t).under); assert.ok(high.every((v, i) => v < DEEP && (!i || v > high[i - 1])), 'a heap that somebody wrote down by hand stays low, and in order'); assert.equal(readRoom(bytes(room)).things.length, 53); room.things.length = 3; const small = rug([15, 15], { size: 's' }), at = nearest(room, small, {}, 20); assert.equal(trouble(room, small, { at }), null);
});
test('a move is answered for with all that goes along', () => {
  const room = empty({ ledge: ids.slice(0, 9) }); into(room, hung('poster', 'back', [24, 14])); const { board } = room; assert.equal(firstTrouble(room), null); assert.match(trouble(room, board, { at: [23, 3] }), /poster is in the way/, 'the records would hang in it'); assert.equal(trouble(room, board, { at: [23, 24] }), trouble(room, board, { at: [23, 3] }), 'wherever it stands before that wall'); assert.equal(trouble(room, board, { at: [28, 14], deg: 270 }), null, 'the other wall is free');
  const at = nearest(room, board, { at: [18, 3], deg: 0 }, 9), [w] = sizeOf(room.things[0]); assert.ok(Math.abs(at[0] - (24 - w / 2 - 7.1)) < 0.02 && at[1] === 3, `${at}`); room.shelf = { ...shelfOf(room) }; assert.equal(trouble(room, board, { at: [23, 3] }), null, 'not if they hang where somebody put them');
  const small = into(empty(), piece('sidetable', [16, 16])), [table] = small.things, tree = piece('bonsai', [14.9, 16]); into(small, tree); assert.equal(firstTrouble(small), null); const to = nearest(small, table, { at: [-5, 16] }, 30); assert.ok(Math.abs(to[0] - (sizeOf(tree)[0] / 2 + 1.1)) < 0.02, `${to}`); assert.match(trouble(small, table, { at: [2.3, 16] }), /wall/); assert.match(trouble(small, table, { at: [14, 16] }, []), /bonsai is in the way/, 'or as if it stayed behind');
  let moves = 0; for (let i = 0; i < 160; i++) {
    const d = dice(70 + i * 617), room = furnished(d, 40, { ledge: ids.slice(0, d.int(25)) }), loaded = room.things.filter((t) => riders(room, t).length); assert.equal(firstTrouble(room), null);
    for (const t of [room.board, room.board, ...loaded, ...loaded]) { const to = { at: [d.up(W), d.up(D)], deg: d.chance(0.5) ? t.deg : d.int(360) }, at = nearest(room, t, to, 10); if (!at) continue; assert.equal(trouble(room, t, { ...to, at }), null); carry(room, t, { ...to, at }); moves++; const f = firstTrouble(room); assert.equal(f, null, `${i}: ${t.is} was moved, and then ${f?.[0].is}: ${f?.[1]}`); }
  }
  assert.ok(moves > 250, `${moves} moves`);
});
test('what stands on a table keeps out of what is higher beside it', () => {
  const room = into(empty(), piece('sidetable', [16, 16])), [table] = room.things, shelf = piece('bookcase', [16 + 2.25 + 2.45, 16], 90); assert.equal(trouble(room, shelf), null); into(room, shelf); const tea = piece('teaset', [16, 16]), [w] = sizeOf(tea), side = 16 + 2.25;
  assert.match(trouble(room, tea, { at: [17, 16] }), /bookcase is in the way/); const at = nearest(room, tea, { at: [17.2, 16] }); assert.ok(Math.abs(at[0] - (side - w / 2)) < 0.02, `${at}`); assert.equal(standing(room, { ...tea, at }).of, table);
  room.things.pop(); into(room, { ...tea, at: [17, 16] }); assert.match(trouble(room, shelf), /tea on a tray is in the way/, 'nor does that come too near'); assert.equal(trouble(room, piece('footstool', [side + 2.8, 16])), null, 'what is lower goes under it');
  const two = into(empty(), piece('sidetable', [10, 16]), piece('sidetable', [14.6, 16]), piece('tablelamp', [11, 16])), lamp = piece('tablelamp', [13.6, 16]); assert.match(trouble(two, lamp), /table lamp is in the way/, 'on the next table'); assert.equal(trouble(two, lamp, { at: [14.6, 16] }), null);
});
test('what hangs where a window comes makes way for it, all of it, and nothing else moves', () => {
  let moved = 0, none = 0, other = 0; const area = (t) => sizeOf(t)[0] * sizeOf(t)[1], names = Object.keys(PIECES).filter((is) => PIECES[is].wall && !PIECES[is].fixed);
  for (let i = 0; i < 220; i++) {
    const d = dice(41 + i * 733), room = empty({ windows: [], ledge: ids.slice(0, d.pick([0, 0, 5, 12, 24])) }); for (let k = 0; k < 4 + (i % 5) * 6; k++) { const side = d.pick(Object.keys(LONG)), t = hung(d.pick(names), side, [d.up(LONG[side]), d.up(25)]), at = nearest(room, t, {}, 4); if (at) into(room, { ...t, at }); }
    for (let k = 0; k < 3; k++) {
      const is = d.pick(Object.keys(WINDOWS)), side = d.pick(Object.keys(LONG)), q = { is, side, at: [d.up(LONG[side]), d.up(25)], size: [...d.pick(Object.values(WINDOWS[is][1]))] }, at = nearest(spare(room), q, {}, 30); if (!at) continue; q.at = at; const text = bytes(room), was = room.things.map((t) => [t, t.side, t.at]);
      room.windows.push(q); const way = makeWay(room, q); if (!way) { room.windows.pop(); assert.equal(bytes(room), text, 'and only asking changes nothing'); none++; continue; }
      const went = new Set(way.map(([t]) => t)); for (const [t, to] of way) { if (t.is && to.side !== t.side) other++; carry(room, t, to); } moved += way.length; assert.equal(firstTrouble(back(room, `${i}`)), null, `${i}`); assert.equal(room.things.length, was.length); for (const [t, s, a] of was) if (!went.has(t)) assert.deepEqual([t.side, t.at], [s, a], 'nothing else');
      const big = way.map(([t]) => t).filter((t) => t.is).map(area); assert.deepEqual(big, [...big].sort((a, b) => b - a), 'the largest looks for a place first');
    }
  }
  assert.ok(moved > 300 && other > 5 && none > 0, `${moved} made way, ${other} to another wall, ${none} times there was no place`);
  const room = empty({ windows: [], ledge: ids.slice(0, 9) }), q = { is: 'sash', side: 'back', at: [...shelfOf(room).at], size: [8, 14] }; q.at[1] = 13; room.windows.push(q); const [[shelf, to]] = makeWay(room, q); assert.equal(room.shelf, null); assert.ok(!shelf.is); carry(room, shelf, to); assert.deepEqual(room.shelf, shelfOf(room)); assert.equal(firstTrouble(room), null, 'the records too');
  // Under the top of the sideboard is a place as well, and the nearest one if there is no more over the window.
  const boho = readRoom(begin('boho', ids)), high = { is: 'plain', side: 'back', at: [5.8, 12.75], size: [10, 15.4] }; boho.windows = [high]; const all = makeWay(boho, high); assert.ok(all.some(([t]) => !t.is), 'the records are in its way'); for (const [t, { at }] of all) assert.ok(at[1] >= Math.min(t.at[1], PIECES.sideboard.top), `${t.is ?? 'the records'} at ${at}`);
});
test('a window, a thing on a wall and the records are asked and moved like anything else', () => {
  const room = empty({ windows: [{ is: 'round', side: 'left', at: [10, 12], size: [7, 7] }], ledge: ids.slice(0, 9) }), [glass] = room.windows; into(room, hung('poster', 'back', [24, 14])); const [poster] = room.things;
  for (const t of [glass, poster, shelfOf(room)]) { assert.deepEqual(riders(room, t), []); const p = standing(room, t), q = onWall(t.side, t.at); assert.deepEqual([p.x, p.y, p.z], [q.x, q.y, q.z]); assert.equal(lines(room, t).length, 3); }
  carry(room, glass, { side: 'right', at: [9, 14], size: [5, 5] }); assert.deepEqual(glass, { is: 'round', side: 'right', at: [9, 14], size: [5, 5] }); carry(room, poster, { side: 'left', at: [9, 14], size: 'l' }); assert.deepEqual([poster.side, poster.at, poster.size, poster.deg], ['left', [9, 14], 'l', undefined]); carry(room, poster, { size: 'm' }); assert.ok(!('size' in poster));
  const shelf = shelfOf(room), at = nearest(room, shelf, { side: 'right', at: [9, 12] }, 20); assert.equal(room.shelf, null); carry(room, shelf, { side: 'right', at }); assert.equal(room.shelf, shelf); assert.equal(firstTrouble(room), null); back(room, 'moved about'); carry(room, room.board, { at: [16, 14], deg: 30.6 }); assert.equal(room.board.deg, 31); assert.deepEqual(shelfOf(room), shelf);
  const rug = piece('persian', [16, 14]); into(room, rug); carry(room, rug, { size: 's' }); assert.equal(trouble(room, rug), null); assert.equal(rug.size, 's'); const many = into(empty(), ...Array.from({ length: MOST }, () => piece('persian', [16, 14]))); assert.match(trouble(many, piece('armchair', [16, 14])), /holds 60 things/); assert.equal(nearest(many, piece('armchair', [16, 14]), {}, 30), null);
});
test('what one could catch on: edges and middles', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 25] } }), piece('armchair', [8, 6])), t = piece('armchair', [20, 6]), [xs, zs, askew] = lines(room, t), [w, d] = PIECES.armchair.size, has = (all, v, how, of) => assert.ok(all.some((l) => Math.abs(l.at - v) < 1e-9 && l.how === how && (of === undefined || l.of === of)), `${v} ${how}`); has(xs, w / 2, 'edge', null); has(xs, W / 2, 'middle', null); has(xs, 8, 'middle'); has(xs, 8 + w, 'edge'); has(zs, d / 2, 'edge'); has(zs, 6, 'middle'); has(zs, D + 1.3 - d / 2, 'edge', null); assert.deepEqual(askew, []);
  for (const [x, z] of [[16, 60], [16, -9], [-9, 5], [60, 5]]) { const alone = empty({ board: away }), at = nearest(alone, t, { at: [x, z] }, Infinity), i = x === 16 ? 1 : 0; has(lines(alone, t)[i], at[i], 'edge', null); } // where it stops is where it catches
  const turned = into(empty({ board: { ...away, at: [16.25, 3] } }), piece('sofa', [12, 10], 30)), [sofa] = turned.things, table = { ...piece('lowtable', [20, 12], 30) }, a = Math.PI / 6, [sw, sd] = PIECES.sofa.size, [, td] = PIECES.lowtable.size; const [ax, az, on] = lines(turned, table); assert.ok(!ax.some((l) => l.of === sofa && l.how === 'edge') && !az.some((l) => l.of === sofa && l.how === 'edge'), 'no edge where none lies flat');
  const front = on.find((l) => l.how === 'edge' && Math.abs(l.dir[0] - Math.sin(a)) < 1e-9 && l.at > 12 * l.dir[0] + 10 * l.dir[1]), off = (sd + td) / 2, spot = [12 + off * Math.sin(a), 10 + off * Math.cos(a)]; assert.ok(Math.abs(spot[0] * front.dir[0] + spot[1] * front.dir[1] - front.at) < 1e-9, 'flat before the sofa'); assert.equal(trouble(turned, table, { at: spot }), null); assert.match(trouble(turned, table, { at: spot.map((v, i) => v - front.dir[i] * 0.2) }), /sofa is in the way/); assert.ok(sw > sd);
  assert.deepEqual(lines(turned, { ...table, deg: 77 })[2], []); assert.equal(lines(turned, { ...table, deg: 120 })[2].length, 6); assert.equal(lines(turned, piece('sidetable', [20, 12]))[2].length, 6, 'round ones touch it at any angle');
  const wall = empty({ ledge: ids.slice(0, 9), windows: [{ is: 'sash', side: 'back', at: [28, 12], size: [6, 8] }] }), p = hung('poster', 'back', [20, 14]), [pw, ph] = sizeOf(p), shelf = shelfOf(wall), [along, up] = lines(wall, p); has(along, shelf.at[0] + 7.1 + pw / 2, 'edge', undefined); has(along, shelf.at[0], 'middle'); has(up, 11.7 + 2.1, 'middle'); has(along, 28 - 3.4 - pw / 2, 'edge', wall.windows[0]); has(up, 1 + ph / 2, 'edge', null); has(lines(wall, shelf)[1], 25 - 4.45, 'edge', null);
});
test('three of the furnished rooms have something beside the player, which stays as it was put', () => {
  const some = Object.keys(ROOMS).filter((name) => ROOMS[name].room.finish?.needs); assert.equal(some.length, 3);
  for (const name of some) { const room = readRoom(begin(name, ids)), text = bytes(room); assert.equal(firstTrouble(room), null, name); assert.equal(bytes(readRoom(text)), text, name); assert.ok(known(text), name); assert.ok(riders(room, room.board).some((t) => Math.hypot(t.at[0] - room.board.at[0], t.at[1] - room.board.at[1] - 0.75) < 2.7 && t.deg % 45), name); }
});
test('from close by a thing stays on the sideboard, however that stands, and floor and other tables are no place for it', () => {
  for (const deg of [0, 30, 90, 215]) {
    const room = empty(); carry(room, room.board, { at: [16, 14], deg }); const duck = piece('duck', [-50, -50], deg), a = (deg * Math.PI) / 180, on = (u, v) => [16 + u * Math.cos(a) + v * Math.sin(a), 14 - u * Math.sin(a) + v * Math.cos(a)];
    into(room, piece('coffeetable', on(0, 7), deg)); assert.equal(firstTrouble(room), null);
    for (const [u, v] of [[1.95, 0.9], [-2.1, 0.9], [0, 0.7], [0, 5], [0, 7], [-12, 0], [7.6, 2]]) { const at = nearest(room, duck, { at: on(u, v) }, Infinity, [], room.board); assert.ok(at, `${deg}: ${u}, ${v}`); assert.equal(standing({ ...room, things: [...room.things, { ...duck, at }] }, { ...duck, at }).of, room.board, `${deg}: ${u}, ${v}`); assert.equal(trouble(room, duck, { at }, [], room.board), null); if (Math.abs(u) === 1.95) assert.ok(off(at, on(u, v)) < 0.03, 'where there is room it stays'); }
    assert.match(trouble(room, duck, { at: on(0, 7) }, [], room.board), /doesn’t fit on the sideboard/); assert.equal(trouble(room, duck, { at: on(0, 7) }), null, 'from the room it is a place');
  }
});
