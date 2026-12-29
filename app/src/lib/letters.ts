// Finding one's way on a long shelf by the letter a disc stands under, as the shelf is sorted.
import { idOf, text, who } from './collection.ts';
import { ago } from './spans.ts';
import type { Album } from './types.ts';

const bare = (s: string) => s.replace(/[\p{P}\p{Z}]+/gu, ''); // the sorting passes over those as well
const LATIN = [...'ZYXWVUTSRQPONMLKJIHGFEDCBA'];
/** The letter that `name` is sorted under. Digits and signs are together, and other scripts have letters of their own. */
export function letterOf(name: string) {
  const first = [...bare(name).normalize('NFC')][0] ?? '';
  if (!/\p{L}/u.test(first)) return '#';
  return /\p{Script=Latin}/u.test(first) ? LATIN.find((l) => text(l, first) <= 0) ?? '#' : first.toUpperCase(); // Ø is with O, and Æ with A
}
/** What a disc is found by: its title on a shelf sorted by title, and otherwise its artist. */
const nameOf = (a: Album, order: string) => (order === 'title' ? a.title : who(a));
/** What to show large while the shelf goes by, or nothing if it isn't sorted by something that can be read. `last`: when each was last heard. */
export function signOf(a: Album | undefined, order: string, last: Record<string, number> = {}) {
  if (!a) return '';
  if (order === 'last') return last[idOf(a)] ? ago(last[idOf(a)]!) : 'Never';
  return order === 'year' ? String(a.year ?? '') : order === 'artist' || order === 'title' ? letterOf(nameOf(a, order)) : '';
}
/** Where the disc is that somebody types the beginning of. One letter that no disc has leads to the first one after it; more of them have to be there. -1: nowhere. */
export function findTyped(shelf: Album[], order: string, typed: string) {
  const want = bare(typed.replace(/^the /i, '')), begins = (s: string) => text(bare(s).normalize('NFC').slice(0, want.length), want) === 0;
  if (!want) return -1;
  const at = shelf.findIndex((a) => begins(nameOf(a, order)) || (order === 'year' && begins(String(a.year ?? ''))));
  if (at >= 0 || [...want].length > 1 || (order !== 'artist' && order !== 'title')) return at;
  const after = shelf.findIndex((a) => text(nameOf(a, order), want) > 0);
  return after < 0 ? shelf.length - 1 : after;
}
