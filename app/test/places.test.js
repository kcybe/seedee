// Where things may be in a room that is furnished freely, the nearest place to a wanted one, and how all of it is written down so that older versions can still show it. Nothing is drawn here.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEEP, LAMPS, LONG, MOST, ON_TOP, PANES, SIZES, carry, firstTrouble, known, lines, nearest, onWall, readRoom, riders, shelfOf, sizeOf, sizesOf, standing, trouble, writeRoom } from '../src/lounge/doc.js';
import * as old from '../src/lounge/grid.js'; import { PIECES } from '../src/lounge/pieces.js'; import { stock } from '../src/lounge/records.js'; import { ROOMS, begin } from '../src/lounge/rooms.js'; import { SHELLS } from '../src/lounge/shells.js'; import { windowsOf } from '../src/lounge/windows.js'; import { anything, dice, furnished } from './freely.js';

const ids = Array.from({ length: 30 }, (_, i) => `disc-${i}`); stock(ids.map((id) => ({ id, title: id, artist: 'Nobody', theme: {} })), () => {});
const W = 32.5, D = 27.5, bytes = (room) => JSON.stringify(writeRoom(room)), written = (more = {}) => ({ v: 1, look: SHELLS.studio.look, shell: 'studio', board: { is: 'sideboard', place: 'left', tint: 'oak' }, things: [], wall: [], ledge: [], ...more });
const empty = (more = {}) => ({ ...readRoom(written()), ...more }), piece = (is, at, deg = 0, more = {}) => ({ is, at, deg, tint: Object.keys(PIECES[is].tints)[0], ...more }), hung = (is, side, at, more = {}) => ({ is, side, at, tint: Object.keys(PIECES[is].tints)[0], ...more });
const into = (room, ...things) => { room.things.push(...things); return room; }, chair = { is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }, away = { is: 'sideboard', at: [16.25, 13.75], deg: 0, tint: 'oak' }, off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const floors = Object.keys(PIECES).filter((is) => PIECES[is].floor && !PIECES[is].fixed);

// ---------- written down ----------
test('a room with nothing new in it is written as it always was', () => {
  for (const name of Object.keys(ROOMS)) {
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
    for (const t of [...doc.things, ...doc.wall]) { assert.equal(old.trouble(doc, t), null, `${i}: ${t.is} is in the way of something in an old version`); assert.ok(t.at.every(Number.isInteger)); } seen += doc.things.length + doc.wall.length; more += doc.more?.length ?? 0;
  }
  assert.ok(seen > more, `${seen} of them can be seen in an old version, ${more} can’t`);
});
test('only what is new is written beside the old', () => {
  const doc = writeRoom(readRoom(written({ things: [chair, { ...chair, at: [3, 8], turn: 0 }] }))); assert.deepEqual(doc.things[0], chair); assert.ok(!('finish' in doc));
  const a = readRoom(doc); carry(a, a.things[1], { at: [7.61, 20.02], deg: 30 }); const now = writeRoom(a); assert.deepEqual(now.things, [chair, { is: 'armchair', at: [3, 8], turn: 1, tint: 'cognac', exact: [7.61, 20.02, 30] }]); assert.deepEqual(now.finish, { needs: 2 });
  carry(a, a.things[1], { at: [7.5, 20], deg: 0 }); assert.equal(bytes(a), JSON.stringify(doc), 'back in its place it is as if nothing had been');
  assert.deepEqual(writeRoom(into(empty(), hung('poster', 'left', [9, 14]))).more, [{ is: 'poster', side: 'left', exact: [9, 14], tint: Object.keys(PIECES.poster.tints)[0] }]);
});
test('strictly read', () => {
  const T = (o) => written({ things: [{ ...chair, ...o }] }), P = (o) => written({ wall: [{ is: 'poster', at: [20, 14], ...o }] }), M = (o) => written({ more: [{ is: 'armchair', exact: [20, 14, 30], ...o }] }), Q = (o) => written({ windows: [{ is: 'sash', side: 'back', at: [16, 12], size: [6, 8], ...o }] });
  for (const good of [T({ exact: [20, 14, 30] }), T({ exact: [20, 14] }), P({ exact: [20.5, 14] }), P({ size: 's' }), M(), M({ is: 'poster', side: 'left', exact: [9, 14] }), Q(), written({ shelf: { side: 'left', exact: [9, 11.7] } }), written({ board: { place: 'left', exact: [16, 14, 359] } })]) { assert.ok(readRoom(good), JSON.stringify(good)); assert.ok(known(good), JSON.stringify(good)); }
  const numbers = [NaN, Infinity, -Infinity, -1, 99, '5', null, undefined, [], {}, true]; const bad = [];
  for (const v of numbers) bad.push(T({ exact: [v, 14, 30] }), T({ exact: [20, v, 30] }), T({ exact: [v, 14] }), P({ exact: [20, v] }), M({ exact: [v, 14, 30] }), Q({ at: [v, 12] }), Q({ size: [6, v] }), written({ shelf: { side: 'left', exact: [v, 11] } }), written({ board: { place: 'left', exact: [v, 14, 0] } }));
  for (const v of [360, -1, 0.5, NaN, '0', null]) bad.push(T({ exact: [20, 14, v] }), M({ exact: [20, 14, v] }), written({ board: { place: 'left', exact: [16, 14, v] } }));
  for (const v of ['m', 'xxl', 'S', '__proto__', 'constructor', 1, null, ['s'], {}]) bad.push(T({ size: v }), P({ size: v })); bad.push(T({ size: 's' }), P({ size: 'xl' }));
  for (const v of ['front', '__proto__', 'constructor', undefined, null, 1, ['left']]) bad.push(M({ is: 'poster', side: v, exact: [9, 14] }), Q({ side: v }), written({ shelf: { side: v, exact: [9, 11] } }));
  for (const v of [null, 'x', 1, {}, { length: 1 }, Array(MOST + 1).fill(null)]) bad.push(written({ more: v }), written({ windows: v })); bad.push(M({ side: 'left' }), M({ exact: [20, 14] }), Q({ at: [1, 12] }), Q({ size: [1, 1] }), Q({ size: [40, 8] }), written({ shelf: null }), written({ shelf: 'left' }), T({ exact: null }), T({ exact: '1,2' }), T({ exact: { 0: 1, 1: 2, length: 2 } }), written({ windows: Array(PANES + 1).fill(Q().windows[0]) }));
  bad.push(written({ things: Array(30).fill(chair), more: Array(31).fill(M().more[0]) }), JSON.stringify(T()).replace('"turn":1', '"turn":1,"exact":[1e999,1]'));
  for (const o of bad) { assert.equal(readRoom(o), null, JSON.stringify(o).slice(0, 200)); assert.equal(known(o), false); }
  const zero = readRoom(JSON.stringify(T()).replace('"turn":1', '"turn":-0,"exact":[-0,-0,-0]')); assert.ok(!Object.is(zero.things[0].at[0], -0) && !Object.is(zero.things[0].deg, -0)); assert.equal(bytes(readRoom(bytes(zero))), bytes(zero));
  const proto = readRoom(JSON.stringify(T({ exact: [20, 14, 30] })).replace('"is":"armchair"', '"is":"armchair","__proto__":{"size":"xl"}')); assert.equal(proto.things[0].size, undefined); assert.equal({}.size, undefined);
  assert.deepEqual(readRoom(T({ exact: [20.123456, 14.987654, 30] })).things[0].at, [20.12, 14.99]);
});
test('what a newer version put there isn’t saved over', () => {
  const full = written({ things: [{ ...chair, exact: [20, 14, 30] }], wall: [{ is: 'poster', at: [9, 14], size: 's' }], more: [{ is: 'persian', exact: [9, 9, 9], size: 'xl' }], windows: [{ is: 'sash', side: 'left', at: [9, 12], size: [6, 8] }], shelf: { side: 'left', exact: [20, 11.7] }, finish: { wall: ['brick', '#a0523c'], needs: 2 } }); assert.ok(known(full)); assert.ok(known(written({ ledge: ['gone'] })), 'a disc that is missing is the server’s doing');
  const change = (f) => { const o = structuredClone(full); f(o); return o; };
  for (const [what, f] of Object.entries({ 'a level above ours': (o) => { o.finish.needs = 3; }, 'no level': (o) => { o.finish.needs = 'x'; }, 'something in the room': (o) => { o.ceiling = 1; }, 'in the sideboard': (o) => { o.board.open = true; }, 'in a thing': (o) => { o.things[0].glow = 1; }, 'in a picture': (o) => { o.wall[0].tilt = 3; }, 'in what is beside': (o) => { o.more[0].fold = 1; }, 'in a window': (o) => { o.windows[0].blind = 1; }, 'in the shelf': (o) => { o.shelf.long = 1; }, 'in the finish': (o) => { o.finish.ceiling = ['x', '#ffffff']; }, 'a kind of wall': (o) => { o.finish.wall[0] = 'gold'; }, 'a piece': (o) => { o.more[0].is = 'throne'; }, 'a window': (o) => { o.windows[0].is = 'oriel'; } })) assert.equal(known(change(f)), false, what);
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
  let none = 0, tries = 0; for (let i = 0; i < 60; i++) {
    const d = dice(5 + i * 991), room = furnished(d, MOST, { ledge: ids.slice(0, d.int(25)) }), all = [...room.things, room.board, ...room.windows ?? []];
    for (let k = 0; k < 12; k++) {
      const t = d.chance(0.6) ? d.pick(all) : anything(d), side = t.side && d.pick(Object.keys(LONG)), to = { at: side ? [d.up(LONG[side]), d.up(25)] : [d.up(W), d.up(D)], ...(side ? { side } : { deg: d.int(360) }) }, far = 5, at = nearest(room, t, to, far), most = at ? off(at, to.at) : far; tries++;
      if (at) { assert.equal(trouble(room, t, { ...to, at }), null, `${i}.${k} ${t.is}`); assert.ok(most <= far + 0.02); assert.ok(at.every((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)); } else none++;
      for (let n = 0; n < 60; n++) { const r = Math.sqrt(d.up(1)) * (most - 0.27), a = d.up(7), p = [to.at[0] + r * Math.cos(a), to.at[1] + r * Math.sin(a)]; if (r > 0 && p[0] >= 0 && p[1] >= 0 && p[0] <= (side ? LONG[side] : W) && p[1] <= (side ? 25 : D)) assert.ok(trouble(room, t, { ...to, at: p }), `${i}.${k} ${t.is}: ${p} is nearer to ${to.at} than ${at}`); }
    }
  }
  assert.ok(none > 5 && none < tries / 2, `${none} of ${tries} without a place`);
});
test('against each other: round, oblong and turned', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 25] } }), piece('armchair', [8, 12], 30)), [w, d] = PIECES.armchair.size, a = Math.PI / 6;
  for (const along of [-0.5, 0, 0.5]) { const side = [8 + (d / 2) * Math.sin(a) + along * Math.cos(a), 12 + (d / 2) * Math.cos(a) - along * Math.sin(a)], t = piece('cushion', side), at = nearest(room, t, t), r = sizeOf(t)[0] / 2; assert.ok(PIECES.cushion.round); assert.ok(Math.abs(off(at, side) - r) < 0.02, `it touches the front of the chair: ${off(at, side)}, ${r}`); assert.equal(trouble(room, t, { at }), null); }
  const beside = piece('armchair', [8 + w * Math.cos(a), 12 - w * Math.sin(a)], 30); assert.equal(trouble(room, beside), null, 'side by side'); assert.match(trouble(room, beside, { at: [8 + (w - 0.2) * Math.cos(a), 12 - (w - 0.2) * Math.sin(a)] }), /armchair is in the way/); assert.match(trouble(room, piece('armchair', [16, 24])), /sideboard is in the way/);
});
test('the sideboard stands anywhere, and the player and the rack keep their places on it', () => {
  for (const deg of [0, 45, 90, 137, 180, 270]) {
    const room = empty({ board: { ...away, deg } }), a = deg * Math.PI / 180, on = (u, v = 0) => [16.25 + u * Math.cos(a) + v * Math.sin(a), 13.75 - u * Math.sin(a) + v * Math.cos(a)], lamp = piece('tablelamp', on(5.35)); assert.equal(trouble(room, room.board), null); assert.equal(trouble(room, lamp), null); assert.equal(standing(room, lamp).of, room.board);
    assert.match(trouble(room, lamp, { at: on(0) }), /player is in the way/); assert.match(trouble(room, lamp, { at: on(-5.6) }), /records are in the way/); const at = nearest(room, lamp, { at: on(1) }); assert.equal(standing(room, { ...lamp, at }).of, room.board, `at ${deg}°`); assert.ok(off(at, on(2.3 + sizeOf(lamp)[0] / 2, 0)) < 0.02, `${at}`);
    into(room, lamp); carry(room, room.board, { at: [10, 14], deg: 90 }); assert.ok(off(lamp.at, [10, 14 - 5.35]) < 0.01, `${lamp.at}`); assert.deepEqual(riders(room, room.board), [lamp]);
  }
});
test('several things on one table, over its edge by a quarter', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 3] } }), piece('lowtable', [16, 16])), table = room.things[0], [w] = sizeOf(table), t = piece('teaset', [16, 16]), [tw] = sizeOf(t), edge = PIECES.lowtable.round ? null : 16 + w / 2 - tw / 4;
  if (edge) { assert.equal(trouble(room, t, { at: [edge - 0.01, 16] }), null); assert.match(trouble(room, t, { at: [edge + 0.1, 16] }), /doesn’t fit on the/); }
  let n = 0; for (let i = 0; i < 30; i++) { const s = piece('tablelamp', [16, 16]), at = nearest(room, s, s, 4); if (at && standing(room, { ...s, at }).of === table) { s.at = at; into(room, s); n++; } else break; } assert.ok(n > 1 && n <= ON_TOP, `${n} lamps`); assert.equal(firstTrouble(room), null); assert.equal(riders(room, table).length, n);
  const was = room.things.slice(1).map((o) => off(o.at, table.at)); carry(room, table, { at: [12, 18], deg: 77 }); assert.deepEqual(room.things.slice(1).map((o) => off(o.at, table.at).toFixed(6)), was.map((v) => v.toFixed(6))); assert.ok(LAMPS > 0);
});
test('on the walls: windows, pictures and records keep out of each other’s way', () => {
  const room = empty({ windows: [{ is: 'sash', side: 'left', at: [10, 12], size: [6, 8] }], ledge: ids.slice(0, 9) }), t = hung('poster', 'left', [10, 12]), [w, h] = sizeOf(t); assert.equal(windowsOf(room)[0].side, 'left'); assert.match(trouble(room, t), /window/); assert.equal(trouble(room, t, { side: 'right' }), null); assert.match(trouble(room, t, { side: 'right', at: [0.2, 12] }), /doesn’t fit on the wall/);
  const at = nearest(room, t, t, 20); assert.equal(trouble(room, t, { at }), null); assert.ok(Math.abs(Math.abs(at[0] - 10) - (3.4 + w / 2)) < 0.02 || Math.abs(Math.abs(at[1] - 12) - (4.3 + h / 2)) < 0.02, `${at}`);
  const { side, at: hook } = shelfOf(room); assert.equal(side, 'back'); assert.match(trouble(room, hung('poster', 'back', [hook[0], 13])), /records are in the way/); assert.match(trouble(room, room.windows[0], { side: 'back', at: [hook[0], 14] }), /records are in the way/);
  room.shelf = { side: 'right', at: [14, 11.7] }; assert.equal(trouble(room, hung('poster', 'back', [hook[0], 13])), null); assert.match(trouble(room, hung('poster', 'right', [14, 13])), /records are in the way/); assert.match(trouble(room, { is: 'round', side: 'left', at: [10, 12], size: [3, 3] }), /other window/);
  for (const s of Object.keys(LONG)) { const p = onWall(s, [LONG[s] / 2, 9], 0); assert.ok(Math.abs(Math.abs(p.x) - (s === 'back' ? 0 : W / 2)) < 1e-9 && Math.abs(p.z - (s === 'back' ? -D / 2 : 0)) < 1e-9, s); }
});
test(`rugs have sizes and lie on each other, ${DEEP} deep`, () => {
  assert.deepEqual(Object.values(SIZES), [0.7, 1, 1.4, 1.75]); const rug = (at, more) => piece('persian', at, 0, more); assert.deepEqual(sizeOf(rug([9, 9], { size: 's' })), PIECES.persian.size.map((v) => v * 0.7)); assert.deepEqual(sizesOf('armchair'), ['m']);
  const room = into(empty(), rug([14, 14]), rug([15, 14]), rug([16, 14])); assert.equal(firstTrouble(room), null); assert.deepEqual(room.things.map((t) => standing(room, t).under), [0, 1, 2]); assert.match(trouble(room, rug([15, 15])), /Only 3 rugs/); assert.equal(nearest(room, rug([15, 15]), {}, 20), null, 'there is no place for a fourth of that size'); const small = rug([15, 15], { size: 's' }), at = nearest(room, small, {}, 20); assert.equal(trouble(room, small, { at }), null);
});
test('what one could catch on: edges and middles', () => {
  const room = into(empty({ board: { ...away, at: [16.25, 25] } }), piece('armchair', [8, 6])), t = piece('armchair', [20, 6]), [xs, zs] = lines(room, t), [w, d] = PIECES.armchair.size, has = (all, v, how) => assert.ok(all.some((l) => Math.abs(l.at - v) < 1e-9 && l.how === how), `${v} ${how}`); has(xs, w / 2, 'edge'); has(xs, W / 2, 'middle'); has(xs, 8, 'middle'); has(xs, 8 + w, 'edge'); has(zs, d / 2, 'edge'); has(zs, 6, 'middle');
});
