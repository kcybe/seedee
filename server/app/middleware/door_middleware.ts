import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { mayAsk } from '#config/cors'
import env from '#start/env'
import { fail } from '#services/errors'

const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const packed = promisify(gzip), SMALL = 2000

// CORS keeps other websites from reading an answer, not from asking. A page somebody happens to have
// open has no business with the server on their computer, so it is turned away before anything runs.
export default class DoorMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const { request, response, logger } = ctx
    // A website can point its own name at this computer and then pass for the server's own page. A server
    // that belongs to the app is only ever called by the names in THIS_COMPUTER, so others are refused.
    if (env.get('SEEDEE_PARENT') && !THIS_COMPUTER.test(request.header('host') ?? '')) throw fail(403, 'This server is only for this computer')
    const origin = request.header('origin')
    if (origin && !mayAsk(origin, request.header('host'))) {
      // whoever sees this is developing, or has the server behind another address: the log says which it was
      logger.warn(`Turned away a page from ${origin.slice(0, 200)}, asked for as ${request.header('host')?.slice(0, 200)}. If that page is yours, add its address to SEEDEE_ORIGINS (docs/server.md). While developing, start the server with \`npm run dev\`.`)
      throw fail(403, 'This server doesn’t let this page in. While developing, start it with npm run dev; otherwise add the page’s address to SEEDEE_ORIGINS.')
    }
    response.header('x-content-type-options', 'nosniff')
    response.header('x-frame-options', 'DENY')
    response.header('referrer-policy', 'no-referrer') // addresses of songs and pictures carry a key
    response.header('cache-control', 'no-store')
    await next()
    await this.#pack(ctx)
  }
  // A full shelf is a quarter as large when it is packed, which somebody far away notices. On this computer it would only
  // take time. A server behind a proxy is asked from this computer too, but by another name or with a word on whose behalf.
  // Songs and pictures are packed already, and are no JSON.
  async #pack({ request, response }: HttpContext) {
    const [body] = response.content ?? [], near = THIS_COMPUTER.test(request.header('host') ?? '') && !request.header('x-forwarded-for')
    if (near || !body || Buffer.isBuffer(body) || !(typeof body === 'object' || String(response.getHeader('content-type')).includes('json'))) return
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    if (text.length < SMALL) return
    response.vary('accept-encoding')
    if (!request.encoding(['gzip'])) return
    response.header('content-type', 'application/json; charset=utf-8').header('content-encoding', 'gzip').send(await packed(text, { level: 1 })) // higher levels take longer and save next to nothing
  }
}
