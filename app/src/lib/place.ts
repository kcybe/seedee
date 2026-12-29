// Where a disc was when the app was closed or reloaded with it in the player, to go on there the next time it is
// played as a whole. Ejecting it or hearing it out forgets that, as with a real player. It is kept on this device
// for the account that listened (`who`, see listening.ts). A guest has none.
// Of a shuffled disc it also keeps what has been played, so that every song still comes once.
import { isLovedDisc } from '../../../server/app/services/cd.js';
import { idOf } from './collection';
import type { Album } from './types';

const NAME = 'seedee.places', MOST = 50, WORTH = 5; // seconds into the first song
// `title` and `ms` are the song's, to know it again. `done`: the keys of what was played of a shuffled disc (cd/order.js).
interface Place { n: number; title: string; ms: number; at: number; done?: string[] }
type Places = Record<string, Place>; // by account and disc, the newest last

const read = (): Places => { try { return JSON.parse(localStorage.getItem(NAME) ?? '{}') ?? {}; } catch { return {}; } };
let last = ''; // what this window wrote last, so that one that stands still doesn't overwrite what another one hears
function write(key: string, place: Place | null) {
  const now = JSON.stringify([key, place]);
  if (now === last) return;
  last = now;
  const all = read();
  if (!place && !all[key]) return;
  delete all[key];
  if (place) all[key] = place;
  try { localStorage.setItem(NAME, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-MOST)))); } catch { /* there is no room, and the music matters more */ }
}
const keyOf = (who: string, a: Album) => `${who} ${idOf(a)}`;

export function forgetPlace(who: string, a: Album) { if (who) write(keyOf(who, a), null); }
/** Song `n` of the disc is at `at` seconds. */
export function keepPlace(who: string, a: Album, n: number, at: number, done?: string[]) {
  const { title, ms } = a.tracks[n]!;
  // the first seconds of the first song aren't worth it, unless a shuffled disc has been played into already
  if (who) write(keyOf(who, a), n || at >= WORTH || done?.length ? { n, title, ms, at: Math.floor(at), ...(done?.length && { done }) } : null);
}
// Null if it no longer fits the disc, and nothing if there is none.
function find(who: string, a: Album) {
  const p = who ? read()[keyOf(who, a)] : undefined;
  if (!p) return;
  // the disc of loved songs gets new ones at the front, so the song is looked for
  const n = isLovedDisc(a) ? a.tracks.findIndex((t) => t.title === p.title && t.ms === p.ms) : p.n, t = a.tracks[n];
  // the disc may have fewer songs by now, or other ones, or this one may be shorter
  if (!t || t.title !== p.title || !(p.at >= 0) || (t.ms && t.ms < p.ms && p.at >= t.ms / 1000)) return null;
  return { n, at: p.at, done: Array.isArray(p.done) ? p.done : undefined };
}
/** Where to go on, if there is such a place and it still fits the disc. */
export function placeOf(who: string, a: Album) { const p = find(who, a); if (p === null) forgetPlace(who, a); return p ?? null; }
/** The same, only to say so. */
export const seePlace = (who: string, a: Album) => find(who, a) ?? null;
