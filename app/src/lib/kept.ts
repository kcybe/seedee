// What is kept on this device: songs, pictures and answers of the server, to have them without it. They are in
// the browser's own database, which every window has, also a page at a plain http address. A file goes by its
// address on the server without the key (nameOf in server.ts), and everything belongs to one account on one
// server, the `owner` (whose()). What is wanted here and when it is fetched is decided in keeping.ts.
import { Live } from './live.ts';
import type { Album, Track, User } from './types.ts';

interface File { type: string; size: number; got: number; parts: number } // it is here once all of it was got
// A record that is or was here. `want`: somebody asked for it, it came along by itself, or it was sent away.
export interface Row {
  want: 'hand' | 'auto' | 'no';
  since: number;
  names: string[];               // the files that belong to it
  songs: Record<string, string>; // the upload that is here for each song
  done?: boolean;                // its pictures and the like have had their turn as well
  lyrics?: boolean;              // and so have its lyrics
  played?: number;               // when it was last played on this device
  trouble?: number;              // when some of its songs could not be got
  size?: number;                 // how large it was, for when there is room for it again
}
// What is known about an account without its server. `key` is the pass it was seen with; `limit` is in bytes.
interface About { owner: string; key: string; home: string; auto: boolean; limit: number }

const PART = 4 * 2 ** 20; // a long song isn't held in memory as a whole
const STORES = ['about', 'rows', 'files', 'parts'] as const;
type Stores = Record<(typeof STORES)[number], IDBObjectStore>;

/** This device didn't take something: there is no room left, or it lets nothing be kept at all. */
export const NOT_KEPT = { full: 'There is no room left on this device. Make some, then try again.', refused: 'This device doesn’t let Seedee keep anything.', silent: 'This device doesn’t say what is kept on it. Try again in a moment.' };
export class NotKept extends Error {
  why: keyof typeof NOT_KEPT;
  constructor(e?: DOMException | null, why: keyof typeof NOT_KEPT = e?.name === 'QuotaExceededError' ? 'full' : 'refused') { super(NOT_KEPT[why]); this.why = why; }
}

let opening: Promise<IDBDatabase> | null = null, open = false, mute = false;
const database = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('seedee', 1);
  r.onupgradeneeded = () => { for (const name of STORES) r.result.createObjectStore(name); };
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; open = true; mute = false; ok(r.result); };
  r.onerror = () => no(r.error);
}).catch((e) => { opening = null; throw new NotKept(e); }));

const SOON = 5000;
/** Some browsers open their database late or never, without a word. Nobody is left waiting for that: they hear that it is `silent`, and what they asked for still happens if it opens after all. */
export const soon = <T>(p: Promise<T>): Promise<T> => (mute ? Promise.reject(new NotKept(null, 'silent')) : Promise.race([p, new Promise<never>((_, no) => { setTimeout(() => { if (open) return; mute = true; no(new NotKept(null, 'silent')); stir(); }, SOON); })]));

// All of `job` happens or none of it, and one after another in the order they were asked for, whichever window that was in. Gives what the request it returns came to.
async function inside<T>(mode: IDBTransactionMode, job: (s: Stores) => IDBRequest<T> | void): Promise<T> {
  const db = await database();
  let t: IDBTransaction;
  try { t = db.transaction(STORES, mode, { durability: 'relaxed' }); } catch (e) { opening = null; throw new NotKept(e as DOMException); } // it was closed: the next one opens it again
  return new Promise((ok, no) => {
    const r = job(Object.fromEntries(STORES.map((s) => [s, t.objectStore(s)])) as Stores);
    t.oncomplete = () => ok(r?.result as T);
    t.onabort = () => no(new NotKept(t.error));
  });
}
const allOf = (...key: string[]) => IDBKeyRange.bound(key, [...key, []]); // every key that begins with these

// ---------- what there is, in memory ----------
const NEW = { auto: false, limit: 5e9 };
let owner = '', at = '', chosen = NEW; // `at`: the place they are signed in at
const files = new Map<string, File>();
export const rows = new Map<string, Row>();
export const kept = new Live({ n: 0 }); // changes whenever something here does
export const stir = () => kept.set({ n: kept.now.n + 1 });
const isWhole = (f?: File) => !!f && f.got === f.size;

export const isKept = (name: string) => isWhole(files.get(name));
export const bytesOf = (names: Iterable<string>) => { let n = 0; for (const name of new Set(names)) n += files.get(name)?.got ?? 0; return n; };
export const bytesHere = () => bytesOf(files.keys());
/** How much of a file is here, from 0 to 1. */
export const partOf = (name: string) => { const f = files.get(name); return f?.size ? f.got / f.size : 0; };
export const settings = () => chosen;

export const songKey = (t: Track) => t.yt[0] ?? t.title;
/** The upload of a song that is on this device. */
export const songHere = (a: Album, t: Track) => { const id = rows.get((a.id ?? a.slug)!)?.songs[songKey(t)]; return id && isKept(`/api/stream/${id}`) ? id : undefined; };
export const somethingHere = () => [...rows.values()].some((r) => Object.values(r.songs).some((id) => isKept(`/api/stream/${id}`)));

// ---------- whose it is ----------
/** Whose something on this device is. The number of an account won't do: a server that is set up anew at the same address begins at 1 again. */
export const whose = (place: string, user: Pick<User, 'id' | 'since'>) => `${place}|${user.id}|${user.since}`;
// The app doesn’t wait for the database when it opens, so for a moment it isn’t known what is here, and much can happen in that:
// somebody keeps a disc, signs out, or somebody else signs in, also in another window. Three rules hold it together. To find
// out or to change whose things are here is always one go of the database, so what is asked for later always finds what
// came before it done. Whatever somebody changes goes through asThem(), which waits until it is known what is theirs.
// And it is written by write(), which looks first whether they are still the one who is here.
let arriving: { owner: string; done: Promise<void>; soon: Promise<void>; over(): void } | null = null, failed: unknown, forgot = 0; // `done` as soon as it is known, or is never going to be
/** Goes up whenever somebody's things are no longer the ones here. */
export const turn = () => forgot;
function arrived() { const a = arriving; arriving = null; a?.over(); stir(); }
function forgetAll() { forgot++; failed = undefined; owner = ''; chosen = NEW; files.clear(); rows.clear(); arrived(); }
function wipe(s: Stores, who: string) { for (const name of ['rows', 'files', 'parts'] as const) s[name].delete(allOf(who)); }
// `who` says whose the things at a place are from now on, given who is written down there. What there is of theirs is in memory after that.
async function find(place: string, mode: IDBTransactionMode, who: (was: About | undefined, s: Stores) => About | undefined) {
  const since = forgot; let now: About | undefined, there: [IDBRequest<IDBValidKey[]>, IDBRequest<File[]>, IDBRequest<IDBValidKey[]>, IDBRequest<Row[]>];
  await inside(mode, (s) => { const r = s.about.get(place) as IDBRequest<About | undefined>; r.onsuccess = () => {
    now = who(r.result, s); if (!now || owner === now.owner) return;
    const all = allOf(now.owner); there = [s.files.getAllKeys(all), s.files.getAll(all), s.rows.getAllKeys(all), s.rows.getAll(all)];
  }; });
  if (!now || since !== forgot || (arriving && arriving.owner !== now.owner)) return; // they signed out meanwhile, or the server says it is somebody else
  if (owner === now.owner) return now; // two asked at once, and what happened since the first one knew would be undone
  const [fileKeys, fileList, rowKeys, rowList] = there!.map((r) => r.result) as [string[][], File[], string[][], Row[]];
  files.clear(); rows.clear();
  fileKeys.forEach((k, i) => files.set(k[1]!, fileList[i]!));
  rowKeys.forEach((k, i) => rows.set(k[1]!, rowList[i]!));
  owner = now.owner; at = place; chosen = { auto: now.auto, limit: now.limit }; failed = undefined;
  arrived();
  return now;
}
/** Somebody is here, and `home` is what is on their shelf, to go by while the server is away. Anybody else's things from this server go. `still`: whether that is so when its turn comes, as another window can have signed somebody else in by then. */
export async function meet(place: string, user: Pick<User, 'id' | 'since'>, key: string, home?: string, still = () => true) {
  const mine = whose(place, user);
  if (owner === mine && home === undefined) return; // mostly, as `homeKept` was asked when the app opened
  if (owner ? owner !== mine : arriving && arriving.owner !== mine) forgetAll();
  if (!owner && !arriving) {
    let over!: () => void; const done = new Promise<void>((ok) => { over = ok; });
    arriving = { owner: mine, done, soon: soon(done), over }; arriving.soon.catch(() => {}); stir();
  }
  const mark = arriving, over = (e?: unknown) => { if (mark && arriving === mark) { failed = e; arrived(); } };
  await find(place, 'readwrite', (was, s) => {
    if (!still()) return;
    const same = was?.owner === mine ? was : undefined, now: About = { ...chosen, home: '', ...same, owner: mine, key, ...(home !== undefined && { home }) };
    if (was && !same) wipe(s, was.owner);
    if (same?.key !== key || same.home !== now.home) s.about.put(now, place); // mostly it is what it was the last time
    return now;
  }).then(() => over(), (e) => { over(e); throw e; });
}
/** It isn't known yet what is here, though it will be in a moment. */
export const unsure = () => !owner && !!arriving && !mute;
/** What there is to wait for until it is known, however long that takes. */
export const coming = () => (owner ? undefined : arriving?.done);
/** The same for as long as somebody would. */
export const sure = async () => { if (!owner) await arriving?.soon.catch(() => {}); };
// Nothing is awaited once it is known, so what `job` does at first is done when this returns.
async function asThem<T>(job: (mine: string) => Promise<T>): Promise<T> {
  if (!owner) await arriving?.soon;
  if (!owner) throw failed ?? new Error('Signed out');
  return job(owner);
}
const write = (mine: string, job: (s: Stores, a: About) => void) => inside('readwrite', (s) => { const r = s.about.get(at) as IDBRequest<About | undefined>; r.onsuccess = () => { if (r.result?.owner === mine) job(s, r.result); }; });
/** What is on the shelf, read back. Only for the pass it was kept with. */
export const homeKept = async (place: string, key: string) => (await find(place, 'readonly', (a) => (a?.key === key ? a : undefined)))?.home ?? null;
export const saveSettings = (change: Partial<Pick<About, 'auto' | 'limit'>>) => asThem(async (mine) => {
  const was = chosen, now = chosen = { ...chosen, ...change };
  stir();
  try { await write(mine, (s, a) => { s.about.put({ ...a, ...change }, at); }); } catch (e) { if (chosen === now) { chosen = was; stir(); } throw e; }
});
/** Everything the account that was signed in at this place had here. `now`: the key somebody is signed in with there when its turn comes, as another window can have written them down by then. */
export async function removeAccount(place: string, now: () => string | undefined) {
  forgetAll(); // before anything else can wait its turn to be written
  await inside('readwrite', (s) => { const r = s.about.get(place) as IDBRequest<About | undefined>; r.onsuccess = () => { if (!r.result || r.result.key === now()) return; s.about.delete(place); wipe(s, r.result.owner); }; });
}

// ---------- records ----------
/** Changes a record, or begins one. */
export const putRow = (id: string, change: Partial<Row>) => asThem(async (mine) => {
  const was = rows.get(id), row: Row = { want: 'auto', since: Date.now(), names: [], songs: {}, ...was, ...change };
  rows.set(id, row); stir();
  try { await write(mine, (s) => { s.rows.put(row, [mine, id]); }); } catch (e) {
    if (rows.get(id) === row) { if (was) rows.set(id, was); else rows.delete(id); stir(); } // or it would wait for something that never comes
    throw e;
  }
});
/** Drops the files of a record that no other one needs, and the record itself unless `as` says how to remember it. */
export const dropRow = (id: string, as?: Partial<Row>) => asThem(async (mine) => {
  const row = rows.get(id) ?? (as && { want: 'no', since: Date.now(), names: [], songs: {} } satisfies Row); // one that was only going to come has none yet
  if (!row) return;
  const needed = new Set([...rows].flatMap(([other, r]) => (other === id ? [] : r.names))), gone = row.names.filter((n) => !needed.has(n));
  if (as) rows.set(id, { want: row.want, since: row.since, played: row.played, names: [], songs: {}, ...as }); else rows.delete(id);
  gone.forEach((n) => files.delete(n));
  stir();
  await write(mine, (s) => {
    for (const n of gone) { s.files.delete([mine, n]); s.parts.delete(allOf(mine, n)); }
    if (as) s.rows.put(rows.get(id), [mine, id]); else s.rows.delete([mine, id]);
  });
});
/** Files that belong to no record: a download that was called off, or the app was closed halfway. */
export async function dropStrays() {
  const named = new Set([...rows.values()].flatMap((r) => r.names)), mine = owner;
  for (const name of [...files.keys()]) if (!named.has(name)) await dropFile(name, mine);
}

// ---------- files ----------
export async function fileOf(name: string): Promise<Blob | null> {
  const f = files.get(name), mine = owner;
  if (!isWhole(f)) return null;
  const parts = await inside<Blob[]>('readonly', (s) => s.parts.getAll(allOf(mine, name))).catch(() => []);
  if (parts.length === f!.parts) return new Blob(parts, { type: f!.type });
  if (owner === mine) { files.delete(name); stir(); } // a browser that needs room may have taken it
  return null;
}
/** Fetches a file piece by piece and keeps every piece as it comes, so what broke off goes on from there. `get`
 * asks the server for the bytes from `from` to `to`. */
export const keepFile = (name: string, get: (from: number, to: number) => Promise<Response>) => asThem(async (mine) => {
  const since = forgot, read = () => inside<File | undefined>('readonly', (s) => s.files.get([mine, name])), left = () => { if (owner !== mine || since !== forgot) throw new Error('Signed out'); }; // they may be back by now, but what comes was asked for as somebody else
  for (let f = await read(); ; f = await read()) {
    left();
    if (f) { files.set(name, f); stir(); }
    if (isWhole(f)) return;
    const from = f?.got ?? 0, r = await get(from, from + PART - 1), type = r.headers.get('content-type') ?? '';
    const part = r.status === 206, size = part ? Number(/\/(\d+)$/.exec(r.headers.get('content-range') ?? '')?.[1]) : 0;
    // The song can have been saved on the server since, as another file. Two halves of different files are no song.
    if (part && f && (type !== f.type || size !== f.size)) { await r.body?.cancel(); await dropFile(name, mine); continue; }
    const body = await r.blob();
    left();
    if (!body.size || (part && !size)) throw new Error('That is no file');
    const n = part && f ? f.parts : 0, now: File = { type, size: size || body.size, got: (n ? from : 0) + body.size, parts: n + 1 };
    await write(mine, (s) => {
      const there = s.files.get([mine, name]) as IDBRequest<File | undefined>;
      there.onsuccess = () => {
        if ((there.result?.got ?? 0) !== from) return; // another window was quicker
        if (!n) s.parts.delete(allOf(mine, name));
        s.parts.put(body, [mine, name, n]);
        s.files.put(now, [mine, name]);
      };
    });
  }
});
async function dropFile(name: string, mine: string) {
  if (owner !== mine) return; // whoever is here now can have the same song
  files.delete(name); stir();
  await write(mine, (s) => { s.files.delete([mine, name]); s.parts.delete(allOf(mine, name)); });
}
