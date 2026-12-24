import path from 'node:path'
import env from '#start/env'
import { defineConfig } from '@adonisjs/lucid'

const dbConfig = defineConfig({
  connection: 'sqlite',
  connections: {
    sqlite: {
      client: 'better-sqlite3',
      connection: { filename: path.join(env.get('SEEDEE_HOME'), 'seedee.sqlite') },
      useNullAsDefault: true,
      // SQLite only minds the references between tables when it is told to, on every connection
      pool: { min: 1, max: 1, afterCreate: (db: { pragma(p: string): void }, done: () => void) => { db.pragma('foreign_keys = ON'); db.pragma('journal_mode = WAL'); done() } },
      migrations: { naturalSort: true, paths: ['database/migrations'] },
      schemaGeneration: { enabled: false },
    },
  },
})
export default dbConfig
