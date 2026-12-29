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

/** `last` only knows of what was heard as a mix, a burned disc or the loved songs; heardOn() has the rest. */
export async function shelfOf(userId: number): Promise<Required<Omit<NonNullable<Home['own']>, 'played'>>> {
  const rows: { disc: string; at: number; favorite_at: number | null; heard_at: number | null; body: string | null }[] = await db.from('collection').leftJoin('records', 'records.id', 'collection.disc')
    .where('collection.user_id', userId).orderBy('collection.at').select('collection.disc', 'collection.at', 'collection.favorite_at', 'collection.heard_at', 'records.body')
  // a record from the music folder may have got more songs since
  const added = await Promise.all(rows.filter((r) => r.body).map(async (r) => ({ ...(await ownRecord(r.disc, () => (JSON.parse(r.body!) as Album).room) ?? JSON.parse(r.body!) as Album), at: r.at })))
  return { starters: rows.filter((r) => isStarter(r.disc)).map((r) => r.disc), added, favourites: rows.filter((r) => r.favorite_at !== null).map((r) => r.disc), last: Object.fromEntries(rows.flatMap((r) => (r.heard_at ? [[r.disc, r.heard_at]] : []))) }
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
    await t.from('taken_off').where({ user_id: userId, disc }).delete() // from now on it is there anew, and nothing brings back what it was before
  })
  if (record) saveRecord(record)
  return at
}

/** Gives when that was, which is what putBack() wants to hear: for a day (tidy.ts) it can be had back as it was. A burned disc is thrown away for good. */
export async function takeOffShelf(userId: number, disc: string): Promise<number | undefined> {
  if (isLovedDisc({ id: disc })) throw fail(422, 'This disc goes once no song on it has a heart') // or its hearts would go with it, unseen
  const its = { user_id: userId, disc }, gone = Date.now()
  return db.transaction(async (t) => {
    const was = await t.from('collection').where(its).select('at', 'favorite_at', 'heard_at').first()
    if (!was) return (await t.from('taken_off').where(its).select('gone').first())?.gone // asked twice, as the first answer never got there
    await t.from('collection').where(its).delete()
    if (isBurned({ id: disc })) return void await t.from('records').where('id', disc).delete() // it was on no other shelf
    await t.knexQuery().table('taken_off').insert({ ...its, ...was, gone }).onConflict(['user_id', 'disc']).merge()
    await t.from('mixes').where({ user_id: userId, id: disc }).update({ at: gone }) // it can be added again for as long as a new one (tidy.ts)
    return gone
  })
}
/** Puts back a disc they took off at `gone`, with its heart and the day it was added. What it had is known here, and nobody can say otherwise.
 * If it is on the shelf already it stays as it is there: this was asked twice, or it was added again meanwhile. */
export async function putBack(userId: number, disc: string, gone: number) {
  const its = { user_id: userId, disc }
  const [there, album] = await db.transaction(async (t) => {
    const was = await t.from('taken_off').where({ ...its, gone }).select('at', 'favorite_at', 'heard_at').first()
    const body = was && !isStarter(disc) && (await t.from('records').where('id', disc).select('body').first())?.body, album: Album | undefined = was && (starterDisc(disc) ?? (body && JSON.parse(body)))
    if (album) {
      await t.knexQuery().table('collection').insert({ ...its, ...was }).onConflict().ignore()
      await t.from('taken_off').where(its).delete()
    }
    return [await t.from('collection').where(its).select('at', 'favorite_at').first() as { at: number; favorite_at: number | null } | null, album] as const
  })
  if (!there) throw fail(404, 'That disc can’t be put back any more')
  if (album) saveRecord(album)
  return { at: there.at, favourite: there.favorite_at !== null }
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
