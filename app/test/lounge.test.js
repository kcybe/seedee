// How a lounge is written down, the furnished rooms, and what every piece has to keep to. Nothing is drawn here.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { LAMPS, LEDGE, MOST, firstTrouble, lampsIn, readRoom, standing, trouble, writeRoom, known } from '../src/lounge/doc.js'; import { PLACES } from '../src/lounge/grid.js'; import { cellAt, findCell, firstWrong, hookAt, indoors, wrong, put, rest } from '../src/lounge/steps.js';
import { Box3 } from 'three'; import { FLOORS, WALLS } from '../src/lounge/finishes.js'; import { KINDS, PIECES, build, shapeOf } from '../src/lounge/pieces.js'; import { stock } from '../src/lounge/records.js'; import { ROOMS, begin } from '../src/lounge/rooms.js'; import { SHELLS } from '../src/lounge/shells.js'; import { whenScanned } from '../src/lounge/stuff.js'; import { isColour, tintFor } from '../src/lounge/tints.js'; import { readLook } from '../src/lib/looks.ts';

const DISCS = Array.from({ length: 30 }, (_, i) => ({ id: `disc-${i}`, title: `Record ${i}`, artist: 'Nobody', theme: {} })), ids = DISCS.map((d) => d.id); stock(DISCS, () => {});
const room = (more = {}) => ({ v: 1, look: SHELLS.studio.look, shell: 'studio', board: { place: 'left', tint: Object.keys(PIECES.sideboard.tints)[0] }, things: [], wall: [], ledge: [], ...more }), chair = { is: 'armchair', at: [9, 6], turn: 1, tint: 'cognac' }, again = (o) => writeRoom(readRoom(o));
const own = (o, k) => Object.hasOwn(o, k), on = (is, cell, deg = 0) => ({ is, at: cell.map((v) => v * 2.5), deg, cell }); // as the app has something that is on a cell

test('a room comes back as it was written', () => {
  for (const name of Object.keys(ROOMS)) { const a = again(begin(name, ids)); assert.ok(a, name); assert.deepEqual(again(JSON.stringify(a)), a, name); }
  const a = again(room({ things: [chair], wall: [{ is: 'frame', at: [20, 15], tint: '#123456', disc: 'disc-3' }], ledge: ['disc-1', 'disc-2'], finish: { wall: ['brick', '#a0523c'], floor: ['checks', '#1f1f22'] } }));
  assert.deepEqual([a.things.length, a.wall[0].disc, a.ledge, a.finish], [1, 'disc-3', ['disc-1', 'disc-2'], { wall: ['brick', '#a0523c'], floor: ['checks', '#1f1f22'] }]); assert.deepEqual(again(JSON.stringify(a)), a);
});
test('what is no room is refused', () => {
  for (const bad of [null, undefined, 1, 'x', '{', '[]', '"x"', [], {}, room({ v: 2 }), room({ shell: ['studio'] }), room({ look: null }), room({ things: {} }), room({ wall: 'x' }), room({ ledge: null }), JSON.stringify(room({ ledge: ['x'.repeat(20000)] }))]) { assert.equal(readRoom(bad), null, JSON.stringify(bad)?.slice(0, 120)); assert.equal(known(bad), false); }
});
test('one thing that isn’t as it should be is left out, and takes nothing along', () => {
  const lamp = { is: 'floorlamp', at: [2, 8], turn: 0, tint: 'brass' }, first = room({ things: [lamp] }), kept = (o, n, what) => { const a = again(o); assert.ok(a, what); assert.equal(a.things.length + a.wall.length, n, what); assert.equal(known(o), false, what); return a; }; lamp.tint = tintFor(PIECES.floorlamp); assert.ok(known(first));
  for (const at of [[14, 0], [-1, 0], [0, 12], [0.5, 1], ['1', 1], [1], [1, 1, 1], null, 'ab', { 0: 1, 1: 1, length: 2 }, [NaN, 1], [1e9, 1]]) assert.equal(kept(room({ things: [{ ...chair, at }, lamp] }), 1, `at ${JSON.stringify(at)}`).things[0].is, 'floorlamp');
  for (const turn of [8, -1, 0.5, '1', NaN, null]) kept(room({ things: [{ ...chair, turn }, lamp] }), 1, `turn ${turn}`); kept(room({ things: [lamp], wall: [{ is: 'poster', at: [33, 3] }] }), 1);
  kept(room({ things: Array(MOST + 1).fill(chair) }), MOST); kept(room({ things: Array(MOST).fill(chair), wall: [{ is: 'poster', at: [9, 9] }] }), MOST); assert.equal(kept(room({ things: [lamp], ledge: ids.slice(0, LEDGE + 1) }), 1).ledge.length, LEDGE);
  for (const [k, v] of [['shell', 'cellar'], ['shell', '__proto__'], ['shell', 'constructor'], ['look', 'no such look']]) { const a = kept(room({ things: [lamp], [k]: v }), 1, `${k} ${v}`); assert.ok(own(SHELLS, a.shell) && readLook(a.look), 'and there is another light, or look, for it'); }
});
test('what isn’t known is left out, and the rest stays', () => {
  const a = again(room({ things: [chair, { is: 'throne', at: [1, 1] }, { is: '__proto__', at: [1, 1] }, { is: 'constructor', at: [1, 1] }, null, 7, { is: 'poster', at: [3, 3] }, { is: 'sideboard', at: [3, 3] }], wall: [{ ...chair }, { is: 'poster', at: [9, 14], tint: 'none' }, { is: 'frame', at: [20, 14], disc: { id: 1 } }], ledge: ['disc-1', 'disc-1', 'gone', 4, '__proto__'], board: { place: 'attic', tint: 'plaid' }, extra: 'x' }));
  assert.deepEqual(a.things.map((t) => t.is), ['armchair']); assert.deepEqual(a.wall.map((t) => t.is), ['poster', 'frame']); assert.equal(a.wall[1].disc, null); assert.deepEqual(a.ledge, ['disc-1']);
  assert.ok(SHELLS.studio.places.includes(a.board.place)); assert.ok(a.board.tint in PIECES.sideboard.tints); assert.ok(a.wall[0].tint in PIECES.poster.tints); assert.ok(!('extra' in a));
  assert.deepEqual(Object.keys(again(room({ things: [{ ...chair, onclick: 'x' }] })).things[0]).sort(), ['at', 'is', 'tint', 'turn']);
});
test('walls and floors: only kinds there are, and only colours', () => {
  const of = (finish) => readRoom(room({ finish })).finish;
  for (const none of [undefined, null, 'brick', [], { wall: 'brick' }, { wall: ['gold', '#ffffff'] }, { wall: ['__proto__', '#ffffff'] }, { wall: [['brick'], '#ffffff'] }, { ceiling: ['brick', '#ffffff'] }]) assert.equal(of(none), undefined);
  assert.deepEqual(of({ wall: ['brick', 'red;}'], floor: ['mud', '#000000'] }), { wall: ['brick', WALLS.brick[1]] });
  for (const kinds of [WALLS, FLOORS]) for (const [name, colour] of Object.values(kinds)) assert.ok(name && isColour(colour), name);
});

test('every furnished room can be read, is complete, and nothing in it stands in something else', () => {
  assert.ok('empty' in ROOMS);
  for (const [k, r] of Object.entries(ROOMS)) {
    const a = readRoom(begin(k, ids)), w = writeRoom(a); assert.ok(r.name && r.line, `${k}: a name and a line`); assert.equal(w.things.length, r.room.things.length, `${k}: things in it are unknown`); assert.equal(w.wall.length, r.room.wall.length, `${k}: on the wall`);
    const f = firstTrouble(a) ?? firstWrong(a); assert.equal(f, null, f && `${k}: ${f[0].is} at ${f[0].at}: ${f[1]}`); assert.ok(lampsIn(a) <= LAMPS, `${k}: lamps`);
    for (const t of [...r.room.things, ...r.room.wall]) assert.equal(tintFor(PIECES[t.is], t.tint), t.tint ?? tintFor(PIECES[t.is]), `${k}: the colour of ${t.is}`);
    assert.ok(readRoom(begin(k, [])), `${k}: for somebody without records`);
  }
});
test('no two pieces go by the same key or the same name', async () => {
  const keys = []; for (const family of ['first', 'classic', 'modern', 'loud', 'toys']) keys.push(...Object.keys((await import(`../src/lounge/pieces/${family}.js`)).PIECES)); const names = keys.map((k) => PIECES[k].name), twice = (all) => all.filter((x, i) => all.indexOf(x) !== i);
  assert.deepEqual(twice(keys), [], 'the later one would take the place of the earlier'); assert.deepEqual(twice(names), []);
});
test('each kind of light has places for the sideboard, and one can move from any to any other', () => {
  for (const [k, S] of Object.entries(SHELLS)) { assert.ok(S.name && S.places.length && S.places.every((p) => p in PLACES), k); assert.ok(isColour(S.wall), k); assert.ok(readRoom(room({ shell: k, look: S.look })), k); }
});
test('things keep out of walls and of each other', () => {
  const d = readRoom(room({ things: [chair, { is: 'sidetable', at: [4, 7], turn: 0 }] })), small = on('cushion', [9, 6]), at = findCell(d, small); assert.ok(at); assert.equal(wrong(d, on('cushion', at)), null); assert.match(wrong(d, on('armchair', [9, 6], 45)), /armchair is in the way/); assert.match(wrong(d, on('armchair', [0, 6], 45)), /wall/);
  assert.equal(standing(d, on('tablelamp', [4, 7])).y, PIECES.sidetable.top, 'a lamp stands on the table');
  const lamp = on('tablelamp', [4, 6]), table = on('sidetable', [4, 6]), e = readRoom(room()); e.things.push(lamp, table); put(e, table, [4, 7]); assert.deepEqual(lamp.at, table.at, 'it is taken along'); lamp.cell = [4, 8]; e.things.pop(); rest(e); assert.deepEqual(lamp.at, [10, 20], 'and is where it would be without the table when that is gone');
  for (const x of [0, 4, 13]) for (const y of [0, 6, 11]) for (let turn = 0; turn < 8; turn++) { const n = indoors(on('armchair', [x, y], turn * 45), [x, y]); assert.ok(readRoom(room({ things: [{ ...chair, turn, at: n }] })), `${n}`); assert.notEqual(wrong({ ...d, things: [] }, on('armchair', n, turn * 45)), 'The wall is in the way'); }
  assert.deepEqual(indoors(on('armchair', [7, 6], 45), [7, 6]), [7, 6]); assert.deepEqual(cellAt(-99, 99), [0, 11]); assert.deepEqual(hookAt(99, -9), [32, 0]);
});

// Triangles and materials a piece may have: big soft ones, other big ones, small ones (that stand on tables). Two of the first pieces are a little over; they may not get heavier. The figure of Seedee has round eyes and a disc, and is looked at from close by.
const OVER = { floorlamp: [6000, 6], monstera: [6032, 5], figure: [4000, 5] };
const limits = (is, d) => OVER[is] ?? [d.tops ? 3000 : d.kind === 'seat' ? 14000 : 6000, 5];
for (const [is, d] of Object.entries(PIECES)) test(`the piece ${is}`, (c) => {
  assert.match(is, /^[a-z][a-z0-9]*$/); assert.ok(d.name && d.name.length < 28, 'a name'); assert.ok(d.kind in KINDS || d.fixed, 'its kind'); assert.ok(!!d.floor !== !!d.wall, 'on the floor or on a wall'); assert.ok(d.size?.length === 2 && d.size.every((v) => v > 0 && v < 33), 'its size');
  assert.ok(Object.keys(d.tints).length, 'tints'); for (const [k, [name, c]] of Object.entries(d.tints)) { assert.match(k, /^[a-z][a-z0-9]*$/i); assert.ok(name && isColour(c), `the tint ${k}`); }
  if (d.floor && !d.lies) assert.ok(d.high > 0 || d.hangs > 0, 'how high it is'); if (d.lamp && d.lamp.power !== undefined) assert.ok(d.lamp.power > 0);
  const t = performance.now(), shape = shapeOf(is), ms = performance.now() - t; let tris = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const [slot, g] of Object.entries(shape)) { assert.ok(g.index, `${slot} has an index`); tris += g.index.count / 3; g.computeBoundingBox(); for (const [i, k] of ['x', 'y', 'z'].entries()) { lo[i] = Math.min(lo[i], g.boundingBox.min[k]); hi[i] = Math.max(hi[i], g.boundingBox.max[k]); } }
  const [most, many] = limits(is, d); assert.ok([...lo, ...hi].every(Number.isFinite), 'its shape has no holes in the numbers'); assert.ok(tris <= most, `${tris} triangles, ${most} at most`); assert.ok(Object.keys(shape).length <= many, `${Object.keys(shape).length} materials`);
  if (d.floor && !d.hangs) assert.ok(lo[1] > -0.6, `it reaches ${lo[1].toFixed(2)} into the floor`); if (ms > 40) c.diagnostic(`${is} took ${ms.toFixed(0)} ms to build`);
});

const TABLES = Object.entries(PIECES).filter(([, d]) => d.top && !d.fixed), SMALL = Object.entries(PIECES).filter(([, d]) => d.tops), bounds = (is) => Object.values(shapeOf(is)).reduce((b, g) => { g.computeBoundingBox(); return b.union(g.boundingBox); }, new Box3());
test('whatever stands on tables finds room on every one of them, and on the sideboard', () => {
  assert.ok(TABLES.length > 5 && SMALL.length > 20); const at = [7, 6], of = (...things) => { const r = readRoom(room({ things })), t = r.things.at(-1); return [r, t, wrong(r, t) ?? trouble(r, t)]; }; // by the old rules and by those of now
  for (const [is, d] of SMALL) {
    const [r, t, why] = of({ is, at: [5, 1], turn: 0, tint: tintFor(d) }), on = standing(r, t); assert.equal(on.of, r.board, is); assert.equal(on.y, PIECES.sideboard.top); assert.equal(why, null, is);
    for (const [table, T] of TABLES) for (let turn = 0; turn < 8; turn++) { const [r, u, why] = of({ is: table, at: [...at], turn: 0 }, { is, at: [...at], turn }), s = standing(r, u); assert.deepEqual([s.of, s.y], [r.things[0], T.top], `${is} on ${table}`); assert.equal(why, null, `${is} on ${table}`); }
  }
});
test('a toy is as small as it says, stands on its table, and is little beside the player, which is two units wide', () => {
  const toys = SMALL.filter(([, d]) => d.kind === 'toy'), least = Math.min(PIECES.sideboard.size[1], ...TABLES.map(([, d]) => Math.min(...d.size))); assert.ok(toys.length >= 14); assert.equal(Object.values(PIECES).filter((d) => d.kind === 'toy').length, toys.length, 'all of them stand on tables');
  for (const [is, d] of toys) {
    const { min, max } = bounds(is), [w, l] = d.size, wide = 2 * Math.max(-min.x, max.x), long = 2 * Math.max(-min.z, max.z); assert.ok(Math.abs(min.y) < 0.03, `${is} stands ${min.y.toFixed(3)} over the table`); assert.ok(Math.abs(max.y - d.high) < 0.06, `${is} is ${max.y.toFixed(2)} high`); assert.ok(d.high <= 1.6, `${is} is too high beside a case, which is 1.2`);
    if (d.round) assert.ok(Math.abs(Math.max(wide, long) - w) < 0.06, `${is} is ${Math.max(wide, long).toFixed(2)} across`); else assert.ok(Math.abs(wide - w) < 0.06 && Math.abs(long - l) < 0.06, `${is} is ${wide.toFixed(2)} by ${long.toFixed(2)}`);
    assert.ok(Math.max(w, l) <= 1.35 && Math.max(w, l, d.high) >= 0.85 && (d.round ? w : Math.hypot(w, l)) < least / 2, `${is} is ${w} by ${l} by ${d.high}`);
  }
});
test('calendars all show today, also those that hung there before midnight, and wake a resting room once a day for it', (t) => {
  let said = [], woken = 0; const pen = new Proxy({}, { get: (o, k) => (k === 'fillText' ? (text) => said.push(text) : () => {}), set: () => true }), had = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { whenScanned(() => {}); if (had) globalThis.document = had; else delete globalThis.document; }); whenScanned(() => { woken++; });
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(2026, 1, 28, 23, 58) }); const minutes = (n) => t.mock.timers.tick(n * 60000), hang = () => build('calendar', 'oak');
  const print = (o) => o.children.find((m) => m.name === 'print').material, sheet = (o) => { const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; print(o).onBeforeCompile(s); return s.uniforms.uPrint.value; }, drawn = (o) => { said = []; print(o).onBeforeRender(); return said.join(' '); };
  const a = hang(), map = sheet(a), { version } = map; let gone = 0; map.addEventListener('dispose', () => { gone++; }); assert.equal(said.join(' '), '2 8 February'); assert.equal(drawn(a), '', 'it is written once a day');
  minutes(1); assert.equal(woken, 0); minutes(2); assert.equal(woken, 1, 'after midnight the room is drawn again'); assert.equal(drawn(a), '0 1 March'); assert.ok(map.version > version, 'and the graphics card gets the new sheet');
  const b = hang(); assert.equal(sheet(b), map); assert.equal(sheet(a), map, 'both show the same sheet'); assert.equal(gone, 0, 'which nobody has thrown away'); assert.equal(drawn(b), '');
  minutes(24 * 60 - 5); assert.equal(woken, 1); minutes(5); assert.equal(woken, 2, 'once a day, however many there are');
  a.userData.dispose(); minutes(24 * 60); assert.equal(woken, 3); b.userData.dispose(); minutes(3 * 24 * 60); assert.equal(woken, 3, 'without a calendar nothing is waited for');
  const c = hang(); assert.equal(sheet(c), map); assert.equal(said.join(' '), '0 6 March', 'a room that is opened days later'); c.userData.dispose();
});
test('everything one can choose for a room has its small picture', () => {
  const there = fs.readdirSync(new URL('../src/lounge/small/', import.meta.url)).sort(); assert.deepEqual(there, [...Object.keys(PIECES).filter((is) => !PIECES[is].fixed), ...Object.entries({ room: ROOMS, light: SHELLS, wall: WALLS, floor: FLOORS }).flatMap(([of, all]) => Object.keys(all).map((k) => `${of}-${k}`))].map((n) => `${n}.webp`).sort());
});
