// The music folder: songs people have as files. It is kept as Artist/Album (Year)/01 Song.mp3, and files
// put there by hand are found too, wherever they are. A song that is here is played from here, also when
// the disc on the shelf came from the store. Songs of mixes are in a folder of their own, by who sings them.
import { hash as digest, randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Transform, type Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { parseFile, selectCover, type IAudioMetadata } from 'music-metadata'
import sharp from 'sharp'
import env from '#start/env'
import type { Album, Disc, Loudness, Track } from '../types.ts'
import { fail } from './errors.ts'
import { VIDEO_ID } from './ids.js'
import { databaseNow, keeping } from './keeping.ts'
import { bare, core, fold, keyFor, lead, words } from './names.js'
import { NEUTRAL, roomColor } from './palette.js'
import { halfPicture, keptPicture } from './pictures.ts'
import { remembered } from './remembered.ts'
import { starter } from './starter.ts'
import { dropSong, keepSong, keepSongs, knownSongs, readLoudness } from './store.js'

const DIR = env.get('SEEDEE_MUSIC'), INCOMING = path.join(env.get('SEEDEE_HOME'), 'Incoming')
// `.mp4` and `.webm` are how most songs come from YouTube (downloads.ts), so they are last: somebody's own file goes first.
const TYPES: Record<string, string> = { '.flac': 'audio/flac', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.mp4': 'audio/mp4', '.webm': 'audio/webm' }
const BEST = Object.keys(TYPES) // of two files with the same song, the one whose kind comes first
const FILMS: Record<string, string> = { 'video/mp4': '.mp4', 'video/webm': '.webm' } // played for their sound
const LARGEST = 2 * 1024 ** 3

// `loud` is what its tags say of its loudness, and null if they say nothing; one that was read before tags were asked for that has none yet.
// `upload`: it was saved from this upload on YouTube, byte for byte. `room`: the colour of a room for the cover in it, once somebody asked.
interface Song { title: string; artist: string; by: string; album: string; year: number | null; no: number; side: number; ms: number; cover: boolean; loud?: Loudness | null; upload?: string; room?: string }
interface File extends Song { id: string; path: string; stamp: string }
interface Own { id: string; key: string; files: File[] }

const hash = (s: string) => digest('sha256', s).slice(0, 16)
const kind = (file: string) => path.extname(file).toLowerCase()
/** The kind of file to keep a stream as, by the content type it has. */
export const kindOf = (type: string | null) => { const t = type?.split(';')[0].trim().toLowerCase() ?? ''; return FILMS[t] ?? BEST.find((k) => TYPES[k] === t) }

// What is on somebody's mix is nobody else's business, so nothing here says which mix a song is from, and
// this folder is no record: the store doesn't show it. The same song on several mixes is one file.
const FROM_MIXES = 'Songs from mixes', fromMix = (at: string) => at.startsWith(FROM_MIXES + path.sep)

// A name that every system takes as a file or a folder, and that isn't our own. Tags can say anything, "../.." too.
const tidyName = (s: string) => {
  const t = s.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+/, '').slice(0, 80).replace(/[\s.]+$/, '')
  return !t || /^(con|prn|aux|nul|com\d|lpt\d|songs from mixes)$/i.test(t.split('.')[0]) ? `_${t}` : t
}
// What the folder can hold of a name: no "/" or "?", and not all of a very long one. Names are compared by
// this, so that a song from the store and the file it was saved as are known to be the same.
const held = remembered((s) => bare(tidyName(s)).slice(0, 60))
const name = remembered((title) => held(core(title)))
const orMark = (s: string) => (tidyName(s) === '_' ? '_' : s) // of a record called "?" only its year would be left
const folded = remembered(fold) // every song of a record says the same two names
const recordKey = (s: Song) => `${folded(s.artist)}|${folded(s.album)}` // what its id is made from
const recordName = (artist: string, title: string) => `${held(artist)}|${held(title)}`
const songName = (by: string, title: string) => `${held(lead(tidyName(by)))}|${name(tidyName(title))}` // cut like a file's first, or one that is cut within its "(feat. …)" would be another
// A record by several artists goes by all of them, and by the first.
export const namesOf = (d: Disc) => [d.artist, d.lead?.name ?? d.artist].map((who) => recordName(who, d.title))

// ---------- how loud a file says it is ----------
// ReplayGain tags say by how much a song is to be turned to come to -18 LUFS, and give the highest sample. Opus files
// have `R128_*_GAIN` of their own instead, to -23 LUFS, in 256ths of a decibel.
function loudness({ common: c, native }: IAudioMetadata): Loudness | null {
  const r128 = (which: string) => { const v = Number(Object.values(native).flat().find((t) => t.id.toUpperCase().endsWith(`R128_${which}_GAIN`))?.value); return Number.isFinite(v) ? -23 - v / 256 : undefined }
  const level = (lufs: number | undefined, peak: number | undefined) => (lufs !== undefined && lufs > -70 && lufs < 5 ? { lufs, ...(peak !== undefined && peak > 0 && peak < 8 && { peak }) } : undefined)
  const rg = (gain?: { dB: number }) => (gain && Number.isFinite(gain.dB) ? -18 - gain.dB : undefined)
  const track = level(r128('TRACK') ?? rg(c.replayGainTrackGain), c.replayGainTrackPeak?.ratio), record = level(r128('ALBUM') ?? rg(c.replayGainAlbumGain), c.replayGainAlbumPeak?.ratio)
  return track || record ? { ...track, ...(record && { record }) } : null
}

// ---------- reading a file ----------
// What it doesn't say is taken from its name: "Artist/Album (2000)/01 Song.mp3".
async function read(file: string, called: string): Promise<Song> {
  const tags = await parseFile(file, { duration: true, skipPostHeaders: true }).catch(() => null), { common: c, format: f } = tags ?? {}
  if (!tags || !c || !f || !(f.duration || f.sampleRate)) throw fail(415, `${path.basename(called)} can’t be read as music`)
  const [folder, above] = path.dirname(called).split(/[\\/]/).filter((d) => d && d !== '.').reverse(), sound = { ms: Math.round((f.duration ?? 0) * 1000), cover: !!c.picture?.length, loud: loudness(tags) }
  if (fromMix(called)) return { title: path.basename(called, path.extname(called)).replace(/ \([2-9]\)$/, ''), by: folder, artist: folder, album: '', year: null, no: 0, side: 1, ...sound }
  const [, no, rest] = /^(?:\d+-)?(\d{1,3})[\s._-]+(.+)$/.exec(path.basename(called, path.extname(called))) ?? []
  const [, album, year] = /^(.+?)(?: \((\d{4})\))?$/.exec(folder ?? '') ?? [], line = (s?: string | null) => s?.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 200)
  const by = line(c.getArtist()) || line(c.albumArtist) || line(above) || 'Unknown artist'
  return {
    title: line(c.title) || line(rest ?? path.basename(called, path.extname(called))) || 'Unknown song', by, artist: line(c.albumArtist) || by, album: line(c.album) || line(album) || 'Unknown album',
    year: c.year ?? (Number(year) || null), no: c.trackNumber ?? (Number(no) || 0), side: c.discNumber ?? 1, ...sound,
  }
}

// ---------- what is there ----------
const files = new Map<string, File>(), records = new Map<string, Own>()
const byId = new Map<string, Own>(), byFile = new Map<string, File>()
// The same records by their name, with and without its edition, and every song by who plays it. The shelf does without, so each is made when somebody first looks for one.
const lazy = <T>(make: () => T) => { let made: T | undefined; return { get: () => (made ??= make()), forget: () => { made = undefined } } }
const byName = lazy(() => Map.groupBy(records.values(), ({ files: [f] }) => recordName(f.artist, f.album)))
const byEdition = lazy(() => Map.groupBy(records.values(), ({ files: [f] }) => keyFor(f.artist, f.album)))
const bySong = lazy(() => Map.groupBy([...records.values()].flatMap((r) => r.files).concat([...files.values()].filter((f) => fromMix(f.path))), (f) => songName(f.by, f.title)))
let arranged = 0, colours = 0
/** Is another one after anything has changed of what the shelf shows from here. */
export const folderNow = () => `${arranged} ${colours}`
const entry = (at: string, stamp: string, s: Song): File => ({ ...s, path: at, stamp, id: `f-${hash([recordKey(s), s.side, s.no, name(s.title)].join('|'))}` })
for (const r of knownSongs()) files.set(r.path, entry(r.path, r.stamp, r.song as Song))
const asBefore = new WeakSet(files.values()) // those that haven’t changed since the server started, as far as it knows
arrange()

function arrange() {
  for (const m of [records, byId, byFile]) m.clear()
  for (const m of [byName, byEdition, bySong]) m.forget()
  arranged++
  const own = [...files.values()].filter((f) => !fromMix(f.path)), rank = new Map(own.map((f) => [f, BEST.indexOf(kind(f.path))]))
  for (const f of own.sort((a, b) => rank.get(a)! - rank.get(b)! || (a.path < b.path ? -1 : 1))) {
    const key = recordKey(f), r = records.get(key) ?? { id: `own:${hash(key)}`, key, files: [] }
    if (!r.files.some((o) => o.id === f.id)) r.files.push(f)
    records.set(key, r)
  }
  for (const r of records.values()) {
    r.files.sort((a, b) => a.side - b.side || a.no - b.no || (a.path < b.path ? -1 : 1))
    byId.set(r.id, r)
    for (const f of r.files) byFile.set(f.id, f)
  }
}
type Said = [path: string, stamp: string, body: Song]
const said = ({ id: _, path: at, stamp, ...song }: File): Said => [at, stamp, song]
const keep = (f: File) => keepSong(...said(f))
// Many at once, which is much quicker. A song that was taken in anew meanwhile is known better already.
function keepAll(list: File[]) {
  try { keepSongs(list.splice(0).filter((f) => files.get(f.path) === f).map(said)) } catch { /* a full disk: it is found out again after the next start */ }
}
async function learn(at: string, stamp: string, known: Partial<Song> = {}) {
  const f = entry(at, stamp, { ...await read(path.join(DIR, at), at), ...known })
  keep(f); files.set(at, f)
}
// A song that was read before tags were asked how loud it is gets just that: the rest of what is known about it stays.
async function askLoudness(f: File) {
  f.loud = loudness(await parseFile(path.join(DIR, f.path), { skipCovers: true, skipPostHeaders: true }))
  keep(f)
}
const stampOf = async (at: string) => { const s = await fs.stat(path.join(DIR, at)); return `${s.size} ${Math.round(s.mtimeMs)}` }

let looked = 0, looking: Promise<void> | null = null
async function look() {
  const had = [...files.keys()] // songs that are taken in from here on are left alone
  const there = await fs.readdir(DIR, { recursive: true, withFileTypes: true }).catch((e) => { if (e.code === 'ENOENT') return []; throw e })
  const now = new Set(there.filter((f) => f.isFile() && !f.name.startsWith('.') && kind(f.name) in TYPES).map((f) => path.relative(DIR, path.join(f.parentPath, f.name)))), todo = [...now]
  let changed = false
  const fresh: File[] = [], repaint: File[] = []
  for (const at of had) if (!now.has(at)) { files.delete(at); dropSong(at); changed = true }
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let at = todo.pop(); at; at = todo.pop()) try {
      const stamp = await stampOf(at), had = files.get(at)
      if (had?.stamp !== stamp) {
        const f = entry(at, stamp, await read(path.join(DIR, at), at))
        if (files.get(at) !== had) continue // it was taken in meanwhile, and with that more is known of it than it says itself
        files.set(at, f); changed = true
        if (had?.room) repaint.push(f)
        if (fresh.push(f) >= 100) keepAll(fresh)
      }
      else if (had.loud === undefined) await askLoudness(had)
    } catch { /* gone again, or not music */ }
  }))
  if (fresh.length) keepAll(fresh)
  if (changed) arrange()
  for (const f of repaint) paintLater(f)
  looked = Date.now()
}
/** Look at the folder again, unless that was done in the last `age` milliseconds. */
export const refresh = async (age = 0) => { if (Date.now() - looked > age) await (looking ??= look().finally(() => { looking = null })) }

// ---------- records ----------
const disc = (r: Own): Disc => ({ id: r.id, title: r.files[0].album, artist: r.files[0].artist, lead: { name: r.files[0].artist }, year: r.files.find((f) => f.year)?.year ?? null, kind: 'Album', art: r.files.some((f) => f.cover) ? r.id : null })
// The files that are from a record in the store: by its full name, or without "(Deluxe Edition)" if that leaves one record.
function filesOf(d: Disc): File[] {
  const same = new Set(namesOf(d).flatMap((n) => byName.get().get(n) ?? []))
  if (same.size) return [...same].flatMap((r) => r.files)
  const like = byEdition.get().get(keyFor(d.lead?.name ?? d.artist, d.title)) ?? []
  return like.length === 1 ? like[0].files : []
}
export const ownDiscs = (): Disc[] => [...records.values()].map(disc)
/** The record that a file is on. */
export const recordOf = (f: File) => disc(records.get(recordKey(f))!)
export const ownFound = (q: string) => { const want = words(q); return want.length ? ownDiscs().filter((d) => { const has = words(`${d.artist} ${d.title}`); return want.every((w: string) => has.some((h: string) => h.startsWith(w))) }) : [] }
export const sameRecord = (a: Disc, b: Disc) => namesOf(a).some((n) => namesOf(b).includes(n))

/** For each song of a record, the file in the music folder if it is there. */
export function filesFor(album: Album): (File | undefined)[] {
  if (album.kind === 'Mix') return album.tracks.map(fileOf)
  const there = Map.groupBy(filesOf(album), (f) => name(f.title)), wanted = album.tracks.map((t) => name(t.title))
  return wanted.map((title, n) => {
    const same = there.get(title) ?? [], alone = wanted.indexOf(title) === wanted.lastIndexOf(title)
    return same.find((f) => f.no === n + 1) ?? (alone ? same[0] : undefined) // two songs called "Interlude" are told apart by their number
  })
}

// A song on a mix was saved for some mix, or is here with a record. Its length tells the recordings of it apart.
const SPARE = 5000, off = (a: { ms: number }, b: { ms: number }) => Math.abs(a.ms - b.ms)
const fileOf = (t: Track): File | undefined => bySong.get().get(songName(t.by ?? '', t.title))?.filter((f) => !t.ms || off(f, t) < SPARE).sort((a, b) => off(a, t) - off(b, t))[0]

/** `told` gives the colour that was found for it when it went on a shelf. Where the colour of the cover was never written down with
 * the file, as by an older version, that one will do until it is: the shelf doesn't wait for hundreds of covers to be read. */
export async function ownRecord(id: string, told?: () => string | undefined): Promise<Album | null> {
  const r = byId.get(id)
  if (!r) return null
  const tracks = r.files.map((f): Track => ({ title: f.title, ms: f.ms, yt: [f.id], ...(f.by !== f.artist && fold(f.by) !== fold(f.artist) && { by: f.by }) }))
  return { ...disc(r), link: '', tracks, room: await roomOf(r, told) }
}
// The colour is kept with what else is known of the file, so it goes when the file changes. (Should palette.js ever give
// others, it needs another name there.) A picture that can't be read is remembered as that until the next start.
const painting = new WeakMap<File, Promise<string>>(), queued = new WeakSet<File>(), painted: File[] = []
/** Writes down the colours that were found and aren't yet. They wait for each other a moment, which a server that stops doesn't. */
const keepRooms = () => { if (painted.length) keepAll(painted) }
app.terminating(keepRooms)
function paint(f: File) {
  if (!painting.has(f)) painting.set(f, pictureIn(f, 24).then((b) => {
    f.room = roomColor(new Uint8Array(b))
    if (painted.push(f) === 1) setTimeout(keepRooms, 500).unref() // a whole shelf is asked for at once, and nobody should wait for the disk
    return f.room
  }).catch(() => NEUTRAL))
  return painting.get(f)!
}
// One after the other, so that covers and songs that somebody waits for come first.
let behind: Promise<unknown> = Promise.resolve()
function paintLater(f: File, was?: string) { if (!queued.has(f)) { queued.add(f); behind = behind.then(() => paint(f)).then((is) => { if (was && is !== was) colours++ }) } }
async function roomOf(r: Own, told?: () => string | undefined) {
  const f = r.files.find((x) => x.cover)
  if (!f) return NEUTRAL
  if (f.room) return f.room
  const was = asBefore.has(f) ? told?.() : undefined
  if (!was) return paint(f)
  paintLater(f, was)
  return was
}
// Most covers are no larger than what we make of them. Such a one is given as it is, which is quicker, and better than a copy of a copy.
// Not one that is turned, has colours of its own or carries anything else along, nor one that is heavy for its size.
const HEAVY = 300_000
sharp.cache(false) // each picture is made once, and the cache would keep 50 MB of them
async function fitsAsItIs(b: Uint8Array, px: number) {
  if (b.length > HEAVY || b.at(-2) !== 0xff || b.at(-1) !== 0xd9) return false // without these two at the end it was cut off, or something hangs on it
  const m = await sharp(b).metadata()
  return m.format === 'jpeg' && m.width <= px && m.height <= px && m.space === 'srgb' && !m.exif && !m.icc && !m.xmp && !m.iptc
}
async function pictureIn(f: File, px: number) {
  const picture = selectCover((await parseFile(path.join(DIR, f.path))).common.picture)
  if (!picture) throw fail(404, 'No picture')
  if (px > 100 && await fitsAsItIs(picture.data, px)) return Buffer.from(picture.data)
  return sharp(picture.data).rotate().resize(px, px, { fit: 'inside', withoutEnlargement: px > 100 }).flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer()
}
/** The picture inside one of the files of a record. It is kept by when the file last changed in any way, so another one is made
 * then, also after a program that puts the file's date back. */
export async function ownCover(id: string, half = false) {
  const f = byId.get(id)?.files.find((x) => x.cover)
  if (!f) throw fail(404, 'No picture')
  const { size, mtimeMs, ctimeMs } = await fs.stat(path.join(DIR, f.path))
  const name = `own|${f.path}|${size} ${mtimeMs} ${ctimeMs}`, whole = () => keptPicture(name, Infinity, async () => new Response(new Uint8Array(await pictureIn(f, 1200))))
  return half ? halfPicture(name, Infinity, whole) : whole()
}

// ---------- playing ----------
/** The file to play for a song: one of the folder's own, or an upload on YouTube that we have as a file. */
export async function fileFor(id: string): Promise<{ path: string; type: string } | null> {
  const f = await songFor(id)
  return f ? { path: path.join(DIR, f.path), type: TYPES[kind(f.path)] } : null
}
/** How loud songs are, by their ids: what their own tags say, or else what YouTube said of the upload each was saved from, or is. */
export async function loudnessFor(ids: string[]): Promise<Record<string, Loudness>> {
  const found = await songsFor(ids)
  return Object.fromEntries(ids.map((id) => {
    const f = found.get(id), upload = f ? f.upload : id, lufs = f?.loud?.lufs === undefined && upload ? readLoudness(upload) : undefined
    return [id, { ...(lufs !== undefined && { lufs }), ...f?.loud, ...(f && { file: hash(`${f.path}|${f.stamp}`) }) }]
  }))
}
const songFor = async (id: string) => (await songsFor([id])).get(id)
async function songsFor(ids: string[]): Promise<Map<string, File>> {
  void refresh(60_000).catch(() => {})
  const found = new Map(ids.flatMap((id) => { const f = byFile.get(id); return f ? [[id, f] as const] : [] })), left = files.size ? ids.filter((id) => !found.has(id) && VIDEO_ID.test(id)) : []
  if (!left.length) return found
  // For one song the database finds its records quicker than all of them are gone through, unless that was done before.
  if (left.length === 1 && !(kept.has('') && kept.still('', await recordsNow()))) { const f = await playsFor(left[0]); return f ? found.set(left[0], f) : found }
  const uploads = await byUpload()
  for (const id of left) { const f = uploads.get(id); if (f) found.set(id, f) }
  return found
}
async function playsFor(id: string): Promise<File | undefined> {
  const rows: { body: string }[] = await db.from('records').select('body').whereRaw('instr(body, ?) > 0', [`"${id}"`])
  for (const a of [...starter, ...rows.map((r) => JSON.parse(r.body) as Album)]) {
    const n = a.tracks.findIndex((t) => t.yt.includes(id)), f = n < 0 ? undefined : filesFor(a)[n]
    if (f) return f
  }
}
// The files that play for uploads on YouTube, which only the records that somebody has can tell. Going through all of them for each
// disc would take longer than the rest of the answer. Whatever changes one of them says when, so they are as they were if there
// are as many and none is newer; what else is written, like every play, doesn't count.
let counted = { mark: '', now: '' }
const kept = keeping<Map<string, File>>(1)
async function recordsNow() {
  const mark = `${await databaseNow()} ${arranged}`
  if (counted.mark !== mark) {
    const [r] = await db.rawQuery(`select count(*) || ' ' || max(at) || ' ' || sum(at) || ' ' || sum(octet_length(body)) as mark from records`) as { mark: string | null }[]
    counted = { mark, now: `${r.mark} ${arranged}` }
  }
  return counted.now
}
const byUpload = async (): Promise<Map<string, File>> => kept('', await recordsNow(), async () => {
  const rows: { body: string }[] = await db.from('records').select('body'), by = new Map<string, File>()
  for (const a of [...starter, ...rows.map((r) => JSON.parse(r.body) as Album)]) {
    if (a.kind !== 'Mix' && !filesOf(a).length) continue
    const there = filesFor(a), seen = new Set<string>()
    a.tracks.forEach((t, n) => { for (const id of t.yt) if (!seen.has(id)) { seen.add(id); if (there[n] && !by.has(id)) by.set(id, there[n]) } })
  }
  return by
})

// ---------- taking in a file ----------
// A file appears in the folder whole or not at all, also when the folder is on another disk.
async function move(from: string, to: string) {
  await fs.rename(from, to).catch(async (e) => {
    if (e.code !== 'EXDEV') throw e
    const part = path.join(path.dirname(to), `.${path.basename(from)}`)
    try { await fs.copyFile(from, part); await fs.rename(part, to) } finally { await fs.rm(part, { force: true }) }
  })
}
let placing: Promise<unknown> = Promise.resolve() // one at a time, so two can't take the same name
/** Puts a file in its place in the folder. `called` is its name where it came from; `known` is what doesn't
 * have to be read from that or from its tags. A song `forMix` goes to those. */
export async function takeIn(body: Readable, called: string, known: Partial<Song> = {}, forMix = false): Promise<File> {
  body.on('error', () => {}) // it can break off before the pipeline listens, which finds out all the same
  if (!(kind(called) in TYPES)) throw fail(415, `${path.basename(called)} isn’t a kind of music file Seedee plays`)
  const temp = path.join(INCOMING, `${randomUUID()}${kind(called)}`)
  let size = 0
  try {
    await fs.mkdir(INCOMING, { recursive: true })
    await pipeline(body, new Transform({ transform(b, _, next) { size += b.length; next(size > LARGEST ? fail(413, `${path.basename(called)} is too large`) : null, b) } }), createWriteStream(temp))
    const s = { ...await read(temp, called), ...known }, two = (n: number) => String(n).padStart(2, '0')
    const folder = forMix ? path.join(FROM_MIXES, tidyName(s.by)) : path.join(tidyName(s.artist), tidyName(s.year ? `${orMark(s.album).slice(0, 72)} (${s.year})` : s.album))
    const title = `${s.no && !forMix ? `${s.side > 1 ? `${s.side}-` : ''}${two(s.no)} ` : ''}${orMark(s.title)}`
    const place = async () => {
      await fs.mkdir(path.join(DIR, folder), { recursive: true })
      for (let n = 1; ; n++) {
        const at = path.join(folder, `${tidyName(title)}${n > 1 ? ` (${n})` : ''}${kind(called)}`), to = path.join(DIR, at), there = await fs.stat(to).catch(() => null)
        if (there && (there.size !== size || off(files.get(at) ?? s, s) >= SPARE)) continue // another file with this name stays as it is
        if (!there) await move(temp, to)
        await learn(at, await stampOf(at), forMix ? known : { upload: known.upload }); arrange()
        return files.get(at)!
      }
    }
    return await (placing = placing.then(place, place)) as File
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOSPC') throw fail(507, 'The disk with the music folder is full')
    throw e
  } finally { await fs.rm(temp, { force: true }) }
}
