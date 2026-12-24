import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { fail } from '#services/errors'
import { isFresh } from '#services/owner'

export default class MemberMiddleware {
  async handle({ auth }: HttpContext, next: NextFn, { orFresh = false } = {}) {
    if (!(await auth.check()) && !(orFresh && (await isFresh()))) throw fail(401, 'Sign in first')
    return next()
  }
}
