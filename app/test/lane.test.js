// What is kept on the sideboard (KEPT in lounge/places.js) is what moves there takes: a case that is lifted out of the row, gives its disc to the player and goes back to its place, from wherever in the
// row that is, and the row itself when it comes out of the rack and is leafed through. So nothing ever goes through what somebody has put beside the player. The players are measured in models.test.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { H, T, W } from '../src/cd/case.js';
import { row, UNPACKED } from '../src/cd/moves.js';
import { Row } from '../src/lounge/discs.js';
import { BOARD } from '../src/lounge/pieces/things.js';
import { KEPT, SPOT } from '../src/lounge/places.js';
import { opens, way } from '../src/lounge/twin.js';

const HINGE = -W / 2 + 0.012, OPEN = 2.86, turn = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), at = new THREE.Matrix4(), cover = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
// Points all over a shut case and over its open cover, as seen from the middle of the sideboard.
const sheet = []; for (let x = 0; x <= 1; x += 0.05) for (let y = 0; y <= 1; y += 0.125) sheet.push([x * W, (y - 0.5) * H]);
function each([x, y, z, lean, ry], open, f) {
  at.compose(v.set(x, y, z), new THREE.Quaternion().setFromEuler(turn.set(lean, ry, 0)), one); cover.copy(at).multiply(new THREE.Matrix4().makeTranslation(HINGE, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(-open * OPEN));
  for (const [u, h] of sheet) for (const d of [-T / 2, T / 2]) { f(v.set(u + HINGE, h, d).applyMatrix4(at)); if (open) f(v.set(u, h, d).applyMatrix4(cover)); }
}
// How high something may be there: nothing where a kept place begins at the board.
const free = (x, z) => Math.min(9, ...KEPT.filter(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d).map(([, , , , from]) => from));
const check = (what, pose, open = 0) => each(pose, open, (p) => { const x = p.x + SPOT.player[0], z = p.z + SPOT.player[1]; if (Math.abs(x) > BOARD.w / 2 || Math.abs(z) > BOARD.d / 2) return; const h = free(x, z); assert.ok(p.y > h || h === 0, `${what} is ${p.y.toFixed(2)} over ${x.toFixed(2)}, ${z.toFixed(2)}`); });

// A row in which the case `d` places to the right of the one in front is asked for, however far that is.
const rowed = Object.assign(Object.create(Row.prototype), { cursor: 0, out: 1 }), placed = ({ x, y, z, ry }) => [x, y, z, 0, ry], FAR = 14;

test('a case on its way passes over whatever may stand beside the player', () => {
  for (const d of [null, ...Array.from({ length: 4 * FAR + 1 }, (_, i) => (i - 2 * FAR) / 2)]) {
    const r = d === null ? null : rowed.home(d); for (let k = 0.02; k < 1; k += 0.02) check(`${d}, ${k.toFixed(2)} out of the row`, way(0, k, r)); for (let t = 0; t < UNPACKED; t += 0.03) check(`${d}, after ${t.toFixed(2)} s`, way(t, 1, r), opens(t));
  }
  for (const r of [null, rowed.home(6), rowed.home(FAR)]) { const none = way(UNPACKED - 0.01, 1, r); assert.ok(none[1] > 5, 'one that isn’t of this shelf goes up, and not to a side, and so does one whose place can’t be seen'); }
  assert.ok(Math.abs(way(UNPACKED - 0.01, 1, null)[0]) < 1.5);
});
test('and over the cases that stand in the row, never through one', () => {
  const stands = Array.from({ length: 11 }, (_, i) => i - 5).map((d) => { const { x, y, z, ry } = rowed.stands(d); return { d, x, z, back: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(turn.set(0, ry, 0)), one).invert() }; }), q = new THREE.Vector3(), IN = 0.012;
  for (const d of [-5, -2, 0, 1, 3, 5]) {
    const r = rowed.home(d), past = (what, pose, open) => each(pose, open, (p) => { for (const o of stands) if (o.d !== d && Math.hypot(p.x - o.x, p.z - o.z) < 0.75) { q.copy(p).applyMatrix4(o.back); assert.ok(Math.abs(q.x) > W / 2 - IN || Math.abs(q.y) > H / 2 - IN || Math.abs(q.z) > T / 2 - IN, `${d}, ${what}, goes through ${o.d}`); } });
    for (let k = 0.02; k < 1; k += 0.02) past(`${k.toFixed(2)} out of the row`, way(0, k, r), 0); for (let t = 0; t < UNPACKED; t += 0.03) past(`after ${t.toFixed(2)} s`, way(t, 1, r), opens(t));
  }
});
test('its way goes on without a jump, and ends in its place in the row', () => {
  for (const d of [0, 2, -3]) {
    const r = row(d, {}); let was = null; for (let t = 0; t <= UNPACKED; t += 0.01) { const now = [...way(t, 1, r)]; if (was) assert.ok(Math.hypot(...[0, 1, 2].map((i) => now[i] - was[i])) < 0.1, `at ${t.toFixed(2)}`); was = now; }
    const end = way(UNPACKED, 1, r), start = way(0, 0, r); for (const p of [end, start]) for (const [i, k] of ['x', 'y', 'z'].entries()) assert.ok(Math.abs(p[i] - r[k]) < 1e-6, `${d} ${k}`);
  }
});
test('the row keeps to its strip, out of the rack and when it is leafed through', () => {
  const all = Object.assign(Object.create(Row.prototype), { cursor: 12, out: 0 }), N = 2 * 12 + 1; let seen = 0;
  const row = (what) => { for (let i = 0; i < N; i++) if (all.shows(i) && all.stands(i).k > 0.02) { seen++; check(`${i - all.cursor}, ${what}`, placed(all.stands(i))); } };
  for (all.out = 0; all.out <= 1; all.out += 0.02) for (all.cursor = 11; all.cursor <= 12; all.cursor += 0.1) row(`${all.out.toFixed(2)} out of the rack`);
  all.out = 1; for (all.cursor = 0; all.cursor < N; all.cursor += 0.04) row('leafed through'); assert.ok(seen > 5000, `${seen}`);
  // The next one comes out beside the last that is there, and not in it.
  for (const by of [1, -1]) { all.cursor = 12; while (!all.shows(12 + 6 * by)) all.cursor += 0.002 * by; const [a, b] = [5, 6].map((d) => all.stands(12 + d * by)); assert.ok(Math.abs(a.x - b.x) * Math.sin(Math.abs(a.ry)) > T, `${a.x}, ${b.x}`); }
});
