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
const check = (what, pose, open = 0) => each(pose, open, (p) => { const x = p.x + SPOT.player[0], z = p.z + SPOT.player[1]; if (Math.abs(x) > BOARD.w / 2 || Math.abs(z) > BOARD.d / 2) return; const h = free(x, z); if (globalThis.OUT && h) { OUT(x, p.y, z, h); return; } assert.ok(p.y > h || h === 0, `${what} is ${p.y.toFixed(2)} over ${x.toFixed(2)}, ${z.toFixed(2)}`); });

test('a case on its way passes over whatever may stand beside the player', () => {
  for (const d of [0, -1, 1, 2, -2, 3, -4, 5, -5, null]) {
    const r = d === null ? null : row(d, {}); for (let k = 0.02; k < 1; k += 0.02) check(`${d}, ${k.toFixed(2)} out of the row`, way(0, k, r)); for (let t = 0; t < UNPACKED; t += 0.03) check(`${d}, after ${t.toFixed(2)} s`, way(t, 1, r), opens(t));
  }
  const none = way(UNPACKED - 0.01, 1, null); assert.ok(none[1] > 5 && Math.abs(none[0]) < 1.5, 'one that isn’t of this shelf goes up, and not to a side');
});
test('its way goes on without a jump, and ends in its place in the row', () => {
  for (const d of [0, 2, -3]) {
    const r = row(d, {}); let was = null; for (let t = 0; t <= UNPACKED; t += 0.01) { const now = [...way(t, 1, r)]; if (was) assert.ok(Math.hypot(...[0, 1, 2].map((i) => now[i] - was[i])) < 0.1, `at ${t.toFixed(2)}`); was = now; }
    const end = way(UNPACKED, 1, r), start = way(0, 0, r); for (const p of [end, start]) for (const [i, k] of ['x', 'y', 'z'].entries()) assert.ok(Math.abs(p[i] - r[k]) < 1e-6, `${d} ${k}`);
  }
});
test('the row keeps to its strip, out of the rack and when it is leafed through', () => {
  const all = Object.create(Row.prototype), pose = (i) => { const { x, y, z, ry } = all.stands(i); return [x, y, z, 0, ry]; };
  all.cursor = 5; for (all.out = 0; all.out <= 1; all.out += 0.02) for (let i = 0; i < 11; i++) if (all.stands(i).k > 0.02) check(`${i - 5}, ${all.out.toFixed(2)} out of the rack`, pose(i));
  all.out = 1; for (all.cursor = 3; all.cursor < 4; all.cursor += 0.05) for (let i = 0; i < 9; i++) check(`${i} of ${all.cursor.toFixed(2)}`, pose(i));
});
