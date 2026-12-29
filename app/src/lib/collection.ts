// The discs on somebody's shelf, in shelf order. The server keeps them, so they are the same on every
// device. Tells 'change' (with what came and went), 'order' when others are shown or in another order, and 'heart'.
// Visitors stand there too: whatever is played and isn't somebody's own, be it a record or a mix. They are on
// this device alone, and gone once they are ejected or the app is closed.
// One that somebody burned can be written again: that tells 'edit', with what was on it before. So can the disc of
// their loved songs, which the server writes with every heart.
import { addDisc, loveDisc, loveSong, putBack, removeDisc, unloveSong, type From } from './api';
import { preferences } from './preferences';
import { isLovedDisc, isWritten } from '../../../server/app/services/cd.js';
import { sameSong, songKey } from '../../../server/app/services/names.js';
import starterDiscs from '../../../server/resources/starter.json';
import type { Album, Disc, Home, Lead, Source, Track } from './types';

export const starter = starterDiscs as Album[];
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tune = (s: string) => plain(s.replace(/\s*[([](?:feat|ft|with|prod)\b[^)\]]*[)\]]/gi, ''));
const songName = (s: string) => plain(s.replace(/[([].*?[)\]]/g, '')) || plain(s); // without "(feat. X)"
// What somebody types is taken easily: capitals, accents and apostrophes don't matter, "and" is as good as "&", and "asap" finds A$AP.
const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };
export const loose = (s: string) => ` ${s.normalize('NFKD').replace(/[\p{M}'’‘]/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/\$/g, 's').replace(/[øłđðþßæœı]/g, (c) => LETTERS[c]!).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
const closed = (s: string) => s.replaceAll(' ', ''); // "acdc" is AC/DC
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u; // a word can begin anywhere there
const begins = (names: string, word: string) => names.includes(` ${word}`) || (SPACELESS.test(word) && names.includes(word));
const songs = new WeakMap<Track, string>(); // there are thousands, and every letter looks through them
const songWords = (t: Track) => songs.get(t) ?? (songs.set(t, loose(`${t.title} ${t.by ?? ''}`)), songs.get(t)!);

export const idOf = (a: Disc) => (a.id ?? a.slug)!;
// A song as somebody loves it: whichever record, mix or upload it is seen on.
export interface Sung { by: string; title: string; yt: string[] }
export const sung = (a: Disc, t: Track): Sung => ({ by: t.by ?? a.artist, title: t.title, yt: t.yt });
/** Where a device sees a song of a disc. One that isn't on it any more (`there`), or that the disc of loved songs may have
 * lost by the time it is asked, is looked for on its own record. */
export const seenOn = (a: Album, t: Track, there = true): From => ({ disc: ((!there || isLovedDisc(a)) && t.on?.id) || idOf(a), song: t.yt[0]!, title: t.title });
// the uploads and names of the songs on a disc, to see at once whether one is on it
const marks = new WeakMap<Track[], Set<string>>();
const marksOf = (tracks: Track[]) => marks.get(tracks) ?? (marks.set(tracks, new Set(tracks.flatMap((t) => [...t.yt, songKey(t.by!, t.title)]))), marks.get(tracks)!);
const written = (a: Album) => JSON.stringify([a.title, a.room, a.artist, a.tracks.map((t) => t.yt[0])]);
export interface Edit { album: Album; before: Track[] }
export const leadOf = (a: Disc): Lead => a.lead ?? { name: a.artist };
export const faceOf = (a: Lead) => `/api/face?${new URLSearchParams(a.id ? { id: a.id } : { name: a.name })}`;
/** The record a song is from. On a mix that isn't the disc in the player, and nothing at all if it isn't known. */
export function recordOf(a: Album, t: Track): Partial<Source> {
  const on = a.kind === 'Mix' ? t.on : { id: idOf(a), title: a.title, art: a.art };
  return { ...on, art: on?.art ?? (starter.some((s) => s.slug === on?.id) ? `/art/${on!.id}.jpg` : null) };
}

// Which track of an album a song from the search is.
export function trackOf(a: Album, { id, title = '' }: { id: string; title?: string }) {
  const n = a.tracks.findIndex((t) => t.yt.includes(id));
  return Math.max(0, n >= 0 || !title ? n : a.tracks.findIndex((t) => songName(t.title) === songName(title)));
}

export const text = new Intl.Collator('en', { sensitivity: 'base', numeric: true, ignorePunctuation: true }).compare;
export const who = (a: Disc) => leadOf(a).name.replace(/^the /i, '');
const byArtist = (a: Album, b: Album) => text(who(a), who(b)) || (a.year ?? 9999) - (b.year ?? 9999) || text(a.title, b.title);
type Heard = Record<string, number>; // how long or when, in milliseconds, by what a disc is called
const byAge = (a: Album, b: Album) => (b.at ?? 0) - (a.at ?? 0) || byArtist(a, b);
const SORTS = {
  artist: byArtist,
  title: (a: Album, b: Album) => text(a.title, b.title) || byArtist(a, b),
  year: (a: Album, b: Album) => (b.year ?? 0) - (a.year ?? 0) || byArtist(a, b),
  added: byAge,
  last: (a: Album, b: Album, _: Heard, last: Heard) => (last[idOf(b)] ?? 0) - (last[idOf(a)] ?? 0) || byAge(a, b),
  played: (a: Album, b: Album, heard: Heard) => (heard[idOf(b)] ?? 0) - (heard[idOf(a)] ?? 0) || byArtist(a, b),
};
export type Order = keyof typeof SORTS;
export const ORDERS: Record<Order, string> = { artist: 'Artist', title: 'Title', year: 'Year', added: 'Last added', last: 'Last played', played: 'Most played' };
export const SHOWS = { all: 'All discs', favourites: 'Favourites' };
export type Show = keyof typeof SHOWS;
// What the shelf shows, and in which order. Every device remembers its own.
export interface View { show: Show; order: Order }
const remembered = (): View => {
  const show = localStorage.getItem('seedee.show') ?? '', order = localStorage.getItem('seedee.order') ?? '';
  return { show: Object.hasOwn(SHOWS, show) ? show as Show : 'all', order: Object.hasOwn(SORTS, order) ? order as Order : 'artist' };
};

// Whoever is asked for by a name is asked for by every tile on a page, so they are looked up. Of two with the same name it is the first.
const recordKey = (a: Disc) => `${plain(a.title)}\n${plain(a.artist ?? '')}`;
function firsts(discs: Album[], nameOf: (a: Album) => string) { const by = new Map<string, Album>(); for (const a of discs) { const k = nameOf(a); if (!by.has(k)) by.set(k, a); } return by; }

export interface Fit { disc: Album; song?: number } // a disc that was searched for

export class Collection extends EventTarget {
  discs: Album[] = []; // what somebody has; always this same array
  shelf: Album[] = []; // what is shown of that and the visitors, as they stand there; also always the same
  #visitors = new Map<Album, Album | undefined>(); // each with the disc it stands in front of
  view: View = { show: 'all', order: 'artist' };
  played: Heard = {}; // as it was when the order was last worked out, so that nothing changes places by itself
  last: Heard = {}; // when each was last heard, the same way
  #said: Heard = {}; // the same as the server had it when it was last asked
  #heard: Heard = {}; // and what was heard here since this window opened
  #wish: Order = 'artist'; // the order somebody chose, which a server may not know
  #hearts = new Set<string>(); // the discs somebody loves
  #wishes = new Map<string, boolean>(); // and what the server is being told about that
  #songs = new Map<string, boolean>(); // the same for songs, by songKey
  #told: Promise<unknown> = Promise.resolve(); // one song after the other, so that the disc is as the last answer has it
  #linger = new Set<Album>(); // they stand among the favourites for now: just added, or their heart was just taken away
  // what the engine knows: which discs stand there whatever is shown, such as the one in the player, and whether somebody sees the shelf
  stays: (a: Album) => boolean = () => false;
  seen = () => false;
  newcomer: Album | null = null; // the disc that came last by itself, which is where the shelf goes, or opens if it wasn't there yet when that came
  watched = () => false; // and whether they see where the discs stand, there or on a page
  version = 0;
  moves = 0; // goes up with every disc that was put on the shelf or taken off here, so that who asked for the shelf meanwhile knows to ask again
  edits = 0; // how often what a disc says was written over, as they stay the same objects
  #followers = new Set<() => void>();
  #names: { n: number; ids: Map<string, Album>; records?: Map<string, Album> } | null = null; // the discs by what they are called
  #artists: { of: unknown[]; are: Lead[] } | null = null;
  #from: Home | null = null;
  #jobs = new Map<string, Promise<unknown>>();

  constructor() { super(); preferences.follow(() => { if (this.#fit()) this.#anew(); }); for (const e of ['change', 'order', 'heart', 'edit']) this.addEventListener(e, () => this.#followers.forEach((f) => f())); }

  // Take over what the server says is on the shelf. Discs that stay are the same objects as before.
  fill(home: Home) {
    if (home === this.#from) return;
    const wrote = this.edits, begin = !this.#from, had = new Map([...this.discs, ...this.visitors].map((a) => [idOf(a), a])), another = this.#from?.user?.id !== home.user?.id, there = [...this.shelf], owned = [...this.discs], loved = this.loved.join();
    this.#from = home;
    if (begin) { this.view = remembered(); this.#wish = this.view.order; }
    this.#said = home.own?.last ?? {};
    const other = this.#fit() && !begin;
    if (other) this.last = this.lately;
    if (another) { this.#heard = {}; this.last = { ...this.#said }; this.played = home.own?.played ?? {}; this.#linger.clear(); this.#wishes = new Map(); this.#songs = new Map(); this.newcomer = null; }
    this.#hearts = new Set(home.own?.favourites);
    const edits: Edit[] = [];
    const now = [...starter.filter((a) => !home.own || home.own.starters.includes(a.slug!)), ...(home.own?.added ?? [])].map((a) => {
      const old = had.get(idOf(a));
      if (!old || old === a) return a;
      if (isWritten(a) && written(old) !== written(a)) edits.push({ album: old, before: old.tracks });
      else if (old.tracks.length === a.tracks.length) return old;
      return this.#write(old, a);
    });
    for (const a of this.visitors) if (another || now.includes(a)) this.#visitors.delete(a); // somebody else's, or kept on another device
    // taken off the shelf on another device while it plays here: it is a visitor until it is ejected
    if (!another) owned.forEach((a, i) => { if (!now.includes(a) && this.stays(a)) this.#visitors.set(a, owned.slice(i).find((b) => now.includes(b))); });
    this.discs.splice(0, this.discs.length, ...now);
    this.#sort();
    const added = this.shelf.filter((a) => !there.includes(a)), removed = there.filter((a) => !this.shelf.includes(a));
    for (const edit of edits) this.#tell('edit', edit);
    if (other) this.#tell('order', { order: this.view.order });
    if (another || added.length || removed.length || edits.length || now.length !== owned.length || now.some((a) => !owned.includes(a))) this.#tell('change', { added, removed });
    else if (this.loved.join() !== loved) this.#tell('heart');
    else if (this.edits !== wrote) { this.version++; this.#followers.forEach((f) => f()); } // one got more songs, and maybe a cover with them: nothing for the shelf, but a page shows it
    if (home.own?.last && Object.keys(this.#heard).some((id) => this.#heard[id]! > (this.#said[id] ?? 0))) this.#noted(); // it was asked before the server was told
  }
  /** Whether a disc has its place on the shelf as it is shown now. */
  belongs(a: Album) { return this.discs.includes(a) && this.#shows(a); }
  #shows(a: Album) { return this.view.show === 'all' || !this.#from?.own || this.#loves(idOf(a)) || this.#linger.has(a); } // a guest has no favourites
  #write(old: Album, now: Partial<Album>) { this.edits++; return Object.assign(old, now); }
  #sort() {
    this.#names = null;
    this.discs.sort((a, b) => SORTS[this.view.order](a, b, this.played, this.last));
    this.shelf.splice(0, this.shelf.length, ...this.discs.filter((a) => this.#shows(a) || this.stays(a)));
    for (const [a, next] of this.#visitors) {
      const after = next ? this.discs.indexOf(next) : -1, i = after < 0 ? -1 : this.shelf.findIndex((b) => this.discs.indexOf(b) >= after); // that one, or the next one that is shown
      this.shelf.splice(i < 0 ? this.shelf.length : i, 0, a);
    }
  }
  /** Shows other discs, or puts them in another order. `now`: how long each was listened to, and when last, by now. */
  see(change: Partial<View>, now?: Home['own']) {
    if (now) { this.played = now.played; this.#said = now.last ?? {}; }
    this.view = { ...this.view, ...change }; this.last = this.lately; this.#wish = change.order ?? this.#wish;
    localStorage.setItem('seedee.show', this.view.show); localStorage.setItem('seedee.order', this.#wish);
    this.#linger.clear(); this.#sort(); this.#tell('order', change);
  }
  orderBy(order: Order) { this.see({ order }); }
  /** Nobody sees the shelf at the moment, so what only stood there for now goes. */
  tidy() { this.#linger.clear(); this.again(); this.renew(); }
  /** Those that stand there may be others now, by what the engine or a heart says. */
  again() {
    const there = [...this.shelf]; this.#sort();
    const added = this.shelf.filter((a) => !there.includes(a)), removed = there.filter((a) => !this.shelf.includes(a));
    if (added.length || removed.length) this.#tell('change', { added, removed });
  }

  // ---------- what was last heard ----------
  /** Whether it is known when a disc was last heard: an older server doesn't say, and somebody can have it that nothing is written down. */
  get tells() { return !!this.#from?.own?.last && preferences.now.history; }
  // Sorts as somebody chose, or by artist for as long as that can't be done. Says whether it was the other until now.
  #fit() { const order = this.#wish === 'last' && !this.tells ? 'artist' : this.#wish, other = order !== this.view.order; this.view = { ...this.view, order }; return other; }
  #anew() { this.last = this.lately; this.#sort(); this.#tell('order', { order: this.view.order }); }
  /** When each was last heard, by now. */
  get lately() { const all = { ...this.#said }; for (const id in this.#heard) all[id] = Math.max(all[id] ?? 0, this.#heard[id]!); return all; }
  /** These are heard now, since `at`: a record, and the mix its song is on. The shelf goes by it at once if nobody sees that, or else the next time somebody comes to it (renew). */
  heard(discs: Disc[], at: number) {
    const own = discs.flatMap((d) => this.find(d) ?? []).map(idOf), { lately } = this, newer = own.some((id) => (lately[id] ?? 0) < at);
    for (const id of own) this.#heard[id] = Math.max(at, this.#heard[id] ?? 0);
    if (newer) this.#noted();
    if (own.some((id) => (this.last[id] ?? 0) < at) && !this.watched()) this.renew();
  }
  // For what is known on this device without the server (keeping.ts). Nobody sees anything of it.
  #noted(cleared = false) { this.dispatchEvent(new CustomEvent('heard', { detail: { cleared } })); }
  /** Puts what was heard by now in front, if the shelf is sorted by that. */
  renew() {
    const there = [...this.discs]; this.last = this.lately;
    if (this.view.order !== 'last') return;
    this.#sort(); if (this.discs.some((a, i) => a !== there[i])) this.#tell('order', { quiet: true });
  }
  /** Their history was cleared. */
  unheard() { this.#said = {}; this.#heard = {}; this.#noted(true); this.renew(); }

  // ---------- hearts ----------
  #loves(id: string) { return isLovedDisc({ id }) || (this.#wishes.get(id) ?? this.#hearts.has(id)); } // the disc of loved songs is a favourite by what it is
  isFavourite(d: Disc) { return this.#loves(idOf(this.find(d) ?? d)); }
  get owner() { return this.#from?.user?.id; }
  /** By what they are called, as the server has them. */
  get loved() { return [...this.#hearts]; }
  get favourites() { return this.discs.filter((a) => this.#loves(idOf(a))); }
  /** The part of the collection that is shown, without what only stands on the shelf for now. */
  get shown() { return this.view.show === 'all' ? this.discs : this.favourites; }
  /** Somebody loves a disc, or no longer does. That shows at once. If the server doesn't take it, it is as it was again and this
   * throws. One that isn't on their shelf yet is added as well. Pressing again meanwhile changes what the server is told last. */
  async favourite(d: Disc, on: boolean) {
    if (!this.#from?.own?.favourites) throw new Error('This server can’t keep favourites yet. It needs an update first.'); // it is older than this app
    const own = this.find(d), id = idOf(own ?? d), asking = this.#wishes.has(id), from = this.#from.user?.id;
    const wishes = this.#wishes, show = () => { this.again(); this.#tell('heart'); };
    wishes.set(id, on);
    if (own && !on && this.seen()) this.#linger.add(own); // it doesn't vanish under somebody's hand, and can be loved again
    show();
    if (asking) return;
    try {
      const a = own ?? await this.add(d);
      for (let told: boolean | undefined, wish; (wish = wishes.get(id)) !== undefined && wish !== told; told = wish) {
        await loveDisc(idOf(a), wish);
        if (this.#from?.user?.id === from) this.#hearts[wish ? 'add' : 'delete'](idOf(a));
      }
    } finally { wishes.delete(id); show(); }
  }

  // ---------- loved songs ----------
  // They are on a disc of their own (server/app/services/loved.ts), so what is loved is what is on that disc,
  // and what the server is being told meanwhile.
  get lovedDisc() { return this.discs.find(isLovedDisc); }
  isLoved(song: Sung) {
    const on = this.lovedDisc && marksOf(this.lovedDisc.tracks);
    return this.#songs.get(songKey(song.by, song.title)) ?? (!!on && (on.has(songKey(song.by, song.title)) || song.yt.some((id) => on.has(id))));
  }
  /** Somebody loves a song, or no longer does. `from` is where they see it. As with a disc it shows at once, goes back and
   * throws if the server doesn't take it, and pressing again meanwhile changes what the server is told last. */
  async loveSong(song: Sung, from: From, on: boolean) {
    if (!this.#from?.songHearts) throw new Error('This server can’t keep loved songs yet. It needs an update first.'); // it is older than this app
    const key = songKey(song.by, song.title), wishes = this.#songs, asking = wishes.has(key), owner = this.owner;
    wishes.set(key, on); this.#tell('heart');
    if (asking) return;
    const job = this.#told.then(async () => {
      for (let told: boolean | undefined, wish; (wish = wishes.get(key)) !== undefined && wish !== told && this.owner === owner; told = wish) {
        if (wish) this.#rewrite((await loveSong(from)).disc);
        // every song on the disc that is this one, by the upload it is there with
        else for (const t of (this.lovedDisc?.tracks ?? []).filter((t) => sameSong(sung(this.lovedDisc!, t), song))) this.#rewrite((await unloveSong(t.yt[0]!)).disc);
      }
    }).finally(() => { wishes.delete(key); this.#tell('heart'); });
    this.#told = job.catch(() => {});
    return job;
  }
  // The disc of loved songs as the server has it now. It goes with the last heart, but one that is in the player stays until it is ejected.
  #rewrite(fresh: Album | null) {
    if (fresh) return void this.put(fresh);
    const a = this.lovedDisc;
    if (!a) return;
    const i = this.discs.indexOf(a);
    if (this.stays(a)) this.#visitors.set(a, this.discs[i + 1]);
    this.discs.splice(i, 1); this.#linger.delete(a); this.#sort();
    this.#tell('change', { added: [], removed: this.shelf.includes(a) ? [] : [a] });
  }

  /** A disc somebody burned, or that of their loved songs, as the server has it now: a new one, or one of theirs written again. */
  put(fresh: Album) {
    // one that went and is still in the player comes back as the same disc
    const back = this.visitors.find((v) => idOf(v) === idOf(fresh));
    if (back) { this.#visitors.delete(back); this.discs.push(back); this.#sort(); this.#tell('change', { added: [], removed: [] }); }
    const a = this.discs.find((d) => idOf(d) === idOf(fresh));
    if (!a) { this.discs.push(fresh); this.#linger.add(fresh); this.#sort(); this.#tell('change', { added: [fresh], removed: [] }); return fresh; }
    if (written(a) === written(fresh)) return a;
    const before = a.tracks;
    this.#write(a, fresh); // it stays the same object, which may be playing
    this.#sort(); this.#tell('edit', { album: a, before }); this.#tell('change', { added: [], removed: [] });
    return a;
  }

  // The disc on the shelf that is this record, if there is one. A burned disc is nobody's record, whatever it is called, and nor are loved songs.
  find(d: Disc) {
    if (this.#names?.n !== this.discs.length) this.#names = { n: this.discs.length, ids: firsts(this.discs, idOf) };
    const names = this.#names!, there = names.ids.get(idOf(d));
    if (there || d.kind === 'Mix') return there; // every day has a “Daily Mix 1”
    return (names.records ??= firsts(this.discs.filter((a) => !isWritten(a)), recordKey)).get(recordKey(d));
  }
  // The disc that already has a song from the search on it, whichever edition that is.
  withSong(d: Disc) {
    const who = plain(leadOf(d).name), pick = d.pick;
    return pick && this.discs.find((a) => !isWritten(a) && plain(leadOf(a).name) === who && a.tracks.some((t) => t.yt.includes(pick.id) || tune(t.title) === tune(pick.title)));
  }
  /** What somebody has that fits what they type: each word begins one in the title or the artist, in any order. If nothing does, the
   * songs are looked through as well, and `song` is the one a disc was found by. Best first, and otherwise as they stand on the shelf. */
  search(q: string): Fit[] {
    const all = loose(q), words = all.split(' ').filter(Boolean), bare = q.trim();
    if (!words.length) return bare ? this.discs.filter((a) => a.title === bare).map((disc) => ({ disc })) : []; // there is a record called "?"
    const lacks = (names: string, some = words) => some.filter((w) => !begins(names, w));
    const named = this.discs.map((disc) => { const names = [loose(disc.title), loose(disc.artist)], one = names.map(closed); return { disc, rest: lacks([...names, ...one].join(' ')), first: one.some((n) => n.startsWith(closed(all))) }; });
    const fits = named.filter((f) => f.first || !f.rest.length).sort((a, b) => +b.first - +a.first);
    if (fits.length || all.length < 4 && !SPACELESS.test(all)) return fits.map(({ disc }) => ({ disc })); // and nearly every disc has a song with an "a" in its name
    return named.flatMap(({ disc, rest }) => { const song = disc.tracks.findIndex((t) => !lacks(songWords(t), rest).length); return song < 0 ? [] : [{ disc, song }]; });
  }
  get artists(): Lead[] {
    const of = [this.edits, ...this.shown], was = this.#artists?.of;
    if (was?.length === of.length && of.every((a, i) => a === was[i])) return this.#artists!.are;
    const by = new Map<string, Lead>();
    for (const a of this.shown) if (a.kind !== 'Video' && a.kind !== 'Mix') { const l = leadOf(a), k = plain(l.name); by.set(k, { ...by.get(k), ...l }); }
    this.#artists = { of, are: [...by.values()].sort((a, b) => text(a.name, b.name)) };
    return this.#artists.are;
  }

  add(d: Disc) { return this.#once(d, async (id): Promise<Album> => {
    const there = this.find(d);
    if (there) return there;
    const asked = addDisc(id, d); this.dispatchEvent(new CustomEvent('add', { detail: { id, asked } })); // from now on there is nothing to put back (use.ts)
    const { album } = await asked;
    return this.#stand(album ?? starter.find((s) => s.slug === id)!);
  }); }
  #stand(a: Album) {
    const visitor = this.visitors.find((v) => idOf(v) === idOf(a));
    if (visitor) { this.#visitors.delete(visitor); delete visitor.radio; this.#write(visitor, { ...a, ...(visitor.tracks.length === a.tracks.length && { tracks: visitor.tracks }) }); } // it stays, and may be playing
    this.discs.push(visitor ?? a); this.#linger.add(visitor ?? a); this.#sort(); this.#tell('change', { added: visitor ? [] : [a], removed: [] });
    return visitor ?? a;
  }
  /** Gives what back() asks for, or nothing if there is no way back. */
  remove(d: Album) { return this.#once(d, async (id) => {
    const { gone } = await removeDisc(id);
    const i = this.discs.indexOf(d);
    if (i >= 0) { this.discs.splice(i, 1); this.#hearts.delete(id); this.#linger.delete(d); this.#sort(); this.#tell('change', { added: [], removed: [d] }); }
    return gone;
  }); }
  /** Puts a disc back that was taken off, as it was. */
  back(d: Album, gone: number) { return this.#once(d, async (id): Promise<Album> => {
    const { at, favourite } = await putBack(id, gone);
    if (d.at) d.at = at; // a starter disc has none
    if (favourite) this.#hearts.add(id);
    const there = this.discs.find((a) => idOf(a) === id); if (!there) return this.#stand(d);
    this.#tell('heart'); return there; // another device was quicker
  }); }

  get visitors() { return [...this.#visitors.keys()]; }
  // Puts a disc on the shelf only to be played. It stands in front of `next`, which is where somebody was
  // and where they are again once it has left. The visitor before it goes, unless that is `playing`.
  lend(a: Album, next?: Album | null, playing?: Album | null) {
    const there = [...this.discs, ...this.visitors].find((b) => idOf(b) === idOf(a));
    if (there) return there;
    while (next && this.#visitors.has(next)) next = this.#visitors.get(next);
    const removed = this.visitors.filter((v) => v !== playing);
    removed.forEach((v) => this.#visitors.delete(v));
    this.#visitors.set(a, next ?? undefined);
    this.#sort(); this.#tell('change', { added: [a], removed });
    return a;
  }
  // It was ejected, and isn't one of those that stand here now.
  leave(a: Album) { this.#visitors.delete(a); this.again(); }
  /** Whatever is played, or chosen in the search, has to stand on the shelf. One of somebody's own that isn't shown now stands there for the time being. */
  reveal(a: Album) { if (this.discs.includes(a)) { this.#linger.add(a); this.again(); } return a; }

  // Pressing twice asks once.
  #once<T>(d: Disc, job: (id: string) => Promise<T>): Promise<T> {
    const id = idOf(d);
    if (!this.#jobs.has(id)) this.#jobs.set(id, job(id).finally(() => { this.moves++; this.#jobs.delete(id); }));
    return this.#jobs.get(id) as Promise<T>;
  }
  // An order that is `quiet` is one nobody asked for just now: what is in front stays there.
  #tell(what: 'change' | 'order' | 'heart' | 'edit', detail?: { added: Album[]; removed: Album[] } | (Partial<View> & { quiet?: true }) | Edit) {
    if (what === 'change') { const [one, other] = (detail as { added: Album[] }).added; if (other) this.newcomer = null; else if (one && !isLovedDisc(one)) this.newcomer = one; } // the loved songs come by themselves, so nobody is taken there
    this.version++; this.dispatchEvent(new CustomEvent(what, { detail }));
  }
  /** Hears of all four. An EventTarget goes through everybody who listens for each one who comes or goes, and here that is a page full of tiles. */
  follow = (f: () => void) => { this.#followers.add(f); return () => { this.#followers.delete(f); }; };
}
