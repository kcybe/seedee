// Somebody's lounge, as the pages see it: how things are there, and what can be done. What draws it (lounge/visit.js) is big, so it is fetched when somebody opens
// a profile, and what it had on the graphics card is given back some time after they left.
import { Live } from './live';
import { started } from './player';
import type { Disc, Profile, Room } from './types';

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
  world: unknown; doc: Room; ids: string[]; slow?: boolean;
  prepare(of: Profile): Promise<boolean>; stand(el: HTMLElement | null): void; still(): void; touch(x: number, y: number): void; let(): void;
  go(goal: 0 | 1): Promise<boolean>; appear(): void; arrive(): void; lodge(house: HTMLElement | null): void; tray(high: number): void; reach(to: 0 | 1, id?: string): boolean; leaf(by: number): void;
  at(x: number, y: number): Spot | null; press(x: number, y: number): Spot | null; glance(x: number, y: number): void; look(dx: number, dy: number): void; nearer(by: number): void;
  changed(room: Room): Room; el: HTMLElement | null; house: HTMLElement | null; quit(): void; dispose(): void;
}
export type Spot = { shelf?: true; disc?: string | null; front?: true; case?: number };

let visit: Visit | null = null, coming: Promise<Visit | null> | null = null, guests = 0, gone: ReturnType<typeof setTimeout>;
const AWAY = 45_000;
function begin() {
  return coming ??= Promise.all([import('~/lounge/visit.js'), started]).then(([{ Visit: Lounge }, engine]) => {
    if (!engine) { lounge.set({ undrawn: true }); return null; }
    visit = new Lounge(engine, (change: Partial<typeof lounge.now>) => lounge.set(change)) as unknown as Visit;
    if (import.meta.env.DEV) (window as unknown as { __visit: Visit }).__visit = visit; // for the tests
    return visit;
  }).catch((e) => { console.error(e); coming = null; lounge.set({ trouble: true }); return null; });
}
// A page is there for as long as it shows a cube or a room. Between two of them there is a moment with none.
function stay() {
  guests++; clearTimeout(gone);
  return () => { if (--guests) return; clearTimeout(gone); gone = setTimeout(() => { visit?.quit(); gone = setTimeout(() => { visit?.dispose(); visit = coming = null; lounge.set({ ready: false }); }, AWAY); }, 80); };
}

// Of one's own room the newest is here. The server may answer with how it was before, if it was asked before it was told.
let mine: { handle: string; room: Room; before: string } | null = null;
const newest = (of: Profile): Profile => { if (mine?.handle !== of.handle) return of; if (JSON.stringify(of.room) === mine.before) return { ...of, room: mine.room }; mine = null; return of; };

/** The cube of a profile is on the page, here. Gives what ends that. */
export function stand(of: Profile, el: HTMLElement) {
  const leave = stay(); let on = true;
  if (visit) visit.stand(el);
  void begin().then((v) => { if (!on || !v) return; v.stand(el); return v.prepare(newest(of)); });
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
/** The room is there, whichever way somebody came. Gives what ends that. */
export function enter(of: Profile, house: HTMLElement) {
  const leave = stay(); let on = true; if (visit && lounge.now.at === 'room') { visit.lodge(house); visit.arrive(); }
  void begin().then(async (v) => { if (!v || !on || lounge.now.at === 'room') return; if (!await v.prepare(newest(of)) || !on) return; v.lodge(house); v.appear(); v.arrive(); });
  // Where the next page has no cube, that page is there at once, and the shelf has its canvas back.
  return () => { on = false; visit?.lodge(null); queueMicrotask(() => { if (visit && !visit.el && !visit.house) visit.quit(); }); leave(); };
}
/** One's own room was changed. Gives what is to be saved. */
export function keep(handle: string, before: Room | null, now: Room) { const room = visit?.changed(now) ?? now; mine = { handle, room, before: mine?.handle === handle ? mine.before : JSON.stringify(before) }; return room; }
