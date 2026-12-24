import fs from 'node:fs'
import os from 'node:os'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import { isFresh, letsOthersIn } from '#services/owner'
import { cased } from '#services/pictures'
import { heardOn } from '#services/replay'
import { starter } from '#services/starter'
import { shelfOf } from '#services/shelf'
import type { Home, ServerInfo } from '../types.ts'

const VERSION = String(app.info.get('version') ?? '') || (JSON.parse(fs.readFileSync(app.makePath('package.json'), 'utf8')) as { version: string }).version

export default class HomeController {
  // What an app asks to see whether there is a Seedee server at an address.
  async about(): Promise<ServerInfo> {
    const fresh = await isFresh()
    return { seedee: VERSION, name: os.hostname(), fresh, signups: fresh || (await letsOthersIn()) }
  }
  // Who is looking, and their shelf.
  async home({ auth }: HttpContext): Promise<Home> {
    const about = await this.about()
    if (!(await auth.check())) return { user: null, own: null, closed: !about.fresh, server: about }
    const u = auth.getUserOrFail(), { starters, added, favourites } = await shelfOf(u.id)
    const played = await heardOn(u.id, [...starter.filter((a) => starters.includes(a.slug!)), ...added])
    return { user: { id: String(u.id), name: u.name, email: u.email, since: u.createdAt.toMillis(), owner: u.owner, preferences: u.preferences }, own: { starters, added: added.map(cased), favourites, played }, songHearts: true, closed: false, server: about }
  }
}
