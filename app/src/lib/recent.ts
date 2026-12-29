// The last searches that led somewhere, for whoever opens an empty one. They are kept on this device alone, for the account they were made with, and no server hears of them. They go when
// that account signs out, and when it is another one's turn on the same server, so nobody finds what somebody else looked for.
import { Live } from './live.ts';

const NAME = 'seedee.searches', MOST = 8;
type Kept = Record<string, string[]>; // by whose they are (kept.ts), which begins with the server
export const recent = new Live({ all: [] as string[] });
let mine = '';

function read(): Kept { try { const all = JSON.parse(localStorage.getItem(NAME) ?? '{}') as unknown; return all && typeof all === 'object' ? all as Kept : {}; } catch { return {}; } }
const listOf = (kept: Kept) => { const all: unknown = mine && Object.hasOwn(kept, mine) ? kept[mine] : []; return Array.isArray(all) ? all.filter((q): q is string => typeof q === 'string' && !!q).slice(0, MOST) : []; };
function write(kept: Kept) { try { if (Object.keys(kept).length) localStorage.setItem(NAME, JSON.stringify(kept)); else localStorage.removeItem(NAME); } catch { /* there is no room for them, or no place at all */ } }
const show = (all: string[]) => { if (all.join('\n') !== recent.now.all.join('\n')) recent.set({ all }); };
function change(to: (all: string[]) => string[]) { if (!mine) return; const { [mine]: was, ...others } = read(), all = to(listOf({ [mine]: was ?? [] })); write(all.length ? { ...others, [mine]: all } : others); show(all); }

/** `whose` account this is now, on the server at `place`, or '' for a guest. */
export function searchesOf(whose: string, place: string) {
  mine = whose; const kept = read(), stay = Object.entries(kept).filter(([k]) => k === whose || !k.startsWith(`${place}|`));
  if (stay.length < Object.keys(kept).length) write(Object.fromEntries(stay)); show(listOf(kept));
}
/** This one led somewhere. The same with other capitals is no other search. */
export const remember = (q: string) => { const is = q.trim(); if (is) change((all) => [is, ...all.filter((o) => o.toLowerCase() !== is.toLowerCase())].slice(0, MOST)); };
export const forgetOne = (q: string) => change((all) => all.filter((o) => o !== q));
export const forgetAll = () => change(() => []);
/** Whoever had an account there is signed out. That can be before it is known who it was. */
export function forgetSearches(place: string) { if (mine.startsWith(`${place}|`)) mine = ''; const kept = read(); write(Object.fromEntries(Object.entries(kept).filter(([k]) => !k.startsWith(`${place}|`)))); show(listOf(kept)); }
if (typeof window !== 'undefined') addEventListener('storage', (e) => { if (e.key === NAME || e.key === null) show(listOf(read())); }); // another tab
