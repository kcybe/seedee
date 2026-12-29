import { Settings, type DateTime } from 'luxon'
import type { Secret } from '@adonisjs/core/helpers'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import type { Preferences } from '../types.ts'

Settings.defaultLocale = 'en' // nothing here is written in anybody’s language, and finding out the computer’s takes a while

// The framework also notes with every request when a key was last used. Nobody reads that, and with a full disk
// the note fails, and with it everything somebody who is signed in asks for. So a key is only looked up.
class Tokens extends DbAccessTokensProvider<typeof User> {
  async verify(value: Secret<string>) {
    const given = AccessToken.decode(this.prefix, value.release())
    const row = given && (await (await this.getDb()).from(this.table).where({ id: given.identifier, type: this.type }).first()), token = row && this.dbRowToAccessToken(row)
    return token?.verify(given!.secret) && !token.isExpired() ? token : null
  }
}

export default class User extends compose(BaseModel, withAuthFinder(hash)) {
  static accessTokens = new Tokens({ tokenableModel: User, expiresIn: '180 days' })
  declare currentAccessToken?: AccessToken

  @column({ isPrimary: true }) declare id: number
  @column() declare name: string
  @column() declare email: string
  @column({ serializeAs: null }) declare password: string
  @column({ consume: Boolean }) declare owner: boolean
  @column({ prepare: (v: Preferences | null) => v && JSON.stringify(v), consume: (v: string | null) => (v ? JSON.parse(v) : {}) }) declare preferences: Preferences
  @column.dateTime({ autoCreate: true }) declare createdAt: DateTime
  @column.dateTime({ autoCreate: true, autoUpdate: true }) declare updatedAt: DateTime
}
