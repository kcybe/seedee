import fs from 'node:fs'
import os from 'node:os'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import { isFresh, letsOthersIn } from '#services/owner'
import { databaseNow, keeping } from '#services/keeping'
import { folderNow } from '#services/music'
import { cardOf, hasOthers, roomOf } from '#services/people'
import { cased } from '#services/pictures'
import { heardOn } from '#services/replay'
import { starter } from '#services/starter'
import { shelfOf } from '#services/shelf'
import type { Home, ServerInfo } from '../types.ts'

const VERSION = String(app.info.get('version') ?? '') || (JSON.parse(fs.readFileSync(app.makePath('package.json'), 'utf8')) as { version: string }).version

// The shelf in full is nearly all of the answer, and the same one until something is written to the database or found in the
// folder. It is kept as it goes out. It is made from nothing but the number of the account and those two, so whose it is is all there is to know it by.
const kept = keeping<Buffer>(4)
async function shelfFor(userId: number) {
  return kept(String(userId), `${await databaseNow()} ${folderNow()}`, async () => {
    const { starters, added, favourites } = await shelfOf(userId)
    const played = await heardOn(userId, [...starter.filter((a) => starters.includes(a.slug!)), ...added])
    // the framework writes JSON three times as slowly: it looks for circles and big numbers
    return Buffer.from(JSON.stringify({ starters, added: added.map(cased), favourites, played } satisfies Home['own']))
  })
}

export default class HomeController {
  // What an app asks to see whether there is a Seedee server at an address.
  async about(): Promise<ServerInfo> {
    const fresh = await isFresh()
    return { seedee: VERSION, name: os.hostname(), fresh, signups: fresh || (await letsOthersIn()) }
  }
  // Who is looking, and their shelf.
  async home({ auth, response }: HttpContext) {
    const about = await this.about()
    if (!(await auth.check())) return { user: null, own: null, closed: !about.fresh, server: about } satisfies Home
    const u = auth.getUserOrFail(), own = await shelfFor(u.id)
    const [card, others, room] = await Promise.all([cardOf(u).catch(() => null), hasOthers(u.id), u.preferences.startInRoom ? roomOf(u.id) : undefined]) // an older account gets its handle now, but not from a full disk
    const home: Omit<Home, 'own'> = { user: { id: String(u.id), name: u.name, email: u.email, since: u.createdAt.toMillis(), owner: u.owner, preferences: u.preferences, ...(card && { handle: card.handle, picture: card.picture }) }, songHearts: true, others, ...(room !== undefined && { room }), closed: false, server: about }
    response.header('content-type', 'application/json; charset=utf-8').send(Buffer.concat([Buffer.from('{"own":'), own, Buffer.from(`,${JSON.stringify(home).slice(1)}`)]))
  }
}
