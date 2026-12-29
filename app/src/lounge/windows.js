// The windows there can be, how wide and tall in each of their sizes, and which a room has.
import { ROOM } from './stuff.js';
import { ownOf } from './openings.js';
import { SHELLS } from './shells.js';

export const WINDOWS = {
  sash: ['Sash window', { s: [6, 10], m: [8, 14], l: [10, 16] }], picture: ['Wide window', { s: [12, 9], m: [16, 12], l: [20, 15] }],
  tall: ['Tall window', { s: [7, 20], m: [10, 20], l: [14, 20] }], round: ['Round window', { s: [5, 5], m: [7, 7], l: [10, 10] }],
  plain: ['Paned window', { s: [8, 10], m: [10, 15.4], l: [13.4, 17] }], steel: ['Steel window', { s: [8, 11], m: [12, 15], l: [15.6, 18.4] }], // of these two are those that a light comes with
};
// The colours that suit each of them. They are written down as colours, and any other will do as well: brown is wood, whatever else is paint. Without one it is of the colour of the skirting.
export const PAINTS = {
  sash: { white: ['White', '#f1eee7'], sage: ['Sage', '#8b9a83'], ink: ['Ink', '#232c36'], mahogany: ['Mahogany', '#5a2f20'] }, picture: { walnut: ['Walnut', '#6d452c'], oak: ['Oak', '#c69c6d'], white: ['White', '#f3f1ec'], black: ['Black', '#1c1d1f'] },
  tall: { iron: ['Iron', '#1d2023'], green: ['Green', '#24382f'], white: ['White', '#efece4'], walnut: ['Walnut', '#5e3a25'] }, round: { white: ['White', '#f1eee7'], walnut: ['Walnut', '#6d452c'], ink: ['Ink', '#232c36'], brass: ['Brass', '#b88a44'] },
  plain: { white: ['White', '#f4f2ed'], black: ['Black', '#1c1d1f'], forest: ['Forest', '#2c4334'], oak: ['Oak', '#c69c6d'] }, steel: { black: ['Black', '#0b0d10'], grey: ['Grey', '#6f757b'], white: ['White', '#efeeea'], rust: ['Rust', '#7c3f28'] },
};
const own = {};
/** The windows of a room: its own, or that of its light where nobody has said a word about them. */
export const windowsOf = (room) => room.windows ?? (own[room.shell] ??= [ownOf(SHELLS[room.shell])].filter(Boolean));

// ---------- among the pieces ----------
// They are chosen like any other thing for a wall, so here is what pieces.js says of those. Some pieces have the same names as these, so there each goes by another: that of its small picture.
const ALSO = {
  sash: ['sliding', 'georgian', 'cottage', 'classic', 'window sill', 'wooden'], picture: ['picture window', 'window sill', 'wooden', 'panorama', 'panoramic', 'bay', 'modern', 'view', 'glass'], tall: ['french', 'arch', 'arched', 'floor to ceiling', 'patio', 'wooden'], round: ['porthole', 'oculus', 'bullseye', 'circle', 'wooden'],
  plain: ['casement', 'grid', 'lattice', 'muntins', 'daylight', 'window sill', 'wooden'], steel: ['crittall', 'loft', 'industrial', 'factory', 'metal'],
};
export const isWindow = (t) => Array.isArray(t?.size), idOf = (t) => (isWindow(t) ? `window-${t.is}` : t.is);
export const GLASS = Object.fromEntries(Object.entries(WINDOWS).map(([is, [name, sizes]]) => [`window-${is}`, { name, also: ALSO[is], kind: 'window', glass: is, wall: true, any: true, size: sizes.m, round: is === 'round', tints: PAINTS[is] }]));
export const SILL = 6;
/** How high a new one of this size hangs, by its middle: with its sill at the height of a table, a tall one down to the skirting, and a round one as high as one looks. */
export const heightOf = (is, [, h]) => (is === 'round' ? 14.5 : is === 'tall' ? 1 + h / 2 : Math.min(ROOM.h - 0.5 - h / 2, SILL + h / 2));
