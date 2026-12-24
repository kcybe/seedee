// What the store shows. YouTube Music is asked once; the answer is kept in the database for a while.
import type { Album, Artist, Disc, Found, Front, Lead, Person } from '../types.ts';
import { bestPart } from './best_part.js';
import { fail } from './errors.ts';
import { ALBUM_ID, ARTIST_ID, OWN_ID, VIDEO_ID } from './ids.js';
import { ownRecord } from './music.ts';
import { baseTitle, fold } from './names.js';
import { NEUTRAL, roomColor } from './palette.js';
import { cased, face, portrait, remotePicture, sized, tile } from './pictures.ts';
import { saved } from './store.js';
import { youtube } from './youtube.js';

type Sheet = Omit<Album, 'room'>;
export interface Wanted { artist: string; title: string; s: number; explicit: boolean }
// A song in a radio, with the record it is on.
export interface Aired { id: string; title: string; artist: string; artistId?: string; album?: { id: string; title: string }; s: number; explicit: boolean; art: string }

// Until there are a few artists on the shelf, the store is made from these as well.
const START = ['Radiohead', 'Daft Punk', 'Kendrick Lamar', 'Adele', 'Frank Ocean', 'Nirvana'], FEW = 4;

class Catalogue {
  #keep = <T>(key: string, days: number, make: () => Promise<T>) => saved(key, days, make) as Promise<T>; // asked once, then from the database for a while

  // ---------- artists ----------
  #byName = (name: string) => this.#keep<Person | null>(`artist-name:v2:${fold(name)}`, 90, () => youtube.artistNamed(name));
  async #artist({ id, name }: Partial<Lead>): Promise<Artist> {
    if (id && !ARTIST_ID.test(id)) throw fail(400, 'That is not an artist');
    id ??= (await this.#byName(name ?? ''))?.id;
    if (!id) throw fail(404, 'No such artist');
    return this.#keep<Artist>(`artist:v3:${id}`, 7, () => youtube.artist(id) as Promise<Artist>);
  }
  async artist(who: Partial<Lead>): Promise<Artist> {
    const a = await this.#artist(who);
    return { ...face(a), discs: a.discs.map(tile), related: a.related.map(face) };
  }
  async portrait({ id, name = '' }: Partial<Lead>) {
    const art = (id ? await this.#artist({ id }) : await this.#byName(name))?.art;
    if (!art) throw fail(404, 'No picture');
    return portrait(art);
  }

  // ---------- records ----------
  // A video that is on no album becomes a disc with one track. Everybody who adds it shares the record, so
  // its name has to come from YouTube. `hint`, what the browser calls it, is only used to look it up.
  async #video(video: string, hint: { title?: string; artist?: string }): Promise<Sheet> {
    const link = `https://www.youtube.com/watch?v=${video}`;
    const about = await this.#keep<{ title?: string; artist?: string }>(`ytmeta:v1:${video}`, 90, async () => {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`${r.status} from YouTube`);
      const d = await r.json() as { title: string; author_name: string };
      return { title: d.title, artist: d.author_name };
    }).catch(async () => { // it may not be shown outside YouTube
      const found = hint.title ? await this.#found(`${hint.title} ${hint.artist ?? ''}`.trim().slice(0, 80)).catch(() => null) : null;
      return found?.discs.find((d) => d.id === `yt:${video}`);
    });
    const title = about?.title || 'YouTube video';
    return { id: `yt:${video}`, title, artist: about?.artist || 'YouTube', year: null, kind: 'Video', link, art: `https://i.ytimg.com/vi/${video}/hqdefault.jpg`, tracks: [{ title, ms: 0, yt: [video] }] };
  }
  #room(art?: string | null) {
    if (!art) return NEUTRAL;
    return this.#keep(`room:v1:${art}`, 180, async () => roomColor(new Uint8Array(await (await remotePicture(sized(art, 24).replace(/\/hqdefault\.jpg$/, '/default.jpg'))).arrayBuffer()))).catch(() => NEUTRAL);
  }
  /** The colour of a room for a cover, for a record we have nothing else of. */
  room = async (art?: string | null) => this.#room(art);
  // As it is kept in the database, with the addresses of the pictures as YouTube has them.
  async record(id: string, hint: { title?: string; artist?: string } = {}): Promise<Album> {
    if (OWN_ID.test(id)) return await ownRecord(id) ?? (() => { throw fail(404, 'That record isn’t in the music folder any more'); })();
    const video = /^yt:(.+)$/.exec(id)?.[1];
    if (!(video ? VIDEO_ID : ALBUM_ID).test(video ?? id)) throw fail(400, 'That is not a record');
    const a = video ? await this.#video(video, hint) : await this.#keep(`album:v5:${id}`, 30, () => youtube.album(id) as Promise<Sheet>);
    return { ...a, room: await this.#room(a.art) };
  }
  album = async (id: string, hint?: { title?: string; artist?: string }) => cased(await this.record(id, hint));

  #found = (q: string) => this.#keep<Found>(`search:v6:${fold(q)}`, 7, () => youtube.search(q));
  async search(q: string): Promise<Found> {
    const { artists, discs } = await this.#found(q);
    return { artists: artists.map(face), discs: discs.map(tile) };
  }
  // Other uploads of a song.
  async match(want: Wanted, not: string[]): Promise<string[]> {
    const { ids } = await this.#keep(`match:v3:${JSON.stringify(want)}:${not.join(',')}`, 14, async () => ({ ids: (await youtube.match({ ...want, not })).map((r) => r.id) }));
    return ids;
  }

  // ---------- what goes together ----------
  /** Songs that go with a song, or with an artist or a record by their `list`. */
  radio = (from: { song: string } | { list: string }) => this.#keep<Aired[]>(`radio:v1:${'song' in from ? from.song : from.list}`, 3, () => youtube.radio(from as { song: string; list: string }));
  /** Where to begin with a song when there is only half a minute for it, in seconds. */
  best = async (id: string, seconds: number) => ({ s: bestPart(await this.#keep(`replayed:v1:${id}`, 30, () => youtube.replayed(id)).catch(() => null), seconds) });
  /** The record a song is on, when only their names are known. */
  named = (song: { artist: string; title: string }) => this.#keep<Disc & { pick: { id: string; title: string } } | null>(`song-name:v1:${fold(song.artist)}|${fold(song.title)}`, 30, () => youtube.songNamed(song));

  // ---------- the front page ----------
  // It follows from the shelf (newest last): more records by the artists on it, the new ones apart, and
  // artists their listeners also play. The artists in `without` aren't suggested.
  async front(shelf: Album[], without = new Set<string>()): Promise<Omit<Front, 'own'>> {
    const by = new Map<string, { lead: Lead; n: number }>(), have = new Set<string>(), record = (name: string, title: string) => `${fold(name)}|${baseTitle(title)}`;
    for (const a of [...shelf].reverse()) {
      if (a.kind === 'Video' || a.kind === 'Mix') continue;
      const lead = a.lead ?? { name: a.artist }, k = fold(lead.name), was = by.get(k);
      by.set(k, { lead: was?.lead.id ? was.lead : lead, n: (was?.n ?? 0) + 1 });
      have.add(record(lead.name, a.title));
    }
    const seeds = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 8).map((x) => x.lead), yours = seeds.length >= FEW;
    if (!yours) seeds.push(...START.filter((name) => !by.has(fold(name))).map((name): Lead => ({ name })).slice(0, 6 - seeds.length));
    const got = await Promise.allSettled(seeds.map((s) => this.#artist(s))), found = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])), artists = found.filter((a) => !without.has(a.id));
    if (!found.length) throw (got[0] as PromiseRejectedResult).reason;
    const ids = new Set(artists.map((a) => a.id)), liked = new Map<string, Person & { n: number }>();
    for (const r of artists.flatMap((a) => a.related)) if (!ids.has(r.id) && !without.has(r.id)) liked.set(r.id, { ...r, n: (liked.get(r.id)?.n ?? 0) + 1 });
    // newest first, and none you have in another edition
    const lists = artists.map((a) => {
      const seen = new Set(have);
      return a.discs.filter((d) => !seen.has(record(a.name, d.title)) && seen.add(record(a.name, d.title))).sort((x, y) => (y.year ?? 0) - (x.year ?? 0));
    });
    // YouTube Music only tells the year, so what came out in autumn is still new in January
    const since = new Date(Date.now() - 100 * 864e5).getFullYear(), own = new Set(got.slice(0, by.size).map((r) => (r.status === 'fulfilled' ? r.value.id : '')));
    const fresh = inTurn(lists.filter((_, i) => own.has(artists[i].id)).map((l) => l.filter((d) => (d.year ?? 0) >= since).slice(0, 2))).slice(0, 12);
    const discs = inTurn(lists.map((l) => l.filter((d) => d.kind === 'Album' && !fresh.includes(d))));
    return { yours, fresh: fresh.map(tile), discs: discs.slice(0, 60).map(tile), artists: [...liked.values()].sort((a, b) => b.n - a.n).slice(0, 18).map(({ n, ...a }) => face(a)) };
  }
}

// One from each list in turn, so that no one fills the page.
const inTurn = <T>(lists: T[][]) => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat();

export const catalogue = new Catalogue();
