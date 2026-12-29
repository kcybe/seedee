import { useNavigate, useRouter, useRouterState, type AnyRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { getAlbum, type From } from './api';
import { idOf, starter, trackOf, type Collection, type Sung, type View } from './collection';
import { startRadio, type RadioFrom } from './discovery';
import { home } from './home';
import { canPlay, hasLeft, leaving, whyNot } from './keeping';
import { kept } from './kept.ts';
import { keyOf } from './keys';
import { join, waiting } from './line';
import { settle } from './listening';
import { Live } from './live';
import { cd, play, show, touch } from './player';
import { ask, isHere, link, source, type Refused } from './server';
import type { Album, Disc, Home, ServerInfo, User } from './types';

export const userIn = (s: AnyRouter['state']) => (s.matches[0]?.loaderData as Home | undefined)?.user ?? null;
export const useUser = (): User | null => useRouterState({ select: userIn });
/** Whether somebody else has an account on this server. An older one doesn't say, and knows no profiles. */
export const useOthers = () => useRouterState({ select: (s) => !!(s.matches[0]?.loaderData as Home | undefined)?.others });
export const useServerInfo = (): ServerInfo | undefined => useRouterState({ select: (s) => (s.matches[0]?.loaderData as Home | undefined)?.server });
export const useShelf = () => useRouter().options.context.collection; // always the same one
/** Something about the collection that is a word, a number, or yes or no. Whoever asks is drawn again only once that is another, and there can be hundreds who do. */
export function useOwn<T extends string | number | boolean>(ask: (own: Collection) => T): T {
  const collection = useShelf(), read = () => ask(collection);
  return useSyncExternalStore(collection.follow, read, read);
}
export function useCollection() { useOwn((own) => own.version); return useShelf(); }
/** The same about one disc in it and this device: whether it is here and can be played. `none` while it isn't somebody's own. */
export function useKept<T extends string | boolean>(disc: Disc, none: T, ask: (a: Album) => T): T {
  const collection = useShelf(), read = () => { const a = collection.find(disc); return a ? ask(a) : none; };
  const follow = useCallback((f: () => void) => { const stops = [collection, kept, link].map((o) => o.follow(f)); return () => stops.forEach((stop) => stop()); }, [collection]);
  return useSyncExternalStore(follow, read, read);
}

let choice = 0;
/** Somebody chooses what the shelf shows, or its order. For the most and the last played it asks what was heard by now, but it doesn't wait for that for long: what was known when the app opened will do. */
export async function see(collection: Collection, change: Partial<View>) {
  const mine = ++choice;
  let now: Home['own'] | undefined;
  if (change.order === 'played' || change.order === 'last') {
    const late = new Promise<null>((ok) => setTimeout(ok, 1500, null)), home = link.now.up ? await Promise.race([settle().then(() => ask<Home>('/api/home')), late]).catch(() => null) : null;
    if (mine !== choice) return; // something else was chosen meanwhile
    if (home?.own && !home.own.played) throw new Error('This server can’t tell what you played most yet. It needs an update first.'); // it is older than this app
    if (home?.user?.id === collection.owner) now = home?.own;
  }
  collection.see(change, now);
}

const saying: Record<string, number> = {};
/** Says on the body that something is there (`data-dock`), for as long as whoever asks for it is, for the styles of what is around it. Not with `:has()` on the body or the sheet: in
 * Chromium whatever comes or goes anywhere then has nearly everything styled anew, and where there are hundreds of discs something always does. */
export const useThere = (what: string, on = true) => useLayoutEffect(() => {
  if (!on) return;
  const { dataset } = document.body; saying[what] = (saying[what] ?? 0) + 1; dataset[what] = '';
  return () => { if (!--saying[what]!) delete dataset[what]; };
}, [what, on]);

// Where a picture comes from: this device if it is kept here, or else the server. What was read from this device stays at hand for a while after nobody shows it any more, as the tiles of a
// long page come and go (near.ts), and each would show the letter under its cover while that is read again. Only what is still kept is taken from here, so what was dropped or is another account's isn't.
const read = new Map<string, { src: string; free(): void; shown: number }>(), SPARE = 300; // the last ones nobody shows; they go with the page
const clear = () => { let n = 0; for (const r of read.values()) n += +!r.shown; for (const [a, r] of read) { if (n <= SPARE) break; if (!r.shown) { read.delete(a); r.free(); n--; } } };
export function useSource(address: string) {
  const [src, setSrc] = useState(() => (isHere(address) ? read.get(address)?.src : address));
  useEffect(() => {
    if (!isHere(address)) return setSrc(address);
    let gone = false, mine: { src: string; free(): void; shown: number } | undefined, free = () => {};
    const take = (r: NonNullable<typeof mine>) => { mine = r; r.shown++; setSrc(r.src); }, there = read.get(address);
    if (there) take(there); else void source(address).then((s) => {
      if (gone) return s.free(); const other = read.get(address);
      if (other) { s.free(); take(other); } else if (s.src.startsWith('blob:')) { const r = { ...s, shown: 0 }; read.set(address, r); take(r); } else { free = s.free; setSrc(s.src); } // it isn't here after all
    });
    return () => { gone = true; free(); if (mine && !--mine.shown && read.get(address) === mine) { read.delete(address); read.set(address, mine); queueMicrotask(clear); } }; // the last of them now. Later, as the tile that comes may want what this one leaves
  }, [address]);
  return src;
}

interface Act { name: string; job(): void }
// A line at the bottom of the store that goes away by itself.
export const toast = new Live({ text: '', on: false, act: null as null | Act });
const LONG = 12_000;
let timer: ReturnType<typeof setTimeout>;
/** With something that can be done about it, it stays longer. */
export function say(text: string, act: Act | null = null, ms = act ? LONG : 3200) {
  toast.set({ text, on: true, act });
  clearTimeout(timer); timer = setTimeout(() => toast.set({ on: false }), ms);
}

// Ctrl or ⌘ and Z is the *Undo* of the message that is there, or of the removed discs while another one is over theirs, wherever the keyboard is. What was done last is undone first,
// so this goes before the undo that the list of what comes next has of its own (components/Line.tsx), which lasts longer than its message. In a text the keys belong to that, and in a
// room that is being furnished to the furniture.
if (typeof document !== 'undefined') addEventListener('keydown', (e) => {
  const { on, act: its } = toast.now, act = on && its?.name === 'Undo' ? its : taken.now.offer?.act;
  if (!act || keyOf(e).toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || document.querySelector('.deco') || (e.target as Element).closest?.('input:not([type=range]), textarea, select, [contenteditable]')) return;
  e.preventDefault(); e.stopPropagation(); toast.set({ on: false }); act.job();
}, true);

interface Taken { d: Album; gone: number }
interface Offer { act: Act; join(id: string, one: Taken): void }
const taken = new Live({ offer: null as Offer | null }); // what can still be put back. There is never more than one
const names = (discs: Album[]) => new Intl.ListFormat('en-GB').format(discs.map((d) => d.title));
// What one message can put back. A disc that is taken off meanwhile joins the others, and the time begins anew.
// That time is its own: another message only goes over this one, which is there again after it for what is left.
function takenOff(collection: Collection, refresh: () => Promise<void>): Offer {
  const { owner } = collection, discs = new Map<string, Taken>(); let busy = false, until = 0, text = '', end: ReturnType<typeof setTimeout>;
  const there = () => taken.now.offer === me, mine = () => toast.now.on && toast.now.act === act, other = () => (!!taken.now.offer && !there()) || (toast.now.on && toast.now.act?.name === 'Undo' && !mine());
  const offer = (now: string) => { taken.set({ offer: me }); text = now; until = performance.now() + LONG; clearTimeout(end); end = setTimeout(over, LONG); say(text, act); };
  const again = () => { const left = until - performance.now(); if (there() && left > 1000 && !toast.now.on) say(text, act, left); }; // for less it would only flash. The keys still count
  const over = () => { if (there()) taken.set({ offer: null }); clearTimeout(end); if (busy) return; stops.forEach((stop) => stop()); [...discs.keys()].forEach(settled); if (mine()) toast.set({ on: false }); };
  const what = () => (discs.size === 1 ? `Removed ${[...discs.values()][0]!.d.title}` : `Removed ${discs.size} discs`), settled = (id: string) => { discs.delete(id); hasLeft(id); };
  const act = { name: 'Undo', job: async () => {
    if (busy || !there() || collection.owner !== owner) return; // its time is over, or whoever is here now has nothing to do with it
    busy = true; over();
    const back: Album[] = [], not: Album[] = []; let why = '', lost = false;
    await Promise.all([...discs].map(([id, { d, gone }]) => collection.back(d, gone).then(() => { back.push(d); settled(id); }, (e: Refused) => { why = e.message; if (e.status === 0) lost = true; else { not.push(d); settled(id); } })));
    if (lost && collection.owner === owner) { // the answer can be what got lost, and then it is back
      await refresh().catch(() => {});
      for (const [id, { d }] of [...discs]) if (collection.discs.some((a) => idOf(a) === id)) { back.push(d); settled(id); }
    }
    if (discs.size || not.length) await new Promise<void>((ok) => { const look = () => queueMicrotask(() => { if (!other()) { free.forEach((stop) => stop()); ok(); } }), free = [toast.follow(look), taken.follow(look)]; look(); }); // what went wrong is said, but not in place of another way back
    if (collection.owner === owner) {
      if (not.length) why = not.length + back.length + discs.size === 1 ? why : `${names(not)} couldn’t be put back`;
      if (discs.size) offer(why); // it can be tried again
      else if (not.length) say(why);
      else if (back.length && !other()) say(back.length === 1 ? `${back[0]!.title} is back on your shelf` : `${back.length} discs are back on your shelf`);
      requestAnimationFrame(() => { if (document.activeElement === document.body) (document.querySelector<HTMLElement>('#store[open] #page') ?? document.querySelector<HTMLElement>('#browse'))?.focus({ preventScroll: true }); }); // the button that was pressed is gone
    }
    busy = false; if (!there()) over();
  } };
  // One that is added again is there anew, so this has nothing more to do with it. What is here of it stays until that is done.
  const added = (e: Event) => { const { id, asked } = (e as CustomEvent<{ id: string; asked: Promise<unknown> }>).detail; if (!discs.delete(id)) return; asked.catch(() => {}).then(() => hasLeft(id)); if (!there()) return; if (!discs.size) return over(); text = what(); if (mine()) toast.set({ text }); };
  collection.addEventListener('add', added);
  // the message goes a moment before what its button does begins
  const stops = [toast.follow(() => queueMicrotask(again)), collection.follow(() => { if (collection.owner !== owner && there()) over(); }), () => collection.removeEventListener('add', added)];
  const me: Offer = { act, join(id: string, one: Taken) { discs.set(id, one); offer(what()); } };
  return me;
}
/** Takes a disc off the shelf. It is off at once, on every device, and for twelve seconds it can be put back as it was: the server knows what it had. */
async function takeOff(collection: Collection, d: Album, refresh: () => Promise<void>) {
  const id = idOf(d), { owner } = collection;
  leaving.add(id);
  const gone = await collection.remove(d).catch((e) => { hasLeft(id); throw e; });
  if (collection.owner !== owner) return hasLeft(id);
  if (!gone) { hasLeft(id); return say(`Removed ${d.title}`); }
  (taken.now.offer ?? takenOff(collection, refresh)).join(id, { d, gone });
}

// A disc in full, to be played. What is here already is not asked for: somebody's own, what visits them, and the starter disc.
export async function wholeDisc(collection: Collection, d: Disc): Promise<Album> {
  const same = (a: Disc) => idOf(a) === idOf(d), here = collection.withSong(d) ?? collection.find(d) ?? collection.visitors.find(same) ?? starter.find(same) ?? ('tracks' in d ? d as Album : null);
  if (here && !canPlay(here)) throw new Error(whyNot(here));
  const a = here ?? await getAlbum(idOf(d), d);
  if (!a.tracks.length) throw new Error('This one has no tracks to play');
  return a;
}
/** Plays it from the shelf. One that isn't somebody's own only visits: it stands there until it is ejected, and can be added meanwhile. */
export const playDisc = (collection: Collection, a: Album, track?: number) => play(collection.reveal(collection.discs.includes(a) ? a : collection.lend(a, cd.now.front, cd.now.loaded)), track);

// What the buttons on a record do. Guests can play the starter disc; anything else needs an account, so they are asked to sign in and it goes on right after.
// It looks at how things are when it is pressed, so a page full of them has nothing to follow.
export function useDiscs() {
  const router = useRouter(), navigate = useNavigate(), collection = useShelf();
  const refresh = async () => { await router.invalidate({ filter: (r) => r.routeId === '__root__', sync: true }); collection.fill(router.state.matches[0]!.loaderData as Home); };
  const signIn = (d: Disc, song?: number | string, love?: boolean) => navigate({ to: '/sign-in', search: { disc: idOf(d), title: d.title, artist: d.artist, play: song, love, next: router.state.location.href } });
  return {
    async toggle(d: Disc) {
      if (!userIn(router.state)) return void signIn(d);
      const own = collection.find(d);
      if (own) return takeOff(collection, own, refresh);
      await collection.add(d);
      say(`${d.title} is on your shelf`);
    },
    async love(d: Disc, on: boolean) {
      if (!userIn(router.state)) return void signIn(d, undefined, on);
      if (!link.now.up) throw new Error('Hearts can be changed once the server is back.');
      const own = collection.find(d);
      await collection.favourite(d, on);
      if (!own && collection.find(d)) say(`${d.title} is on your shelf`);
    },
    async loveSong(song: Sung, from: From, on: boolean) {
      if (!link.now.up) throw new Error('Hearts can be changed once the server is back.');
      const first = !collection.lovedDisc;
      await collection.loveSong(song, from, on);
      if (first) say('Loved songs is on your shelf');
    },
    async play(d: Disc, song?: { at: number } | { id: string; title: string } | null) {
      touch();
      const from = router.state.location.href;
      if (!userIn(router.state) && !collection.withSong(d) && !collection.find(d)) return void signIn(d, !song ? -1 : 'at' in song ? song.at : song.id); // -1: the disc as a whole
      const a = await wholeDisc(collection, d);
      if (router.state.location.href !== from) return; // went on to something else meanwhile
      navigate({ to: '/' });
      await playDisc(collection, a, !song ? undefined : 'at' in song ? song.at : trackOf(a, song));
    },
    /** Puts a disc, or a song of it, in line: `next` for before the rest. With nothing in the player it just plays. */
    async queue(d: Disc, song: { at: number } | { id: string; title: string } | undefined, next: boolean) {
      touch();
      if (!userIn(router.state) && !collection.withSong(d) && !collection.find(d)) return void signIn(d, !song ? -1 : 'at' in song ? song.at : song.id);
      const a = await wholeDisc(collection, d), t = song && a.tracks['at' in song ? song.at : trackOf(a, song)];
      if (cd.now.undrawn) return void navigate({ to: '/' }); // where it says why nothing plays
      if (!cd.now.loaded) return void await playDisc(collection, a, t && a.tracks.indexOf(t));
      if (!join(waiting(a, t), next)) return say('The line is full.');
      const name = t?.title ?? a.title;
      say(!next ? `${name} is in line` : t ? `${name} plays next` : `${name} goes in after this disc`);
    },
    /** Brings one of somebody's own to the front of the shelf. */
    show: (a: Album) => { home.set({ near: true }); return show(collection.reveal(a)); },
    async radio(from: RadioFrom) {
      touch();
      const at = router.state.location.href, a = await startRadio(from);
      if (router.state.location.href === at) navigate({ to: '/' });
      await playDisc(collection, a);
    },
  };
}
