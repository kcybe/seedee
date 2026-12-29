// What was asked to come next: songs, which play without their record going into the player, and discs, which
// go in when the one there is over. It is kept on this device, for each account by itself.
import { Live, useLive } from './live.ts';
import type { Album, Track } from './types';

/** A song comes with a copy of its record that has that song alone on it (`alone`). A disc is all of it. */
export interface Waiting { key: string; album: Album & { alone?: boolean }; song?: Track }

const NAME = 'seedee.line', MOST = 100; // a line longer than that is a disc somebody should burn
const box = new Live({ all: [] as Waiting[] });
// What was heard since the app was opened, the last first, each song once and as it would stand in line. It is written down nowhere.
const past = new Live({ all: [] as Waiting[] }), HEARD = 20;
let who: string | null = null;

const read = (): Record<string, Waiting[]> => { try { return JSON.parse(localStorage.getItem(NAME) ?? '{}') ?? {}; } catch { return {}; } };
const fits = (w: Waiting) => !!w?.key && !!w.album?.title && Array.isArray(w.album.tracks) && w.album.tracks.length > 0 && (!w.song || Array.isArray(w.song.yt));
// Whose a disc is that somebody else burned isn't kept: this stays here after a sign-out, and after they no longer want to be found.
function write(all: Waiting[]) {
  if (who !== null) {
    const kept = read();
    if (all.length) kept[who] = all; else delete kept[who];
    try { localStorage.setItem(NAME, JSON.stringify(kept, (k, v) => (k === 'of' ? undefined : v))); } catch { /* there is no room, and the music matters more */ }
  }
  box.set({ all }); // after that: with the disc at its end this begins the song, which takes it out of the line again
}

/** Whose line it is from now on. */
export function lineFor(now: string) {
  if (now === who) return;
  who = now; past.set({ all: [] });
  const all = read()[now];
  box.set({ all: Array.isArray(all) ? all.filter(fits) : [] });
}
export const inLine = () => box.now.all;
export const useLine = () => useLive(box).all;
export const followLine = box.follow;

export const waiting = (a: Album, song?: Track): Waiting => ({
  key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
  album: song ? { ...a, radio: undefined, tracks: [song], alone: true } : a,
  ...(song && { song }),
});

/** Puts it at the end, or at the front with `next`. A disc waits for the one in the player to be over, so it
 * doesn't push in front of the songs that were to interrupt that one. False if there is no more room. */
export function join(w: Waiting, next: boolean) {
  const all = [...inLine()], disc = all.findIndex((x) => !x.song);
  if (all.length >= MOST) return false;
  all.splice(!next ? all.length : w.song ? 0 : disc < 0 ? all.length : disc, 0, w);
  write(all);
  return true;
}
/** Back to the front, for one that had begun. */
export const putBack = (w: Waiting) => write([w, ...inLine().filter((x) => x.key !== w.key)]);
export const leave = (key: string) => write(inLine().filter((x) => x.key !== key));
export function move(key: string, by: number) {
  const all = [...inLine()], from = all.findIndex((x) => x.key === key), to = from + by;
  if (from < 0 || to < 0 || to >= all.length) return;
  all.splice(to, 0, ...all.splice(from, 1));
  write(all);
}
/** Takes one out, or all of them, and gives what puts back where it was whatever that took. */
export function takeOut(key?: string) {
  const was = inLine(), whose = who;
  write(key === undefined ? [] : was.filter((x) => x.key !== key));
  return () => {
    if (who !== whose) return; // somebody else has signed in since
    const all = [...inLine()], place = (w: Waiting) => all.findIndex((x) => x.key === w.key);
    was.forEach((w, n) => {
      if ((key !== undefined && w.key !== key) || place(w) >= 0) return;
      const before = was.slice(0, n).findLast((x) => place(x) >= 0); // the line may have moved on, or been put in another order
      all.splice(before ? place(before) + 1 : 0, 0, w);
    });
    write(all);
  };
}

/** The player tells of each song that is heard. */
export function played(a: Album, song: Track) {
  const same = ({ album, song: one }: Waiting) => one!.yt[0] === song.yt[0] && one!.title === song.title && (album.id ?? album.slug) === (a.id ?? a.slug), { all } = past.now;
  if (!all[0] || !same(all[0])) past.set({ all: [waiting(a, song), ...all.filter((w) => !same(w))].slice(0, HEARD) });
}
export const useHeard = () => useLive(past).all;
