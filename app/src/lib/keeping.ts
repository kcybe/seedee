// Which records are kept on this device, and fetching them. First what somebody asked for by hand; then, if they
// want their whole collection here, what was added or played last, for as far as the space goes. One thing is
// fetched after another, and only while the server is there. A song it is still getting from YouTube itself is
// left to it, so that none is asked for twice.
import { useSyncExternalStore } from 'react';
import { scansOf } from '~/cd/scans.js';
import { findUploads } from '~/cd/song.js';
import { lyricsAt } from './api';
import { faceOf, idOf, leadOf, type Collection, type Edit } from './collection';
import { followServer, refreshDownloads, serverDone } from './downloads';
import { NotKept, bytesHere, bytesOf, coming, dropRow, dropStrays, isKept, isOf, keepFile, kept, partOf, putRow, rows, saveSettings, settings, songHere, songKey, stir, sure, turn, unsure, type Row } from './kept.ts';
import { useLive } from './live.ts';
import { extrasOf } from './lyrics';
import { learnSong } from './loudness.ts';
import { preferences } from './preferences';
import { HERE, Refused, SLOW, ask, askAgain, keptFile, link, look, nameOf, send, server, heardChanged, shelfChanged, shelfWritten, written } from './server.ts';
import type { Album, Home, Lyrics, Track } from './types';

// Everything a record needs to be whole without the server, in the order it is fetched. What else belongs to a
// record goes in here: give the address the app asks for it at, and ask() and source() find it on this device.
// Only its lyrics come by a way of their own (bringLyrics), because nothing should have to wait for them.
async function* thingsOf(a: Album): AsyncGenerator<Track | string> {
  if (a.art) yield a.art;
  if (a.thumb) yield a.thumb;
  // A mix is drawn here, its cover and its disc. Each song on it shows the cover of its own record.
  if (a.kind === 'Mix') { yield* new Set(a.tracks.flatMap((t) => t.on?.art ?? [])); return yield* a.tracks; }
  yield faceOf(leadOf(a));
  yield* a.tracks;
  const { making, scans } = await ask<{ making: boolean; scans: Record<string, string> }>(scansOf(a));
  yield* Object.values(scans);
  if (making) throw new Error('The server is still looking for scans'); // the others needn't wait for that
  yield scansOf(a);
}

const RATE = 20_000; // bytes in a second of music, until it is here and can be measured
const DAY = 864e5, REST = 10 * 60_000, SOON = 5000;
const COVERS = ''; // the id of what belongs to no record in particular: the covers of the whole shelf

let shelf: Collection | null = null, busy = false, more = false, fetching = '';
let trouble: '' | NotKept['why'] = ''; // what this device says when it takes no more
let ceiling = Infinity;                    // what turned out to fit on it, if that is less than was allowed
let misses = 0, rest = 0;                  // songs in a row that nothing gave us, and until when that is left alone
const lost = new Map<string, number>();    // the songs that nothing gave us, and when
const later = new Map<string, number>();   // records that wait for something, and until when
let sent = 0;                              // goes up with every record that somebody sends away
let singing = false, bad = 0, hush = 0;    // the same for lyrics: whether some are on their way, how many were not to be had, and until when they are left alone
const silent = new Map<string, number>();  // records some of whose lyrics were not to be had, and until when

/** On the computer the server runs on there is nothing to gain. */
export const canKeep = () => server.place !== HERE && typeof indexedDB !== 'undefined';
const ours = () => !!shelf && isOf(shelf.owner); // or the page still shows whoever was here before
// What is pressed on a page is for whoever it shows, and for nobody after them.
function pressed() { if (shelf && !ours()) throw new NotKept(null, 'left'); }
const rowOf = (a: Album) => rows.get(idOf(a));
const missing = (a: Album) => a.tracks.findIndex((t) => !songHere(a, t));
const isWhole = (a: Album) => !!rowOf(a) && missing(a) < 0;
// Some of its songs won't come, which was found out less than a day ago.
const tired = (a: Album) => Date.now() - (rowOf(a)?.trouble ?? 0) < DAY;
const lastUse = (a: Album) => Math.max(a.at ?? 0, rowOf(a)?.played ?? 0);
// What a record takes on this device, or will once it is here.
function spaceOf(a: Album) {
  const row = rowOf(a), have = bytesOf(row?.names ?? []);
  if (isWhole(a)) return have;
  return Math.max(have, row?.size ?? 0, a.tracks.reduce((n, t) => { const id = songHere(a, t); return n + (id ? bytesOf([`/api/stream/${id}`]) : (t.ms || 240_000) / 1000 * RATE); }, 0));
}

// ---------- what should be here ----------
let asked = '', list: Album[] = [];
function wanted(): Album[] {
  const now = `${kept.now.n} ${shelf?.version} ${ceiling}`;
  if (now !== asked) { asked = now; list = choose(shelf?.discs ?? []); }
  return list;
}
function choose(discs: Album[]) {
  const { auto, limit } = settings(), hand = discs.filter((a) => rowOf(a)?.want === 'hand').sort((a, b) => rowOf(a)!.since - rowOf(b)!.since);
  const gone = [...new Set([...leaving, ...held().keys()])].filter((id) => !discs.some((a) => idOf(a) === id));
  let room = Math.min(limit, ceiling) - hand.reduce((n, a) => n + spaceOf(a), 0) - gone.reduce((n, id) => n + bytesOf(rows.get(id)?.names ?? []), 0);
  if (!auto) return hand;
  // The rest in the order they were last added or played, so what wasn't touched for longest is what doesn't fit.
  const others = discs.filter((a) => !['hand', 'no'].includes(rowOf(a)?.want ?? '')).sort((a, b) => lastUse(b) - lastUse(a));
  return [...hand, ...others.filter((a) => { const size = spaceOf(a); if (size > room) return false; room -= size; return true; })];
}
// What is fetched now, if anything can be.
function next(): Album | undefined {
  if (!link.now.up || trouble || Date.now() < rest) return;
  return wanted().find((a) => {
    const all = isWhole(a) || tired(a);
    return !(all && rowOf(a)?.done) && Date.now() > (later.get(idOf(a)) ?? 0) && (all || serverDone(a, missing(a)));
  });
}

// ---------- fetching ----------
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const change = (a: Album, now: Partial<Row>) => putRow(idOf(a), now);
const pieceOf = (name: string, still: () => boolean) => async (from: number, to: number) => {
  if (!still()) throw new Error('Something else goes first');
  const r = await send(name, { headers: { range: `bytes=${from}-${to}` }, priority: 'low' });
  const strange = r.headers.get('content-type')?.startsWith('text/'); // somebody else answers, such as the sign-in page of a hotel
  if (r.ok && !strange) return r;
  await r.body?.cancel();
  throw new Refused('The server doesn’t have this', strange ? 0 : r.status);
};
function fetchFile(name: string, still: () => boolean) { fetching = name; stir(); return keepFile(name, pieceOf(name, still)); }
async function keep(a: Album, address: string) {
  const name = nameOf(address), names = rowOf(a)?.names ?? [];
  if (!names.includes(name)) await change(a, { names: [...names, name] });
  await fetchFile(name, () => next() === a);
  if (next() !== a || !rowOf(a)?.names.includes(name)) throw new Error('Sent away meanwhile');
}
async function keepSong(a: Album, t: Track) {
  if (songHere(a, t) || tired(a) || Date.now() - (lost.get(songKey(t)) ?? 0) < DAY) return;
  let why: unknown = new Refused('No upload of this song could be found', 404);
  const tryAll = async (ids: string[]) => {
    for (const id of ids) try { await keep(a, `/api/stream/${id}`); await change(a, { songs: { ...rowOf(a)?.songs, [songKey(t)]: id } }); misses = 0; return true; } catch (e) { if (!(e instanceof Refused && e.status)) throw e; why = e; }
    return false;
  };
  if (!await tryAll(t.yt) && !await tryAll(await findUploads(a, t, t.yt))) throw why;
}

async function bring(a: Album) {
  const then = sent, since = turn(), goesOn = () => next() === a && then === sent && since === turn(); // sent away and asked for again it begins anew, as what came so far is gone. And what somebody was refused is no matter of who came after them
  // What became of its songs.
  const note = (now: Partial<Row>) => change(a, { ...now, trouble: isWhole(a) ? undefined : tired(a) ? rowOf(a)!.trouble : Date.now() });
  await refreshDownloads(); // a disc that was just added is on its way to the server first
  if (!goesOn()) return;
  try {
    for await (const thing of thingsOf(a)) for (let tries = 1; ; tries++) {
      if (!goesOn()) return;
      try {
        if (typeof thing === 'string') await keep(a, thing);
        else { await keepSong(a, thing); await learnSong(a, thing); } // and how loud it is, for when the server is away
        break;
      } catch (e) {
        if (e instanceof NotKept || !goesOn()) throw e;
        if (!(e instanceof Refused && e.status)) { // the connection broke
          if (!await look()) return;
          if (tries < 3) { await pause(1000 * tries); continue; }
        }
        if (e instanceof Refused && e.status === 401) { rest = Date.now() + REST; return askAgain(); }
        if (typeof thing === 'string') break; // it can do without a picture
        lost.set(songKey(thing), Date.now());
        // YouTube has had enough of us, and asking for more won't change that.
        if (++misses >= 3) { misses = 0; rest = Date.now() + REST; setTimeout(work, REST + 1000); return; }
        break;
      }
    }
  } catch (e) {
    if (e instanceof NotKept) throw e;
    if (!goesOn()) return;
    if (!(e instanceof Refused && e.status)) { later.set(idOf(a), Date.now() + SOON); setTimeout(work, SOON + 500); return void await note({}); }
  }
  await note({ done: true });
}
// The covers of the discs that aren't kept as well, so that the shelf looks as it does. One that can't be had is asked for once.
// Says whether it got to the end.
const without = new Set<string>();
async function covers(): Promise<boolean> {
  const names = [...new Set((shelf?.discs ?? []).flatMap((a) => (a.thumb ? [nameOf(a.thumb)] : [])))], had = rows.get(COVERS)?.names ?? [];
  if (!settings().auto && ![...rows.keys()].some((id) => id !== COVERS)) return true;
  if (names.join() !== had.join()) await putRow(COVERS, { want: 'hand', since: 0, names, songs: {} });
  for (const name of names) if (!isKept(name) && !without.has(name)) {
    if (!link.now.up || !shelf || next()) return false;
    await fetchFile(name, () => link.now.up && !!shelf).catch((e) => { if (e instanceof NotKept) throw e; if (link.now.up) without.add(name); });
  }
  return true;
}

// A record that is here gets its lyrics while the next one comes. The server asks around for each song, so
// this asks for one at a time and then waits for as long as that took. What nobody gives us is tried again
// another day, and a record is no less whole without it.
const lacksLyrics = (a: Album) => !rowOf(a)?.lyrics && Date.now() > (silent.get(idOf(a)) ?? 0) && (isWhole(a) || (tired(a) && a.tracks.some((t) => songHere(a, t))));
async function bringLyrics(a: Album) {
  const since = turn(); let all = true;
  const get = async (address: string) => {
    const name = nameOf(address), began = Date.now(), still = () => link.now.up && since === turn() && !!shelf?.discs.includes(a) && !!rowOf(a)?.names.includes(name);
    if (isKept(name)) return true;
    if (began - (lost.get(name) ?? 0) < DAY) return all = false;
    if (rowOf(a) && !rowOf(a)!.names.includes(name)) await change(a, { names: [...rowOf(a)!.names, name] });
    try {
      await keepFile(name, pieceOf(name, still));
      if (!still()) { void work(); throw new Error('Sent away meanwhile'); }
      return true;
    } catch (e) {
      if (e instanceof NotKept || !still() || !await look()) throw e;
      if (e instanceof Refused && e.status === 401) { hush = Date.now() + REST; askAgain(); throw e; }
      lost.set(name, Date.now());
      if (++bad % 3 === 0) { hush = Date.now() + REST; setTimeout(sing, REST + 1000); }
      return all = false;
    } finally { await pause(Math.min(Date.now() - began, SOON)); }
  };
  for (let n = 0; n < a.tracks.length; n++) {
    if (Date.now() < hush) return;
    const plain = lyricsAt(a, n), file = await get(plain) && await keptFile(plain);
    if (!file) continue;
    const { translateTo, pronounce } = preferences.now, more = extrasOf(JSON.parse(await file.text()) as Lyrics, translateTo, pronounce);
    if (more.to || more.say) await get(lyricsAt(a, n, more));
  }
  if (all && rowOf(a)) await change(a, { lyrics: true }); else silent.set(idOf(a), Date.now() + DAY);
}
async function sing() {
  if (singing) return;
  singing = true;
  // It was sent away, the server is gone, or this device takes no more.
  for (let a, since = turn(); link.now.up && Date.now() > hush && (a = wanted().find(lacksLyrics)); since = turn()) await bringLyrics(a).catch((e) => { if (e instanceof NotKept) hush = Date.now() + REST; else if (link.now.up && since === turn()) silent.set(idOf(a!), Date.now() + REST); });
  singing = false;
}

// Discs that were just taken off the shelf and can still be put back (takeOff in use.ts), in this window or another one. What is here of them stays until then. Each window says over and
// over which it has, so those of one that was closed are nobody's after a moment. Two can have the same one.
const NAME = 'seedee.leaving', HOLDS = 15_000, ME = Math.random().toString(36).slice(2), leaving = new Set<string>();
let holding: ReturnType<typeof setInterval> | undefined, looking: ReturnType<typeof setTimeout> | undefined;
// Until when each is held, by the disc and the window that has it. A time that is much too far off is from before the clock was changed.
function holds(): [string, number][] { try { const now = Date.now(); return Object.entries(JSON.parse(localStorage.getItem(NAME) ?? '{}') as Record<string, number>).filter(([, until]) => until > now && until < now + 2 * HOLDS); } catch { return []; } }
// Says anew what this window has, and leaves what others said.
function holdOn() {
  const all = [...holds().filter(([k]) => !k.endsWith(` ${ME}`)), ...[...leaving].map((id) => [`${id} ${ME}`, Date.now() + HOLDS])];
  try { if (all.length) localStorage.setItem(NAME, JSON.stringify(Object.fromEntries(all))); else localStorage.removeItem(NAME); } catch { /* then only this window knows */ }
}
/** By the disc alone, whichever window has it. */
function held() { const all = new Map<string, number>(); for (const [k, until] of holds()) { const id = k.slice(0, k.lastIndexOf(' ')); all.set(id, Math.max(until, all.get(id) ?? 0)); } return all; }
/** This one can be put back from now on, until hasLeft(). */
export function leaves(id: string) { leaving.add(id); holdOn(); holding ??= setInterval(holdOn, HOLDS / 3); }
/** It can't any more, or it is back. */
export function hasLeft(id: string) { leaving.delete(id); holdOn(); if (!leaving.size) { clearInterval(holding); holding = undefined; } void work(); }
// A disc that isn't on the shelf here can be on the server's: it was put back, and the answer to that got lost. So the server is asked before anything goes, and without an answer nothing does.
async function offShelf() {
  const off = () => {
    const all = [...rows.keys()].filter((id) => id !== COVERS && !leaving.has(id) && !shelf!.discs.some((a) => idOf(a) === id)), theirs = held(), wait = all.flatMap((id) => theirs.get(id) ?? []);
    if (wait.length) { clearTimeout(looking); looking = setTimeout(work, Math.max(...wait) - Date.now() + 500); } // the other window may be closed before it lets go
    return all.filter((id) => !theirs.has(id));
  };
  const first = off(); if (!first.length) return [];
  // The question can also get lost while the server answers all others, and whatever is still to come here waits for this.
  const since = turn(), late = new Promise<null>((ok) => { setTimeout(ok, SLOW, null); }), home = await Promise.race([ask<Home>('/api/home').catch(() => null), late]);
  if (since !== turn() || !shelf || !home?.own || home.user?.id !== shelf.owner) return [];
  const there = new Set([...home.own.starters, ...home.own.added.map(idOf)]);
  return off().filter((id) => first.includes(id) && !there.has(id)); // one that could still be put back when this was asked can be back by now
}
// What has no place here any more goes: discs that left the shelf, and those that came by themselves and have to make room.
async function sweep() {
  if (!shelf || !ours()) return;
  const off = await offShelf(); if (!shelf || !ours()) return;
  const on = new Map(shelf.discs.map((a) => [idOf(a), a])), stay = new Set(wanted().map(idOf)), since = turn();
  for (const [id, row] of [...rows]) if (id !== COVERS) {
    if (since !== turn()) return; // somebody else is here, who can have the same discs
    const a = on.get(id);
    if (!a) { if (off.includes(id)) await dropRow(id); }
    else if (row.want === 'auto' && row.names.length && !stay.has(id) && (settings().auto || !isWhole(a))) await dropRow(id, { size: spaceOf(a) });
  }
  await dropStrays();
}
async function work() {
  for (let c; (c = coming()); ) await c; // or it would look as if there were nothing here
  await written();
  if (busy) return void (more = true);
  if (!ours() || !link.now.up) return;
  busy = true; more = false;
  try {
    await sweep();
    while (!trouble && link.now.up && ours()) {
      await written();
      const a = next();
      if (!a) { if (await covers()) break; continue; }
      await shelfWritten(); // first, or the app could be closed with a disc here and no shelf
      void sing();
      try { await bring(a); } catch (e) {
        if (!(e instanceof NotKept) || e.why === 'left') throw e;
        // No room, though it was allowed: what came by itself makes some, if there is anything.
        const before = ceiling = bytesHere();
        await sweep();
        if (e.why === 'refused' || bytesHere() >= before) trouble = e.why;
      }
      fetching = '';
      await sweep();
    }
  } catch (e) { if (e instanceof NotKept && e.why !== 'left') trouble = e.why; } finally { busy = false; fetching = ''; stir(); void sing(); if (more) void work(); }
}

// A burned disc was written again: what came off it makes room, and what came on it is still to be fetched, lyrics and all.
async function rewritten(e: Event) {
  const { album: a, before } = (e as CustomEvent<Edit>).detail; await coming();
  const row = rowOf(a);
  if (!row || !ours()) return;
  const stays = new Set(a.tracks.map(songKey)), songs = { ...row.songs }, off = new Set<string>();
  for (const key of before.map(songKey)) if (!stays.has(key) && songs[key]) { off.add(nameOf(`/api/stream/${songs[key]}`)); delete songs[key]; }
  await change(a, { songs, names: row.names.filter((n) => !off.has(n)), lyrics: false, done: false, trouble: undefined });
  void work();
}

// ---------- for as long as somebody is signed in ----------
function afresh() { trouble = ''; ceiling = Infinity; rest = misses = hush = bad = 0; for (const m of [later, lost, silent]) m.clear(); }
export function followKept(collection: Collection) {
  if (!canKeep()) return () => {};
  const keep = () => void shelfChanged(collection.discs, collection.loved), changed = () => { keep(); void work(); }, heard = (e: Event) => void heardChanged(collection.owner, collection.lately, (e as CustomEvent<{ cleared: boolean }>).detail.cleared);
  const stops = [link.follow(() => { if (link.now.up) { void refreshDownloads(); void work(); } }), followServer(() => void work())];
  shelf = collection; afresh(); stir();
  collection.addEventListener('change', changed); collection.addEventListener('heart', keep); collection.addEventListener('heard', heard); collection.addEventListener('edit', rewritten);
  void work();
  return () => { shelf = null; stops.forEach((f) => f()); collection.removeEventListener('change', changed); collection.removeEventListener('heart', keep); collection.removeEventListener('heard', heard); collection.removeEventListener('edit', rewritten); };
}

/** A disc was played on this device, as the history counts it. What that is longest ago for makes room first. A disc that is only visiting has no part in that. */
export async function playedHere(a: Album, at: number) {
  await coming();
  if (ours() && shelf!.discs.includes(a) && (rowOf(a) || settings().auto) && rowOf(a)?.played !== at) change(a, { played: at }).then(work, () => {});
}

// ---------- what somebody can do ----------
function again() {
  afresh();
  void navigator.storage?.persist?.(); // or the browser may clear it when it wants the room
  void work();
}
export async function keepHere(a: Album) { pressed(); await change(a, { want: 'hand', since: Date.now(), trouble: undefined }); again(); }
/** It doesn't come back by itself. */
export async function letGo(a: Album) { pressed(); sent++; await dropRow(idOf(a), settings().auto ? { want: 'no', since: Date.now() } : undefined); again(); }
export async function keepAll(auto: boolean) {
  pressed(); const now = Date.now();
  await saveSettings({ auto });
  if (auto) for (const [id, row] of [...rows]) if (row.want === 'no' && row.since < now) await dropRow(id); // what was taken off since then stays off
  again();
}
export async function allow(limit: number) { pressed(); await saveSettings({ limit }); again(); }
export async function removeAll() {
  pressed();
  await saveSettings({ auto: false });
  for (const id of [...rows.keys()].filter((id) => id !== COVERS)) await dropRow(id);
  await dropRow(COVERS); // last, because they are fetched for as long as there is a disc
  void work(); // which clears away what was still on its way
}

// ---------- what there is to see ----------
/** Whether there is anything to play of a disc now. */
export const canPlay = (a: Album) => link.now.up || a.tracks.some((t) => songHere(a, t));
export const whyNot = (a: Album) => `${a.title} isn’t on this device, and the server can’t be reached.`;

// `n` of its songs are here, and `part` of all it takes, from 0 to 1. `waits` for the server to be back, to have it, or for its turn.
export interface Here { is: 'no' | 'waiting' | 'coming' | 'partly' | 'whole'; n: number; part: number; waits?: 'away' | 'server' | 'turn' | NotKept['why'] }
export function hereIs(a: Album): Here {
  const n = a.tracks.filter((t) => songHere(a, t)).length, part = n / a.tracks.length;
  if (isWhole(a)) return { is: 'whole', n, part: 1 };
  if (!wanted().includes(a)) return { is: 'no', n, part };
  if (trouble) return { is: 'waiting', n, part, waits: trouble };
  if (!link.now.up) return { is: 'waiting', n, part, waits: 'away' };
  if (tired(a)) return { is: 'partly', n, part };
  if (fetching && rowOf(a)?.names.includes(fetching) && next() === a) {
    const song = fetching.split('/api/stream/')[1], some = song && !Object.values(rowOf(a)!.songs).includes(song) ? partOf(fetching) : 0; // what there is of the one under way
    return { is: 'coming', n, part: part + some / a.tracks.length };
  }
  return { is: 'waiting', n, part, waits: serverDone(a, Math.max(0, missing(a))) ? 'turn' : 'server' };
}
/** Nothing where nothing can be kept, and also while it isn't known yet what is. */
export function useHere(a?: Album | null): Here | null { useLive(kept); useLive(link); return a && canKeep() && !unsure() ? hereIs(a) : null; }
const discsHere = () => (shelf?.discs ?? []).filter((a) => a.tracks.some((t) => songHere(a, t))).length;
/** How many that is for sure, for who is about to lose them. */
export const discsForSure = async () => { await sure(); return discsHere(); };
/** How many discs there is something of here. */
export const useDiscsHere = () => useSyncExternalStore(kept.follow, discsHere, discsHere);
/** How much is here, for the account. */
export function useDevice() {
  useLive(kept);
  return { ...settings(), known: !unsure(), trouble, bytes: bytesHere(), discs: discsHere() };
}
