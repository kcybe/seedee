import type { HttpContext } from '@adonisjs/core/http'
import { fail } from '#services/errors'
import { forgetMixes } from '#services/mixes'
import { clearPlays, takePlays } from '#services/plays'
import { replayOf, rewindOf, zoneOf } from '#services/replay'
import type { Span } from '../types.ts'

const SPANS: Span[] = ['week', 'month', 'year', 'all'], MOST = 100

export default class PlaysController {
  // What a device heard, in small batches. It says whose plays they are, because it may have kept them
  // for a while and somebody else can be signed in there by now.
  async keep({ request, auth }: HttpContext) {
    const { user, plays } = request.all() as { user?: unknown; plays?: unknown }, { id } = auth.getUserOrFail()
    if (!Array.isArray(plays) || plays.length > MOST) throw fail(422, `Send up to ${MOST} plays at a time`)
    if (user !== String(id)) throw fail(409, 'These were played by somebody else')
    await takePlays(id, plays)
    return { ok: true }
  }
  async clear({ auth }: HttpContext) {
    const { id } = auth.getUserOrFail()
    await clearPlays(id)
    await forgetMixes(id)
    return { ok: true }
  }
  async replay({ request, auth }: HttpContext) {
    const { by, on, zone, monday } = request.qs()
    return replayOf(auth.getUserOrFail().id, { by: SPANS.includes(by) ? by : 'month', on: typeof on === 'string' ? on : undefined, zone: zoneOf(zone), monday: [1, 2, 3, 4, 5, 6, 7].includes(Number(monday)) ? Number(monday) : 1 })
  }
  async rewind({ request, params, auth }: HttpContext) {
    if (!/^20\d\d$/.test(params.year)) throw fail(404, 'There is no Rewind for that year')
    return rewindOf(auth.getUserOrFail().id, Number(params.year), zoneOf(request.qs().zone))
  }
}
