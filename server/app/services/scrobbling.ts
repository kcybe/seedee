// Telling ListenBrainz and Last.fm what somebody plays, if they asked for that. The server does it and not the
// app, so that it works for every device, and for plays that were made without a connection and arrive later.
// A play is written down first and sent from there: nothing waits for another server, and nothing is lost
// when one is down or this one starts again.
import encryption from '@adonisjs/core/services/encryption'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { Play, Scrobbling } from '../types.ts'
import { type Answer, type Scrobble, type Service, lastfm, listenbrainz } from './scrobblers.ts'

const SERVICES = { listenbrainz, lastfm }, NAMES = Object.keys(SERVICES) as Service[]
const BATCH = 50 // what Last.fm takes at once; ListenBrainz takes more
const MIN = 60_000, LONGEST = 60 * MIN // between two tries: a minute, then twice as long each time
const GRACE = MIN, END = 5000 // how much longer than the rest of a song we wait for more, and what is as good as its end

// ---------- what goes in ----------
// What both services count, which is more than what counts here: longer than half a minute, and half of it
// heard, or four minutes.
const counts = ({ ms, heard }: Play) => ms > 30_000 && heard >= Math.min(ms / 2, 4 * MIN)
// The record, when it is one. A video has its own name there, and a file that says nothing is on "Unknown album".
const albumOf = ({ disc, album, title }: Play) => (disc?.startsWith('yt:') || (!disc && album === title) || album === 'Unknown album' ? null : album)

// A play is told several times while it goes on, and the last time may never come: the window was closed, or
// the device lost its connection. So it is sent once the song would be over, unless more is heard before that.
const due = ({ at, ms, heard }: Play, now: number) => (ms - heard <= END || at + ms + GRACE <= now ? now : now + ms - heard + GRACE)

/** Writes down what is to be told of the plays that just arrived. Only those made since connecting. */
export async function queueScrobbles(userId: number, plays: Play[]) {
  const to: { service: Service; since: number }[] = await db.from('scrobblers').where('user_id', userId).select('service', 'since')
  const now = Date.now(), rows = to.flatMap(({ service, since }) => plays.filter((p) => p.at >= since && counts(p) && p.artist !== 'Unknown artist')
    .map((p) => ({ user_id: userId, service, at: p.at, song: p.song, title: p.title, artist: p.artist, album: albumOf(p), ms: p.ms, heard: p.heard, due: due(p, now) })))
  if (!rows.length) return
  await db.knexQuery().table('scrobbles').insert(rows).onConflict(['user_id', 'service', 'at', 'song'])
    .merge({ heard: db.knexRawQuery('max(scrobbles.heard, excluded.heard)'), due: db.knexRawQuery('excluded.due') }).where('scrobbles.sent', false)
  wake()
}
/** A cleared history takes what waits with it. */
export const forgetScrobbles = (userId: number) => db.from('scrobbles').where('user_id', userId).delete()

// ---------- connecting ----------
const has = (service: Service) => service !== 'lastfm' || lastfm.on()

/** What somebody has connected. A service this server can't use isn't named at all. */
export async function scrobblersOf(userId: number): Promise<Scrobbling> {
  const rows: { service: Service; name: string; refused: number; misses: number; waiting: number }[] = await db.from('scrobblers as s').where('s.user_id', userId).select('s.service', 's.name', 's.refused', 's.misses')
    .select(db.raw('(select count(*) from scrobbles p where p.user_id = s.user_id and p.service = s.service and p.sent = 0 and p.due <= ?) as waiting', [Date.now()]))
  return Object.fromEntries(NAMES.filter(has).map((service) => {
    const r = rows.find((r) => r.service === service)
    // plays on their way are nobody's business; those that are stuck are
    return [service, r ? { name: r.name, refused: !!r.refused, waiting: r.refused || r.misses ? r.waiting : 0 } : null]
  })) as unknown as Scrobbling
}

/** From now on. Connecting the same account again, when its token was refused, keeps what has waited since. */
export async function connect(userId: number, service: Service, name: string, secret: string) {
  const mine = () => db.from('scrobblers').where({ user_id: userId, service }), was = await mine().first()
  if (was?.name === name) await mine().update({ secret: encryption.encrypt(secret), refused: false, misses: 0, wait_until: 0 })
  else {
    await mine().delete()
    await db.table('scrobblers').insert({ user_id: userId, service, name, secret: encryption.encrypt(secret), since: Date.now() })
  }
  wake()
}
/** Forgets the token and whatever still waited. */
export const disconnect = (userId: number, service: Service) => db.from('scrobblers').where({ user_id: userId, service }).delete()

// ---------- sending ----------
interface Account { user_id: number; service: Service; secret: string; misses: number }
interface Waiting extends Scrobble { song: string }

// What may go: not while their history is off, and nothing to somebody who has refused.
const open = (service: Service) => db.from('scrobbles as p').joinRaw('join scrobblers s on s.user_id = p.user_id and s.service = p.service join users u on u.id = p.user_id')
  .where('p.service', service).where('p.sent', false).where('s.refused', false).whereRaw(`coalesce(json_extract(u.preferences, '$.history'), 1) <> 0`)
const rest: Record<Service, number> = { listenbrainz: 0, lastfm: 0 } // nobody asks before this, because the service said so

/** Sends some plays. False: this account has to wait, or can't be sent to any more. */
async function deliver(who: Account, plays: Waiting[]): Promise<boolean> {
  const theirs = () => db.from('scrobblers').where({ user_id: who.user_id, service: who.service, secret: who.secret }) // unless they connected again meanwhile
  const key = encryption.decrypt<string>(who.secret)
  const answer: Answer = key === null ? { is: 'refused' } : await SERVICES[who.service].submit(key, plays).catch(() => ({ is: 'later', why: 'no answer' }))
  // Something in there is wrong for good. One at a time finds it, and the others still arrive.
  if (answer.is === 'bad' && plays.length > 1) {
    for (const p of plays) if (!(await deliver(who, [p]))) return false
    return true
  }
  if (answer.is === 'sent' || answer.is === 'bad') {
    if (answer.is === 'bad') logger.warn(`scrobbling: ${who.service} won’t take a play, so it is left out`)
    for (const { at, song } of plays) await db.from('scrobbles').where({ user_id: who.user_id, service: who.service, at, song }).update({ sent: true })
    await theirs().update({ misses: 0, wait_until: 0 })
    return true
  }
  if (answer.is === 'refused') {
    logger.warn(`scrobbling: ${who.service} no longer takes what an account connected it with`)
    await theirs().update({ refused: true })
    return false
  }
  if (answer.pause) rest[who.service] = Date.now() + answer.pause
  if (!who.misses) logger.warn(`scrobbling: ${who.service} can’t be reached (${answer.why}), so plays wait`)
  await theirs().update({ misses: who.misses + 1, wait_until: Date.now() + Math.min(MIN * 2 ** who.misses, LONGEST) })
  return false
}

// Everything that is due, one account after the other. Each turn either sends something or puts the account off.
async function sendTo(service: Service) {
  while (has(service) && rest[service] <= Date.now()) {
    const now = Date.now()
    const who: Account | null = await open(service).where('p.due', '<=', now).where('s.wait_until', '<=', now).orderBy('p.at').select('s.user_id', 's.service', 's.secret', 's.misses').first()
    if (!who) return
    const plays: Waiting[] = await db.from('scrobbles').where({ user_id: who.user_id, service, sent: false }).where('due', '<=', now).orderBy('at').limit(BATCH).select('at', 'song', 'title', 'artist', 'album', 'ms')
    await deliver(who, plays)
  }
}

let timer: NodeJS.Timeout | undefined, sending: Promise<void> | null = null, again = false, started = false
/** Sends what is due, and comes back when there is more. Gives way to a turn that is under way. */
export function send(): Promise<void> {
  if (sending) { again = true; return sending }
  clearTimeout(timer)
  return (sending = (async () => {
    do { again = false; await Promise.all(NAMES.map(sendTo)) } while (again)
  })().catch((e) => {
    // our own database, such as a full disk: a play that can't be marked as sent mustn't go again every second
    for (const service of NAMES) rest[service] = Date.now() + MIN
    logger.warn(`scrobbling: ${e.message}`)
  }).finally(async () => {
    sending = null
    await later().catch(() => {})
  }))
}
// When the next play is due. It looks at least once a minute, for what nothing announces, like a history turned on again.
async function later() {
  const next = await Promise.all(NAMES.filter(has).map(async (service) => {
    const r = await open(service).select(db.raw('min(max(p.due, s.wait_until)) as at')).first()
    return r?.at == null ? Infinity : Math.max(r.at, rest[service]) // none waits
  }))
  clearTimeout(timer)
  timer = setTimeout(send, Math.max(1000, Math.min(...next.map((at) => at - Date.now()), MIN))).unref()
}
const wake = () => { if (started) void send() }
export function startSending() { started = true; wake() }
