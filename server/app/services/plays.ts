// What everybody listened to. Each account has its own history, and nobody sees another's.
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { Play } from '../types.ts'
import { ALBUM_ID, ARTIST_ID, BURN_ID, FILE_ID, LOVED_ID, MIX_ID, OWN_ID, VIDEO_ID } from './ids.js'
import { forgetScrobbles, queueScrobbles } from './scrobbling.ts'
import { isStarter } from './starter.ts'

interface Row { at: number; song: string; title: string; artist: string; artist_id: string | null; album: string; disc: string | null; art: string | null; ms: number; heard: number }

/** Somebody's plays from `since` up to `until`, oldest first. */
export async function playsOf(userId: number, since = 0, until = Number.MAX_SAFE_INTEGER): Promise<Play[]> {
  const rows: Row[] = await db.from('plays').where('user_id', userId).where('at', '>=', since).where('at', '<', until).orderBy('at')
  return rows.map(({ at, song, title, artist, artist_id, album, disc, art, ms, heard }) => ({ at, song, title, artist, album, ms, heard, ...(artist_id && { artistId: artist_id }), ...(disc && { disc }), ...(art && { art }) }))
}

/** Adds plays to somebody's history. One that is there already stays as it is, unless more of it was heard since. */
export async function keepPlays(userId: number, plays: Play[]) {
  if (plays.length) await db.knexQuery().table('plays').insert(plays.map(({ artistId, disc, art, ...p }) => ({ ...p, user_id: userId, artist_id: artistId ?? null, disc: disc ?? null, art: art ?? null }))).onConflict(['user_id', 'at', 'song']).merge({ heard: db.knexRawQuery('max(plays.heard, excluded.heard)') })
}

// ---------- what a device tells us ----------
const FROM = Date.UTC(2000, 0), AHEAD = 10 * 60_000, DAY = 864e5 // clocks are never quite the same
const text = (v: unknown, max = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)
const isDisc = (id: string) => isStarter(id) || ALBUM_ID.test(id) || OWN_ID.test(id) || (id.startsWith('yt:') && VIDEO_ID.test(id.slice(3)))

/** A play as we keep it, or null for one that can't have been. */
export function sane(given: unknown, now = Date.now()): Play | null {
  const p = (given ?? {}) as Record<string, unknown>, at = number(p.at), ms = number(p.ms), heard = Math.min(number(p.heard), ms)
  const song = text(p.song), title = text(p.title), artist = text(p.artist), album = text(p.album), artistId = text(p.artistId), disc = text(p.disc), art = text(p.art, 1000)
  if (!(at >= FROM && at + heard <= now + AHEAD && heard > 0 && ms <= DAY && title && artist && album && (VIDEO_ID.test(song) || FILE_ID.test(song)))) return null
  return { at, song, title, artist, album, ms, heard, ...(ARTIST_ID.test(artistId) && { artistId }), ...(isDisc(disc) && { disc }), ...((OWN_ID.test(art) || (art.startsWith('https://') && URL.canParse(art))) && { art }) }
}

/** Keeps what somebody wants kept. The rest is left out without a word, so that no device tells it again. */
export async function takePlays(userId: number, given: unknown[]) {
  const { preferences, history_since: since }: { preferences: string | null; history_since: number | null } = await db.from('users').where('id', userId).select('preferences', 'history_since').firstOrFail()
  if (preferences && JSON.parse(preferences).history === false) return
  const said = given.flatMap((p) => { const play = sane(p); return play && play.at >= (since ?? 0) ? [{ play, mix: text((p as Play).mix) }] : [] }), kept = said.map((p) => p.play)
  await keepPlays(userId, kept)
  await heardFrom(userId, said)
  // for somebody who wants them told elsewhere too; that is no reason for the app to hear of trouble
  await queueScrobbles(userId, kept).catch((e) => logger.warn(`scrobbling: ${e.message}`))
}

// A play knows the record its song is from, as a mix may be gone one day. That it was heard on a mix, a burned disc or their loved songs is written down with that disc on their shelf.
async function heardFrom(userId: number, said: { play: Play; mix: string }[]) {
  const last = new Map<string, number>()
  for (const { play: { at }, mix } of said) if ([MIX_ID, BURN_ID, LOVED_ID].some((id) => id.test(mix))) last.set(mix, Math.max(at, last.get(mix) ?? 0))
  for (const [disc, at] of last) await db.from('collection').where({ user_id: userId, disc }).update({ heard_at: db.raw('max(coalesce(heard_at, 0), ?)', [at]) })
}

export async function clearPlays(userId: number) {
  await db.from('users').where('id', userId).update({ history_since: Date.now() })
  await db.from('plays').where('user_id', userId).delete()
  for (const table of ['collection', 'taken_off']) await db.from(table).where('user_id', userId).whereNotNull('heard_at').update({ heard_at: null })
  await forgetScrobbles(userId)
}
/** Somebody wants a history. If they didn't until now, it begins now. */
export const wantPlays = (userId: number) => db.from('users').where('id', userId).whereRaw(`json_extract(preferences, '$.history') = 0`).update({ history_since: Date.now() })
