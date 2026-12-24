import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // What somebody has chosen in their account, as JSON (Preferences in app/types.ts).
    this.schema.alterTable('users', (t) => { t.text('preferences').nullable() })
    // Every song somebody listened to. It says all there is to say about the song, because the record it
    // was on may be gone by the time anybody looks back.
    this.schema.createTable('plays', (t) => {
      t.increments('id')
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.integer('at').notNullable()         // when it began
      t.string('song').notNullable()        // its upload on YouTube, or its file in the music folder
      t.string('title').notNullable()
      t.string('artist').notNullable()
      t.string('artist_id').nullable()
      t.string('album').notNullable()
      t.string('disc').nullable()           // the record it was played from
      t.string('art').nullable()            // the cover, at its own address and not at ours
      t.integer('ms').notNullable()         // how long the song is
      t.integer('heard').notNullable()      // how much of it was heard, in milliseconds
      t.unique(['user_id', 'at', 'song'])   // telling us twice counts once
    })
  }
  async down() {
    this.schema.dropTable('plays')
    this.schema.alterTable('users', (t) => { t.dropColumn('preferences') })
  }
}
