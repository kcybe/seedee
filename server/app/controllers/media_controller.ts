import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import { Readable } from 'node:stream'
import type { HttpContext } from '@adonisjs/core/http'
import { proxyAudio } from '../audio/proxy.js'
import { audioUrl, resolveVideo } from '../audio/stream.js'
import { KINDS, artwork } from '../scans/artwork.js'
import { catalogue } from '#services/catalogue'
import { fail } from '#services/errors'
import { FILE_ID, OWN_ID, VIDEO_ID } from '#services/ids'
import { fileFor, loudnessFor, ownCover } from '#services/music'
import { keyFor } from '#services/names'
import { halfPicture, isWhole, keptPicture, remotePicture, typeOf } from '#services/pictures'
import { readArt } from '#services/store'

const MONTH = 'private, max-age=2592000, immutable'
const NOTHING = () => Readable.from([]) // send(null) would make it a 204
const line = (v: unknown, max: number) => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; if (!s || s.length > max) throw fail(400, 'Which record?'); return s }
const picture = ({ response }: HttpContext, body: Buffer) => response.header('content-type', typeOf(body)).header('cache-control', MONTH).send(body)

export default class MediaController {
  // A cover at the address in `u`. Only YouTube's own image hosts are asked. With `half` it is as large as the shelf shows it, which a server from before this doesn't look at: the whole one does as well.
  async cover(ctx: HttpContext) {
    const u = line(ctx.request.input('u'), 2000), half = 'half' in ctx.request.qs(), whole = () => keptPicture(u, 30, () => remotePicture(u))
    if (OWN_ID.test(u)) return picture(ctx, await ownCover(u, half))
    return picture(ctx, await (half && isWhole(u) ? halfPicture(u, 30, whole) : whole()))
  }
  // An artist's portrait, by `id` or by `name`.
  async face(ctx: HttpContext) {
    const { id, name } = ctx.request.qs() as Record<string, string | undefined>
    if (!id && !name) throw fail(400, 'Whose picture?')
    return picture(ctx, await keptPicture(`face:${id ?? line(name, 160)}`, 7, async () => remotePicture(await catalogue.portrait({ id, name }))))
  }

  // { kind: address } of the scans there are so far, and whether more are being made
  async scans({ request }: HttpContext) {
    const artist = line(request.input('artist'), 160), title = line(request.input('title'), 300), { found, making } = artwork(artist, title), q = new URLSearchParams({ artist, title })
    return { making, scans: Object.fromEntries(found.map((kind) => [kind, `/api/art/${kind}?${q}`])) }
  }
  async scan(ctx: HttpContext) {
    const { params, request } = ctx, jpg = KINDS.includes(params.kind) && readArt(keyFor(line(request.input('artist'), 160), line(request.input('title'), 300)), params.kind)
    if (!jpg) throw fail(404, 'No such scan')
    return picture(ctx, Buffer.from(jpg as Uint8Array))
  }

  // How loud songs are, as far as this server knows. `now` is for the one that is about to play, and finds its
  // address first, which is where YouTube says it: the player would ask for that anyway.
  async loudness({ request }: HttpContext) {
    const ids = String(request.input('ids') ?? '').split(',').filter((id) => VIDEO_ID.test(id) || FILE_ID.test(id)).slice(0, 100)
    if (request.input('now') !== undefined && ids.length === 1 && VIDEO_ID.test(ids[0]) && !(await fileFor(ids[0]))) await resolveVideo(ids[0]).catch(() => {}) // what is wrong with it is the player’s to find out
    return loudnessFor(ids)
  }

  // A song, whole or in part: from the music folder if it is there, or else from YouTube. `preload` only finds its address.
  async song(ctx: HttpContext) {
    const { request, response, params } = ctx, file = await fileFor(String(params.id))
    if (file) return request.input('preload') !== undefined ? response.status(204) : this.#file(ctx, file)
    if (FILE_ID.test(params.id)) throw fail(404, 'That song isn’t in the music folder any more')
    if (!VIDEO_ID.test(params.id)) throw fail(400, 'That is not a song')
    if (request.input('preload') !== undefined) { await resolveVideo(params.id); return response.status(204) }
    const r = await proxyAudio({ method: request.method(), range: request.header('range') }, (refused: number) => audioUrl(params.id, refused), (stop: () => void) => response.response.once('close', stop))
    if (!r) return
    for (const [k, v] of Object.entries(r.headers)) response.header(k, v as string)
    response.status(r.status)
    response.stream(r.body ?? NOTHING())
  }
  async #file({ request, response }: HttpContext, file: { path: string; type: string }) {
    const { size } = await fs.stat(file.path), [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(request.header('range') ?? '') ?? [], part = !!(a || b)
    const from = a ? Number(a) : b ? Math.max(0, size - Number(b)) : 0, to = a && b ? Math.min(size - 1, Number(b)) : size - 1
    response.header('content-type', file.type).header('accept-ranges', 'bytes')
    if (part && from > to) return response.status(416).header('content-range', `bytes */${size}`).stream(NOTHING())
    if (part) response.status(206).header('content-range', `bytes ${from}-${to}/${size}`)
    response.header('content-length', String(to - from + 1))
    response.stream(request.method() === 'HEAD' ? NOTHING() : createReadStream(file.path, { start: from, end: to }))
  }
}
