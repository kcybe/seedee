// How things are moved, with a made up eye for the camera: from a place in a picture to a place in the room. Nothing is drawn here, and there is no page.
import test from 'node:test'; import assert from 'node:assert/strict';
import { LONG, carry, lines, nearest, readRoom, riders, shelfOf, sizeOf, standing, trouble, writeRoom, known } from '../src/lounge/doc.js';
import { FEEL, Hold, angleAt, eighth, footOf, marks, nudge, pointOf, pull, pullTurn, turnTo, whereIs } from '../src/lounge/moving.js';
import { PIECES } from '../src/lounge/pieces.js'; import { ROOMS, begin } from '../src/lounge/rooms.js'; import { SHELLS } from '../src/lounge/shells.js'; import { dice, furnished } from './freely.js'; import { bare } from '../src/lounge/places.js'; import { GLASS, SILL, WINDOWS } from '../src/lounge/windows.js';

const W = 32.5, D = 27.5, H = 25, off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), first = (is) => Object.keys(PIECES[is].tints)[0];
const empty = (more = {}) => ({ ...readRoom({ v: 1, look: SHELLS.studio.look, shell: 'studio', board: { is: 'sideboard', place: 'left', tint: 'oak' }, things: [], wall: [], ledge: [] }), ...more }), away = (deg = 0) => ({ is: 'sideboard', at: [16.25, 13.75], deg, tint: 'oak' });
const piece = (is, at, deg = 0, more = {}) => ({ is, at, deg, tint: first(is), ...more }), hung = (is, side, at, more = {}) => ({ is, side, at, tint: first(is), ...more }), into = (room, ...things) => { room.things.push(...things); return room; };
const floors = Object.keys(PIECES).filter((is) => PIECES[is].floor && !PIECES[is].fixed), stands = floors.filter((is) => !PIECES[is].hangs);
// Looks at the room from the front, a little from above and from one side, as World.see does, in a picture of w by h.
function eyeOf(w = 1280, h = 640, { az = 4, el = 11, wide = 22 } = {}) {
  const A = az * Math.PI / 180, E = el * Math.PI / 180, tan = 0.425, far = wide / tan, at = [W / 2, 7, D / 2 - 3], o = [at[0] + far * Math.sin(A) * Math.cos(E), at[1] + far * Math.sin(E), at[2] + far * Math.cos(A) * Math.cos(E)];
  const f = at.map((v, i) => (v - o[i]) / far), r = [-f[2], 0, f[0]].map((v) => v / Math.hypot(f[2], f[0])), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = h / tan, dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
  return { w, h, ray: (x, y) => [o, f.map((v, i) => v + r[i] * (x - w / 2) / k + u[i] * (h / 2 - y) / k)], spot: (p) => { const q = p.map((v, i) => v - o[i]), d = dot(q, f); return [w / 2 + k * dot(q, r) / d, h / 2 - k * dot(q, u) / d]; } };
}
const EYES = [eyeOf(), eyeOf(390, 460, { az: -3, el: 13 })];
// Takes a thing where it stands and leads it over these points of the picture, with a finger as far below them as it has to be. It is carried along, as in the app.
function drag(room, t, eye, way, { steps = 6, each, ...how } = {}) {
  const from = eye.spot(footOf(room, t)), hold = new Hold(room, t, eye, from, how); let [x, y] = from, got = null; if (hold.above) hold.to(x + 60, y); // it has to go a little before all of that shows
  for (const [X, up] of way) { const Y = up + hold.above; for (let i = 1; i <= steps; i++) { got = hold.to(x + (X - x) * i / steps, y + (Y - y) * i / steps, how); if (got) { carry(room, t, got, hold.on); each?.(got, hold, [x + (X - x) * i / steps, y + (Y - y) * i / steps]); } } x = X; y = Y; }
  const end = hold.drop(); if (end) carry(room, t, end, hold.on); return { got, hold };
}
const boxOf = (room, t, to = {}) => { const [x, z] = lines(room, t, { at: t.at, ...to }); return [x[0].at, x[2].at, z[0].at, z[2].at]; };

test('a line catches, and no place beside it is lost', () => {
  const all = [{ at: 3 }, { at: 3.9 }, { at: 9 }, { at: 9 }], r = 0.5; let last = null; for (let v = 0; v <= 14; v += 0.001) { const [n] = pull(v, all, r); assert.ok(last === null || (n >= last - 1e-9 && n - last < 0.0021), `it jumps at ${v}`); assert.ok(Math.abs(n - v) <= r + 1e-9); last = n; }
  assert.equal(pull(9.49, all, r)[0], 9); assert.equal(pull(9.49, all, r)[1].length, 2, 'both lines that are there'); assert.equal(pull(3.2, all, r)[0], 3, 'between two that are close each has its half'); assert.ok(Math.abs(pull(3.45, all, r)[0] - 3.45) < 1e-9); assert.deepEqual(pull(5, [], r), [5, []]);
  assert.equal(pullTurn(48), 45); assert.equal(pullTurn(-3), 0); assert.equal(pullTurn(359), 0); assert.equal(pullTurn(60), 60); const seen = new Set(); for (let v = 0; v < 360; v += 0.1) seen.add(pullTurn(v)); assert.equal(seen.size, 360, 'every degree can be had');
});

test('flush with every wall and into every corner, with a mouse, a finger, a tap and with arrows', () => {
  const room = empty(); let n = 0;
  for (const is of stands) for (const deg of [0, 30, 45, 90]) {
    const t = piece(is, [16, 13], deg); room.things = [t]; const [x0, x1, z0, z1] = boxOf(room, t);
    for (const [i, eye] of EYES.entries()) for (const [X, Z] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      room.board = { ...room.board, at: [X > 0 ? 2.5 : 30, 13.75], deg: 90 }; // on the other side
      // beyond the wall, as somebody does who pushes a thing against it
      t.at = [16, 13]; const to = [X < 0 ? x0 - 0.6 : X ? x1 + 0.6 : 16, Z < 0 ? z0 - 0.6 : Z ? z1 + 0.6 : 13], goal = eye.spot(pointOf({ at: to })), say = `${is} at ${deg}, ${i ? 'finger' : 'mouse'} to ${X} ${Z}`;
      const flush = (how) => { if (X) assert.ok(Math.abs(t.at[0] - (X < 0 ? x0 : x1)) <= 0.01, `${say}, ${how}: ${t.at} in ${[x0, x1]}`); if (Z) assert.ok(Math.abs(t.at[1] - (Z < 0 ? z0 : z1)) <= 0.01, `${say}, ${how}: ${t.at} in ${[z0, z1]}`); assert.equal(trouble(room, t), null); n++; };
      drag(room, t, eye, [goal], { finger: !!i, steps: 5 }); flush('dragged');
      t.at = [16, 13]; const tap = new Hold(room, t, eye, goal, { finger: !!i, off: [0, 0] }), got = tap.to(...goal); assert.ok(!got.bad); carry(room, t, got, tap.on); flush('tapped');
      if (i || !X === !Z) continue; t.at = nearest(room, t, { at: [16, 13] }, 20); for (let k = 0; k < 80; k++) { const s = nudge(room, t, [X * 0.5, Z * 0.5]); if (!s.went) break; t.at = s.at; } flush('with arrows');
    }
  }
  assert.ok(n > 3000, `${n}`);
});

test('wherever one drags, it ends where it may be, and as near to the pointer as it can', () => {
  const d = dice(71); let n = 0, felt = 0; const names = Object.keys(ROOMS);
  for (let k = 0; k < 260; k++) {
    const room = k % 3 ? readRoom(begin(names[k % names.length], [])) : furnished(d, 30), eye = d.pick(EYES), t = d.chance(0.12) ? room.board : d.pick([...room.things, room.board]), way = Array.from({ length: 3 }, () => [d.up(eye.w), d.up(eye.h)]), free = d.chance(0.5), was = trouble(room, t);
    drag(room, t, eye, way, { free, finger: d.chance(0.4), sides: Object.keys(LONG), each: (got, hold, [x, y]) => {
      assert.ok(got.at.every(Number.isFinite)); if (got.bad) return; const why = trouble(room, t, undefined, hold.on); assert.equal(why, null, `${t.is} at ${t.at}, ${was}`); n++;
      const w = hold.wish(x, y); if (!w) return; /* it points at nothing there, and all stays */ if (!free) { felt += got.on.length; return; } const [lo, hi, up, down] = boxOf(room, t, { side: w.side }), to = [Math.min(hi, Math.max(lo, w.at[0])), Math.min(down, Math.max(up, w.at[1]))], best = nearest(room, t, { ...w, at: to }, 40, hold.on);
      if (best && lo <= hi && up <= down) assert.ok(off(got.at, to) <= off(best, to) + 0.1, `${t.is} is ${off(got.at, to)} from the pointer, and could be ${off(best, to)}`);
    } });
    assert.equal(trouble(room, t), null); assert.ok(known(writeRoom(room)));
  }
  assert.ok(n > 2500 && felt > 200, `${n} places, caught ${felt} times`);
});

test('from every place where it is caught an arrow leads away, and Ctrl keeps it from being caught', () => {
  const sofa = piece('sofa', [16, 5]), rug = piece('persian', [16, 13], 0, { size: 'xl' }), room = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), rug, sofa), t = piece('sidetable', [5, 20]); room.things.push(t); let n = 0;
  const [eye] = EYES, hold = new Hold(room, t, eye, eye.spot(footOf(room, t)));
  for (let x = 1; x < 32; x += 0.7) for (let z = 10; z < 27; z += 0.7) {
    const at = eye.spot([x, 0, z]), got = hold.to(...at); if (got.bad || !got.on.length) continue; t.at = got.at; n++; assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some((w) => { const s = nudge(room, t, w.map((v) => v * 0.5)); return s.went && off(s.at, got.at) > 0.4; }), `stuck at ${got.at}`);
    const free = hold.to(...at, { free: true }); if (free.on.length || (!free.why && off(free.at, [x, z]) > 0.02 && !trouble(room, t, { at: [x, z] }))) assert.fail(`caught at ${free.at} all the same`);
  }
  assert.ok(n > 100);
});

test('it is caught by walls, neighbours and middles', () => {
  const [eye] = EYES, sofa = piece('sofa', [14, 5]), room = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), sofa), t = piece('sidetable', [8, 20]); room.things.push(t);
  const go = (x, z, how) => { t.at = [8, 20]; return drag(room, t, eye, [eye.spot([x, 0, z])], how).got; }, one = 1 / (off(eye.spot([14, 0, 14]), eye.spot([15, 0, 14]))), px = (n) => n * one;
  let got = go(14 + px(7), 16); assert.equal(got.at[0], 14); assert.deepEqual(got.on.map((l) => [l.how, l.of?.is]), [['middle', 'sofa']]); assert.notEqual(go(14 + px(7), 16, { feel: { ...FEEL, mouse: 3 } }).at[0], 14); assert.notEqual(go(14 + px(7), 16, { feel: { ...FEEL, middles: false } }).at[0], 14); assert.notEqual(go(14 + px(7), 16, { free: true }).at[0], 14);
  assert.equal(go(16.25 + px(5), 23).at[0], 16.25, 'the middle of the room'); assert.equal(go(14 + px(17), 16).at[0], Math.round((14 + px(17)) * 100) / 100, 'and beyond that it is where the pointer is');
  const side = sofa.at[0] + (sizeOf(sofa)[0] + sizeOf(t)[0]) / 2; got = go(side + px(6), 7); assert.ok(Math.abs(got.at[0] - side) < 0.011, `${got.at} beside ${side}`); assert.ok(got.on.some((l) => l.how === 'edge' && l.of === sofa));
  // beside something that stands askew
  const turned = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), piece('sofa', [12, 11], 30)), s = piece('sidetable', [24, 22]); turned.things.push(s); const out = (9.2 + 4.6) / 2, a = Math.PI / 6, to = [12 + Math.sin(a) * (out + 0.3), 11 + Math.cos(a) * (out + 0.3)], hold = new Hold(turned, s, eye, eye.spot(footOf(turned, s))); got = hold.to(...eye.spot([to[0], 0, to[1]]));
  assert.ok(got.on.some((l) => l.dir && l.how === 'edge') && got.on.some((l) => l.dir && l.how === 'middle'), 'in the middle before it, and touching'); s.at = got.at; for (const [p, q] of marks(turned, s, got.on)) assert.ok([...p, ...q].every(Number.isFinite));
});

test('what is in the way: it slides, and jumps over once the pointer is past the middle', () => {
  const [eye] = EYES, make = () => { const room = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), piece('sofa', [14, 13])), t = piece('sidetable', [14, 24]); room.things.push(t); return [room, t]; };
  const to = (past, z) => { const [room, t] = make(), { got } = drag(room, t, eye, [eye.spot([14, 0, z])], { steps: 12, feel: { ...FEEL, past } }); return [t.at[1], got]; }, before = 13 + (9.2 + sizeOf(piece('sidetable', [0, 0]))[1]) / 2, behind = 26 - before, near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a}, not ${b}`);
  let [z, got] = to('over', 14); near(z, before); assert.equal(got.why, 'The sofa is in the way'); assert.equal(got.bad, false); near(to('over', 12)[0], behind); assert.equal(to('over', 17.5)[1].why, null, 'too little to speak of');
  near(to('along', 12)[0], before); near(to('along', 3)[0], before); [z, got] = to('through', 11); assert.equal(got.bad, true); assert.ok(off(got.at, [14, 11]) < 0.05); near(z, behind);
  // where there is nothing near it stays where it was, and says why
  const room = empty({ board: away() }), t = piece('sofa', [16, 5]); room.things = [t, piece('chesterfield', [16, 21]), piece('bookcase', [3, 13.75], 90)]; const hold = new Hold(room, t, eye, eye.spot(footOf(room, t)), { feel: { ...FEEL, far: 1 } }), stay = hold.to(...eye.spot([16, 0, 17])); assert.ok(stay.bad && /in the way$/.test(stay.why)); assert.deepEqual(stay.at, [16, 5]);
});

test('something small goes onto the table one points at, and what stands on a table goes along', () => {
  for (const eye of EYES) {
    const table = piece('sidetable', [12, 16]), vase = piece('gramophone', [22, 22]), room = into(empty(), table, vase), top = PIECES.sidetable.top, front = 16 + sizeOf(table)[1] / 2;
    let hold = new Hold(room, vase, eye, eye.spot(footOf(room, vase))); const to = (p) => { const got = hold.to(...eye.spot(p)); carry(room, vase, got, hold.on); return standing(room, vase); };
    assert.equal(to([12, top, 16]).of, table); assert.deepEqual(vase.at, [12, 16], 'in the middle of it'); assert.equal(to([12, top * 0.75, front]).of, table, 'at its edge'); assert.equal(to([12, 0.6, front]).of, undefined); assert.ok(vase.at[1] > front, 'on the floor before it, not behind'); assert.equal(to([12, 0, front + 6]).of, undefined);
    to([12, top, 16]); hold = new Hold(room, table, eye, eye.spot(footOf(room, table))); assert.deepEqual(hold.on, [vase]); const got = hold.to(...eye.spot([25, 0, 20])); carry(room, table, got, hold.on); assert.deepEqual(vase.at, table.at); assert.deepEqual(riders(room, table), [vase]);
    // and on the sideboard, but not where the player is
    hold = new Hold(room, vase, eye, eye.spot(footOf(room, vase))); const { x, z } = { x: room.board.at[0], z: room.board.at[1] }; assert.equal(to([x + 5.5, PIECES.sideboard.top, z]).of, room.board); const s = hold.to(...eye.spot([x, PIECES.sideboard.top, z])); assert.ok(!s.bad && off(s.at, [x, z]) > 2);
  }
});

test('whoever points at a sofa with something small means the floor before it, and past it the floor behind', () => {
  for (const eye of EYES) for (const deg of [0, 30]) {
    const sofa = piece('sofa', [12, 13], deg), vase = piece('gramophone', [16, 24]), room = into(empty(), sofa, vase), to = (p) => { const hold = new Hold(room, vase, eye, eye.spot(footOf(room, vase))); return hold.to(...eye.spot(p)).at; }, front = 13 + sizeOf(sofa)[1] / 2;
    for (const y of [1, 3, 5]) { const at = to([12, y, deg ? 13 : front]); assert.ok(at[1] > 13, `${deg} ${y}: ${at}`); } // the front, the seat and the back
    const [x, z] = to([28, 0, 6]); assert.ok(z < 13 && x > 25, 'what one sees of the floor behind it is meant');
    // and if that floor is hidden by a table, onto the table
    if (deg) continue; const table = piece('lowtable', [12, 23]); room.things.push(table); vase.at = [26, 24]; const hold = new Hold(room, vase, eye, eye.spot(footOf(room, vase))), got = hold.to(...eye.spot([12, 5.5, front])); carry(room, vase, got, hold.on);
    assert.equal(standing(room, vase).of, table); assert.ok(vase.at[1] < 23, `at its far edge: ${vase.at}`);
  }
});

test('on the walls: over the middle of the sofa, beside each other, and from one wall to the next', () => {
  const [eye] = EYES, sofa = piece('sofa', [20, 4.7]), t = hung('frame', 'back', [6, 18]), room = into(empty({ board: { is: 'sideboard', at: [2.7, 13], deg: 90, tint: 'oak' } }), sofa, t), px = 1 / off(eye.spot([20, 14, 0]), eye.spot([21, 14, 0]));
  let { got } = drag(room, t, eye, [eye.spot([20 + 6 * px, 14, 0])]); assert.equal(t.at[0], 20); assert.ok(got.on.some((l) => l.of === sofa)); const [[a, b]] = marks(room, t, got.on.filter((l) => l.of === sofa)); assert.equal(a[0], 20); assert.equal(b[1], 0, 'down to it');
  const two = hung('frame', 'back', [28, 18]); room.things.push(two); drag(room, two, eye, [eye.spot([27, t.at[1] + 5 * px, 0])]); assert.equal(two.at[1], t.at[1], 'as high as its neighbour');
  drag(room, two, eye, [eye.spot([0, 14, 12])]); assert.equal(two.side, 'back', 'only to the walls it may go to'); drag(room, two, eye, [eye.spot([0, 14, 12])], { sides: ['back', 'left'] }); assert.equal(two.side, 'left'); assert.ok(Math.abs(two.at[0] - (D - 12)) < 0.8); assert.equal(trouble(room, two), null); assert.match(whereIs(room, two), /^On the left wall/); assert.match(whereIs(room, t), /^On the back wall, over the sofa/);
  // the shelf of records too, and then it stays there
  room.ledge = ['a', 'b']; const shelf = shelfOf(room), hold = new Hold(room, shelf, eye, eye.spot(footOf(room, shelf)), { sides: Object.keys(LONG) }), s = hold.to(...eye.spot([24, 19, 0])); assert.equal(s.bad, false); carry(room, shelf, s, []); assert.equal(room.shelf, shelf); assert.equal(shelf.side, 'back');
});

test('arrows stop where they touch something, and go past it when pressed again', () => {
  const sofa = piece('sofa', [14, 13]), t = piece('sidetable', [14, 21]), room = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), sofa, t), r = (sizeOf(sofa)[1] + sizeOf(t)[1]) / 2;
  let s = nudge(room, t, [0, -0.5]); assert.deepEqual(s, { at: [14, 20.5], why: null, went: true }); t.at = s.at; s = nudge(room, t, [0, -2.5]); assert.ok(Math.abs(s.at[1] - 13 - r) < 0.011 && s.went && s.why === 'The sofa is in the way', JSON.stringify(s)); t.at = s.at;
  s = nudge(room, t, [0, -0.5]); assert.deepEqual([s.went, s.at], [false, t.at]); s = nudge(room, t, [0, -0.5], { past: true }); assert.ok(s.went && Math.abs(s.at[1] - 13 + r) < 0.011, JSON.stringify(s)); t.at = s.at; t.at = [t.at[0], nudge(room, t, [0, -30]).at[1]]; s = nudge(room, t, [0, -0.5], { past: true }); assert.deepEqual([s.went, s.why], [false, 'The wall is in the way']);
  const vase = piece('gramophone', [14, 26]); room.things.push(vase); t.at = [14, 21]; for (let i = 0; i < 12 && standing(room, vase).of !== t; i++) vase.at = nudge(room, vase, [0, -0.5], { past: true }).at; assert.equal(standing(room, vase).of, t, 'onto a table too');
  const f = hung('frame', 'left', [10, 10]); room.things.push(f); s = nudge(room, f, [0, -0.5]); assert.deepEqual(s.at, [10, 10.5], 'up'); assert.deepEqual(nudge(room, f, [0.5, 0]).at, [10.5, 10]);
});

test('what stands on a table turns with it, and is in nobody’s way but that of others', () => {
  const table = piece('lowtable', [12, 14]), radio = piece('radio', [13.6, 14]), room = into(empty(), table, radio); assert.deepEqual(riders(room, table), [radio]);
  for (const deg of [35, 90, 180]) { const was = [...radio.at], got = turnTo(room, table, deg); assert.deepEqual(got, { at: [12, 14], deg, why: null }, `to ${deg}, and it stays where it is`); carry(room, table, got); assert.notDeepEqual(radio.at, was); assert.deepEqual(riders(room, table), [radio]); assert.equal(trouble(room, table), null); assert.equal(trouble(room, radio), null); }
  assert.ok(off(radio.at, [10.4, 14]) < 0.03, `at the other end: ${radio.at}`);
});

test('held from close by it stays on the sideboard, and so do its steps and turns', () => {
  const there = (only) => { const room = into(empty({ board: { ...away(), at: [14, 6] } }), piece('sidetable', [25, 6]), piece('duck', [20, 6])), t = room.things[1], how = only ? { only: room.board } : {}, on = () => standing(room, t).of; assert.equal(on(), room.board); return { room, t, how, on }; };
  for (const eye of EYES) for (const to of [[25, 6.3, 6], [18, 0, 14], [14, 9, 0]]) {
    const { room, t, how, on } = there(true); drag(room, t, eye, [eye.spot(to)], { ...how, each: () => assert.equal(on(), room.board, `on the way to ${to}`) }); assert.equal(trouble(room, t), null); const free = there(false); drag(free.room, free.t, eye, [eye.spot(to)]); assert.notEqual(free.on(), free.room.board, `else it gets to ${to}`);
  }
  const { room, t, how, on } = there(true); for (let i = 0; i < 40; i++) { const got = nudge(room, t, [0.5, 0], { ...how, past: true }); if (got.went) carry(room, t, got); assert.equal(on(), room.board, `step ${i}`); } const got = turnTo(room, t, 60, how); if (!got.why) carry(room, t, got); assert.equal(on(), room.board);
});

test('a finger holds something small above itself, so that it is seen, and something large where it is', () => {
  const [, eye] = EYES, at = [16, 16], under = (is, finger) => { const room = into(empty(), piece(is, at)), t = room.things[0], from = eye.spot(footOf(room, t)), hold = new Hold(room, t, eye, from, { finger }); const to = [from[0] - 70, from[1] + 10]; carry(room, t, hold.to(...to, { free: true }), hold.on); return to[1] - eye.spot(footOf(room, t))[1]; };
  assert.ok(FEEL.above >= 30, 'as much as a finger covers'); assert.ok(Math.abs(under('stool', true) - FEEL.above) < 1.5, `${under('stool', true)}`); assert.ok(Math.abs(under('stool', false)) < 1.5, 'a mouse covers nothing'); assert.ok(Math.abs(under('sofa', true)) < 1.5, 'and a sofa is larger than a finger');
});

test('turning pushes a thing out of the way a little, and back when it goes on', () => {
  const t = piece('sofa', [16, 4.6]), room = into(empty({ board: { is: 'sideboard', at: [30, 13], deg: 270, tint: 'oak' } }), t), at = [...t.at]; for (let i = 0; i < 8; i++) { const got = eighth(room, t, 1, { at }); assert.equal(got.why, null); assert.equal(got.deg, (45 * (i + 1)) % 360); carry(room, t, got); assert.equal(trouble(room, t), null); } assert.deepEqual(t.at, at);
  carry(room, t, turnTo(room, t, 35)); assert.equal(t.deg, 35); assert.ok(t.at[1] > 4.6); assert.equal(eighth(room, t, 1).deg, 45, 'straight again with the next'); assert.equal(eighth(room, t, -1).deg, 0); room.things = [];
  const rug = piece('tatami', [16, 13.7], 0, { size: 'xl' }); room.things.push(rug); assert.match(turnTo(room, rug, 90).why, /too long to lie that way/); assert.equal(turnTo(room, rug, 90).deg, 0); assert.equal(eighth(room, rug, 1).deg, 180);
  const [eye] = EYES, a = angleAt(room, t, eye, eye.spot([t.at[0] + 3, 0, t.at[1]])), b = angleAt(room, t, eye, eye.spot([t.at[0], 0, t.at[1] - 3])); assert.ok(Math.abs(a) < 0.01 && Math.abs(b - 90) < 0.01, 'to the left, seen from above');
});

test('where something is, in words', () => {
  const sofa = piece('sofa', [14, 4.6]), t = piece('sidetable', [27, 21]), room = into(empty({ board: { is: 'sideboard', at: [30, 14], deg: 270, tint: 'oak' } }), sofa, t), say = (is, at, deg = 0) => { const o = piece(is, at, deg); room.things.push(o); const s = whereIs(room, o); room.things.pop(); return s; };
  assert.equal(whereIs(room, sofa), 'Against the back wall'); assert.equal(say('armchair', [14, 16]), 'In the middle of the room'); assert.equal(say('floorlamp', [30.2, 2.3]), 'In the back right corner'); assert.equal(say('armchair', [4.5, 16], 0), 'Against the left wall'); assert.equal(say('gramophone', [27, 21]), 'On the side table'); assert.equal(say('floorlamp', [22.5, 22]), 'In front, on the right, beside the side table');
});

test('a window is led over all three walls, whatever hangs there, and is never where one can’t be', () => {
  const d = dice(97), names = Object.keys(WINDOWS), sides = Object.keys(LONG); let n = 0, round = 0, level = 0;
  for (let k = 0; k < 120; k++) {
    const room = k % 3 ? readRoom(begin(d.pick(Object.keys(ROOMS)), [])) : furnished(d, 24), is = d.pick(names); room.windows = []; for (let i = 0; i < k % 4; i++) { const o = { is: d.pick(names), side: d.pick(sides), at: [0, 0], size: WINDOWS[names[i]][1].s }, at = nearest(bare(room), o, { at: [d.up(27), d.up(25)] }, 30); if (at) room.windows.push({ ...o, at }); }
    const q = { is, side: 'back', at: [16, 13], size: [...d.pick(Object.values(WINDOWS[is][1]))] }, at = nearest(bare(room), q, {}, 40); if (!at) continue; q.at = at; room.windows.push(q); const soft = bare(room), text = JSON.stringify([room.things, room.shelf]);
    const eye = d.pick(EYES), way = Array.from({ length: 3 }, () => [d.up(eye.w), d.up(eye.h)]), { hold } = drag(room, q, eye, way, { free: d.chance(0.3), sides, each: (got) => { if (got.bad) return; n++; assert.equal(trouble(soft, q), null, `${is} at ${q.side} ${q.at}`); if (got.side !== 'back') round++; level += got.on.some((l) => l.how === 'level'); const lit = marks(room, q, got.on); assert.equal(lit.length, got.on.length); assert.ok(lit.flat(2).every(Number.isFinite)); } });
    assert.ok(hold); assert.equal(trouble(soft, q), null); assert.equal(JSON.stringify([room.things, room.shelf]), text, 'what hangs there is for others to move');
  }
  assert.ok(n > 1200 && round > 120 && level > 40, `${n} places, ${round} of them on a side wall, lined up ${level} times`);
});

test('windows are lined up with each other round the corner, with the usual sill, and with what stands below', () => {
  const eye = eyeOf(), sash = (side, at, size = [8, 13]) => ({ is: 'sash', side, at, size }), led = (room, q, to) => drag(room, q, eye, [eye.spot(pointOf({ side: q.side, at: to }))]).got, how = (got, i) => got.on.filter((l) => l.how === 'level' && l.i === i), room = empty({ windows: [] }); room.board.at = [16.25, 24.9];
  const q = sash('back', [16, 15]); room.windows = [q]; let got = led(room, q, [10, SILL + 6.7]); assert.equal(got.at[1], SILL + 6.5); assert.equal(how(got, 1)[0].line, SILL);
  const o = sash('left', [14, 14.2], [10, 10]); room.windows = [q, o]; q.at = [16, 14]; got = led(room, q, [16, 9.2 + 6.7]); assert.ok(Math.abs(got.at[1] - 15.7) < 0.011, `${got.at}: its foot is as high as that of the other`); const [l] = marks(room, q, how(got, 1)); assert.deepEqual([l[0][0], l[1][0]], [0, W], 'and the line goes to the corner');
  got = led(room, q, [16, 19.2 - 6.3]); assert.ok(Math.abs(got.at[1] - 12.7) < 0.011, `${got.at}: and its head`); assert.equal(trouble(room, q), null);
  room.board = { is: 'sideboard', at: [16.25, 2.6], deg: 0, tint: 'oak' }; const wide = sizeOf(room.board)[0]; q.at = [16, 15]; got = led(room, q, [16.25 - wide / 2 + 4.2, 15]); assert.ok(Math.abs(got.at[0] - (16.25 - wide / 2 + 4)) < 0.011, `${got.at}: with the end of the sideboard below`);
});

test('an arrow goes on round the corner if it is pressed once more, and only there where the wall ends', () => {
  for (const make of [() => ({ is: 'sash', side: 'left', at: [14, 13], size: [8, 13] }), () => hung('frame', 'left', [14, 15])]) {
    const room = empty({ windows: [] }), t = make(); if (GLASS[`window-${t.is}`]) room.windows.push(t); else into(room, t); let past = false; const seen = ['left'], came = [], step = (x) => { const s = nudge(room, t, [x, 0], { past }); carry(room, t, s); past = !s.went; if (seen.at(-1) !== t.side) { seen.push(t.side); came.push(t.at[0]); } assert.equal(trouble(room, t), null); return s; };
    for (let i = 0; i < 300 && !(past && step(0.5) && past); i++) step(0.5); assert.deepEqual(seen, ['left', 'back', 'right']); for (let i = 0; i < 300 && !(past && step(-0.5) && past); i++) step(-0.5); assert.deepEqual(seen, ['left', 'back', 'right', 'back', 'left']);
    const [a, b, c, d] = came; assert.ok(a < 6 && b < 6 && c > W - 6 && d > D - 6, `it comes out beside the corner it went round: ${came}`);
    t.at = [14, 13]; for (let i = 0; i < 60; i++) { const s = nudge(room, t, [0, -0.5], { past }); past = !s.went; carry(room, t, s); assert.equal(t.side, 'left', 'up is never round a corner'); }
  }
});
