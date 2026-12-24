// The songs somebody loves, as a disc that writes itself: there from the first heart to the last, the newest first.
// It is kept like a disc somebody burned (burned.ts): a record of `kind: 'Mix'` on their shelf alone, so it plays,
// is saved in the music folder and can be kept on a device as that does. Nobody writes it but love() and unlove(),
// there is one for each account, and it holds as much as somebody loves, not what a CD holds.
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import type { Album } from '../types.ts'
import { songOn, type From } from './burned.ts'
import { saveRecord } from './downloads.ts'
import { fail } from './errors.ts'
import { mixDisc } from './mixes.ts'
import { sameSong } from './names.js'
import type { Song } from './taste.ts'

const TITLE = 'Loved songs', ROOM = '#b83b52'
const idFor = (userId: number) => `loved:${userId}`

const kept = async (userId: number, q: Pick<typeof db, 'from'> = db): Promise<Album | null> => {
  const id = idFor(userId), row = await q.from('collection').join('records', 'records.id', 'collection.disc').where({ 'collection.user_id': userId, 'collection.disc': id }).select('records.body', 'collection.at').first()
  return row ? { ...JSON.parse(row.body) as Album, at: row.at } : null
}
/** Their disc of loved songs. `id` is what was asked for, which is nobody else's to ask for. */
export async function lovedOf(userId: number, id: string): Promise<Album> {
  const disc = id === idFor(userId) ? await kept(userId) : null
  if (!disc) throw fail(404, 'There are no loved songs there')
  return disc
}

// Writes it with these songs, or takes it away with the last one. It all happens at once, as for a burned disc.
async function write(userId: number, how: (songs: Song[]) => Song[]): Promise<Album | null> {
  const id = idFor(userId), at = Date.now()
  return db.transaction(async (t) => {
    const was = await kept(userId, t), songs = how((was?.tracks ?? []) as Song[])
    if (!songs.length) {
      await t.from('collection').where({ user_id: userId, disc: id }).delete()
      await t.from('records').where('id', id).delete()
      return null
    }
    const disc = mixDisc(id, TITLE, ROOM, songs)
    await t.knexQuery().table('records').insert({ id, body: JSON.stringify(disc), at }).onConflict('id').merge()
    await t.knexQuery().table('collection').insert({ user_id: userId, disc: id, at }).onConflict().ignore()
    return { ...disc, at: was?.at ?? at }
  })
}

/** A song that is loved already stays where it is, whichever record it was seen on this time. */
export async function love(user: User, from: From) {
  const song = await songOn(user, from), disc = await write(user.id, (songs) => (songs.some((s) => sameSong(s, song)) ? songs : [song, ...songs]))
  saveRecord(disc!)
  return disc!
}
/** `upload` is one of the song's, as it is on the disc. One that isn't there any more is no trouble. */
export const unlove = (userId: number, upload: string) => write(userId, (songs) => {
  const gone = songs.find((s) => s.yt.includes(upload))
  return gone ? songs.filter((s) => !sameSong(s, gone)) : songs
})

/** An account that is being deleted takes its hearts with it. */
export const forgetLoved = (userId: number) => db.from('records').where('id', idFor(userId)).delete()
