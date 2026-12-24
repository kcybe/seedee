import type { HttpContext } from '@adonisjs/core/http'
import { downloadState, saveRecord } from '#services/downloads'
import { fail } from '#services/errors'
import { idOf } from '#services/ids'
import { discsOf } from '#services/shelf'

// What is saved for offline listening of the discs on this person's shelf, and how far along saving is.
export default class DownloadsController {
  index = async ({ auth }: HttpContext) => downloadState(await discsOf(auth.getUserOrFail().id))

  // Try again for a disc whose songs didn't all get saved.
  async retry({ params, auth }: HttpContext) {
    const disc = (await discsOf(auth.getUserOrFail().id)).find((a) => idOf(a) === params.id)
    if (!disc) throw fail(404, 'That disc isn’t on your shelf')
    saveRecord(disc)
    return { ok: true }
  }
}
