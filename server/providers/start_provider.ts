// What has to happen around the first request.
import fs from 'node:fs/promises'
import path from 'node:path'
import type { ApplicationService } from '@adonisjs/core/types'

export default class StartProvider {
  constructor(protected app: ApplicationService) {}

  // Bring the tables up to date.
  async start() {
    if (this.app.getEnvironment() !== 'web') return
    const [{ bringUp }, { default: env }, db] = await Promise.all([import('#services/bring_up'), import('#start/env'), this.app.container.make('lucid.db')])
    const known = (await fs.readdir(this.app.migrationsPath())).filter((f) => /^\d+_\w+\.[jt]s$/.test(f)).map((f) => f.slice(0, -3)).sort()
    await bringUp(path.join(env.get('SEEDEE_HOME'), 'seedee.sqlite'), known, async () => {
      const { MigrationRunner } = await import('@adonisjs/lucid/migration')
      const run = new MigrationRunner(db, this.app, { direction: 'up' })
      await run.run()
      if (run.error) throw run.error
    }, () => db.manager.closeAll())
    await import('#services/store') // its tables are there before anybody can ask
  }

  async ready() {
    if (this.app.getEnvironment() !== 'web') return
    const { default: env } = await import('#start/env')
    // The app holds the other end of this pipe, and it closes when the app ends, however that happens.
    if (env.get('SEEDEE_PARENT')) for (const e of ['end', 'close', 'error']) process.stdin.resume().once(e, () => process.emit('SIGTERM'))
    const [{ startSending }, { default: db }, logger] = await Promise.all([import('#services/scrobbling'), import('@adonisjs/lucid/services/db'), this.app.container.make('logger')])
    const see = (...jobs: Promise<unknown>[]) => Promise.allSettled(jobs).then((all) => { for (const r of all) if (r.status === 'rejected') logger.warn(`chore: ${r.reason?.message ?? r.reason}`) })
    const chores = async () => { const [{ tidy }, { fetchTools }] = await Promise.all([import('#services/tidy'), import('#services/tools')]); await see(tidy(), fetchTools()) }
    startSending() // what was still waiting when the server stopped
    // Reading what is known of the songs holds up everything else for a moment. The app first asks whether anybody is here, and for
    // the shelf only when its page is there. So this begins once that is answered, and the shelf of who signed in last is ready by then.
    const songs = async () => {
      const [{ saveShelves }, { shelfFor }] = await Promise.all([import('#services/shelf'), import('#controllers/home_controller')])
      const last = env.get('SEEDEE_PARENT') && await db.from('auth_access_tokens').orderBy('id', 'desc').select('tokenable_id').first()
      if (last) await shelfFor(last.tokenable_id)
      if (env.get('SEEDEE_DOWNLOADS')) await saveShelves()
    }
    setTimeout(() => void see(songs()), 50).unref()
    if (this.app.inTest) return
    setTimeout(() => void see(chores()), 5000).unref(); setInterval(() => void see(chores()), 864e5).unref()
  }
}
