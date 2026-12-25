// What was fetched from elsewhere (scans, and answers of YouTube Music and MusicBrainz) and what the files in
// the music folder say about themselves, in one SQLite file
// that can be deleted without losing anything of anybody's. The first person to ask for a record has its
// scans made, everyone after that gets them from here.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const file = process.env.SEEDEE_DB ?? path.join(process.env.SEEDEE_HOME, 'fetched.sqlite');
if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec(`
  PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS answers (key TEXT PRIMARY KEY, body TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS art     (key TEXT NOT NULL, kind TEXT NOT NULL, jpg BLOB, at INTEGER NOT NULL, PRIMARY KEY (key, kind));
  CREATE TABLE IF NOT EXISTS songs   (path TEXT PRIMARY KEY, stamp TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS loudness (video TEXT PRIMARY KEY, lufs REAL NOT NULL) WITHOUT ROWID;
`);
const day = 864e5;
const q = {
  read: db.prepare('SELECT body, at FROM answers WHERE key = ?'),
  write: db.prepare('INSERT INTO answers VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET body = excluded.body, at = excluded.at'),
  art: db.prepare('SELECT jpg, at FROM art WHERE key = ? AND kind = ?'),
  kinds: db.prepare('SELECT kind, jpg IS NOT NULL AS found, at FROM art WHERE key = ?'),
  songs: db.prepare('SELECT path, stamp, body FROM songs'),
  keepSong: db.prepare('INSERT INTO songs VALUES (?, ?, ?) ON CONFLICT (path) DO UPDATE SET stamp = excluded.stamp, body = excluded.body'),
  dropSong: db.prepare('DELETE FROM songs WHERE path = ?'),
  loudness: db.prepare('SELECT lufs FROM loudness WHERE video = ?'),
  keepLoudness: db.prepare('INSERT INTO loudness VALUES (?, ?) ON CONFLICT (video) DO UPDATE SET lufs = excluded.lufs'),
  keepArt: db.prepare('INSERT INTO art VALUES (?, ?, ?, ?) ON CONFLICT (key, kind) DO UPDATE SET jpg = excluded.jpg, at = excluded.at'),
};

// Returns the saved answer, or makes and saves it. Two people asking at once share one lookup.
// If a refresh fails, the old answer is better than none. `days` can depend on the answer.
const making = new Map();
export async function saved(key, days, make) {
  const row = q.read.get(key);
  if (row && Date.now() - row.at < (typeof days === 'function' ? days(JSON.parse(row.body)) : days) * day) return JSON.parse(row.body);
  if (!making.has(key)) making.set(key, (async () => {
    try {
      const value = await make();
      try { q.write.run(key, JSON.stringify(value), Date.now()); } catch { /* a full disk: it's asked for again next time */ }
      return value;
    } catch (e) {
      if (row) return JSON.parse(row.body);
      throw e;
    }
  })().finally(() => making.delete(key)));
  return making.get(key);
}

/** The saved answer however old it is, or null. */
export const kept = (key) => { const row = q.read.get(key); return row ? JSON.parse(row.body) : null; };

// { disc: true, back: false }: there is a disc scan and no back. A kind that is missing was never
// looked for, or came up empty over a month ago and is due another look.
export const artKinds = (key) => Object.fromEntries(q.kinds.all(key).filter((r) => r.found || Date.now() - r.at < 30 * day).map((r) => [r.kind, !!r.found]));
export const forget = (days) => db.prepare('DELETE FROM answers WHERE at < ?').run(Date.now() - days * day);
export const readArt = (key, kind) => q.art.get(key, kind)?.jpg ?? null;
export const keepArt = (key, kind, jpg) => q.keepArt.run(key, kind, jpg, Date.now());

// What a file in the music folder says about itself. `stamp` is its size and date, to see whether it changed.
export const knownSongs = () => q.songs.all();
export const keepSong = (path, stamp, body) => q.keepSong.run(path, stamp, JSON.stringify(body));
/** Many at once, which is much quicker than one by one. @param {[path: string, stamp: string, body: object][]} songs */
export function keepSongs(songs) {
  db.exec('BEGIN');
  try { for (const s of songs) keepSong(...s); db.exec('COMMIT'); }
  catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; }
}
export const dropSong = (path) => q.dropSong.run(path);

// How loud YouTube says an upload is, in LUFS.
export const readLoudness = (video) => /** @type {number | undefined} */ (q.loudness.get(video)?.lufs);
export const keepLoudness = (video, lufs) => { try { q.keepLoudness.run(video, lufs); } catch { /* a full disk: it is measured as it plays */ } };
