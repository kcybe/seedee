// Whose server this is. The first account owns it; whether others may make one is up to them.
import db from '@adonisjs/lucid/services/db'

export const isFresh = async () => !(await db.from('users').select('id').first())
export const letsOthersIn = async () => (await db.from('settings').where('key', 'signups').first())?.value === 'open'
export const letOthersIn = (yes: boolean) => db.knexQuery().table('settings').insert({ key: 'signups', value: yes ? 'open' : 'closed' }).onConflict('key').merge()
