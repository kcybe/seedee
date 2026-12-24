import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { mayAsk } from '#config/cors'
import env from '#start/env'
import { fail } from '#services/errors'

const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

// CORS keeps other websites from reading an answer, not from asking. A page somebody happens to have
// open has no business with the server on their computer, so it is turned away before anything runs.
export default class DoorMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    // A website can point its own name at this computer and then pass for the server's own page. A server
    // that belongs to the app is only ever called by the names in THIS_COMPUTER, so others are refused.
    if (env.get('SEEDEE_PARENT') && !THIS_COMPUTER.test(request.header('host') ?? '')) throw fail(403, 'This server is only for this computer')
    const origin = request.header('origin')
    if (origin && !mayAsk(origin, request.header('host'))) throw fail(403, 'This page may not use this server')
    response.header('x-content-type-options', 'nosniff')
    response.header('x-frame-options', 'DENY')
    response.header('referrer-policy', 'no-referrer') // addresses of songs and pictures carry a key
    response.header('cache-control', 'no-store')
    return next()
  }
}
