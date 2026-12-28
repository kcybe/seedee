import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import limiter from '@adonisjs/limiter/services/main'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { forgetBurned } from '#services/burned'
import { fail } from '#services/errors'
import { forgetLoved } from '#services/loved'
import { keyOf } from '#services/media_key'
import { isFresh, letOthersIn, letsOthersIn } from '#services/owner'
import { introduce } from '#services/people'
import { wantPlays } from '#services/plays'
import { stockShelf } from '#services/shelf'

const name = () => vine.string().trim().minLength(1).maxLength(80)
const email = () => vine.string().trim().toLowerCase().email().maxLength(200)
const fresh = () => vine.string().minLength(8).maxLength(128)
const signUp = vine.create({ name: name(), email: email(), password: fresh(), device: vine.string().trim().maxLength(80).optional() })
const signIn = vine.create({ email: email(), password: vine.string().maxLength(128), device: vine.string().trim().maxLength(80).optional() })
const rename = vine.create({ name: name() })
const change = vine.create({ now: vine.string().maxLength(128), new: fresh() })
const confirm = vine.create({ password: vine.string().maxLength(128) })
const preferences = vine.create({
  look: vine.string().trim().maxLength(400).optional(),
  sounds: vine.boolean({ strict: true }).optional(),
  history: vine.boolean({ strict: true }).optional(),
  skipAi: vine.boolean({ strict: true }).optional(),
  translateTo: vine.string().trim().maxLength(12).optional(),
  pronounce: vine.boolean({ strict: true }).optional(),
  even: vine.boolean({ strict: true }).optional(),
  startInRoom: vine.boolean({ strict: true }).nullable().optional(),
})
const rules = vine.create({ signups: vine.boolean({ strict: true }) })

// Five wrong passwords, then ten minutes of rest. Counted for each account at each address.
const tries = () => limiter.use({ requests: 5, duration: '10 mins', blockDuration: '10 mins' })
async function guarded<T>(key: string, job: () => Promise<T>): Promise<T> {
  const [wrong, r] = await tries().penalize(key, job)
  if (wrong) throw Object.assign(fail(429, 'That was a lot of tries. Wait ten minutes and try again.'), { retry: wrong.response.availableIn })
  return r as T
}
// What an app needs from now on: a token to ask with, and a key for the addresses of songs and pictures.
async function pass(user: User, device?: string) {
  const t = await User.accessTokens.create(user, ['*'], { name: device || 'Seedee' })
  return { token: t.value!.release(), key: await keyOf(t.identifier) }
}

export default class AccountsController {
  async signUp({ request, response }: HttpContext) {
    const { device, ...d } = await request.validateUsing(signUp)
    if (!(await isFresh()) && !(await letsOthersIn())) throw fail(403, 'This server isn’t taking new accounts. Ask its owner to let you in.')
    if (await User.findBy('email', d.email)) throw fail(409, 'There is an account with this email already. Sign in instead.')
    const password = d.password
    const user = await db.transaction(async (t) => {
      const owner = !(await t.from('users').select('id').first()) // asked again in here, so there is only ever one
      const user = await User.create({ ...d, password, owner }, { client: t })
      await introduce(user.id, t)
      return user
    })
    await stockShelf(user.id)
    return response.status(201).send(await pass(user, device))
  }
  async signIn({ request }: HttpContext) {
    const { email, password, device } = await request.validateUsing(signIn)
    const user = await guarded(`sign-in:${request.ip()}:${email}`, () => User.verifyCredentials(email, password).catch(() => { throw fail(400, 'That email and password don’t belong together') }))
    return pass(user, device)
  }
  async signOut({ auth }: HttpContext) {
    const user = auth.getUserOrFail()
    await User.accessTokens.delete(user, user.currentAccessToken!.identifier)
    return { ok: true }
  }

  async rename({ request, auth }: HttpContext) {
    await auth.getUserOrFail().merge(await request.validateUsing(rename)).save()
    return { ok: true }
  }
  // Changes what is sent and leaves the rest.
  async prefer({ request, auth }: HttpContext) {
    const change = await request.validateUsing(preferences), { id } = auth.getUserOrFail()
    if (change.history) await wantPlays(id)
    await db.from('users').where('id', id).update({ preferences: db.raw(`json_patch(coalesce(preferences, '{}'), ?)`, [JSON.stringify(change)]) })
    return { ok: true }
  }
  async #sure(user: User, password: string) {
    await guarded(`password:${user.id}`, async () => { if (!(await hash.verify(user.password, password))) throw fail(400, 'That isn’t your current password') })
  }
  // Every other device has to sign in again.
  async password({ request, auth }: HttpContext) {
    const user = auth.getUserOrFail(), d = await request.validateUsing(change)
    await this.#sure(user, d.now)
    await user.merge({ password: d.new }).save()
    await db.from('auth_access_tokens').where('tokenable_id', user.id).whereNot('id', String(user.currentAccessToken!.identifier)).delete()
    return { ok: true }
  }
  async remove({ request, auth }: HttpContext) {
    const user = auth.getUserOrFail(), { password } = await request.validateUsing(confirm)
    await this.#sure(user, password)
    if (user.owner && (await db.from('users').whereNot('id', user.id).first())) throw fail(409, 'This server is yours and others use it. Their accounts have to go first.')
    await forgetBurned(user.id) // while the collection still says which are theirs
    await forgetLoved(user.id)
    await user.delete()
    return { ok: true }
  }

  async rules({ request, auth }: HttpContext) {
    const { signups } = await request.validateUsing(rules)
    if (!auth.getUserOrFail().owner) throw fail(403, 'Only the owner of this server can change that')
    await letOthersIn(signups)
    return { ok: true }
  }
}
