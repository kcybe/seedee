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
export const NOT_KEPT = { full: 'There is no room left on this device. Make some, then try again.', refused: 'This device doesn’t let Seedee keep anything.' };
export class NotKept extends Error {
  why: keyof typeof NOT_KEPT;
  constructor(e?: DOMException | null) { const why = e?.name === 'QuotaExceededError' ? 'full' : 'refused'; super(NOT_KEPT[why]); this.why = why; }
}

let opening: Promise<IDBDatabase> | null = null;
const database = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('seedee', 1);
  r.onupgradeneeded = () => { for (const name of STORES) r.result.createObjectStore(name); };
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); };
  r.onerror = () => no(r.error);
}).catch((e) => { opening = null; throw new NotKept(e); }));

// All of `job` happens or none of it. Gives what the request it returns came to.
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
let owner = '', about: About | null = null;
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
export const settings = () => ({ auto: about?.auto ?? false, limit: about?.limit ?? 5e9 });

export const songKey = (t: Track) => t.yt[0] ?? t.title;
/** The upload of a song that is on this device. */
export const songHere = (a: Album, t: Track) => { const id = rows.get((a.id ?? a.slug)!)?.songs[songKey(t)]; return id && isKept(`/api/stream/${id}`) ? id : undefined; };
export const somethingHere = () => [...rows.values()].some((r) => Object.values(r.songs).some((id) => isKept(`/api/stream/${id}`)));

// ---------- whose it is ----------
/** Whose something on this device is. The number of an account won't do: a server that is set up anew at the same address begins at 1 again. */
export const whose = (place: string, user: Pick<User, 'id' | 'since'>) => `${place}|${user.id}|${user.since}`;
let taking: { owner: string; done: Promise<void> } | null = null, forgot = 0;
function forgetAll() { forgot++; taking = null; owner = ''; about = null; files.clear(); rows.clear(); stir(); }
// Two may want it at once when the app opens. The second one waits for the first: read twice, it would undo what happened in between.
function take(a: About) {
  if (taking?.owner === a.owner) return taking.done;
  const mine = taking = { owner: a.owner, done: read(a, forgot).finally(() => { if (taking === mine) taking = null; }) };
  return mine.done;
}
async function read(a: About, since: number) {
  const mine = allOf(a.owner), all = <T>(ask: (s: Stores) => IDBRequest<T>) => inside('readonly', ask);
  const [fileKeys, fileList, rowKeys, rowList] = await Promise.all([all((s) => s.files.getAllKeys(mine)), all<File[]>((s) => s.files.getAll(mine)), all((s) => s.rows.getAllKeys(mine)), all<Row[]>((s) => s.rows.getAll(mine))]);
  if (since !== forgot) return; // they signed out meanwhile
  files.clear(); rows.clear();
  fileKeys.forEach((k, i) => files.set((k as string[])[1]!, fileList[i]!));
  rowKeys.forEach((k, i) => rows.set((k as string[])[1]!, rowList[i]!));
  owner = a.owner; about = a;
  stir();
}
/** What is here of somebody is known from now on. Anybody else's things from this server go. There is only something to wait for if it is known whose that is: until then nothing is taken for kept. */
let meeting: Promise<void> | null = null;
/** Until it is known what is here, which the app doesn’t wait for when it opens. Before that it looks as if there were nothing. */
export const known = () => meeting?.catch(() => {}) ?? Promise.resolve();
export async function meet(place: string, user: User, key: string) {
  const mine = whose(place, user); if (owner === mine) return; // mostly, as `homeKept` was asked when the app opened
  const met = meeting = meets(place, user, key, mine); if (owner) await met; else met.catch(() => {});
}
async function meets(place: string, user: User, key: string, mine: string) {
  let since = forgot; const was = await inside<About | undefined>('readonly', (s) => s.about.get(place));
  if (since !== forgot) return; // they signed out meanwhile
  if (was && was.owner !== mine) { const gone = removeAccount(place); since = forgot; await gone; if (since !== forgot) return; } else if (owner === mine) return;
  const now = { auto: false, limit: 5e9, home: '', ...(was?.owner === mine && was), owner: mine, key };
  if (was?.owner !== mine) await inside('readwrite', (s) => { s.about.put(now, place); }); // whose it is comes before anything of theirs, as signing out finds that by this
  await take(now);
}
/** Who somebody is and what is on their shelf, to go by while the server is away. */
export async function keepHome(place: string, user: User, key: string, home: string) {
  const mine = whose(place, user), was = await inside<About | undefined>('readonly', (s) => s.about.get(place));
  if (was && was.owner !== mine) await removeAccount(place);
  const now = (a?: About): About => ({ auto: false, limit: 5e9, ...(a?.owner === mine && a), owner: mine, key, home });
  if (owner === mine) about = now(about!); // before it is written, as somebody may choose something meanwhile, and that is written after it
  if (was?.owner !== mine || was.key !== key || was.home !== home) await inside('readwrite', (s) => { const r = s.about.get(place); r.onsuccess = () => { s.about.put(now(r.result), place); }; }); // mostly it is what it was the last time
  if (owner !== mine) { await take(now(was)); if (owner === mine) about = now(about!); }
}
/** The same, read back. Only for the pass it was kept with. */
export async function homeKept(place: string, key: string) {
  const a = await inside<About | undefined>('readonly', (s) => s.about.get(place));
  if (a?.key !== key) return null;
  if (owner !== a.owner) await take(a);
  return a.home;
}
export async function saveSettings(place: string, change: Partial<Pick<About, 'auto' | 'limit'>>) {
  if (!about) throw new NotKept();
  const was = about, now = about = { ...about, ...change };
  stir();
  try { await inside('readwrite', (s) => { s.about.put(now, place); }); } catch (e) { if (about === now) { about = was; stir(); } throw e; }
}
/** Everything the account that was signed in at this place had here. */
export async function removeAccount(place: string) {
  forgetAll(); // before anything else can wait its turn to be written, and also if another tab has removed the rest
  const was = await inside<About | undefined>('readonly', (s) => s.about.get(place));
  if (was) await inside('readwrite', (s) => { s.about.delete(place); for (const k of ['rows', 'files', 'parts'] as const) s[k].delete(allOf(was.owner)); });
}

// ---------- records ----------
export async function putRow(id: string, row: Row) {
  if (!owner) await known(); // nobody's yet: it is about to be known whose this is
  const mine = owner, was = rows.get(id);
  rows.set(id, row); stir();
  try { await inside('readwrite', (s) => { if (owner === mine) s.rows.put(row, [mine, id]); }); } catch (e) {
    if (rows.get(id) === row) { if (was) rows.set(id, was); else rows.delete(id); stir(); } // or it would wait for something that never comes
    throw e;
  }
}
/** Drops the files of a record that no other one needs, and the record itself unless `as` says how to remember it. */
export async function dropRow(id: string, as?: Partial<Row>) {
  const row = rows.get(id);
  if (!row) return;
  const needed = new Set([...rows].flatMap(([other, r]) => (other === id ? [] : r.names))), gone = row.names.filter((n) => !needed.has(n)), mine = owner;
  if (as) rows.set(id, { want: row.want, since: row.since, played: row.played, names: [], songs: {}, ...as }); else rows.delete(id);
  gone.forEach((n) => files.delete(n));
  stir();
  await inside('readwrite', (s) => {
    if (owner !== mine) return;
    for (const n of gone) { s.files.delete([mine, n]); s.parts.delete(allOf(mine, n)); }
    if (as) s.rows.put(rows.get(id), [mine, id]); else s.rows.delete([mine, id]);
  });
}
/** Files that belong to no record: a download that was called off, or the app was closed halfway. */
export async function dropStrays() {
  const named = new Set([...rows.values()].flatMap((r) => r.names));
  for (const name of [...files.keys()]) if (!named.has(name)) await dropFile(name);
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
export async function keepFile(name: string, get: (from: number, to: number) => Promise<Response>) {
  const mine = owner, read = () => inside<File | undefined>('readonly', (s) => s.files.get([mine, name]));
  for (let f = await read(); ; f = await read()) {
    if (owner !== mine) throw new Error('Signed out');
    if (f) { files.set(name, f); stir(); }
    if (isWhole(f)) return;
    const from = f?.got ?? 0, r = await get(from, from + PART - 1), type = r.headers.get('content-type') ?? '';
    const part = r.status === 206, size = part ? Number(/\/(\d+)$/.exec(r.headers.get('content-range') ?? '')?.[1]) : 0;
    // The song can have been saved on the server since, as another file. Two halves of different files are no song.
    if (part && f && (type !== f.type || size !== f.size)) { await r.body?.cancel(); await dropFile(name); continue; }
    const body = await r.blob();
    if (!body.size || (part && !size)) throw new Error('That is no file');
    const n = part && f ? f.parts : 0, now: File = { type, size: size || body.size, got: (n ? from : 0) + body.size, parts: n + 1 };
    await inside('readwrite', (s) => {
      if (owner !== mine) return;
      const there = s.files.get([mine, name]) as IDBRequest<File | undefined>;
      there.onsuccess = () => {
        if ((there.result?.got ?? 0) !== from) return; // another window was quicker
        if (!n) s.parts.delete(allOf(mine, name));
        s.parts.put(body, [mine, name, n]);
        s.files.put(now, [mine, name]);
      };
    });
  }
}
async function dropFile(name: string) {
  const mine = owner;
  files.delete(name); stir();
  await inside('readwrite', (s) => { if (owner !== mine) return; s.files.delete([mine, name]); s.parts.delete(allOf(mine, name)); });
}
