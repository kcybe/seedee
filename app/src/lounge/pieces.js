// Everything a room can have in it. Each piece says what it is called, what kind of thing it is, how much room it takes, in which tints it comes, how it is made and of what:
//   name, kind                 'seat', 'table', 'light', 'rug', 'wall', 'plant', 'storage', 'thing' or 'toy'. 'window' is there for those of windows.js, which are no pieces
//   also                       what else people call it, or look for when they mean it: the words it is found by besides its name, kind and taste (find.js)
//   part                       where it belongs in a kind that has got many, as a seat to the 'Sofas' (PARTS)
//   style                      the taste it belongs to, as 'library' or 'neon'
//   floor or wall              where it goes. On the floor also: `lies` flat, `hangs` from the ceiling at a height, `tops`: small enough to stand on a table
//   size, high, round          how wide and deep it is (on a wall: how wide and tall), and how high; `round` is measured as a circle
//   top                        how high its own top is, if a small thing can stand on it
//   over                       what of it hangs out over other things, so that only the wall is in its way: how far to the right and to the front, and how big
//   lamp                       what light it gives, see World.setLamps; `warm` is its colour, if it isn't that of a bulb, or says it for each tint
//   tints, any                 its colours, as { key: [name, colour] }, and whether it takes any other as well
//   make(by)                   its shape, one geometry to a material (Piece in shape.js). A rug is made anew for each of its sizes, `by` times as big: what it is woven of and its border stay as they are
//   stuff(tint, lit, map, by)  its materials, by the same names
import * as THREE from 'three';
import { stuff } from './stuff.js';
import { tintFor } from './tints.js';
import { PIECES as first } from './pieces/first.js';
import { PIECES as classic } from './pieces/classic.js';
import { PIECES as modern } from './pieces/modern.js';
import { PIECES as loud } from './pieces/loud.js';
import { PIECES as toys } from './pieces/toys.js';

export const PIECES = { ...first, ...classic, ...modern, ...loud, ...toys };
export const KINDS = { seat: 'Seats', table: 'Tables', light: 'Lamps', rug: 'Rugs', wall: 'Walls', window: 'Windows', plant: 'Plants', storage: 'Shelves', thing: 'Things', toy: 'Toys and trinkets' };
export const PARTS = { seat: ['Sofas', 'Armchairs', 'Chairs', 'Stools'] };

const shapes = {};
// The shape of a piece is made the first time one is wanted, and shared by all of its kind.
const nameOf = (is, by) => (by === 1 || !PIECES[is].lies ? is : `${is} ${by}`);
export const shapeOf = (is, by = 1) => (shapes[nameOf(is, by)] ??= PIECES[is].make(PIECES[is].lies ? by : 1)), shaped = (is, by = 1) => nameOf(is, by) in shapes;
// They stay for the next room, but not on the graphics card.
export function letShapesGo() { for (const s of Object.values(shapes)) for (const g of Object.values(s)) g.dispose(); }
export function build(is, tint, { lit = { value: 1 }, map, by = 1 } = {}) {
  const def = PIECES[is], M = def.stuff(tintFor(def, tint), lit, map, def.lies ? by : 1), g = new THREE.Group(), geo = shapeOf(is, by); if (!def.lies) g.scale.setScalar(by);
  for (const [slot, ge] of Object.entries(geo)) {
    const m = new THREE.Mesh(ge, M[slot] ?? stuff.painted('#ff00ff')); m.name = slot;
    m.castShadow = !['shade', 'bulb', 'fringe', 'rug', 'glass'].includes(slot); m.receiveShadow = !['bulb', 'shade'].includes(slot); g.add(m);
  }
  g.userData = { is, dispose() { for (const m of Object.values(M)) m.dispose(); } };
  return g;
}
