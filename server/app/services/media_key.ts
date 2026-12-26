// The key for songs and pictures. It belongs to one sign-in and stops working with it, and it opens nothing else.
import { createHmac, timingSafeEqual } from 'node:crypto'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'

const seal = (id: string, hash: string) => createHmac('sha256', env.get('APP_KEY').release()).update(`media:${id}:${hash}`).digest('base64url')
const row = (id: string) => db.from('auth_access_tokens').select('hash', 'expires_at', 'tokenable_id').where('id', id).first()

export async function keyOf(tokenId: string | number | BigInt) {
  const id = String(tokenId)
  return `${id}.${seal(id, (await row(id)).hash)}`
}
/** Whose key it is, by the number of their account, or false if it is nobody's any more. */
export async function opens(key: unknown): Promise<number | false> {
  const [, id, given] = /^(\d{1,15})\.([\w-]{43})$/.exec(typeof key === 'string' ? key : '') ?? []
  if (!id) return false
  const token = await row(id)
  if (!token || (token.expires_at && +new Date(token.expires_at) < Date.now())) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(seal(id, token.hash))) && token.tokenable_id
}
