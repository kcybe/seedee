import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // Who else somebody wants to be told what they play: ListenBrainz or Last.fm.
    this.schema.createTable('scrobblers', (t) => {
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('service').notNullable()
      t.string('name').notNullable()                          // theirs over there
      t.text('secret').notNullable()                          // their token or session key, encrypted
      t.integer('since').notNullable()                        // nothing that began before this is sent
      t.boolean('refused').notNullable().defaultTo(false)     // the service won't take the secret any more
      t.integer('misses').notNullable().defaultTo(0)          // tries in a row that came to nothing
      t.integer('wait_until').notNullable().defaultTo(0)
      t.primary(['user_id', 'service'])
    })
    // What is to be told, and what was: a row stays once it is sent, so that a play told to us again isn't.
    this.schema.createTable('scrobbles', (t) => {
      t.integer('user_id').notNullable()
      t.string('service').notNullable()
      t.integer('at').notNullable()
      t.string('song').notNullable()
      t.string('title').notNullable()
      t.string('artist').notNullable()
      t.string('album').nullable()
      t.integer('ms').notNullable()
      t.integer('heard').notNullable()
      t.integer('due').notNullable()                          // not before this, as more may still be heard
      t.boolean('sent').notNullable().defaultTo(false)
      t.primary(['user_id', 'service', 'at', 'song'])
      t.foreign(['user_id', 'service']).references(['user_id', 'service']).inTable('scrobblers').onDelete('CASCADE')
      t.index(['sent', 'due'])
    })
  }
  async down() {
    this.schema.dropTable('scrobbles')
    this.schema.dropTable('scrobblers')
  }
}
