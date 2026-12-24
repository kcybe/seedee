import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { type Told, fail } from '#services/errors'
import { lastfm, listenbrainz } from '#services/scrobblers'
import { connect, disconnect, scrobblersOf } from '#services/scrobbling'

// Only what can be a token goes into a header: anything else would turn up in an error, and that in the log.
const token = vine.create({ token: vine.string().trim().maxLength(128).regex(/^[\w-]+$/) })

// The token Last.fm gave for somebody who is about to say yes there. It lasts an hour and is good once, and if
// the server starts again meanwhile they press Connect again.
const asked = new Map<number, string>()

// Nothing here ever gives a token or a session key back.
export default class ScrobblingController {
  async index({ auth }: HttpContext) {
    return scrobblersOf(auth.getUserOrFail().id)
  }
  async listenbrainz({ request, auth }: HttpContext) {
    const { id } = auth.getUserOrFail(), { token: secret } = await request.validateUsing(token).catch(() => { throw fail(422, 'That doesn’t look like a user token') })
    await connect(id, 'listenbrainz', await listenbrainz.who(secret), secret)
    return scrobblersOf(id)
  }
  async lastfm({ auth }: HttpContext) {
    const { id } = auth.getUserOrFail()
    if (!lastfm.on()) throw fail(404, 'This server has no Last.fm key')
    const { token: request, url } = await lastfm.start()
    asked.set(id, request)
    return { url }
  }
  async finish({ auth }: HttpContext) {
    const { id } = auth.getUserOrFail(), request = asked.get(id)
    if (!lastfm.on() || !request) throw fail(410, 'That took too long. Connect again.')
    const { name, secret } = await lastfm.session(request).catch((e: Told) => { if (e.status === 410) asked.delete(id); throw e })
    asked.delete(id)
    await connect(id, 'lastfm', name, secret)
    return scrobblersOf(id)
  }
  async remove({ params, auth }: HttpContext) {
    const { id } = auth.getUserOrFail()
    if (params.service !== 'listenbrainz' && params.service !== 'lastfm') throw fail(404, 'There is nothing at this address')
    if (params.service === 'lastfm') asked.delete(id)
    await disconnect(id, params.service)
    return scrobblersOf(id)
  }
}
