// Who owns which discs. What goes on a shelf is also saved in the music folder (downloads.ts).
import db from '@adonisjs/lucid/services/db'
import type { Album, Home } from '../types.ts'
import { saveRecord } from './downloads.ts'
import { isBurned, isLovedDisc } from './cd.js'
import { fail } from './errors.ts'
import { ownRecord, refresh } from './music.ts'
import { isStarter, starter } from './starter.ts'

const starterDisc = (slug: string) => starter.find((a) => a.slug === slug)

// A new account begins with the starter disc.
export async function stockShelf(userId: number) {
  const at = Date.now()
  await db.table('collection').multiInsert(starter.map((a) => ({ user_id: userId, disc: a.slug, at })))
  starter.forEach(saveRecord)
}

export async function shelfOf(userId: number): Promise<Omit<NonNullable<Home['own']>, 'played'>> {
  const rows: { disc: string; at: number; favorite_at: number | null; body: string | null }[] = await db.from('collection').leftJoin('records', 'records.id', 'collection.disc')
    .where('collection.user_id', userId).orderBy('collection.at').select('collection.disc', 'collection.at', 'collection.favorite_at', 'records.body')
  // a record from the music folder may have got more songs since
  const added = await Promise.all(rows.filter((r) => r.body).map(async (r) => ({ ...(await ownRecord(r.disc, () => (JSON.parse(r.body!) as Album).room) ?? JSON.parse(r.body!) as Album), at: r.at })))
  return { starters: rows.filter((r) => isStarter(r.disc)).map((r) => r.disc), added, favourites: rows.filter((r) => r.favorite_at !== null).map((r) => r.disc) }
}
/** The same discs in one list, the starter disc in full too. */
export async function discsOf(userId: number): Promise<Album[]> {
  const { starters, added } = await shelfOf(userId)
  return [...starter.filter((a) => starters.includes(a.slug!)), ...added]
}

/** `album` is the disc in full; a starter disc doesn't need it. */
export async function putOnShelf(userId: number, disc: string, album?: Album) {
  const at = Date.now(), record = album ?? starterDisc(disc)
  await db.transaction(async (t) => {
    if (album) await t.knexQuery().table('records').insert({ id: disc, body: JSON.stringify(album), at }).onConflict('id').merge()
    await t.knexQuery().table('collection').insert({ user_id: userId, disc, at }).onConflict().ignore()
  })
  if (record) saveRecord(record)
  return at
}

export async function takeOffShelf(userId: number, disc: string) {
  if (isLovedDisc({ id: disc })) throw fail(422, 'This disc goes once no song on it has a heart') // or its hearts would go with it, unseen
  const had = Number(await db.from('collection').where({ user_id: userId, disc }).delete())
  if (had && isBurned({ id: disc })) await db.from('records').where('id', disc).delete() // thrown away: it was on no other shelf
  await db.from('mixes').where({ user_id: userId, id: disc }).update({ at: Date.now() }) // it can be put back for as long as a new one (tidy.ts)
}

/** Whether somebody loves a disc on their shelf. Gives false if it isn't there. */
export async function loveDisc(userId: number, disc: string, on: boolean) {
  return Number(await db.from('collection').where({ user_id: userId, disc }).update({ favorite_at: on ? db.raw('coalesce(favorite_at, ?)', [Date.now()]) : null })) > 0
}

/** Saves what is on anybody's shelf and not in the folder, such as what was waiting when the server stopped. */
export async function saveShelves() {
  await refresh()
  const rows: { disc: string; body: string | null }[] = await db.from('collection').leftJoin('records', 'records.id', 'collection.disc').distinct('collection.disc', 'records.body')
  for (const { disc, body } of rows) {
    const album = starterDisc(disc) ?? (body && JSON.parse(body) as Album)
    if (album) saveRecord(album)
  }
}
