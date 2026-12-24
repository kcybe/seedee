// Offline copies. When a record goes on a shelf its songs are fetched once, in the background, and put in
// the music folder, where the player looks before it asks YouTube. What is saved is what is in the folder;
// this only knows how far it has got since the server started.
import { Readable } from 'node:stream'
import env from '#start/env'
import { openAudio } from '../audio/open.js'
import { audioUrl } from '../audio/stream.js'
import type { Album, DownloadJob, DownloadState, Track } from '../types.ts'
import { isWritten } from './cd.js'
import { catalogue } from './catalogue.ts'
import type { Told } from './errors.ts'
import { OWN_ID, idOf } from './ids.js'
import { filesFor, kindOf, refresh, takeIn } from './music.ts'

const LARGEST = 512 * 1024 ** 2
const jobs = new Map<string, DownloadJob>() // the latest one for each record
const underWay = (job?: DownloadJob) => job?.status === 'queued' || job?.status === 'downloading'
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
let last: Promise<void> = Promise.resolve() // one record after another, in the order they were asked for
const changed = new Map<string, Album>() // discs that got songs while they were being saved

/** Saves the songs of a record that aren't in the folder yet. Comes back at once; the work waits its turn. */
export function saveRecord(album: Album) {
  const id = idOf(album)
  if (underWay(jobs.get(id))) return void (isWritten(album) && changed.set(id, album))
  if (!env.get('SEEDEE_DOWNLOADS') || OWN_ID.test(id) || filesFor(album).every(Boolean)) return
  const job: DownloadJob = { status: 'queued', done: 0, total: album.tracks.length, current: '', failed: 0, error: '' }
  jobs.set(id, job)
  last = last.then(() => run(album, job))
}

// Never fails: what goes wrong with a song is written down, and the next one gets its turn.
async function run(album: Album, job: DownloadJob) {
  job.status = 'downloading'
  await refresh(2000).catch(() => {}) // the songs may have been put there by hand meanwhile
  for (const [n, track] of album.tracks.entries()) {
    job.current = track.title
    try { if (!filesFor(album)[n]) await saveSong(album, n) } catch (e) { job.failed++; job.error ||= message(e) }
    job.done++
  }
  job.current = ''
  job.status = !job.failed ? 'done' : job.failed < job.total ? 'partial' : 'failed'
  const again = changed.get(idOf(album))
  if (changed.delete(idOf(album))) saveRecord(again!)
}

// A song's own uploads, and then the ones the player would look for when those refuse.
async function* uploadsOf(album: Album, track: Track): AsyncGenerator<string> {
  yield* track.yt
  yield* await catalogue.match({ artist: track.by ?? album.artist, title: track.title, s: Math.round(track.ms / 1000), explicit: !!track.x }, track.yt).catch(() => [])
}
async function saveSong(album: Album, n: number) {
  let trouble: unknown = new Error('No upload of this song could be found')
  for await (const id of uploadsOf(album, album.tracks[n])) {
    try { return await saveUpload(id, album, n) } catch (e) {
      if ((e as Told).status === 507) throw e // the disk is full, for the other uploads as well
      trouble = e
    }
  }
  throw trouble
}

// Kept as it comes, not re-encoded. The stream has no tags, so the names are the record's. A song of a mix is
// known by the length it has there, because another upload of it can be a little longer.
async function saveUpload(id: string, album: Album, n: number) {
  const { title, by = album.artist, ms } = album.tracks[n]
  const r = (await openAudio((refused?: number) => audioUrl(id, refused), { range: 'bytes=0-' }))! // googlevideo is friendlier to those who ask for a range
  const type = r.headers.get('content-type'), kind = kindOf(type), large = Number(r.headers.get('content-length')) > LARGEST
  if (!kind || !r.body || large) {
    await r.body?.cancel()
    throw new Error(large ? 'The song is too large to save' : `The stream was not a kind of music file (${type ?? 'unknown'})`)
  }
  const mix = album.kind === 'Mix', known = mix ? { title, by, ...(ms && { ms }) } : { title, by, artist: album.artist, album: album.title, year: album.year ?? null, no: n + 1, side: 1 }
  await takeIn(Readable.fromWeb(r.body as never), `${title}${kind}`, { ...known, upload: id }, mix)
}

/** How far saving is for these discs, and how many songs of each are in the folder. */
export async function downloadState(discs: Album[]): Promise<DownloadState> {
  // While songs are being saved the app asks often, and then every new file is known already.
  if (![...jobs.values()].some(underWay)) await refresh(3000).catch(() => {})
  const state: DownloadState = { on: env.get('SEEDEE_DOWNLOADS'), jobs: {}, local: {} }
  for (const a of discs) {
    const id = idOf(a), job = jobs.get(id)
    if (job) state.jobs[id] = job
    state.local[id] = { have: filesFor(a).filter(Boolean).length, total: a.tracks.length }
  }
  return state
}
