import type { IncomingMessage } from 'node:http'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import vine from '@vinejs/vine'
import { catalogue } from '#services/catalogue'
import { fail } from '#services/errors'
import { ARTIST_ID, FILE_ID, VIDEO_ID } from '#services/ids'
import { goOn, mixesOf, samplesFor, startRadio, type Start } from '#services/mixes'
import { cased, sample } from '#services/pictures'
import { LONGEST, recognize } from '#services/recognize'
import { offer } from '#services/taste'

const line = (max: number) => vine.string().trim().minLength(1).maxLength(max)
export const songId = () => line(20).regex(new RegExp(`${VIDEO_ID.source}|${FILE_ID.source}`))
const aSong = vine.create({ song: songId(), title: line(300), artist: line(300) })
const anArtist = vine.create({ artist: vine.string().regex(ARTIST_ID).optional(), name: line(160) })
const aDisc = vine.create({ disc: line(60) })

// A day begins at four in the morning where somebody is, so the app says which one it is.
const DAY = 864e5
export function dayOf({ request }: HttpContext) {
  const day = String(request.input('day')), today = new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10)
  return /^\d{4}-\d\d-\d\d$/.test(day) && Math.abs(Date.parse(day) - Date.parse(today)) <= DAY ? day : today
}
async function bytes(body: IncomingMessage, most: number) {
  const parts: Buffer[] = []
  let size = 0
  for await (const b of body) { if ((size += b.length) > most) throw fail(413, 'That recording is too long'); parts.push(b) }
  return Buffer.concat(parts)
}

// What the store finds for somebody: mixes, radios, songs to try out, and the song that is playing in the room.
export default class DiscoveryController {
  mixes = async (ctx: HttpContext) => (await mixesOf(ctx.auth.getUserOrFail(), dayOf(ctx))).map(cased)

  async radio(ctx: HttpContext) {
    const { request, auth } = ctx
    const from: Start = request.input('song') ? await request.validateUsing(aSong) : request.input('disc') ? await request.validateUsing(aDisc) : await request.validateUsing(anArtist)
    return cased(await startRadio(auth.getUserOrFail(), dayOf(ctx), from))
  }
  more = async ({ auth, params }: HttpContext) => ({ tracks: (await goOn(auth.getUserOrFail(), String(params.id))).map(sample) })

  samples = async ({ auth }: HttpContext) => (await samplesFor(auth.getUserOrFail())).map(cased)
  // Where to begin with a song, in seconds.
  best({ request, params }: HttpContext) {
    if (!VIDEO_ID.test(params.id)) throw fail(400, 'That is not a song')
    return catalogue.best(params.id, Math.min(3600, Math.max(0, Number(request.input('s')) || 0)))
  }
  // "Not for me", and taking that back
  refuse = (ctx: HttpContext) => this.#judge(ctx, true)
  accept = (ctx: HttpContext) => this.#judge(ctx, false)
  async #judge({ request, auth }: HttpContext, refused: boolean) {
    const { song: id, title, artist } = await request.validateUsing(aSong)
    await offer(auth.getUserOrFail().id, [{ id, title, artist }], refused)
    return { ok: true }
  }

  // The body is what the microphone heard: 16-bit samples, 16,000 a second, one channel.
  async listen({ request, auth }: HttpContext) {
    const sound = await bytes(request.request, LONGEST), limit = limiter.use({ requests: 30, duration: '10 mins' })
    if (!(await limit.attempt(`listen:${auth.getUserOrFail().id}`, () => true))) throw fail(429, 'That was a lot of listening. Wait a few minutes and try again.')
    const heard = await recognize(new Int16Array(sound.buffer.slice(sound.byteOffset, sound.byteOffset + (sound.length & ~1))))
    return { heard, disc: heard && await catalogue.named(heard).then((d) => d && cased(d), () => null) } // its name is worth something without the record too
  }
}
