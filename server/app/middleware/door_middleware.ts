import { promisify } from 'node:util'
import { brotliCompress, constants, gzip, zstdCompress } from 'node:zlib'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { mayAsk } from '#config/cors'
import env from '#start/env'
import { fail } from '#services/errors'

const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const SMALL = 2000
// Higher levels take longer and save next to nothing. Browsers take the first two over https alone.
const PACKED = {
  zstd: (b: Buffer) => promisify(zstdCompress)(b, { params: { [constants.ZSTD_c_compressionLevel]: 1 } }),
  br: (b: Buffer) => promisify(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 1, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
  gzip: (b: Buffer) => promisify(gzip)(b, { level: 1 }),
}
type Way = keyof typeof PACKED
/** The way that whoever asks likes best, by the weights they give, or the first of ours that they like as well. "Anything" is gzip, which everything knows. */
function wayFor(accepts = ''): Way | undefined {
  const likes = new Map(accepts.toLowerCase().split(',').map((one) => { const [name, ...more] = one.split(';').map((x) => x.trim()), q = more.find((x) => x.startsWith('q=')); return [name, q ? Number(q.slice(2)) || 0 : 1] }))
  const like = (w: Way) => likes.get(w) ?? (w === 'gzip' ? likes.get('*') : 0) ?? 0, [best] = (Object.keys(PACKED) as Way[]).sort((a, b) => like(b) - like(a))
  return like(best) > 0 ? best : undefined
}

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
    if (near || !body || !(String(response.getHeader('content-type')).includes('json') || (typeof body === 'object' && !Buffer.isBuffer(body)))) return
    const whole = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
    if (whole.length < SMALL) return
    response.vary('accept-encoding')
    const way = wayFor(request.header('accept-encoding'))
    if (!way) return
    response.header('content-type', 'application/json; charset=utf-8').header('content-encoding', way).send(await PACKED[way](whole))
  }
}
