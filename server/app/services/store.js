// What was fetched from elsewhere (scans, and answers of YouTube Music and MusicBrainz) and what the files in
// the music folder say about themselves, in one SQLite file
// that can be deleted without losing anything of anybody's. The first person to ask for a record has its
// scans made, everyone after that gets them from here.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const file = process.env.SEEDEE_DB ?? path.join(process.env.SEEDEE_HOME, 'fetched.sqlite');
if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
const TABLES = `
  PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS answers (key TEXT PRIMARY KEY, body TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS art     (key TEXT NOT NULL, kind TEXT NOT NULL, jpg BLOB, at INTEGER NOT NULL, PRIMARY KEY (key, kind));
  CREATE TABLE IF NOT EXISTS songs   (path TEXT PRIMARY KEY, stamp TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS loudness (video TEXT PRIMARY KEY, lufs REAL NOT NULL) WITHOUT ROWID;
`;
const day = 864e5;
const ASKED = {
  read: 'SELECT body, at FROM answers WHERE key = ?',
  write: 'INSERT INTO answers VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET body = excluded.body, at = excluded.at',
  forget: 'DELETE FROM answers WHERE at < ?',
  art: 'SELECT jpg, at FROM art WHERE key = ? AND kind = ?',
  kinds: 'SELECT kind, jpg IS NOT NULL AS found, at FROM art WHERE key = ?',
  songs: 'SELECT path, stamp, body FROM songs',
  keepSong: 'INSERT INTO songs VALUES (?, ?, ?) ON CONFLICT (path) DO UPDATE SET stamp = excluded.stamp, body = excluded.body',
  dropSong: 'DELETE FROM songs WHERE path = ?',
  loudness: 'SELECT lufs FROM loudness WHERE video = ?',
  keepLoudness: 'INSERT INTO loudness VALUES (?, ?) ON CONFLICT (video) DO UPDATE SET lufs = excluded.lufs',
  keepArt: 'INSERT INTO art VALUES (?, ?, ?, ?) ON CONFLICT (key, kind) DO UPDATE SET jpg = excluded.jpg, at = excluded.at',
};
/** @typedef {Record<keyof typeof ASKED, import('node:sqlite').StatementSync>} Asked */
/** @type {DatabaseSync} */ let db;
/** @type {Asked} */ let q;
function open(at) {
  const d = new DatabaseSync(at, { timeout: 5000 }); // a server that is just leaving lets go of it a moment late
  try {
    d.exec(TABLES);
    q = /** @type {Asked} */ (Object.fromEntries(Object.entries(ASKED).map(([name, sql]) => [name, d.prepare(sql)]))); db = d;
  } catch (e) { d.close(); throw e; }
}

// Nobody should be kept from their discs by a file that can be deleted. One that is damaged is set aside, and a new one begun. That
// is only for SQLite's own word that it is damaged (11) or no database at all (26): one that is locked or a disk that is full gets better by itself.
const CORRUPT = 11, damaged = (e) => [CORRUPT, 26].includes(e?.errcode & 255);
/** Does this with what is in the file. If the file turns out to be damaged, once more with a new one. @template T @param {() => T} job @returns {T} */
function mending(job) {
  try { return job(); } catch (e) { if (!damaged(e)) throw e; anew(e); return job(); }
}
function anew(why) {
  let where = 'a new one is begun';
  try { db?.close(); } catch { /* it was never opened, or can't even be closed */ }
  try { if (file !== ':memory:') aside(); open(file); }
  catch (e) { open(':memory:'); where = `it can’t be set aside (${e.message}), so what is fetched now is forgotten when the server stops`; }
  say(`fetched.sqlite is damaged (${why.message}). Nothing of anybody’s was in it: ${where}, and what was in it is fetched and read again.`);
}
// Only the last damaged one is kept. The file itself goes last: what SQLite writes beside one must never be found beside another.
function aside() {
  for (const more of ['-wal', '-shm', '']) patiently(() => {
    fs.rmSync(`${file}.damaged${more}`, { force: true });
    if (fs.existsSync(file + more)) fs.renameSync(file + more, `${file}.damaged${more}`);
  });
}
// On Windows whatever looks through new files has them for a moment.
function patiently(job) {
  for (let n = 0; ; n++) try { return job(); } catch (e) {
    if (n === 20 || !['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}
// The tests of single parts have no AdonisJS around this.
const say = (text) => import('@adonisjs/core/services/logger').then(({ default: logger }) => logger.warn(text)).catch(() => console.warn(text));
mending(() => { if (!db) open(file); });

// An answer that can't be read is none.
function answer(key) {
  const row = mending(() => q.read.get(key));
  try { return row && { value: JSON.parse(/** @type {string} */ (row.body)), at: Number(row.at) }; } catch { return undefined; }
}

// Returns the saved answer, or makes and saves it. Two people asking at once share one lookup.
// If a refresh fails, the old answer is better than none. `days` can depend on the answer.
const making = new Map();
export async function saved(key, days, make) {
  const row = answer(key);
  if (row && Date.now() - row.at < (typeof days === 'function' ? days(row.value) : days) * day) return row.value;
  if (!making.has(key)) making.set(key, (async () => {
    try {
      const value = await make();
      try { mending(() => q.write.run(key, JSON.stringify(value), Date.now())); } catch { /* a full disk: it's asked for again next time */ }
      return value;
    } catch (e) {
      if (row) return row.value;
      throw e;
    }
  })().finally(() => making.delete(key)));
  return making.get(key);
}

/** The saved answer however old it is, or null. */
export const kept = (key) => answer(key)?.value ?? null;

// { disc: true, back: false }: there is a disc scan and no back. A kind that is missing was never
// looked for, or came up empty over a month ago and is due another look.
export const artKinds = (key) => Object.fromEntries(mending(() => q.kinds.all(key)).filter((r) => r.found || Date.now() - r.at < 30 * day).map((r) => [r.kind, !!r.found]));
export const forget = (days) => mending(() => q.forget.run(Date.now() - days * day));
export const readArt = (key, kind) => mending(() => q.art.get(key, kind))?.jpg ?? null;
export const keepArt = (key, kind, jpg) => mending(() => q.keepArt.run(key, kind, jpg, Date.now()));

// What a file in the music folder says about itself. `stamp` is its size and date, to see whether it changed.
export const knownSongs = () => mending(() => q.songs.all().map((r) => {
  let song; try { song = JSON.parse(/** @type {string} */ (r.body)); } catch { /* said below */ }
  if (typeof song?.title !== 'string' || typeof song.artist !== 'string' || typeof song.album !== 'string') throw Object.assign(new Error('a song in it can’t be read'), { errcode: CORRUPT });
  return { path: /** @type {string} */ (r.path), stamp: /** @type {string} */ (r.stamp), song };
}));
export const keepSong = (path, stamp, body) => mending(() => q.keepSong.run(path, stamp, JSON.stringify(body)));
/** Many at once, which is much quicker than one by one. @param {[path: string, stamp: string, body: object][]} songs */
export const keepSongs = (songs) => mending(() => {
  db.exec('BEGIN');
  try { for (const [path, stamp, body] of songs) q.keepSong.run(path, stamp, JSON.stringify(body)); db.exec('COMMIT'); }
  catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; }
});
export const dropSong = (path) => mending(() => q.dropSong.run(path));

// How loud YouTube says an upload is, in LUFS.
export const readLoudness = (video) => /** @type {number | undefined} */ (mending(() => q.loudness.get(video))?.lufs);
export const keepLoudness = (video, lufs) => { try { mending(() => q.keepLoudness.run(video, lufs)); } catch { /* a full disk: it is measured as it plays */ } };
