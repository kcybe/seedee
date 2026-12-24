import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('users', (t) => {
      t.increments('id')
      t.string('name', 80).notNullable()
      t.string('email', 200).notNullable().unique()
      t.string('password').notNullable()
      t.boolean('owner').notNullable().defaultTo(false) // whose server this is
      t.timestamp('created_at').notNullable()
      t.timestamp('updated_at').nullable()
    })
    this.schema.createTable('auth_access_tokens', (t) => {
      t.increments('id')
      t.integer('tokenable_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('type').notNullable()
      t.string('name').nullable()
      t.string('hash').notNullable()
      t.text('abilities').notNullable()
      t.timestamp('created_at')
      t.timestamp('updated_at')
      t.timestamp('last_used_at').nullable()
      t.timestamp('expires_at').nullable()
    })
    // A record somebody owns, with its tracks. Everyone who has it shares the row.
    this.schema.createTable('records', (t) => {
      t.string('id').primary()
      t.text('body').notNullable()
      t.integer('at').notNullable()
    })
    // Who owns what. `disc` is a record's id, or the slug of a starter disc.
    this.schema.createTable('collection', (t) => {
      t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      t.string('disc').notNullable()
      t.integer('at').notNullable()
      t.primary(['user_id', 'disc'])
    })
    this.schema.createTable('settings', (t) => {
      t.string('key').primary()
      t.string('value').notNullable()
    })
  }
  async down() {
    for (const t of ['settings', 'collection', 'records', 'auth_access_tokens', 'users']) this.schema.dropTable(t)
  }
}
