// What somebody likes, as far as Seedee knows: what they listened to, what is on their shelf, and what
// they didn't want. All of it stays on this server; YouTube Music only hears which songs we ask about.
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import type { Album, Lead, Track } from '../types.ts'
import { aiArtists } from './ai.ts'
import { isLovedDisc } from './cd.js'
import { idOf } from './ids.js'
import { bare, core, fold, lead } from './names.js'
import { playsOf } from './plays.ts'
import { remembered } from './remembered.ts'
import { discsOf } from './shelf.ts'

const DAY = 864e5
/** A song on its own, with who plays it. */
export type Song = Track & { by: string }
export interface Known { song: Song; key: string; weight: number; last: number }
export interface Loved { key: string; lead: Lead; weight: number }
export interface Taste {
  known: Map<string, Known>
  artists: Loved[] // the most loved first
  offered: Set<string>
  /** Whether a song may be suggested. `known`: it is one of theirs. */
  may(song: Song, known?: boolean): boolean
}

// A year of plays goes through these, so each name does once.
const folded = remembered(fold), first = remembered(lead), titled = remembered((title) => bare(core(title)))
export const who = remembered((name) => bare(lead(name)))
/** The same as `songKey` in names.js. */
export const songKey = (by: string, title: string) => `${who(by)}|${titled(title)}`
const ago = (at: number, now: number, half: number) => 0.5 ** (Math.max(0, now - at) / (half * DAY)) // counts half after `half` days

/** The songs of a record, each with what is known about it. */
export const songsOf = (a: Album): Song[] => a.tracks.map((t) => ({ ...t, by: t.by ?? a.artist, ...(!t.by && a.lead?.id && { byId: a.lead.id }), ...(!t.on && a.kind !== 'Mix' && { on: { id: idOf(a), title: a.title, art: a.art ?? null } }) }))

export async function tasteOf(user: User, now = Date.now()): Promise<Taste> {
  const [shelf, plays, offers, ai] = await Promise.all([
    discsOf(user.id), user.preferences.history === false ? [] : playsOf(user.id, now - 365 * DAY),
    db.from('offers').where('user_id', user.id).select('song', 'title', 'artist', 'refused') as Promise<{ song: string; title: string; artist: string; refused: number }[]>,
    user.preferences.skipAi ? aiArtists() : null,
  ])
  const known = new Map<string, Known>(), artists = new Map<string, Loved>()
  const learn = (song: Song, weight: number, last = 0) => {
    const key = songKey(song.by, song.title), was = known.get(key)
    if (was) { was.weight += weight; was.last = Math.max(was.last, last) } else known.set(key, { song, key, weight, last })
  }
  const love = (l: Lead, weight: number) => {
    const key = folded(l.name), was = artists.get(key)
    artists.set(key, { key, lead: was?.lead.id ? was.lead : l, weight: (was?.weight ?? 0) + weight })
  }
  // A disc somebody chose says something, and more so when it is new. What they really play says more.
  for (const a of shelf) {
    if (isLovedDisc(a)) continue // hearts don't change what is suggested
    if (a.kind !== 'Video' && a.kind !== 'Mix') love(a.lead ?? { name: a.artist }, 0.5 + ago(a.at ?? 0, now, 60))
    for (const s of songsOf(a)) learn(s, 0.3)
  }
  for (const p of plays) {
    const worth = (p.heard > p.ms / 2 ? 1 : 0.2) * ago(p.at, now, 45) // half a minute counts as a play, but doesn't say much
    learn({ title: p.title, ms: p.ms, yt: [p.song], by: p.artist, byId: p.artistId, ...(p.disc && { on: { id: p.disc, title: p.album, art: p.art ?? null } }) }, worth, p.at)
    if (!p.disc?.startsWith('yt:')) love({ id: p.artistId, name: first(p.artist) }, worth) // the name with a video is only who put it there
  }
  const refused = new Set<string>(), against = new Map<string, number>()
  for (const o of offers) if (o.refused) { refused.add(songKey(o.artist, o.title)); against.set(who(o.artist), (against.get(who(o.artist)) ?? 0) + 1) }
  const isAi = (id?: string) => !!id && !!ai?.has(id)
  return {
    known, artists: [...artists.values()].filter((a) => a.weight > 0 && !isAi(a.lead.id)).sort((a, b) => b.weight - a.weight),
    offered: new Set(offers.map((o) => songKey(o.artist, o.title))),
    // Two songs of somebody new that weren't for them, and it is the artist who isn't.
    may: (s, mine = false) => !refused.has(songKey(s.by, s.title)) && !isAi(s.byId) && (mine || (against.get(who(s.by)) ?? 0) < 2),
  }
}

/** Remembers that songs were offered, or that one was refused. A refusal stands until it is taken back. */
export async function offer(userId: number, songs: { id: string; title: string; artist: string }[], refused?: boolean) {
  if (!songs.length) return
  const q = db.knexQuery().table('offers').insert(songs.map((s) => ({ user_id: userId, song: s.id, title: s.title, artist: s.artist, refused: !!refused, at: Date.now() }))).onConflict(['user_id', 'song'])
  await (refused === undefined ? q.ignore() : q.merge(['refused', 'at']))
}
