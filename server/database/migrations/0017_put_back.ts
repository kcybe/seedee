import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // What somebody took off their shelf, for as long as they can put it back as it was (services/shelf.ts). `gone` is when they took it off.
    this.schema.createTable('taken_off', (t) => {
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('disc').notNullable()
      t.integer('at').notNullable()
      t.integer('favorite_at').nullable()
      t.integer('heard_at').nullable()
      t.integer('gone').notNullable()
      t.primary(['user_id', 'disc'])
    })
    // When a mix, a burned disc or the loved songs were last heard. A play says which record its song is from, and not that it was heard on one of these.
    this.schema.alterTable('collection', (t) => { t.integer('heard_at').nullable() })
    // When each disc was last heard is asked together with how long. With the time before how long, the last one of each is found without a look at the others.
    this.schema.alterTable('plays', (t) => { t.dropIndex(['user_id', 'disc', 'heard']); t.index(['user_id', 'disc', 'at', 'heard']) })
  }
  async down() {
    this.schema.alterTable('plays', (t) => { t.dropIndex(['user_id', 'disc', 'at', 'heard']); t.index(['user_id', 'disc', 'heard']) })
    this.schema.alterTable('collection', (t) => { t.dropColumn('heard_at') })
    this.schema.dropTable('taken_off')
  }
}
