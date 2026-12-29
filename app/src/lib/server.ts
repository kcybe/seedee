// The server this app is talking to: where it is, who we are to it, and whether it answers. What it said and
// what is kept on this device (kept.ts) stand in for it while it doesn't.
import { fileOf, homeKept, isKept, meet, removeAccount, somethingHere, songHere, soon } from './kept.ts';
import { Live } from './live.ts';
import { forgetSearches } from './recent.ts';
import { forgetStill } from './still.ts';
import type { Album, Home, Preferences, Room, ServerInfo, Track } from './types.ts';

// `place` is what the choice is remembered by: "here" for the server the app runs itself (its address
// can change), an address for one somewhere else, and "" for the server this page came from.
interface Pass { token: string; key: string } // what signing in gives: one for asking, one for songs and pictures
interface Kept { place: string | null; passes: Record<string, Pass>; leaving: string[] } // `leaving`: where somebody signed out whose things may still be on this device
const NAME = 'seedee.server';
const read = (): Kept => { try { return { place: null, passes: {}, leaving: [], ...JSON.parse(localStorage.getItem(NAME) ?? '{}') }; } catch { return { place: null, passes: {}, leaving: [] }; } };
const write = (change: Partial<Kept>) => localStorage.setItem(NAME, JSON.stringify({ ...read(), ...change }));

export const HERE = 'here';
export const server = { place: '', address: '' };
export const isApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const chosen = () => read().place;

export function connectTo(place: string, address: string) { Object.assign(server, { place, address }); write({ place }); pass = read().passes[place] ?? null; clearLeft(); }
export const forgetServer = () => write({ place: null });

let pass: Pass | null = null; // of whoever this page shows. Another tab can have signed them out since, and somebody in.
export function setPass(now: Pass) { clearLeft(); write({ passes: { ...read().passes, [server.place]: now } }); pass = now; }
/** Whether who this page shows is still signed in on this device, as far as that is known here. */
export const signedIn = () => !!pass && read().passes[server.place]?.token === pass.token;
// The window can be closed before all of somebody's things are gone from this device, or its database not open at all. Then the next one goes on with it.
let clears = 0;
const clear = async (place: string) => { const n = ++clears; await removeAccount(place, () => read().passes[place]?.key); if (n === clears) write({ leaving: read().leaving.filter((p) => p !== place) }); }; // or somebody else has left since
function clearLeft() { const { place } = server; if (read().leaving.includes(place)) clear(place).catch(() => {}); }
/** They are signed out. What was kept on this device goes too, unless another tab signed somebody in since: then this one goes on with that. */
export async function letGo() {
  const { [server.place]: kept, ...others } = read().passes, was = pass;
  pass = kept && kept.token !== was?.token ? kept : null;
  last = null;
  if (pass || !was) return;
  write({ passes: others, leaving: [...new Set([...read().leaving, server.place])] }); forgetStill(); forgetSearches(server.place);
  await soon(clear(server.place)).catch(() => {});
}

// ---------- whether it answers ----------
export const link = new Live({ up: true, refused: 0 }); // `refused`: how often it didn't know us any more
let looking: Promise<boolean> | null = null, looked = -Infinity, wait = 0, next: ReturnType<typeof setTimeout> | undefined, away = new AbortController();

// A time limit of which only the part counts that the page could have heard an answer in. A page that is busy
// drawing overruns a plain one with the answer already there, and then takes a server next door for gone. So of
// what has passed since the turn before, no more than a second counts. A hidden page draws nothing, and gets its
// turns seldom, down to one a minute: there all of it counts.
function patience(ms: number) {
  const over = new AbortController();
  let left = ms, then = performance.now();
  const turn = () => setTimeout(() => {
    const now = performance.now();
    left -= document.hidden ? now - then : Math.min(now - then, 1000); then = now;
    if (left > 0) turn(); else over.abort();
  }, Math.min(left, 100));
  turn();
  return over.signal;
}
// The last question about a server got an answer that wasn’t one, such as a refused connection. That is not the same as
// running out of time, which a server does that is there but not ready, and may be worth waiting for.
export let turnedAway = false;
// Is there a Seedee server at this address?
export async function greet(address: string, ms = 8000): Promise<ServerInfo | null> {
  const time = patience(ms), r = await fetch(`${address}/api/server`, { credentials: 'omit', signal: time }).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => null) as ServerInfo | null : null;
  turnedAway = !d?.seedee && !time.aborted;
  return d?.seedee ? d : null;
}
/** The same for the server somebody has their collection on, which was asked for that as well (`ahead`): with that answer there, there is no need for this one. */
export const met = (address: string, ms: () => Promise<number>) => Promise.race([ms().then((n) => greet(address, n)).then((d) => !!d), new Promise<boolean>((ok) => { void aheadOf(address)?.then((r) => { if (r?.ok && r.headers.get('content-type')?.includes('json')) ok(true); }); })]); // not what a hotel answers to everything
export function setLink(up: boolean) {
  clearTimeout(next);
  if (up) wait = 0;
  else {
    away.abort(); away = new AbortController(); // whoever still waits for an answer needn't
    next = setTimeout(look, wait = Math.min(20_000, 2000 + wait * 1.5));
  }
  link.set({ up });
}
/** See whether the server is there. While it isn't, this happens again by itself. */
export function look(): Promise<boolean> {
  if (performance.now() - looked < 1000) return Promise.resolve(link.now.up);
  return looking ??= greet(server.address, link.now.up ? 6000 : 3000).then((there) => { looking = null; looked = performance.now(); setLink(!!there); return !!there; });
}
/** The server doesn't know us any more: somebody signed this device out from another one. The page then asks again who is looking. */
export const askAgain = () => link.set({ refused: link.now.refused + 1 });
/** Waits until the server is there, which it usually is. */
export const serverBack = () => new Promise<void>((ok) => { if (link.now.up) return ok(); const stop = link.follow(() => { if (link.now.up) { stop(); ok(); } }); });
if (typeof document !== 'undefined') {
  const now = () => { looked = -Infinity; void look(); };
  for (const e of ['online', 'offline']) addEventListener(e, now);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) now(); }); // the computer may have woken up somewhere else
}

// ---------- songs and pictures ----------
// The address of a song or a picture on the server. An <audio> or a texture can't say who is asking, so the address does.
export function at(path: string) {
  if (!path.startsWith('/api/')) return path;
  return `${server.address}${path}${pass ? `${path.includes('?') ? '&' : '?'}key=${pass.key}` : ''}`;
}
/** The same without the server and the key, which change. What is kept on this device goes by this. */
export const nameOf = (address: string) => (address.startsWith(`${server.address}/api/`) ? address.slice(server.address.length).replace(/[?&]key=[^&]*$/, '') : address);
export const isHere = (address: string) => isKept(nameOf(address));
export const keptFile = (address: string) => fileOf(nameOf(address));

/** Where a song or a picture comes from: this device if it is kept here, or else the server. Give it back with `free` when it is no longer shown or played. */
export async function source(address: string): Promise<{ src: string; free(): void }> {
  const file = await keptFile(address);
  if (!file) return { src: at(nameOf(address)), free() {} }; // an address out of an answer has a key already
  const src = URL.createObjectURL(file);
  return { src, free: () => URL.revokeObjectURL(src) };
}

/** The uploads of a song in the order to try them: the one on this device first, and only that while there is no server. */
export function uploadsOf(a: Album, t: Track) {
  const id = songHere(a, t);
  return id ? [id, ...(link.now.up ? t.yt.filter((o) => o !== id) : [])] : link.now.up ? [...t.yt] : [];
}

// ---------- asking ----------
export class Refused extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status; } }
export const NO_ANSWER = 'The server didn’t answer. Check your connection and try again.';
export const SLOW = 6000; // after this long without an answer it is time to see whether anybody is there

/** Send the server something, as whoever is signed in. */
export const send = (path: string, { headers, signal, ...init }: RequestInit = {}) => fetch(server.address + path, {
  ...init, credentials: 'omit', signal: signal ? AbortSignal.any?.([signal, away.signal]) ?? signal : away.signal,
  headers: { ...(pass && { authorization: `Bearer ${pass.token}` }), ...headers },
}).catch(() => { void look(); throw new Refused(NO_ANSWER, 0); });

// Pictures in an answer come out with their full address.
// `JSON.parse` could do that by itself, but takes four times as long when it has to ask about everything it finds.
const open = (text: string) => addressed({ '': JSON.parse(text) })[''];
// What people wrote stays as it is. The key belongs to who is looking, and one put into a line of theirs that began like an address would be saved with it.
const WRITTEN = new Set(['line', 'name', 'title', 'artist', 'by']);
function addressed(o: any) {
  for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (v.startsWith('/api/') && !WRITTEN.has(k)) o[k] = at(v); } else if (v && typeof v === 'object') addressed(v); }
  return o;
}
const answerHere = async (path: string) => { const file = await fileOf(path); return file && open(await file.text()); };

interface Question { method?: string; body?: unknown; file?: Blob; signal?: AbortSignal; keepalive?: boolean } // `keepalive`: it gets there also if the window is closed meanwhile
/** Ask the server something. An answer counts for whoever asked: if this page shows somebody else by the time it comes,
 * it is asked again for them, and what was to be changed is no business of theirs. */
export async function ask<T>(path: string, how: Question = {}): Promise<T> {
  const mine = pass, answer = await reach<T>(path, how).catch((e: Refused) => e);
  if (pass !== mine && (how.method ?? 'GET') === 'GET') return ask(path, how);
  if (pass !== mine && mine) throw new Refused('You signed out before the server answered.', 401); // all that a guest sends is to sign in
  if (answer instanceof Error) throw answer;
  return answer;
}
// While the server is away, an answer that is kept on this device will do.
async function reach<T>(path: string, { method = 'GET', body, file, signal, keepalive }: Question): Promise<T> {
  const here = async () => (method === 'GET' && await answerHere(path)) || null;
  if (!link.now.up) {
    const answer = await here();
    if (answer) return answer;
    if (!(await look())) throw new Refused(NO_ANSWER, 0);
  }
  const slow = file ? undefined : setTimeout(look, SLOW);
  try {
    const r = await send(path, { method, signal, keepalive, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(file && { 'content-type': 'application/octet-stream' }) }, body: file ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const answer = await r.text().then(open).catch(() => null);
    if (answer === null) { void look(); throw new Refused(NO_ANSWER, 0); } // somebody else, such as the sign-in page of a hotel
    if (!r.ok) throw new Refused(answer.error ?? NO_ANSWER, r.status);
    return answer as T;
  } catch (e) {
    const answer = (e as Refused).status === 0 && await here();
    if (answer) return answer;
    throw e;
  } finally { clearTimeout(slow); }
}

// ---------- who is looking and what they own ----------
// What is on the shelf is asked for before anything else, by public/look.js on the web page, where that is before the app itself has come. It counts once, for whom it was asked for.
interface Ahead { address: string; token: string; at: number; answer: Promise<Response | null> }
const early = globalThis as unknown as { ahead?: Ahead };
const aheadOf = (address: string) => (early.ahead?.address === address ? early.ahead.answer : undefined);
export function askAhead(place: string, address: string) {
  const token = read().passes[place]?.token; if (!token || early.ahead) return;
  early.ahead = { address, token, at: performance.now(), answer: fetch(`${address}/api/home`, { credentials: 'omit', headers: { authorization: `Bearer ${token}` } }).catch(() => null) };
}
async function askedAhead(ahead: Ahead): Promise<Home | null> {
  const slow = setTimeout(look, SLOW), gone = new Promise<null>((ok) => away.signal.addEventListener('abort', () => ok(null), { once: true }));
  const whole = ahead.answer.then((r) => (r?.ok ? r.text().then(open) as Promise<Home> : null)).catch(() => null); // it can also go silent in the middle
  const home = await Promise.race([whole, gone]); clearTimeout(slow);
  return ahead.token === pass?.token ? home : null; // or somebody else was signed in meanwhile
}
// A question can also get lost while the server answers all others. So one that has waited for too long is asked again, and the first answer counts.
async function askHome(): Promise<Home> {
  const { ahead } = early, again = () => ask<Home>('/api/home'); delete early.ahead;
  if (!ahead || ahead.address !== server.address || ahead.token !== pass?.token || !link.now.up) return again();
  const first = askedAhead(ahead), late = new Promise<null>((ok) => { setTimeout(ok, Math.max(0, SLOW - (performance.now() - ahead.at)), null); });
  return await Promise.race([first, late]) ?? Promise.race([again(), first.then((home) => home ?? new Promise<never>(() => {}))]);
}
// If the connection drops, what we knew stays; it is also there the next time the app opens without a server.
let last: { place: string; key?: string; home: Home } | null = null;
const homeHere = async () => {
  if (last?.place === server.place && last.key === pass?.key) return last.home;
  const text = pass && await soon(homeKept(server.place, pass.key, about(server.place, pass))).catch(() => null);
  return text ? open(text) as Home : null;
};
const textOf = (home: Home) => JSON.stringify(home, (_, v) => (typeof v === 'string' ? nameOf(v) : v));
// What kept.ts can’t know by itself of whoever has this pass.
const about = (place: string, { token, key }: Pass) => ({ still: () => read().passes[place]?.token === token, home: () => (last?.place === place && last.key === key ? textOf(last.home) : '') });
const hello = (user: NonNullable<Home['user']>, home?: string) => { const { place } = server, mine = pass!; return meet(place, user, mine.key, home, about(place, mine)).catch(() => {}); }; // a browser may have nowhere to keep it
let writing = Promise.resolve();
/** What is being written down by now. Until then it isn’t known either what was chosen in another window. */
export const written = () => writing;
async function keepAsHome(home: Home) {
  clearTimeout(writes); writes = undefined; last = { place: server.place, key: pass?.key, home };
  if (pass && home.user) await (writing = hello(home.user, textOf(home)));
}
// To write all of it down takes a moment, and when the app opens the shelf would wait for that: so it comes after, that one time. What changes meanwhile is written at once, and this then isn't any more.
let writes: ReturnType<typeof setTimeout> | undefined, opened = false;
function keepSoon(home: Home) {
  if (opened) return void keepAsHome(home);
  opened = true; last = { place: server.place, key: pass?.key, home };
  if (!pass || !home.user) return;
  void hello(home.user);
  writes = setTimeout(shelfWritten, 700);
}
/** Writes it down now if that is still to come. A disc on this device is no use without it: the app would have no shelf to open with. */
export async function shelfWritten() { if (writes !== undefined && last?.place === server.place && last.key === pass?.key) await keepAsHome(last.home); }
/** What is on the shelf now, when discs or hearts came or went since the server was asked. */
export async function shelfChanged(discs: Album[], favourites: string[]) {
  if (last?.home.user) await keepAsHome({ ...last.home, own: { ...last.home.own!, ...(last.home.own?.favourites && { favourites }), starters: discs.flatMap((a) => a.slug ?? []), added: discs.filter((a) => !a.slug) } }); // a server that is older than this app has no favourites
}
/** And when each was last heard. If their history was cleared, how long goes as well. */
export async function heardChanged(user: string | undefined, now: Record<string, number>, cleared: boolean) {
  const home = last?.home;
  if (!user || home?.user?.id !== user || !home.own?.last) return; // an older server says nothing of it
  const own = { ...home.own, last: now, ...(cleared && { played: {} }) };
  if (writes !== undefined && !cleared) last!.home = { ...home, own }; else await keepAsHome({ ...home, own });
}
/** The same for what somebody chose. */
export async function choiceChanged(change: Preferences) {
  const home = last?.home;
  if (home?.user) await keepAsHome({ ...home, user: { ...home.user, preferences: { ...home.user.preferences, ...change } } });
}
/** And of their room, which is only kept with the rest for who starts in it. */
export async function roomChanged(room: Room) { if (last?.home.user && last.home.room !== undefined) await keepAsHome({ ...last.home, room }); }
export async function getHome(): Promise<Home> {
  const known = async () => { const home = await homeHere(); if (home) last = { place: server.place, key: pass?.key, home }; return home; };
  const home = !link.now.up && await known();
  if (home) { delete early.ahead; return home; } // that was asked for the way things are now, and by the next time they may not be
  try {
    const now = await askHome();
    if (!now.user) { await letGo(); if (pass) return getHome(); } // signed out from another device or tab
    keepSoon(now); // nobody waits for what is kept here: it can be slow, and what depends on it waits by itself
    return now;
  } catch (e) {
    const home = (e as Refused).status === 0 && await known();
    if (home) return home;
    throw e;
  }
}
/** Whether the app can open at this place without its server, because something is kept here to play. Some browsers are slow to say so, or never do: `ms` is how long to wait for that. */
export async function opensAlone(place: string, ms?: number) {
  const known = read().passes[place]; if (!known) return false;
  const here = homeKept(place, known.key, about(place, known)).then((h) => !!h && somethingHere(), () => false);
  return ms === undefined ? here : Promise.race([here, new Promise<false>((ok) => { setTimeout(ok, ms, false); })]);
}
