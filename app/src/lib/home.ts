// Which page Seedee starts with, at "/": the shelf, or one's own room for whoever chose that. The shelf has an address of its own then. A room that can't be shown on this
// device is never in the way: whatever the reason, the shelf is there instead, as it is without the setting.
import { useLayoutEffect } from 'react';
import { Live, useLive } from './live';
import { cd } from './player';
import { preferences } from './preferences';
import { link } from './server';
import { forgetStill } from './still';

export type Why = 'slow' | 'trouble' | null;
export const SHELF = '/shelf' as const, NAME = 'seedee.start'; // on this device: 'shelf' where rooms take too long to draw, 'room' for who wants theirs all the same
const kept = () => { try { return localStorage.getItem(NAME); } catch { return null; } };
let insists = kept() === 'room';

export const home = new Live({ room: false, why: (kept() === 'shelf' ? 'slow' : null) as Why, near: false }); // `near`: whoever comes to the room wants to be by the discs, as one was asked for
const see = () => { const { startInRoom, whose } = preferences.now; if (cd.now.undrawn && home.now.room) forgetStill(); home.set({ room: !!(startInRoom && whose && !home.now.why && !cd.now.undrawn) }); };
preferences.follow(see); cd.follow(see); see();

/** The room can't be shown here. Says whether that came as news. */
export function without(why: Why) {
  if (home.now.why || (why === 'slow' && insists)) return false;
  if (why === 'slow') try { localStorage.setItem(NAME, 'shelf'); } catch { /* then it is found out again */ }
  const was = home.now.room; home.set({ why }); forgetStill(); see(); return was;
}
/** What was in the way may be gone: they ask for it again, or the server is back. */
export function retry() { if (home.now.why === 'trouble') { home.set({ why: null }); see(); } }
let up = link.now.up; link.follow(() => { const was = up; up = link.now.up; if (up && !was) retry(); });
/** Slow or not, they want it. */
export function insist() { insists = true; try { localStorage.setItem(NAME, 'room'); } catch { /* for now, then */ } home.set({ why: null }); see(); }

export const useHome = () => useLive(home).room;
export const isShelf = (path: string, room = home.now.room) => path === SHELF || (path === '/' && !room);
let marks = 0;
/** Marks the page as the room somebody starts with, for as long as whoever asks for it is there; that can be two at once, as the room itself comes later. */
export function useMark() { useLayoutEffect(() => { marks++; document.body.dataset.home ??= ''; return () => { if (!--marks) delete document.body.dataset.home; }; }, []); }
/** The room is there as the start page, by that mark. */
export const isIn = () => typeof document !== 'undefined' && 'home' in document.body.dataset;
/** Something lies over the page one starts with. The sheet a room is on doesn't count: that is the page. */
export const covered = () => [...document.querySelectorAll('dialog[open]')].some((d) => d.id !== 'store' || !isIn());
