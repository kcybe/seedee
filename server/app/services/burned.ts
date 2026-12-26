// Discs that somebody burned themselves: the songs they chose, in their order, under their title and on their colour.
// To the shelf and the player such a disc is a mix, so it is a record of `kind: 'Mix'` like a mix that was kept, and
// hearts, saving its songs and playing them from the folder work as they do. It stands on one shelf only, and that is
// what says whose it is: nobody gets one onto theirs, because only burn() makes these ids and nothing else finds them. Others can look at
// one and play it once it is on a profile (people.ts).
import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import type { Album } from '../types.ts'
import { catalogue } from './catalogue.ts'
import { ROOMS, ROOM_ON_DISC, SONGS, lengthOf, taken } from './cd.js'
import { saveRecord } from './downloads.ts'
import { fail } from './errors.ts'
import { BURN_ID, LOVED_ID, MIX_ID, idOf } from './ids.js'
import { lovedOf } from './loved.ts'
import { mixDisc, mixOf } from './mixes.ts'
import { bare, core } from './names.js'
import { discsOf } from './shelf.ts'
import { starter } from './starter.ts'
import { type Song, songsOf } from './taste.ts'

const DISCS = 200 // for each account

/** Where a device saw a song. That is all it says about it: its name, its length and its record are what we know of them. */
export interface From { disc: string; song: string; title?: string }

const discFor = async (user: User, id: string): Promise<Album> => (BURN_ID.test(id) ? burnedFor(user.id, id)
  : LOVED_ID.test(id) ? lovedOf(user.id, id)
  : MIX_ID.test(id) ? mixOf(user, id)
  : starter.find((a) => a.slug === id) ?? (await discsOf(user.id)).find((a) => idOf(a) === id) ?? catalogue.record(id))

export async function songOn(user: User, { disc, song, title }: From): Promise<Song> {
  const songs = songsOf(await discFor(user, disc))
  // a search can know a song by an upload its record doesn't have, and then it goes by its name
  const found = songs.find((t) => t.yt.includes(song)) ?? (title ? songs.find((t) => bare(core(t.title)) === bare(core(title))) : undefined)
  if (!found) throw fail(404, 'That song isn’t on that disc any more')
  return found
}

function fits(a: Album, s: Song) {
  if (a.tracks.some((t) => t.yt.some((id) => s.yt.includes(id)))) throw fail(409, `${s.title} is on ${a.title} already`)
  if (a.tracks.length >= SONGS) throw fail(422, `A CD holds ${SONGS} tracks, and ${a.title} is full`)
  if (taken(a.tracks) + lengthOf(s) > ROOM_ON_DISC) throw fail(422, `There’s no room for ${s.title} on ${a.title}. A CD holds 79 minutes.`)
}

/** A disc of somebody's own, as it is kept. */
export async function burnedOf(userId: number, id: string, q: Pick<typeof db, 'from'> = db): Promise<Album> {
  const row = BURN_ID.test(id) ? await q.from('collection').join('records', 'records.id', 'collection.disc').where({ 'collection.user_id': userId, 'collection.disc': id }).select('records.body', 'collection.at').first() : null
  if (!row) throw fail(404, 'That disc was thrown away')
  return { ...JSON.parse(row.body) as Album, at: row.at }
}

/** A disc of their own, or one that somebody else burned and shows on their profile. That one says whose it is. */
export async function burnedFor(userId: number, id: string): Promise<Album> {
  const shown = BURN_ID.test(id) && await db.from('collection').join('records', 'records.id', 'collection.disc').join('profiles', 'profiles.user_id', 'collection.user_id').join('users', 'users.id', 'collection.user_id')
    .where('collection.disc', id).whereNot('collection.user_id', userId).whereNotNull('collection.shown').where('profiles.seen', true).select('records.body', 'profiles.handle', 'users.name').first()
  return shown ? { ...JSON.parse(shown.body) as Album, of: { handle: shown.handle, name: shown.name } } : burnedOf(userId, id)
}

/** Burns a new disc with one song on it. `day` is the one it is made on, which its cover shows. */
export async function burn(user: User, day: string, title: string, from: From): Promise<Album> {
  const song = await songOn(user, from), id = `burn:${day}:${randomBytes(6).toString('hex')}`, at = Date.now()
  const disc = await db.transaction(async (t) => {
    const had = Number((await t.from('collection').where('user_id', user.id).whereLike('disc', 'burn:%').count('* as n'))[0].n)
    if (had >= DISCS) throw fail(422, `That is ${DISCS} discs you’ve burned. Throw one away to make another.`)
    const disc = mixDisc(id, title, ROOMS[had % ROOMS.length], [])
    fits(disc, song)
    Object.assign(disc, mixDisc(id, title, disc.room, [song]))
    await t.table('records').insert({ id, body: JSON.stringify(disc), at })
    await t.table('collection').insert({ user_id: user.id, disc: id, at })
    return disc
  })
  saveRecord(disc)
  return { ...disc, at }
}

// Changes one of their discs. All of it happens at once, so two devices can't undo each other halfway.
async function change(userId: number, id: string, how: (a: Album) => { title?: string; room?: string; tracks?: Song[] }) {
  return db.transaction(async (t) => {
    const was = await burnedOf(userId, id, t), { title = was.title, room = was.room, tracks = was.tracks as Song[] } = how(was)
    const disc = mixDisc(id, title, room, tracks) // the names on it follow the songs
    await t.from('records').where('id', id).update({ body: JSON.stringify(disc), at: Date.now() })
    return { ...disc, at: was.at }
  })
}

export async function addSong(user: User, id: string, from: From) {
  const song = await songOn(user, from), disc = await change(user.id, id, (a) => { fits(a, song); return { tracks: [...a.tracks as Song[], song] } })
  saveRecord(disc)
  return disc
}
/** `song` is the first upload of the one to take off. One must be left, or there would be nothing to put in the player. */
export const takeSong = (userId: number, id: string, song: string) => change(userId, id, (a) => {
  const tracks = (a.tracks as Song[]).filter((t) => t.yt[0] !== song)
  if (tracks.length === a.tracks.length) throw fail(404, 'That song isn’t on this disc any more')
  if (!tracks.length) throw fail(422, 'This is the last song on it. Throw the disc away instead.')
  return { tracks }
})
/** `order`: the first upload of every song on it, as they should stand. */
export const editDisc = (userId: number, id: string, { title, room, order }: { title?: string; room?: string; order?: string[] }) => change(userId, id, (a) => {
  if (!order) return { title, room }
  const by = new Map((a.tracks as Song[]).map((t) => [t.yt[0], t])), tracks = order.flatMap((s) => by.get(s) ?? [])
  if (order.length !== by.size || new Set(order).size !== by.size || tracks.length !== by.size) throw fail(409, 'This disc was changed somewhere else. Have a look, and try again.')
  return { title, room, tracks }
})

/** An account that is being deleted takes its discs with it. */
export const forgetBurned = (userId: number) => db.from('records').whereIn('id', db.from('collection').where('user_id', userId).whereLike('disc', 'burn:%').select('disc')).delete()
