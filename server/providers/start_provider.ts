// What has to happen around the first request.
import type { ApplicationService } from '@adonisjs/core/types'

export default class StartProvider {
  constructor(protected app: ApplicationService) {}

  // Bring the tables up to date.
  async start() {
    if (this.app.getEnvironment() !== 'web') return
    const { MigrationRunner } = await import('@adonisjs/lucid/migration')
    const run = new MigrationRunner(await this.app.container.make('lucid.db'), this.app, { direction: 'up' })
    await run.run()
    if (run.error) throw run.error
  }

  async ready() {
    if (this.app.getEnvironment() !== 'web') return
    const { default: env } = await import('#start/env')
    // The app holds the other end of this pipe, and it closes when the app ends, however that happens.
    if (env.get('SEEDEE_PARENT')) for (const e of ['end', 'close', 'error']) process.stdin.resume().once(e, () => process.emit('SIGTERM'))
    const [{ saveShelves }, { startSending }, { tidy }, { fetchTools }, logger] = await Promise.all([import('#services/shelf'), import('#services/scrobbling'), import('#services/tidy'), import('#services/tools'), this.app.container.make('logger')])
    const see = (...jobs: Promise<unknown>[]) => Promise.allSettled(jobs).then((all) => { for (const r of all) if (r.status === 'rejected') logger.warn(`chore: ${r.reason?.message ?? r.reason}`) })
    const chores = () => see(tidy(), fetchTools())
    if (env.get('SEEDEE_DOWNLOADS')) void see(saveShelves())
    startSending() // what was still waiting when the server stopped
    if (this.app.inTest) return
    setTimeout(chores, 5000).unref(); setInterval(chores, 864e5).unref()
  }
}
