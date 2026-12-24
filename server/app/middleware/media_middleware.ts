import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { fail } from '#services/errors'
import { opens } from '#services/media_key'
import { isFresh } from '#services/owner'
import { isStarterRecord, isStarterSong } from '#services/starter'

// Songs and pictures. An <img> or <audio> can't send a header, so these take a key in the address too.
// The starter disc needs neither.
export default class MediaMiddleware {
  async handle({ auth, request, params, route }: HttpContext, next: NextFn) {
    const { key, artist, title } = request.qs()
    const free = route?.pattern === '/api/stream/:id' ? isStarterSong(params.id)
      : route?.pattern === '/api/loudness' ? String(request.input('ids')).split(',').every(isStarterSong)
        : route?.pattern.startsWith('/api/art') && isStarterRecord(String(artist), String(title))
    const picture = ['/api/img', '/api/face'].includes(route?.pattern ?? '')
    if (!free && !(typeof key === 'string' && (await opens(key))) && !(await auth.check()) && !(picture && (await isFresh()))) throw fail(401, 'Sign in first')
    return next()
  }
}
