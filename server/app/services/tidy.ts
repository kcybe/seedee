// Once a day: what nobody needs any more goes.
import fs from 'node:fs/promises'
import path from 'node:path'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { forget } from './store.js'

const DAY = 864e5
export async function tidy() {
  forget(180)
  // Access tokens keep their expiry as a JavaScript timestamp (milliseconds), not as text.
  await db.from('auth_access_tokens').where('expires_at', '<', Date.now()).delete()
  await db.from('taken_off').where('gone', '<', Date.now() - DAY).delete()
  await db.from('records').whereNotIn('id', db.from('collection').select('disc')).whereNotIn('id', db.from('taken_off').select('disc')).delete()
  await db.from('mixes').where('at', '<', Date.now() - 14 * DAY).whereNotIn('id', db.from('collection').select('disc')).delete()
  await db.from('offers').where({ refused: false }).where('at', '<', Date.now() - 90 * DAY).delete() // by then a song may come by again
  for (const [dir, days] of [['Pictures', 120], ['Incoming', 1]] as const) for (const f of await fs.readdir(path.join(env.get('SEEDEE_HOME'), dir), { recursive: true, withFileTypes: true }).catch(() => [])) {
    const file = path.join(f.parentPath, f.name)
    if (f.isFile() && Date.now() - (await fs.stat(file)).mtimeMs > days * DAY) await fs.rm(file, { force: true })
  }
}
