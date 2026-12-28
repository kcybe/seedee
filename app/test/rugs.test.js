// Rugs in four sizes: each is made for its size, and none is another one blown up.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Box3 } from 'three';
import { PIECES, build, shapeOf, shaped } from '../src/lounge/pieces.js'; import { SIZES } from '../src/lounge/places.js';
const RUGS = Object.entries(PIECES).filter(([, d]) => d.lies), SIZED = Object.entries(SIZES);
const box = (g) => { g.computeBoundingBox(); return g.boundingBox; }, tris = (is, by) => Object.values(shapeOf(is, by)).reduce((n, g) => n + g.index.count / 3, 0);
// Prints are drawn on a canvas, which there is none of here: this one only knows how big it was asked to be.
const nothing = () => new Proxy(() => {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'createImageData' || k === 'getImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) }) : nothing()), set: () => true, apply: () => nothing() });
globalThis.document ??= { createElement: () => ({ getContext: () => nothing() }) };

test('there are rugs, and each comes in four sizes', () => { assert.equal(RUGS.length, 11); for (const [is] of RUGS) for (const [, by] of SIZED) { shapeOf(is, by); assert.ok(shaped(is, by)); } assert.equal(shapeOf('persian'), shapeOf('persian', 1)); assert.notEqual(shapeOf('persian'), shapeOf('persian', 1.4)); });
for (const [is, d] of RUGS) test(`the ${d.name.toLowerCase()} in its sizes`, () => {
  for (const [size, by] of SIZED) {
    const shape = shapeOf(is, by), body = is === 'shagrug' ? new Box3().union(box(shape.rug)).union(box(shape.fringe)) : box(shape.rug), all = Object.values(shape).reduce((b, g) => b.union(box(g)), new Box3()), want = d.size.map((v) => v * by), over = [-0.6, 0.95];
    for (const [i, k] of ['x', 'z'].entries()) {
      const wide = body.max[k] - body.min[k]; assert.ok(Math.abs(wide - want[i]) < ({ shagrug: 1.6, hiderug: 0.9 * by }[is] ?? 0.25), `${size}: ${wide.toFixed(2)} along ${k}, not ${want[i].toFixed(2)}`);
      assert.ok(Math.max(all.max[k], -all.min[k]) < want[i] / 2 + over[1], `${size}: it reaches ${Math.max(all.max[k], -all.min[k]).toFixed(2)} along ${k}`);
    }
    const thick = Math.max(...Object.values(shapeOf(is)).map((g) => box(g).max.y)); assert.ok(Math.abs(all.max.y - thick) < 0.1, `${size}: as thick as ever, not ${all.max.y.toFixed(2)}`); assert.ok(tris(is, by) <= 14000, `${size}: ${tris(is, by)} triangles`);
  }
});
test('knots are as big on every size of a rug, and a colour of a size is drawn once', () => {
  for (const [is, d] of RUGS) {
    const print = (by) => { const m = build(is, Object.keys(d.tints)[0], { by }).children.find((o) => o.name === 'rug').material, s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.onBeforeCompile(s); return s.uniforms; }, one = print(1); if (!one.uPrint) continue;
    for (const [size, by] of SIZED) { const u = print(by), { image } = u.uPrint.value, per = (v, a, i) => a[i] / v.uSheet.value.getComponent(i), was = one.uPrint.value.image; for (const i of [0, 1]) { const a = per(u, [image.width, image.height], i), b = per(one, [was.width, was.height], i); assert.ok(Math.abs(a / b - 1) < (is === 'hiderug' ? 0.26 : 0.02), `${is} ${size}: ${a.toFixed(1)} dots to a unit, not ${b.toFixed(1)}`); } assert.equal(print(by).uPrint.value, u.uPrint.value); }
  }
});
