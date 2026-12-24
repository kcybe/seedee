import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import { errors as vine } from '@vinejs/vine'
import type { Told } from '#services/errors'

// Every error is answered as { error }, in words for the person using the app and without our insides in it.
export default class HttpExceptionHandler extends ExceptionHandler {
  async handle(error: unknown, { response }: HttpContext) {
    const e = error as Told & { code?: string }
    if (e instanceof vine.E_VALIDATION_ERROR) return response.status(422).send({ error: (e.messages as { message: string }[])[0]?.message ?? 'Something is missing from that request' })
    if (e.code === 'E_ROUTE_NOT_FOUND') return response.status(404).send({ error: 'There is nothing at this address' })
    const status = typeof e.status === 'number' ? e.status : 502
    if (e.retry) response.header('retry-after', String(e.retry))
    // framework errors have a code; their messages are for developers
    response.status(status).send({ error: typeof e.status === 'number' && !e.code ? e.message : 'Something went wrong on the server. Try again in a moment.' })
  }
  async report(error: unknown, ctx: HttpContext) {
    if (((error as Told).status ?? 500) >= 500) ctx.logger.error({ err: error }, `${ctx.request.method()} ${ctx.request.url()}`)
  }
}
