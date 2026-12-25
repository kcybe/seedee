/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the AdonisJS HTTP
| server. Either you can run this file directly or use the "serve"
| command to run this file and monitor file changes
|
*/

await import('./settings.js')
await import('reflect-metadata')
const { Ignitor, prettyPrintError } = await import('@adonisjs/core/ignitor')

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      await import('#start/env')
      // Named one by one, or AdonisJS looks through the folder for them. A new file in config/ has to be added here.
      // They are read before AdonisJS looks at NODE_ENV, so they ask `env` for it and not `app`.
      const [http, auth, bodyparser, cors, database, encryption, hash, limiter, logger] = await Promise.all([
        import('#config/app'), import('#config/auth'), import('#config/bodyparser'), import('#config/cors'), import('#config/database'),
        import('#config/encryption'), import('#config/hash'), import('#config/limiter'), import('#config/logger'),
      ])
      app.useConfig({
        app: { ...http }, auth: auth.default, bodyparser: bodyparser.default, cors: cors.default, database: database.default,
        encryption: encryption.default, hash: hash.default, limiter: limiter.default, logger: logger.default,
      })
    })
    // A song that is playing or scans being fetched would keep the process around, so it has two seconds.
    app.listen('SIGTERM', () => {
      setTimeout(() => process.exit(), 2000).unref()
      void app.terminate().finally(() => process.exit())
    })
    app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate())
  })
  .httpServer()
  .start()
  .catch((error) => {
    // told in one line, which the app shows as it is (app/src-tauri/src/server.rs)
    if (error?.name === 'Refusal') { console.error(error.message); process.exit(65) }
    process.exitCode = 1
    prettyPrintError(error)
  })
