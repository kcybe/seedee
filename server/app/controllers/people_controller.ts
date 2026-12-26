import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { fail } from '#services/errors'
import { BURN_ID } from '#services/ids'
import { opens } from '#services/media_key'
import { HANDLE, PORTRAIT, SHOWN, around, changeProfile, furnish, portrait, portray, profileOf, unportray } from '#services/people'
import type { ProfileChange } from '../types.ts'

const changes = vine.create({
  handle: vine.string().trim().maxLength(60).optional(), // what is wrong with one is said below
  line: vine.string().maxLength(400).optional(),
  seen: vine.boolean({ strict: true }).optional(),
  burned: vine.array(vine.string().regex(BURN_ID)).distinct().optional(),
})
const LINE = 160
// One line, whatever was sent.
const tidy = (line: string) => { const s = line.replace(/[\s\p{Cc}]+/gu, ' ').trim(); if (s.length > LINE) throw fail(422, `Your line can have ${LINE} letters`); return s }
const proper = (handle: string) => { const h = handle.replace(/^@/, '').toLowerCase(); if (!HANDLE.test(h)) throw fail(422, 'A handle has 3 to 24 letters from a to z, digits, dots and underscores'); return h }

export default class PeopleController {
  find = ({ request, auth }: HttpContext) => {
    const q = String(request.input('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
    return q ? around(auth.getUserOrFail().id, q) : { people: [], burned: [] }
  }
  show = ({ params, auth }: HttpContext) => profileOf(auth.getUserOrFail().id, String(params.handle))

  async change({ request, auth }: HttpContext) {
    const { handle, line, ...rest } = await request.validateUsing(changes)
    if (rest.burned && rest.burned.length > SHOWN) throw fail(422, `A profile has room for ${SHOWN} burned discs. Take one off first.`)
    return changeProfile(auth.getUserOrFail(), { ...rest, ...(handle !== undefined && { handle: proper(handle) }), ...(line !== undefined && { line: tidy(line) }) } satisfies ProfileChange)
  }
  async furnish({ request, auth }: HttpContext) {
    await furnish(auth.getUserOrFail(), request.body())
    return { ok: true }
  }

  // The picture as the body of the request, as with a song. One too large is read to its end and dropped: cut off,
  // whoever sends it would never hear why, and the next request on the same connection would hang. Only what is absurd is.
  async portray({ request, auth, response }: HttpContext) {
    const parts: Buffer[] = []
    let size = Number(request.header('content-length')) || 0, far = size > 8 * PORTRAIT
    if (!far) { size = 0; for await (const b of request.request.iterator({ destroyOnReturn: false })) { if ((size += b.length) <= PORTRAIT) parts.push(b); else parts.length = 0; if ((far = size > 8 * PORTRAIT)) break } }
    if (far) response.header('connection', 'close')
    if (size > PORTRAIT) throw fail(413, 'That picture is too large. It can have 8 MB.')
    return portray(auth.getUserOrFail(), Buffer.concat(parts))
  }
  unportray = ({ auth }: HttpContext) => unportray(auth.getUserOrFail())

  async portrait({ request, auth, params, response }: HttpContext) {
    const viewer = await opens(request.input('key')) || ((await auth.check()) ? auth.user!.id : undefined)
    const body = await portrait(viewer, String(params.id))
    return response.header('content-type', 'image/webp').header('cache-control', 'private, max-age=2592000, immutable').send(body)
  }
}
