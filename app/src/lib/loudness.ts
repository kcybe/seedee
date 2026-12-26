// How loud each song is, as far as this device knows: what the server says (the tags of its file, or YouTube) and
// what was measured here while it played. That is kept on the device, so it holds without a connection too.
// From it comes what the player is to do with a song: by how much to turn it, and whether to measure it.
import { idOf } from './collection';
import { gainFor, recordGain } from './gain.ts';
import { songHere } from './kept.ts';
import { preferences } from './preferences';
import { ask, isHere, link } from './server.ts';
import type { Album, Level, Loudness, Track } from './types';

// Measured here: `share` of the song went into it, and there is a peak only if that was all of it. `file` is what the server called the file then.
interface Heard extends Level { share: number; file?: string }
interface Known { told?: Loudness; heard?: Heard }
export interface Measured { lufs: number; peak: number; seconds: number; duration: number }

const NAME = 'seedee.loudness', MOST = 3000; // songs
const WAIT = 2500; // ms: so long a song may wait to be told how loud it is, and no longer

let songs: Map<string, Known> | null = null;
function all() {
  if (songs) return songs;
  try { songs = new Map(Object.entries(JSON.parse(localStorage.getItem(NAME) ?? '{}'))); } catch { songs = new Map(); }
  return songs;
}
function keep(found: [string, Known][]) {
  const map = all();
  for (const [id, now] of found) { const was = map.get(id); map.delete(id); map.set(id, { ...was, ...now }); } // the newest last
  while (map.size > MOST) map.delete(map.keys().next().value!);
  try { localStorage.setItem(NAME, JSON.stringify(Object.fromEntries(map))); } catch { /* no room: it is asked and measured again */ }
}

// The tags first, then what YouTube said (the server answers with whichever it has), then what was measured.
// A peak that was measured counts only for the file it was measured on: another one may go higher.
function levelOf(id: string): Level | undefined {
  const { told, heard } = all().get(id) ?? {}, lufs = told?.lufs ?? heard?.lufs;
  return lufs === undefined ? undefined : { lufs, peak: told?.peak ?? (heard?.file === told?.file ? heard?.peak : undefined) };
}

// The commas are encoded, because a server up to 0.6 makes something else of a list of more than 20 with plain ones, and answers nothing.
async function learn(ids: string[], now = false) {
  for (let i = 0; i < ids.length && link.now.up; i += 100) {
    const told = await ask<Record<string, Loudness>>(`/api/loudness?ids=${ids.slice(i, i + 100).join('%2C')}${now ? '&now' : ''}`).catch(() => null);
    if (told) keep(Object.entries(told).map(([id, t]) => [id, { told: t }]));
  }
}
const uploadOf = (a: Album, t: Track) => songHere(a, t) ?? t.yt[0];
/** Asks the server about a song, so that it is here before it is needed. */
export const learnSong = (a: Album, t: Track) => learn([uploadOf(a, t)].flatMap((id) => id ?? []));
/** And about every song of a disc. */
const learnDisc = (a: Album) => learn(a.tracks.flatMap((t) => uploadOf(a, t) ?? []));

// ---------- the disc in the player ----------
let held: { disc: Album; db: number } | null = null; // a record keeps one gain for as long as it is in there
let asking: Promise<void> = Promise.resolve();
/** A disc goes into the player. */
export function putIn(a: Album) {
  held = null;
  asking = preferences.now.even ? learnDisc(a) : Promise.resolve();
}
function recordDb(a: Album) {
  if (held?.disc !== a) held = { disc: a, db: recordGain(a.tracks.map((t) => {
    const ids = [songHere(a, t) ?? [], t.yt].flat(), first = <T>(of: (id: string) => T | undefined) => ids.map(of).find(Boolean);
    return { ms: t.ms, level: first(levelOf), record: first((id) => all().get(id)?.told?.record) };
  })) };
  return held.db;
}

// Half of a song says how loud it is, or two minutes of it. Its highest sample only shows in all of it.
function measured(id: string, { lufs, peak, seconds, duration }: Measured) {
  const share = duration > 0 && duration < Infinity ? Math.min(1, seconds / Math.ceil(duration)) : 0;
  if (share < 0.5 && seconds < 120) return;
  const { told, heard } = all().get(id) ?? {};
  if (heard && heard.file === told?.file && heard.share > share) return; // more of it was heard before
  const whole = share > 0 && seconds >= Math.ceil(duration) - 1;
  keep([[id, { heard: { lufs, share, file: told?.file, ...(whole && peak > 0 && { peak }) } }]]);
}

/** What the player is to do with the song `t` of the disc `a`, as it plays from the upload `id`: `gain` is what to
 * multiply its sound by, and `heard` is there if it should be measured. Null: leave it as it is. */
export async function levelFor(a: Album & { alone?: boolean }, t: Track, id: string) {
  if (!preferences.now.even) return null;
  try {
    // A song from the line (lib/line.ts) comes alone. It goes by itself and leaves the gain of the record in the player as it is,
    // and a song of that very record has that gain.
    const record = !a.alone && a.kind !== 'Mix', unknown = !levelOf(id);
    // a song that is streamed gets its address found along with this, which is when YouTube says how loud it is
    const asked = learn([id], unknown && !isHere(`/api/stream/${id}`)), needed = [...(unknown ? [asked] : []), ...(record && held?.disc !== a ? [asking] : [])];
    if (needed.length) await Promise.race([Promise.all(needed), new Promise((ok) => setTimeout(ok, WAIT))]);
    const level = levelOf(id), ours = a.alone && held && idOf(held.disc) === idOf(a) ? held.db : undefined;
    const db = record ? recordDb(a) : ours ?? (level ? gainFor(level.lufs, level.peak) : 0);
    const enough = !!level?.peak || (record && !!all().get(id)?.told?.record?.peak);
    return { gain: 10 ** (db / 20), ...(!enough && { heard: (m: Measured) => measured(id, m) }) };
  } catch { return null; } // the music matters more
}
