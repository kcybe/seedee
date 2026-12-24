import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    // Nothing somebody heard before this moment is kept: they cleared their history then, or turned it on
    // again. A device that was away can still turn up with older plays.
    this.schema.alterTable('users', (t) => { t.integer('history_since').nullable() })
  }
  async down() {
    this.schema.alterTable('users', (t) => { t.dropColumn('history_since') })
  }
}
