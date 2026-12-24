import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // Since when somebody loves a disc on their shelf; null when they don't. It goes with the disc.
    this.schema.alterTable('collection', (t) => { t.integer('favorite_at').nullable() })
    // How long somebody listened to each disc is asked whenever the app opens, also after years of plays.
    this.schema.alterTable('plays', (t) => { t.index(['user_id', 'disc', 'heard']) })
  }
  async down() {
    this.schema.alterTable('plays', (t) => { t.dropIndex(['user_id', 'disc', 'heard']) })
    this.schema.alterTable('collection', (t) => { t.dropColumn('favorite_at') })
  }
}
