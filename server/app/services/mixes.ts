// Discs made for somebody: the mixes of a day, radios that go on, and songs to try out one by one.
// All three come from the same two places: what somebody knows (taste.ts), and the songs YouTube Music
// plays after one of those.
import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import type { Album, Artist, Sample, Track } from '../types.ts'
import { aiArtists } from './ai.ts'
import { catalogue, type Aired } from './catalogue.ts'
import { dice, draw } from './chance.ts'
import { type Told, fail } from './errors.ts'
import { MIX_ID, VIDEO_ID } from './ids.js'
import { ROOMS, ROOM_ON_DISC } from './cd.js'
import { COPY, lead } from './names.js'
import { discsOf } from './shelf.ts'
import { starter } from './starter.ts'
import { type Loved, type Song, offer, songKey, songsOf, tasteOf, who } from './taste.ts'

const DAY = 864e5
const FULL = 20, LEAST = 8 // songs on a mix
const KNOWN = 10, ENOUGH = 5 // how many of them somebody knows, if they know as many, and how many it takes for a mix of its own
const MOST = 5 // by one artist
const AIR = 25, MORE = 15 // songs a radio begins with, and how many it gets at a time

interface Row { id: string; day: string; no: number; body: string }
const newId = (day: string) => `mix:${day}:${randomBytes(6).toString('hex')}`
const read = (r: Row) => JSON.parse(r.body) as Album
const keep = (user: User, day: string, discs: Album[], first = 1) => db.table('mixes').multiInsert(discs.map((d, i) => ({ id: d.id!, user_id: user.id, day, no: first && first + i, body: JSON.stringify(d), at: Date.now() })))
export const mixDisc = (id: string, title: string, room: string, songs: Song[]): Album => {
  // the names on the front are the ones that are on it most
  const names = [...Map.groupBy(songs, (s) => lead(s.by))].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([n]) => n)
  return { id, title, artist: names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '', year: null, kind: 'Mix', link: '', art: null, room, tracks: songs.map(({ title, ms, yt, x, by, byId, on }): Track => ({ title, ms, yt, ...(x && { x }), by, ...(byId && { byId }), ...(on && { on }) })) }
}
// Leaves out AI artists that were on it before somebody asked for that.
function fit(user: User, a: Album): Album {
  const ai = user.preferences.skipAi ? aiArtists() : null
  return ai ? { ...a, tracks: a.tracks.filter((t) => !t.byId || !ai.has(t.byId)) } : a
}

// ---------- finding songs ----------
const songOf = (r: Aired): Song => ({ title: r.title, ms: r.s * 1000, yt: [r.id], ...(r.explicit && { x: 1 }), by: r.artist, ...(r.artistId && { byId: r.artistId }), ...(r.album && { on: { ...r.album, art: r.art } }) })
// Only songs that are on a record: what isn't is mostly a film, a concert or somebody's upload. And no slowed or karaoke versions.
const proper = (s: Song) => !!s.on && s.ms > 60_000 && s.ms < 15 * 60_000 && !COPY.test(s.title)
const videoOf = (s: Track) => s.yt.find((id) => VIDEO_ID.test(id))
async function artistRadio(l: { id?: string; name: string }): Promise<Song[]> {
  const { radio } = await catalogue.artist(l)
  return radio ? (await catalogue.radio({ list: radio })).map(songOf).filter(proper) : []
}
/** What goes with a song, which is the first of them. A file of somebody's own is looked up by its name. */
async function after(s: Song): Promise<Song[]> {
  const id = videoOf(s) ?? (await catalogue.named({ artist: s.by, title: s.title }).catch(() => null))?.pick.id, songs = id ? (await catalogue.radio({ song: id })).map(songOf) : []
  // YouTube has no radio for some songs, doesn't say so and sends what is popular in the country. A real
  // one comes back to its artist; when this doesn't, the artist's own is the better one.
  if (songs.filter((t) => who(t.by) === who(s.by)).length > 1) return songs.filter(proper)
  const theirs = await artistRadio({ id: s.byId, name: lead(s.by) }).catch(() => [])
  return [...songs.filter((t) => t.yt[0] === id), ...(theirs.length ? theirs : songs)].filter(proper)
}
// Up to `n` songs to ask that about, by different artists as long as there are any.
const seedsOf = (songs: Song[], n: number) => [...new Set([...Map.groupBy(songs, (s) => who(s.by)).values().map(([s]) => s), ...songs])].slice(0, n)
// Asks a few things at a time, so that somebody who opens a record meanwhile doesn't wait for all of them.
// One that fails is left out. When all do it is told, unless there simply was no such thing.
async function askAll<T, R>(list: T[], job: (t: T) => Promise<R>, wide = 3): Promise<R[]> {
  const out: PromiseSettledResult<R>[] = []
  for (let i = 0; i < list.length; i += wide) out.push(...await Promise.allSettled(list.slice(i, i + wide).map(job)))
  const good = out.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])), trouble = out.find((r) => r.status === 'rejected' && (r.reason as Told).status !== 404)
  if (!good.length && trouble) throw (trouble as PromiseRejectedResult).reason
  return good
}

// The songs of some radios together. The first ones of each fit best.
interface Ranked { s: Song; w: number }
const ranked = (lists: Song[][]): Ranked[] => lists.flatMap((l) => l.map((s, i) => ({ s, w: 1 / (1 + i / 12) })))

interface Room { songs?: number; first?: number; each?: number; ms?: number; before?: Song[] }
// Puts songs in an order: an artist comes back after three others if that can be, and never right after
// themselves, and has `each` at most. Of the first list there are to be `first`, spread over the whole disc; the
// others fill it up, or it does when they can't. Stops when the disc is full or nothing fits. What it takes goes
// into `used`, and nothing in there is taken.
function arrange(lists: Song[][], used: Set<string>, { songs = FULL, first = 0, each = 3, ms = ROOM_ON_DISC, before = [] }: Room = {}): Song[] {
  const all = lists.map((l, i) => l.map((s) => ({ s, by: who(s.by), key: songKey(s.by, s.title), own: !i })).filter((x) => !used.has(x.key))), others = all.toReversed()
  type One = typeof all[0][0]
  const own = (l: One[]) => l.filter((x) => x.own), had = (l: One[], by: string) => l.filter((x) => x.by === by).length, left = (l: One[]) => l.reduce((n, x) => n - x.s.ms, ms)
  // songs of the first list only mind each other, and the rest by the same artist leaves them their places
  const room = (l: One[], { own: mine, by }: One) => (mine ? had(own(l), by) < each : had(l, by) < each && had(l, by) - had(own(l), by) + Math.min(each, had(all[0], by)) < MOST)
  const next = (out: One[], turn: One[][]) => {
    const about = [...before.map((s) => who(s.by)), ...out.map((x) => x.by)], time = left(out)
    const get = (apart: number) => {
      const near = about.slice(-apart), fits = (x: One) => !near.includes(x.by) && x.s.ms <= time && !out.some((o) => o.key === x.key) && room(out, x)
      return turn.map((l) => l.find(fits)).find((x) => !!x)
    }
    return get(3) ?? get(1)
  }
  // Long songs fill a disc before its places do. So ENOUGH of the first list, or as many as can be, are due by the
  // time that is gone too, and nothing is taken that leaves no way to get them on, or makes too few for a disc.
  let sure = Math.min(first, ENOUGH)
  const soon = (out: One[]) => next(out, own(out).length < sure ? all : others)
  const holds = (out: One[]) => {
    for (let x; out.length < songs && (x = soon(out)); ) out = [...out, x]
    return own(out).length >= sure && out.length >= LEAST
  }
  while (sure && !holds([])) sure--
  const out: One[] = []
  while (out.length < songs) {
    let x = next(out, own(out).length <= Math.max(first * out.length / songs, sure * (1 - left(out) / ms)) ? all : others)
    if (x && sure && !holds([...out, x])) x = soon(out)
    if (!x) break
    out.push(x); used.add(x.key)
  }
  return out.map((x) => x.s)
}

// ---------- the mixes of a day ----------
const making = new Map<string, Promise<Album[]>>()
/** The same all day and on every device. Nobody who has nothing yet gets any. */
export async function mixesOf(user: User, day: string): Promise<Album[]> {
  const rows: Row[] = await db.from('mixes').where({ user_id: user.id, day }).where('no', '>', 0).orderBy('no'), key = `${user.id} ${day}`
  if (rows.length) return rows.map((r) => fit(user, read(r)))
  if (!making.has(key)) making.set(key, make(user, day).then(async (discs) => { if (discs.length) await keep(user, day, discs); return discs }).finally(() => making.delete(key)))
  return making.get(key)!
}

// The artists somebody loves in up to four groups, each around one of them: with the ones whose listeners
// are the same people. The more artists there are the more groups, as long as there are ENOUGH songs in each.
interface Near { love: Loved; page: Artist; names: string[]; songs: unknown[] } // `songs`: those of theirs that somebody knows
interface Corner { artists: Near[] }
export function cornersOf(found: Near[]): Corner[] {
  const about = new Map(found.map((f) => [f, new Set([f.page.id, ...f.page.related.map((r) => r.id)])]))
  const near = (a: Near, b: Near) => { const x = about.get(a)!, y = about.get(b)!; return x.intersection(y).size / x.union(y).size + (x.has(b.page.id) || y.has(a.page.id) ? 1 : 0) }
  const groups: Corner[] = [], left = [...found]
  while (left.length && groups.length < Math.min(4, Math.ceil(found.length / 2))) {
    const worth = (f: typeof left[0]) => f.love.weight / (1 + 4 * Math.max(0, ...groups.map((g) => near(f, g.artists[0])))), next = left.reduce((a, b) => (worth(b) > worth(a) ? b : a))
    groups.push({ artists: [next] }); left.splice(left.indexOf(next), 1)
  }
  const join = (f: Near) => groups.reduce((a, b) => { const x = near(f, a.artists[0]), y = near(f, b.artists[0]); return y > x || (y === x && b.artists.length < a.artists.length) ? b : a }).artists.push(f)
  left.forEach(join)
  // one with too few of them would be a radio rather than a mix of theirs, so its artists go to the others
  const songs = (g: Corner) => new Set(g.artists.flatMap((f) => f.songs)).size
  while (groups.length > 1) {
    const least = groups.reduce((a, b) => (songs(b) <= songs(a) ? b : a))
    if (songs(least) >= ENOUGH) break
    groups.splice(groups.indexOf(least), 1); least.artists.forEach(join)
  }
  return groups
}

async function make(user: User, day: string): Promise<Album[]> {
  const now = Date.now(), taste = await tasteOf(user, now), roll = dice(`${user.id} ${day}`), used = new Set<string>()
  const before: Row[] = await db.from('mixes').where('user_id', user.id).where('no', '>', 0).where('at', '>', now - 3 * DAY), lately = new Set(before.flatMap((r) => read(r).tracks.map((t) => songKey(t.by!, t.title))))
  const rested = (key: string) => (lately.has(key) ? 0.2 : 1) * (now - (taste.known.get(key)?.last ?? 0) < 2 * DAY ? 0.3 : 1)
  const isNew = (s: Song) => !taste.known.has(songKey(s.by, s.title)) && taste.may(s)
  const welcome = (a: { id: string; name: string }) => taste.may({ title: '', by: a.name, byId: a.id, ms: 0, yt: [] }) // an artist rather than a song

  const mine = [...taste.known.values()].filter((k) => taste.may(k.song, true)), theirSongs = Map.groupBy(mine, (k) => who(k.song.by))
  const pages = await askAll(taste.artists.slice(0, 12), async (love): Promise<Near> => {
    const page = await catalogue.artist(love.lead), names = [...new Set([who(love.lead.name), who(page.name)])]
    return { love, page, names, songs: names.flatMap((name) => theirSongs.get(name) ?? []) }
  })
  const groups = cornersOf(pages), discs: Album[] = [], met: Song[] = []
  const add = (title: string, songs: Song[]) => {
    if (songs.length < LEAST) return songs.forEach((s) => used.delete(songKey(s.by, s.title))) // too few for a disc, so others may have them
    discs.push(mixDisc(newId(day), title, ROOMS[(Math.floor(Date.parse(day) / DAY) + discs.length) % ROOMS.length], songs))
  }
  const taken = new Set(pages.flatMap((p) => p.names))
  const plans = groups.map(({ artists }) => {
    // whatever else they know by artists close to these belongs here too, or only those twelve would ever come up
    const names = new Set(artists.flatMap((a) => a.names)), close = new Set(artists.flatMap((a) => a.page.related).filter(welcome).map((r) => who(r.name)).filter((n) => !taken.has(n)))
    const known = draw(roll, mine.filter((k) => names.has(who(k.song.by)) || close.has(who(k.song.by))), 60, (k) => k.weight * rested(k.key)).map((k) => k.song)
    return { artists, known, seeds: seedsOf(known.filter((s) => names.has(who(s.by))), 3) }
  })
  const failed: unknown[] = []
  for (const { artists, known, seeds } of plans) {
    const lists = await (seeds.length ? askAll(seeds, after) : askAll(artists.slice(0, 2), (a) => artistRadio(a.love.lead))).catch((e) => { failed.push(e); return [] })
    const songs = ranked(lists).filter(({ s }) => isNew(s)).map(({ s, w }) => ({ s, w: w * rested(songKey(s.by, s.title)) }))
    met.push(...songs.map((x) => x.s))
    const by = Map.groupBy(known.filter((s) => !used.has(songKey(s.by, s.title))), (s) => who(s.by)), each = Math.min(MOST, Math.max(3, Math.ceil(KNOWN / by.size)))
    const first = Math.min(KNOWN, by.values().reduce((n, l) => n + Math.min(each, l.length), 0))
    if (lists.length) add(`Daily Mix ${discs.length + 1}`, arrange([known, draw(roll, songs, 80, (x) => x.w).map((x) => x.s)], used, { first, each }))
  }
  if (failed.length && failed.length === plans.length) throw failed[0]

  // And one with nobody they know: from what came along above, and from artists close to theirs.
  const theirs = new Set([...taste.known.values()].map((k) => who(k.song.by)).concat(taste.artists.map((a) => who(a.lead.name))))
  const close = [...new Map(pages.flatMap((p) => p.page.related).map((r) => [r.id, r])).values()].filter((r) => !theirs.has(who(r.name)))
  const further = await askAll(draw(roll, close, 3, () => 1), artistRadio).catch(() => [])
  const strangers = [...further.flat().filter(isNew), ...met].filter((s) => !theirs.has(who(s.by)))
  add('New to you', arrange([draw(roll, [...new Map(strangers.map((s) => [songKey(s.by, s.title), s])).values()], 80, (s) => rested(songKey(s.by, s.title)))], used, { each: 2 }))
  return discs
}

// ---------- one of them ----------
/** A mix or radio of somebody's own, or one that they kept. */
export async function mixOf(user: User, id: string): Promise<Album> {
  const row: Row | null = MIX_ID.test(id) ? await db.from('mixes').where({ id, user_id: user.id }).first() : null
  const mix = row ? fit(user, read(row)) : (await discsOf(user.id)).find((a) => a.id === id)
  if (!mix) throw fail(404, 'That mix isn’t there any more')
  return mix
}

/** Forgets what was made from somebody's listening and what they were offered, because it says a lot about
    that. What they refused stays refused, what is on their shelf stays there, and the radio that may be playing goes on. */
export async function forgetMixes(userId: number) {
  await db.from('mixes').where('user_id', userId).where((q) => q.where('no', '>', 0).orWhere('at', '<', Date.now() - DAY)).whereNotIn('id', db.from('collection').where('user_id', userId).select('disc')).delete()
  await db.from('offers').where({ user_id: userId, refused: false }).delete()
}

// ---------- radio ----------
export type Start = { song: string; title: string; artist: string } | { artist?: string; name: string } | { disc: string }
async function begin(user: User, from: Start): Promise<{ name: string; first?: Song; songs: Song[]; room?: string }> {
  if ('song' in from) {
    const songs = await after({ title: from.title, by: from.artist, ms: 0, yt: [from.song] }), itself = songs.find((s) => s.yt[0] === from.song || songKey(s.by, s.title) === songKey(from.artist, from.title))
    return { name: from.title, first: itself && { ...itself, yt: [...new Set([from.song, ...itself.yt])] }, songs }
  }
  if ('name' in from) return { name: from.name, songs: await artistRadio({ ...(from.artist && { id: from.artist }), name: from.name }) }
  const a = MIX_ID.test(from.disc) ? await mixOf(user, from.disc) : starter.find((s) => s.slug === from.disc) ?? await catalogue.record(from.disc), list = /[?&]list=(OLAK5uy_[\w-]+)/.exec(a.link)?.[1]
  const songs = list ? (await catalogue.radio({ list: `RDAMPL${list}` })).map(songOf).filter(proper) : []
  return { name: a.title, songs: songs.length ? songs : (await askAll(draw(Math.random, songsOf(a), 3, () => 1), after)).flat(), room: a.room }
}
export async function startRadio(user: User, day: string, from: Start): Promise<Album> {
  const [{ name, first, songs, room }, taste] = await Promise.all([begin(user, from), tasteOf(user)]), used = new Set<string>()
  if (first) used.add(songKey(first.by, first.title))
  const line = arrange([songs.filter((s) => taste.may(s, true))], used, { songs: AIR, each: 6, ms: Infinity, before: first && [first] })
  if (line.length < 3) throw fail(404, 'There is no radio for this one')
  const id = newId(day), disc: Album = { ...mixDisc(id, `${name} radio`, room ?? ROOMS[randomBytes(1)[0] % ROOMS.length], first ? [first, ...line] : line), radio: true }
  await keep(user, day, [disc], 0)
  return disc
}
/** The next songs of a radio: what goes with some of the last ones, and wasn't on it yet. */
export async function goOn(user: User, id: string): Promise<Track[]> {
  const row: Row | null = await db.from('mixes').where({ id, user_id: user.id, no: 0 }).first()
  if (!row) throw fail(404, 'That radio isn’t there any more')
  const disc = read(row), taste = await tasteOf(user), had = songsOf(disc), used = new Set(had.map((s) => songKey(s.by, s.title))), found: Ranked[] = []
  // YouTube repeats itself when it is asked for more of the same, so it is asked about other songs instead:
  // mostly the ones it began with, so that it doesn't wander off
  const seeds = draw(Math.random, had.map((s, i) => ({ s, w: 1 / (1 + i / 10) })), 6, (x) => x.w).map((x) => x.s)
  while (seeds.length && found.length < MORE * 2) found.push(...ranked(await askAll(seeds.splice(0, 2), after)).filter(({ s }) => !used.has(songKey(s.by, s.title)) && taste.may(s, true)))
  const more = arrange([draw(Math.random, found, 80, (x) => x.w).map((x) => x.s)], used, { songs: MORE, ms: Infinity, before: had })
  disc.tracks.push(...mixDisc(id, '', '', more).tracks)
  await db.from('mixes').where('id', id).update({ body: JSON.stringify(disc), at: Date.now() })
  return disc.tracks.slice(had.length)
}

// ---------- songs to try out ----------
const SAMPLES = 12
/** Songs somebody doesn't know and wasn't offered lately. They count as offered from here on. */
export async function samplesFor(user: User): Promise<Sample[]> {
  const taste = await tasteOf(user), known = [...taste.known.values()].filter((k) => taste.may(k.song, true)), pool = known.length ? known : starter.flatMap(songsOf).map((song) => ({ song, weight: 1 }))
  const today: Row[] = await db.from('mixes').where('user_id', user.id).where('no', '>', 0).where('at', '>', Date.now() - DAY)
  const used = new Set([...today.flatMap((r) => read(r).tracks.map((t) => songKey(t.by!, t.title))), ...taste.offered]), out: Song[] = []
  const seeds = draw(Math.random, seedsOf(draw(Math.random, pool, 40, (k) => k.weight).map((k) => k.song), 8), 8, () => 1)
  // three radios are nearly always enough; more only when most of it is known or was offered already
  while (seeds.length && out.length < SAMPLES) {
    const lists = await askAll(seeds.splice(0, 3), after), songs = ranked(lists).filter(({ s }) => taste.may(s) && !taste.known.has(songKey(s.by, s.title)))
    out.push(...arrange([draw(Math.random, songs, 150, (x) => x.w).map((x) => x.s)], used, { songs: SAMPLES - out.length, each: 2, ms: Infinity, before: out }))
  }
  const samples = out.map((s): Sample => ({ id: s.on!.id, title: s.on!.title, artist: s.by, ...(s.byId && { lead: { id: s.byId, name: lead(s.by) } }), art: s.on!.art, pick: { id: s.yt[0], title: s.title }, ms: s.ms }))
  await offer(user.id, samples.map((s) => ({ ...s.pick, artist: s.artist })))
  return samples
}
