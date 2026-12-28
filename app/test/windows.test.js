// Windows that people put into their walls: the holes, their joinery, and what light comes in by them. Nothing is drawn here.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEEP, arch, areaOf, areas, bright, inRoom, lightOf, outline, panes, shines, within } from '../src/lounge/openings.js'; import { frameOf, letFramesGo } from '../src/lounge/frames.js'; import { PAINTS, WINDOWS } from '../src/lounge/windows.js';
import { SHELLS } from '../src/lounge/shells.js'; import { PANES, onWall } from '../src/lounge/places.js'; import { ROOM } from '../src/lounge/stuff.js'; import { isColour } from '../src/lounge/tints.js';

const KINDS = Object.keys(WINDOWS), SIDES = ['back', 'left', 'right'], ODD = [[2, 2], [2, 25], [32, 2], [3, 19], [30, 24], [6.13, 9.87]], every = (job) => { for (const is of KINDS) for (const size of [...Object.values(WINDOWS[is][1]), ...ODD]) job({ is, side: 'back', at: [16, 12.5], size }, `${is} ${size}`); };
const near = (a, b, what, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${what}: ${a} for ${b}`), long = { back: ROOM.w, left: ROOM.d, right: ROOM.d }, at = (is, side, along = long[side] / 2, size = 'm') => ({ is, side, at: [along, 13], size: WINDOWS[is][1][size] });
const surface = (p) => Math.abs(p.reduce((n, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return n + x * v - u * y; }, 0)) / 2, moved = (a) => a.map((v, i) => (i ? v : -v));

test('a hole is as large as its window, goes round against the clock, and is hit where it is', () => {
  every((q, what) => {
    const p = outline(q), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), [w, h] = q.size; near(Math.max(...xs) - Math.min(...xs), w, what); near(Math.max(...ys) - Math.min(...ys), h, what);
    assert.ok(p.reduce((n, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return n + x * v - u * y; }, 0) > 0, `${what} is the wrong way round`); near(surface(p) / areaOf(q), 1, `${what} area`, 0.01); assert.ok(new Set(p.map(String)).size === p.length, `${what} has a corner twice`);
    assert.ok(within(q, q.at)); for (const [x, y] of p) { assert.ok(within(q, [q.at[0] + x * 0.98, q.at[1] + y * 0.98]), `${what} within ${x},${y}`); assert.ok(!within(q, [q.at[0] + x * 1.03, q.at[1] + y * 1.03]), `${what} beyond ${x},${y}`); }
  });
  assert.ok(arch({ is: 'tall', size: [10, 20] }) > 0); assert.equal(arch({ is: 'sash', size: [10, 20] }), 0);
});
test('a larger window has more panes, and none has a pane that nobody would make', () => {
  every((q, what) => { const n = panes(q); for (const v of Object.values(n)) assert.ok(Number.isFinite(v) && v >= 0, what); if (q.is === 'tall') assert.equal(n.across % 2, 0, 'it opens in the middle'); });
  for (const is of ['sash', 'tall']) { const [s, , l] = Object.values(WINDOWS[is][1]).map((size) => panes({ is, size })); assert.ok(l.across * l.down >= s.across * s.down, is); }
});
test('every window has its joinery, close to its hole, whole, and quickly made', () => {
  letFramesGo(); every((q, what) => {
    const t = performance.now(), slots = frameOf(q), ms = performance.now() - t; let triangles = 0; assert.ok(ms < 200, `${what} took ${ms} ms`);
    for (const [slot, g] of Object.entries(slots)) {
      const { position: p, normal: n, shade } = g.attributes; assert.ok(p.count && n?.count === p.count && shade?.count === p.count, `${what} ${slot}`); triangles += (g.index?.count ?? p.count) / 3; assert.ok([...p.array, ...n.array, ...shade.array].every(Number.isFinite), `${what} ${slot} has holes`);
      g.computeBoundingBox(); const { min, max } = g.boundingBox; assert.ok(max.x <= q.size[0] / 2 + 0.8 && min.x >= -q.size[0] / 2 - 0.8 && max.y <= q.size[1] / 2 + 0.8 && min.y >= -q.size[1] / 2 - 1, `${what} ${slot} goes too far: ${JSON.stringify([min, max])}`); assert.ok(min.z >= -DEEP - 0.4 && max.z <= 1.2, `${what} ${slot} is ${min.z} to ${max.z} deep`);
    }
    assert.ok(triangles < 6000, `${what} has ${triangles} triangles`); assert.equal(frameOf({ ...q, side: 'left', at: [9, 9], tint: '#112233' }).wood, slots.wood, 'and is made only once');
  }); letFramesGo();
});
test('the places on a wall are the same as for all that hangs there', () => {
  for (const side of SIDES) for (const p of [[0, 0], [5.5, 3], [long[side], 25]]) { const a = inRoom(side, ...p, 0.7), b = onWall(side, p, 0.7); a.forEach((v, i) => near(v, [b.x, b.y, b.z][i], `${side} ${p}`)); }
});

test('light: from the side that has more window, and from behind only where it could not come in otherwise', () => {
  for (const [name, S] of Object.entries(SHELLS)) {
    const from = (...q) => lightOf(S, q), one = (side) => from(at('sash', side)); if (!S.outside.light) { for (const side of SIDES) { const l = one(side); assert.deepEqual([l.key, l.through], [S.key, false], `${name} has a lamp of its own`); } continue; }
    for (const side of SIDES) { const l = one(side); assert.ok(l.through && shines(side, l.key.from), `${name}: no light by the ${side}`); }
    assert.deepEqual(one('right').key.from, moved(one('left').key.from), `${name} is the same in a mirror`); assert.ok(one('left').key.from[2] > 0 && one('right').key.from[2] > 0, `${name}: from the front, if nothing is at the back`);
    for (const [q, side] of [[[at('sash', 'left'), at('tall', 'right', 13, 'l')], 1], [[at('tall', 'left', 13, 'l'), at('round', 'right')], -1], [[at('round', 'left'), at('picture', 'back')], -1], [[at('round', 'right'), at('picture', 'back', 16, 'l')], 1]]) assert.equal(Math.sign(from(...q).key.from[0]), side, `${name}: ${JSON.stringify(q)}`);
    for (const q of [[at('round', 'left'), at('picture', 'back')], [at('round', 'right'), at('picture', 'back')]]) for (const o of q) assert.ok(shines(o.side, from(...q).key.from), `${name}: one side and the back both get some`);
  }
});
test('light: none from outside without a window, and more the more window there is, within bounds', () => {
  for (const [name, S] of Object.entries(SHELLS)) {
    const none = lightOf(S, []); assert.equal(none.through, false, name); assert.ok(none.key.power > 0 && none.fill.power > 0 && none.env.boxes.length, `${name} is dark without a window`); assert.notEqual(S.outside.light && none.key, S.key, `${name}: no sun without a window`);
    const some = [[at('round', 'left')], [at('sash', 'left')], [at('sash', 'left'), at('tall', 'back')], [at('sash', 'left'), at('tall', 'back', 16, 'l'), at('picture', 'right')], Array(PANES).fill(at('tall', 'right', 13, 'l'))].map((w) => lightOf(S, w));
    some.forEach((l, i) => { assert.ok(!i || l.fill.power >= some[i - 1].fill.power, name); assert.ok(l.fill.power >= S.fill.power * 0.49 && l.fill.power <= S.fill.power * 1.61, name); assert.ok([...l.key.from, ...l.key.to, l.key.angle, l.key.blur, ...l.fill.at].every(Number.isFinite), name); assert.ok(l.key.angle < 1.2, `${name}: ${l.key.angle}`); });
    const sum = (l) => l.env.boxes.slice(0, PANES).reduce((n, [w, h, , power]) => n + w * h * power, 0); assert.ok(sum(some.at(-1)) < 3 * S.outside.usual * (S.outside.box ? S.env.boxes[0][3] : S.outside.glow[0]), `${name}: what mirrors itself`);
    assert.equal(bright(S, 0), 0.5); assert.equal(bright(S, 1e9), 1.6); near(bright(S, S.outside.usual), 1, name);
  }
});
test('light: its cone holds every window it comes in by, and is never narrower than it was', () => {
  const far = [at('sash', 'left', 4), at('sash', 'left', 23)], sides = [far, [at('picture', 'back', 8), at('picture', 'back', 26)], [at('tall', 'left', 6), at('picture', 'back', 24), at('round', 'right', 9)]], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
  for (const [name, S] of Object.entries(SHELLS)) if (S.outside.light) for (const windows of sides) {
    const { key } = lightOf(S, windows), way = sub(key.to, key.from); assert.ok(key.angle >= S.key.angle, name); for (const q of windows) if (shines(q.side, key.from)) for (const [x, y] of outline(q)) { const p = sub(inRoom(q.side, q.at[0] + x, q.at[1] + y, -DEEP), key.from); assert.ok(Math.acos(dot(p, way) / Math.hypot(...p) / Math.hypot(...way)) <= key.angle, `${name}: ${q.is} on the ${q.side} is cut`); }
  }
  assert.deepEqual(areas([at('sash', 'left'), at('sash', 'left', 5), at('picture', 'right')]), { back: 0, left: 224, right: 192 });
});
test('the paints of a window are colours, each has its name', () => { assert.deepEqual(Object.keys(PAINTS), KINDS); for (const all of Object.values(PAINTS)) for (const [name, colour] of Object.values(all)) assert.ok(name && isColour(colour), name); });
