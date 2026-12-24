import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { addSong, burn, editDisc, takeSong } from '#services/burned'
import { SONGS, TITLE } from '#services/cd'
import { fail } from '#services/errors'
import { cased } from '#services/pictures'
import { dayOf, songId } from './discovery_controller.ts'

const line = (max: number) => vine.string().trim().minLength(1).maxLength(max)
export const from = () => ({ disc: line(60), song: songId(), title: line(300).optional() })
const aSong = vine.create(from())
const aDisc = vine.create({ name: line(TITLE), from: vine.object(from()) })
const changes = vine.create({ title: line(TITLE).optional(), room: vine.string().regex(/^#[0-9a-f]{6}$/i).optional(), order: vine.array(songId()).maxLength(SONGS).optional() })
// A title is one line, whatever was sent.
const tidy = (title: string) => title.replace(/[\s\p{Cc}]+/gu, ' ').trim() || (() => { throw fail(422, 'Give the disc a title') })()

// The discs somebody burns: a new one, a song more or less on one, and its title, colour and order.
export default class BurnedController {
  async burn(ctx: HttpContext) {
    const { name, from } = await ctx.request.validateUsing(aDisc)
    return cased(await burn(ctx.auth.getUserOrFail(), dayOf(ctx), tidy(name), from))
  }
  add = async ({ request, params, auth }: HttpContext) => cased(await addSong(auth.getUserOrFail(), String(params.id), await request.validateUsing(aSong)))
  off = async ({ params, auth }: HttpContext) => cased(await takeSong(auth.getUserOrFail().id, String(params.id), String(params.song)))
  async change({ request, params, auth }: HttpContext) {
    const { title, room, order } = await request.validateUsing(changes)
    return cased(await editDisc(auth.getUserOrFail().id, String(params.id), { title: title && tidy(title), room: room?.toLowerCase(), order }))
  }
}
