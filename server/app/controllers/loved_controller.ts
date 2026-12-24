import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { love, unlove } from '#services/loved'
import { cased } from '#services/pictures'
import { from } from './burned_controller.ts'

const aSong = vine.create(from())

// The heart of a song. Each answers with the disc of loved songs as it is now, which is null once nothing is on it.
export default class LovedController {
  async add({ request, auth }: HttpContext) {
    return { disc: cased(await love(auth.getUserOrFail(), await request.validateUsing(aSong))) }
  }
  async remove({ params, auth }: HttpContext) {
    const disc = await unlove(auth.getUserOrFail().id, String(params.song))
    return { disc: disc && cased(disc) }
  }
}
