// What was heard on this device, until the server has it (cd/ears.js says what counts). Plays wait here when
// the server can't be reached or the window was closed, and go to the account they belong to and no other.
// One that is told twice, or while it still goes on, is kept once: with the most that was heard of it.
import { forgetPlays, sendPlays } from './api';
import { idOf, leadOf, recordOf, type Collection } from './collection';
import { Ears } from '../cd/ears.js';
import { playedHere } from './keeping';
import { lineFor } from './line.ts';
import { whose } from './kept.ts';
import { preferences } from './preferences';
import { link, server } from './server.ts';
import type { Album, Play, Track, User } from './types';

interface Listener { whose: string; user: string; gone?: boolean } // an account on a server, and its number there
interface Waiting extends Listener { play: Play }
const NAME = 'seedee.plays', BATCH = 20;
const read = (): Waiting[] => { try { return JSON.parse(localStorage.getItem(NAME) ?? '[]'); } catch { return []; } };
const write = (all: Waiting[]) => { try { if (all.length) localStorage.setItem(NAME, JSON.stringify(all)); else localStorage.removeItem(NAME); } catch { /* there is no room, and the music matters more */ } };
const same = (a: Listener, b: Listener) => a.whose === b.whose;

let me: Listener | null = null;
const nobody: Listener = { whose: '', user: '' }; // somebody whose history is off
/** Whose is what is heard now. Nobody's, for a guest. */
export const listener = () => me?.whose ?? '';
let shelf: Collection | null = null; // which wants to know what was last heard on it
const onShelf = ({ disc, mix, album: title, artist, at }: Play) => shelf?.heard([...(disc ? [{ id: disc, title, artist }] : []), ...(mix ? [{ id: mix, title: '', artist: '', kind: 'Mix' }] : [])], at);
/** Who is listening from now on, and what is theirs. A guest has no history. */
export function listenFor(user?: User | null, collection: Collection | null = null) {
  const now = user ? whose(server.place, user) : '';
  shelf = user ? collection : null;
  if (now !== (me?.whose ?? '')) { me = user ? { whose: now, user: user.id } : null; for (const w of me ? read() : []) if (same(w, me!)) onShelf(w.play); }
  lineFor(now);
  void tellServer();
}

function keep(who: Listener, play: Play, rest: boolean, disc: Album) {
  playedHere(disc, play.at);
  if (who === nobody || who.gone) return;
  write([...read().filter((w) => !(same(w, who) && w.play.at === play.at)), { ...who, play }]);
  if (me && same(who, me)) onShelf(play);
  if (rest) void tellServer();
}

// ---------- to the server ----------
let telling: Promise<void> | null = null, misses = 0, timer: ReturnType<typeof setTimeout> | undefined;
export const tellServer = () => (telling ??= tell().finally(() => { telling = null; }));
async function tell() {
  clearTimeout(timer);
  for (;;) {
    const who = me, some = who ? read().filter((w) => same(w, who)).slice(0, BATCH) : [];
    if (!who || !some.length || !link.now.up) return; // it goes on once the server is back
    try { await sendPlays(who.user, some.map((w) => w.play)); misses = 0; } catch { timer = setTimeout(tellServer, Math.min(30_000 * 2 ** misses++, 15 * 60_000)); return; }
    write(read().filter((w) => !some.some((s) => same(w, s) && w.play.at === s.play.at && w.play.heard === s.play.heard))); // more may have been heard meanwhile
  }
}

export async function clearHistory() { await forgetPlays(); forgetWaiting(); shelf?.unheard(); }
/** What waits for this account is never told: its history was cleared, or it is gone itself. */
export function forgetWaiting() {
  if (!me) return;
  const { whose, user } = me;
  write(read().filter((w) => w.whose !== whose));
  me.gone = true; me = { whose, user }; // what plays now starts afresh
}

// ---------- from the player ----------
// The cover at its own address: ours has a size, and a key that stops working.
const cover = (art?: string | null) => (art && new URL(art, location.href).searchParams.get('u')?.replace(/=w\d+-h\d+[^/]*$/, '')) || undefined;

let rest = () => {};
/** Tells everything there is to tell, for when the listener leaves. */
export const settle = () => { rest(); return tellServer(); };

/** Listens to the player. Gives what it calls when it begins a song. `upload` says which one plays. */
export function hearing(deck: EventTarget & { el: HTMLAudioElement; volume: number }, upload: () => string) {
  const ears = new Ears(deck, () => me && (preferences.now.history ? me : nobody), keep);
  let on: { song: string } | null = null;
  // a song without an upload of its own is known by the one that was found for it
  deck.addEventListener('playing', () => { if (on && !on.song) on.song = upload(); });
  rest = () => ears.rest();
  addEventListener('pagehide', rest); link.follow(() => { if (link.now.up) void tellServer(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  return (a: Album, t: Track) => {
    const from = recordOf(a, t); // a song on a mix counts for its own record, or for none, because the mix is gone one day
    on = { song: t.yt[0] ?? '' };
    ears.begin(Object.assign(on, { title: t.title, artist: t.by ?? a.artist, artistId: t.by ? t.byId : leadOf(a).id, album: from.title ?? t.title, disc: from.id, art: cover(from.art), ms: t.ms, ...(a.kind === 'Mix' && { mix: idOf(a) }) }), a);
  };
}
