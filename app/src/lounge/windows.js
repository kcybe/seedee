// The windows there can be, how wide and tall in each of their sizes, and which a room has.
import { ROOM } from './stuff.js';
import { SHELLS } from './shells.js';

export const WINDOWS = {
  sash: ['Sash window', { s: [6, 10], m: [8, 14], l: [10, 16] }], picture: ['Picture window', { s: [12, 9], m: [16, 12], l: [20, 15] }],
  tall: ['Tall window', { s: [7, 20], m: [10, 20], l: [14, 20] }], round: ['Round window', { s: [5, 5], m: [7, 7], l: [10, 10] }],
};
// The colours that suit each of them. They are written down as colours, and any other will do as well: brown is wood, whatever else is paint. Without one it is of the colour of the skirting.
export const PAINTS = {
  sash: { white: ['White', '#f1eee7'], sage: ['Sage', '#8b9a83'], ink: ['Ink', '#232c36'], mahogany: ['Mahogany', '#5a2f20'] }, picture: { walnut: ['Walnut', '#6d452c'], oak: ['Oak', '#c69c6d'], white: ['White', '#f3f1ec'], black: ['Black', '#1c1d1f'] },
  tall: { iron: ['Iron', '#1d2023'], green: ['Green', '#24382f'], white: ['White', '#efece4'], walnut: ['Walnut', '#5e3a25'] }, round: { white: ['White', '#f1eee7'], walnut: ['Walnut', '#6d452c'], ink: ['Ink', '#232c36'], brass: ['Brass', '#b88a44'] },
};
const own = {};
// The one a kind of light comes with, written as any other. shells.js counts along the left wall from the middle of the room to the front.
function shellsOwn(shell) {
  const q = SHELLS[shell].window, mid = q && (q.from + q.to) / 2; if (!q) return [];
  return [{ is: q.down > 1 ? 'sash' : 'picture', side: q.side, at: [q.side === 'back' ? ROOM.w / 2 + mid : ROOM.d / 2 + (q.side === 'left' ? -mid : mid), (q.low + q.high) / 2], size: [q.to - q.from, q.high - q.low] }];
}
/** The windows of a room: its own, or that of its light where nobody has said a word about them. */
export const windowsOf = (room) => room.windows ?? (own[room.shell] ??= shellsOwn(room.shell));
