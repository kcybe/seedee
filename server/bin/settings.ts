// Runs before anything else: where this server keeps its things, and the settings nobody should have
// to make up. SEEDEE_HOME has the database, the key and what was fetched; SEEDEE_MUSIC has the songs.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const { env } = process
env.NODE_ENV ??= 'production'
env.TZ ??= 'UTC'
env.HOST ??= '127.0.0.1'
env.PORT ??= '5190'
env.LOG_LEVEL ??= 'info'
env.SEEDEE_DOWNLOADS ||= '1'

const home = path.resolve(env.SEEDEE_HOME || path.join(os.homedir(), 'Seedee'))
env.SEEDEE_HOME = home
env.SEEDEE_MUSIC = path.resolve(env.SEEDEE_MUSIC || path.join(home, 'Music'))
fs.mkdirSync(home, { recursive: true, mode: 0o700 })

if (!env.APP_KEY) {
  const file = path.join(home, 'key')
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32).toString('base64url'), { mode: 0o600 })
  env.APP_KEY = fs.readFileSync(file, 'utf8').trim()
}
