// Who somebody is to the others on this server: a handle, a line, a picture, their room, and the discs they burned and want to show.
// Nobody is found before they say so, and until then a profile answers like one that doesn't exist, to everybody but its owner.
import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import sharp from 'sharp'
import type User from '#models/user'
import type { Album, Around, Disc, Profile, ProfileChange, Room, Somebody } from '../types.ts'
import { isWritten } from './cd.js'
import { fail } from './errors.ts'
import { ALBUM_ID, BURN_ID, LOVED_ID, MIX_ID, NAMELESS, OWN_ID, idOf } from './ids.js'
import { bare } from './names.js'
import { cased, tile } from './pictures.ts'
import { discsOf } from './shelf.ts'

const MOST = 20 // of each kind that a search finds
export const SHOWN = 50 // burned discs on a profile
const NOBODY = () => fail(404, 'There is nobody here by that name')

// ---------- handles ----------
/** 3 to 24 of a–z, 0–9, _ and ., with a letter or a digit in it. A dot is only ever between two others, or a link would end before it. */
export const HANDLE = /^(?!\.)(?!.*\.\.)(?=.*[a-z0-9])[a-z0-9_.]{3,24}(?<!\.)$/
// These would be taken for the server speaking, or for a page of the app.
const RESERVED = new Set('about account admin administrator album anonymous api artist collection everybody everyone help home listener login lounge mod moderator nobody null official owner people profile replay root room search security seedee server settings signin signup somebody staff store support system undefined'.split(' '))
const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' } // accents go by themselves, these don't
const loose = (s: string) => bare(s.toLowerCase().replace(/[øłđðþßæœı]/g, (c) => LETTERS[c]))
const plain = (handle: string) => handle.trim().replace(/^@/, '').toLowerCase()

type Asks = Pick<typeof db, 'from' | 'knexQuery'>
/** Gives a new account a handle that says nothing. One made from the name would tell whoever tries it that somebody of that name is here. */
export async function introduce(userId: number, q: Asks = db) {
  while (!(await q.from('profiles').where('user_id', userId).first())) await q.knexQuery().table('profiles').insert({ user_id: userId, handle: `listener.${randomBytes(4).toString('hex')}` }).onConflict().ignore()
}
/** The handle they get once others can find them, made from the name. Another with that name gets a number to it, and so does one whose name is reserved. */
async function named(name: string, q: Asks) {
  const own = loose(name).replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '.').slice(0, 24).replace(/\.$/, ''), first = own.length < 3 ? [own, 'listener'].filter(Boolean).join('.') : own
  for (let n = 1; ; n++) {
    const handle = n > 1 ? `${first.slice(0, 24 - String(n).length)}${n}` : first
    if (!RESERVED.has(handle) && !NAMELESS.test(handle) && !(await q.from('profiles').where('handle', handle).first())) return handle
  }
}

// ---------- who there is ----------
interface Row { id: number; handle: string; name: string; line: string; seen: number; picture: string | null; discs: number }
// Mixes, loved songs and burned discs aren't counted, because they aren't shown: the first two tell what somebody listens to.
const OWN_ALONE = ['mix:%', 'burn:%', 'loved:%'], isPrivate = (a: Disc) => isWritten(a) || MIX_ID.test(idOf(a))
const everybody = () => db.from('profiles').join('users', 'users.id', 'profiles.user_id').leftJoin('portraits', 'portraits.user_id', 'profiles.user_id')
  .select('users.id', 'users.name', 'profiles.handle', 'profiles.line', 'profiles.seen', 'portraits.id as picture', db.raw(`(select count(*) from collection c where c.user_id = profiles.user_id and ${OWN_ALONE.map(() => 'c.disc not like ?').join(' and ')}) as discs`, OWN_ALONE))
const pictured = (id: string | null) => (id ? `/api/portrait/${id}` : null)
const brief = ({ handle, name, line, picture, discs }: Row): Somebody => ({ handle, name, line, picture: pictured(picture), discs })

/** The handle and the picture of an account, which an older one gets here. */
export async function cardOf(user: User) {
  const mine = () => everybody().where('users.id', user.id).first() as Promise<Row | null>
  const row = await mine() ?? (await introduce(user.id), await mine())
  return { ...brief(row!), seen: !!row!.seen }
}
export const hasOthers = async (userId: number) => !!(await db.from('profiles').where('seen', true).whereNot('user_id', userId).select('user_id').first())

// Each word begins one in the name, in any order. Where nobody puts blanks between words, one can begin anywhere.
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const fits = (text: string, words: string[]) => { const all = ` ${loose(text)}`; return words.length > 0 && words.every((w) => all.includes(` ${w}`) || (SPACELESS.test(w) && all.includes(w))) }

/** People who let themselves be found, by their handle, how it begins, and how the words of their name begin, in that order. And the discs the others burned and show. */
export async function around(userId: number, q: string): Promise<Around> {
  const handle = plain(q), words = loose(handle).split(' ').filter(Boolean)
  const all: Pick<Row, 'id' | 'handle' | 'name'>[] = await db.from('profiles').join('users', 'users.id', 'profiles.user_id').where('profiles.seen', true).select('users.id', 'users.name', 'profiles.handle')
  const found = all.flatMap((p) => { const at = p.handle === handle ? 0 : handle && p.handle.startsWith(handle) ? 1 : fits(p.name, words) ? 2 : -1; return at < 0 ? [] : [{ ...p, at }] })
    .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name, 'en') || a.id - b.id).slice(0, MOST)
  const rows = new Map((found.length ? await everybody().whereIn('users.id', found.map((p) => p.id)) as Row[] : []).map((r) => [r.id, r]))
  // only the names come out of the database for all of them
  const discs: { disc: string; title: string; artist: string }[] = await shownDiscs().where('profiles.seen', true).whereNot('collection.user_id', userId).select('collection.disc', db.raw(`json_extract(records.body, '$.title') as title`), db.raw(`json_extract(records.body, '$.artist') as artist`))
  const those = discs.filter((d) => fits(`${d.title} ${d.artist}`, words)).slice(0, MOST).map((d) => d.disc)
  const bodies = new Map((those.length ? await shownDiscs().whereIn('collection.disc', those).select('collection.disc', 'records.body', 'profiles.handle', 'users.name') as Kept[] : []).map((r) => [r.disc, r]))
  return { people: found.flatMap((p) => { const r = rows.get(p.id); return r ? [brief(r)] : [] }), burned: those.flatMap((id) => { const r = bodies.get(id); if (!r) return []; const { tracks, link, ...d } = theirs(r); return [d] }) }
}

interface Kept { disc: string; body: string; handle: string; name: string }
const theirs = ({ body, handle, name }: Kept): Album => ({ ...cased(JSON.parse(body) as Album), of: { handle, name } })
const shownDiscs = () => db.from('collection').join('records', 'records.id', 'collection.disc').join('profiles', 'profiles.user_id', 'collection.user_id').join('users', 'users.id', 'collection.user_id').whereNotNull('collection.shown').orderBy('collection.shown')

// A room as others get it: a disc that isn't on the page isn't in the room either, or its number would say that there is one. That goes for
// all of the document, because an app that is newer than this server can write discs where this one knows of none: whatever is a `disc`, wherever
// it is, and whatever looks like the number of one.
const DISC = [ALBUM_ID, OWN_ID, MIX_ID, BURN_ID, LOVED_ID, /^yt:[\w-]{11}$/]
function open(room: Room, shown: Set<string>): Room {
  return JSON.parse(JSON.stringify({ ...room, ledge: room.ledge.filter((d) => shown.has(d)) }), (k, v) => (typeof v === 'string' && !shown.has(v) && (k === 'disc' || DISC.some((id) => id.test(v))) ? null : v)) as Room
}

/** One's own room, as it was written down. */
export async function roomOf(id: number): Promise<Room | null> { const row = await db.from('profiles').where('user_id', id).select('room').first() as { room: string | null } | null; return row?.room ? JSON.parse(row.room) as Room : null }

/** Somebody's page, for whoever is looking. One question to the database says whether they may, so that who hides answers like who isn't there. */
export async function profileOf(viewer: number, handle: string): Promise<Profile> {
  const row = await everybody().where('profiles.handle', plain(handle)).where((q) => { void q.where('profiles.seen', true).orWhere('profiles.user_id', viewer) }).select('profiles.room', 'users.created_at').first() as Row & { room: string | null; created_at: string } | null
  if (!row) throw NOBODY()
  const me = row.id === viewer, [shelf, burned] = await Promise.all([discsOf(row.id), shownDiscs().where('collection.user_id', row.id).select('collection.disc', 'records.body', 'profiles.handle', 'users.name') as Promise<Kept[]>])
  const own = shelf.filter((a) => !isPrivate(a)), room = row.room ? JSON.parse(row.room) as Room : null, joined = new Date(row.created_at)
  return {
    ...brief(row), me, seen: !!row.seen, since: Date.UTC(joined.getUTCFullYear(), joined.getUTCMonth()), room: room && !me ? open(room, new Set([...own.map(idOf), ...burned.map((r) => r.disc)])) : room,
    shelf: own.map(({ id, slug, title, artist, lead, year, kind, art, room }) => tile({ id, slug, title, artist, lead, year, kind, art, room })),
    burned: burned.map((r) => { const d = theirs(r); if (me) delete d.of; return d }),
  }
}

// ---------- changing one's own ----------
export async function changeProfile(user: User, { handle, line, seen, burned }: ProfileChange) {
  await cardOf(user) // there is one from now on
  await db.transaction(async (t) => {
    if (handle !== undefined) {
      const theirs = await t.from('profiles').where('handle', handle).first()
      // One answer, whoever has it. It still tells that it isn't free, so somebody who chose theirs and hides can be guessed at by it, but nobody who never did.
      if (theirs ? theirs.user_id !== user.id : RESERVED.has(handle) || NAMELESS.test(handle)) throw fail(409, `@${handle} can’t be had. Try another one.`)
    }
    else if (seen && NAMELESS.test((await t.from('profiles').where('user_id', user.id).first()).handle)) handle = await named(user.name, t)
    const change = Object.fromEntries(Object.entries({ handle, line, seen }).filter(([, v]) => v !== undefined))
    if (Object.keys(change).length) await t.from('profiles').where('user_id', user.id).update(change)
    if (!burned) return
    await t.from('collection').where('user_id', user.id).whereNotNull('shown').update({ shown: null })
    for (const [i, disc] of burned.entries()) await t.from('collection').where({ user_id: user.id, disc }).update({ shown: i }) // one that was thrown away meanwhile is on no shelf
  })
  return cardOf(user)
}

// What a room looks like from outside. Which pieces there are is for the app to know, and so is a version of all this that is yet to come;
// it only mustn't be large, or so deep that whoever reads it falls in.
const ROOM_SIZE = 20_000, DEEP = 6
const text = (v: unknown, most: number) => typeof v === 'string' && v.length <= most
const maybe = (v: unknown, is: (v: unknown) => boolean) => v === undefined || v === null || is(v)
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const spot = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000)
const thing = (v: unknown) => record(v) && text(v.is, 60) && spot(v.at) && maybe(v.turn, Number.isFinite) && maybe(v.tint, (t) => text(t, 60)) && maybe(v.disc, (d) => text(d, 60))
const depth = (v: unknown, n = 0): number => (n > DEEP || !v || typeof v !== 'object' ? n : Math.max(n + 1, ...Object.values(v).map((o) => depth(o, n + 1))))
const isRoom = (o: unknown) => record(o) && depth(o) <= DEEP && Number.isInteger(o.v) && Number(o.v) > 0 && text(o.look, 400) && text(o.shell, 60) && record(o.board) && text(o.board.place, 60) && text(o.board.tint, 60)
  && maybe(o.finish, record) && Array.isArray(o.things) && o.things.every(thing) && Array.isArray(o.wall) && o.wall.every(thing) && Array.isArray(o.ledge) && o.ledge.every((d) => text(d, 60))

export async function furnish(user: User, room: unknown) {
  if (!isRoom(room)) throw fail(422, 'That isn’t a room')
  const body = JSON.stringify(room)
  if (Buffer.byteLength(body) > ROOM_SIZE) throw fail(413, 'There is too much in this room')
  await cardOf(user)
  await db.from('profiles').where('user_id', user.id).update({ room: body })
}

// ---------- pictures ----------
export const PORTRAIT = 8 << 20 // bytes that are taken
const SIDE = 512, PIXELS = 50_000_000, LONGEST = 16_384
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const kindOf = (b: Buffer) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpeg' : b.subarray(0, 8).equals(PNG) ? 'png' : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null)

// Whatever was sent, what is kept is drawn anew: a square of our own size, without where and with what it was taken.
async function drawn(body: Buffer) {
  const kind = kindOf(body), broken = () => fail(415, 'That picture can’t be read. Try a JPEG, PNG or WebP.')
  if (!kind) throw broken()
  const about = await sharp(body, { limitInputPixels: false }).metadata().catch(() => null) // which only reads how it begins
  if (about?.format !== kind) throw broken()
  if (about.width * about.height > PIXELS || Math.max(about.width, about.height) > LONGEST) throw fail(413, 'That picture has too many pixels. Try a smaller one.')
  return sharp(body, { limitInputPixels: PIXELS, failOn: 'error' }).autoOrient().resize(SIDE, SIDE, { fit: 'cover' }).flatten({ background: '#fff' }).webp({ quality: 86 }).timeout({ seconds: 10 }).toBuffer().catch(() => { throw broken() })
}
let drawing: Promise<unknown> = Promise.resolve() // one at a time: unpacked, each can take 200 MB

export async function portray(user: User, body: Buffer) {
  const made = drawing.then(() => drawn(body)); drawing = made.catch(() => {})
  const picture = await made
  await db.transaction(async (t) => {
    await t.from('portraits').where('user_id', user.id).delete()
    await t.table('portraits').insert({ id: randomBytes(16).toString('hex'), user_id: user.id, body: picture })
  })
  return cardOf(user)
}
export async function unportray(user: User) { await db.from('portraits').where('user_id', user.id).delete(); return cardOf(user) }

/** The picture at an address, if whoever asks may see the one it is of. */
export async function portrait(viewer: number | undefined, id: string): Promise<Buffer> {
  const row = await db.from('portraits').join('profiles', 'profiles.user_id', 'portraits.user_id').where('portraits.id', id).where((q) => { void q.where('profiles.seen', true).orWhere('profiles.user_id', viewer ?? 0) }).select('portraits.body').first()
  if (!row) throw fail(404, 'No picture')
  return row.body
}
