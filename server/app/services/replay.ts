// What somebody's listening adds up to: Replay for a stretch of time, Rewind for a year. Days begin and end
// where the listener is, also when the clocks change there. A play belongs to the moment it began.
import { DateTime, IANAZone } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { Album, Colored, Disc, Heard, Lead, Replay, Rewind, Span } from '../types.ts'
import { catalogue } from './catalogue.ts'
import { isWritten } from './cd.js'
import { idOf } from './ids.js'
import { databaseNow, keeping } from './keeping.ts'
import { namesOf, ownRecord } from './music.ts'
import { fold } from './names.js'
import { cased, tile } from './pictures.ts'
import { isStarter, starter } from './starter.ts'

const HOUR = 36e5
const ENOUGH = 5 * HOUR // of a year, for a Rewind
const FEW = 5           // plays, for a Replay

type Stretch = [from: number, until: number]
const stretch = (from: DateTime, until: DateTime): Stretch => [+from, +until]
const all = async <T>(sql: string, bindings: unknown[]) => (await db.rawQuery(sql, bindings)) as T[]
const one = async <T>(sql: string, bindings: unknown[]) => (await all<T>(sql, bindings))[0]!
const IN = 'from plays where user_id = ? and at >= ? and at < ?'
export const zoneOf = (name: unknown) => (typeof name === 'string' && IANAZone.isValidZone(name) ? name : 'UTC')
const dayOf = (t: DateTime) => t.toISODate()!
// The beginnings of `n` days, months or years, and the end of the last. Each is counted from the first: a
// day that begins at one because the clocks change at midnight would shift all that come after it.
const steps = (from: DateTime, unit: 'day' | 'month' | 'year', n: number) => Array.from({ length: n + 1 }, (_, i) => from.plus({ [unit]: i }).startOf(unit))
const between = (edges: DateTime[]) => edges.slice(1).map((until, i) => stretch(edges[i]!, until))

// How long somebody listened in each of these.
async function heardIn(userId: number, stretches: Stretch[]) {
  const rows = await all<{ ms: number }>(`select (select coalesce(sum(heard), 0) from plays where user_id = ? and at >= json_extract(s.value, '$[0]') and at < json_extract(s.value, '$[1]')) as ms from json_each(?) s order by s.key`, [userId, JSON.stringify(stretches)])
  return rows.map((r) => r.ms)
}

// ---------- favourites ----------
// Plays of the same song on the same record by the same artist, added up. `last` is the last of them. All favourites
// are counted from these, because going through years of plays is what takes long.
interface Pile extends Heard { last: number; at: number; disc: string | null; title: string; artist: string; artist_id: string | null }
const PILES = `select id as last, max(at) as at, disc, lower(title) as title, artist, artist_id, sum(heard) as ms, count(*) as plays ${IN} group by title, disc, artist, artist_id`
const DISCS = `select id as last, max(at) as at, disc, '' as title, '' as artist, null as artist_id, sum(heard) as ms, count(*) as plays ${IN} group by disc` // enough where only the records are shown, and quicker
// Whoever looks at a week looks at the month and the year next, and in winter each of them shows the year as well. So the
// piles stay for a few minutes, and for as long as the history is the same: a play gets a number no other had, a play that
// goes makes them fewer, and one that was heard for longer makes the sum more.
const had = new Map<string, { mark: string; piles: Promise<Pile[]> }>(), STAY = 5 * 60_000, MOST = 6
let clearing: ReturnType<typeof setTimeout> | undefined
async function pilesIn(userId: number, when: Stretch, sql = PILES): Promise<Pile[]> {
  const { mark } = await one<{ mark: string }>(`select count(*) || ' ' || max(id) || ' ' || sum(heard) as mark from plays where user_id = ?`, [userId])
  const key = [userId, ...when, sql].join(' '), was = had.get(key), piles = was && was.mark === mark ? was.piles : all<Pile>(sql, [userId, ...when])
  had.delete(key); had.set(key, { mark, piles })
  if (had.size > MOST) had.delete(had.keys().next().value!)
  clearTimeout(clearing); clearing = setTimeout(() => had.clear(), STAY).unref()
  return piles.catch((e) => { had.delete(key); throw e })
}
// The piles put together by what `of` says, in the order of that.
function together(piles: Pile[], of: (p: Pile) => string): Pile[] {
  const by = new Map<string, Pile>()
  for (const p of piles) {
    const k = of(p), was = by.get(k)
    if (!was || p.at > was.at) by.set(k, { ...p, ms: p.ms + (was?.ms ?? 0), plays: p.plays + (was?.plays ?? 0) })
    else { was.ms += p.ms; was.plays += p.plays }
  }
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, p]) => p)
}
const total = (piles: Pile[]) => piles.reduce((n, p) => n + p.ms, 0)

// An artist is known by an id on some plays and only by name on others, and a record by two calls itself
// "A & B": those with the same id or name are one, under the shortest name.
function artistsOf(piles: Pile[]): (Lead & Heard)[] {
  const rows = together(piles, (p) => `${p.artist_id ?? ''}\n${p.artist}`)
  const ids = new Map(rows.flatMap((r) => (r.artist_id ? [[fold(r.artist), r.artist_id]] : []))), by = new Map<string, Lead & Heard>()
  for (const { artist_id: own, artist: name, ms, plays } of rows) {
    const id = own ?? ids.get(fold(name)), key = id ?? fold(name), a = by.get(key)
    if (!a) by.set(key, { ...(id && { id }), name, ms, plays })
    else Object.assign(a, { ms: a.ms + ms, plays: a.plays + plays, name: name.length < a.name.length ? name : a.name })
  }
  return [...by.values()].sort((a, b) => b.ms - a.ms || b.plays - a.plays)
}

interface Row extends Heard { id: number; disc: string; title: string; album: string; artist: string; artist_id: string | null; art: string | null; song: string }
const named = (r: Row): Disc => ({ ...(isStarter(r.disc) ? { slug: r.disc } : { id: r.disc }), title: r.album, artist: r.artist, lead: { ...(r.artist_id && { id: r.artist_id }), name: r.artist }, art: r.art })
// Of the plays in a pile the last one says what it is called and how it looks.
async function lastOf(piles: Pile[]): Promise<Row[]> {
  const rows = new Map((await db.from('plays').whereIn('id', piles.map((p) => p.last)).select('id', 'disc', 'title', 'album', 'artist', 'artist_id', 'art', 'song') as Row[]).map((r) => [r.id, r]))
  return piles.flatMap((p) => { const r = rows.get(p.last); return r ? [{ ...r, ms: p.ms, plays: p.plays }] : [] })
}
async function topDiscs(piles: Pile[], n: number): Promise<(Disc & Heard)[]> {
  const rows = await lastOf(together(piles.filter((p) => p.disc !== null), (p) => p.disc!).sort((a, b) => b.ms - a.ms || b.plays - a.plays).slice(0, n))
  // a record by several artists is only known as that where somebody still has it
  const kept: { id: string; body: string }[] = await db.from('records').whereIn('id', rows.map((r) => r.disc)).select('id', 'body')
  const known = new Map([...starter.map((a) => [a.slug!, a] as const), ...kept.map((r) => [r.id, JSON.parse(r.body) as Album] as const)])
  return rows.map((r) => {
    const { slug, id, title, artist, lead, year, kind, art } = known.get(r.disc) ?? named(r)
    return { ...(slug ? { slug } : { id }), title, artist, lead, year, kind, art, ms: r.ms, plays: r.plays }
  })
}
// A song is the same one on another edition of its record. Of two that were played as much, the one later in the alphabet comes first.
const bySong = (piles: Pile[]) => together(piles, (p) => `${p.title}\n${p.artist}`)
const topSongs = async (piles: Pile[], n: number) => (await lastOf(bySong(piles.filter((p) => p.disc !== null)).reverse().sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, n))).map(asSong)
const asSong = (r: Row): Disc & Heard => ({ ...named(r), pick: { id: r.song, title: r.title }, ms: r.ms, plays: r.plays })

// ---------- the shelf ----------
// From one disc to the next by the index, and at each one only its own plays. Grouping all of them says the same, but is slower even without `at`.
const HEARD = `with recursive d(disc) as (select min(disc) from plays where user_id = ? union all select (select min(disc) from plays where user_id = ? and disc > d.disc) from d where d.disc is not null)
  select disc, (select sum(heard) from plays p where p.user_id = ? and p.disc = d.disc) as ms, (select max(at) from plays p where p.user_id = ? and p.disc = d.disc) as at from d where disc is not null`
/** How long somebody listened to each disc on their shelf, ever, and when last, by what it is called there. What they heard of a record under
 * another id, such as their own files of it, counts for the disc with the same name. A disc they never played isn't in it. A song of a mix, a burned
 * disc or the loved songs counts for its own record, so of those it's only known when they were last heard, and that is on the shelf. */
export async function heardOn(userId: number, shelf: Album[], lately: Record<string, number>): Promise<{ played: Record<string, number>; last: Record<string, number> }> {
  const rows = await all<{ disc: string; ms: number; at: number }>(HEARD, [userId, userId, userId, userId])
  const there = new Set(shelf.map(idOf)), others = rows.filter((r) => !there.has(r.disc)), known = rows.filter((r) => there.has(r.disc)), heard = new Map(known.map((r) => [r.disc, r.ms])), last = new Map(known.map((r) => [r.disc, r.at]))
  if (others.length) {
    const named = new Map(shelf.flatMap((a) => (isWritten(a) ? [] : namesOf(a).map((n) => [n, idOf(a)] as const)))), of = new Map(others.map((r) => [r.disc, r]))
    // of the plays of each the last one says what it is called
    for (const d of await all<{ disc: string; title: string; artist: string }>('select p.disc, p.album as title, p.artist from json_each(?) j join plays p on p.id = (select max(id) from plays where user_id = ? and disc = j.value)', [JSON.stringify([...of.keys()]), userId])) {
      const id = namesOf(d).map((n) => named.get(n)).find(Boolean)
      if (id) { const r = of.get(d.disc)!; heard.set(id, (heard.get(id) ?? 0) + r.ms); last.set(id, Math.max(last.get(id) ?? 0, r.at)) }
    }
  }
  return { played: Object.fromEntries(heard), last: { ...Object.fromEntries(last), ...lately } }
}

// ---------- Replay ----------
const yearOf = (year: number, zone: string): [DateTime, DateTime] => { const from = DateTime.fromObject({ year }, { zone }); return [from, from.plus({ year: 1 })] }
const long = (userId: number, year: DateTime) => heardIn(userId, [stretch(year, year.plus({ year: 1 }))]).then(([ms]) => ms!)

// A replay is the same one until the database changes or the day ends, but for how long they had listened by this point in the one
// before. That gets longer as this one goes on, by what they heard there since the point it was last asked about.
const kept = keeping<Omit<Replay, 'few' | 'before'>>(6), sofar = keeping<{ until: number; ms: number }>(6)

// `on` is a day in it, today if it is left out. `monday` is the day a week begins with there, 1 for Monday up to 7.
export async function replayOf(userId: number, { by, on, zone, monday = 1 }: { by: Span; on?: string; zone: string; monday?: number }): Promise<Replay> {
  const mark = await databaseNow(), now = DateTime.now().setZone(zone), wanted = on ? DateTime.fromISO(on, { zone }) : now, day = (wanted.isValid && wanted < now ? wanted : now).startOf('day')
  const { first, few } = await one<{ first: number | null; few: number }>('select (select min(at) from plays where user_id = ?) as first, (select count(*) from (select 1 from plays where user_id = ? limit ?)) as few', [userId, userId, FEW])
  const begun = DateTime.fromMillis(first ?? +now, { zone })
  const unit = by === 'week' || by === 'month' ? 'day' : by === 'year' ? 'month' : now.diff(begun, 'days').days < 31 ? 'day' : now.diff(begun, 'months').months < 24 ? 'month' : 'year'
  const from = by === 'week' ? day.minus({ days: (day.weekday - monday + 7) % 7 }).startOf('day') : by === 'all' ? begun.startOf(unit) : day.startOf(by)
  const until = by === 'all' ? now.startOf(unit).plus({ [unit]: 1 }) : from.plus({ [by]: 1 }).startOf('day'), current = until > now

  // One that isn't over yet is compared with as much of the one before it.
  const last = by === 'all' ? null : from.minus({ [by]: 1 }).startOf('day'), units = ['months', 'days', 'milliseconds'] as const
  const then = last && (current ? DateTime.min(last.plus(now.diff(from, [...units])), from) : from)
  const season = now.month === 12 ? now.startOf('year') : now.month === 1 ? now.startOf('year').minus({ year: 1 }) : null
  const key = [userId, zone, +from, +until, unit].join(' ')
  const before = last && then ? await sofar(key, mark, async () => ({ until: +last, ms: 0 })).then(async (so) => {
    const { until, ms } = so, further = +then >= until
    if (+then === until) return ms || null
    const [more] = await heardIn(userId, [further ? [until, +then] : stretch(last, then)])
    return Object.assign(so, { until: +then, ms: further ? ms + more! : more! }).ms || null
  }) : null
  const rest = await kept(`${key} ${by} ${current} ${dayOf(now)}`, mark, async () => {
    const edges = steps(from, unit, Math.round(until.diff(from, unit).as(unit)))
    const piles = await pilesIn(userId, stretch(from, until)), artists = artistsOf(piles), ms = total(piles)
    const [parts, near, discs, songs, late] = await Promise.all([
      heardIn(userId, between(edges)),
      one<{ earlier: number | null; later: number | null }>('select (select max(at) from plays where user_id = ? and at < ?) as earlier, (select min(at) from plays where user_id = ? and at >= ?) as later', [userId, +from, userId, +until]),
      topDiscs(piles, 12), topSongs(piles, 12),
      season && (by === 'year' && season.year === from.year ? piles : pilesIn(userId, stretch(...yearOf(season.year, zone)), DISCS)),
    ])
    const told = by === 'year' && ms >= ENOUGH ? from.year : late && total(late) >= ENOUGH ? season!.year : null
    const covers = told ? await topDiscs(told === season?.year ? late! : piles, 4) : []
    const at = (ms: number | null) => (ms === null ? null : dayOf(DateTime.fromMillis(ms, { zone })))
    return {
      by, from: dayOf(from), to: dayOf(until.minus({ day: 1 })), now: current,
      ms, plays: piles.reduce((n, p) => n + p.plays, 0),
      earlier: at(near.earlier), later: current ? null : at(near.later) ?? dayOf(now),
      unit, parts: parts.map((ms, i) => ({ from: dayOf(edges[i]!), ms })),
      artists: artists.slice(0, 12), discs: discs.map(tile) as Replay['discs'], songs: songs.map(tile) as Replay['songs'],
      rewind: told ? { year: told, discs: covers.map(tile) } : null,
    }
  })
  return { ...rest, few: FEW - few, before }
}

// ---------- Rewind ----------
// The colour of the room while this record plays.
async function colored(d: Disc & Heard): Promise<Colored> {
  const id = d.id ?? d.slug!, had = starter.find((a) => a.slug === id) ?? (await db.from('records').where('id', id).select('body').first().then((r) => r && JSON.parse(r.body) as Album)) ?? (id.startsWith('own:') && await ownRecord(id))
  return { ...d, ...cased(d as Disc as Album), room: (had && had.room) || await catalogue.room(d.art) }
}
const colors = (list: (Disc & Heard)[]) => Promise.all(list.map(colored))
const top = (list: number[]) => list.indexOf(Math.max(...list))

export async function rewindOf(userId: number, year: number, zone: string): Promise<Rewind> {
  const [from, until] = yearOf(year, zone), when = stretch(from, until), over = until <= DateTime.now()
  const days = between(steps(from, 'day', from.daysInYear)), months = between(steps(from, 'month', 12))
  const piles = await pilesIn(userId, when), artists = artistsOf(piles)
  const [perDay, perMonth, before, firstRow] = await Promise.all([
    heardIn(userId, days), heardIn(userId, months), long(userId, from.minus({ year: 1 })),
    one<Row & { at: number } | undefined>(`select *, heard as ms, 1 as plays ${IN} and disc is not null order by at limit 1`, [userId, ...when]),
  ])
  const ms = perMonth.reduce((a, b) => a + b, 0), plays = artists.reduce((n, a) => n + a.plays, 0), told = { year, over, ms, plays, months: perMonth, artistCount: artists.length }
  if (ms < ENOUGH) return { ...told, enough: false, before: null, first: null, month: null, day: null, artists: [], fresh: null, discs: [], discCount: 0, songs: [], songCount: 0 }

  const longest = top(perDay), [discs, songs, monthly, daily, known] = await Promise.all([
    topDiscs(piles, 12).then(colors), topSongs(piles, 5).then(colors),
    pilesIn(userId, months[top(perMonth)]!).then((p) => topDiscs(p, 1)).then(colors), pilesIn(userId, days[longest]!).then((p) => topDiscs(p, 3)).then(colors),
    pilesIn(userId, [0, +from]).then(artistsOf),
  ])
  // Somebody is only new to a listener whose listening before that we know something about.
  const had = new Set(known.flatMap((a) => [a.id, fold(a.name)])), stranger = before >= ENOUGH ? artists.find((a) => !(a.id && had.has(a.id)) && !had.has(fold(a.name))) : undefined
  const met = stranger && await one<Row & { at: number }>(`select *, heard as ms, 1 as plays ${IN} and ${stranger.id ? 'artist_id' : 'artist'} = ? order by at limit 1`, [userId, ...when, stranger.id ?? stranger.name])
  return {
    ...told, enough: true, before: before >= ENOUGH ? before : null,
    first: firstRow ? { on: dayOf(DateTime.fromMillis(firstRow.at, { zone })), song: await colored(asSong(firstRow)) } : null,
    month: monthly[0] ?? null, day: { on: dayOf(from.plus({ days: longest })), ms: perDay[longest]!, discs: daily },
    artists: artists.slice(0, 5), fresh: stranger && met ? { ...stranger, since: dayOf(DateTime.fromMillis(met.at, { zone })), room: (met.disc && (await colored(asSong(met))).room) || await catalogue.room(met.art) } : null,
    discs, discCount: new Set(piles.flatMap((p) => p.disc ?? [])).size, songs, songCount: bySong(piles).length,
  }
}
