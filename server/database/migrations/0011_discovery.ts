import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // The discs made for somebody: the mixes of a day, and the radios they started.
    this.schema.createTable('mixes', (t) => {
      t.string('id').primary()
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('day', 10).notNullable()
      t.integer('no').notNullable()   // its place among the mixes of that day; 0 for a radio
      t.text('body').notNullable()    // the disc, as in `records`
      t.integer('at').notNullable()   // when it last changed
      t.index(['user_id', 'day'])
    })
    // The songs somebody was offered while looking for something new, so that they aren't offered again.
    this.schema.createTable('offers', (t) => {
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('song').notNullable()
      t.string('title').notNullable()
      t.string('artist').notNullable()
      t.boolean('refused').notNullable().defaultTo(false) // "Not for me"
      t.integer('at').notNullable()
      t.primary(['user_id', 'song'])
    })
  }
  async down() {
    this.schema.dropTable('offers')
    this.schema.dropTable('mixes')
  }
}
