// The settings, checked. bin/settings.ts fills in the ones that were left out.
import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),
  APP_KEY: Env.schema.secret(),

  SEEDEE_HOME: Env.schema.string(),
  SEEDEE_MUSIC: Env.schema.string(),
  /** Whether the songs of a record on a shelf are saved in the music folder */
  SEEDEE_DOWNLOADS: Env.schema.boolean(),
  /** Web pages at other addresses that may use this server, separated by commas */
  SEEDEE_ORIGINS: Env.schema.string.optional(),
  /** A Last.fm API key and its secret. With both, people can have what they play scrobbled there. */
  SEEDEE_LASTFM_KEY: Env.schema.string.optional(),
  SEEDEE_LASTFM_SECRET: Env.schema.secret.optional(),
  /** Set by the app: this server stops when the app that started it is gone */
  SEEDEE_PARENT: Env.schema.string.optional(),
})
