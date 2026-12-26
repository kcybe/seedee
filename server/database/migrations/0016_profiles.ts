import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // Who somebody is to the others on this server. An account that is older than this gets its row when it is first asked for (services/people.ts).
    this.schema.createTable('profiles', (t) => {
      t.integer('user_id').primary().references('id').inTable('users').onDelete('CASCADE')
      t.string('handle', 24).notNullable().unique()        // always in small letters
      t.string('line', 160).notNullable().defaultTo('')
      t.boolean('seen').notNullable().defaultTo(false)     // the others can find it
      t.text('room').nullable()                            // their lounge, as JSON (Room in app/types.ts)
    })
    // Their pictures, apart from the rest so that nobody carries them along. The id is in the address, and a new picture has a new one.
    this.schema.createTable('portraits', (t) => {
      t.string('id', 32).primary()
      t.integer('user_id').notNullable().unique().references('id').inTable('users').onDelete('CASCADE')
      t.binary('body').notNullable()
    })
    // The place of a burned disc among those on the profile; null when it isn't there. It goes with the disc.
    this.schema.alterTable('collection', (t) => { t.integer('shown').nullable() })
    this.schema.raw('CREATE INDEX collection_shown ON collection (user_id, shown) WHERE shown IS NOT NULL') // a search asks for them all, and they are few among many
  }
  async down() {
    this.schema.raw('DROP INDEX collection_shown')
    this.schema.alterTable('collection', (t) => { t.dropColumn('shown') })
    this.schema.dropTable('portraits')
    this.schema.dropTable('profiles')
  }
}
