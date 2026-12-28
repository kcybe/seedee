// Somebody's lounge, as the pages see it: how things are there, and what can be done. What draws it (lounge/visit.js) is big, so it is fetched when somebody opens
// a profile, and what it had on the graphics card is given back some time after they left.
import { putRoom } from './api';
import { home, without } from './home';
import { listener } from './listening';
import { Live } from './live';
import { started, type Key } from './player';
import { link, roomChanged } from './server';
import type { Disc, Profile, Room } from './types';
import { say } from './use';

export const lounge = new Live({
  at: 'page' as 'page' | 'going' | 'room', // 'going': on the way between the two
  ready: false,                            // the cube can be pressed and is off at once
  shelf: false,                            // close by the shelf, not in the middle of the room
  front: null as Disc | null,              // the disc one looks at there
  undrawn: false,                          // this browser can't draw it
  trouble: false,                          // it couldn't be fetched
});

/** What the pages use of it (lounge/visit.js). */
interface Visit {
  world: unknown; of?: Profile; doc: Room; ids: string[]; slow?: boolean; newer?: boolean;
  prepare(of: Profile & { first?: string }): Promise<boolean>; stand(el: HTMLElement | null, whose?: string): void; still(): void; touch(x: number, y: number): void; let(): void;
  go(goal: 0 | 1): Promise<boolean>; appear(): void; arrive(): void; lodge(house: HTMLElement | null): void; tray(high: number, wide?: number): void; reach(to: 0 | 1, id?: string): boolean; leaf(by: number): void;
  at(x: number, y: number, by?: number): Spot | null; press(x: number, y: number, by?: number): Spot | null; glance(x: number, y: number): void; look(dx: number, dy: number): void; nearer(by: number): void;
  changed(room: Room): Room | null; settle(): void;
  home(yes: boolean): void; clear(right: number, below: number, plays?: boolean): void; whole(yes: boolean): void; picture(cover: { right: number; below: number }): Taken | null; el: HTMLElement | null; house: HTMLElement | null; quit(): void; dispose(): void;
}
export interface Taken { canvas: HTMLCanvasElement; name: string; page: string; at: { x: number; y: number; w: number; h: number; round: number; W: number; H: number } }
export type Spot = { shelf?: true; disc?: string | null; front?: true; case?: number; key?: Key };

// In the room somebody starts with, whatever goes wrong with it leads to the shelf instead.
let athome = false;
function heard({ slow, ...change }: Partial<typeof lounge.now> & { slow?: boolean }) {
  lounge.set(change); const why = slow ? 'slow' : athome && change.trouble ? 'trouble' : null;
  if (why && without(why)) say(why === 'slow' ? 'This device is slow at drawing rooms, so here is your shelf. The settings have more about it.' : 'Your room can’t be shown just now, so here is your shelf.');
  return !!why && !home.now.room;
}

let visit: Visit | null = null, coming: Promise<Visit | null> | null = null, guests = 0, gone: ReturnType<typeof setTimeout>;
const AWAY = 45_000;
function begin() {
  return coming ??= Promise.all([import('~/lounge/visit.js'), started]).then(([{ Visit: Lounge }, engine]) => {
    if (!engine) { lounge.set({ undrawn: true }); return null; }
    visit = new Lounge(engine, heard) as unknown as Visit;
    if (import.meta.env.DEV) (window as unknown as { __visit: Visit }).__visit = visit; // for the tests
    return visit;
  }).catch((e) => { console.error(e); coming = null; heard({ trouble: true }); return null; });
}
// A page is there for as long as it shows a cube or a room. Between two of them there is a moment with none.
function stay() {
  guests++; clearTimeout(gone);
  return () => { if (--guests) return; clearTimeout(gone); gone = setTimeout(() => { visit?.quit(); lounge.set({ trouble: false }); /* the next one may come */ gone = setTimeout(() => { if (home.now.room) return; /* somebody who starts in theirs is back before long */ visit?.dispose(); visit = coming = null; lounge.set({ ready: false }); }, AWAY); }, 80); };
}

// Of one's own room the newest is here. The server may answer with one it had before (`were`), if it was asked before it was told. While something is still to be saved (`due`), that counts.
let mine: { whose: string; handle: string; room: Room; were: Set<string>; due: boolean } | null = null;
const FIRST = 'evening'; // what the room somebody starts with is like until they furnish it. It isn't saved before they do.
const newest = (of: Profile): Profile & { first?: string } => {
  const now = latest(of); return now.me && !now.room && home.now.room ? { ...now, first: FIRST } : now;
};
const latest = (of: Profile): Profile => {
  if (mine?.handle !== of.handle || mine.whose !== listener()) return of;
  if (mine.due || mine.were.has(JSON.stringify(of.room))) return { ...of, room: mine.room }; mine = null; return of;
};

/** Whether anybody has furnished it yet. */
export const furnished = (of: Profile) => !!newest(of).room;

/** The cube of a profile is on the page, here. Gives what ends that. */
export function stand(of: Profile, el: HTMLElement) {
  const leave = stay(); let on = true;
  if (visit) visit.stand(el, of.handle);
  void begin().then((v) => { if (!on || !v) return; v.home(false); v.stand(el, of.handle); return v.prepare(newest(of)); });
  return () => { on = false; visit?.stand(null); leave(); };
}
/** It is the same profile, asked for anew. */
export const renew = (of: Profile) => void visit?.prepare(newest(of));
export const tell = <T>(f: (v: Visit) => T): T | undefined => (visit ? f(visit) : undefined);

/** Whether the way into this room can begin on the page that is there. */
let cube: Profile | null = null;
export const standing = (of: Profile | null) => { cube = of; };
/** Into the room from the cube on the page that is there; false where there is none, or if somebody turned back on the way. */
export async function fly(handle: string, signal: AbortSignal): Promise<Profile | null> {
  const of = cube, v = of?.handle === handle ? await begin() : null; if (!v || !of) return null;
  const back = () => void v.go(0); signal.addEventListener('abort', back);
  try { return await v.prepare(newest(of)) && !signal.aborted && await v.go(1) ? newest(of) : null; } finally { signal.removeEventListener('abort', back); }
}
let over = { right: 0, below: 0, plays: false };
/** So much of the room somebody starts with is under its controls, in pixels, and whether a disc plays. It can be known before there is a room, which then begins with it. */
export function clear(right: number, below: number, plays: boolean) { over = { right, below, plays }; visit?.clear(right, below, plays); }
/** The room is there, whichever way somebody came. Gives what ends that. `start`: it is the one somebody starts with, and plays music in. */
export function enter(of: Profile, house: HTMLElement, start = false) {
  const leave = stay(); let on = true; athome = start; visit?.home(start);
  if (visit && lounge.now.at === 'room') { if (visit.of?.handle === of.handle) { visit.lodge(house); visit.arrive(); } else visit.quit(); } // from one room straight into another, by the menu
  void begin().then(async (v) => { if (!v || !on || lounge.now.at === 'room') return; v.home(start); v.clear(over.right, over.below, over.plays); if (!await v.prepare(newest(of)) || !on) return; v.lodge(house); v.appear(); v.arrive(); });
  // Where the next page has no cube, that page is there at once, and the shelf has its canvas back.
  return () => { on = athome = false; visit?.lodge(null); queueMicrotask(() => { if (visit && !visit.el && !visit.house) visit.quit(); }); leave(); };
}

// ---------- saving one's own ----------
// A moment after the last change, and at once when somebody is done, leaves, or closes the window. There is one of this for all of the app, so that nothing older is ever sent after something
// newer. What the server didn't get is sent again, from whatever page there is by then, but never as somebody else's.
const RESTS = 900, AGAIN = 5000; // milliseconds after the last change, and after a failure
let sending: Promise<void> | null = null, timer: ReturnType<typeof setTimeout>, said = false;
/** One's own room was changed. What couldn't be read again isn't saved, and what was last good stays. */
export function keep({ handle, room: before }: Profile, now: Room) {
  const room = visit?.changed(now); if (!room) return say('That last change can’t be saved. Your room stays as it was before, so undo it, or change it again.'); const whose = listener(), were = mine?.whose === whose && mine.handle === handle ? mine.were : new Set([JSON.stringify(before)]);
  mine = { whose, handle, room, were, due: true }; clearTimeout(timer); timer = setTimeout(save, RESTS);
}
/** Sends what isn't saved yet, if there is any. Done when the server has it, or didn't take it. */
export async function save() { await sending; if (mine?.due) await (sending ??= put().finally(() => { sending = null; })); }
async function put() {
  clearTimeout(timer); const m = mine!, { room } = m, theirs = () => m.whose !== listener();
  if (!theirs()) try { m.were.add(JSON.stringify(room)); await putRoom(room); void roomChanged(room); if (mine?.room === room) mine.due = false; if (said) say('Your room is saved'); said = false; } catch (e) {
    if (!theirs() && !said) { said = true; say(link.now.up ? `Your room isn’t saved yet. ${(e as Error).message}` : 'Your room isn’t saved yet. Keep Seedee open until the server is back.'); }
  }
  if (theirs()) { said = false; if (mine?.whose === m.whose) mine = null; }
  if (mine?.due) timer = setTimeout(save, said ? AGAIN : RESTS);
}
if (typeof document !== 'undefined') {
  addEventListener('pagehide', () => { if (mine?.due && mine.whose === listener()) void putRoom(mine.room).catch(() => {}); }); // there is no waiting for the one before
  document.addEventListener('visibilitychange', () => { if (document.hidden) void save(); });
}
